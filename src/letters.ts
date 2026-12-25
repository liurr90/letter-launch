import { parseStroke, type Point } from './geometry';

export interface Stroke {
  /** Evenly spaced points in writing order. A single point is a dot. */
  points: Point[];
  /** What to say while this stroke is drawn. */
  cue: string;
}

export interface Letter {
  char: string;
  strokes: Stroke[];
}

/**
 * Every letter's strokes, in the order they are written: [path, spoken cue].
 *
 * Paths use the commands described in geometry.ts. Heights are fixed by the writing lines:
 * 0 is the sky line, 50 the middle line, 100 the ground and 150 the bottom of a tail.
 *
 * This is plain vertical print. To match a school's style, change the entry here; the lessons, the
 * checking and the letter sheet all read from it.
 */
const STROKES: Record<string, [path: string, cue: string][]> = {
  A: [
    ['M34 0 L0 100', 'Slide down to the left'],
    ['M34 0 L68 100', 'Back to the top. Slide down to the right'],
    ['M12 64 L56 64', 'Little line across'],
  ],
  B: [
    ['M0 0 L0 100', 'Big line down'],
    ['M0 0 L22 0 A 22 25 24 25 270 450 L0 50 L25 50 A 25 75 28 25 270 450 L0 100', 'Back to the top. Around to the middle, around to the ground'],
  ],
  C: [['A 40 50 38 50 315 45', 'Curve back, around, and stop']],
  D: [
    ['M0 0 L0 100', 'Big line down'],
    ['M0 0 L18 0 A 18 50 46 50 270 450 L0 100', 'Back to the top. Big curve to the ground'],
  ],
  E: [
    ['M0 0 L0 100', 'Big line down'],
    ['M0 0 L50 0', 'Back to the top. Line across'],
    ['M0 50 L42 50', 'Line across the middle'],
    ['M0 100 L50 100', 'Line across the ground'],
  ],
  F: [
    ['M0 0 L0 100', 'Big line down'],
    ['M0 0 L50 0', 'Back to the top. Line across'],
    ['M0 50 L42 50', 'Line across the middle'],
  ],
  G: [['A 40 50 38 50 315 10 L48 58.7', 'Curve back, around, up, and in']],
  H: [
    ['M0 0 L0 100', 'Big line down'],
    ['M56 0 L56 100', 'Another big line down'],
    ['M0 50 L56 50', 'Line across the middle'],
  ],
  I: [
    ['M22 0 L22 100', 'Big line down'],
    ['M2 0 L42 0', 'Little line across the top'],
    ['M2 100 L42 100', 'Little line across the ground'],
  ],
  J: [['M40 0 L40 76 A 20 76 20 24 0 165', 'Big line down, and hook back']],
  K: [
    ['M0 0 L0 100', 'Big line down'],
    ['M52 0 L2 54 L54 100', 'Slide in to the middle, slide out to the ground'],
  ],
  L: [['M0 0 L0 100 L50 100', 'Big line down, and across the ground']],
  M: [
    ['M0 0 L0 100', 'Big line down'],
    ['M0 0 L36 100 L72 0 L72 100', 'Back to the top. Slide down, slide up, big line down'],
  ],
  N: [
    ['M0 0 L0 100', 'Big line down'],
    ['M0 0 L56 100 L56 0', 'Back to the top. Slide down, and straight up'],
  ],
  O: [['A 40 50 40 50 270 -90', 'Curve back, all the way around, and close']],
  P: [
    ['M0 0 L0 100', 'Big line down'],
    ['M0 0 L22 0 A 22 26 27 26 270 450 L0 52', 'Back to the top. Around to the middle'],
  ],
  Q: [
    ['A 40 50 40 50 270 -90', 'Curve back, all the way around, and close'],
    ['M50 70 L80 102', 'Little slide out'],
  ],
  R: [
    ['M0 0 L0 100', 'Big line down'],
    ['M0 0 L22 0 A 22 26 27 26 270 450 L4 52 L50 100', 'Back to the top. Around to the middle, slide out to the ground'],
  ],
  S: [['A 32 25 26 25 325 90 A 32 75 30 25 270 510', 'Little curve back, turn, and curve the other way']],
  T: [
    ['M32 0 L32 100', 'Big line down'],
    ['M0 0 L64 0', 'Line across the top'],
  ],
  U: [['M0 0 L0 66 A 29 66 29 34 180 0 L58 0', 'Down, around the ground, and up']],
  V: [['M0 0 L34 100 L68 0', 'Slide down, slide up']],
  W: [['M0 0 L22 100 L44 0 L66 100 L88 0', 'Slide down, up, down, up']],
  X: [
    ['M0 0 L62 100', 'Slide down to the right'],
    ['M62 0 L0 100', 'Slide down to the left']
  ],
  Y: [
    ['M0 0 L32 50', 'Slide down to the middle'],
    ['M64 0 L32 50 L32 100', 'Slide down to the middle, then straight down'],
  ],
  Z: [['M0 0 L58 0 L0 100 L58 100', 'Across, slide down, across']],

  a: [['A 25 75 25 25 320 0 L50 50 L50 100', 'Curve back, around, up, and down']],
  b: [['M0 0 L0 100 L0 75 A 25 75 25 25 180 540', 'Big line down, up, and around']],
  c: [['A 25 75 25 25 320 45', 'Curve back, around, and stop']],
  d: [['A 25 75 25 25 320 0 L50 0 L50 100', 'Curve back, around, up high, and down']],
  e: [['M0 75 L50 75 A 25 75 25 25 0 -315', 'Across, curve back, around, and stop']],
  f: [
    ['A 30 18 14 18 330 180 L16 100', 'Little curve back, and down'],
    ['M0 50 L34 50', 'Little line across'],
  ],
  g: [['A 25 75 25 25 320 0 L50 50 L50 128 A 27 128 23 22 0 145', 'Curve back, around, up, down below the ground, and hook']],
  h: [['M0 0 L0 100 L0 70 A 20 70 20 20 180 360 L40 100', 'Big line down, up, over, and down']],
  i: [
    ['M0 50 L0 100', 'Little line down'],
    ['M0 33', 'Dot'],
  ],
  j: [
    ['M20 50 L20 130 A 3 130 17 20 0 135', 'Line down below the ground, and hook'],
    ['M20 33', 'Dot'],
  ],
  k: [
    ['M0 0 L0 100', 'Big line down'],
    ['M36 50 L2 76 L38 100', 'Slide in, slide out'],
  ],
  l: [['M0 0 L0 100', 'Big line down']],
  m: [['M0 50 L0 100 L0 66 A 17 66 17 16 180 360 L34 100 L34 66 A 51 66 17 16 180 360 L68 100', 'Down, up, over, down, up, over, down']],
  n: [['M0 50 L0 100 L0 70 A 20 70 20 20 180 360 L40 100', 'Down, up, over, and down']],
  o: [['A 25 75 25 25 270 -90', 'Curve back, all the way around, and close']],
  p: [['M0 50 L0 150 L0 75 A 25 75 25 25 180 540', 'Down below the ground, up, and around']],
  q: [['A 25 75 25 25 320 0 L50 50 L50 150', 'Curve back, around, up, and down below the ground']],
  r: [['M0 50 L0 100 L0 70 A 18 70 18 20 180 315', 'Down, up, and over']],
  s: [['A 20 62.5 17 12.5 330 90 A 20 87.5 20 12.5 270 510', 'Little curve back, turn, and curve the other way']],
  t: [
    ['M17 15 L17 100', 'Line down'],
    ['M0 50 L34 50', 'Little line across'],
  ],
  u: [['M0 50 L0 80 A 20 80 20 20 180 0 L40 50 L40 100', 'Down, around, up, and down']],
  v: [['M0 50 L20 100 L40 50', 'Slide down, slide up']],
  w: [['M0 50 L15 100 L30 50 L45 100 L60 50', 'Slide down, up, down, up']],
  x: [
    ['M0 50 L38 100', 'Slide down to the right'],
    ['M38 50 L0 100', 'Slide down to the left'],
  ],
  y: [
    ['M0 50 L21 100', 'Little slide down'],
    ['M42 50 L0 150', 'Long slide down below the ground'],
  ],
  z: [['M0 50 L38 50 L0 100 L38 100', 'Across, slide down, across']],
};

export const LETTERS: Record<string, Letter> = Object.fromEntries(
  Object.entries(STROKES).map(([char, strokes]) => [
    char,
    { char, strokes: strokes.map(([path, cue]) => ({ points: parseStroke(path), cue })) },
  ]),
);

export interface Family {
  planet: string;
  label: string;
  color: string;
  letters: string[];
}

/** Letters that share strokes are learned together, in this order. b and d are kept apart. */
export const FAMILIES: Family[] = [
  { planet: 'Mercury', label: 'Big lines', color: '#b9a99a', letters: [...'LTIFEH'] },
  { planet: 'Venus', label: 'Big bumps', color: '#f2c26b', letters: [...'DPBRUJ'] },
  { planet: 'Earth', label: 'Big curves', color: '#4fa8e8', letters: [...'COGQS'] },
  { planet: 'Mars', label: 'Big slides', color: '#e8704f', letters: [...'AVWMNKXYZ'] },
  { planet: 'Jupiter', label: 'Small lines', color: '#e0a878', letters: [...'ltiuj'] },
  { planet: 'Saturn', label: 'Curve back', color: '#ead28a', letters: [...'coadgq'] },
  { planet: 'Uranus', label: 'Down, up and over', color: '#8fe0e0', letters: [...'rnmhbp'] },
  { planet: 'Neptune', label: 'Small slides', color: '#5f7cf0', letters: [...'vwxyzk'] },
  { planet: 'Pluto', label: 'Tricky curves', color: '#c9a6e8', letters: [...'esf'] },
];

export const isCapital = (char: string) => char !== char.toLowerCase();
