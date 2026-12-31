// The heroes: who stands where in your keep, who you have, and training them with cards.
import { h } from '../dom.js';
import { app, register, header } from '../app.js';
import { HEROES, HERO_BY_ID } from '../../core/data/heroes.js';
import { setCrew, placeFoundation } from '../../core/progression.js';
import { loadoutOf } from '../../core/profile.js';
import { keepEditor, editorSize } from '../keep.js';
import { heroDetail } from '../herodetail.js';

let chosen = null;

register('barracks', (root) => {
  const p = app.profile;
  // Someone is always being looked at here, to begin with whoever is first in the keep.
  if (!HERO_BY_ID[chosen]) chosen = p.castle.crew[0]?.type || 'cannoneer';
  const editor = keepEditor({
    crew: p.castle.crew,
    setCrew: (crew) => setCrew(p, crew),
    beams: p.castle.beams,
    layBeam: (col, row) => placeFoundation(p, col, row),
    loadout: () => loadoutOf(p),
    chosen,
    choose: (id) => { chosen = id; },
  }, editorSize({ right: 340, chrome: 300 }));
  const recruited = HEROES.filter((def) => p.heroes[def.id].unlocked).length;
  root.append(
    header(`Heroes ${recruited}/${HEROES.length}`),
    h('div', { class: 'columns' },
      h('section', { class: 'panel grow keep-panel' },
        h('h2', null, `Your keep · ${p.castle.crew.length}/${editor.limit} heroes`),
        editor.keep,
        editor.tip,
        editor.actions),
      h('section', { class: 'panel hero-list-panel' }, editor.list),
      h('section', { class: 'panel detail scroll' }, heroDetail(p, chosen, { keep: editor.tools }))),
  );
});
