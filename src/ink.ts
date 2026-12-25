import type { Point } from './geometry';

export interface Pen {
  down(p: Point): void;
  move(p: Point): void;
  /** `cancelled` means the system took the stroke away, so it was not really finished. */
  up(cancelled: boolean): void;
  /** A finger touched the page while only the Pencil is allowed. */
  finger(): void;
}

/** Sends one stroke at a time from the canvas to `pen`, in CSS pixels from its top left corner. */
export function watchPen(canvas: HTMLCanvasElement, pen: Pen, fingerAllowed: () => boolean) {
  let active: number | null = null;

  const at = (e: PointerEvent): Point => {
    const box = canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };

  canvas.addEventListener('pointerdown', (e) => {
    // The Pencil takes over from a palm or finger that is already down. There is only one Pencil, so it
    // also replaces a stroke of its own whose end never arrived, for example after a system gesture.
    if (active !== null && e.pointerType === 'pen') pen.up(true);
    else if (active !== null) return;
    // A palm resting on the glass arrives as touch, so it is ignored unless fingers are allowed.
    if (e.pointerType === 'touch' && !fingerAllowed()) return pen.finger();
    active = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    pen.down(at(e));
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === active) pen.move(at(e));
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    canvas.addEventListener(type, (e) => {
      if (e.pointerId !== active) return;
      active = null;
      pen.up(type !== 'pointerup');
    });

  // iPadOS otherwise treats Pencil strokes as Scribble handwriting or scrolling and drops them.
  for (const type of ['touchstart', 'touchmove'] as const)
    canvas.addEventListener(type, (e) => e.preventDefault(), { passive: false });
}
