
import { onBeforeUnmount, onMounted } from 'vue'
import { workspaceSwitcher } from '@services/workspace'
import type { WorkspaceSwitchContext } from '@services/workspace'

export interface WorkspaceSwitchHandlers {
  onSwitchStart?: (context: WorkspaceSwitchContext) => void
  onSwitchComplete?: (context: WorkspaceSwitchContext) => void
  onSwitchError?: (context: WorkspaceSwitchContext) => void
  onPhaseChange?: (context: WorkspaceSwitchContext) => void
}

export default function useWorkspaceSwitch(
  componentId: string,
  handlers: WorkspaceSwitchHandlers
) {
  const listenerId = `component-${componentId}-${Date.now()}`

  const handlePhaseChange = (context: WorkspaceSwitchContext) => {
    handlers.onPhaseChange?.(context)

    if (context.phase === 'preflight') {
      handlers.onSwitchStart?.(context)
    } else if (context.phase === 'complete') {
      if (context.errors.length === 0) {
        handlers.onSwitchComplete?.(context)
      } else {
        handlers.onSwitchError?.(context)
      }
    }
  }

  onMounted(() => {
    workspaceSwitcher.onPhaseChange(listenerId, handlePhaseChange)
  })

  onBeforeUnmount(() => {
    workspaceSwitcher.offPhaseChange(listenerId)
  })

  return {
    switchStatus: workspaceSwitcher.status,
    switchWorkspace: workspaceSwitcher.switchWorkspace.bind(workspaceSwitcher)
  }
}
