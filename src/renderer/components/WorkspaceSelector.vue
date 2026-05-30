<template>
  <div class="workspace-selector">
    <div class="form-field">
      <label>{{ t('workspace.selector.label') }}</label>
      <select v-model="selectedWorkspaceId" @change="onWorkspaceChange" class="workspace-select">
        <option v-for="workspace in workspaces" :key="workspace.uuid" :value="workspace.uuid">
          {{ workspace.name }}
        </option>
      </select>
    </div>
    <div class="form-field workspace-actions">
      <button class="secondary" @click="onCreateWorkspace">
        <PlusIcon :size="14" />
        {{ t('workspace.selector.create') }}
      </button>
      <button class="tertiary" @click="onDeleteWorkspace" v-if="canDelete">
        <Trash2Icon :size="14" />
        {{ t('workspace.selector.delete') }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import useIpcListener from '@composables/ipc_listener'
import Dialog from '@renderer/utils/dialog'
import { t } from '@services/i18n'
import { store } from '@services/store'
import { kDefaultWorkspaceId } from '@services/store'
import { PlusIcon, Trash2Icon } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { WorkspaceHeader } from 'types/workspace'

const { onIpcEvent } = useIpcListener()

const workspaces = ref<WorkspaceHeader[]>([])
const selectedWorkspaceId = ref<string>('')

const canDelete = computed(() => {
  return selectedWorkspaceId.value && selectedWorkspaceId.value !== kDefaultWorkspaceId
})

const loadWorkspaces = () => {
  workspaces.value = window.api.workspace.list() || []
  selectedWorkspaceId.value = store.config.workspaceId
}

const onWorkspaceChange = async () => {
  if (selectedWorkspaceId.value === store.config.workspaceId) {
    return
  }

  const success = await store.activateWorkspace(selectedWorkspaceId.value)
  if (!success) {
    selectedWorkspaceId.value = store.config.workspaceId
  }
}

const onCreateWorkspace = async () => {
  const result = await Dialog.show({
    title: t('workspace.create.title'),
    text: t('workspace.create.description'),
    input: 'text',
    inputPlaceholder: t('workspace.create.placeholder'),
    showCancelButton: true,
    confirmButtonText: t('common.create'),
    cancelButtonText: t('common.cancel'),
    inputValidator: (value: string) => {
      if (!value || value.trim().length === 0) {
        return t('workspace.create.validation.required')
      }
      return null
    },
  })

  if (result.isConfirmed && result.value) {
    const workspaceId = crypto.randomUUID()
    const newWorkspace = {
      uuid: workspaceId,
      name: result.value.trim(),
      icon: 'BIconBox',
      color: '#006edb',
    }

    const saved = window.api.workspace.save(newWorkspace)
    if (saved) {
      loadWorkspaces()
      await store.activateWorkspace(workspaceId)
    }
  }
}

const onDeleteWorkspace = async () => {
  if (!canDelete.value) return

  const workspace = workspaces.value.find(w => w.uuid === selectedWorkspaceId.value)
  if (!workspace) return

  const result = await Dialog.show({
    title: t('workspace.delete.title'),
    text: t('workspace.delete.description', { name: workspace.name }),
    showCancelButton: true,
    confirmButtonText: t('common.delete'),
    cancelButtonText: t('common.cancel'),
  })

  if (result.isConfirmed) {
    const deleted = window.api.workspace.delete(selectedWorkspaceId.value)
    if (deleted) {
      loadWorkspaces()
      if (selectedWorkspaceId.value !== store.config.workspaceId) {
        await store.activateWorkspace(kDefaultWorkspaceId)
      }
    }
  }
}

onMounted(() => {
  loadWorkspaces()
  onIpcEvent('workspaces-updated', loadWorkspaces)
})

defineExpose({ load: loadWorkspaces })
</script>

<style scoped>
.workspace-selector {
  margin-bottom: 1.5rem;
  padding-bottom: 1.5rem;
  border-bottom: 1px solid var(--border-color);

  .form-field {
    margin-bottom: 1rem;

    label {
      display: block;
      margin-bottom: 0.5rem;
      font-weight: var(--font-weight-medium);
    }

    select.workspace-select {
      width: 100%;
      padding: 0.5rem 0.75rem;
      border: 1px solid var(--control-border-color);
      border-radius: var(--control-border-radius);
      background-color: var(--control-bg-color);
      color: var(--text-color);
      font-size: var(--font-size-14);
      cursor: pointer;

      &:focus {
        outline: none;
        border-color: var(--highlight-color);
      }
    }
  }

  .workspace-actions {
    display: flex;
    gap: 0.75rem;

    button {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.5rem 1rem;
      border-radius: var(--control-border-radius);
      font-size: var(--font-size-13);
      cursor: pointer;
      transition: all 0.15s ease;

      &.secondary {
        background-color: var(--control-button-active-bg-color);
        color: var(--text-color);
        border: 1px solid var(--control-border-color);

        &:hover {
          background-color: var(--control-button-active-bg-color);
          filter: brightness(0.95);
        }
      }

      &.tertiary {
        background-color: transparent;
        color: var(--color-error);
        border: 1px solid var(--color-error);

        &:hover {
          background-color: color-mix(in srgb, var(--color-error) 10%, transparent);
        }

        &:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
      }
    }
  }
}
</style>
