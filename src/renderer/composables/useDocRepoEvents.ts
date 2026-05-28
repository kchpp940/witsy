import Dialog from '@renderer/utils/dialog'
import { DocRepoAddDocResponse, DocumentQueueItem } from 'types/rag'
import { onMounted, ref } from 'vue'
import useIpcListener from './ipc_listener'

export function useDocRepoEvents(type: string) {

  const { onIpcEvent } = useIpcListener()

  const loading = ref(false)
  const processingItems = ref<string[]>([])
  const processingItemCounts = ref<Map<string, number>>(new Map())
  const processingParentIds = ref<string[]>([])
  const processingParentCounts = ref<Map<string, number>>(new Map())
  const processingBases = ref<string[]>([])
  const processingBaseCounts = ref<Map<string, number>>(new Map())

  const onProcessItemStart = (payload: DocumentQueueItem) => {
    const count = processingItemCounts.value.get(payload.uuid) ?? 0
    processingItemCounts.value.set(payload.uuid, count + 1)
    if (count === 0) {
      processingItems.value.push(payload.uuid)
    }
    if (payload.parentDocId) {
      const parentCount = processingParentCounts.value.get(payload.parentDocId) ?? 0
      processingParentCounts.value.set(payload.parentDocId, parentCount + 1)
      if (parentCount === 0 && !processingParentIds.value.includes(payload.parentDocId)) {
        processingParentIds.value.push(payload.parentDocId)
      }
    }
    const baseCount = processingBaseCounts.value.get(payload.baseId) ?? 0
    processingBaseCounts.value.set(payload.baseId, baseCount + 1)
    if (baseCount === 0 && !processingBases.value.includes(payload.baseId)) {
      processingBases.value.push(payload.baseId)
    }
  }

  const onProcessItemDone = (payload: DocumentQueueItem) => {
    const count = processingItemCounts.value.get(payload.uuid) ?? 1
    if (count <= 1) {
      processingItemCounts.value.delete(payload.uuid)
      processingItems.value = processingItems.value.filter(id => id !== payload.uuid)
    } else {
      processingItemCounts.value.set(payload.uuid, count - 1)
    }
    if (payload.parentDocId) {
      const parentCount = processingParentCounts.value.get(payload.parentDocId) ?? 1
      if (parentCount <= 1) {
        processingParentCounts.value.delete(payload.parentDocId)
        processingParentIds.value = processingParentIds.value.filter(id => id !== payload.parentDocId)
      } else {
        processingParentCounts.value.set(payload.parentDocId, parentCount - 1)
      }
    }
    const baseCount = processingBaseCounts.value.get(payload.baseId) ?? 1
    if (baseCount <= 1) {
      processingBaseCounts.value.delete(payload.baseId)
      processingBases.value = processingBases.value.filter(id => id !== payload.baseId)
    } else {
      processingBaseCounts.value.set(payload.baseId, baseCount - 1)
    }
  }

  const updateLoading = (queueLength: number) => {
    loading.value = queueLength > 0
  }

  const onAddDocDone = (payload: DocRepoAddDocResponse) => {
    updateLoading(payload.queueLength)
  }

  const onAddDocError = (payload: DocRepoAddDocResponse) => {
    updateLoading(payload.queueLength)
    if (payload.queueItem?.fromUserAction && payload.queueItem?.type === type && payload.error?.length) {
      Dialog.alert(payload.error)
    }
  }

  const onDelDocDone = (payload: DocRepoAddDocResponse) => {
    updateLoading(payload.queueLength)
  }

  const onDelDocError = (payload: DocRepoAddDocResponse) => {
    updateLoading(payload.queueLength)
  }

  const onTaskCancelled = (payload: DocRepoAddDocResponse) => {
    updateLoading(payload.queueLength)
  }

  onMounted(() => {
    onIpcEvent('docrepo-process-item-start', onProcessItemStart)
    onIpcEvent('docrepo-process-item-done', onProcessItemDone)
    onIpcEvent('docrepo-add-document-done', onAddDocDone)
    onIpcEvent('docrepo-add-document-error', onAddDocError)
    onIpcEvent('docrepo-del-document-done', onDelDocDone)
    onIpcEvent('docrepo-del-document-error', onDelDocError)
    onIpcEvent('docrepo-task-cancelled', onTaskCancelled)

    window.api.docrepo.getCurrentQueueItem().then((item) => {
      if (item) {
        onProcessItemStart(item)
      }
    })
  })

  return {
    loading,
    processingItems,
    processingParentIds,
    processingBases
  }
}
