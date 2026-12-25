import { dist, pathLength, resample, type Point } from './geometry';
import type { Letter } from './letters';

/**
 * What went wrong with a stroke:
 *   start      right shape, wrong place on the writing lines
 *   direction  drawn backwards
 *   order      belongs to this letter, but not yet
 *   lift       the pencil came up before the stroke was finished
 *   shape      none of the above
 */
export type Mistake = 'start' | 'direction' | 'order' | 'lift' | 'shape';

// How forgiving the checks are, in letter units (the writing lines are 50 apart).
// Raise these if good attempts are turned down; lower them if sloppy ones get through.
const SHAPE_TOLERANCE = 6.5;
const END_TOLERANCE = 21;
/** Extra sideways room for wide or narrow letters, per unit of distance from the first strokes. */
const WIDTH_SLACK = 0.2;
const DOT_SIZE = 24;
const TRACE_TOLERANCE = 15;

/** How much wider, narrower, taller or shorter than the model a stroke may be. */
const MIN_SCALE = 0.65;
const MAX_SCALE = 1.5;

const SAMPLES = 40;

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
const middle = (points: Point[]) => mean(resample(points, SAMPLES).map((p) => p.x));

/** How far to the right of the model the child has written, going by one stroke. */
export const offsetOf = (drawn: Point[], model: Point[]) => middle(drawn) - middle(model);

/** Scales and moves the drawn values onto the model's, within the allowed size range. */
function fit(drawn: number[], model: number[]): number[] {
  const d = mean(drawn);
  const m = mean(model);
  const spread = mean(drawn.map((v) => (v - d) ** 2));
  const together = mean(drawn.map((v, i) => (v - d) * (model[i] - m)));
  // A stroke with no width (or height) has no size to correct on that axis.
  const scale = spread < 30 ? 1 : Math.min(1 / MIN_SCALE, Math.max(1 / MAX_SCALE, together / spread));
  return drawn.map((v) => (v - d) * scale + m);
}

/** Average gap between two paths when each is followed from start to end at its own pace. */
function pathGap(a: Point[], b: Point[]): number {
  const cost = a.map(() => new Array<number>(b.length).fill(Infinity));
  const band = 6;
  for (let i = 0; i < a.length; i++)
    for (let j = Math.max(0, i - band); j <= Math.min(b.length - 1, i + band); j++) {
      const before = i === 0 && j === 0 ? 0 : Math.min(cost[i - 1]?.[j] ?? Infinity, cost[i][j - 1] ?? Infinity, cost[i - 1]?.[j - 1] ?? Infinity);
      cost[i][j] = before + dist(a[i], b[j]);
    }
  return cost[a.length - 1][b.length - 1] / a.length;
}

function sameShape(drawn: Point[], model: Point[]): boolean {
  if (model.length === 1) return pathLength(drawn) <= DOT_SIZE;
  if (pathLength(drawn) < DOT_SIZE / 2) return false;
  const d = resample(drawn, SAMPLES);
  const m = resample(model, SAMPLES);
  const x = fit(d.map((p) => p.x), m.map((p) => p.x));
  const y = fit(d.map((p) => p.y), m.map((p) => p.y));
  return pathGap(x.map((value, i) => ({ x: value, y: y[i] })), m) <= SHAPE_TOLERANCE;
}

/** `offset` was measured at `anchor`, so the child's own letter width shows more the further a point is from there. */
function samePlace(drawn: Point[], model: Point[], offset: number, anchor = middle(model)): boolean {
  const near = (d: Point, m: Point) => {
    const sideways = Math.max(0, Math.abs(d.x - offset - m.x) - WIDTH_SLACK * Math.abs(m.x - anchor));
    return Math.hypot(sideways, d.y - m.y) <= END_TOLERANCE;
  };
  return near(drawn[0], model[0]) && near(drawn[drawn.length - 1], model[model.length - 1]);
}

/**
 * A closed loop like O has no fixed start, so turn it to begin where the child did, up to an eighth
 * of the way around from the top.
 */
function turnLoop(model: Point[], drawn: Point[]): Point[] {
  if (model.length === 1 || dist(model[0], model[model.length - 1]) > 1) return model;
  // Part of a loop sits off to one side, which would throw off where it seems to start.
  if (pathLength(drawn) < pathLength(model) * 0.75) return model;
  const start = { x: drawn[0].x - offsetOf(drawn, model), y: drawn[0].y };
  const loop = model.slice(0, -1);
  const reach = Math.round(loop.length / 8);
  let best = 0;
  for (let turn = -reach; turn <= reach; turn++) {
    const i = (turn + loop.length) % loop.length;
    if (dist(loop[i], start) < dist(loop[best], start)) best = i;
  }
  return [...loop.slice(best), ...loop.slice(0, best), loop[best]];
}

/**
 * Checks one stroke written from memory. `done` holds the strokes already accepted for this letter,
 * whose position tells us where the child is writing.
 */
export function judgeStroke(letter: Letter, done: Point[][], drawn: Point[]): Mistake | null {
  const models = letter.strokes.map(({ points }) => turnLoop(points, drawn));
  const model = models[done.length];
  const offset = (m: Point[]) => (done.length ? mean(done.map((d, i) => offsetOf(d, models[i]))) : offsetOf(drawn, m));
  const anchor = done.length ? mean(done.map((_, i) => middle(models[i]))) : undefined;
  const matches = (d: Point[], m: Point[]) => sameShape(d, m) && samePlace(d, m, offset(m), anchor);
  const backwards = [...drawn].reverse();

  if (matches(drawn, model)) return null;
  if (model.length > 1 && matches(backwards, model)) return 'direction';
  if (models.some((m) => m !== model && (matches(drawn, m) || matches(backwards, m)))) return 'order';
  // Two look-alike strokes swapped, as in H: the first one passed, so only the second looks misplaced.
  if (done.length === 1 && sameShape(done[0], model) && sameShape(drawn, models[0]) && samePlace(drawn, models[0], offsetOf(done[0], model)))
    return 'order';

  const part = model.slice(0, Math.round(pathLength(drawn) / (pathLength(model) / (model.length - 1))) + 1);
  if (part.length > model.length / 4 && part.length < model.length && matches(drawn, part)) return 'lift';
  return sameShape(drawn, model) ? 'start' : 'shape';
}

/** Follows the pen along a letter that is shown on screen, one stroke at a time. */
export class Tracer {
  /** The stroke being traced, and how many of its points have been covered. */
  index = 0;
  progress = 0;
  private pen: Point | null = null;

  constructor(private letter: Letter) {}

  get finished() {
    return this.index === this.letter.strokes.length;
  }

  private get path() {
    return this.letter.strokes[this.index].points;
  }

  down(p: Point): Mistake | 'done' | null {
    if (this.finished) return null;
    const path = this.path;
    if (dist(p, path[this.progress]) <= TRACE_TOLERANCE) {
      this.pen = p;
      return path.length === 1 ? this.next() : null;
    }
    if (this.progress > 0) {
      if (dist(p, path[0]) > TRACE_TOLERANCE) return 'shape';
      this.progress = 0;
      this.pen = p;
      return null;
    }
    if (dist(p, path[path.length - 1]) <= TRACE_TOLERANCE) return 'direction';
    return this.startsLaterStroke(p) ? 'order' : 'start';
  }

  move(p: Point): Mistake | 'done' | null {
    // Fast strokes leave wide gaps between samples, so walk along the line between them.
    const from = this.pen;
    if (!from) return null;
    const steps = Math.ceil(dist(from, p) / 2);
    for (let i = 1; i <= steps; i++) {
      const at = { x: from.x + ((p.x - from.x) * i) / steps, y: from.y + ((p.y - from.y) * i) / steps };
      const event = this.step(at);
      if (event) return event;
    }
    this.pen = p;
    return null;
  }

  up(cancelled = false): 'done' | null {
    if (!this.pen) return null;
    this.pen = null;
    if (cancelled) return null;
    // Stopping just short of the end is good enough.
    const { length } = this.path;
    return this.progress >= length - 1 - Math.min(TRACE_TOLERANCE / 2, length / 5) ? this.next() : null;
  }

  private step(p: Point): Mistake | 'done' | null {
    const path = this.path;
    // Only look a little way ahead, so a path that doubles back is followed in order.
    let nearest = this.progress;
    for (let i = this.progress; i < path.length && i <= this.progress + 10; i++)
      if (dist(p, path[i]) < dist(p, path[nearest])) nearest = i;
    if (dist(p, path[nearest]) <= TRACE_TOLERANCE) {
      this.progress = nearest;
      return nearest === path.length - 1 ? this.next() : null;
    }
    this.pen = null;
    if (this.progress > path.length / 2) return 'shape';
    this.progress = 0;
    if (path.some((q) => dist(p, q) <= TRACE_TOLERANCE)) return 'direction';
    return this.letter.strokes.slice(this.index + 1).some((s) => s.points.some((q) => dist(p, q) <= TRACE_TOLERANCE)) ? 'order' : 'shape';
  }

  private startsLaterStroke(p: Point) {
    return this.letter.strokes.slice(this.index + 1).some((s) => dist(p, s.points[0]) <= TRACE_TOLERANCE);
  }

  private next(): 'done' {
    this.pen = null;
    this.index++;
    this.progress = 0;
    return 'done';
  }
}
