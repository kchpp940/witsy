
import { openMainWindow } from './main';
import { buildViewParamsFromQuickEntry } from 'types/quick_entry';

export const openRealtimeChatWindow = (): void => {
  openMainWindow({
    queryParams: buildViewParamsFromQuickEntry({ target: 'voice-mode' })
  });
};
