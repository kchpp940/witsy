
export type SourceType = 'file'|'folder'|'url'|'sitemap'|'text'

// export type DocumentSourceBase = {
//   uuid: string
//   title: string
//   origin: string
// }

// export type DocumentSourceFile = DocumentSourceBase & {
//   type: 'file'
//   lastModified: number
//   fileSize: number
// }

// export type DocumentSourceFolder = DocumentSourceBase & {
//   type: 'folder'
//   items: (DocumentSourceFile|DocumentSourceFolder)[]
// }

// export type DocumentSourceUrl = DocumentSourceBase & {
//   type: 'url'
//   url: string
// }

// export type DocumentSourceText = DocumentSourceBase & {
//   type: 'text'
//   text: string
// }

// export type DocumentSource =  DocumentSourceFile | DocumentSourceFolder | DocumentSourceUrl | DocumentSourceText

export type AddDocumentOptions = {
  title?: string
  skipSizeCheck?: boolean
  callback?: VoidFunction
  abortSignal?: AbortSignal
  batchId?: string
  onIndexingStart?: ((chunkCount: number) => void) | ((fileUuid: string, chunkCount: number) => void)
  onIndexingProgress?: ((indexedChunks: number, totalChunks: number) => void) | ((fileUuid: string, indexedChunks: number, totalChunks: number) => void)
  onChildFileAdded?: (fileUuid: string, origin: string) => void
  onDocumentDone?: (fileUuid: string, error?: Error) => void
}

export type DocumentSource = {
  uuid: string
  type: SourceType
  title: string
  origin: string
  filename: string
  url: string
  lastModified: number
  fileSize: number
  items?: DocumentSource[]
}

export type DocumentMetadata = {
  uuid: string,
  type: SourceType,
  title: string,
  url: string
}

export type DocumentBase = {
  uuid: string
  name: string
  description?: string
  embeddingEngine: string
  embeddingModel: string
  workspaceId: string
  documents: DocumentSource[]
  batches: ImportBatch[]
}

export type DocRepoQueryResponseItem = {
  content: string
  score: number
  rrfScore?: number
  metadata: DocumentSource
}

export type DocRepoQueryResponse = {
  items: DocRepoQueryResponseItem[]
}

export interface DocumentQueueItem {
  uuid: string
  baseId: string
  type: SourceType
  origin: string
  title?: string
  parentDocId?: string
  operation: 'add' | 'update' | 'delete'
  fromUserAction: boolean
  opts?: AddDocumentOptions
  taskId?: string
  batchId?: string
}

export type DocRepoAddDocResponse = {
  queueItem: DocumentQueueItem
  queueLength: number
  error?: string
}

export type BatchFileStatus = 'pending' | 'parsing' | 'indexing' | 'done' | 'failed'

export type BatchFileInfo = {
  uuid: string
  filename: string
  origin: string
  status: BatchFileStatus
  chunkCount: number
  indexedChunks?: number
  error?: string
}

export type ImportBatch = {
  id: string
  baseId: string
  sourceType: SourceType
  sourceOrigin: string
  createdAt: number
  files: BatchFileInfo[]
  status: 'pending' | 'processing' | 'done' | 'partial' | 'failed'
}

export type FileIndexingStartPayload = {
  fileUuid: string
  chunkCount: number
  batchId?: string
}

export interface DocRepoListener {
  onDocumentSourceAdded(source: DocumentSource): void
  onDocumentSourceRemoved(origin: string): void
}
