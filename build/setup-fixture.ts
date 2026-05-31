
import * as fs from 'fs'
import * as path from 'path'
import * as os from 'os'

export type FixtureSetupOptions = {
  targetDir?: string
  workspaceFixture?: string
  configFixture?: string
  enableMockMcp?: boolean
  mcpMockSsePort?: number
  mcpMockHttpPort?: number
  httpPort?: number
}

const defaultOptions: Required<FixtureSetupOptions> = {
  targetDir: path.join(os.tmpdir(), 'witsy-dev-fixture'),
  workspaceFixture: 'test-workspace',
  configFixture: 'engines',
  enableMockMcp: true,
  mcpMockSsePort: 3000,
  mcpMockHttpPort: 3001,
  httpPort: 8090
}

function copyRecursive(src: string, dest: string): void {
  const stats = fs.statSync(src)
  if (stats.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true })
    for (const item of fs.readdirSync(src)) {
      copyRecursive(path.join(src, item), path.join(dest, item))
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.copyFileSync(src, dest)
  }
}

export function setupWorkspaceFixture(options: FixtureSetupOptions = {}): string {
  const opts = { ...defaultOptions }
  for (const [key, val] of Object.entries(options)) {
    if (val !== undefined) {
      (opts as any)[key] = val
    }
  }
  const projectRoot = path.resolve(__dirname, '..')

  const sourceFixturesDir = path.join(projectRoot, 'tests', 'fixtures')
  const sourceWorkspacesDir = path.join(sourceFixturesDir, 'workspaces')
  const sourceConfigDir = path.join(sourceFixturesDir, 'config', opts.configFixture)
  const targetUserDataDir = opts.targetDir

  console.log('[fixture] Setting up workspace fixture in ' + targetUserDataDir)

  if (fs.existsSync(targetUserDataDir)) {
    console.log('[fixture] Removing existing fixture directory...')
    fs.rmSync(targetUserDataDir, { recursive: true, force: true })
  }

  fs.mkdirSync(targetUserDataDir, { recursive: true })

  const targetWorkspacesDir = path.join(targetUserDataDir, 'workspaces')
  fs.mkdirSync(targetWorkspacesDir, { recursive: true })

  const sourceWorkspaceDir = path.join(sourceWorkspacesDir, opts.workspaceFixture)
  const targetWorkspaceDir = path.join(targetWorkspacesDir, opts.workspaceFixture)

  if (fs.existsSync(sourceWorkspaceDir)) {
    console.log('[fixture] Copying workspace fixture: ' + opts.workspaceFixture)
    copyRecursive(sourceWorkspaceDir, targetWorkspaceDir)
  } else {
    console.log('[fixture] Workspace fixture ' + opts.workspaceFixture + ' not found, creating default')
    fs.mkdirSync(targetWorkspaceDir, { recursive: true })
    fs.writeFileSync(
      path.join(targetWorkspaceDir, 'workspace.json'),
      JSON.stringify({
        uuid: opts.workspaceFixture, name: 'Dev Workspace', description: 'Development workspace'
      }, null, 2)
    )
  }

  const targetSettingsPath = path.join(targetUserDataDir, 'settings.json')
  let settings: Record<string, unknown> = {}

  if (fs.existsSync(path.join(sourceConfigDir, 'settings.json'))) {
    console.log('[fixture] Using config fixture: ' + opts.configFixture)
    settings = JSON.parse(fs.readFileSync(path.join(sourceConfigDir, 'settings.json'), 'utf-8'))
  }

  const defaultSettingsPath = path.join(projectRoot, 'defaults', 'settings.json')
  if (fs.existsSync(defaultSettingsPath)) {
    const defaultSettings = JSON.parse(fs.readFileSync(defaultSettingsPath, 'utf-8'))
    settings = deepMerge(defaultSettings, settings)
  }

  settings.workspaceId = opts.workspaceFixture

  settings.general = {
    ...(settings.general as Record<string, unknown>),
    firstRun: false,
    onboardingDone: true,
    enableHttpEndpoints: true,
    httpPort: opts.httpPort
  }

  if (opts.enableMockMcp) {
    console.log('[fixture] Configuring MCP mock servers')
    const mcpServers = [
      {
        uuid: 'mock-sse',
        registryId: 'mock-sse',
        label: 'Mock SSE Server',
        state: 'enabled',
        type: 'sse',
        url: 'http://localhost:' + opts.mcpMockSsePort + '/sse',
        toolSelection: null,
        timeout: 30000
      },
      {
        uuid: 'mock-http',
        registryId: 'mock-http',
        label: 'Mock HTTP Server',
        state: 'enabled',
        type: 'http',
        url: 'http://localhost:' + opts.mcpMockHttpPort,
        toolSelection: null,
        timeout: 30000
      }
    ]

    settings.mcp = {
      servers: mcpServers,
      mcpServersExtra: {},
      smitheryApiKey: ''
    }
  }

  const enginesPath = path.join(sourceConfigDir, 'engines')
  if (fs.existsSync(enginesPath)) {
    const targetEnginesDir = path.join(targetUserDataDir, 'engines')
    copyRecursive(enginesPath, targetEnginesDir)
  }

  fs.writeFileSync(targetSettingsPath, JSON.stringify(settings, null, 2))
  console.log('[fixture] Settings written to ' + targetSettingsPath)

  const workspacesListPath = path.join(targetUserDataDir, 'workspaces', opts.workspaceFixture, 'workspace.json')
  if (!fs.existsSync(workspacesListPath)) {
    fs.writeFileSync(
      workspacesListPath,
      JSON.stringify({
        uuid: opts.workspaceFixture, name: 'Dev Workspace', description: 'Development workspace'
      }, null, 2)
    )
  }

  console.log('[fixture] Workspace fixture setup complete!')
  console.log('[fixture]   User data: ' + targetUserDataDir)
  console.log('[fixture]   Workspace: ' + opts.workspaceFixture)

  return targetUserDataDir
}

function deepMerge(target: Record<string, unknown>, source: Record<string, unknown>): Record<string, unknown> {
  const result = { ...target }
  for (const key of Object.keys(source)) {
    if (
      source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])
    ) {
      result[key] = deepMerge(
        (target[key] || {}) as Record<string, unknown>,
        source[key] as Record<string, unknown>
      )
    } else {
      result[key] = source[key]
    }
  }
  return result
}

declare const require: NodeRequire
if (require.main === module) {
  const options: FixtureSetupOptions = {}
  const args = process.argv.slice(2)
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i].replace(/^--/, '')
    const value = args[i + 1]
    if (key && value) {
      ;(options as any)[key] = value === 'true' ? true : value === 'false' ? false : value
    }
  }

  setupWorkspaceFixture(options)
}
