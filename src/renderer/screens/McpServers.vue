<template>
  <div class="mcp-servers split-pane">
    <div class="sp-main">
      <div class="mcp-tabs">
        <button
          class="tab-button"
          :class="{ active: activeTab === 'servers' }"
          @click="activeTab = 'servers'"
        >
          {{ t('mcp.modelContextProtocol') }}
        </button>
        <button
          class="tab-button"
          :class="{ active: activeTab === 'health', 'has-errors': mcpStore.hasAnyErrors() }"
          @click="activeTab = 'health'"
        >
          <ActivityIcon />
          {{ t('mcp.healthCenter.title') }}
          <span v-if="mcpStore.getTotalFailures() > 0" class="error-badge">
            {{ mcpStore.getTotalFailures() }}
          </span>
        </button>
      </div>

      <template v-if="activeTab === 'servers'">
        <template v-if="!selected">
          <List ref="list" :servers="mcpStore.servers" :status="mcpStore.status" :loading="loading" @edit="onEdit" @create="onCreate" @reload="onReload" @restart="onRestart" @restart-server="onRestartServer" />
        </template>
        <template v-else>
          <Editor ref="editor" :type="type" :server="selected" :apiKey="apiKey" @cancel="onEdit(null)" @saved="onEdited" />
        </template>
      </template>

      <template v-else-if="activeTab === 'health'">
        <McpHealthCenter :highlightServerUuid="highlightServerUuid" />
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">

import { ActivityIcon } from 'lucide-vue-next'
import { nextTick, onMounted, ref } from 'vue'
import Editor, { McpCreateType } from '../mcp/Editor.vue'
import List from '../mcp/List.vue'
import McpHealthCenter from '@components/McpHealthCenter.vue'
import useEventBus from '@composables/event_bus'
import { store } from '@services/store'
import { mcpStore } from '@services/mcpStore'
import { t } from '@services/i18n'
import { McpServer } from 'types/mcp'

const { onBusEvent } = useEventBus()

const list = ref(null)
const editor = ref(null)
const type = ref<McpCreateType>('stdio')
const selected = ref<McpServer | null>(null)
const apiKey = ref('')
const loading = ref(false)
const activeTab = ref<'servers' | 'health'>('servers')
const highlightServerUuid = ref<string | undefined>(undefined)

onMounted(() => {
  mcpStore.init()
  onBusEvent('open-mcp-health', (payload?: { serverUuid?: string }) => {
    activeTab.value = 'health'
    highlightServerUuid.value = payload?.serverUuid
  })
})

const onEdit = (server: McpServer) => {
  type.value = server?.type
  selected.value = server
}

const onCreate = (createType: McpCreateType, url?: string) => {
  type.value = createType
  apiKey.value = createType === 'smithery' ? store.config.mcp.smitheryApiKey : apiKey.value
  selected.value = {} as McpServer
}

const onEdited = async () => {
  selected.value = null
  await nextTick()
  mcpStore.reload()
}

const onReload = async () => {
  loading.value = true
  await nextTick()
  await window.api.mcp.reload()
  mcpStore.reload()
  setTimeout(() => {
    loading.value = false
  }, 1000)
}

const onRestart = async () => {
  loading.value = true
  await nextTick()
  await window.api.mcp.reload()
  mcpStore.reload()
  setTimeout(() => {
    loading.value = false
  }, 1000)
}

const onRestartServer = async (server: McpServer) => {
  loading.value = true
  await nextTick()
  await window.api.mcp.restartServer(server.uuid)
  mcpStore.reload()
  setTimeout(() => {
    loading.value = false
  }, 1000)
}

</script>


<style scoped>

.split-pane {
  .sp-main {
    header {
      border-bottom: none;
    }
  }
}

.mcp-tabs {
  display: flex;
  gap: 0.5rem;
  padding: 1rem 2rem 0;
  border-bottom: 1px solid var(--border-color);

  .tab-button {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.75rem 1.25rem;
    background: transparent;
    border: none;
    border-bottom: 2px solid transparent;
    color: var(--faded-text-color);
    font-size: 0.875rem;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s ease;

    svg {
      width: 1rem;
      height: 1rem;
    }

    &:hover {
      color: var(--text-color);
    }

    &.active {
      color: var(--text-color);
      border-bottom-color: var(--color-primary);
    }

    &.has-errors:not(.active) {
      color: var(--color-error);
    }

    .error-badge {
      background: var(--color-error);
      color: white;
      font-size: 0.7rem;
      padding: 0.125rem 0.5rem;
      border-radius: 9999px;
      font-weight: 600;
    }
  }
}

</style>
