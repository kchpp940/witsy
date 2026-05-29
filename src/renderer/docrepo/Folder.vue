<template>
  <ModalDialog id="folder-contents" ref="dialog" >
    <template #header>
      {{ title }}
    </template>
    <template #body>
      <div class="sticky-table-container">
        <table class="table-plain folder-table">
          <thead>
            <tr>
              <th>{{ t('common.filename') }}</th>
              <th>{{ t('common.path') }}</th>
              <th>{{ t('docRepo.batch.statusLabel') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="file in files" :key="file.path">
              <td>{{ file.filename }}</td>
              <td>{{ file.relativePath }}</td>
              <td class="status-cell">
                <template v-if="getFileStatus(file)">
                  <div 
                    class="tag batch-status" 
                    :class="`batch-${getFileStatus(file).status}`"
                    v-tooltip="{ text: getFileStatusTooltip(file), position: 'left' }"
                  >
                    <component :is="getStatusIcon(getFileStatus(file).status)" class="batch-icon" />
                    <span class="status-text">
                      <template v-if="getFileStatus(file).status === 'indexing' && getFileStatus(file).indexedChunks !== undefined">
                        {{ getStatusText(getFileStatus(file).status) }} ({{ getFileStatus(file).indexedChunks }}/{{ getFileStatus(file).chunkCount }})
                      </template>
                      <template v-else-if="getFileStatus(file).status === 'done'">
                        {{ getStatusText(getFileStatus(file).status) }} ({{ getFileStatus(file).chunkCount }} {{ t('docRepo.batch.chunks') }})
                      </template>
                      <template v-else>
                        {{ getStatusText(getFileStatus(file).status) }}
                      </template>
                    </span>
                  </div>
                  <div v-if="getFileStatus(file).status === 'indexing' && getFileStatus(file).chunkCount > 0" class="file-progress-row">
                    <div class="progress-bar-small">
                      <div class="progress-fill" :style="{ width: `${getFileProgressPercent(getFileStatus(file))}%` }"></div>
                    </div>
                    <span class="progress-text-small">{{ Math.round(getFileProgressPercent(getFileStatus(file))) }}%</span>
                  </div>
                  <div v-if="getFileStatus(file).error" class="file-error">
                    <AlertCircleIcon class="error-icon" />
                    <span class="error-text">{{ getFileStatus(file).error }}</span>
                    <button 
                      class="btn-icon retry-btn"
                      @click.stop="onRetryFile(file)"
                      :disabled="isRetrying(file.uuid)"
                    >
                      <RefreshCwIcon :class="{ spinning: isRetrying(file.uuid) }" />
                    </button>
                  </div>
                </template>
                <div class="tag success" v-else>{{ t('docRepo.status.done') }}</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
    <template #footer>
      <div class="buttons">
        <button @click="onClose" formnovalidate>{{ t('common.close') }}</button>
      </div>
    </template>
  </ModalDialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { DocumentSource } from 'types/rag'
import { t } from '@services/i18n'
import ModalDialog from '@components/ModalDialog.vue'
import { useImportBatch } from '@composables/useImportBatch'
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  ClockIcon,
  LoaderIcon,
  RefreshCwIcon,
  XCircleIcon,
} from 'lucide-vue-next'

// Props
const props = defineProps({
  folder: {
    type: Object as () => DocumentSource | null,
  },
  baseId: {
    type: String,
    default: null,
  }
})

const dialog = ref(null)

const emit = defineEmits(['close'])

// use import batch composable
const baseIdRef = computed(() => props.baseId)
const { batches, retryFile } = useImportBatch(baseIdRef)

// track retrying files
const retryingFiles = ref<Set<string>>(new Set())

// Computed
const title = computed(() => {
  return props.folder?.filename || ''
})

const files = computed(() => {
  if (!props.folder || props.folder.type !== 'folder') return []
  return extractFolderFiles(props.folder)
})

// Status helpers
const getFileStatus = (file: { uuid: string, path: string }) => {
  if (!props.baseId) return null
  for (const batch of batches.value) {
    const batchFile = batch.files.find(f => f.uuid === file.uuid || f.origin === file.path)
    if (batchFile) {
      return batchFile
    }
  }
  return null
}

const getFileStatusTooltip = (file: { uuid: string, path: string }) => {
  const status = getFileStatus(file)
  if (!status) return ''
  if (status.error) {
    return `${t(`docRepo.batch.status.${status.status}`)}: ${status.error}`
  }
  return t(`docRepo.batch.status.${status.status}`)
}

const getStatusIcon = (status: string) => {
  switch (status) {
    case 'pending': return ClockIcon
    case 'parsing': return LoaderIcon
    case 'indexing': return LoaderIcon
    case 'done': return CheckCircle2Icon
    case 'failed': return XCircleIcon
    default: return ClockIcon
  }
}

const getStatusText = (status: string) => {
  return t(`docRepo.batch.status.${status}`)
}

const isRetrying = (uuid: string) => retryingFiles.value.has(uuid)

const getFileProgressPercent = (file: { chunkCount: number, indexedChunks?: number }): number => {
  if (file.chunkCount === 0) return 0
  const indexed = file.indexedChunks ?? 0
  return (indexed / file.chunkCount) * 100
}

// Methods
const show = () => {
  dialog.value?.show()
}

const close = () => {
  dialog.value?.close()
}

const onClose = () => {
  close()
}

const onRetryFile = async (file: { uuid: string, path: string }) => {
  if (!props.baseId) return

  // Find which batch this file belongs to
  for (const batch of batches.value) {
    const batchFile = batch.files.find(f => f.uuid === file.uuid || f.origin === file.path)
    if (batchFile && batchFile.status === 'failed') {
      retryingFiles.value.add(file.uuid)
      try {
        await retryFile(batch.id, file.uuid)
      } finally {
        retryingFiles.value.delete(file.uuid)
      }
      break
    }
  }
}

const extractFolderFiles = (folder: DocumentSource): Array<{ filename: string, relativePath: string, path: string, uuid: string }> => {
  if (folder.type !== 'folder') return []

  const results: Array<{ filename: string, relativePath: string, path: string, uuid: string }> = []

  // Helper functions for path operations
  const getBasename = (fullPath: string): string => {
    const parts = fullPath.replace(/\\/g, '/').split('/')
    return parts[parts.length - 1] || ''
  }

  const getDirname = (fullPath: string): string => {
    const parts = fullPath.replace(/\\/g, '/').split('/')
    parts.pop() // remove filename
    return parts.join('/')
  }

  const getRelativePath = (from: string, to: string): string => {
    const fromParts = from.replace(/\\/g, '/').split('/').filter(p => p)
    const toParts = to.replace(/\\/g, '/').split('/').filter(p => p)

    // Find common prefix
    let i = 0
    while (i < fromParts.length && i < toParts.length && fromParts[i] === toParts[i]) {
      i++
    }

    // Calculate relative path
    const upLevels = fromParts.length - i
    const downPath = toParts.slice(i)

    if (upLevels === 0 && downPath.length === 0) {
      return '.'
    }

    const result = [...Array(upLevels).fill('..'), ...downPath].join('/')
    return result || '.'
  }

  const processItem = (item: DocumentSource, basePath: string) => {
    if (item.type === 'file') {
      const fullPath = item.origin
      const dirPath = getDirname(fullPath)
      const relativePath = getRelativePath(basePath, dirPath)
      const filename = getBasename(fullPath)
      results.push({
        filename,
        relativePath,
        path: fullPath,
        uuid: item.uuid,
      })
    } else if (item.type === 'folder' && item.items) {
      // Recursively process folder contents
      item.items.forEach(subItem => processItem(subItem, basePath))
    }
  }

  if (folder.items) {
    folder.items.forEach(item => processItem(item, folder.origin))
  }

  return results.sort((a, b) => a.relativePath.localeCompare(b.relativePath) || a.filename.localeCompare(b.filename))
}

// Expose methods
defineExpose({
  show,
})

</script>

<style>

#folder-contents .modal-popup {
  width: 60rem;
  max-width: 60rem;
}

.folder-table th:last-child,
.folder-table td:last-child {
  width: 30%;
  min-width: 16rem;
}

.status-cell {
  white-space: nowrap;
}

.file-progress-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.25rem;
  width: 100%;
}

.progress-bar-small {
  flex: 1;
  height: 4px;
  background: var(--color-surface-base);
  border-radius: 0.25rem;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--color-primary);
  border-radius: 0.25rem;
  transition: width 0.3s ease;
}

.progress-text-small {
  font-size: 0.75rem;
  color: var(--color-on-surface-variant);
  font-weight: var(--font-weight-medium);
  min-width: 2.5rem;
  text-align: right;
}

.file-error {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  margin-top: 0.25rem;
  padding: 0.25rem 0.5rem;
  background-color: var(--color-error-container);
  color: var(--color-on-error-container);
  border-radius: 4px;
  font-size: 0.875rem;
}

.error-icon {
  width: 1rem;
  height: 1rem;
  flex-shrink: 0;
}

.error-text {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.retry-btn {
  padding: 0.125rem;
  margin: -0.125rem;
  border: none;
  background: transparent;
  color: var(--color-on-error-container);
  cursor: pointer;
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.retry-btn:hover:not(:disabled) {
  background-color: rgba(255, 255, 255, 0.1);
}

.retry-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.spinning {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

</style>
