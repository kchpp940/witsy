
import { openMainWindow } from './main';
import { buildViewParamsFromQuickEntry } from 'types/quick_entry';

export const openAudioBooth = (): void => {
  openMainWindow({
    queryParams: buildViewParamsFromQuickEntry({ target: 'booth' })
  });
}
