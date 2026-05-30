<template>
  <div class="tool-container" :class="{ canceled: toolCall.state === 'canceled', 'has-error': hasError }" @click="toggleOpen" @selectstart="onSelectStart" @mouseup="onMouseUp">
    <div class="tool-header">
      <PluginIcon :tool="name" :tool-call="toolCall"/>
      <div class="tool-name">{{ title }}</div>
      <div v-if="!toolCall.done" class="tool-loader">
        <Loader /><Loader /><Loader />
      </div>
      <div v-else-if="hasError" class="tool-error-indicator">
        <AlertCircleIcon />
        {{ t('message.toolCall.error') }}
      </div>
      <ChevronDownIcon v-else-if="!isOpen" class="tool-unfold"/>
      <ChevronRightIcon v-else class="tool-fold" />
    </div>
    <div class="tool-results" v-if="isOpen">
      <MessageItemSearchToolBlock v-if="actualToolCall.function === kSearchPluginName && actualToolCall.result?.results?.length" :toolCall="actualToolCall" /> 
    </div>
    <div class="tool-values tool-params" v-if="actualToolCall?.args && isOpen">
      <div class="tool-values-header">
        {{ t('message.toolCall.params') }}
      </div>
      <div class="tool-values-list">
        <div class="tool-value">
          <div class="value-key">tool</div>
          <div class="value-value">{{ actualToolCall.function }}</div>
        </div>
        <div class="tool-value" v-for="(value, key) in actualToolCall.args" :key="key">
          <div class="value-key">{{ key }}</div>
          <div class="value-value">{{ value }}</div>
        </div>
      </div>
    </div>
    <div class="tool-values tool-result" v-if="actualToolCall?.result && isOpen">
      <div class="tool-values-header">
        {{ t('message.toolCall.results') }}
      </div>
      <div class="tool-values-list">
        <div class="tool-value" v-for="(value, key) in actualToolCall.result" :key="key">
          <div class="value-key">{{ key }}</div>
          <div class="value-value">{{ value }}</div>
        </div>
      </div>
    </div>
    <div v-if="hasError && isOpen && isMcpTool" class="tool-health-link">
      <ActivityIcon />
      <span>{{ t('message.toolCall.checkHealthCenter') }}</span>
      <button class="link-button" @click.stop="goToHealthCenter">
        {{ t('message.toolCall.openHealthCenter') }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">

import { ActivityIcon, AlertCircleIcon, ChevronDownIcon, ChevronRightIcon } from 'lucide-vue-next'
import { ToolCall } from 'types/index'
import { computed, onMounted, ref } from 'vue'
import { t } from '@services/i18n'
import { mcpStore } from '@services/mcpStore'
import { kCodeExecutionProxyPluginToolName } from '@services/plugins/code_exec_proxy'
import { kSearchPluginName } from '@services/plugins/search'
import useEventBus from '@composables/event_bus'
import Loader from './Loader.vue'
import MessageItemSearchToolBlock from './MessageItemSearchToolBlock.vue'
import PluginIcon from './PluginIcon.vue'

const { emitBusEvent } = useEventBus()

mcpStore.init()

const props = defineProps({
  toolCall: {
    type: Object as () => ToolCall,
    required: true,
  },
})

const isOpen = ref(false)
const isSelecting = ref(false)

const actualToolCall = computed((): ToolCall => {
  if (props.toolCall.function === kCodeExecutionProxyPluginToolName && props.toolCall.args) {
    return {
      ...props.toolCall,
      function: props.toolCall.args.tool_name,
      args: props.toolCall.args.parameters || {},
    }
  } else {
    return props.toolCall
  }
})

const name = computed(() => {
  if (props.toolCall.status?.includes('MCP')) {
    return 'mcp'
  } else {
    return actualToolCall.value.function || ''
  }
})

const title = computed(() => {
  if (props.toolCall.status) return props.toolCall.status
  const toolName = actualToolCall.value.function || ''
  const name = window.api.mcp.originalToolName(toolName)
  return t('message.toolCall.call', { name })
})

const isMcpTool = computed(() => {
  return props.toolCall.status?.includes('MCP') || mcpStore.servers.some(s => s.toolMappings && Object.values(s.toolMappings).includes(actualToolCall.value.function))
})

const errorServerUuid = computed(() => {
  if (!isMcpTool.value) return undefined
  return mcpStore.findServerByToolName(actualToolCall.value.function)?.uuid
})

const hasError = computed(() => {
  if (!props.toolCall.done) return false
  const result = actualToolCall.value.result
  if (!result) return false
  return result.error !== undefined
})

const goToHealthCenter = () => {
  emitBusEvent('open-mcp-health', { serverUuid: errorServerUuid.value })
}

onMounted(() => {
  const opened = JSON.parse(window.sessionStorage.getItem('opened-tools') || '[]')
  isOpen.value = opened.includes(props.toolCall.id)
})

const toggleOpen = () => {

  if (isSelecting.value) {
    return
  }
  
  isOpen.value = !isOpen.value
  const opened = JSON.parse(window.sessionStorage.getItem('opened-tools') || '[]')
  if (isOpen.value) {
    if (!opened.includes(props.toolCall.id)) {
      opened.push(props.toolCall.id)
    }
  } else {
    const index = opened.indexOf(props.toolCall.id)
    if (index > -1) {
      opened.splice(index, 1)
    }
  }
  window.sessionStorage.setItem('opened-tools', JSON.stringify(opened))
}

const onSelectStart = () => {
  isSelecting.value = true
}

const onMouseUp = () => {
  if (!window.getSelection()?.toString().length) {
    isSelecting.value = false
  } else {
    setTimeout(() => {
      isSelecting.value = false
    }, 250)
  }
}

</script>

<style scoped>

.tool-container {
  
  width: 100%;
  margin: 0 0 1rem 0;
  background-color: var(--tool-bg-color);
  border: 1px solid var(--tool-border-color);
  border-radius: 8px;
  font-size: 0.9em;
  cursor: pointer;
  user-select: text;

  .tool-header {
    display: flex;
    padding: 0.5rem 1rem;
    align-items: center;
    gap: 0.5rem;
    
    .tool-name {
      flex: 1;
      font-weight: var(--font-weight-medium);
    }
    
    .tool-loader {
      height: 1rem;
      display: flex;
      align-items: center;
      gap: 0.33rem;
      .loader {
        width: 0.375rem;
        height: 0.375rem;
        background-color: var(--dimmed-text-color);
      }
    
    }
  }

  .tool-results {
    padding: 1rem;
    padding-top: 0.5rem;
    &:empty {
      display: none;
    }
  }

  .tool-values {
    border-top: 1px solid var(--tool-border-color);
    padding: 0.5rem;

    .tool-values-header {
      font-weight: var(--font-weight-medium);
      margin-bottom: 0.5rem;
    }

    .tool-values-list {

      padding: 0 0.5rem;
      display: grid;
      grid-template-columns: 1fr 4fr;
      gap: 0.5rem;

      .tool-value {
        display: contents;

        .value-key {
          font-weight: var(--font-weight-medium);
          color: var(--tool-key-text-color);
        }

        .value-value {
          color: var(--tool-value-text-color);
          word-break: break-all;
        }
      }
    }
  }

  &.canceled {
    opacity: 0.6;

    .tool-header .tool-name {
      text-decoration: line-through;
      color: var(--dimmed-text-color);
    }
  }

  &.has-error {
    border-color: var(--color-error);

    .tool-header {
      .tool-error-indicator {
        display: flex;
        align-items: center;
        gap: 0.25rem;
        color: var(--color-error);
        font-size: 0.875rem;

        svg {
          width: 1rem;
          height: 1rem;
        }
      }
    }

    .tool-health-link {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.75rem 1rem;
      border-top: 1px solid var(--color-error);
      background: var(--color-error-container);
      color: var(--color-error);
      font-size: 0.875rem;

      svg {
        width: 1rem;
        height: 1rem;
      }

      .link-button {
        margin-left: auto;
        background: var(--color-error);
        color: white;
        border: none;
        padding: 0.375rem 0.75rem;
        border-radius: 4px;
        font-size: 0.8125rem;
        font-weight: 500;
        cursor: pointer;
        transition: opacity 0.2s ease;

        &:hover {
          opacity: 0.9;
        }
      }
    }
  }

}


</style>
