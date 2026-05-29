
import path from 'path'
import { ImportBatch, BatchFileInfo, BatchFileStatus, SourceType } from 'types/rag'
import { emitIpcEventToAll } from '../window'

export function createBatch(batches: ImportBatch[], baseId: string, sourceType: SourceType, sourceOrigin: string, fileEntries: Array<{ uuid: string, origin: string }>): ImportBatch {
  const id = crypto.randomUUID()
  const files: BatchFileInfo[] = fileEntries.map(entry => ({
    uuid: entry.uuid,
    filename: path.basename(entry.origin),
    origin: entry.origin,
    status: 'pending' as BatchFileStatus,
    chunkCount: 0,
  }))
  const batch: ImportBatch = {
    id,
    baseId,
    sourceType,
    sourceOrigin,
    createdAt: Date.now(),
    files,
    status: 'pending',
  }
  batches.unshift(batch)
  emitIpcEventToAll('docrepo-batch-update', batch)
  return batch
}

export function findBatch(batches: ImportBatch[], batchId: string): ImportBatch | undefined {
  return batches.find(b => b.id === batchId)
}

export function findBatchByFileUuid(batches: ImportBatch[], fileUuid: string): ImportBatch | undefined {
  return batches.find(b => b.files.some(f => f.uuid === fileUuid))
}

export function updateFileStatus(batches: ImportBatch[], fileUuid: string, status: BatchFileStatus, chunkCount?: number, error?: string, indexedChunks?: number): ImportBatch | undefined {
  const batch = findBatchByFileUuid(batches, fileUuid)
  if (!batch) return undefined

  const file = batch.files.find(f => f.uuid === fileUuid)
  if (!file) return undefined

  file.status = status
  if (chunkCount !== undefined) {
    file.chunkCount = chunkCount
  }
  if (error !== undefined) {
    file.error = error
  }
  if (indexedChunks !== undefined) {
    file.indexedChunks = indexedChunks
  }

  recalculateBatchStatus(batch)
  emitIpcEventToAll('docrepo-batch-update', batch)
  return batch
}

export function addFileToBatch(batches: ImportBatch[], batchId: string, fileUuid: string, origin: string): ImportBatch | undefined {
  const batch = findBatch(batches, batchId)
  if (!batch) return undefined

  if (!batch.files.some(f => f.uuid === fileUuid)) {
    batch.files.push({
      uuid: fileUuid,
      filename: path.basename(origin),
      origin,
      status: 'pending',
      chunkCount: 0,
    })
    recalculateBatchStatus(batch)
    emitIpcEventToAll('docrepo-batch-update', batch)
  }
  return batch
}

export function resetFailedFiles(batches: ImportBatch[], batchId: string): ImportBatch | undefined {
  const batch = findBatch(batches, batchId)
  if (!batch) return undefined

  for (const file of batch.files) {
    if (file.status === 'failed') {
      file.status = 'pending'
      file.error = undefined
    }
  }
  recalculateBatchStatus(batch)
  emitIpcEventToAll('docrepo-batch-update', batch)
  return batch
}

export function getFailedFiles(batches: ImportBatch[], batchId: string): BatchFileInfo[] {
  const batch = findBatch(batches, batchId)
  return batch?.files.filter(f => f.status === 'failed') || []
}

export function recalculateBatchStatus(batch: ImportBatch): void {
  const total = batch.files.length
  if (total === 0) {
    batch.status = 'done'
    return
  }

  const done = batch.files.filter(f => f.status === 'done').length
  const failed = batch.files.filter(f => f.status === 'failed').length
  const pending = batch.files.filter(f => f.status === 'pending').length
  const processing = total - done - failed - pending

  if (done === total) {
    batch.status = 'done'
  } else if (failed === total) {
    batch.status = 'failed'
  } else if (done + failed === total) {
    batch.status = failed > 0 ? 'partial' : 'done'
  } else if (processing > 0 || (done > 0 && pending > 0)) {
    batch.status = 'processing'
  } else if (pending > 0) {
    batch.status = 'pending'
  } else {
    batch.status = 'partial'
  }
}
