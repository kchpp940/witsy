
import {
  QuickEntryAction,
  QuickEntryNormalizedParams,
  QuickEntryParams,
  QuickEntryParseResult,
  QuickEntryTarget,
  anyDict
} from './index'

export const VALID_TARGETS: QuickEntryTarget[] = [
  'chat', 'scratchpad', 'studio', 'booth', 'voice-mode', 'agents',
  'docrepos', 'mcp', 'settings', 'forge'
]

export const ALIAS_MAP: Record<string, QuickEntryTarget> = {
  'realtime': 'voice-mode',
  'audioBooth': 'booth',
}

export const TARGET_TO_WINDOW_MODE: Record<QuickEntryTarget, string | null> = {
  'chat': 'chat',
  'scratchpad': 'scratchpad',
  'studio': 'studio',
  'booth': 'booth',
  'voice-mode': 'voice-mode',
  'agents': 'agents',
  'docrepos': 'docrepos',
  'mcp': 'mcp',
  'settings': 'settings',
  'forge': 'agents',
}

export const ACTION_ALIAS_MAP: Record<string, QuickEntryAction> = {
  'open-chat': 'new-chat',
}

export const isValidTarget = (target: string): target is QuickEntryTarget => {
  if (target.startsWith('webapp-')) return true
  if (ALIAS_MAP[target]) return true
  return VALID_TARGETS.includes(target as QuickEntryTarget)
}

const resolveTargetAlias = (target: string): QuickEntryTarget => {
  return ALIAS_MAP[target] || target as QuickEntryTarget
}

const resolveActionAlias = (action: string): QuickEntryAction | undefined => {
  return ACTION_ALIAS_MAP[action] || action as QuickEntryAction
}

export type FeatureKey = string

export type FeatureConfig = {
  key: FeatureKey
  target: QuickEntryTarget
  label: string
}

export const FEATURE_CONFIGS: FeatureConfig[] = [
  { key: 'studio', target: 'studio', label: 'designStudio.title' },
  { key: 'scratchpad', target: 'scratchpad', label: 'scratchpad.title' },
  { key: 'dictation', target: 'booth', label: 'transcribe.title' },
  { key: 'voiceMode', target: 'voice-mode', label: 'realtimeChat.title' },
  { key: 'computerUse', target: 'agents', label: 'computerUse.title' },
]

export const FEATURE_KEY_TO_TARGET: Record<FeatureKey, QuickEntryTarget> = {}
for (const fc of FEATURE_CONFIGS) {
  FEATURE_KEY_TO_TARGET[fc.key] = fc.target
}

export const TARGET_TO_FEATURE_KEY: Record<string, FeatureKey> = {}
for (const fc of FEATURE_CONFIGS) {
  TARGET_TO_FEATURE_KEY[fc.target] = fc.key
}

export const isFeatureKey = (key: string): key is FeatureKey => {
  return key in FEATURE_KEY_TO_TARGET
}

export const resolveFeatureKeyToTarget = (key: FeatureKey): QuickEntryTarget => {
  return FEATURE_KEY_TO_TARGET[key] || key as QuickEntryTarget
}

export const normalizeHiddenFeatures = (features: string[]): string[] => {
  return features
    .map(f => {
      if (isFeatureKey(f)) return f
      if (TARGET_TO_FEATURE_KEY[f]) return TARGET_TO_FEATURE_KEY[f]
      return null
    })
    .filter((f): f is string => f !== null)
}

export const validateQuickEntryConfig = (config: { hiddenFeatures?: string[] }): { valid: boolean; errors: string[] } => {
  const errors: string[] = []

  if (config.hiddenFeatures) {
    for (const key of config.hiddenFeatures) {
      if (!isFeatureKey(key) && !isValidTarget(key)) {
        errors.push(`Invalid feature key or target: ${key}`)
      }
    }
  }

  return { valid: errors.length === 0, errors }
}

export const parseQuickEntry = (raw: anyDict): QuickEntryParseResult => {
  try {
    if (!raw || typeof raw !== 'object') {
      return { success: false, error: 'Invalid params: must be an object' }
    }

    let target: QuickEntryTarget | undefined

    if (raw.target && isValidTarget(raw.target)) {
      target = resolveTargetAlias(raw.target)
    } else if (raw.view && isValidTarget(raw.view)) {
      target = resolveTargetAlias(raw.view)
    } else {
      return { success: false, error: 'Invalid or missing target/view' }
    }

    const rawParams = raw.params || {}
    const extraParams: anyDict = {}

    const knownFields = ['target', 'view', 'workspaceId', 'action', 'params']
    for (const [key, value] of Object.entries(raw)) {
      if (!knownFields.includes(key) && value !== undefined) {
        extraParams[key] = value
      }
    }

    const params: QuickEntryNormalizedParams = {
      target,
      workspaceId: raw.workspaceId || undefined,
      action: raw.action ? resolveActionAlias(raw.action) : undefined,
      params: { ...rawParams, ...extraParams },
      normalized: true
    }

    return { success: true, params }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown parsing error'
    }
  }
}

export const normalizeQuickEntry = (params: QuickEntryParams): QuickEntryNormalizedParams => {
  return {
    target: resolveTargetAlias(params.target),
    workspaceId: params.workspaceId,
    action: params.action ? resolveActionAlias(params.action) : undefined,
    params: params.params || {},
    normalized: true
  }
}

export const getTargetWindowMode = (target: QuickEntryTarget): string | null => {
  return TARGET_TO_WINDOW_MODE[target] || (target.startsWith('webapp-') ? target : null)
}

export const createQuickEntry = (
  target: QuickEntryTarget,
  options?: {
    workspaceId?: string
    action?: QuickEntryAction
    params?: anyDict
  }
): QuickEntryParams => {
  return {
    target,
    workspaceId: options?.workspaceId,
    action: options?.action,
    params: options?.params || {}
  }
}

export const buildViewParamsFromQuickEntry = (params: QuickEntryParams): anyDict => {
  const normalized = 'normalized' in params && (params as any).normalized
    ? params as QuickEntryNormalizedParams
    : normalizeQuickEntry(params)

  const viewParams: anyDict = {}

  const windowMode = getTargetWindowMode(normalized.target)
  if (windowMode) {
    viewParams.view = windowMode
  }

  if (normalized.action) {
    viewParams.action = normalized.action
  }

  if (normalized.params) {
    Object.assign(viewParams, normalized.params)
  }

  return viewParams
}
