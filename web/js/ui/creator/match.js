// What a test battle adds to the battle screen: its own buttons, a report after every
// shot, and the same shot thrown again with its hero at other levels.
import { h, icon, clear } from '../dom.js';
import { app, show, modal } from '../app.js';
import { saveBenchData } from './data.js';
import { leaveCreator } from './builder.js';
import { keepNumbers } from './numbers.js';
import { measureShot } from '../../core/bench.js';
import { HERO_BY_ID, MAX_HERO_LEVEL } from '../../core/data/heroes.js';
import { BASE_H, CELL_W, CELL_H } from '../../core/config.js';
import { drawCastle } from '../../render/castleart.js';
import { packState } from '../../net/snapshot.js';
import { play } from '../../audio/sound.js';

const FOE = { still: 'Stands still', computer: 'Computer plays', you: 'I aim it' };

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The figures of a shot, as short lines. Only what happened is said. */
function findings(got) {
  return [
    `${got.roomDamage} damage to rooms`,
    got.roomsBroken ? `${plural(got.roomsBroken, 'room')} destroyed` : null,
    got.heroDamage ? `${got.heroDamage} damage to heroes` : null,
    got.heroesDown ? `${plural(got.heroesDown, 'hero', 'heroes')} knocked out` : null,
    got.gearDamage ? `${got.gearDamage} damage to perks` : null,
    got.perksBroken ? `${plural(got.perksBroken, 'perk')} knocked out` : null,
    got.roomsAlight ? `${plural(got.roomsAlight, 'room')} left burning` : null,
    got.heroesAlight ? `${plural(got.heroesAlight, 'hero', 'heroes')} left burning` : null,
    got.repaired ? `${got.repaired} health restored` : null,
    got.selfDamage ? `${got.selfDamage} damage to its own side` : null,
  ].filter(Boolean);
}

/** One keep as the shot left it. */
function picture(got, side) {
  const width = 196;
  const height = 158;
  const canvas = h('canvas', { width: width * 2, height: height * 2, style: `width:${width}px;height:${height}px` });
  const ctx = canvas.getContext('2d');
  const s = got.state.sides[side];
  const castle = { ...s.castle, x: 0, y: 0, tilt: 0 };
  const k = Math.min(1, (width - 8) / (castle.cols * CELL_W), (height - 34) / (castle.rows * CELL_H + BASE_H + 14));
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.save();
  ctx.translate(width / 2, height - 22);
  ctx.scale(k, k);
  drawCastle(ctx, { castle, crew: s.crew }, { t: 0, cutaway: true, shield: false });
  ctx.restore();
  keepNumbers(ctx, { castle, crew: s.crew }, (x, y) => ({ x: width / 2 + x * k, y: height - 22 + y * k }), k, true);
  return canvas;
}

function compare(shot, onClose) {
  const side = shot.pre.active;
  const results = Array.from({ length: MAX_HERO_LEVEL }, (_, i) => measureShot(shot.pre, shot.move, i + 1));
  const used = shot.pre.sides[side].crew[shot.move.crew];
  const def = HERO_BY_ID[used.type];
  const shown = [...new Set([1, used.level, 8, MAX_HERO_LEVEL])].sort((a, b) => a - b);
  const sum = (key) => results.reduce((n, r) => n + r[key], 0);
  // A mender's work, or a shot that came back, is seen on the shooter's own keep.
  const own = sum('selfDamage') + sum('repaired') > sum('roomDamage') + sum('heroDamage');
  const columns = [
    ['Rooms', 'roomDamage'], ['Destroyed', 'roomsBroken'], ['Heroes', 'heroDamage'], ['Knocked out', 'heroesDown'],
    ['Perks', 'gearDamage', true], ['Own side', 'selfDamage', true], ['Restored', 'repaired', true],
  ].filter(([, key, rare]) => !rare || sum(key));
  const weight = (r) => (own ? r.selfDamage + r.repaired : r.roomDamage + r.heroDamage);
  const most = Math.max(1, ...results.map(weight));

  modal({
    title: `${def.name}: the same shot at every level`,
    wide: true,
    locked: true,
    body: h('div', { class: 'compare' },
      h('p', { class: 'hint' }, `The same aim and pull, against the same untouched keeps. Only the level differs. Pictured: ${own ? 'the shooter’s' : 'the other'} keep afterwards, with what was hurt.`),
      h('table', null,
        h('thead', null, h('tr', null, h('th', null, 'Level'), columns.map(([name]) => h('th', null, name)), h('th', null, ''))),
        h('tbody', null, results.map((got) => h('tr', { class: got.level === used.level ? 'on' : '' },
          h('td', null, String(got.level)),
          columns.map(([, key]) => h('td', null, String(got[key]))),
          h('td', { class: 'meter' }, h('i', { style: `width:${Math.round((weight(got) / most) * 100)}%` })))))),
      h('div', { class: 'shots' }, shown.map((level) => {
        const got = results[level - 1];
        return h('figure', { class: level === used.level ? 'on' : '' },
          picture(got, own ? side : 1 - side),
          h('figcaption', null, `Level ${level}${level === used.level ? ' (yours)' : ''}`));
      }))),
    actions: [{ label: 'Close', run: onClose }],
  });
}

/**
 * `controller` is the battle screen's own; `onFoe` and `onFury` let it react at once.
 */
export function benchTools({ state, params, controller, onFoe, onFury }) {
  const { setup } = app.bench;
  const bar = h('div', { class: 'bench-bar' });
  const report = h('div', { class: 'bench-report', style: 'display:none' });
  let pending = null; // the shot in the air
  let last = null; // the last one that landed

  const button = (label, run, on) => h('button', {
    class: `btn small${on ? ' gold' : ' plain'}`,
    onclick: (e) => {
      e.currentTarget.blur();
      play('click');
      run();
    },
  }, label);

  const paint = () => {
    clear(bar);
    bar.append(
      button(`Opponent: ${FOE[setup.foe]}`, () => {
        const order = Object.keys(FOE);
        setup.foe = order[(order.indexOf(setup.foe) + 1) % order.length];
        saveBenchData();
        onFoe();
        paint();
      }),
      button('Numbers', () => {
        setup.numbers = !setup.numbers;
        saveBenchData();
        paint();
      }, setup.numbers),
      button('Fury always ready', () => {
        setup.fury = !setup.fury;
        saveBenchData();
        onFury();
        paint();
      }, setup.fury),
      button('Rebuild both', () => show('battle', params)),
      button('Change keeps', () => show('creator')),
      button('Back to my game', leaveCreator),
    );
  };
  paint();

  const drawReport = () => {
    clear(report);
    report.style.display = last ? '' : 'none';
    if (!last) return;
    const { got, pre, move } = last;
    const member = pre.sides[pre.active].crew[move.crew];
    report.append(
      h('div', { class: 'row' },
        h('b', { class: 'grow' }, `${pre.sides[pre.active].name}: ${HERO_BY_ID[member.type].name}, level ${member.level}${move.fury ? ', Fury' : ''}`),
        h('button', { class: 'close', title: 'Hide', 'aria-label': 'Hide the report', onclick: () => { last = null; drawReport(); } }, '×')),
      h('ul', null, findings(got).map((line) => h('li', null, line))),
      h('button', {
        class: 'btn small green',
        onclick: (e) => {
          e.currentTarget.blur();
          play('click');
          const was = controller.paused;
          controller.paused = true;
          compare(last, () => { controller.paused = was; });
        },
      }, icon('eye', 18), 'Compare levels'));
  };

  return {
    bar,
    report,
    /** Call just before a hero fires, while the state is still as it was aimed in. */
    noteShot(move) {
      pending = { pre: packState(state), move: { ...move } };
    },
    /** Call once a shot has landed. */
    landed() {
      if (!pending) return;
      const got = measureShot(pending.pre, pending.move);
      if (got) last = { ...pending, got };
      pending = null;
      drawReport();
    },
    over(title) {
      modal({
        title,
        locked: true,
        body: h('p', { class: 'test-end' }, 'Nothing was won or lost: this was a test.'),
        actions: [
          { label: 'Back to my game', kind: 'plain', run: leaveCreator },
          { label: 'Change keeps', kind: 'plain', run: () => show('creator') },
          { label: 'Rebuild and go again', kind: 'green', run: () => show('battle', params) },
          { label: 'Stay and look', kind: 'plain' },
        ],
      });
    },
  };
}

export { keepNumbers };
