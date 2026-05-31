import { App, Menu, nativeImage, Tray } from 'electron';
import path from 'path';
import PromptAnywhere from './automations/anywhere';
import Commander from './automations/commander';
import ReadAloud from './automations/readaloud';
import Dictation from './automations/dictation';
import AutoUpdater from './autoupdate';
import { loadSettings } from './config';
import { useI18n } from './i18n';
import * as shortcuts from './shortcuts';
import * as window from './window';
import { TRAY_MENU_CONFIG, TrayMenuAction, ShortcutKey } from '@generated/entrypoints';

export default class {

  app: App
  autoUpdater: AutoUpdater
  quit: CallableFunction
  tray: Tray

  private actionHandlers: Record<TrayMenuAction, () => void> = {
    openWindow: () => {},
    openSettings: () => {},
    openPrompt: () => {},
    openCommand: () => {},
    openDictation: () => {},
    openReadAloud: () => {},
    installUpdate: () => {},
    quit: () => {},
  }

  constructor(app: App, autoUpdater: AutoUpdater, quit: CallableFunction) {
    this.app = app;
    this.quit = quit;
    this.autoUpdater = autoUpdater;
    this.initActionHandlers();
  }

  private initActionHandlers() {
    this.actionHandlers = {
      openWindow: () => {},
      openSettings: () => window.openSettingsWindow(),
      openPrompt: () => PromptAnywhere.open(),
      openCommand: () => Commander.initCommand(this.app),
      openDictation: () => Dictation.initDictation(),
      openReadAloud: () => ReadAloud.read(this.app),
      installUpdate: () => this.autoUpdater.install(),
      quit: () => this.quit(),
    }
  }

  private getActionHandler(item: typeof TRAY_MENU_CONFIG[number]): () => void {
    if (item.action === 'openWindow' && item.windowMode) {
      const mode = item.windowMode
      switch (mode) {
        case 'chat':
          return () => window.openMainWindow({ queryParams: { view: 'chat' } })
        case 'scratchpad':
          return () => window.openMainWindow({ queryParams: { view: 'scratchpad' } })
        case 'studio':
          return () => window.openDesignStudioWindow()
        case 'booth':
          return () => window.openAudioBooth()
        case 'voice-mode':
          return () => window.openRealtimeChatWindow()
        case 'none':
        case 'settings':
        case 'docrepos':
        case 'mcp':
        case 'agents':
          return this.actionHandlers.openWindow
        default: {
          const exhaustiveCheck: never = mode
          void exhaustiveCheck
          return this.actionHandlers.openWindow
        }
      }
    }
    return this.actionHandlers[item.action]
  }

  private shouldShowItem(item: typeof TRAY_MENU_CONFIG[number]): boolean {
    if (item.condition === 'updateAvailable' && !this.autoUpdater.updateAvailable) {
      return false
    }
    return true
  }

  destroy = () => {
    if (this.tray) {
      this.tray.destroy();
      this.tray = null;
    }
  }

  install = () => {
    if (!this.tray) {
      this.tray = new Tray(this.getIcon());
      this.tray.on('right-click', () => {
        window.openMainWindow();
      });
    }

    this.tray.setImage(this.getIcon());
    this.tray.setContextMenu(Menu.buildFromTemplate(this.buildTrayMenu()));
    this.tray.on('click', () => {
      const contextMenu = Menu.buildFromTemplate(this.buildTrayMenu());
      this.tray.setContextMenu(contextMenu);
      this.tray.popUpContextMenu();
    });
  }

  private getIcon = () => {
    const updateAvailable = this.autoUpdater.updateAvailable;
    const assetsFolder = process.env.DEBUG ? path.resolve('./assets') : process.resourcesPath;
    if (process.platform === 'win32') {
      const trayIconPath = path.join(assetsFolder, 'icon.ico');
      return nativeImage.createFromPath(trayIconPath);
    } else {
      const iconColor = process.platform === 'linux' ? 'White' : 'Template';
      const trayIconPath = path.join(assetsFolder, updateAvailable ? `trayUpdate${iconColor}@2x.png` : `tray${iconColor}@2x.png`);
      const trayIcon = nativeImage.createFromPath(trayIconPath);
      trayIcon.setTemplateImage(true);
      return trayIcon;
    }
  }

  private buildTrayMenu = (): Array<Electron.MenuItemConstructorOptions> => {
    const t = useI18n(this.app);
    const config = loadSettings(this.app);
    const configShortcuts = config.shortcuts;

    const menuItems: Array<Electron.MenuItemConstructorOptions> = []

    for (const item of TRAY_MENU_CONFIG) {
      if (!this.shouldShowItem(item)) continue

      if (item.separatorBefore) {
        menuItems.push({ type: 'separator' })
      }

      const menuItem: Electron.MenuItemConstructorOptions = {
        label: t(item.labelI18nKey),
        click: this.getActionHandler(item),
      }

      if (item.shortcutKey && configShortcuts?.[item.shortcutKey as ShortcutKey]) {
        menuItem.accelerator = shortcuts.shortcutAccelerator(configShortcuts[item.shortcutKey as ShortcutKey])
      }

      menuItems.push(menuItem)

      if (item.separatorAfter) {
        menuItems.push({ type: 'separator' })
      }
    }

    return menuItems;
  };

}