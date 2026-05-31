
import { anyDict } from 'types/index';
import { openMainWindow } from './main';
import { buildViewParamsFromQuickEntry } from 'types/quick_entry';

export const openSettingsWindow = (payload?: anyDict): void => {
  openMainWindow({
    queryParams: buildViewParamsFromQuickEntry({ target: 'settings', params: payload || {} })
  });
};
