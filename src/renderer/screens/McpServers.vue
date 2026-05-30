<template>
  <div class="mcp-servers split-pane">
    <div class="sp-main">
      <template v-if="!selected">
        <List ref="list" :loading="loading" @edit="onEdit" @create="onCreate" @reload="onReload" @restart="onRestart" @restart-server="onRestartServer" />
      </template>
      <template v-else>
        <Editor ref="editor" :type="type" :server="selected" :apiKey="apiKey" @cancel="onEdit(null)" @saved="onEdited" />
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">

import { nextTick, ref } from 'vue'
import Editor, { McpCreateType } from '../mcp/Editor.vue'
import List from '../mcp/List.vue'
import { useMcpState } from '@composables/useMcpState'
import { store } from '@services/store'
import { McpServer } from 'types/mcp'

const { refresh } = useMcpState()

const list = ref(null)
const editor = ref(null)
const type = ref<McpCreateType>('stdio')
const selected = ref<McpServer | null>(null)
const apiKey = ref('')
const loading = ref(false)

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
  refresh()
}

const onReload = async () => {
  loading.value = true
  await nextTick()
  refresh()
  setTimeout(() => {
    loading.value = false
  }, 1000)
}

const onRestart = async () => {
  loading.value = true
  await nextTick()
  await window.api.mcp.reload()
  refresh()
  setTimeout(() => {
    loading.value = false
  }, 1000)
}

const onRestartServer = async (server: McpServer) => {
  loading.value = true
  await nextTick()
  await window.api.mcp.restartServer(server.uuid)
  refresh()
  setTimeout(() => {
    loading.value = false
  }, 1000)
}

defineExpose({ refresh })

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
