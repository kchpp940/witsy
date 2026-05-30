<template>
  <ModalDialog id="folder-contents" ref="dialog" >
    <template #header>
      {{ t('docRepo.folder.contents') }}
    </template>
    <template #body>
      <div class="sticky-table-container">
        <table class="table-plain">
          <thead>
            <tr>
              <th>{{ t('common.filename') }}</th>
              <th>{{ t('docRepo.status.stage') }}</th>
              <th>{{ t('docRepo.status.progress') }}</th>
              <th>{{ t('docRepo.status.chunks') }}</th>
              <th>{{ t('common.status') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in batchItems" :key="item.uuid">
              <td>{{ getFilename(item.origin) }}</td>
              <td>{{ getStageLabel(item.stage) }}</td>
              <td>
                <div class="progress-info-inline">
                  <div class="progress-bar-small">
                    <div 
                      class="progress-fill" 
                      :style="{ width: `${item.progress}%` }"
                    ></div>
                  </div>
                  <span>{{ Math.round(item.progress) }}%</span>
                </div>
              </td>
              <td v-if="item.totalChunks > 0">{{ item.processedChunks }}/{{ item.totalChunks }}</td>
              <td v-else>-</td>
              <td>
                <span class="tag info" v-if="item.status === 'processing' || item.status === 'queued'">
                  {{ t('docRepo.status.wip') }}
                </span>
                <span class="tag success" v-else-if="item.status === 'completed'">
                  {{ t('docRepo.status.done') }}
                </span>
                <span class="tag danger" v-else-if="item.status === 'error'">
                  {{ t('docRepo.status.error') }}
                  <button v-if="item.retryCount < 3" class="retry-btn" @click="onRetry(item.uuid)">
                    {{ t('docRepo.status.retry') }}
                  </button>
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="batchItems.length === 0" class="empty-message">
        {{ t('docRepo.folder.noFiles') }}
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
import { ref, computed } from 'vue'
import { ProcessingStage, ImportStatus } from 'types/rag'
import { t } from '@services/i18n'
import { useDocRepoEvents } from '@composables/useDocRepoEvents'
import ModalDialog from '@components/ModalDialog.vue'

const props = defineProps({
  parentItemId: {
    type: String,
    default: ''
  }
})

const { getBatchItems, retryItem } = useDocRepoEvents()

const dialog = ref(null)
const emit = defineEmits(['close'])

const batchItems = computed(() => {
  if (!props.parentItemId) return []
  return getBatchItems(props.parentItemId)
})

const getFilename = (origin: string): string => {
  const parts = origin.replace(/\\/g, '/').split('/')
  return parts[parts.length - 1] || origin
}

const getStageLabel = (stage: ProcessingStage): string => {
  const labels: Record<ProcessingStage, string> = {
    parsing: t('docRepo.status.parsing'),
    splitting: t('docRepo.status.splitting'),
    embedding: t('docRepo.status.embedding'),
    storing: t('docRepo.status.storing'),
    completed: t('docRepo.status.done')
  }
  return labels[stage] || stage
}

const onRetry = (uuid: string) => {
  retryItem(uuid)
}

const show = () => {
  dialog.value?.show()
}

const close = () => {
  dialog.value?.close()
}

const onClose = () => {
  close()
}

defineExpose({
  show,
})

</script>

<style>

#folder-contents .modal-popup {
  width: 60rem;
  max-width: 60rem;
}

.progress-info-inline {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.progress-bar-small {
  width: 6rem;
  height: 0.5rem;
  background-color: var(--control-bg-color);
  border-radius: 0.25rem;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background-color: var(--color-primary);
  transition: width 0.3s ease;
}

.retry-btn {
  margin-left: 0.5rem;
  padding: 0.125rem 0.5rem;
  font-size: 0.75rem;
  border: none;
  background-color: var(--color-primary);
  color: var(--color-on-primary);
  border-radius: 0.25rem;
  cursor: pointer;
}

.retry-btn:hover {
  opacity: 0.9;
}

.empty-message {
  text-align: center;
  padding: 2rem;
  color: var(--faded-text-color);
}

</style>
