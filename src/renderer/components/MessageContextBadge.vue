<template>
  <div class="message-context-badge" v-if="hasContext" @click.stop="onClick" ref="badgeRef">
    <div class="badge-content" :class="{ 'has-disabled': hasDisabledItems }">
      <InfoIcon class="icon" />
      <span class="count">{{ effectiveCount }}</span>
      <AlertTriangleIcon v-if="hasDisabledItems" class="warn-icon" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { InfoIcon, AlertTriangleIcon } from 'lucide-vue-next'
import type { ContextSnapshot } from 'types/context_panel'

const props = defineProps({
  snapshot: {
    type: Object as () => ContextSnapshot | undefined,
    required: false,
    default: undefined
  }
})

const emit = defineEmits(['view-snapshot'])

const badgeRef = ref<HTMLElement | null>(null)

const hasContext = computed(() => {
  return !!props.snapshot
})

const hasDisabledItems = computed(() => {
  const s = props.snapshot
  if (!s) return false
  return (
    s.model?.disabled ||
    s.tools?.toolList?.some(t => t.disabled) ||
    s.docrepos?.some(d => d.disabled) ||
    s.agent?.disabled ||
    s.instructions?.disabled ||
    s.workspace?.disabled
  )
})

const effectiveCount = computed(() => {
  const s = props.snapshot
  if (!s) return 0
  let count = 0
  if (s.model && !s.model.disabled) count++
  if (s.tools?.toolList?.some(t => !t.disabled)) count++
  if (s.docrepos?.some(d => !d.disabled)) count++
  if (s.agent && !s.agent.disabled) count++
  if (s.instructions && !s.instructions.disabled) count++
  if (s.workspace && !s.workspace.disabled) count++
  return count
})

const onClick = () => {
  emit('view-snapshot', props.snapshot)
}
</script>

<style scoped>
.message-context-badge {
  display: inline-flex;
  align-items: center;
  cursor: pointer;
}

.badge-content {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  background: var(--color-surface-base);
  border-radius: 12px;
  border: 1px solid var(--color-border);
  font-size: 12px;
  color: var(--color-text-muted);
  transition: all 0.2s ease;
}

.badge-content:hover {
  background: var(--color-surface-high);
  color: var(--color-text);
}

.badge-content.has-disabled {
  border-color: var(--color-warning);
}

.badge-content .icon {
  width: 14px;
  height: 14px;
}

.badge-content .count {
  font-weight: 500;
}

.badge-content .warn-icon {
  width: 12px;
  height: 12px;
  color: var(--color-warning);
}
</style>
