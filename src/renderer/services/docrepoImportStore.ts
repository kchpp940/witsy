
import { reactive, computed } from 'vue'
import { DocumentImportItem, DocRepoImportState, ImportOperation, ProcessingStage, SourceType } from 'types/rag'

const state = reactive<DocRepoImportState>({
  isProcessing: false,
  queueLength: 0,
  activeBases: [],
  activeItems: new Map<string, DocumentImportItem>(),
  currentItem: undefined
})

const isBaseProcessing = (baseId: string): boolean => {
  return state.activeBases.includes(baseId)
}

const isItemProcessing = (itemId: string): boolean => {
  const item = state.activeItems.get(itemId)
  return item?.status === 'processing' || item?.status === 'queued'
}

const getItemStatus = (itemId: string): DocumentImportItem | undefined => {
  return state.activeItems.get(itemId)
}

const getBaseItems = (baseId: string): DocumentImportItem[] => {
  return Array.from(state.activeItems.values()).filter(item => item.baseId === baseId)
}

const addImportItem = (queueItem: {
  uuid: string
  baseId: string
  type: SourceType
  origin: string
  title?: string
  parentDocId?: string
  operation: ImportOperation
  fromUserAction: boolean
  taskId?: string
  retryCount?: number
}): void => {
  const importItem: DocumentImportItem = {
    ...queueItem,
    status: 'queued',
    stage: 'parsing',
    progress: 0,
    totalChunks: 0,
    processedChunks: 0,
    retryCount: queueItem.retryCount ?? 0,
    createdAt: Date.now()
  }
  state.activeItems.set(importItem.uuid, importItem)
  updateDerivedState()
}

const getBatchItems = (parentDocId: string): DocumentImportItem[] => {
  return Array.from(state.activeItems.values()).filter(item => item.parentDocId === parentDocId)
}

const retryItem = (uuid: string): void => {
  const item = state.activeItems.get(uuid)
  if (item) {
    item.status = 'queued'
    item.stage = 'parsing'
    item.progress = 0
    item.error = undefined
    item.retryCount = (item.retryCount || 0) + 1
    item.startedAt = undefined
    item.completedAt = undefined
    updateDerivedState()
  }
}

const updateImportItem = (uuid: string, updates: Partial<DocumentImportItem>): void => {
  const item = state.activeItems.get(uuid)
  if (item) {
    Object.assign(item, updates)
    updateDerivedState()
  }
}

const removeImportItem = (uuid: string): void => {
  state.activeItems.delete(uuid)
  updateDerivedState()
}

const clearCompletedItems = (): void => {
  for (const [uuid, item] of state.activeItems) {
    if (item.status === 'completed' || item.status === 'error' || item.status === 'cancelled') {
      state.activeItems.delete(uuid)
    }
  }
  updateDerivedState()
}

const updateDerivedState = (): void => {
  const items = Array.from(state.activeItems.values())
  const activeItems = items.filter(item => item.status === 'processing' || item.status === 'queued')
  
  state.activeBases = [...new Set(activeItems.map(item => item.baseId))]
  state.isProcessing = activeItems.some(item => item.status === 'processing')
  state.queueLength = activeItems.length
  state.currentItem = items.find(item => item.status === 'processing')
}

const onProcessItemStart = (queueItem: {
  uuid: string
  baseId: string
  type: SourceType
  origin: string
  title?: string
  parentDocId?: string
  operation: ImportOperation
  fromUserAction: boolean
  taskId?: string
  retryCount?: number
}): void => {
  const item = state.activeItems.get(queueItem.uuid)
  if (item) {
    item.status = 'processing'
    item.stage = 'parsing'
    item.startedAt = Date.now()
    if (queueItem.retryCount !== undefined) {
      item.retryCount = queueItem.retryCount
    }
  } else {
    const newItem: DocumentImportItem = {
      ...queueItem,
      status: 'processing',
      stage: 'parsing',
      progress: 0,
      totalChunks: 0,
      processedChunks: 0,
      retryCount: queueItem.retryCount ?? 0,
      createdAt: Date.now(),
      startedAt: Date.now()
    }
    state.activeItems.set(newItem.uuid, newItem)
  }
  updateDerivedState()
}

const onProcessItemDone = (uuid: string, error?: string): void => {
  const item = state.activeItems.get(uuid)
  if (item) {
    item.status = error ? 'error' : 'completed'
    item.stage = 'completed'
    item.progress = 100
    item.completedAt = Date.now()
    if (error) {
      item.error = error
    }
  }
  updateDerivedState()
}

const onProcessItemProgress = (
  uuid: string, 
  stage: ProcessingStage, 
  progress: number, 
  totalChunks?: number, 
  processedChunks?: number,
  totalItems?: number,
  processedItems?: number
): void => {
  const item = state.activeItems.get(uuid)
  if (item) {
    item.stage = stage
    item.progress = progress
    if (totalChunks !== undefined) {
      item.totalChunks = totalChunks
    }
    if (processedChunks !== undefined) {
      item.processedChunks = processedChunks
    }
    if (totalItems !== undefined) {
      item.totalItems = totalItems
    }
    if (processedItems !== undefined) {
      item.processedItems = processedItems
    }
  }
}

const getImportState = (): DocRepoImportState => {
  return state
}

const resetImportState = (): void => {
  state.isProcessing = false
  state.queueLength = 0
  state.activeBases = []
  state.activeItems.clear()
  state.currentItem = undefined
}

export function useDocRepoImportStore() {
  return {
    state,
    isProcessing: computed(() => state.isProcessing),
    queueLength: computed(() => state.queueLength),
    activeBases: computed(() => state.activeBases),
    activeItems: computed(() => state.activeItems),
    currentItem: computed(() => state.currentItem),
    isBaseProcessing,
    isItemProcessing,
    getItemStatus,
    getBaseItems,
    getBatchItems,
    addImportItem,
    updateImportItem,
    removeImportItem,
    clearCompletedItems,
    onProcessItemStart,
    onProcessItemDone,
    onProcessItemProgress,
    retryItem,
    getImportState,
    resetImportState
  }
}
