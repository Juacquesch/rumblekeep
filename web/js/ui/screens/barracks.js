// The heroes: who you have, what they do, and training them with cards.
import { h, heroPortrait, priceTag, bar } from '../dom.js';
import { app, register, header, rerender, buy } from '../app.js';
import {
  HEROES, HERO_BY_ID, RARITIES, MAX_HERO_LEVEL, CARDS_PER_LEVEL, heroPower, heroToughness,
} from '../../core/data/heroes.js';
import { CHAR_HP } from '../../core/config.js';
import { priceOf, trainHero } from '../../core/progression.js';
import { play } from '../../audio/sound.js';

let chosen = 'cannoneer';

function detail(p, id) {
  const def = HERO_BY_ID[id];
  const hero = p.heroes[id];
  const rarity = RARITIES[def.rarity];
  const cards = p.cards[id] || 0;
  const level = hero.level;
  const s = def.shot;
  const line = (name, now, next) => [h('dt', null, name), h('dd', null, `${now}`, next !== undefined && next !== now ? h('em', null, ` → ${next}`) : null)];
  const more = level < MAX_HERO_LEVEL ? level + 1 : level;
  const price = hero.unlocked && level < MAX_HERO_LEVEL ? priceOf.hero(p, id) : null;
  return h('section', { class: 'panel narrow detail scroll' },
    h('div', { class: 'center' }, heroPortrait(id, 130, !hero.unlocked)),
    h('h2', null, `${def.name} the ${def.title}`),
    h('p', { style: `color:${rarity.color}`, class: 'rarity' }, `${rarity.name} · ${def.role}`),
    h('p', null, def.desc),
    h('dl', null,
      line('Level', level, more),
      line('Health', Math.round(CHAR_HP * heroToughness(level)), Math.round(CHAR_HP * heroToughness(more))),
      line('Wall damage', `${Math.round(s.dmg * heroPower(level))}${s.count > 1 ? ` ×${s.count}` : ''}`, `${Math.round(s.dmg * heroPower(more))}${s.count > 1 ? ` ×${s.count}` : ''}`),
      line('Hero damage', `${Math.round(s.charDmg * heroPower(level))}${s.count > 1 ? ` ×${s.count}` : ''}`, `${Math.round(s.charDmg * heroPower(more))}${s.count > 1 ? ` ×${s.count}` : ''}`),
      s.repair ? line('Repair', Math.round(s.repair * heroPower(level)), Math.round(s.repair * heroPower(more))) : null,
      s.heal ? line('Healing', Math.round(s.heal * heroPower(level)), Math.round(s.heal * heroPower(more))) : null,
      line('Arc', s.gravity > 1.1 ? 'Steep' : s.gravity > 0.8 ? 'Medium' : s.gravity > 0.5 ? 'Flat' : 'Very flat'),
      line('Aim line', s.preview > 0.45 ? 'Long' : s.preview > 0.3 ? 'Medium' : 'Short'),
      line('Shots fired', p.stats.heroShots[id] || 0)),
    !hero.unlocked ? [
      h('p', { class: 'hint' }, `Collect ${rarity.unlockCards} cards to recruit. Cards come from chests, battles, quests and the season pass.`),
      bar(cards / rarity.unlockCards, `${cards} / ${rarity.unlockCards} cards`),
    ] : price ? [
      bar(cards / price.cards, `${cards} / ${price.cards} cards`),
      h('button', {
        class: `btn buy${cards >= price.cards && p.wallet.coins >= price.coins ? '' : ' poor'}`,
        onclick: () => buy((q) => trainHero(q, id), `${def.name} is now level ${level + 1}!`),
      }, h('span', null, 'Train'), priceTag(price, p.wallet, cards)),
    ] : h('p', { class: 'maxed' }, 'A true master.'));
}

register('barracks', (root) => {
  const p = app.profile;
  root.append(
    header('Heroes'),
    h('div', { class: 'columns' },
      h('div', { class: 'cards heroes scroll grow' }, HEROES.map((def) => {
        const hero = p.heroes[def.id];
        const rarity = RARITIES[def.rarity];
        const cards = p.cards[def.id] || 0;
        const need = !hero.unlocked ? rarity.unlockCards : hero.level < MAX_HERO_LEVEL ? CARDS_PER_LEVEL[hero.level - 1] : 0;
        return h('button', {
          class: `hero-card${chosen === def.id ? ' on' : ''}${hero.unlocked ? '' : ' locked'}`,
          style: `border-color:${rarity.color}`,
          onclick: () => {
            chosen = def.id;
            play('click');
            rerender();
          },
        },
        heroPortrait(def.id, 92, !hero.unlocked),
        h('b', null, def.name),
        h('small', null, hero.unlocked ? `Level ${hero.level} · ${def.title}` : `${def.title} · locked`),
        need ? bar(cards / need, `${cards}/${need}`, cards >= need ? 'ready' : '') : bar(1, 'MAX'));
      })),
      detail(p, chosen)),
  );
});
