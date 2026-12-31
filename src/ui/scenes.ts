// Which place a cover shows. Plain data, so it is checked by `npm test`.
import { TYPE_COLORS } from './colors';

export type SceneKey = 'Grass' | 'Fire' | 'Water' | 'Lightning' | 'Psychic' | 'Fighting' | 'Darkness' | 'Metal' | 'Dragon' | 'Fairy' | 'Colorless';

/** The color a cover had before the person chose one. */
export const DEFAULT_COVER = '#4C8DFF';

const isScene = (key?: string): key is SceneKey => TYPE_COLORS.some((t) => t.key === key);

/**
 * The scene of a cover. A color the person picked wins: the color of a type gives the place of that
 * type, and any other color gives none (undefined), so the cover is painted in it. With no color
 * picked, the type of the main card decides.
 */
export function sceneOf(color?: string, type?: string): SceneKey | undefined {
  if (color && color !== DEFAULT_COVER) {
    const own = TYPE_COLORS.find((t) => t.color.toLowerCase() === color.toLowerCase())?.key;
    return isScene(own) ? own : undefined;
  }
  return isScene(type) ? type : 'Water';
}

/** The color of text over a cover: white over a scene, whatever reads best over a plain color. */
export const onCover = (color: string | undefined, type: string | undefined, over: (hex: string) => string): string => (sceneOf(color, type) ? '#FFFFFF' : over(color!));
