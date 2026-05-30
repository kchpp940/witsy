<template>
  <div class="mcp-health-center">
    <header>
      <div class="title">
        <ActivityIcon />
        {{ t('mcp.healthCenter.title') }}
      </div>
      <div class="status-summary">
        <div class="summary-item" :class="{ 'has-errors': mcpStore.hasAnyErrors() }">
          <AlertTriangleIcon v-if="mcpStore.hasAnyErrors()" />
          <CheckCircleIcon v-else />
          {{ mcpStore.hasAnyErrors() ? t('mcp.healthCenter.hasIssues') : t('mcp.healthCenter.allHealthy') }}
        </div>
        <div class="summary-item">
          <ServerIcon />
          {{ t('mcp.healthCenter.serversCount', { count: mcpStore.servers.length }) }}
        </div>
        <div class="summary-item" v-if="mcpStore.getTotalFailures() > 0">
          <XCircleIcon />
          {{ t('mcp.healthCenter.totalFailures', { count: mcpStore.getTotalFailures() }) }}
        </div>
      </div>
    </header>

    <main>
      <div class="servers-health-list">
        <div
          v-for="server in mcpStore.getServersWithHealth()"
          :key="server.uuid"
          :ref="(el) => { if (el && server.uuid) serverCardRefs[server.uuid] = el as HTMLDivElement }"
          class="server-health-card"
          :class="{
            'server-disabled': server.state === 'disabled',
            'highlighted': server.uuid === props.highlightServerUuid
          }"
        >
          <div class="server-header">
            <div class="server-info">
              <div class="server-icon">
                <img
                  v-if="getFaviconUrl(server) && !failedFavicons.has(server.uuid || '')"
                  :src="getFaviconUrl(server)"
                  class="server-favicon"
                  alt="Server icon"
                  @error="onFaviconError(server.uuid || '')"
                />
                <ServerIcon v-else />
              </div>
              <div class="server-details">
                <div class="server-name">{{ getServerName(server) }}</div>
                <div class="server-url">{{ server.type }}: {{ server.url }}</div>
              </div>
            </div>
            <div class="server-status-badges">
              <div
                class="status-badge"
                :class="`connection-${getHealth(server).connectionStatus}`"
              >
                {{ getConnectionStatusText(getHealth(server).connectionStatus) }}
              </div>
              <div
                v-if="server.oauth"
                class="status-badge"
                :class="`oauth-${getHealth(server).oauthStatus}`"
              >
                {{ getOAuthStatusText(getHealth(server).oauthStatus) }}
              </div>
            </div>
          </div>

          <div class="server-stats">
            <div class="stat-item">
              <WrenchIcon />
              <span>{{ t('mcp.healthCenter.toolCount', { count: getHealth(server).toolCount }) }}</span>
            </div>
            <div class="stat-item" v-if="getHealth(server).lastConnected">
              <ClockIcon />
              <span>{{ t('mcp.healthCenter.lastConnected', { time: formatTime(getHealth(server).lastConnected) }) }}</span>
            </div>
            <div class="stat-item" v-if="getHealth(server).recentFailures.length > 0">
              <AlertTriangleIcon class="error-icon" />
              <span>{{ t('mcp.healthCenter.recentFailures', { count: getHealth(server).recentFailures.length }) }}</span>
            </div>
          </div>

          <div class="server-actions">
            <button
              class="secondary small"
              @click="onRestart(server)"
              :disabled="server.state === 'disabled'"
            >
              <RefreshCwIcon />
              {{ t('mcp.healthCenter.restart') }}
            </button>
            <button
              v-if="server.oauth && getHealth(server).oauthStatus !== 'authorized'"
              class="primary small"
              @click="onReauthorize(server)"
              :disabled="isReauthorizing[server.uuid || '']"
            >
              <KeyIcon />
              {{ isReauthorizing[server.uuid || ''] ? t('mcp.healthCenter.reauthorizing') : t('mcp.healthCenter.reauthorize') }}
            </button>
            <button
              v-if="getHealth(server).recentFailures.length > 0"
              class="tertiary small"
              @click="onClearFailures(server)"
            >
              <Trash2Icon />
              {{ t('mcp.healthCenter.clearFailures') }}
            </button>
          </div>

          <div v-if="getHealth(server).toolChanges.length > 0" class="tool-changes">
            <div class="section-header">
              <GitBranchIcon />
              {{ t('mcp.healthCenter.recentChanges') }}
              <button class="tertiary tiny" @click="onClearChanges(server)">
                {{ t('mcp.healthCenter.clear') }}
              </button>
            </div>
            <div class="changes-list">
              <div
                v-for="change in getHealth(server).toolChanges.slice(0, 5)"
                :key="change.timestamp + change.toolName"
                class="change-item"
                :class="change.type"
              >
                <PlusIcon v-if="change.type === 'added'" />
                <MinusIcon v-else-if="change.type === 'removed'" />
                <EditIcon v-else />
                <span class="change-tool">{{ change.toolName }}</span>
                <span class="change-time">{{ formatTime(change.timestamp) }}</span>
              </div>
            </div>
          </div>

          <div v-if="getHealth(server).recentFailures.length > 0" class="recent-failures">
            <div class="section-header">
              <XCircleIcon class="error-icon" />
              {{ t('mcp.healthCenter.recentFailuresTitle') }}
            </div>
            <div class="failures-list">
              <div
                v-for="failure in getHealth(server).recentFailures.slice(0, 10)"
                :key="failure.id"
                class="failure-item"
              >
                <div class="failure-header">
                  <span class="failure-tool">{{ failure.toolName }}</span>
                  <span class="failure-time">{{ formatTime(failure.timestamp) }}</span>
                </div>
                <div class="failure-error">{{ failure.error }}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import {
  ActivityIcon,
  AlertTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  EditIcon,
  GitBranchIcon,
  KeyIcon,
  MinusIcon,
  PlusIcon,
  RefreshCwIcon,
  ServerIcon,
  Trash2Icon,
  WrenchIcon,
  XCircleIcon
} from 'lucide-vue-next'
import { reactive, watch, nextTick } from 'vue'
import { t } from '@services/i18n'
import { mcpStore } from '@services/mcpStore'
import { McpServer, McpServerHealth } from 'types/mcp'

const props = defineProps<{
  highlightServerUuid?: string
}>()

const failedFavicons = reactive<Set<string>>(new Set())
const isReauthorizing = reactive<Record<string, boolean>>({})
const serverCardRefs = reactive<Record<string, HTMLDivElement | null>>({})

watch(() => props.highlightServerUuid, async (serverUuid) => {
  if (serverUuid) {
    await nextTick()
    const card = serverCardRefs[serverUuid]
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }
}, { immediate: true })

const getServerName = (server: McpServer): string => {
  if (server.label && server.label.trim().length) {
    return server.label.trim()
  }
  if (['http', 'sse'].includes(server.type)) {
    try {
      return new URL(server.url).hostname
    } catch {
      return server.url
    }
  }
  return server.command || server.url
}

const getFaviconUrl = (server: McpServer): string | null => {
  if (!['http', 'sse'].includes(server.type) || !server.url) {
    return null
  }

  try {
    const url = new URL(server.url)
    const hostname = url.hostname
    const parts = hostname.split('.')
    let domain = hostname

    if (parts.length > 2) {
      domain = parts.slice(-2).join('.')
    }

    return `https://s2.googleusercontent.com/s2/favicons?sz=32&domain_url=${encodeURIComponent(domain)}`
  } catch {
    return null
  }
}

const onFaviconError = (serverUuid: string): void => {
  failedFavicons.add(serverUuid)
}

const getHealth = (server: McpServer): McpServerHealth => {
  return mcpStore.getServerHealth(server.uuid || '') || {
    serverUuid: server.uuid || '',
    connectionStatus: 'disconnected',
    oauthStatus: 'unknown',
    lastConnected: null,
    lastDisconnected: null,
    toolChanges: [],
    recentFailures: [],
    toolCount: 0,
    previousToolNames: []
  }
}

const getConnectionStatusText = (status: string): string => {
  const statusMap: Record<string, string> = {
    connected: t('mcp.healthCenter.statusConnected'),
    connecting: t('mcp.healthCenter.statusConnecting'),
    disconnected: t('mcp.healthCenter.statusDisconnected'),
    error: t('mcp.healthCenter.statusError')
  }
  return statusMap[status] || status
}

const getOAuthStatusText = (status: string): string => {
  const statusMap: Record<string, string> = {
    authorized: t('mcp.healthCenter.oauthAuthorized'),
    expired: t('mcp.healthCenter.oauthExpired'),
    unauthorized: t('mcp.healthCenter.oauthUnauthorized'),
    unknown: t('mcp.healthCenter.oauthUnknown')
  }
  return statusMap[status] || status
}

const formatTime = (timestamp: number): string => {
  const date = new Date(timestamp)
  const now = new Date()
  const diff = now.getTime() - date.getTime()

  if (diff < 60000) {
    return t('mcp.healthCenter.justNow')
  }
  if (diff < 3600000) {
    return t('mcp.healthCenter.minutesAgo', { count: Math.floor(diff / 60000) })
  }
  if (diff < 86400000) {
    return t('mcp.healthCenter.hoursAgo', { count: Math.floor(diff / 3600000) })
  }
  return date.toLocaleDateString() + ' ' + date.toLocaleTimeString()
}

const onRestart = async (server: McpServer): Promise<void> => {
  if (!server.uuid) return
  await mcpStore.restartServer(server.uuid)
}

const onReauthorize = async (server: McpServer): Promise<void> => {
  if (!server.uuid) return
  isReauthorizing[server.uuid] = true
  try {
    await mcpStore.reauthorizeServer(server.uuid)
    await mcpStore.loadServersWithTools()
  } finally {
    isReauthorizing[server.uuid] = false
  }
}

const onClearFailures = async (server: McpServer): Promise<void> => {
  if (!server.uuid) return
  await mcpStore.clearServerFailures(server.uuid)
  await mcpStore.loadServersWithTools()
}

const onClearChanges = async (server: McpServer): Promise<void> => {
  if (!server.uuid) return
  await mcpStore.clearToolChanges(server.uuid)
}
</script>

<style scoped>
.mcp-health-center {
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;

  header {
    flex-shrink: 0;
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1.5rem 2rem;
    border-bottom: 1px solid var(--border-color);

    .title {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 1.25rem;
      font-weight: 600;
      color: var(--text-color);

      svg {
        width: 1.5rem;
        height: 1.5rem;
      }
    }

    .status-summary {
      display: flex;
      gap: 1rem;

      .summary-item {
        display: flex;
        align-items: center;
        gap: 0.375rem;
        padding: 0.5rem 0.75rem;
        background: var(--color-surface);
        border-radius: 6px;
        font-size: 0.875rem;
        color: var(--faded-text-color);

        svg {
          width: 1rem;
          height: 1rem;
        }

        &.has-errors {
          color: var(--color-error);
          background: var(--color-error-container);
        }
      }
    }
  }

  main {
    flex: 1;
    overflow-y: auto;
    padding: 2rem;
  }

  .servers-health-list {
    display: flex;
    flex-direction: column;
    gap: 1rem;

    .server-health-card {
      background: var(--color-surface);
      border: 1px solid var(--border-color);
      border-radius: 8px;
      padding: 1.5rem;
      transition: all 0.2s ease;

      &.server-disabled {
        opacity: 0.5;
        pointer-events: none;
      }

      &.highlighted {
        border-color: var(--color-primary);
        box-shadow: 0 0 0 3px var(--color-primary-container);
        animation: highlight-pulse 2s ease-in-out;
      }

      .server-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        margin-bottom: 1rem;

        .server-info {
          display: flex;
          gap: 1rem;
          align-items: center;

          .server-icon {
            width: 40px;
            height: 40px;
            display: flex;
            align-items: center;
            justify-content: center;
            background: var(--background-color);
            border-radius: 8px;

            svg {
              width: 24px;
              height: 24px;
              color: var(--faded-text-color);
            }

            .server-favicon {
              width: 24px;
              height: 24px;
              object-fit: contain;
            }
          }

          .server-details {
            .server-name {
              font-weight: 600;
              color: var(--text-color);
              margin-bottom: 0.25rem;
            }

            .server-url {
              font-size: 0.875rem;
              color: var(--faded-text-color);
              font-family: SF Mono, Monaco, Andale Mono, Ubuntu Mono, monospace;
            }
          }
        }

        .server-status-badges {
          display: flex;
          gap: 0.5rem;

          .status-badge {
            padding: 0.25rem 0.75rem;
            border-radius: 9999px;
            font-size: 0.75rem;
            font-weight: 500;

            &.connection-connected {
              background: var(--color-success-container);
              color: var(--color-success);
            }

            &.connection-connecting {
              background: var(--color-primary-container);
              color: var(--color-primary);
            }

            &.connection-disconnected {
              background: var(--faded-text-color);
              color: var(--background-color);
            }

            &.connection-error {
              background: var(--color-error-container);
              color: var(--color-error);
            }

            &.oauth-authorized {
              background: var(--color-success-container);
              color: var(--color-success);
            }

            &.oauth-expired {
              background: var(--color-warning-container);
              color: var(--color-warning);
            }

            &.oauth-unauthorized {
              background: var(--color-error-container);
              color: var(--color-error);
            }

            &.oauth-unknown {
              background: var(--faded-text-color);
              color: var(--background-color);
            }
          }
        }
      }

      .server-stats {
        display: flex;
        gap: 1.5rem;
        margin-bottom: 1rem;
        padding-bottom: 1rem;
        border-bottom: 1px solid var(--border-color);

        .stat-item {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          font-size: 0.875rem;
          color: var(--faded-text-color);

          svg {
            width: 1rem;
            height: 1rem;
          }

          .error-icon {
            color: var(--color-error);
          }
        }
      }

      .server-actions {
        display: flex;
        gap: 0.5rem;
        margin-bottom: 1rem;

        button {
          display: flex;
          align-items: center;
          gap: 0.375rem;

          svg {
            width: 1rem;
            height: 1rem;
          }
        }
      }

      .tool-changes,
      .recent-failures {
        margin-top: 1rem;
        padding-top: 1rem;
        border-top: 1px solid var(--border-color);

        .section-header {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          font-weight: 600;
          color: var(--text-color);
          margin-bottom: 0.75rem;

          svg {
            width: 1rem;
            height: 1rem;
          }

          .error-icon {
            color: var(--color-error);
          }

          button {
            margin-left: auto;
          }
        }

        .changes-list,
        .failures-list {
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
        }

        .change-item {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          padding: 0.5rem 0.75rem;
          background: var(--background-color);
          border-radius: 4px;
          font-size: 0.875rem;

          svg {
            width: 1rem;
            height: 1rem;
          }

          &.added svg {
            color: var(--color-success);
          }

          &.removed svg {
            color: var(--color-error);
          }

          &.modified svg {
            color: var(--color-warning);
          }

          .change-tool {
            flex: 1;
            color: var(--text-color);
            font-family: SF Mono, Monaco, Andale Mono, Ubuntu Mono, monospace;
          }

          .change-time {
            color: var(--faded-text-color);
          }
        }

        .failure-item {
          padding: 0.75rem;
          background: var(--color-error-container);
          border-radius: 4px;

          .failure-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 0.25rem;

            .failure-tool {
              font-weight: 600;
              color: var(--color-error);
              font-family: SF Mono, Monaco, Andale Mono, Ubuntu Mono, monospace;
            }

            .failure-time {
              font-size: 0.75rem;
              color: var(--faded-text-color);
            }
          }

          .failure-error {
            font-size: 0.875rem;
            color: var(--text-color);
            word-break: break-word;
          }
        }
      }
    }
  }
}

@keyframes highlight-pulse {
  0%, 100% {
    box-shadow: 0 0 0 3px var(--color-primary-container);
  }
  50% {
    box-shadow: 0 0 0 6px var(--color-primary-container);
  }
}
</style>
