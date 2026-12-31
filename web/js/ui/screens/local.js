// Local PvP: both players set up their keeps on the same Mac before the fight.
import { h, icon } from '../dom.js';
import { app, show, register, header, rerender, save, toast } from '../app.js';
import { setCrew, placeFoundation, togglePerk, equipWheels, setCosmetic, setMount, layFoundation, fitCrew, toggleEquipped } from '../../core/progression.js';
import { ensureGuest, GUEST_NAME } from '../../core/guest.js';
import { mountable } from '../../core/castle.js';
import { baseOf } from '../../core/shape.js';
import { WHEEL_BY_ID } from '../../core/data/wheels.js';
import { PERKS, PERK_BY_ID } from '../../core/data/perks.js';
import { PAINTS, BANNERS } from '../../core/data/cosmetics.js';
import { play } from '../../audio/sound.js';
import { gearIcon } from '../gearicon.js';
import { keepEditor, worldPicker, chosenWorld, letGo } from '../keep.js';

const tidy = (name) => name.replace(/[<>\u0000-\u001f]/g, '').slice(0, 20);

/** Player 1 is you: what you change here is your own keep. */
function host(p) {
  return {
    name: p.name,
    placeholder: 'Castellan',
    rename: (name) => { p.name = tidy(name) || 'Castellan'; },
    crew: p.castle.crew,
    setCrew: (crew) => setCrew(p, crew),
    beams: p.castle.beams,
    layBeam: (col, row) => placeFoundation(p, col, row),
    mounts: p.castle.mounts,
    setMount: (id, c) => setMount(p, id, c),
    wheels: p.wheels.equipped,
    setWheels: (id) => equipWheels(p, id),
    equipped: p.equipped,
    togglePerk: (id) => togglePerk(p, id),
    paint: p.cosmetics.paint,
    banner: p.cosmetics.banner,
    setLook: (kind, id) => setCosmetic(p, kind, id),
  };
}

/** Player 2 is your friend, with a copy of your upgrades and their own choices. */
function visitor(p) {
  const g = ensureGuest(p);
  return {
    name: g.name,
    placeholder: GUEST_NAME,
    rename: (name) => { g.name = tidy(name); },
    crew: g.crew,
    setCrew: (crew) => { g.crew = fitCrew(p, crew); },
    beams: g.beams,
    layBeam: (col, row) => layFoundation(g.beams, { col, row }, p.castle.foundations, p.castle.rooms),
    mounts: g.mounts,
    setMount: (id, c) => { g.mounts = { ...g.mounts, [id]: c }; },
    wheels: g.wheels,
    setWheels: (id) => { g.wheels = id; },
    equipped: g.equipped,
    togglePerk: (id) => toggleEquipped(g.equipped, id, p.perks, p.castle.level),
    paint: g.paint,
    banner: g.banner,
    setLook: (kind, id) => { g[kind] = id; },
  };
}

register('local', (root, params) => {
  const p = app.profile;
  const who = params.who === 1 ? 1 : 0;
  const sides = [host(p), visitor(p)];
  const side = sides[who];
  const editor = keepEditor(side);
  const done = () => {
    save();
    rerender();
  };

  const tabs = sides.map((s, i) => h('button', {
    class: `tab${i === who ? ' on' : ''}`,
    onclick: () => {
      play('click');
      letGo();
      app.params = { who: i };
      rerender();
    },
  }, icon(i ? 'duo' : 'shield', 18), h('span', null, s.name || s.placeholder)));

  const name = h('input', {
    type: 'text',
    maxlength: '20',
    value: side.name,
    placeholder: side.placeholder,
    'aria-label': `Name of player ${who + 1}`,
    // Saved as it is typed; redrawing here would swallow the click that follows.
    oninput: (e) => {
      side.rename(e.target.value);
      tabs[who].lastChild.textContent = e.target.value.trim() || side.placeholder;
      save();
    },
  });

  const choose = (label, value, options, run) => {
    const select = h('select', { onchange: (e) => { run(e.target.value); play('click'); done(); } },
      options.map((o) => h('option', { value: o.id }, o.name)));
    select.value = value;
    return h('label', { class: 'pick' }, h('span', null, label), select);
  };
  const owned = (kind, all) => all.filter((o) => p.cosmetics.owned[kind].includes(o.id));
  const perks = PERKS.filter((perk) => p.perks[perk.id]);

  root.append(
    header('Local PvP'),
    h('div', { class: 'columns' },
      h('section', { class: 'panel grow keep-panel tabbed' },
        h('div', { class: 'seg' }, tabs),
        h('label', { class: 'pick name' }, h('span', null, `Player ${who + 1}`), name),
        editor.keep,
        editor.tip,
        editor.actions),
      h('section', { class: 'panel narrow', style: 'display:flex;flex-direction:column;overflow:hidden' }, h('h2', null, 'Heroes'), editor.roster),
      h('section', { class: 'panel narrow plan' },
        h('div', { class: 'scroll' },
          h('p', { class: 'hint', style: 'margin-top:0' }, 'Both keeps have your upgrades. Each player picks their own crew and gear. No rewards or records.'),
          choose('Wheels', side.wheels, Object.keys(p.wheels.owned).map((id) => ({ id, name: `${WHEEL_BY_ID[id].name} ${p.wheels.owned[id]}` })), side.setWheels),
          choose('Castle paint', side.paint, owned('paint', PAINTS), (id) => side.setLook('paint', id)),
          choose('Banner', side.banner, owned('banner', BANNERS), (id) => side.setLook('banner', id)),
          perks.length ? [
            h('h2', { style: 'margin-top:14px' }, 'Perks'),
            h('div', { class: 'summary' }, perks.map((perk) => h('button', {
              class: `chip toggle${side.equipped.includes(perk.id) ? ' on' : ''}`,
              title: perk.desc,
              'aria-pressed': String(side.equipped.includes(perk.id)),
              onclick: () => {
                const result = side.togglePerk(perk.id);
                play(result.ok ? 'click' : 'deny');
                if (!result.ok) toast(result.error, 'bad');
                done();
              },
            }, gearIcon(perk.id, 24), `${perk.name} ${p.perks[perk.id]}`))),
            side.equipped.filter(mountable).map((id) => h('div', { class: 'mounts' },
              h('span', null, `${PERK_BY_ID[id].name} under ground room`),
              Array.from({ length: baseOf(p.castle.rooms).width }, (_, i) => {
                const c = baseOf(p.castle.rooms).from + i;
                return h('button', {
                  class: side.mounts[id] === c ? 'on' : '',
                  'aria-pressed': String(side.mounts[id] === c),
                  onclick: () => {
                    side.setMount(id, c);
                    play('click');
                    done();
                  },
                }, String(i + 1));
              }))),
          ] : null,
          h('h2', { style: 'margin-top:14px' }, 'World'),
          worldPicker()),
        h('button', {
          class: 'btn huge gold fight',
          onclick: () => {
            play('march');
            letGo();
            save();
            show('battle', { mode: 'local', biomeId: chosenWorld() });
          },
        }, icon('swords', 34), 'FIGHT'))),
  );
});
