// The icon set: drawn for Rumblekeep on a 24×24 grid with one dark outline weight,
// so currencies, menus and battle controls look like they belong together.
const O = '#1a1233';
const S = `stroke="${O}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"`;
const L = 'stroke="#fff" stroke-width="1.3" stroke-linecap="round" fill="none" opacity=".75"';

const ICONS = {
  coins: `<circle cx="12" cy="12" r="10" fill="#ffca2c" ${S}/><circle cx="12" cy="12" r="6.2" fill="#ffe071" stroke="#c9820c" stroke-width="1.4"/><path d="M14.4 10a3.2 3.2 0 1 0 .3 4h-2.4" fill="none" stroke="#9a5f08" stroke-width="1.8" stroke-linecap="round"/><path d="M6 8.5a7 7 0 0 1 4-3.5" ${L}/>`,
  wood: `<g transform="rotate(-24 12 12)"><rect x="2.5" y="7" width="17" height="10" rx="3.5" fill="#b5753c" ${S}/><ellipse cx="18.5" cy="12" rx="3.2" ry="5" fill="#f0c58a" ${S}/><ellipse cx="18.5" cy="12" rx="1.2" ry="2.2" fill="none" stroke="#9a6030" stroke-width="1.1"/><path d="M5 10h7M6 13.5h5" stroke="#7b4a22" stroke-width="1.2" stroke-linecap="round"/></g>`,
  stone: `<path d="M3.5 17 6 8.5 12 4l7 4 2 8.5-5 4H7.5z" fill="#a4b0c4" ${S}/><path d="m8 10 4-2.5 4 3-2.5 4" fill="none" stroke="#e9eefa" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  diamonds: `<path d="M7 3.5h10l5 6.5-10 11.5L2 10z" fill="#4fdcff" ${S}/><path d="M2 10h20M9 3.5 7 10l5 11.5L17 10l-2-6.500" fill="none" stroke="#1784b4" stroke-width="1.2"/><path d="M7 5.500 5 8.500" ${L}/>`,
  card: `<rect x="5" y="2.500" width="14" height="19" rx="3" fill="#fff4d6" ${S}/><circle cx="12" cy="9.500" r="3.4" fill="#b266ff"/><path d="M7.500 18.500c.6-3.2 2.2-4.8 4.5-4.8s3.900 1.6 4.5 4.8z" fill="#b266ff"/>`,
  trophy: `<path d="M7 3.500h10V9a5 5 0 0 1-10 0z" fill="#ffd23f" ${S}/><path d="M7 5.500H3.500c0 3.500 1.5 5 4 5M17 5.500h3.5c0 3.500-1.5 5-4 5" fill="none" ${S}/><path d="M10 14h4v3.500h3V21H7v-3.500h3z" fill="#e9a826" ${S}/>`,
  wheel: `<circle cx="12" cy="12" r="9.500" fill="#b5753c" ${S}/><circle cx="12" cy="12" r="6.500" fill="#5b3b22"/><path d="M12 5.500v13M5.500 12h13M7.400 7.400l9.2 9.2M16.600 7.400l-9.2 9.2" stroke="#d99b5e" stroke-width="1.7"/><circle cx="12" cy="12" r="2.8" fill="#ffd23f" ${S}/>`,
  swords: `<path d="M3 3h4l10 10-3 3L4 6z" fill="#e8eefc" ${S}/><path d="M21 3h-4L7 13l3 3L20 6z" fill="#cdd8f0" ${S}/><path d="m4.500 15.500 4 4M19.500 15.500l-4 4" fill="none" stroke="${O}" stroke-width="4.6" stroke-linecap="round"/><path d="m4.500 15.500 4 4M19.500 15.500l-4 4" fill="none" stroke="#ffb72b" stroke-width="2.2" stroke-linecap="round"/><path d="m4 20 2-2M20 20l-2-2" stroke="${O}" stroke-width="3" stroke-linecap="round"/>`,
  castle: `<path d="M3 21V8h2.500V5.500H8V8h2V4h4v4h2V5.500h2.500V8H21v13z" fill="#c9d3ee" ${S}/><path d="M10 21v-4.500a2 2 0 0 1 4 0V21z" fill="#7b4a22" ${S}/><path d="M6 11.500h2v2.500H6zM16 11.500h2v2.500h-2z" fill="${O}"/>`,
  helm: `<path d="M4 20v-8a8 8 0 0 1 16 0v8h-5v-5h-2v3h-2v-3H9v5z" fill="#c9d3ee" ${S}/><path d="M4.500 12h15" stroke="${O}" stroke-width="1.8"/><path d="M12 4c0-2 2.500-2.800 5-2-1.500.8-2.500 2-2.800 3.200" fill="#ff5a48" ${S}/><path d="M7 9a6 6 0 0 1 3-2.5" ${L}/>`,
  chest: `<path d="M3 11c0-4 3-6.500 9-6.500s9 2.500 9 6.500z" fill="#c98a4a" ${S}/><rect x="3" y="11" width="18" height="9" rx="1.5" fill="#a86b34" ${S}/><path d="M7 5.500V20M17 5.500V20" stroke="#6d5a4a" stroke-width="2.4"/><rect x="9.800" y="9.500" width="4.4" height="5" rx="1" fill="#ffd23f" ${S}/>`,
  scroll: `<path d="M6 3h12a2 2 0 0 1 2 2v2h-4V5M16 5v14a2.5 2.500 0 0 1-2.500 2.500H6A2.5 2.500 0 0 1 3.500 19v-1.500H12V19a2 2 0 0 0 2 2.500" fill="none" ${S}/><path d="M6 3h11v16a2 2 0 0 1-4 0v-1.500H6z" fill="#fff1cc" ${S}/><path d="M9 7.500h5M9 11h5M9 14h3" stroke="#a8703a" stroke-width="1.5" stroke-linecap="round"/>`,
  banner: `<path d="M5 3h14v18l-7-4.500L5 21z" fill="#b266ff" ${S}/><path d="m12 6 1.500 3.1 3.4.4-2.5 2.400.7 3.400-3.1-1.7-3.1 1.7.7-3.4-2.5-2.400 3.4-.4z" fill="#ffd23f" stroke="${O}" stroke-width="1.1" stroke-linejoin="round"/>`,
  person: `<circle cx="12" cy="7.500" r="4.5" fill="#ffd9b0" ${S}/><path d="M3.500 21c.7-5 4-7.500 8.5-7.500s7.800 2.5 8.5 7.500z" fill="#43a0ff" ${S}/>`,
  gear: `<path d="M10.200 2.500h3.6l.5 2.700 1.8.800 2.300-1.6 2.500 2.500-1.6 2.300.8 1.8 2.700.5v3.600l-2.7.500-.8 1.8 1.6 2.300-2.500 2.500-2.300-1.6-1.8.800-.5 2.700h-3.6l-.5-2.700-1.8-.800-2.3 1.6-2.5-2.500 1.6-2.300-.8-1.8-2.7-.5v-3.6l2.7-.5.800-1.8-1.6-2.300 2.5-2.500 2.3 1.6 1.8-.8z" fill="#c9d3ee" ${S}/><circle cx="12" cy="12" r="3.6" fill="#5a6390" ${S}/>`,
  help: `<circle cx="12" cy="12" r="10" fill="#43a0ff" ${S}/><path d="M9 9.200a3 3 0 1 1 4.200 2.800c-.8.400-1.2 1-1.2 1.900v.3" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="17.500" r="1.5" fill="#fff"/>`,
  globe: `<circle cx="12" cy="12" r="10" fill="#43a0ff" ${S}/><path d="M7 4.500c2 1 1.500 3 .5 4s-3 .5-4.5 2M21 9c-3 .5-4 2-3 3.5s0 3.500-2 4-1.500 3-2.500 5" fill="#62d16a" stroke="${O}" stroke-width="1.2" stroke-linejoin="round"/><path d="M6 7a8 8 0 0 1 4-3" ${L}/>`,
  duo: `<circle cx="8" cy="8" r="3.8" fill="#ffd9b0" ${S}/><path d="M1.500 20c.4-4.500 3-7 6.500-7s6.100 2.500 6.500 7z" fill="#ff6152" ${S}/><circle cx="16.500" cy="9" r="3.4" fill="#ffd9b0" ${S}/><path d="M11.500 20c.4-4 2.200-6.200 5-6.200s5.600 2.200 6 6.200z" fill="#43a0ff" ${S}/>`,
  back: '<path d="M14.500 4.500 7 12l7.500 7.5" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>',
  left: '<path d="M15 5 7 12l8 7z" fill="#fff" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>',
  right: '<path d="m9 5 8 7-8 7z" fill="#fff" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>',
  lock: `<path d="M7.500 11V7.500a4.5 4.500 0 0 1 9 0V11" fill="none" ${S}/><rect x="4.500" y="10.500" width="15" height="11" rx="2.5" fill="#ffd23f" ${S}/><circle cx="12" cy="15.500" r="1.8" fill="${O}"/><path d="M12 16v2.500" stroke="${O}" stroke-width="1.8" stroke-linecap="round"/>`,
  check: `<circle cx="12" cy="12" r="10" fill="#52c752" ${S}/><path d="m7 12.500 3.4 3.4L17 9" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  flame: `<path d="M12 2c1 4 6.500 6 6.500 12a6.5 6.500 0 0 1-13 0c0-3 1.5-4.500 2.500-5.500.2 2 1 3 2 3.500C9.500 8 10.500 4.500 12 2z" fill="#ff7a2c" ${S}/><path d="M12 11c.5 2 3 3 3 5.500a3 3 0 0 1-6 0c0-2 2-3 3-5.500z" fill="#ffd23f"/>`,
  skip: '<path d="m4 5 8 7-8 7zM13 5l8 7-8 7z" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>',
  eye: `<path d="M2 12c2.500-4.500 6-6.800 10-6.800s7.500 2.3 10 6.8c-2.5 4.500-6 6.800-10 6.800S4.500 16.500 2 12z" fill="#fff" ${S}/><circle cx="12" cy="12" r="3.6" fill="#43a0ff" ${S}/>`,
  pause: '<rect x="6" y="5" width="4.5" height="14" rx="1.5" fill="#fff"/><rect x="13.500" y="5" width="4.5" height="14" rx="1.5" fill="#fff"/>',
  sound: `<path d="M3 9h4l5-4.500v15L7 15H3z" fill="#c9d3ee" ${S}/><path d="M15.500 9a4.5 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11" fill="none" stroke="#c9d3ee" stroke-width="1.8" stroke-linecap="round"/>`,
  music: `<path d="M9 18V5l11-2v13" fill="none" stroke="#c9d3ee" stroke-width="2.2" stroke-linejoin="round"/><circle cx="6.500" cy="18" r="3" fill="#b266ff" ${S}/><circle cx="17.500" cy="16" r="3" fill="#b266ff" ${S}/>`,
  download: `<circle cx="12" cy="12" r="10" fill="#52c752" ${S}/><path d="M12 6v9m-4-3.500 4 4 4-4M7.500 18h9" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,
  clock: `<circle cx="12" cy="12" r="9.500" fill="#fff4da" ${S}/><path d="M12 6.500V12l4 2.5" fill="none" stroke="${O}" stroke-width="2" stroke-linecap="round"/>`,
  star: `<path d="m12 2.500 2.9 6 6.600.9-4.800 4.6 1.2 6.500-5.900-3.2-5.900 3.2 1.2-6.500L2.500 9.400l6.600-.9z" fill="#ffd23f" ${S}/>`,
  heart: `<path d="M12 20.500C5 16 2.500 12.500 2.500 8.800 2.500 6 4.600 4 7.300 4c2 0 3.700 1.100 4.700 2.8C13 5.100 14.700 4 16.700 4c2.700 0 4.8 2 4.8 4.800 0 3.700-2.5 7.200-9.5 11.700z" fill="#ff5a6e" ${S}/>`,
  target: `<circle cx="12" cy="12" r="10" fill="#fff" ${S}/><circle cx="12" cy="12" r="6.500" fill="#ff5a48"/><circle cx="12" cy="12" r="3.2" fill="#fff"/><circle cx="12" cy="12" r="1.3" fill="#ff5a48"/>`,
  shield: `<path d="M12 2.500 20 6v6c0 5-3.500 8-8 9.500C7.500 20 4 17 4 12V6z" fill="#43a0ff" ${S}/><path d="M12 5v13.500c3-1.200 5.5-3.4 5.500-6.500V7.500z" fill="#2468d8"/>`,
  hammer: `<path d="m4 20 9-9" stroke="${O}" stroke-width="4.6" stroke-linecap="round"/><path d="m4 20 9-9" stroke="#b5753c" stroke-width="2.4" stroke-linecap="round"/><path d="m10 7 4-4 3 1 4 4-4 4-7-4z" fill="#c9d3ee" ${S}/>`,
  skull: `<path d="M12 2.500c-5 0-8 3.500-8 7.500 0 2.500 1 4 2.500 5v3.500h3v-2H11v2h2v-2h1.500v2h3V15c1.500-1 2.500-2.500 2.500-5 0-4-3-7.500-8-7.500z" fill="#efeaff" ${S}/><circle cx="8.500" cy="10.500" r="2.3" fill="${O}"/><circle cx="15.500" cy="10.500" r="2.3" fill="${O}"/><path d="m12 12.500-1.500 2.500h3z" fill="${O}"/>`,
  mouse: `<rect x="6" y="2.500" width="12" height="19" rx="6" fill="#fff4da" ${S}/><path d="M12 2.500V10M6 10h12" stroke="${O}" stroke-width="1.6"/><path d="M12 3.300c-3 0-5.2 2.4-5.2 5.700v.2H12z" fill="#43a0ff"/>`,

  // Perks and gear.
  powder: `<path d="M7 4h10c2 5 2 11 0 16H7C5 15 5 9 7 4z" fill="#b5753c" ${S}/><path d="M6 8h12M6 16h12" stroke="#5a6390" stroke-width="2.2"/><path d="m12 10 1.2 2 2 .3-1.5 1.5.4 2-2.1-1-2.1 1 .4-2-1.5-1.5 2-.3z" fill="#ff7a2c"/>`,
  watchtower: `<path d="M7 21 9 10h6l2 11z" fill="#c9d3ee" ${S}/><path d="M6 10V5h2v2h3V5h2v2h3V5h2v5z" fill="#a4b0c4" ${S}/><path d="M11 13h2v3h-2z" fill="${O}"/>`,
  drums: `<path d="M4 9v8c0 1.800 3.600 3.200 8 3.2s8-1.4 8-3.2V9" fill="#ff6152" ${S}/><ellipse cx="12" cy="9" rx="8" ry="3.4" fill="#fff1cc" ${S}/><path d="m4 11 4 8 4-6.500 4 6.500 4-8" fill="none" stroke="#ffd23f" stroke-width="1.4"/><path d="m3 2.500 6 5M21 2.500l-6 5" stroke="${O}" stroke-width="2.4" stroke-linecap="round"/>`,
  ballista: `<path d="M3 9c4-6 14-6 18 0" fill="none" stroke="${O}" stroke-width="4.4" stroke-linecap="round"/><path d="M3 9c4-6 14-6 18 0" fill="none" stroke="#b5753c" stroke-width="2.2" stroke-linecap="round"/><path d="M3 9l9 5 9-5" fill="none" stroke="#e9eefa" stroke-width="1.3"/><path d="M12 3v15" stroke="${O}" stroke-width="3.6"/><path d="M12 4v14" stroke="#ffd23f" stroke-width="1.6"/><path d="m12 1 2.500 4h-5zM7 21l5-4 5 4z" fill="#c9d3ee" ${S}/>`,
  bulwark: `<path d="M3 20v-9h4v2h3v-2h4v2h3v-2h4v9z" fill="#a4b0c4" ${S}/><path d="M3 16h18M9 16v4M15 16v4" stroke="${O}" stroke-width="1.3"/><path d="M12 2.500 16 4v2.500c0 2.500-1.800 3.8-4 4.500-2.200-.7-4-2-4-4.500V4z" fill="#43a0ff" ${S}/>`,
  buckets: `<path d="m5 9 2 12h10l2-12z" fill="#b5753c" ${S}/><path d="M6 13h12M6.700 17h10.6" stroke="#5a6390" stroke-width="1.6"/><ellipse cx="12" cy="9" rx="7" ry="2.6" fill="#4fdcff" ${S}/><path d="M7 7c0-7 10-7 10 0" fill="none" ${S}/>`,
  crew: `<path d="m4 20 9-9" stroke="${O}" stroke-width="4.6" stroke-linecap="round"/><path d="m4 20 9-9" stroke="#b5753c" stroke-width="2.4" stroke-linecap="round"/><path d="m10 7 4-4 3 1 4 4-4 4-7-4z" fill="#c9d3ee" ${S}/><path d="M17 15v7m-3.500-3.500h7" stroke="#52c752" stroke-width="3" stroke-linecap="round"/>`,
  anchor: `<circle cx="12" cy="5" r="2.6" fill="none" stroke="#c9d3ee" stroke-width="2"/><path d="M12 8v13M8 11h8M4 14c.5 4.500 4 7 8 7s7.500-2.5 8-7" fill="none" stroke="${O}" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 8v13M8 11h8M4 14c.5 4.500 4 7 8 7s7.500-2.5 8-7" fill="none" stroke="#c9d3ee" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
  ward: `<path d="M3 19a9 10 0 0 1 18 0z" fill="#8fe8ff" fill-opacity=".55" ${S}/><path d="M2.500 19h19" stroke="${O}" stroke-width="2.4" stroke-linecap="round"/><path d="m12 9 3 5-3 4-3-4z" fill="#b266ff" ${S}/><path d="M6.500 14a6 7 0 0 1 3-4" ${L}/>`,
  gargoyle: `<path d="M3 4c3 1 4.500 2.500 5 4h8c.5-1.500 2-3 5-4-.5 4-1 6-2.500 7 .3 5-2.700 9.500-6.500 9.500S5.200 16 5.500 11C4 10 3.500 8 3 4z" fill="#8f9ab8" ${S}/><path d="m8 12 3 1.5M16 12l-3 1.5" stroke="#ffd23f" stroke-width="2" stroke-linecap="round"/><path d="M9.500 17h5" stroke="${O}" stroke-width="1.6" stroke-linecap="round"/>`,
};

export function icon(name, size = 20) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', '0 0 24 24');
  el.setAttribute('width', size);
  el.setAttribute('height', size);
  el.setAttribute('class', 'icon');
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = ICONS[name] || '';
  return el;
}

export const hasIcon = (name) => !!ICONS[name];

/**
 * Lays the word along a gentle arch, letter by letter. Widths are measured in whichever
 * rounded face this Mac or browser actually has, so it always fits.
 */
function arch(word) {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = '900 90px ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Avenir Next", system-ui, sans-serif';
  const widths = [...word].map((c) => ctx.measureText(c).width + 2);
  const total = widths.reduce((a, b) => a + b, 0);
  const fit = Math.min(1, 548 / total);
  let x = 300 - (total * fit) / 2;
  return [...word].map((letter, i) => {
    const centre = x + (widths[i] * fit) / 2;
    x += widths[i] * fit;
    const off = (centre - 300) / 280;
    const y = 110 + 28 * off * off;
    const tilt = (Math.atan((56 * off) / 280) * 180) / Math.PI;
    return `<text transform="translate(${centre.toFixed(1)} ${y.toFixed(1)}) rotate(${tilt.toFixed(1)}) scale(${fit.toFixed(3)})">${letter}</text>`;
  }).join('');
}

/** The title lettering: arched, gold, with a heavy outline. */
export function logo(width = 520) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', '0 0 600 190');
  el.setAttribute('width', width);
  el.setAttribute('class', 'logo');
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', 'Rumblekeep: castles on wheels');
  const letters = arch('RUMBLEKEEP');
  el.innerHTML = `
    <defs>
      <linearGradient id="logo-gold" x1="0" y1="-70" x2="0" y2="4" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#fff6b8"/><stop offset=".45" stop-color="#ffd23f"/>
        <stop offset=".46" stop-color="#ffb21c"/><stop offset="1" stop-color="#f2761b"/>
      </linearGradient>
    </defs>
    <g class="logo-word" font-size="90" font-weight="900" text-anchor="middle">
      <g fill="#1a1233" stroke="#1a1233" stroke-width="20" stroke-linejoin="round" transform="translate(0 7)">${letters}</g>
      <g fill="#7a3410" stroke="#7a3410" stroke-width="10" stroke-linejoin="round" transform="translate(0 4)">${letters}</g>
      <g fill="url(#logo-gold)" stroke="#1a1233" stroke-width="3" paint-order="stroke">${letters}</g>
    </g>
    <g transform="translate(300 164)">
      <path d="M-130 -17h260l-12 17 12 17h-260l12-17z" fill="#d23a30" stroke="#1a1233" stroke-width="4" stroke-linejoin="round"/>
      <text y="6.500" text-anchor="middle" font-size="19" font-weight="900" letter-spacing="3" fill="#fff4da">CASTLES ON WHEELS</text>
    </g>`;
  return el;
}
