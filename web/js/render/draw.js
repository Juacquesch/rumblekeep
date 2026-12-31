// Small canvas helpers shared by all the artwork.
export const INK = '#241a2e';

export function rr(ctx, x, y, w, h, r) {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

export function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
  ctx.closePath();
}

export function poly(ctx, points) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

/** Fill then outline: the game's chunky storybook look. */
export function inked(ctx, fill, width = 2.5, stroke = INK) {
  ctx.fillStyle = fill;
  ctx.fill();
  if (width > 0) {
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

export function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(amount < 0 ? v * (1 + amount) : v + (255 - v) * amount)));
  return `#${((1 << 24) | (f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).slice(1)}`;
}

export function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Repeatable pseudo-random number in [0,1) for decorating things. */
export function noise(a, b = 0) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function star(ctx, x, y, r, points = 5, inner = 0.45) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const d = i % 2 ? r * inner : r;
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d;
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.closePath();
}

export function flame(ctx, x, y, size, t, seed = 0) {
  const flick = 0.85 + 0.25 * Math.sin(t * 13 + seed * 7) + 0.1 * Math.sin(t * 29 + seed);
  const h = size * flick;
  const layers = [['#ff5a1f', 1], ['#ffa22b', 0.68], ['#ffe27a', 0.38]];
  for (const [color, k] of layers) {
    ctx.beginPath();
    ctx.moveTo(x - size * 0.38 * k, y);
    ctx.quadraticCurveTo(x - size * 0.45 * k, y - h * 0.55 * k, x + Math.sin(t * 9 + seed) * 3, y - h * k);
    ctx.quadraticCurveTo(x + size * 0.45 * k, y - h * 0.55 * k, x + size * 0.38 * k, y);
    ctx.quadraticCurveTo(x, y + size * 0.18 * k, x - size * 0.38 * k, y);
    ctx.fillStyle = color;
    ctx.fill();
  }
}

// What each health bar is showing, so lost health drains away instead of jumping.
const shown = new WeakMap();

/** The "just lost" mark behind a bar: holds for a moment after a hit, then slides down. */
export function trailing(key, value, span) {
  const now = performance.now();
  const last = shown.get(key) || { trail: value, value, at: now, hit: 0 };
  const hit = value < last.value ? now : last.hit;
  const trail = now - hit < 350 ? Math.max(last.trail, value) : Math.max(value, last.trail - (span * (now - last.at)) / 900);
  shown.set(key, { trail, value, at: now, hit });
  return trail;
}

/** A short label on a dark capsule, centred on a point. */
export function pill(ctx, text, x, y, color = '#ffffff', size = 15) {
  ctx.font = `900 ${size}px ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", system-ui`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + size * 1.2;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - size * 0.85, w, size * 1.7, size);
  ctx.fillStyle = 'rgba(18,13,46,0.86)';
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillText(text, x, y + 1);
}
