// Records, currencies, match history and cosmetic choices.
import { h, heroPortrait, icon, fmt, bar } from '../dom.js';
import { app, register, header, rerender, save, buy } from '../app.js';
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

const tile = (label, value) => h('div', { class: 'stat-tile' }, h('b', null, String(value)), h('small', null, label));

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
        h('h2', null, p.cosmetics.title),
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
        picker('paint', 'Castle paint', PAINTS),
        h('h3', null, rank.name),
        bar(rank.progress, rank.next ? `${p.rankPoints} / ${rank.next.at} to ${rank.next.name}` : `${p.rankPoints} trophies`, 'rank'),
        h('p', { class: 'hint' }, `Rank ${rank.index + 1} of ${RANKS.length}. Every win adds trophies; losses never take them away.`),
        h('h3', null, `Level ${p.level}`),
        bar(p.xp / xpToNext(p.level), `${p.xp} / ${xpToNext(p.level)} XP`, 'xp')),
      h('section', { class: 'panel grow' },
        h('h2', null, 'Battle records'),
        h('div', { class: 'stat-grid' },
          tile('Battles', s.matches), tile('Wins', s.wins), tile('Losses', s.losses), tile('Draws', s.draws),
          tile('Win rate', `${winRate}%`), tile('Current streak', s.streak), tile('Best streak', s.bestStreak),
          tile('Time played', playTime(s.playSeconds)), tile('Online wins', s.winsOnline), tile('Flawless wins', s.flawless),
          tile('Shots fired', s.shots), tile('Accuracy', s.shots ? `${Math.round((s.hits / s.shots) * 100)}%` : '–'),
          tile('Damage dealt', fmt(s.damageDealt)), tile('Damage taken', fmt(s.damageTaken)), tile('Biggest hit', s.biggestHit),
          tile('Rooms smashed', s.roomsSmashed), tile('Heroes defeated', s.heroesDefeated), tile('Heroes lost', s.heroesLost),
          tile('Rings used', s.ringsUsed), tile('Treasures popped', s.lootPopped), tile('Royal Furies', s.furies),
          tile('Paces driven', fmt(s.distance)), tile('Chests opened', s.chestsOpened), tile('Cards collected', s.cardsCollected),
          tile('Quests done', s.questsDone), tile('Upgrades bought', s.upgrades)),
        h('h2', null, 'Treasury'),
        h('table', null,
          h('tr', null, h('th', null, ''), h('th', null, 'Won'), h('th', null, 'Spent'), h('th', null, 'In store')),
          CURRENCIES.map((k) => h('tr', null,
            h('td', null, icon(k, 18), ` ${CURRENCY_NAMES[k]}`),
            h('td', null, fmt(s.earned[k])), h('td', null, fmt(s.spent[k])), h('td', null, fmt(p.wallet[k]))))),
        h('h2', null, 'Most used hero'),
        favourite
          ? h('div', { class: 'row' }, heroPortrait(favourite[0], 72), h('p', null, `${HERO_BY_ID[favourite[0]].name} the ${HERO_BY_ID[favourite[0]].title}, ${favourite[1]} shots.`))
          : h('p', { class: 'hint' }, 'Fight a battle to find out.'),
        h('h2', null, 'Recent battles'),
        p.history.length
          ? h('table', null, p.history.slice(0, 15).map((m) => h('tr', null,
            h('td', { class: m.result }, m.result === 'win' ? 'Won' : m.result === 'loss' ? 'Lost' : 'Draw'),
            h('td', null, `vs ${m.opponent}`),
            h('td', null, BIOME_BY_ID[m.biome]?.name || ''),
            h('td', null, `${m.rounds} rounds`),
            h('td', null, new Date(m.at).toLocaleDateString()))))
          : h('p', { class: 'hint' }, 'Nothing yet.'))),
  );
});
