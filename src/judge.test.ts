import { describe, expect, test } from 'vitest';
import { parseStroke, type Point } from './geometry';
import { judgeStroke, Tracer, type Mistake } from './judge';
import { LETTERS } from './letters';

const all = Object.values(LETTERS);
const reversed = (points: Point[]) => [...points].reverse();
const path = (char: string, stroke = 0) => LETTERS[char].strokes[stroke].points;

/** Draws a whole letter from memory; returns the first mistake, or null. */
function write(char: string, strokes: Point[][]): Mistake | null {
  if (strokes.length !== LETTERS[char].strokes.length) return 'shape';
  const done: Point[][] = [];
  for (const drawn of strokes) {
    const mistake = judgeStroke(LETTERS[char], done, drawn);
    if (mistake) return mistake;
    done.push(drawn);
  }
  return null;
}

/** How a child might draw it: shaky, off to one side, and not quite the right size. */
const childlike = (width: number, height: number, shake: number, phase: number) => (points: Point[]) =>
  points.map((p, i) => ({
    x: 200 + p.x * width + shake * Math.sin(i / 3 + phase),
    y: 100 + (p.y - 100) * height + shake * Math.cos(i / 4 + phase),
  }));

const drawing = (char: string) => LETTERS[char].strokes.map((s) => s.points);

describe('writing from memory', () => {
  test.each(all.map((l) => l.char))('%s: a clean drawing passes', (char) => {
    expect(write(char, drawing(char))).toBeNull();
  });

  test.each(all.map((l) => l.char))('%s: shaky, shifted, wide, narrow, tall and short drawings pass', (char) => {
    for (const [width, height] of [[1, 1], [1.25, 1], [0.8, 1], [1, 1.1], [1, 0.88], [1.2, 0.9]])
      for (const phase of [0, 2, 4])
        expect(write(char, drawing(char).map(childlike(width, height, 3, phase)))).toBeNull();
  });

  test.each(all.flatMap((l) => l.strokes.flatMap((s, i) => (s.points.length > 1 ? [[l.char, i] as const] : []))))(
    '%s stroke %i: drawn backwards is a direction mistake',
    (char, index) => {
      const strokes = drawing(char);
      strokes[index] = reversed(strokes[index]);
      expect(write(char, strokes)).toBe('direction');
    },
  );

  test.each(all.filter((l) => l.strokes.length > 1).flatMap((l) => l.strokes.slice(1).map((_, i) => [l.char, i] as const)))(
    '%s: swapping stroke %i with the next one is an order mistake',
    (char, index) => {
      const strokes = drawing(char);
      [strokes[index], strokes[index + 1]] = [strokes[index + 1], strokes[index]];
      expect(write(char, strokes)).toBe('order');
    },
  );

  test('no letter is accepted as a different one', () => {
    const confused = all.flatMap((wanted) =>
      all.filter((drawn) => drawn !== wanted && write(wanted.char, drawing(drawn.char)) === null).map((drawn) => `${drawn.char} as ${wanted.char}`),
    );
    expect(confused).toEqual([]);
  });

  test.each(['O', 'Q', 'o'])('%s may start a little before or after the top, but not at the bottom', (char) => {
    const loop = path(char).slice(0, -1);
    const startingAt = (part: number) => {
      const i = Math.round(((part + 1) % 1) * loop.length);
      return [...loop.slice(i), ...loop.slice(0, i), loop[i]];
    };
    const judge = (drawn: Point[]) => judgeStroke(LETTERS[char], [], drawn);
    for (const part of [-0.1, -0.05, 0.05, 0.1]) {
      expect(judge(startingAt(part))).toBeNull();
      expect(judge(reversed(startingAt(part)))).toBe('direction');
    }
    expect(judge(startingAt(0.5))).not.toBeNull();
  });

  test.each(['b', 'p'])('%s: the belly may close anywhere from the middle of the stem to the ground', (char) => {
    const toGround = parseStroke(`M0 ${char === 'b' ? 0 : 50} L0 ${char === 'b' ? 100 : 150} L0 75 A 25 75 25 25 180 450 L0 100`);
    const toMiddle = parseStroke(`M0 ${char === 'b' ? 0 : 50} L0 ${char === 'b' ? 100 : 150} L0 75 A 25 75 25 25 180 540`);
    expect(write(char, [toGround])).toBeNull();
    expect(write(char, [toMiddle])).toBeNull();
  });

  test.each(['H', 'K', 'M', 'N'])('%s: a much wider or narrower letter passes', (char) => {
    for (const width of [0.7, 1.4]) expect(write(char, drawing(char).map(childlike(width, 1, 2, 0)))).toBeNull();
  });

  test('half a circle is a lift mistake', () => {
    for (const char of ['O', 'o']) expect(write(char, [path(char).slice(0, Math.round(path(char).length / 2))])).toBe('lift');
  });

  test('stopping early is a lift mistake', () => {
    expect(write('b', [path('l')])).toBe('lift');
    expect(write('d', [path('c')])).toBe('lift');
    expect(write('n', [path('i')])).toBe('lift');
  });

  test('the right shape in the wrong place is a start mistake', () => {
    expect(write('c', [path('c').map((p) => ({ x: p.x, y: p.y - 45 }))])).toBe('start');
  });

  test('a scribble or a tap is a shape mistake', () => {
    expect(write('o', [[{ x: 0, y: 60 }]])).toBe('shape');
    expect(write('l', [Array.from({ length: 60 }, (_, i) => ({ x: 25 * Math.sin(i), y: 50 + 25 * Math.cos(i * 1.7) }))])).toBe('shape');
  });
});

describe('tracing', () => {
  /** Traces with the pen; returns every event that is not null. */
  const trace = (tracer: Tracer, points: Point[]) => {
    const events = [tracer.down(points[0])];
    for (const p of points.slice(1)) events.push(tracer.move(p));
    events.push(tracer.up());
    return events.filter(Boolean);
  };

  test.each(all.map((l) => l.char))('%s: following the path finishes every stroke', (char) => {
    const tracer = new Tracer(LETTERS[char]);
    const shaky = childlike(1, 1, 4, 1);
    for (const s of LETTERS[char].strokes)
      expect(trace(tracer, shaky(s.points).map((p) => ({ ...p, x: p.x - 200 })))).toEqual(['done']);
    expect(tracer.finished).toBe(true);
  });

  test.each(all.flatMap((l) => l.strokes.flatMap((s, i) => (s.points.length > 1 ? [[l.char, i] as const] : []))))(
    '%s stroke %i: tracing backwards is a direction mistake',
    (char, index) => {
      const tracer = new Tracer(LETTERS[char]);
      for (let i = 0; i < index; i++) trace(tracer, path(char, i));
      expect(trace(tracer, reversed(path(char, index)))[0]).toBe('direction');
      expect(tracer.index).toBe(index);
    },
  );

  test.each(all.filter((l) => l.strokes.length > 1).map((l) => l.char))('%s: tracing the second stroke first is an order mistake', (char) => {
    expect(trace(new Tracer(LETTERS[char]), path(char, 1))[0]).toBe('order');
  });

  test('a fast pen with few samples still finishes', () => {
    expect(trace(new Tracer(LETTERS.l), [{ x: 0, y: 0 }, { x: 2, y: 55 }, { x: 0, y: 100 }])).toEqual(['done']);
  });

  test('lifting part way keeps the progress', () => {
    const tracer = new Tracer(LETTERS.b);
    const points = path('b');
    expect(trace(tracer, points.slice(0, 60))).toEqual([]);
    expect(trace(tracer, points.slice(58))).toEqual(['done']);
  });

  test('after lifting part way, a stroke can be started again', () => {
    const tracer = new Tracer(LETTERS.b);
    trace(tracer, path('b').slice(0, 40));
    expect(trace(tracer, path('b'))).toEqual(['done']);
  });

  test('coming back in the wrong place is reported and keeps the progress', () => {
    const tracer = new Tracer(LETTERS.b);
    trace(tracer, path('b').slice(0, 40));
    const { progress } = tracer;
    expect(tracer.down({ x: 90, y: 40 })).toBe('shape');
    expect(tracer.progress).toBe(progress);
  });

  test('a stroke the system cancels near its end is not finished', () => {
    const tracer = new Tracer(LETTERS.l);
    const almost = path('l').slice(0, -3);
    tracer.down(almost[0]);
    for (const p of almost) tracer.move(p);
    expect(tracer.up(true)).toBeNull();
    expect(tracer.index).toBe(0);
  });

  test('half of a short crossbar is not enough', () => {
    const tracer = new Tracer(LETTERS.t);
    trace(tracer, path('t'));
    expect(trace(tracer, path('t', 1).slice(0, 12))).toEqual([]);
  });

  test('starting nowhere near the letter is a start mistake', () => {
    expect(trace(new Tracer(LETTERS.l), [{ x: 90, y: 40 }])).toEqual(['start']);
  });
});
