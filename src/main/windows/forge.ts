
import { openMainWindow } from './main';
import { buildViewParamsFromQuickEntry } from 'types/quick_entry';

export const openAgentForgeWindow = (): void => {
  openMainWindow({
    queryParams: buildViewParamsFromQuickEntry({ target: 'forge' })
  });
};