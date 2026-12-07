import { MAPS, WEAPONS } from './data/gameData.js';
import { BUNDLES, BUNDLE_BY_ID, COSMETICS, COSMETIC_BY_ID, COSMETIC_SLOTS, DEFAULT_EQUIPPED, equippedCosmetic, getCosmetic } from './data/cosmetics.js';
import { sfx } from './audio/sfx.js';
import { voice } from './audio/voice.js';
import { drawDetailedGrenade, drawDetailedWeapon } from './engine/weaponArt.js';
import {
  AVATAR_PRESETS,
  BEARD_OPTIONS,
  drawCommandoFigure,
  EYE_OPTIONS,
  GameRenderer,
  HAIR_COLORS,
  HAIR_OPTIONS,
  HAT_OPTIONS,
  PACK_OPTIONS,
  renderMapThumbnail,
  SKIN_TONES,
  SUIT_PRESETS,
} from './engine/renderer.js';
import { GameEngine } from './engine/game.js';
import { randomRoomCode, RoomNetwork } from './net/roomNet.js';

const stageEl = document.getElementById('stage');
const canvas = document.getElementById('gameCanvas');
const renderer = new GameRenderer(canvas);
try {
  const engineTag = document.getElementById('engineTag');
  if (engineTag) engineTag.textContent = renderer.usingGPU ? 'GPU' : '2D';
} catch { /* ignore */ }

// HUD & Overlays
const hud = document.getElementById('hud');
const hpBar = document.getElementById('hpBar');
const hpVal = document.getElementById('hpVal');
const fuelBar = document.getElementById('fuelBar');
const fuelVal = document.getElementById('fuelVal');
const scoreBadge = document.getElementById('scoreBadge');
const modeBadge = document.getElementById('modeBadge');
const killFeedEl = document.getElementById('killFeed');
const killFlash = document.getElementById('killFlash');
const leaderboardEl = document.getElementById('leaderboard');
// updateHud() runs ~12x per second. Only touch these lists when their content
// actually changes, otherwise rebuilding them restarts the feed animation and
// makes the kill messages flicker nonstop.
let killFeedSignature = null;
let leaderboardSignature = null;
const streakBanner = document.getElementById('streakBanner');
const centerBanner = document.getElementById('centerBanner');
const pickupPrompt = document.getElementById('pickupPrompt');
const weaponNameEl = document.getElementById('weaponName');
const ammoValEl = document.getElementById('ammoVal');
const reloadBarWrap = document.getElementById('reloadBarWrap');
const reloadBarFill = document.getElementById('reloadBarFill');
const hudWeaponCanvas = document.getElementById('hudWeaponCanvas');
const hudNadeCanvas = document.getElementById('hudNadeCanvas');
const nadeValEl = document.getElementById('nadeVal');
const zoomValEl = document.getElementById('zoomVal');
const zoomValTouchEl = document.getElementById('zoomValTouch');
const touchActions = document.getElementById('touchActions');
const pcBottomBar = document.getElementById('pcBottomBar');
const tPickup = document.getElementById('tPickup');

const menuOverlay = document.getElementById('menuOverlay');
const helpOverlay = document.getElementById('helpOverlay');
const creditsOverlay = document.getElementById('creditsOverlay');
const pauseOverlay = document.getElementById('pauseOverlay');
const endOverlay = document.getElementById('endOverlay');

const screens = {
  home: document.getElementById('screenHome'),
  avatar: document.getElementById('screenAvatar'),
  play: document.getElementById('screenPlay'),
  arsenal: document.getElementById('screenArsenal'),
  shop: document.getElementById('screenShop'),
  multi: document.getElementById('screenMulti'),
};

const homeHeroCanvas = document.getElementById('homeHeroCanvas');
const avatarStudioCanvas = document.getElementById('avatarStudioCanvas');
const lobbyWeaponCanvas = document.getElementById('lobbyWeaponCanvas');
const starterSelect = document.getElementById('starterSelect');
const avatarNameInput = document.getElementById('avatarNameInput');
const avatarPartGrid = document.getElementById('avatarPartGrid');
const hairColorRow = document.getElementById('hairColorRow');

// ================== PERSISTED PROFILE & AVATAR STATE ==================
const STORAGE_KEY = 'doodle_arena_profile_v2';
const DEFAULT_PROFILE = {
  name: 'Commando',
  xp: 0,
  kills: 0,
  matches: 0,
  coins: 0,
  stats: {
    kills: 0,
    deaths: 0,
    wins: 0,
    matches: 0,
    bestKills: 0,
    survivalBest: 0,
    xpEarned: 0,
    shots: 0,
    hits: 0,
    headshots: 0,
    weaponKills: {},
  },
  season: { id: 's1', xp: 0, claimed: [] },
  history: [],
  missions: { date: '', list: [] },
  achievements: [],
  starter: 'uzi',
  mods: {
    unlimitedAmmo: true,
    unlimitedNitro: true,
    unlimitedBombs: false,
    godMode: false,
    rapidFire: false,
    superSpeed: false,
    wallHack: false,
    longRange: false,
    magicBullet: false,
    autoAim: false,
    zoomBoost: 1,
  },
  hudPrefs: {
    btnScale: 1,
    hudSize: 1,
    graphics: 'auto',
    opacity: 1,
    leftStickRadius: 58,
    rightStickRadius: 62,
    shakeScale: 1,
    killfeedScale: 1,
    damageNumbers: true,
    hitmarkerSound: true,
    killcam: true,
    voiceLines: true,
    voicePack: true,
    voiceName: '',
    buttons: {},
  },
  avatar: {
    skin: 'peach',
    suit: 'olive',
    hat: 'helmet',
    hair: 'short',
    hairColor: 'black',
    eyewear: 'classic',
    beard: 'stubble',
    pack: 'twin',
    portrait: 'p01',
    cosmetics: { ...DEFAULT_EQUIPPED },
  },
  cosmeticsOwned: Object.values(DEFAULT_EQUIPPED),
  // Brand-new profiles are not founders; existing saves lack this key and get
  // the one-time Founder's Banner on their next load.
  founderGifted: true,
};

// Portrait avatars come from the supplied art sheet (assets/custom/portraits).
const PORTRAITS = [
  { id: 'p01', name: 'Ranger' },   { id: 'p02', name: 'Ghost' },     { id: 'p03', name: 'Snow' },
  { id: 'p04', name: 'Night Ops' },{ id: 'p05', name: 'Desert' },    { id: 'p06', name: 'Jungle' },
  { id: 'p07', name: 'Officer' },  { id: 'p08', name: 'Crimson' },   { id: 'p09', name: 'Ninja' },
  { id: 'p10', name: 'Recon' },    { id: 'p11', name: 'Santa' },     { id: 'p12', name: 'Cyber' },
  { id: 'p13', name: 'Panda' },    { id: 'p14', name: 'Wolf' },      { id: 'p15', name: 'Red Hood' },
  { id: 'p16', name: 'Blue Hood' },{ id: 'p17', name: 'Yellow Hood' },{ id: 'p18', name: 'Skull' },
  { id: 'p19', name: 'Pumpkin' },  { id: 'p20', name: 'Clown' },     { id: 'p21', name: 'Cowboy' },
  { id: 'p22', name: 'Cyborg' },   { id: 'p23', name: 'Alien' },     { id: 'p24', name: 'Devil' },
];
const PORTRAIT_IDS = new Set(PORTRAITS.map((p) => p.id));
function portraitId(value) {
  return PORTRAIT_IDS.has(value) ? value : 'p01';
}
function portraitSrc(value) {
  return `assets/custom/portraits/${portraitId(value)}.png`;
}
function portraitForName(name) {
  if (profile && name === profile.name) return portraitId(profile.avatar?.portrait);
  let h = 0;
  const text = String(name || '');
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return PORTRAITS[Math.abs(h) % PORTRAITS.length].id;
}

function loadProfile() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return JSON.parse(JSON.stringify(DEFAULT_PROFILE));
    const parsed = JSON.parse(raw);
    const isLegacyProfile = !Object.prototype.hasOwnProperty.call(parsed, 'founderGifted');
    const mergedMods = { ...DEFAULT_PROFILE.mods, ...(parsed.mods || {}) };
    if (!parsed.v3Migrated) {
      mergedMods.unlimitedAmmo = true;
      mergedMods.unlimitedNitro = true;
      mergedMods.unlimitedBombs = false;
      mergedMods.godMode = false;
      mergedMods.rapidFire = false;
      mergedMods.superSpeed = false;
    }
    const merged = {
      ...DEFAULT_PROFILE,
      ...parsed,
      v3Migrated: true,
      mods: mergedMods,
      hudPrefs: { ...DEFAULT_PROFILE.hudPrefs, ...(parsed.hudPrefs || {}), buttons: { ...(parsed.hudPrefs?.buttons || {}) } },
      avatar: {
        ...DEFAULT_PROFILE.avatar,
        ...(parsed.avatar || {}),
        cosmetics: { ...DEFAULT_EQUIPPED, ...(parsed.avatar?.cosmetics || {}) },
      },
      cosmeticsOwned: Array.isArray(parsed.cosmeticsOwned)
        ? [...new Set([...Object.values(DEFAULT_EQUIPPED), ...parsed.cosmeticsOwned])]
        : [...Object.values(DEFAULT_EQUIPPED)],
      stats: {
        ...DEFAULT_PROFILE.stats,
        ...(parsed.stats || {}),
        weaponKills: { ...((parsed.stats && parsed.stats.weaponKills) || {}) },
      },
      season: {
        ...DEFAULT_PROFILE.season,
        ...(parsed.season || {}),
        claimed: Array.isArray(parsed.season?.claimed) ? parsed.season.claimed : [],
      },
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 12) : [],
      missions: parsed.missions && typeof parsed.missions === 'object'
        ? { date: parsed.missions.date || '', list: Array.isArray(parsed.missions.list) ? parsed.missions.list : [] }
        : { date: '', list: [] },
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      coins: Number(parsed.coins) || 0,
    };
    // Founder's Banner: a one-time free gift for anyone who already had a
    // profile before the shop expansion. Brand-new players never get it.
    if (isLegacyProfile) {
      merged.founderGifted = true;
      if (!merged.cosmeticsOwned.includes('banner_founder')) merged.cosmeticsOwned.push('banner_founder');
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(merged)); } catch { /* ignore */ }
    }
    return merged;
  } catch {
    return JSON.parse(JSON.stringify(DEFAULT_PROFILE));
  }
}

function saveProfile() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch { /* ignore storage restrictions */ }
}

// Manual cloud save: a portable, checksummed snapshot the player can paste
// into any device. No third-party account or server is required.
function saveChecksum(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function buildSaveCode() {
  const payload = { app: 'mini-military', v: 2, at: Date.now(), profile };
  const json = JSON.stringify(payload);
  const encoded = btoa(unescape(encodeURIComponent(json)));
  return `MMSAVE1.${saveChecksum(json)}.${encoded}`;
}

function parseSaveCode(code) {
  const text = String(code || '').trim();
  const match = /^MMSAVE1\.([a-z0-9]+)\.([A-Za-z0-9+/=]+)$/.exec(text);
  if (!match) throw new Error('Invalid save code format');
  const json = decodeURIComponent(escape(atob(match[2])));
  if (saveChecksum(json) !== match[1]) throw new Error('Save code checksum failed');
  const payload = JSON.parse(json);
  if (!payload || payload.app !== 'mini-military' || !payload.profile) throw new Error('Not a Mini Military save');
  return payload.profile;
}

function showSaveCode(text) {
  const box = document.getElementById('saveCodeBox');
  if (box) box.value = text;
}

async function copySaveCode() {
  const box = document.getElementById('saveCodeBox');
  if (!box || !box.value.trim()) {
    showProgressToast('⚠ Generate an export code first');
    return;
  }
  try {
    await navigator.clipboard.writeText(box.value);
    showProgressToast('📋 Save code copied');
  } catch {
    box.select();
    document.execCommand('copy');
    showProgressToast('📋 Save code copied');
  }
}

function importSaveCode() {
  const box = document.getElementById('saveCodeBox');
  if (!box || !box.value.trim()) {
    showProgressToast('⚠ Paste a save code first');
    return;
  }
  try {
    const imported = parseSaveCode(box.value);
    if (!confirm('Import this save? Your current local progress will be replaced.')) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(imported));
    showProgressToast('☁ Save imported — reloading');
    setTimeout(() => location.reload(), 700);
  } catch (err) {
    showProgressToast(`⚠ Import failed: ${err.message}`);
  }
}

function downloadSaveCode() {
  const code = document.getElementById('saveCodeBox')?.value.trim() || buildSaveCode();
  showSaveCode(code);
  const blob = new Blob([code], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `mini-military-save-${dayKey()}.txt`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 0);
  showProgressToast('⬇ Save file downloaded');
}

const RANKS = [
  { xp: 0,    title: 'PRIVATE',      badge: '▲' },
  { xp: 150,  title: 'CORPORAL',     badge: '▲▲' },
  { xp: 380,  title: 'SERGEANT',     badge: '▲▲▲' },
  { xp: 700,  title: 'LIEUTENANT',   badge: '◆' },
  { xp: 1150, title: 'CAPTAIN',      badge: '◆◆' },
  { xp: 1750, title: 'MAJOR',        badge: '★' },
  { xp: 2600, title: 'COLONEL',      badge: '★★' },
  { xp: 3800, title: 'GENERAL',      badge: '★★★' },
];

const SEASON = {
  id: 's1',
  name: 'OPERATION IRON DAWN',
  xpPerTier: 300,
  tiers: [
    { reward: { coins: 150 }, label: '150 Coins' },
    { reward: { coins: 200 }, label: '200 Coins' },
    { reward: { cosmetic: 'name_gold' }, label: 'Golden Callsign' },
    { reward: { coins: 250 }, label: '250 Coins' },
    { reward: { cosmetic: 'trail_electric' }, label: 'Electric Blue Trail' },
    { reward: { coins: 300 }, label: '300 Coins' },
    { reward: { cosmetic: 'weapon_neon' }, label: 'Neon Circuit Skin' },
    { reward: { coins: 350 }, label: '350 Coins' },
    { reward: { cosmetic: 'banner_sunset' }, label: 'Sunset Raid Banner' },
    { reward: { coins: 500, cosmetic: 'outfit_shadow' }, label: 'Shadow Ops + 500 Coins' },
  ],
};

const profile = loadProfile();
if (profile.starter && [...starterSelect.options].some((o) => o.value === profile.starter)) {
  starterSelect.value = profile.starter;
}
avatarNameInput.value = profile.name || 'Commando';

// ================== DAILY MISSIONS, REWARDS & ACHIEVEMENTS ==================
const MISSION_POOL = [
  { id: 'kills',    goals: [8, 12, 20],  coins: 150, xp: 60, text: (g) => `Eliminate ${g} enemies` },
  { id: 'matches',  goals: [2, 3, 4],    coins: 80,  xp: 40, text: (g) => `Play ${g} matches` },
  { id: 'wins',     goals: [1, 2],       coins: 220, xp: 90, text: (g) => `Win ${g} match${g > 1 ? 'es' : ''}` },
  { id: 'xp',       goals: [200, 350, 500], coins: 120, xp: 50, text: (g) => `Earn ${g} XP` },
  { id: 'wave',     goals: [5, 8, 12],   coins: 160, xp: 70, text: (g) => `Reach Survival wave ${g}` },
  { id: 'bestKill', goals: [6, 10, 15],  coins: 180, xp: 75, text: (g) => `Get ${g} kills in one match` },
];

const ACHIEVEMENTS = [
  { id: 'first_blood', name: 'First Blood',   desc: 'Get your first kill',        icon: 'skull',       check: () => (profile.stats.kills || 0) >= 1 },
  { id: 'centurion',   name: 'Centurion',     desc: 'Reach 100 total kills',      icon: 'crossbones',  check: () => (profile.stats.kills || 0) >= 100 },
  { id: 'veteran',     name: 'Veteran',       desc: 'Play 25 matches',            icon: 'star',        check: () => (profile.stats.matches || 0) >= 25 },
  { id: 'champion',    name: 'Champion',      desc: 'Win 10 matches',             icon: 'trophy',      check: () => (profile.stats.wins || 0) >= 10 },
  { id: 'survivor',    name: 'Survivor',      desc: 'Reach Survival wave 10',     icon: 'shield',      check: () => (profile.stats.survivalBest || 0) >= 10 },
  { id: 'collector',   name: 'Collector',     desc: 'Earn 1000 coins',            icon: 'star_sq',     check: () => (profile.coins || 0) >= 1000 },
  { id: 'unstoppable', name: 'Unstoppable',   desc: 'Get 15 kills in one match',  icon: 'rocket',      check: () => (profile.stats.bestKills || 0) >= 15 },
];

function dayKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function dateSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

// Three deterministic daily deals rotate at local midnight. Prices are
// calculated from the item base price so owned items never change value.
const DAILY_DISCOUNTS = [20, 30, 40];
function getDailyDeals(date = dayKey()) {
  const pool = COSMETICS.filter((i) => i.price > 0 && !i.founderOnly && !i.unlock);
  const seed = dateSeed(`shop:${date}`);
  const picked = [];
  for (let step = 0; picked.length < 3 && step < pool.length * 2; step++) {
    const idx = (seed + step * 7) % pool.length;
    const item = pool[idx];
    if (!item || picked.some((d) => d.item.id === item.id)) continue;
    const pct = DAILY_DISCOUNTS[(seed + step) % DAILY_DISCOUNTS.length];
    picked.push({
      item,
      discount: pct,
      price: Math.max(1, Math.round(item.price * (100 - pct) / 100)),
    });
  }
  return picked;
}

function dailyDealFor(id) {
  return getDailyDeals().find((d) => d.item.id === id) || null;
}

function dailyResetText() {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  const ms = Math.max(0, end.getTime() - now.getTime());
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function seasonTierState() {
  const season = profile.season || (profile.season = { id: SEASON.id, xp: 0, claimed: [] });
  if (!Array.isArray(season.claimed)) season.claimed = [];
  return season;
}

function seasonTierIndexForXp(xp) {
  return Math.min(SEASON.tiers.length, Math.floor(Math.max(0, xp) / SEASON.xpPerTier));
}

function addSeasonXp(amount) {
  const season = seasonTierState();
  const before = seasonTierIndexForXp(season.xp);
  season.xp = Math.max(0, (season.xp || 0) + Math.max(0, Math.round(amount)));
  const after = seasonTierIndexForXp(season.xp);
  if (after > before) {
    showProgressToast(`🎖 SEASON TIER ${after} REACHED — open Progress to claim`);
  }
  return after;
}

function unlockSeasonReward(tierIndex) {
  const tier = SEASON.tiers[tierIndex];
  if (!tier) return null;
  const reward = tier.reward || {};
  if (reward.coins) profile.coins = (profile.coins || 0) + reward.coins;
  let cosmetic = null;
  if (reward.cosmetic && !isCosmeticOwned(reward.cosmetic)) {
    ownedCosmetics().push(reward.cosmetic);
    cosmetic = getCosmetic(reward.cosmetic);
    if (cosmetic) {
      profile.avatar.cosmetics = { ...profile.avatar.cosmetics, [cosmetic.slot]: cosmetic.id };
    }
  }
  return { tier, cosmetic };
}

function claimSeasonTier(index) {
  const season = seasonTierState();
  const unlockedTiers = seasonTierIndexForXp(season.xp);
  if (index >= unlockedTiers || season.claimed.includes(index)) return;
  const result = unlockSeasonReward(index);
  if (!result) return;
  season.claimed.push(index);
  saveProfile();
  syncHomeRankCard();
  renderProgress();
  sfx.playUiClick();
  const name = result.cosmetic ? result.cosmetic.name : `${result.tier.reward.coins || 0} coins`;
  showProgressToast(`🎖 Season reward claimed: ${name}`);
  roomNet.updateProfile({ name: profile.name, avatar: { ...profile.avatar } });
}

function makeDailyMissions(date) {
  const seed = dateSeed(date);
  const picked = [];
  const used = new Set();
  for (let i = 0; picked.length < 3 && i < 24; i++) {
    const def = MISSION_POOL[(seed + i * 5) % MISSION_POOL.length];
    if (used.has(def.id)) continue;
    used.add(def.id);
    const goal = def.goals[(seed + i * 3) % def.goals.length];
    picked.push({
      id: `${def.id}_${goal}`,
      type: def.id,
      goal,
      text: def.text(goal),
      coins: def.coins,
      xp: def.xp,
      progress: 0,
      claimed: false,
    });
  }
  return picked;
}

function ensureDailyMissions() {
  const today = dayKey();
  if (!profile.missions || profile.missions.date !== today || !profile.missions.list.length) {
    profile.missions = { date: today, list: makeDailyMissions(today) };
    saveProfile();
  }
  return profile.missions.list;
}

function addMatchToMissions({ kills, win, wave, xp, bestKills }) {
  const list = ensureDailyMissions();
  const completed = [];
  for (const m of list) {
    if (m.claimed) continue;
    const before = m.progress;
    if (m.type === 'kills') m.progress += kills;
    else if (m.type === 'matches') m.progress += 1;
    else if (m.type === 'wins') m.progress += win ? 1 : 0;
    else if (m.type === 'xp') m.progress += xp;
    else if (m.type === 'wave') m.progress = Math.max(m.progress, wave);
    else if (m.type === 'bestKill') m.progress = Math.max(m.progress, bestKills);
    m.progress = Math.min(m.goal, m.progress);
    if (before < m.goal && m.progress >= m.goal) completed.push(m.text);
  }
  return completed;
}

function checkAchievements() {
  const unlocked = [];
  for (const a of ACHIEVEMENTS) {
    if (profile.achievements.includes(a.id)) continue;
    let ok = false;
    try { ok = a.check(); } catch { ok = false; }
    if (ok) {
      profile.achievements.push(a.id);
      unlocked.push(a.name);
    }
  }
  return unlocked;
}

let progressToastTimer = null;
function showProgressToast(text) {
  let el = document.getElementById('progressToast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'progressToast';
    el.className = 'progress-toast';
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(progressToastTimer);
  progressToastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

function renderProgress() {
  const overlay = document.getElementById('progressOverlay');
  if (!overlay) return;
  const list = ensureDailyMissions();
  const coinEl = document.getElementById('coinVal');
  if (coinEl) coinEl.textContent = profile.coins || 0;

  const resetEl = document.getElementById('missionResetLabel');
  if (resetEl) resetEl.textContent = `Resets daily • ${profile.missions.date}`;

  const missionList = document.getElementById('missionList');
  if (missionList) {
    missionList.innerHTML = list.map((m) => {
      const pct = Math.round((m.progress / m.goal) * 100);
      const done = m.progress >= m.goal;
      const btn = m.claimed
        ? '<button class="mission-claim claimed" disabled>CLAIMED</button>'
        : `<button class="mission-claim" data-claim="${escapeHtml(m.id)}" ${done ? '' : 'disabled'}>${done ? 'CLAIM' : 'LOCKED'}</button>`;
      return `<div class="mission-item ${done ? 'done' : ''} ${m.claimed ? 'claimed' : ''}">
        <div class="mission-top"><span class="mission-name">${escapeHtml(m.text)}</span><span class="mission-reward">+${m.coins} 🪙 +${m.xp} XP</span></div>
        <div class="mission-bar-wrap"><div class="mission-bar" style="width:${pct}%"></div></div>
        <div class="mission-bottom"><span class="mission-progress">${Math.min(m.progress, m.goal)} / ${m.goal}</span>${btn}</div>
      </div>`;
    }).join('');
  }

  const achList = document.getElementById('achievementList');
  const achCount = document.getElementById('achCountLabel');
  if (achCount) achCount.textContent = `${profile.achievements.length} / ${ACHIEVEMENTS.length} unlocked`;
  if (achList) {
    achList.innerHTML = ACHIEVEMENTS.map((a) => {
      const has = profile.achievements.includes(a.id);
      return `<div class="ach-item ${has ? 'unlocked' : ''}">
        <img src="assets/custom/icons/${a.icon}.png" alt="" />
        <span class="ach-txt"><span class="ach-name">${escapeHtml(a.name)}</span><span class="ach-desc">${escapeHtml(a.desc)}</span></span>
        <span class="ach-lock">${has ? 'UNLOCKED' : 'LOCKED'}</span>
      </div>`;
    }).join('');
  }

  const statsGrid = document.getElementById('statsGrid');
  if (statsGrid) {
    const s = profile.stats || {};
    const kd = s.deaths ? (s.kills / s.deaths).toFixed(2) : (s.kills ? s.kills.toFixed(2) : '0.00');
    const winRate = s.matches ? Math.round((s.wins / s.matches) * 100) : 0;
    const accuracy = s.shots ? Math.min(100, Math.round((s.hits / s.shots) * 100)) : 0;
    const headshotPct = s.kills ? Math.min(100, Math.round(((s.headshots || 0) / s.kills) * 100)) : 0;
    const weaponKills = s.weaponKills || {};
    const favWeaponId = Object.keys(weaponKills).sort((a, b) => weaponKills[b] - weaponKills[a])[0];
    const favWeapon = favWeaponId ? (WEAPONS[favWeaponId]?.name || favWeaponId) : '—';
    const season = seasonTierState();
    const boxes = [
      ['MATCHES', s.matches || 0],
      ['WINS', s.wins || 0],
      ['WIN RATE', `${winRate}%`],
      ['KILLS', s.kills || 0],
      ['DEATHS', s.deaths || 0],
      ['K/D', kd],
      ['ACCURACY', `${accuracy}%`],
      ['HEADSHOT %', `${headshotPct}%`],
      ['FAV WEAPON', favWeapon],
      ['BEST KILLS', s.bestKills || 0],
      ['SURVIVAL', `W${s.survivalBest || 0}`],
      ['SEASON XP', season.xp || 0],
    ];
    statsGrid.innerHTML = boxes.map(([label, value]) => `<div class="stat-box"><b>${escapeHtml(String(value))}</b><span>${label}</span></div>`).join('');
  }

  const careerRank = document.getElementById('careerRankBadge');
  if (careerRank) {
    const rank = RANKS[currentRankIndex()];
    const xp = profile.xp || 0;
    const next = RANKS[currentRankIndex() + 1];
    careerRank.innerHTML = `<span class="cr-badge">${escapeHtml(rank.badge)}</span><span class="cr-txt"><b>${escapeHtml(rank.title)}</b><small>${xp} XP${next ? ` • ${next.xp - xp} to ${next.title}` : ' • MAX RANK'}</small></span>`;
  }

  const seasonWrap = document.getElementById('seasonTrack');
  if (seasonWrap) {
    const season = seasonTierState();
    const unlockedTiers = seasonTierIndexForXp(season.xp);
    const nextXp = Math.min(SEASON.tiers.length, unlockedTiers + 1) * SEASON.xpPerTier;
    const pct = Math.min(100, Math.round(((season.xp % SEASON.xpPerTier) / SEASON.xpPerTier) * 100));
    const fill = document.getElementById('seasonFill');
    if (fill) fill.style.width = `${unlockedTiers >= SEASON.tiers.length ? 100 : pct}%`;
    const label = document.getElementById('seasonXpLabel');
    if (label) label.textContent = unlockedTiers >= SEASON.tiers.length ? `${season.xp} XP • TRACK COMPLETE` : `${season.xp} / ${nextXp} XP • TIER ${unlockedTiers}/${SEASON.tiers.length}`;
    seasonWrap.innerHTML = SEASON.tiers.map((tier, idx) => {
      const claimed = season.claimed.includes(idx);
      const unlocked = idx < unlockedTiers;
      const ready = unlocked && !claimed;
      const rewardCos = tier.reward.cosmetic ? getCosmetic(tier.reward.cosmetic) : null;
      return `<div class="season-tier ${unlocked ? 'unlocked' : ''} ${claimed ? 'claimed' : ''}">
        <span class="st-num">${idx + 1}</span>
        <span class="st-reward">${rewardCos ? escapeHtml(rewardCos.name) : `🪙 ${tier.reward.coins || 0}`}</span>
        <button type="button" class="mission-claim season-claim" data-season="${idx}" ${ready ? '' : 'disabled'}>${claimed ? 'CLAIMED' : unlocked ? 'CLAIM' : `${(idx + 1) * SEASON.xpPerTier} XP`}</button>
      </div>`;
    }).join('');
  }

  const historyList = document.getElementById('historyList');
  if (historyList) {
    if (!profile.history.length) {
      historyList.innerHTML = '<div class="history-row"><span class="history-meta">No matches yet — play one to start your record.</span></div>';
    } else {
      historyList.innerHTML = profile.history.map((h) => {
        const result = h.win ? 'WIN' : (h.mode === 'survival' ? `WAVE ${h.wave || 0}` : 'LOSS');
        const modeLabel = MODE_LABELS[h.mode] || (h.mode === 'survival' ? 'Survival' : (h.map || 'Arena'));
        return `<div class="history-row ${h.win ? 'win' : 'loss'}">
          <span class="history-who">${escapeHtml(modeLabel)}</span>
          <span class="history-meta">${escapeHtml(h.date || '')}${h.accuracy != null ? ` • ${h.accuracy}% ACC` : ''}</span>
          <span class="history-score">${h.kills}K/${h.deaths}D • ${result}</span>
        </div>`;
      }).join('');
    }
  }
}

function claimMission(id) {
  ensureDailyMissions();
  const m = profile.missions.list.find((x) => x.id === id);
  if (!m || m.claimed || m.progress < m.goal) return;
  m.claimed = true;
  profile.coins = (profile.coins || 0) + m.coins;
  profile.xp = (profile.xp || 0) + m.xp;
  profile.stats.xpEarned = (profile.stats.xpEarned || 0) + m.xp;
  saveProfile();
  syncHomeRankCard();
  renderProgress();
  showProgressToast(`✔ ${m.text} — +${m.coins} coins, +${m.xp} XP`);
}



function syncHomeRankCard() {
  const xp = profile.xp || 0;
  let rIdx = 0;
  for (let i = 0; i < RANKS.length; i++) {
    if (xp >= RANKS[i].xp) rIdx = i;
  }
  const cur = RANKS[rIdx];
  const next = RANKS[rIdx + 1];
  const pct = next ? Math.min(100, Math.round(((xp - cur.xp) / (next.xp - cur.xp)) * 100)) : 100;

  const portraitEl = document.getElementById('homePortrait');
  if (portraitEl) portraitEl.src = portraitSrc(profile.avatar?.portrait);
  document.getElementById('homePlayerName').textContent = profile.name || 'Commando';
  document.getElementById('homeRankTitle').textContent = cur.title;
  document.getElementById('rankChevron').textContent = cur.badge;
  document.getElementById('homeStatsText').textContent = `${profile.kills || 0} Kills • ${xp} XP`;
  document.getElementById('homeExpFill').style.width = `${pct}%`;
  const levelEl = document.getElementById('homeLevelChip');
  if (levelEl) levelEl.textContent = `LV ${rIdx + 1}`;
  const coinEl = document.getElementById('homeCoinChip');
  if (coinEl) coinEl.textContent = `🪙 ${profile.coins || 0}`;

  // Daily-op strip and claim notification dot.
  const ops = [
    'GUN GAME • 13 WEAPONS',
    'TEAM 4v4 • BLUE vs RED',
    'DOMINATION • HOLD 3 ZONES',
    'CTF • STEAL THE ENEMY FLAG',
    'FREE-FOR-ALL • 20 KILLS',
    'SURVIVAL • ENDLESS WAVES',
  ];
  const opEl = document.getElementById('homeEventText');
  if (opEl) opEl.textContent = ops[new Date().getDate() % ops.length];
  const missions = ensureDailyMissions();
  const claimable = missions.some((m) => !m.claimed && m.progress >= m.goal);
  document.getElementById('progressDot')?.classList.toggle('hidden', !claimable);
  const missionChip = document.getElementById('homeMissionChip');
  if (missionChip) missionChip.textContent = claimable ? 'CLAIM READY' : 'DAILY READY';

  const wId = starterSelect.value;
  document.getElementById('heroWpnLabel').textContent = WEAPONS[wId]?.name || wId;
  applyEquippedCosmetics();
}

// ================== COSMETICS SHOP ==================
let activeShopTab = 'all';
let shopDealDay = dayKey();
const shopGrid = document.getElementById('shopGrid');
const SHOP_TAB_LABELS = {
  all: 'FEATURED',
  outfit: 'OUTFITS',
  trail: 'TRAILS',
  weapon: 'WEAPON SKINS',
  nameColor: 'CALLSIGNS',
  banner: 'BANNERS',
  killEffect: 'KILL EFFECTS',
  special: 'SPECIAL',
};

function ownedCosmetics() {
  if (!Array.isArray(profile.cosmeticsOwned)) {
    profile.cosmeticsOwned = [...Object.values(DEFAULT_EQUIPPED)];
  }
  return profile.cosmeticsOwned;
}

function isCosmeticOwned(id) {
  return ownedCosmetics().includes(id);
}

function isCosmeticEquipped(item) {
  const current = profile.avatar.cosmetics?.[item.slot] || DEFAULT_EQUIPPED[item.slot];
  return current === item.id;
}

function currentRankIndex() {
  const xp = profile.xp || 0;
  let idx = 0;
  for (let i = 0; i < RANKS.length; i++) if (xp >= RANKS[i].xp) idx = i;
  return idx;
}

function cosmeticUnlock(item) {
  if (!item) return { ok: false, label: '' };
  if (item.founderOnly) {
    return isCosmeticOwned(item.id)
      ? { ok: true, label: '' }
      : { ok: false, label: 'FOUNDER ONLY' };
  }
  const req = item.unlock;
  if (!req) return { ok: true, label: '' };
  if (req.type === 'wins') {
    const wins = profile.stats?.wins || 0;
    return { ok: wins >= req.value, label: req.label || `${req.value} WINS`, progress: `${wins}/${req.value}` };
  }
  if (req.type === 'kills') {
    const kills = Math.max(profile.stats?.kills || 0, profile.kills || 0);
    return { ok: kills >= req.value, label: req.label || `${req.value} KILLS`, progress: `${kills}/${req.value}` };
  }
  if (req.type === 'rank') {
    const need = Math.max(0, RANKS.findIndex((r) => r.title === req.value));
    return { ok: currentRankIndex() >= need, label: req.label || `${req.value} RANK`, progress: RANKS[currentRankIndex()]?.title || 'PRIVATE' };
  }
  return { ok: true, label: '' };
}

function applyEquippedCosmetics() {
  const banner = equippedCosmetic(profile.avatar, 'banner');
  const nameColor = equippedCosmetic(profile.avatar, 'nameColor');
  const card = document.getElementById('homeRankCard');
  if (card) {
    if (banner && banner.id !== 'banner_standard') {
      card.style.background = `linear-gradient(180deg, ${banner.from}, ${banner.to})`;
      card.style.borderColor = banner.accent;
    } else {
      card.style.background = '';
      card.style.borderColor = '';
    }
    card.classList.toggle('banner-animated', Boolean(banner?.animated));
  }
  const pname = document.getElementById('homePlayerName');
  if (pname) {
    pname.style.color = nameColor?.rainbow ? '#f472b6' : (nameColor?.color || '');
    pname.classList.toggle('callsign-rainbow', Boolean(nameColor?.rainbow));
  }
  const coinTag = document.getElementById('shopCoinTag');
  if (coinTag) coinTag.textContent = `🪙 ${profile.coins || 0}`;
  const wallet = document.getElementById('shopCoins');
  if (wallet) wallet.textContent = profile.coins || 0;
}

function effectPreviewMarkup(item) {
  return `<div class="cos-effect" style="--fx:${item.color};--fx2:${item.color2}"><span>${item.icon || '💥'}</span></div>`;
}

function shopPreviewMarkup(item) {
  if (item.slot === 'trail') {
    const bg = item.rainbow
      ? 'linear-gradient(180deg, #ffffff, #f472b6 20%, #fbbf24 40%, #4ade80 60%, #38bdf8 80%, rgba(0,0,0,0))'
      : `linear-gradient(180deg, ${item.core}, ${item.color} 46%, rgba(0,0,0,0))`;
    return `<div class="cos-trail${item.rainbow ? ' rainbow' : ''}" style="background:${bg}; box-shadow:0 0 16px ${item.color}88;"></div>`;
  }
  if (item.slot === 'nameColor') {
    return `<span class="cos-name${item.rainbow ? ' rainbow' : ''}" style="color:${item.color}">COMMANDO</span>`;
  }
  if (item.slot === 'banner') {
    return `<div class="cos-banner${item.animated ? ' animated' : ''}" style="background:linear-gradient(135deg, ${item.from}, ${item.to}); border-color:${item.accent}">MINI MILITARY</div>`;
  }
  if (item.slot === 'killEffect') return effectPreviewMarkup(item);
  if (item.slot === 'outfit') return `<canvas data-outfit-preview="${item.id}"></canvas>`;
  return `<canvas data-weapon-skin="${item.id}"></canvas>`;
}

function drawShopPreviews() {
  shopGrid?.querySelectorAll('canvas[data-weapon-skin]').forEach((c) => {
    const item = COSMETIC_BY_ID[c.dataset.weaponSkin];
    if (!item) return;
    drawHiDpi(c, 76, 26, (g) => {
      if (item.filter) g.filter = item.filter;
      drawDetailedWeapon(g, 'uzi', { ox: 14, oy: 13, scale: 0.95 });
      g.filter = 'none';
    });
  });

  shopGrid?.querySelectorAll('canvas[data-outfit-preview]').forEach((c) => {
    const item = COSMETIC_BY_ID[c.dataset.outfitPreview];
    if (!item) return;
    drawHiDpi(c, 64, 64, (g) => {
      g.clearRect(0, 0, 64, 64);
      g.save();
      g.translate(32, 46);
      g.scale(0.62, 0.62);
      drawCommandoFigure(g, {
        x: 0,
        y: 0,
        aimAngle: -0.18,
        grounded: true,
        elapsed: 0.7,
        avatar: { ...profile.avatar, cosmetics: { ...profile.avatar.cosmetics, outfit: item.id } },
        weaponId: null,
      });
      g.restore();
    });
  });
}

function itemActionMarkup(item, owned, equipped) {
  if (equipped) return '<button class="shop-btn equipped" type="button" disabled>EQUIPPED</button>';
  if (owned) return `<button class="shop-btn owned" type="button" data-equip="${item.id}">EQUIP</button>`;
  if (item.founderOnly) return '<button class="shop-btn locked" type="button" disabled>FOUNDER ONLY</button>';
  const unlock = cosmeticUnlock(item);
  if (!unlock.ok) {
    return `<button class="shop-btn locked" type="button" disabled title="${unlock.progress || ''}">🔒 ${unlock.label}</button>`;
  }
  const deal = dailyDealFor(item.id);
  return `<button class="shop-btn" type="button" data-buy="${item.id}">BUY • ${deal ? deal.price : item.price}</button>`;
}

function itemCardMarkup(item) {
  const owned = isCosmeticOwned(item.id);
  const equipped = isCosmeticEquipped(item);
  const unlocked = cosmeticUnlock(item).ok;
  const rarity = item.rarity || 'common';
  const deal = dailyDealFor(item.id);
  const priceLabel = item.price > 0
    ? (deal ? `<s>🪙 ${item.price}</s> <b class="deal-price">🪙 ${deal.price}</b>` : `🪙 ${item.price}`)
    : 'FREE';
  return `<div class="shop-card rarity-${rarity} ${equipped ? 'equipped' : ''} ${owned ? '' : 'locked'} ${owned || unlocked ? '' : 'requirement'} ${deal && !owned ? 'daily-deal' : ''}">
    <div class="shop-preview">${shopPreviewMarkup(item)}${deal && !owned ? `<span class="deal-badge">-${deal.discount}%</span>` : ''}</div>
    <div class="shop-name">${item.name}</div>
    <div class="shop-desc">${item.desc}</div>
    <div class="shop-meta"><span class="rarity ${rarity}">${rarity.toUpperCase()}</span><span class="shop-price">${owned ? (equipped ? 'ACTIVE' : 'OWNED') : priceLabel}</span></div>
    ${itemActionMarkup(item, owned, equipped)}
  </div>`;
}

function bundleOwnedCount(bundle) {
  return bundle.includes.filter(isCosmeticOwned).length;
}

function bundleCardMarkup(bundle) {
  const total = bundle.includes.length;
  const ownedCount = bundleOwnedCount(bundle);
  const complete = ownedCount >= total;
  const icons = bundle.includes.slice(0, 4).map((id) => {
    const it = COSMETIC_BY_ID[id];
    if (!it) return '•';
    return it.slot === 'outfit' ? '👕' : it.slot === 'trail' ? '🚀' : it.slot === 'weapon' ? '🔫' : it.slot === 'banner' ? '🎖' : it.slot === 'killEffect' ? (it.icon || '💥') : '🔤';
  }).join('');
  const action = complete
    ? '<button class="shop-btn equipped" type="button" disabled>FULL SET OWNED</button>'
    : `<button class="shop-btn bundle-buy" type="button" data-bundle="${bundle.id}">BUY BUNDLE • 🪙 ${bundle.price}</button>`;
  return `<div class="shop-card bundle-card rarity-${bundle.rarity} ${complete ? 'equipped' : ''}">
    <div class="shop-preview bundle-preview">${icons}<span class="bundle-tag">${bundle.includes.length} ITEMS</span></div>
    <div class="shop-name">${bundle.name}</div>
    <div class="shop-desc">${bundle.desc}</div>
    <div class="shop-meta"><span class="rarity ${bundle.rarity}">BUNDLE</span><span class="shop-price">${ownedCount}/${total} OWNED</span></div>
    ${action}
  </div>`;
}

function renderShop() {
  if (!shopGrid) return;
  const deals = getDailyDeals();
  const dailyStrip = document.getElementById('shopDailyStrip');
  if (dailyStrip) {
    dailyStrip.innerHTML = `<span class="sd-label">⚡ DAILY DEALS</span>
      <span class="sd-items">${deals.map((d) => `${escapeHtml(d.item.name)} <b>-${d.discount}%</b>`).join(' • ')}</span>
      <span class="sd-timer">RESETS IN <b id="shopDailyTimer">${dailyResetText()}</b></span>`;
  }
  let entries = [];
  if (activeShopTab === 'all') {
    const featured = [
      ...deals.map((d) => ({ type: 'item', data: d.item })),
      ...BUNDLES.map((b) => ({ type: 'bundle', data: b })),
      ...COSMETICS.filter((i) => i.slot === 'outfit').map((i) => ({ type: 'item', data: i })),
      ...COSMETICS.filter((i) => i.rarity === 'legendary' && i.slot !== 'outfit').map((i) => ({ type: 'item', data: i })),
    ];
    const seen = new Set();
    entries = featured.filter((e) => {
      const key = e.data.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  } else if (activeShopTab === 'special') {
    entries = [
      ...BUNDLES.map((b) => ({ type: 'bundle', data: b })),
      ...COSMETICS.filter((i) => i.founderOnly || i.unlock).map((i) => ({ type: 'item', data: i })),
    ];
  } else {
    entries = COSMETICS.filter((i) => i.slot === activeShopTab).map((i) => ({ type: 'item', data: i }));
  }

  shopGrid.innerHTML = entries.map((e) => (e.type === 'bundle' ? bundleCardMarkup(e.data) : itemCardMarkup(e.data))).join('');
  drawShopPreviews();
  applyEquippedCosmetics();
}

function equipCosmetic(id) {
  const item = getCosmetic(id);
  if (!item || !isCosmeticOwned(id)) return;
  profile.avatar.cosmetics = { ...profile.avatar.cosmetics, [item.slot]: id };
  saveProfile();
  syncHomeRankCard();
  renderShop();
  sfx.playUiClick();
  showProgressToast(`✅ ${item.name} equipped`);
  roomNet.updateProfile({ name: profile.name, avatar: { ...profile.avatar } });
}

function buyCosmetic(id) {
  const item = getCosmetic(id);
  if (!item || isCosmeticOwned(id)) return;
  const unlock = cosmeticUnlock(item);
  if (!unlock.ok) {
    showProgressToast(`🔒 Unlock: ${unlock.label}${unlock.progress ? ` (${unlock.progress})` : ''}`);
    sfx.playUiClick();
    return;
  }
  const basePrice = Number(item.price) || 0;
  const deal = dailyDealFor(item.id);
  const price = deal ? deal.price : basePrice;
  if ((profile.coins || 0) < price) {
    showProgressToast(`🪙 Need ${price - (profile.coins || 0)} more coins`);
    sfx.playUiClick();
    return;
  }
  profile.coins -= price;
  ownedCosmetics().push(id);
  profile.avatar.cosmetics = { ...profile.avatar.cosmetics, [item.slot]: id };
  saveProfile();
  syncHomeRankCard();
  renderShop();
  renderProgress();
  sfx.playUiClick();
  showProgressToast(`✅ ${item.name} unlocked & equipped`);
  roomNet.updateProfile({ name: profile.name, avatar: { ...profile.avatar } });
}

function buyBundle(id) {
  const bundle = BUNDLE_BY_ID[id];
  if (!bundle) return;
  const total = bundle.includes.length;
  if (bundleOwnedCount(bundle) >= total) return;
  if ((profile.coins || 0) < bundle.price) {
    showProgressToast(`🪙 Need ${bundle.price - (profile.coins || 0)} more coins`);
    sfx.playUiClick();
    return;
  }
  profile.coins -= bundle.price;
  for (const itemId of bundle.includes) {
    if (!isCosmeticOwned(itemId)) ownedCosmetics().push(itemId);
    const item = getCosmetic(itemId);
    if (item) profile.avatar.cosmetics = { ...profile.avatar.cosmetics, [item.slot]: itemId };
  }
  saveProfile();
  syncHomeRankCard();
  renderShop();
  renderProgress();
  sfx.playUiClick();
  showProgressToast(`🎉 ${bundle.name} unlocked — full set equipped`);
  roomNet.updateProfile({ name: profile.name, avatar: { ...profile.avatar } });
}

shopGrid?.addEventListener('click', (event) => {
  const buy = event.target.closest('[data-buy]');
  const equip = event.target.closest('[data-equip]');
  const bundle = event.target.closest('[data-bundle]');
  if (buy) buyCosmetic(buy.dataset.buy);
  else if (equip) equipCosmetic(equip.dataset.equip);
  else if (bundle) buyBundle(bundle.dataset.bundle);
});

document.getElementById('shopTabs')?.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-slot]');
  if (!btn) return;
  activeShopTab = btn.dataset.slot;
  document.querySelectorAll('#shopTabs button').forEach((b) => b.classList.toggle('active', b === btn));
  sfx.playUiClick();
  renderShop();
});

document.getElementById('btnOpenShop')?.addEventListener('click', () => showScreen('shop'));
document.getElementById('btnShopBack')?.addEventListener('click', () => showScreen('home'));

setInterval(() => {
  if (activeScreen !== 'shop') return;
  const today = dayKey();
  if (today !== shopDealDay) {
    shopDealDay = today;
    renderShop();
  }
  const timer = document.getElementById('shopDailyTimer');
  if (timer) timer.textContent = dailyResetText();
}, 1000);

syncHomeRankCard();

// ================== SCREEN ROUTER ==================
let activeScreen = 'home';
function showScreen(name) {
  sfx.ensureContext();
  sfx.playUiClick();
  activeScreen = name;
  Object.entries(screens).forEach(([k, el]) => el.classList.toggle('hidden', k !== name));
  if (name === 'home') syncHomeRankCard();
  if (name === 'play') updateDeploySummary();
  if (name === 'avatar') {
    avatarNameInput.value = profile.name || 'Commando';
    const badge = document.getElementById('studioPortrait');
    if (badge) badge.src = portraitSrc(profile.avatar?.portrait);
    renderAvatarGrid();
  }
  if (name === 'arsenal') renderArsenalGrid();
  if (name === 'shop') renderShop();
}

// ================== AVATAR & DRESS STUDIO ==================
let activeAvatarTab = 'portrait';
let studioAimAngle = -0.05;
let studioTestJet = false;

document.getElementById('btnTestJet').addEventListener('click', (e) => {
  studioTestJet = !studioTestJet;
  e.currentTarget.textContent = studioTestJet ? '🔥 Jet: ON' : '🔥 Jet Flame';
});

avatarStudioCanvas.addEventListener('mousemove', (e) => {
  const r = avatarStudioCanvas.getBoundingClientRect();
  const cx = r.left + r.width * 0.5;
  const cy = r.top + r.height * 0.55;
  studioAimAngle = Math.atan2(e.clientY - cy, e.clientX - cx);
});

avatarNameInput.addEventListener('input', () => {
  profile.name = avatarNameInput.value.slice(0, 14) || 'Commando';
  if (multiNameInput) multiNameInput.value = profile.name;
  saveProfile();
  syncHomeRankCard();
  roomNet.updateProfile({ name: profile.name, avatar: { ...profile.avatar } });
});

// Quick Presets Strip
const presetStrip = document.getElementById('presetStrip');
AVATAR_PRESETS.forEach((p) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'preset-pill';
  btn.textContent = p.name;
  btn.addEventListener('click', () => {
    profile.avatar = { ...p.avatar, portrait: profile.avatar.portrait || 'p01', cosmetics: { ...profile.avatar.cosmetics } };
    saveProfile();
    renderAvatarGrid();
  });
  presetStrip.appendChild(btn);
});

document.getElementById('avatarTabs').querySelectorAll('button').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.getElementById('avatarTabs').querySelectorAll('button').forEach((x) => x.classList.remove('active'));
    btn.classList.add('active');
    activeAvatarTab = btn.dataset.tab;
    renderAvatarGrid();
  });
});

function renderHairColorSwatches() {
  const show = activeAvatarTab === 'hair' || activeAvatarTab === 'beard';
  hairColorRow.classList.toggle('hidden', !show);
  if (!show) return;
  hairColorRow.innerHTML = '<span>HAIR COLOR:</span>';
  Object.entries(HAIR_COLORS).forEach(([id, hex]) => {
    const sw = document.createElement('button');
    sw.type = 'button';
    sw.className = 'swatch-btn' + (profile.avatar.hairColor === id ? ' active' : '');
    sw.style.background = hex;
    sw.title = id;
    sw.addEventListener('click', () => {
      profile.avatar.hairColor = id;
      saveProfile();
      renderAvatarGrid();
    });
    hairColorRow.appendChild(sw);
  });
}

function getTabItems(tab) {
  if (tab === 'portrait') return PORTRAITS;
  if (tab === 'suit') return Object.entries(SUIT_PRESETS).map(([id, s]) => ({ id, name: s.name }));
  if (tab === 'skin') return Object.entries(SKIN_TONES).map(([id, s]) => ({ id, name: s.name }));
  if (tab === 'hat') return HAT_OPTIONS;
  if (tab === 'hair') return HAIR_OPTIONS;
  if (tab === 'eyewear') return EYE_OPTIONS;
  if (tab === 'beard') return BEARD_OPTIONS;
  if (tab === 'pack') return PACK_OPTIONS;
  return [];
}

function renderAvatarGrid() {
  renderHairColorSwatches();
  avatarPartGrid.innerHTML = '';
  const items = getTabItems(activeAvatarTab);
  const currentVal = profile.avatar[activeAvatarTab];

  if (activeAvatarTab === 'portrait') {
    const badge = document.getElementById('studioPortrait');
    if (badge) badge.src = portraitSrc(profile.avatar.portrait);
    PORTRAITS.forEach((p) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'part-card portrait-card' + (profile.avatar.portrait === p.id ? ' active' : '');
      const frame = document.createElement('div');
      frame.className = 'portrait-frame';
      const img = document.createElement('img');
      img.className = 'portrait-thumb';
      img.src = portraitSrc(p.id);
      img.alt = p.name;
      img.loading = 'lazy';
      frame.append(img);
      const lbl = document.createElement('span');
      lbl.textContent = p.name;
      card.append(frame, lbl);
      card.addEventListener('click', () => {
        profile.avatar.portrait = p.id;
        saveProfile();
        syncHomeRankCard();
        roomNet.updateProfile({ name: profile.name, avatar: { ...profile.avatar } });
        renderAvatarGrid();
      });
      avatarPartGrid.appendChild(card);
    });
    return;
  }

  items.forEach((item) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'part-card' + (currentVal === item.id ? ' active' : '');

    const c = document.createElement('canvas');
    c.width = 68;
    c.height = 54;
    const g = c.getContext('2d');
    const tempAvatar = { ...profile.avatar, [activeAvatarTab]: item.id };
    // Auto-show bare hair when picking hairstyles
    if (activeAvatarTab === 'hair' && tempAvatar.hat !== 'none' && tempAvatar.hat !== 'bandana') {
      tempAvatar.hat = 'none';
    }
    g.save();
    const zoom = (activeAvatarTab === 'hat' || activeAvatarTab === 'eyewear' || activeAvatarTab === 'beard' || activeAvatarTab === 'hair') ? 1.18 : 0.92;
    const offsetY = zoom > 1 ? 48 : 34;
    g.translate(34, offsetY);
    g.scale(zoom, zoom);
    drawCommandoFigure(g, {
      x: 0,
      y: 0,
      aimAngle: -0.08,
      grounded: true,
      elapsed: 0.4,
      avatar: tempAvatar,
      weaponId: activeAvatarTab === 'suit' || activeAvatarTab === 'pack' ? 'uzi' : null,
    });
    g.restore();

    const lbl = document.createElement('span');
    lbl.textContent = item.name;
    card.append(c, lbl);
    card.addEventListener('click', () => {
      profile.avatar[activeAvatarTab] = item.id;
      if (activeAvatarTab === 'hair' && item.id !== 'none' && profile.avatar.hat !== 'none' && profile.avatar.hat !== 'bandana') {
        profile.avatar.hat = 'none';
      }
      saveProfile();
      renderAvatarGrid();
    });
    avatarPartGrid.appendChild(card);
  });
}

document.getElementById('btnAvatarRand').addEventListener('click', () => {
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  profile.avatar = {
    skin: pick(Object.keys(SKIN_TONES)),
    suit: pick(Object.keys(SUIT_PRESETS)),
    hat: pick(HAT_OPTIONS).id,
    hair: pick(HAIR_OPTIONS).id,
    hairColor: pick(Object.keys(HAIR_COLORS)),
    eyewear: pick(EYE_OPTIONS).id,
    beard: pick(BEARD_OPTIONS).id,
    pack: pick(PACK_OPTIONS).id,
    portrait: pick(PORTRAITS).id,
    cosmetics: { ...profile.avatar.cosmetics },
  };
  saveProfile();
  renderAvatarGrid();
});

document.getElementById('btnAvatarSave').addEventListener('click', () => {
  profile.name = avatarNameInput.value.trim().slice(0, 14) || 'Commando';
  saveProfile();
  showScreen('home');
});
document.getElementById('btnAvatarBack').addEventListener('click', () => {
  profile.name = avatarNameInput.value.trim().slice(0, 14) || 'Commando';
  saveProfile();
  showScreen('home');
});

// ================== ARSENAL GALLERY ==================
let arsenalCat = 'all';
const STARTER_IDS = new Set(['uzi', 'tec9', 'deagle', 'magnum', 'huntingpistol', 'machete']);
const arsenalGrid = document.getElementById('arsenalGrid');

document.getElementById('arsenalFilters').querySelectorAll('button').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.getElementById('arsenalFilters').querySelectorAll('button').forEach((x) => x.classList.remove('active'));
    btn.classList.add('active');
    arsenalCat = btn.dataset.cat;
    renderArsenalGrid();
  });
});

function renderArsenalGrid() {
  arsenalGrid.innerHTML = '';
  const cats = arsenalCat === 'all' ? null : new Set(arsenalCat.split(','));
  Object.values(WEAPONS).forEach((st) => {
    if (cats && !cats.has(st.category)) return;
    const isStarter = STARTER_IDS.has(st.id);
    const equipped = starterSelect.value === st.id;

    const card = document.createElement('div');
    card.className = 'wpn-card' + (equipped ? ' equipped' : '');

    const c = document.createElement('canvas');
    c.width = 110;
    c.height = 38;
    const g = c.getContext('2d');
    if (st.category === 'nade') {
      drawDetailedGrenade(g, st.id, 55, 20, 0, 0, 0, 1.3);
    } else {
      drawDetailedWeapon(g, st.id, { ox: 26, oy: 20, scale: 1.02 });
    }

    const title = document.createElement('div');
    title.className = 'wpn-card-title';
    title.textContent = st.name;

    const stats = document.createElement('div');
    stats.className = 'wpn-card-stats';
    const dmg = st.isMelee ? st.meleeDamage : (st.damage * (st.pellets || 1));
    const cap = st.ammoCapacity > 0 ? `${st.ammoCapacity}/${st.ammoReserve}` : (st.dualWield ? 'Dual' : 'Special');
    stats.innerHTML = `<span>DMG: ${dmg || 'AOE'}</span><span>${cap}</span>`;

    card.append(c, title, stats);

    if (isStarter) {
      const eqBtn = document.createElement('button');
      eqBtn.type = 'button';
      eqBtn.className = 'btn ' + (equipped ? 'primary small' : 'secondary small');
      eqBtn.textContent = equipped ? '✔ STARTER' : 'SET STARTER';
      eqBtn.addEventListener('click', () => {
        starterSelect.value = st.id;
        profile.starter = st.id;
        saveProfile();
        syncHomeRankCard();
        renderArsenalGrid();
      });
      card.appendChild(eqBtn);
    }

    arsenalGrid.appendChild(card);
  });
}

// ================== LIVE LOBBY CANVAS PREVIEWS (HiDPI HDR) ==================
function drawHiDpi(c, lw, lh, fn) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  if (c.width !== Math.floor(lw * dpr) || c.height !== Math.floor(lh * dpr)) {
    c.width = Math.floor(lw * dpr);
    c.height = Math.floor(lh * dpr);
  }
  const g = c.getContext('2d');
  g.save();
  g.clearRect(0, 0, c.width, c.height);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.scale(dpr, dpr);
  fn(g);
  g.restore();
}

function renderLobbyPreviews(elapsed) {
  const starterId = starterSelect.value;

  if (activeScreen === 'home') {
    drawHiDpi(homeHeroCanvas, 230, 210, (hc) => {
      // Sandbag bunker pedestal underneath feet
      hc.fillStyle = '#6f5c3e';
      hc.strokeStyle = '#111';
      hc.lineWidth = 2.4;
      for (let sx = -1; sx <= 1; sx++) {
        hc.beginPath();
        hc.roundRect(115 + sx * 36 - 20, 166, 40, 18, 7);
        hc.fill();
        hc.stroke();
      }
      hc.beginPath();
      hc.roundRect(72, 152, 42, 18, 7);
      hc.roundRect(116, 152, 42, 18, 7);
      hc.fill();
      hc.stroke();

      hc.translate(115, 118);
      hc.scale(2.1, 2.1);
      drawCommandoFigure(hc, {
        x: 0,
        y: 0,
        aimAngle: Math.sin(elapsed * 1.9) * 0.14 - 0.08,
        grounded: true,
        elapsed,
        avatar: profile.avatar,
        weaponId: starterId,
      });
    });
  } else if (activeScreen === 'avatar') {
    drawHiDpi(avatarStudioCanvas, 230, 175, (sc) => {
      sc.translate(115, studioTestJet ? 92 + Math.sin(elapsed * 5) * 4 : 104);
      sc.scale(2.05, 2.05);
      drawCommandoFigure(sc, {
        x: 0,
        y: 0,
        aimAngle: studioAimAngle,
        grounded: !studioTestJet,
        jetActive: studioTestJet,
        fuel: 100,
        maxFuel: 100,
        elapsed,
        avatar: profile.avatar,
        weaponId: starterId,
      });
    });
  } else if (activeScreen === 'play') {
    drawHiDpi(lobbyWeaponCanvas, 76, 24, (lwCtx) => {
      drawDetailedWeapon(lwCtx, starterId, { ox: 14, oy: 12, scale: 0.9, spinPhase: elapsed });
    });
  }
}

let lastHudWpnKey = '';
let lastHudNadeKey = '';
function renderHudIcons(info) {
  const wpnKey = `${info.weaponId}|${info.dualWeaponId || ''}`;
  if (wpnKey !== lastHudWpnKey) {
    lastHudWpnKey = wpnKey;
    drawHiDpi(hudWeaponCanvas, 76, 30, (ctx) => {
      if (info.dualWeaponId) {
        drawDetailedWeapon(ctx, info.dualWeaponId, { ox: 12, oy: 12, angle: -0.06, scale: 0.78 });
        drawDetailedWeapon(ctx, info.weaponId, { ox: 24, oy: 18, angle: 0.04, scale: 0.82 });
      } else {
        drawDetailedWeapon(ctx, info.weaponId, { ox: 14, oy: 16, angle: 0, scale: 0.88 });
      }
    });
  }

  const nKey = `${info.grenadeType}`;
  if (nKey !== lastHudNadeKey) {
    lastHudNadeKey = nKey;
    drawHiDpi(hudNadeCanvas, 26, 26, (nCtx) => {
      drawDetailedGrenade(nCtx, info.grenadeType, 13, 14, -0.15, 0, 0, 1.02);
    });
  }
}

// ================== STAGE ORIENTATION & ENGINE ==================
let selectedMapId = MAPS[0].id;
let selectedMode = 'deathmatch';
let selectedDiff = 'veteran';
let selectedCtrl = 'auto';
let isRotatedLandscape = false;

function syncLandscapeStage() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  isRotatedLandscape = vh > vw;
  stageEl.classList.toggle('stage-rotated', isRotatedLandscape);
  const w = isRotatedLandscape ? vh : vw;
  const h = isRotatedLandscape ? vw : vh;
  stageEl.style.width = `${w}px`;
  stageEl.style.height = `${h}px`;
  stageEl.style.left = isRotatedLandscape ? `${vw}px` : '0px';
  renderer.viewW = w;
  renderer.viewH = h;
  // CSS pixels are already density-independent (a 12px font is roughly the
  // same physical size on every phone), so the HUD must NOT be multiplied by
  // a resolution/DPI ratio. Doing that made phones show a tiny HUD and tablets
  // a huge one. Keep one fixed baseline and let the user slider adjust it.
  const autoScale = 1;
  const userScale = Math.max(0.8, Math.min(1.25, Number(profile?.hudPrefs?.hudSize) || 1));
  const hudScale = autoScale * userScale;
  document.documentElement.style.setProperty('--hud-scale', hudScale.toFixed(3));
  renderer.uiScale = hudScale;
}

function toStageCoords(clientX, clientY) {
  if (!isRotatedLandscape) return { x: clientX, y: clientY };
  return { x: clientY, y: window.innerWidth - clientX };
}

// HUD buttons live inside a zoomed layer, so their layout offsets are in
// unzoomed HUD pixels. Use this only while dragging HUD elements.
function toHudCoords(clientX, clientY) {
  const pt = toStageCoords(clientX, clientY);
  const s = renderer.uiScale || 1;
  return { x: pt.x / s, y: pt.y / s };
}

async function enterLandscapeFullscreen() {
  if (typeof location !== 'undefined' && location.hostname === 'doodlearena.local') {
    syncLandscapeStage();
    return;
  }
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
    }
  } catch { /* ignore */ }
  try {
    if (screen.orientation && screen.orientation.lock) {
      await screen.orientation.lock('landscape');
    }
  } catch { /* ignore */ }
  syncLandscapeStage();
}

const handleStageResize = () => {
  syncLandscapeStage();
  if (typeof game !== 'undefined') applyHudPrefs();
};
window.addEventListener('resize', handleStageResize);
window.addEventListener('orientationchange', handleStageResize);
syncLandscapeStage();

const voiceHudState = { initialized: false, kills: 0, deaths: 0, alive: true, lowHp: false };

function resetVoiceHudState() {
  voiceHudState.initialized = false;
  voiceHudState.kills = 0;
  voiceHudState.deaths = 0;
  voiceHudState.alive = true;
  voiceHudState.lowHp = false;
}

function updateVoiceEvents(info) {
  if (!info) return;
  if (!voiceHudState.initialized) {
    voiceHudState.initialized = true;
    voiceHudState.kills = Number(info.kills) || 0;
    voiceHudState.deaths = Number(info.deaths) || 0;
    voiceHudState.alive = info.alive !== false;
    voiceHudState.lowHp = false;
    return;
  }
  if (Number(info.kills) > voiceHudState.kills) {
    voice.event('kill');
    if (Number(info.streak) >= 3) voice.event('multiKill');
  }
  if (voiceHudState.alive && info.alive === false) voice.event('death');
  else if (!voiceHudState.alive && info.alive === true) voice.event('respawn');

  const ratio = info.maxHp ? info.hp / info.maxHp : 1;
  if (info.alive && ratio <= 0.3 && !voiceHudState.lowHp) {
    voiceHudState.lowHp = true;
    voice.event('lowHp');
  } else if (!info.alive || ratio > 0.5) {
    voiceHudState.lowHp = false;
  }

  voiceHudState.kills = Number(info.kills) || 0;
  voiceHudState.deaths = Number(info.deaths) || 0;
  voiceHudState.alive = info.alive !== false;
}

function updateHud(info) {
  const mods = info.mods || {};
  updateVoiceEvents(info);
  hpBar.style.width = `${Math.max(0, Math.min(100, (info.hp / info.maxHp) * 100))}%`;
  hpVal.textContent = info.hp;
  fuelBar.style.width = `${mods.unlimitedNitro ? 100 : Math.max(0, Math.min(100, (info.fuel / info.maxFuel) * 100))}%`;
  fuelVal.textContent = mods.unlimitedNitro ? '∞' : info.fuel;

  scoreBadge.textContent = `K: ${info.kills} / D: ${info.deaths}`;
  if (info.mode === 'survival') {
    modeBadge.textContent = `W${info.wave} (${info.waveLeft})`;
  } else if ((info.mode === 'tdm' || info.mode === 'domination' || info.mode === 'ctf') && info.teamScores) {
    scoreBadge.textContent = `BLUE ${info.teamScores.blue}  :  ${info.teamScores.red} RED`;
    const mins = Math.floor(info.timeLeft / 60);
    const secs = String(info.timeLeft % 60).padStart(2, '0');
    modeBadge.textContent = `${mins}:${secs}`;
  } else if (info.mode === 'gungame') {
    scoreBadge.textContent = `GUN ${Math.min((info.gunTier || 0) + 1, info.gunTotal || 0)} / ${info.gunTotal || 0}`;
    const mins = Math.floor(info.timeLeft / 60);
    const secs = String(info.timeLeft % 60).padStart(2, '0');
    modeBadge.textContent = `${mins}:${secs}`;
  } else {
    const mins = Math.floor(info.timeLeft / 60);
    const secs = String(info.timeLeft % 60).padStart(2, '0');
    modeBadge.textContent = `${mins}:${secs}`;
  }

  const objectiveEl = document.getElementById('objectiveStrip');
  if (objectiveEl) {
    if (info.objectives?.text) {
      objectiveEl.textContent = info.objectives.text;
      objectiveEl.classList.remove('hidden');
      objectiveEl.classList.toggle('carrying', Boolean(info.carryingFlag));
    } else {
      objectiveEl.classList.add('hidden');
      objectiveEl.classList.remove('carrying');
    }
  }

  weaponNameEl.textContent = info.weaponName;
  if (info.reloading && !mods.unlimitedAmmo) {
    ammoValEl.textContent = 'RELOAD...';
    reloadBarWrap.classList.remove('hidden');
    reloadBarFill.style.width = `${Math.round((info.reloadProgress || 0) * 100)}%`;
  } else {
    reloadBarWrap.classList.add('hidden');
    if (info.ammoCapacity > 0) {
      ammoValEl.textContent = mods.unlimitedAmmo ? '∞ / ∞' : `${info.ammo}/${info.reserve}`;
    } else {
      ammoValEl.textContent = 'MELEE';
    }
  }

  renderHudIcons(info);

  nadeValEl.textContent = mods.unlimitedBombs ? `${info.grenadeName} x∞` : `${info.grenadeName} x${info.grenadeCount}`;
  zoomValEl.textContent = `${info.zoomLabel}x`;
  zoomValTouchEl.textContent = `${info.zoomLabel}x`;
  document.getElementById('tZoom')?.classList.toggle('active', Number(info.zoomLabel) > 1);

  if (info.streakBanner) {
    streakBanner.textContent = info.streakBanner;
    streakBanner.classList.remove('hidden');
  } else {
    streakBanner.classList.add('hidden');
  }

  if (!info.alive) {
    centerBanner.textContent = `RESPAWNING IN ${info.respawnTimer}...`;
    centerBanner.classList.remove('hidden');
  } else if (info.outOfBounds) {
    centerBanner.textContent = '⚠ OUT OF BOUNDS! RETURN TO ARENA!';
    centerBanner.classList.remove('hidden');
  } else {
    centerBanner.classList.add('hidden');
  }

  const killcamEl = document.getElementById('killcamBanner');
  if (killcamEl) {
    if (info.killcam) {
      const kc = info.killcam;
      killcamEl.innerHTML = `<span class="kc-tag">KILLCAM</span><span class="kc-body">KILLED BY <b>${escapeHtml(kc.killerName || 'The Arena')}</b></span><span class="kc-meta">${escapeHtml(kc.weaponName || '')}${kc.distance ? ` • ${kc.distance}m` : ''}${kc.headshot ? ' • 🎯 HEADSHOT' : ''}</span>`;
      killcamEl.classList.remove('hidden');
    } else {
      killcamEl.classList.add('hidden');
    }
  }
  const spectateBar = document.getElementById('spectateBar');
  if (spectateBar) {
    if (info.spectating) {
      const nameEl = document.getElementById('spectateName');
      if (nameEl) nameEl.textContent = info.spectateName || '—';
      spectateBar.classList.remove('hidden');
    } else {
      spectateBar.classList.add('hidden');
    }
  }
  document.body.classList.toggle('deathcam', Boolean(info.spectating));

  if (info.nearPickup && info.alive) {
    if (!game.useTouchControls) {
      pickupPrompt.textContent = `[E] Pick up / Dual: ${info.nearPickup}`;
      pickupPrompt.classList.remove('hidden');
    } else {
      pickupPrompt.classList.add('hidden');
    }
    tPickup.classList.remove('hidden');
    tPickup.textContent = `✋ GET ${info.nearPickup.toUpperCase()}`;
  } else {
    pickupPrompt.classList.add('hidden');
    tPickup.classList.add('hidden');
  }

  const feedSig = info.killFeed
    .map((k) => `${k.killer || ''}|${k.weapon || ''}|${k.victim || ''}|${k.event || ''}|${k.multi || 0}|${k.headshot ? 1 : 0}|${k.text || ''}`)
    .join('~');
  if (feedSig !== killFeedSignature) {
    killFeedSignature = feedSig;
    const myName = profile.name || 'Commando';
    killFeedEl.innerHTML = info.killFeed
      .map((k) => {
        const parts = killFeedParts(k);
        const env = !parts.killer;
        const mine = parts.killer === myName && parts.victim !== myName;
        const down = parts.victim === myName;
        const ev = killEventMeta(k);
        const weaponSvg = killWeaponSvg(k.weapon);
        const killerCls = `kf-name killer${parts.killer === myName ? ' is-me' : ''}`;
        const victimCls = `kf-name victim${down ? ' is-me' : ''}`;
        const isArt = !env && ART_EVENTS.has(ev.key);
        if (!isArt) {
          return `<div class="kill-item pubg plain${mine ? ' mine' : ''}${down ? ' down' : ''}" title="${escapeHtml(k.text || '')}">
            <span class="kf-plain-text">${escapeHtml(k.text || parts.victim)}</span>
          </div>`;
        }
        return `<div class="kill-item pubg art ev-${ev.key}${mine ? ' mine' : ''}${down ? ' down' : ''}" title="${escapeHtml(k.text || '')}">
          <img class="kf-full" src="assets/custom/killfeed/${ev.key}.png" alt="${ev.label}" draggable="false" />
          <span class="kf-main">
            <span class="${killerCls}">${escapeHtml(parts.killer)}</span>
            <span class="kf-weapon">${weaponSvg}</span>
            <span class="kf-arrow">›</span>
            <span class="${victimCls}">${escapeHtml(parts.victim)}</span>
          </span>
        </div>`;
      })
      .join('');

    const newest = info.killFeed[0];
    if (killFlash && newest) {
      const parts = killFeedParts(newest);
      const mine = parts.killer === myName && parts.victim !== myName;
      const down = parts.victim === myName;
      if (mine || down) {
        killFlash.classList.remove('show', 'mine', 'down');
        void killFlash.offsetWidth;
        killFlash.classList.add('show', mine ? 'mine' : 'down');
      }
    }
  }

  const boardSig = info.leaderboard.map((s) => `${s.name}:${s.kills}:${equippedCosmetic(s.avatar, 'nameColor')?.id || ''}`).join('|');
  if (boardSig !== leaderboardSignature) {
    leaderboardSignature = boardSig;
    leaderboardEl.innerHTML = info.leaderboard
      .map((s) => {
        const nameCol = equippedCosmetic(s.avatar, 'nameColor');
        const style = nameCol && nameCol.id !== 'name_standard' ? ` style="color:${nameCol.color}"` : '';
        const rankBadge = s.isPlayer ? `<span class="lb-rank" title="${escapeHtml(RANKS[currentRankIndex()].title)}">${escapeHtml(RANKS[currentRankIndex()].badge)}</span>` : '';
        return `<div class="lb-row ${s.isPlayer ? 'me' : ''}${s.team ? ` team-${s.team}` : ''}"><span class="lb-left">${rankBadge}<img class="lb-portrait" src="${portraitSrc(portraitForName(s.name))}" alt="" /><span class="lb-name"${style}>${escapeHtml(s.name)}</span></span><span>${s.kills}</span></div>`;
      })
      .join('');
  }
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// PUBG-style kill feed rows. Supports both the new structured fields and the
// older "Killer [Weapon] Victim" text payload from clients on an older build.
function killFeedParts(entry) {
  if (entry && (entry.killer != null || entry.victim != null)) {
    return { killer: entry.killer || '', victim: entry.victim || '' };
  }
  const text = String(entry?.text || '');
  const duel = text.match(/^(.*?) \[(.*?)\] (.*)$/);
  if (duel) return { killer: duel[1], victim: duel[3] };
  const zone = text.match(/^(.*?) left combat zone$/);
  if (zone) return { killer: '', victim: zone[1] };
  const blast = text.match(/^(.*?) blew up$/);
  if (blast) return { killer: '', victim: blast[1] };
  return { killer: '', victim: text };
}

// ---------- Kill feed art (reference: arcade military kill banner) ----------
const KF_WEAPON_SVG = {
  rifle: '<svg viewBox="0 0 52 20" aria-hidden="true"><path fill="currentColor" d="M1 7l8-2v7H1zM9 5h20v9H9zM29 7h21v3H29zM11 14h4l-1 5h-3zM17 14h6l-2 6h-5zM22 3h8v2h-8z"/></svg>',
  sniper: '<svg viewBox="0 0 52 20" aria-hidden="true"><path fill="currentColor" d="M1 8l7-2v6H1zM8 6h18v8H8zM26 8h24v2H26zM12 14h4l-1 5h-3zM18 14h5l-2 6h-4zM14 3h14v2H14zM18 1h6v2h-6z"/></svg>',
  smg: '<svg viewBox="0 0 52 20" aria-hidden="true"><path fill="currentColor" d="M3 7l6-2v6H3zM9 5h18v9H9zM27 8h11v2H27zM12 14h4l-1 5h-3zM17 14h5l-2 6h-4zM22 3h7v2h-7z"/></svg>',
  shotgun: '<svg viewBox="0 0 52 20" aria-hidden="true"><path fill="currentColor" d="M1 8l7-2v6H1zM8 6h14v8H8zM22 7h28v2H22zM22 10h28v2H22zM11 14h4l-1 5h-3zM17 14h4l-1 5h-3z"/></svg>',
  pistol: '<svg viewBox="0 0 52 20" aria-hidden="true"><path fill="currentColor" d="M14 5h22v6H14zM36 7h8v3h-8zM15 11h8l-3 9h-6zM11 5h4v6h-4z"/></svg>',
  launcher: '<svg viewBox="0 0 52 20" aria-hidden="true"><path fill="currentColor" d="M4 7h34v6H4zM38 5h9v10h-9zM10 13h6v5h-6zM20 13h6v5h-6zM9 4h5v3H9z"/></svg>',
  melee: '<svg viewBox="0 0 52 20" aria-hidden="true"><path fill="currentColor" d="M4 12l22-8 6 4-22 9zM24 15l5-2 10 5-3 2z"/></svg>',
  nade: '<svg viewBox="0 0 52 20" aria-hidden="true"><path fill="currentColor" d="M20 4h12v2H20zM22 2h8v2h-8zM18 6h16c2 0 3 1 3 3v5c0 2-1 3-3 3H18c-2 0-3-1-3-3V9c0-2 1-3 3-3zM14 12h4v2h-4z"/></svg>',
  alert: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2L1 21h22z"/><path fill="#0b0f14" d="M11 8h2v7h-2zM11 17h2v2h-2z"/></svg>',
};

const ART_EVENTS = new Set(['kill', 'headshot', 'double', 'triple', 'multi', 'revenge', 'firstblood']);
const EVENT_LABELS = {
  kill: 'KILL!',
  headshot: 'HEADSHOT!',
  double: 'DOUBLE KILL!',
  triple: 'TRIPLE KILL!',
  multi: 'MULTI KILL!',
  revenge: 'REVENGE!',
  firstblood: 'FIRST BLOOD!',
  zone: 'ZONE!',
  blast: 'BLAST!',
  eliminated: 'ELIMINATED!',
};

function killWeaponSvg(weaponId) {
  if (!weaponId) return KF_WEAPON_SVG.rifle;
  if (weaponId === 'outofbounds') return KF_WEAPON_SVG.alert;
  if (weaponId === 'airstrike') return KF_WEAPON_SVG.launcher;
  const category = WEAPONS[weaponId]?.category;
  if (category === 'nade') return KF_WEAPON_SVG.nade;
  if (category === 'launcher') return KF_WEAPON_SVG.launcher;
  if (category === 'sniper') return KF_WEAPON_SVG.sniper;
  if (category === 'melee') return KF_WEAPON_SVG.melee;
  if (category === 'pistol') return KF_WEAPON_SVG.pistol;
  if (category === 'shotgun') return KF_WEAPON_SVG.shotgun;
  if (category === 'smg') return KF_WEAPON_SVG.smg;
  return KF_WEAPON_SVG.rifle;
}

function killEventMeta(entry) {
  let key = entry?.event;
  if (!key) key = entry?.killer ? 'kill' : 'eliminated';
  if (key === 'kill' && entry?.headshot) key = 'headshot';
  if (!EVENT_LABELS[key]) key = 'kill';
  return { key, label: EVENT_LABELS[key] };
}

function animateCount(el, to, dur = 650) {
  if (!el) return;
  const target = Number(to) || 0;
  const start = performance.now();
  const tick = (now) => {
    const t = Math.min(1, (now - start) / dur);
    el.textContent = String(Math.round(target * (1 - Math.pow(1 - t, 2))));
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

let lastMatchShare = null;

function handleMatchEnd(summary) {
  hud.classList.add('hidden');
  endOverlay.classList.remove('hidden');

  const pKills = game.player?.kills || 0;
  const pDeaths = game.player?.deaths || 0;
  const isSurvival = summary.mode === 'survival';
  const isTdm = summary.mode === 'tdm';
  const isDomination = summary.mode === 'domination';
  const isCtf = summary.mode === 'ctf';
  const isTeamMode = isTdm || isDomination || isCtf;
  const isGunGame = summary.mode === 'gungame';
  const wave = summary.wave || 0;
  const winner = summary.standings[0];
  const win = isSurvival ? wave >= 5 : (summary.win !== undefined ? summary.win : !!winner?.isPlayer);
  resetVoiceHudState();
  voice.setProfile(profile.name, profile.avatar);
  voice.event(win ? 'victory' : 'defeat');

  const gainedXp = pKills * 25 + (isSurvival ? wave * 15 : 0) + (win ? 40 : 0) + 20
    + (isDomination || isCtf ? 25 : 0);
  const gainedCoins = pKills * 4 + (isSurvival ? wave * 8 : 0) + (win ? 60 : 15) + 10
    + (isDomination || isCtf ? 20 : 0);

  profile.kills = (profile.kills || 0) + pKills;
  profile.matches = (profile.matches || 0) + 1;
  profile.xp = (profile.xp || 0) + gainedXp;
  profile.coins = (profile.coins || 0) + gainedCoins;

  const s = profile.stats;
  s.kills += pKills;
  s.deaths += pDeaths;
  s.matches += 1;
  s.wins += win ? 1 : 0;
  s.xpEarned = (s.xpEarned || 0) + gainedXp;
  s.bestKills = Math.max(s.bestKills || 0, pKills);
  if (isSurvival) s.survivalBest = Math.max(s.survivalBest || 0, wave);

  const matchStats = summary.matchStats || {};
  s.shots = (s.shots || 0) + (matchStats.shots || 0);
  s.hits = (s.hits || 0) + (matchStats.hits || 0);
  s.headshots = (s.headshots || 0) + (matchStats.headshots || 0);
  s.weaponKills = { ...(s.weaponKills || {}) };
  for (const [weaponId, count] of Object.entries(matchStats.weaponKills || {})) {
    s.weaponKills[weaponId] = (s.weaponKills[weaponId] || 0) + count;
  }
  const matchAccuracy = matchStats.shots ? Math.min(100, Math.round((matchStats.hits / matchStats.shots) * 100)) : 0;
  addSeasonXp(gainedXp);

  const completedMissions = addMatchToMissions({ kills: pKills, win, wave, xp: gainedXp, bestKills: pKills });
  const unlocked = checkAchievements();

  profile.history.unshift({
    date: dayKey(),
    mode: summary.mode,
    map: game.map?.name || 'Arena',
    kills: pKills,
    deaths: pDeaths,
    win,
    wave,
    xp: gainedXp,
    accuracy: matchAccuracy,
    headshots: matchStats.headshots || 0,
  });
  profile.history = profile.history.slice(0, 12);
  saveProfile();
  syncHomeRankCard();

  if (isSurvival) {
    document.getElementById('endTitle').textContent = 'SURVIVAL OVER';
    document.getElementById('endSubtitle').textContent = `Wave ${wave} — ${pKills} Kills (+${gainedXp} XP)`;
  } else if (isTeamMode && summary.teamScores) {
    document.getElementById('endTitle').textContent = win ? 'VICTORY!' : 'DEFEAT';
    const modeName = isDomination ? 'DOMINATION' : isCtf ? 'CAPTURE THE FLAG' : 'TEAM DEATHMATCH';
    document.getElementById('endSubtitle').textContent = `${modeName} • Blue ${summary.teamScores.blue} — Red ${summary.teamScores.red} • ${game.map.name} (+${gainedXp} XP)`;
  } else if (isGunGame) {
    document.getElementById('endTitle').textContent = win ? 'GUN GAME WINNER!' : `${winner?.name || 'BOT'} WINS`;
    document.getElementById('endSubtitle').textContent = `${game.map.name} • ${pKills} Kills (+${gainedXp} XP)`;
  } else {
    document.getElementById('endTitle').textContent = win ? 'VICTORY!' : `${winner?.name || 'BOT'} WINS`;
    document.getElementById('endSubtitle').textContent = `${game.map.name} • Earned +${gainedXp} XP`;
  }

  const resultBadge = document.getElementById('endResultBadge');
  if (resultBadge) {
    resultBadge.textContent = isSurvival ? `WAVE ${wave}` : (win ? 'VICTORY' : 'DEFEAT');
    resultBadge.classList.toggle('loss', !win);
  }

  // Match MVP showcase.
  const mvp = winner || summary.standings[0];
  const mvpEl = document.getElementById('endMvp');
  if (mvpEl && mvp) {
    mvpEl.innerHTML = `<img src="${portraitSrc(portraitForName(mvp.name))}" alt="" />
      <div class="end-mvp-txt"><small>MATCH MVP</small><strong>${escapeHtml(mvp.name)}</strong><span>${mvp.kills} K / ${mvp.deaths} D${mvp.team ? ` • ${mvp.team.toUpperCase()}` : ''}</span></div>`;
    const mvpBanner = equippedCosmetic(mvp.avatar, 'banner');
    if (mvpBanner && mvpBanner.id !== 'banner_standard') {
      mvpEl.style.background = `linear-gradient(135deg, ${mvpBanner.from}, ${mvpBanner.to})`;
      mvpEl.style.borderColor = mvpBanner.accent;
    } else {
      mvpEl.style.background = '';
      mvpEl.style.borderColor = '';
    }
  }

  const place = Math.max(1, summary.standings.findIndex((st) => st.isPlayer) + 1);
  const kd = pDeaths > 0 ? (pKills / pDeaths).toFixed(2) : pKills.toFixed(2);
  const statsEl = document.getElementById('endStats');
  if (statsEl) {
    statsEl.innerHTML = [
      ['KILLS', pKills, 'kills'],
      ['DEATHS', pDeaths, 'deaths'],
      ['K / D', kd, 'kd'],
      ['MATCH XP', 0, 'xp'],
      ['COINS', 0, 'coins'],
      ['PLACE', `#${place}`, 'place'],
    ].map(([label, val, key]) => `<div class="end-stat"><b data-stat="${key}">${val}</b><span>${label}</span></div>`).join('');
    animateCount(statsEl.querySelector('[data-stat="xp"]'), gainedXp);
    animateCount(statsEl.querySelector('[data-stat="coins"]'), gainedCoins);
  }
  lastMatchShare = {
    title: document.getElementById('endTitle').textContent,
    subtitle: document.getElementById('endSubtitle').textContent,
    kills: pKills,
    deaths: pDeaths,
    xp: gainedXp,
    coins: gainedCoins,
    map: game.map?.name || 'Arena',
    mode: summary.mode,
  };

  const rewardChips = [
    `<span class="rw green">+${gainedXp} XP</span>`,
    `<span class="rw gold">+${gainedCoins} 🪙</span>`,
    `<span class="rw">🎖 +${gainedXp} SEASON XP</span>`,
  ];
  if (matchStats.shots) {
    rewardChips.push(`<span class="rw">🎯 ${matchAccuracy}% accuracy • ${matchStats.headshots || 0} headshots</span>`);
  }
  if (completedMissions.length) {
    rewardChips.push(`<span class="rw">🎯 ${completedMissions.length} mission${completedMissions.length > 1 ? 's' : ''} complete — open PROGRESS to claim</span>`);
  }
  for (const name of unlocked) {
    rewardChips.push(`<span class="rw gold">🏅 ${escapeHtml(name)} unlocked</span>`);
  }
  const rewardsEl = document.getElementById('endRewards');
  if (rewardsEl) rewardsEl.innerHTML = rewardChips.join('');

  document.getElementById('endTable').innerHTML = summary.standings
    .map((st, idx) => `<div class="end-row ${st.isPlayer ? 'me' : ''}"><span class="end-who"><img class="end-portrait" src="${portraitSrc(portraitForName(st.name))}" alt="" /><span>#${idx + 1} ${escapeHtml(st.name)}</span></span><span>${st.kills} K / ${st.deaths} D</span></div>`)
    .join('');

  if (unlocked.length) showProgressToast(`🏅 Achievement unlocked: ${unlocked.join(', ')}`);
  if (!document.getElementById('progressOverlay')?.classList.contains('hidden')) renderProgress();
}

const game = new GameEngine(renderer, updateHud, handleMatchEnd);
// Debug hook for local smoke tests only; normal players never see it.
if (typeof window !== 'undefined' && new URLSearchParams(location.search).has('debug')) {
  window.game = game;
  window.renderer = renderer;
}

// ================== BUILD CHOOSE-A-MAP GRID (10 AUTHENTIC MAPS) ==================
const mapGrid = document.getElementById('mapGrid');
MAPS.forEach((m) => {
  const card = document.createElement('button');
  card.className = 'map-card' + (m.id === selectedMapId ? ' active' : '');
  card.type = 'button';
  card.dataset.mapId = m.id;
  card.dataset.theme = m.theme || 'jungle';

  const prev = document.createElement('canvas');
  prev.width = 360;
  prev.height = 168;
  renderMapThumbnail(prev, m);

  const title = document.createElement('div');
  title.className = 'm-name';
  title.textContent = m.name + (m.gravityFactor < 1 ? ' (Low-G)' : '');
  const desc = document.createElement('div');
  desc.className = 'm-desc';
  desc.textContent = m.description;

  card.append(prev, title, desc);
  card.addEventListener('click', () => {
    selectedMapId = m.id;
    document.querySelectorAll('.map-card').forEach((el) => el.classList.remove('active'));
    card.classList.add('active');
    updateDeploySummary();
  });
  mapGrid.appendChild(card);
});

const MODE_LABELS = {
  deathmatch: 'FREE-FOR-ALL',
  tdm: 'TEAM 4v4',
  gungame: 'GUN GAME',
  survival: 'SURVIVAL',
  domination: 'DOMINATION',
  ctf: 'CAPTURE THE FLAG',
};

function updateDeploySummary() {
  const el = document.getElementById('deploySummary');
  if (!el) return;
  const mapName = MAPS.find((m) => m.id === selectedMapId)?.name || 'Arena';
  const mode = MODE_LABELS[selectedMode] || selectedMode;
  const bots = selectedMode === 'survival' ? 'ENDLESS WAVES' : `${botCountInput?.value || 4} BOTS`;
  el.textContent = `${mode} • ${mapName} • ${bots} • ∞ AMMO`;
}

function setModeSelection(mode) {
  selectedMode = mode;
  document.querySelectorAll('#modeSeg button').forEach((b) => b.classList.toggle('active', b.dataset.val === mode));
  document.getElementById('botCountField')?.classList.toggle('hidden', mode === 'survival');
  updateDeploySummary();
}

const mapFilterChips = document.getElementById('mapFilterChips');
mapFilterChips?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-filter]');
  if (!btn) return;
  const filter = btn.dataset.filter;
  mapFilterChips.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
  document.querySelectorAll('.map-card').forEach((card) => {
    const show = filter === 'all' || card.dataset.theme === filter;
    card.classList.toggle('hidden', !show);
  });
});

document.getElementById('btnRandomMap')?.addEventListener('click', () => {
  const visible = [...document.querySelectorAll('.map-card')].filter((c) => !c.classList.contains('hidden'));
  if (!visible.length) return;
  visible[Math.floor(Math.random() * visible.length)].click();
  sfx.playUiClick();
});

document.getElementById('btnDeployBottom')?.addEventListener('click', launchGame);

function wireSeg(id, cb) {
  const el = document.getElementById(id);
  el.querySelectorAll('button').forEach((b) => {
    b.addEventListener('click', () => {
      el.querySelectorAll('button').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      cb(b.dataset.val);
    });
  });
}

wireSeg('modeSeg', (v) => {
  selectedMode = v;
  document.getElementById('botCountField').classList.toggle('hidden', v === 'survival');
  if (v === 'survival') {
    const survIdx = MAPS.findIndex((m) => m.id === 'survival');
    const survCard = survIdx >= 0 ? mapGrid.children[survIdx] : null;
    if (survCard) survCard.click();
  }
  updateDeploySummary();
});
wireSeg('diffSeg', (v) => { selectedDiff = v; });
wireSeg('ctrlSeg', (v) => {
  selectedCtrl = v;
  game.setControlMode(v);
  syncTouchVisibility();
});

const botCountInput = document.getElementById('botCountInput');
botCountInput.addEventListener('input', () => {
  document.getElementById('botCountLabel').textContent = botCountInput.value;
  updateDeploySummary();
});

starterSelect.addEventListener('change', () => {
  profile.starter = starterSelect.value;
  saveProfile();
  syncHomeRankCard();
});

function syncTouchVisibility() {
  const showTouch = game.useTouchControls && game.state === 'playing';
  touchActions.classList.toggle('hidden', !showTouch);
  pcBottomBar.classList.toggle('hidden', game.useTouchControls || game.state !== 'playing');
  document.getElementById('btnCtrlMode').textContent = game.useTouchControls ? '📱' : '🖱';
}

function syncModButtons() {
  document.querySelectorAll('.mod-btn').forEach((btn) => {
    const key = btn.dataset.mod;
    btn.classList.toggle('active', Boolean(profile.mods[key]));
  });
  const badge = document.getElementById('setupAmmoNitro');
  if (badge) {
    const ammo = profile.mods.unlimitedAmmo !== false;
    const nitro = profile.mods.unlimitedNitro !== false;
    badge.textContent = ammo && nitro
      ? '∞ Unlimited ON'
      : ammo
        ? '∞ Ammo • Nitro OFF'
        : nitro
          ? 'Ammo OFF • ∞ Nitro'
          : '⚠ Unlimited OFF';
    badge.style.color = ammo && nitro ? '#4ade80' : '#fbbf24';
  }
}

document.querySelectorAll('.mod-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    sfx.ensureContext();
    sfx.playUiClick();
    const key = btn.dataset.mod;
    profile.mods[key] = !profile.mods[key];
    saveProfile();
    syncModButtons();
    if (game.state === 'playing' || game.state === 'paused') {
      game.setMods(profile.mods);
    }
  });
});
syncModButtons();

menuOverlay.addEventListener('pointerdown', () => {
  sfx.ensureContext();
  if (game.state === 'menu') sfx.setMenuMusic(true);
});

let deploying = false;
function showDeployTransition(startFn) {
  if (deploying) return;
  deploying = true;
  const dt = document.getElementById('deployTransition');
  const fill = document.getElementById('dtFill');
  const status = document.getElementById('dtStatus');
  const mapName = MAPS.find((m) => m.id === selectedMapId)?.name || 'ARENA';
  const modeName = selectedMode === 'survival'
    ? 'SURVIVAL • ENDLESS WAVES'
    : `${MODE_LABELS[selectedMode] || selectedMode} • ${botCountInput?.value || 4} BOTS`;
  document.getElementById('dtMapName').textContent = mapName.toUpperCase();
  document.getElementById('dtModeName').textContent = modeName;
  status.textContent = 'DEPLOYING TO BATTLE...';
  fill.style.transition = 'none';
  fill.style.width = '0%';
  dt.classList.remove('hidden');
  requestAnimationFrame(() => {
    fill.style.transition = 'width 0.72s ease';
    fill.style.width = '78%';
  });
  setTimeout(() => { fill.style.width = '100%'; }, 420);
  setTimeout(() => {
    try { startFn(); } catch (err) { console.error(err); }
    status.textContent = 'MATCH LIVE';
  }, 720);
  setTimeout(() => {
    dt.classList.add('hidden');
    fill.style.width = '0%';
    deploying = false;
  }, 1020);
}

function launchGame() {
  sfx.ensureContext();
  sfx.setMenuMusic(false);
  sfx.setBattleMusic(true);
  enterLandscapeFullscreen();
  menuOverlay.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  endOverlay.classList.add('hidden');
  creditsOverlay.classList.add('hidden');
  document.getElementById('quitConfirm')?.classList.add('hidden');
  document.getElementById('resumeCountdown')?.classList.add('hidden');
  document.getElementById('chatDrawer')?.classList.add('hidden');
  hud.classList.remove('hidden');
  lastHudWpnKey = '';
  lastHudNadeKey = '';
  game.input.touchCrouch = false;
  game.input.touchJet = false;
  document.getElementById('tJet')?.classList.remove('active');
  const tcBtn = document.getElementById('tCrouch');
  if (tcBtn) tcBtn.classList.remove('active');
  setModeSelection(selectedMode);

  game.setControlMode(selectedCtrl);
  showDeployTransition(() => {
    game.startMatch({
      mapId: selectedMapId,
      mode: selectedMode,
      difficulty: selectedDiff,
      botCount: Number(botCountInput.value),
      starterWeapon: starterSelect.value,
      avatar: { ...profile.avatar },
      playerName: profile.name || 'Commando',
      mods: { ...profile.mods },
    });
    resetVoiceHudState();
    voice.setProfile(profile.name, profile.avatar);
    voice.event('matchStart', { mode: selectedMode });
    syncTouchVisibility();
  });
}

// Home Buttons & Navigation
document.getElementById('btnQuickPlay').addEventListener('click', () => {
  selectedMode = 'deathmatch';
  const dmMaps = MAPS.filter((m) => m.id !== 'survival');
  selectedMapId = dmMaps[Math.floor(Math.random() * dmMaps.length)].id;
  launchGame();
});
document.getElementById('btnSoloPlay').addEventListener('click', () => showScreen('play'));
document.getElementById('btnSurvivalMode').addEventListener('click', () => {
  selectedMode = 'survival';
  selectedMapId = 'survival';
  launchGame();
});

document.querySelectorAll('#quickModeRow .qm-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    sfx.ensureContext();
    sfx.playUiClick();
    document.querySelectorAll('#quickModeRow .qm-chip').forEach((b) => b.classList.toggle('active', b === btn));
    const mode = btn.dataset.mode;
    setModeSelection(mode);
    if (mode === 'survival') {
      selectedMapId = 'survival';
    } else {
      const pool = MAPS.filter((m) => m.id !== 'survival');
      selectedMapId = pool[Math.floor(Math.random() * pool.length)].id;
    }
    launchGame();
  });
});
const multiNameInput = document.getElementById('multiNameInput');
if (multiNameInput) {
  multiNameInput.value = profile.name || 'Commando';
  multiNameInput.addEventListener('input', () => {
    profile.name = multiNameInput.value.slice(0, 14) || 'Commando';
    avatarNameInput.value = profile.name;
    saveProfile();
    syncHomeRankCard();
    roomNet.updateProfile({ name: profile.name, avatar: { ...profile.avatar } });
  });
}


document.getElementById('btnOpenAvatar').addEventListener('click', () => showScreen('avatar'));
document.getElementById('homeRankCard').addEventListener('click', () => showScreen('avatar'));
document.getElementById('heroClickArea').addEventListener('click', () => showScreen('avatar'));
document.getElementById('btnOpenArsenal').addEventListener('click', () => showScreen('arsenal'));
document.getElementById('btnOpenMulti').addEventListener('click', () => {
  if (multiNameInput) multiNameInput.value = profile.name || 'Commando';
  showScreen('multi');
});
document.getElementById('btnPlayBack').addEventListener('click', () => showScreen('home'));
document.getElementById('btnArsenalBack').addEventListener('click', () => showScreen('home'));
document.getElementById('btnMultiBack').addEventListener('click', () => showScreen('home'));

// ================== ONLINE SERVER & LAN / WI-FI ROOM HUB ==================
const multiMapSelect = document.getElementById('multiMapSelect');
const multiWeaponSelect = document.getElementById('multiWeaponSelect');
const ruleScoreLimit = document.getElementById('ruleScoreLimit');
const ruleTimeLimit = document.getElementById('ruleTimeLimit');
const ruleWeaponSet = document.getElementById('ruleWeaponSet');
const ruleRespawn = document.getElementById('ruleRespawn');
const rulePickups = document.getElementById('rulePickups');
const roomRuleSummary = document.getElementById('roomRuleSummary');
const multiStatusBox = document.getElementById('multiStatusBox');
const multiRosterList = document.getElementById('multiRosterList');
const multiPlayerCount = document.getElementById('multiPlayerCount');
const btnMultiStart = document.getElementById('btnMultiStart');
const btnMultiLeave = document.getElementById('btnMultiLeave');

MAPS.filter((m) => m.id !== 'survival').forEach((m) => {
  const opt = document.createElement('option');
  opt.value = m.id;
  opt.textContent = `${m.name} (${m.theme})`;
  multiMapSelect.appendChild(opt);
});

const WEAPON_SET_LABELS = {
  all: 'All Weapons',
  pistol: 'Pistols Only',
  smg: 'SMGs Only',
  rifle: 'Rifles Only',
  sniper: 'Snipers Only',
  shotgun: 'Shotguns Only',
};

function readRoomRules() {
  return {
    scoreLimit: Number(ruleScoreLimit?.value) || 20,
    timeLimit: Number(ruleTimeLimit?.value) || 300,
    weaponSet: ruleWeaponSet?.value || 'all',
    respawnDelay: Number(ruleRespawn?.value) || 3,
    pickups: rulePickups ? rulePickups.checked : true,
  };
}

function applyRoomRulesToUi(rules) {
  if (!rules) return;
  if (rules.scoreLimit && ruleScoreLimit) ruleScoreLimit.value = String(rules.scoreLimit);
  if (rules.timeLimit && ruleTimeLimit) ruleTimeLimit.value = String(rules.timeLimit);
  if (rules.weaponSet && ruleWeaponSet) ruleWeaponSet.value = rules.weaponSet;
  if (rules.respawnDelay && ruleRespawn) ruleRespawn.value = String(rules.respawnDelay);
  if (typeof rules.pickups === 'boolean' && rulePickups) rulePickups.checked = rules.pickups;
  updateRoomRuleSummary();
}

function setRoomRulesReadOnly(readOnly) {
  [ruleScoreLimit, ruleTimeLimit, ruleWeaponSet, ruleRespawn, rulePickups].forEach((el) => {
    if (el) el.disabled = readOnly;
  });
}

function updateRoomRuleSummary() {
  if (!roomRuleSummary) return;
  const rules = readRoomRules();
  const mins = Math.round(rules.timeLimit / 60);
  roomRuleSummary.textContent = `${rules.scoreLimit} KILLS · ${mins} MIN · ${WEAPON_SET_LABELS[rules.weaponSet] || 'All Weapons'}${rules.pickups ? '' : ' · NO PICKUPS'}`;
}

function setMultiStatus(msg, kind = 'info') {
  multiStatusBox.textContent = msg;
  multiStatusBox.className = `multi-status ${kind === 'ok' ? 'ok' : kind === 'wait' ? 'wait' : kind === 'err' ? 'err' : ''}`;
}

function launchMultiplayerFromCfg(cfg, isHost) {
  sfx.ensureContext();
  sfx.setMenuMusic(false);
  sfx.setBattleMusic(true);
  enterLandscapeFullscreen();
  menuOverlay.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  endOverlay.classList.add('hidden');
  creditsOverlay.classList.add('hidden');
  document.getElementById('quitConfirm')?.classList.add('hidden');
  document.getElementById('resumeCountdown')?.classList.add('hidden');
  document.getElementById('chatDrawer')?.classList.add('hidden');
  hud.classList.remove('hidden');
  lastHudWpnKey = '';
  lastHudNadeKey = '';
  game.input.touchCrouch = false;
  game.input.touchJet = false;
  document.getElementById('tJet')?.classList.remove('active');
  const tcBtn = document.getElementById('tCrouch');
  if (tcBtn) tcBtn.classList.remove('active');

  game.setControlMode(selectedCtrl);
  game.startMultiplayerMatch({
    mapId: cfg.mapId || multiMapSelect.value,
    mode: 'deathmatch',
    players: cfg.players,
    starterWeapon: cfg.starterWeapon || multiWeaponSelect.value,
    rules: cfg.rules || readRoomRules(),
    mods: { ...profile.mods },
    isHost,
    localPeerId: roomNet.localPeerId,
    net: roomNet,
  });
  resetVoiceHudState();
  voice.setProfile(profile.name, profile.avatar);
  voice.event('matchStart', { mode: 'tdm' });
  syncTouchVisibility();
}

const roomNet = new RoomNetwork({
  onStatus: (msg, st) => setMultiStatus(msg, st),
  onRosterChange: (roster, cfg) => {
    multiPlayerCount.textContent = String(roster.length);
    multiRosterList.innerHTML = roster.map((r) => `
      <div class="roster-row">
        <span class="roster-who"><img class="roster-portrait" src="${portraitSrc(portraitForName(r.name))}" alt="" /><span>${r.isHost ? '👑 ' : ''}${escapeHtml(r.name)}</span></span>
        <span class="roster-via">${escapeHtml(r.via || 'READY')}</span>
      </div>
    `).join('');
    btnMultiLeave.classList.toggle('hidden', !roomNet.role);
    btnMultiStart.disabled = roomNet.role === 'client';
    const isClient = roomNet.role === 'client';
    setRoomRulesReadOnly(isClient);
    if (isClient && cfg) {
      if (cfg.mapId) multiMapSelect.value = cfg.mapId;
      if (cfg.starterWeapon) multiWeaponSelect.value = cfg.starterWeapon;
      applyRoomRulesToUi(cfg.rules);
      btnMultiStart.textContent = '⏳ WAITING FOR HOST...';
    } else {
      updateRoomRuleSummary();
      btnMultiStart.textContent = '⚔ START PVP MATCH ▶';
    }
  },
  onMatchStart: (cfg) => {
    launchMultiplayerFromCfg(cfg, false);
  },
  onSnapshot: (snap) => game.applySnapshot(snap),
  onPeerInput: (peerId, inp) => game.setRemoteInput(peerId, inp),
  onAudioCue: (cue) => game.playRemoteAudioCue(cue),
  onChatMessage: (msg) => pushChatMessage(msg.name, msg.text, msg.peerId),
});
roomNet.emitRoster();

document.querySelectorAll('#multiTabs button').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#multiTabs button').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const netTab = btn.dataset.net;
    document.getElementById('netTabOnline').classList.toggle('hidden', netTab !== 'online');
    document.getElementById('netTabLan').classList.toggle('hidden', netTab !== 'lan');
  });
});

function currentRoomProfile() {
  return { name: profile.name || 'Commando', avatar: { ...profile.avatar } };
}
function currentRoomCfg() {
  return {
    mapId: multiMapSelect.value,
    mode: 'deathmatch',
    starterWeapon: multiWeaponSelect.value,
    rules: readRoomRules(),
  };
}

multiMapSelect.addEventListener('change', () => roomNet.updateConfig(currentRoomCfg()));
multiWeaponSelect.addEventListener('change', () => roomNet.updateConfig(currentRoomCfg()));
[ruleScoreLimit, ruleTimeLimit, ruleWeaponSet, ruleRespawn].forEach((el) => {
  el?.addEventListener('change', () => {
    updateRoomRuleSummary();
    roomNet.updateConfig(currentRoomCfg());
  });
});
rulePickups?.addEventListener('change', () => {
  updateRoomRuleSummary();
  roomNet.updateConfig(currentRoomCfg());
});
updateRoomRuleSummary();

const copyTextBtn = async (text, btn) => {
  try {
    await navigator.clipboard.writeText(text);
    const old = btn.textContent;
    btn.textContent = '✔ Copied';
    setTimeout(() => { btn.textContent = old; }, 1200);
  } catch {
    setMultiStatus('Copy manually from the box above', 'wait');
  }
};

document.getElementById('btnOnlineHost').addEventListener('click', async () => {
  try {
    const code = document.getElementById('onlineHostCode').value || randomRoomCode();
    document.getElementById('onlineHostCode').value = code;
    const finalCode = await roomNet.hostOnlineRoom(code, currentRoomProfile(), currentRoomCfg());
    document.getElementById('onlineCodeVal').textContent = finalCode;
    document.getElementById('onlineCodeWrap').classList.remove('hidden');
  } catch (err) {
    setMultiStatus(err.message || 'Online Host Error', 'err');
  }
});

document.getElementById('btnCopyOnlineCode').addEventListener('click', (e) => {
  copyTextBtn(document.getElementById('onlineCodeVal').textContent, e.currentTarget);
});

document.getElementById('btnOnlineJoin').addEventListener('click', async () => {
  try {
    const code = document.getElementById('onlineJoinCode').value;
    await roomNet.joinOnlineRoom(code, currentRoomProfile());
  } catch (err) {
    setMultiStatus(err.message || 'Failed to join Online Room', 'err');
  }
});

document.getElementById('btnLanHost').addEventListener('click', async () => {
  try {
    const invite = await roomNet.hostLanDirect(currentRoomProfile(), currentRoomCfg());
    const out = document.getElementById('lanInviteOut');
    out.value = invite;
    out.classList.remove('hidden');
    document.getElementById('btnCopyLanInvite').classList.remove('hidden');
    document.getElementById('lanReplyHostRow').classList.remove('hidden');
  } catch (err) {
    setMultiStatus(err.message || 'LAN Host Error', 'err');
  }
});

document.getElementById('btnCopyLanInvite').addEventListener('click', (e) => {
  copyTextBtn(document.getElementById('lanInviteOut').value, e.currentTarget);
});

document.getElementById('btnLanAccept').addEventListener('click', async () => {
  try {
    await roomNet.acceptLanReply(document.getElementById('lanReplyIn').value);
  } catch (err) {
    setMultiStatus(err.message || 'Invalid Reply Code', 'err');
  }
});

document.getElementById('btnLanJoin').addEventListener('click', async () => {
  try {
    const reply = await roomNet.joinLanDirect(document.getElementById('lanInviteIn').value, currentRoomProfile());
    document.getElementById('lanReplyOut').value = reply;
    document.getElementById('lanReplyJoinRow').classList.remove('hidden');
  } catch (err) {
    setMultiStatus(err.message || 'Invalid LAN Invite Code', 'err');
  }
});

document.getElementById('btnCopyLanReply').addEventListener('click', (e) => {
  copyTextBtn(document.getElementById('lanReplyOut').value, e.currentTarget);
});

document.getElementById('btnLanWsHost').addEventListener('click', async () => {
  try {
    await roomNet.connectLanRelay(
      document.getElementById('lanWsUrl').value.trim(),
      'host',
      document.getElementById('lanWsRoom').value.trim(),
      currentRoomProfile(),
      currentRoomCfg()
    );
  } catch (err) {
    setMultiStatus(err.message || 'LAN Relay Host Error', 'err');
  }
});

document.getElementById('btnLanWsJoin').addEventListener('click', async () => {
  try {
    await roomNet.connectLanRelay(
      document.getElementById('lanWsUrl').value.trim(),
      'client',
      document.getElementById('lanWsRoom').value.trim(),
      currentRoomProfile()
    );
  } catch (err) {
    setMultiStatus(err.message || 'LAN Relay Join Error', 'err');
  }
});

btnMultiLeave.addEventListener('click', () => {
  roomNet.disconnect();
  setMultiStatus('Disconnected from room.', 'info');
  roomNet.emitRoster();
});

btnMultiStart.addEventListener('click', () => {
  if (roomNet.role === 'client') return;
  const roster = roomNet.getRoster();
  if (roster.length < 2) {
    setMultiStatus('Wait for at least 1 friend to join the room first!', 'wait');
    return;
  }
  const cfg = {
    ...currentRoomCfg(),
    players: roster,
  };
  roomNet.broadcastStartMatch(cfg);
  launchMultiplayerFromCfg(cfg, true);
});

document.getElementById('btnDeploy').addEventListener('click', launchGame);
document.getElementById('btnPlayAgain').addEventListener('click', launchGame);
document.getElementById('btnEndShare')?.addEventListener('click', async () => {
  if (!lastMatchShare) return;
  const s = lastMatchShare;
  const mode = MODE_LABELS[s.mode] || s.mode.toUpperCase();
  const text = `🎮 Mini Military — ${s.title}\n${mode} • ${s.map}\n${s.kills} K / ${s.deaths} D • +${s.xp} XP • +${s.coins} coins\nPlay: https://devilrexxx.github.io/mini-military/`;
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Mini Military Result', text });
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      showProgressToast('📋 Result copied — paste it anywhere!');
    } else {
      showProgressToast('Share not supported on this browser');
    }
  } catch { /* user cancelled */ }
});
document.getElementById('btnRestart').addEventListener('click', launchGame);
document.getElementById('btnLobbyFs').addEventListener('click', enterLandscapeFullscreen);
document.getElementById('btnFullscreen').addEventListener('click', enterLandscapeFullscreen);

document.getElementById('btnHelp').addEventListener('click', () => helpOverlay.classList.remove('hidden'));
document.getElementById('btnCloseHelp').addEventListener('click', () => helpOverlay.classList.add('hidden'));
document.getElementById('btnCredits').addEventListener('click', () => creditsOverlay.classList.remove('hidden'));
document.getElementById('btnCloseCredits').addEventListener('click', () => creditsOverlay.classList.add('hidden'));

const installOverlay = document.getElementById('installOverlay');
let deferredInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
});
document.getElementById('btnInstallApp').addEventListener('click', async () => {
  sfx.ensureContext();
  sfx.playUiClick();
  if (deferredInstallPrompt) {
    try {
      await deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
    } catch { /* ignore */ }
    deferredInstallPrompt = null;
  } else {
    installOverlay.classList.remove('hidden');
  }
});
document.getElementById('btnCloseInstall').addEventListener('click', () => installOverlay.classList.add('hidden'));

const isApkOrigin = typeof location !== 'undefined' && location.hostname === 'doodlearena.local';
if (isApkOrigin) {
  document.getElementById('btnInstallApp')?.classList.add('hidden');
}

if (!isApkOrigin && typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof location !== 'undefined' && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
    reg.update().catch(() => {});
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!sessionStorage.getItem('da_sw_refreshed')) {
      sessionStorage.setItem('da_sw_refreshed', '1');
      location.reload();
    }
  });
}

const settingsOverlay = document.getElementById('settingsOverlay');
const hudCustomizeBar = document.getElementById('hudCustomizeBar');
const secretModOverlay = document.getElementById('secretModOverlay');
let isCustomizingHud = false;
let customizeReturnScreen = 'menu';

function applyHudPrefs() {
  const hp = profile.hudPrefs || DEFAULT_PROFILE.hudPrefs;
  const scale = Number(hp.btnScale) || 1;
  const op = Number(hp.opacity) || 1;
  const leftR = Number(hp.leftStickRadius || hp.stickRadius) || 58;
  const rightR = Number(hp.rightStickRadius || (hp.stickRadius ? hp.stickRadius + 4 : 62)) || 62;
  const shakeScale = Number.isFinite(Number(hp.shakeScale)) ? Math.max(0, Math.min(1.5, Number(hp.shakeScale))) : 1;
  const killfeedScale = Number.isFinite(Number(hp.killfeedScale)) ? Math.max(0.75, Math.min(1.3, Number(hp.killfeedScale))) : 1;
  const damageNumbers = hp.damageNumbers !== false;
  const hitmarkerSound = hp.hitmarkerSound !== false;
  const killcam = hp.killcam !== false;
  const graphics = hp.graphics === 'low' || hp.graphics === 'high' ? hp.graphics : 'auto';
  renderer.applyQuality(graphics);
  game.lowFx = renderer.lowFx;
  const voiceLines = hp.voiceLines !== false;
  const voicePack = hp.voicePack !== false;
  voice.setEnabled(voiceLines);
  voice.setUsePack(voicePack);
  voice.setProfile(profile.name, profile.avatar);
  voice.setPreferredVoice(hp.voiceName || '');
  game.touch.left.maxR = leftR;
  game.touch.right.maxR = rightR;
  game.hudPrefs = {
    opacity: op,
    leftStick: hp.leftStick || null,
    rightStick: hp.rightStick || null,
  };
  game.shakeScale = shakeScale;
  game.showDamageNumbers = damageNumbers;
  game.hitmarkerSound = hitmarkerSound;
  game.killcamEnabled = killcam;
  document.documentElement.style.setProperty('--kf-scale', String(killfeedScale));

  // Position draggable Left Move Stick & Right Aim Stick handles
  const w = renderer.viewW || 960;
  const h = renderer.viewH || 540;
  const lx = hp.leftStick ? hp.leftStick.x * w : 96;
  const ly = hp.leftStick ? hp.leftStick.y * h : h - 98;
  const rx = hp.rightStick ? hp.rightStick.x * w : w - 96;
  const ry = hp.rightStick ? hp.rightStick.y * h : h - 98;

  const cLeft = document.getElementById('custLeftStick');
  const cRight = document.getElementById('custRightStick');
  if (cLeft) {
    cLeft.style.width = `${leftR * 2}px`;
    cLeft.style.height = `${leftR * 2}px`;
    cLeft.style.left = `${Math.round(lx - leftR)}px`;
    cLeft.style.top = `${Math.round(ly - leftR)}px`;
  }
  if (cRight) {
    cRight.style.width = `${rightR * 2}px`;
    cRight.style.height = `${rightR * 2}px`;
    cRight.style.left = `${Math.round(rx - rightR)}px`;
    cRight.style.top = `${Math.round(ry - rightR)}px`;
  }

  document.querySelectorAll('#touchActions .t-btn').forEach((btn) => {
    btn.style.opacity = String(op);
    btn.style.transform = btn.id === 'tPickup' ? `translateX(-50%) scale(${scale})` : `scale(${scale})`;
    const saved = hp.buttons && hp.buttons[btn.id];
    if (saved) {
      btn.style.left = `${saved.x}px`;
      btn.style.top = `${saved.y}px`;
      btn.style.right = 'auto';
      btn.style.bottom = 'auto';
      if (btn.id === 'tPickup') btn.style.transform = `scale(${scale})`;
    } else {
      btn.style.left = '';
      btn.style.top = '';
      btn.style.right = '';
      btn.style.bottom = '';
    }
  });

  const sScale = document.getElementById('setBtnScale');
  const sOp = document.getElementById('setHudOpacity');
  const sLeft = document.getElementById('setLeftStickRadius');
  const sRight = document.getElementById('setRightStickRadius');
  const cScale = document.getElementById('custBtnScale');
  const cLeftS = document.getElementById('custLeftRad');
  const cRightS = document.getElementById('custRightRad');
  if (sScale) { sScale.value = scale; document.getElementById('valBtnScale').textContent = `${scale.toFixed(2)}x`; }
  const sHud = document.getElementById('setHudSize');
  if (sHud) {
    const hs = Number(profile.hudPrefs?.hudSize) || 1;
    sHud.value = hs;
    const hv = document.getElementById('valHudSize');
    if (hv) hv.textContent = `${hs.toFixed(2)}x`;
  }
  const sGfx = document.getElementById('setGraphicsQuality');
  if (sGfx) {
    const gfx = ['low', 'high', 'auto'].includes(profile.hudPrefs?.graphics) ? profile.hudPrefs.graphics : 'auto';
    sGfx.value = gfx;
    const gv = document.getElementById('valGraphicsQuality');
    if (gv) gv.textContent = gfx.toUpperCase();
  }
  const sEngine = document.getElementById('setGraphicsEngine');
  if (sEngine) {
    let eng = 'auto';
    try { eng = localStorage.getItem('mm_gfx_engine') || 'auto'; } catch { /* ignore */ }
    sEngine.value = ['auto', 'gpu', '2d'].includes(eng) ? eng : 'auto';
    const ev = document.getElementById('valGraphicsEngine');
    if (ev) ev.textContent = sEngine.value.toUpperCase();
  }
  if (sOp) { sOp.value = op; document.getElementById('valHudOpacity').textContent = `${Math.round(op * 100)}%`; }
  if (sLeft) { sLeft.value = leftR; document.getElementById('valLeftStickRadius').textContent = `${leftR}px`; }
  if (sRight) { sRight.value = rightR; document.getElementById('valRightStickRadius').textContent = `${rightR}px`; }
  if (cScale) { cScale.value = scale; document.getElementById('custValBtn').textContent = `${scale.toFixed(2)}x`; }
  if (cLeftS) { cLeftS.value = leftR; document.getElementById('custValLeft').textContent = `${leftR}`; }
  if (cRightS) { cRightS.value = rightR; document.getElementById('custValRight').textContent = `${rightR}`; }

  const sShake = document.getElementById('setShakeScale');
  const sKf = document.getElementById('setKillfeedScale');
  if (sShake) {
    sShake.value = shakeScale;
    const v = document.getElementById('valShakeScale');
    if (v) v.textContent = `${Math.round(shakeScale * 100)}%`;
  }
  if (sKf) {
    sKf.value = killfeedScale;
    const v = document.getElementById('valKillfeedScale');
    if (v) v.textContent = `${Math.round(killfeedScale * 100)}%`;
  }
  const dmgBtn = document.getElementById('setDamageNumbers');
  if (dmgBtn) {
    dmgBtn.classList.toggle('on', damageNumbers);
    dmgBtn.setAttribute('aria-pressed', String(damageNumbers));
    const v = document.getElementById('valDamageNumbers');
    if (v) v.textContent = damageNumbers ? 'ON' : 'OFF';
  }
  const hitBtn = document.getElementById('setHitmarkerSound');
  if (hitBtn) {
    hitBtn.classList.toggle('on', hitmarkerSound);
    hitBtn.setAttribute('aria-pressed', String(hitmarkerSound));
    const v = document.getElementById('valHitmarkerSound');
    if (v) v.textContent = hitmarkerSound ? 'ON' : 'OFF';
  }
  const kcBtn = document.getElementById('setKillcam');
  if (kcBtn) {
    kcBtn.classList.toggle('on', killcam);
    kcBtn.setAttribute('aria-pressed', String(killcam));
    const v = document.getElementById('valKillcam');
    if (v) v.textContent = killcam ? 'ON' : 'OFF';
  }
  const voiceBtn = document.getElementById('setVoiceLines');
  if (voiceBtn) {
    voiceBtn.classList.toggle('on', voiceLines);
    voiceBtn.setAttribute('aria-pressed', String(voiceLines));
    const v = document.getElementById('valVoiceLines');
    if (v) v.textContent = voiceLines ? 'ON' : 'OFF';
  }
  const packBtn = document.getElementById('setVoicePack');
  if (packBtn) {
    packBtn.classList.toggle('on', voicePack);
    packBtn.setAttribute('aria-pressed', String(voicePack));
    const v = document.getElementById('valVoicePack');
    if (v) v.textContent = voicePack ? 'HD' : 'OFF';
  }
  const pickRow = document.querySelector('.voice-pick-row');
  if (pickRow) pickRow.classList.toggle('hidden', voicePack);
}
applyHudPrefs();

const voiceSelectEl = document.getElementById('voiceSelect');
function refreshVoiceOptions() {
  if (!voiceSelectEl) return;
  const list = voice.listVoices();
  const current = profile.hudPrefs.voiceName || '';
  const currentName = voice.getCurrentVoiceName();
  voiceSelectEl.innerHTML = '';
  const auto = document.createElement('option');
  auto.value = '';
  auto.textContent = list.length
    ? `Auto — ${currentName || 'best available'}`
    : 'System default';
  voiceSelectEl.appendChild(auto);
  for (const v of list) {
    const opt = document.createElement('option');
    opt.value = v.name;
    opt.textContent = `${v.name} • ${v.lang}${v.natural ? ' ★' : ''}`;
    voiceSelectEl.appendChild(opt);
  }
  voiceSelectEl.value = current;
  voiceSelectEl.disabled = !list.length;
}
voice.onChange(refreshVoiceOptions);

voiceSelectEl?.addEventListener('change', () => {
  profile.hudPrefs.voiceName = voiceSelectEl.value || '';
  saveProfile();
  voice.setPreferredVoice(profile.hudPrefs.voiceName);
  voice.setProfile(profile.name, profile.avatar);
  if (profile.hudPrefs.voiceLines !== false) {
    voice.speak('Voice ready.', { interrupt: true });
  }
});
document.getElementById('btnVoiceTest')?.addEventListener('click', () => {
  voice.setEnabled(profile.hudPrefs.voiceLines !== false);
  voice.setPreferredVoice(profile.hudPrefs.voiceName || '');
  voice.setProfile(profile.name, profile.avatar);
  voice.test();
});
refreshVoiceOptions();

const bindPrefRange = (id, key) => {
  document.getElementById(id)?.addEventListener('input', (e) => {
    profile.hudPrefs[key] = Number(e.target.value);
    saveProfile();
    applyHudPrefs();
  });
};
bindPrefRange('setBtnScale', 'btnScale');
bindPrefRange('custBtnScale', 'btnScale');
bindPrefRange('setHudOpacity', 'opacity');
bindPrefRange('setLeftStickRadius', 'leftStickRadius');
bindPrefRange('custLeftRad', 'leftStickRadius');
bindPrefRange('setRightStickRadius', 'rightStickRadius');
bindPrefRange('custRightRad', 'rightStickRadius');
bindPrefRange('setShakeScale', 'shakeScale');
bindPrefRange('setKillfeedScale', 'killfeedScale');

document.getElementById('setHudSize')?.addEventListener('input', (e) => {
  profile.hudPrefs.hudSize = Math.max(0.8, Math.min(1.25, Number(e.target.value) || 1));
  saveProfile();
  syncLandscapeStage();
  applyHudPrefs();
});

document.getElementById('setGraphicsQuality')?.addEventListener('change', (e) => {
  const val = ['low', 'high', 'auto'].includes(e.target.value) ? e.target.value : 'auto';
  profile.hudPrefs.graphics = val;
  saveProfile();
  applyHudPrefs();
  showProgressToast(val === 'low' ? '⚡ GRAPHICS: LOW' : val === 'high' ? '✨ GRAPHICS: HIGH' : '⚙ GRAPHICS: AUTO');
});

document.getElementById('setGraphicsEngine')?.addEventListener('change', (e) => {
  const val = ['auto', 'gpu', '2d'].includes(e.target.value) ? e.target.value : 'auto';
  try { localStorage.setItem('mm_gfx_engine', val); } catch { /* ignore */ }
  const ev = document.getElementById('valGraphicsEngine');
  if (ev) ev.textContent = val.toUpperCase();
  showProgressToast(val === '2d' ? '🛡 SAFE 2D RENDERER' : val === 'gpu' ? '✨ GPU RENDERER' : '⚙ ENGINE: AUTO');
  // The renderer is created once at boot, so reload to switch cleanly.
  setTimeout(() => { try { location.reload(); } catch { /* ignore */ } }, 500);
});

document.getElementById('setDamageNumbers')?.addEventListener('click', () => {
  profile.hudPrefs.damageNumbers = !(profile.hudPrefs.damageNumbers !== false);
  saveProfile();
  applyHudPrefs();
});
document.getElementById('setHitmarkerSound')?.addEventListener('click', () => {
  profile.hudPrefs.hitmarkerSound = !(profile.hudPrefs.hitmarkerSound !== false);
  saveProfile();
  applyHudPrefs();
});
document.getElementById('setKillcam')?.addEventListener('click', () => {
  profile.hudPrefs.killcam = !(profile.hudPrefs.killcam !== false);
  saveProfile();
  applyHudPrefs();
});
document.getElementById('setVoiceLines')?.addEventListener('click', () => {
  profile.hudPrefs.voiceLines = !(profile.hudPrefs.voiceLines !== false);
  saveProfile();
  applyHudPrefs();
  if (profile.hudPrefs.voiceLines !== false) {
    voice.test();
  }
});
document.getElementById('setVoicePack')?.addEventListener('click', () => {
  profile.hudPrefs.voicePack = !(profile.hudPrefs.voicePack !== false);
  saveProfile();
  applyHudPrefs();
  if (profile.hudPrefs.voiceLines !== false) {
    voice.test();
  }
});

const unlockVoice = () => voice.unlock();
window.addEventListener('pointerdown', unlockVoice, { once: true, passive: true });
window.addEventListener('keydown', unlockVoice, { once: true });

const settingsTabs = document.getElementById('settingsTabs');
settingsTabs?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-tab]');
  if (!btn) return;
  settingsTabs.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
  document.querySelectorAll('#settingsOverlay .settings-pane').forEach((pane) => {
    pane.classList.toggle('hidden', pane.dataset.pane !== btn.dataset.tab);
  });
});

const openSettings = (from) => {
  customizeReturnScreen = from;
  applyHudPrefs();
  syncCustomMusicLabels();
  settingsOverlay.classList.remove('hidden');
};

function syncCustomMusicLabels() {
  const names = sfx.getCustomTrackNames();
  const menuLbl = document.getElementById('customMenuMusicName');
  const battleLbl = document.getElementById('customBattleMusicName');
  if (menuLbl) menuLbl.textContent = names.menu || 'Default (CC0 EDM)';
  if (battleLbl) battleLbl.textContent = names.battle || 'Default (CC0 Combat)';
}

sfx.loadSavedCustomMusic().then(syncCustomMusicLabels).catch(() => {});

document.getElementById('customMenuMusicInput')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (file) {
    await sfx.setCustomMusicFile('menu', file);
    syncCustomMusicLabels();
  }
  e.target.value = '';
});
document.getElementById('customBattleMusicInput')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (file) {
    await sfx.setCustomMusicFile('battle', file);
    syncCustomMusicLabels();
  }
  e.target.value = '';
});
document.getElementById('btnClearMenuMusic')?.addEventListener('click', async () => {
  await sfx.clearCustomMusic('menu');
  syncCustomMusicLabels();
});
document.getElementById('btnClearBattleMusic')?.addEventListener('click', async () => {
  await sfx.clearCustomMusic('battle');
  syncCustomMusicLabels();
});
document.getElementById('btnProgress')?.addEventListener('click', () => {
  sfx.ensureContext();
  sfx.playUiClick();
  renderProgress();
  document.getElementById('progressOverlay')?.classList.remove('hidden');
});
document.getElementById('btnProgressClose')?.addEventListener('click', () => {
  document.getElementById('progressOverlay')?.classList.add('hidden');
});
document.getElementById('progressOverlay')?.addEventListener('click', (e) => {
  if (e.target.id === 'progressOverlay') e.target.classList.add('hidden');
});
document.getElementById('missionList')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-claim]');
  if (!btn || btn.disabled) return;
  claimMission(btn.dataset.claim);
});
document.getElementById('seasonTrack')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-season]');
  if (!btn || btn.disabled) return;
  claimSeasonTier(Number(btn.dataset.season));
});
document.getElementById('btnSaveExport')?.addEventListener('click', () => {
  showSaveCode(buildSaveCode());
  sfx.playUiClick();
  showProgressToast('☁ Save ready — copy the code or download the file');
});
document.getElementById('btnSaveCopy')?.addEventListener('click', () => { sfx.playUiClick(); copySaveCode(); });
document.getElementById('btnSaveDownload')?.addEventListener('click', () => { sfx.playUiClick(); downloadSaveCode(); });
document.getElementById('btnSaveImport')?.addEventListener('click', () => { sfx.playUiClick(); importSaveCode(); });
document.getElementById('btnSpectatePrev')?.addEventListener('click', (e) => {
  e.stopPropagation();
  game.cycleSpectate(-1);
});
document.getElementById('btnSpectateNext')?.addEventListener('click', (e) => {
  e.stopPropagation();
  game.cycleSpectate(1);
});
window.addEventListener('keydown', (e) => {
  if (!game || game.state !== 'playing' || game.player?.alive) return;
  if (e.code === 'KeyV' || e.code === 'ArrowRight') {
    e.preventDefault();
    game.cycleSpectate(1);
  } else if (e.code === 'KeyB' || e.code === 'ArrowLeft') {
    e.preventDefault();
    game.cycleSpectate(-1);
  }
});
document.getElementById('saveFileInput')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    showSaveCode(text.trim());
    showProgressToast('📂 Save file loaded — press IMPORT');
  } catch {
    showProgressToast('⚠ Could not read save file');
  }
  e.target.value = '';
});
document.getElementById('btnHomeSettings')?.addEventListener('click', () => openSettings('menu'));
document.getElementById('btnPauseSettings')?.addEventListener('click', () => {
  pauseOverlay.classList.add('hidden');
  openSettings('playing');
});
document.getElementById('btnCloseSettings')?.addEventListener('click', () => {
  settingsOverlay.classList.add('hidden');
  if (customizeReturnScreen === 'playing' && game.state === 'paused') {
    pauseOverlay.classList.remove('hidden');
  }
});
document.getElementById('btnResetHudLayout')?.addEventListener('click', () => {
  profile.hudPrefs.buttons = {};
  profile.hudPrefs.leftStick = null;
  profile.hudPrefs.rightStick = null;
  saveProfile();
  applyHudPrefs();
});

function setCustomizeHudMode(active) {
  isCustomizingHud = active;
  game.previewSticks = active;
  hudCustomizeBar.classList.toggle('hidden', !active);
  document.getElementById('custLeftStick')?.classList.toggle('hidden', !active);
  document.getElementById('custRightStick')?.classList.toggle('hidden', !active);
  if (active) {
    settingsOverlay.classList.add('hidden');
    pauseOverlay.classList.add('hidden');
    menuOverlay.classList.add('hidden');
    hud.classList.remove('hidden');
    touchActions.classList.remove('hidden');
    tPickup.classList.remove('hidden');
    applyHudPrefs();
    document.querySelectorAll('#touchActions .t-btn').forEach((b) => b.classList.add('customizing'));
  } else {
    document.querySelectorAll('#touchActions .t-btn').forEach((b) => b.classList.remove('customizing'));
    if (game.state === 'menu') {
      hud.classList.add('hidden');
      menuOverlay.classList.remove('hidden');
    } else {
      syncTouchVisibility();
      if (game.state === 'paused') pauseOverlay.classList.remove('hidden');
    }
  }
}

document.getElementById('btnStartCustomizeHud')?.addEventListener('click', () => setCustomizeHudMode(true));
document.getElementById('btnCustSave')?.addEventListener('click', () => {
  saveProfile();
  setCustomizeHudMode(false);
});
document.getElementById('btnCustReset')?.addEventListener('click', () => {
  profile.hudPrefs.buttons = {};
  profile.hudPrefs.leftStick = null;
  profile.hudPrefs.rightStick = null;
  saveProfile();
  applyHudPrefs();
});

// Drag & drop HUD touch buttons AND Left/Right Joysticks when Customizing
let dragBtn = null;
let dragKind = null; // 'btn' | 'leftStick' | 'rightStick'
let dragOffX = 0;
let dragOffY = 0;
document.querySelectorAll('#touchActions .t-btn').forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    if (!isCustomizingHud) return;
    e.preventDefault();
    e.stopPropagation();
    dragBtn = btn;
    dragKind = 'btn';
    const pt = toHudCoords(e.clientX, e.clientY);
    dragOffX = pt.x - btn.offsetLeft;
    dragOffY = pt.y - btn.offsetTop;
  });
});
['custLeftStick', 'custRightStick'].forEach((id) => {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('pointerdown', (e) => {
    if (!isCustomizingHud) return;
    e.preventDefault();
    e.stopPropagation();
    dragBtn = el;
    dragKind = id === 'custLeftStick' ? 'leftStick' : 'rightStick';
    const pt = toHudCoords(e.clientX, e.clientY);
    const r = el.offsetWidth * 0.5;
    dragOffX = pt.x - (el.offsetLeft + r);
    dragOffY = pt.y - (el.offsetTop + r);
  });
});
window.addEventListener('pointermove', (e) => {
  if (!isCustomizingHud || !dragBtn) return;
  const pt = toHudCoords(e.clientX, e.clientY);
  const w = renderer.viewW || 960;
  const h = renderer.viewH || 540;
  if (dragKind === 'btn') {
    const nx = Math.max(8, Math.min(w - 56, Math.round(pt.x - dragOffX)));
    const ny = Math.max(48, Math.min(h - 52, Math.round(pt.y - dragOffY)));
    profile.hudPrefs.buttons[dragBtn.id] = { x: nx, y: ny };
  } else {
    const r = dragBtn.offsetWidth * 0.5;
    const cx = Math.max(r + 6, Math.min(w - r - 6, pt.x - dragOffX));
    const cy = Math.max(r + 48, Math.min(h - r - 6, pt.y - dragOffY));
    profile.hudPrefs[dragKind] = { x: cx / w, y: cy / h };
  }
  applyHudPrefs();
});
window.addEventListener('pointerup', () => {
  dragBtn = null;
  dragKind = null;
});

// ================= SECRET HIDDEN MOD VAULT (5x Tap Logo or Timer) =================
const secretWpnSel = document.getElementById('secretWeaponSelect');
if (secretWpnSel) {
  Object.values(WEAPONS).forEach((w) => {
    const opt = document.createElement('option');
    opt.value = w.id;
    opt.textContent = `${w.name} (${w.category})`;
    secretWpnSel.appendChild(opt);
  });
}

function openSecretModVault() {
  syncModButtons();
  const zBoost = String(profile.mods.zoomBoost || 1);
  document.querySelectorAll('#secretZoomSeg button').forEach((b) => {
    b.classList.toggle('active', b.dataset.zoom === zBoost);
  });
  const tgtSel = document.getElementById('secretTargetSelect');
  if (tgtSel) {
    tgtSel.innerHTML = '<option value="">Custom Name Only</option>';
    for (const s of game.soldiers || []) {
      if (s.isPlayer) continue;
      const opt = document.createElement('option');
      opt.value = String(s.id);
      opt.textContent = `Copy: ${s.name}`;
      tgtSel.appendChild(opt);
    }
  }
  if (game.state === 'playing') game.state = 'paused';
  secretModOverlay.classList.remove('hidden');
}

function bindSecretFiveTap(el) {
  if (!el) return;
  let taps = 0;
  let resetTimer = null;
  el.addEventListener('click', () => {
    taps++;
    if (resetTimer) clearTimeout(resetTimer);
    if (taps >= 5) {
      taps = 0;
      openSecretModVault();
      return;
    }
    resetTimer = setTimeout(() => { taps = 0; }, 2000);
  });
}
bindSecretFiveTap(document.getElementById('secretLogoTrigger'));
bindSecretFiveTap(document.getElementById('modeBadge'));

document.getElementById('btnCloseSecretMod')?.addEventListener('click', () => {
  secretModOverlay.classList.add('hidden');
  if (game.state === 'paused' && pauseOverlay.classList.contains('hidden')) {
    game.state = 'playing';
  }
});

document.querySelectorAll('#secretZoomSeg button').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#secretZoomSeg button').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    profile.mods.zoomBoost = Number(btn.dataset.zoom) || 1;
    saveProfile();
    game.setMods(profile.mods);
  });
});

document.getElementById('btnSecretEquipWpn')?.addEventListener('click', () => {
  const id = secretWpnSel.value;
  if (game.player) {
    game.equipCustomWeapon(id);
  } else {
    profile.starter = id;
    saveProfile();
    syncHomeRankCard();
  }
});

document.getElementById('btnSecretApplySpoof')?.addEventListener('click', () => {
  const tgtId = document.getElementById('secretTargetSelect').value;
  const customNm = document.getElementById('secretSpoofName').value.trim();
  const targetSoldier = tgtId ? game.soldiers.find((s) => String(s.id) === tgtId) : null;
  const nextName = customNm || targetSoldier?.name || profile.name;
  const nextAvatar = targetSoldier?.avatar
    ? { ...targetSoldier.avatar, cosmetics: { ...profile.avatar.cosmetics } }
    : null;
  profile.name = nextName.slice(0, 14);
  if (nextAvatar) profile.avatar = nextAvatar;
  avatarNameInput.value = profile.name;
  if (multiNameInput) multiNameInput.value = profile.name;
  saveProfile();
  syncHomeRankCard();
  game.impersonateSoldier(profile.name, nextAvatar);
});

let resumeInProgress = false;
function syncPauseQuick() {
  const musicBtn = document.getElementById('btnPauseMusic');
  const sfxBtn = document.getElementById('btnPauseSfx');
  const shakeBtn = document.getElementById('btnPauseShake');
  if (musicBtn) {
    musicBtn.classList.toggle('on', sfx.musicEnabled && !sfx.muted);
    musicBtn.classList.toggle('off', !sfx.musicEnabled || sfx.muted);
  }
  if (sfxBtn) {
    sfxBtn.classList.toggle('on', !sfx.muted);
    sfxBtn.classList.toggle('off', sfx.muted);
  }
  if (shakeBtn) {
    const shake = Number(profile.hudPrefs?.shakeScale ?? 1) || 0;
    shakeBtn.classList.toggle('on', shake > 0);
    shakeBtn.classList.toggle('off', shake <= 0);
    shakeBtn.textContent = shake > 0 ? '📳 Shake' : '🔇 Shake';
  }
}

function openPauseMenu() {
  if (game.state === 'playing') {
    game.state = 'paused';
    const stats = document.getElementById('pauseQuickStats');
    if (stats) {
      const p = game.player;
      stats.innerHTML = `<span>K ${p?.kills || 0}</span><span>D ${p?.deaths || 0}</span><span>STREAK ${p?.streak || 0}</span><span>${['tdm', 'domination', 'ctf'].includes(game.mode) ? 'TEAM' : (MODE_LABELS[game.mode] || game.mode.toUpperCase())}</span>`;
    }
    document.getElementById('quitConfirm')?.classList.add('hidden');
    syncPauseQuick();
    pauseOverlay.classList.remove('hidden');
  }
}
document.getElementById('btnPause').addEventListener('click', openPauseMenu);

document.getElementById('btnResume').addEventListener('click', () => {
  if (resumeInProgress) return;
  resumeInProgress = true;
  pauseOverlay.classList.add('hidden');
  document.getElementById('quitConfirm')?.classList.add('hidden');
  const overlay = document.getElementById('resumeCountdown');
  const num = document.getElementById('resumeCountdownNum');
  overlay?.classList.remove('hidden');
  let n = 3;
  const tick = () => {
    if (num) {
      num.textContent = String(n);
      num.style.animation = 'none';
      void num.offsetWidth;
      num.style.animation = 'countPulse 0.9s ease-out both';
    }
    n -= 1;
    if (n >= 0) {
      setTimeout(tick, 430);
    } else {
      setTimeout(() => {
        overlay?.classList.add('hidden');
        game.state = 'playing';
        resumeInProgress = false;
      }, 320);
    }
  };
  tick();
});

document.getElementById('btnPauseMusic')?.addEventListener('click', () => {
  toggleMusic();
  syncPauseQuick();
});
document.getElementById('btnPauseSfx')?.addEventListener('click', () => {
  toggleMute();
  syncPauseQuick();
});
document.getElementById('btnPauseShake')?.addEventListener('click', () => {
  const cur = Number(profile.hudPrefs?.shakeScale ?? 1) || 0;
  profile.hudPrefs.shakeScale = cur > 0 ? 0 : 1;
  saveProfile();
  applyHudPrefs();
  syncPauseQuick();
});

const toggleMusic = () => {
  sfx.ensureContext();
  const next = !sfx.musicEnabled;
  sfx.setMusicEnabled(next);
  document.getElementById('btnMenuMusic').classList.toggle('off', !next);
  document.getElementById('btnMenuMusic').style.opacity = next ? '1' : '0.45';
  document.getElementById('btnHudMusic').innerHTML = '<img class="hud-ico" src="assets/custom/icons/music.png" alt="" />';
  document.getElementById('btnHudMusic').style.opacity = next ? '1' : '0.5';
};
document.getElementById('btnMenuMusic')?.addEventListener('click', toggleMusic);
document.getElementById('btnHudMusic')?.addEventListener('click', toggleMusic);

// ================= IN-GAME CHAT SYSTEM =================
const chatFeedEl = document.getElementById('chatFeed');
const chatDrawer = document.getElementById('chatDrawer');
const chatInputEl = document.getElementById('chatInput');

function pushChatMessage(name, text, peerId = null) {
  if (!text) return;
  sfx.playChatChime();
  game.showChatBubble(name, text, peerId);
  if (!chatFeedEl) return;
  const line = document.createElement('div');
  line.className = 'chat-msg-line';
  line.innerHTML = `<strong>${escapeHtml(name)}:</strong> ${escapeHtml(text)}`;
  chatFeedEl.appendChild(line);
  while (chatFeedEl.children.length > 4) chatFeedEl.removeChild(chatFeedEl.firstChild);
  setTimeout(() => { line.remove(); }, 5500);
}

function sendPlayerChat(text, quick = false) {
  const clean = String(text || '').trim().slice(0, 60);
  if (!clean) return;
  const myName = game.player?.name || profile.name || 'Commando';
  pushChatMessage(myName, clean, roomNet.localPeerId);
  voice.chat(clean, { quick });
  if (game.netMode !== 'local') {
    roomNet.sendChat(myName, clean);
  }
  chatDrawer?.classList.add('hidden');
}

document.getElementById('btnHudChat')?.addEventListener('click', (e) => {
  e.stopPropagation();
  chatDrawer?.classList.toggle('hidden');
  if (!chatDrawer?.classList.contains('hidden')) {
    chatInputEl?.focus();
  }
});
document.querySelectorAll('.chat-chip').forEach((chip) => {
  chip.addEventListener('click', () => sendPlayerChat(chip.dataset.msg, true));
});
document.getElementById('btnChatSend')?.addEventListener('click', () => {
  sendPlayerChat(chatInputEl?.value);
  if (chatInputEl) chatInputEl.value = '';
});
chatInputEl?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    sendPlayerChat(chatInputEl.value);
    chatInputEl.value = '';
  }
});
document.getElementById('btnQuit').addEventListener('click', () => {
  document.getElementById('quitConfirm')?.classList.toggle('hidden');
});
document.getElementById('btnQuitCancel')?.addEventListener('click', () => {
  document.getElementById('quitConfirm')?.classList.add('hidden');
});
document.getElementById('btnQuitConfirm')?.addEventListener('click', () => {
  document.getElementById('quitConfirm')?.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  hud.classList.add('hidden');
  game.state = 'menu';
  if (game.netMode !== 'local') roomNet.disconnect();
  menuOverlay.classList.remove('hidden');
  sfx.setMenuMusic(true);
  showScreen('home');
});
document.getElementById('btnEndLobby').addEventListener('click', () => {
  endOverlay.classList.add('hidden');
  game.state = 'menu';
  if (game.netMode !== 'local') roomNet.disconnect();
  menuOverlay.classList.remove('hidden');
  sfx.setMenuMusic(true);
  showScreen('home');
});

const toggleMute = () => {
  const next = !sfx.muted;
  sfx.setMuted(next);
  if (next) voice.stop();
  document.getElementById('btnMute').innerHTML = `<img class="hud-ico" src="assets/custom/icons/${next ? 'mute' : 'sound'}.png" alt="" />`;
  document.getElementById('btnMenuMute').innerHTML = `<img class="mm-tool-ico" src="assets/custom/icons/${next ? 'mute' : 'sound'}.png" alt="" />`;
};
document.getElementById('btnMute').addEventListener('click', toggleMute);
document.getElementById('btnMenuMute').addEventListener('click', toggleMute);

document.getElementById('btnCtrlMode').addEventListener('click', () => {
  const next = game.useTouchControls ? 'pc' : 'touch';
  selectedCtrl = next;
  game.setControlMode(next);
  syncTouchVisibility();
});

// Top HUD Buttons
document.getElementById('btnWeapon').addEventListener('click', () => { game.input.wantSwitch = true; });
document.getElementById('btnReloadTop').addEventListener('click', () => { game.input.wantReload = true; });
document.getElementById('btnNade').addEventListener('click', () => { game.input.wantCycleNade = true; });
document.getElementById('btnZoom').addEventListener('click', () => { game.input.wantZoom = true; });
pickupPrompt.addEventListener('click', () => { game.input.wantPickup = true; });

const bindTouchBtn = (id, fn) => {
  const el = document.getElementById(id);
  if (!el) return;
  let lastTouchTs = 0;
  el.addEventListener('touchstart', (e) => {
    if (isCustomizingHud) return;
    lastTouchTs = Date.now();
    e.preventDefault();
    e.stopPropagation();
    sfx.ensureContext();
    fn();
  }, { passive: false });
  el.addEventListener('click', (e) => {
    if (isCustomizingHud) return;
    if (Date.now() - lastTouchTs < 480) return;
    e.stopPropagation();
    fn();
  });
};
bindTouchBtn('tPickup', () => { game.input.wantPickup = true; });
bindTouchBtn('tZoom', () => { game.input.wantZoom = true; });
bindTouchBtn('tReload', () => { game.input.wantReload = true; });
bindTouchBtn('tSwap', () => { game.input.wantSwitch = true; });
bindTouchBtn('tCycleNade', () => { game.input.wantCycleNade = true; });
bindTouchBtn('tNade', () => { game.input.wantGrenade = true; });
bindTouchBtn('tMelee', () => { game.input.wantMelee = true; });

// Hold-to-jet button so mobile players do not need to discover the
// "push the left stick up" gesture (especially with Unlimited Nitro).
const tJetBtn = document.getElementById('tJet');
if (tJetBtn) {
  const setTouchJet = (on) => {
    game.input.touchJet = Boolean(on);
    tJetBtn.classList.toggle('active', Boolean(on));
  };
  tJetBtn.addEventListener('touchstart', (e) => {
    if (isCustomizingHud) return;
    e.preventDefault();
    e.stopPropagation();
    sfx.ensureContext();
    setTouchJet(true);
  }, { passive: false });
  const release = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setTouchJet(false);
  };
  tJetBtn.addEventListener('touchend', release, { passive: false });
  tJetBtn.addEventListener('touchcancel', release, { passive: false });
}
const tCrouchBtn = document.getElementById('tCrouch');
if (tCrouchBtn) {
  let lastCrouchTs = 0;
  const toggleTouchCrouch = () => {
    game.input.touchCrouch = !game.input.touchCrouch;
    tCrouchBtn.classList.toggle('active', game.input.touchCrouch);
  };
  tCrouchBtn.addEventListener('touchstart', (e) => {
    if (isCustomizingHud) return;
    lastCrouchTs = Date.now();
    e.preventDefault();
    e.stopPropagation();
    toggleTouchCrouch();
  }, { passive: false });
  tCrouchBtn.addEventListener('click', (e) => {
    if (isCustomizingHud) return;
    if (Date.now() - lastCrouchTs < 480) return;
    e.stopPropagation();
    toggleTouchCrouch();
  });
}

// Keyboard & Mouse
window.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  game.input.keys.add(e.code);
  if (e.code === 'KeyE') game.input.wantPickup = true;
  if (e.code === 'KeyQ') game.input.wantSwitch = true;
  if (e.code === 'KeyR') game.input.wantReload = true;
  if (e.code === 'KeyF') game.input.wantMelee = true;
  if (e.code === 'KeyG') game.input.wantGrenade = true;
  if (e.code === 'KeyC' || e.code === 'Tab') {
    e.preventDefault();
    game.input.wantCycleNade = true;
  }
  if (e.code === 'KeyZ') game.input.wantZoom = true;
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (game.state === 'playing') {
      game.state = 'paused';
      pauseOverlay.classList.remove('hidden');
    } else if (game.state === 'paused') {
      pauseOverlay.classList.add('hidden');
      game.state = 'playing';
    }
  }
});

window.addEventListener('keyup', (e) => {
  game.input.keys.delete(e.code);
});

canvas.addEventListener('mousemove', (e) => {
  const pt = toStageCoords(e.clientX, e.clientY);
  game.input.mouseX = pt.x;
  game.input.mouseY = pt.y;
});

canvas.addEventListener('mousedown', (e) => {
  sfx.ensureContext();
  const pt = toStageCoords(e.clientX, e.clientY);
  game.input.mouseX = pt.x;
  game.input.mouseY = pt.y;
  if (e.button === 0) game.input.mouseDown = true;
  if (e.button === 2) game.input.rightMouseDown = true;
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) game.input.mouseDown = false;
  if (e.button === 2) game.input.rightMouseDown = false;
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', () => {
  if (game.state === 'playing') game.input.wantZoom = true;
}, { passive: true });

// Dual Virtual Joystick Touch Handler (Landscape-aware)
canvas.addEventListener('touchstart', (e) => {
  if (game.state !== 'playing') return;
  sfx.ensureContext();
  if (selectedCtrl === 'auto' && !game.useTouchControls) {
    game.setControlMode('touch');
    syncTouchVisibility();
  }
  e.preventDefault();
  const w = renderer.viewW || 960;
  const h = renderer.viewH || 540;
  const lx = game.hudPrefs?.leftStick ? game.hudPrefs.leftStick.x * w : 96;
  const ly = game.hudPrefs?.leftStick ? game.hudPrefs.leftStick.y * h : h - 98;
  const rx = game.hudPrefs?.rightStick ? game.hudPrefs.rightStick.x * w : w - 96;
  const ry = game.hudPrefs?.rightStick ? game.hudPrefs.rightStick.y * h : h - 98;
  for (const t of e.changedTouches) {
    const pt = toStageCoords(t.clientX, t.clientY);
    const dL = Math.hypot(pt.x - lx, pt.y - ly);
    const dR = Math.hypot(pt.x - rx, pt.y - ry);
    const pickLeft = dL <= dR;
    if (pickLeft && !game.touch.left.active) {
      const L = game.touch.left;
      L.id = t.identifier;
      L.active = true;
      L.baseX = pt.x;
      L.baseY = pt.y;
      L.curX = pt.x;
      L.curY = pt.y;
      L.dx = 0;
      L.dy = 0;
    } else if (!pickLeft && !game.touch.right.active) {
      const R = game.touch.right;
      R.id = t.identifier;
      R.active = true;
      R.baseX = pt.x;
      R.baseY = pt.y;
      R.curX = pt.x;
      R.curY = pt.y;
      R.dx = 0;
      R.dy = 0;
    }
  }
}, { passive: false });

canvas.addEventListener('touchmove', (e) => {
  if (game.state !== 'playing') return;
  e.preventDefault();
  for (const t of e.changedTouches) {
    const pt = toStageCoords(t.clientX, t.clientY);
    for (const st of [game.touch.left, game.touch.right]) {
      if (st.active && st.id === t.identifier) {
        const vx = pt.x - st.baseX;
        const vy = pt.y - st.baseY;
        const dist = Math.hypot(vx, vy);
        const clamped = Math.min(dist, st.maxR);
        const ang = Math.atan2(vy, vx);
        st.curX = st.baseX + Math.cos(ang) * clamped;
        st.curY = st.baseY + Math.sin(ang) * clamped;
        st.dx = (st.curX - st.baseX) / st.maxR;
        st.dy = (st.curY - st.baseY) / st.maxR;
      }
    }
  }
}, { passive: false });

const endTouch = (e) => {
  for (const t of e.changedTouches) {
    for (const st of [game.touch.left, game.touch.right]) {
      if (st.active && st.id === t.identifier) {
        st.active = false;
        st.id = null;
        st.dx = 0;
        st.dy = 0;
      }
    }
  }
};
window.addEventListener('touchend', endTouch);
window.addEventListener('touchcancel', endTouch);

// Main 60fps loop
let lastTime = performance.now();
let fpsFrames = 0;
let fpsStart = performance.now();
let slowSeconds = 0;
let slowLowSeconds = 0;
let lastWasPlaying = false;
function adaptQuality(now) {
  if (game.state !== 'playing') {
    fpsFrames = 0;
    fpsStart = now;
    slowSeconds = 0;
    slowLowSeconds = 0;
    lastWasPlaying = false;
    return;
  }
  if (!lastWasPlaying) {
    lastWasPlaying = true;
    fpsFrames = 0;
    fpsStart = now;
    slowSeconds = 0;
    slowLowSeconds = 0;
    return;
  }
  fpsFrames++;
  const span = now - fpsStart;
  if (span < 1000) return;
  const fps = (fpsFrames * 1000) / span;
  fpsFrames = 0;
  fpsStart = now;
  if (renderer.qualityMode && renderer.qualityMode !== 'auto') return;
  if (fps < 50) slowSeconds++;
  else slowSeconds = 0;
  if (slowSeconds >= 2 && !renderer.lowFx) {
    renderer.setLowFx(true);
    game.lowFx = true;
    showProgressToast('⚡ PERFORMANCE MODE ON');
  }
  // Still slow with the light effect set: render the world at a lower
  // internal resolution too. The HUD stays full resolution.
  if (renderer.lowFx && !renderer.minimumFx) {
    if (fps < 45) slowLowSeconds++;
    else slowLowSeconds = 0;
    if (slowLowSeconds >= 3) {
      renderer.setMinimumFx(true);
      game.lowFx = true;
      showProgressToast('⚡ LOW-END MODE ON');
    }
  }
}
function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  adaptQuality(now);
  if (game.state === 'menu') {
    game.elapsed += dt;
    renderLobbyPreviews(game.elapsed);
  } else {
    game.step(dt);
  }
  renderer.render(game);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
