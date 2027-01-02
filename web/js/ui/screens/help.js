import { h, icon } from '../dom.js';
import { modal } from '../app.js';
import { FIELDS } from '../../core/data/fields.js';
import { MAX_ROUNDS } from '../../core/config.js';
import { MODES } from '../../core/data/modes.js';

export function howToPlay() {
  const card = (art, title, text, extra, wide) => h('div', { class: `help-card${wide ? ' help-wide' : ''}` },
    icon(art, 36), h('div', null, h('b', null, title), h('span', null, text), extra));
  const rings = (good) => h('div', { class: 'chips' }, Object.values(FIELDS).filter((f) => f.good === good).map((f) => h(
    'span', { class: 'chip', style: `border-color:${f.color}` }, h('b', null, f.all ? `${f.label} ALL` : f.label), ` ${f.name}: ${f.desc}`,
  )));
  modal({
    title: 'How to play',
    wide: true,
    actions: [{ label: 'Got it', kind: 'gold' }],
    body: h('div', { class: 'help-grid' },
      card('mouse', 'Aim', 'Press on or near your hero, drag back, let go. The dots show the start of the flight: the harder you pull, the further apart they lie. Hollow dots are your last throw, and yours turn gold when you match it. A faint band means more than one shot: it opens out when they scatter. Right-click or Esc cancels.'),
      card('helm', 'Pick a hero', 'Click one inside your keep, or a card below. Only you see through your walls, and only on your turn.'),
      card('wheel', 'Drive first', 'Hold the arrows (or A and D) before you shoot. Steep craters stop weak wheels.'),
      card('eye', 'Look around', 'Drag the sky or ground to pan. Scroll or pinch to zoom. C shows both keeps.'),
      card('castle', 'Broken walls', 'Walls fall apart where they are hit, each kind of shot in its own way, and a gap is a real gap: shoot through it to hit whoever is inside. Stronger materials take more punishment.'),
      card('hammer', 'Build your keep', 'In the workshop, click a + to add a room and a room to work on it. Widening the base lets the middle rise higher, and one room may hang out on each side of the second floor. Every room is a level.'),
      card('card', 'Choose your crew', 'On the Heroes screen, sort the list by rarity or type and click anyone to read about them. + brings them along. To choose where they stand, drag them onto a room or click an empty one.'),
      card('swords', 'Two spots in the hull', 'One for offense, one for defense: pick what stands in each in the workshop. Weapons load every few turns and go off with your throw. The Siege Ballista and Siege Mortar follow your aim (their dotted line shows where), always with enough strength to reach; the Sapper Mole digs under the other keep, the Storm Rod calls down lightning and the Frost Cannon ices their base. The Air Defence shoots down what flies at you. Badges under each banner show what is ready and how many turns until it is. Hits on the room above wear gear down, and broken gear stays off for the rest of the battle. Aim low to silence a rival.'),
      card('shield', 'Cave-ins', 'Break a room, or cut clean through it, and the rooms above crumble unless a room beside them, walled right down to the ground, can hold them. Cut a whole floor and everything above it comes apart. A foundation from the workshop keeps only the rooms straight above it. Crumbled rooms keep their floors: whoever is inside stays there, in plain view.'),
      card('helm', 'A fair fight', 'The computer brings as many heroes as you, each as rare as one of yours and never higher in level, and its castle grows with yours. In the war room you choose how sharp it is, from Squire to Legend: the sharper, the more a battle pays.'),
      card('trophy', 'Win the siege', `Knock out every enemy hero or bring their keep to 0% and it is over. If both still stand after ${MAX_ROUNDS} rounds, the game mode decides: ${MODES.map((m) => `${m.name} (${m.brief})`).join(', ')}. The last three throws are counted down.`),
      card('flame', 'Royal Fury', 'Dealing and taking damage fills the meter. When it is full, press F for a super shot.'),
      card('skull', 'Omens', 'At rounds 7, 13 and 19 something strange happens: meteors, gales, quakes, a treasure drake and more.'),
      card('gear', 'Keyboard', '1 to 9 and 0 pick a hero, ↑ ↓ change the angle, ← → the power, Space fires. From round 23 every shot hits 30% harder.'),
      card('star', 'Helpful rings', 'They wander about their own patch of sky, and nothing tells you where one is going next. One nobody uses flickers and is gone after two rounds. A shot keeps every ring it flies through, so string them together. One marked ALL blesses every shot of that throw.', rings(true), true),
      card('wheel', 'Ground sigils', 'A glowing sigil is yours alone, and only for this turn. Drive onto it and its ring rises in front of your keep. Whenever one side gets a sigil, the other gets one on their turn.', null, true),
      card('shield', 'Hazard rings', 'Keep your shots out of these.', rings(false), true)),
  });
}
