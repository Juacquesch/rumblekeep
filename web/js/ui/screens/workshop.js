// Upgrades: the keep itself, offense and defense, wheels and the workers.
import { h, icon, priceTag, bar, clear } from '../dom.js';
import { app, register, header, rerender, buy } from '../app.js';
import {
  castleSize, perkSlots, cellHealth, FORT_TIERS, fortTier, MAX_CASTLE_LEVEL, MAX_FORT_LEVEL,
  sanitizeLoadout, buildCastle, buildCrew,
} from '../../core/castle.js';
import { PERKS, STAFF, MAX_PERK_LEVEL, MAX_STAFF_LEVEL } from '../../core/data/perks.js';
import { WHEELS, wheelStats, MAX_WHEEL_LEVEL } from '../../core/data/wheels.js';
import {
  priceOf, staffDiscount, upgradeCastle, upgradeFort, upgradePerk, togglePerk,
  buyWheels, upgradeWheels, equipWheels, trainStaff,
} from '../../core/progression.js';
import { loadoutOf } from '../../core/profile.js';
import { drawCastle } from '../../render/castleart.js';
import { canAfford } from '../../core/wallet.js';
import { play } from '../../audio/sound.js';

let tab = 'keep';

export function castlePreview(loadout, width = 420, height = 320) {
  const canvas = h('canvas', { width: width * 2, height: height * 2, style: `width:${width}px;height:${height}px`, class: 'preview' });
  const ctx = canvas.getContext('2d');
  const paint = () => {
    const castle = buildCastle(sanitizeLoadout(loadout), 0, 0);
    const crew = buildCrew(sanitizeLoadout(loadout), castle, 0);
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const k = Math.min(1, (width - 90) / (castle.cols * 60 + 60), (height - 30) / (castle.rows * 54 + 180));
    ctx.translate(width / 2, height - 22);
    ctx.scale(k, k);
    ctx.fillStyle = '#62c24a';
    ctx.strokeStyle = '#241a2e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-width / 2 / k + 10, 2, width / k - 20, 30, 12);
    ctx.fill();
    ctx.stroke();
    drawCastle(ctx, { castle, crew }, { t: performance.now() / 1000, cutaway: false });
  };
  paint();
  const timer = setInterval(() => {
    if (!canvas.isConnected) clearInterval(timer);
    else paint();
  }, 80);
  return canvas;
}

function upgradeButton(label, price, action, message) {
  return h('button', {
    class: `btn buy${canAfford(app.profile, price) ? '' : ' poor'}`,
    onclick: () => buy(action, message),
  }, h('span', null, label), priceTag(price, app.profile.wallet));
}

function keepTab(p) {
  const size = castleSize(p.castle.level);
  const next = castleSize(Math.min(MAX_CASTLE_LEVEL, p.castle.level + 1));
  const gains = [];
  if (next.cols * next.rows > size.cols * size.rows) gains.push(`${next.cols * next.rows - size.cols * size.rows} more rooms`);
  if (next.crew > size.crew) gains.push('room for another hero');
  const a = perkSlots(p.castle.level);
  const b = perkSlots(p.castle.level + 1);
  if (b.offense > a.offense) gains.push('an offense perk slot');
  if (b.defense > a.defense) gains.push('a defense perk slot');
  const hp = cellHealth(p.castle.fort, p.castle.level);
  return h('div', { class: 'columns' },
    h('section', { class: 'panel center' }, castlePreview(loadoutOf(p))),
    h('section', { class: 'panel grow' },
      h('h2', null, `Castle level ${p.castle.level}`),
      h('p', null, `${size.cols}×${size.rows} rooms, ${size.crew} heroes, perk slots: ${a.offense} offense and ${a.defense} defense.`),
      bar(p.castle.level / MAX_CASTLE_LEVEL, `${p.castle.level} / ${MAX_CASTLE_LEVEL}`),
      p.castle.level < MAX_CASTLE_LEVEL ? [
        h('p', { class: 'hint' }, `Next level: ${gains.length ? gains.join(', ') : 'sturdier rooms and a grander look'}.`),
        upgradeButton('Enlarge castle', priceOf.castle(p), upgradeCastle, 'Your castle has grown!'),
      ] : h('p', null, 'The grandest keep in the realm.'),
      h('h2', null, `Fortification ${p.castle.fort} · ${FORT_TIERS[fortTier(p.castle.fort)]}`),
      h('p', null, `Each room takes ${hp} damage.${p.castle.fort < MAX_FORT_LEVEL ? ` Next: ${cellHealth(p.castle.fort + 1, p.castle.level)}.` : ''} New material every four levels.`),
      bar(p.castle.fort / MAX_FORT_LEVEL, `${p.castle.fort} / ${MAX_FORT_LEVEL}`),
      p.castle.fort < MAX_FORT_LEVEL ? upgradeButton('Fortify walls', priceOf.fort(p), upgradeFort, 'The masons are done. Walls reinforced!') : null));
}

function perkTab(p) {
  const slots = perkSlots(p.castle.level);
  const column = (side, title) => {
    const used = p.equipped.filter((id) => PERKS.find((x) => x.id === id).side === side).length;
    return h('section', { class: 'panel grow' },
      h('h2', null, `${title} · ${used}/${slots[side]} fitted`),
      PERKS.filter((x) => x.side === side).map((perk) => {
        const level = p.perks[perk.id] || 0;
        const on = p.equipped.includes(perk.id);
        return h('div', { class: `item${on ? ' on' : ''}` },
          h('div', { class: 'grow' },
            h('b', null, perk.name), perk.gear ? h('em', null, ' gear') : null,
            h('small', null, perk.desc),
            h('div', { class: 'pips' }, Array.from({ length: MAX_PERK_LEVEL }, (_, i) => h('i', { class: i < level ? 'full' : '' })))),
          h('div', { class: 'col' },
            level < MAX_PERK_LEVEL ? upgradeButton(level ? 'Upgrade' : 'Build', priceOf.perk(p, perk.id), (q) => upgradePerk(q, perk.id), `${perk.name} improved.`) : h('span', { class: 'maxed' }, 'Maxed'),
            level ? h('button', { class: 'btn small plain', onclick: () => buy((q) => togglePerk(q, perk.id)) }, on ? 'Unfit' : 'Fit') : null));
      }));
  };
  return h('div', { class: 'columns scroll' }, column('offense', 'Offense'), column('defense', 'Defense'));
}

function stat(name, value, max) {
  return h('div', { class: 'stat' }, h('span', null, name), bar(value / max, ''));
}

function wheelTab(p) {
  return h('div', { class: 'cards scroll' }, WHEELS.map((w) => {
    const owned = p.wheels.owned[w.id];
    const stats = wheelStats(w.id, owned || 1);
    const on = p.wheels.equipped === w.id;
    return h('div', { class: `panel card${on ? ' on' : ''}` },
      h('h3', null, icon('wheel', 22), w.name, owned ? h('em', null, ` level ${owned}`) : null),
      h('p', null, w.desc),
      stat('Distance', stats.drive, 340),
      stat('Climbing', Math.min(stats.grip, 1.9), 1.9),
      stat('Steadiness', stats.stability + 0.5, 1.45),
      h('div', { class: 'row' },
        !owned ? upgradeButton('Buy', priceOf.wheelBuy(p, w.id), (q) => buyWheels(q, w.id), `${w.name} fitted!`) : null,
        owned && owned < MAX_WHEEL_LEVEL ? upgradeButton('Upgrade', priceOf.wheelUp(p, w.id), (q) => upgradeWheels(q, w.id), `${w.name} improved.`) : null,
        owned && !on ? h('button', { class: 'btn small plain', onclick: () => buy((q) => equipWheels(q, w.id)) }, 'Fit') : null,
        on ? h('span', { class: 'maxed' }, 'Fitted') : null));
  }));
}

function staffTab(p) {
  return h('div', { class: 'cards scroll' }, STAFF.map((s) => {
    const level = p.staff[s.id];
    return h('div', { class: 'panel card' },
      h('h3', null, s.name, h('em', null, ` level ${level}`)),
      h('p', null, s.desc),
      h('p', { class: 'hint' }, `Current discount: ${Math.round(staffDiscount(p, s.id) * 100)}%`),
      bar(level / MAX_STAFF_LEVEL, `${level} / ${MAX_STAFF_LEVEL}`),
      level < MAX_STAFF_LEVEL ? upgradeButton(level ? 'Train' : 'Hire', priceOf.staff(p, s.id), (q) => trainStaff(q, s.id), `${s.name} trained.`) : h('span', { class: 'maxed' }, 'Fully trained'));
  }));
}

register('workshop', (root) => {
  const p = app.profile;
  const tabs = [['keep', 'Keep'], ['perks', 'Offense & defense'], ['wheels', 'Wheels'], ['staff', 'Workers']];
  const views = { keep: keepTab, perks: perkTab, wheels: wheelTab, staff: staffTab };
  root.append(
    header('Castle workshop'),
    h('nav', { class: 'tabs' }, tabs.map(([id, label]) => h('button', {
      class: `tab${tab === id ? ' on' : ''}`,
      onclick: () => {
        tab = id;
        play('click');
        rerender();
      },
    }, label))),
    views[tab](p),
  );
});

export { clear };
