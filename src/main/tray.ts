import { App, Menu, nativeImage, Tray } from 'electron';
import path from 'path';
import AutoUpdater from './autoupdate';
import { loadSettings } from './config';
import { useI18n } from './i18n';
import { executeQuickEntry, normalizeQuickEntry } from './quick_entry';
import * as shortcuts from './shortcuts';
import * as window from './window';

let instance: any = null;

export const getTray = () => instance;

export default class {

  app: App
  autoUpdater: AutoUpdater
  quit: CallableFunction
  tray: Tray

  constructor(app: App, autoUpdater: AutoUpdater, quit: CallableFunction) {
    this.app = app;
    this.quit = quit;
    this.autoUpdater = autoUpdater;
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    instance = this;
  }

  destroy = () => {
    if (this.tray) {
      this.tray.destroy();
      this.tray = null;
    }
    instance = null;
  }

  refreshMenu = () => {
    if (this.tray) {
      this.tray.setContextMenu(Menu.buildFromTemplate(this.buildTrayMenu()));
    }
  }

  install = () => {

    // create if needed
    if (!this.tray) {
      this.tray = new Tray(this.getIcon());
      this.tray.on('right-click', () => {
        window.openMainWindow();
      });
    }

    // update icon
    this.tray.setImage(this.getIcon());
    
    // and now set/update the context menu
    this.tray.setContextMenu(Menu.buildFromTemplate(this.buildTrayMenu()));
    this.tray.on('click', () => {
      const contextMenu = Menu.buildFromTemplate(this.buildTrayMenu());
      this.tray.setContextMenu(contextMenu);
      this.tray.popUpContextMenu();
    });
  
  }

  private getIcon = () => {

    // need to know if an update is available
    const updateAvailable = this.autoUpdater.updateAvailable;
  
    // tray icon
    const assetsFolder = process.env.DEBUG ? path.resolve('./assets') : process.resourcesPath;
    if (process.platform === 'win32') {
      const trayIconPath = path.join(assetsFolder, 'icon.ico');
      return nativeImage.createFromPath(trayIconPath);
    } else {
      const iconColor = process.platform === 'linux' ? 'White' : 'Template';
      const trayIconPath = path.join(assetsFolder, updateAvailable ? `trayUpdate${iconColor}@2x.png` : `tray${iconColor}@2x.png`);
      //console.log('trayIconPath', trayIconPath);
      const trayIcon = nativeImage.createFromPath(trayIconPath);
      trayIcon.setTemplateImage(true);
      return trayIcon;
    }

  }

  private buildTrayMenu = (): Array<Electron.MenuItemConstructorOptions> => {

    const t = useI18n(this.app);
    const config = loadSettings(this.app);

    let menuItems: Array<Electron.MenuItemConstructorOptions> = []
  
    if (this.autoUpdater.updateAvailable) {
      menuItems = [
        ...menuItems,
        { label: t('tray.menu.installUpdate'), click: this.autoUpdater.install },
        { type: 'separator' },
      ]
    } 
  
    const trayEntries = (config.quickEntries || [])
      .filter((e: any) => e.showInTray)
      .map((e: any) => normalizeQuickEntry(e))
    for (const entry of trayEntries) {
      menuItems.push({
        label: entry.label,
        accelerator: shortcuts.shortcutAccelerator(entry.shortcut),
        click: () => executeQuickEntry(this.app, entry),
      })
    }

    menuItems = menuItems.concat([
      {
        type: 'separator'
      },
      {
        label: t('tray.menu.settings'),
        click: () => window.openSettingsWindow()
      },
    ])

    menuItems = menuItems.concat([
      {
        type: 'separator'
      },
      {
        label: t('tray.menu.quit'),
        click: () => this.quit()
      }
    ]);

    return menuItems;
  };

}