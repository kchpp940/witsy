import Dialog from '@renderer/utils/dialog'
import { useDocRepoImportStore } from '@services/docrepoImportStore'
import { DocRepoAddDocResponse, DocRepoProcessProgress, DocumentQueueItem } from 'types/rag'
import { onMounted } from 'vue'
import useIpcListener from './ipc_listener'

export function useDocRepoEvents(type?: string) {
  const { onIpcEvent } = useIpcListener()
  const {
    state,
    isProcessing,
    queueLength,
    activeBases,
    activeItems,
    currentItem,
    isBaseProcessing,
    isItemProcessing,
    getItemStatus,
    getBaseItems,
    getBatchItems,
    retryItem,
    onProcessItemStart: handleProcessItemStart,
    onProcessItemDone: handleProcessItemDone,
    onProcessItemProgress: handleProcessItemProgress,
    addImportItem
  } = useDocRepoImportStore()

  const onProcessItemStart = (payload: DocumentQueueItem) => {
    handleProcessItemStart(payload)
  }

  const onProcessItemDone = (payload: DocumentQueueItem) => {
    handleProcessItemDone(payload.uuid)
  }

  const onProcessItemProgress = (payload: DocRepoProcessProgress) => {
    handleProcessItemProgress(
      payload.uuid, 
      payload.stage, 
      payload.progress, 
      payload.totalChunks, 
      payload.processedChunks,
      payload.totalItems,
      payload.processedItems
    )
  }

  const onAddDocDone = (payload: DocRepoAddDocResponse) => {
    if (payload.queueItem) {
      addImportItem(payload.queueItem)
    }
  }

  const onAddDocError = (payload: DocRepoAddDocResponse) => {
    if (payload.queueItem) {
      handleProcessItemDone(payload.queueItem.uuid, payload.error)
    }
    if (type && payload.queueItem?.type === type && payload.error?.length) {
      Dialog.alert(payload.error)
    }
  }

  const onDelDocDone = () => {
  }

  onMounted(() => {
    onIpcEvent('docrepo-process-item-start', onProcessItemStart)
    onIpcEvent('docrepo-process-item-done', onProcessItemDone)
    onIpcEvent('docrepo-process-item-progress', onProcessItemProgress)
    onIpcEvent('docrepo-add-document-done', onAddDocDone)
    onIpcEvent('docrepo-add-document-error', onAddDocError)
    onIpcEvent('docrepo-del-document-done', onDelDocDone)

    window.api.docrepo.getCurrentQueueItem().then((item) => {
      if (item) {
        onProcessItemStart(item)
      }
    })
  })

  return {
    state,
    isProcessing,
    queueLength,
    activeBases,
    activeItems,
    currentItem,
    isBaseProcessing,
    isItemProcessing,
    getItemStatus,
    getBaseItems,
    getBatchItems,
    retryItem
  }
}
