import { vi, test, expect, describe, beforeAll, beforeEach } from 'vitest'
import { useMcpState } from '@composables/useMcpState'
import { useWindowMock } from '@tests/mocks/window'

let ipcCallback: (() => void) | undefined

beforeAll(() => {
  useWindowMock()
  const originalOn = window.api._on
  vi.spyOn(window.api, '_on').mockImplementation((event: string, callback: () => void) => {
    if (event === 'mcp-servers-updated') {
      ipcCallback = callback
    }
    return originalOn.call(window.api, event, callback)
  })
})

beforeEach(() => {
  vi.clearAllMocks()
})

describe('useMcpState', () => {

  test('refresh reads state from window.api.mcp.getState', () => {
    const { state, refresh } = useMcpState()
    
    expect(window.api.mcp.getState).toHaveBeenCalled()
    
    refresh()
    expect(window.api.mcp.getState).toHaveBeenCalled()
    expect(state.servers.length).toBeGreaterThan(0)
  })

  test('state.servers contains servers from getState', () => {
    const { state } = useMcpState()
    
    const runningServer = state.servers.find(s => s.uuid === '1')
    expect(runningServer).toBeDefined()
    expect(runningServer!.health).toBe('running')
    expect(runningServer!.tools).toHaveLength(2)
    
    const disabledServer = state.servers.find(s => s.uuid === '3')
    expect(disabledServer).toBeDefined()
    expect(disabledServer!.health).toBe('disabled')
  })

  test('getServer returns server by uuid', () => {
    const { getServer } = useMcpState()
    
    const server = getServer('1')
    expect(server).toBeDefined()
    expect(server!.uuid).toBe('1')
    
    const missing = getServer('nonexistent')
    expect(missing).toBeUndefined()
  })

  test('getServerHealth returns health for known server', () => {
    const { getServerHealth } = useMcpState()
    
    expect(getServerHealth('1')).toBe('running')
    expect(getServerHealth('3')).toBe('disabled')
    expect(getServerHealth('mcp1')).toBe('failed')
  })

  test('getServerHealth returns starting for unknown server', () => {
    const { getServerHealth } = useMcpState()
    
    expect(getServerHealth('nonexistent')).toBe('starting')
  })

  test('isRunning returns true for running enabled server', () => {
    const { isRunning } = useMcpState()
    
    expect(isRunning({ uuid: '1', state: 'enabled' } as any)).toBe(true)
  })

  test('isRunning returns false for disabled server', () => {
    const { isRunning } = useMcpState()
    
    expect(isRunning({ uuid: '3', state: 'disabled' } as any)).toBe(false)
  })

  test('isRunning returns false for failed server', () => {
    const { isRunning } = useMcpState()
    
    expect(isRunning({ uuid: 'mcp1', state: 'enabled' } as any)).toBe(false)
  })

  test('getServerTools returns tools for running server', () => {
    const { getServerTools } = useMcpState()
    
    const tools = getServerTools('1')
    expect(tools).toHaveLength(2)
    expect(tools[0].name).toBe('tool1')
  })

  test('getServerTools returns empty array for server with no tools', () => {
    const { getServerTools } = useMcpState()
    
    const tools = getServerTools('3')
    expect(tools).toHaveLength(0)
  })

  test('getServerTools returns empty array for unknown server', () => {
    const { getServerTools } = useMcpState()
    
    const tools = getServerTools('nonexistent')
    expect(tools).toHaveLength(0)
  })

  test('getServerLogs returns logs for server', () => {
    const { getServerLogs } = useMcpState()
    
    const logs = getServerLogs('1')
    expect(Array.isArray(logs)).toBe(true)
  })

  test('hasLogs returns false when server has no logs', () => {
    const { hasLogs } = useMcpState()
    
    expect(hasLogs({ uuid: '1' } as any)).toBe(false)
  })

  test('getRunningServers returns only running servers', () => {
    const { getRunningServers } = useMcpState()
    
    const running = getRunningServers()
    expect(running.every(s => s.health === 'running')).toBe(true)
    expect(running.length).toBeGreaterThanOrEqual(2)
  })

  test('state updates reactively on refresh', () => {
    const { state, refresh } = useMcpState()
    
    vi.mocked(window.api.mcp.getState).mockReturnValueOnce({
      servers: [
        { uuid: 'new-server', state: 'enabled', health: 'running' as const, tools: [], logs: [] }
      ]
    })
    
    refresh()
    
    expect(state.servers).toHaveLength(1)
    expect(state.servers[0].uuid).toBe('new-server')
  })

  test('IPC listener triggers refresh on mcp-servers-updated', () => {
    const { state } = useMcpState()
    
    vi.mocked(window.api.mcp.getState).mockReturnValueOnce({
      servers: [
        { uuid: 'ipc-server', state: 'enabled', health: 'running' as const, tools: [], logs: [] }
      ]
    })
    
    expect(ipcCallback).toBeDefined()
    
    ipcCallback!()
    
    expect(state.servers).toHaveLength(1)
    expect(state.servers[0].uuid).toBe('ipc-server')
  })

  test('getServerError returns lastError for server', () => {
    const { getServerError, refresh } = useMcpState()
    
    vi.mocked(window.api.mcp.getState).mockReturnValueOnce({
      servers: [
        { uuid: 'error-server', state: 'enabled', health: 'failed' as const, tools: [], logs: [], lastError: 'Connection timeout' }
      ]
    })
    refresh()
    
    expect(getServerError('error-server')).toBe('Connection timeout')
    expect(getServerError('nonexistent')).toBeNull()
  })

  test('getServersWithTools returns only running servers with tools', () => {
    const { getServersWithTools, refresh } = useMcpState()
    
    vi.mocked(window.api.mcp.getState).mockReturnValueOnce({
      servers: [
        { uuid: 's1', state: 'enabled', health: 'running' as const, tools: [{ function: 't1', name: 't1', description: '' }], logs: [], lastError: null },
        { uuid: 's2', state: 'enabled', health: 'running' as const, tools: [], logs: [], lastError: null },
        { uuid: 's3', state: 'enabled', health: 'failed' as const, tools: [{ function: 't2', name: 't2', description: '' }], logs: [], lastError: null },
        { uuid: 's4', state: 'enabled', health: 'disabled' as const, tools: [{ function: 't3', name: 't3', description: '' }], logs: [], lastError: null },
      ]
    })
    refresh()
    
    const result = getServersWithTools()
    expect(result).toHaveLength(1)
    expect(result[0].uuid).toBe('s1')
    expect(result[0].tools).toHaveLength(1)
  })

  test('originalToolName resolves mapped tool names from toolMappings', () => {
    const { originalToolName, refresh } = useMcpState()
    
    vi.mocked(window.api.mcp.getState).mockReturnValueOnce({
      servers: [
        { 
          uuid: 's1', 
          state: 'enabled', 
          health: 'running' as const, 
          tools: [], 
          logs: [], 
          lastError: null,
          toolMappings: {
            'search_files': 'search_files___abcd',
            'read_file': 'read_file___efgh'
          }
        }
      ]
    })
    refresh()
    
    expect(originalToolName('search_files___abcd')).toBe('search_files')
    expect(originalToolName('read_file___efgh')).toBe('read_file')
    expect(originalToolName('unknown_tool___1234')).toBe('unknown_tool')
    expect(originalToolName('unmapped_tool')).toBe('unmapped_tool')
  })

  test('findToolServer returns server containing the specified tool', () => {
    const { findToolServer, refresh } = useMcpState()
    
    vi.mocked(window.api.mcp.getState).mockReturnValueOnce({
      servers: [
        { 
          uuid: 's1', 
          state: 'enabled', 
          health: 'running' as const, 
          tools: [
            { function: 'tool1', name: 'Tool 1', description: '' },
            { function: 'tool2', name: 'Tool 2', description: '' }
          ], 
          logs: [], 
          lastError: null 
        },
        { 
          uuid: 's2', 
          state: 'enabled', 
          health: 'running' as const, 
          tools: [
            { function: 'tool3', name: 'Tool 3', description: '' }
          ], 
          logs: [], 
          lastError: null 
        }
      ]
    })
    refresh()
    
    const server1 = findToolServer('tool1')
    expect(server1).toBeDefined()
    expect(server1!.uuid).toBe('s1')
    
    const server3 = findToolServer('tool3')
    expect(server3).toBeDefined()
    expect(server3!.uuid).toBe('s2')
    
    const missing = findToolServer('nonexistent')
    expect(missing).toBeUndefined()
  })
})
