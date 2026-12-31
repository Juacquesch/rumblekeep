// Playing a friend: host a room, share the code, start when both are ready.
import { h, heroPortrait, icon } from '../dom.js';
import { app, register, header, rerender, show, toast, save } from '../app.js';
import { wallName } from '../../core/walls.js';
import { openRoom, cleanCode, validCode, PROTOCOL } from '../../net/session.js';
import { loadoutOf } from '../../core/profile.js';
import { sanitizeLoadout } from '../../core/castle.js';
import { block } from '../../core/shape.js';
import { BIOMES, BIOME_BY_ID } from '../../core/data/biomes.js';
import { HERO_BY_ID } from '../../core/data/heroes.js';
import { play } from '../../audio/sound.js';
import { aiNextSeed } from '../../core/ai.js';
import { modePicker } from '../modepicker.js';
import { MODE_BY_ID, cleanMode } from '../../core/data/modes.js';

const room = { net: null, friend: null, fair: true, mode: null, world: 'random', busy: false, watch: null, pulse: null };

export function leaveRoom() {
  room.net?.close();
  room.net = null;
  room.friend = null;
  room.mode = null;
  room.busy = false;
  clearInterval(room.watch);
  clearInterval(room.pulse);
}

/** Levels both keeps out so the match is about aim. */
function fairLoadout(l) {
  return sanitizeLoadout({
    ...l,
    castleLevel: 8,
    rooms: block(3, 3, 3), // the same plain stone square for both
    wheels: { id: l.wheels.id, level: 3 },
    perks: Object.fromEntries(Object.keys(l.perks).map((k) => [k, 2])),
    crew: l.crew.map((m) => ({ ...m, level: 4 })),
  });
}

/** The host's choice of mode; until the lobby is touched, the one last played. */
const siegeMode = () => cleanMode(room.mode || app.profile.siegeMode);

const hello = () => ({ t: 'hello', protocol: PROTOCOL, loadout: loadoutOf(app.profile), fair: room.fair, mode: siegeMode() });

function begin(setup, side) {
  show('battle', { mode: 'online', net: room.net, setup, side, keepNet: false });
}

function startAsHost() {
  if (!room.net || !room.friend) return;
  let mine = loadoutOf(app.profile);
  let theirs = sanitizeLoadout(room.friend.loadout);
  if (room.fair) {
    mine = fairLoadout(mine);
    theirs = fairLoadout(theirs);
  }
  const setup = {
    seed: aiNextSeed(app.rng),
    biomeId: room.world === 'random' ? BIOMES[Math.floor(Math.random() * BIOMES.length)].id : room.world,
    first: Math.random() < 0.5 ? 0 : 1,
    mode: siegeMode(),
    sides: [{ name: mine.name, loadout: mine }, { name: theirs.name, loadout: theirs }],
  };
  room.net.send({ t: 'start', setup });
  begin(setup, 0);
}

function lobbyMessage(msg) {
  if (msg.t === 'hello') {
    if (msg.protocol !== PROTOCOL) {
      toast('Your friend runs a different version. Both should update.', 'bad');
      return;
    }
    const fresh = !room.friend;
    room.friend = { loadout: sanitizeLoadout(msg.loadout) };
    if (room.net.role === 'guest') {
      room.fair = !!msg.fair;
      room.mode = cleanMode(msg.mode);
    }
    if (fresh) {
      play('turn');
      // Answer so the other side learns about us too.
      room.net.send(hello());
    }
    if (app.current === 'online') rerender();
  } else if (msg.t === 'options' && room.net.role === 'guest') {
    room.fair = !!msg.fair;
    room.mode = cleanMode(msg.mode);
    if (app.current === 'online') rerender();
  } else if (msg.t === 'start' && room.net.role === 'guest') {
    const s = msg.setup;
    if (!s || !BIOME_BY_ID[s.biomeId] || !Array.isArray(s.sides) || s.sides.length !== 2) return;
    begin({
      seed: Number(s.seed) >>> 0,
      biomeId: s.biomeId,
      first: s.first === 1 ? 1 : 0,
      mode: cleanMode(s.mode),
      sides: s.sides.map((x) => ({ name: String(x.name), loadout: sanitizeLoadout(x.loadout) })),
    }, 1);
  } else if (msg.t === 'bye') {
    toast('Your friend left the room.', 'bad');
    leaveRoom();
    if (app.current === 'online') rerender();
  }
}

/** Drops a friend from the lobby once their heartbeat stops. */
function watchLobby() {
  clearInterval(room.pulse);
  room.pulse = setInterval(() => {
    if (app.current !== 'online' || !room.friend || !room.net || room.net.quietFor() < 20000) return;
    room.friend = null;
    toast('Lost contact with your friend.', 'bad');
    rerender();
  }, 3000);
}

async function enter(role, code) {
  if (room.busy) return;
  room.busy = true;
  rerender();
  try {
    room.net = await openRoom(role, code);
    room.net.onMessage(lobbyMessage);
    watchLobby();
    if (role === 'guest') {
      room.net.send(hello());
      // Keep knocking until the host answers.
      let tries = 0;
      room.watch = setInterval(() => {
        if (room.friend || !room.net) clearInterval(room.watch);
        else if (++tries > 6) {
          clearInterval(room.watch);
          toast('Nobody answered. Check the code.', 'bad');
          leaveRoom();
          if (app.current === 'online') rerender();
        } else room.net.send(hello());
      }, 2500);
    }
  } catch (e) {
    toast(e.message, 'bad');
    room.net = null;
  }
  room.busy = false;
  if (app.current === 'online') rerender();
}

function crewLine(title, loadout) {
  const walls = Math.round(loadout.rooms.reduce((a, x) => a + x.w, 0) / loadout.rooms.length);
  return h('div', { class: 'item' },
    h('div', { class: 'grow' },
      h('b', null, title),
      h('small', null, `Castle ${loadout.castleLevel} · ${loadout.rooms.length} rooms · ${wallName(walls)} walls`),
      h('div', { class: 'row wrap' }, loadout.crew.map((m) => h('span', { class: 'chip', title: HERO_BY_ID[m.type].name }, heroPortrait(m.type, 34), `${m.level}`)))));
}

register('online', (root, params) => {
  if (params.resume) {
    params.resume = false;
    if (room.net) {
      room.net.onMessage(lobbyMessage);
      // Our keep or name may have changed since we last said hello.
      room.net.send(hello());
      watchLobby();
    }
  }
  const body = h('div', { class: 'columns center' });
  // Leaving this screen for the menu closes the room, so nobody waits on us.
  root.append(header('Online PvP', () => { leaveRoom(); show('menu'); }), body);

  if (!room.net) {
    const input = h('input', {
      type: 'text', maxlength: '7', placeholder: 'ROOM CODE', class: 'code-input', spellcheck: 'false',
      oninput: (e) => { e.target.value = cleanCode(e.target.value); },
      onkeydown: (e) => {
        if (e.key === 'Enter' && validCode(cleanCode(e.target.value))) enter('guest', e.target.value);
      },
    });
    body.append(
      h('section', { class: 'panel center online-card' },
        icon('globe', 84),
        h('h2', null, 'Host a room'),
        h('p', null, 'You get a code to send to your friend.'),
        h('button', { class: 'btn big gold', disabled: room.busy, onclick: () => enter('host') }, room.busy ? 'Connecting…' : 'Create room')),
      h('section', { class: 'panel center online-card' },
        icon('duo', 84),
        h('h2', null, 'Join a room'),
        input,
        h('button', {
          class: 'btn big green',
          disabled: room.busy,
          onclick: () => {
            if (validCode(cleanCode(input.value))) enter('guest', input.value);
            else toast('Room codes are 7 characters.', 'bad');
          },
        }, 'Join')),
      h('p', { class: 'hint wide' }, 'Both players need the game and an internet connection. Moves are encrypted with the room code and passed through a free public message relay; your name and keep are all that is shared.'),
    );
    return;
  }

  const host = room.net.role === 'host';
  const world = h('select', { onchange: (e) => { room.world = e.target.value; } },
    h('option', { value: 'random' }, 'Surprise us'), BIOMES.map((b) => h('option', { value: b.id }, b.name)));
  world.value = room.world;

  body.append(h('section', { class: 'panel lobby-panel scroll' },
    host ? [
      h('h2', null, 'Send this code to your friend'),
      h('div', { class: 'code' }, room.net.code),
      h('button', {
        class: 'btn small plain',
        onclick: async () => {
          try {
            await navigator.clipboard.writeText(room.net.code);
            toast('Code copied.');
          } catch {
            toast('Copy it by hand this time.', 'bad');
          }
        },
      }, 'Copy code'),
    ] : h('h2', null, `Room ${room.net.code}`),
    crewLine(`${app.profile.name} (you)`, loadoutOf(app.profile)),
    room.friend ? crewLine(room.friend.loadout.name, room.friend.loadout) : h('p', { class: 'waiting' }, host ? 'Waiting for your friend…' : 'Looking for the host…'),
    h('label', { class: 'setting', style: 'width:100%' }, 'Fair fight: keeps and heroes set to the same level', h('input', {
      type: 'checkbox', class: 'switch', checked: room.fair, disabled: !host,
      onchange: (e) => {
        room.fair = e.target.checked;
        room.net.send({ t: 'options', fair: room.fair, mode: siegeMode() });
      },
    })),
    host ? h('div', { class: 'lobby-mode' }, modePicker(siegeMode(), (id) => {
      room.mode = id;
      app.profile.siegeMode = id;
      save();
      room.net.send({ t: 'options', fair: room.fair, mode: id });
    })) : room.friend ? h('p', { class: 'mode-line' }, h('b', null, `${MODE_BY_ID[siegeMode()].name}. `), MODE_BY_ID[siegeMode()].short) : null,
    host ? h('label', null, 'World', world) : null,
    h('div', { class: 'row' },
      h('button', { class: 'btn plain', onclick: () => { leaveRoom(); rerender(); } }, 'Leave room'),
      host ? h('button', { class: 'btn big gold', disabled: !room.friend, onclick: startAsHost }, 'Start battle') : h('p', { class: 'hint' }, room.friend ? 'The host starts the battle.' : '')),
  ));
});

// Closing the window says goodbye.
window.addEventListener('pagehide', leaveRoom);
