
import { anyDict } from 'types/index'
import electron from 'electron'
import { createI18n } from './i18n.base'
import { loadSettings } from './config'

import en from '@root/locales/en.json'
import fr from '@root/locales/fr.json'
import es from '@root/locales/es.json'
import de from '@root/locales/de.json'
import it from '@root/locales/it.json'
import pl from '@root/locales/pl.json'
import pt from '@root/locales/pt.json'
import zh from '@root/locales/zh.json'
import ja from '@root/locales/ja.json'

import fs from 'fs'
import path from 'path'
import { getAppPath } from './utils'

let messages: anyDict = {}

export const getLocaleUI = (): string => {

  // load settings
  const config = loadSettings()
  if (config.general.locale?.length) {
    return config.general.locale
  }

  // get system locale
  const locale = electron.app.getLocale()
  return locale

}

export const getLocaleLLM = (): string => {

  // load settings
  const config = loadSettings()
  if (config.llm.locale?.length) {
    return config.llm.locale
  }

  // default to UI locale
  return getLocaleUI()

}

export const useI18n = (): CallableFunction => {
  const locale = getLocaleUI()
  const i18n = createI18n(getLocaleMessages(), locale)
  return i18n.global.t as CallableFunction
}

export const useI18nLlm = (): CallableFunction => {
  const locale = getLocaleLLM()
  const i18n = createI18n(getLocaleMessages(), locale)
  return i18n.global.t as CallableFunction
}

export const getLocaleMessages = (): Record<string, any> => {

  // already calculated?
  if (Object.keys(messages).length) {
    return messages
  }
  
  // standard messages
  messages = {
    en, fr, es, de, it, pl, pt, zh, ja
  }

  const userDataPath = getAppPath( 'userData')
  const localesPath = path.join(userDataPath, 'locales')

  // scan folder for all json files and load them
  if (fs.existsSync(localesPath)) {
    const files = fs.readdirSync(localesPath)
    for (const file of files) {
      if (file.endsWith('.json')) {
        try {
          const locale = file.replace('.json', '')
          const data = fs.readFileSync(path.join(localesPath, file), 'utf8')
          messages[locale] = JSON.parse(data)
        } catch (err: any) {
          console.error(`Failed to load locale file "${file}":`, err.message)
        }
      }
    }
  }

  // done
  return messages

}