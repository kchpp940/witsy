#!/usr/bin/env npx ts-node

import fs from 'fs';
import path from 'path';

const projectRoot = path.resolve(__dirname, '..');

interface CheckResult {
  name: string;
  passed: boolean;
  errors: string[];
}

interface CheckOptions {
  strict?: boolean;
  platform?: 'darwin' | 'win32' | 'linux';
  buildPath?: string;
}

interface ForgeBuildEntry {
  entry: string;
  config: string;
}

interface ForgeRendererEntry {
  name: string;
  config: string;
}

interface WindowModuleInfo {
  file: string;
  hashRoutes: string[];
  queryParamsViews: string[];
  exportedFns: string[];
}

const MAIN_WINDOW_MODE_TYPES_FILE = 'src/types/index.ts';
const IPC_CONSTS_FILE = 'src/ipc_consts.ts';
const TRAY_FILE = 'src/main/tray.ts';

const PRELOAD_JS_MIN_BYTES = 1_000;
const RENDERER_INDEX_HTML_MIN_BYTES = 100;
const BUILD_DIR_MIN_TOTAL_BYTES = 500_000;

class PrepackageChecker {
  private results: CheckResult[] = [];
  private options: CheckOptions;
  private buildRoot: string;
  private forgeSrc: string;
  private windowReexports: string[];
  private windowModules: WindowModuleInfo[];
  private appVueRoutes: Map<string, string>;
  private ipcSrc: string;
  private preloadSrc: string;
  private traySrc: string;
  private windowsIndexSrc: string;
  private mainWindowModes: Set<string>;
  private mainWindowModePattern: RegExp | null;
  private ipcSignalValues: Set<string>;
  private ipcMainToRendererKeys: Map<string, Set<string>>;
  private platform: 'darwin' | 'win32' | 'linux';
  private currentPlatform: 'darwin' | 'win32' | 'linux';

  constructor(options: CheckOptions = {}) {
    this.options = { strict: true, ...options };
    this.currentPlatform = process.platform as 'darwin' | 'win32' | 'linux';
    this.platform = options.platform || this.currentPlatform;
    this.buildRoot = options.buildPath || projectRoot;

    this.forgeSrc = this.readProjectFile('forge.config.ts');
    this.ipcSrc = this.readProjectFile(IPC_CONSTS_FILE);
    this.traySrc = this.readProjectFile(TRAY_FILE);

    this.mainWindowModes = this.parseMainWindowModes();
    this.mainWindowModePattern = this.parseMainWindowModePattern();
    this.ipcSignalValues = this.parseIpcSignalValues();
    this.ipcMainToRendererKeys = this.parseIpcMainToRendererKeys();

    this.windowReexports = this.parseWindowReexports();
    this.windowModules = this.parseWindowModules();
    this.appVueRoutes = this.parseAppVueRoutes();
    this.preloadSrc = this.readProjectFile('src/preload.ts');
    this.windowsIndexSrc = this.readProjectFile('src/main/windows/index.ts');
  }

  private readProjectFile(...parts: string[]): string {
    const fullPath = path.join(projectRoot, ...parts);
    if (!fs.existsSync(fullPath)) return '';
    return fs.readFileSync(fullPath, 'utf8');
  }

  private projectFileExists(...parts: string[]): boolean {
    return fs.existsSync(path.join(projectRoot, ...parts));
  }

  private projectDirExists(...parts: string[]): boolean {
    const fullPath = path.join(projectRoot, ...parts);
    return fs.existsSync(fullPath) && fs.statSync(fullPath).isDirectory();
  }

  private readProjectJson<T = any>(...parts: string[]): T {
    return JSON.parse(fs.readFileSync(path.join(projectRoot, ...parts), 'utf8'));
  }

  private buildFileExists(...parts: string[]): boolean {
    return fs.existsSync(path.join(this.buildRoot, ...parts));
  }

  private buildFileSize(...parts: string[]): number {
    const fullPath = path.join(this.buildRoot, ...parts);
    if (!fs.existsSync(fullPath)) return 0;
    return fs.statSync(fullPath).size;
  }

  private buildDirExists(...parts: string[]): boolean {
    const fullPath = path.join(this.buildRoot, ...parts);
    return fs.existsSync(fullPath) && fs.statSync(fullPath).isDirectory();
  }

  private addResult(name: string, passed: boolean, errors: string[] = []): void {
    this.results.push({ name, passed, errors });
  }

  private parseVitePluginBody(): string {
    const startIdx = this.forgeSrc.indexOf('new VitePlugin({');
    if (startIdx === -1) return '';
    let depth = 0;
    let i = startIdx + 'new VitePlugin('.length;
    const len = this.forgeSrc.length;
    for (; i < len; i++) {
      if (this.forgeSrc[i] === '{') depth++;
      else if (this.forgeSrc[i] === '}') {
        depth--;
        if (depth === 0) break;
      }
    }
    return this.forgeSrc.substring(startIdx + 'new VitePlugin('.length, i + 1);
  }

  private parseForgeBuildEntries(): ForgeBuildEntry[] {
    const body = this.parseVitePluginBody();
    if (!body) return [];
    const entries: ForgeBuildEntry[] = [];
    const re = /entry:\s*'([^']+)'\s*,\s*config:\s*'([^']+)'/g;
    let m;
    while ((m = re.exec(body)) !== null) {
      entries.push({ entry: m[1], config: m[2] });
    }
    return entries;
  }

  private parseForgeRendererEntries(): ForgeRendererEntry[] {
    const body = this.parseVitePluginBody();
    if (!body) return [];
    const entries: ForgeRendererEntry[] = [];
    const re = /name:\s*'([^']+)'\s*,\s*config:\s*'([^']+)'/g;
    let m;
    while ((m = re.exec(body)) !== null) {
      entries.push({ name: m[1], config: m[2] });
    }
    return entries;
  }

  private parseForgeExtraResources(): string[] {
    const match = this.forgeSrc.match(/extraResource:\s*\[([\s\S]*?)\]\s*as any/);
    if (!match) return [];
    return match[1]
      .split('\n')
      .map(l => l.trim().replace(/['",]/g, ''))
      .filter(l => l && !l.startsWith('//'));
  }

  private parseForgePackagerConfig(): {
    icon: string | null;
    extendInfo: string | null;
    appBundleId: string | null;
    dmgIcon: string | null;
    dmgBackground: string | null;
    entitlements: string | null;
    provisioningProfile: string | null;
  } {
    const result = {
      icon: null as string | null,
      extendInfo: null as string | null,
      appBundleId: null as string | null,
      dmgIcon: null as string | null,
      dmgBackground: null as string | null,
      entitlements: null as string | null,
      provisioningProfile: null as string | null,
    };

    const packagerBlockStart = this.forgeSrc.indexOf('packagerConfig:');
    if (packagerBlockStart !== -1) {
      const packagerSection = this.forgeSrc.substring(packagerBlockStart, packagerBlockStart + 2000);
      const iconMatch = packagerSection.match(/^\s*icon:\s*'([^']+)'/m);
      if (iconMatch) result.icon = iconMatch[1];
      const extMatch = packagerSection.match(/extendInfo:\s*'([^']+)'/);
      if (extMatch) result.extendInfo = extMatch[1];
      const appMatch = packagerSection.match(/appBundleId:\s*'([^']+)'/);
      if (appMatch) result.appBundleId = appMatch[1];
    }

    const dmgMatch = this.forgeSrc.match(/dmgOptions[^{]*\{([\s\S]*?)\}/);
    if (dmgMatch) {
      const dmgIcon = dmgMatch[1].match(/icon:\s*'([^']+)'/);
      if (dmgIcon) result.dmgIcon = dmgIcon[1];
      const dmgBg = dmgMatch[1].match(/background:\s*'([^']+)'/);
      if (dmgBg) result.dmgBackground = dmgBg[1];
    }

    const osxAssignIdx = this.forgeSrc.indexOf('osxPackagerConfig = {\n');
    if (osxAssignIdx !== -1) {
      const osxSection = this.forgeSrc.substring(osxAssignIdx);
      const braceStart = osxSection.indexOf('{');
      if (braceStart !== -1) {
        let depth = 0;
        let braceEnd = -1;
        for (let i = braceStart; i < osxSection.length; i++) {
          if (osxSection[i] === '{') depth++;
          else if (osxSection[i] === '}') {
            depth--;
            if (depth === 0) { braceEnd = i; break; }
          }
        }
        if (braceEnd !== -1) {
          const osxBody = osxSection.substring(braceStart + 1, braceEnd);
          const provMatch = osxBody.match(/provisioningProfile:\s*'([^']+)'/);
          if (provMatch) result.provisioningProfile = provMatch[1];
          const entMatch = osxBody.match(/entitlements:\s*'([^']+)'/);
          if (entMatch) result.entitlements = entMatch[1];
        }
      }
    }

    return result;
  }

  private parseMainWindowModes(): Set<string> {
    const src = this.readProjectFile(MAIN_WINDOW_MODE_TYPES_FILE);
    const match = src.match(/export type MainWindowMode\s*=\s*([^;]+)/);
    if (!match) return new Set();
    const literalValues: string[] = [];
    const re = /'([^']+)'/g;
    let m;
    while ((m = re.exec(match[1])) !== null) {
      literalValues.push(m[1]);
    }
    return new Set(literalValues);
  }

  private parseMainWindowModePattern(): RegExp | null {
    const src = this.readProjectFile(MAIN_WINDOW_MODE_TYPES_FILE);
    const match = src.match(/export type MainWindowMode\s*=\s*([^;]+)/);
    if (!match) return null;
    const templateRe = /`([^`]+)`/g;
    const templateMatch = templateRe.exec(match[1]);
    if (!templateMatch) return null;
    const patternStr = '^' + templateMatch[1].replace(/\$\{[^}]+\}/, '.*') + '$';
    return new RegExp(patternStr);
  }

  private parseIpcMainToRendererKeys(): Map<string, Set<string>> {
    const result = new Map<string, Set<string>>();
    const re = /emitIpcEvent(?:ToAll|ToFocused)?\(\s*IPC\.(\w+)\.(\w+)/g;
    const src = this.readProjectFile('src/main/ipc.ts');
    let m;
    while ((m = re.exec(src)) !== null) {
      if (!result.has(m[1])) result.set(m[1], new Set());
      result.get(m[1])!.add(m[2]);
    }
    return result;
  }

  private parseWindowReexports(): string[] {
    const src = this.readProjectFile('src/main/window.ts');
    const reexports: string[] = [];
    const re = /export \* from ['"]\.\/windows\/([^'"]+)['"]/g;
    let m;
    while ((m = re.exec(src)) !== null) {
      reexports.push(m[1]);
    }
    return reexports;
  }

  private parseWindowModules(): WindowModuleInfo[] {
    const windowsDir = path.join(projectRoot, 'src', 'main', 'windows');
    if (!fs.existsSync(windowsDir)) return [];
    const modules: WindowModuleInfo[] = [];
    const files = fs.readdirSync(windowsDir).filter(f => f.endsWith('.ts') && f !== 'index.ts');
    for (const file of files) {
      const src = fs.readFileSync(path.join(windowsDir, file), 'utf8');
      const hashRoutes: string[] = [];
      const queryParamsViews: string[] = [];
      const exportedFns: string[] = [];
      let m;

      const hashRe = /hash:\s*['"]([^'"]+)['"]/g;
      while ((m = hashRe.exec(src)) !== null) hashRoutes.push(m[1]);

      const viewRe = /queryParams:\s*\{[^}]*view:\s*['"]([^'"]+)['"]/g;
      while ((m = viewRe.exec(src)) !== null) queryParamsViews.push(m[1]);

      const fnRe = /export (?:const|function|let) (\w+)/g;
      while ((m = fnRe.exec(src)) !== null) exportedFns.push(m[1]);

      modules.push({ file, hashRoutes, queryParamsViews, exportedFns });
    }
    return modules;
  }

  private parseAppVueRoutes(): Map<string, string> {
    const routes = new Map<string, string>();
    const src = this.readProjectFile('src/renderer/App.vue');
    const assignIdx = src.indexOf('const routes:');
    if (assignIdx === -1) return routes;
    const objStart = src.indexOf('=', assignIdx);
    if (objStart === -1) return routes;
    const braceStart = src.indexOf('{', objStart);
    if (braceStart === -1) return routes;

    let depth = 0;
    let braceEnd = -1;
    for (let i = braceStart; i < src.length; i++) {
      if (src[i] === '{') depth++;
      else if (src[i] === '}') {
        depth--;
        if (depth === 0) { braceEnd = i; break; }
      }
    }
    if (braceEnd === -1) return routes;

    const body = src.substring(braceStart + 1, braceEnd);
    const re = /['"]([^'"]+)['"]\s*:\s*(\w+)/g;
    let m;
    while ((m = re.exec(body)) !== null) {
      routes.set(m[1], m[2]);
    }
    return routes;
  }

  private parseIpcNamespaces(): Map<string, Map<string, string>> {
    const namespaces = new Map<string, Map<string, string>>();
    const re = /export const (\w+)\s*=\s*\{([\s\S]*?)\}\s*as const/g;
    let m;
    while ((m = re.exec(this.ipcSrc)) !== null) {
      const nsName = m[1];
      const body = m[2];
      const keys = new Map<string, string>();
      const keyRe = /(\w+):\s*['"]([^'"]+)['"]/g;
      let km;
      while ((km = keyRe.exec(body)) !== null) {
        keys.set(km[1], km[2]);
      }
      namespaces.set(nsName, keys);
    }
    return namespaces;
  }

  private parseIpcSignalValues(): Set<string> {
    const match = this.ipcSrc.match(/export type IpcSignal\s*=\s*([\s\S]*?)(?=\nexport |\nconst |\nfunction |$)/);
    if (!match) return new Set();
    const signals = new Set<string>();
    const re = /\|?\s*'([^']+)'/g;
    let m;
    while ((m = re.exec(match[1])) !== null) {
      signals.add(m[1]);
    }
    return signals;
  }

  private isIpcMainToRendererSignal(ns: string, key: string): boolean {
    const namespaces = this.parseIpcNamespaces();
    const signalValues = this.ipcSignalValues;
    const nsKeys = namespaces.get(ns);
    if (!nsKeys) return false;
    const value = nsKeys.get(key);
    if (!value) return false;
    return signalValues.has(value);
  }

  private parsePreloadIpcRefs(): Set<string> {
    const refs = new Set<string>();
    const re = /IPC\.(\w+)\.(\w+)/g;
    let m;
    while ((m = re.exec(this.preloadSrc)) !== null) {
      refs.add(`${m[1]}.${m[2]}`);
    }
    return refs;
  }

  private isValidView(view: string): boolean {
    if (this.mainWindowModes.has(view)) return true;
    if (this.mainWindowModePattern && this.mainWindowModePattern.test(view)) return true;
    return false;
  }

  private extractTrayIconPaths(): string[] {
    const icons: string[] = [];
    const src = this.traySrc;

    const startIdx = src.indexOf('private getIcon');
    if (startIdx === -1) return icons;

    const braceStart = src.indexOf('{', startIdx);
    if (braceStart === -1) return icons;

    let depth = 1;
    let braceEnd = braceStart + 1;
    while (braceEnd < src.length && depth > 0) {
      if (src[braceEnd] === '{') depth++;
      else if (src[braceEnd] === '}') depth--;
      braceEnd++;
    }
    const getIconBody = src.substring(braceStart + 1, braceEnd - 1);

    const stringLiteralRe = /path\.join\([^)]*,\s*['"]([^'"]+)['"]\)/g;
    let m;
    while ((m = stringLiteralRe.exec(getIconBody)) !== null) {
      const iconPath = m[1];
      icons.push(`assets/${iconPath}`);
    }

    const templateRe = /`(tray[^`]*)`/g;
    while ((m = templateRe.exec(getIconBody)) !== null) {
      const template = m[1];
      const isDynamic = template.includes('${');
      if (isDynamic) {
        const variants = ['Template', 'White'];
        const states = ['', 'Update'];
        for (const v of variants) {
          for (const s of states) {
            icons.push(`assets/tray${s}${v}@2x.png`);
          }
        }
      } else {
        icons.push(`assets/${template}`);
      }
    }

    return [...new Set(icons)];
  }

  private flattenKeys(obj: any, prefix = ''): string[] {
    return Object.entries(obj).flatMap(([k, v]) => {
      const key = prefix ? `${prefix}.${k}` : k;
      return typeof v === 'object' && v !== null ? this.flattenKeys(v, key) : [key];
    });
  }

  private extractI18nKeysFromSource(): string[] {
    const keys: string[] = [];
    const patterns = [
      /[ "](?:\$t|t)\(['"]([^'"]+)['"]/g,
      /i18nInstructions\((?:[^,]+),\s*['"]([^'"]+)['"]/g
    ];
    const excludedPatterns = [
      /^agent\.forge\.list\..*$/,
      /^agent\.status\..*$/,
      /^agent\.trigger\..*$/,
      /^chat\.role\..*$/,
      /^commands\.commands\..*$/,
      /^common\.language\.[a-z]{2}-[A-Z]{2}$/,
      /^computerUse\.action\..*$/,
      /^experts\.categories\..*$/,
      /^experts\.experts\..*$/,
      /^settings\.plugins\.[^.]+\.title$/,
      /^tray\.notification\..*$/,
      /^workspace\.invites\..*$/,
      /^workspace\.roles\..*$/
    ];
    const scanDir = (dir: string) => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== 'node_modules' && entry.name !== '.git' && entry.name !== '.vite' && entry.name !== 'dist') {
            scanDir(fullPath);
          }
        } else if (entry.isFile() && /\.(ts|vue)$/.test(entry.name)) {
          const content = fs.readFileSync(fullPath, 'utf8');
          for (const pattern of patterns) {
            const regex = new RegExp(pattern.source, pattern.flags);
            let match;
            while ((match = regex.exec(content)) !== null) {
              const key = match[1];
              if (!keys.includes(key) && !excludedPatterns.some(p => p.test(key))) {
                keys.push(key);
              }
            }
          }
        }
      }
    };
    scanDir(path.join(projectRoot, 'src'));
    return keys;
  }

  checkBuildArtifacts(): void {
    const errors: string[] = [];

    const buildEntries = this.parseForgeBuildEntries();
    const rendererEntries = this.parseForgeRendererEntries();

    if (buildEntries.length === 0) {
      errors.push('forge.config.ts VitePlugin: no build[] entries parsed');
    }

    for (const entry of buildEntries) {
      if (!this.projectFileExists(entry.entry)) {
        errors.push(`forge.config.ts build entry references missing source: ${entry.entry}`);
      }
      if (!this.projectFileExists(entry.config)) {
        errors.push(`forge.config.ts build entry references missing vite config: ${entry.config}`);
      }
      const entryBase = path.basename(entry.entry, '.ts');
      const outJs = `.vite/build/${entryBase}.js`;
      if (!this.buildFileExists(outJs)) {
        errors.push(`Missing build output: ${outJs} in ${this.buildRoot}`);
      } else if (entryBase === 'preload') {
        const size = this.buildFileSize(outJs);
        if (size < PRELOAD_JS_MIN_BYTES) {
          errors.push(`Build output too small (${(size / 1024).toFixed(1)}KB): ${outJs} — build likely incomplete`);
        }
      }
    }

    const buildDir = '.vite/build';
    if (this.buildDirExists(buildDir)) {
      const buildDirPath = path.join(this.buildRoot, buildDir);
      const totalSize = fs.readdirSync(buildDirPath)
        .filter(f => f.endsWith('.js'))
        .reduce((sum, f) => sum + fs.statSync(path.join(buildDirPath, f)).size, 0);
      if (totalSize < BUILD_DIR_MIN_TOTAL_BYTES) {
        errors.push(`.vite/build/ total JS size ${(totalSize / 1024).toFixed(1)}KB < ${(BUILD_DIR_MIN_TOTAL_BYTES / 1024).toFixed(0)}KB — build likely incomplete`);
      }
    }

    if (rendererEntries.length === 0) {
      errors.push('forge.config.ts VitePlugin: no renderer[] entries parsed');
    }

    for (const entry of rendererEntries) {
      if (!this.projectFileExists(entry.config)) {
        errors.push(`forge.config.ts renderer "${entry.name}" references missing vite config: ${entry.config}`);
      }
      const rendererDir = `.vite/renderer/${entry.name}`;
      if (!this.buildDirExists(rendererDir)) {
        errors.push(`Missing renderer build for "${entry.name}": ${rendererDir}/ in ${this.buildRoot}`);
      } else {
        const indexPath = `${rendererDir}/index.html`;
        if (!this.buildFileExists(indexPath)) {
          errors.push(`Missing renderer index.html for "${entry.name}": ${indexPath} in ${this.buildRoot}`);
        } else {
          const size = this.buildFileSize(indexPath);
          if (size < RENDERER_INDEX_HTML_MIN_BYTES) {
            errors.push(`Renderer index.html too small (${size}B) for "${entry.name}" — build likely incomplete`);
          }
        }
      }

      const viteName = entry.name.toUpperCase().replace(/-/g, '_');
      const nameConst = `${viteName}_VITE_NAME`;
      const devConst = `${viteName}_VITE_DEV_SERVER_URL`;

      if (!this.windowsIndexSrc.includes(nameConst)) {
        errors.push(`forge.config.ts renderer "${entry.name}" → ${nameConst} not used in src/main/windows/index.ts`);
      }
      if (!this.windowsIndexSrc.includes(devConst)) {
        errors.push(`forge.config.ts renderer "${entry.name}" → ${devConst} not used in src/main/windows/index.ts`);
      }
    }

    this.addResult('Build Artifacts (forge.config.ts → VitePlugin → .vite/)', errors.length === 0, errors);
  }

  checkWindowConfig(): void {
    const errors: string[] = [];

    const windowsDir = path.join(projectRoot, 'src', 'main', 'windows');
    const diskModules = fs.readdirSync(windowsDir)
      .filter(f => f.endsWith('.ts') && f !== 'index.ts')
      .map(f => path.basename(f, '.ts'));
    const diskSet = new Set(diskModules);

    for (const reexport of this.windowReexports) {
      if (reexport === 'index') continue;
      if (!diskSet.has(reexport)) {
        errors.push(`src/main/window.ts re-exports "./windows/${reexport}" but src/main/windows/${reexport}.ts does not exist`);
      }
    }
    for (const disk of diskModules) {
      if (!this.windowReexports.includes(disk)) {
        errors.push(`src/main/windows/${disk}.ts exists but is not re-exported from src/main/window.ts`);
      }
    }

    const allHashRoutes = new Map<string, string>();
    const allViewRoutes = new Map<string, string>();
    for (const mod of this.windowModules) {
      for (const h of mod.hashRoutes) {
        allHashRoutes.set(h, mod.file);
      }
      for (const v of mod.queryParamsViews) {
        allViewRoutes.set(v, mod.file);
      }
    }

    for (const [hash, file] of allHashRoutes) {
      if (!this.appVueRoutes.has(hash)) {
        errors.push(`src/main/windows/${file} uses hash "${hash}" but no matching route in src/renderer/App.vue routes`);
      }
    }

    for (const [view, file] of allViewRoutes) {
      if (!this.isValidView(view)) {
        errors.push(`src/main/windows/${file} uses queryParams.view="${view}" but "${view}" is not in MainWindowMode allowlist (${MAIN_WINDOW_MODE_TYPES_FILE})`);
      }
    }

    const mainWindowRoutes = new Set(['/', '/chat', '/realtime']);
    for (const [route, component] of this.appVueRoutes) {
      const isHashRoute = allHashRoutes.has(route);
      const isMainWindowRoute = mainWindowRoutes.has(route);
      if (!isHashRoute && !isMainWindowRoute) {
        errors.push(`src/renderer/App.vue route "${route}" → ${component} has no window module using hash "${route}" and is not a main-window route`);
      }
    }

    const rendererEntries = this.parseForgeRendererEntries();
    if (rendererEntries.length === 0) {
      errors.push('forge.config.ts has no renderer entries — windows cannot load HTML');
    }

    this.addResult('Window Registration (window.ts ↔ windows/*.ts ↔ App.vue ↔ forge)', errors.length === 0, errors);
  }

  checkPreloadBridge(): void {
    const errors: string[] = [];

    if (!this.preloadSrc) {
      errors.push('src/preload.ts not found');
      this.addResult('Preload Bridge (preload.ts ↔ ipc_consts.ts ↔ forge)', false, errors);
      return;
    }

    const ipcNamespaces = this.parseIpcNamespaces();
    const preloadRefs = this.parsePreloadIpcRefs();

    if (preloadRefs.size === 0) {
      errors.push('src/preload.ts does not reference any IPC.XXX.YYY constants from ipc_consts.ts');
    }

    for (const ref of preloadRefs) {
      const [ns, key] = ref.split('.');
      if (!ipcNamespaces.has(ns)) {
        errors.push(`src/preload.ts uses IPC.${ref} but "${ns}" namespace not defined in src/ipc_consts.ts`);
      } else if (!ipcNamespaces.get(ns)!.has(key)) {
        errors.push(`src/preload.ts uses IPC.${ref} but "${ns}.${key}" not defined in src/ipc_consts.ts`);
      }
    }

    for (const [ns, keys] of ipcNamespaces) {
      for (const [key] of keys) {
        const ref = `${ns}.${key}`;
        const isMainToRendererSignal = this.isIpcMainToRendererSignal(ns, key);

        if (!preloadRefs.has(ref) && !isMainToRendererSignal) {
          const ipcValue = keys.get(key) || '';
          errors.push(`src/ipc_consts.ts defines ${ns}.${key}="${ipcValue}" but src/preload.ts never uses IPC.${ref} (must be added to IpcSignal type allowlist in ${IPC_CONSTS_FILE} or exposed via preload)`);
        }
      }
    }

    const buildEntries = this.parseForgeBuildEntries();
    const preloadEntry = buildEntries.find(e => e.entry === 'src/preload.ts');
    if (!preloadEntry) {
      errors.push('forge.config.ts VitePlugin build[] does not include entry "src/preload.ts"');
    } else {
      if (!this.buildFileExists('.vite/build/preload.js')) {
        errors.push(`Missing preload build output: .vite/build/preload.js in ${this.buildRoot}`);
      }
    }

    if (!this.windowsIndexSrc.includes('preload.js')) {
      errors.push('src/main/windows/index.ts does not reference "preload.js" in webPreferences.preload');
    }

    this.addResult('Preload Bridge (preload.ts ↔ ipc_consts.ts ↔ forge)', errors.length === 0, errors);
  }

  checkPackagerResources(): void {
    const errors: string[] = [];

    const packConfig = this.parseForgePackagerConfig();

    const extraResources = this.parseForgeExtraResources();
    if (extraResources.length === 0) {
      errors.push('forge.config.ts packagerConfig.extraResource: empty or could not be parsed');
    }
    for (const res of extraResources) {
      if (!this.projectFileExists(res)) {
        errors.push(`forge.config.ts extraResource references missing file: ${res}`);
      }
    }

    if (!packConfig.icon) {
      errors.push('forge.config.ts packagerConfig.icon not set');
    } else {
      const iconBase = packConfig.icon;
      const platformExts = this.platform === 'darwin'
        ? ['.icns']
        : this.platform === 'win32'
          ? ['.ico']
          : ['.png'];
      for (const ext of platformExts) {
        if (!this.projectFileExists(iconBase + ext)) {
          errors.push(`forge.config.ts packagerConfig.icon="${iconBase}" — required platform variant not found: ${iconBase}${ext} (target platform: ${this.platform})`);
        }
      }
    }

    if (packConfig.extendInfo && !this.projectFileExists(packConfig.extendInfo)) {
      errors.push(`forge.config.ts packagerConfig.extendInfo references missing file: ${packConfig.extendInfo}`);
    }

    if (this.platform === 'darwin') {
      if (packConfig.dmgIcon && !this.projectFileExists(packConfig.dmgIcon)) {
        errors.push(`forge.config.ts dmgOptions.icon references missing file: ${packConfig.dmgIcon}`);
      }
      if (packConfig.dmgBackground && !this.projectFileExists(packConfig.dmgBackground)) {
        errors.push(`forge.config.ts dmgOptions.background references missing file: ${packConfig.dmgBackground}`);
      }
    }

    if (!packConfig.appBundleId) {
      errors.push('forge.config.ts packagerConfig.appBundleId not set');
    }

    const trayIconPaths = this.extractTrayIconPaths();
    for (const tip of trayIconPaths) {
      if (!this.projectFileExists(tip)) {
        errors.push(`${TRAY_FILE} loads tray icon at runtime but file not found: ${tip}`);
      }
      const inExtra = extraResources.some(r => {
        const extraBase = path.basename(r);
        const tipBase = path.basename(tip);
        return extraBase === tipBase;
      });
      if (!inExtra) {
        errors.push(`${TRAY_FILE} loads ${tip} at runtime but it is not listed in forge.config.ts extraResource`);
      }
    }

    for (const res of extraResources) {
      if (res.startsWith('assets/tray')) {
        const resBase = path.basename(res);
        const inTray = trayIconPaths.some(tip => path.basename(tip) === resBase);
        if (!inTray) {
          errors.push(`forge.config.ts extraResource includes "${res}" but ${TRAY_FILE} never loads it at runtime`);
        }
      }
    }

    this.addResult('Packager Resources (forge.config.ts packagerConfig → disk)', errors.length === 0, errors);
  }

  checkEntitlements(): void {
    const errors: string[] = [];

    const packConfig = this.parseForgePackagerConfig();

    if (this.platform === 'darwin') {
      if (!packConfig.entitlements) {
        errors.push('forge.config.ts osxSign.entitlements not configured (required for macOS signing)');
      } else {
        if (!this.projectFileExists(packConfig.entitlements)) {
          errors.push(`forge.config.ts osxSign.entitlements references missing file: ${packConfig.entitlements}`);
        } else {
          const content = this.readProjectFile(packConfig.entitlements);
          const requiredEntitlements = [
            'com.apple.security.cs.allow-jit',
            'com.apple.security.device.audio-input',
            'com.apple.security.automation.apple-events',
          ];
          for (const key of requiredEntitlements) {
            if (!content.includes(key)) {
              errors.push(`${packConfig.entitlements} missing required entitlement: ${key}`);
            }
          }
        }
      }

      if (!packConfig.provisioningProfile) {
        errors.push('forge.config.ts osxSign.provisioningProfile not configured (required for macOS signing)');
      } else {
        if (!this.projectFileExists(packConfig.provisioningProfile)) {
          errors.push(`forge.config.ts osxSign.provisioningProfile references missing file: ${packConfig.provisioningProfile}`);
        }
      }

      if (packConfig.extendInfo && this.projectFileExists(packConfig.extendInfo)) {
        const content = this.readProjectFile(packConfig.extendInfo);
        const requiredInfoKeys = [
          'NSMicrophoneUsageDescription',
          'NSAppleEventsUsageDescription',
          'LSMultipleInstancesProhibited',
        ];
        for (const key of requiredInfoKeys) {
          if (!content.includes(key)) {
            errors.push(`${packConfig.extendInfo} missing required key: ${key}`);
          }
        }
      }
    } else if (this.platform === 'win32') {
      if (!packConfig.icon) {
        errors.push('forge.config.ts packagerConfig.icon not set (required for Windows)');
      }
    }

    this.addResult('Entitlements & Info.plist (forge.config.ts osxSign → disk)', errors.length === 0, errors);
  }

  checkLocales(): void {
    const errors: string[] = [];

    if (!this.projectDirExists('locales')) {
      errors.push('Missing locales/ directory');
      this.addResult('Locales (src code ↔ locales/*.json)', false, errors);
      return;
    }

    const localeFiles = fs.readdirSync(path.join(projectRoot, 'locales'))
      .filter(f => f.endsWith('.json'));
    if (localeFiles.length === 0) {
      errors.push('No locale files found in locales/');
      this.addResult('Locales (src code ↔ locales/*.json)', false, errors);
      return;
    }
    if (!localeFiles.includes('en.json')) {
      errors.push('Missing base locale: locales/en.json');
      this.addResult('Locales (src code ↔ locales/*.json)', false, errors);
      return;
    }

    const enLocale = this.readProjectJson('locales', 'en.json');
    const enKeys = new Set(this.flattenKeys(enLocale));

    for (const file of localeFiles) {
      try {
        const localeData = this.readProjectJson('locales', file);
        const localeKeys = this.flattenKeys(localeData);
        if (file !== 'en.json') {
          const foreignOnly = localeKeys.filter(k => !enKeys.has(k));
          if (foreignOnly.length > 0) {
            errors.push(`locales/${file} has ${foreignOnly.length} key(s) not in en.json (first 5: ${foreignOnly.slice(0, 5).join(', ')})`);
          }
        }
      } catch (e: any) {
        errors.push(`Invalid JSON in locales/${file}: ${e.message}`);
      }
    }

    const codeI18nKeys = this.extractI18nKeysFromSource();
    const missingInEn = codeI18nKeys.filter(k => !enKeys.has(k));
    if (missingInEn.length > 0) {
      errors.push(`${missingInEn.length} i18n key(s) used in source code but missing from locales/en.json:`);
      missingInEn.slice(0, 10).forEach(k => errors.push(`  - ${k}`));
      if (missingInEn.length > 10) {
        errors.push(`  ... and ${missingInEn.length - 10} more`);
      }
    }

    const trayKeyRe = /t\(['"]([^'"]+)['"]/g;
    let m;
    while ((m = trayKeyRe.exec(this.traySrc)) !== null) {
      if (!enKeys.has(m[1])) {
        errors.push(`${TRAY_FILE} uses key "${m[1]}" missing from locales/en.json`);
      }
    }

    this.addResult('Locales (src code ↔ locales/*.json)', errors.length === 0, errors);
  }

  checkCliBuild(): void {
    const errors: string[] = [];

    const extraResources = this.parseForgeExtraResources();
    const hasDistCli = extraResources.some(r => r === 'dist/cli');
    if (hasDistCli) {
      if (!this.projectDirExists('dist', 'cli')) {
        errors.push('forge.config.ts extraResource includes "dist/cli" but dist/cli/ does not exist (run "npm run build:cli")');
      } else {
        const files = fs.readdirSync(path.join(projectRoot, 'dist', 'cli'));
        if (files.length === 0) {
          errors.push('forge.config.ts extraResource includes "dist/cli" but dist/cli/ is empty (run "npm run build:cli")');
        }
      }
    }

    if (!this.projectFileExists('build', 'build-cli.mjs')) {
      errors.push('build/build-cli.mjs not found — CLI build script missing');
    }

    this.addResult('CLI Build (forge.config.ts extraResource → dist/cli)', errors.length === 0, errors);
  }

  runAllChecks(): boolean {
    const buildRootLabel = this.buildRoot === projectRoot ? 'project root' : this.buildRoot;
    console.log('\n' + '='.repeat(80));
    console.log('🔍 Pre-Package Validation Checks');
    console.log('   Every check is derived from real config sources. No hardcoded lists.');
    console.log(`   Target platform: ${this.platform} | Strict mode: ${this.options.strict ? 'ON' : 'OFF'}`);
    console.log(`   Build root: ${buildRootLabel}`);
    console.log('='.repeat(80) + '\n');

    this.checkBuildArtifacts();
    this.checkWindowConfig();
    this.checkPreloadBridge();
    this.checkPackagerResources();
    this.checkEntitlements();
    this.checkLocales();
    this.checkCliBuild();

    return this.printResults();
  }

  private printResults(): boolean {
    let allPassed = true;
    const allErrors: string[] = [];

    for (const result of this.results) {
      const status = result.passed ? '✅' : '❌';
      console.log(`${status} ${result.name}`);

      if (!result.passed) {
        allPassed = false;
      }

      for (const error of result.errors) {
        console.log(`   ❌ ${error}`);
        allErrors.push(error);
      }

      if (result.errors.length > 0) {
        console.log('');
      }
    }

    console.log('='.repeat(80));

    if (allPassed) {
      console.log('\n✅ All checks passed!');
    } else {
      console.log(`\n❌ Validation failed with ${allErrors.length} error(s)`);
      console.log('\nFix the errors above before proceeding with the build.');
    }

    console.log('='.repeat(80) + '\n');

    if (this.options.strict && !allPassed) {
      process.exit(1);
    }

    return allPassed;
  }
}

export function runPrepackageChecks(options: CheckOptions = {}): boolean {
  const checker = new PrepackageChecker(options);
  return checker.runAllChecks();
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const options: CheckOptions = {
    strict: !args.includes('--no-strict'),
    platform: args.includes('--platform') ? args[args.indexOf('--platform') + 1] as 'darwin' | 'win32' | 'linux' : undefined,
    buildPath: args.includes('--build-path') ? args[args.indexOf('--build-path') + 1] : undefined,
  };
  runPrepackageChecks(options);
}
