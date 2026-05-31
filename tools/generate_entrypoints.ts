#!/usr/bin/env tsx

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { entrypoints } from '../defaults/entrypoints'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

function generateTypesFile() {
  const lines: string[] = []
  
  lines.push('// AUTO-GENERATED FILE - DO NOT EDIT DIRECTLY')
  lines.push('// Run `npm run generate:entrypoints` to regenerate')
  lines.push('')
  
  // First pass: collect literal types
  const modeLiterals = entrypoints.windowModes.map(m => `'${m.id}'`).join(' | ')
  const tabLiterals = entrypoints.settingsTabs.map(t => `'${t.id}'`).join(' | ')
  const featureLiterals = entrypoints.sidebarFeatures.map(f => `'${f.key}'`).join(' | ')
  const trayItemLiterals = entrypoints.trayMenuItems.map(i => `'${i.id}'`).join(' | ')
  const shortcutLiterals = entrypoints.shortcuts.map(s => `'${s.key}'`).join(' | ')
  const actionLiterals = Array.from(new Set(entrypoints.trayMenuItems.map(i => `'${i.action}'`))).join(' | ')
  
  lines.push('// Configuration Types')
  lines.push('export type WindowModeConfig = {')
  lines.push(`  id: ${modeLiterals}`)
  lines.push('  label: string')
  lines.push('  i18nKey: string')
  lines.push('  featureFlag?: string')
  lines.push('  component?: string')
  lines.push('  route?: string')
  lines.push('}')
  lines.push('')
  lines.push('export type SettingsTabConfig = {')
  lines.push(`  id: ${tabLiterals}`)
  lines.push('  labelI18nKey: string')
  lines.push('  icon: string')
  lines.push('  featureFlag?: string')
  lines.push('  component: string')
  lines.push('}')
  lines.push('')
  lines.push('export type SidebarFeatureConfig = {')
  lines.push(`  key: ${featureLiterals}`)
  lines.push('  labelI18nKey: string')
  lines.push('  featureFlag?: string')
  lines.push('  windowMode?: string')
  lines.push('}')
  lines.push('')
  lines.push('export type TrayMenuItemConfig = {')
  lines.push(`  id: ${trayItemLiterals}`)
  lines.push('  labelI18nKey: string')
  lines.push(`  shortcutKey?: ${shortcutLiterals}`)
  lines.push(`  action: ${actionLiterals}`)
  lines.push(`  windowMode?: ${modeLiterals}`)
  lines.push('  separatorAfter?: boolean')
  lines.push('  separatorBefore?: boolean')
  lines.push("  condition?: 'updateAvailable'")
  lines.push('}')
  lines.push('')
  lines.push('// Window Modes')
  lines.push(`export type WindowMode = ${modeLiterals} | \`webapp-\${string}\``)
  lines.push('')
  lines.push('export const WINDOW_MODES = {')
  for (const mode of entrypoints.windowModes) {
    lines.push(`  ${mode.id.toUpperCase().replace(/-/g, '_')}: '${mode.id}',`)
  }
  lines.push('} as const')
  lines.push('')
  lines.push('export const WINDOW_MODES_CONFIG = {')
  for (const mode of entrypoints.windowModes) {
    lines.push(`  [WINDOW_MODES.${mode.id.toUpperCase().replace(/-/g, '_')}]: {`)
    lines.push(`    id: '${mode.id}',`)
    lines.push(`    label: '${mode.label}',`)
    lines.push(`    i18nKey: '${mode.i18nKey}',`)
    if (mode.featureFlag) lines.push(`    featureFlag: '${mode.featureFlag}',`)
    if (mode.component) lines.push(`    component: '${mode.component}',`)
    if (mode.route) lines.push(`    route: '${mode.route}',`)
    lines.push('  },')
  }
  lines.push('} as const')
  lines.push('')
  
  lines.push('// Settings Tabs')
  lines.push(`export type SettingsTabId = ${tabLiterals}`)
  lines.push('')
  lines.push('export const SETTINGS_TABS = {')
  for (const tab of entrypoints.settingsTabs) {
    lines.push(`  ${tab.id.toUpperCase()}: '${tab.id}',`)
  }
  lines.push('} as const')
  lines.push('')
  lines.push('export const SETTINGS_TABS_CONFIG: ReadonlyArray<SettingsTabConfig> = [')
  for (const tab of entrypoints.settingsTabs) {
    lines.push('  {')
    lines.push(`    id: SETTINGS_TABS.${tab.id.toUpperCase()},`)
    lines.push(`    labelI18nKey: '${tab.labelI18nKey}',`)
    lines.push(`    icon: '${tab.icon}',`)
    if (tab.featureFlag) lines.push(`    featureFlag: '${tab.featureFlag}',`)
    lines.push(`    component: '${tab.component}',`)
    lines.push('  },')
  }
  lines.push('] as const')
  lines.push('')
  
  lines.push('// Sidebar Features')
  lines.push(`export type SidebarFeatureKey = ${featureLiterals}`)
  lines.push('')
  lines.push('export const SIDEBAR_FEATURES = {')
  for (const feature of entrypoints.sidebarFeatures) {
    lines.push(`  ${feature.key.toUpperCase()}: '${feature.key}',`)
  }
  lines.push('} as const')
  lines.push('')
  lines.push('export const SIDEBAR_FEATURES_CONFIG: ReadonlyArray<SidebarFeatureConfig> = [')
  for (const feature of entrypoints.sidebarFeatures) {
    lines.push('  {')
    lines.push(`    key: SIDEBAR_FEATURES.${feature.key.toUpperCase()},`)
    lines.push(`    labelI18nKey: '${feature.labelI18nKey}',`)
    if (feature.featureFlag) lines.push(`    featureFlag: '${feature.featureFlag}',`)
    if (feature.windowMode) lines.push(`    windowMode: '${feature.windowMode}',`)
    lines.push('  },')
  }
  lines.push('] as const')
  lines.push('')
  
  lines.push('// Tray Menu Items')
  lines.push(`export type TrayMenuItemId = ${trayItemLiterals}`)
  lines.push('')
  lines.push('export const TRAY_MENU_ITEMS = {')
  for (const item of entrypoints.trayMenuItems) {
    const constName = item.id.replace(/([A-Z])/g, '_$1').toUpperCase()
    lines.push(`  ${constName}: '${item.id}',`)
  }
  lines.push('} as const')
  lines.push('')
  lines.push(`export type TrayMenuAction = ${actionLiterals}`)
  lines.push('')
  lines.push('export const TRAY_MENU_CONFIG: ReadonlyArray<TrayMenuItemConfig> = [')
  for (const item of entrypoints.trayMenuItems) {
    const constName = item.id.replace(/([A-Z])/g, '_$1').toUpperCase()
    lines.push('  {')
    lines.push(`    id: TRAY_MENU_ITEMS.${constName},`)
    lines.push(`    labelI18nKey: '${item.labelI18nKey}',`)
    if (item.shortcutKey) lines.push(`    shortcutKey: '${item.shortcutKey}',`)
    lines.push(`    action: '${item.action}',`)
    if (item.windowMode) lines.push(`    windowMode: '${item.windowMode}',`)
    if (item.separatorBefore) lines.push(`    separatorBefore: true,`)
    if (item.separatorAfter) lines.push(`    separatorAfter: true,`)
    if (item.condition) lines.push(`    condition: '${item.condition}',`)
    lines.push('  },')
  }
  lines.push('] as const')
  lines.push('')
  
  lines.push('// Shortcuts')
  lines.push(`export type ShortcutKey = ${shortcutLiterals}`)
  lines.push('')
  lines.push('export const SHORTCUT_KEYS = {')
  for (const shortcut of entrypoints.shortcuts) {
    lines.push(`  ${shortcut.key.toUpperCase()}: '${shortcut.key}',`)
  }
  lines.push('} as const')
  lines.push('')
  lines.push('export const SHORTCUTS_CONFIG = {')
  for (const shortcut of entrypoints.shortcuts) {
    lines.push(`  [SHORTCUT_KEYS.${shortcut.key.toUpperCase()}]: {`)
    lines.push(`    key: '${shortcut.key}',`)
    lines.push(`    labelI18nKey: '${shortcut.labelI18nKey}',`)
    lines.push(`    defaultElectron: {`)
    if (shortcut.defaultElectron.alt) lines.push(`      alt: true,`)
    if (shortcut.defaultElectron.ctrl) lines.push(`      ctrl: true,`)
    if (shortcut.defaultElectron.shift) lines.push(`      shift: true,`)
    if (shortcut.defaultElectron.meta) lines.push(`      meta: true,`)
    lines.push(`      key: '${shortcut.defaultElectron.key}',`)
    lines.push(`    },`)
    lines.push(`  },`)
  }
  lines.push('} as const')
  lines.push('')
  
  lines.push('// IPC Signals')
  lines.push(`export type IpcSignal = ${entrypoints.ipcSignals.map(s => `'${s.name}'`).join(' | ')}`)
  lines.push('')
  lines.push('export const IPC_SIGNALS = {')
  for (const signal of entrypoints.ipcSignals) {
    const constName = signal.name.replace(/-/g, '_').toUpperCase()
    lines.push(`  ${constName}: '${signal.name}',`)
  }
  lines.push('} as const')
  lines.push('')
  
  lines.push('// Full entrypoints config (for runtime use)')
  lines.push(`export const ENTRYPOINTS = ${JSON.stringify(entrypoints, null, 2)} as const`)
  lines.push('')
  
  const outputPath = path.join(ROOT, 'src/generated/entrypoints.ts')
  fs.mkdirSync(path.dirname(outputPath), { recursive: true })
  fs.writeFileSync(outputPath, lines.join('\n'))
  console.log(`Generated: ${outputPath}`)
}

function generateIpcConstants() {
  const lines: string[] = []
  
  lines.push('// AUTO-GENERATED FILE - DO NOT EDIT DIRECTLY')
  lines.push('// Source: defaults/entrypoints.ts - ipcNamespaces and ipcSignals')
  lines.push('// Run `npm run generate:entrypoints` to regenerate')
  lines.push('')
  lines.push('// IPC Constants organized into logical namespaces for better organization and maintainability')
  lines.push('')
  
  for (const ns of entrypoints.ipcNamespaces) {
    lines.push(`// ${ns.description}`)
    lines.push(`export const ${ns.namespace} = {`)
    for (const method of ns.methods) {
      if (method.description) {
        lines.push(`  // ${method.description}`)
      }
      lines.push(`  ${method.constant}: '${method.value}',`)
    }
    lines.push('} as const;')
    lines.push('')
  }
  
  lines.push('/**')
  lines.push(' * IPC signals for main→renderer communication (push events).')
  lines.push(' * These are sent via webContents.send() and received via onIpcEvent().')
  lines.push(' *')
  lines.push(' * For renderer→main communication (request/response), use the namespaced')
  lines.push(' * constants above (APP, FILE, CONFIG, etc.) with ipcRenderer.invoke().')
  lines.push(' */')
  lines.push('export type IpcSignal =')
  for (const signal of entrypoints.ipcSignals) {
    lines.push(`  | '${signal.name}'${' '.repeat(Math.max(0, 30 - signal.name.length))}// ${signal.description}`)
  }
  lines.push('')
  
  const outputPath = path.join(ROOT, 'src/generated/ipc_consts.ts')
  fs.mkdirSync(path.dirname(outputPath), { recursive: true })
  fs.writeFileSync(outputPath, lines.join('\n'))
  console.log(`Generated: ${outputPath}`)
}

function generateShortcutsConfig() {
  const lines: string[] = []
  
  lines.push('// AUTO-GENERATED FILE - DO NOT EDIT DIRECTLY')
  lines.push('// Run `npm run generate:entrypoints` to regenerate')
  lines.push('')
  lines.push('import { ElectronShortcut } from \'types/index\'')
  lines.push('import { SHORTCUT_KEYS } from \'./entrypoints\'')
  lines.push('')
  lines.push('export const DEFAULT_SHORTCUTS: Record<string, ElectronShortcut> = {')
  for (const shortcut of entrypoints.shortcuts) {
    lines.push(`  [SHORTCUT_KEYS.${shortcut.key.toUpperCase()}]: {`)
    lines.push(`    type: 'electron',`)
    if (shortcut.defaultElectron.alt) lines.push(`    alt: true,`)
    if (shortcut.defaultElectron.ctrl) lines.push(`    ctrl: true,`)
    if (shortcut.defaultElectron.shift) lines.push(`    shift: true,`)
    if (shortcut.defaultElectron.meta) lines.push(`    meta: true,`)
    lines.push(`    key: '${shortcut.defaultElectron.key}',`)
    lines.push(`  },`)
  }
  lines.push('}')
  lines.push('')
  
  const outputPath = path.join(ROOT, 'src/generated/shortcuts.ts')
  fs.mkdirSync(path.dirname(outputPath), { recursive: true })
  fs.writeFileSync(outputPath, lines.join('\n'))
  console.log(`Generated: ${outputPath}`)
}

function main() {
  console.log('Generating entrypoint files...')
  generateTypesFile()
  generateIpcConstants()
  generateShortcutsConfig()
  console.log('Done!')
}

main()
