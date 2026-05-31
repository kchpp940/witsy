
import { VueWrapper } from '@vue/test-utils'
import SettingsGeneral from '@renderer/settings/SettingsGeneral.vue'
import SettingsSidebar from '@renderer/settings/SettingsSidebar.vue'
import SettingsLLM from '@renderer/settings/SettingsLLM.vue'
import SettingsFavorites from '@renderer/settings/SettingsFavorites.vue'
import SettingsChat from '@renderer/settings/SettingsChat.vue'
import SettingsDeepResearch from '@renderer/settings/SettingsDeepResearch.vue'
import SettingsModels from '@renderer/settings/SettingsModels.vue'
import SettingsPlugins from '@renderer/settings/SettingsPlugins.vue'
import SettingsSkills from '@renderer/settings/SettingsSkills.vue'
import SettingsCommands from '@renderer/settings/SettingsCommands.vue'
import SettingsExperts from '@renderer/settings/SettingsExperts.vue'
import SettingsVoice from '@renderer/settings/SettingsVoice.vue'
import SettingsShortcuts from '@renderer/settings/SettingsShortcuts.vue'
import SettingsAdvanced from '@renderer/settings/SettingsAdvanced.vue'

export const tabs = [
  'settingsGeneral',
  'settingsSidebar',
  'settingsLLM',
  'settingsFavorites',
  'settingsChat',
  'settingsDeepResearch',
  'settingsModels',
  'settingsPlugins',
  'settingsSkills',
  'settingsCommands',
  'settingsExperts',
  'settingsVoice',
  'settingsShortcuts',
  'settingsAdvanced',
]

export const switchToTab = async (wrapper: VueWrapper<any>, i: number): Promise<Omit<VueWrapper<any, any>, 'exists'>> => {
  await wrapper.find(`.tabs .tab:nth-child(${i+1})`).trigger('click')
  return getTab(wrapper, i)
}

const components = [
  SettingsGeneral, SettingsSidebar, SettingsLLM, SettingsFavorites,
  SettingsChat, SettingsDeepResearch, SettingsModels, SettingsPlugins,
  SettingsSkills, SettingsCommands, SettingsExperts, SettingsVoice,
  SettingsShortcuts, SettingsAdvanced
]

export const getTab = (wrapper: VueWrapper<any>, i: number): Omit<VueWrapper<any, any>, 'exists'> => {
  return wrapper.getComponent(components[i])
}
