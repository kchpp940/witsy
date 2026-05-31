<template>
  <div class="settings split-pane tabs" ref="tabs">
    <div class="sp-sidebar">
      <header>
        <div class="title">{{ t('common.settings') }}</div>
      </header>
      <main>
        <ul>
          <SettingsTab
            v-for="tab in visibleTabs"
            :key="tab.id"
            :class="tab.id"
            :title="t(tab.labelI18nKey)"
            @change="loadTab(tab.id)"
            :checked="initialTab === tab.id"
          >
            <component :is="getIconComponent(tab.icon)" class="icon" />
          </SettingsTab>
        </ul>
      </main>
    </div>
    <div class="sp-main">
      <component
        v-for="tab in visibleTabs"
        :key="tab.id"
        :is="getTabComponent(tab.component)"
        :ref="(el: any) => setTabRef(tab.id, el)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">

import useIpcListener from '@composables/ipc_listener'
import { installTabs, showActiveTab } from '@renderer/utils/tabs'
import { t } from '@services/i18n'
import { store } from '@services/store'
import { SETTINGS_TABS_CONFIG } from '@generated/entrypoints'
import {
  AppWindowIcon,
  AppWindowMacIcon,
  BadgePlusIcon,
  BlocksIcon,
  BoxIcon,
  BrainIcon,
  CommandIcon,
  MicIcon,
  PanelsTopLeftIcon,
  StarIcon,
  TelescopeIcon,
  WandIcon,
  ZapIcon,
} from 'lucide-vue-next'
import { OpenSettingsPayload, SettingsTabId } from 'types/index'
import { computed, getCurrentInstance, nextTick, onMounted, PropType, ref, watch } from 'vue'
import SettingsAdvanced from '../settings/SettingsAdvanced.vue'
import SettingsChat from '../settings/SettingsChat.vue'
import SettingsCommands from '../settings/SettingsCommands.vue'
import SettingsDeepResearch from '../settings/SettingsDeepResearch.vue'
import SettingsExperts from '../settings/SettingsExperts.vue'
import SettingsFavorites from '../settings/SettingsFavorites.vue'
import SettingsGeneral from '../settings/SettingsGeneral.vue'
import SettingsLLM from '../settings/SettingsLLM.vue'
import SettingsModels from '../settings/SettingsModels.vue'
import SettingsPlugins from '../settings/SettingsPlugins.vue'
import SettingsSkills from '../settings/SettingsSkills.vue'
import SettingsShortcuts from '../settings/SettingsShortcuts.vue'
import SettingsSidebar from '../settings/SettingsSidebar.vue'
import SettingsTab from '../settings/SettingsTab.vue'
import SettingsVoice from '../settings/SettingsVoice.vue'

const { onIpcEvent } = useIpcListener()

const props = defineProps({
  visible: {
    type: Boolean,
    default: false,
  },
  extra: {
    type: Object as PropType<OpenSettingsPayload>,
    default: () => ({
      initialTab: 'general' as SettingsTabId,
    }),
  },
})

const tabs = ref<HTMLElement>(null)
const initialTab = ref<SettingsTabId>('general')
const activeTab = ref<any>(null)
const tabRefs = ref<Record<string, any>>({})

const iconComponents: Record<string, any> = {
  AppWindowMacIcon,
  PanelsTopLeftIcon,
  BoxIcon,
  StarIcon,
  AppWindowIcon,
  TelescopeIcon,
  BlocksIcon,
  ZapIcon,
  WandIcon,
  BrainIcon,
  MicIcon,
  CommandIcon,
  BadgePlusIcon,
}

const tabComponents: Record<string, any> = {
  SettingsGeneral,
  SettingsSidebar,
  SettingsLLM,
  SettingsFavorites,
  SettingsChat,
  SettingsDeepResearch,
  SettingsModels,
  SettingsPlugins,
  SettingsSkills,
  SettingsCommands,
  SettingsExperts,
  SettingsVoice,
  SettingsShortcuts,
  SettingsAdvanced,
}

const visibleTabs = computed(() => {
  return SETTINGS_TABS_CONFIG.filter((tab) => {
    if (tab.featureFlag) {
      return store.isFeatureEnabled(tab.featureFlag)
    }
    return true
  })
})

const allTabRefs = computed(() => {
  return Object.values(tabRefs.value).filter(Boolean)
})

function setTabRef(tabId: string, el: any) {
  if (el) {
    tabRefs.value[tabId] = el
  }
}

function getIconComponent(iconName: string) {
  return iconComponents[iconName]
}

function getTabComponent(componentName: string) {
  return tabComponents[componentName]
}

function getTabRef(tabId: string) {
  return tabRefs.value[tabId]
}

onMounted(async () => {
  watch(
    () => props.extra,
    (params) => {
      if (params?.initialTab) {
        showTab(params.initialTab)
        if (params.initialTab === 'models' && params.engine) {
          getTabRef('models')?.load({ engine: params.engine })
        }
        if (params.initialTab === 'voice' && params.engine) {
          getTabRef('voice')?.load({ engine: params.engine })
        }
      }
    },
    { immediate: true }
  )

  onIpcEvent('file-modified', (file: string) => {
    if (file === 'settings') {
      for (const setting of allTabRefs.value) {
        setting?.load()
      }
    }
  })

  installTabs(tabs.value)
  showActiveTab(tabs.value)

  watch(
    () => props.visible,
    (visible) => {
      if (visible) {
        onShow()
      }
    }
  )

  await nextTick()
  for (const setting of allTabRefs.value) {
    setting?.load()
  }
})

function showTab(tab: string) {
  const el = document.querySelector<HTMLElement>(`.settings .tab.${tab} input`)
  if (el) {
    el.click()
  }
}

function onShow(payload?: OpenSettingsPayload) {
  showActiveTab(tabs.value)

  if (payload?.initialTab) {
    nextTick(() => showTab(payload.initialTab))
  }

  activeTab.value?.onShow?.()
}

function onHide() {
  activeTab.value?.onHide?.()
}

function loadTab(tabId: SettingsTabId) {
  const tab = getTabRef(tabId)
  if (!tab) return

  activeTab.value?.onHide?.()
  activeTab.value = tab
  tab.load()
  tab.onShow?.()
}

defineExpose({ onShow, onHide })
</script>
