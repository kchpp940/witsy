import { ref, onMounted, watch, Ref } from 'vue'
import { ImportBatch } from 'types/rag'
import useIpcListener from './ipc_listener'

export function useImportBatch(baseId: Ref<string | null>) {

  const { onIpcEvent } = useIpcListener()

  const batches = ref<ImportBatch[]>([])

  const loadBatches = async () => {
    if (!baseId.value) {
      batches.value = []
      return
    }
    try {
      batches.value = await window.api.docrepo.getBatches(baseId.value)
    } catch (error) {
      console.error('Error loading batches:', error)
      batches.value = []
    }
  }

  const findBatchForFile = (fileUuid: string): ImportBatch | undefined => {
    return batches.value.find(batch =>
      batch.files.some(f => f.uuid === fileUuid)
    )
  }

  const findBatchForOrigin = (origin: string): ImportBatch | undefined => {
    return batches.value.find(batch =>
      batch.sourceOrigin === origin
    )
  }

  const onBatchUpdate = (updatedBatch: ImportBatch) => {
    const index = batches.value.findIndex(b => b.id === updatedBatch.id)
    if (index !== -1) {
      batches.value.splice(index, 1, updatedBatch)
    } else {
      batches.value.unshift(updatedBatch)
    }
  }

  const retryBatch = async (batchId: string): Promise<void> => {
    try {
      await window.api.docrepo.retryBatch(batchId)
    } catch (error) {
      console.error('Error retrying batch:', error)
    }
  }

  const retryFile = async (batchId: string, fileUuid: string): Promise<void> => {
    try {
      if (baseId.value) {
        await window.api.docrepo.retryFile(baseId.value, batchId, fileUuid)
      }
    } catch (error) {
      console.error('Error retrying file:', error)
    }
  }

  const removeBatch = async (batchId: string): Promise<void> => {
    try {
      if (baseId.value) {
        await window.api.docrepo.removeBatch(baseId.value, batchId)
        batches.value = batches.value.filter(b => b.id !== batchId)
      }
    } catch (error) {
      console.error('Error removing batch:', error)
    }
  }

  onMounted(() => {
    onIpcEvent('docrepo-batch-update', onBatchUpdate)
    loadBatches()
  })

  watch(baseId, () => {
    loadBatches()
  })

  return {
    batches,
    loadBatches,
    findBatchForFile,
    findBatchForOrigin,
    retryBatch,
    retryFile,
    removeBatch,
  }
}
