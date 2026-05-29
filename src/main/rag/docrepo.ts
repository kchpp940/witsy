
import { App } from 'electron'
import { SourceType, DocumentQueueItem, DocRepoQueryResponseItem, DocRepoListener, AddDocumentOptions, ImportBatch } from 'types/rag'
import { emitIpcEventToAll } from '../window'
import { docrepoFilePath } from './utils'
import DocumentBaseImpl from './docbase'
import DocumentSourceImpl from './docsource'
import { createBatch, updateFileStatus, addFileToBatch, resetFailedFiles, findBatch, recalculateBatchStatus } from './importbatch'
import fs from 'fs'
import { loadSettings } from '../config'
import { Configuration } from 'types/config'
import Loader from './loader'

export default class DocumentRepository {

  app: App
  activeDb: DocumentBaseImpl | null = null
  contents: DocumentBaseImpl[] = []
  queue: DocumentQueueItem[] = []
  processing = false
  listeners: DocRepoListener[] = []
  activeProcessingTasks = new Map<string, AbortController>()

  constructor(app: App) {
    this.app = app
    this.activeDb = null
    this.processing = false
    this.queue = []
    this.listeners = []
    this.load()
  }

  addListener(listener: DocRepoListener): void {
    this.listeners.push(listener)
  }

  removeListener(listener: DocRepoListener): void {
    const index = this.listeners.indexOf(listener)
    if (index !== -1) {
      this.listeners.splice(index, 1)
    }
  }

  private notifyDocumentAdded(docSource: DocumentSourceImpl): void {
    for (const listener of this.listeners) {
      listener.onDocumentSourceAdded(docSource)
    }
  }

  private notifyDocumentRemoved(origin: string): void {
    for (const listener of this.listeners) {
      listener.onDocumentSourceRemoved(origin)
    }
  }

  list(workspaceId: string): DocumentBaseImpl[] {
    return this.contents
      .filter(db => db.workspaceId === workspaceId)
      .sort((a, b) => a.name?.localeCompare(b.name))
      .map((db) => DocumentBaseImpl.fromJSON(this.app, db))
  }

  getCurrentQueueItem(): DocumentQueueItem | null {
    return this.queue.length > 0 ? this.queue[0] : null
  }

  queueLength(): number {
    return this.queue.length
  }

  async connect(baseId: string, replaceActive = false, connectToDb: boolean = true): Promise<DocumentBaseImpl> {

    // if already connected, do nothing
    if (this.activeDb && this.activeDb.uuid == baseId) {
      return this.activeDb
    }

    // check the base
    const base = this.contents.find(b => b.uuid == baseId)
    if (!base) {
      throw new Error('Database not found')
    }

    // connext
    if (connectToDb) {
      await base.connect()
    }

    // set it
    if (replaceActive) {
      this.activeDb = base
    }

    // done
    return base

  }

  async disconnect(): Promise<void> {
    if (this.activeDb) {
      this.activeDb = null
    }
  }

  load(): void {

    // clear
    this.contents = []

    // init
    const docrepoFile = docrepoFilePath(this.app)

    // load the file
    try {

      const repoJson = fs.readFileSync(docrepoFile, 'utf-8')
      for (const jsonDb of JSON.parse(repoJson)) {
        const base = DocumentBaseImpl.fromJSON(this.app, jsonDb)
        this.contents.push(base)
      }

    } catch (error) {
      if (error.code !== 'ENOENT') {
        console.log('[rag] Error retrieving docrepo', error)
      }
    }

  }

  save(): void {
    try {

      // save the file
      const docrepoFile = docrepoFilePath(this.app)
      fs.writeFileSync(docrepoFile, JSON.stringify(this.contents.map((db: DocumentBaseImpl) => ({
        ...db,
        app: undefined,
        db: undefined,
      } as any)), null, 2))

      // notify
      emitIpcEventToAll('docrepo-modified')
      
    } catch (error) {
      console.log('[rag] Error saving docrepo', error)
    }
  }

  async createDocBase(workspaceId: string, title: string, embeddingEngine: string, embeddingModel: string): Promise<string> {

    // now create the base
    const base = new DocumentBaseImpl(this.app, crypto.randomUUID(), title, embeddingEngine, embeddingModel, workspaceId)
    await base.create()
    this.contents.push(base)

    // log
    //console.log('[rag] Created document database', databasePath(this.app, id))

    // save and done
    this.save()
    this.activeDb = base
    return base.uuid
  
  }

  async updateDocBase(baseId: string, title: string, description?: string): Promise<void> {

    // get the base
    const base = this.contents.find(b => b.uuid == baseId)
    if (!base) {
      throw new Error('Database not found')
    }

    // update
    base.name = title
    base.description = description

    // done
    this.save()

  }

  async deleteDocBase(baseId: string): Promise<void> {

    // check (we need the index anyway)
    const index = this.contents.findIndex(b => b.uuid == baseId)
    if (index === -1) {
      throw new Error('Database not found')
    }

    // get the base to access its documents before deletion
    const base = this.contents[index]

    // notify listeners about removal of all document sources in this base
    for (const document of base.documents) {
      this.notifyDocumentRemoved(document.origin)
      // also notify removal of child documents in folders
      if (document.items && document.items.length > 0) {
        for (const childDoc of document.items) {
          this.notifyDocumentRemoved(childDoc.origin)
        }
      }
    }

    // connect and delete
    try {
      const baseImpl = await this.connect(baseId, false, false)
      baseImpl.destroy()
    } catch (error: unknown) {
      if (!(error instanceof Error && error.message.includes('Index does not exist'))) {
        throw error;
      }
    }

    // update activeDb
    if (this.activeDb?.uuid == baseId) {
      this.activeDb = null
    }

    // now remove from the list
    this.contents.splice(index, 1)

    // done
    this.save()

  }

  async addDocumentSource(baseId: string, type: SourceType, origin: string, fromUserAction: boolean, opts?: AddDocumentOptions, retryBatchId?: string): Promise<string> {

    // connect
    const base = await this.connect(baseId)

    // check if it exists
    console.log('[rag] Adding document', origin)
    let document: DocumentSourceImpl = base.documents.find(d => d.origin == origin)
    if (!document) {
      document = new DocumentSourceImpl(crypto.randomUUID(), type, origin, opts?.title)
    }

    // use document UUID as task ID and create abort controller
    const taskId = document.uuid
    const abortController = new AbortController()
    this.activeProcessingTasks.set(taskId, abortController)

    // create batch for user-initiated file/folder imports, or use existing for retry
    let batchId: string | undefined = retryBatchId
    if (!batchId && fromUserAction && (type === 'file' || type === 'folder')) {
      const batchEntries = type === 'file' ? [{ uuid: document.uuid, origin }] : []
      const batch = createBatch(base.batches, baseId, type, origin, batchEntries)
      batchId = batch.id
      this.save()
    }

    // add to queue
    this.queue.push({ uuid: document.uuid, baseId, type, origin, opts, operation: 'add', fromUserAction, taskId, batchId })

    // process
    this.processQueue()

    // done
    return taskId

  }

  async addChildDocumentSource(baseId: string, parentDocId: string, type: SourceType, origin: string, fromUserAction: boolean, parentBatchId?: string): Promise<string> {

    // connect
    const base = await this.connect(baseId)

    // find the parent document
    const parentDoc = base.documents.find(d => d.uuid === parentDocId)
    if (!parentDoc) {
      throw new Error('Parent document not found')
    }

    // check if child already exists
    console.log('[rag] Adding child document', origin, 'to parent', parentDoc.origin)
    let childDoc = parentDoc.items.find(item => item.origin === origin)
    if (!childDoc) {
      childDoc = new DocumentSourceImpl(crypto.randomUUID(), type, origin)
      // Don't add to parent's items yet - wait for successful processing
    }

    // use child document UUID as task ID and create abort controller
    const taskId = childDoc.uuid
    const abortController = new AbortController()
    this.activeProcessingTasks.set(taskId, abortController)

    // add child to the parent's batch if one exists
    if (parentBatchId) {
      addFileToBatch(base.batches, parentBatchId, childDoc.uuid, origin)
      this.save()
    }

    // add to queue (we still need to process the actual content)
    this.queue.push({ uuid: childDoc.uuid, baseId, type, origin, parentDocId, operation: 'add', fromUserAction, taskId, batchId: parentBatchId })

    // process
    this.processQueue()

    // don't save yet - wait for successful processing

    // done
    return taskId

  }

  async removeDocumentSource(baseId: string, sourceId: string, fromUserAction = true): Promise<void> {

    // get the base
    const base = await this.connect(baseId)

    // first, try to find the document in top-level documents
    let docSource = base.documents.find(doc => doc.uuid === sourceId)
    let parentDocId: string | undefined

    // if not found in top-level, look for it as a child document
    if (!docSource) {
      for (const doc of base.documents) {
        if (doc.items) {
          docSource = doc.items.find(item => item.uuid === sourceId)
          if (docSource) {
            parentDocId = doc.uuid
            break
          }
        }
      }
    }

    if (!docSource) {
      console.warn('[rag] Document not found for removal:', sourceId)
      return
    }

    // add to queue for deletion
    this.queue.push({
      uuid: sourceId,
      baseId,
      type: docSource.type,
      origin: docSource.origin,
      parentDocId,
      operation: 'delete',
      fromUserAction
    })

    // process
    this.processQueue()

  }

  async removeChildDocumentSource(baseId: string, sourceId: string, fromUserAction = true): Promise<void> {

    // get the base
    const base = await this.connect(baseId)

    // find the child document in any folder before queueing removal
    let docSource: DocumentSourceImpl | undefined
    let parentDocId: string | undefined
    for (const doc of base.documents) {
      if (doc.items) {
        docSource = doc.items.find(item => item.uuid === sourceId)
        if (docSource) {
          parentDocId = doc.uuid
          break
        }
      }
    }

    if (!docSource) {
      console.warn('[rag] Child document not found for removal:', sourceId)
      return
    }

    // add to queue for deletion
    this.queue.push({
      uuid: sourceId,
      baseId,
      type: docSource.type,
      origin: docSource.origin,
      parentDocId,
      operation: 'delete',
      fromUserAction
    })

    // process
    this.processQueue()

  }

  async updateDocumentSource(baseId: string, sourceId: string, fromUserAction = true): Promise<void> {

    // get the base
    const base = await this.connect(baseId)

    // find the document before queueing update
    const docSource = base.documents.find(doc => doc.uuid === sourceId)
    if (!docSource) {
      console.warn('[rag] Document not found for update:', sourceId)
      return
    }

    // add to queue for update
    this.queue.push({
      uuid: sourceId,
      baseId,
      type: docSource.type,
      origin: docSource.origin,
      operation: 'update',
      fromUserAction
    })

    // process
    this.processQueue()

  }

  async updateChildDocumentSource(baseId: string, sourceId: string, fromUserAction = true): Promise<void> {

    // get the base
    const base = await this.connect(baseId)

    // find the child document in any folder before queueing update
    let docSource: DocumentSourceImpl | undefined
    let parentDocId: string | undefined
    for (const doc of base.documents) {
      if (doc.items) {
        docSource = doc.items.find(item => item.uuid === sourceId)
        if (docSource) {
          parentDocId = doc.uuid
          break
        }
      }
    }

    if (!docSource) {
      console.warn('[rag] Child document not found for update:', sourceId)
      return
    }

    // add to queue for update
    this.queue.push({
      uuid: sourceId,
      baseId,
      type: docSource.type,
      origin: docSource.origin,
      parentDocId,
      operation: 'update',
      fromUserAction
    })

    // process
    this.processQueue()

  }

  async query(baseId: string, text: string): Promise<DocRepoQueryResponseItem[]> {

    // get the base
    const base = await this.connect(baseId, true)

    // query
    return await base.query(text)

  }

  getDocumentSource(baseId: string, docId: string): DocumentSourceImpl | null {

    // find the base
    const base = this.contents.find(b => b.uuid === baseId)
    if (!base) {
      return null
    }

    // search in top-level documents
    const topLevelDoc = base.documents.find(doc => doc.uuid === docId)
    if (topLevelDoc) {
      return topLevelDoc
    }

    // search in nested documents (folder items)
    for (const doc of base.documents) {
      if (doc.items && doc.items.length > 0) {
        const nestedDoc = doc.items.find(item => item.uuid === docId)
        if (nestedDoc) {
          return nestedDoc
        }
      }
    }

    // not found
    return null

  }

  cancelTask(taskId: string): void {
    // find the task in queue
    const queueIndex = this.queue.findIndex(item => item.taskId === taskId)

    if (queueIndex === 0) {
      const abortController = this.activeProcessingTasks.get(taskId)
      if (abortController) {
        console.log('[rag] Aborting task:', taskId)
        abortController.abort()
        // Note: cleanup happens in notifyQueueItemResult after processing completes
      } else {
        console.warn('[rag] Task not found:', taskId)
      }
    } else if (queueIndex !== -1) {
      // task is still in queue (not being processed yet)
      console.log('[rag] Removing task from queue:', taskId)
      this.queue.splice(queueIndex, 1)
      this.activeProcessingTasks.delete(taskId)
    }
  }

  isSourceSupported(type: SourceType, origin: string): boolean {
    try {
      const config: Configuration = loadSettings(this.app)
      const loader = new Loader(config)
      return loader.isParseable(type, origin)
    } catch (error) {
      console.error('[rag] Error checking if file is supported:', error)
      return false
    }
  }

  getBatches(baseId: string): ImportBatch[] {
    const base = this.contents.find(b => b.uuid === baseId)
    return base?.batches.slice() || []
  }

  getBatch(batchId: string): ImportBatch | undefined {
    for (const base of this.contents) {
      const batch = findBatch(base.batches, batchId)
      if (batch) return batch
    }
    return undefined
  }

  async retryFailedFiles(batchId: string): Promise<void> {
    const batch = this.getBatch(batchId)
    if (!batch) return

    const failedFiles = batch.files.filter(f => f.status === 'failed')
    if (failedFiles.length === 0) return

    for (const base of this.contents) {
      if (base.uuid === batch.baseId) {
        resetFailedFiles(base.batches, batchId)
        this.save()
        break
      }
    }

    for (const file of failedFiles) {
      if (batch.sourceType === 'folder') {
        const base = this.contents.find(b => b.uuid === batch.baseId)
        if (!base) continue
        const parentDoc = base.documents.find(d => d.type === 'folder' && d.origin === batch.sourceOrigin)
        if (parentDoc) {
          await this.addChildDocumentSource(batch.baseId, parentDoc.uuid, 'file', file.origin, true, batchId)
        }
      } else {
        await this.addDocumentSource(batch.baseId, 'file', file.origin, true, undefined, batchId)
      }
    }
  }

  async retryFile(baseId: string, batchId: string, fileUuid: string): Promise<void> {
    const base = this.contents.find(b => b.uuid === baseId)
    if (!base) return

    const batch = findBatch(base.batches, batchId)
    if (!batch) return

    const file = batch.files.find(f => f.uuid === fileUuid)
    if (!file || file.status !== 'failed') return

    file.status = 'pending'
    file.error = undefined
    file.indexedChunks = 0
    recalculateBatchStatus(batch)
    this.save()
    emitIpcEventToAll('docrepo-batch-update', batch)

    if (batch.sourceType === 'folder') {
      const parentDoc = base.documents.find(d => d.type === 'folder' && d.origin === batch.sourceOrigin)
      if (parentDoc) {
        await this.addChildDocumentSource(baseId, parentDoc.uuid, 'file', file.origin, true, batchId)
      }
    } else {
      await this.addDocumentSource(baseId, 'file', file.origin, true, undefined, batchId)
    }
  }

  removeBatch(baseId: string, batchId: string): void {
    const base = this.contents.find(b => b.uuid === baseId)
    if (!base) return
    base.batches = base.batches.filter(b => b.id !== batchId)
    this.save()
  }

  async scanForUpdates(callback?: () => void): Promise<void> {

    console.log('[rag] Starting offline change detection scan...')

    // Run asynchronously to avoid blocking app startup
    setImmediate(() => {
      this.doScanForUpdates().finally(() => callback?.())
    })
  }

  async doScanForUpdates(baseId?: string, forceWebRescan = false): Promise<void> {
    try {
      const bases = baseId ? this.contents.filter(b => b.uuid === baseId) : this.contents
      for (const base of bases) {
        try {

          // detect changes and enqueue for processing
          const changes = await base.scanForUpdates(forceWebRescan)
          await this.processUpdates(base, changes)

        } catch (error) {
          console.error(`[rag] Error scanning database ${base.name} for offline changes:`, error)
        }
      }
    } catch (error) {
      console.error('[rag] Error during offline change detection:', error)
    }
  }

  private async processUpdates(
    base: DocumentBaseImpl,
    changes: {
      added: Array<{docSource: DocumentSourceImpl, parentFolder?: DocumentSourceImpl}>,
      modified: DocumentSourceImpl[],
      deleted: DocumentSourceImpl[]
    }
  ): Promise<void> {
    const { added, modified, deleted } = changes

    // Queue deleted documents
    for (const deletedDoc of deleted) {
      await this.removeDocumentSource(base.uuid, deletedDoc.uuid, false)
    }

    // Queue modified documents for re-indexing
    for (const modifiedDoc of modified) {
      // Check if it's a child item in a folder
      let isChildItem = false
      for (const rootDoc of base.documents) {
        if (rootDoc.type === 'folder' && rootDoc.items) {
          if (rootDoc.items.some(item => item.uuid === modifiedDoc.uuid)) {
            await this.updateChildDocumentSource(base.uuid, modifiedDoc.uuid, false)
            isChildItem = true
            break
          }
        }
      }
      if (!isChildItem) {
        await this.updateDocumentSource(base.uuid, modifiedDoc.uuid, false)
      }
    }

    // Queue added documents
    for (const { docSource: addedDoc, parentFolder } of added) {
      if (parentFolder) {
        await this.addChildDocumentSource(base.uuid, parentFolder.uuid, addedDoc.type, addedDoc.origin, false)
      } else {
        await this.addDocumentSource(base.uuid, addedDoc.type, addedDoc.origin, false)
      }
    }
  }

  private async processQueue(): Promise<void> {

    // we are already processing
    if (this.processing) {
      return
    }

    // set the flag
    this.processing = true

    try {

      // empty the queue
      while (this.queue.length > 0) {

        // get the item
        const queueItem = this.queue[0]

        // get the base
        const base = await this.connect(queueItem.baseId)
        if (!base) {
          this.queue.shift()
          continue
        }

        // log
        console.log('[rag] Processing document', queueItem.operation, queueItem.origin)

        // process the document based on operation
        const error = await this.processQueueItem(queueItem, base)

        // remove item from queue and save
        this.queue.shift()
        this.save()

        // notify about the result
        this.notifyQueueItemResult(queueItem, error)

      }

    } catch (error) {
      console.error('[rag] Error processing document', error)
    }

    // done
    this.processing = false
  }

  private async processQueueItem(queueItem: DocumentQueueItem, base: DocumentBaseImpl): Promise<Error | null> {
    try {

      // 1st notify
      emitIpcEventToAll('docrepo-process-item-start', queueItem)

      // update batch: file is now parsing (only for items that go through queue, not child documents)
      if (queueItem.batchId) {
        updateFileStatus(base.batches, queueItem.uuid, 'parsing')
        this.save()
      }

      // then process
      switch (queueItem.operation) {
        case 'add':
          await this.processAddOperation(queueItem, base)
          break
        case 'delete':
          await this.processDeleteOperation(queueItem, base)
          break
        case 'update':
          await this.processUpdateOperation(queueItem, base)
          break
      }

      return null
    } catch (e) {
      console.error(`Error ${queueItem.operation} document`, e)
      await this.handleOperationError(queueItem, base)

      // onDocumentDone is only called for 'add' operations. For 'update' and 'delete',
      // we still need to update the batch status if applicable. But 'add' operations
      // already have onDocumentDone handling this.
      if (queueItem.batchId && queueItem.operation !== 'add') {
        updateFileStatus(base.batches, queueItem.uuid, 'failed', undefined, e instanceof Error ? e.message : String(e))
        this.save()
      }

      return e as Error
    } finally {
      emitIpcEventToAll('docrepo-process-item-done', queueItem)
    }
  }

  private async processAddOperation(queueItem: DocumentQueueItem, base: DocumentBaseImpl): Promise<void> {
    
    // get abort controller for this task
    const abortController = queueItem.taskId ? this.activeProcessingTasks.get(queueItem.taskId) : undefined

    // create onIndexingStart callback for batch tracking (for direct documents)
    const onIndexingStart = queueItem.batchId ? (chunkCount: number) => {
      updateFileStatus(base.batches, queueItem.uuid, 'indexing', chunkCount)
      this.save()
    } : undefined

    // create onIndexingStart callback for batch tracking (for child documents - wrapped by addChildDocuments)
    const onIndexingStartWithFileUuid = queueItem.batchId ? (fileUuid: string, chunkCount: number) => {
      updateFileStatus(base.batches, fileUuid, 'indexing', chunkCount)
      this.save()
    } : undefined

    // create onIndexingProgress callback for batch tracking (for direct documents)
    const onIndexingProgress = queueItem.batchId ? (indexedChunks: number, _totalChunks: number) => {
      void _totalChunks
      updateFileStatus(base.batches, queueItem.uuid, 'indexing', undefined, undefined, indexedChunks)
      this.save()
    } : undefined

    // create onIndexingProgress callback for batch tracking (for child documents - wrapped by addChildDocuments)
    const onIndexingProgressWithFileUuid = queueItem.batchId ? (fileUuid: string, indexedChunks: number, _totalChunks: number) => {
      void _totalChunks
      updateFileStatus(base.batches, fileUuid, 'indexing', undefined, undefined, indexedChunks)
      this.save()
    } : undefined

    // create onChildFileAdded callback for folder batch tracking
    const onChildFileAdded = queueItem.batchId ? (childUuid: string, origin: string) => {
      addFileToBatch(base.batches, queueItem.batchId!, childUuid, origin)
      this.save()
    } : undefined

    // create onDocumentDone callback for batch tracking (both queue items and child documents
    const onDocumentDone = queueItem.batchId ? (fileUuid: string, error?: Error) => {
      if (error) {
        updateFileStatus(base.batches, fileUuid, 'failed', undefined, error.message)
      } else {
        updateFileStatus(base.batches, fileUuid, 'done')
      }
      this.save()
    } : undefined

    if (queueItem.parentDocId) {
      // First, find and add the child to the parent's items if not already there
      const parentDoc = base.documents.find(d => d.uuid === queueItem.parentDocId)
      if (parentDoc) {
        const existingChild = parentDoc.items.find(item => item.uuid === queueItem.uuid)
        if (!existingChild) {
          const childDoc = new DocumentSourceImpl(queueItem.uuid, queueItem.type, queueItem.origin)
          parentDoc.items.push(childDoc)
        }
      }
      await base.processChildDocumentSource(queueItem.uuid, queueItem.type, queueItem.origin, {
        ...queueItem.opts,
        callback: () => this.save(),
        abortSignal: abortController?.signal,
        batchId: queueItem.batchId,
        onIndexingStart: onIndexingStartWithFileUuid,
        onIndexingProgress: onIndexingProgressWithFileUuid,
        onChildFileAdded,
        onDocumentDone,
      })
    } else {
      await base.addDocumentSource(queueItem.uuid, queueItem.type, queueItem.origin, {
        ...queueItem.opts,
        callback: () => this.save(),
        abortSignal: abortController?.signal,
        batchId: queueItem.batchId,
        onIndexingStart,
        onIndexingProgress,
        onChildFileAdded,
        onDocumentDone,
      })
    }
  }

  private async processDeleteOperation(queueItem: DocumentQueueItem, base: DocumentBaseImpl): Promise<void> {
    if (queueItem.parentDocId) {
      await base.deleteChildDocumentSource(queueItem.uuid, () => this.save())
      this.removeChildFromParent(queueItem, base)
    } else {
      await base.deleteDocumentSource(queueItem.uuid, () => this.save())
      this.removeDocumentFromBase(queueItem, base)
    }
  }

  private async processUpdateOperation(queueItem: DocumentQueueItem, base: DocumentBaseImpl): Promise<void> {
    // get abort controller for this task
    const abortController = queueItem.taskId ? this.activeProcessingTasks.get(queueItem.taskId) : undefined

    // For updates, we essentially re-add the document
    if (queueItem.parentDocId) {
      await base.processChildDocumentSource(queueItem.uuid, queueItem.type, queueItem.origin, {
        ...queueItem.opts,
        callback: () => this.save(),
        abortSignal: abortController?.signal
      })
    } else {
      await base.addDocumentSource(queueItem.uuid, queueItem.type, queueItem.origin, {
        ...queueItem.opts,
        callback: () => this.save(),
        abortSignal: abortController?.signal
      })
    }
  }

  private async handleOperationError(queueItem: DocumentQueueItem, base: DocumentBaseImpl): Promise<void> {
    // If there was an error during add operation, remove the document
    if (queueItem.operation === 'add') {
      if (queueItem.parentDocId) {
        // Remove child from parent's items
        this.removeChildFromParent(queueItem, base)
      } else {
        // Remove top-level document from base
        this.removeDocumentFromBase(queueItem, base)
      }
    }

    // If there was an error during delete operation, still clean up in-memory structures
    if (queueItem.operation === 'delete') {
      if (queueItem.parentDocId) {
        this.removeChildFromParent(queueItem, base)
      } else {
        this.removeDocumentFromBase(queueItem, base)
      }
    }
  }

  private removeChildFromParent(queueItem: DocumentQueueItem, base: DocumentBaseImpl): void {
    const parentDoc = base.documents.find(d => d.uuid === queueItem.parentDocId)
    if (parentDoc && parentDoc.items) {
      const childIndex = parentDoc.items.findIndex(item => item.uuid === queueItem.uuid)
      if (childIndex !== -1) {
        parentDoc.items.splice(childIndex, 1)
      }
    }
  }

  private removeDocumentFromBase(queueItem: DocumentQueueItem, base: DocumentBaseImpl): void {
    const docIndex = base.documents.findIndex(doc => doc.uuid === queueItem.uuid)
    if (docIndex !== -1) {
      base.documents.splice(docIndex, 1)
    }
  }

  private notifyQueueItemResult(queueItem: DocumentQueueItem, error: Error | null): void {

    // Clean up abort controller
    if (queueItem.taskId) {
      this.activeProcessingTasks.delete(queueItem.taskId)
    }

    if (error) {

      if (queueItem.fromUserAction) {
        const payload = {
          queueItem,
          error: error.message,
          queueLength: this.queueLength()
        }
        if (queueItem.operation === 'delete') {
          emitIpcEventToAll('docrepo-del-document-error', payload)
        } else {
          emitIpcEventToAll('docrepo-add-document-error', payload)
        }
      }

    } else {

      const payload = {
        queueItem,
        queueLength: this.queueLength()
      }
      if (queueItem.operation === 'delete') {
        emitIpcEventToAll('docrepo-del-document-done', payload)
      } else {
        emitIpcEventToAll('docrepo-add-document-done', payload)
      }

      // Notify listeners about document changes
      if (queueItem.operation === 'delete') {
        this.notifyDocumentRemoved(queueItem.origin)
      } else {
        const docSource = this.getDocumentSource(queueItem.baseId, queueItem.uuid)
        this.notifyDocumentAdded(docSource)
      }
    }
  }

}
