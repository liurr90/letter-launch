import { drawLines, drawNumbered, inLetterUnits, prepare, viewFor } from './draw';
import { Game, nameOf } from './game';
import type { Mistake } from './judge';
import { FAMILIES, LETTERS } from './letters';
import { familyDone, hasStar, newProgress, pickLetters, record, standing, type Progress } from './mission';
import { setMuted, wakeSound } from './sound';
import { load, save } from './storage';

const MISTAKE_NAMES: Record<Mistake, string> = {
  start: 'starting place',
  direction: 'direction',
  order: 'stroke order',
  lift: 'lifting too soon',
  shape: 'shape',
};
const HOLD_MS = 2000;

let progress: Progress = load();
setMuted(progress.muted);

const app = document.querySelector<HTMLElement>('#app')!;

function show(name: string, html: string) {
  app.className = name;
  app.innerHTML = html;
  app.scrollTop = 0;
}

const find = <T extends HTMLElement>(selector: string) => app.querySelector<T>(selector)!;

/** Draws the numbered letter on every canvas that names one. */
function fillLetterCards() {
  for (const canvas of app.querySelectorAll<HTMLCanvasElement>('canvas[data-letter]')) {
    const letter = LETTERS[canvas.dataset.letter!];
    const { ctx, width, height } = prepare(canvas);
    const view = viewFor(letter, width, height);
    drawLines(ctx, view, width);
    inLetterUnits(ctx, view, () => drawNumbered(ctx, letter));
  }
}

export function showMap() {
  const planets = FAMILIES.map((family) => {
    const stars = family.letters.filter((c) => hasStar(progress, c)).length;
    const state = progress.off.includes(family.planet) ? 'off' : familyDone(progress, family) ? 'done' : '';
    return `
      <li class="planet ${state}" style="--color: ${family.color}; --part: ${stars / family.letters.length}">
        <div class="ring"><div class="ball">${state === 'done' ? '🚩' : ''}</div></div>
        <strong>${family.planet}</strong>
        <span>${family.letters.map((c) => `<b class="${hasStar(progress, c) ? 'star' : ''}">${c}</b>`).join('')}</span>
      </li>`;
  }).join('');
  show(
    'map',
    `<h1>Letter Launch</h1>
     <ul class="planets">${planets}</ul>
     <button class="launch">🚀 Launch!</button>
     <button class="grownups">Grown-ups: press and hold</button>`,
  );
  const gate = find('.grownups');
  let timer = 0;
  find('.launch').onclick = () => {
    clearTimeout(timer);
    wakeSound();
    void fly();
  };
  gate.onpointerdown = () => {
    gate.classList.add('holding');
    clearTimeout(timer);
    timer = window.setTimeout(showGrownUps, HOLD_MS);
  };
  gate.onpointerup = gate.onpointerleave = gate.onpointercancel = () => {
    gate.classList.remove('holding');
    clearTimeout(timer);
  };
}

async function fly() {
  const letters = pickLetters(progress);
  const before = FAMILIES.filter((f) => familyDone(progress, f));
  show(
    'mission',
    `<header>
       <button class="leave" aria-label="Back to the star map">✕</button>
       <p class="caption" aria-live="polite"></p>
       <div class="fuel" aria-label="Fuel">${letters.map(() => '<i></i>').join('')}</div>
     </header>
     <canvas class="board"></canvas>`,
  );
  const game = new Game({ canvas: find('canvas'), caption: find('.caption'), fingerAllowed: () => progress.finger });
  find('.leave').onclick = () => {
    game.quit();
    showMap();
  };
  for (const [i, letter] of letters.entries()) {
    // Leaving the mission stops the game, which ends this loop here.
    const mistakes = await game.play(letter, i).catch((reason) => {
      if (reason instanceof Error && reason.message === 'quit') return null;
      throw reason;
    });
    if (!mistakes) return;
    record(progress, letter.char, mistakes);
    save(progress);
    app.querySelectorAll('.fuel i')[i].classList.add('full');
  }
  game.quit();
  progress.missions++;
  save(progress);
  showLanding(
    [...new Set(letters.map((l) => l.char))],
    FAMILIES.filter((f) => familyDone(progress, f) && !before.includes(f)).map((f) => f.planet),
  );
}

function showLanding(chars: string[], planets: string[]) {
  show(
    'landing',
    `<h1>${planets.length ? `You reached ${planets.join(' and ')}! 🚩` : 'Mission complete! 🚀'}</h1>
     <p>Now write these with a real pencil on paper.</p>
     <div class="cards">${chars.map((c) => `<canvas data-letter="${c}" role="img" aria-label="${nameOf(c)}"></canvas>`).join('')}</div>
     <button class="launch">Back to the stars</button>`,
  );
  fillLetterCards();
  find('.launch').onclick = showMap;
}

function showGrownUps() {
  const seen = Object.entries(progress.letters);
  const trouble = seen
    .filter(([c]) => standing(progress, c) === 'needs work')
    .map(([c, { mistakes }]) => {
      const list = Object.entries(mistakes).sort((a, b) => b[1] - a[1]);
      return `<li><b>${c}</b> ${list.map(([m, n]) => `${MISTAKE_NAMES[m as Mistake]} (${n})`).join(', ')}</li>`;
    });
  const families = FAMILIES.map(
    (f) => `
      <li>
        <label><input type="checkbox" value="${f.planet}" ${progress.off.includes(f.planet) ? '' : 'checked'}> ${f.label}</label>
        <span>${f.letters.map((c) => `<b class="${standing(progress, c).replace(' ', '-')}">${c}</b>`).join('')}</span>
      </li>`,
  ).join('');
  show(
    'grownups-page',
    `<header><h1>For grown-ups</h1><button class="back">Done</button></header>
     <section>
       <h2>Progress</h2>
       <p>${progress.missions} mission${progress.missions === 1 ? '' : 's'} finished. Untick a group to leave it out.</p>
       <p class="key"><b class="new">a</b> not tried <b class="needs-work">a</b> needs work <b class="learning">a</b> learning <b class="solid">a</b> solid (3 clean in a row)</p>
       <ul class="families">${families}</ul>
     </section>
     <section>
       <h2>Needs work</h2>
       ${trouble.length ? `<p>All the mistakes made so far when writing from memory.</p><ul class="trouble">${trouble.join('')}</ul>` : '<p>Nothing right now.</p>'}
     </section>
     <section>
       <h2>Settings</h2>
       <label><input type="checkbox" class="finger" ${progress.finger ? 'checked' : ''}> Allow finger writing (a resting palm may leave marks)</label>
       <label><input type="checkbox" class="muted" ${progress.muted ? 'checked' : ''}> Mute the voice and sounds</label>
       <button class="reset">Erase all progress</button>
     </section>
     <section>
       <h2>Stroke order</h2>
       <p>This is how the app teaches each letter. If school teaches one differently, follow school.</p>
       <div class="cards">${FAMILIES.flatMap((f) => f.letters)
         .sort()
         .map((c) => `<canvas data-letter="${c}" role="img" aria-label="${nameOf(c)}"></canvas>`)
         .join('')}</div>
     </section>`,
  );
  fillLetterCards();
  find('.back').onclick = showMap;

  const boxes = [...app.querySelectorAll<HTMLInputElement>('.families input')];
  /** At least one group has to stay on. */
  const lockLast = () => {
    const on = boxes.filter((b) => b.checked);
    for (const b of boxes) b.disabled = on.length === 1 && b.checked;
  };
  lockLast();
  for (const box of boxes)
    box.onchange = () => {
      progress.off = boxes.filter((b) => !b.checked).map((b) => b.value);
      save(progress);
      lockLast();
    };
  find('.finger').onchange = (e) => {
    progress.finger = (e.target as HTMLInputElement).checked;
    save(progress);
  };
  find('.muted').onchange = (e) => {
    progress.muted = (e.target as HTMLInputElement).checked;
    setMuted(progress.muted);
    save(progress);
  };
  find('.reset').onclick = () => {
    if (!confirm('Erase all progress? This cannot be undone.')) return;
    progress = { ...newProgress(), off: progress.off, finger: progress.finger, muted: progress.muted };
    save(progress);
    showGrownUps();
  };
}
