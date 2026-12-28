/**
 * The measures every screen is drawn with. A screen picks from these scales and writes no number
 * of its own, so a change of look is made here.
 */

/** Space between and inside things, in dp. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/** Corner radius: `sm` for buttons inside cards, `md` for buttons and tiles, `lg` for cards, `xl` for sheets. */
export const radius = { sm: 10, md: 14, lg: 20, xl: 26, pill: 999 } as const;

/** Text sizes. Titles and numbers are set in the heading font. */
export const type = { caption: 11, small: 12, label: 13, body: 15, h2: 17, h1: 28, hero: 34 } as const;

/** The smallest side of anything that takes a tap. */
export const TOUCH = 48;

/** Horizontal padding of a screen. */
export const GUTTER = 20;
