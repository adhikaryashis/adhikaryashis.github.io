import { Hanken_Grotesk, IBM_Plex_Mono, Instrument_Serif } from 'next/font/google';

/**
 * TYPOGRAPHY — provisional placeholders, swappable here only.
 * next/font downloads these at BUILD time and self-hosts them: no runtime
 * requests to Google. Latin subset only; only the primary face is preloaded.
 *
 *   --font-sans  : display + body (restrained grotesk)
 *   --font-serif : editorial accent (used sparingly, italic)
 *   --font-mono  : architectural annotations, dimensions, labels
 */
export const fontSans = Hanken_Grotesk({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
  adjustFontFallback: true,
});

export const fontSerif = Instrument_Serif({
  subsets: ['latin'],
  weight: '400',
  style: ['normal', 'italic'],
  variable: '--font-serif',
  display: 'swap',
  preload: false,
});

export const fontMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-mono',
  display: 'swap',
  preload: false,
});

export const fontVariables = [fontSans.variable, fontSerif.variable, fontMono.variable].join(' ');
