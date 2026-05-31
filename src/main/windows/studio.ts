
import { openMainWindow } from './main';
import { buildViewParamsFromQuickEntry } from 'types/quick_entry';

export const openDesignStudioWindow = (): void => {
  openMainWindow({
    queryParams: buildViewParamsFromQuickEntry({ target: 'studio' })
  });
};