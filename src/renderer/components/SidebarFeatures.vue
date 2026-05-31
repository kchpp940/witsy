<template>
  <div class="sidebar-features">
    <div class="form form-vertical form-large features-grid">
      <div
        v-for="feature in features"
        :key="feature.key"
        class="form-field horizontal"
      >
        <input
          type="checkbox"
          :id="`feature-${feature.key}`"
          :checked="!hiddenFeatures.includes(feature.key)"
          @change="onToggleFeature(feature.key)"
        />
        <label :for="`feature-${feature.key}`">{{ t(feature.label) }}</label>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">

import { computed } from 'vue'
import { t } from '@services/i18n'
import { store } from '@services/store'
import { FEATURE_CONFIGS, validateQuickEntryConfig, normalizeHiddenFeatures } from 'types/quick_entry'

const features = FEATURE_CONFIGS.filter(f => store.isFeatureEnabled(f.key))

const hiddenFeatures = computed(() => {
  return normalizeHiddenFeatures(store.workspace?.hiddenFeatures || [])
})

const emit = defineEmits(['save'])

const onToggleFeature = (featureKey: string) => {
  if (!store.workspace) return

  const normalized = normalizeHiddenFeatures(store.workspace.hiddenFeatures || [])
  const index = normalized.indexOf(featureKey)

  if (index === -1) {
    normalized.push(featureKey)
  } else {
    normalized.splice(index, 1)
  }

  const validation = validateQuickEntryConfig({ hiddenFeatures: normalized })
  if (!validation.valid) {
    console.warn('[SidebarFeatures] Validation failed:', validation.errors)
    return
  }

  store.workspace.hiddenFeatures = normalized
  emit('save')
}

</script>

<style scoped>

.sidebar-features {
  margin-bottom: 3rem;
}

.features-grid {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 0.5rem 2rem;

  label {
    font-size: 15px;
  }
}

</style>