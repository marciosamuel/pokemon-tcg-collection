import { File, Paths } from 'expo-file-system';
import { imageCandidates } from '../../data/tcgdex';
import RNShare from '../../native/share';
import type { Card } from '../../types';
import { cardCode } from '../../lib/format';
import { printName } from '../cards/finishes';

/**
 * Shares the picture of a card by itself, as a PNG file: the large picture is downloaded (in the
 * language asked for when there is one, English otherwise) and handed to the phone's share sheet.
 */
export async function shareCardPhoto(card: Card, name: string, lang?: string): Promise<void> {
  const urls = imageCandidates(card, 'high', 'png', lang && lang !== 'EN' && !card.db ? lang : undefined);
  const dest = new File(Paths.cache, `carta-${card.id.replace(/[^a-zA-Z0-9]+/g, '-')}.png`);
  let uri: string | undefined;
  for (const url of urls) {
    try {
      if (dest.exists) dest.delete();
      uri = (await File.downloadFileAsync(url, dest)).uri;
      break;
    } catch {
      // The next address may have the picture.
    }
  }
  if (!uri) throw new Error('Não foi possível baixar a figura desta carta. Confira a internet e tente de novo.');
  await RNShare.open({ url: uri, type: 'image/png', message: `${name} · ${cardCode(card)}${printName(card) ? ` · ${printName(card)}` : ''}`, filename: `${name} ${cardCode(card)}.png`, failOnCancel: false });
}
