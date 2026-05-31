#!/usr/bin/env tsx

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import chalk from 'chalk'
import { entrypoints } from '../defaults/entrypoints'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

type CheckResult = {
  pass: boolean
  errors: string[]
  warnings: string[]
}

function checkFileExists(filePath: string): boolean {
  return fs.existsSync(path.join(ROOT, filePath))
}

function readFile(filePath: string): string {
  return fs.readFileSync(path.join(ROOT, filePath), 'utf-8')
}

function checkGeneratedFilesExist(): CheckResult {
  const result: CheckResult = { pass: true, errors: [], warnings: [] }
  const requiredFiles = [
    'src/generated/entrypoints.ts',
    'src/generated/ipc_consts.ts',
    'src/generated/shortcuts.ts',
  ]
  
  for (const file of requiredFiles) {
    if (!checkFileExists(file)) {
      result.errors.push(`Generated file missing: ${file}. Run 'npm run generate:entrypoints'`)
      result.pass = false
    }
  }
  
  return result
}

function checkPathAliases(): CheckResult {
  const result: CheckResult = { pass: true, errors: [], warnings: [] }
  
  const tsConfigFiles = ['tsconfig.json', 'tsconfig.app.json']
  const viteConfigFiles = ['vite.renderer.config.ts', 'vitest.config.mjs']
  
  for (const file of tsConfigFiles) {
    if (checkFileExists(file)) {
      const content = readFile(file)
      if (!content.includes('@generated')) {
        result.errors.push(`@generated path alias missing in ${file}`)
        result.pass = false
      }
    }
  }
  
  for (const file of viteConfigFiles) {
    if (checkFileExists(file)) {
      const content = readFile(file)
      if (!content.includes('@generated')) {
        result.errors.push(`@generated path alias missing in ${file}`)
        result.pass = false
      }
    }
  }
  
  return result
}



function checkTrayMenu(): CheckResult {
  const result: CheckResult = { pass: true, errors: [], warnings: [] }
  
  const trayTsPath = 'src/main/tray.ts'
  if (!checkFileExists(trayTsPath)) {
    result.errors.push(`tray.ts not found at ${trayTsPath}`)
    result.pass = false
    return result
  }
  
  const content = readFile(trayTsPath)
  
  if (!content.includes('TRAY_MENU_CONFIG')) {
    result.errors.push('tray.ts does not use TRAY_MENU_CONFIG from generated entrypoints')
    result.pass = false
  }
  
  if (!content.includes('@generated/entrypoints')) {
    result.errors.push('tray.ts does not import from @generated/entrypoints')
    result.pass = false
  }
  
  for (const item of entrypoints.trayMenuItems) {
    if (item.shortcutKey) {
      const shortcutExists = entrypoints.shortcuts.some(s => s.key === item.shortcutKey)
      if (!shortcutExists) {
        result.errors.push(`Tray menu item '${item.id}': References shortcut key '${item.shortcutKey}' which is not defined in entrypoints`)
        result.pass = false
      }
    }
    
    if (item.windowMode) {
      const modeExists = entrypoints.windowModes.some(m => m.id === item.windowMode)
      if (!modeExists) {
        result.errors.push(`Tray menu item '${item.id}': References window mode '${item.windowMode}' which is not defined in entrypoints`)
        result.pass = false
      }
    }
  }
  
  const uniqueActions = Array.from(new Set(entrypoints.trayMenuItems.map(i => i.action)))
  for (const action of uniqueActions) {
    const actionPattern = new RegExp(`${action}\\s*:\\s*\\(\\)\\s*=>`)
    if (!actionPattern.test(content)) {
      result.errors.push(`Tray action '${action}': Handler not found in actionHandlers in tray.ts`)
      result.pass = false
    }
  }
  
  const uniqueWindowModes = Array.from(new Set(entrypoints.trayMenuItems.filter(i => i.windowMode).map(i => i.windowMode!)))
  for (const mode of uniqueWindowModes) {
    const casePattern = new RegExp(`case\\s+['"]${mode}['"]\\s*:`)
    if (!casePattern.test(content)) {
      result.errors.push(`Tray window mode '${mode}': Not handled in getActionHandler switch statement in tray.ts`)
      result.pass = false
    }
  }
  
  const exhaustiveCheckPattern = /exhaustiveCheck\s*:\s*never/
  if (!exhaustiveCheckPattern.test(content)) {
    result.errors.push('tray.ts: getActionHandler switch statement missing exhaustive never check')
    result.pass = false
  }
  
  return result
}

function checkIpcConstants(): CheckResult {
  const result: CheckResult = { pass: true, errors: [], warnings: [] }
  
  const ipcConstsPath = 'src/ipc_consts.ts'
  if (!checkFileExists(ipcConstsPath)) {
    result.errors.push(`ipc_consts.ts not found at ${ipcConstsPath}`)
    result.pass = false
    return result
  }
  
  const content = readFile(ipcConstsPath)
  
  if (!content.includes('./generated/ipc_consts')) {
    result.errors.push('ipc_consts.ts does not re-export from ./generated/ipc_consts')
    result.pass = false
  }
  
  const generatedIpcPath = 'src/generated/ipc_consts.ts'
  if (checkFileExists(generatedIpcPath)) {
    const generatedContent = readFile(generatedIpcPath)
    
    for (const ns of entrypoints.ipcNamespaces) {
      if (!generatedContent.includes(`export const ${ns.namespace}`)) {
        result.errors.push(`IPC namespace '${ns.namespace}' not found in generated ipc_consts.ts`)
        result.pass = false
      }
      
      for (const method of ns.methods) {
        if (!generatedContent.includes(`${method.constant}: '${method.value}'`)) {
          result.errors.push(`IPC method '${ns.namespace}.${method.constant}' not found in generated ipc_consts.ts`)
          result.pass = false
        }
      }
    }
    
    for (const signal of entrypoints.ipcSignals) {
      if (!generatedContent.includes(`'${signal.name}'`)) {
        result.errors.push(`IPC signal '${signal.name}' not found in generated ipc_consts.ts`)
        result.pass = false
      }
    }
  }
  
  return result
}

function checkShortcutsConfig(): CheckResult {
  const result: CheckResult = { pass: true, errors: [], warnings: [] }
  
  const configTsPath = 'src/types/config.ts'
  if (!checkFileExists(configTsPath)) {
    result.errors.push(`config.ts not found at ${configTsPath}`)
    result.pass = false
    return result
  }
  
  const configContent = readFile(configTsPath)
  
  if (!configContent.includes('Record<ShortcutKey, Shortcut>')) {
    result.errors.push('ShortcutsConfig type should be defined as Record<ShortcutKey, Shortcut>')
    result.pass = false
  }
  
  const settingsJsonPath = 'defaults/settings.json'
  if (checkFileExists(settingsJsonPath)) {
    const settingsContent = readFile(settingsJsonPath)
    let shortcutsJson: any = {}
    
    try {
      const parsed = JSON.parse(settingsContent)
      shortcutsJson = parsed.shortcuts || {}
    } catch {
      result.errors.push('Failed to parse defaults/settings.json')
      result.pass = false
      return result
    }
    
    for (const shortcut of entrypoints.shortcuts) {
      if (!shortcutsJson[shortcut.key]) {
        result.errors.push(`Shortcut '${shortcut.key}' not defined in defaults/settings.json`)
        result.pass = false
      }
    }
  }
  
  const generatedShortcutsPath = 'src/generated/shortcuts.ts'
  if (checkFileExists(generatedShortcutsPath)) {
    const generatedContent = readFile(generatedShortcutsPath)
    
    for (const shortcut of entrypoints.shortcuts) {
      if (!generatedContent.includes(`[SHORTCUT_KEYS.${shortcut.key.toUpperCase()}]`)) {
        result.errors.push(`Shortcut '${shortcut.key}' not found in generated shortcuts.ts`)
        result.pass = false
      }
    }
  }
  
  return result
}

function checkWindowModes(): CheckResult {
  const result: CheckResult = { pass: true, errors: [], warnings: [] }
  
  const mainVuePath = 'src/renderer/screens/Main.vue'
  if (!checkFileExists(mainVuePath)) {
    result.errors.push(`Main.vue not found at ${mainVuePath}`)
    result.pass = false
    return result
  }
  
  const content = readFile(mainVuePath)
  
  const componentImports: Record<string, string> = {}
  const importMatches = content.match(/import\s+(\w+)\s+from\s+['"][^'"]+\.vue['"]/g)
  if (importMatches) {
    for (const match of importMatches) {
      const nameMatch = match.match(/import\s+(\w+)\s+from/)
      if (nameMatch) {
        componentImports[nameMatch[1]] = nameMatch[1]
      }
    }
  }
  
  for (const mode of entrypoints.windowModes) {
    if (mode.id === 'none') continue
    if (mode.component) {
      if (!componentImports[mode.component]) {
        result.errors.push(`Window mode '${mode.id}': Component '${mode.component}' not imported in Main.vue`)
        result.pass = false
      }
      
      if (!content.includes(`mode === '${mode.id}'`) && !content.includes(`"${mode.id}"`)) {
        result.errors.push(`Window mode '${mode.id}': Not referenced in Main.vue template`)
        result.pass = false
      }
    }
  }
  
  return result
}

function checkSidebarFeatures(): CheckResult {
  const result: CheckResult = { pass: true, errors: [], warnings: [] }
  
  const sidebarFeaturesPath = 'src/renderer/components/SidebarFeatures.vue'
  if (!checkFileExists(sidebarFeaturesPath)) {
    result.errors.push(`SidebarFeatures.vue not found at ${sidebarFeaturesPath}`)
    result.pass = false
    return result
  }
  
  const content = readFile(sidebarFeaturesPath)
  
  if (!content.includes('SIDEBAR_FEATURES_CONFIG') && !content.includes('@generated/')) {
    result.errors.push('SidebarFeatures.vue does not use generated config')
    result.pass = false
  }
  
  for (const feature of entrypoints.sidebarFeatures) {
    if (feature.windowMode) {
      const modeExists = entrypoints.windowModes.some(m => m.id === feature.windowMode)
      if (!modeExists) {
        result.errors.push(`Sidebar feature '${feature.key}': References window mode '${feature.windowMode}' which is not defined in entrypoints`)
        result.pass = false
      }
    }
  }
  
  return result
}

function checkPackageJsonScripts(): CheckResult {
  const result: CheckResult = { pass: true, errors: [], warnings: [] }
  
  const packageJsonPath = 'package.json'
  if (!checkFileExists(packageJsonPath)) {
    result.errors.push(`package.json not found at ${packageJsonPath}`)
    result.pass = false
    return result
  }
  
  const content = readFile(packageJsonPath)
  
  if (!content.includes('"generate:entrypoints"')) {
    result.errors.push('Missing "generate:entrypoints" script in package.json')
    result.pass = false
  }
  
  if (!content.includes('"check:entrypoints"')) {
    result.errors.push('Missing "check:entrypoints" script in package.json')
    result.pass = false
  }
  
  if (!content.includes('npm run check:entrypoints &&')) {
    result.errors.push('"lint" script does not run check:entrypoints first')
    result.pass = false
  }
  
  return result
}

function checkQuickEntry(): CheckResult {
  const result: CheckResult = { pass: true, errors: [], warnings: [] }
  
  const quickEntryActions = entrypoints.trayMenuItems.filter(i => 
    i.action === 'openPrompt' || i.action === 'openCommand' || i.action === 'openDictation' || i.action === 'openReadAloud'
  )
  
  const mainTsPath = 'src/main.ts'
  if (checkFileExists(mainTsPath)) {
    const content = readFile(mainTsPath)
    
    for (const item of quickEntryActions) {
      if (item.action === 'openPrompt' && !content.includes('anywhere') && !content.includes('PromptAnywhere')) {
        result.warnings.push(`Quick entry action '${item.action}': Consider verifying initialization in main.ts`)
      }
      if (item.action === 'openCommand' && !content.includes('commander') && !content.includes('Commander')) {
        result.warnings.push(`Quick entry action '${item.action}': Consider verifying initialization in main.ts`)
      }
      if (item.action === 'openDictation' && !content.includes('dictation') && !content.includes('Dictation')) {
        result.warnings.push(`Quick entry action '${item.action}': Consider verifying initialization in main.ts`)
      }
      if (item.action === 'openReadAloud' && !content.includes('readaloud') && !content.includes('ReadAloud')) {
        result.warnings.push(`Quick entry action '${item.action}': Consider verifying initialization in main.ts`)
      }
    }
  }
  
  const shortcutsMainPath = 'src/main/shortcuts.ts'
  if (checkFileExists(shortcutsMainPath)) {
    const content = readFile(shortcutsMainPath)
    
    for (const shortcut of entrypoints.shortcuts) {
      const shortcutPattern = new RegExp(`['"]${shortcut.key}['"]`)
      if (!shortcutPattern.test(content)) {
        result.warnings.push(`Shortcut '${shortcut.key}': Consider verifying registration in src/main/shortcuts.ts`)
      }
    }
  }
  
  return result
}

function checkRouteTypes(): CheckResult {
  const result: CheckResult = { pass: true, errors: [], warnings: [] }
  
  const typesIndexPath = 'src/types/index.ts'
  if (!checkFileExists(typesIndexPath)) {
    result.errors.push(`types/index.ts not found at ${typesIndexPath}`)
    result.pass = false
    return result
  }
  
  const content = readFile(typesIndexPath)
  
  if (!content.includes('MainWindowMode')) {
    result.errors.push('MainWindowMode type not found in src/types/index.ts')
    result.pass = false
  }
  
  if (!content.includes('GeneratedWindowMode') && !content.includes('from.*generated')) {
    result.errors.push('MainWindowMode should be derived from generated entrypoints')
    result.pass = false
  }
  
  const typeExports = ['SettingsTabId', 'SidebarFeatureKey', 'TrayMenuItemId', 'ShortcutKey']
  for (const typeExport of typeExports) {
    if (!content.includes(typeExport)) {
      result.errors.push(`Type '${typeExport}' not exported from src/types/index.ts`)
      result.pass = false
    }
  }
  
  const openSettingsPath = 'src/types/index.ts'
  if (checkFileExists(openSettingsPath)) {
    const settingsContent = readFile(openSettingsPath)
    
    for (const tab of entrypoints.settingsTabs) {
      const tabPattern = new RegExp(`['"]${tab.id}['"]`)
      if (!tabPattern.test(settingsContent)) {
        result.warnings.push(`Settings tab '${tab.id}': Consider verifying in OpenSettingsPayload type`)
      }
    }
  }
  
  return result
}

function checkSettingsTabs(): CheckResult {
  const result: CheckResult = { pass: true, errors: [], warnings: [] }
  
  const settingsVuePath = 'src/renderer/screens/Settings.vue'
  if (!checkFileExists(settingsVuePath)) {
    result.errors.push(`Settings.vue not found at ${settingsVuePath}`)
    result.pass = false
    return result
  }
  
  const content = readFile(settingsVuePath)
  
  if (!content.includes('SETTINGS_TABS_CONFIG')) {
    result.errors.push('Settings.vue does not use SETTINGS_TABS_CONFIG from generated entrypoints')
    result.pass = false
  }
  
  if (!content.includes('@generated/entrypoints')) {
    result.errors.push('Settings.vue does not import from @generated/entrypoints')
    result.pass = false
  }
  
  const iconComponents: Record<string, string> = {}
  const iconMatch = content.match(/import\s*{\s*([^}]+)\s*}\s*from\s*['"]lucide-vue-next['"]/)
  if (iconMatch) {
    const icons = iconMatch[1].split(',').map(s => s.trim())
    for (const icon of icons) {
      iconComponents[icon] = icon
    }
  }
  
  for (const tab of entrypoints.settingsTabs) {
    if (!iconComponents[tab.icon]) {
      result.errors.push(`Settings tab '${tab.id}': Icon component '${tab.icon}' not imported in Settings.vue`)
      result.pass = false
    }
  }
  
  const componentImports: Record<string, string> = {}
  const componentMatch = content.match(/import\s+(\w+)\s+from\s+['"][^'"]*Settings[^'"]+\.vue['"]/g)
  if (componentMatch) {
    for (const match of componentMatch) {
      const nameMatch = match.match(/import\s+(\w+)\s+from/)
      if (nameMatch) {
        componentImports[nameMatch[1]] = nameMatch[1]
      }
    }
  }
  
  for (const tab of entrypoints.settingsTabs) {
    if (!componentImports[tab.component]) {
      result.errors.push(`Settings tab '${tab.id}': Component '${tab.component}' not imported in Settings.vue`)
      result.pass = false
    }
  }
  
  const tabComponents = content.match(/const tabComponents\s*=\s*\{[^}]+\}/s)
  if (tabComponents) {
    for (const tab of entrypoints.settingsTabs) {
      if (!tabComponents[0].includes(tab.component)) {
        result.errors.push(`Settings tab '${tab.id}': Component '${tab.component}' not registered in tabComponents map`)
        result.pass = false
      }
    }
  }
  
  const dynamicComponentPattern = /v-for.*tab.*in.*visibleTabs/
  if (!dynamicComponentPattern.test(content)) {
    result.errors.push('Settings.vue should use v-for with visibleTabs for dynamic tab rendering')
    result.pass = false
  }
  
  const refFunctionPattern = /setTabRef.*tab\.id/
  if (!refFunctionPattern.test(content)) {
    result.errors.push('Settings.vue should use ref function for tab refs in v-for')
    result.pass = false
  }
  
  return result
}

function checkGitignore(): CheckResult {
  const result: CheckResult = { pass: true, errors: [], warnings: [] }
  
  const gitignorePath = '.gitignore'
  if (!checkFileExists(gitignorePath)) {
    return result
  }
  
  const content = readFile(gitignorePath)
  if (!content.includes('src/generated/')) {
    result.warnings.push('src/generated/ not found in .gitignore - consider adding it')
  }
  
  return result
}

function runAllChecks(): boolean {
  console.log(chalk.bold('\n🔍 Running Entrypoint Consistency Checks\n'))
  
  const checks = [
    { name: 'Generated Files', fn: checkGeneratedFilesExist },
    { name: 'Path Aliases', fn: checkPathAliases },
    { name: 'Package.json Scripts', fn: checkPackageJsonScripts },
    { name: 'Route Types', fn: checkRouteTypes },
    { name: 'Window Modes', fn: checkWindowModes },
    { name: 'Settings Tabs', fn: checkSettingsTabs },
    { name: 'Sidebar Features', fn: checkSidebarFeatures },
    { name: 'Tray Menu', fn: checkTrayMenu },
    { name: 'Quick Entry', fn: checkQuickEntry },
    { name: 'Shortcuts Config', fn: checkShortcutsConfig },
    { name: 'IPC Constants', fn: checkIpcConstants },
    { name: '.gitignore', fn: checkGitignore },
  ]
  
  let allPassed = true
  
  for (const check of checks) {
    console.log(chalk.cyan(`Checking ${check.name}...`))
    const result = check.fn()
    
    if (result.pass) {
      console.log(chalk.green(`  ✅ ${check.name} passed`))
    } else {
      console.log(chalk.red(`  ❌ ${check.name} failed`))
      allPassed = false
    }
    
    for (const error of result.errors) {
      console.log(chalk.red(`     ERROR: ${error}`))
    }
    
    for (const warning of result.warnings) {
      console.log(chalk.yellow(`     WARNING: ${warning}`))
    }
    
    console.log('')
  }
  
  return allPassed
}

function main() {
  const allPassed = runAllChecks()
  
  if (allPassed) {
    console.log(chalk.green.bold('✅ All entrypoint checks passed!\n'))
    console.log(chalk.gray('To add a new entry point:'))
    console.log(chalk.gray('  1. Edit defaults/entrypoints.ts'))
    console.log(chalk.gray('  2. Run npm run generate:entrypoints'))
    console.log(chalk.gray('  3. Implement the required components'))
    console.log(chalk.gray('  4. Run npm run check:entrypoints to verify\n'))
    process.exit(0)
  } else {
    console.log(chalk.red.bold('❌ Some entrypoint checks failed. Please fix the issues above.\n'))
    console.log(chalk.gray('Remember to run `npm run generate:entrypoints` after modifying defaults/entrypoints.ts\n'))
    process.exit(1)
  }
}

main()
