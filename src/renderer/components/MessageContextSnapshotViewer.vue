<template>
  <div class="message-context-snapshot-viewer" :class="{ visible: visible }" @click.self="$emit('close')">
    <div class="panel">
      <div class="header">
        <div class="title">{{ t('messageContext.title') }}</div>
        <ButtonIcon class="close" @click="$emit('close')">
          <XIcon />
        </ButtonIcon>
      </div>

      <div class="content" v-if="snapshot">
        <div class="section">
          <div class="section-header">
            <BoxIcon class="section-icon" />
            <span class="section-title">{{ t('contextPanel.model') }}</span>
            <div class="flex-push"></div>
            <span class="status-tag" :class="{ disabled: snapshot.model.disabled }">
              {{ snapshot.model.disabled ? t('messageContext.disabled') : t('messageContext.enabled') }}
            </span>
          </div>
          <div class="section-content">
            <div class="context-item" :class="{ dimmed: snapshot.model.disabled }">
              <span class="item-name">{{ snapshot.model.modelName || snapshot.model.model }}</span>
              <span class="item-desc">{{ snapshot.model.engine }}</span>
            </div>
          </div>
        </div>

        <div class="section" v-if="snapshot.instructions">
          <div class="section-header">
            <FeatherIcon class="section-icon" />
            <span class="section-title">{{ t('contextPanel.instructions') }}</span>
            <div class="flex-push"></div>
            <span class="status-tag" :class="{ disabled: snapshot.instructions.disabled }">
              {{ snapshot.instructions.disabled ? t('messageContext.disabled') : t('messageContext.enabled') }}
            </span>
          </div>
          <div class="section-content">
            <div class="context-item" :class="{ dimmed: snapshot.instructions.disabled }">
              <span class="item-name">{{ snapshot.instructions.label }}</span>
            </div>
          </div>
        </div>

        <div class="section" v-if="snapshot.tools.toolList.length > 0">
          <div class="section-header">
            <WrenchIcon class="section-icon" />
            <span class="section-title">{{ t('contextPanel.tools') }}</span>
            <span class="item-count">({{ enabledToolsCount }}/{{ snapshot.tools.toolList.length }})</span>
          </div>
          <div class="section-content">
            <div
              v-for="tool in snapshot.tools.toolList"
              :key="tool.id"
              class="context-item"
              :class="{ dimmed: tool.disabled }"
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
              <span class="status-tag" :class="{ disabled: tool.disabled }">
                {{ tool.disabled ? t('messageContext.disabled') : t('messageContext.enabled') }}
              </span>
            </div>
          </div>
        </div>

        <div class="section" v-if="snapshot.docrepos.length > 0">
          <div class="section-header">
            <DatabaseIcon class="section-icon" />
            <span class="section-title">{{ t('contextPanel.docrepos') }}</span>
            <span class="item-count">({{ enabledDocreposCount }}/{{ snapshot.docrepos.length }})</span>
          </div>
          <div class="section-content">
            <div
              v-for="repo in snapshot.docrepos"
              :key="repo.id"
              class="context-item"
              :class="{ dimmed: repo.disabled }"
            >
              <div class="tool-icon">
                <FolderIcon />
              </div>
              <div class="tool-info">
                <span class="item-name">{{ repo.name }}</span>
              </div>
              <div class="flex-push"></div>
              <span class="status-tag" :class="{ disabled: repo.disabled }">
                {{ repo.disabled ? t('messageContext.disabled') : t('messageContext.enabled') }}
              </span>
            </div>
          </div>
        </div>

        <div class="section" v-if="snapshot.agent">
          <div class="section-header">
            <BotIcon class="section-icon" />
            <span class="section-title">{{ t('contextPanel.agent') }}</span>
            <div class="flex-push"></div>
            <span class="status-tag" :class="{ disabled: snapshot.agent.disabled }">
              {{ snapshot.agent.disabled ? t('messageContext.disabled') : t('messageContext.enabled') }}
            </span>
          </div>
          <div class="section-content">
            <div class="context-item" :class="{ dimmed: snapshot.agent.disabled }">
              <span class="item-name">{{ snapshot.agent.name }}</span>
            </div>
          </div>
        </div>

        <div class="section" v-if="snapshot.workspace">
          <div class="section-header">
            <MonitorIcon class="section-icon" />
            <span class="section-title">{{ t('contextPanel.workspace') }}</span>
            <div class="flex-push"></div>
            <span class="status-tag" :class="{ disabled: snapshot.workspace.disabled }">
              {{ snapshot.workspace.disabled ? t('messageContext.disabled') : t('messageContext.enabled') }}
            </span>
          </div>
          <div class="section-content">
            <div class="context-item" :class="{ dimmed: snapshot.workspace.disabled }">
              <span class="item-name">{{ snapshot.workspace.name }}</span>
            </div>
          </div>
        </div>

        <div class="footer">
          <div class="timestamp">{{ t('messageContext.snapshotTime') }}: {{ formatTime }}</div>
        </div>
      </div>

      <div class="empty-state" v-else>
        <InfoIcon class="icon" />
        <span>{{ t('messageContext.noSnapshot') }}</span>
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
  DatabaseIcon,
  BotIcon,
  MonitorIcon,
  FolderIcon,
  PlugIcon,
  ServerIcon,
  InfoIcon,
  XIcon
} from 'lucide-vue-next'
import ButtonIcon from '@components/ButtonIcon.vue'
import { t } from '@services/i18n'
import type { ContextSnapshot } from 'types/context_panel'

const props = defineProps({
  visible: {
    type: Boolean,
    default: false
  },
  snapshot: {
    type: Object as () => ContextSnapshot | undefined,
    default: undefined
  }
})

defineEmits(['close'])

const enabledToolsCount = computed(() => {
  return props.snapshot?.tools?.toolList?.filter(t => !t.disabled).length ?? 0
})

const enabledDocreposCount = computed(() => {
  return props.snapshot?.docrepos?.filter(d => !d.disabled).length ?? 0
})

const formatTime = computed(() => {
  if (!props.snapshot?.timestamp) return ''
  const date = new Date(props.snapshot.timestamp)
  return date.toLocaleString()
})
</script>

<style scoped>
.message-context-snapshot-viewer {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: var(--color-scrim);
  z-index: 1000;
  opacity: 0;
  visibility: hidden;
  transition: all 0.2s ease;
  display: flex;
  justify-content: flex-end;
}

.message-context-snapshot-viewer.visible {
  opacity: 1;
  visibility: visible;
}

.panel {
  width: 380px;
  height: 100%;
  background: var(--color-surface-lowest);
  border-left: 1px solid var(--color-border);
  transform: translateX(100%);
  transition: transform 0.2s ease;
  display: flex;
  flex-direction: column;
}

.message-context-snapshot-viewer.visible .panel {
  transform: translateX(0);
}

.header {
  display: flex;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid var(--color-border);
  gap: 12px;
}

.header .title {
  font-size: 16px;
  font-weight: 600;
  color: var(--color-text);
  flex: 1;
}

.header .close {
  padding: 4px;
}

.content {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.section {
  background: var(--color-surface-base);
  border: 1px solid var(--color-outline-variant);
  border-radius: 8px;
  overflow: hidden;
}

.section-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  background: var(--color-surface-high);
  border-bottom: 1px solid var(--color-outline-variant);
}

.section-icon {
  width: 16px;
  height: 16px;
  color: var(--color-text-muted);
}

.section-title {
  font-size: 14px;
  font-weight: 500;
  color: var(--color-text);
}

.item-count {
  font-size: 12px;
  color: var(--color-text-muted);
  margin-left: auto;
}

.status-tag {
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  padding: 2px 8px;
  border-radius: 10px;
  background: var(--color-success-container);
  color: var(--color-on-success-container);
}

.status-tag.disabled {
  background: var(--color-error-container);
  color: var(--color-on-error-container);
}

.flex-push {
  flex: 1;
}

.section-content {
  padding: 8px 0;
}

.context-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  transition: opacity 0.2s ease;
}

.context-item.dimmed {
  opacity: 0.4;
}

.context-item:hover {
  background: var(--color-surface-high);
}

.item-name {
  font-size: 13px;
  font-weight: 500;
  color: var(--color-text);
}

.item-desc {
  font-size: 11px;
  color: var(--color-text-muted);
}

.tool-icon {
  width: 28px;
  height: 28px;
  border-radius: 6px;
  background: var(--color-surface-high);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.tool-icon svg {
  width: 14px;
  height: 14px;
  color: var(--color-text-muted);
}

.tool-icon.plugin svg {
  color: var(--color-primary);
}

.tool-icon.mcp svg {
  color: var(--color-tertiary);
}

.tool-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
  min-width: 0;
}

.tool-info .item-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.footer {
  padding: 16px;
  border-top: 1px solid var(--color-border);
  background: var(--color-surface-base);
}

.timestamp {
  font-size: 11px;
  color: var(--color-text-muted);
  text-align: center;
}

.empty-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 24px;
  color: var(--color-text-muted);
}

.empty-state .icon {
  width: 48px;
  height: 48px;
  opacity: 0.5;
}
</style>
