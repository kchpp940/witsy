<template>
  <div class="tab-content">
    <header>
      <div class="title">{{ t('settings.quickEntries.title') }}</div>
    </header>
    <main class="form form-vertical form-large">
      <div class="quick-entries-list">
        <div class="entry" v-for="(entry, index) in entries" :key="entry.id">
          <div class="entry-row">
            <div class="form-field label-field">
              <label>{{ t('settings.quickEntries.label') }}</label>
              <input type="text" v-model="entry.label" @change="save" />
            </div>
            <div class="form-field target-field">
              <label>{{ t('settings.quickEntries.target') }}</label>
              <select v-model="entry.target" @change="onTargetChange(entry)">
                <option v-for="t in targets" :key="t.value" :value="t.value">{{ t.label }}</option>
              </select>
            </div>
            <div class="form-field view-field" v-if="entry.target === 'mainView'">
              <label>{{ t('settings.quickEntries.view') }}</label>
              <select v-model="entry.view" @change="save">
                <option value="chat">Chat</option>
                <option value="scratchpad">Scratchpad</option>
                <option value="docrepos">Knowledge Bases</option>
                <option value="mcp">MCP Servers</option>
                <option value="agents">Agent Forge</option>
                <option value="settings">Settings</option>
              </select>
            </div>
            <div class="form-field workspace-field" v-if="entry.target === 'mainView' || entry.target === 'mainWindow'">
              <label>{{ t('settings.quickEntries.workspace') }}</label>
              <select v-model="entry.params.workspaceId" @change="save">
                <option value="">Default</option>
                <option v-for="ws in workspaces" :key="ws.uuid" :value="ws.uuid">{{ ws.title }}</option>
              </select>
            </div>
            <div class="form-field shortcut-field">
              <label>{{ t('settings.quickEntries.shortcut') }}</label>
              <InputShortcut v-model="entry.shortcut" @change="save" />
            </div>
          </div>
          <div class="entry-row secondary">
            <div class="form-field horizontal tray-field">
              <input type="checkbox" :id="`tray-${entry.id}`" v-model="entry.showInTray" @change="save" />
              <label :for="`tray-${entry.id}`">{{ t('settings.quickEntries.showInTray') }}</label>
            </div>
            <div class="form-field horizontal http-field">
              <input type="checkbox" :id="`http-${entry.id}`" v-model="entry.showInHttp" @change="save" />
              <label :for="`http-${entry.id}`">{{ t('settings.quickEntries.showInHttp') }}</label>
            </div>
            <div class="form-field httppath-field" v-if="entry.showInHttp">
              <label>{{ t('settings.quickEntries.httpPath') }}</label>
              <input type="text" v-model="entry.httpPath" @change="save" />
            </div>
            <div class="actions">
              <button class="remove" @click="removeEntry(index)">
                <Trash2Icon :size="14" />
              </button>
            </div>
          </div>
        </div>
      </div>
      <div class="form-field">
        <label></label>
        <button class="add" @click="addEntry">{{ t('settings.quickEntries.add') }}</button>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">

import InputShortcut from '@components/InputShortcut.vue'
import { t } from '@services/i18n'
import { store } from '@services/store'
import { QuickEntry, QuickEntryTarget } from 'types/config'
import Dialog from '@renderer/utils/dialog'
import { Trash2Icon } from 'lucide-vue-next'
import { ref } from 'vue'

const targets: { value: QuickEntryTarget; label: string }[] = [
  { value: 'mainView', label: 'Main Window (view)' },
  { value: 'mainWindow', label: 'Main Window' },
  { value: 'promptAnywhere', label: 'Prompt Anywhere' },
  { value: 'aiCommand', label: 'AI Command' },
  { value: 'readAloud', label: 'Read Aloud' },
  { value: 'dictation', label: 'Dictation' },
  { value: 'studio', label: 'Design Studio' },
  { value: 'audioBooth', label: 'Audio Booth' },
  { value: 'realtime', label: 'Voice Mode' },
  { value: 'forge', label: 'Agent Forge' },
]

const entries = ref<QuickEntry[]>([])
const workspaces = ref<any[]>([])

const load = () => {
  const loaded = JSON.parse(JSON.stringify(store.config.quickEntries || []))
  for (const entry of loaded) {
    if ((entry.target === 'mainView' || entry.target === 'mainWindow') && !entry.params) {
      entry.params = {}
    }
  }
  entries.value = loaded
  workspaces.value = window.api.workspace.list() || []
}

const onTargetChange = (entry: QuickEntry) => {
  if (entry.target === 'mainView' && !entry.view) {
    entry.view = 'chat'
  }
  if ((entry.target === 'mainView' || entry.target === 'mainWindow') && !entry.params) {
    entry.params = {}
  }
  save()
}

const addEntry = () => {
  const id = `custom-${Date.now()}`
  entries.value.push({
    id,
    label: 'New Entry',
    target: 'mainView',
    view: 'chat',
    params: {},
    showInTray: true,
    showInHttp: false,
  })
  save()
}

const removeEntry = (index: number) => {
  entries.value.splice(index, 1)
  save()
}

const save = async () => {
  const errors = await window.api.quickEntry.validate(entries.value)
  if (errors.length > 0) {
    Dialog.show({
      title: t('settings.quickEntries.error.title'),
      html: errors.map((e: any) => `• ${e.message}`).join('<br>')
    })
    return
  }
  const normalized = await window.api.quickEntry.normalizeAll(entries.value)
  entries.value = normalized
  store.config.quickEntries = JSON.parse(JSON.stringify(normalized))
  store.saveSettings()
  window.api.shortcuts.register()
  window.api.tray.refreshMenu()
}

defineExpose({ load })
</script>

<style scoped>
.tab-content:deep() {

  --label-width: 130px;

  .quick-entries-list {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .entry {
    border: 0.5px solid var(--control-border-color);
    border-radius: 0.375rem;
    padding: 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;

    .entry-row {
      display: flex;
      gap: 0.5rem;
      align-items: flex-start;

      &.secondary {
        padding-left: calc(var(--label-width) + 0.5rem);
        gap: 1rem;
      }
    }

    .label-field {
      flex: 1;
    }

    .target-field {
      min-width: 160px;
    }

    .view-field {
      min-width: 130px;
    }

    .workspace-field {
      min-width: 150px;
    }

    .shortcut-field {
      min-width: 150px;
    }

    .tray-field,
    .http-field {
      flex-direction: row;
      align-items: center;
      gap: 0.25rem;
      white-space: nowrap;

      label {
        width: auto;
        margin-top: 0;
        font-weight: normal;
      }
    }

    .httppath-field {
      min-width: 120px;

      label {
        display: none;
      }
    }

    .actions {
      display: flex;
      align-items: center;
      padding-top: 1.5rem;

      button.remove {
        background: none;
        border: none;
        cursor: pointer;
        color: var(--faded-text-color);
        padding: 0.25rem;
        border-radius: 0.25rem;

        &:hover {
          color: var(--color-error);
          background-color: var(--control-button-active-bg-color);
        }
      }
    }
  }

  button.add {
    width: auto !important;
    padding: 0.5rem 0.75rem;
    white-space: nowrap;
  }
}
</style>
