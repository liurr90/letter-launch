import { expect, test } from 'vitest';
import { FAMILIES } from './letters';
import { familyDone, MISSION_SIZE, newProgress, pickLetters, record, standing } from './mission';

const chars = (progress = newProgress()) => pickLetters(progress).map((l) => l.char);

test('the first mission teaches two letters and repeats them', () => {
  expect(chars()).toEqual(['L', 'T', 'L', 'T', 'L']);
  expect(pickLetters(newProgress()).map((l) => l.lesson)).toEqual([true, true, false, false, false]);
});

test('later missions mix up to two new letters with old ones', () => {
  const progress = newProgress();
  for (const c of 'LTIF') record(progress, c, []);
  const mission = chars(progress);
  expect(mission).toHaveLength(MISSION_SIZE);
  expect(new Set(mission).size).toBe(5);
  expect(mission.filter((c) => !'LTIF'.includes(c)).sort()).toEqual(['E', 'H']);
});

test('letters that went wrong come back first, then the ones left longest', () => {
  const progress = newProgress();
  for (const c of 'LTIFEH') record(progress, c, []);
  record(progress, 'F', ['direction']);
  const review = chars(progress).filter((c) => 'LTIFEH'.includes(c));
  expect(review).toEqual(['F', 'L', 'T']);
});

test('three clean goes in a row make a letter solid, and a mistake undoes it', () => {
  const progress = newProgress();
  expect(standing(progress, 'L')).toBe('new');
  record(progress, 'L', []);
  record(progress, 'L', []);
  expect(standing(progress, 'L')).toBe('learning');
  record(progress, 'L', []);
  expect(standing(progress, 'L')).toBe('solid');
  expect(pickLetters(progress).find((l) => l.char === 'L')?.lesson).toBe(false);
  record(progress, 'L', ['order', 'order', 'shape']);
  expect(standing(progress, 'L')).toBe('needs work');
  expect(progress.letters.L.mistakes).toEqual({ order: 2, shape: 1 });
});

test('switched-off families are left out', () => {
  const progress = newProgress();
  progress.off = FAMILIES.map((f) => f.planet).filter((p) => p !== 'Saturn');
  expect(new Set(chars(progress))).toEqual(new Set(['c', 'o']));
});

test('a planet is reached once every letter has been written without help', () => {
  const progress = newProgress();
  for (const c of 'es') record(progress, c, []);
  record(progress, 'f', ['order']);
  const pluto = FAMILIES[8];
  expect(familyDone(progress, pluto)).toBe(false);
  record(progress, 'f', []);
  record(progress, 'f', ['order']);
  expect(familyDone(progress, pluto)).toBe(true);
});
