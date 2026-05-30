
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

export type ProcessingStage = 'parsing' | 'splitting' | 'embedding' | 'storing' | 'completed'

export interface ProcessingProgress {
  stage: ProcessingStage
  progress: number
  totalChunks?: number
  processedChunks?: number
  totalItems?: number
  processedItems?: number
  childUuid?: string
  childOrigin?: string
  childType?: SourceType
  childTitle?: string
}

export type AddDocumentOptions = {
  title?: string
  skipSizeCheck?: boolean
  callback?: VoidFunction
  abortSignal?: AbortSignal
  onProgress?: (progress: ProcessingProgress) => void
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
}

export type DocRepoAddDocResponse = {
  queueItem: DocumentQueueItem
  queueLength: number
  error?: string
}

export type DocRepoProcessProgress = {
  uuid: string
  baseId: string
  stage: ProcessingStage
  progress: number
  totalChunks?: number
  processedChunks?: number
  totalItems?: number
  processedItems?: number
}

export interface DocRepoListener {
  onDocumentSourceAdded(source: DocumentSource): void
  onDocumentSourceRemoved(origin: string): void
}

export type ImportStatus = 'idle' | 'queued' | 'processing' | 'completed' | 'error' | 'cancelled'

export type ImportOperation = 'add' | 'update' | 'delete'

export interface DocumentImportItem {
  uuid: string
  baseId: string
  type: SourceType
  origin: string
  title?: string
  parentDocId?: string
  operation: ImportOperation
  status: ImportStatus
  stage: ProcessingStage
  progress: number
  totalChunks: number
  processedChunks: number
  totalItems?: number
  processedItems?: number
  error?: string
  taskId?: string
  fromUserAction: boolean
  retryCount: number
  createdAt: number
  startedAt?: number
  completedAt?: number
}

export interface DocRepoImportState {
  isProcessing: boolean
  queueLength: number
  activeBases: string[]
  activeItems: Map<string, DocumentImportItem>
  currentItem?: DocumentImportItem
}
