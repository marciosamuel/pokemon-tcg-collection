export type Lang = 'PT' | 'EN' | 'JP' | 'ZH' | 'KO' | 'ES' | 'FR' | 'DE' | 'IT' | 'OUTRO';
export const LANGS: Lang[] = ['PT', 'EN', 'JP', 'ZH', 'KO', 'ES', 'FR', 'DE', 'IT', 'OUTRO'];
export const LANG_NAMES: Record<Lang, string> = {
  PT: 'Português (PT)',
  EN: 'Inglês (EN)',
  JP: 'Japonês (JP)',
  ZH: 'Chinês (ZH)',
  KO: 'Coreano (KO)',
  ES: 'Espanhol (ES)',
  FR: 'Francês (FR)',
  DE: 'Alemão (DE)',
  IT: 'Italiano (IT)',
  OUTRO: 'Outro idioma',
};

export type Category = 'Pokemon' | 'Trainer' | 'Energy';

/** Card metadata cached locally (comes from TCGdex). */
export type Card = {
  id: string; // TCGdex id, e.g. "me01-130"
  /** TCGdex database the card came from when it is not the international one (ja, zh-tw, zh-cn, ko). */
  db?: string;
  /** Series id of an Asian set, used to guess an image when the API has none. */
  serieId?: string;
  name: string;
  setId: string;
  setCode: string; // TCG Live code, e.g. "MEG"
  setName?: string;
  number: string; // printed local id, e.g. "130" or "TG20"
  image?: string; // TCGdex asset base url (without quality/extension)
  category?: Category;
  regulationMark?: string;
  rarity?: string;
  types?: string[];
  stage?: string;
  /** Energy types the attacks of a Pokémon ask for; empty when it has no attack with a cost. */
  costs?: string[];
  /** How a Pokémon plays, kept for the filters: whether it has an Ability, its retreat cost (0 when free), what it is weak to, its HP. */
  ability?: boolean;
  retreat?: number;
  weak?: string[];
  hp?: number;
  /** Names of its Abilities and attacks with their damage, to tell other prints of the same Pokémon from another one with its name. */
  moves?: string;
  trainerType?: string;
  energyType?: string;
  dexId?: number[];
  detailed?: boolean; // true once full detail was fetched
  /** For a stamped reprint the database does not list apart (a Prize Pack print): id of the card it reproduces. */
  origin?: string;
  /** Series of that reprint, e.g. "Prize Pack Series Nine". */
  stamp?: string;
  /** A foil or reverse foil print kept apart from the card it is a finish of (`origin`). */
  foil?: 'holo' | 'reverse';
  /** Finishes the card was printed in, from the card database. */
  variants?: { normal?: boolean; holo?: boolean; reverse?: boolean };
};

/** Card condition grades, same scale Brazilian stores use. */
export const CONDITIONS = ['M', 'NM', 'SP', 'MP', 'HP', 'D'] as const;
export type Condition = (typeof CONDITIONS)[number];
export const CONDITION_LABELS: Record<Condition, string> = {
  M: 'Nova',
  NM: 'Praticamente nova',
  SP: 'Pouco jogada',
  MP: 'Moderadamente jogada',
  HP: 'Muito jogada',
  D: 'Danificada',
};

export const FINISHES = ['normal', 'foil', 'reverse'] as const;
export type Finish = (typeof FINISHES)[number];
export const FINISH_LABELS: Record<Finish, string> = { normal: 'Normal', foil: 'Foil', reverse: 'Reverse foil' };

/** Copies owned of one card in one language. */
export type Owned = {
  cardId: string;
  lang: Lang;
  qty: number;
  /** Version 1.32 counted foil and reverse foil copies inside `qty`; they now go to cards of their own (`splitFoilCopies`). */
  foil?: number;
  reverse?: number;
  /** Copies offered for trade or sale. */
  trade: number;
  /** Condition of the offered copies. */
  condition?: Condition;
  /** Finish of the offered copies. */
  finish?: Finish;
  /** Asking price per copy, in BRL. */
  price?: number;
};

export type CardState = {
  want: number;
  /** Copies bought that did not arrive yet: no longer to be looked for, and not in the collection either. */
  coming?: number;
  lists: string[];
  note?: string;
  addedAt: number;
};

/** A physical accessory (sleeves, deck box, binder) with a display color. */
export type Accessory = { name: string; color: string };

/** `trade`: fills itself with the cards that have copies marked for trade or sale. */
export type ListKind = 'custom' | 'master' | 'trade';
export type SortKey = 'pokedex' | 'type' | 'set' | 'rarity' | 'number' | 'name' | 'custom';

/** A user collection, usually mapped to a physical binder. */
export type UserList = {
  id: string;
  name: string;
  color: string; // cover color (hex)
  coverCardId?: string; // featured card shown on the cover
  binder?: Accessory; // physical binder model
  sleeve?: Accessory; // sleeves used inside the binder
  kind?: ListKind; // default 'custom'
  setId?: string; // master set only (TCGdex set id)
  setName?: string;
  setTotal?: number;
  pockets?: number; // cards per page (e.g. 9 for 3x3, 12 for 4x3)
  columns?: number; // columns per page
  sort?: SortKey;
  order?: string[]; // manual order of card ids (sort = 'custom')
  /**
   * Stand-ins: the card of a pocket (key) is the one the binder is meant to hold, and until the
   * person has it another card (value) sits in that pocket.
   */
  temps?: Record<string, string>;
  /** Titles of the pages, by position (0 is the first page): "Croconaw", "Pikachu 30 anos". */
  pageNames?: Record<number, string>;
};

export type DeckCard = {
  cardId: string;
  qty: number;
  /** Copies by the print chosen for them (foil, reverse foil, stamped, or the plain card), by id; see `deckPrints`. */
  prints?: Record<string, number>;
};

export type Deck = {
  id: string;
  name: string;
  color?: string; // cover color (hex)
  coverCardId?: string;
  /** The second card of the cover; the Pokémon with the most copies when unset. */
  coverCardId2?: string;
  /** What the cover shows of its cards: the illustration cut from the card, or the Pokémon alone. */
  coverStyle?: 'art' | 'pokemon';
  sleeve?: Accessory; // shields
  deckbox?: Accessory;
  /**
   * A ready deck (true) holds its cards, so other decks see those copies as taken, and its list is
   * locked. Anything else is a deck being tested: it holds nothing and can be changed.
   */
  built?: boolean;
  /** A favorite deck comes first wherever the decks are listed. */
  favorite?: boolean;
  cards: DeckCard[];
  createdAt: number;
  updatedAt: number;
};

export type ThemePref = 'system' | 'light' | 'dark';

export type Settings = {
  theme: ThemePref;
  defaultLang: Lang;
  /** Language the cards are shown in (EN, PT, ES, FR, DE, IT); follows `defaultLang` when unset. */
  cardLang?: string;
  whatsappWantTemplate: string;
  whatsappTradeTemplate: string;
  whatsappSellTemplate?: string;
  /** Look of the shared image; dark when unset. */
  shareImageTheme?: 'light' | 'dark';
  /** Cards in each shared image when a long list is split; 0 keeps one image. 9 when unset. */
  sharePerImage?: number;
  /** Text sent with the shared image; the full list when unset. */
  shareTextMode?: ShareTextMode;
  /** Free text of the "custom" mode, one per kind of share (want, trade, sell). */
  shareCustomText?: Record<string, string>;
  /** How a deck shows its cards: pictures in a grid, as TCG Live does, or one row per card. Grid when unset. */
  deckView?: 'grid' | 'list';
  /** Screens that can show their rows as a grid of pictures, and how each was left; each screen has its own default. */
  layouts?: Partial<Record<LayoutKey, Layout>>;
  /** Cards in a row of every grid of cards, 2 to 4; 3 when unset. */
  cardColumns?: number;
  /** One card for all its prints, or each print by itself, when building a deck (grouped when unset) and in the search (apart when unset). */
  groupVersions?: { deck?: boolean; search?: boolean };
  /** The collection as all its cards together or as the editions they come from; cards when unset. */
  collectionBy?: 'cards' | 'sets';
  /** What is left out of the shared image and text (price, condition, language, finish, code); nothing when unset. */
  shareHide?: ShareField[];
  /** Proxy sheet: print language, ink-saving black and white, and the gap between cards in mm. */
  proxyLang?: string;
  proxyGray?: boolean;
  /** Lists changed on the share screen and kept, by what they are of (a deck's missing cards). */
  shareSaved?: Record<string, { cardId: string; qty: number }[]>;
  /** Decks left out of the sum of what all decks miss (ids); every deck counts when unset. */
  needDecksOff?: string[];
  /** Space between proxy cards, in mm. */
  proxyGapMm?: number;
  /** Shows on the home screen the cards that have a quote but are not in the collection (after a lost save). */
  strayNote?: boolean;
  /** Set once the numberings an older version left on the wrong cards were taken off (see utils/prints). */
  printsChecked?: boolean;
  /** Who plays, as the deck list form of a tournament asks: name, Player ID, date of birth and age division. */
  player?: { name?: string; id?: string; birth?: string; division?: 'Junior' | 'Senior' | 'Masters' };
  /** Foil copies counted inside a card were moved to the cards of their finish. */
  foilsSplit?: boolean;
  /** The trade binder was made once; deleted by the person, it does not come back. */
  tradeBinder?: boolean;
  /** Set once the person saw where things went in version 2. */
  seenV2?: boolean;
  /** The same for version 3: the new look and what the gestures do. */
  seenV3?: boolean;
  /** The app updates the quotes by itself, a few cards at a time; on when unset. */
  autoQuote?: boolean;
  /** Set once the app said it quotes by itself. */
  autoQuoteTold?: boolean;
};

export type Layout = 'grid' | 'list';
/** The screens with a grid and list switch of their own. */
export type LayoutKey = 'decks' | 'binders' | 'needs' | 'series' | 'sets' | 'collection' | 'search' | 'opening';

export type ShareTextMode = 'full' | 'simple' | 'none' | 'custom';
/** What a shared list can say about each card, besides its name and quantity. */
export type ShareField = 'price' | 'condition' | 'lang' | 'finish' | 'code';

/** Built-in filters + user lists. */
export type ViewKey = 'all' | 'have' | 'want' | 'trade' | `list:${string}`;

/** What was opened: a loose booster or a product that brings several. */
export const OPENING_KINDS = [
  { key: 'booster', label: 'Booster' },
  { key: 'blister', label: 'Blister' },
  { key: 'combo', label: 'Coleção / combo' },
  { key: 'etb', label: 'Elite Trainer Box' },
  { key: 'display', label: 'Caixa de boosters' },
  { key: 'tin', label: 'Lata' },
  { key: 'other', label: 'Outro' },
] as const;
export type OpeningKind = (typeof OPENING_KINDS)[number]['key'];

/** Copies of one card that came out of an opening. `promo`: it came with the product, not out of a booster. */
export type OpeningPull = { cardId: string; qty: number; promo?: boolean };

/** The boosters of one expansion inside what was opened. */
export type OpeningBoosters = { setId: string; setName: string; packs: number };

/** Boosters (or a product with boosters) opened at one time: what was paid and the cards that came out. */
export type Opening = {
  id: string;
  kind: OpeningKind;
  /** The expansion being looked at: one of `boosters`. */
  setId?: string;
  setName?: string;
  /** The boosters, by expansion. Openings made before 3.9.0 do not have it (see `boostersOf`). */
  boosters?: OpeningBoosters[];
  /** How many boosters were opened, of all the expansions. */
  packs: number;
  /** What was paid for all of it, in BRL. */
  cost?: number;
  /** Language the cards came in. */
  lang: Lang;
  at: number;
  pulls: OpeningPull[];
};
