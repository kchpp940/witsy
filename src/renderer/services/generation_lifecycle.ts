import type Chat from '@models/chat'
import type Message from '@models/message'
import { store } from '@services/store'
import { GenerationResult } from '@services/generator'
import type { Ref } from 'vue'

export interface GenerationLifecycleContext {
  chat: Chat
  chatId: string
  activeSessionId: Ref<string | null>
  sessions: Ref<Record<string, any>>
  clearDeepResearch: () => void
}

export interface GenerationLifecycle {
  onBeforeGeneration(): void
  onComplete(result: GenerationResult): void
  onCleanup(): void
  onRetry(message: Message): void
  onResendAfterEdit(message: Message): void
  shouldKeepSession(): boolean
}

export type GenerationLifecycleFactory = (context: GenerationLifecycleContext) => GenerationLifecycle

export function createGenerationLifecycle(context: GenerationLifecycleContext): GenerationLifecycle {
  const { chat, chatId, activeSessionId, sessions, clearDeepResearch } = context

  return {
    onBeforeGeneration: () => {
      if (!chat.temporary && !store.history.chats.find((c) => c.uuid === chat.uuid)) {
        chat.initTitle()
        store.addChat(chat)
      }
    },

    onComplete: (result: GenerationResult) => {
      if (result === 'success' && chatId === activeSessionId.value) {
        clearDeepResearch()
      }
      store.saveHistory()
    },

    onCleanup: () => {
      store.saveHistory()
    },

    onRetry: (message: Message) => {
      const index = chat.messages.findIndex((m) => m.uuid === message.uuid)
      if (index > 0) {
        chat.messages.splice(index - 1)
      }
    },

    onResendAfterEdit: (message: Message) => {
      const index = chat.messages.findIndex((m) => m.uuid === message.uuid)
      if (index >= 0) {
        chat.messages.splice(index)
      }
    },

    shouldKeepSession: () => {
      if (chatId !== activeSessionId.value) {
        delete sessions.value[chatId]
        return false
      }
      return true
    },
  }
}
