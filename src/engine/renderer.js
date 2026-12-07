import { TILE_POLYGONS, WEAPONS } from '../data/gameData.js';
import { callsignColor, equippedCosmetic } from '../data/cosmetics.js';
import { drawDetailedGrenade, drawDetailedWeapon } from './weaponArt.js';
import { drawAimLaser2D } from './aim.js';
import { PhaserArenaBridge } from './phaserEngine.js';

function lerpVal(a, b, t) {
  return a + (b - a) * t;
}

function withAlpha(hex, alpha) {
  const value = String(hex || '').replace('#', '');
  if (value.length !== 3 && value.length !== 6) return `rgba(255,255,255,${alpha})`;
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
  const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function lerpAngle(a, b, t) {
  const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + diff * t;
}

const BACKDROP_IMAGES = {};
const BACKDROP_SOURCES = {
  home: './assets/bg_home.jpg',
  jungle: './assets/bg_jungle.jpg',
  desert: './assets/bg_desert.jpg',
  snow: './assets/bg_snow.jpg',
  moon: './assets/bg_moon.jpg',
};

function getBackdropImage(key) {
  if (typeof Image === 'undefined') return null;
  if (!BACKDROP_IMAGES[key] && BACKDROP_SOURCES[key]) {
    const img = new Image();
    img.decoding = 'async';
    img.src = BACKDROP_SOURCES[key];
    BACKDROP_IMAGES[key] = img;
  }
  const im = BACKDROP_IMAGES[key];
  return im && im.complete && im.naturalWidth > 0 ? im : null;
}

if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    const rad = Math.min(Number(r) || 0, Math.abs(w) / 2, Math.abs(h) / 2);
    this.beginPath();
    this.moveTo(x + rad, y);
    this.arcTo(x + w, y, x + w, y + h, rad);
    this.arcTo(x + w, y + h, x, y + h, rad);
    this.arcTo(x, y + h, x, y, rad);
    this.arcTo(x, y, x + w, y, rad);
    this.closePath();
    return this;
  };
}

export const SKIN_TONES = {
  fair:  { name: 'Fair',  fill: '#fcd8b8', shade: '#e0ad82' },
  peach: { name: 'Peach', fill: '#f4c397', shade: '#d49866' },
  tan:   { name: 'Tan',   fill: '#dca273', shade: '#b57b4e' },
  olive: { name: 'Olive', fill: '#c89263', shade: '#9e6b42' },
  brown: { name: 'Brown', fill: '#99623b', shade: '#734525' },
  dark:  { name: 'Dark',  fill: '#664026', shade: '#472a16' },
};

export const HAIR_COLORS = {
  black:  '#1c2026',
  brown:  '#4d3221',
  blonde: '#dfb752',
  red:    '#b84228',
  grey:   '#9ca3af',
};

export const SUIT_PRESETS = {
  olive:    { name: 'Olive BDU',     body: '#517a43', dark: '#37542d', helmet: '#466b38', pants: '#3e5936', style: 'bdu' },
  woodland: { name: 'Woodland Camo', body: '#4b6b3a', dark: '#2d4023', helmet: '#3e592f', pants: '#3c5430', style: 'camo' },
  desert:   { name: 'Drill Tan',     body: '#b89b6a', dark: '#8a7148', helmet: '#7c6543', pants: '#967c52', style: 'tan' },
  swat:     { name: 'SWAT Armor',    body: '#323844', dark: '#1c2028', helmet: '#252a34', pants: '#252a34', style: 'armor' },
  arctic:   { name: 'Arctic Snow',   body: '#cbd5e1', dark: '#64748b', helmet: '#94a3b8', pants: '#94a3b8', style: 'camo' },
  tuxedo:   { name: 'Agent Tuxedo',  body: '#181b22', dark: '#0d0f14', helmet: '#22262e', pants: '#181b22', style: 'tux' },
  crimson:  { name: 'Crimson Ops',   body: '#b84239', dark: '#7a2722', helmet: '#8f3028', pants: '#452b2b', style: 'bdu' },
  tank:     { name: 'Rambo Tank',    body: '#3f5e36', dark: '#2a3d24', helmet: '#3f5e36', pants: '#3e5936', style: 'tank' },
};

export const HAT_OPTIONS = [
  { id: 'helmet',     name: 'M1 Helmet' },
  { id: 'sergeant',   name: 'Drill Sarge' },
  { id: 'redberet',   name: 'Red Beret' },
  { id: 'greenberet', name: 'Green Beret' },
  { id: 'bandana',    name: 'Bandana' },
  { id: 'nvg',        name: 'NVG Ops' },
  { id: 'boonie',     name: 'Camo Boonie' },
  { id: 'ghost',      name: 'Ghost Skull' },
  { id: 'hockey',     name: 'Hockey Mask' },
  { id: 'balaclava',  name: 'Spec Balaclava' },
  { id: 'cyber',      name: 'Cyber Mech' },
  { id: 'none',       name: 'No Hat' },
];

export const HAIR_OPTIONS = [
  { id: 'short',  name: 'Side Part' },
  { id: 'spiky',  name: 'Spiky' },
  { id: 'mohawk', name: 'Mohawk' },
  { id: 'afro',   name: 'Afro' },
  { id: 'flow',   name: 'Long Flow' },
  { id: 'buzz',   name: 'Buzz Cut' },
  { id: 'none',   name: 'Bald' },
];

export const EYE_OPTIONS = [
  { id: 'classic',  name: 'Classic' },
  { id: 'aviators', name: 'Aviators' },
  { id: 'visor',    name: 'Cyber Visor' },
  { id: 'scouter',  name: 'Scouter' },
  { id: 'eyepatch', name: 'Eyepatch' },
  { id: 'nerd',     name: 'Spec Glasses' },
];

export const BEARD_OPTIONS = [
  { id: 'stubble',  name: 'Stubble' },
  { id: 'beard',    name: 'Full Beard' },
  { id: 'mustache', name: 'Sarge Stache' },
  { id: 'cigar',    name: 'Cigar' },
  { id: 'clean',    name: 'Clean' },
];

export const PACK_OPTIONS = [
  { id: 'twin',    name: 'Twin Tank' },
  { id: 'nitro',   name: 'Nitro Blue' },
  { id: 'stealth', name: 'Stealth Pack' },
];

export const AVATAR_PRESETS = [
  { name: 'Ranger',  avatar: { skin: 'peach', suit: 'olive',    hat: 'helmet',   hair: 'short', hairColor: 'black', eyewear: 'classic',  beard: 'stubble',  pack: 'twin' } },
  { name: 'Sarge',   avatar: { skin: 'brown', suit: 'desert',   hat: 'sergeant', hair: 'buzz',  hairColor: 'black', eyewear: 'aviators', beard: 'mustache', pack: 'twin' } },
  { name: 'Rambo',   avatar: { skin: 'tan',   suit: 'tank',     hat: 'bandana',  hair: 'flow',  hairColor: 'black', eyewear: 'classic',  beard: 'stubble',  pack: 'stealth' } },
  { name: 'Ghost',   avatar: { skin: 'peach', suit: 'swat',     hat: 'ghost',    hair: 'buzz',  hairColor: 'black', eyewear: 'visor',    beard: 'clean',    pack: 'stealth' } },
  { name: 'Agent',   avatar: { skin: 'fair',  suit: 'tuxedo',   hat: 'none',     hair: 'spiky', hairColor: 'brown', eyewear: 'aviators', beard: 'clean',    pack: 'nitro' } },
  { name: 'Cypher',  avatar: { skin: 'olive', suit: 'arctic',   hat: 'cyber',    hair: 'none',  hairColor: 'grey',  eyewear: 'visor',    beard: 'clean',    pack: 'nitro' } },
];

const THEMES = {
  jungle: {
    skyTop: '#c0d5da',
    skyMid: '#cfe0e4',
    skyBot: '#deecef',
    hill1: '#9bb379',
    hill2: '#7a9458',
    mountain: '#b4c7cd',
    bgEarth: '#695d4c',
    bgCave: '#4c4235',
    bgBunker: '#3f4146',
    concrete: '#84888e',
    concreteLight: '#b3b8bf',
    concreteDark: '#63676d',
    wood: '#7f6948',
    woodLight: '#9e845c',
    woodDark: '#59472e',
    earth: '#7b6647',
    earthDark: '#5a4833',
    pebble: '#8f8d82',
    crust: '#5ea14a',
    crustDark: '#417832',
    crustHighlight: '#7dc763',
    ink: '#13161b',
  },
  desert: {
    skyTop: '#faf0bd',
    skyMid: '#f6e49e',
    skyBot: '#edd582',
    hill1: '#d1b062',
    hill2: '#b39045',
    mountain: '#ebd583',
    bgEarth: '#9c7c49',
    bgCave: '#785d33',
    bgBunker: '#665439',
    concrete: '#c7af74',
    concreteLight: '#e3cc92',
    concreteDark: '#9e8751',
    wood: '#8a6c42',
    woodLight: '#a68556',
    woodDark: '#634c2b',
    earth: '#b89658',
    earthDark: '#8a6d3b',
    pebble: '#d1b67f',
    crust: '#e3bf76',
    crustDark: '#bd974e',
    crustHighlight: '#fae0a2',
    ink: '#1f150a',
  },
  snow: {
    skyTop: '#d3dce3',
    skyMid: '#dce3eb',
    skyBot: '#e8eef5',
    hill1: '#8697ad',
    hill2: '#667890',
    mountain: '#c2cbd8',
    bgEarth: '#5b6c80',
    bgCave: '#404e5e',
    bgBunker: '#3f4c59',
    concrete: '#8fb1cf',
    concreteLight: '#bdd8f0',
    concreteDark: '#6789a8',
    wood: '#786248',
    woodLight: '#947a5b',
    woodDark: '#52422f',
    earth: '#6c8094',
    earthDark: '#4f6073',
    pebble: '#98aec2',
    crust: '#f2f8ff',
    crustDark: '#b8d1ea',
    crustHighlight: '#ffffff',
    ink: '#141c26',
  },
  moon: {
    skyTop: '#03050a',
    skyMid: '#070b14',
    skyBot: '#0f1626',
    hill1: '#23293a',
    hill2: '#161b26',
    mountain: '#1e2433',
    bgEarth: '#33394a',
    bgCave: '#232836',
    bgBunker: '#292f3d',
    concrete: '#71788a',
    concreteLight: '#9ca3b5',
    concreteDark: '#4f5566',
    wood: '#5e6473',
    woodLight: '#7c8294',
    woodDark: '#424652',
    earth: '#5d6375',
    earthDark: '#3f4554',
    pebble: '#848b9e',
    crust: '#9299ad',
    crustDark: '#666d80',
    crustHighlight: '#bfc6db',
    ink: '#090b10',
  },
};

// ---------------------------------------------------------------------------
// Cinematic atmosphere system: sun shafts, volumetric haze, weather, grading.
// Shared by the canvas fallback and the HUD overlay canvas used by Phaser, so
// both render paths get the same screen-space finish.
// ---------------------------------------------------------------------------
const ATMOS = {
  jungle: {
    sun: [0.80, -0.02], sunColor: '255, 232, 168', rayAngle: 2.05, rayAlpha: 0.05,
    fog: '188, 226, 192', fogAlpha: 0.055, gradeTop: '255, 214, 140', gradeBot: '16, 44, 34',
    haze: 'rgba(212, 238, 216, 0.10)', weather: 'pollen',
  },
  desert: {
    sun: [0.84, 0.0], sunColor: '255, 226, 158', rayAngle: 2.12, rayAlpha: 0.062,
    fog: '244, 220, 172', fogAlpha: 0.055, gradeTop: '255, 232, 180', gradeBot: '86, 47, 18',
    haze: 'rgba(255, 236, 190, 0.12)', weather: 'dust',
  },
  snow: {
    sun: [0.74, -0.02], sunColor: '214, 238, 255', rayAngle: 2.0, rayAlpha: 0.05,
    fog: '206, 228, 250', fogAlpha: 0.07, gradeTop: '186, 218, 255', gradeBot: '22, 38, 66',
    haze: 'rgba(228, 242, 255, 0.12)', weather: 'snow',
  },
  moon: {
    sun: [0.86, 0.02], sunColor: '150, 192, 255', rayAngle: 2.1, rayAlpha: 0.042,
    fog: '92, 120, 180', fogAlpha: 0.06, gradeTop: '96, 138, 230', gradeBot: '6, 10, 22',
    haze: 'rgba(90, 120, 190, 0.10)', weather: 'embers',
  },
};

let grainPattern = null;
function getGrainPattern(ctx) {
  if (grainPattern) return grainPattern;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const g = c.getContext('2d');
  const img = g.createImageData(96, 96);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 90 + Math.random() * 130;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = Math.random() * 70;
  }
  g.putImageData(img, 0, 0);
  grainPattern = ctx.createPattern(c, 'repeat');
  return grainPattern;
}

function drawGodRays(ctx, w, h, cfg, elapsed) {
  const sx = w * cfg.sun[0];
  const sy = h * cfg.sun[1];
  const len = Math.hypot(w, h) * 1.3;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // Warm bloom around the light source.
  const bloom = ctx.createRadialGradient(sx, sy, 0, sx, sy, Math.max(w, h) * 0.4);
  bloom.addColorStop(0, `rgba(${cfg.sunColor}, ${cfg.rayAlpha * 2.2})`);
  bloom.addColorStop(0.35, `rgba(${cfg.sunColor}, ${cfg.rayAlpha * 0.7})`);
  bloom.addColorStop(1, `rgba(${cfg.sunColor}, 0)`);
  ctx.fillStyle = bloom;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 7; i++) {
    const sweep = Math.sin(elapsed * 0.09 + i * 1.7) * 0.025;
    const ang = cfg.rayAngle + (i - 3) * 0.115 + sweep;
    const half = (0.012 + (i % 3) * 0.009) * len;
    const flicker = 0.55 + 0.45 * Math.sin(elapsed * 0.6 + i * 2.1);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ang);
    const grad = ctx.createLinearGradient(0, 0, 0, len);
    grad.addColorStop(0, `rgba(${cfg.sunColor}, ${cfg.rayAlpha * flicker})`);
    grad.addColorStop(0.35, `rgba(${cfg.sunColor}, ${cfg.rayAlpha * 0.5 * flicker})`);
    grad.addColorStop(0.8, `rgba(${cfg.sunColor}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(-half, len);
    ctx.lineTo(half, len);
    ctx.lineTo(7, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawFogBands(ctx, w, h, cfg, elapsed, camX) {
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const bandY = h * (0.5 + i * 0.16) + Math.sin(elapsed * 0.18 + i * 1.9) * 9;
    const drift = ((camX * (0.04 + i * 0.02) + elapsed * (5 + i * 3)) % (w + 240)) - 120;
    const grad = ctx.createLinearGradient(0, bandY - 48, 0, bandY + 48);
    grad.addColorStop(0, `rgba(${cfg.fog}, 0)`);
    grad.addColorStop(0.45, `rgba(${cfg.fog}, ${cfg.fogAlpha * (0.7 + i * 0.18)})`);
    grad.addColorStop(0.62, `rgba(${cfg.fog}, ${cfg.fogAlpha * (0.55 + i * 0.15)})`);
    grad.addColorStop(1, `rgba(${cfg.fog}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(drift + w * 0.5, bandY, w * 0.78, 46 + i * 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Low ground haze anchors floating arena islands.
  const ground = ctx.createLinearGradient(0, h * 0.72, 0, h);
  ground.addColorStop(0, `rgba(${cfg.fog}, 0)`);
  ground.addColorStop(1, `rgba(${cfg.fog}, ${cfg.fogAlpha * 1.4})`);
  ctx.fillStyle = ground;
  ctx.fillRect(0, h * 0.72, w, h * 0.28);
  ctx.restore();
}

function drawScreenWeather(ctx, w, h, cfg, elapsed, camX) {
  const kind = cfg.weather;
  if (kind === 'snow') {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 46; i++) {
      const seedX = (i * 0.618033) % 1;
      const seedY = (i * 0.381966) % 1;
      const speed = 0.018 + (i % 5) * 0.006;
      const drift = Math.sin(elapsed * 0.7 + i) * 14;
      const x = ((seedX + elapsed * 0.012) % 1) * w + drift;
      const y = ((seedY + elapsed * speed) % 1) * h;
      const r = 0.8 + (i % 4) * 0.7;
      ctx.globalAlpha = 0.18 + (i % 3) * 0.16;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (kind === 'dust') {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 236, 192, 0.22)';
    for (let i = 0; i < 22; i++) {
      const y = (((i * 0.37 + elapsed * 0.05) % 1) * h);
      const x = (((camX * 0.08 + elapsed * (40 + i * 3) * 0.4 + i * 97) % (w + 200)) - 100);
      ctx.globalAlpha = 0.12 + (i % 3) * 0.05;
      ctx.lineWidth = 1 + (i % 2);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 28 + (i % 5) * 9, y + 2);
      ctx.stroke();
    }
    ctx.restore();
  } else if (kind === 'embers') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 18; i++) {
      const x = (((i * 0.53 + elapsed * 0.008) % 1) * w) + Math.sin(elapsed * 0.7 + i) * 18;
      const y = ((1 - ((i * 0.29 + elapsed * 0.035) % 1)) * h);
      const a = 0.15 + 0.25 * (0.5 + 0.5 * Math.sin(elapsed * 2 + i));
      ctx.fillStyle = `rgba(255, 170, 90, ${a})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.2 + (i % 3) * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else {
    // Fireflies / jungle pollen.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 20; i++) {
      const x = ((i * 0.41 + elapsed * 0.006) % 1) * w + Math.sin(elapsed * 0.5 + i * 2.2) * 22;
      const y = ((i * 0.63 + elapsed * 0.01) % 1) * h * 0.85;
      const tw = 0.5 + 0.5 * Math.sin(elapsed * 2.4 + i * 1.3);
      ctx.fillStyle = `rgba(196, 255, 150, ${0.1 + tw * 0.35})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.1 + tw * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawScreenAtmosphere(ctx, w, h, theme, elapsed, camX, opts = {}) {
  const cfg = ATMOS[theme] || ATMOS.jungle;

  // Render the heavy full-screen FX into a half-res buffer and blit it back.
  // Slow-moving haze, rays and weather don't need per-pixel updates each frame,
  // and this keeps fill-rate cost low on mobile GPUs.
  if (typeof document !== 'undefined' && !opts.noCache) {
    const key = `atmos_${theme}`;
    const cache = (drawScreenAtmosphere._cache ||= new Map());
    let entry = cache.get(key);
    const bw = Math.max(320, Math.round(w * 0.5));
    const bh = Math.max(180, Math.round(h * 0.5));
    if (!entry || entry.canvas.width !== bw || entry.canvas.height !== bh) {
      const canvas = document.createElement('canvas');
      canvas.width = bw;
      canvas.height = bh;
      entry = { canvas, ctx: canvas.getContext('2d'), last: -1e9 };
      cache.set(key, entry);
    }
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (now - entry.last > 55) {
      const a = entry.ctx;
      a.setTransform(1, 0, 0, 1, 0, 0);
      a.clearRect(0, 0, bw, bh);
      a.save();
      a.scale(0.5, 0.5);
      const lw = w;
      const lh = h;
      drawGodRays(a, lw, lh, cfg, elapsed);
      drawFogBands(a, lw, lh, cfg, elapsed, camX || 0);
      drawScreenWeather(a, lw, lh, cfg, elapsed, camX || 0);
      const grade = a.createLinearGradient(0, 0, 0, lh);
      grade.addColorStop(0, `rgba(${cfg.gradeTop}, 0.16)`);
      grade.addColorStop(0.46, 'rgba(0,0,0,0)');
      grade.addColorStop(1, `rgba(${cfg.gradeBot}, 0.24)`);
      a.fillStyle = grade;
      a.fillRect(0, 0, lw, lh);
      const pattern = getGrainPattern(a);
      if (pattern) {
        const drift = Math.floor(elapsed * 24);
        a.save();
        a.globalAlpha = 0.05;
        a.translate(-(drift % 96), -((drift * 7) % 96));
        a.fillStyle = pattern;
        a.fillRect(0, 0, lw + 96, lh + 96);
        a.restore();
      }
      a.restore();
      entry.last = now;
    }
    ctx.drawImage(entry.canvas, 0, 0, w, h);
    return;
  }

  ctx.save();
  drawGodRays(ctx, w, h, cfg, elapsed);
  drawFogBands(ctx, w, h, cfg, elapsed, camX || 0);
  drawScreenWeather(ctx, w, h, cfg, elapsed, camX || 0);

  // Cinematic split-tone grade.
  const grade = ctx.createLinearGradient(0, 0, 0, h);
  grade.addColorStop(0, `rgba(${cfg.gradeTop}, 0.16)`);
  grade.addColorStop(0.46, 'rgba(0,0,0,0)');
  grade.addColorStop(1, `rgba(${cfg.gradeBot}, 0.24)`);
  ctx.fillStyle = grade;
  ctx.fillRect(0, 0, w, h);

  // Low-alpha film grain keeps large painted areas from looking flat.
  const pattern = getGrainPattern(ctx);
  if (pattern) {
    const drift = Math.floor(elapsed * 24);
    ctx.save();
    ctx.globalAlpha = 0.05;
    ctx.translate(-(drift % 96), -((drift * 7) % 96));
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, w + 96, h + 96);
    ctx.restore();
  }
  ctx.restore();
}

let shadowSprite = null;
function getShadowSprite() {
  if (shadowSprite || typeof document === 'undefined') return shadowSprite;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,0.46)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.24)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  shadowSprite = c;
  return shadowSprite;
}

function getVignette(w, h, theme) {
  if (typeof document === 'undefined') return null;
  const key = `${Math.round(w)}x${Math.round(h)}:${theme}`;
  const cache = (getVignette._cache ||= new Map());
  let entry = cache.get(key);
  if (entry) return entry;
  const bw = Math.max(2, Math.round(w * 0.5));
  const bh = Math.max(2, Math.round(h * 0.5));
  const c = document.createElement('canvas');
  c.width = bw;
  c.height = bh;
  const g = c.getContext('2d');
  g.scale(0.5, 0.5);
  const vig = g.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.32, w * 0.5, h * 0.5, Math.max(w, h) * 0.74);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(0.62, 'rgba(0, 0, 0, 0.10)');
  vig.addColorStop(1, 'rgba(0, 0, 0, 0.46)');
  g.fillStyle = vig;
  g.fillRect(0, 0, w, h);
  const top = g.createLinearGradient(0, 0, 0, h * 0.42);
  top.addColorStop(0, theme === 'moon' ? 'rgba(130, 178, 255, 0.09)' : 'rgba(255, 244, 205, 0.10)');
  top.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = top;
  g.fillRect(0, 0, w, h * 0.42);
  if (cache.size > 6) cache.clear();
  cache.set(key, c);
  return c;
}

function drawJetpack(ctx, facing, breathe, packId, jetActive, fuel, maxFuel, empTimer, trail, elapsed = 0) {
  if (jetActive && fuel > 0 && !empTimer) {
    const flicker = 16 + Math.random() * 14;
    const isBoost = maxFuel > 110 || packId === 'nitro';
    const rainbowHue = Math.round((elapsed * 150) % 360);
    const flame = trail?.rainbow ? `hsl(${rainbowHue}, 100%, 60%)` : (trail?.color || (isBoost ? '#38dcff' : '#ff7b1c'));
    const flameCore = trail?.rainbow ? '#ffffff' : (trail?.core || (isBoost ? '#c9faff' : '#fff59e'));
    ctx.save();
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-facing * 17, 6);
    ctx.lineTo(-facing * (14 + flicker * 0.25), 16 + flicker);
    ctx.lineTo(-facing * 6, 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = flameCore;
    ctx.beginPath();
    ctx.ellipse(-facing * 12, 11, 4.5, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const jpX = facing > 0 ? -18 : 8;
  ctx.fillStyle = packId === 'nitro' ? '#0284c7' : packId === 'stealth' ? '#1e293b' : '#475569';
  ctx.strokeStyle = '#12151b';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(jpX, -11 + breathe * 0.5, 10.5, 20.5, 3.2);
  ctx.fill();
  ctx.stroke();

  // Metallic fuel stripe + gauge indicator
  ctx.fillStyle = packId === 'nitro' ? '#bae6fd' : packId === 'stealth' ? '#ef4444' : '#cbd5e1';
  ctx.fillRect(jpX + 2.2, -8.5 + breathe * 0.5, 2.8, 13.5);
  const fuelPct = Math.max(0, Math.min(1, fuel / Math.max(1, maxFuel)));
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(jpX + 6, -8 + breathe * 0.5, 2.2, 12);
  ctx.fillStyle = fuelPct > 0.3 ? '#38bdf8' : '#ef4444';
  ctx.fillRect(jpX + 6, 4 + breathe * 0.5 - fuelPct * 12, 2.2, fuelPct * 12);

  // Dual thruster nozzles
  ctx.fillStyle = '#141820';
  ctx.fillRect(jpX + 1.5, 8.5 + breathe * 0.5, 7.5, 4);
}

function drawCommandoTorso(ctx, facing, breathe, suit) {
  ctx.save();
  ctx.translate(0, breathe);

  ctx.fillStyle = suit.body;
  ctx.strokeStyle = '#12151b';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.roundRect(-11.5, -11.5, 23, 21.5, 6);
  ctx.fill();
  ctx.stroke();

  // Directional key light from top-left plus a soft right-side falloff.
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-11.5, -11.5, 23, 21.5, 6);
  ctx.clip();
  const bodyShade = ctx.createLinearGradient(-13, -13, 13, 13);
  bodyShade.addColorStop(0, 'rgba(255,255,255,0.20)');
  bodyShade.addColorStop(0.38, 'rgba(255,255,255,0.03)');
  bodyShade.addColorStop(0.7, 'rgba(0,0,0,0.10)');
  bodyShade.addColorStop(1, 'rgba(0,0,0,0.32)');
  ctx.fillStyle = bodyShade;
  ctx.fillRect(-12, -12, 24, 22);
  ctx.restore();

  // Neck shadow anchors the head onto the shoulders.
  ctx.fillStyle = 'rgba(0,0,0,0.26)';
  ctx.beginPath();
  ctx.ellipse(0, -10, 7.5, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Fast volumetric shoulder highlight & bottom shadow bevel
  ctx.fillStyle = suit.style === 'tank' ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.14)';
  ctx.fillRect(-10, -10.2, 20, 4.5);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(-10, 1.5, 20, 3);

  if (suit.style === 'camo') {
    ctx.fillStyle = suit.dark;
    ctx.beginPath();
    ctx.ellipse(-5, -4, 4.5, 3, 0.3, 0, Math.PI * 2);
    ctx.ellipse(5, 1, 4, 3.2, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = suit.body === '#cbd5e1' ? '#e2e8f0' : '#748f48';
    ctx.beginPath();
    ctx.ellipse(3, -6, 3.5, 2.2, 0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (suit.style === 'tux') {
    // Crisp white dress shirt V + crimson necktie
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(facing * 2 - 4, -10.5);
    ctx.lineTo(facing * 2 + 4, -10.5);
    ctx.lineTo(facing * 2, 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(facing * 2 - 1.5, -10);
    ctx.lineTo(facing * 2 + 1.5, -10);
    ctx.lineTo(facing * 2 + 2, 1);
    ctx.lineTo(facing * 2, 4);
    ctx.lineTo(facing * 2 - 2, 1);
    ctx.closePath();
    ctx.fill();
  } else if (suit.style === 'tan') {
    ctx.fillStyle = '#29241e';
    ctx.fillRect(facing > 0 ? 1 : -3, -10, 2.6, 12);
    ctx.fillStyle = suit.dark;
    ctx.fillRect(-7.5, -5, 5.5, 6);
    ctx.fillRect(2, -5, 5.5, 6);
  } else if (suit.style === 'tank') {
    ctx.strokeStyle = '#1c1f24';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-9, -9);
    ctx.lineTo(9, 5);
    ctx.stroke();
    ctx.fillStyle = '#f5c542';
    for (let i = -3; i <= 3; i++) {
      ctx.fillRect(i * 2.4 - 1, -2 + i * 1.9, 1.8, 3.2);
    }
  } else {
    // Kevlar Plate Carrier + Twin Ammo Mag Pouches + Shoulder Straps
    ctx.fillStyle = suit.dark;
    ctx.strokeStyle = '#12151b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-9.5, -8.5, 19, 13.5, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1c212b';
    ctx.fillRect(-7.5, -11, 3.2, 4);
    ctx.fillRect(4.3, -11, 3.2, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(-7.2, -4.5, 5.8, 6.2);
    ctx.fillRect(1.4, -4.5, 5.8, 6.2);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(-7.2, -1.5, 5.8, 1.2);
    ctx.fillRect(1.4, -1.5, 5.8, 1.2);
  }

  // Tactical radio clip on back shoulder
  ctx.fillStyle = '#161a22';
  ctx.fillRect(-facing * 8.5, -13, 2.5, 4);

  // Heavy utility belt & metallic buckle
  ctx.fillStyle = '#1f232b';
  ctx.fillRect(-11, 4.5, 22, 4.8);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(facing > 0 ? 2 : -6, 4.5, 4.2, 4.8);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(facing > 0 ? 2.5 : -5.5, 5.3, 1.4, 2.4);
  ctx.restore();
}

function drawCommandoHead(ctx, facing, breathe, suit, avatar, elapsed) {
  const skin = SKIN_TONES[avatar.skin] || SKIN_TONES.peach;
  const hairCol = HAIR_COLORS[avatar.hairColor] || HAIR_COLORS.black;
  const hat = avatar.hat || 'helmet';
  const hair = avatar.hair || 'short';
  const eyewear = avatar.eyewear || 'classic';
  const beard = avatar.beard || 'stubble';

  ctx.save();
  ctx.translate(0, breathe);

  // Back hair flow if selected (behind head)
  if (hair === 'flow' && hat !== 'balaclava' && hat !== 'cyber') {
    ctx.fillStyle = hairCol;
    ctx.strokeStyle = '#12151b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-facing * 6, -28);
    ctx.lineTo(-facing * 17, -14);
    ctx.lineTo(-facing * 12, -11);
    ctx.lineTo(-facing * 5, -17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Head base (fast crisp 2-tone shading without expensive per-frame radial gradients)
  const isMaskedHead = hat === 'balaclava' || hat === 'ghost' || hat === 'cyber';
  ctx.fillStyle = hat === 'balaclava' ? '#1d2129' : hat === 'ghost' ? '#242930' : hat === 'cyber' ? '#9ca3af' : skin.fill;
  ctx.strokeStyle = '#12151b';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.arc(0, -20.5, 12.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Spherical face shading: lit brow, shaded jaw.
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, -20.5, 12.4, 0, Math.PI * 2);
  ctx.clip();
  const faceShade = ctx.createRadialGradient(-4.5, -26, 2.5, 0, -20, 15);
  faceShade.addColorStop(0, 'rgba(255,255,255,0.24)');
  faceShade.addColorStop(0.55, 'rgba(255,255,255,0.03)');
  faceShade.addColorStop(1, 'rgba(0,0,0,0.30)');
  ctx.fillStyle = faceShade;
  ctx.fillRect(-13, -34, 26, 27);
  ctx.restore();

  if (!isMaskedHead) {
    ctx.fillStyle = skin.shade;
    ctx.beginPath();
    ctx.arc(0, -20.5, 11.4, 0.28, Math.PI - 0.28);
    ctx.fill();
    // Ear + tactical comms mic boom
    ctx.fillStyle = skin.shade;
    ctx.beginPath();
    ctx.arc(-facing * 10.5, -19.5, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#1e222b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-facing * 10, -18.5);
    ctx.lineTo(facing * 2, -13.5);
    ctx.stroke();
  }

  // Ghost skull jaw / Cyber faceplate / Hockey mask
  if (hat === 'ghost') {
    // Skull print over lower face + headset
    ctx.fillStyle = '#e5e7eb';
    ctx.strokeStyle = '#12151b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(facing * 2, -16, 7.5, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#111';
    for (let t = -3; t <= 4; t += 2.5) ctx.fillRect(facing * 2 + t, -15.5, 1.2, 4);
  } else if (hat === 'hockey') {
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#12151b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(facing * 3.5, -19.5, 8.8, 10.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(facing * 3.5 - 3, -27, 6, 3);
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(facing * 6, -22, 1.8, 0, Math.PI * 2);
    ctx.arc(facing * 1.5, -22, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (hat === 'balaclava') {
    // Skin slit around eyes
    ctx.fillStyle = skin.fill;
    ctx.beginPath();
    ctx.roundRect(facing > 0 ? -1 : -10.5, -24.5, 11.5, 5.5, 2.5);
    ctx.fill();
  }

  // Facial hair (unless full mask hides it)
  if (!isMaskedHead && hat !== 'hockey') {
    if (beard === 'beard') {
      ctx.fillStyle = hairCol;
      ctx.strokeStyle = '#12151b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(facing * 1.5, -19, 12, 0.12, Math.PI - 0.12);
      ctx.fill();
      ctx.stroke();
    } else if (beard === 'stubble') {
      ctx.fillStyle = 'rgba(45, 34, 26, 0.3)';
      ctx.beginPath();
      ctx.arc(facing * 1, -19.2, 11.4, 0.2, Math.PI - 0.2);
      ctx.fill();
    }
  }

  // Eyes / Eyewear (skipped only on Cyber Helm which draws glowing mech visor)
  const eyeCx = facing > 0 ? 5.5 : -5.5;
  if (hat === 'cyber') {
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#12151b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(facing > 0 ? -2 : 2, -25);
    ctx.lineTo(facing * 12, -23);
    ctx.lineTo(facing * 11, -18);
    ctx.lineTo(facing > 0 ? -2 : 2, -19);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(facing > 0 ? 3 : -9.5, -23, 6.5, 2.4);
  } else if (hat !== 'hockey') {
    if (eyewear === 'aviators') {
      ctx.fillStyle = '#181c24';
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(facing > 0 ? -1 : -11.5, -24, 12.5, 6.4, 2.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(130, 215, 255, 0.35)';
      ctx.fillRect(facing > 0 ? 1 : -9.5, -23, 5, 2);
    } else if (eyewear === 'visor') {
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(facing > 0 ? -1.5 : -11.5, -24.5, 13, 6.5, 2.2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(facing > 0 ? 2 : -9, -22.5, 7, 2);
    } else if (eyewear === 'scouter') {
      ctx.fillStyle = '#fff';
      ctx.fillRect(eyeCx - 4, -23.5, 5, 4.5);
      ctx.fillStyle = '#111';
      ctx.fillRect(eyeCx - 2, -22.5, 2.5, 2.5);
      ctx.fillStyle = 'rgba(56, 224, 107, 0.78)';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(facing > 0 ? 2 : -11, -24.5, 9, 6, 2);
      ctx.fill();
      ctx.stroke();
    } else if (eyewear === 'eyepatch') {
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-11, -24);
      ctx.lineTo(11, -20);
      ctx.stroke();
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(eyeCx, -21.5, 3.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (eyewear === 'nerd') {
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.strokeStyle = '#12151b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(eyeCx, -21.5, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(eyeCx + facing * 1, -21.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#12151b';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(eyeCx - 0.5, -21.5, 3.3, 2.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.arc(eyeCx + facing * 0.8, -21.5, 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(eyeCx + facing * 1.1, -21.5, 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#12151b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(eyeCx - 3.6, -25.6);
      ctx.lineTo(eyeCx + 4.2, facing > 0 ? -24.1 : -26.2);
      ctx.stroke();
    }
  }

  // Mustache / Mouth / Cigar
  if (!isMaskedHead && hat !== 'hockey') {
    if (beard === 'mustache') {
      ctx.fillStyle = hairCol;
      ctx.strokeStyle = '#12151b';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(facing * 5.2, -14.8, 5.2, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (beard === 'cigar') {
      ctx.fillStyle = '#6b4226';
      ctx.strokeStyle = '#12151b';
      ctx.lineWidth = 1.4;
      ctx.save();
      ctx.translate(facing * 5, -14);
      ctx.rotate(facing * 0.25);
      ctx.fillRect(0, -1.5, facing * 9, 3);
      ctx.strokeRect(0, -1.5, facing * 9, 3);
      ctx.fillStyle = '#ff6b1a';
      ctx.fillRect(facing * 8, -1.5, facing * 2, 3);
      ctx.restore();
    } else if (beard !== 'beard') {
      ctx.strokeStyle = '#12151b';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(facing > 0 ? 2 : -7, -14.2);
      ctx.lineTo(facing > 0 ? 7.5 : -1.5, -14.8);
      ctx.stroke();
    }
  }

  // Hair on top when Hat is 'none' or 'bandana'
  if (hat === 'none' || hat === 'bandana') {
    ctx.fillStyle = hairCol;
    ctx.strokeStyle = '#12151b';
    ctx.lineWidth = 2;
    if (hair === 'spiky') {
      ctx.beginPath();
      ctx.moveTo(-11, -25);
      ctx.lineTo(-10, -35);
      ctx.lineTo(-4, -31);
      ctx.lineTo(0, -38);
      ctx.lineTo(5, -31);
      ctx.lineTo(10, -35);
      ctx.lineTo(11, -25);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (hair === 'mohawk') {
      ctx.beginPath();
      ctx.roundRect(-3.5, -39, 7, 15, 2);
      ctx.fill();
      ctx.stroke();
    } else if (hair === 'afro') {
      ctx.beginPath();
      ctx.arc(0, -29, 13.5, Math.PI * 0.85, Math.PI * 2.15);
      ctx.fill();
      ctx.stroke();
    } else if (hair === 'short' || hair === 'flow') {
      ctx.beginPath();
      ctx.arc(0, -24.5, 12.6, Math.PI * 0.95, Math.PI * 2.05);
      ctx.fill();
      ctx.stroke();
    } else if (hair === 'buzz') {
      ctx.beginPath();
      ctx.arc(0, -23.2, 12.2, Math.PI, 0);
      ctx.fill();
    }
  }

  // Headgear / Hats (all 12 types!)
  ctx.strokeStyle = '#12151b';
  ctx.lineWidth = 2.4;
  if (hat === 'redberet' || hat === 'greenberet') {
    ctx.fillStyle = hat === 'redberet' ? '#a82323' : '#3e7334';
    ctx.beginPath();
    ctx.ellipse(-facing * 2, -29.5, 14, 7, -facing * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1e222b';
    ctx.fillRect(-11.5, -26.5, 23, 3);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(facing * 6, -29, 2.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (hat === 'sergeant') {
    // Drill Sergeant Broad Brim Campaign Hat
    ctx.fillStyle = '#756144';
    ctx.beginPath();
    ctx.moveTo(-10, -26);
    ctx.lineTo(-4, -37);
    ctx.lineTo(0, -34.5);
    ctx.lineTo(4, -37);
    ctx.lineTo(10, -26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#5c4b32';
    ctx.beginPath();
    ctx.ellipse(0, -26, 18.5, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d4af37';
    ctx.fillRect(-2, -31.5, 4, 2.5);
  } else if (hat === 'boonie') {
    ctx.fillStyle = '#556e43';
    ctx.beginPath();
    ctx.arc(0, -25, 12, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-17, -23);
    ctx.quadraticCurveTo(0, -28, 17, -23);
    ctx.lineTo(13, -21);
    ctx.quadraticCurveTo(0, -25, -13, -21);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hat === 'bandana') {
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.roundRect(-12.5, -29.5, 25, 7.5, 3);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-facing * 12, -26.5);
    ctx.lineTo(-facing * 22, -23 + Math.sin(elapsed * 12) * 2.2);
    ctx.lineTo(-facing * 18, -19 + Math.sin(elapsed * 12) * 2.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hat === 'ghost') {
    // Headset band & tactical earcup
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -21, 13.5, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#12151b';
    ctx.lineWidth = 2;
    ctx.fillRect(-facing * 4 - 3, -24, 6, 9);
    ctx.strokeRect(-facing * 4 - 3, -24, 6, 9);
  } else if (hat === 'cyber') {
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.moveTo(-12, -23);
    ctx.lineTo(-8, -36);
    ctx.lineTo(3, -37);
    ctx.lineTo(13, -27);
    ctx.lineTo(12, -23);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hat === 'helmet' || hat === 'nvg') {
    ctx.fillStyle = suit.helmet;
    ctx.beginPath();
    ctx.arc(0, -22.5, 13.8, Math.PI * 0.9, Math.PI * 2.1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#242933';
    ctx.fillRect(-13.2, -25.5, 26.4, 3.5);
    if (hat === 'nvg') {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(facing > 0 ? 5 : -13, -30, 8, 5);
      ctx.strokeRect(facing > 0 ? 5 : -13, -30, 8, 5);
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.arc(facing > 0 ? 12 : -12, -27.5, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawCommandoFigure(ctx, opts) {
  const {
    x = 0,
    y = 0,
    aimAngle = 0,
    vx = 0,
    grounded = true,
    crouching = false,
    jetActive = false,
    fuel = 100,
    maxFuel = 100,
    empTimer = 0,
    recoilAnim = 0,
    meleeSwingTimer = 0,
    elapsed = 0,
    avatar = {},
    weaponId = 'uzi',
    dualId = null,
    muzzleFlash = 0,
    leanAngle = 0,
    walkPhase = null,
  } = opts;

  const outfit = equippedCosmetic(avatar, 'outfit');
  const suit = outfit?.suit || SUIT_PRESETS[avatar.suit] || SUIT_PRESETS.olive;
  const skin = SKIN_TONES[avatar.skin] || SKIN_TONES.peach;
  const packId = avatar.pack || 'twin';
  const trail = equippedCosmetic(avatar, 'trail');
  const weaponSkin = equippedCosmetic(avatar, 'weapon');
  const weaponFilter = weaponSkin?.rainbow
    ? `hue-rotate(${Math.round((elapsed * 90) % 360)}deg) saturate(2.8) brightness(1.16)`
    : (weaponSkin?.filter || '');
  const facing = Math.cos(aimAngle) >= 0 ? 1 : -1;
  const crouchShift = 0;
  const breathe = grounded && Math.abs(vx) < 10 ? Math.sin(elapsed * 4) * 1.1 : 0;

  ctx.save();
  ctx.translate(x, y + crouchShift);

  if (grounded) {
    // Soft two-layer contact shadow: tight core + wide ambient penumbra.
    const shR = crouching ? 15 : 18;
    const shY = crouching ? 15.5 : 27;
    const shadow = getShadowSprite();
    if (shadow) {
      ctx.drawImage(shadow, -shR, shY - shR * 0.3, shR * 2, shR * 0.62);
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.ellipse(0, shY, shR, 4.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (outfit?.glow) {
    const aura = ctx.createRadialGradient(0, -4, 6, 0, -4, 34);
    aura.addColorStop(0, withAlpha(outfit.glow, 0.30));
    aura.addColorStop(0.55, withAlpha(outfit.glow, 0.14));
    aura.addColorStop(1, withAlpha(outfit.glow, 0));
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -4, 34, 0, Math.PI * 2);
    ctx.fill();
  }

  if (crouching) {
    ctx.scale(0.95, 0.85);
  }

  if (leanAngle) {
    ctx.rotate(leanAngle);
  }

  drawJetpack(ctx, facing, breathe, packId, jetActive, fuel, maxFuel, empTimer, trail, elapsed);

  // Articulated 2-segment legs + tactical knee pads + Pro-Pack cleated boots
  const speedRatio = Math.min(1, Math.abs(vx) / 180);
  const stridePhase = grounded && walkPhase !== null ? walkPhase : (speedRatio > 0.1 ? elapsed * 18 : 0);
  const runAng = grounded
    ? Math.sin(stridePhase) * 0.68 * Math.min(1, 0.35 + speedRatio)
    : 0;

  const drawLeg = (hipX, hipY, swing, shade, phaseOff) => {
    ctx.save();
    ctx.translate(hipX, hipY);
    if (crouching) {
      ctx.rotate(swing * 0.35);
      ctx.strokeStyle = '#12151b';
      ctx.lineWidth = 8.0;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(facing * 7, 4.5);
      ctx.lineTo(facing * 1.5, 10.5);
      ctx.stroke();
      ctx.strokeStyle = shade;
      ctx.lineWidth = 4.4;
      ctx.stroke();
    } else if (!grounded) {
      ctx.rotate(-facing * 0.24 + swing * 0.18);
      ctx.strokeStyle = '#12151b';
      ctx.lineWidth = 8.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(facing * 4, 8);
      ctx.lineTo(-facing * 2, 16);
      ctx.stroke();
      ctx.strokeStyle = shade;
      ctx.lineWidth = 4.6;
      ctx.stroke();
    } else {
      // Articulated hip -> knee bend -> shin for natural lifelike running stride
      const ph = stridePhase + phaseOff;
      const hipAng = Math.sin(ph) * 0.56 * speedRatio;
      const lift = Math.max(0, -Math.cos(ph)) * speedRatio;
      const kneeX = Math.sin(hipAng) * 8.5;
      const kneeY = Math.cos(hipAng) * 8.5 - lift * 1.8;
      const footX = kneeX + Math.sin(hipAng - lift * 0.85 * facing) * 8.2;
      const footY = kneeY + Math.cos(hipAng - lift * 0.85 * facing) * 8.2;

      ctx.strokeStyle = '#12151b';
      ctx.lineWidth = 8.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(kneeX, kneeY);
      ctx.lineTo(footX, footY);
      ctx.stroke();
      ctx.strokeStyle = shade;
      ctx.lineWidth = 4.8;
      ctx.stroke();
      // Hard-shell tactical knee pad
      ctx.fillStyle = '#252a33';
      ctx.strokeStyle = '#12151b';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(kneeX - 3, kneeY - 2.2, 6, 4.4, 1.5);
      ctx.fill();
      ctx.stroke();

      const fx = footX - (facing > 0 ? 4 : 8.5);
      const by = footY;
      ctx.fillStyle = '#242932';
      ctx.strokeStyle = '#12151b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(fx + (facing > 0 ? 1 : 2.5), by - 2.5);
      ctx.lineTo(fx + (facing > 0 ? 8.5 : 10), by - 2.5);
      ctx.lineTo(fx + 12.5, by + 3.2);
      ctx.lineTo(fx, by + 3.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#9ca3af';
      ctx.fillRect(fx + 1, by + 3.2, 3, 2);
      ctx.fillRect(fx + 5.2, by + 3.2, 2.5, 2);
      ctx.fillRect(fx + 8.8, by + 3.2, 3, 2);
      ctx.restore();
      return;
    }

    const bx = crouching ? facing * 1.5 : (!grounded ? -facing * 2 : 0);
    const by = crouching ? 10.5 : 16;
    const fx = bx - (facing > 0 ? 4 : 8.5);
    // Authentic trapezoidal combat boot + metallic cleat sole (Pro-Pack style)
    ctx.fillStyle = '#242932';
    ctx.strokeStyle = '#12151b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(fx + (facing > 0 ? 1 : 2.5), by - 2.5);
    ctx.lineTo(fx + (facing > 0 ? 8.5 : 10), by - 2.5);
    ctx.lineTo(fx + 12.5, by + 3.2);
    ctx.lineTo(fx, by + 3.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Metal sole cleats
    ctx.fillStyle = '#9ca3af';
    ctx.fillRect(fx + 1, by + 3.2, 3, 2);
    ctx.fillRect(fx + 5.2, by + 3.2, 2.5, 2);
    ctx.fillRect(fx + 8.8, by + 3.2, 3, 2);
    ctx.restore();
  };

  drawLeg(-4, crouching ? 5 : 8, -runAng, suit.dark, Math.PI);
  drawLeg(4, crouching ? 5 : 8, runAng, suit.pants, 0);

  drawCommandoTorso(ctx, facing, breathe, suit);

  const armCol = suit.style === 'tank' ? skin.fill : suit.body;
  const backArmCol = suit.style === 'tank' ? skin.shade : suit.dark;

  // Support / Dual Arm
  const wpnStats = WEAPONS[weaponId];
  const isOneHand = !dualId && wpnStats && (wpnStats.dualWield || weaponId === 'machete' || weaponId === 'riot');
  if (dualId) {
    drawArmAndGun(ctx, dualId, 0, -5 + breathe, aimAngle + 0.05, facing, backArmCol, recoilAnim * 0.7, 0.94, elapsed, muzzleFlash);
  } else if (!isOneHand && weaponId) {
    ctx.save();
    ctx.translate(0, -3 + breathe);
    ctx.rotate(aimAngle);
    if (facing < 0) ctx.scale(1, -1);
    ctx.strokeStyle = '#12151b';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(4, -2);
    ctx.lineTo(19, 3);
    ctx.stroke();
    ctx.strokeStyle = backArmCol;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#1f242c';
    ctx.beginPath();
    ctx.arc(19, 3, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawCommandoHead(ctx, facing, breathe, suit, avatar, elapsed);

  // Primary Arm + Weapon
  if (weaponId) {
    drawArmAndGun(ctx, weaponId, 0, -2 + breathe, aimAngle, facing, armCol, recoilAnim, 1.0, elapsed, muzzleFlash, weaponFilter);
  }

  // Melee slash arc
  if (meleeSwingTimer > 0) {
    ctx.save();
    ctx.rotate(aimAngle);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(16, 0, 30, -0.95, 0.95);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(130, 225, 255, 0.7)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(20, 0, 25, -0.75, 0.75);
    ctx.stroke();
    ctx.restore();
  }

  if (empTimer > 0) {
    ctx.strokeStyle = '#4de8ff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -8, 24 + Math.sin(elapsed * 32) * 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawArmAndGun(ctx, weaponId, ox, oy, angle, facing, armColor, kick, scale, elapsed, muzzleFlash, weaponFilter) {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.rotate(angle);
  if (facing < 0) ctx.scale(1, -1);
  ctx.translate(-kick * 4, 0);
  ctx.scale(scale, scale);

  ctx.strokeStyle = '#12151b';
  ctx.lineWidth = 7.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-2, 0);
  ctx.lineTo(8, 3);
  ctx.stroke();
  ctx.strokeStyle = armColor;
  ctx.lineWidth = 4.6;
  ctx.stroke();

  // Tactical elbow/wrist cuff + fingerless combat glove
  ctx.fillStyle = '#242934';
  ctx.strokeStyle = '#12151b';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(8, 3, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#d4a373';
  ctx.fillRect(9.2, 1.5, 2.2, 2.6);

  if (weaponFilter) ctx.filter = weaponFilter;
  drawDetailedWeapon(ctx, weaponId, {
    ox: 0,
    oy: 0,
    angle: 0,
    facing: 1,
    scale: 1,
    kick: 0,
    spinPhase: elapsed,
    muzzleGlow: muzzleFlash,
  });
  ctx.filter = 'none';

  ctx.restore();
}

function makePropRng(seed) {
  let t = (seed >>> 0) + 0x6D2B79F5;
  return () => {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function polyTopAt(poly, lx) {
  let top = Infinity;
  for (let k = 0; k < poly.length; k++) {
    const a = poly[k];
    const b = poly[(k + 1) % poly.length];
    if (a[0] === b[0]) {
      if (Math.abs(lx - a[0]) < 0.001) top = Math.min(top, a[1], b[1]);
      continue;
    }
    if (lx < Math.min(a[0], b[0]) || lx > Math.max(a[0], b[0])) continue;
    const t = (lx - a[0]) / (b[0] - a[0]);
    const y = a[1] + (b[1] - a[1]) * t;
    if (y < top) top = y;
  }
  return Number.isFinite(top) ? top : null;
}

function propGroundY(map, prop) {
  if (!Number.isFinite(prop.x) || !Number.isFinite(prop.y)) return prop.y;
  const ts = map.tileSize;
  const tx = Math.max(0, Math.min(map.width - 1, Math.floor(prop.x / ts)));
  const startRow = Math.max(0, Math.floor(prop.y / ts) - 1);
  for (let ty = startRow; ty < map.height; ty++) {
    const type = map.tiles[ty * map.width + tx];
    if (!type) continue;
    const poly = TILE_POLYGONS[type];
    const top = poly ? Math.min(...poly.map((pt) => pt[1])) : 0;
    const surf = ty * ts + top;
    if (surf + 2 < prop.y) continue;
    // Only pull a prop down when it hovers above the ground it belongs to.
    if (surf - prop.y <= ts * 2.2) return surf;
    return prop.y;
  }
  return prop.y;
}

function drawGroundDecor(g, map) {
  const ts = map.tileSize;
  const theme = map.theme || 'jungle';
  const rand = makePropRng(((map.width || 1) * 2654435761) ^ ((map.height || 1) * 40503));

  const bladeSets = {
    jungle: ['#3f7a32', '#549a3d', '#6fb84c', '#84c95c'],
    desert: ['#9c8443', '#bba15c', '#d6c078', '#e6d494'],
    snow: ['#82968b', '#9db0a1', '#b8c9b8', '#d9e6dc'],
    moon: ['#5b6478', '#6e7890', '#828da6', '#98a3bb'],
  };
  const blades = bladeSets[theme] || bladeSets.jungle;

  const tuft = (cx, cy, scale) => {
    // Grounded contact shadow.
    g.fillStyle = 'rgba(0, 0, 0, 0.16)';
    g.beginPath();
    g.ellipse(cx, cy, 7 * scale, 1.8 * scale, 0, 0, Math.PI * 2);
    g.fill();
    const n = 5 + Math.floor(rand() * 4);
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * 2.1 * scale + (rand() - 0.5) * 2.2;
      const h = (6 + rand() * 9) * scale;
      const bend = (rand() - 0.5) * 8 * scale;
      g.strokeStyle = blades[i % blades.length];
      g.lineWidth = Math.max(0.9, 1.6 * scale);
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx + off, cy);
      g.quadraticCurveTo(cx + off + bend * 0.35, cy - h * 0.62, cx + off + bend, cy - h);
      g.stroke();
    }
  };

  const rocks = (cx, cy, count) => {
    for (let i = 0; i < count; i++) {
      const rx = cx + (rand() - 0.5) * 26;
      const ry = cy - rand() * 2;
      const rw = 2.4 + rand() * 4.6;
      const rh = rw * (0.6 + rand() * 0.4);
      const base = theme === 'snow' ? '#8b9aa6' : theme === 'moon' ? '#69728a' : theme === 'desert' ? '#a99060' : '#7f8378';
      g.fillStyle = base;
      g.strokeStyle = 'rgba(15, 20, 26, 0.55)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(rx - rw, ry);
      g.lineTo(rx - rw * 0.6, ry - rh);
      g.lineTo(rx + rw * 0.25, ry - rh * 1.05);
      g.lineTo(rx + rw, ry - rh * 0.35);
      g.lineTo(rx + rw * 0.7, ry);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = 'rgba(255, 255, 255, 0.28)';
      g.beginPath();
      g.moveTo(rx - rw * 0.45, ry - rh * 0.72);
      g.lineTo(rx + rw * 0.05, ry - rh * 0.86);
      g.lineTo(rx + rw * 0.42, ry - rh * 0.4);
      g.closePath();
      g.fill();
    }
  };

  for (let ty = 0; ty < map.height; ty++) {
    for (let tx = 0; tx < map.width; tx++) {
      const i = ty * map.width + tx;
      if (!map.tiles[i]) continue;
      const above = ty > 0 ? map.tiles[(ty - 1) * map.width + tx] : 0;
      if (above) continue;
      if (map.bgTiles && map.bgTiles[i] === 1) continue;

      const bx = tx * ts;
      const poly = TILE_POLYGONS[map.tiles[i]] || TILE_POLYGONS[1];
      const baseY = ty * ts;

      const tuftAt = (lx, scale) => {
        const top = polyTopAt(poly, lx);
        if (top === null) return;
        tuft(bx + lx, baseY + top + 1.5, scale);
      };

      // Sparse organic scatter so terrain never reads as flat blocks.
      const grassChance = theme === 'snow' ? 0.62 : 0.34;
      if (theme !== 'moon' && rand() > grassChance) {
        tuftAt(6 + rand() * (ts - 12), 1.35 + rand() * 0.75);
      }
      if (theme !== 'moon' && rand() > 0.58) {
        tuftAt(4 + rand() * (ts - 8), 1.0 + rand() * 0.6);
      }
      if (theme !== 'moon' && rand() > 0.76) {
        tuftAt(3 + rand() * (ts - 6), 0.8 + rand() * 0.5);
      }
      if (theme === 'jungle' || theme === 'desert') {
        const flowerCount = rand() > 0.66 ? 1 + Math.floor(rand() * 3) : 0;
        for (let f = 0; f < flowerCount; f++) {
          const flx = 5 + rand() * (ts - 10);
          const fTop = polyTopAt(poly, flx);
          if (fTop === null) continue;
          const fx = bx + flx;
          const fy = baseY + fTop - 5 - rand() * 10;
          const fc = theme === 'desert'
            ? (rand() > 0.5 ? '#f6e3a1' : '#f2b6b6')
            : (rand() > 0.5 ? '#f7e26b' : rand() > 0.5 ? '#f6f7f1' : '#e08ad0');
          g.fillStyle = 'rgba(35, 55, 28, 0.5)';
          g.fillRect(fx, fy, 1.2, 5);
          g.fillStyle = fc;
          g.beginPath();
          g.arc(fx + 0.6, fy, 2.2, 0, Math.PI * 2);
          g.fill();
        }
      }
      if (rand() > 0.55) {
        const rlx = 6 + rand() * (ts - 12);
        const rTop = polyTopAt(poly, rlx);
        if (rTop !== null) rocks(bx + rlx, baseY + rTop + 2, 1 + Math.floor(rand() * 3));
      }
      // Wet moss band on shady jungle ledges.
      if (theme === 'jungle' && rand() > 0.60) {
        const mlx = 10 + rand() * (ts - 20);
        const mTop = polyTopAt(poly, mlx);
        if (mTop !== null) {
          g.fillStyle = 'rgba(70, 120, 52, 0.35)';
          g.beginPath();
          g.ellipse(bx + mlx, baseY + mTop + 3, 8 + rand() * 8, 2.6, 0, 0, Math.PI * 2);
          g.fill();
        }
      }
      // Cratered regolith on moon ledges.
      if (theme === 'moon' && rand() > 0.82) {
        const clx = 16 + rand() * (ts - 32);
        const cTop = polyTopAt(poly, clx);
        if (cTop !== null) {
          const cx = bx + clx;
          const cy = baseY + cTop + 3;
          const cr = 8 + rand() * 12;
          g.fillStyle = 'rgba(10, 14, 24, 0.35)';
          g.beginPath();
          g.ellipse(cx, cy, cr, cr * 0.4, 0, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = 'rgba(190, 205, 235, 0.28)';
          g.lineWidth = 1.4;
          g.beginPath();
          g.ellipse(cx, cy - 1, cr, cr * 0.42, 0, Math.PI * 0.05, Math.PI * 0.95);
          g.stroke();
          g.strokeStyle = 'rgba(10, 14, 24, 0.5)';
          g.beginPath();
          g.ellipse(cx, cy + 1, cr * 0.94, cr * 0.38, 0, Math.PI * 1.05, Math.PI * 1.95);
          g.stroke();
        }
      }
    }
  }
}

function drawMapProp(g, prop, theme = 'jungle') {
  const { kind, x, y } = prop;
  const rnd = makePropRng((x * 73856093) ^ (y * 19349663) ^ (kind.length * 83492791));
  const desert = theme === 'desert';
  const snow = theme === 'snow';
  const moon = theme === 'moon';
  const ink = 'rgba(11, 15, 20, 0.7)';
  g.save();
  g.translate(x, y);
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // Soft contact shadow keeps every prop grounded.
  g.fillStyle = 'rgba(0, 0, 0, 0.2)';
  g.beginPath();
  g.ellipse(0, 2, kind === 'obelisk' ? 30 : 21, 5, 0, 0, Math.PI * 2);
  g.fill();

  if (kind === 'palmTree' || kind === 'fanTree') {
    const isFan = kind === 'fanTree';
    const segs = isFan ? 7 : 10;
    let cx = 0;
    for (let i = 0; i < segs; i++) {
      const sy = -i * 17 - 8;
      const w = (isFan ? 8.4 : 9.4) - i * 0.48;
      cx += Math.sin(i * 0.42) * 0.9;
      // Trunk body with a lit left edge and shaded right edge.
      g.fillStyle = i % 2 === 0 ? '#6f5636' : '#7f6542';
      g.strokeStyle = ink;
      g.lineWidth = 1.2;
      g.beginPath();
      g.ellipse(cx, sy, w, 10.5, 0.07, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = 'rgba(226, 198, 150, 0.24)';
      g.beginPath();
      g.ellipse(cx - w * 0.34, sy - 1.2, w * 0.34, 7.4, 0.08, 0, Math.PI * 2);
      g.fill();
      // Bark ring seam.
      g.strokeStyle = 'rgba(48, 35, 20, 0.35)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(cx - w * 0.82, sy + 3.5);
      g.quadraticCurveTo(cx, sy + 6.2, cx + w * 0.82, sy + 3.2);
      g.stroke();
    }
    const topX = cx;
    const topY = -segs * 17 + 2;
    const fronds = isFan ? 10 : 7;
    for (let i = 0; i < fronds; i++) {
      const a = -Math.PI + (i / (fronds - 1)) * Math.PI * 1.18 - 0.08;
      const len = (isFan ? 58 : 68) + rnd() * 9;
      g.save();
      g.translate(topX, topY);
      g.rotate(a);
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(len * 0.42, -13 - rnd() * 5, len, -2 + rnd() * 3);
      g.quadraticCurveTo(len * 0.46, 3.5, 0, 7);
      g.closePath();
      g.fillStyle = i % 3 === 1 ? '#3f7a36' : i % 3 === 2 ? '#4f9142' : '#467f3a';
      g.fill();
      g.strokeStyle = ink;
      g.lineWidth = 1.1;
      g.stroke();
      // Leaf rib + individual leaflets.
      g.strokeStyle = 'rgba(219, 238, 185, 0.34)';
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(2, 3);
      g.quadraticCurveTo(len * 0.42, -5.5, len - 2, -1.5);
      g.stroke();
      g.strokeStyle = 'rgba(30, 58, 28, 0.4)';
      g.lineWidth = 0.8;
      for (let t = 0.22; t < 0.9; t += 0.12) {
        const lx = len * t;
        const ly = -5.5 * t + 3 * (1 - t);
        const spread = (1 - t) * 9 + 2.5;
        g.beginPath();
        g.moveTo(lx, ly);
        g.lineTo(lx + 5, ly - spread);
        g.moveTo(lx + 5, ly + spread * 0.9);
        g.lineTo(lx + 9, ly + 1);
        g.stroke();
      }
      g.restore();
    }
    // Coconuts tucked under the crown.
    g.fillStyle = '#5b4429';
    g.strokeStyle = ink;
    g.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.arc(topX - 6 + i * 6, topY + 9 + (i % 2) * 3, 3.4, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
  } else if (kind === 'everTree') {
    // Bark trunk with split tone + grain.
    g.fillStyle = '#4e3823';
    g.strokeStyle = ink;
    g.lineWidth = 1.2;
    g.beginPath();
    g.roundRect(-8, -44, 16, 44, 3);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(214, 184, 136, 0.22)';
    g.fillRect(-6.5, -43, 4, 42);
    g.strokeStyle = 'rgba(30, 22, 14, 0.45)';
    g.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      g.moveTo(-5 + (i % 2) * 7, -38 + i * 7);
      g.lineTo(-2 + (i % 2) * 7, -34 + i * 7);
      g.stroke();
    }
    for (let tier = 0; tier < 4; tier++) {
      const ty = -36 - tier * 32;
      const w = 50 - tier * 9;
      // Dark under-layer.
      g.fillStyle = tier % 2 === 0 ? '#2c4a37' : '#33573e';
      g.strokeStyle = ink;
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(0, ty - 48);
      g.lineTo(w, ty);
      g.quadraticCurveTo(w * 0.55, ty + 7, w * 0.25, ty + 2);
      g.quadraticCurveTo(0, ty + 10, -w * 0.25, ty + 2);
      g.quadraticCurveTo(-w * 0.55, ty + 7, -w, ty);
      g.closePath();
      g.fill();
      g.stroke();
      // Lit crown.
      g.fillStyle = 'rgba(126, 190, 126, 0.18)';
      g.beginPath();
      g.moveTo(0, ty - 46);
      g.lineTo(w * 0.72, ty - 10);
      g.lineTo(0, ty - 2);
      g.lineTo(-w * 0.72, ty - 10);
      g.closePath();
      g.fill();
      if (snow) {
        g.fillStyle = '#f4f9ff';
        g.strokeStyle = 'rgba(120, 150, 175, 0.7)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(0, ty - 48);
        g.lineTo(w * 0.5, ty - 22);
        g.quadraticCurveTo(w * 0.22, ty - 18, 0, ty - 24);
        g.quadraticCurveTo(-w * 0.22, ty - 18, -w * 0.5, ty - 22);
        g.closePath();
        g.fill();
        g.stroke();
      }
    }
  } else if (kind === 'obelisk') {
    // Stone plinth.
    g.fillStyle = moon ? '#4b5266' : desert ? '#b49b63' : '#8d897c';
    g.strokeStyle = ink;
    g.lineWidth = 1.4;
    g.beginPath();
    g.roundRect(-24, -15, 48, 16, 3);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.fillRect(-22, -14, 44, 3);
    // Tapered rune stone with split lighting.
    const stone = moon ? '#6d7488' : desert ? '#ceb77e' : '#b6ac90';
    g.fillStyle = stone;
    g.beginPath();
    g.moveTo(-19, -15);
    g.lineTo(-11, -138);
    g.lineTo(0, -164);
    g.lineTo(11, -138);
    g.lineTo(19, -15);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.beginPath();
    g.moveTo(-19, -15);
    g.lineTo(-11, -138);
    g.lineTo(0, -164);
    g.lineTo(0, -15);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.14)';
    g.beginPath();
    g.moveTo(0, -15);
    g.lineTo(0, -164);
    g.lineTo(11, -138);
    g.lineTo(19, -15);
    g.closePath();
    g.fill();
    // Weathering cracks + carved bands.
    g.strokeStyle = 'rgba(40, 36, 28, 0.45)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(-10, -34); g.lineTo(-4, -50); g.lineTo(-7, -66);
    g.moveTo(6, -86); g.lineTo(10, -102); g.lineTo(5, -118);
    g.moveTo(-14, -60); g.lineTo(14, -60);
    g.moveTo(-13, -112); g.lineTo(13, -112);
    g.stroke();
    // Moss / mineral glow at the base.
    g.fillStyle = moon ? 'rgba(93, 240, 255, 0.5)' : 'rgba(92, 148, 79, 0.55)';
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      g.ellipse(-14 + rnd() * 28, -8 - rnd() * 10, 3 + rnd() * 4, 1.6 + rnd() * 2, rnd(), 0, Math.PI * 2);
      g.fill();
    }
  } else {
    // Bush clusters with layered leaves, berries and a lit crown.
    const base = kind === 'bushLeaf' ? '#48704e' : '#4f8542';
    const dark = kind === 'bushLeaf' ? '#2d4a34' : '#35602f';
    const lit = kind === 'bushLeaf' ? '#6b9b6f' : '#7ab15c';
    const clumps = [];
    for (let i = -2; i <= 2; i++) {
      const bx = i * 11 + (rnd() - 0.5) * 3;
      const by = -10 - Math.abs(i % 2) * 7 - rnd() * 4;
      const rx = 12 + rnd() * 4;
      const ry = 16 + rnd() * 6;
      clumps.push({ bx, by, rx, ry, rot: i * 0.32 });
      g.fillStyle = dark;
      g.strokeStyle = ink;
      g.lineWidth = 1.1;
      g.beginPath();
      g.ellipse(bx, by + 2.5, rx, ry, i * 0.32, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = base;
      g.beginPath();
      g.ellipse(bx - 1, by - 1, rx * 0.9, ry * 0.87, i * 0.32, 0, Math.PI * 2);
      g.fill();
    }
    // Individual leaf lobes break the smooth blob silhouette.
    for (const c of clumps) {
      for (let leaf = 0; leaf < 16; leaf++) {
        const a = rnd() * Math.PI * 2;
        const rad = rnd();
        const lx = c.bx + Math.cos(a) * c.rx * 0.92 * rad;
        const ly = c.by + Math.sin(a) * c.ry * 0.86 * rad;
        const lw = 2.2 + rnd() * 3.2;
        const lh = lw * (0.5 + rnd() * 0.35);
        g.fillStyle = rnd() > 0.55 ? lit : base;
        g.globalAlpha = 0.5 + rnd() * 0.45;
        g.beginPath();
        g.ellipse(lx, ly, lw, lh, a + Math.PI * 0.25, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.globalAlpha = 1;
    // Sunlit crown wash.
    g.fillStyle = 'rgba(176, 224, 138, 0.16)';
    g.beginPath();
    g.ellipse(-14, -28, 30, 13, -0.1, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 5; i++) {
      g.fillStyle = i % 2 ? 'rgba(228, 78, 78, 0.9)' : 'rgba(245, 200, 80, 0.9)';
      g.beginPath();
      g.arc(-16 + rnd() * 32, -14 - rnd() * 16, 1.5 + rnd() * 1.2, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.restore();
}

export function renderMapThumbnail(canvas, map) {
  const g = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const th = THEMES[map.theme] || THEMES.jungle;

  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, th.skyTop);
  sky.addColorStop(1, th.skyBot);
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);

  if (map.theme !== 'moon') {
    g.fillStyle = th.hill1;
    g.fillRect(0, h * 0.55, w, h * 0.45);
  }

  const sx = w / map.width;
  const sy = h / map.height;

  // bgTiles first
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const bg = map.bgTiles[y * map.width + x];
      if (!bg) continue;
      g.fillStyle = bg === 1 || bg === 2 ? th.bgBunker : th.bgCave;
      g.fillRect(x * sx, y * sy, Math.ceil(sx), Math.ceil(sy));
      if (bg === 2) {
        g.fillStyle = th.skyBot;
        g.fillRect(x * sx + sx * 0.25, y * sy + sy * 0.25, Math.max(1.5, sx * 0.5), Math.max(1.5, sy * 0.5));
      }
    }
  }

  // fgTiles by material
  const mats = map.fgMats || [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const i = y * map.width + x;
      if (!map.tiles[i]) continue;
      const m = mats[i] || 1;
      g.fillStyle = m === 3 ? th.concrete : m === 2 ? th.wood : th.earth;
      g.fillRect(x * sx, y * sy, Math.ceil(sx), Math.ceil(sy));
      if (m === 1 && (y === 0 || !map.tiles[(y - 1) * map.width + x])) {
        g.fillStyle = th.crust;
        g.fillRect(x * sx, y * sy, Math.ceil(sx), Math.max(1.5, sy * 0.35));
      }
    }
  }
}

export function renderHomeBackdrop(ctx, w, h, elapsed) {
  const aiBg = getBackdropImage('home');
  if (aiBg) {
    const scale = Math.max(w / aiBg.naturalWidth, h / aiBg.naturalHeight) * 1.04;
    const dw = aiBg.naturalWidth * scale;
    const dh = aiBg.naturalHeight * scale;
    const swayX = Math.sin(elapsed * 0.45) * 8;
    const dx = (w - dw) * 0.5 + swayX;
    const dy = (h - dh) * 0.5;
    ctx.drawImage(aiBg, dx, dy, dw, dh);

    // Living atmosphere over the painted backdrop: drift, light, pollen, grain.
    const menuAtmos = { ...ATMOS.jungle, rayAlpha: 0.05, fogAlpha: 0.05 };
    drawGodRays(ctx, w, h, menuAtmos, elapsed);
    drawScreenWeather(ctx, w, h, { ...menuAtmos, weather: 'pollen' }, elapsed, 0);
    const grade = ctx.createLinearGradient(0, 0, 0, h);
    grade.addColorStop(0, 'rgba(255, 214, 160, 0.07)');
    grade.addColorStop(0.55, 'rgba(0,0,0,0)');
    grade.addColorStop(1, 'rgba(12, 26, 20, 0.20)');
    ctx.fillStyle = grade;
    ctx.fillRect(0, 0, w, h);

    const vig = ctx.createRadialGradient(w * 0.5, h * 0.45, Math.min(w, h) * 0.2, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vig.addColorStop(0, 'rgba(18, 22, 32, 0.08)');
    vig.addColorStop(1, 'rgba(10, 14, 22, 0.44)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    return;
  }
  // Procedural fallback twilight purple-to-slate jungle backdrop
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#6a528a');
  sky.addColorStop(0.55, '#465878');
  sky.addColorStop(1, '#263a31');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Distant twin mountain silhouettes
  ctx.fillStyle = '#384863';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.72);
  ctx.lineTo(w * 0.24, h * 0.52);
  ctx.lineTo(w * 0.48, h * 0.76);
  ctx.lineTo(w * 0.72, h * 0.54);
  ctx.lineTo(w, h * 0.74);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Silhouette jungle bush treeline
  ctx.fillStyle = '#0e1712';
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + 24; x += 22) {
    const spike = (Math.sin(x * 0.08) * 18 + Math.cos(x * 0.19) * 11);
    ctx.lineTo(x, h * 0.8 + spike);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Framing tropical palm trunks & serrated leaves on Left & Right edges
  const drawEdgePalm = (side) => {
    ctx.save();
    if (side < 0) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    const sway = Math.sin(elapsed * 1.4 + side) * 3;
    ctx.strokeStyle = '#0c120d';
    ctx.lineWidth = 2.5;
    ctx.fillStyle = '#2d4723';
    ctx.beginPath();
    ctx.moveTo(14, h);
    ctx.lineTo(28, 30);
    ctx.lineTo(44, 30);
    ctx.lineTo(36, h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const angles = [-0.45, -0.05, 0.38, 0.85, 1.35];
    for (let i = 0; i < angles.length; i++) {
      ctx.save();
      ctx.translate(36, 48 + sway * 0.4);
      ctx.rotate(angles[i]);
      ctx.fillStyle = i % 2 === 0 ? '#315226' : '#25401d';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(78, -28, 155, 16);
      ctx.lineTo(126, 22);
      ctx.lineTo(132, 34);
      ctx.quadraticCurveTo(64, 4, 0, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  };
  drawEdgePalm(1);
  drawEdgePalm(-1);
}

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.tileCache = null;
    this.cachedMapId = null;
    this.viewW = 960;
    this.viewH = 540;
    this.uiCanvas = typeof document !== 'undefined' ? document.getElementById('uiCanvas') : null;
    this.uiCtx = this.uiCanvas ? this.uiCanvas.getContext('2d') : null;
    // Mobile GPUs are the most common source of frame drops. Default phones
    // and tablets to the lighter effect set and a slightly lower internal
    // render resolution; players who want maximum eye-candy can pick
    // Settings -> CONTROLS -> Graphics: HIGH.
    const nav = typeof navigator !== 'undefined' ? navigator : {};
    const ua = String(nav.userAgent || '');
    const mobile = /Android|iPhone|iPad|iPod|Mobile|Silk/i.test(ua);
    const smallScreen = typeof window !== 'undefined'
      && Math.min(window.innerWidth || 9999, window.innerHeight || 9999) <= 500;
    this.lowFx = Boolean(
      mobile
      || (nav.deviceMemory && nav.deviceMemory <= 3)
      || (nav.hardwareConcurrency && nav.hardwareConcurrency <= 4 && smallScreen)
    );
    this.hardwareLowFx = this.lowFx;
    this.minimumFx = false;
    this.qualityMode = 'auto';
    this.phaser = null;
    this.ctx = null;

    const hasPhaser = typeof window !== 'undefined' && typeof window.Phaser !== 'undefined' && Boolean(canvas);

    // Renderer choice. WebGL looks great but a few Android GPUs silently fail
    // to upload the procedural canvas textures (map chunks, soldiers), which
    // left players with an empty starfield. Phones now default to the proven
    // 2D canvas renderer; desktops keep the GPU scene. Override with
    // Settings -> Graphics Engine, or ?gpu=1 / ?safe=1 in the URL.
    let enginePref = 'auto';
    try { enginePref = localStorage.getItem('mm_gfx_engine') || 'auto'; } catch { /* ignore */ }
    try {
      const q = new URLSearchParams(window.location.search);
      if (q.get('gpu') === '1') enginePref = 'gpu';
      else if (q.get('safe') === '1' || q.get('renderer') === '2d') enginePref = '2d';
    } catch { /* ignore */ }
    this.enginePref = enginePref;
    const handheld = mobile || (Number(nav.maxTouchPoints) > 0 && smallScreen);
    this.usingGPU = hasPhaser && (enginePref === 'gpu' || (enginePref !== '2d' && !handheld));

    if (this.usingGPU) {
      this.phaser = new PhaserArenaBridge(canvas, this, {
        THEMES,
        SUIT_PRESETS,
        WEAPONS,
        getBackdropImage,
        drawJetpack,
        drawCommandoTorso,
        drawCommandoHead,
        drawDetailedWeapon,
        drawDetailedGrenade,
      });
    } else if (canvas) {
      // Make sure we do not keep the GPU scene around when 2D was requested.
      this.ctx = canvas.getContext('2d');
    }

    this.stars = Array.from({ length: 95 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.82,
      r: 0.7 + Math.random() * 1.7,
      a: 0.4 + Math.random() * 0.6,
    }));
    this.snowflakes = Array.from({ length: 70 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.5 + Math.random() * 2.5,
      s: 0.04 + Math.random() * 0.07,
    }));
    this.motes = Array.from({ length: 34 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.012,
      vy: (Math.random() - 0.5) * 0.007,
      r: 0.6 + Math.random() * 1.5,
      a: 0.35 + Math.random() * 0.65,
      tw: 0.5 + Math.random() * 1.9,
      phase: Math.random() * Math.PI * 2,
      sway: 0.8 + Math.random() * 2.4,
    }));
  }

  buildMapCache(map) {
    const ts = map.tileSize;
    const off = document.createElement('canvas');
    off.width = map.width * ts;
    off.height = map.height * ts;
    const g = off.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    const th = THEMES[map.theme] || THEMES.jungle;

    // 0. Back Props (Trees, Obelisks)
    for (const pr of map.props || []) {
      if (!pr.fg) drawMapProp(g, { ...pr, y: propGroundY(map, pr) }, map.theme);
    }

    // 1. Background cave / bunker walls / windows
    for (let ty = 0; ty < map.height; ty++) {
      for (let tx = 0; tx < map.width; tx++) {
        const bg = map.bgTiles[ty * map.width + tx];
        if (!bg) continue;
        const x = tx * ts;
        const y = ty * ts;

        if (bg === 1 || bg === 2) {
          // Architectural dark steel bunker interior
          g.fillStyle = th.bgBunker;
          g.fillRect(x, y, ts, ts);
          g.strokeStyle = 'rgba(0,0,0,0.35)';
          g.lineWidth = 1.6;
          g.strokeRect(x + 1, y + 1, ts - 2, ts - 2);
          if (bg === 2) {
            // Cut out authentic bright sky window hole in bunker steel!
            g.clearRect(x + 14, y + 14, ts - 28, ts - 28);
            g.fillStyle = 'rgba(230, 244, 250, 0.25)';
            g.fillRect(x + 14, y + 14, ts - 28, ts - 28);
            g.strokeStyle = th.ink;
            g.lineWidth = 2.4;
            g.strokeRect(x + 14, y + 14, ts - 28, ts - 28);
          }
        } else if (bg === 5) {
          g.fillStyle = map.theme === 'snow' ? '#4a6b5a' : '#4a7a3e';
          g.beginPath();
          g.arc(x + 22, y + 40, 18, 0, Math.PI * 2);
          g.arc(x + 42, y + 36, 16, 0, Math.PI * 2);
          g.fill();
        } else {
          // Cavern/earth recessed backdrop with rock seams
          g.fillStyle = bg === 3 ? th.bgCave : th.bgEarth;
          g.fillRect(x, y, ts, ts);
          g.strokeStyle = 'rgba(0,0,0,0.22)';
          g.lineWidth = 1.5;
          g.beginPath();
          g.moveTo(x, y + 32); g.lineTo(x + ts, y + 32);
          g.moveTo(x + 32, y); g.lineTo(x + 32, y + 32);
          g.stroke();
        }
      }
    }

    // 2. Ambient occlusion under solid overhangs + directional contact shading
    for (let ty = 0; ty < map.height - 1; ty++) {
      for (let tx = 0; tx < map.width; tx++) {
        const solid = map.tiles[ty * map.width + tx];
        const below = map.tiles[(ty + 1) * map.width + tx];
        if (solid && !below) {
          const y0 = (ty + 1) * ts;
          const sh = map.theme === 'snow' ? 26 : 30;
          const grad = g.createLinearGradient(0, y0, 0, y0 + sh);
          grad.addColorStop(0, 'rgba(0,0,0,0.34)');
          grad.addColorStop(0.45, 'rgba(0,0,0,0.14)');
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = grad;
          g.fillRect(tx * ts, y0, ts, sh);
        }
        const right = tx < map.width - 1 ? map.tiles[ty * map.width + (tx + 1)] : 0;
        if (solid && !right) {
          const x0 = (tx + 1) * ts;
          const grad = g.createLinearGradient(x0, 0, x0 + 14, 0);
          grad.addColorStop(0, 'rgba(0,0,0,0.24)');
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = grad;
          g.fillRect(x0, ty * ts, 14, ts);
        }
      }
    }

    // 3. Solid terrain & bunker materials (concrete, logs, grass earth, cave rock)
    const mats = map.fgMats || [];
    for (let ty = 0; ty < map.height; ty++) {
      for (let tx = 0; tx < map.width; tx++) {
        const i = ty * map.width + tx;
        const type = map.tiles[i];
        if (!type) continue;
        const poly = TILE_POLYGONS[type];
        if (!poly) continue;

        const mat = mats[i] || 1;
        const ox = tx * ts;
        const oy = ty * ts;
        const above = ty > 0 ? map.tiles[(ty - 1) * map.width + tx] : 0;
        const left = tx > 0 ? map.tiles[ty * map.width + (tx - 1)] : 0;
        const right = tx < map.width - 1 ? map.tiles[ty * map.width + (tx + 1)] : 0;
        const below = ty < map.height - 1 ? map.tiles[(ty + 1) * map.width + tx] : 0;

        g.save();
        g.beginPath();
        g.moveTo(ox + poly[0][0], oy + poly[0][1]);
        for (let k = 1; k < poly.length; k++) g.lineTo(ox + poly[k][0], oy + poly[k][1]);
        g.closePath();

        if (mat === 3) {
          // Architectural Concrete / Desert Sandstone Bricks / Translucent Snow Ice Blocks
          g.fillStyle = th.concrete;
          g.fill();
          g.clip();
          if (!above) { g.fillStyle = th.concreteLight; g.fillRect(ox, oy, ts, 9); }
          if (!left)  { g.fillStyle = th.concreteLight; g.fillRect(ox, oy, 8, ts); }
          if (!right) { g.fillStyle = th.concreteDark;  g.fillRect(ox + ts - 8, oy, 8, ts); }
          if (!below) { g.fillStyle = th.concreteDark;  g.fillRect(ox, oy + ts - 9, ts, 9); }
          if (map.theme === 'snow') {
            // Glossy diagonal ice sheen glints (tile64Snow_new look)
            g.strokeStyle = 'rgba(255,255,255,0.52)';
            g.lineWidth = 3;
            g.beginPath();
            g.moveTo(ox + 14, oy + 44);
            g.lineTo(ox + 38, oy + 16);
            g.moveTo(ox + 28, oy + 50);
            g.lineTo(ox + 46, oy + 28);
            g.stroke();
            // Frosted glass depth: cool shadow toward the bottom-right.
            const glass = g.createLinearGradient(ox, oy, ox + ts, oy + ts);
            glass.addColorStop(0, 'rgba(255,255,255,0.16)');
            glass.addColorStop(0.45, 'rgba(255,255,255,0.02)');
            glass.addColorStop(1, 'rgba(26, 62, 96, 0.22)');
            g.fillStyle = glass;
            g.fillRect(ox, oy, ts, ts);
          } else {
            // Warm/cool falloff so flat masonry reads as a lit volume.
            const face = g.createLinearGradient(ox, oy, ox + ts, oy + ts);
            face.addColorStop(0, 'rgba(255,255,255,0.12)');
            face.addColorStop(0.5, 'rgba(255,255,255,0)');
            face.addColorStop(1, 'rgba(0,0,0,0.14)');
            g.fillStyle = face;
            g.fillRect(ox, oy, ts, ts);
          }
          g.strokeStyle = 'rgba(0,0,0,0.22)';
          g.lineWidth = 1.6;
          g.strokeRect(ox + 9, oy + 9, ts - 18, ts - 18);
        } else if (mat === 2) {
          // Bound Timber Log Walls & Stakes
          g.fillStyle = th.wood;
          g.fill();
          g.clip();
          for (let ly = 0; ly < 4; ly++) {
            const py = oy + ly * 16;
            g.fillStyle = ly % 2 === 0 ? th.wood : th.woodLight;
            g.fillRect(ox, py, ts, 16);
            g.fillStyle = th.woodDark;
            g.fillRect(ox, py + 12, ts, 4);
            // Wood bark dashes
            g.fillRect(ox + ((tx * 13 + ly * 19) % 36), py + 5, 14, 2);
            // Log cut-end circular rings if exposed edge
            if (!left) {
              g.fillStyle = '#b39564';
              g.strokeStyle = th.ink;
              g.lineWidth = 1.8;
              g.beginPath();
              g.arc(ox + 9, py + 8, 6.5, 0, Math.PI * 2);
              g.fill();
              g.stroke();
            }
            if (!right) {
              g.fillStyle = '#b39564';
              g.strokeStyle = th.ink;
              g.lineWidth = 1.8;
              g.beginPath();
              g.arc(ox + ts - 9, py + 8, 6.5, 0, Math.PI * 2);
              g.fill();
              g.stroke();
            }
          }
        } else {
          // Earthy Terrain + Theme-Specific Mineral Shards/Stones + Rim Caps & Snow Icicles
          g.fillStyle = mat === 4 ? th.earthDark : th.earth;
          g.fill();
          g.clip();

          // Fine dirt/stone grain so large ground masses never look like flat blocks.
          {
            const rnd = makePropRng((tx * 374761393) ^ (ty * 668265263));
            const grainDark = map.theme === 'snow' ? 'rgba(52, 70, 88, 0.12)'
              : map.theme === 'moon' ? 'rgba(8, 12, 24, 0.22)'
                : map.theme === 'desert' ? 'rgba(120, 88, 38, 0.13)' : 'rgba(38, 28, 16, 0.14)';
            const grainLight = map.theme === 'snow' ? 'rgba(255, 255, 255, 0.34)'
              : map.theme === 'moon' ? 'rgba(180, 200, 255, 0.10)'
                : map.theme === 'desert' ? 'rgba(255, 240, 190, 0.20)' : 'rgba(235, 220, 190, 0.13)';
            for (let i = 0; i < 2; i++) {
              g.fillStyle = i % 2 ? grainDark : grainLight;
              g.beginPath();
              g.ellipse(ox + rnd() * ts, oy + rnd() * ts, 8 + rnd() * 20, 5 + rnd() * 13, rnd() * 3, 0, Math.PI * 2);
              g.fill();
            }
            for (let i = 0; i < 13; i++) {
              const px = ox + rnd() * ts;
              const py = oy + rnd() * ts;
              g.fillStyle = rnd() > 0.5 ? grainDark : grainLight;
              g.beginPath();
              g.arc(px, py, 0.6 + rnd() * 1.5, 0, Math.PI * 2);
              g.fill();
            }
            // Angular mineral flecks / buried stones.
            if (rnd() > 0.45) {
              const px = ox + 8 + rnd() * (ts - 16);
              const py = oy + 10 + rnd() * (ts - 20);
              const rw = 2.5 + rnd() * 4;
              g.fillStyle = map.theme === 'snow' ? 'rgba(190, 225, 245, 0.55)' : th.pebble;
              g.strokeStyle = 'rgba(25, 22, 16, 0.35)';
              g.lineWidth = 1;
              g.beginPath();
              g.moveTo(px - rw, py);
              g.lineTo(px - rw * 0.3, py - rw * 0.9);
              g.lineTo(px + rw * 0.8, py - rw * 0.4);
              g.lineTo(px + rw * 0.4, py + rw * 0.6);
              g.closePath();
              g.fill();
              g.stroke();
            }
            // Thin weathering cracks.
            if (rnd() > 0.68) {
              g.strokeStyle = grainDark;
              g.lineWidth = 1;
              g.beginPath();
              let cx0 = ox + rnd() * ts;
              let cy0 = oy + rnd() * ts;
              g.moveTo(cx0, cy0);
              for (let s = 0; s < 3; s++) {
                cx0 += (rnd() - 0.5) * 16;
                cy0 += 4 + rnd() * 10;
                g.lineTo(cx0, cy0);
              }
              g.stroke();
            }
          }

          if (!above || !below || !left || !right) {
            const s1 = ((tx * 29 + ty * 17) % 24) + 10;
            const s2 = ((tx * 13 + ty * 37) % 28) + 26;
            if (map.theme === 'snow') {
              // Faceted blue ice crystal shards
              g.fillStyle = '#99cbe8';
              g.strokeStyle = '#3c6e8f';
              g.lineWidth = 1.4;
              g.beginPath();
              g.moveTo(ox + s1, oy + (!above ? 18 : 42));
              g.lineTo(ox + s1 + 7, oy + (!above ? 11 : 35));
              g.lineTo(ox + s1 + 13, oy + (!above ? 19 : 43));
              g.lineTo(ox + s1 + 6, oy + (!above ? 24 : 49));
              g.closePath();
              g.fill();
              g.stroke();
            } else {
              g.fillStyle = th.pebble;
              g.strokeStyle = th.ink;
              g.lineWidth = 1.6;
              g.beginPath();
              g.roundRect(ox + s1, oy + (!above ? 11 : 38), 11, 8, 2);
              g.roundRect(ox + s2 - 12, oy + (!below ? 44 : 20), 9, 7, 2);
              g.fill();
              g.stroke();
            }
          }

          if (!above || type === 19 || type === 2 || type === 3) {
            const minY = Math.min(...poly.map((p) => p[1]));
            g.fillStyle = th.crustDark;
            g.fillRect(ox, oy + minY, ts, 12);
            g.fillStyle = th.crust;
            g.fillRect(ox, oy + minY, ts, 8);
            g.fillStyle = th.crustHighlight;
            g.fillRect(ox, oy + minY, ts, 2.5);
            if (map.theme === 'jungle') {
              g.fillStyle = th.crust;
              g.strokeStyle = th.ink;
              g.lineWidth = 1.4;
              for (let b = 2; b < ts; b += 13) {
                g.beginPath();
                g.moveTo(ox + b, oy + minY + 7);
                g.lineTo(ox + b + 4, oy + minY + 13);
                g.lineTo(ox + b + 8, oy + minY + 7);
                g.stroke();
              }
            } else if (map.theme === 'snow') {
              // Billowing rounded snow mounds
              g.fillStyle = '#ffffff';
              g.strokeStyle = '#7c9cb8';
              g.lineWidth = 1.2;
              for (let b = 0; b < ts; b += 16) {
                g.beginPath();
                g.arc(ox + b + 8, oy + minY + 8, 7, 0, Math.PI);
                g.fill();
                g.stroke();
              }
            } else if (map.theme === 'desert') {
              // Scalloped warm sand lip
              g.fillStyle = '#fae0a2';
              for (let b = 2; b < ts; b += 16) {
                g.beginPath();
                g.ellipse(ox + b + 6, oy + minY + 9, 6, 3, 0, 0, Math.PI);
                g.fill();
              }
            }
          }
        }
        g.restore();

        // Crisp exposed comic outline around solid faces
        const topEmpty = ty === 0 || !map.tiles[(ty - 1) * map.width + tx];
        const botEmpty = ty === map.height - 1 || !map.tiles[(ty + 1) * map.width + tx];
        const leftEmpty = tx === 0 || !map.tiles[ty * map.width + (tx - 1)];
        const rightEmpty = tx === map.width - 1 || !map.tiles[ty * map.width + (tx + 1)];
        const buried = !topEmpty && !botEmpty && !leftEmpty && !rightEmpty;

        // Interior seams make big terrain masses look like tiles; only outline
        // exposed silhouettes. Buried tiles are already fully painted.
        if (buried) continue;

        // Hanging icicles on Snow exposed ceilings
        if (map.theme === 'snow' && botEmpty && type === 1 && ((tx + ty) % 2 === 0)) {
          g.fillStyle = '#e8f5ff';
          g.strokeStyle = th.ink;
          g.lineWidth = 1.6;
          for (let ic = 8; ic < ts - 8; ic += 20) {
            const ilen = 8 + ((tx * 7 + ic) % 9);
            g.beginPath();
            g.moveTo(ox + ic, oy + ts);
            g.lineTo(ox + ic + 4, oy + ts + ilen);
            g.lineTo(ox + ic + 8, oy + ts);
            g.closePath();
            g.fill();
            g.stroke();
          }
        }

        g.strokeStyle = th.ink;
        g.lineWidth = 2.6;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        if (type !== 1 || topEmpty || botEmpty || leftEmpty || rightEmpty) {
          g.beginPath();
          for (let k = 0; k < poly.length; k++) {
            const p1 = poly[k];
            const p2 = poly[(k + 1) % poly.length];
            if (type === 1) {
              if (p1[1] === 0 && p2[1] === 0 && !topEmpty) continue;
              if (p1[1] === 64 && p2[1] === 64 && !botEmpty) continue;
              if (p1[0] === 0 && p2[0] === 0 && !leftEmpty) continue;
              if (p1[0] === 64 && p2[0] === 64 && !rightEmpty) continue;
            }
            g.moveTo(ox + p1[0], oy + p1[1]);
            g.lineTo(ox + p2[0], oy + p2[1]);
          }
          g.stroke();
        }

        // ---- Biome dressing pass (stable per-tile RNG) ----
        const seed = ((tx * 73856093) ^ (ty * 19349663)) >>> 0;
        const rnd = makePropRng(seed);
        if (botEmpty && map.theme === 'jungle') {
          // Hanging vines and leaves from canopy edges.
          const vines = 1 + Math.floor(rnd() * 3);
          for (let v = 0; v < vines; v++) {
            const vx = ox + 8 + rnd() * (ts - 16);
            const len = 12 + rnd() * 30;
            g.strokeStyle = 'rgba(52, 92, 44, 0.95)';
            g.lineWidth = 1.6;
            g.beginPath();
            g.moveTo(vx, oy + ts);
            g.quadraticCurveTo(vx + 4 * Math.sin(rnd() * 6), oy + ts + len * 0.55, vx - 2 + rnd() * 4, oy + ts + len);
            g.stroke();
            g.fillStyle = rnd() > 0.5 ? '#4e8c3d' : '#3d7132';
            g.beginPath();
            g.ellipse(vx + 3, oy + ts + len * 0.6, 3.2, 1.6, rnd() * 2, 0, Math.PI * 2);
            g.fill();
          }
          // Moss lip on the solid edge.
          g.fillStyle = 'rgba(94, 150, 72, 0.55)';
          g.fillRect(ox + 2, oy + ts - 3, ts - 4, 3);
        } else if (botEmpty && map.theme === 'moon') {
          // Bioluminescent crystal clusters growing under floating rock.
          if (rnd() > 0.45) {
            const cx = ox + 12 + rnd() * (ts - 24);
            const glow = g.createRadialGradient(cx, oy + ts + 4, 0, cx, oy + ts + 4, 22);
            glow.addColorStop(0, 'rgba(80, 220, 255, 0.30)');
            glow.addColorStop(1, 'rgba(80, 220, 255, 0)');
            g.fillStyle = glow;
            g.beginPath();
            g.arc(cx, oy + ts + 4, 22, 0, Math.PI * 2);
            g.fill();
            for (let c = 0; c < 3; c++) {
              const ch = 6 + rnd() * 12;
              g.fillStyle = c % 2 ? '#7fe9ff' : '#4bc7e8';
              g.strokeStyle = 'rgba(10, 30, 50, 0.7)';
              g.lineWidth = 1;
              g.beginPath();
              g.moveTo(cx + c * 5 - 5, oy + ts);
              g.lineTo(cx + c * 5 - 1, oy + ts + ch);
              g.lineTo(cx + c * 5 + 4, oy + ts);
              g.closePath();
              g.fill();
              g.stroke();
            }
          }
        } else if (topEmpty && map.theme === 'snow') {
          // Wind-blown sparkle on exposed snow crust.
          if (rnd() > 0.55) {
            g.fillStyle = `rgba(255,255,255,${0.35 + rnd() * 0.5})`;
            for (let s = 0; s < 3; s++) {
              g.fillRect(ox + 6 + rnd() * (ts - 12), oy + 3 + rnd() * 8, 1.4, 1.4);
            }
          }
        } else if (topEmpty && map.theme === 'desert') {
          g.fillStyle = 'rgba(255, 244, 206, 0.5)';
          g.fillRect(ox + 3, oy + 1.5, ts - 6, 1.6);
        }
      }
    }

    // 4. Ground scatter (grass tufts, flowers, pebbles) for natural terrain
    drawGroundDecor(g, map);

    // 5. Foreground Props (Bushes / Rocks)
    for (const pr of map.props || []) {
      if (pr.fg) drawMapProp(g, { ...pr, y: propGroundY(map, pr) }, map.theme);
    }

    this.tileCache = off;
    this.cachedMapId = map.id + '_' + map.width;
  }

  drawCinematicOverlay(ctx, game, w, h) {
    const theme = game.map?.theme || 'jungle';
    const elapsed = game.elapsed || 0;
    const moteColors = {
      desert: '255, 224, 170',
      snow: '232, 246, 255',
      jungle: '205, 255, 196',
      moon: '166, 202, 255',
    };
    const col = moteColors[theme] || '255, 255, 255';

    // Slow sunlit dust motes add depth between the terrain and the HUD.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const m of this.motes) {
      const x = (((m.x + elapsed * m.vx) % 1) + 1) % 1 * w;
      const wave = Math.sin(elapsed * m.sway + m.phase) * 0.012;
      const y = ((((m.y + elapsed * m.vy + wave) % 1) + 1) % 1) * h;
      const twinkle = 0.5 + 0.5 * Math.sin(elapsed * m.tw + m.phase);
      ctx.fillStyle = `rgba(${col}, ${0.05 + m.a * twinkle * 0.16})`;
      ctx.beginPath();
      ctx.arc(x, y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Screen-space cinematic pass: light shafts, haze, weather and grade.
    drawScreenAtmosphere(ctx, w, h, theme, elapsed, game.camera?.x || 0);

    // Dynamic scene lights: muzzle flashes and explosions cast real screen glow.
    const cam = game.camera;
    if (cam) {
      const zoom = cam.zoom || 1;
      const sx = (wx) => (wx - cam.x) * zoom + w * 0.5;
      const sy = (wy) => (wy - cam.y) * zoom + h * 0.5;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const player = game.player;
      if (player?.alive && player.muzzleFlash > 0.05) {
        const mx = sx(player.x + Math.cos(player.aimAngle) * 26);
        const my = sy(player.y - 4 + Math.sin(player.aimAngle) * 26);
        const i = Math.min(1, player.muzzleFlash);
        const r = 120 * i + 30;
        const flash = ctx.createRadialGradient(mx, my, 0, mx, my, r);
        flash.addColorStop(0, `rgba(255, 236, 178, ${0.30 * i})`);
        flash.addColorStop(0.4, `rgba(255, 176, 84, ${0.15 * i})`);
        flash.addColorStop(1, 'rgba(255, 140, 40, 0)');
        ctx.fillStyle = flash;
        ctx.fillRect(mx - r, my - r, r * 2, r * 2);
      }
      for (const pt of game.particles || []) {
        if (!pt.starburst) continue;
        const lf = pt.life / pt.maxLife;
        const ex = sx(pt.x);
        const ey = sy(pt.y);
        if (ex < -220 || ex > w + 220 || ey < -220 || ey > h + 220) continue;
        const r = (pt.size * 3.2) * (0.8 + lf * 0.8);
        const flash = ctx.createRadialGradient(ex, ey, 0, ex, ey, r);
        flash.addColorStop(0, `rgba(255, 244, 205, ${0.34 * lf})`);
        flash.addColorStop(0.45, `rgba(255, 150, 60, ${0.16 * lf})`);
        flash.addColorStop(1, 'rgba(255, 90, 0, 0)');
        ctx.fillStyle = flash;
        ctx.fillRect(ex - r, ey - r, r * 2, r * 2);
      }
      ctx.restore();
    }

    // Soft cinematic vignette so the arena feels lit, not flat.
    const vigCanvas = getVignette(w, h, theme);
    if (vigCanvas) {
      ctx.drawImage(vigCanvas, 0, 0, w, h);
    } else {
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.32, w * 0.5, h * 0.5, Math.max(w, h) * 0.74);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(0.62, 'rgba(0, 0, 0, 0.10)');
      vig.addColorStop(1, 'rgba(0, 0, 0, 0.46)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
      const top = ctx.createLinearGradient(0, 0, 0, h * 0.42);
      top.addColorStop(0, theme === 'moon' ? 'rgba(130, 178, 255, 0.09)' : 'rgba(255, 244, 205, 0.10)');
      top.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = top;
      ctx.fillRect(0, 0, w, h * 0.42);
    }

    // Critical-health pulse: a slow heartbeat edge that warns without clutter.
    const player = game.player;
    if (player?.alive && player.hp / Math.max(1, player.maxHp) < 0.3) {
      const beat = 0.5 + 0.5 * Math.sin(elapsed * 6.5);
      const low = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.3, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      low.addColorStop(0, 'rgba(190, 16, 30, 0)');
      low.addColorStop(1, `rgba(190, 16, 30, ${0.08 + beat * 0.16})`);
      ctx.fillStyle = low;
      ctx.fillRect(0, 0, w, h);
    }

    // Cinematic letterbox for the final-kill slow-motion beat.
    if (game.finale) {
      const bar = h * 0.085;
      const g = ctx.createLinearGradient(0, 0, 0, bar);
      g.addColorStop(0, 'rgba(3, 5, 8, 0.92)');
      g.addColorStop(1, 'rgba(3, 5, 8, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, bar);
      const g2 = ctx.createLinearGradient(0, h, 0, h - bar);
      g2.addColorStop(0, 'rgba(3, 5, 8, 0.92)');
      g2.addColorStop(1, 'rgba(3, 5, 8, 0)');
      ctx.fillStyle = g2;
      ctx.fillRect(0, h - bar, w, bar);
    }
  }

  renderOverlayUi(ctx, game, w, h) {
    const player = game.player;
    const map = game.map;
    this.drawCinematicOverlay(ctx, game, w, h);
    if (player && player.damageFlash > 0) {
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.28, w * 0.5, h * 0.5, w * 0.72);
      vig.addColorStop(0, 'rgba(200,20,20,0)');
      vig.addColorStop(1, `rgba(210,20,20,${player.damageFlash * 0.48})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }
    if (game.state === 'playing' && player?.alive) {
      this.drawEnemyAlerts(ctx, game, w, h);
      this.drawDamageDirections(ctx, game, w, h);
      this.drawRadar(ctx, game, 14, 70);
    }
    if (!game.useTouchControls && game.state === 'playing' && player?.alive) {
      this.drawCrosshair(ctx, game.input.mouseX, game.input.mouseY, game.hitmarkerTimer > 0 ? (game.hitmarkerKind || 'hit') : '');
    }
    if ((game.useTouchControls && game.state === 'playing') || game.previewSticks) {
      this.drawTouchSticks(ctx, game.touch, w, h, game.hudPrefs);
    }
  }

  setLowFx(on) {
    this.lowFx = Boolean(on);
    if (this.phaser) {
      this.phaser.lowFx = this.lowFx;
      this.phaser.minimumFx = this.minimumFx;
      this.phaser.setRenderScale(this.lowFx ? 0.8 : 1);
    }
  }

  setMinimumFx(on) {
    this.minimumFx = Boolean(on);
    if (this.phaser) {
      this.phaser.lowFx = true;
      this.phaser.minimumFx = this.minimumFx;
      this.phaser.setRenderScale(this.minimumFx ? 0.66 : 0.8);
    }
  }

  applyQuality(mode) {
    this.qualityMode = mode === 'low' || mode === 'high' ? mode : 'auto';
    this.minimumFx = false;
    if (this.qualityMode === 'low') this.setLowFx(true);
    else if (this.qualityMode === 'high') this.setLowFx(false);
    else this.setLowFx(this.hardwareLowFx);
  }

  render(game) {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    // The lobby backdrop only needs ~30fps; skipping alternate paints halves
    // the canvas work while the DOM menu animation still looks smooth.
    if (game.state === 'menu') {
      if (this._menuPaintAt && nowMs - this._menuPaintAt < 33) return;
      this._menuPaintAt = nowMs;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, this.lowFx ? 1 : 1.35);
    const w = this.viewW;
    const h = this.viewH;

    if (this.phaser && !this.phaser.failed) {
      // Keep the GPU loop alive during live play; never leave it dormant.
      if (game.state === 'playing' || game.state === 'paused') this.phaser.ensureRunning();
      this.phaser.resize(w, h);
      this.phaser.sync(game);
      if (this.uiCanvas && this.uiCtx) {
        if (this.uiCanvas.width !== Math.floor(w * dpr) || this.uiCanvas.height !== Math.floor(h * dpr)) {
          this.uiCanvas.width = Math.floor(w * dpr);
          this.uiCanvas.height = Math.floor(h * dpr);
        }
        const uctx = this.uiCtx;
        uctx.setTransform(1, 0, 0, 1, 0, 0);
        uctx.clearRect(0, 0, this.uiCanvas.width, this.uiCanvas.height);
        uctx.save();
        uctx.scale(dpr, dpr);
        if (this.phaser.ready) {
          if (game.state === 'menu') {
            renderHomeBackdrop(uctx, w, h, game.elapsed);
            if (game.previewSticks) this.drawTouchSticks(uctx, game.touch, w, h, game.hudPrefs);
          } else {
            this.renderOverlayUi(uctx, game, w, h);
          }
          uctx.restore();
          return;
        }
        uctx.restore();
      }
      if (this.phaser.ready) return;
    }

    const targetCanvas = this.ctx ? this.canvas : this.uiCanvas;
    const ctx = this.ctx || this.uiCtx;
    if (!targetCanvas || !ctx) return;
    if (targetCanvas.width !== Math.floor(w * dpr) || targetCanvas.height !== Math.floor(h * dpr)) {
      targetCanvas.width = Math.floor(w * dpr);
      targetCanvas.height = Math.floor(h * dpr);
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
    ctx.save();
    ctx.scale(dpr, dpr);

    if (game.state === 'menu') {
      renderHomeBackdrop(ctx, w, h, game.elapsed);
      if (game.previewSticks) {
        this.drawTouchSticks(ctx, game.touch, w, h, game.hudPrefs);
      }
      ctx.restore();
      return;
    }

    const map = game.map;
    if (!this.tileCache || this.cachedMapId !== map.id + '_' + map.width) {
      this.buildMapCache(map);
    }

    const th = THEMES[map.theme] || THEMES.jungle;

    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, th.skyTop);
    skyGrad.addColorStop(0.6, th.skyMid);
    skyGrad.addColorStop(1, th.skyBot);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    const alpha = game.renderAlpha ?? 1;
    const cam = game.camera;
    const camX = lerpVal(cam.prevX ?? cam.x, cam.x, alpha);
    const camY = lerpVal(cam.prevY ?? cam.y, cam.y, alpha);
    const camZoom = lerpVal(cam.prevZoom ?? cam.zoom, cam.zoom, alpha);

    const themeBg = getBackdropImage(map.theme || 'jungle');
    if (themeBg) {
      const imgScale = Math.max(w / themeBg.naturalWidth, h / themeBg.naturalHeight);
      const dw = themeBg.naturalWidth * imgScale;
      const dh = themeBg.naturalHeight * imgScale;
      const scroll = ((camX * 0.09) % (dw * 2) + (dw * 2)) % (dw * 2);
      const dy = (h - dh) * 0.5;
      for (let tileIdx = -1; tileIdx <= 2; tileIdx++) {
        const xPos = tileIdx * dw - scroll;
        if (xPos + dw < -10 || xPos > w + 10) continue;
        ctx.save();
        if (Math.abs(tileIdx) % 2 === 1) {
          ctx.translate(xPos + dw, dy);
          ctx.scale(-1, 1);
          ctx.drawImage(themeBg, 0, 0, dw + 1, dh);
        } else {
          ctx.drawImage(themeBg, xPos, dy, dw + 1, dh);
        }
        ctx.restore();
      }
      // Subtle atmospheric veil so mid-ground tiles & projectiles retain razor-sharp contrast
      ctx.fillStyle = map.theme === 'moon' ? 'rgba(6, 10, 20, 0.22)' : 'rgba(245, 250, 255, 0.14)';
      ctx.fillRect(0, 0, w, h);
    } else if (map.theme === 'moon') {
      for (const s of this.stars) {
        ctx.fillStyle = `rgba(255,255,255,${s.a})`;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#336fd1';
      ctx.beginPath();
      ctx.arc(w * 0.82, h * 0.22, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4ea854';
      ctx.beginPath();
      ctx.arc(w * 0.81, h * 0.21, 13, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Distant soft mountain ridge matching bg_new / bgSnow_new / bgDesert_new
      if (map.theme === 'desert') {
        this.drawParallaxPyramids(ctx, w, h, camX * 0.08, th.mountain);
      } else {
        this.drawParallaxHills(ctx, w, h, camX * 0.07, th.mountain, h * 0.48, 42, 0.0028);
      }
      if (map.theme === 'jungle') {
        this.drawJungleSilhouettes(ctx, w, h, camX * 0.16, th.hill1, h * 0.63);
        this.drawJungleSilhouettes(ctx, w, h, camX * 0.28, th.hill2, h * 0.77);
      } else if (map.theme === 'snow') {
        this.drawPineSilhouettes(ctx, w, h, camX * 0.16, th.hill1, h * 0.62);
        this.drawPineSilhouettes(ctx, w, h, camX * 0.28, th.hill2, h * 0.76);
      } else {
        this.drawParallaxHills(ctx, w, h, camX * 0.16, th.hill1, h * 0.65, 30, 0.003);
        this.drawParallaxHills(ctx, w, h, camX * 0.28, th.hill2, h * 0.78, 26, 0.0045);
      }
    }

    // 2. World Transform (Smooth 120Hz Interpolated Camera)
    ctx.save();
    const shakeAmt = game.shake * (game.shakeScale !== undefined ? game.shakeScale : 1);
    const shakeX = shakeAmt > 0.2 ? (Math.random() - 0.5) * shakeAmt : 0;
    const shakeY = shakeAmt > 0.2 ? (Math.random() - 0.5) * shakeAmt : 0;
    ctx.translate(w * 0.5 + shakeX, h * 0.5 + shakeY);
    ctx.scale(camZoom, camZoom);
    ctx.translate(-camX, -camY);

    // Draw ONLY visible viewport region of tileCache for 4x faster mobile GPU rendering
    const halfViewW = (w * 0.5) / Math.max(0.05, camZoom) + 32;
    const halfViewH = (h * 0.5) / Math.max(0.05, camZoom) + 32;
    const sx0 = Math.max(0, Math.floor(camX - halfViewW));
    const sy0 = Math.max(0, Math.floor(camY - halfViewH));
    const sx1 = Math.min(this.tileCache.width, Math.ceil(camX + halfViewW));
    const sy1 = Math.min(this.tileCache.height, Math.ceil(camY + halfViewH));
    if (sx1 > sx0 && sy1 > sy0) {
      ctx.drawImage(this.tileCache, sx0, sy0, sx1 - sx0, sy1 - sy0, sx0, sy0, sx1 - sx0, sy1 - sy0);
    }

    // Subtle High-Altitude & Abyss Out-of-Bounds Warning Markers
    const mapMaxW = map.width * map.tileSize;
    const mapMaxH = map.height * map.tileSize;
    ctx.save();
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.48)';
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.moveTo(0, -480); ctx.lineTo(mapMaxW, -480);
    ctx.moveTo(0, mapMaxH + 420); ctx.lineTo(mapMaxW, mapMaxH + 420);
    ctx.stroke();
    ctx.restore();

    this.drawObjectives(ctx, game, camZoom);

    for (const pk of game.pickups) {
      if (!pk.active) continue;
      this.drawPickup(ctx, pk, game.elapsed, game.player?.nearPickup?.id === pk.id, camZoom);
    }

    for (const cloud of game.gasClouds) {
      const alpha = Math.min(1, cloud.life / 1.5) * 0.45;
      const grad = ctx.createRadialGradient(cloud.x, cloud.y, 10, cloud.x, cloud.y, cloud.radius);
      grad.addColorStop(0, `rgba(125, 232, 58, ${alpha})`);
      grad.addColorStop(0.65, `rgba(75, 175, 38, ${alpha * 0.8})`);
      grad.addColorStop(1, 'rgba(50, 120, 25, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cloud.x, cloud.y, cloud.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const gr of game.grenades) {
      const gx = lerpVal(gr.prevX ?? gr.x, gr.x, alpha);
      const gy = lerpVal(gr.prevY ?? gr.y, gr.y, alpha);
      const ga = lerpVal(gr.prevAngle ?? gr.angle, gr.angle, alpha);
      drawDetailedGrenade(ctx, gr.type, gx, gy, ga, gr.age, game.elapsed, 1);
    }

    for (const sh of game.shells || []) {
      ctx.save();
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.angle);
      ctx.fillStyle = '#e5b94c';
      ctx.strokeStyle = '#3d2c0b';
      ctx.lineWidth = 0.8;
      ctx.fillRect(-3.2, -1.4, 6.4, 2.8);
      ctx.strokeRect(-3.2, -1.4, 6.4, 2.8);
      ctx.restore();
    }

    for (const s of game.soldiers) {
      if (!s.alive) continue;
      const wpn = s.weapons[s.activeSlot];
      const sx = lerpVal(s.prevX ?? s.x, s.x, alpha);
      const sy = lerpVal(s.prevY ?? s.y, s.y, alpha);
      const sAim = lerpAngle(s.prevAimAngle ?? s.aimAngle, s.aimAngle, alpha);
      const sLean = lerpVal(s.prevLeanAngle ?? (s.leanAngle || 0), s.leanAngle || 0, alpha);
      const sWalk = lerpVal(s.prevWalkPhase ?? (s.walkPhase || 0), s.walkPhase || 0, alpha);

      // Hero lighting: a soft warm halo + pulsing ground ring keeps the player
      // readable against busy terrain without breaking the painted look.
      if (s.isPlayer) {
        const pulse = 0.5 + 0.5 * Math.sin(game.elapsed * 2.4);
        const halo = ctx.createRadialGradient(sx, sy - 10, 3, sx, sy - 10, 44);
        halo.addColorStop(0, `rgba(255, 226, 140, ${0.13 + pulse * 0.05})`);
        halo.addColorStop(0.55, 'rgba(255, 196, 84, 0.05)');
        halo.addColorStop(1, 'rgba(255, 180, 60, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(sx, sy - 10, 44, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.strokeStyle = `rgba(255, 214, 102, ${0.28 + pulse * 0.16})`;
        ctx.lineWidth = 1.8;
        ctx.setLineDash([6, 5]);
        ctx.lineDashOffset = -game.elapsed * 18;
        ctx.beginPath();
        ctx.ellipse(sx, sy + (s.crouching ? 15.5 : 27), 19 + pulse * 2, 5.4, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      drawCommandoFigure(ctx, {
        x: sx,
        y: sy,
        aimAngle: sAim,
        vx: s.vx,
        grounded: s.grounded,
        crouching: s.crouching,
        jetActive: s.jetActive,
        fuel: s.fuel,
        maxFuel: s.maxFuel,
        empTimer: s.empTimer,
        recoilAnim: s.recoilAnim,
        meleeSwingTimer: s.meleeSwingTimer,
        elapsed: game.elapsed,
        avatar: s.avatar || {},
        weaponId: wpn?.id || 'uzi',
        dualId: s.dualWeapon?.id || null,
        muzzleFlash: s.muzzleFlash || 0,
        leanAngle: sLean,
        walkPhase: sWalk,
      });

      // Name & Health Bar (show player callsign visibly to everyone).
      // Labels stay screen-sized at every zoom level so 6x doesn't blow the
      // callsign up across the whole HUD.
      const u = 1 / Math.max(0.05, camZoom);
      if (s.name) {
        const barW = 44 * u;
        const bx = sx - barW / 2;
        const by = sy - (s.crouching ? 38 : 49) * u;
        ctx.font = `900 ${11 * u}px Impact, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#0d1016';
        ctx.lineWidth = 3.2 * u;
        ctx.strokeText(s.name, sx, by - 5 * u);
        ctx.fillStyle = callsignColor(s.avatar, s.isPlayer ? '#fde047' : '#ffffff', game.elapsed);
        ctx.fillText(s.name, sx, by - 5 * u);

        if (!s.isPlayer || s.hp < s.maxHp) {
          ctx.fillStyle = 'rgba(10, 13, 20, 0.78)';
          ctx.fillRect(bx - u, by - u, barW + 2 * u, 6 * u);
          const pct = Math.max(0, s.hp / s.maxHp);
          ctx.fillStyle = pct > 0.5 ? '#43d96b' : pct > 0.25 ? '#f5b324' : '#ff3b3b';
          ctx.fillRect(bx, by, barW * pct, 4 * u);
        }
      }

      if (s.chatText && s.chatTimer > 0) {
        const bubbleY = sy - (s.crouching ? 58 : 68) * u;
        ctx.font = `800 ${10.5 * u}px system-ui, sans-serif`;
        const tw = Math.min(148 * u, Math.max(40 * u, ctx.measureText(s.chatText).width + 14 * u));
        ctx.fillStyle = 'rgba(15, 23, 35, 0.92)';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.6 * u;
        ctx.beginPath();
        ctx.roundRect(sx - tw / 2, bubbleY - 14 * u, tw, 18 * u, 6 * u);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.fillText(s.chatText, sx, bubbleY - 2 * u);
      }
    }

    for (const p of game.projectiles) {
      this.drawProjectile(ctx, p);
    }

    // Cached soft-glow sprites keep hundreds of particles cheap on mobile GPUs.
    const glowCache = (drawScreenAtmosphere._glowCache ||= new Map());
    const getGlow = (color) => {
      let sprite = glowCache.get(color);
      if (!sprite) {
        sprite = document.createElement('canvas');
        sprite.width = sprite.height = 64;
        const sg = sprite.getContext('2d');
        const rg = sg.createRadialGradient(32, 32, 0, 32, 32, 32);
        rg.addColorStop(0, color);
        rg.addColorStop(0.45, color);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        sg.fillStyle = rg;
        sg.fillRect(0, 0, 64, 64);
        glowCache.set(color, sprite);
        if (glowCache.size > 40) glowCache.delete(glowCache.keys().next().value);
      }
      return sprite;
    };

    for (const pt of game.particles) {
      const a = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = a;
      if (pt.starburst) {
        // HDR Starburst Explosion Flare (blast_new.png style!)
        const rad = pt.size * (1.2 - a * 0.35);
        const grad = ctx.createRadialGradient(pt.x, pt.y, 2, pt.x, pt.y, rad);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
        grad.addColorStop(0.35, 'rgba(255, 224, 102, 0.85)');
        grad.addColorStop(0.7, 'rgba(255, 110, 24, 0.4)');
        grad.addColorStop(1, 'rgba(255, 90, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
        ctx.fill();

        // 8-point HDR radiant star spike
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.fillStyle = `rgba(255, 248, 220, ${a * 0.9})`;
        for (let r = 0; r < 2; r++) {
          ctx.rotate(Math.PI / 4);
          ctx.beginPath();
          ctx.moveTo(0, -rad * 0.95);
          ctx.lineTo(rad * 0.16, 0);
          ctx.lineTo(0, rad * 0.95);
          ctx.lineTo(-rad * 0.16, 0);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      } else if (pt.ring) {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 4 * a + 1;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (1.75 - a * 0.75), 0, Math.PI * 2);
        ctx.stroke();
      } else if (pt.shape === 'bolt') {
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot || 0);
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-pt.size, 0);
        ctx.lineTo(-pt.size * 0.35, -pt.size * 0.28);
        ctx.lineTo(0, pt.size * 0.18);
        ctx.lineTo(pt.size * 0.35, -pt.size * 0.32);
        ctx.lineTo(pt.size, 0);
        ctx.stroke();
        ctx.restore();
      } else if (pt.shape === 'shard') {
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot || 0);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.moveTo(0, -pt.size);
        ctx.lineTo(pt.size * 0.5, 0);
        ctx.lineTo(0, pt.size);
        ctx.lineTo(-pt.size * 0.5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (pt.shape === 'cloud') {
        ctx.fillStyle = pt.color;
        ctx.globalAlpha = a * 0.24;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * 1.3, 0, Math.PI * 2);
        ctx.arc(pt.x + pt.size * 0.6, pt.y - pt.size * 0.3, pt.size * 0.8, 0, Math.PI * 2);
        ctx.arc(pt.x - pt.size * 0.55, pt.y + pt.size * 0.2, pt.size * 0.7, 0, Math.PI * 2);
        ctx.fill();
      } else if (pt.shape === 'skull') {
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(0, -pt.size * 0.25, pt.size * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-pt.size * 0.42, pt.size * 0.28, pt.size * 0.84, pt.size * 0.4);
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(-pt.size * 0.26, -pt.size * 0.3, pt.size * 0.16, 0, Math.PI * 2);
        ctx.arc(pt.size * 0.26, -pt.size * 0.3, pt.size * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (pt.shape === 'star') {
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot || 0);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const rad = k % 2 === 0 ? pt.size : pt.size * 0.44;
          const ang = (Math.PI / 5) * k - Math.PI / 2;
          if (k === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
          else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (typeof pt.color === 'string' && pt.color.startsWith('#')) {
        // Hot embers, sparks and flashes bloom additively.
        const d = pt.size * (2.6 + (1 - a) * 2.2);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a * 0.85;
        const sprite = getGlow(pt.color);
        ctx.drawImage(sprite, pt.x - d / 2, pt.y - d / 2, d, d);
        ctx.restore();
        ctx.globalAlpha = a;
        ctx.fillStyle = '#fffdf0';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(0.7, pt.size * 0.35), 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Smoke / debris use a soft falloff instead of hard circles.
        if (pt.size > 2.4) {
          const sprite = getGlow(pt.color);
          const d = pt.size * 2.6;
          ctx.drawImage(sprite, pt.x - d / 2, pt.y - d / 2, d, d);
        } else {
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1;

    const fnU = 1 / Math.max(0.05, camZoom);
    ctx.font = `900 ${13 * fnU}px Impact, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    for (const fn of game.floatTexts) {
      const a = Math.min(1, fn.life / 0.45);
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 3.5 * fnU;
      ctx.strokeText(fn.text, fn.x, fn.y);
      ctx.fillStyle = fn.color;
      ctx.fillText(fn.text, fn.x, fn.y);
    }
    ctx.globalAlpha = 1;

    const player = game.player;
    drawAimLaser2D(ctx, game, alpha);

    // X-Ray ESP: wall-hack mod or the UAV killstreak reward.
    if ((game.mods?.wallHack || (player && player.uavTimer > 0)) && player) {
      const px0 = lerpVal(player.prevX ?? player.x, player.x, alpha);
      const py0 = lerpVal(player.prevY ?? player.y, player.y, alpha);
      ctx.save();
      for (const s of game.soldiers) {
        if (!s.alive || s.isPlayer) continue;
        const ex = lerpVal(s.prevX ?? s.x, s.x, alpha);
        const ey = lerpVal(s.prevY ?? s.y, s.y, alpha);
        const distM = Math.round(Math.hypot(ex - px0, ey - py0) / 32);
        ctx.strokeStyle = 'rgba(255, 48, 79, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(px0, py0 - 6);
        ctx.lineTo(ex, ey - 6);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = '#ff2a55';
        ctx.lineWidth = 2.2;
        ctx.strokeRect(ex - 16, ey - 32, 32, 54);
        ctx.fillStyle = '#ff2a55';
        ctx.font = '900 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${s.name} [${distM}m] ♥${Math.ceil(s.hp)}`, ex, ey - 37);
      }
      ctx.restore();
    }

    ctx.restore(); // end world transform

    this.drawCinematicOverlay(ctx, game, w, h);

    if (player && player.damageFlash > 0) {
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.28, w * 0.5, h * 0.5, w * 0.72);
      vig.addColorStop(0, 'rgba(200,20,20,0)');
      vig.addColorStop(1, `rgba(210,20,20,${player.damageFlash * 0.48})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    if (game.state === 'playing' && player?.alive) {
      this.drawEnemyAlerts(ctx, game, w, h);
      this.drawDamageDirections(ctx, game, w, h);
      this.drawRadar(ctx, game, 14, 70);
    }

    if (!game.useTouchControls && game.state === 'playing' && player?.alive) {
      this.drawCrosshair(ctx, game.input.mouseX, game.input.mouseY, game.hitmarkerTimer > 0 ? (game.hitmarkerKind || 'hit') : '');
    }

    if ((game.useTouchControls && game.state === 'playing') || game.previewSticks) {
      this.drawTouchSticks(ctx, game.touch, w, h, game.hudPrefs);
    }

    ctx.restore();
  }

  drawJungleSilhouettes(ctx, w, h, scrollX, color, baseY) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = -20; x <= w + 40; x += 26) {
      const wx = x + scrollX;
      const peak = Math.sin(wx * 0.011) * 18 + Math.cos(wx * 0.037) * 14 + ((Math.floor(wx / 26) % 2 === 0) ? -14 : 8);
      ctx.lineTo(x, baseY + peak);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  }

  drawPineSilhouettes(ctx, w, h, scrollX, color, baseY) {
    ctx.fillStyle = color;
    ctx.fillRect(0, baseY + 12, w, h - baseY);
    const step = 42;
    const off = ((scrollX % step) + step) % step;
    for (let x = -off - step; x <= w + step; x += step) {
      const th = 42 + ((Math.abs(Math.floor((x + scrollX) / step)) * 17) % 26);
      ctx.beginPath();
      ctx.moveTo(x, baseY + 14 - th);
      ctx.lineTo(x + 24, baseY + 16);
      ctx.lineTo(x - 24, baseY + 16);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawEnemyAlerts(ctx, game, w, h) {
    const cam = game.camera;
    const halfW = (w * 0.5) / cam.zoom;
    const halfH = (h * 0.5) / cam.zoom;
    for (const s of game.soldiers) {
      if (!s.alive || s.isPlayer) continue;
      const dx = s.x - cam.x;
      const dy = s.y - cam.y;
      if (Math.abs(dx) <= halfW && Math.abs(dy) <= halfH) continue;
      if (Math.hypot(dx, dy) > 1350) continue;

      const ang = Math.atan2(dy, dx);
      const sx = Math.max(30, Math.min(w - 30, w * 0.5 + (dx / Math.max(Math.abs(dx / (w * 0.46)), Math.abs(dy / (h * 0.44))))));
      const sy = Math.max(70, Math.min(h - 30, h * 0.5 + (dy / Math.max(Math.abs(dx / (w * 0.46)), Math.abs(dy / (h * 0.44))))));

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(ang);
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-6, -6);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  drawParallaxPyramids(ctx, w, h, scrollX, color) {
    ctx.fillStyle = color;
    for (let i = -1; i < 4; i++) {
      const px = ((i * 420 - (scrollX % 420)) + 420) % 1680 - 220;
      const base = h * 0.72;
      const size = 145 + ((i + 4) % 2) * 55;
      ctx.beginPath();
      ctx.moveTo(px - size, base);
      ctx.lineTo(px, base - size * 0.78);
      ctx.lineTo(px + size, base);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawParallaxHills(ctx, w, h, scrollX, color, baseY, amp, freq) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 40; x += 28) {
      const wx = x + scrollX;
      const y = baseY + Math.sin(wx * freq) * amp + Math.cos(wx * freq * 2.1) * (amp * 0.42);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  }

  drawRadar(ctx, game, rx, ry) {
    const rw = 122;
    const rh = 58;
    const map = game.map;
    const sx = rw / (map.width * map.tileSize);
    const sy = rh / (map.height * map.tileSize);

    ctx.save();
    // Frosted tactical display background.
    const bg = ctx.createLinearGradient(rx, ry, rx, ry + rh);
    bg.addColorStop(0, 'rgba(20, 32, 44, 0.88)');
    bg.addColorStop(1, 'rgba(7, 12, 18, 0.88)');
    ctx.fillStyle = bg;
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.55)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, rh, 8);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(rx + 2, ry + 2, rw - 4, rh - 4, 6);
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(rx + 3, ry + 3, rw - 6, rh - 6, 6);
    ctx.clip();

    // Subtle scan grid.
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.09)';
    ctx.lineWidth = 1;
    for (let gx = rx + 18; gx < rx + rw; gx += 22) {
      ctx.beginPath(); ctx.moveTo(gx, ry); ctx.lineTo(gx, ry + rh); ctx.stroke();
    }
    for (let gy = ry + 16; gy < ry + rh; gy += 16) {
      ctx.beginPath(); ctx.moveTo(rx, gy); ctx.lineTo(rx + rw, gy); ctx.stroke();
    }

    // Rotating sweep beam anchored at the player.
    const p = game.player;
    const cx = rx + (p ? p.x * sx : rw * 0.5);
    const cy = ry + (p ? p.y * sy : rh * 0.5);
    const sweep = (game.elapsed || 0) * 1.7;
    const beam = ctx.createConicGradient ? ctx.createConicGradient(sweep, cx, cy) : null;
    if (beam) {
      beam.addColorStop(0, 'rgba(94, 234, 212, 0.22)');
      beam.addColorStop(0.14, 'rgba(94, 234, 212, 0.0)');
      beam.addColorStop(1, 'rgba(94, 234, 212, 0)');
      ctx.fillStyle = beam;
      ctx.fillRect(rx, ry, rw, rh);
    }

    // Terrain silhouette.
    ctx.fillStyle = 'rgba(125, 211, 252, 0.34)';
    for (let ty = 0; ty < map.height; ty += 2) {
      for (let tx = 0; tx < map.width; tx += 2) {
        if (map.tiles[ty * map.width + tx]) {
          ctx.fillRect(rx + tx * map.tileSize * sx, ry + ty * map.tileSize * sy, 2.6, 1.8);
        }
      }
    }

    // Loot blips.
    ctx.fillStyle = '#ffd147';
    for (const pk of game.pickups) {
      if (!pk.active) continue;
      ctx.fillRect(rx + pk.x * sx - 1, ry + pk.y * sy - 1, 2.2, 2.2);
    }

    // Hostiles with a faint threat halo; player with an expanding ping.
    for (const s of game.soldiers) {
      if (!s.alive) continue;
      const px = rx + s.x * sx;
      const py = ry + s.y * sy;
      if (s.isPlayer) {
        const ping = ((game.elapsed * 0.9) % 1);
        ctx.strokeStyle = `rgba(74, 222, 128, ${0.5 * (1 - ping)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(px, py, 3.5 + ping * 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
        ctx.beginPath();
        ctx.arc(px, py, 5.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(px, py, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Edge scanline shimmer.
    const scanY = ry + ((game.elapsed || 0) * 26) % rh;
    const scan = ctx.createLinearGradient(0, scanY - 6, 0, scanY + 6);
    scan.addColorStop(0, 'rgba(94, 234, 212, 0)');
    scan.addColorStop(0.5, 'rgba(94, 234, 212, 0.16)');
    scan.addColorStop(1, 'rgba(94, 234, 212, 0)');
    ctx.fillStyle = scan;
    ctx.fillRect(rx, scanY - 6, rw, 12);
    ctx.restore();
    ctx.restore();
  }

  drawObjectives(ctx, game, camZoom = 1) {
    const teamColor = (team) => (team === 'blue' ? '#3b82f6' : '#ef4444');
    const labelScale = 1 / Math.max(0.4, camZoom);
    for (const zone of game.objectives || []) {
      const owner = zone.owner;
      const color = owner ? teamColor(owner) : (zone.contested ? '#fbbf24' : '#94a3b8');
      const pulse = 0.5 + 0.5 * Math.sin((game.elapsed || 0) * 2.2 + zone.id);
      ctx.save();
      ctx.globalAlpha = 0.2 + pulse * 0.07;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(zone.x, zone.y + 18, zone.radius, zone.radius * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 7]);
      ctx.lineDashOffset = -(game.elapsed || 0) * 18;
      ctx.beginPath();
      ctx.ellipse(zone.x, zone.y + 18, zone.radius, zone.radius * 0.36, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (zone.progress > 0 && zone.progress < 1) {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.ellipse(zone.x, zone.y + 18, zone.radius * zone.progress, zone.radius * 0.36 * zone.progress, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = color;
      ctx.font = `900 ${16 * labelScale}px Impact, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#0b1018';
      ctx.lineWidth = 4 * labelScale;
      ctx.strokeText(zone.name, zone.x, zone.y - 26 * labelScale);
      ctx.fillText(zone.name, zone.x, zone.y - 26 * labelScale);
      ctx.restore();
    }

    for (const flag of game.flags || []) {
      const color = teamColor(flag.team);
      let fx = flag.x;
      let fy = flag.y;
      if (flag.carrier != null) {
        const carrier = game.soldiers.find((s) => s.id === flag.carrier);
        if (carrier) {
          fx = carrier.x;
          fy = carrier.y - 38;
        }
      }
      ctx.save();
      ctx.translate(fx, fy);
      ctx.strokeStyle = '#0b1018';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -48);
      ctx.stroke();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -48);
      ctx.stroke();
      const wave = Math.sin((game.elapsed || 0) * 5) * 3;
      ctx.fillStyle = color;
      ctx.strokeStyle = '#0b1018';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(2, -46);
      ctx.lineTo(34 + wave, -38);
      ctx.lineTo(2, -28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = `900 ${11 * labelScale}px Impact, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#0b1018';
      ctx.lineWidth = 3 * labelScale;
      const label = flag.carrier != null ? 'TAKEN' : flag.dropped ? 'DROPPED' : 'BASE';
      ctx.strokeText(`${flag.team.toUpperCase()} ${label}`, 18, -58 * labelScale);
      ctx.fillText(`${flag.team.toUpperCase()} ${label}`, 18, -58 * labelScale);
      ctx.restore();
    }
  }

  drawPickup(ctx, pk, elapsed, isNear = false, zoom = 1) {
    const u = 1 / Math.max(0.05, zoom);
    const bob = Math.sin(elapsed * 4.2 + pk.x * 0.02) * 4;
    const x = pk.x;
    const y = pk.y + bob;
    const isHealth = pk.itemId === 'healthpack';
    const isBoost = pk.itemId === 'boosttank';
    const ringColor = isNear ? '#fde047' : isHealth ? '#4ade80' : isBoost ? '#38bdf8' : '#facc15';

    ctx.save();
    if (isNear) {
      const pulse = 25 + Math.sin(elapsed * 10) * 3;
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(x, y, pulse, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = ringColor + '30';
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 18, 0, Math.PI * 2);
    ctx.stroke();

    if (isNear && !isHealth && !isBoost) {
      const wLabel = WEAPONS[pk.itemId]?.name || pk.itemId;
      ctx.font = `900 ${10 * u}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0e1116';
      ctx.fillRect(x - 36 * u, y - 38 * u, 72 * u, 15 * u);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.4 * u;
      ctx.strokeRect(x - 36 * u, y - 38 * u, 72 * u, 15 * u);
      ctx.fillStyle = '#fde047';
      ctx.fillText(`GET ${wLabel}`, x, y - 27.5 * u);
    }

    if (isHealth) {
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#12151b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - 12, y - 10, 24, 20, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e63946';
      ctx.fillRect(x - 3, y - 6.5, 6, 13);
      ctx.fillRect(x - 6.5, y - 3, 13, 6);
    } else if (isBoost) {
      ctx.fillStyle = '#0ea5e9';
      ctx.strokeStyle = '#12151b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - 9, y - 11, 8, 22, 3);
      ctx.roundRect(x + 1, y - 11, 8, 22, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(x - 6, y - 7, 2, 10);
      ctx.fillRect(x + 4, y - 7, 2, 10);
    } else if (WEAPONS[pk.itemId]?.category === 'nade') {
      drawDetailedGrenade(ctx, pk.itemId, x, y, 0, 0, elapsed, 1.15);
    } else {
      drawDetailedWeapon(ctx, pk.itemId, { ox: x - 14, oy: y, scale: 0.78, spinPhase: elapsed });
    }

    ctx.font = `800 ${10 * u}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#0d1016';
    ctx.lineWidth = 3.2 * u;
    const label = isHealth ? 'MEDKIT' : isBoost ? 'BOOST' : (WEAPONS[pk.itemId]?.name || pk.itemId);
    ctx.strokeText(label, x, y - 24 * u);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, x, y - 24 * u);
    ctx.restore();
  }

  drawProjectile(ctx, p) {
    ctx.save();
    if (p.kind === 'saw') {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.spin || 0);
      ctx.fillStyle = '#e2e9f2';
      ctx.strokeStyle = '#15181e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const r = i % 2 === 0 ? 12 : 7.5;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 'rocket') {
      const ang = Math.atan2(p.vy, p.vx);
      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#12151b';
      ctx.lineWidth = 1.6;
      ctx.fillRect(-10, -3.5, 20, 7);
      ctx.strokeRect(-10, -3.5, 20, 7);
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(-11, 0, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'flame') {
      const a = Math.max(0.15, p.life / p.maxLife);
      ctx.globalAlpha = a * 0.88;
      ctx.fillStyle = a > 0.55 ? '#ffea61' : a > 0.25 ? '#ff7b1c' : '#d4331a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7 + (1 - a) * 14, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'emp') {
      ctx.strokeStyle = '#48e8ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#c9faff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'beam') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = p.color || '#48f0ff';
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = (p.width || 3) * 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.prevX, p.prevY);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineWidth = p.width || 3;
      ctx.strokeStyle = '#eafcff';
      ctx.beginPath();
      ctx.moveTo(p.prevX, p.prevY);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    } else {
      // Tracer round: additive bloom halo + hot white core with a tapered tail.
      const ang = Math.atan2(p.y - p.prevY, p.x - p.prevX) || 0;
      const bx = p.x - Math.cos(ang) * 22;
      const by = p.y - Math.sin(ang) * 22;
      ctx.globalCompositeOperation = 'lighter';
      const trail = ctx.createLinearGradient(bx, by, p.x, p.y);
      const glowCol = (p.color || '#ffe169');
      trail.addColorStop(0, 'rgba(255, 220, 130, 0)');
      trail.addColorStop(0.55, 'rgba(255, 214, 120, 0.30)');
      trail.addColorStop(1, 'rgba(255, 248, 214, 0.72)');
      ctx.strokeStyle = glowCol;
      ctx.globalAlpha = 0.30;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = trail;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 240, 0.95)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawCrosshair(ctx, mx, my, hitKind) {
    const kind = typeof hitKind === 'string' ? hitKind : (hitKind ? 'hit' : '');
    const color = kind === 'kill' ? '#ff2d2d' : kind === 'headshot' ? '#ffd54a' : '#ff6a5a';
    ctx.save();
    ctx.translate(mx, my);
    ctx.strokeStyle = kind ? color : '#ffffff';
    ctx.lineWidth = kind === 'kill' ? 2.8 : 2;
    const g = kind === 'kill' ? 7 : 5;
    const l = kind === 'kill' ? 16 : 13;
    ctx.beginPath();
    ctx.moveTo(-l, 0); ctx.lineTo(-g, 0);
    ctx.moveTo(g, 0); ctx.lineTo(l, 0);
    ctx.moveTo(0, -l); ctx.lineTo(0, -g);
    ctx.moveTo(0, g); ctx.lineTo(0, l);
    ctx.stroke();
    if (kind) {
      ctx.lineWidth = kind === 'kill' ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(-8, -8); ctx.lineTo(-3, -3);
      ctx.moveTo(8, -8); ctx.lineTo(3, -3);
      ctx.moveTo(-8, 8); ctx.lineTo(-3, 3);
      ctx.moveTo(8, 8); ctx.lineTo(3, 3);
      ctx.stroke();
      if (kind === 'headshot') {
        ctx.strokeStyle = '#fff3c4';
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.stroke();
      } else if (kind === 'kill') {
        ctx.strokeStyle = 'rgba(255, 70, 70, 0.8)';
        ctx.beginPath();
        ctx.arc(0, 0, 13, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Directional damage arcs: tells the player which side the shot came from.
  drawDamageDirections(ctx, game, w, h) {
    const dirs = game.damageDirs || [];
    if (!dirs.length) return;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const radius = Math.min(w, h) * 0.31;
    ctx.save();
    ctx.lineCap = 'round';
    for (const d of dirs) {
      const t = Math.max(0, Math.min(1, d.life / (d.maxLife || 1.15)));
      const alpha = 0.15 + t * 0.62;
      const spread = 0.3;
      ctx.strokeStyle = d.headshot ? `rgba(255, 196, 60, ${alpha})` : `rgba(255, 62, 62, ${alpha})`;
      ctx.lineWidth = 4 + t * 4;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, d.angle - spread, d.angle + spread);
      ctx.stroke();
      // Small outward chevron so the arc reads as an incoming direction.
      const ax = cx + Math.cos(d.angle) * (radius + 9);
      const ay = cy + Math.sin(d.angle) * (radius + 9);
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(d.angle);
      ctx.fillStyle = d.headshot ? `rgba(255, 214, 100, ${alpha})` : `rgba(255, 80, 80, ${alpha})`;
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(-3, -6);
      ctx.lineTo(-3, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  drawTouchSticks(ctx, touch, w, h, hudPrefs = null) {
    const restLeftX = hudPrefs?.leftStick?.x !== undefined ? hudPrefs.leftStick.x * w : 96;
    const restLeftY = hudPrefs?.leftStick?.y !== undefined ? hudPrefs.leftStick.y * h : h - 98;
    const restRightX = hudPrefs?.rightStick?.x !== undefined ? hudPrefs.rightStick.x * w : w - 96;
    const restRightY = hudPrefs?.rightStick?.y !== undefined ? hudPrefs.rightStick.y * h : h - 98;
    const padAlpha = hudPrefs?.opacity ?? 1;

    const drawPad = (st, rx, ry, isRight) => {
      const bx = st.active ? st.baseX : rx;
      const by = st.active ? st.baseY : ry;
      const cx = st.active ? st.curX : rx;
      const cy = st.active ? st.curY : ry;
      const maxR = st.maxR;

      ctx.save();
      ctx.globalAlpha = padAlpha;
      // Frosted tactical outer bezel
      ctx.fillStyle = 'rgba(12, 18, 28, 0.44)';
      ctx.strokeStyle = isRight
        ? (touch.rightFiring ? 'rgba(239, 68, 68, 0.95)' : 'rgba(251, 191, 36, 0.58)')
        : 'rgba(56, 189, 248, 0.56)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(bx, by, maxR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (isRight) {
        // Inner AIM-only threshold vs outer FIRE trigger zone (zero clipped text)
        const fireR = maxR * 0.46;
        ctx.strokeStyle = touch.rightFiring ? 'rgba(239, 68, 68, 0.85)' : 'rgba(251, 191, 36, 0.58)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(bx, by, fireR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = touch.rightFiring ? '#fca5a5' : 'rgba(253, 224, 71, 0.82)';
        ctx.font = '900 9px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(touch.rightFiring ? '🔥 FIRE' : 'AIM', bx, by - maxR + 15);
        ctx.fillStyle = 'rgba(248, 113, 113, 0.82)';
        ctx.fillText('SHOOT', bx, by + maxR - 9);

        const aimAng = touch.lastAimAngle ?? 0;
        if (st.active || touch.rightFiring) {
          ctx.strokeStyle = touch.rightFiring ? 'rgba(239, 68, 68, 0.72)' : 'rgba(253, 224, 71, 0.5)';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(aimAng) * maxR, by + Math.sin(aimAng) * maxR);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
        ctx.font = '900 9px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('▲ JET', bx, by - maxR + 15);
        ctx.fillText('▼ DUCK', bx, by + maxR - 9);
        ctx.fillText('◄', bx - maxR + 11, by + 3.5);
        ctx.fillText('►', bx + maxR - 11, by + 3.5);
      }

      const knobR = isRight ? 25 : 24;
      ctx.fillStyle = isRight
        ? (touch.rightFiring ? '#ef4444' : '#f59e0b')
        : '#0284c7';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy, knobR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.beginPath();
      ctx.arc(cx - 5, cy - 6, knobR * 0.42, 0, Math.PI * 2);
      ctx.fill();

      // Target reticle inside Aim stick knob
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      if (isRight) {
        ctx.moveTo(cx - 7, cy); ctx.lineTo(cx + 7, cy);
        ctx.moveTo(cx, cy - 7); ctx.lineTo(cx, cy + 7);
      }
      ctx.stroke();
      ctx.restore();
    };

    drawPad(touch.left, restLeftX, restLeftY, false);
    drawPad(touch.right, restRightX, restRightY, true);
  }
}
