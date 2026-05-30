import type { ToolSelection } from 'types/llm'
import type { McpServer, McpServerWithTools, McpTool } from 'types/mcp'
import type { MenuItem } from 'types/menu'
import { computed, onMounted, ref, watch, type Ref } from 'vue'
import { t } from '@services/i18n'
import { enabledPlugins } from '@services/plugins/plugins'
import { store } from '@services/store'
import { mcpStore } from '@services/mcpStore'
import * as ts from '@renderer/utils/tool_selection'

export interface UseToolsMenuOptions {
  toolSelection: Ref<ToolSelection | undefined>
  contextMenuRef: Ref<any>
  emit: (event: any, ...args: any[]) => void
}

export function useToolsMenu(options: UseToolsMenuOptions) {
  const { toolSelection, contextMenuRef, emit } = options

  const allPluginsTools = ref<ToolSelection>([])
  const pluginsStatusComputed = ref<ts.ToolStatus>('all')
  const enabledPluginsList = ref<string[]>([])

  onMounted(async () => {
    allPluginsTools.value = await ts.allPluginsTools()
    enabledPluginsList.value = await enabledPlugins(store.config)
    mcpStore.init()
    mcpStore.loadServersWithTools()

    watch(() => toolSelection.value, async () => {
      pluginsStatusComputed.value = await ts.pluginsStatus(toolSelection.value)
    }, { deep: true, immediate: true })
  })

  const pluginStatus = (pluginName: string): ts.ToolStatus => {
    return ts.pluginStatus(toolSelection.value, pluginName)
  }

  const serverToolsStatus = (server: McpServerWithTools): ts.ToolStatus => {
    return ts.serverToolsStatus(mcpStore.serversWithTools, toolSelection.value, server)
  }

  const serverToolStatus = (server: McpServerWithTools, tool: McpTool): ts.ToolStatus => {
    return ts.serverToolStatus(mcpStore.serversWithTools, toolSelection.value, server, tool)
  }

  const getServerDisplayName = (server: McpServer): string => {
    return server.label || server.command || server.url || 'Unknown Server'
  }

  const handleSelectAllTools = () => {
    const visibleIds = contextMenuRef.value?.getVisibleItemIds() || null
    emit('selectAllTools', visibleIds)
  }

  const handleUnselectAllTools = () => {
    const visibleIds = contextMenuRef.value?.getVisibleItemIds() || null
    emit('unselectAllTools', visibleIds)
  }

  const handleSelectAllPlugins = () => {
    const visibleIds = contextMenuRef.value?.getVisibleItemIds() || null
    emit('selectAllPlugins', visibleIds)
  }

  const handleUnselectAllPlugins = () => {
    const visibleIds = contextMenuRef.value?.getVisibleItemIds() || null
    emit('unselectAllPlugins', visibleIds)
  }

  const handleSelectAllServerTools = (server: McpServerWithTools) => {
    const visibleIds = contextMenuRef.value?.getVisibleItemIds() || null
    emit('selectAllServerTools', server, visibleIds)
  }

  const handleUnselectAllServerTools = (server: McpServerWithTools) => {
    const visibleIds = contextMenuRef.value?.getVisibleItemIds() || null
    emit('unselectAllServerTools', server, visibleIds)
  }

  const handlePluginsClick = () => {
    emit('allPluginsToggle')
  }

  const handlePluginClick = (pluginName: string) => {
    emit('pluginToggle', pluginName)
  }

  const handleServerToolsClick = (server: McpServerWithTools) => {
    emit('allServerToolsToggle', server)
  }

  const handleServerToolClick = (server: McpServerWithTools, tool: McpTool) => {
    emit('serverToolToggle', server, tool)
  }

  const menuItems = computed<MenuItem[]>(() => {
    const items: MenuItem[] = []

    const pluginsSubmenu: MenuItem[] = enabledPluginsList.value.map(plugin => ({
      id: plugin,
      label: t(`settings.plugins.${plugin}.title`),
      type: 'checkbox' as const,
      checked: pluginStatus(plugin) === 'all',
      onClick: () => handlePluginClick(plugin),
    }))

    items.push({
      id: 'plugins',
      label: t('prompt.menu.tools.plugins'),
      type: 'checkbox',
      checked: pluginsStatusComputed.value === 'all',
      indeterminate: pluginsStatusComputed.value === 'some',
      submenu: pluginsSubmenu,
      showFilter: true,
      footer: [
        {
          id: 'plugins-select-all',
          label: t('common.selectAll'),
          onClick: handleSelectAllPlugins,
        },
        {
          id: 'plugins-unselect-all',
          label: t('common.unselectAll'),
          onClick: handleUnselectAllPlugins,
        },
      ],
      onClick: handlePluginsClick,
      cssClass: 'plugin-group',
    })

    mcpStore.serversWithTools.forEach(serverWithTools => {
      if (serverWithTools.tools.length === 0) return

      const health = mcpStore.getServerHealth(serverWithTools.uuid || '')
      const hasHealthIssues = health && (health.connectionStatus !== 'connected' || health.recentFailures.length > 0)
      const serverCssClass = hasHealthIssues ? 'server-group server-has-errors' : 'server-group'

      const serverToolsSubmenu: MenuItem[] = serverWithTools.tools.map(tool => {
        const hasToolErrors = health?.recentFailures.some(f => f.originalToolName === tool.name || f.toolName === tool.function)
        return {
          id: tool.function,
          label: tool.name,
          type: 'checkbox' as const,
          checked: serverToolStatus(serverWithTools, tool) === 'all',
          onClick: () => handleServerToolClick(serverWithTools, tool),
          cssClass: hasToolErrors ? 'tool-has-errors' : undefined,
        }
      })

      items.push({
        id: `server-${serverWithTools.uuid}`,
        label: getServerDisplayName(serverWithTools),
        type: 'checkbox',
        checked: serverToolsStatus(serverWithTools) === 'all',
        indeterminate: serverToolsStatus(serverWithTools) === 'some',
        submenu: serverToolsSubmenu,
        showFilter: true,
        footer: [
          {
            id: `server-${serverWithTools.uuid}-select-all`,
            label: t('common.selectAll'),
            onClick: () => handleSelectAllServerTools(serverWithTools),
          },
          {
            id: `server-${serverWithTools.uuid}-unselect-all`,
            label: t('common.unselectAll'),
            onClick: () => handleUnselectAllServerTools(serverWithTools),
          },
        ],
        onClick: () => handleServerToolsClick(serverWithTools),
        cssClass: serverCssClass,
      })
    })

    return items
  })

  const footerItems = computed<MenuItem[]>(() => [
    {
      id: 'tools-select-all',
      label: t('common.selectAll'),
      onClick: handleSelectAllTools,
    },
    {
      id: 'tools-unselect-all',
      label: t('common.unselectAll'),
      onClick: handleUnselectAllTools,
    },
  ])

  return {
    menuItems,
    footerItems,
    showFilter: true,

    allPluginsTools,
    pluginsStatusComputed,

    pluginStatus,
    serverToolsStatus,
    serverToolStatus,
    getServerDisplayName,

    handleSelectAllTools,
    handleUnselectAllTools,
    handleSelectAllPlugins,
    handleUnselectAllPlugins,
    handlePluginsClick,
    handlePluginClick,
    handleServerToolsClick,
    handleServerToolClick,
  }
}
