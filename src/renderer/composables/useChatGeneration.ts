import Message from '@models/message'
import { GenerationResult } from '@services/generator'
import { GenerationLifecycle, GenerationLifecycleContext, GenerationLifecycleFactory, createGenerationLifecycle } from '@services/generation_lifecycle'
import { LlmChunk } from 'multi-llm-ts'
import { reactive, Ref, ref } from 'vue'

export type ChatGenerationStatus = 'idle' | 'generating' | 'canceling'

export interface ChatGenerationState {
  status: ChatGenerationStatus
  abortController: AbortController | null
  latestChunk: LlmChunk | null
  result: GenerationResult | null
  lifecycle: GenerationLifecycle | null
}

export interface ChatGenerationController {
  states: Record<string, ChatGenerationState>
  activeChatId: Ref<string | null>

  isGenerating: (chatId: string) => boolean
  isCanceling: (chatId: string) => boolean
  getStatus: (chatId: string) => ChatGenerationStatus
  getAbortController: (chatId: string) => AbortController | null
  getLatestChunk: (chatId: string) => LlmChunk | null
  getResult: (chatId: string) => GenerationResult | null

  setActiveChat: (chatId: string | null) => void
  registerChat: (chatId: string, context: GenerationLifecycleContext) => void
  startGeneration: (chatId: string) => AbortController
  updateChunk: (chatId: string, chunk: LlmChunk | null) => void
  beforeGeneration: (chatId: string) => void
  completeGeneration: (chatId: string, result: GenerationResult) => void
  stopGeneration: (chatId: string) => void
  cleanupGeneration: (chatId: string) => void
  retryGeneration: (chatId: string, message: Message) => void
  resendAfterEditGeneration: (chatId: string, message: Message) => void
  cleanupAll: () => void

  getGeneratingChatIds: (excludeActive?: boolean) => string[]
}

const createEmptyState = (): ChatGenerationState => ({
  status: 'idle',
  abortController: null,
  latestChunk: null,
  result: null,
  lifecycle: null,
})

const states = reactive<Record<string, ChatGenerationState>>({})
const activeChatId = ref<string | null>(null)

const ensureState = (chatId: string): ChatGenerationState => {
  if (!states[chatId]) {
    states[chatId] = createEmptyState()
  }
  return states[chatId]
}

export function useChatGeneration(lifecycleFactory: GenerationLifecycleFactory = createGenerationLifecycle): ChatGenerationController {

  const isGenerating = (chatId: string): boolean => {
    return states[chatId]?.status === 'generating'
  }

  const isCanceling = (chatId: string): boolean => {
    return states[chatId]?.status === 'canceling'
  }

  const getStatus = (chatId: string): ChatGenerationStatus => {
    return states[chatId]?.status || 'idle'
  }

  const getAbortController = (chatId: string): AbortController | null => {
    return states[chatId]?.abortController || null
  }

  const getLatestChunk = (chatId: string): LlmChunk | null => {
    return states[chatId]?.latestChunk || null
  }

  const getResult = (chatId: string): GenerationResult | null => {
    return states[chatId]?.result || null
  }

  const setActiveChat = (chatId: string | null): void => {
    activeChatId.value = chatId
  }

  const registerChat = (chatId: string, context: GenerationLifecycleContext): void => {
    const state = ensureState(chatId)
    state.lifecycle = lifecycleFactory(context)
  }

  const startGeneration = (chatId: string): AbortController => {
    const state = ensureState(chatId)
    state.status = 'generating'
    state.abortController = new AbortController()
    state.latestChunk = null
    state.result = null
    return state.abortController
  }

  const updateChunk = (chatId: string, chunk: LlmChunk | null): void => {
    const state = ensureState(chatId)
    state.latestChunk = chunk
  }

  const beforeGeneration = (chatId: string): void => {
    const state = ensureState(chatId)
    state.lifecycle?.onBeforeGeneration()
  }

  const completeGeneration = (chatId: string, result: GenerationResult): void => {
    const state = ensureState(chatId)
    state.status = 'idle'
    state.abortController = null
    state.result = result

    state.lifecycle?.onComplete(result)

    if (!state.lifecycle?.shouldKeepSession()) {
      delete states[chatId]
    }
  }

  const stopGeneration = (chatId: string): void => {
    const state = ensureState(chatId)
    if (state.status === 'generating') {
      state.status = 'canceling'
    }
    if (state.abortController) {
      state.abortController.abort()
    }
  }

  const cleanupGeneration = (chatId: string): void => {
    const state = states[chatId]
    if (state) {
      state.lifecycle?.onCleanup()
      state.abortController?.abort()
      state.abortController = null
      state.latestChunk = null
      state.status = 'idle'
    }
    delete states[chatId]
  }

  const retryGeneration = (chatId: string, message: Message): void => {
    const state = ensureState(chatId)
    state.lifecycle?.onRetry(message)
    cleanupGeneration(chatId)
  }

  const resendAfterEditGeneration = (chatId: string, message: Message): void => {
    const state = ensureState(chatId)
    state.lifecycle?.onResendAfterEdit(message)
    cleanupGeneration(chatId)
  }

  const cleanupAll = (): void => {
    for (const chatId of Object.keys(states)) {
      cleanupGeneration(chatId)
    }
  }

  const getGeneratingChatIds = (excludeActive = true): string[] => {
    const ids: string[] = []
    for (const chatId in states) {
      if (states[chatId].status === 'generating') {
        if (!excludeActive || chatId !== activeChatId.value) {
          ids.push(chatId)
        }
      }
    }
    return ids
  }

  return {
    states,
    activeChatId,

    isGenerating,
    isCanceling,
    getStatus,
    getAbortController,
    getLatestChunk,
    getResult,

    setActiveChat,
    registerChat,
    startGeneration,
    updateChunk,
    beforeGeneration,
    completeGeneration,
    stopGeneration,
    cleanupGeneration,
    retryGeneration,
    resendAfterEditGeneration,
    cleanupAll,

    getGeneratingChatIds,
  }
}
