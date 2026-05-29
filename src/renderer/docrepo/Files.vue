<template>
  <div class="documents panel">
    <div class="panel-header" @click="togglePanel">
      <label>
        {{ t('common.documents') }}
        <div class="tag info">{{ documentCount() }}</div>
        <div class="subtitle">{{ t('docRepo.file.help.formats') }}</div>
      </label>
      <div class="icon"><ChevronDownIcon /></div>
    </div>
    <div class="panel-body" v-if="files.length">
      <template v-for="doc in files" :key="doc.uuid">
        <div class="panel-item">
          <div class="icon leading"><Component :is="docIcon(doc)" /></div>
          <div class="info">
            <div class="text">{{ doc.filename }}</div>
            <div class="subtext" v-if="doc.type === 'folder'">{{ t('docRepo.list.documentsCount', { count: docSourceCount(doc) } ) }}</div>
            <div class="subtext" v-else>{{ filesize(doc.fileSize) }}</div>
          </div>
          <div class="actions">
            <template v-if="processingItems.includes(doc.uuid)">
              <div class="tag info">
                {{ t('docRepo.status.wip') }}
              </div>
            </template>
            <template v-else>
              <div 
                class="tag batch-status" 
                :class="`batch-${getBatchStatus(doc)}`"
                v-if="getBatchForDoc(doc)"
                v-tooltip="{ text: t('docRepo.batch.tooltip.viewDetails'), position: 'left' }"
                @click.stop="onViewBatchDetails(doc)"
              >
                <component :is="getBatchStatusIcon(doc)" class="batch-icon" />
                <span class="batch-status-text">
                  <template v-if="getBatchStatus(doc) === 'indexing' && getBatchFile(doc)?.indexedChunks !== undefined">
                    {{ getBatchStatusText(doc) }} ({{ getBatchFile(doc).indexedChunks }}/{{ getBatchFile(doc).chunkCount }})
                  </template>
                  <template v-else-if="getBatchStatus(doc) === 'done'">
                    {{ getBatchStatusText(doc) }} ({{ getBatchFile(doc).chunkCount }} {{ t('docRepo.batch.chunks') }})
                  </template>
                  <template v-else>
                    {{ getBatchStatusText(doc) }}
                  </template>
                </span>
              </div>
              <div class="tag success" v-else>{{ t('docRepo.status.done') }}</div>
            </template>
            <SearchIcon
              :style="{ visibility: doc.type === 'folder' ? 'visible' : 'hidden' }"
              class="icon view-contents"
              v-tooltip="{ text: t('docRepo.view.tooltips.viewContents'), position: 'left' }"
              @click="onViewFolderContents(doc)"
            />
            <FolderIcon
              v-if="doc.type === 'file' || doc.type === 'folder'"
              class="icon open-in-explorer"
              v-tooltip="{ text: t('docRepo.view.tooltips.openInExplorer'), position: 'left' }"
              @click="onOpenInExplorer(doc)"
            />
            <Trash2Icon v-if="!processingItems.includes(doc.uuid)"
              class="icon remove"
              v-tooltip="{ text: t('common.delete'), position: 'left' }"
              @click="onDelDoc(doc)"
            />
            <SquareIcon v-else
              class="icon cancel-task"
              v-tooltip="{ text: t('common.cancel'), position: 'left' }"
              @click="onCancelTask(doc)"
            />
          </div>
        </div>
      </template>
    </div>
    <div class="panel-empty" v-else>
      {{ t('docRepo.view.noDocuments') }}
    </div>
    <div class="panel-footer">
      <button name="addDocs" class="secondary" @click="onAddFiles"><FilePlusIcon /> {{ t('docRepo.view.tooltips.addFile') }}</button>
      <button name="addFolder" class="secondary" @click="onAddFolder"><FolderPlusIcon /> {{ t('docRepo.view.tooltips.addFolder') }}</button>
    </div>
    <Folder ref="folderRef" :folder="selectedFolder" :base-id="selectedRepo.uuid" @close="selectedFolder = null" />
    <ImportBatchDetails 
      ref="batchDetailsRef" 
      :batch="selectedBatch" 
      :base-id="selectedRepo.uuid"
      @close="selectedBatch = null"
      @retry="onRetryBatch"
    />
  </div>
</template>

<script setup lang="ts">
import { filesize } from 'filesize'
import { 
  AlertCircleIcon, 
  CheckCircle2Icon, 
  ChevronDownIcon, 
  ClockIcon, 
  FileIcon, 
  FileImageIcon, 
  FilePlusIcon, 
  FileSpreadsheetIcon, 
  FileTextIcon, 
  FolderIcon, 
  FolderPlusIcon, 
  LoaderIcon,
  SearchIcon, 
  SquareIcon, 
  Trash2Icon, 
  XCircleIcon,
  XIcon 
} from 'lucide-vue-next'
import { extensionToMimeType } from 'multi-llm-ts'
import { computed, ref } from 'vue'
import Dialog from '@renderer/utils/dialog'
import { togglePanel } from '@renderer/utils/panel'
import { useDocRepoEvents } from '@composables/useDocRepoEvents'
import { useImportBatch } from '@composables/useImportBatch'
import { t } from '@services/i18n'
import { store } from '@services/store'
import { DocumentBase, DocumentSource, ImportBatch } from 'types/rag'
import Folder from './Folder.vue'
import ImportBatchDetails from './ImportBatchDetails.vue'

// props
const props = defineProps<{
  selectedRepo: DocumentBase
}>()

// use composable for IPC events
const { loading, processingItems } = useDocRepoEvents('file')

// use import batch composable
const currentRepoId = computed(() => props.selectedRepo?.uuid ?? null)
const { batches, findBatchForOrigin, retryBatch } = useImportBatch(currentRepoId)

// internal state
const folderRef = ref<InstanceType<typeof Folder> | null>(null)
const batchDetailsRef = ref<InstanceType<typeof ImportBatchDetails> | null>(null)
const selectedFolder = ref<DocumentSource | null>(null)
const selectedBatch = ref<ImportBatch | null>(null)
const taskIds = ref<Map<string, string>>(new Map()) // Map doc.uuid to taskId

const files = computed(() => {
  return props.selectedRepo.documents.filter(doc => ['file', 'folder'].includes(doc.type))
})

const docSourceCount = (source: DocumentSource): number => {
  return (source.type === 'folder' ? 0 : 1) + (source.items?.reduce((acc, item) => acc + docSourceCount(item), 0) ?? 0)
}

const documentCount = (): number => {
  return files.value.reduce((acc, doc) => acc + docSourceCount(doc), 0)
}

const docIcon = (doc: DocumentSource) => {
  if (doc.type === 'file') {
    const mimeType = extensionToMimeType(doc.filename.split('.').pop() ?? '')
    if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      return FileTextIcon
    } else if (mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
      return FileSpreadsheetIcon
    } else if (mimeType === 'application/vnd.openxmlformats-officedocument.presentationml.presentation') {
      return FileImageIcon
    } else if (mimeType === 'application/pdf') {
      return FileTextIcon
    } else {
      return FileTextIcon
    }
  } else if (doc.type === 'folder') {
    return FolderIcon
  }
  return FileIcon
}

const getBatchForDoc = (doc: DocumentSource): ImportBatch | undefined => {
  return findBatchForOrigin(doc.origin)
}

const getBatchFile = (doc: DocumentSource) => {
  const batch = getBatchForDoc(doc)
  if (!batch) return null
  return batch.files.find(f => f.origin === doc.origin) || null
}

const getBatchStatus = (doc: DocumentSource): string => {
  const batch = getBatchForDoc(doc)
  return batch?.status ?? 'done'
}

const getBatchStatusIcon = (doc: DocumentSource) => {
  const status = getBatchStatus(doc)
  switch (status) {
    case 'pending': return ClockIcon
    case 'processing': return LoaderIcon
    case 'done': return CheckCircle2Icon
    case 'partial': return AlertCircleIcon
    case 'failed': return XCircleIcon
    default: return CheckCircle2Icon
  }
}

const getBatchStatusText = (doc: DocumentSource): string => {
  const batch = getBatchForDoc(doc)
  if (!batch) return t('docRepo.status.done')
  const failedCount = batch.files.filter(f => f.status === 'failed').length
  const doneCount = batch.files.filter(f => f.status === 'done').length
  if (batch.status === 'partial' || batch.status === 'failed') {
    return `${failedCount} ${t('docRepo.batch.failedShort')}`
  }
  if (batch.status === 'processing') {
    return `${doneCount}/${batch.files.length}`
  }
  if (batch.status === 'done') {
    return `${doneCount} ${t('docRepo.batch.doneShort')}`
  }
  return t(`docRepo.batch.status.${batch.status}`)
}

const onViewBatchDetails = (doc: DocumentSource) => {
  const batch = getBatchForDoc(doc)
  if (batch) {
    selectedBatch.value = batch
    batchDetailsRef.value?.show()
  }
}

const onRetryBatch = async (batchId: string) => {
  try {
    await retryBatch(batchId)
  } catch (error) {
    console.error('Error retrying batch:', error)
  }
}

const onAddFiles = async () => {
  if (!props.selectedRepo) return
  const files = window.api.file.pickFile({ multiselection: true }) as string[]
  if (!files) return

  // Check if all files are supported
  const unsupportedFiles: string[] = []
  for (const file of files) {
    if (!window.api.docrepo.isSourceSupported('file', file)) {
      unsupportedFiles.push(file)
    }
  }

  // Show error for unsupported files
  if (unsupportedFiles.length > 0) {
    const fileNames = unsupportedFiles.map(f => f.split('/').pop() || f)
    Dialog.show({
      title: t('docRepo.file.error.formatNotSupported.title'),
      html: fileNames.join('<br/>')
    })
    return
  }

  // Check file sizes
  let skipSizeCheck = false
  const maxSizeBytes = (store.config.rag.maxDocumentSizeMB ?? 16) * 1024 * 1024
  const filesTooLarge: string[] = []
  for (const file of files) {
    const stats = window.api.file.stats(file)
    if (stats && stats.size > maxSizeBytes) {
      filesTooLarge.push(file)
    }
  }

  // Show confirmation for large files
  if (filesTooLarge.length > 0) {
    const fileNames = filesTooLarge.map(f => f.split('/').pop() || f)
    const result = await Dialog.show({
      target: document.querySelector('.docrepos'),
      title: t('docRepo.file.error.fileTooLarge.title'),
      html: t('docRepo.file.error.fileTooLarge.text', { files: fileNames.join('<br/>') }),
      confirmButtonText: t('common.continue'),
      showCancelButton: true,
    })
    if (!result.isConfirmed) {
      return
    }
    skipSizeCheck = true
  }

  loading.value = true
  try {
    // Don't await - let documents be added to queue asynchronously
    // The UI will be updated via IPC events when processing completes
    for (const file of files) {
      const promise = window.api.docrepo.addDocument(props.selectedRepo.uuid, 'file', file, { skipSizeCheck })
      promise.then(taskId => {
        // Store task ID for this file
        // Map by origin (file path) since we don't have doc.uuid yet
        taskIds.value.set(file, taskId)
      }).catch(error => {
        console.error('Error adding file:', error)
      })
    }
  } catch (error) {
    console.error('Error adding files:', error)
    loading.value = false
  }
}

const onAddFolder = async () => {
  if (!props.selectedRepo) return
  const folder = window.api.file.pickDirectory()
  if (!folder) return
  loading.value = true
  try {
    // Don't await - let folder be added to queue asynchronously
    // The UI will be updated via IPC events when processing completes
    const promise = window.api.docrepo.addDocument(props.selectedRepo.uuid, 'folder', folder)
    promise.then(taskId => {
      // Store task ID for this folder
      taskIds.value.set(folder, taskId)
    }).catch(error => {
      console.error('Error adding folder:', error)
    })
  } catch (error) {
    console.error('Error adding folder:', error)
    loading.value = false
  }
}

const onDelDoc = (doc: DocumentSource) => {
  Dialog.show({
    target: document.querySelector('.docrepos'),
    title: t('common.confirmation.deleteDocument'),
    text: t('common.confirmation.cannotUndo'),
    confirmButtonText: t('common.delete'),
    showCancelButton: true,
  }).then(async (result) => {
    if (result.isConfirmed) {
      loading.value = true
      try {
        await window.api.docrepo.removeDocument(props.selectedRepo.uuid, doc.uuid)
      } catch (error) {
        console.error('Error removing document:', error)
        loading.value = false
      }
    }
  })
}

const onOpenInExplorer = (doc: DocumentSource) => {
  if (doc.type === 'file' || doc.type === 'folder') {
    window.api.file.openInExplorer(doc.origin)
  }
}

const onViewFolderContents = (doc: DocumentSource) => {
  if (doc.type !== 'folder') return
  selectedFolder.value = doc
  folderRef.value?.show()
}

const onCancelTask = async (doc: DocumentSource) => {
  const taskId = taskIds.value.get(doc.origin)
  if (taskId) {
    try {
      await window.api.docrepo.cancelTask(taskId)
      taskIds.value.delete(doc.origin)
    } catch (error) {
      console.error('Error cancelling task:', error)
    }
  }
}

</script>

<style scoped>

.batch-status {
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 0.375rem;
  transition: all 0.2s ease;
}

.batch-status:hover {
  transform: scale(1.02);
}

.batch-icon {
  width: 1rem;
  height: 1rem;
}

.batch-pending { color: var(--color-on-surface-variant); background: var(--color-surface-base); }
.batch-processing { color: var(--color-primary); background: var(--color-primary-container); }
.batch-done { color: var(--color-success); background: var(--color-success-container); }
.batch-partial { color: var(--color-warning); background: var(--color-warning-container); }
.batch-failed { color: var(--color-error); background: var(--color-error-container); }

.batch-processing .batch-icon {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

</style>
