// Just enough MQTT 3.1.1 over WebSocket to pass messages between two players.
const enc = new TextEncoder();
const dec = new TextDecoder();

function lengthBytes(n) {
  const out = [];
  do {
    let b = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) b |= 128;
    out.push(b);
  } while (n > 0);
  return out;
}

function packet(type, ...parts) {
  const length = parts.reduce((a, p) => a + p.length, 0);
  const head = [type, ...lengthBytes(length)];
  const out = new Uint8Array(head.length + length);
  out.set(head, 0);
  let at = head.length;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const u16 = (n) => new Uint8Array([(n >> 8) & 255, n & 255]);
const str = (s) => {
  const b = enc.encode(s);
  const out = new Uint8Array(b.length + 2);
  out.set(u16(b.length), 0);
  out.set(b, 2);
  return out;
};

/** Splits a byte stream into MQTT packets; keeps any unfinished tail. */
export function parsePackets(buffer) {
  const packets = [];
  let at = 0;
  while (at + 2 <= buffer.length) {
    let length = 0;
    let shift = 1;
    let i = at + 1;
    let complete = false;
    while (i < buffer.length && i < at + 5) {
      const b = buffer[i++];
      length += (b & 127) * shift;
      shift *= 128;
      if (!(b & 128)) {
        complete = true;
        break;
      }
    }
    if (!complete || i + length > buffer.length) break;
    packets.push({ type: buffer[at] >> 4, flags: buffer[at] & 15, body: buffer.subarray(i, i + length) });
    at = i + length;
  }
  return { packets, rest: buffer.slice(at) };
}

export function mqttConnect(url, { onMessage, onClose, timeout = 6000 } = {}) {
  return new Promise((resolve, reject) => {
    let ws;
    try {
      ws = new WebSocket(url, 'mqtt');
    } catch (e) {
      reject(e);
      return;
    }
    ws.binaryType = 'arraybuffer';
    let buffer = new Uint8Array(0);
    let nextId = 1;
    let ping = null;
    let open = false;
    let closedByUs = false;
    const waiting = new Map();
    const timer = setTimeout(() => {
      ws.close();
      reject(new Error('Timed out'));
    }, timeout);

    const send = (bytes) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(bytes);
    };

    const client = {
      subscribe(topic) {
        const id = nextId++ % 65535 || 1;
        return new Promise((done) => {
          waiting.set(id, done);
          send(packet(0x82, u16(id), str(topic), new Uint8Array([1])));
        });
      },
      publish(topic, payload) {
        const id = nextId++ % 65535 || 1;
        send(packet(0x32, str(topic), u16(id), payload));
      },
      close() {
        closedByUs = true;
        clearInterval(ping);
        send(packet(0xe0));
        ws.close();
      },
      get connected() {
        return open && ws.readyState === WebSocket.OPEN;
      },
    };

    ws.onopen = () => {
      const clientId = `rk-${Math.random().toString(36).slice(2, 12)}`;
      send(packet(0x10, str('MQTT'), new Uint8Array([4, 2]), u16(30), str(clientId)));
    };

    ws.onmessage = (event) => {
      const chunk = new Uint8Array(event.data);
      const joined = new Uint8Array(buffer.length + chunk.length);
      joined.set(buffer, 0);
      joined.set(chunk, buffer.length);
      const { packets, rest } = parsePackets(joined);
      buffer = rest;
      for (const p of packets) {
        if (p.type === 2) {
          clearTimeout(timer);
          if (p.body[1] !== 0) {
            reject(new Error('Refused'));
            ws.close();
            return;
          }
          open = true;
          ping = setInterval(() => send(packet(0xc0)), 20000);
          resolve(client);
        } else if (p.type === 9) {
          const id = (p.body[0] << 8) | p.body[1];
          waiting.get(id)?.();
          waiting.delete(id);
        } else if (p.type === 3) {
          const topicLength = (p.body[0] << 8) | p.body[1];
          const topic = dec.decode(p.body.subarray(2, 2 + topicLength));
          let at = 2 + topicLength;
          const qos = (p.flags >> 1) & 3;
          if (qos > 0) {
            send(packet(0x40, p.body.subarray(at, at + 2)));
            at += 2;
          }
          onMessage?.(topic, p.body.slice(at));
        }
      }
    };

    ws.onerror = () => {
      if (!open) {
        clearTimeout(timer);
        reject(new Error('Could not connect'));
      }
    };
    ws.onclose = () => {
      clearTimeout(timer);
      clearInterval(ping);
      if (open && !closedByUs) onClose?.();
      else if (!open) reject(new Error('Closed'));
      open = false;
    };
  });
}
