import { h } from '../dom.js';
import { modal } from '../app.js';
import { FIELDS } from '../../core/data/fields.js';
import { MAX_ROUNDS } from '../../core/config.js';

export function howToPlay() {
  const item = (title, text) => h('li', null, h('b', null, `${title} `), text);
  const rings = (good) => Object.values(FIELDS).filter((f) => f.good === good).map((f) => h(
    'span', { class: 'chip', style: `border-color:${f.color}` }, h('b', null, f.label), ` ${f.name}: ${f.desc}`,
  ));
  modal({
    title: 'How to play',
    wide: true,
    body: h('div', { class: 'help scroll' },
      h('ul', null,
        item('Aim:', 'drag backwards from your hero, like a slingshot, and let go to fire. The dotted line shows only the first part of the flight. Right-click or Esc cancels.'),
        item('Choose a hero:', 'click one inside your castle or in the bar below. Only you can see through your walls, and only on your turn.'),
        item('Drive:', 'hold the arrow buttons (or A and D) before you shoot. Steep craters stop weak wheels.'),
        item('Look around:', 'drag the sky or ground to pan, scroll to zoom, C shows both castles.'),
        item('Win:', `knock out every enemy hero, or bring their castle to 0%. After ${MAX_ROUNDS} rounds the healthier castle wins.`),
        item('Royal Fury:', 'dealing and taking damage fills the meter. When full, press F for a super shot.'),
        item('Omens:', 'at rounds 7, 13 and 19 something strange happens: meteors, gales, quakes, a treasure drake and more.'),
        item('Sudden death:', 'from round 23 every shot hits 30% harder.'),
        item('Keyboard:', '1 to 6 pick a hero, ↑ ↓ change the angle, ← → change power, Space fires.')),
      h('h3', null, 'Helpful rings'),
      h('div', { class: 'chips' }, rings(true)),
      h('h3', null, 'Hazards'),
      h('div', { class: 'chips' }, rings(false))),
  });
}
