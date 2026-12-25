import { dist, STEP, type Point } from './geometry';
import type { Letter } from './letters';

/** Where letter units land on the canvas: pixels = units * scale + (x, y). */
export interface View {
  scale: number;
  x: number;
  y: number;
}

const TOP = -28;
const BOTTOM = 172;

export function bounds(letter: Letter) {
  const xs = letter.strokes.flatMap((s) => s.points.map((p) => p.x));
  return { left: Math.min(...xs), right: Math.max(...xs) };
}

/** Fits the letter, centred, with the writing lines filling the height. */
export function viewFor(letter: Letter, width: number, height: number): View {
  const { left, right } = bounds(letter);
  const scale = Math.min(height / (BOTTOM - TOP), width / (right - left + 60));
  return { scale, x: width / 2 - ((left + right) / 2) * scale, y: height / 2 - ((TOP + BOTTOM) / 2) * scale };
}

/** Clears the canvas, sized for sharp drawing, and returns its context, working in CSS pixels. */
export function sizeCanvas(canvas: HTMLCanvasElement, width: number, height: number): CanvasRenderingContext2D {
  const ratio = devicePixelRatio;
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return ctx;
}

/** Gets an on-screen canvas ready to draw on. */
export function prepare(canvas: HTMLCanvasElement) {
  const { clientWidth: width, clientHeight: height } = canvas;
  return { ctx: sizeCanvas(canvas, width, height), width, height };
}

/** Runs `paint` with letter units as the drawing coordinates. */
export function inLetterUnits(ctx: CanvasRenderingContext2D, view: View, paint: () => void) {
  ctx.save();
  ctx.translate(view.x, view.y);
  ctx.scale(view.scale, view.scale);
  paint();
  ctx.restore();
}

/** Sky, middle and ground lines across the whole board. */
export function drawLines(ctx: CanvasRenderingContext2D, view: View, width: number) {
  const line = (units: number, color: string, dash: number[] = []) => {
    const y = units * view.scale + view.y;
    ctx.beginPath();
    ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  line(0, '#6db7f2');
  line(50, '#b9b4d8', [14, 12]);
  line(100, '#58b368');
}

export function drawPath(ctx: CanvasRenderingContext2D, points: Point[], color: string | CanvasGradient, width: number) {
  if (!points.length) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (const p of points) ctx.lineTo(p.x, p.y);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

export function drawLetter(ctx: CanvasRenderingContext2D, letter: Letter, color: string, width: number) {
  for (const s of letter.strokes) drawPath(ctx, s.points, color, width);
}

export function drawDot(ctx: CanvasRenderingContext2D, p: Point, radius: number, color: string) {
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

const heading = (points: Point[], i: number) => {
  const a = points[Math.max(0, i - 1)];
  const b = points[Math.min(points.length - 1, i + 1)];
  return Math.atan2(b.y - a.y, b.x - a.x);
};

/** Whether the stroke passes this point again going the other way, like the stem of n. */
const doublesBack = (points: Point[], i: number) =>
  points.some((p, j) => Math.abs(i - j) > 3 && dist(p, points[i]) < 3 && Math.cos(heading(points, i) - heading(points, j)) < -0.9);

export function drawArrows(ctx: CanvasRenderingContext2D, points: Point[], color: string) {
  const every = Math.round(24 / STEP);
  for (let i = Math.min(every, points.length - 2); i > 0 && i < points.length; i += every) {
    ctx.save();
    ctx.translate(points[i].x, points[i].y);
    ctx.rotate(heading(points, i));
    // Keep to one side, so the arrows going up and coming down don't overlap.
    if (doublesBack(points, i)) ctx.translate(0, 5);
    ctx.beginPath();
    ctx.moveTo(-2.5, -4);
    ctx.lineTo(3, 0);
    ctx.lineTo(-2.5, 4);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }
}

function drawNumber(ctx: CanvasRenderingContext2D, p: Point, text: string) {
  drawDot(ctx, p, 6.5, '#1f9d55');
  ctx.fillStyle = '#fff';
  ctx.font = '700 9px ui-rounded, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, p.x, p.y + 0.5);
}

/** The whole letter with every stroke numbered at its start and marked with arrows. */
export function drawNumbered(ctx: CanvasRenderingContext2D, letter: Letter) {
  drawLetter(ctx, letter, '#c9d3f5', 11);
  for (const s of letter.strokes) drawArrows(ctx, s.points, '#3451b2');
  const placed: Point[] = [];
  letter.strokes.forEach((s, i) => {
    // Slide a number along its stroke when another stroke starts in the same place.
    const spot = s.points.find((p) => placed.every((q) => dist(p, q) >= 14)) ?? s.points[0];
    placed.push(spot);
    drawNumber(ctx, spot, String(i + 1));
  });
}

/** The start dot, pulsing, with the stroke's number in it. */
export function drawStart(ctx: CanvasRenderingContext2D, p: Point, number: number, now: number) {
  drawDot(ctx, p, 9 + 2.5 * Math.sin(now / 180), 'rgba(31, 157, 85, 0.3)');
  drawNumber(ctx, p, String(number));
}

export function drawRocket(ctx: CanvasRenderingContext2D, points: Point[], i: number) {
  ctx.save();
  ctx.translate(points[i].x, points[i].y);
  // The emoji already points up and to the right.
  ctx.rotate(points.length > 1 ? heading(points, i) + Math.PI / 4 : 0);
  ctx.font = '22px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🚀', 0, 0);
  ctx.restore();
}

/** Clouds that slide in from both sides; `cover` runs from 0 (gone) to 1 (closed). */
export function drawClouds(ctx: CanvasRenderingContext2D, width: number, height: number, cover: number) {
  if (cover <= 0) return;
  const size = height / 4;
  for (const side of [-1, 1])
    for (let row = 0; row < 6; row++) {
      const edge = width / 2 + side * (1 - cover) * (width / 2 + size * 1.5);
      for (let puff = 0; puff * size * 0.8 < width / 2 + size; puff++)
        drawDot(ctx, { x: edge + side * puff * size * 0.8, y: (row * height) / 5 }, size * (0.8 + 0.2 * ((row + puff) % 2)), (row + puff) % 2 ? '#e8edfb' : '#f7f9ff');
    }
}
