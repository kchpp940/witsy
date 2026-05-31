
import { spawn, ChildProcess } from 'child_process'
import * as fs from 'fs'
import * as net from 'net'
import * as path from 'path'
import * as portfinder from 'portfinder'
import chalk from 'chalk'
import dotenv from 'dotenv'
import { setupWorkspaceFixture, FixtureSetupOptions } from './setup-fixture'
import { startMcpMockServer } from './mcp-mock-server'

dotenv.config()

const LOG_PREFIX = 'dev'

const colors = {
  info: chalk.blue,
  success: chalk.green,
  warn: chalk.yellow,
  error: chalk.red,
  bold: chalk.bold,
  dim: chalk.dim,
  blue: chalk.blue,
  green: chalk.green,
  yellow: chalk.yellow,
  red: chalk.red,
  cyan: chalk.cyan
}

type PhaseStatus = 'pending' | 'starting' | 'running' | 'failed' | 'stopped'

type Phase = {
  id: string
  name: string
  description: string
  status: PhaseStatus
  port?: number
  error?: string
  exitCode?: number
  startTime?: number
  readyAt?: number
}

type DevOrchestratorOptions = {
  skipTypecheck?: boolean
  skipMockMcp?: boolean
  skipFixture?: boolean
  autoFindPorts?: boolean
  httpPort?: number
  mcpSsePort?: number
  mcpHttpPort?: number
  workspaceFixture?: string
  configFixture?: string
  targetDir?: string
  verbose?: boolean
}

type DefaultOptions = Required<Omit<DevOrchestratorOptions, 'targetDir'>> & { targetDir?: string }

const defaultOptions: DefaultOptions = {
  skipTypecheck: false,
  skipMockMcp: false,
  skipFixture: false,
  autoFindPorts: true,
  httpPort: 8090,
  mcpSsePort: 3000,
  mcpHttpPort: 3001,
  workspaceFixture: 'test-workspace',
  configFixture: 'engines',
  targetDir: undefined,
  verbose: false
}

type PortConfig = {
  httpPort: number
  mcpSsePort: number
  mcpHttpPort: number
}

type CheckResult = {
  name: string
  status: 'ok' | 'warn' | 'error'
  message: string
  details?: string
}

// eslint-disable-next-line no-control-regex
const ANSI_RE = /[\u001b\u009b]\[[0-9;]*m/g

function stripAnsi(str: string): string {
  return str.replace(ANSI_RE, '')
}

function log(prefix: string, message: string, level: 'info' | 'success' | 'warn' | 'error' = 'info'): void {
  const colorFn = colors[level]
  const timestamp = new Date().toLocaleTimeString()
  console.log(
    colors.dim('[' + timestamp + ']'),
    colorFn('[' + prefix + ']'),
    message
  )
}

function checkPort(port: number, host = '127.0.0.1'): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.once('error', () => resolve(true))
    server.once('listening', () => {
      server.close()
      resolve(false)
    })
    server.listen(port, host)
  })
}

async function findAvailablePort(startPort: number, maxAttempts = 20): Promise<number> {
  try {
    return await portfinder.getPortPromise({ port: startPort, stopPort: startPort + maxAttempts })
  } catch {
    return startPort
  }
}

async function resolvePorts(options: DefaultOptions): Promise<PortConfig & { conflicts: CheckResult[] }> {
  const conflicts: CheckResult[] = []
  const result: PortConfig = {
    httpPort: options.httpPort,
    mcpSsePort: options.mcpSsePort,
    mcpHttpPort: options.mcpHttpPort
  }

  const portsToCheck: { key: keyof PortConfig; name: string; defaultPort: number }[] = [
    { key: 'httpPort', name: 'HTTP API', defaultPort: options.httpPort }
  ]

  if (!options.skipMockMcp) {
    portsToCheck.push(
      { key: 'mcpSsePort', name: 'MCP Mock SSE', defaultPort: options.mcpSsePort },
      { key: 'mcpHttpPort', name: 'MCP Mock HTTP', defaultPort: options.mcpHttpPort }
    )
  }

  for (const portInfo of portsToCheck) {
    const inUse = await checkPort(portInfo.defaultPort)
    if (inUse) {
      if (options.autoFindPorts) {
        const newPort = await findAvailablePort(portInfo.defaultPort)
        conflicts.push({
          name: portInfo.name,
          status: 'warn',
          message: 'Port ' + portInfo.defaultPort + ' in use, auto-assigned ' + newPort,
          details: portInfo.key + ' changed from ' + portInfo.defaultPort + ' to ' + newPort
        })
        result[portInfo.key] = newPort
      } else {
        conflicts.push({
          name: portInfo.name,
          status: 'error',
          message: 'Port ' + portInfo.defaultPort + ' is already in use',
          details: 'Use --auto-find-ports or --' + portInfo.key.replace(/([A-Z])/g, '-$1').toLowerCase() + '=PORT'
        })
      }
    } else {
      conflicts.push({
        name: portInfo.name,
        status: 'ok',
        message: 'Port ' + portInfo.defaultPort + ' is available'
      })
    }
  }

  return { ...result, conflicts }
}

function checkRequiredFiles(): CheckResult[] {
  const projectRoot = path.resolve(__dirname, '..')
  const requiredFiles = [
    { path: 'package.json', critical: true },
    { path: 'forge.config.ts', critical: true },
    { path: 'vite.base.config.ts', critical: true },
    { path: 'vite.main.config.ts', critical: true },
    { path: 'vite.preload.config.ts', critical: true },
    { path: 'vite.renderer.config.ts', critical: true },
    { path: 'src/main.ts', critical: true },
    { path: 'src/preload.ts', critical: true },
    { path: 'src/renderer.ts', critical: true },
    { path: 'defaults/settings.json', critical: false }
  ]

  const results: CheckResult[] = []
  for (const file of requiredFiles) {
    const exists = fs.existsSync(path.join(projectRoot, file.path))
    if (!exists) {
      results.push({
        name: file.path,
        status: file.critical ? 'error' : 'warn',
        message: 'Missing ' + (file.critical ? 'required' : 'optional') + ' file: ' + file.path
      })
    }
  }
  return results
}

function checkFixtureAvailability(options: DefaultOptions): CheckResult[] {
  if (options.skipFixture) return []
  const projectRoot = path.resolve(__dirname, '..')
  const results: CheckResult[] = []

  const workspacePath = path.join(projectRoot, 'tests', 'fixtures', 'workspaces', options.workspaceFixture)
  if (!fs.existsSync(workspacePath)) {
    results.push({
      name: 'Workspace Fixture',
      status: 'error',
      message: 'Workspace fixture not found: ' + options.workspaceFixture,
      details: 'Expected at: ' + workspacePath
    })
  }

  return results
}

function printCheckResults(results: CheckResult[]): void {
  for (const result of results) {
    if (result.status === 'ok') continue
    const statusIcon = { warn: colors.yellow('⚠'), error: colors.red('✗') }[result.status]
    const statusColor = { warn: colors.yellow, error: colors.red }[result.status]
    console.log('  ' + statusIcon + ' ' + statusColor(result.name.padEnd(25)) + ' ' + result.message)
    if (result.details) {
      console.log('      ' + colors.dim(result.details))
    }
  }
}

function hasErrors(results: CheckResult[]): boolean {
  return results.some((r) => r.status === 'error')
}

const FORGE_PHASE_PATTERNS: { phaseId: string; pattern: RegExp; label: string }[] = [
  { phaseId: 'forge-check', pattern: /✔\s*Checking your system/i, label: 'System check' },
  { phaseId: 'forge-native-deps', pattern: /✔\s*Preparing native dependencies/i, label: 'Native deps' },
  { phaseId: 'forge-renderer-start', pattern: /✔.*Launching dev servers|✔.*Launch Dev Servers/i, label: 'Vite Renderer start' },
  { phaseId: 'forge-main-build', pattern: /Compiling main process code/i, label: 'Vite Main build' },
  { phaseId: 'forge-preload-build', pattern: /Compiling preload script/i, label: 'Vite Preload build' },
  { phaseId: 'forge-electron-launch', pattern: /✔\s*Starting Electron/i, label: 'Electron launch' }
]

const VITE_READY_PATTERN = /ready in|VITE v\d|Local:\s*http/
const VITE_ERROR_PATTERN = /error when starting dev server|failed to load config/
const DEP_SCAN_FATAL_PATTERN = /✘\s*\[ERROR\].*Missing.*specifier|Cannot read properties of undefined/
const HTTP_API_LISTENING_PATTERN = /HTTP server listening|Server started on port|Listening on port|\[http\].*listening/i
const ELECTRON_RUNTIME_PATTERN = /\[window\]|session\.loadExtension|App is ready|BrowserWindow/i

class DevOrchestrator {
  private phases: Map<string, Phase> = new Map()
  private options: DefaultOptions
  private ports: PortConfig
  private userDataDir: string | undefined
  private shutdownInProgress = false
  private forgeProcess: ChildProcess | null = null
  private mcpServers: net.Server[] = []
  private typecheckProcess: ChildProcess | null = null
  private forgeStdoutLines: string[] = []
  private forgeStderrLines: string[] = []

  private forgeExited = false
  private forgeExitDetail = ''

  constructor(options: DevOrchestratorOptions = {}) {
    this.options = { ...defaultOptions, ...options }
    this.ports = {
      httpPort: this.options.httpPort,
      mcpSsePort: this.options.mcpSsePort,
      mcpHttpPort: this.options.mcpHttpPort
    }
  }

  async run(): Promise<void> {
    this.printHeader()
    this.initPhases()

    const preflightResults: CheckResult[] = []
    preflightResults.push(...checkRequiredFiles())
    preflightResults.push(...checkFixtureAvailability(this.options))

    log(LOG_PREFIX, 'Resolving ports...', 'info')
    const portResult = await resolvePorts(this.options)
    this.ports = {
      httpPort: portResult.httpPort,
      mcpSsePort: portResult.mcpSsePort,
      mcpHttpPort: portResult.mcpHttpPort
    }

    const httpApiPhase = this.phases.get('http-api')
    if (httpApiPhase) {
      httpApiPhase.port = this.ports.httpPort
    }
    const mcpPhase = this.phases.get('mcp-mock')
    if (mcpPhase) {
      mcpPhase.port = this.ports.mcpSsePort
    }

    preflightResults.push(...portResult.conflicts.filter((c) => c.status !== 'ok'))

    if (preflightResults.length > 0) {
      printCheckResults(preflightResults)
    }

    if (hasErrors(preflightResults)) {
      log(LOG_PREFIX, colors.bold('Prerequisite checks failed. Fix errors above and retry.'), 'error')
      process.exit(1)
    }

    log(LOG_PREFIX, 'Prerequisite checks passed', 'success')
    console.log('')

    this.setupSignalHandlers()

    try {
      if (!this.options.skipFixture) {
        this.runFixtureSetup()
      }

      if (!this.options.skipMockMcp) {
        await this.startMcpMockServers()
      }

      if (!this.options.skipTypecheck) {
        await this.runTypecheck()
      }

      await this.startForge()

      await this.waitForHttpApi()

      await this.waitForForgeStable()

      this.printStatusSummary()
      log(LOG_PREFIX, colors.bold('All processes ready! Press Ctrl+C to stop.'), 'success')
      this.printUrls()

      await this.monitorUntilExit()
    } catch (error) {
      this.printFailureReport(error as Error)
      this.printStatusSummary()
      await this.shutdown()
      process.exit(1)
    }
  }

  private initPhases(): void {
    const phaseDefs: { id: string; name: string; desc: string; port?: number }[] = [
      { id: 'fixture', name: 'Workspace Fixture', desc: 'Initialize dev workspace from fixtures' },
      { id: 'mcp-mock', name: 'MCP Mock Servers', desc: 'Mock MCP SSE + HTTP servers', port: this.ports.mcpSsePort },
      { id: 'typecheck', name: 'Preload Typecheck', desc: 'vue-tsc --noEmit for preload' },
      { id: 'forge-check', name: 'Forge System Check', desc: 'electron-forge system check' },
      { id: 'forge-native-deps', name: 'Native Dependencies', desc: 'Prepare native deps' },
      { id: 'forge-main-build', name: 'Vite Main Build', desc: 'Build + watch src/main.ts via Forge' },
      { id: 'forge-preload-build', name: 'Vite Preload Build', desc: 'Build + watch src/preload.ts via Forge' },
      { id: 'forge-renderer-start', name: 'Vite Renderer', desc: 'Vite dev server for renderer' },
      { id: 'forge-electron-launch', name: 'Electron Process', desc: 'Electron main process' },
      { id: 'http-api', name: 'HTTP API Server', desc: 'HTTP API endpoints', port: this.ports.httpPort }
    ]

    for (const def of phaseDefs) {
      this.phases.set(def.id, {
        id: def.id,
        name: def.name,
        description: def.desc,
        status: 'pending',
        port: def.port
      })
    }
  }

  private setPhase(id: string, status: PhaseStatus, error?: string): void {
    const phase = this.phases.get(id)
    if (!phase) return
    if (status === 'starting') phase.startTime = Date.now()
    if (status === 'running') phase.readyAt = Date.now()
    phase.status = status
    if (error) phase.error = error
  }

  private printHeader(): void {
    console.log('\n' + colors.bold(colors.info('╔══════════════════════════════════════════════════════════════╗')))
    console.log(colors.bold(colors.info('║           Witsy Development Environment Orchestrator         ║')))
    console.log(colors.bold(colors.info('╚══════════════════════════════════════════════════════════════╝')) + '\n')

    log(LOG_PREFIX, 'Configuration:', 'info')
    log(LOG_PREFIX, '  HTTP API Port:    ' + this.options.httpPort, 'info')
    log(LOG_PREFIX, '  Auto-find ports:  ' + (this.options.autoFindPorts ? 'on' : 'off'), 'info')
    if (!this.options.skipMockMcp) {
      log(LOG_PREFIX, '  MCP SSE Port:     ' + this.options.mcpSsePort, 'info')
      log(LOG_PREFIX, '  MCP HTTP Port:    ' + this.options.mcpHttpPort, 'info')
    }
    log(LOG_PREFIX, '  Typecheck:        ' + (this.options.skipTypecheck ? 'skip' : 'on'), 'info')
    log(LOG_PREFIX, '  Fixture:          ' + (this.options.skipFixture ? 'skip' : this.options.workspaceFixture), 'info')
    console.log('')
  }

  private runFixtureSetup(): void {
    this.setPhase('fixture', 'starting')
    log('fixture', 'Setting up workspace fixture...', 'info')

    try {
      const fixtureOptions: FixtureSetupOptions = {
        workspaceFixture: this.options.workspaceFixture,
        configFixture: this.options.configFixture,
        enableMockMcp: !this.options.skipMockMcp,
        mcpMockSsePort: this.ports.mcpSsePort,
        mcpMockHttpPort: this.ports.mcpHttpPort,
        targetDir: this.options.targetDir,
        httpPort: this.ports.httpPort
      }

      this.userDataDir = setupWorkspaceFixture(fixtureOptions)

      process.env.WITSY_HOME = this.userDataDir
      this.setPhase('fixture', 'running')
      log('fixture', 'Workspace fixture ready at ' + this.userDataDir, 'success')
    } catch (error) {
      const msg = (error as Error).message
      this.setPhase('fixture', 'failed', msg)
      throw new Error('fixture failed: ' + msg)
    }
  }

  private async startMcpMockServers(): void {
    this.setPhase('mcp-mock', 'starting')
    log('mcp-mock', 'Starting MCP mock servers...', 'info')

    try {
      const sseServer = await startMcpMockServer(this.ports.mcpSsePort)
      this.mcpServers.push(sseServer)
      log('mcp-mock', 'MCP Mock SSE listening on port ' + this.ports.mcpSsePort, 'success')

      const httpServer = await startMcpMockServer(this.ports.mcpHttpPort)
      this.mcpServers.push(httpServer)
      log('mcp-mock', 'MCP Mock HTTP listening on port ' + this.ports.mcpHttpPort, 'success')

      this.setPhase('mcp-mock', 'running')
    } catch (error) {
      const msg = (error as Error).message
      this.setPhase('mcp-mock', 'failed', msg)
      throw new Error('MCP mock servers failed: ' + msg + ' — ports ' + this.ports.mcpSsePort + ',' + this.ports.mcpHttpPort + ' may be in use')
    }
  }

  private async runTypecheck(): void {
    this.setPhase('typecheck', 'starting')
    log('typecheck', 'Running vue-tsc --noEmit ...', 'info')

    return new Promise<void>((resolve, reject) => {
      const projectRoot = path.resolve(__dirname, '..')
      const child = spawn('npx', ['vue-tsc', '--noEmit', '--project', 'tsconfig.lint.json'], {
        cwd: projectRoot,
        env: { ...process.env, FORCE_COLOR: '0' },
        stdio: ['ignore', 'pipe', 'pipe']
      })

      this.typecheckProcess = child
      let stdoutOutput = ''
      let stderrOutput = ''

      child.stdout?.on('data', (data) => {
        const str = data.toString()
        stdoutOutput += str
        if (str.trim()) {
          str.split('\n').filter(Boolean).forEach((line) => {
            if (this.options.verbose || /error TS/i.test(line)) {
              log('typecheck', line.trim(), /error TS/i.test(line) ? 'error' : 'info')
            }
          })
        }
      })

      child.stderr?.on('data', (data) => {
        stderrOutput += data.toString()
      })

      child.on('exit', (code) => {
        if (code === 0) {
          this.setPhase('typecheck', 'running')
          log('typecheck', 'TypeScript check passed', 'success')
          resolve()
        } else {
          const errorLines = stdoutOutput.split('\n').filter((l) => /error TS/i.test(l))
          const summary = errorLines.length > 0
            ? errorLines.slice(0, 5).join('\n')
            : (stderrOutput.trim() || 'exit code ' + String(code))
          const errorCount = (stdoutOutput.match(/error TS/g) || []).length
          this.setPhase('typecheck', 'failed', String(errorCount) + ' TypeScript error(s)')
          log('typecheck', 'Preload typecheck failed: ' + String(errorCount) + ' error(s)', 'error')
          reject(new Error('preload typecheck 子进程失败: ' + String(errorCount) + ' TypeScript error(s)\n' + summary))
        }
      })

      child.on('error', (err) => {
        this.setPhase('typecheck', 'failed', err.message)
        reject(new Error('preload typecheck 子进程失败: ' + err.message))
      })
    })
  }

  private async startForge(): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const projectRoot = path.resolve(__dirname, '..')

      const forgeEnv: Record<string, string | undefined> = {
        ...process.env,
        WITSY_HOME: this.userDataDir,
        DEBUG: '1',
        FORCE_COLOR: '1',
        NODE_ENV: 'development',
        ELECTRON_DISABLE_SECURITY_WARNINGS: '1'
      }

      const forgeArgs = ['electron-forge', 'start', '--', '--no-sandbox', '--disable-gpu', '--enable-logging']
      if (this.options.verbose) {
        forgeArgs.splice(2, 0, '--verbose')
      }

      log('forge', 'Starting electron-forge start ...', 'info')

      const child = spawn('npx', forgeArgs, {
        cwd: projectRoot,
        env: forgeEnv,
        stdio: ['pipe', 'pipe', 'pipe']
      })

      this.forgeProcess = child

      let viteRendererReady = false
      let electronLaunched = false
      let forgeReady = false
      let rejected = false

      const phaseMap = new Map<string, string>()
      for (const p of FORGE_PHASE_PATTERNS) {
        phaseMap.set(p.phaseId, p.label)
      }

      child.stdout?.on('data', (data) => {
        const str = data.toString()
        this.forgeStdoutLines.push(str)
        if (this.forgeStdoutLines.length > 500) {
          this.forgeStdoutLines = this.forgeStdoutLines.slice(-200)
        }

        const lines = str.split('\n').filter(Boolean)
        for (const rawLine of lines) {
          const line = stripAnsi(rawLine)
          for (const p of FORGE_PHASE_PATTERNS) {
            const phase = this.phases.get(p.phaseId)
            if (phase && phase.status !== 'running' && phase.status !== 'failed' && p.pattern.test(line)) {
              this.setPhase(p.phaseId, 'running')
              log('forge', colors.green('✔') + ' ' + p.label, 'success')
            }
          }

          if (!viteRendererReady && VITE_READY_PATTERN.test(line)) {
            viteRendererReady = true
            if (this.phases.get('forge-renderer-start')?.status !== 'running') {
              this.setPhase('forge-renderer-start', 'running')
            }
            log('forge', colors.green('✔') + ' Vite renderer dev server ready', 'success')
          }

          if (!electronLaunched && /Starting Electron|electron \./i.test(line)) {
            electronLaunched = true
            if (this.phases.get('forge-electron-launch')?.status !== 'running') {
              this.setPhase('forge-electron-launch', 'running')
            }
            log('forge', colors.green('✔') + ' Electron process launching', 'success')
          }

          if (!electronLaunched && ELECTRON_RUNTIME_PATTERN.test(line)) {
            electronLaunched = true
            if (this.phases.get('forge-electron-launch')?.status !== 'running') {
              this.setPhase('forge-electron-launch', 'running')
            }
            log('forge', colors.green('✔') + ' Electron process running', 'success')
          }

          if (HTTP_API_LISTENING_PATTERN.test(line)) {
            if (this.phases.get('http-api')?.status !== 'running') {
              this.setPhase('http-api', 'running')
              log('forge', colors.green('✔') + ' HTTP API server listening', 'success')
            }
          }

          if (!this.electronCrashed && /Uncaught exception|Failed to load URL after retries|GPU process isn't usable/i.test(line)) {
            this.electronCrashed = true
            this.electronCrashReason = line.trim()
          }

          if (/built in|watching for file changes/.test(line)) {
            const mainPhase = this.phases.get('forge-main-build')
            const preloadPhase = this.phases.get('forge-preload-build')
            if (mainPhase?.status === 'pending') {
              this.setPhase('forge-main-build', 'running')
              log('forge', colors.green('✔') + ' Vite Main build complete', 'success')
            }
            if (preloadPhase?.status === 'pending') {
              this.setPhase('forge-preload-build', 'running')
              log('forge', colors.green('✔') + ' Vite Preload build complete', 'success')
            }
          }

          if (/preload\.js/.test(line) && /kB/.test(line)) {
            if (this.phases.get('forge-preload-build')?.status === 'pending') {
              this.setPhase('forge-preload-build', 'running')
              log('forge', colors.green('✔') + ' Vite Preload build complete', 'success')
            }
          }

          const isError = VITE_ERROR_PATTERN.test(line) || DEP_SCAN_FATAL_PATTERN.test(line)
          if (this.options.verbose || VITE_READY_PATTERN.test(line) || isError || line.includes('error') || line.includes('Error') || line.includes('ready in') || line.includes('built in')) {
            const trimmed = rawLine.trim()
            if (trimmed) {
              log('forge', stripAnsi(trimmed), isError ? 'error' : 'info')
            }
          }

          if (VITE_ERROR_PATTERN.test(line) && !rejected) {
            rejected = true
            this.setPhase('forge-renderer-start', 'failed', line.trim())
            reject(new Error('Vite renderer failed: ' + line.trim()))
          }
        }
      })

      child.stderr?.on('data', (data) => {
        const str = data.toString()
        this.forgeStderrLines.push(str)
        if (this.forgeStderrLines.length > 500) {
          this.forgeStderrLines = this.forgeStderrLines.slice(-200)
        }

        const lines = str.split('\n').filter(Boolean)
        for (const rawLine of lines) {
          const line = stripAnsi(rawLine)
          if (this.options.verbose || /error|Error|ERROR|fail|warn/i.test(line)) {
            const isFatal = VITE_ERROR_PATTERN.test(line)
            const isDepScanFatal = DEP_SCAN_FATAL_PATTERN.test(line)
            log('forge', line.trim(), (isFatal || isDepScanFatal) ? 'error' : 'warn')
          }

          if (!electronLaunched && (ELECTRON_RUNTIME_PATTERN.test(line) || /\[window\]/i.test(line))) {
            electronLaunched = true
            if (this.phases.get('forge-electron-launch')?.status !== 'running') {
              this.setPhase('forge-electron-launch', 'running')
              log('forge', colors.green('✔') + ' Electron process running', 'success')
            }
          }

          if (!this.electronCrashed && /Uncaught exception|Failed to load URL after retries|GPU process isn't usable/i.test(line)) {
            this.electronCrashed = true
            this.electronCrashReason = line.trim()
          }

          if (VITE_ERROR_PATTERN.test(line) && !rejected) {
            rejected = true
            this.setPhase('forge-renderer-start', 'failed', line.trim())
            reject(new Error('Vite renderer failed: ' + line.trim()))
          }
        }
      })

      child.on('exit', (code, signal) => {
        if (this.shutdownInProgress) return

        const exitInfo = code !== null ? 'exit code ' + String(code) : 'signal ' + String(signal)

        const allStderr = this.forgeStderrLines.join('\n')
        const lastDepError = allStderr.split('\n').filter((l) => DEP_SCAN_FATAL_PATTERN.test(stripAnsi(l))).slice(-1)[0]?.trim()
        const lastViteError = allStderr.split('\n').filter((l) => VITE_ERROR_PATTERN.test(stripAnsi(l))).slice(-1)[0]?.trim()
        const gpuCrash = allStderr.split('\n').filter((l) => /GPU process isn't usable/i.test(stripAnsi(l))).slice(-1)[0]?.trim()
        const windowCrash = allStderr.split('\n').filter((l) => /Failed to load URL after retries/i.test(stripAnsi(l))).slice(-1)[0]?.trim()
        const errorDetail = lastDepError || lastViteError || gpuCrash || windowCrash || ''

        this.forgeExited = true
        this.forgeExitDetail = stripAnsi(errorDetail || exitInfo)

        for (const [id, phase] of this.phases) {
          if (id.startsWith('forge-') || id === 'http-api') {
            if (phase.status === 'starting' || phase.status === 'pending') {
              this.setPhase(id, 'failed', 'Forge exited (' + exitInfo + ')' + (errorDetail ? ': ' + stripAnsi(errorDetail) : ''))
            } else if (phase.status === 'running') {
              this.setPhase(id, 'failed', 'Crashed (' + exitInfo + ')' + (errorDetail ? ': ' + stripAnsi(errorDetail) : ''))
            }
          }
        }

        if (!forgeReady && !rejected) {
          rejected = true
          const msg = 'electron-forge start exited unexpectedly (' + exitInfo + ')'
          reject(new Error(msg + (errorDetail ? '\n  ' + stripAnsi(errorDetail) : '')))
        }
      })

      child.on('error', (err) => {
        if (!rejected) {
          rejected = true
          this.setPhase('forge-check', 'failed', err.message)
          reject(new Error('Failed to start electron-forge: ' + err.message))
        }
      })

      const readyCheck = setInterval(() => {
        if (rejected || this.shutdownInProgress) {
          clearInterval(readyCheck)
          return
        }

        const rendererPhase = this.phases.get('forge-renderer-start')
        const httpPhase = this.phases.get('http-api')
        const rendererReady = rendererPhase?.status === 'running'
        const httpReady = httpPhase?.status === 'running'

        if (rendererReady && httpReady) {
          forgeReady = true
          clearInterval(readyCheck)
          resolve()
        } else if (rendererReady && electronLaunched) {
          forgeReady = true
          clearInterval(readyCheck)
          resolve()
        }
      }, 500)

      setTimeout(() => {
        if (!forgeReady && !rejected) {
          clearInterval(readyCheck)
          const stillStarting: string[] = []
          for (const [id, phase] of this.phases) {
            if (phase.status === 'starting' || (phase.status === 'pending' && id.startsWith('forge-'))) {
              stillStarting.push(phase.name + ' (' + id + ')')
            }
          }
          rejected = true
          reject(new Error('Forge startup timed out after 120s. Phases still pending: ' + stillStarting.join(', ')))
        }
      }, 120000)
    })
  }

  private async waitForHttpApi(): Promise<void> {
    this.setPhase('http-api', 'starting')
    log('http-api', 'Waiting for HTTP API on port ' + this.ports.httpPort + ' ...', 'info')

    const timeout = 20000
    const startTime = Date.now()

    while (Date.now() - startTime < timeout) {
      if (this.shutdownInProgress) return

      const httpPhase = this.phases.get('http-api')
      if (httpPhase?.status === 'running') {
        return
      }

      const inUse = await checkPort(this.ports.httpPort)
      if (inUse) {
        this.setPhase('http-api', 'running')
        log('http-api', colors.green('✔') + ' HTTP API ready on port ' + this.ports.httpPort, 'success')
        return
      }

      await new Promise((r) => setTimeout(r, 1000))
    }

    this.setPhase('http-api', 'failed', 'Port ' + this.ports.httpPort + ' not listening after ' + String(timeout / 1000) + 's')
    throw new Error('HTTP API failed: port ' + this.ports.httpPort + ' not listening after ' + String(timeout / 1000) + 's — Electron may have crashed or the HTTP server did not start')
  }

  private async waitForForgeStable(): Promise<void> {
    log(LOG_PREFIX, 'Verifying process stability...', 'info')

    await new Promise((r) => setTimeout(r, 3000))

    if (this.forgeExited) {
      const crashed: string[] = []
      for (const [id, phase] of this.phases) {
        if (phase.status === 'failed' && (id.startsWith('forge-') || id === 'http-api')) {
          crashed.push(phase.name)
        }
      }
      throw new Error('Electron crashed after startup — ' + this.forgeExitDetail + '. Failed: ' + crashed.join(', '))
    }

    const inUse = await checkPort(this.ports.httpPort)
    if (!inUse) {
      this.setPhase('http-api', 'failed', 'HTTP API port ' + this.ports.httpPort + ' stopped responding after 3s')
      throw new Error('HTTP API port ' + this.ports.httpPort + ' stopped responding — Electron may have crashed')
    }

    log(LOG_PREFIX, 'Process stability confirmed', 'success')
  }

  private electronCrashed = false
  private electronCrashReason = ''

  private async monitorUntilExit(): Promise<void> {
    return new Promise<void>(() => {
      const check = setInterval(() => {
        if (this.shutdownInProgress) {
          clearInterval(check)
          return
        }
        if (this.forgeExited || this.electronCrashed) {
          clearInterval(check)
          const reason = this.electronCrashed
            ? this.electronCrashReason
            : this.forgeExitDetail
          console.log('')
          log(LOG_PREFIX, colors.red('Electron process has crashed!'), 'error')
          for (const [id, phase] of this.phases) {
            if ((id === 'forge-electron-launch' || id === 'http-api') && phase.status === 'running') {
              this.setPhase(id, 'failed', 'Crashed: ' + reason)
            }
          }
          this.printFailureReport(new Error('Electron process crashed — ' + reason))
          this.printStatusSummary()
          this.shutdown().then(() => process.exit(1))
        }
      }, 2000)
    })
  }

  private setupSignalHandlers(): void {
    const handleSignal = (signal: string) => {
      if (this.shutdownInProgress) return
      this.shutdownInProgress = true
      log(LOG_PREFIX, 'Received ' + signal + ', shutting down...', 'warn')
      this.shutdown().then(() => process.exit(0))
    }

    process.on('SIGINT', () => handleSignal('SIGINT'))
    process.on('SIGTERM', () => handleSignal('SIGTERM'))
  }

  private async shutdown(): Promise<void> {
    const promises: Promise<void>[] = []

    if (this.forgeProcess && this.forgeProcess.pid) {
      promises.push(this.killProcess(this.forgeProcess))
    }

    if (this.typecheckProcess && this.typecheckProcess.pid) {
      promises.push(this.killProcess(this.typecheckProcess))
    }

    for (const server of this.mcpServers) {
      promises.push(new Promise<void>((resolve) => {
        server.close(() => resolve())
      }))
    }

    await Promise.allSettled(promises)

    for (const [id, phase] of this.phases) {
      if (phase.status === 'running' || phase.status === 'starting') {
        this.setPhase(id, 'stopped')
      }
    }

    log(LOG_PREFIX, 'All processes stopped', 'info')
  }

  private killProcess(proc: ChildProcess): Promise<void> {
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        try { proc.kill('SIGKILL') } catch { /* ignore */ }
        resolve()
      }, 5000)

      proc.once('exit', () => {
        clearTimeout(timeout)
        resolve()
      })

      try {
        proc.kill('SIGTERM')
      } catch {
        clearTimeout(timeout)
        resolve()
      }
    })
  }

  private printFailureReport(error: Error): void {
    console.log('\n' + colors.bold(colors.red('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')))
    console.log(colors.bold(colors.red('  STARTUP FAILED')))
    console.log(colors.bold(colors.red('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')) + '\n')

    log(LOG_PREFIX, error.message, 'error')

    for (const [id, phase] of this.phases) {
      if (phase.status === 'failed') {
        console.log('')
        log(id, colors.bold(colors.red('FAILED: ' + phase.name)), 'error')
        if (phase.port) {
          log(id, '  Port: ' + String(phase.port), 'error')
        }
        if (phase.exitCode !== undefined) {
          log(id, '  Exit code: ' + String(phase.exitCode), 'error')
        }
        if (phase.error) {
          log(id, '  Error: ' + phase.error, 'error')
        }
      }
    }

    if (this.forgeStderrLines.length > 0) {
      console.log('\n' + colors.bold('Last Forge stderr output:'))
      const lastLines = this.forgeStderrLines.slice(-20).join('\n').split('\n').filter(Boolean)
      for (const line of lastLines) {
        console.log(colors.red('  ' + line.trim()))
      }
    }

    console.log('')
  }

  private printStatusSummary(): void {
    console.log('\n' + colors.bold('┌─────────────────────────────────────────────────────────────┐'))
    console.log(colors.bold('│  Process Status                                             │'))
    console.log(colors.bold('├─────────────────────────────────────────────────────────────┤'))

    for (const phase of this.phases.values()) {
      const icon: Record<PhaseStatus, string> = {
        pending: colors.dim('○'),
        starting: colors.yellow('◐'),
        running: colors.green('●'),
        failed: colors.red('✗'),
        stopped: colors.dim('●')
      }
      const colorFn: Record<PhaseStatus, (s: string) => string> = {
        pending: colors.dim,
        starting: colors.yellow,
        running: colors.green,
        failed: colors.red,
        stopped: colors.dim
      }

      const portInfo = phase.port ? ' port:' + String(phase.port) : ''
      const elapsed = phase.startTime ? ((phase.readyAt || Date.now()) - phase.startTime) : 0
      const timeInfo = phase.status === 'running' ? colors.dim(String(Math.round(elapsed / 1000)) + 's') : ''

      console.log(
        '│  ' + icon[phase.status] + ' ' +
        colorFn[phase.status](phase.name.padEnd(24)) + ' ' +
        colorFn[phase.status](phase.status.padEnd(9)) + ' ' +
        colors.dim(portInfo.padEnd(14)) + ' ' +
        timeInfo
      )
    }

    console.log(colors.bold('└─────────────────────────────────────────────────────────────┘') + '\n')
  }

  private printUrls(): void {
    console.log(colors.bold('📌  Available Services:\n'))
    console.log('  ' + colors.green('🌐  HTTP API:') + '       http://localhost:' + this.ports.httpPort)
    if (!this.options.skipMockMcp) {
      console.log('  ' + colors.yellow('🔌  MCP Mock SSE:') + '   http://localhost:' + this.ports.mcpSsePort + '/sse')
      console.log('  ' + colors.yellow('🔌  MCP Mock HTTP:') + '  http://localhost:' + this.ports.mcpHttpPort)
    }
    if (this.userDataDir) {
      console.log('  ' + colors.cyan('📁  Workspace:') + '     ' + this.userDataDir)
    }
    console.log('\n  ' + colors.dim('Tip: npm run dev -- --verbose for full output') + '\n')
  }
}

function parseArgs(): DevOrchestratorOptions {
  const args = process.argv.slice(2)
  const options: DevOrchestratorOptions = {}

  for (const arg of args) {
    if (arg === '--no-typecheck') options.skipTypecheck = true
    else if (arg === '--no-mock-mcp') options.skipMockMcp = true
    else if (arg === '--no-fixture') options.skipFixture = true
    else if (arg === '--no-auto-ports') options.autoFindPorts = false
    else if (arg === '--verbose' || arg === '-v') options.verbose = true
    else if (arg.startsWith('--http-port=')) options.httpPort = parseInt(arg.split('=')[1], 10)
    else if (arg.startsWith('--mcp-sse-port=')) options.mcpSsePort = parseInt(arg.split('=')[1], 10)
    else if (arg.startsWith('--mcp-http-port=')) options.mcpHttpPort = parseInt(arg.split('=')[1], 10)
    else if (arg.startsWith('--workspace=')) options.workspaceFixture = arg.split('=')[1]
    else if (arg.startsWith('--config=')) options.configFixture = arg.split('=')[1]
    else if (arg.startsWith('--target=')) options.targetDir = arg.split('=')[1]
    else if (arg === '--help' || arg === '-h') {
      printHelp()
      process.exit(0)
    }
  }

  return options
}

function printHelp(): void {
  console.log('')
  console.log(colors.bold('Witsy Development Environment Orchestrator'))
  console.log('')
  console.log('Usage: npm run dev [options]')
  console.log('')
  console.log('Options:')
  console.log('  --no-typecheck        Skip TypeScript type checking')
  console.log('  --no-mock-mcp         Skip MCP mock servers')
  console.log('  --no-fixture          Skip workspace fixture setup')
  console.log('  --no-auto-ports       Fail on port conflict instead of auto-assigning')
  console.log('  --verbose, -v         Show all process output')
  console.log('  --http-port=PORT      HTTP API port (default: 8090)')
  console.log('  --mcp-sse-port=PORT   MCP mock SSE port (default: 3000)')
  console.log('  --mcp-http-port=PORT  MCP mock HTTP port (default: 3001)')
  console.log('  --workspace=NAME      Workspace fixture name (default: test-workspace)')
  console.log('  --config=NAME         Config fixture name (default: engines)')
  console.log('  --target=PATH         Target directory for fixtures')
  console.log('  -h, --help            Show this help message')
  console.log('')
  console.log('Startup chain:')
  console.log('  1. Pre-flight checks (files, ports, config)')
  console.log('  2. Workspace fixture setup (optional)')
  console.log('  3. MCP mock servers start (optional)')
  console.log('  4. Preload typecheck (optional)')
  console.log('  5. electron-forge start (Vite + Electron)')
  console.log('     ├─ System check + native deps')
  console.log('     ├─ Vite main process build')
  console.log('     ├─ Vite preload script build')
  console.log('     ├─ Vite renderer dev server')
  console.log('     └─ Electron main process')
  console.log('  6. HTTP API ready check')
  console.log('')
}

declare const require: NodeRequire
if (require.main === module) {
  const options = parseArgs()
  const orchestrator = new DevOrchestrator(options)
  orchestrator.run().catch((error) => {
    console.error(colors.red('Fatal: ' + error.message))
    process.exit(1)
  })
}

export { DevOrchestrator }
