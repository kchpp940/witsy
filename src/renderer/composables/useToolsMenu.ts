import type { ToolSelection } from 'types/llm'
import type { McpServer, McpServerWithTools, McpTool } from 'types/mcp'
import type { MenuItem } from 'types/menu'
import { computed, onMounted, ref, watch, type Ref } from 'vue'
import { t } from '@services/i18n'
import { enabledPlugins } from '@services/plugins/plugins'
import { store } from '@services/store'
import { mcpStore } from '@services/mcp_store'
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
    await mcpStore.refreshServersWithTools()
    enabledPluginsList.value = await enabledPlugins(store.config)

    watch(() => toolSelection.value, async () => {
      pluginsStatusComputed.value = await ts.pluginsStatus(toolSelection.value)
    }, { deep: true, immediate: true })

    watch(() => mcpStore.version, async () => {
      await mcpStore.refreshServersWithTools()
    })
  })

  // Status helpers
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

  const getServerErrorStatus = (serverUuid: string) => {
    return mcpStore.getServerError(serverUuid)
  }

  const isServerDisabled = (serverUuid: string): boolean => {
    const error = getServerErrorStatus(serverUuid)
    return error?.errorStatus === 'auth-error' || error?.errorStatus === 'connection-error'
  }

  const getServerDisabledTag = (serverUuid: string): string => {
    const error = getServerErrorStatus(serverUuid)
    if (error?.errorStatus === 'auth-error') return 'Auth Error'
    if (error?.errorStatus === 'connection-error') return 'Disconnected'
    return ''
  }

  const getServerDisabledReason = (serverUuid: string): string => {
    return getServerErrorStatus(serverUuid)?.errorMessage || ''
  }

  // Event handlers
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

  // Generate menu items
  const menuItems = computed<MenuItem[]>(() => {
    const items: MenuItem[] = []

    // Plugins submenu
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

    // MCP server tools submenus
    mcpStore.serversWithTools.forEach(serverWithTools => {
      if (serverWithTools.tools.length === 0) return

      const serverDisabled = isServerDisabled(serverWithTools.uuid)
      const serverDisabledTag = serverDisabled ? getServerDisabledTag(serverWithTools.uuid) : ''
      const serverDisabledReason = serverDisabled ? getServerDisabledReason(serverWithTools.uuid) : ''

      const serverToolsSubmenu: MenuItem[] = serverWithTools.tools.map(tool => ({
        id: tool.function,
        label: tool.name,
        subLabel: serverDisabled ? serverDisabledReason : undefined,
        type: 'checkbox' as const,
        checked: serverDisabled ? false : (serverToolStatus(serverWithTools, tool) === 'all'),
        disabled: serverDisabled,
        onClick: () => handleServerToolClick(serverWithTools, tool),
        cssClass: serverDisabled ? 'danger' : undefined,
      }))

      items.push({
        id: `server-${serverWithTools.uuid}`,
        label: getServerDisplayName(serverWithTools),
        subLabel: serverDisabled ? `${serverDisabledTag}: ${serverDisabledReason}` : undefined,
        type: 'checkbox',
        checked: serverDisabled ? false : (serverToolsStatus(serverWithTools) === 'all'),
        indeterminate: serverDisabled ? false : (serverToolsStatus(serverWithTools) === 'some'),
        disabled: serverDisabled,
        submenu: serverToolsSubmenu,
        showFilter: true,
        footer: [
          {
            id: `server-${serverWithTools.uuid}-select-all`,
            label: t('common.selectAll'),
            disabled: serverDisabled,
            onClick: () => handleSelectAllServerTools(serverWithTools),
          },
          {
            id: `server-${serverWithTools.uuid}-unselect-all`,
            label: t('common.unselectAll'),
            disabled: serverDisabled,
            onClick: () => handleUnselectAllServerTools(serverWithTools),
          },
        ],
        onClick: () => handleServerToolsClick(serverWithTools),
        cssClass: serverDisabled ? 'server-group danger' : 'server-group',
      })
    })

    return items
  })

  // Footer items for the main tools menu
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
    handleSelectAllServerTools,
    handleUnselectAllServerTools,
    handlePluginsClick,
    handlePluginClick,
    handleServerToolsClick,
    handleServerToolClick,
  }
}
