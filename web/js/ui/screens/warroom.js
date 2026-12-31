// Before battle: place heroes in the keep, pick a world, see what is at stake.
import { h, icon, rewardChips } from '../dom.js';
import { app, show, register, header, rerender, save } from '../app.js';
import { wallName } from '../../core/walls.js';
import { WHEEL_BY_ID } from '../../core/data/wheels.js';
import { PERK_BY_ID } from '../../core/data/perks.js';
import { setCrew, placeFoundation } from '../../core/progression.js';
import { winReward } from '../../core/economy.js';
import { loadoutOf } from '../../core/profile.js';
import { gearIcon } from '../gearicon.js';
import { aiSkill } from '../../core/ai.js';
import { play } from '../../audio/sound.js';
import { keepEditor, editorSize, worldPicker, chosenWorld, letGo } from '../keep.js';
import { heroDetail } from '../herodetail.js';
import { modePicker } from '../modepicker.js';

/** "Stone to Iron walls", or one name when every room matches. */
function wallSummary(p) {
  const walls = p.castle.rooms.map((room) => room.w);
  const low = Math.min(...walls);
  const high = Math.max(...walls);
  return low === high ? `${wallName(low)} walls` : `${wallName(low)} to ${wallName(high)}`;
}
register('warroom', (root, params) => {
  const p = app.profile;
  // A hero being looked at takes the right-hand panel; FIGHT stays where it is.
  const chosen = params.chosen || null;
  const editor = keepEditor({
    crew: p.castle.crew,
    setCrew: (crew) => setCrew(p, crew),
    beams: p.castle.beams,
    layBeam: (col, row) => placeFoundation(p, col, row),
    loadout: () => loadoutOf(p),
    chosen,
    choose: (id) => { app.params = { chosen: id }; },
    recruitedOnly: true,
  }, editorSize({ right: 308, chrome: 320 }));
  const wheels = WHEEL_BY_ID[p.wheels.equipped];
  const skill = aiSkill(p.level, p.rankPoints);
  const stars = Math.max(1, Math.min(5, 1 + Math.floor(skill * 5)));

  root.append(
    header('War room'),
    h('div', { class: 'columns' },
      h('section', { class: 'panel grow keep-panel' },
        h('h2', null, `Your keep · ${p.castle.crew.length}/${editor.limit} heroes`),
        editor.keep,
        editor.tip,
        editor.actions),
      h('section', { class: 'panel hero-list-panel' }, editor.list),
      h('section', { class: 'panel narrow plan' },
        chosen ? h('div', { class: 'scroll detail' },
          h('button', { class: 'btn small plain', onclick: () => { app.params = {}; play('click'); rerender(); } }, icon('back', 18), 'The rival'),
          heroDetail(p, chosen, { keep: editor.tools })) : h('div', { class: 'scroll' },
          h('h2', null, 'The rival'),
          h('div', { class: 'rival' },
            h('div', { class: 'row' }, h('b', null, 'Strength'), h('span', { class: 'stars' }, Array.from({ length: 5 }, (_, i) => h('span', { class: i < stars ? '' : 'off' }, icon('star', 19))))),
            h('b', { style: 'font-size:12.5px' }, 'Win and take home'),
            h('div', { class: 'chips' }, rewardChips(winReward(p.level)))),
          h('h2', { style: 'margin-top:14px' }, 'Game mode'),
          modePicker(p.siegeMode, (id) => { p.siegeMode = id; save(); }),
          h('h2', { style: 'margin-top:14px' }, 'World'),
          worldPicker(),
          h('h2', { style: 'margin-top:14px' }, 'Your keep'),
          h('div', { class: 'summary' },
            h('span', { class: 'chip' }, icon('shield', 18), wallSummary(p)),
            h('span', { class: 'chip' }, icon('wheel', 18), `${wheels.name} ${p.wheels.owned[wheels.id]}`),
            p.equipped.map((id) => h('span', { class: 'chip' }, gearIcon(id, 24), `${PERK_BY_ID[id].name} ${p.perks[id]}`))),
          h('button', { class: 'btn small plain', style: 'margin-top:10px', onclick: () => show('workshop') }, 'Change keep')),
        h('button', {
          class: `btn huge gold fight${p.stats.matches ? '' : ' glow'}`,
          onclick: () => {
            play('march');
            letGo();
            show('battle', { mode: 'ai', biomeId: chosenWorld() });
          },
        }, icon('swords', 34), 'FIGHT'))),
  );
});
