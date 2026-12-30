// Records, currencies, match history and cosmetic choices.
import { h, heroPortrait, icon, fmt, bar } from '../dom.js';
import { app, register, header, rerender, save, buy, favouriteHero } from '../app.js';
import { rankFor, xpToNext, CURRENCIES, CURRENCY_NAMES, RANKS } from '../../core/economy.js';
import { HERO_BY_ID } from '../../core/data/heroes.js';
import { PAINTS, BANNERS } from '../../core/data/cosmetics.js';
import { BIOME_BY_ID } from '../../core/data/biomes.js';
import { setCosmetic } from '../../core/progression.js';

function playTime(seconds) {
  const hrs = Math.floor(seconds / 3600);
  const min = Math.floor((seconds % 3600) / 60);
  return hrs ? `${hrs}h ${min}m` : `${min}m`;
}

const big = (art, value, label) => h('div', { class: 'big-stat' }, icon(art, 30), h('b', null, String(value)), h('small', null, label));

const group = (art, title, rows) => h('div', { class: 'stat-group' },
  h('h3', null, icon(art, 20), title),
  rows.map(([label, value]) => h('div', null, h('span', null, label), h('b', null, String(value)))));

register('profile', (root) => {
  const p = app.profile;
  const s = p.stats;
  const rank = rankFor(p.rankPoints);
  const favourite = Object.entries(s.heroShots).sort((a, b) => b[1] - a[1])[0];
  const winRate = s.matches ? Math.round((s.wins / s.matches) * 100) : 0;

  const picker = (kind, label, all) => {
    const select = h('select', { onchange: (e) => buy((q) => setCosmetic(q, kind, e.target.value)) },
      all.map((o) => {
        const owned = p.cosmetics.owned[kind].includes(o.id);
        return h('option', { value: o.id, disabled: !owned }, owned ? o.name : `${o.name} (season pass)`);
      }));
    select.value = p.cosmetics[kind];
    return h('label', null, label, select);
  };

  root.append(
    header('Profile'),
    h('div', { class: 'columns scroll' },
      h('section', { class: 'panel narrow' },
        h('div', { class: 'hero-head' },
          heroPortrait(favouriteHero(), 70),
          h('div', null, h('h2', null, p.name), h('span', { class: 'rank' }, p.cosmetics.title))),
        h('div', { class: 'progress', style: 'width:auto' },
          h('div', { class: 'row' }, h('span', { class: 'rank' }, icon('trophy', 18), rank.name), h('span', { class: 'rank' }, `${rank.index + 1} of ${RANKS.length}`)),
          bar(rank.progress, rank.next ? `${p.rankPoints} / ${rank.next.at} to ${rank.next.name}` : `${p.rankPoints} trophies`, 'trophies'),
          h('div', { class: 'row' }, h('span', { class: 'rank' }, icon('star', 18), `Level ${p.level}`)),
          bar(p.xp / xpToNext(p.level), `${p.xp} / ${xpToNext(p.level)} XP`, 'xp')),
        h('p', { class: 'hint' }, 'Every win adds trophies; losses never take them away.'),
        h('label', null, 'Name', h('input', {
          type: 'text', maxlength: '20', value: p.name,
          onchange: (e) => {
            p.name = e.target.value.replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 20) || 'Castellan';
            save();
            rerender();
          },
        })),
        picker('title', 'Title', p.cosmetics.owned.title.map((t) => ({ id: t, name: t }))),
        picker('banner', 'Banner', BANNERS),
        picker('paint', 'Castle paint', PAINTS)),
      h('section', { class: 'panel grow' },
        h('div', { class: 'headline' },
          big('trophy', s.wins, 'Wins'),
          big('target', `${winRate}%`, 'Win rate'),
          big('flame', s.streak, `Streak · best ${s.bestStreak}`),
          big('clock', playTime(s.playSeconds), 'Time played')),
        h('div', { class: 'stat-groups' },
          group('swords', 'Battles', [
            ['Fought', s.matches], ['Losses', s.losses], ['Draws', s.draws], ['Online wins', s.winsOnline], ['Flawless wins', s.flawless], ['Royal Furies', s.furies],
          ]),
          group('target', 'Marksmanship', [
            ['Shots fired', s.shots], ['Accuracy', s.shots ? `${Math.round((s.hits / s.shots) * 100)}%` : '–'], ['Damage dealt', fmt(s.damageDealt)], ['Damage taken', fmt(s.damageTaken)], ['Biggest hit', s.biggestHit], ['Rings used', s.ringsUsed],
          ]),
          group('castle', 'Siegecraft', [
            ['Rooms smashed', s.roomsSmashed], ['Heroes defeated', s.heroesDefeated], ['Heroes lost', s.heroesLost], ['Paces driven', fmt(s.distance)], ['Treasures popped', s.lootPopped], ['Upgrades bought', s.upgrades],
          ]),
          group('chest', 'Collection', [
            ['Chests opened', s.chestsOpened], ['Cards collected', s.cardsCollected], ['Quests done', s.questsDone],
            ['Favourite', favourite ? `${HERO_BY_ID[favourite[0]].name} (${favourite[1]})` : '–'],
          ])),
        h('h2', null, 'Treasury'),
        h('table', null,
          h('tr', null, h('th', null, ''), h('th', null, 'Won'), h('th', null, 'Spent'), h('th', null, 'In store')),
          CURRENCIES.map((k) => h('tr', null,
            h('td', null, icon(k, 20), ` ${CURRENCY_NAMES[k]}`),
            h('td', null, fmt(s.earned[k])), h('td', null, fmt(s.spent[k])), h('td', null, fmt(p.wallet[k]))))),
        h('h2', null, 'Recent battles'),
        p.history.length
          ? h('table', null, p.history.slice(0, 15).map((m) => h('tr', null,
            h('td', null, h('span', { class: `result-tag ${m.result}` }, m.result === 'win' ? 'Won' : m.result === 'loss' ? 'Lost' : 'Draw')),
            h('td', null, `vs ${m.opponent}`),
            h('td', null, BIOME_BY_ID[m.biome]?.name || ''),
            h('td', null, `${m.rounds} rounds`),
            h('td', null, new Date(m.at).toLocaleDateString()))))
          : h('p', { class: 'hint' }, 'Nothing yet. Your first battle will show up here.'))),
  );
});
