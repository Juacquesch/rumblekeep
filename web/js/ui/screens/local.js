// Local PvP: both players set up their keeps on the same Mac before the fight.
import { h, icon } from '../dom.js';
import { app, show, register, header, rerender, save } from '../app.js';
import { setCrew, placeFoundation, togglePerk, equipWheels, setCosmetic, layFoundation, fitCrew, toggleEquipped } from '../../core/progression.js';
import { ensureGuest, guestLoadout, GUEST_NAME } from '../../core/guest.js';
import { loadoutOf } from '../../core/profile.js';
import { WHEEL_BY_ID } from '../../core/data/wheels.js';
import { PERKS } from '../../core/data/perks.js';
import { PAINTS, BANNERS } from '../../core/data/cosmetics.js';
import { play } from '../../audio/sound.js';
import { gearIcon } from '../gearicon.js';
import { tileRow, SPOTS } from '../gearpick.js';
import { keepEditor, editorSize, worldPicker, chosenWorld, letGo } from '../keep.js';
import { heroDetail } from '../herodetail.js';
import { modePicker } from '../modepicker.js';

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
    loadout: () => loadoutOf(p),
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
    loadout: () => guestLoadout(p),
    wheels: g.wheels,
    setWheels: (id) => { g.wheels = id; },
    equipped: g.equipped,
    togglePerk: (id) => toggleEquipped(g.equipped, id, p.perks),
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
  // A hero being looked at takes the right-hand panel; FIGHT stays where it is.
  const chosen = params.chosen || null;
  const editor = keepEditor({
    ...side,
    chosen,
    choose: (id) => { app.params = { who, chosen: id }; },
    recruitedOnly: true,
  }, editorSize({ right: 308, chrome: 360 }));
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
        h('div', { class: 'who-row' },
          h('div', { class: 'seg' }, tabs),
          h('label', { class: 'pick name' }, h('span', null, `Player ${who + 1}`), name)),
        editor.keep,
        editor.tip,
        editor.actions),
      h('section', { class: 'panel hero-list-panel' }, editor.list),
      h('section', { class: 'panel narrow plan' },
        chosen ? h('div', { class: 'scroll detail' },
          h('button', { class: 'btn small plain', onclick: () => { app.params = { who }; play('click'); rerender(); } }, icon('back', 18), 'Wheels, gear and world'),
          // Upgrades are bought on the Heroes screen; both players share them.
          heroDetail(p, chosen, { keep: editor.tools, train: false })) : h('div', { class: 'scroll' },
          h('p', { class: 'hint', style: 'margin-top:0' }, 'Both keeps have your upgrades. Each player picks their own crew and gear. No rewards or records.'),
          h('h2', null, 'Game mode'),
          modePicker(p.siegeMode, (id) => { p.siegeMode = id; save(); }),
          choose('Wheels', side.wheels, Object.keys(p.wheels.owned).map((id) => ({ id, name: `${WHEEL_BY_ID[id].name} ${p.wheels.owned[id]}` })), side.setWheels),
          choose('Castle paint', side.paint, owned('paint', PAINTS), (id) => side.setLook('paint', id)),
          choose('Banner', side.banner, owned('banner', BANNERS), (id) => side.setLook('banner', id)),
          Object.entries(SPOTS).map(([spot, label]) => {
            const mine = perks.filter((perk) => perk.side === spot);
            if (!mine.length) return null;
            const inPlace = side.equipped.find((id) => mine.some((perk) => perk.id === id)) || null;
            return [
              h('h2', { style: 'margin-top:14px' }, `${label} spot`),
              tileRow(mine.map((perk) => ({
                id: perk.id, name: perk.name, art: gearIcon(perk.id, 40), level: p.perks[perk.id], used: inPlace === perk.id,
              })), inPlace, (id) => {
                play(side.togglePerk(id).ok ? 'click' : 'deny');
                done();
              }, 'small'),
            ];
          }),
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
