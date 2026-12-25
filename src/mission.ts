import type { Mistake } from './judge';
import { FAMILIES, type Family } from './letters';

export const MISSION_SIZE = 5;
const NEW_PER_MISSION = 2;
const SOLID_STREAK = 3;

interface LetterRecord {
  /** Goes in a row with no mistakes, written from memory. */
  streak: number;
  /** Has been written from memory with no mistakes at least once. */
  star: boolean;
  /** Position in the overall sequence of letters written; higher is more recent. */
  last: number;
  mistakes: Partial<Record<Mistake, number>>;
}

export interface Progress {
  letters: Record<string, LetterRecord>;
  written: number;
  missions: number;
  /** Planets of the families a grown-up has switched off. */
  off: string[];
  finger: boolean;
  muted: boolean;
}

export type Standing = 'new' | 'needs work' | 'learning' | 'solid';

export interface MissionLetter {
  char: string;
  /** Show and trace it first, rather than going straight to writing from memory. */
  lesson: boolean;
}

export const newProgress = (): Progress => ({ letters: {}, written: 0, missions: 0, off: [], finger: false, muted: false });

export function standing(progress: Progress, char: string): Standing {
  const letter = progress.letters[char];
  if (!letter) return 'new';
  if (letter.streak === 0) return 'needs work';
  return letter.streak >= SOLID_STREAK ? 'solid' : 'learning';
}

export function record(progress: Progress, char: string, mistakes: Mistake[]) {
  const letter = (progress.letters[char] ??= { streak: 0, star: false, last: 0, mistakes: {} });
  letter.streak = mistakes.length ? 0 : letter.streak + 1;
  letter.star ||= !mistakes.length;
  letter.last = ++progress.written;
  for (const m of mistakes) letter.mistakes[m] = (letter.mistakes[m] ?? 0) + 1;
}

export const hasStar = (progress: Progress, char: string) => progress.letters[char]?.star ?? false;

export const familyDone = (progress: Progress, family: Family) => family.letters.every((c) => hasStar(progress, c));

/** New letters in teaching order, mixed with the old ones that most need another go. */
export function pickLetters(progress: Progress): MissionLetter[] {
  const available = FAMILIES.filter((f) => !progress.off.includes(f.planet)).flatMap((f) => f.letters);
  const urgency: Record<Standing, number> = { new: 0, 'needs work': 0, learning: 1, solid: 2 };
  const seen = available
    .filter((c) => progress.letters[c])
    .sort((a, b) => urgency[standing(progress, a)] - urgency[standing(progress, b)] || progress.letters[a].last - progress.letters[b].last);
  const unseen = available.filter((c) => !progress.letters[c]).slice(0, NEW_PER_MISSION);
  const picked = [...seen.slice(0, MISSION_SIZE - unseen.length), ...unseen];
  return Array.from({ length: MISSION_SIZE }, (_, i) => {
    const char = picked[i % picked.length];
    return { char, lesson: i < picked.length && standing(progress, char) !== 'solid' };
  });
}
