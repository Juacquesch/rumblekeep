// How a battle ends. The last throw is left to land in slow motion, the view goes to
// what it brought down (or the reckoning is read out, when the rounds ran out), and only
// then comes the verdict, with the winners celebrating on the field behind it.
import { h, icon } from './dom.js';
import { focus, overview, zoomLimits } from '../render/scene.js';
import { firework, wreck } from '../render/effects.js';
import { castleHeight, halfSpan } from '../core/castle.js';
import { clamp } from '../core/config.js';
import { play } from '../audio/sound.js';
import { whyText, reckoning } from './verdictwords.js';

const LANDING = 1.5; // the last throw is watched to the end
const ROW = 0.75; // between two lines of the reckoning
const AUTO = 10; // the verdict moves on by itself after this long

const FIREWORKS = [['#ffd23f', '#fff4c2'], ['#ff6b8a', '#ffd0dc'], ['#6fd8ff', '#ffffff'], ['#7dff9b', '#e0ffd0'], ['#c99bff', '#ffffff']];

/**
 * battle: { state, scene, root, hud, canvas }. `side` is whose screen this is (null when
 * two share it, or in a test). Returns { update(dt), cancel(), cheer, cutaway }.
 */
export function createFinale(battle, ev, side, done) {
  const { state, scene, root, hud, canvas } = battle;
  const winner = ev.winner;
  const draw = winner === null;
  const lost = side !== null && !draw && winner !== side;
  const clock = ev.reason === 'rounds';
  const fallen = draw ? [0, 1] : [1 - winner];
  const sheet = reckoning(state);
  const verdictAt = clock ? LANDING + 0.5 + sheet.rows.length * ROW + 0.9 : ev.reason === 'forfeit' ? 0.5 : LANDING + 1.7;

  const el = h('div', { class: `finale ${lost ? 'lost' : 'won'}` });
  root.append(el);
  hud.classList.add('finale-on');

  const names = state.sides.map((s) => s.name);
  const title = draw ? 'A DRAW' : side === null ? `${names[winner]} WINS` : lost ? 'DEFEAT' : 'VICTORY!';

  let age = 0;
  let shown = 0; // lines of the reckoning on screen
  let board = null;
  let stage = 'landing';
  let next = 0;
  let over = false;
  let button = null;

  const view = () => ({ W: canvas.clientWidth, H: canvas.clientHeight });

  /** Puts a keep low on the screen, with the sky above it left for the words. */
  function lookAt(i) {
    const { W, H } = view();
    const { castle } = state.sides[i];
    const height = castleHeight(castle);
    const zoom = clamp(Math.min((H * 0.34) / height, (W * 0.5) / (halfSpan(castle) * 2)), zoomLimits(W).min, 1.5);
    focus(scene, castle.x, castle.y - height / 2 - (H * 0.11) / zoom, zoom);
  }

  function lineUp(row, i) {
    const cell = (s) => h('b', { class: row.winner === s ? 'best' : '' },
      row.winner === s ? icon(sheet.crowns ? 'crown' : 'star', 20) : null, row.values[s]);
    return h('div', { class: `line${row.counts ? '' : ' aside'}` }, cell(0), h('span', null, row.label), cell(1));
  }

  function readOut() {
    if (!board) {
      board = h('div', { class: 'reckoning' },
        h('h3', null, sheet.mode.name),
        h('p', null, sheet.mode.bell),
        h('div', { class: 'line who' }, h('b', null, names[0]), h('span', null, ''), h('b', null, names[1])));
      el.append(board);
    }
    board.append(lineUp(sheet.rows[shown], shown));
    shown += 1;
    play('reveal');
  }

  function verdict() {
    if (stage === 'verdict') return;
    stage = 'verdict';
    age = Math.max(age, verdictAt);
    // The figures have been read: they make way for the celebration.
    board?.classList.add('gone');
    el.append(h('div', { class: 'finale-title' },
      h('h1', null, title),
      h('p', null, whyText(state, ev))));
    el.classList.add('told');
    play(draw ? 'turn' : lost ? 'defeat' : 'victory');
    if (!draw) lookAt(winner);
    next = age + 0.25;
  }

  function finish() {
    if (over) return;
    over = true;
    // The HUD stays out of the way behind the results.
    leave();
    done();
  }

  /** A click or a key moves things on: first to the verdict, then away. */
  function skip() {
    if (stage !== 'verdict') verdict();
    else if (button) finish();
  }

  function key(e) {
    if (e.key !== ' ' && e.key !== 'Enter' && e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) skip();
  }

  function leave() {
    removeEventListener('keydown', key, true);
    el.remove();
  }

  function cancel() {
    over = true;
    leave();
    hud.classList.remove('finale-on');
  }

  addEventListener('keydown', key, true);
  el.addEventListener('click', skip);

  function update(dt) {
    if (over) { // the winners go on hopping behind the results
      return;
    }
    age += dt;
    if (stage === 'landing' && age >= (ev.reason === 'forfeit' ? 0 : LANDING)) {
      stage = 'after';
      next = age;
      if (clock) {
        const { W, H } = view();
        overview(scene, state, W, H);
      } else {
        lookAt(fallen[0]);
        play('collapse');
      }
    }
    if (stage === 'after') {
      if (age >= verdictAt) verdict();
      else if (clock) {
        if (shown < sheet.rows.length && age >= LANDING + 0.5 + shown * ROW) readOut();
      } else if (age >= next && age < verdictAt - 0.3) {
        // What is left of the fallen keep goes on coming apart.
        for (const i of fallen) wreck(scene.fx, state, i);
        next = age + 0.17;
      }
    } else if (stage === 'verdict') {
      if (!draw && !lost && age >= next) {
        const { castle } = state.sides[winner];
        firework(scene.fx, castle.x + (Math.random() - 0.5) * 520, castle.y - castleHeight(castle) - 60 - Math.random() * 220,
          FIREWORKS[Math.floor(Math.random() * FIREWORKS.length)]);
        play('pop');
        next = age + 0.28 + Math.random() * 0.3;
      }
      if (!button && age >= verdictAt + 0.9) {
        button = h('button', { class: 'btn big gold go', onclick: (e) => { e.stopPropagation(); play('click'); finish(); } }, 'Continue');
        el.append(button);
      }
      if (age >= verdictAt + AUTO) finish();
    }
  }

  return {
    update,
    cancel,
    /** The side whose heroes are celebrating, once the verdict is out. */
    get cheer() { return stage === 'verdict' && !draw ? winner : null; },
    /** Once it is, the field is cleared of pick-ups and health bars. */
    get told() { return stage === 'verdict'; },
  };
}
