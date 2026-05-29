<template>
  <div class="mcp-servers split-pane">
    <div class="sp-main">
      <template v-if="!selected">
        <List ref="list" :servers="mcpStore.servers" :status="mcpStore.status" :loading="loading" @edit="onEdit" @create="onCreate" @reload="load" @restart="onRestart" @restart-server="onRestartServer" />
      </template>
      <template v-else>
        <Editor ref="editor" :type="type" :server="selected" :apiKey="apiKey" @cancel="onEdit(null)" @saved="onEdited" />
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">

import { nextTick, onMounted, ref, watch } from 'vue'
import Editor, { McpCreateType } from '../mcp/Editor.vue'
import List from '../mcp/List.vue'
import { store } from '@services/store'
import { mcpStore } from '@services/mcp_store'
import { McpServer } from 'types/mcp'

const list = ref(null)
const editor = ref(null)
const type = ref<McpCreateType>('stdio')
const selected = ref<McpServer | null>(null)
const apiKey = ref('')
const loading = ref(false)

onMounted(() => {
  load()
})

const load = async () => {
  selected.value = null
  loading.value = true
  await nextTick()
  const now = new Date().getTime()
  mcpStore.refreshServers()
  mcpStore.refreshStatus()
  setTimeout(() => {
    loading.value = false
  }, 1000 - (new Date().getTime() - now))
}

watch(() => mcpStore.version, () => {
  loading.value = false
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
  load()
}

const onRestart = async () => {
  loading.value = true
  await nextTick()
  await window.api.mcp.reload()
}

const onRestartServer = async (server: McpServer) => {
  loading.value = true
  await nextTick()
  await window.api.mcp.restartServer(server.uuid)
}

defineExpose({ load })

</script>


<style scoped>

.split-pane {
  .sp-main {
    header {
      border-bottom: none;
    }
  }
}

</style>