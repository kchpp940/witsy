<template>
  <ModalDialog id="import-batch-details" ref="dialog" width="56rem">
    <template #header>
      <div class="batch-header">
        <div>
          <span class="batch-source-type" v-if="batch">
            {{ batch.sourceType === 'folder' ? t('docRepo.batch.sourceType.folder') : t('docRepo.batch.sourceType.file') }}
          </span>
          {{ sourceName }}
        </div>
        <component :is="statusIcon" class="batch-status-icon" :class="batchStatusClass" />
      </div>
    </template>
    <template #body>
      <div v-if="batch" class="batch-details">
        <div class="batch-summary">
          <div class="summary-item">
            <label>{{ t('docRepo.batch.summary.startedAt') }}</label>
            <span>{{ formatDate(batch.createdAt) }}</span>
          </div>
          <div class="summary-item">
            <label>{{ t('docRepo.batch.summary.status') }}</label>
            <span :class="batchStatusClass">{{ t(`docRepo.batch.status.${batch.status}`) }}</span>
          </div>
          <div class="summary-item">
            <label>{{ t('docRepo.batch.summary.progress') }}</label>
            <span>{{ doneCount }}/{{ batch.files.length }} {{ t('docRepo.batch.summary.filesDone') }}</span>
          </div>
          <div class="summary-item" v-if="failedCount > 0">
            <label>{{ t('docRepo.batch.summary.failed') }}</label>
            <span class="status-failed">{{ failedCount }} {{ t('docRepo.batch.summary.files') }}</span>
          </div>
        </div>

        <div class="progress-bar-container" v-if="batch.files.length > 0">
          <div class="progress-bar">
            <div class="progress-fill" :style="{ width: `${progressPercent}%` }"></div>
          </div>
          <span class="progress-text">{{ Math.round(progressPercent) }}%</span>
        </div>

        <div class="batch-files-header">
          <span>{{ t('docRepo.batch.files.title') }}</span>
          <div class="file-status-legend">
            <span class="legend-item"><span class="status-dot status-pending"></span>{{ t('docRepo.batch.status.pending') }}</span>
            <span class="legend-item"><span class="status-dot status-parsing"></span>{{ t('docRepo.batch.status.parsing') }}</span>
            <span class="legend-item"><span class="status-dot status-indexing"></span>{{ t('docRepo.batch.status.indexing') }}</span>
            <span class="legend-item"><span class="status-dot status-done"></span>{{ t('docRepo.batch.status.done') }}</span>
            <span class="legend-item"><span class="status-dot status-failed"></span>{{ t('docRepo.batch.status.failed') }}</span>
          </div>
        </div>

        <div class="batch-files-list">
          <div v-for="file in sortedFiles" :key="file.uuid" class="batch-file-item">
            <div class="file-main">
              <div class="file-info">
                <FileIcon class="file-icon" />
                <span class="file-name">{{ file.filename }}</span>
              </div>
              <div class="file-meta">
                <span class="file-chunks" v-if="file.status === 'indexing' || file.status === 'done'">
                  <template v-if="file.status === 'indexing' && file.indexedChunks !== undefined">
                    {{ file.indexedChunks }}/{{ file.chunkCount }} {{ t('docRepo.batch.chunks') }}
                  </template>
                  <template v-else>
                    {{ t('docRepo.batch.files.chunks', { count: file.chunkCount }) }}
                  </template>
                </span>
                <span class="file-status" :class="`status-${file.status}`">
                  {{ t(`docRepo.batch.status.${file.status}`) }}
                </span>
                <button
                  v-if="file.status === 'failed'"
                  class="btn-icon retry-file-btn"
                  @click.stop="onRetryFile(file)"
                  :disabled="retryingFiles.has(file.uuid)"
                  v-tooltip="{ text: t('docRepo.batch.tooltip.retryFile'), position: 'left' }"
                >
                  <RefreshCwIcon :class="{ spinning: retryingFiles.has(file.uuid) }" />
                </button>
              </div>
            </div>
            <div v-if="file.status === 'indexing' && file.chunkCount > 0" class="file-progress">
              <div class="progress-bar-small">
                <div class="progress-fill" :style="{ width: `${getFileProgressPercent(file)}%` }"></div>
              </div>
              <span class="progress-text-small">{{ Math.round(getFileProgressPercent(file)) }}%</span>
            </div>
            <div v-if="file.status === 'failed'" class="file-error">
              <AlertCircleIcon class="error-icon" />
              <span class="error-message">{{ file.error }}</span>
            </div>
          </div>
        </div>
      </div>
      <div v-else class="batch-empty">
        {{ t('docRepo.batch.empty') }}
      </div>
    </template>
    <template #footer>
      <div class="buttons">
        <button @click="onClose" formnovalidate>{{ t('common.close') }}</button>
        <button 
          v-if="batch && failedCount > 0" 
          name="retryBatch"
          class="primary" 
          :disabled="batch.status === 'processing'"
          @click="onRetry"
        >
          <RefreshCwIcon />
          {{ t('docRepo.batch.actions.retryAllFailed') }}
        </button>
      </div>
    </template>
  </ModalDialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { 
  AlertCircleIcon, 
  CheckCircle2Icon, 
  ClockIcon, 
  FileIcon, 
  LoaderIcon, 
  RefreshCwIcon, 
  XCircleIcon 
} from 'lucide-vue-next'
import { t } from '@services/i18n'
import { ImportBatch } from 'types/rag'
import ModalDialog from '@components/ModalDialog.vue'
import { useImportBatch } from '@composables/useImportBatch'

const props = defineProps<{
  batch: ImportBatch | null
  baseId: string
}>()

const emit = defineEmits(['close', 'retry'])

const dialog = ref<InstanceType<typeof ModalDialog> | null>(null)

// track retrying files per-file
const retryingFiles = ref<Set<string>>(new Set())

// use import batch composable
const baseIdRef = computed(() => props.baseId)
const { retryFile } = useImportBatch(baseIdRef)

const sourceName = computed(() => {
  if (!props.batch) return ''
  const parts = props.batch.sourceOrigin.replace(/\\/g, '/').split('/')
  return parts[parts.length - 1] || props.batch.sourceOrigin
})

const batchStatusClass = computed(() => {
  if (!props.batch) return ''
  return `status-${props.batch.status}`
})

const statusIcon = computed(() => {
  if (!props.batch) return ClockIcon
  switch (props.batch.status) {
    case 'pending': return ClockIcon
    case 'processing': return LoaderIcon
    case 'done': return CheckCircle2Icon
    case 'partial': return AlertCircleIcon
    case 'failed': return XCircleIcon
    default: return ClockIcon
  }
})

const doneCount = computed(() => {
  if (!props.batch) return 0
  return props.batch.files.filter(f => f.status === 'done').length
})

const failedCount = computed(() => {
  if (!props.batch) return 0
  return props.batch.files.filter(f => f.status === 'failed').length
})

const progressPercent = computed(() => {
  if (!props.batch || props.batch.files.length === 0) return 0
  return (doneCount.value / props.batch.files.length) * 100
})

const getFileProgressPercent = (file: { chunkCount: number, indexedChunks?: number }): number => {
  if (file.chunkCount === 0) return 0
  const indexed = file.indexedChunks ?? 0
  return (indexed / file.chunkCount) * 100
}

const sortedFiles = computed(() => {
  if (!props.batch) return []
  const statusOrder: Record<string, number> = {
    failed: 0,
    indexing: 1,
    parsing: 2,
    pending: 3,
    done: 4,
  }
  return [...props.batch.files].sort((a, b) => {
    if (statusOrder[a.status] !== statusOrder[b.status]) {
      return statusOrder[a.status] - statusOrder[b.status]
    }
    return a.filename.localeCompare(b.filename)
  })
})

const formatDate = (timestamp: number): string => {
  const date = new Date(timestamp)
  return date.toLocaleString()
}

const show = () => {
  dialog.value?.show()
}

const close = () => {
  dialog.value?.close()
}

const onClose = () => {
  emit('close')
  close()
}

const onRetry = () => {
  if (props.batch) {
    emit('retry', props.batch.id)
  }
}

const onRetryFile = async (file: { uuid: string }) => {
  if (!props.batch || !props.baseId) return

  retryingFiles.value.add(file.uuid)
  try {
    await retryFile(props.batch.id, file.uuid)
  } finally {
    retryingFiles.value.delete(file.uuid)
  }
}

defineExpose({ show, close })
</script>

<style scoped>

.batch-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  width: 100%;
}

.batch-source-type {
  font-weight: var(--font-weight-medium);
  margin-right: 0.5rem;
  padding: 0.125rem 0.5rem;
  background: var(--color-surface-base);
  border-radius: 4px;
  font-size: 0.875rem;
}

.batch-status-icon {
  width: 1.5rem;
  height: 1.5rem;
  flex-shrink: 0;
}

.batch-details {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.batch-summary {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 1rem;
  padding: 1rem;
  background: var(--color-surface-low);
  border-radius: 8px;
}

.summary-item {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.summary-item label {
  font-size: 0.8125rem;
  color: var(--color-on-surface-variant);
}

.summary-item span {
  font-weight: var(--font-weight-medium);
}

.progress-bar-container {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.progress-bar {
  flex: 1;
  height: 0.5rem;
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

.progress-text {
  font-size: 0.875rem;
  font-weight: var(--font-weight-medium);
  min-width: 3rem;
  text-align: right;
}

.file-progress {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
}

.progress-bar-small {
  flex: 1;
  height: 6px;
  background: var(--color-surface-base);
  border-radius: 0.25rem;
  overflow: hidden;
}

.progress-text-small {
  font-size: 0.75rem;
  font-weight: var(--font-weight-medium);
  min-width: 3rem;
  text-align: right;
}

.batch-files-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.75rem;
  padding-bottom: 0.5rem;
  border-bottom: 1px solid var(--color-outline-variant);
}

.file-status-legend {
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.8125rem;
  color: var(--color-on-surface-variant);
}

.status-dot {
  width: 0.625rem;
  height: 0.625rem;
  border-radius: 50%;
}

.batch-files-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  max-height: 400px;
  overflow-y: auto;
  padding-right: 0.5rem;
}

.batch-file-item {
  padding: 0.75rem 1rem;
  background: var(--color-surface-low);
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.file-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.file-info {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
}

.file-icon {
  width: 1.25rem;
  height: 1.25rem;
  color: var(--color-on-surface-variant);
  flex-shrink: 0;
}

.file-name {
  font-weight: var(--font-weight-medium);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-meta {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex-shrink: 0;
}

.btn-icon {
  width: 1.5rem;
  height: 1.5rem;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border-radius: 4px;
  background: transparent;
  border: 1px solid var(--color-outline-variant);
  cursor: pointer;
  transition: all 0.15s ease;
}

.btn-icon:hover:not(:disabled) {
  background: var(--color-surface-high);
  border-color: var(--color-primary);
}

.btn-icon:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.retry-file-btn {
  color: var(--color-primary);
}

.retry-file-btn svg {
  width: 0.875rem;
  height: 0.875rem;
}

.spinning {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.file-chunks {
  font-size: 0.8125rem;
  color: var(--color-on-surface-variant);
}

.file-status {
  padding: 0.125rem 0.5rem;
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: var(--font-weight-medium);
  text-transform: capitalize;
}

.file-error {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  padding-top: 0.5rem;
  border-top: 1px solid var(--color-outline-variant);
}

.error-icon {
  width: 1rem;
  height: 1rem;
  color: var(--color-error);
  flex-shrink: 0;
  margin-top: 0.125rem;
}

.error-message {
  font-size: 0.8125rem;
  color: var(--color-error);
  font-family: var(--font-family-base);
  word-break: break-word;
}

.batch-empty {
  padding: 2rem;
  text-align: center;
  color: var(--color-on-surface-variant);
}

.status-pending { color: var(--color-on-surface-variant); background: var(--color-surface-base); }
.status-parsing { color: var(--color-warning); background: var(--color-warning-container); }
.status-indexing { color: var(--color-primary); background: var(--color-primary-container); }
.status-done { color: var(--color-success); background: var(--color-success-container); }
.status-failed { color: var(--color-error); background: var(--color-error-container); }
.status-processing { color: var(--color-primary); }
.status-partial { color: var(--color-warning); }

@keyframes spin {
  to { transform: rotate(360deg); }
}

.status-processing {
  animation: spin 1s linear infinite;
}

button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

</style>
