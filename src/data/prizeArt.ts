import type { Card } from '../types';

/**
 * Cards of Prize Pack Series Nine in the order of the official checklist, which is the number the
 * Play! Pokémon gallery gives their pictures. Eight of the pictures were seen in the gallery and
 * match this order; a picture that is not there fails to load and the usual one takes over.
 */
const SERIES_NINE = (
  'PFL11 PFL12 DRI12 POR12 POR19 ASC151 ASC150 DRI33 DRI34 POR48 POR50 POR49 JTG55 WHT45 MEG59 DRI136 PFL13 ASC22 ASC152 ASC61 ' +
  'PFL56 MEG77 PFL61 POR55 POR21 POR47 MEG10 POR62 ASC86 PFL36 PFL14 ASC155 JTG98 JTG97 PFL18 ASC39 MEG58 PFL17 WHT20 MEG76 ' +
  'PFL68 BLK30 POR53 BLK34 DRI78 MEG113 PFL85 PFL86 ASC183 WHT80 JTG146 ASC185 POR70 PFL87 DRI165 PFL89 PFL90 WHT84 MEG119 JTG150 ' +
  'MEG122 POR81 MEG124 PFL92 POR84 WHT85 MEG131 PFL94 POR86 WHT86 POR87 POR88 MEE1 MEE2 MEE3 MEE4 MEE5 MEE6 MEE7 MEE8'
).split(' ');

const HOST = 'https://d1wx537rtdixyy.cloudfront.net/expansions/series9';

/** Official pictures of a Prize Pack print, in the language asked for first; empty when there is none. */
export function prizeArt(card: Partial<Pick<Card, 'stamp' | 'setCode' | 'number'>>, lang: string): string[] {
  if (!card.stamp || !card.setCode || !card.number || !/^(play! pok[eé]mon )?prize pack series (nine|9)$/i.test(card.stamp.trim())) return [];
  const at = SERIES_NINE.indexOf(`${card.setCode.toUpperCase()}${card.number.replace(/^0+/, '')}`) + 1;
  if (!at) return [];
  const english = `${HOST}/en-us/OP_Prize_SE9_EN_${at}.png`;
  return lang === 'PT' ? [`${HOST}/pt-br/OP_Prize_SE9_PTBR_${at}.png`, english] : [english];
}
