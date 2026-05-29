
<template>
  <div class="conversation-context-panel">
    <div class="header">
      <div class="title">{{ t('contextPanel.title') }}</div>
      <ButtonIcon class="close" @click="$emit('close')">
        <LayersIcon />
      </ButtonIcon>
    </div>

    <div class="content" v-if="contextState">
      <div v-if="activeContextCount === 0" class="empty-state">
        <InfoIcon class="icon" />
        <span>{{ t('contextPanel.noActiveContext') }}</span>
      </div>

      <div class="section" v-if="contextState.model">
        <div class="section-header">
          <BoxIcon class="section-icon" />
          <span class="section-title">{{ t('contextPanel.model') }}</span>
          <div class="flex-push"></div>
          <button
            class="toggle-btn"
            :class="{ disabled: !contextState.model.enabled }"
            @click="toggleModelTempDisabled"
            :title="contextState.model.enabled ? t('contextPanel.tempDisable') : t('contextPanel.tempEnable')"
          >
            <PowerIcon v-if="contextState.model.enabled" />
            <PowerOffIcon v-else />
          </button>
        </div>
        <div class="section-content">
          <div class="context-item" :class="{ dimmed: !contextState.model.enabled }">
            <span class="item-name">{{ contextState.model.modelName }}</span>
            <span class="item-desc">{{ contextState.model.engine }}</span>
          </div>
        </div>
      </div>

      <div class="section" v-if="contextState.instructions.instruction">
        <div class="section-header">
          <FeatherIcon class="section-icon" />
          <span class="section-title">{{ t('contextPanel.instructions') }}</span>
          <div class="flex-push"></div>
          <button
            class="toggle-btn"
            :class="{ disabled: !contextState.instructions.enabled }"
            @click="toggleInstructionsTempDisabled"
            :title="contextState.instructions.enabled ? t('contextPanel.tempDisable') : t('contextPanel.tempEnable')"
          >
            <PowerIcon v-if="contextState.instructions.enabled" />
            <PowerOffIcon v-else />
          </button>
        </div>
        <div class="section-content">
          <div class="context-item" :class="{ dimmed: !contextState.instructions.enabled }">
            <span class="item-name">{{ contextState.instructions.instruction.label }}</span>
            <span class="item-desc instructions-preview">{{ previewText(contextState.instructions.instruction.instructions, 80) }}</span>
          </div>
        </div>
      </div>

      <div class="section" v-if="contextState.tools.availableTools.length > 0">
        <div class="section-header">
          <WrenchIcon class="section-icon" />
          <span class="section-title">{{ t('contextPanel.tools') }}</span>
          <span class="item-count">({{ enabledToolsCount }})</span>
        </div>
        <div class="section-content">
          <div
            v-for="tool in contextState.tools.availableTools"
            :key="tool.id"
            class="context-item"
            :class="{ dimmed: !tool.enabled }"
            @click="toggleToolTempDisabled(tool.id)"
          >
            <div class="tool-icon" :class="tool.type">
              <PlugIcon v-if="tool.type === 'plugin'" />
              <ServerIcon v-else />
            </div>
            <div class="tool-info">
              <span class="item-name">{{ tool.name }}</span>
              <span class="item-desc">{{ tool.type }}</span>
            </div>
            <div class="flex-push"></div>
            <button
              class="toggle-btn inline"
              :class="{ disabled: !tool.enabled }"
              @click.stop="toggleToolTempDisabled(tool.id)"
              :title="tool.enabled ? t('contextPanel.tempDisable') : t('contextPanel.tempEnable')"
            >
              <PowerIcon v-if="tool.enabled" />
              <PowerOffIcon v-else />
            </button>
          </div>
        </div>
      </div>

      <div class="section" v-if="contextState.docrepos.length > 0">
        <div class="section-header">
          <LightbulbIcon class="section-icon" />
          <span class="section-title">{{ t('contextPanel.docrepos') }}</span>
          <span class="item-count">({{ enabledDocreposCount }})</span>
        </div>
        <div class="section-content">
          <div
            v-for="docrepo in contextState.docrepos"
            :key="docrepo.id"
            class="context-item"
            :class="{ dimmed: !docrepo.enabled }"
            @click="toggleDocrepoTempDisabled(docrepo.id)"
          >
            <DatabaseIcon class="section-icon small" />
            <span class="item-name">{{ docrepo.name }}</span>
            <div class="flex-push"></div>
            <button
              class="toggle-btn inline"
              :class="{ disabled: !docrepo.enabled }"
              @click.stop="toggleDocrepoTempDisabled(docrepo.id)"
              :title="docrepo.enabled ? t('contextPanel.tempDisable') : t('contextPanel.tempEnable')"
            >
              <PowerIcon v-if="docrepo.enabled" />
              <PowerOffIcon v-else />
            </button>
          </div>
        </div>
      </div>

      <div class="section" v-if="contextState.agent.agent">
        <div class="section-header">
          <BotIcon class="section-icon" />
          <span class="section-title">{{ t('contextPanel.agent') }}</span>
        </div>
        <div class="section-content">
          <div class="context-item">
            <span class="item-name">{{ contextState.agent.agent.name }}</span>
            <span class="item-desc">{{ previewText(contextState.agent.agent.description, 60) }}</span>
          </div>
        </div>
      </div>

      <div class="section" v-if="contextState.workspace.workspace">
        <div class="section-header">
          <FolderIcon class="section-icon" />
          <span class="section-title">{{ t('contextPanel.workspace') }}</span>
        </div>
        <div class="section-content">
          <div class="context-item">
            <span class="item-name">{{ contextState.workspace.workspace.name }}</span>
          </div>
        </div>
      </div>

      <div class="footer" v-if="hasTempDisabled">
        <div class="warning">
          <AlertTriangleIcon class="icon" />
          <span>{{ t('contextPanel.tempDisabledWarning') }}</span>
        </div>
        <button class="reset-btn" @click="resetTempDisabled">
          <RotateCcwIcon class="icon" />
          {{ t('contextPanel.resetAll') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  BoxIcon,
  FeatherIcon,
  WrenchIcon,
  LightbulbIcon,
  BotIcon,
  FolderIcon,
  LayersIcon,
  PowerIcon,
  PowerOffIcon,
  DatabaseIcon,
  PlugIcon,
  ServerIcon,
  InfoIcon,
  AlertTriangleIcon,
  RotateCcwIcon
} from 'lucide-vue-next'
import ButtonIcon from './ButtonIcon.vue'
import { t } from '@services/i18n'
import type { ContextPanelState, TemporarilyDisabledItems } from 'types/context_panel'

interface Props {
  contextState: ContextPanelState
  temporarilyDisabled: TemporarilyDisabledItems
  activeContextCount: number
}

const props = defineProps<Props>()

const emit = defineEmits<{
  close: []
  toggleTool: [toolId: string]
  toggleDocrepo: [docrepoId: string]
  toggleModel: []
  toggleInstructions: []
  reset: []
}>()

const enabledToolsCount = computed(() => {
  return props.contextState.tools.availableTools.filter(t => t.enabled).length
})

const enabledDocreposCount = computed(() => {
  return props.contextState.docrepos.filter(d => d.enabled).length
})

const hasTempDisabled = computed(() => {
  return (
    props.temporarilyDisabled.model ||
    props.temporarilyDisabled.tools.length > 0 ||
    props.temporarilyDisabled.docrepos.length > 0 ||
    props.temporarilyDisabled.instructions
  )
})

const previewText = (text: string, maxLength: number): string => {
  if (!text) return ''
  if (text.length <= maxLength) return text
  return text.substring(0, maxLength) + '...'
}

const toggleToolTempDisabled = (toolId: string) => {
  emit('toggleTool', toolId)
}

const toggleDocrepoTempDisabled = (docrepoId: string) => {
  emit('toggleDocrepo', docrepoId)
}

const toggleModelTempDisabled = () => {
  emit('toggleModel')
}

const toggleInstructionsTempDisabled = () => {
  emit('toggleInstructions')
}

const resetTempDisabled = () => {
  emit('reset')
}
</script>

<style scoped>
.conversation-context-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  background-color: var(--message-list-bg-color);
  border-left: 1px solid var(--sidebar-border-color);
  overflow: hidden;

  .header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.75rem 1rem;
    border-bottom: 1px solid var(--sidebar-border-color);
    flex-shrink: 0;

    .title {
      flex: 1;
      font-weight: 600;
      font-size: 1rem;
    }

    .close {
      opacity: 0.7;
      &:hover {
        opacity: 1;
      }
    }
  }

  .content {
    flex: 1;
    overflow-y: auto;
    padding: 0.5rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 2rem 1rem;
    color: var(--faded-text-color);
    gap: 0.5rem;
    text-align: center;

    .icon {
      width: 2rem;
      height: 2rem;
      opacity: 0.5;
    }
  }

  .section {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;

    .section-header {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.5rem 0.75rem;
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--faded-text-color);
      text-transform: uppercase;
      letter-spacing: 0.025em;

      .section-icon {
        width: 1rem;
        height: 1rem;
        &.small {
          width: 0.875rem;
          height: 0.875rem;
        }
      }

      .section-title {
        font-size: 0.75rem;
      }

      .item-count {
        font-size: 0.7rem;
        opacity: 0.7;
      }

      .flex-push {
        flex: 1;
      }
    }

    .section-content {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
  }

  .context-item {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 0.75rem;
    border-radius: 0.375rem;
    cursor: pointer;
    transition: background-color 0.15s ease;

    &:hover {
      background-color: var(--color-secondary-container);
    }

    &.dimmed {
      opacity: 0.4;

      &:hover {
        opacity: 0.6;
      }
    }

    .item-name {
      font-size: 0.875rem;
      font-weight: 500;
      color: var(--text-color);
    }

    .item-desc {
      font-size: 0.75rem;
      color: var(--faded-text-color);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;

      &.instructions-preview {
        font-style: italic;
      }
    }

    .tool-icon {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 1.25rem;
      height: 1.25rem;
      border-radius: 0.25rem;
      flex-shrink: 0;

      svg {
        width: 0.75rem;
        height: 0.75rem;
        color: var(--color-surface);
      }

      &.plugin {
        background-color: var(--highlight-color);
      }

      &.mcp {
        background-color: var(--color-success);
      }
    }

    .tool-info {
      display: flex;
      flex-direction: column;
      gap: 1px;
      min-width: 0;
    }

    .flex-push {
      flex: 1;
    }
  }

  .toggle-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 1.5rem;
    height: 1.5rem;
    border: none;
    background: transparent;
    border-radius: 0.25rem;
    cursor: pointer;
    color: var(--color-success);
    transition: all 0.15s ease;

    &:hover {
      background-color: var(--color-secondary-container);
    }

    &.disabled {
      color: var(--color-error);
    }

    &.inline {
      width: 1.25rem;
      height: 1.25rem;
    }

    svg {
      width: 1rem;
      height: 1rem;
    }
  }

  .footer {
    flex-shrink: 0;
    padding: 0.75rem 1rem;
    border-top: 1px solid var(--sidebar-border-color);
    display: flex;
    flex-direction: column;
    gap: 0.5rem;

    .warning {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.75rem;
      color: var(--color-warning);

      .icon {
        width: 1rem;
        height: 1rem;
        flex-shrink: 0;
      }
    }

    .reset-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      padding: 0.5rem 1rem;
      border: 1px solid var(--sidebar-border-color);
      background-color: var(--color-surface-high);
      color: var(--text-color);
      border-radius: 0.375rem;
      font-size: 0.875rem;
      cursor: pointer;
      transition: all 0.15s ease;

      &:hover {
        background-color: var(--color-secondary-container);
      }

      .icon {
        width: 1rem;
        height: 1rem;
      }
    }
  }
}
</style>
