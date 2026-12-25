import {
  bounds, drawArrows, drawClouds, drawDot, drawLetter, drawLines, drawNumbered, drawPath, drawRocket, drawStart,
  inLetterUnits, prepare, sizeCanvas, viewFor, type View,
} from './draw';
import { pathLength, type Point } from './geometry';
import { watchPen } from './ink';
import { judgeStroke, offsetOf, Tracer, type Mistake } from './judge';
import { isCapital, LETTERS, type Letter } from './letters';
import type { MissionLetter } from './mission';
import { say, starSound, stopTalking, strokeSound } from './sound';

const HINTS: Record<Mistake, string> = {
  start: 'Watch where this one starts.',
  direction: 'Let’s go the other way. Watch.',
  order: 'That part comes later. Watch this one first.',
  lift: 'Keep your pencil down until the end. Watch.',
  shape: 'Almost! Watch one more time.',
};

/** After this many misses on a letter the start dot and arrows come back... */
const MISSES_BEFORE_HELP = 2;
/** ...and after this many it is traced instead, so nobody gets stuck. */
const MISSES_BEFORE_TRACING = 5;

/** Marks shorter than this are the pencil resting on the page, unless the letter has a dot. */
const TAP_LENGTH = 6;

const INK_WIDTH = 7;
const PATH_WIDTH = 13;
const COMET_COLORS = ['#ff5d8f', '#ff9f1c', '#7b5cff'];

type Paint = (ctx: CanvasRenderingContext2D, view: View, size: { width: number; height: number }, now: number) => void;
type PenEvents = { down(p: Point): void; move(p: Point): void; up(cancelled: boolean): void };

export interface Board {
  canvas: HTMLCanvasElement;
  caption: HTMLElement;
  fingerAllowed: () => boolean;
}

export const nameOf = (char: string) => `${isCapital(char) ? 'capital' : 'lowercase'} ${char.toUpperCase()}`;

/** Runs the lessons on one canvas. Everything it awaits stops for good when `quit` is called. */
export class Game {
  private paint: Paint = () => {};
  private letter = LETTERS.L;
  private pen: PenEvents | null = null;
  private view: View = { scale: 1, x: 0, y: 0 };
  private stop!: (reason: unknown) => void;
  private stopped = new Promise<never>((_, reject) => (this.stop = reject));
  private frame = 0;

  constructor(private board: Board) {
    this.stopped.catch(() => {});
    const toLetter = (p: Point) => ({ x: (p.x - this.view.x) / this.view.scale, y: (p.y - this.view.y) / this.view.scale });
    let pencilSeen = false;
    // A stroke that starts just before the board is ready is kept, and handed over once it is.
    let early: Point[] = [];
    const handOver = () => {
      if (!this.pen || !early.length) return;
      const [first, ...rest] = early;
      early = [];
      this.pen.down(first);
      for (const p of rest) this.pen?.move(p);
    };
    watchPen(
      board.canvas,
      {
        down: (p) => {
          pencilSeen = true;
          early = [toLetter(p)];
          handOver();
        },
        move: (p) => {
          handOver();
          if (early.length) early.push(toLetter(p));
          else this.pen?.move(toLetter(p));
        },
        up: (cancelled) => {
          handOver();
          early = [];
          this.pen?.up(cancelled);
        },
        finger: () => {
          if (!pencilSeen) board.caption.textContent = 'Use your Pencil! (Grown-ups can switch on finger writing.)';
        },
      },
      board.fingerAllowed,
    );
    const loop = (now: number) => {
      const { ctx, width, height } = prepare(board.canvas);
      if (width && height) {
        this.view = viewFor(this.letter, width, height);
        this.paint(ctx, this.view, { width, height }, now);
      }
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  quit() {
    cancelAnimationFrame(this.frame);
    this.pen = null;
    stopTalking();
    this.stop(new Error('quit'));
  }

  /** Teaches one letter. Returns the mistakes made while writing it from memory. */
  async play({ char, lesson }: MissionLetter, turn: number): Promise<Mistake[]> {
    this.letter = LETTERS[char];
    this.paint = (ctx, view, { width }) => drawLines(ctx, view, width);
    await this.tell(`Let’s write ${nameOf(char)}.`);
    await this.watch();
    if (lesson) await (turn % 2 ? this.comet() : this.porthole());
    return this.memory();
  }

  private until<T>(promise: Promise<T>): Promise<T> {
    return Promise.race([promise, this.stopped]);
  }

  private tell(text: string) {
    this.board.caption.textContent = text;
    return this.until(say(text));
  }

  private pause = (ms: number) => this.until(new Promise<void>((resolve) => setTimeout(resolve, ms)));

  /** Calls `step` with 0 to 1 over the given time. */
  private animate(ms: number, step: (t: number) => void): Promise<void> {
    return this.until(
      new Promise((resolve) => {
        const start = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, Math.max(0, (now - start) / ms));
          step(t);
          if (t < 1) requestAnimationFrame(tick);
          else resolve();
        };
        requestAnimationFrame(tick);
      }),
    );
  }

  /** The rocket flies one stroke while its cue is spoken, on top of whatever `under` paints. */
  private async fly(index: number, under: Paint, offset = 0) {
    const { points, cue } = this.letter.strokes[index];
    let at = 0;
    this.paint = (ctx, view, size, now) => {
      under(ctx, view, size, now);
      inLetterUnits(ctx, view, () => {
        ctx.translate(offset, 0);
        drawPath(ctx, points.slice(0, at + 1), '#3451b2', INK_WIDTH);
        drawArrows(ctx, points, '#8fa3e8');
        drawStart(ctx, points[0], index + 1, now);
        drawRocket(ctx, points, at);
      });
    };
    const flight = this.animate(Math.max(900, points.length * 28), (t) => (at = Math.round(t * (points.length - 1))));
    await Promise.all([flight, this.tell(cue)]);
  }

  private async watch() {
    for (let i = 0; i < this.letter.strokes.length; i++) {
      await this.fly(i, (ctx, view, { width }) => {
        drawLines(ctx, view, width);
        inLetterUnits(ctx, view, () => {
          drawLetter(ctx, this.letter, '#e3e7f7', PATH_WIDTH);
          for (const s of this.letter.strokes.slice(0, i)) drawPath(ctx, s.points, '#3451b2', INK_WIDTH);
        });
      });
      await this.pause(300);
    }
  }

  /** Mini-game: wipe the steam off a window along the letter. */
  private async porthole() {
    const fog = document.createElement('canvas');
    await this.trace('The window is foggy! Wipe along the letter.', true, (ctx, view, { width, height }, _, tracer) => {
      paintSpace(ctx, width, height);
      const steam = sizeCanvas(fog, width, height);
      steam.fillStyle = 'rgba(214, 226, 240, 0.93)';
      steam.fillRect(0, 0, width, height);
      drawLines(steam, view, width);
      inLetterUnits(steam, view, () => {
        drawLetter(steam, this.letter, '#ffffff', PATH_WIDTH + 5);
        steam.globalCompositeOperation = 'destination-out';
        for (const done of tracedPaths(this.letter, tracer)) drawPath(steam, done, '#000', PATH_WIDTH + 5);
      });
      ctx.drawImage(fog, 0, 0, width, height);
    });
  }

  /** Mini-game: go over the letter three times, with fewer clues each time. */
  private async comet() {
    const clues = ['#e3e7f7', '#eceff9', '#f4f5fb'];
    const words = ['Fly the comet along the letter.', 'Again, with a new color!', 'One more. Can you still find the way?'];
    for (let round = 0; round < 3; round++)
      await this.trace(words[round], round === 0, (ctx, view, { width }, _, tracer) => {
        drawLines(ctx, view, width);
        inLetterUnits(ctx, view, () => {
          drawLetter(ctx, this.letter, clues[round], PATH_WIDTH);
          for (const done of tracedPaths(this.letter, tracer)) drawPath(ctx, done, COMET_COLORS[round], INK_WIDTH);
        });
      });
    this.paint = (ctx, view, { width }) => {
      drawLines(ctx, view, width);
      inLetterUnits(ctx, view, () => COMET_COLORS.forEach((color, i) => drawLetter(ctx, this.letter, color, PATH_WIDTH - i * 4)));
    };
    await this.tell('You made a rainbow!');
  }

  /** Traces the letter once, replaying any stroke that starts wrong, goes the wrong way or comes too early. */
  private async trace(
    intro: string,
    arrows: boolean,
    background: (...args: [...Parameters<Paint>, tracer: Tracer]) => void,
  ) {
    const tracer = new Tracer(this.letter);
    const under: Paint = (...args) => background(...args, tracer);
    const scene: Paint = (ctx, view, size, now) => {
      under(ctx, view, size, now);
      if (tracer.finished) return;
      const { points } = this.letter.strokes[tracer.index];
      inLetterUnits(ctx, view, () => {
        if (arrows) drawArrows(ctx, points, '#3451b2');
        if (tracer.progress === 0) return drawStart(ctx, points[0], tracer.index + 1, now);
        drawDot(ctx, points[tracer.progress], 9 + 2 * Math.sin(now / 150), 'rgba(255, 201, 60, 0.45)');
        drawDot(ctx, points[tracer.progress], 6, '#ffc93c');
      });
    };
    this.paint = scene;
    void this.tell(intro).catch(() => {});
    while (!tracer.finished) {
      const event = await this.nextTraceEvent(tracer);
      if (event === 'done') strokeSound();
      else if (tracer.progress > 0) void this.tell('Come back to the yellow light and keep going.').catch(() => {});
      else {
        await this.tell(HINTS[event]);
        await this.fly(tracer.index, under);
        this.paint = scene;
        this.board.caption.textContent = 'Your turn!';
      }
    }
    await this.pause(500);
  }

  private nextTraceEvent(tracer: Tracer): Promise<Mistake | 'done'> {
    return this.until(
      new Promise((resolve) => {
        const report = (event: Mistake | 'done' | null) => {
          if (!event) return;
          this.pen = null;
          resolve(event);
        };
        this.pen = { down: (p) => report(tracer.down(p)), move: (p) => report(tracer.move(p)), up: (cancelled) => report(tracer.up(cancelled)) };
      }),
    );
  }

  private nextStroke(live: (points: Point[]) => void): Promise<Point[]> {
    return this.until(
      new Promise((resolve) => {
        let points: Point[] = [];
        this.pen = {
          down: (p) => live((points = [p])),
          move: (p) => {
            if (points.length) points.push(p);
          },
          up: (cancelled) => {
            if (cancelled) live((points = []));
            else if (points.length) {
              this.pen = null;
              resolve(points);
            }
          },
        };
      }),
    );
  }

  /** Clouds hide the letter; it is written on the empty lines, then compared with the model. */
  private async memory(): Promise<Mistake[]> {
    const { letter } = this;
    const mistakes: Mistake[] = [];
    const done: Point[][] = [];
    let current: Point[] = [];
    let fade = 1;
    let cover = 0;
    let model = true;

    const lines: Paint = (ctx, view, { width }) => {
      drawLines(ctx, view, width);
      inLetterUnits(ctx, view, () => {
        for (const s of done) drawPath(ctx, s, '#22264d', INK_WIDTH);
      });
    };
    /** Where the model belongs, given where the child has been writing. */
    const offset = () => (done.length ? done.reduce((sum, d, i) => sum + offsetOf(d, letter.strokes[i].points), 0) / done.length : 0);
    const scene: Paint = (ctx, view, size, now) => {
      lines(ctx, view, size, now);
      inLetterUnits(ctx, view, () => {
        if (model) drawNumbered(ctx, letter);
        else if (mistakes.length >= MISSES_BEFORE_HELP && done.length < letter.strokes.length) {
          ctx.save();
          ctx.translate(offset(), 0);
          drawArrows(ctx, letter.strokes[done.length].points, '#8fa3e8');
          drawStart(ctx, letter.strokes[done.length].points[0], done.length + 1, now);
          ctx.restore();
        }
        ctx.globalAlpha = fade;
        drawPath(ctx, current, '#22264d', INK_WIDTH);
      });
      drawClouds(ctx, size.width, size.height, cover);
    };

    this.paint = scene;
    await this.tell('Look carefully. Here come the clouds!');
    await this.animate(900, (t) => (cover = t));
    model = false;
    void this.tell(`Now write ${nameOf(letter.char)} all by yourself.`).catch(() => {});
    // Writing can start while the clouds are still opening.
    void this.animate(900, (t) => (cover = 1 - t)).catch(() => {});

    const hasDot = letter.strokes.some((s) => s.points.length === 1);
    while (done.length < letter.strokes.length) {
      const drawn = await this.nextStroke((points) => (current = points));
      if (!hasDot && pathLength(drawn) < TAP_LENGTH) {
        current = [];
        continue;
      }
      const mistake = judgeStroke(letter, done, drawn);
      if (!mistake) {
        done.push(drawn);
        current = [];
        strokeSound();
        continue;
      }
      mistakes.push(mistake);
      await Promise.all([this.tell(HINTS[mistake]), this.animate(700, (t) => (fade = 1 - t))]);
      current = [];
      fade = 1;
      if (mistakes.length >= MISSES_BEFORE_TRACING) {
        await this.trace('Let’s do this one together. Trace it.', true, (ctx, view, { width }, _, tracer) => {
          drawLines(ctx, view, width);
          inLetterUnits(ctx, view, () => {
            drawLetter(ctx, letter, '#e3e7f7', PATH_WIDTH);
            for (const path of tracedPaths(letter, tracer)) drawPath(ctx, path, '#3451b2', INK_WIDTH);
          });
        });
        return mistakes;
      }
      await this.fly(done.length, lines, offset());
      this.paint = scene;
      this.board.caption.textContent = 'Your turn!';
    }

    await this.compare(lines, offset(), !mistakes.length);
    return mistakes;
  }

  private async compare(lines: Paint, offset: number, clean: boolean) {
    const { left, right } = bounds(this.letter);
    const start = performance.now();
    this.paint = (ctx, view, size, now) => {
      inLetterUnits(ctx, view, () => {
        ctx.translate(offset, 0);
        drawLetter(ctx, this.letter, '#ffe08a', PATH_WIDTH + 3);
      });
      lines(ctx, view, size, now);
      if (!clean) return;
      const t = (now - start) / 1200;
      inLetterUnits(ctx, view, () => {
        ctx.translate((left + right) / 2 + offset, 50);
        ctx.font = '16px sans-serif';
        ctx.globalAlpha = Math.max(0, 1 - t / 1.5);
        for (let i = 0; i < 10; i++) ctx.fillText('⭐', Math.cos(i * 0.63) * 80 * t, Math.sin(i * 0.63) * 80 * t);
      });
    };
    if (clean) starSound();
    await this.tell(clean ? 'You did it all by yourself! A star!' : 'You kept going, and you got it!');
    await this.pause(900);
  }
}

function tracedPaths(letter: Letter, tracer: Tracer): Point[][] {
  const done = letter.strokes.slice(0, tracer.index).map((s) => s.points);
  if (!tracer.finished && tracer.progress > 0) done.push(letter.strokes[tracer.index].points.slice(0, tracer.progress + 1));
  return done;
}

function paintSpace(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const sky = ctx.createLinearGradient(0, 0, width, height);
  sky.addColorStop(0, '#2b1055');
  sky.addColorStop(0.5, '#7b2ff7');
  sky.addColorStop(1, '#f107a3');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  for (let i = 0; i < 160; i++) drawDot(ctx, { x: (i * 137.5) % width, y: (i * 89.3) % height }, 1.5 + (i % 3), '#fff8d6');
}
