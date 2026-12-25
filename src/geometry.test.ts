import { expect, test } from 'vitest';
import { dist, parseStroke, pathLength, resample } from './geometry';

test('a line is sampled evenly from end to end', () => {
  const points = parseStroke('M0 0 L0 100');
  expect(points).toHaveLength(51);
  expect(points[0]).toEqual({ x: 0, y: 0 });
  expect(points[50]).toEqual({ x: 0, y: 100 });
  for (let i = 1; i < points.length; i++) expect(dist(points[i - 1], points[i])).toBeCloseTo(2);
});

test('a falling angle curves back, like c', () => {
  const points = parseStroke('A 50 50 50 50 270 -90');
  expect(points[0].y).toBeCloseTo(0);
  expect(points[Math.round(points.length / 4)].x).toBeLessThan(5);
  expect(pathLength(points)).toBeCloseTo(100 * Math.PI, -1);
});

test('a lone M is a dot', () => {
  expect(parseStroke('M5 30')).toEqual([{ x: 5, y: 30 }]);
});

test('resampling a dot repeats it', () => {
  expect(resample([{ x: 1, y: 2 }], 3)).toHaveLength(3);
});
