// A private room for two, found by a short code. Messages travel through a free
// public relay, encrypted with a key made from the code, so the relay sees noise.
import { mqttConnect } from './mqtt.js';

export const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 7; // first character picks the relay
export const PROTOCOL = 11;

const enc = new TextEncoder();
const dec = new TextDecoder();

export function makeCode(broker) {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH - 1));
  return ALPHABET[broker] + Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

export const cleanCode = (text) => String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
export const validCode = (code) => code.length === CODE_LENGTH && ALPHABET.indexOf(code[0]) >= 0
  && ALPHABET.indexOf(code[0]) < BROKERS.length && [...code].every((c) => ALPHABET.includes(c));

async function keysFor(code) {
  const material = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('rumblekeep-room-v1'), iterations: 150000 },
    material, 384,
  ));
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const room = Array.from(bits.slice(32), (b) => b.toString(16).padStart(2, '0')).join('');
  return { key, topic: `rumblekeep/v1/${room}` };
}

async function seal(key, message) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(message)));
  const out = new Uint8Array(12 + data.byteLength);
  out.set(iv, 0);
  out.set(new Uint8Array(data), 12);
  return out;
}

async function unseal(key, bytes) {
  const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12));
  return JSON.parse(dec.decode(data));
}

/**
 * role is 'host' or 'guest'. Returns a session with send(), onMessage(), close().
 * Messages arrive exactly once and in the order they were sent.
 */
export async function openRoom(role, givenCode) {
  if (!globalThis.crypto?.subtle) throw new Error('Secure connections are not available here.');
  let code = givenCode;
  let client = null;
  let handler = null;
  let statusHandler = null;
  let closed = false;
  let keys = null;
  let sendSeq = 0;
  let expected = 1;
  let peerSession = null;
  let lastHeard = 0;
  const session = Math.random().toString(36).slice(2, 10);
  const early = new Map();
  const outbox = new Map(); // sent but not yet acknowledged: seq -> { msg, at }
  const backlog = [];
  let inbound = Promise.resolve();
  let outbound = Promise.resolve();

  const deliver = (message) => {
    if (handler) handler(message);
    else backlog.push(message);
  };

  const receive = async (bytes) => {
    let envelope;
    try {
      envelope = await unseal(keys.key, bytes);
    } catch {
      return; // not ours, or tampered with
    }
    lastHeard = Date.now();
    if (envelope.from !== peerSession) {
      // A new or restarted friend: start from the oldest message they still hold.
      peerSession = envelope.from;
      expected = Number.isInteger(envelope.base) ? envelope.base : 1;
      early.clear();
    }
    if (envelope.ackFor === session) {
      for (const seq of outbox.keys()) if (seq <= envelope.ack) outbox.delete(seq);
    }
    if (envelope.ping || !Number.isInteger(envelope.seq) || envelope.seq < expected) return;
    early.set(envelope.seq, envelope.msg);
    while (early.has(expected)) {
      const msg = early.get(expected);
      early.delete(expected);
      expected++;
      deliver(msg); // counted as read first, so one bad message cannot wedge the line
    }
  };

  const mine = role === 'host' ? 'h' : 'g';
  const theirs = role === 'host' ? 'g' : 'h';

  async function connect(broker) {
    const link = await mqttConnect(BROKERS[broker], {
      onMessage: (topic, bytes) => {
        inbound = inbound.then(() => receive(bytes)).catch((e) => console.error(e));
      },
      onClose: () => {
        if (closed) return;
        statusHandler?.('lost');
        setTimeout(reconnect, 1500);
      },
    });
    await link.subscribe(`${keys.topic}/${theirs}`);
    return link;
  }

  async function reconnect() {
    if (closed) return;
    try {
      client = await connect(ALPHABET.indexOf(code[0]));
      statusHandler?.('back');
    } catch {
      setTimeout(reconnect, 3000);
    }
  }

  if (role === 'host') {
    let lastError = null;
    for (let i = 0; i < BROKERS.length && !client; i++) {
      code = makeCode(i);
      keys = await keysFor(code);
      try {
        client = await connect(i);
      } catch (e) {
        lastError = e;
      }
    }
    if (!client) throw new Error(`Could not reach any relay. Check your internet connection. (${lastError?.message})`);
  } else {
    code = cleanCode(code);
    if (!validCode(code)) throw new Error('That is not a room code.');
    keys = await keysFor(code);
    try {
      client = await connect(ALPHABET.indexOf(code[0]));
    } catch {
      throw new Error('Could not reach the relay. Check your internet connection.');
    }
  }

  const publish = (envelope) => {
    outbound = outbound.then(async () => {
      if (client?.connected) client.publish(`${keys.topic}/${mine}`, await seal(keys.key, envelope));
    }).catch((e) => console.error(e));
  };

  // Every message says who it is from and how far we have read, so anything that
  // got lost on the way can be sent again.
  const stamp = () => ({
    from: session,
    base: outbox.size ? outbox.keys().next().value : sendSeq + 1,
    ackFor: peerSession,
    ack: expected - 1,
  });

  const heartbeat = setInterval(() => {
    publish({ ...stamp(), ping: true });
    for (const [seq, item] of outbox) {
      if (Date.now() - item.at < 6000 || !client?.connected) continue;
      item.at = Date.now();
      publish({ ...stamp(), seq, msg: item.msg });
    }
  }, 4000);

  return {
    code,
    role,
    send(msg) {
      const seq = ++sendSeq;
      // A copy, so a later resend carries what was true now.
      const copy = structuredClone(msg);
      outbox.set(seq, { msg: copy, at: Date.now() });
      publish({ ...stamp(), seq, msg: copy });
    },
    onMessage(fn) {
      handler = fn;
      while (handler && backlog.length) handler(backlog.shift());
    },
    onStatus(fn) {
      statusHandler = fn;
    },
    quietFor: () => (lastHeard ? Date.now() - lastHeard : 0),
    close() {
      if (closed) return;
      this.send({ t: 'bye' });
      closed = true;
      clearInterval(heartbeat);
      outbound.then(() => setTimeout(() => client?.close(), 300));
    },
  };
}
