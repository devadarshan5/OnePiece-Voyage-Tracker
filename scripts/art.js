// =========================================================================
// art.js - ALL the artwork, drawn in code. No image files, no characters, no logos.
//
//   emblem(motif)   small line icon for a saga (sun, cloud, anchor, ...)
//   scene(saga)     wide painted-sea banner: sky, sun/moon, far island, waves, a little ship
//   compass()       the big decorative compass rose on the home page
//   shipIcon()      the small ship that rests on your next step
//
// Everything is deterministic: the same saga always gets the same picture.
// To change how a saga looks, edit its palette in data/sagas.yml.
// =========================================================================

// ---- 1. tiny seeded random generator (so pictures never change between builds)
function hash(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
}
function seeded(seed) {
  let a = hash(seed);
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const f = (n) => Math.round(n * 10) / 10;

// ---- 2. emblems (24x24 line icons)
const EMBLEMS = {
  waves: '<path d="M2 9c2.5-3 4.5-3 7 0s4.5 3 7 0 3.5-2.5 6-.5"/><path d="M2 15c2.5-3 4.5-3 7 0s4.5 3 7 0 3.5-2.5 6-.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/>',
  cloud: '<path d="M7 18a4 4 0 0 1-.6-7.95 5.5 5.5 0 0 1 10.6-1A4.5 4.5 0 0 1 17 18z"/>',
  bridge: '<path d="M2 18h20M4 18v-5a8 8 0 0 1 16 0v5M9 18v-4M15 18v-4M12 18v-7"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/><path d="M17 5v2M16 6h2"/>',
  anchor: '<circle cx="12" cy="5" r="2"/><path d="M12 7v14M8.5 11h7M4.5 14a7.5 7.5 0 0 0 15 0M4.5 14l-1.5 2M19.5 14l1.5 2"/>',
  bubble: '<circle cx="10" cy="14.5" r="5.5"/><circle cx="17.5" cy="7.5" r="3"/><circle cx="6.5" cy="5.5" r="1.6"/>',
  flower: '<circle cx="12" cy="12" r="2.2"/><circle cx="12" cy="5.8" r="3"/><circle cx="17.9" cy="10.1" r="3"/><circle cx="15.6" cy="17" r="3"/><circle cx="8.4" cy="17" r="3"/><circle cx="6.1" cy="10.1" r="3"/>',
  cake: '<path d="M4 20h16M5 20v-6h14v6M5 14c2-2.2 3 2.2 5 0s3 2.2 5 0 3 2.2 4 0M12 14V9"/><path d="M12 8c-1.2-1 0-2.2 0-3.2 1 1 1.3 2.2 0 3.2z"/>',
  gate: '<path d="M2.5 6.5c3 1.2 6 1.5 9.5 1.5s6.5-.3 9.5-1.5M5 10h14M7 8v12M17 8v12"/>',
  egg: '<path d="M12 3c-4 0-7 6-7 11a7 7 0 0 0 14 0c0-5-3-11-7-11z"/><path d="M12 9.5l1 2 2 .3-1.5 1.4.4 2-1.9-1-1.9 1 .4-2-1.5-1.4 2-.3z"/>',
  tree: '<path d="M12 21v-8M8.5 21h7"/><path d="M12 13c-4.2 0-6.5-3-5.6-6.2C9 5.5 11.2 7 12 9c.8-2 3-3.5 5.6-2.2.9 3.2-1.4 6.2-5.6 6.2z"/>',
};

export function emblem(motif, cls = 'emblem') {
  const inner = EMBLEMS[motif] ?? EMBLEMS.waves;
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}
export const allEmblems = () => Object.fromEntries(Object.keys(EMBLEMS).map((k) => [k, emblem(k)]));

// ---- 3. painted-sea scene
function wavePath(W, H, y, amp, len, phase) {
  let d = `M0 ${H} L0 ${f(y + amp * Math.sin(phase))}`;
  for (let x = 12; x <= W + 12; x += 12) d += ` L${x} ${f(y + amp * Math.sin((x / len) * Math.PI * 2 + phase))}`;
  return d + ` L${W} ${H} Z`;
}

function island(rand, W, horizon, x0, x1, fill) {
  // a ragged silhouette: random walk with a couple of peaks
  const pts = [];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const env = Math.sin(Math.PI * t); // 0 at the edges, 1 in the middle
    pts.push([x0 + (x1 - x0) * t, horizon - env * (14 + rand() * 46)]);
  }
  const d = `M${f(x0 - 10)} ${horizon + 2} ` + pts.map(([x, y]) => `L${f(x)} ${f(y)}`).join(' ') + ` L${f(x1 + 10)} ${horizon + 2} Z`;
  return `<path d="${d}" fill="${fill}" opacity=".85"/>`;
}

function ship(x, y, s, fill) {
  return `<g transform="translate(${f(x)} ${f(y)}) scale(${s})" fill="${fill}">
    <path d="M-34 0h68l-8 11h-52z"/>
    <rect x="-1.3" y="-54" width="2.6" height="54"/>
    <path d="M-1.3-50Q-27-34-25-8h23.7z"/>
    <path d="M1.3-50Q28-34 26-8H1.3z"/>
    <path d="M1.3-54l14 4.5-14 4.5z"/>
  </g>`;
}

export function scene(saga, { W = 1200, H = 360 } = {}) {
  const p = saga.palette;
  const id = `sc-${saga.id}`;
  const rand = seeded(saga.id);
  const horizon = Math.round(H * 0.62);
  const night = !!saga.night;
  const cx = f(W * (0.58 + rand() * 0.28));
  const cy = f(horizon - H * (0.24 + rand() * 0.14));
  const isMoon = night;

  let out = `<svg class="scene" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${saga.name} artwork" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="${id}-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.skyTop}"/><stop offset="1" stop-color="${p.skyBottom}"/></linearGradient>
    <linearGradient id="${id}-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.seaTop}"/><stop offset="1" stop-color="${p.seaBottom}"/></linearGradient>
    <radialGradient id="${id}-glow"><stop offset="0" stop-color="${p.glow}" stop-opacity=".95"/><stop offset=".35" stop-color="${p.glow}" stop-opacity=".35"/><stop offset="1" stop-color="${p.glow}" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#${id}-sky)"/>`;

  // stars (night sagas)
  if (night) {
    for (let i = 0; i < 46; i++) {
      out += `<circle cx="${f(rand() * W)}" cy="${f(rand() * horizon * 0.85)}" r="${f(0.6 + rand() * 1.3)}" fill="#fff" opacity="${f(0.35 + rand() * 0.55)}"/>`;
    }
  }
  // sun or moon with a glow
  out += `<circle cx="${cx}" cy="${cy}" r="${isMoon ? 120 : 150}" fill="url(#${id}-glow)"/>`;
  out += `<circle cx="${cx}" cy="${cy}" r="${isMoon ? 26 : 34}" fill="${isMoon ? '#f6f1ff' : p.glow}"/>`;
  if (isMoon) out += `<circle cx="${f(Number(cx) + 9)}" cy="${f(Number(cy) - 5)}" r="22" fill="${p.skyTop}" opacity=".18"/>`;

  // soft clouds
  for (let i = 0; i < 4; i++) {
    const x = rand() * W, y = 30 + rand() * (horizon * 0.5), w = 90 + rand() * 150;
    out += `<g opacity="${night ? 0.1 : 0.28}" fill="#fff"><ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(w)}" ry="${f(11 + rand() * 7)}"/><ellipse cx="${f(x + w * 0.35)}" cy="${f(y - 9)}" rx="${f(w * 0.5)}" ry="${f(11 + rand() * 5)}"/></g>`;
  }

  // far islands, then the sea in layers
  out += island(rand, W, horizon, W * (0.05 + rand() * 0.1), W * (0.3 + rand() * 0.15), p.seaBottom);
  out += island(rand, W, horizon, W * (0.62 + rand() * 0.1), W * (0.9 + rand() * 0.08), p.seaBottom);
  out += `<rect y="${horizon}" width="${W}" height="${H - horizon}" fill="url(#${id}-sea)"/>`;

  // glow reflected on the water
  out += `<ellipse cx="${cx}" cy="${horizon + 14}" rx="90" ry="9" fill="${p.glow}" opacity=".35"/>`;

  // bubbles (underwater saga)
  if (saga.bubbles) {
    for (let i = 0; i < 26; i++) {
      out += `<circle cx="${f(rand() * W)}" cy="${f(rand() * H)}" r="${f(2 + rand() * 7)}" fill="none" stroke="#fff" stroke-width="1.2" opacity="${f(0.2 + rand() * 0.4)}"/>`;
    }
  }

  // a little ship on the horizon
  out += ship(W * (0.18 + rand() * 0.5), horizon + 3, 0.62, '#06121c');

  // waves in front
  const layers = [
    { y: horizon + 22, amp: 5, len: 170, op: 0.5 },
    { y: horizon + 52, amp: 7, len: 210, op: 0.65 },
    { y: horizon + 84, amp: 9, len: 260, op: 0.8 },
    { y: horizon + 118, amp: 11, len: 300, op: 1 },
  ];
  layers.forEach((l, i) => {
    out += `<path d="${wavePath(W, H, l.y, l.amp, l.len, rand() * 6)}" fill="${p.seaBottom}" opacity="${l.op}"/>`;
    out += `<path d="${wavePath(W, H, l.y, l.amp, l.len, rand() * 6)}" fill="none" stroke="${p.glow}" stroke-opacity="${f(0.18 - i * 0.03)}" stroke-width="1.2"/>`;
  });
  return out + '</svg>';
}

// ---- 4. compass rose (home page)
export function compass() {
  let ticks = '';
  for (let i = 0; i < 72; i++) {
    const a = (i * 5 * Math.PI) / 180;
    const long = i % 6 === 0;
    const r1 = 90, r2 = long ? 80 : 85;
    ticks += `<line x1="${f(100 + Math.sin(a) * r1)}" y1="${f(100 - Math.cos(a) * r1)}" x2="${f(100 + Math.sin(a) * r2)}" y2="${f(100 - Math.cos(a) * r2)}"/>`;
  }
  const star = (r, w, rot) => {
    const pts = [];
    for (let i = 0; i < 4; i++) {
      const a = (rot + i * 90) * (Math.PI / 180), b = a + Math.PI / 4;
      pts.push(`${f(100 + Math.sin(a) * r)},${f(100 - Math.cos(a) * r)}`, `${f(100 + Math.sin(b) * w)},${f(100 - Math.cos(b) * w)}`);
    }
    return `<polygon points="${pts.join(' ')}"/>`;
  };
  return `<svg class="compass" viewBox="0 0 200 200" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
  <g fill="none" stroke="currentColor" stroke-width="1.4">
    <circle cx="100" cy="100" r="96"/><circle cx="100" cy="100" r="92" opacity=".45"/>
    <circle cx="100" cy="100" r="62" opacity=".5"/>
    <g stroke-width="1" opacity=".8">${ticks}</g>
  </g>
  <g fill="currentColor" opacity=".16">${star(70, 18, 45)}</g>
  <g fill="currentColor" opacity=".32">${star(76, 14, 0)}</g>
  <g class="needle"><polygon points="100,28 108,100 100,92 92,100" fill="#e2574c"/><polygon points="100,172 108,100 100,108 92,100" fill="currentColor" opacity=".7"/><circle cx="100" cy="100" r="5" fill="#07131f" stroke="currentColor" stroke-width="2"/></g>
  <g fill="currentColor" font-family="'Pirata One',serif" font-size="15" text-anchor="middle"><text x="100" y="21">N</text><text x="184" y="105">E</text><text x="100" y="192">S</text><text x="16" y="105">W</text></g>
</svg>`;
}

// ---- 5. the little ship that marks your place
export function shipIcon() {
  return `<svg class="ship-icon" viewBox="-40 -60 80 78" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
  <g fill="currentColor"><path d="M-34 0h68l-8 11h-52z"/><rect x="-1.3" y="-54" width="2.6" height="54"/><path d="M-1.3-50Q-27-34-25-8h23.7z" opacity=".92"/><path d="M1.3-50Q28-34 26-8H1.3z" opacity=".92"/><path d="M1.3-54l14 4.5-14 4.5z" fill="#e2574c"/></g>
</svg>`;
}
