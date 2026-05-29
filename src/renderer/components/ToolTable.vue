<template>
  <div class="tools sticky-table-container">
    <table>
      <thead>
        <tr>
          <th>&nbsp;</th>
          <th>{{ t('toolSelector.tools.name') }}</th>
          <th>{{ t('toolSelector.tools.description') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="tool in tools"
          :key="tool.id"
          class="tool"
          :class="{ 'tool-disabled': isToolDisabled(tool) }"
          @click="onToolClick(tool)"
        >
          <td class="tool-enabled">
            <input
              type="checkbox"
              :checked="isToolActive(tool)"
              :disabled="isToolDisabled(tool)"
              @click.stop
            />
          </td>
          <td class="tool-name">
            {{ tool.name }}
            <span v-if="isToolDisabled(tool)" class="tool-error-tag" :title="getToolDisabledReason(tool)">
              {{ getToolDisabledTag(tool) }}
            </span>
          </td>
          <td class="tool-description">
            <div>{{ tool.description }}</div>
            <div v-if="isToolDisabled(tool)" class="tool-error-text">
              {{ getToolDisabledReason(tool) }}
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">

import { ToolSelection } from 'types/llm'
import { ref, onMounted, watch, computed } from 'vue'
import { store } from '@services/store'
import { t } from '@services/i18n'
import { useTools, Tool } from '@composables/tools'
import { mcpStore } from '@services/mcp_store'
import McpPlugin from '@services/plugins/mcp'

const tools = ref<Tool[]>([])

const selection = defineModel<ToolSelection>()

const emit = defineEmits(['toggle'])

const { getAllAvailableTools } = useTools()

onMounted(async () => {
  await initTools()
})

watch(() => mcpStore.version, async () => {
  await initTools()
})

const initTools = async () => {
  const catalog = await getAllAvailableTools(store.config)
  tools.value = catalog.allTools
}

const getToolServerUuid = (tool: Tool): string | undefined => {
  if (!(tool.plugin instanceof McpPlugin)) return undefined
  const llmTool = mcpStore.llmTools.find((t: any) => t.name === tool.id)
  return llmTool?.mcp_server_uuid
}

const isToolDisabled = (tool: Tool): boolean => {
  const serverUuid = getToolServerUuid(tool)
  if (!serverUuid) return false
  const errorStatus = mcpStore.getServerError(serverUuid)?.errorStatus
  return errorStatus === 'auth-error' || errorStatus === 'connection-error'
}

const getToolDisabledTag = (tool: Tool): string => {
  const serverUuid = getToolServerUuid(tool)
  if (!serverUuid) return ''
  const errorStatus = mcpStore.getServerError(serverUuid)?.errorStatus
  if (errorStatus === 'auth-error') return 'Auth Error'
  if (errorStatus === 'connection-error') return 'Disconnected'
  return ''
}

const getToolDisabledReason = (tool: Tool): string => {
  const serverUuid = getToolServerUuid(tool)
  if (!serverUuid) return ''
  return mcpStore.getServerError(serverUuid)?.errorMessage || ''
}

const isToolActive = (tool: Tool) => {

  if (selection.value) {
    return selection.value.includes(tool.id)
  }

  return true

}

const onToolClick = (tool: Tool) => {
  if (!isToolDisabled(tool)) {
    emit('toggle', tool)
  }
}

const toggleTool = (selection: ToolSelection, tool: Tool): ToolSelection => {

  if (isToolDisabled(tool)) return selection

  if (!selection) {
    selection = tools.value.filter(t => !isToolDisabled(t)).map(t => t.id)
  }

  const index = selection.findIndex(t => t === tool.id)
  if (index > -1) {
    selection.splice(index, 1)
  } else {
    selection.push(tool.id)
  }

  return selection
}

defineExpose({ initTools, toggleTool })

</script>

<style scoped>

.tools {
  .tool {

    th, td {
      vertical-align: top;
      padding: 0.5rem;
    }

    .tool-description {
      div {
        white-space: wrap;
        max-height: 3lh;
        overflow-y: clip;
        text-overflow: ellipsis;
      }
    }

    &.tool-disabled {
      opacity: 0.5;
      pointer-events: none;
      background: var(--color-surface-low);

      td {
        color: var(--color-error);
      }
    }

    .tool-name {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .tool-error-tag {
      font-size: 0.7rem;
      color: var(--color-error);
      font-weight: 500;
    }

    .tool-error-text {
      font-size: 0.75rem;
      color: var(--color-error);
      margin-top: 0.25rem;
    }
  }
}

</style>
