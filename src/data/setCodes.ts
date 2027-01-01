/**
 * TCG Live / PTCGO set codes mapped to the English set names used by TCGdex.
 * Older sets are resolved at runtime through the `tcgOnline` field of each set.
 */
export const CODE_NAMES: Record<string, string[]> = {
  // Mega Evolution series
  DLR: ['Delta Reign'],
  '30C': ['30th Celebration'],
  PBL: ['Pitch Black'],
  CRI: ['Chaos Rising'],
  POR: ['Perfect Order'],
  ASC: ['Ascended Heroes'],
  PFL: ['Phantasmal Flames'],
  MEG: ['Mega Evolution'],
  MEE: ['Mega Evolution Energies', 'Mega Evolution Energy'],
  MEP: ['Mega Evolution Black Star Promos', 'MEP Black Star Promos', 'Mega Evolution Promos'],
  FLO: ['Flowing Fists'],
  // Scarlet & Violet series
  BLK: ['Black Bolt'],
  WHT: ['White Flare'],
  DRI: ['Destined Rivals'],
  JTG: ['Journey Together'],
  PRE: ['Prismatic Evolutions'],
  SSP: ['Surging Sparks'],
  SCR: ['Stellar Crown'],
  SFA: ['Shrouded Fable'],
  TWM: ['Twilight Masquerade'],
  TEF: ['Temporal Forces'],
  PAF: ['Paldean Fates'],
  PAR: ['Paradox Rift'],
  MEW: ['151', 'Scarlet & Violet 151'],
  OBF: ['Obsidian Flames'],
  PAL: ['Paldea Evolved'],
  SVI: ['Scarlet & Violet'],
  SVE: ['Scarlet & Violet Energies', 'Scarlet & Violet Energy'],
  SVP: ['Scarlet & Violet Black Star Promos', 'SVP Black Star Promos', 'Scarlet & Violet Promos'],
  // Sword & Shield series (commonly used codes)
  CRZ: ['Crown Zenith'],
  SIT: ['Silver Tempest'],
  LOR: ['Lost Origin'],
  PGO: ['Pokémon GO'],
  ASR: ['Astral Radiance'],
  BRS: ['Brilliant Stars'],
  FST: ['Fusion Strike'],
  CEL: ['Celebrations'],
  EVS: ['Evolving Skies'],
  CRE: ['Chilling Reign'],
  BST: ['Battle Styles'],
  SHF: ['Shining Fates'],
  VIV: ['Vivid Voltage'],
  CPA: ["Champion's Path"],
  DAA: ['Darkness Ablaze'],
  RCL: ['Rebel Clash'],
  SSH: ['Sword & Shield'],
  'PR-SW': ['SWSH Black Star Promos', 'Sword & Shield Promos'],
  // Sun & Moon series (commonly used codes)
  CEC: ['Cosmic Eclipse'],
  HIF: ['Hidden Fates'],
  UNM: ['Unified Minds'],
  UNB: ['Unbroken Bonds'],
  DET: ['Detective Pikachu'],
  TEU: ['Team Up'],
  LOT: ['Lost Thunder'],
  DRM: ['Dragon Majesty'],
  CES: ['Celestial Storm'],
  FLI: ['Forbidden Light'],
  UPR: ['Ultra Prism'],
  CIN: ['Crimson Invasion'],
  SLG: ['Shining Legends'],
  BUS: ['Burning Shadows'],
  GRI: ['Guardians Rising'],
  SUM: ['Sun & Moon'],
  'PR-SM': ['SM Black Star Promos', 'Sun & Moon Promos'],
  'PR-XY': ['XY Black Star Promos', 'XY Promos'],
  // Older sets that show up in binder checklists
  STS: ['Steam Siege'],
  BKP: ['BREAKpoint'],
  BKT: ['BREAKthrough'],
  AOR: ['Ancient Origins'],
  ROS: ['Roaring Skies'],
  PRC: ['Primal Clash'],
  FFI: ['Furious Fists'],
  PLF: ['Plasma Freeze'],
  NXD: ['Next Destinies'],
  UL: ['Unleashed'],
  UD: ['Undaunted'],
  HS: ['HeartGold SoulSilver', 'HeartGold & SoulSilver'],
  SV: ['Supreme Victors'],
  GE: ['Great Encounters'],
  PK: ['Power Keepers'],
  HP: ['Holon Phantoms'],
  UF: ['Unseen Forces'],
  TRR: ['Team Rocket Returns'],
  TM: ['Team Magma vs Team Aqua'],
  N4: ['Neo Destiny'],
};

/**
 * 30th Celebration Classic Collection. The card database keeps it as a set of its own, numbered
 * like the original prints, while the cards are sold and pictured as 30C CC1 to CC30. Keys are
 * card names without spaces or symbols; a name printed on two cards lists both numbers in order.
 */
export const CLASSIC_30C: Record<string, string[]> = {
  pikachu: ['CC1'],
  charizard: ['CC2'],
  misty: ['CC3'],
  erikasjigglypuff: ['CC4'],
  sneasel: ['CC5'],
  shiningcelebi: ['CC6'],
  lugia: ['CC7'],
  delcatty: ['CC8'],
  darktyranitar: ['CC9'],
  scizorex: ['CC10'],
  metagross: ['CC11'],
  // The card is Palkia LV.X; the database now calls it only Palkia.
  palkialvx: ['CC12'],
  palkia: ['CC12'],
  uxie: ['CC13'],
  crobatg: ['CC14'],
  gengar: ['CC15'],
  darkraicresselialegend: ['CC16', 'CC17'],
  n: ['CC18'],
  rayquazaex: ['CC19'],
  genesectex: ['CC20'],
  mgardevoirex: ['CC21'],
  greninjabreak: ['CC22'],
  solgaleogx: ['CC23'],
  buzzwolegx: ['CC24'],
  pikachuzekromgx: ['CC25'],
  zacianv: ['CC26'],
  raikou: ['CC27'],
  mewvmax: ['CC28'],
  arceusvstar: ['CC29'],
  magikarp: ['CC30'],
};

/** Aliases people write in lists (Liga, old exports). */
export const CODE_ALIASES: Record<string, string> = {
  SV1: 'SVI',
  SV2: 'PAL',
  SV3: 'OBF',
  SV3PT5: 'MEW',
  SV4: 'PAR',
  SV4PT5: 'PAF',
  SV5: 'TEF',
  SV6: 'TWM',
  SV6PT5: 'SFA',
  SV7: 'SCR',
  SV8: 'SSP',
  SV8PT5: 'PRE',
  SV9: 'JTG',
  SV10: 'DRI',
  PR: 'SVP',
  'PR-SV': 'SVP',
  'PR-ME': 'MEP',
  MEV: 'MEG',
};

/** Regulation marks legal in Standard (2026-27 format) and the one rotating next. */
export const LEGAL_MARKS = ['H', 'I', 'J', 'K', 'L'];
export const ROTATING_NEXT = ['H'];

export function normalizeCode(code: string): string {
  const c = code.trim().toUpperCase();
  return CODE_ALIASES[c] ?? c;
}
