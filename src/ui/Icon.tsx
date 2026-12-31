import Feather from '@expo/vector-icons/Feather';
import React from 'react';

const map = {
  collection: 'layers',
  search: 'search',
  scan: 'camera',
  decks: 'copy',
  more: 'more-horizontal',
  plus: 'plus',
  minus: 'minus',
  share: 'share-2',
  filter: 'sliders',
  close: 'x',
  check: 'check',
  heart: 'heart',
  trade: 'repeat',
  truck: 'truck',
  trash: 'trash-2',
  edit: 'edit-2',
  download: 'download',
  upload: 'upload',
  copy: 'clipboard',
  link: 'external-link',
  printer: 'printer',
  refresh: 'refresh-cw',
  alert: 'alert-triangle',
  image: 'image',
  list: 'list',
  sun: 'sun',
  moon: 'moon',
  phone: 'smartphone',
  chevron: 'chevron-right',
  chevronLeft: 'chevron-left',
  back: 'arrow-left',
  up: 'arrow-up',
  tag: 'tag',
  star: 'star',
  dollar: 'dollar-sign',
  info: 'info',
  file: 'file-text',
  globe: 'globe',
  package: 'package',
  settings: 'settings',
  shield: 'shield',
  box: 'package',
  home: 'home',
  book: 'book-open',
  grid: 'grid',
  move: 'move',
} as const;

export type IconName = keyof typeof map;

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color: string }) {
  return <Feather name={map[name]} size={size} color={color} />;
}
