<template>
  <ModalDialog id="folder-contents" ref="dialog" >
    <template #header>
      <div class="folder-header">
        <div class="title-section">
          {{ title }}
        </div>
        <div v-if="isFolderProcessing" class="tag info status-tag">
          {{ t('docRepo.status.wip') }}
        </div>
      </div>
    </template>
    <template #body>
      <div class="sticky-table-container">
        <table class="table-plain folder-contents-table">
          <thead>
            <tr>
              <th>{{ t('common.filename') }}</th>
              <th>{{ t('common.path') }}</th>
              <th class="status-column">{{ t('common.status') }}</th>
              <th class="actions-column"></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="file in files" :key="file.uuid">
              <td>{{ file.filename }}</td>
              <td>{{ file.relativePath }}</td>
              <td class="status-column">
                <div class="tag info" v-if="isItemProcessing(file)">
                  {{ t('docRepo.status.wip') }}
                </div>
                <div class="tag success" v-else>
                  {{ t('docRepo.status.done') }}
                </div>
              </td>
              <td class="actions-column">
                <div class="table-actions">
                  <Trash2Icon v-if="!isItemProcessing(file)"
                    class="icon remove"
                    v-tooltip="{ text: t('common.delete'), position: 'left' }"
                    @click.stop="onDelFile(file)"
                  />
                  <SquareIcon v-else
                    class="icon cancel-task"
                    v-tooltip="{ text: t('common.cancel'), position: 'left' }"
                    @click.stop="onCancelTask(file)"
                  />
                </div>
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
import { ref, computed } from 'vue'
import { DocumentSource } from 'types/rag'
import { t } from '@services/i18n'
import ModalDialog from '@components/ModalDialog.vue'
import { useDocRepoEvents } from '@composables/useDocRepoEvents'
import { SquareIcon, Trash2Icon } from 'lucide-vue-next'
import Dialog from '@renderer/utils/dialog'

const props = defineProps<{
  folder: DocumentSource | null
  baseId: string
}>()

const emit = defineEmits(['close'])

const dialog = ref(null)

const { processingItems, processingParentIds } = useDocRepoEvents('file')

const title = computed(() => {
  return props.folder?.filename || ''
})

const isFolderImporting = computed(() => {
  return props.folder ? processingItems.value.includes(props.folder.uuid) : false
})

const isFolderProcessing = computed(() => {
  if (!props.folder) return false
  return isFolderImporting.value || processingParentIds.value.includes(props.folder.uuid)
})

const isItemProcessing = (file: FolderFileEntry): boolean => {
  return processingItems.value.includes(file.uuid)
}

interface FolderFileEntry {
  uuid: string
  filename: string
  relativePath: string
  path: string
  origin: string
  parentFolderUuid: string
}

const files = computed<FolderFileEntry[]>(() => {
  if (!props.folder || props.folder.type !== 'folder') return []
  return extractFolderFiles(props.folder)
})

const show = () => {
  dialog.value?.show()
}

const close = () => {
  dialog.value?.close()
}

const onClose = () => {
  close()
}

const extractFolderFiles = (folder: DocumentSource): FolderFileEntry[] => {
  if (folder.type !== 'folder') return []

  const results: FolderFileEntry[] = []

  const getBasename = (fullPath: string): string => {
    const parts = fullPath.replace(/\\/g, '/').split('/')
    return parts[parts.length - 1] || ''
  }

  const getDirname = (fullPath: string): string => {
    const parts = fullPath.replace(/\\/g, '/').split('/')
    parts.pop()
    return parts.join('/')
  }

  const getRelativePath = (from: string, to: string): string => {
    const fromParts = from.replace(/\\/g, '/').split('/').filter(p => p)
    const toParts = to.replace(/\\/g, '/').split('/').filter(p => p)

    let i = 0
    while (i < fromParts.length && i < toParts.length && fromParts[i] === toParts[i]) {
      i++
    }

    const upLevels = fromParts.length - i
    const downPath = toParts.slice(i)

    if (upLevels === 0 && downPath.length === 0) {
      return '.'
    }

    const result = [...Array(upLevels).fill('..'), ...downPath].join('/')
    return result || '.'
  }

  const processItem = (item: DocumentSource, basePath: string, parentUuid: string) => {
    if (item.type === 'file') {
      const fullPath = item.origin
      const dirPath = getDirname(fullPath)
      const relativePath = getRelativePath(basePath, dirPath)
      const filename = getBasename(fullPath)
      results.push({
        uuid: item.uuid,
        filename,
        relativePath,
        path: fullPath,
        origin: item.origin,
        parentFolderUuid: parentUuid
      })
    } else if (item.type === 'folder' && item.items) {
      item.items.forEach(subItem => processItem(subItem, basePath, item.uuid))
    }
  }

  if (folder.items) {
    folder.items.forEach(item => processItem(item, folder.origin, folder.uuid))
  }

  return results.sort((a, b) => a.relativePath.localeCompare(b.relativePath) || a.filename.localeCompare(b.filename))
}

const onDelFile = (file: FolderFileEntry) => {
  if (!props.folder) return

  Dialog.show({
    target: document.querySelector('#folder-contents'),
    title: t('common.confirmation.deleteDocument'),
    text: t('common.confirmation.cannotUndo'),
    confirmButtonText: t('common.delete'),
    showCancelButton: true,
  }).then(async (result) => {
    if (result.isConfirmed) {
      try {
        await window.api.docrepo.removeDocument(props.baseId, file.uuid)
      } catch (error) {
        console.error('Error removing file:', error)
      }
    }
  })
}

const onCancelTask = async (file: FolderFileEntry) => {
  try {
    if (processingItems.value.includes(file.uuid)) {
      await window.api.docrepo.cancelTask(file.uuid)
    } else if (isFolderImporting.value) {
      await window.api.docrepo.cancelTask(props.folder!.uuid)
    }
  } catch (error) {
    console.error('Error cancelling task:', error)
  }
}

defineExpose({
  show,
})
</script>

<style>
#folder-contents .modal-popup {
  width: 56rem;
  max-width: 56rem;
}

.folder-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.folder-header .title-section {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.folder-header .status-tag {
  flex-shrink: 0;
}

.folder-contents-table .status-column {
  width: 5rem;
  text-align: center;
}

.folder-contents-table .actions-column {
  width: 3rem;
}

.table-actions {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 0.25rem;
}

.table-actions .icon {
  width: 1rem;
  height: 1rem;
  cursor: pointer;
}

.table-actions .icon.remove {
  color: var(--color-error);
}

.table-actions .icon.cancel-task {
  color: var(--color-warning);
}
</style>
