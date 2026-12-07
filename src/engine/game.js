import { MAPS, WEAPONS } from '../data/gameData.js';
import { equippedCosmetic } from '../data/cosmetics.js';
import { sfx } from '../audio/sfx.js';
import {
  canSoldierStand,
  findClearPoint,
  hasLineOfSight,
  raycastMap,
  resolveMapCircle,
  resolveSoldierMap,
} from './physics.js';
import { createAIState, updateAIController } from './ai.js';

const BOT_NAMES = ['Sarge', 'Viper', 'Ghost', 'Blitz', 'Rambo', 'Shadow', 'Tank', 'Nova'];
const BOT_COLORS = [
  { body: '#d9483b', helmet: '#9e2a22' },
  { body: '#3b7dd9', helmet: '#255396' },
  { body: '#e08b2b', helmet: '#a15f14' },
  { body: '#8f4bd9', helmet: '#5d2996' },
  { body: '#2bb59e', helmet: '#1a7a6a' },
  { body: '#c44d8f', helmet: '#872c5f' },
  { body: '#7c8594', helmet: '#49505c' },
];

const NADE_ORDER = ['fragnade', 'gasnade', 'proxynade', 'empnade'];

// Global gun-damage tuning. Base weapon numbers stay untouched so every gun
// keeps its relative feel, but firearms hit ~30% harder and headshots deal a
// real bonus (previously headshots only changed the hitmarker/kill feed).
const GUN_DAMAGE_SCALE = 1.3;
const HEADSHOT_MULT = 1.6;
// Grenades, melee and the already-lethal rocket launchers keep their tuned
// numbers; everything bullet/saw based gets the global boost.
const NON_GUN_DAMAGE = new Set([
  'fragnade', 'gasnade', 'proxynade', 'empnade', 'airstrike', 'outofbounds',
  'rg6', 'smaw', 'melee', 'machete',
]);

// Team modes share friendly-fire rules, team scores and objective state.
const TEAM_MODES = new Set(['tdm', 'domination', 'ctf']);
const CTF_CAPTURE_LIMIT = 3;
const DOMINATION_SCORE_LIMIT = 150;

// Gun Game ladder: every elimination upgrades the killer one rung higher.
const GUN_GAME_LADDER = [
  'deagle', 'uzi', 'tec9', 'mp5', 'shotgun', 'ak47',
  'm16', 'tavor', 'm14', 'sawgun', 'xm8', 'minigun', 'm93ba',
];

function makeWeaponInstance(id) {
  const stats = WEAPONS[id] || WEAPONS.deagle;
  return {
    id,
    ammo: stats.startingAmmo ?? stats.ammoCapacity ?? 12,
    reserve: stats.startingReserve ?? stats.ammoReserve ?? 48,
    cooldown: 0,
    reloading: false,
    reloadTimer: 0,
  };
}

export class GameEngine {
  constructor(renderer, onHudUpdate, onMatchEnd) {
    this.renderer = renderer;
    this.onHudUpdate = onHudUpdate;
    this.onMatchEnd = onMatchEnd;

    this.state = 'menu'; // 'menu' | 'playing' | 'paused' | 'ended'
    this.mode = 'deathmatch';
    this.difficulty = 'veteran';
    this.botCount = 4;
    this.matchDuration = 180;
    this.killLimit = 20;

    this.map = MAPS[0];
    this.soldiers = [];
    this.player = null;
    this.pickups = [];
    this.projectiles = [];
    this.grenades = [];
    this.gasClouds = [];
    this.shells = [];
    this.particles = [];
    this.floatTexts = [];
    this.killFeed = [];

    this.elapsed = 0;
    this.timeLeft = 180;
    this.wave = 1;
    this.waveKills = 0;
    this.waveTarget = 4;
    this.waveSpawnCooldown = 0;
    this.shake = 0;
    this.hitmarkerTimer = 0;
    this.hitmarkerKind = 'hit';
    this.shakeScale = 1;
    this.lowFx = Boolean(renderer?.lowFx);
    this.showDamageNumbers = true;
    this.hitmarkerSound = true;
    this.damageDirs = [];
    this.heartbeatTimer = 0;
    this.finale = null;
    this.teamScores = { blue: 0, red: 0 };
    this.objectiveScore = { blue: 0, red: 0 };
    this.objectives = [];
    this.flags = [];
    this.teamBases = null;
    this.domTickTimer = 0;
    this.matchStats = null;
    this.hudSyncTimer = 0;
    this.streakBanner = null;
    this.firstBloodDone = false;
    this.killcam = null;
    this.spectateTargetId = null;
    this.killcamEnabled = true;
    this.mods = {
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
    };

    this.accumulator = 0;
    this.renderAlpha = 1;
    this.camera = { x: 400, y: 300, prevX: 400, prevY: 300, zoom: 1.0, prevZoom: 1.0, targetZoom: 1.0, zoomIdx: 0, zoomDir: 1 };

    // Multiplayer & buffered input state
    this.netMode = 'local'; // 'local' | 'host' | 'client'
    this.net = null;
    this.localPeerId = null;
    this.remoteInputs = new Map();
    this.netSnapTimer = 0;
    this.netInputTimer = 0;
    this.pickupBufferTimer = 0;

    const isTouchCapable = (typeof window !== 'undefined' && 'ontouchstart' in window) || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
    this.controlMode = 'auto'; // 'auto' | 'touch' | 'pc'
    this.useTouchControls = isTouchCapable;
    this.showWorldAim = true;

    this.input = {
      keys: new Set(),
      mouseX: window.innerWidth * 0.65,
      mouseY: window.innerHeight * 0.5,
      mouseDown: false,
      rightMouseDown: false,
      wantMelee: false,
      wantGrenade: false,
      wantCycleNade: false,
      wantSwitch: false,
      wantReload: false,
      wantPickup: false,
      wantZoom: false,
      touchCrouch: false,
      touchJet: false,
    };

    this.touch = {
      left: { id: null, active: false, baseX: 0, baseY: 0, curX: 0, curY: 0, maxR: 62, dx: 0, dy: 0 },
      right: { id: null, active: false, baseX: 0, baseY: 0, curX: 0, curY: 0, maxR: 68, dx: 0, dy: 0 },
      rightFiring: false,
      lastAimAngle: 0,
    };
  }

  setControlMode(mode) {
    this.controlMode = mode;
    if (mode === 'touch') this.useTouchControls = true;
    else if (mode === 'pc') this.useTouchControls = false;
    else this.useTouchControls = (typeof window !== 'undefined' && 'ontouchstart' in window) || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
  }

  setMods(nextMods) {
    this.mods = { ...this.mods, ...(nextMods || {}) };
    this.applyMods();
    this.emitHud();
  }

  // Keep the hidden mods authoritative: whenever unlimited ammo/nitro is on,
  // actually top up the player's current kit. This also runs after every
  // respawn and match start, so a saved toggle can never silently stop working.
  applyMods() {
    if (!this.player) return;
    if (this.mods.unlimitedNitro) this.player.fuel = this.player.maxFuel;
    if (this.mods.unlimitedAmmo) {
      for (const w of [...this.player.weapons, this.player.dualWeapon]) {
        if (!w) continue;
        const cap = WEAPONS[w.id]?.ammoCapacity || 0;
        if (cap > 0) {
          w.ammo = cap;
          w.reserve = Math.max(w.reserve || 0, cap);
        }
        w.reloading = false;
        w.reloadTimer = 0;
      }
    }
  }

  equipCustomWeapon(weaponId) {
    if (!WEAPONS[weaponId] || !this.player) return;
    const stats = WEAPONS[weaponId];
    if (stats.category === 'nade') {
      this.player.activeGrenade = weaponId;
      this.player.grenades[weaponId] = Math.max(5, this.player.grenades[weaponId] || 5);
    } else {
      this.player.weapons[this.player.activeSlot] = makeWeaponInstance(weaponId);
      this.player.dualWeapon = null;
      this.clampZoomToWeapon();
    }
    sfx.playPickup();
    this.emitHud();
  }

  impersonateSoldier(name, avatar) {
    const cleanName = (name || this.playerName || 'Commando').trim().slice(0, 14) || 'Commando';
    this.playerName = cleanName;
    if (avatar) this.playerAvatar = { ...this.playerAvatar, ...avatar };
    if (this.player) {
      this.player.name = cleanName;
      if (avatar) this.player.avatar = { ...this.player.avatar, ...avatar };
    }
    if (this.net) {
      this.net.updateProfile({ name: cleanName, avatar: this.playerAvatar });
    }
    this.emitHud();
  }

  findAutoAimTarget(s) {
    if (!s || !s.alive) return null;
    const maxRange = this.mods.longRange ? 2600 : 1200;
    let best = null;
    let bestDist = maxRange;
    for (const other of this.soldiers) {
      if (!other.alive || other.id === s.id) continue;
      if (this.isSameTeam(s, other)) continue;
      const d = Math.hypot(other.x - s.x, other.y - s.y);
      if (d > bestDist) continue;
      if (!this.mods.wallHack && !hasLineOfSight(this.map, s.x, s.y - 6, other.x, other.y - 6)) continue;
      bestDist = d;
      best = other;
    }
    return best;
  }

  isTeamMode(mode = this.mode) {
    return TEAM_MODES.has(mode);
  }

  resetMatchStats() {
    this.matchStats = { shots: 0, hits: 0, headshots: 0, damage: 0, weaponKills: {} };
  }

  setupObjectives() {
    this.objectives = [];
    this.flags = [];
    this.teamBases = null;
    this.objectiveScore = { blue: 0, red: 0 };
    this.domTickTimer = 0;
    if (!this.isTeamMode()) return;

    const tile = this.map.tileSize || 64;
    const worldW = this.map.width * tile;
    const worldH = this.map.height * tile;
    const spawns = (this.map.spawns || []).map((sp) => findClearPoint(this.map, sp.x, sp.y, 22));
    const left = spawns.reduce((a, b) => (b.x < a.x ? b : a), spawns[0] || { x: 120, y: worldH * 0.5 });
    const right = spawns.reduce((a, b) => (b.x > a.x ? b : a), spawns[0] || { x: worldW - 120, y: worldH * 0.5 });
    this.teamBases = {
      blue: { x: left.x, y: left.y },
      red: { x: right.x, y: right.y },
    };

    if (this.mode === 'domination') {
      const labels = ['ALPHA', 'BRAVO', 'CHARLIE'];
      [0.24, 0.5, 0.76].forEach((frac, idx) => {
        const point = findClearPoint(this.map, worldW * frac, worldH * 0.54, 26);
        this.objectives.push({
          id: idx,
          name: labels[idx],
          x: point.x,
          y: point.y,
          radius: Math.max(110, Math.min(168, worldW / 14)),
          owner: null,
          progress: 0,
          contested: false,
          presence: { blue: 0, red: 0 },
        });
      });
    } else if (this.mode === 'ctf') {
      this.flags = ['blue', 'red'].map((team) => {
        const base = this.teamBases[team];
        return {
          team,
          homeX: base.x,
          homeY: base.y,
          x: base.x,
          y: base.y,
          carrier: null,
          dropped: false,
          dropTimer: 0,
        };
      });
    }

    this.matchStats = null;
    this.resetMatchStats();
  }

  flagById(team) {
    return this.flags.find((f) => f.team === team) || null;
  }

  soldierById(id) {
    return this.soldiers.find((s) => s.id === id) || null;
  }

  dropFlag(flag, x, y) {
    if (!flag) return;
    const carrier = flag.carrier != null ? this.soldierById(flag.carrier) : null;
    if (carrier && carrier.carryingFlag === flag.team) carrier.carryingFlag = null;
    flag.carrier = null;
    flag.dropped = true;
    flag.dropTimer = 18;
    flag.x = x;
    flag.y = y;
    this.spawnFloatText(x, y - 42, `${flag.team.toUpperCase()} FLAG DROPPED`, flag.team === 'blue' ? '#93c5fd' : '#fca5a5');
  }

  returnFlag(flag, quiet = false) {
    if (!flag) return;
    const carrier = flag.carrier != null ? this.soldierById(flag.carrier) : null;
    if (carrier && carrier.carryingFlag === flag.team) carrier.carryingFlag = null;
    flag.carrier = null;
    flag.dropped = false;
    flag.dropTimer = 0;
    flag.x = flag.homeX;
    flag.y = flag.homeY;
    if (!quiet) {
      this.spawnFloatText(flag.x, flag.y - 42, `${flag.team.toUpperCase()} FLAG RETURNED`, flag.team === 'blue' ? '#93c5fd' : '#fca5a5');
    }
  }

  updateObjectives(dt) {
    if (this.mode === 'domination') {
      this.updateDomination(dt);
    } else if (this.mode === 'ctf') {
      this.updateCtf(dt);
    }
  }

  updateDomination(dt) {
    let scoring = 0;
    for (const zone of this.objectives) {
      let blue = 0;
      let red = 0;
      for (const s of this.soldiers) {
        if (!s.alive) continue;
        if (Math.hypot(s.x - zone.x, s.y - zone.y) <= zone.radius) {
          if (s.team === 'blue') blue++;
          else if (s.team === 'red') red++;
        }
      }
      zone.presence = { blue, red };
      zone.contested = blue > 0 && red > 0;
      if (blue > 0 && red === 0) {
        if (zone.owner === 'blue') zone.progress = 1;
        else zone.progress = Math.min(1, zone.progress + dt * (0.36 + Math.min(2, blue - 1) * 0.1));
        if (zone.progress >= 1) {
          if (zone.owner !== 'blue') this.spawnFloatText(zone.x, zone.y - 54, 'BLUE CAPTURED', '#93c5fd');
          zone.owner = 'blue';
        }
      } else if (red > 0 && blue === 0) {
        if (zone.owner === 'red') zone.progress = 1;
        else zone.progress = Math.min(1, zone.progress + dt * (0.36 + Math.min(2, red - 1) * 0.1));
        if (zone.progress >= 1) {
          if (zone.owner !== 'red') this.spawnFloatText(zone.x, zone.y - 54, 'RED CAPTURED', '#fca5a5');
          zone.owner = 'red';
        }
      } else if (blue === 0 && red === 0 && zone.owner) {
        zone.progress = Math.max(0, zone.progress - dt * 0.05);
        if (zone.progress <= 0) zone.owner = null;
      }
      if (zone.owner) scoring++;
    }
    if (scoring > 0) {
      this.domTickTimer -= dt;
      while (this.domTickTimer <= 0) {
        this.domTickTimer += 0.8;
        if (this.objectiveScore.blue >= this.killLimit || this.objectiveScore.red >= this.killLimit) break;
        for (const zone of this.objectives) {
          if (!zone.owner) continue;
          this.objectiveScore[zone.owner] = Math.min(this.killLimit, this.objectiveScore[zone.owner] + 1);
        }
      }
    } else {
      this.domTickTimer = 0;
    }
    this.teamScores = { ...this.objectiveScore };
  }

  updateCtf(dt) {
    const bases = this.teamBases;
    for (const flag of this.flags) {
      const carrier = flag.carrier != null ? this.soldierById(flag.carrier) : null;
      if (carrier && !carrier.alive) {
        this.dropFlag(flag, carrier.x, carrier.y);
      }
      if (flag.dropped) {
        flag.dropTimer = Math.max(0, flag.dropTimer - dt);
        if (flag.dropTimer <= 0) {
          this.returnFlag(flag, true);
          continue;
        }
        for (const s of this.soldiers) {
          if (!s.alive) continue;
          if (Math.hypot(s.x - flag.x, s.y - flag.y) > 38) continue;
          if (s.team === flag.team) {
            this.returnFlag(flag);
            break;
          }
          if (s.team && s.team !== flag.team && !s.carryingFlag) {
            flag.carrier = s.id;
            flag.dropped = false;
            s.carryingFlag = flag.team;
            this.spawnFloatText(s.x, s.y - 44, `${flag.team.toUpperCase()} FLAG TAKEN`, flag.team === 'blue' ? '#93c5fd' : '#fca5a5');
            break;
          }
        }
      } else if (flag.carrier == null) {
        for (const s of this.soldiers) {
          if (!s.alive || !s.team || s.team === flag.team || s.carryingFlag) continue;
          if (Math.hypot(s.x - flag.x, s.y - flag.y) <= 38) {
            flag.carrier = s.id;
            s.carryingFlag = flag.team;
            this.spawnFloatText(s.x, s.y - 44, `${flag.team.toUpperCase()} FLAG TAKEN`, flag.team === 'blue' ? '#93c5fd' : '#fca5a5');
            break;
          }
        }
      }

      const activeCarrier = flag.carrier != null ? this.soldierById(flag.carrier) : null;
      if (activeCarrier) {
        flag.x = activeCarrier.x;
        flag.y = activeCarrier.y;
      }
      if (activeCarrier && activeCarrier.team) {
        const ownFlag = this.flagById(activeCarrier.team);
        const ownBase = bases[activeCarrier.team];
        const ownFlagHome = ownFlag && ownFlag.carrier == null && !ownFlag.dropped;
        if (ownFlagHome && Math.hypot(activeCarrier.x - ownBase.x, activeCarrier.y - ownBase.y) <= 74) {
          this.objectiveScore[activeCarrier.team] = Math.min(this.killLimit, this.objectiveScore[activeCarrier.team] + 1);
          this.spawnFloatText(ownBase.x, ownBase.y - 60, `${activeCarrier.team.toUpperCase()} CAPTURED!`, activeCarrier.team === 'blue' ? '#93c5fd' : '#fca5a5');
          if (activeCarrier.isPlayer) this.streakBanner = { text: 'FLAG CAPTURED!', life: 2.0 };
          this.returnFlag(flag, true);
        }
      }
    }
    this.teamScores = { ...this.objectiveScore };
  }

  getBotObjective(bot) {
    if (!bot || !bot.team) return null;
    if (this.mode === 'domination') {
      let best = null;
      let bestScore = Infinity;
      for (const zone of this.objectives) {
        const d = Math.hypot(zone.x - bot.x, zone.y - bot.y);
        const score = (zone.owner === bot.team ? 260 : 0) + d;
        if (score < bestScore) {
          bestScore = score;
          best = zone;
        }
      }
      return best ? { x: best.x, y: best.y, kind: 'zone', id: best.id } : null;
    }
    if (this.mode === 'ctf') {
      if (bot.carryingFlag) {
        const base = this.teamBases?.[bot.team];
        return base ? { x: base.x, y: base.y, kind: 'capture' } : null;
      }
      const ownFlag = this.flagById(bot.team);
      if (ownFlag?.dropped) {
        return { x: ownFlag.x, y: ownFlag.y, kind: 'return' };
      }
      const enemyFlag = this.flags.find((f) => f.team !== bot.team);
      if (enemyFlag) {
        if (enemyFlag.carrier != null) {
          const carrier = this.soldierById(enemyFlag.carrier);
          if (carrier && carrier.team !== bot.team && carrier.alive) {
            return { x: carrier.x, y: carrier.y, kind: 'chase' };
          }
        }
        return { x: enemyFlag.x, y: enemyFlag.y, kind: 'flag' };
      }
    }
    return null;
  }

  getObjectiveHud() {
    if (this.mode === 'domination') {
      return {
        kind: 'domination',
        zones: this.objectives.map((z) => ({ name: z.name, owner: z.owner, progress: z.progress, contested: z.contested })),
        text: this.objectives.map((z) => `${z.name} ${z.owner ? z.owner.toUpperCase() : (z.contested ? 'CONTESTED' : 'NEUTRAL')}`).join('  •  '),
      };
    }
    if (this.mode === 'ctf') {
      const flags = this.flags.map((f) => ({ team: f.team, state: f.carrier != null ? 'TAKEN' : f.dropped ? 'DROPPED' : 'HOME' }));
      return {
        kind: 'ctf',
        flags,
        text: flags.map((f) => `${f.team.toUpperCase()} FLAG ${f.state}`).join('  •  '),
      };
    }
    return null;
  }

  startMatch({ mapId, mode, difficulty, botCount, starterWeapon, avatar, playerName, mods }) {
    this.netMode = 'local';
    this.net = null;
    this.localPeerId = null;
    this.remoteInputs.clear();
    this.pickupBufferTimer = 0;
    if (mods) {
      this.mods = { ...this.mods, ...mods };
    }
    this.map = MAPS.find((m) => m.id === mapId) || MAPS[0];
    this.mode = mode || 'deathmatch';
    this.matchRules = null;
    this.killLimit = this.mode === 'gungame'
      ? GUN_GAME_LADDER.length
      : this.mode === 'ctf'
        ? CTF_CAPTURE_LIMIT
        : this.mode === 'domination'
          ? DOMINATION_SCORE_LIMIT
          : 20;
    this.matchDuration = (this.mode === 'gungame' || this.mode === 'ctf' || this.mode === 'domination') ? 300 : 180;
    this.respawnDelay = 3;
    this.difficulty = difficulty || 'veteran';
    this.botCount = Math.max(1, Math.min(7, Number(botCount) || 4));
    this.starterWeapon = starterWeapon || 'uzi';
    this.playerName = (playerName || 'Commando').trim().slice(0, 14) || 'Commando';
    this.playerAvatar = avatar || { skin: 'peach', suit: 'olive', hat: 'helmet', eyewear: 'classic', beard: 'stubble', pack: 'twin' };

    this.soldiers = [];
    this.projectiles = [];
    this.grenades = [];
    this.gasClouds = [];
    this.shells = [];
    this.particles = [];
    this.floatTexts = [];
    this.killFeed = [];
    this.elapsed = 0;
    this.timeLeft = this.matchDuration;
    this.wave = 1;
    this.waveKills = 0;
    this.waveTarget = 3;
    this.waveSpawnCooldown = 1.0;
    this.shake = 0;
    this.hitmarkerTimer = 0;
    this.hitmarkerKind = 'hit';
    this.damageDirs = [];
    this.heartbeatTimer = 0;
    this.finale = null;
    this.teamScores = { blue: 0, red: 0 };
    this.streakBanner = null;
    this.firstBloodDone = false;
    this.killcam = null;
    this.spectateTargetId = null;

    // Build pickups from map data with clear-point validation
    this.pickups = this.map.pickups.map((pk, idx) => {
      const clear = findClearPoint(this.map, pk.x, pk.y, 18);
      return {
        id: idx,
        x: clear.x,
        y: clear.y,
        pool: pk.pool,
        itemId: pk.pool[Math.floor(Math.random() * pk.pool.length)],
        active: true,
        respawnTimer: 0,
      };
    });

    this.setupObjectives();
    this.resetMatchStats();

    // Spawn player
    this.player = this.createSoldier({
      id: 0,
      name: this.playerName,
      isPlayer: true,
      color: '#4f8f46',
      helmetColor: '#315c2b',
      starter: this.mode === 'gungame' ? GUN_GAME_LADDER[0] : this.starterWeapon,
      avatar: this.playerAvatar,
    });
    this.player.team = this.isTeamMode() ? 'blue' : null;
    if (this.player.team) {
      const base = this.teamBases[this.player.team];
      this.player.x = base.x;
      this.player.y = base.y;
      this.player.prevX = base.x;
      this.player.prevY = base.y;
    }
    this.player.gunTier = 0;
    this.soldiers.push(this.player);

    // Spawn initial bots
    const initialBots = this.mode === 'survival' ? 3 : this.botCount;
    for (let i = 0; i < initialBots; i++) {
      this.soldiers.push(this.createBot(i + 1));
    }

    this.camera.x = this.player.x;
    this.camera.y = this.player.y;
    this.camera.prevX = this.player.x;
    this.camera.prevY = this.player.y;
    this.camera.zoom = 1.0;
    this.camera.prevZoom = 1.0;
    this.camera.zoomIdx = 0;
    this.camera.zoomDir = 1;
    this.accumulator = 0;
    this.renderAlpha = 1;

    this.state = 'playing';
    this.applyMods();
    this.emitHud();
  }

  normalizeMatchRules(rules = {}) {
    const sets = ['all', 'pistol', 'smg', 'rifle', 'sniper', 'shotgun'];
    return {
      scoreLimit: Math.max(3, Math.min(50, Number(rules.scoreLimit) || 20)),
      timeLimit: Math.max(60, Math.min(1800, Number(rules.timeLimit) || 300)), // hard cap 30 minutes
      weaponSet: sets.includes(rules.weaponSet) ? rules.weaponSet : 'all',
      respawnDelay: Math.max(1, Math.min(10, Number(rules.respawnDelay) || 3)),
      pickups: rules.pickups !== false,
    };
  }

  weaponAllowedBySet(weaponId, set) {
    if (!set || set === 'all') return true;
    return WEAPONS[weaponId]?.category === set;
  }

  resolveStarterWeapon(weaponId, set) {
    if (this.weaponAllowedBySet(weaponId, set)) return weaponId || 'uzi';
    const fallback = Object.keys(WEAPONS).find((id) => WEAPONS[id].category === set && WEAPONS[id].category !== 'nade');
    return fallback || weaponId || 'uzi';
  }

  filterPickupPool(pool, set) {
    if (!pool || set === 'all') return pool;
    const kept = pool.filter((id) => !WEAPONS[id] || this.weaponAllowedBySet(id, set));
    if (kept.length) return kept;
    return Object.keys(WEAPONS).filter((id) => WEAPONS[id].category === set).slice(0, 2);
  }

  startMultiplayerMatch({ mapId, mode, players, starterWeapon, rules, mods, isHost, localPeerId, net }) {
    this.netMode = isHost ? 'host' : 'client';
    this.net = net;
    this.localPeerId = localPeerId;
    this.remoteInputs.clear();
    this.netSnapTimer = 0;
    this.netInputTimer = 0;
    this.pickupBufferTimer = 0;

    if (mods) {
      this.mods = { ...this.mods, ...mods };
    }
    this.map = MAPS.find((m) => m.id === mapId) || MAPS[0];
    this.mode = mode || 'deathmatch';
    this.botCount = 0; // Friends-vs-Friends PvP only (no bots)
    this.matchRules = this.normalizeMatchRules(rules);
    this.killLimit = this.mode === 'ctf'
      ? CTF_CAPTURE_LIMIT
      : this.mode === 'domination'
        ? DOMINATION_SCORE_LIMIT
        : this.matchRules.scoreLimit;
    this.matchDuration = this.matchRules.timeLimit;
    this.respawnDelay = this.matchRules.respawnDelay;
    this.starterWeapon = this.resolveStarterWeapon(starterWeapon || 'uzi', this.matchRules.weaponSet);

    this.soldiers = [];
    this.projectiles = [];
    this.grenades = [];
    this.gasClouds = [];
    this.shells = [];
    this.particles = [];
    this.floatTexts = [];
    this.killFeed = [];
    this.elapsed = 0;
    this.timeLeft = this.matchDuration;
    this.shake = 0;
    this.hitmarkerTimer = 0;
    this.hitmarkerKind = 'hit';
    this.damageDirs = [];
    this.heartbeatTimer = 0;
    this.finale = null;
    this.teamScores = { blue: 0, red: 0 };
    this.streakBanner = null;
    this.firstBloodDone = false;
    this.killcam = null;
    this.spectateTargetId = null;

    this.pickups = this.matchRules.pickups
      ? this.map.pickups.map((pk, idx) => {
        const clear = findClearPoint(this.map, pk.x, pk.y, 18);
        const pool = this.filterPickupPool(pk.pool, this.matchRules.weaponSet);
        return {
          id: idx,
          x: clear.x,
          y: clear.y,
          pool,
          itemId: pool[0],
          active: true,
          respawnTimer: 0,
        };
      })
      : [];

    this.setupObjectives();
    this.resetMatchStats();

    const list = (players && players.length ? players : [{ peerId: localPeerId, name: this.playerName, avatar: this.playerAvatar }]);
    list.forEach((p, idx) => {
      const c = BOT_COLORS[idx % BOT_COLORS.length];
      const isMe = p.peerId === localPeerId;
      const s = this.createSoldier({
        id: idx,
        name: (p.name || `Player ${idx + 1}`).slice(0, 14),
        isPlayer: isMe,
        color: isMe ? '#4f8f46' : c.body,
        helmetColor: isMe ? '#315c2b' : c.helmet,
        starter: this.starterWeapon,
        avatar: p.avatar || { skin: 'peach', suit: isMe ? 'olive' : 'crimson', hat: 'helmet', eyewear: 'classic', beard: 'stubble', pack: 'twin' },
      });
      s.peerId = p.peerId;
      s.team = this.isTeamMode() ? (idx % 2 === 0 ? 'blue' : 'red') : null;
      this.soldiers.push(s);
    });

    this.player = this.soldiers.find((s) => s.isPlayer) || this.soldiers[0];
    if (this.player.team && this.teamBases?.[this.player.team]) {
      const base = this.teamBases[this.player.team];
      this.player.x = base.x;
      this.player.y = base.y;
      this.player.prevX = base.x;
      this.player.prevY = base.y;
    }
    this.camera.x = this.player.x;
    this.camera.y = this.player.y;
    this.camera.prevX = this.player.x;
    this.camera.prevY = this.player.y;
    this.camera.zoom = 1.0;
    this.camera.prevZoom = 1.0;
    this.camera.zoomIdx = 0;
    this.camera.zoomDir = 1;
    this.accumulator = 0;
    this.renderAlpha = 1;

    this.state = 'playing';
    this.applyMods();
    this.emitHud();
  }

  setRemoteInput(peerId, inp) {
    if (!inp) return;
    const prev = this.remoteInputs.get(peerId) || {};
    this.remoteInputs.set(peerId, {
      moveX: Number(inp.moveX) || 0,
      jet: Boolean(inp.jet),
      crouch: Boolean(inp.crouch),
      aimAngle: Number(inp.aimAngle) || 0,
      shoot: Boolean(inp.shoot),
      melee: Boolean(prev.melee || inp.melee),
      throwNade: Boolean(prev.throwNade || inp.throwNade),
      cycleNade: Boolean(prev.cycleNade || inp.cycleNade),
      switchWeapon: Boolean(prev.switchWeapon || inp.switchWeapon),
      reload: Boolean(prev.reload || inp.reload),
      pickup: Boolean(prev.pickup || inp.pickup),
      zoom: false,
      unlimitedAmmo: Boolean(inp.unlimitedAmmo),
      unlimitedNitro: Boolean(inp.unlimitedNitro),
      unlimitedBombs: Boolean(inp.unlimitedBombs),
    });
  }

  getRemoteInput(peerId) {
    const inp = this.remoteInputs.get(peerId);
    if (!inp) {
      return { moveX: 0, jet: false, crouch: false, aimAngle: 0, shoot: false, melee: false, throwNade: false, cycleNade: false, switchWeapon: false, reload: false, pickup: false, zoom: false, unlimitedAmmo: false, unlimitedNitro: false, unlimitedBombs: false };
    }
    const copy = { ...inp };
    inp.melee = false;
    inp.throwNade = false;
    inp.cycleNade = false;
    inp.switchWeapon = false;
    inp.reload = false;
    inp.pickup = false;
    return copy;
  }

  createBot(id, waveBoost = 0) {
    const c = BOT_COLORS[(id - 1) % BOT_COLORS.length];
    const botSkins = ['peach', 'tan', 'brown', 'fair', 'olive', 'dark'];
    const botSuits = ['crimson', 'swat', 'woodland', 'desert', 'arctic', 'tank', 'tuxedo'];
    const botHats = ['helmet', 'redberet', 'bandana', 'nvg', 'sergeant', 'ghost', 'balaclava', 'boonie'];
    const botEyes = ['classic', 'aviators', 'visor', 'scouter', 'eyepatch'];
    const botBeards = ['stubble', 'beard', 'mustache', 'cigar', 'clean'];
    const botPacks = ['twin', 'nitro', 'stealth'];
    const botStarters = this.mode === 'survival'
      ? (waveBoost >= 4 ? ['ak47', 'xm8', 'shotgun', 'm16'] : waveBoost >= 2 ? ['mp5', 'uzi', 'tec9', 'shotgun'] : ['deagle', 'uzi', 'magnum'])
      : ['uzi', 'tec9', 'deagle', 'magnum'];
    const starter = this.mode === 'gungame'
      ? GUN_GAME_LADDER[0]
      : botStarters[Math.floor(Math.random() * botStarters.length)];
    const s = this.createSoldier({
      id,
      name: BOT_NAMES[(id - 1) % BOT_NAMES.length],
      isPlayer: false,
      color: c.body,
      helmetColor: c.helmet,
      starter,
      avatar: {
        skin: botSkins[id % botSkins.length],
        suit: botSuits[(id - 1) % botSuits.length],
        hat: botHats[(id + waveBoost) % botHats.length],
        hair: 'short',
        hairColor: id % 2 === 0 ? 'black' : 'brown',
        eyewear: botEyes[(id * 2) % botEyes.length],
        beard: botBeards[id % botBeards.length],
        pack: botPacks[id % botPacks.length],
      },
    });
    if (this.mode === 'survival' && waveBoost > 0) {
      s.maxHp = 80 + Math.min(80, waveBoost * 12);
      s.hp = s.maxHp;
    }
    if (this.mode === 'tdm' || this.mode === 'domination' || this.mode === 'ctf') {
      s.team = id % 2 === 1 ? 'blue' : 'red';
      if (s.team === 'blue') {
        s.color = '#3b7dd9';
        s.helmetColor = '#255396';
      } else {
        s.color = '#d9483b';
        s.helmetColor = '#9e2a22';
      }
    }
    if (s.team && this.teamBases?.[s.team]) {
      const base = this.teamBases[s.team];
      const spot = findClearPoint(this.map, base.x + (Math.random() - 0.5) * 130, base.y - Math.random() * 45, 20);
      s.x = spot.x;
      s.y = spot.y;
      s.prevX = spot.x;
      s.prevY = spot.y;
    }
    s.ai = createAIState();
    return s;
  }

  createSoldier({ id, name, isPlayer, color, helmetColor, starter, avatar }) {
    const sp = this.pickSpawnPoint();
    const primary = makeWeaponInstance(starter);
    const secondary = makeWeaponInstance('deagle');
    return {
      id,
      name,
      isPlayer,
      color,
      helmetColor,
      avatar: avatar || { suit: 'olive', hat: 'helmet', eyewear: 'aviators', beard: 'stubble' },
      x: sp.x,
      y: sp.y,
      prevX: sp.x,
      prevY: sp.y,
      vx: 0,
      vy: 0,
      hp: 100,
      maxHp: 100,
      fuel: 100,
      maxFuel: 100,
      fuelPause: 0,
      regenDelay: 0,
      grounded: false,
      crouching: false,
      jetActive: false,
      aimAngle: 0,
      prevAimAngle: 0,
      leanAngle: 0,
      prevLeanAngle: 0,
      walkPhase: 0,
      prevWalkPhase: 0,
      weapons: [primary, secondary],
      activeSlot: 0,
      dualWeapon: null,
      grenades: { fragnade: 3, gasnade: 1, proxynade: 1, empnade: 1 },
      activeGrenade: 'fragnade',
      meleeTimer: 0,
      meleeSwingTimer: 0,
      grenadeTimer: 0,
      recoilAnim: 0,
      muzzleFlash: 0,
      empTimer: 0,
      damageFlash: 0,
      alive: true,
      respawnTimer: 0,
      kills: 0,
      deaths: 0,
      streak: 0,
      lastHitBy: null,
      lastHitWeapon: null,
      lastKilledById: null,
      multiKillCount: 0,
      lastKillAt: -999,
      team: null,
      carryingFlag: null,
      gunTier: 0,
      ai: null,
    };
  }

  pickSpawnPoint(team = null) {
    if (team && this.teamBases?.[team]) {
      const base = this.teamBases[team];
      const spot = findClearPoint(this.map, base.x + (Math.random() - 0.5) * 150, base.y - Math.random() * 50, 20);
      return spot;
    }
    const spawns = this.map.spawns;
    let best = spawns[0] || { x: 200, y: 120 };
    let bestDist = -1;
    for (const raw of spawns) {
      const clear = findClearPoint(this.map, raw.x, raw.y, 20);
      let minEnemy = 9999;
      for (const s of this.soldiers) {
        if (!s.alive) continue;
        const d = Math.hypot(s.x - clear.x, s.y - clear.y);
        if (d < minEnemy) minEnemy = d;
      }
      if (minEnemy + Math.random() * 120 > bestDist) {
        bestDist = minEnemy + Math.random() * 120;
        best = clear;
      }
    }
    return best;
  }

  respawnSoldier(s) {
    const sp = this.isTeamMode() && s.team ? this.pickSpawnPoint(s.team) : this.pickSpawnPoint();
    s.x = sp.x;
    s.y = sp.y;
    s.prevX = sp.x;
    s.prevY = sp.y;
    s.vx = 0;
    s.vy = 0;
    s.leanAngle = 0;
    s.prevLeanAngle = 0;
    s.walkPhase = 0;
    s.prevWalkPhase = 0;
    s.hp = s.maxHp;
    s.fuel = 100;
    s.maxFuel = 100;
    s.alive = true;
    s.outOfBounds = false;
    s.empTimer = 0;
    s.damageFlash = 0;
    s.recoilAnim = 0;
    s.muzzleFlash = 0;
    s.dualWeapon = null;
    s.carryingFlag = null;
    if (s.isPlayer) {
      this.killcam = null;
      this.spectateTargetId = null;
    }
    s.weapons = [
      makeWeaponInstance(
        this.mode === 'gungame'
          ? GUN_GAME_LADDER[Math.min(s.gunTier || 0, GUN_GAME_LADDER.length - 1)]
          : (s.isPlayer ? this.starterWeapon : ['uzi', 'tec9', 'deagle', 'magnum'][Math.floor(Math.random() * 4)]),
      ),
      makeWeaponInstance('deagle'),
    ];
    s.activeSlot = 0;
    s.grenades = { fragnade: 3, gasnade: 1, proxynade: 1, empnade: 1 };
    if (s.isPlayer) this.applyMods();
  }

  step(dt) {
    if (this.state !== 'playing') {
      sfx.setJetpack(false);
      return;
    }

    dt = Math.min(dt, 0.05);

    // Final-kill crescendo: one last slow-motion beat before the results screen.
    if (this.finale) {
      this.finale.timer -= dt;
      if (this.finale.timer <= 0) {
        this.finale = null;
        this.finishMatch();
        return;
      }
      dt *= 0.3;
    }

    if (this.netMode === 'client') {
      this.stepClient(dt);
      return;
    }

    const FIXED_DT = 1 / 60;
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator + 1e-6 >= FIXED_DT && steps < 3) {
      this.stepFixed(FIXED_DT);
      this.accumulator = Math.max(0, this.accumulator - FIXED_DT);
      steps++;
      if (this.state !== 'playing') {
        this.renderAlpha = 1;
        return;
      }
    }
    this.renderAlpha = Math.max(0, Math.min(1, this.accumulator / FIXED_DT));

    if (this.netMode === 'host' && this.net) {
      this.netSnapTimer -= dt;
      if (this.netSnapTimer <= 0) {
        this.netSnapTimer = 1 / 26;
        this.net.sendSnapshot(this.serializeSnapshot());
      }
    }
  }

  stepClient(dt) {
    this.snapshotPrevStates();
    this.elapsed += dt;
    this.shake = Math.max(0, this.shake - dt * 28);
    this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - dt);

    const inp = this.getPlayerInput();
    if (this.player) {
      this.player.aimAngle = inp.aimAngle;
      if (inp.zoom) {
        this.cycleZoom();
        sfx.playZoom();
        this.emitHud();
      }
      sfx.setJetpack(Boolean(this.player.alive && this.player.jetActive));
    }

    if (this.net) {
      this.netInputTimer -= dt;
      const urgent = inp.melee || inp.throwNade || inp.cycleNade || inp.switchWeapon || inp.reload || inp.pickup;
      if (urgent || this.netInputTimer <= 0) {
        this.netInputTimer = 1 / 30;
        this.net.sendInput({
          moveX: Math.round(inp.moveX * 100) / 100,
          jet: inp.jet,
          crouch: inp.crouch,
          aimAngle: Math.round(inp.aimAngle * 1000) / 1000,
          shoot: inp.shoot,
          melee: inp.melee,
          throwNade: inp.throwNade,
          cycleNade: inp.cycleNade,
          switchWeapon: inp.switchWeapon,
          reload: inp.reload,
          pickup: inp.pickup,
          unlimitedAmmo: Boolean(this.mods.unlimitedAmmo),
          unlimitedNitro: Boolean(this.mods.unlimitedNitro),
          unlimitedBombs: Boolean(this.mods.unlimitedBombs),
        });
      }
    }

    // Smooth visual interpolation toward latest host snapshot
    const blend = Math.min(1, dt * 18);
    for (const s of this.soldiers) {
      if (s.targetX !== undefined) {
        s.x += (s.targetX - s.x) * blend;
        s.y += (s.targetY - s.y) * blend;
        s.vx = s.targetVx ?? s.vx;
        s.vy = s.targetVy ?? s.vy;
        if (!s.isPlayer) {
          const da = Math.atan2(Math.sin((s.targetAim ?? s.aimAngle) - s.aimAngle), Math.cos((s.targetAim ?? s.aimAngle) - s.aimAngle));
          s.aimAngle += da * blend;
        }
      }
      if (s.grounded && Math.abs(s.vx) > 8) s.walkPhase += Math.abs(s.vx) * dt * 0.085;
    }

    this.updateParticles(dt);
    this.updateCamera(dt);
    this.renderAlpha = 1;

    this.hudSyncTimer -= dt;
    if (this.hudSyncTimer <= 0) {
      this.hudSyncTimer = 0.1;
      this.emitHud();
    }
  }

  snapshotPrevStates() {
    this.camera.prevX = this.camera.x;
    this.camera.prevY = this.camera.y;
    this.camera.prevZoom = this.camera.zoom;
    for (const s of this.soldiers) {
      s.prevX = s.x;
      s.prevY = s.y;
      s.prevAimAngle = s.aimAngle;
      s.prevLeanAngle = s.leanAngle || 0;
      s.prevWalkPhase = s.walkPhase || 0;
    }
    for (const gr of this.grenades) {
      gr.prevX = gr.x;
      gr.prevY = gr.y;
      gr.prevAngle = gr.angle;
    }
  }

  stepFixed(dt) {
    this.snapshotPrevStates();
    this.elapsed += dt;
    this.shake = Math.max(0, this.shake - dt * 28);
    this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - dt);
    for (let i = this.damageDirs.length - 1; i >= 0; i--) {
      this.damageDirs[i].life -= dt;
      if (this.damageDirs[i].life <= 0) this.damageDirs.splice(i, 1);
    }
    this.heartbeatTimer = Math.max(0, this.heartbeatTimer - dt);
    if (this.player?.alive && this.player.hp / Math.max(1, this.player.maxHp) < 0.3 && this.heartbeatTimer <= 0) {
      this.heartbeatTimer = 1.05;
      sfx.playHeartbeat();
    }
    if (this.streakBanner) {
      this.streakBanner.life -= dt;
      if (this.streakBanner.life <= 0) this.streakBanner = null;
    }
    if (this.killcam) {
      this.killcam.timer -= dt;
      if (this.killcam.timer <= 0) this.killcam = null;
    }

    if (this.mode !== 'survival' && !this.finale) {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft <= 0) {
        this.beginFinale();
        return;
      }
    } else if (this.mode === 'survival') {
      this.updateSurvivalWaves(dt);
    }

    // Update pickups
    for (const pk of this.pickups) {
      if (!pk.active) {
        pk.respawnTimer -= dt;
        if (pk.respawnTimer <= 0) {
          pk.active = true;
          pk.itemId = pk.pool[Math.floor(Math.random() * pk.pool.length)];
        }
      }
    }

    // Update soldiers
    for (const s of this.soldiers) {
      if (!s.alive) {
        if (this.mode === 'survival' && !s.isPlayer) continue;
        s.respawnTimer -= dt;
        if (s.respawnTimer <= 0) {
          this.respawnSoldier(s);
        }
        continue;
      }
      this.updateSoldier(s, dt);
    }

    this.updateProjectiles(dt);
    this.updateGrenades(dt);
    this.updateGasClouds(dt);
    this.updateParticles(dt);
    this.updateObjectives(dt);
    this.updateCamera(dt);

    // Match-win checks (kills / team score / objectives)
    if (!this.finale) {
      if (this.mode === 'tdm' || this.mode === 'domination' || this.mode === 'ctf') {
        const scores = this.getTeamScores();
        if (scores.blue >= this.killLimit || scores.red >= this.killLimit) {
          this.beginFinale();
          return;
        }
      } else if (this.mode === 'deathmatch' || this.mode === 'gungame') {
        for (const s of this.soldiers) {
          if (s.kills >= this.killLimit) {
            this.beginFinale();
            return;
          }
        }
      }
    }

    this.hudSyncTimer -= dt;
    if (this.hudSyncTimer <= 0) {
      this.hudSyncTimer = 0.1;
      this.emitHud();
    }
  }

  updateSurvivalWaves(dt) {
    const aliveBots = this.soldiers.filter((s) => !s.isPlayer && s.alive).length;
    const maxConcurrent = Math.min(7, 2 + Math.floor(this.wave * 0.8));
    if (aliveBots < maxConcurrent && this.waveKills + aliveBots < this.waveTarget) {
      this.waveSpawnCooldown -= dt;
      if (this.waveSpawnCooldown <= 0) {
        this.waveSpawnCooldown = 1.6;
        const bot = this.createBot(this.soldiers.length + 1, this.wave);
        this.soldiers.push(bot);
      }
    }
    if (this.waveKills >= this.waveTarget && aliveBots === 0) {
      this.wave++;
      this.waveKills = 0;
      this.waveTarget = 3 + this.wave * 2;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 35);
      this.player.grenades.fragnade = Math.min(5, this.player.grenades.fragnade + 1);
      this.spawnFloatText(this.player.x, this.player.y - 50, `WAVE ${this.wave}!`, '#ffd147');
    }
  }

  getPlayerInput() {
    const keys = this.input.keys;
    let moveX = 0;
    let jet = false;
    let crouch = false;
    let aimAngle = this.player.aimAngle;
    let shoot = false;

    if (this.useTouchControls) {
      const L = this.touch.left;
      const R = this.touch.right;
      if (this.input.touchCrouch) crouch = true;
      if (this.input.touchJet) jet = true;
      if (L.active) {
        if (Math.abs(L.dx) > 0.11) {
          const sign = Math.sign(L.dx);
          const mag = (Math.abs(L.dx) - 0.11) / 0.89;
          moveX = sign * Math.min(1, mag * 1.42);
        }
        if (L.dy < -0.22) jet = true;
        if (L.dy > 0.30) crouch = true;
      }
      if (R.active && (Math.abs(R.dx) > 0.1 || Math.abs(R.dy) > 0.1)) {
        aimAngle = Math.atan2(R.dy, R.dx);
        this.touch.lastAimAngle = aimAngle;
        const mag = Math.hypot(R.dx, R.dy);
        this.touch.rightFiring = mag > 0.46;
        shoot = this.touch.rightFiring;
      } else {
        this.touch.rightFiring = false;
      }
    } else {
      if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp') || keys.has('Space') || this.input.rightMouseDown) jet = true;
      if (keys.has('KeyS') || keys.has('ArrowDown')) crouch = true;

      const cw = this.renderer.viewW || 960;
      const ch = this.renderer.viewH || 540;
      const wx = (this.input.mouseX - cw * 0.5) / this.camera.zoom + this.camera.x;
      const wy = (this.input.mouseY - ch * 0.5) / this.camera.zoom + this.camera.y;
      aimAngle = Math.atan2(wy - (this.player.y - 6), wx - this.player.x);
      shoot = this.input.mouseDown;
    }

    // Hidden Mod: Smart Auto-Aim lock onto nearest target
    if (this.mods.autoAim && this.player) {
      const target = this.findAutoAimTarget(this.player);
      if (target) {
        const tx = target.x + target.vx * 0.04;
        const ty = target.y - 6 + target.vy * 0.04;
        aimAngle = Math.atan2(ty - (this.player.y - 6), tx - this.player.x);
      }
    }

    if (this.input.wantPickup) {
      this.pickupBufferTimer = 0.28;
    }

    const res = {
      moveX,
      jet,
      crouch,
      aimAngle,
      shoot,
      melee: this.input.wantMelee,
      throwNade: this.input.wantGrenade,
      cycleNade: this.input.wantCycleNade,
      switchWeapon: this.input.wantSwitch,
      reload: this.input.wantReload,
      pickup: this.input.wantPickup || this.pickupBufferTimer > 0,
      zoom: this.input.wantZoom,
    };

    this.input.wantMelee = false;
    this.input.wantGrenade = false;
    this.input.wantCycleNade = false;
    this.input.wantSwitch = false;
    this.input.wantReload = false;
    this.input.wantPickup = false;
    this.input.wantZoom = false;

    return res;
  }

  updateSoldier(s, dt) {
    if (s.isPlayer && this.pickupBufferTimer > 0) {
      this.pickupBufferTimer = Math.max(0, this.pickupBufferTimer - dt);
    }
    const inp = s.isPlayer
      ? this.getPlayerInput()
      : s.peerId
        ? this.getRemoteInput(s.peerId)
        : updateAIController(s, dt, this);

    // A weapon swap must not fire the old gun on the same tap. Suppress shoot
    // briefly and clear any recoil shake so switching feels clean.
    s.weaponSwitchLock = Math.max(0, (s.weaponSwitchLock || 0) - dt);
    s.switchGrace = Math.max(0, (s.switchGrace || 0) - dt);
    if (s.weaponSwitchLock > 0) inp.shoot = false;

    // In online matches the host simulates every client, so remember each
    // client's own mod flags instead of only using the host's settings.
    if (s.peerId) {
      s.netMods = {
        unlimitedAmmo: Boolean(inp.unlimitedAmmo),
        unlimitedNitro: Boolean(inp.unlimitedNitro),
        unlimitedBombs: Boolean(inp.unlimitedBombs),
      };
    }

    s.aimAngle = inp.aimAngle;
    const wasCrouching = s.crouching;
    const wantCrouch = Boolean(inp.crouch);
    s.crouching = wantCrouch || (wasCrouching && !canSoldierStand(this.map, s));
    if (!wasCrouching && s.crouching && s.grounded) {
      s.y += 9.5;
    } else if (wasCrouching && !s.crouching && s.grounded) {
      s.y -= 9.5;
    }
    s.damageFlash = Math.max(0, s.damageFlash - dt * 2.8);
    s.empTimer = Math.max(0, s.empTimer - dt);
    s.meleeTimer = Math.max(0, s.meleeTimer - dt);
    s.meleeSwingTimer = Math.max(0, s.meleeSwingTimer - dt);
    s.grenadeTimer = Math.max(0, s.grenadeTimer - dt);
    s.recoilAnim = Math.max(0, (s.recoilAnim || 0) - dt * 7);
    s.muzzleFlash = Math.max(0, (s.muzzleFlash || 0) - dt * 16);

    // Health regeneration (after avoiding damage for 4.2s)
    if (s.regenDelay > 0) {
      s.regenDelay -= dt;
    } else if (s.hp < s.maxHp) {
      s.hp = Math.min(s.maxHp, s.hp + 12 * dt);
    }

    // Cycle grenade
    if (inp.cycleNade) {
      const idx = NADE_ORDER.indexOf(s.activeGrenade);
      const infBombs = s.isPlayer ? this.mods.unlimitedBombs : Boolean(s.netMods?.unlimitedBombs);
      for (let i = 1; i <= NADE_ORDER.length; i++) {
        const cand = NADE_ORDER[(idx + i) % NADE_ORDER.length];
        if (infBombs || s.grenades[cand] > 0) {
          s.activeGrenade = cand;
          if (s.isPlayer) sfx.playSwitch();
          break;
        }
      }
    }

    // Switch weapon slot (keep the player's chosen zoom level)
    if (inp.switchWeapon && s.weapons[1]) {
      s.activeSlot = 1 - s.activeSlot;
      s.dualWeapon = null;
      s.weaponSwitchLock = 0.3;
      s.switchGrace = 0.4;
      // Never let the freshly drawn gun fire from the same tap that swapped it.
      inp.shoot = false;
      this.clampZoomToWeapon();
      if (s.isPlayer) {
        this.shake = 0;
        sfx.playSwitch();
      }
    }

    // Zoom cycle (player)
    if (s.isPlayer && inp.zoom) {
      this.cycleZoom();
      sfx.playZoom();
      this.emitHud();
    }

    const wpn = s.weapons[s.activeSlot];
    const stats = WEAPONS[wpn?.id] || WEAPONS.deagle;
    const weight = stats.weight || 1;

    // Movement physics (silky frame-rate-independent damping & responsive crouch crawl)
    const grav = 1000 * this.map.gravityFactor;
    const isSuper = s.isPlayer && this.mods.superSpeed;
    const isBot = !s.isPlayer && !s.peerId;
    const maxMoveSpeed = 248 * weight * (isSuper ? 1.48 : 1.0) * (s.crouching ? 0.76 : 1.0);
    const targetVx = inp.moveX * maxMoveSpeed;
    const baseRate = (s.grounded ? (Math.abs(targetVx) > 1 ? 15.0 : 18.5) : 10.2) * (isBot ? 0.80 : 1.0);
    const rate = baseRate * (isSuper ? 1.35 : 1.0);
    const blend = 1 - Math.exp(-rate * dt);
    s.vx += (targetVx - s.vx) * blend;
    if (Math.abs(targetVx) < 1 && Math.abs(s.vx) < 2) s.vx = 0;

    s.vy += grav * dt;

    // Jetpack (Unlimited Nitro mod keeps fuel locked at maxFuel)
    const infNitro = s.isPlayer ? this.mods.unlimitedNitro : Boolean(s.netMods?.unlimitedNitro);
    if (infNitro) {
      s.fuel = s.maxFuel;
    }
    const canJet = inp.jet && (infNitro || (s.fuel > 0 && s.empTimer <= 0));
    s.jetActive = canJet;
    if (canJet) {
      const thrust = 1950 * (0.7 + 0.3 * weight) * (isSuper ? 1.32 : 1.0);
      s.vy -= thrust * dt;
      if (s.vy < (isSuper ? -590 : -470)) s.vy = (isSuper ? -590 : -470);
      if (!infNitro) {
        s.fuel = Math.max(0, s.fuel - 35 * dt);
        s.fuelPause = 0.38;
      }

      if (!this.lowFx && Math.random() < 0.25) {
        this.particles.push({
          x: s.x - Math.cos(s.aimAngle) * 8,
          y: s.y + 12,
          vx: (Math.random() - 0.5) * 40,
          vy: 70 + Math.random() * 55,
          size: 3 + Math.random() * 3,
          color: 'rgba(220,225,235,0.65)',
          life: 0.35,
          maxLife: 0.35,
        });
      }
    } else {
      if (s.fuelPause > 0) s.fuelPause -= dt;
      else s.fuel = Math.min(s.maxFuel, s.fuel + 32 * dt);
    }

    if (s.isPlayer) {
      sfx.setJetpack(canJet);
    }

    if (s.vy > 760) s.vy = 760;

    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.grounded = resolveSoldierMap(this.map, s);

    // Free Sky & Abyss Zone: generous vertical airspace (-480px sky, +420px below map)
    const mapMaxH = this.map.height * this.map.tileSize;
    const skyLimit = -480;
    const abyssLimit = mapMaxH + 420;
    if (s.y < skyLimit || s.y > abyssLimit) {
      const excess = s.y < skyLimit ? (skyLimit - s.y) : (s.y - abyssLimit);
      const drainRate = 28 + Math.min(80, excess * 0.14);
      s.outOfBounds = true;
      s.regenDelay = 2.0;
      s.hp -= drainRate * dt;
      s.damageFlash = Math.max(s.damageFlash, 0.32);
      if (s.hp <= 0) {
        this.killSoldier(s, s.lastHitBy, 'outofbounds');
        return;
      }
    } else {
      s.outOfBounds = false;
    }

    // Smooth flight tilt & walk stride phase + realistic running ground dust
    if (s.grounded && Math.abs(s.vx) > 8) {
      s.walkPhase += Math.abs(s.vx) * dt * 0.085;
      if (Math.abs(s.vx) > 135 && Math.random() < 0.22) {
        this.particles.push({
          x: s.x - Math.sign(s.vx) * 6 + (Math.random() - 0.5) * 6,
          y: s.y + (s.crouching ? 14 : 23),
          vx: -s.vx * 0.16 + (Math.random() - 0.5) * 20,
          vy: -14 - Math.random() * 20,
          size: 2.5 + Math.random() * 2.5,
          color: 'rgba(185, 175, 155, 0.45)',
          life: 0.24,
          maxLife: 0.24,
        });
      }
    } else if (s.grounded) {
      s.walkPhase *= Math.max(0, 1 - dt * 12);
    }
    const targetLean = !s.grounded && s.jetActive
      ? Math.max(-0.24, Math.min(0.24, s.vx * 0.00085))
      : s.grounded ? Math.max(-0.08, Math.min(0.08, s.vx * 0.0003)) : 0;
    s.leanAngle += (targetLean - s.leanAngle) * Math.min(1, dt * 10);

    // Pickup interaction (instant HUD feedback when entering/leaving range)
    const prevNearId = s.nearPickup?.id ?? null;
    this.handleSoldierPickups(s, inp.pickup);
    const curNearId = s.nearPickup?.id ?? null;
    if (s.isPlayer && prevNearId !== curNearId) {
      this.emitHud();
    }

    // Weapon cooldown & reload
    for (const w of [wpn, s.dualWeapon]) {
      if (!w) continue;
      if (w.cooldown > 0) w.cooldown -= dt;
      if (w.reloading) {
        w.reloadTimer -= dt;
        if (w.reloadTimer <= 0) {
          const st = WEAPONS[w.id];
          const needed = st.ammoCapacity - w.ammo;
          const take = Math.min(needed, w.reserve);
          w.ammo += take;
          w.reserve -= take;
          w.reloading = false;
        }
      }
    }

    if (inp.reload && wpn && !wpn.reloading && wpn.ammo < stats.ammoCapacity && wpn.reserve > 0) {
      this.startReload(s, wpn);
    }

    // Melee
    if (inp.melee && s.meleeTimer <= 0) {
      this.performMelee(s);
    }

    // Grenade throw
    if (inp.throwNade && s.grenadeTimer <= 0) {
      this.throwGrenade(s);
    }

    // Fire weapon(s)
    if (inp.shoot && wpn) {
      if (stats.isMelee) {
        if (s.meleeTimer <= 0) this.performMelee(s);
      } else {
        this.tryFireWeapon(s, wpn, false);
        if (s.dualWeapon) {
          this.tryFireWeapon(s, s.dualWeapon, true);
        }
      }
    }
  }

  handleSoldierPickups(s, manualPickup) {
    let nearPickup = null;
    let bestDist = 64;
    for (const pk of this.pickups) {
      if (!pk.active) continue;
      const d = Math.hypot(pk.x - s.x, pk.y - s.y);
      if (d < bestDist) {
        bestDist = d;
        nearPickup = pk;
      }
    }
    if (!nearPickup) {
      s.nearPickup = null;
      return;
    }
    s.nearPickup = nearPickup;

    const item = nearPickup.itemId;
    if (item === 'healthpack') {
      if (s.hp < s.maxHp) {
        s.hp = Math.min(s.maxHp, s.hp + 50);
        nearPickup.active = false;
        nearPickup.respawnTimer = 14;
        if (s.isPlayer) { this.pickupBufferTimer = 0; sfx.playPickup(); }
        this.spawnFloatText(s.x, s.y - 34, '+50 HP', '#43d96b');
      }
      return;
    }

    if (item === 'boosttank') {
      if (s.maxFuel < 160 || s.fuel < s.maxFuel) {
        s.maxFuel = 160;
        s.fuel = 160;
        nearPickup.active = false;
        nearPickup.respawnTimer = 18;
        if (s.isPlayer) { this.pickupBufferTimer = 0; sfx.playPickup(); }
        this.spawnFloatText(s.x, s.y - 34, 'BOOST TANK!', '#38b6ff');
      }
      return;
    }

    if (WEAPONS[item]?.category === 'nade') {
      if (s.grenades[item] < 5) {
        s.grenades[item] = Math.min(5, (s.grenades[item] || 0) + 2);
        s.activeGrenade = item;
        nearPickup.active = false;
        nearPickup.respawnTimer = 12;
        if (s.isPlayer) { this.pickupBufferTimer = 0; sfx.playPickup(); }
        this.spawnFloatText(s.x, s.y - 34, `+2 ${WEAPONS[item].name}`, '#ffd147');
      }
      return;
    }

    // Gun pickup: manual button swaps or dual-wields; buffered tap ensures reliable pickup!
    const cur = s.weapons[s.activeSlot];
    const stats = WEAPONS[item];
    if (!stats) return;

    if (cur && cur.id === item && cur.reserve < stats.ammoReserve) {
      cur.reserve = stats.ammoReserve;
      nearPickup.active = false;
      nearPickup.respawnTimer = 12;
      if (s.isPlayer) { this.pickupBufferTimer = 0; sfx.playPickup(); }
      this.spawnFloatText(s.x, s.y - 34, `${stats.name} AMMO`, '#ffd147');
      return;
    }

    const shouldTake = manualPickup || (!s.isPlayer && !s.peerId && Math.random() < 0.08);
    if (!shouldTake) return;
    if (s.isPlayer) this.pickupBufferTimer = 0;

    // Dual wield if both current weapon and picked weapon support dual-wield
    const curStats = WEAPONS[cur?.id];
    if (cur && curStats?.dualWield && stats.dualWield && !s.dualWeapon && !stats.dualPrimaryOnly) {
      s.dualWeapon = makeWeaponInstance(item);
      this.spawnFloatText(s.x, s.y - 36, `DUAL ${stats.name}!`, '#ffcf48');
      nearPickup.active = false;
      nearPickup.respawnTimer = 12;
    } else {
      const oldId = cur?.id;
      s.weapons[s.activeSlot] = makeWeaponInstance(item);
      s.dualWeapon = null;
      this.clampZoomToWeapon();
      if (oldId && oldId !== item) {
        nearPickup.itemId = oldId;
      } else {
        nearPickup.active = false;
        nearPickup.respawnTimer = 12;
      }
      this.spawnFloatText(s.x, s.y - 36, stats.name, '#ffd147');
    }
    if (s.isPlayer) {
      sfx.playPickup();
      this.emitHud();
    }
  }

  startReload(s, wpn) {
    const st = WEAPONS[wpn.id];
    if (!st || wpn.reloading || wpn.reserve <= 0 || wpn.ammo >= st.ammoCapacity) return;
    wpn.reloading = true;
    wpn.reloadTotal = st.reloadTime || 1.8;
    wpn.reloadTimer = wpn.reloadTotal;
    if (s.isPlayer) sfx.playReload();
  }

  tryFireWeapon(s, wpn, isDual) {
    const isInfAmmo = s.isPlayer ? this.mods.unlimitedAmmo : Boolean(s.netMods?.unlimitedAmmo);
    if (isInfAmmo) wpn.reloading = false;
    if (wpn.reloading || wpn.cooldown > 0) return;
    const st = WEAPONS[wpn.id];
    if (!st) return;

    if (!isInfAmmo && st.ammoCapacity > 0 && wpn.ammo <= 0) {
      if (wpn.reserve > 0) {
        this.startReload(s, wpn);
      } else if (s.isPlayer && !isDual) {
        sfx.playDryFire();
        wpn.cooldown = 0.25;
      }
      return;
    }

    if (!isInfAmmo && st.ammoCapacity > 0) wpn.ammo--;
    const rofMult = (s.isPlayer && this.mods.rapidFire) ? 0.45 : 1.0;
    wpn.cooldown = Math.max(0.035, st.rof * rofMult);

    const distToPlayer = this.player ? Math.hypot(s.x - this.player.x, s.y - this.player.y) : 0;
    const volFactor = s.isPlayer ? 1.0 : Math.max(0, 1 - distToPlayer / 900);
    if (volFactor > 0.04) sfx.playShot(wpn.id, volFactor);
    if (this.netMode === 'host' && this.net) {
      this.net.sendAudioCue({ k: 'shot', id: wpn.id, x: Math.round(s.x), y: Math.round(s.y) });
    }

    // Recoil kick + weapon recoil & muzzle flash animation
    s.recoilAnim = 1.0;
    s.muzzleFlash = 1.0;
    const recoilForce = (st.recoil || 8) * 3.5;
    s.vx -= Math.cos(s.aimAngle) * recoilForce * 0.45;
    s.vy -= Math.sin(s.aimAngle) * recoilForce * 0.25;
    if (s.isPlayer && !(s.switchGrace > 0)) {
      this.shake = Math.min(10, this.shake + (st.recoil || 6) * 0.14);
    }

    // Eject brass shell casing for ballistic firearms
    if (st.ammoCapacity > 0 && wpn.id !== 'phasr' && wpn.id !== 'flame' && wpn.id !== 'emp' && wpn.id !== 'smaw' && wpn.id !== 'rg6' && wpn.id !== 'sawgun') {
      const ejectAng = s.aimAngle - Math.PI * 0.65 * (Math.cos(s.aimAngle) >= 0 ? 1 : -1) + (Math.random() - 0.5) * 0.4;
      const ejectSpd = 95 + Math.random() * 55;
      this.shells.push({
        x: s.x + Math.cos(s.aimAngle) * 8,
        y: s.y - 5 + Math.sin(s.aimAngle) * 8,
        vx: Math.cos(ejectAng) * ejectSpd + s.vx * 0.3,
        vy: Math.sin(ejectAng) * ejectSpd - 60,
        angle: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 18,
        life: 1.4,
      });
      if (this.shells.length > (this.lowFx ? 34 : 70)) this.shells.shift();
    }

    const muzzleX = s.x + Math.cos(s.aimAngle) * 22;
    const muzzleY = s.y - 4 + Math.sin(s.aimAngle) * 22 + (isDual ? -5 : 0);

    // Muzzle flash particle + gunsmoke wisp
    this.particles.push({
      x: muzzleX,
      y: muzzleY,
      vx: 0,
      vy: 0,
      size: wpn.id === 'shotgun' || wpn.id === 'smaw' ? 11 : 7,
      color: wpn.id === 'phasr' || wpn.id === 'emp' ? '#63f2ff' : '#fff08a',
      life: 0.06,
      maxLife: 0.06,
    });
    if (wpn.id !== 'phasr' && wpn.id !== 'flame') {
      this.particles.push({
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(s.aimAngle) * 55 + (Math.random() - 0.5) * 18,
        vy: -16 + Math.sin(s.aimAngle) * 35,
        size: 3 + Math.random() * 2.5,
        color: 'rgba(215, 222, 232, 0.35)',
        life: 0.22,
        maxLife: 0.22,
      });
    }

    const pellets = st.pellets || 1;
    if (s.isPlayer && this.matchStats && st.ammoCapacity > 0) {
      this.matchStats.shots += pellets;
    }
    const spreadRad = ((st.spread || 0) * Math.PI) / 180;
    const isWallHack = s.isPlayer && Boolean(this.mods.wallHack);
    const isLongRange = s.isPlayer && Boolean(this.mods.longRange);
    const isMagic = s.isPlayer && Boolean(this.mods.magicBullet);
    const rangeMult = isLongRange ? 3.2 : 1.0;
    const speedMult = isLongRange ? 1.45 : 1.0;

    for (let i = 0; i < pellets; i++) {
      const ang = s.aimAngle + (Math.random() - 0.5) * spreadRad;
      if (wpn.id === 'smaw' || wpn.id === 'rg6') {
        this.projectiles.push({
          kind: 'rocket',
          weaponId: wpn.id,
          ownerId: s.id,
          wallHack: isWallHack,
          magic: isMagic,
          x: muzzleX,
          y: muzzleY,
          prevX: muzzleX,
          prevY: muzzleY,
          vx: Math.cos(ang) * (wpn.id === 'rg6' ? 680 : 760) * speedMult,
          vy: Math.sin(ang) * (wpn.id === 'rg6' ? 680 : 760) * speedMult,
          gravity: wpn.id === 'rg6' ? 540 : 0,
          damage: wpn.id === 'rg6' ? 75 : 92,
          blastRadius: wpn.id === 'rg6' ? 110 : 130,
          life: 3.5 * rangeMult,
          maxLife: 3.5 * rangeMult,
        });
      } else if (wpn.id === 'flame') {
        this.projectiles.push({
          kind: 'flame',
          weaponId: wpn.id,
          ownerId: s.id,
          wallHack: isWallHack,
          x: muzzleX,
          y: muzzleY,
          prevX: muzzleX,
          prevY: muzzleY,
          vx: Math.cos(ang) * st.bulletSpeed * speedMult + s.vx * 0.2,
          vy: Math.sin(ang) * st.bulletSpeed * speedMult + s.vy * 0.2,
          damage: st.damage,
          life: 0.36 * rangeMult,
          maxLife: 0.36 * rangeMult,
        });
      } else if (wpn.id === 'sawgun') {
        this.projectiles.push({
          kind: 'saw',
          weaponId: wpn.id,
          ownerId: s.id,
          wallHack: isWallHack,
          magic: isMagic,
          x: muzzleX,
          y: muzzleY,
          prevX: muzzleX,
          prevY: muzzleY,
          vx: Math.cos(ang) * 720 * speedMult,
          vy: Math.sin(ang) * 720 * speedMult,
          damage: 85,
          bounces: 4,
          spin: 0,
          // Long-range saw blade: +3.4s of flight time so it can cross the
          // whole arena and ricochet between walls before expiring.
          life: 6.0 * rangeMult,
          maxLife: 6.0 * rangeMult,
        });
      } else if (wpn.id === 'emp') {
        this.projectiles.push({
          kind: 'emp',
          weaponId: wpn.id,
          ownerId: s.id,
          wallHack: isWallHack,
          magic: isMagic,
          x: muzzleX,
          y: muzzleY,
          prevX: muzzleX,
          prevY: muzzleY,
          vx: Math.cos(ang) * 780 * speedMult,
          vy: Math.sin(ang) * 780 * speedMult,
          damage: 38,
          life: 1.8 * rangeMult,
          maxLife: 1.8 * rangeMult,
        });
      } else if (wpn.id === 'm93ba' || wpn.id === 'phasr') {
        // High-velocity raycast beam (supports WallHack + LongRange + MagicBullet)
        const maxDist = (st.range || 1400) * rangeMult;
        let endX = muzzleX + Math.cos(ang) * maxDist;
        let endY = muzzleY + Math.sin(ang) * maxDist;
        if (isMagic) {
          const mgTarget = this.findAutoAimTarget(s);
          if (mgTarget && Math.hypot(mgTarget.x - muzzleX, mgTarget.y - muzzleY) <= maxDist) {
            endX = mgTarget.x;
            endY = mgTarget.y - 4;
          }
        }
        const wallHit = isWallHack ? null : raycastMap(this.map, muzzleX, muzzleY, endX, endY);
        let hitX = wallHit ? wallHit.x : endX;
        let hitY = wallHit ? wallHit.y : endY;
        const soldierHit = this.raycastSoldiers(muzzleX, muzzleY, hitX, hitY, s.id, isMagic ? 34 : 19);
        if (soldierHit) {
          hitX = soldierHit.x;
          hitY = soldierHit.y;
          this.damageSoldier(soldierHit.soldier, st.damage, s, wpn.id, ang, false, soldierHit.y);
        } else if (wallHit) {
          this.spawnWallSparks(hitX, hitY, wallHit.nx, wallHit.ny);
        }
        this.projectiles.push({
          kind: 'beam',
          prevX: muzzleX,
          prevY: muzzleY,
          x: hitX,
          y: hitY,
          vx: 0,
          vy: 0,
          color: wpn.id === 'phasr' ? '#48f0ff' : '#fff7b2',
          width: wpn.id === 'phasr' ? 3.5 : 2.5,
          life: 0.09,
          maxLife: 0.09,
        });
      } else {
        const speed = (st.bulletSpeed || 1300) * speedMult;
        const range = (st.range || 700) * rangeMult;
        this.projectiles.push({
          kind: 'bullet',
          weaponId: wpn.id,
          ownerId: s.id,
          wallHack: isWallHack,
          magic: isMagic,
          x: muzzleX,
          y: muzzleY,
          prevX: muzzleX,
          prevY: muzzleY,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          damage: st.damage,
          life: range / speed,
          maxLife: range / speed,
        });
      }
    }

    if (!isInfAmmo && wpn.ammo === 0 && wpn.reserve > 0 && st.ammoCapacity > 0) {
      this.startReload(s, wpn);
    }
  }

  performMelee(s) {
    const wpn = s.weapons[s.activeSlot];
    const st = WEAPONS[wpn?.id] || WEAPONS.deagle;
    s.meleeTimer = 0.52;
    s.meleeSwingTimer = 0.18;
    if (s.isPlayer) sfx.playMelee();

    const reach = (st.meleeLength || 40) + 18;
    const dmg = st.meleeDamage || 30;
    const hx = s.x + Math.cos(s.aimAngle) * (reach * 0.55);
    const hy = s.y - 4 + Math.sin(s.aimAngle) * (reach * 0.55);

    for (const other of this.soldiers) {
      if (!other.alive || other.id === s.id) continue;
      if (this.mode === 'survival' && !s.isPlayer && !other.isPlayer) continue;
      if (Math.hypot(other.x - hx, other.y - hy) <= reach * 0.65 + 16) {
        other.vx += Math.cos(s.aimAngle) * 380;
        other.vy += Math.sin(s.aimAngle) * 240 - 120;
        this.damageSoldier(other, dmg, s, wpn?.id === 'machete' ? 'machete' : 'melee', s.aimAngle);
      }
    }
  }

  throwGrenade(s) {
    const type = s.activeGrenade;
    const isInfBombs = s.isPlayer && this.mods.unlimitedBombs;
    if (!isInfBombs && (!s.grenades[type] || s.grenades[type] <= 0)) return;
    if (!isInfBombs) s.grenades[type]--;
    s.grenadeTimer = isInfBombs ? 0.35 : 0.65;
    if (s.isPlayer) sfx.playGrenadeThrow();

    const speed = type === 'proxynade' ? 420 : 620;
    const gx = s.x + Math.cos(s.aimAngle) * 16;
    const gy = s.y - 10 + Math.sin(s.aimAngle) * 16;
    this.grenades.push({
      type,
      ownerId: s.id,
      x: gx,
      y: gy,
      prevX: gx,
      prevY: gy,
      vx: Math.cos(s.aimAngle) * speed + s.vx * 0.35,
      vy: Math.sin(s.aimAngle) * speed - 120,
      angle: 0,
      prevAngle: 0,
      age: 0,
      fuse: type === 'fragnade' ? 2.1 : type === 'gasnade' ? 1.4 : type === 'empnade' ? 1.5 : 18.0,
      stuck: false,
    });

    if (!isInfBombs && s.grenades[type] === 0) {
      for (const next of NADE_ORDER) {
        if (s.grenades[next] > 0) {
          s.activeGrenade = next;
          break;
        }
      }
    }
  }

  raycastSoldiers(x1, y1, x2, y2, ignoreId, hitRadius = 19) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-4) return null;

    let bestT = 1.01;
    let bestSoldier = null;
    for (const s of this.soldiers) {
      if (!s.alive || s.id === ignoreId) continue;
      if (this.mode === 'survival' && ignoreId !== 0 && !s.isPlayer) continue;
      const t = Math.max(0, Math.min(1, ((s.x - x1) * dx + (s.y - 4 - y1) * dy) / lenSq));
      const px = x1 + dx * t;
      const py = y1 + dy * t;
      if (Math.hypot(px - s.x, py - (s.y - 4)) <= hitRadius && t < bestT) {
        bestT = t;
        bestSoldier = { soldier: s, x: px, y: py };
      }
    }
    return bestSoldier;
  }

  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }
      if (p.kind === 'beam') continue;

      p.prevX = p.x;
      p.prevY = p.y;
      if (p.gravity) p.vy += p.gravity * dt;

      // Magic Bullet: gently steers projectile directly toward nearest enemy in flight
      if (p.magic) {
        let bestTgt = null;
        let bestD = 560;
        for (const s of this.soldiers) {
          if (!s.alive || s.id === p.ownerId) continue;
          const d = Math.hypot(s.x - p.x, (s.y - 6) - p.y);
          if (d < bestD) { bestD = d; bestTgt = s; }
        }
        if (bestTgt) {
          const spd = Math.hypot(p.vx, p.vy) || 900;
          const desAng = Math.atan2((bestTgt.y - 6) - p.y, bestTgt.x - p.x);
          const curAng = Math.atan2(p.vy, p.vx);
          const diff = Math.atan2(Math.sin(desAng - curAng), Math.cos(desAng - curAng));
          const nextAng = curAng + diff * Math.min(1, dt * 11);
          p.vx = Math.cos(nextAng) * spd;
          p.vy = Math.sin(nextAng) * spd;
        }
      }

      const nx = p.x + p.vx * dt;
      const ny = p.y + p.vy * dt;

      // Rocket smoke trail
      if (p.kind === 'rocket' && Math.random() < 0.7) {
        this.particles.push({
          x: p.x,
          y: p.y,
          vx: (Math.random() - 0.5) * 30,
          vy: (Math.random() - 0.5) * 30,
          size: 4 + Math.random() * 3,
          color: 'rgba(210,215,225,0.65)',
          life: 0.35,
          maxLife: 0.35,
        });
      }

      if (p.kind === 'saw') {
        p.spin += dt * 22;
        p.x = nx;
        p.y = ny;
        const res = resolveMapCircle(this.map, p, 9, 0.96, 1);
        if (res.hitWall) {
          p.bounces--;
          this.spawnWallSparks(p.x, p.y, res.hitNx, res.hitNy);
          if (p.bounces <= 0) {
            this.projectiles.splice(i, 1);
            continue;
          }
        }
        const hit = this.raycastSoldiers(p.prevX, p.prevY, p.x, p.y, p.ownerId);
        if (hit) {
          const owner = this.soldiers.find((s) => s.id === p.ownerId);
          this.damageSoldier(hit.soldier, p.damage, owner, p.weaponId, Math.atan2(p.vy, p.vx), false, hit.y);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      // Wall raycast (bypassed when WallHack bullet penetration is active!)
      const wallHit = p.wallHack ? null : raycastMap(this.map, p.prevX, p.prevY, nx, ny);
      const endX = wallHit ? wallHit.x : nx;
      const endY = wallHit ? wallHit.y : ny;

      // Soldier hit check
      const sHit = this.raycastSoldiers(p.prevX, p.prevY, endX, endY, p.ownerId, p.magic ? 25 : 19);
      if (sHit) {
        const owner = this.soldiers.find((s) => s.id === p.ownerId);
        if (p.kind === 'rocket') {
          this.explode(sHit.x, sHit.y, p.blastRadius, p.damage, owner, p.weaponId);
        } else if (p.kind === 'emp') {
          this.triggerEmp(sHit.x, sHit.y, 95, p.damage, owner);
        } else {
          this.damageSoldier(sHit.soldier, p.damage, owner, p.weaponId, Math.atan2(p.vy, p.vx), false, sHit.y);
        }
        this.projectiles.splice(i, 1);
        continue;
      }

      if (wallHit) {
        if (p.kind === 'rocket') {
          const owner = this.soldiers.find((s) => s.id === p.ownerId);
          this.explode(wallHit.x, wallHit.y, p.blastRadius, p.damage, owner, p.weaponId);
        } else if (p.kind === 'emp') {
          const owner = this.soldiers.find((s) => s.id === p.ownerId);
          this.triggerEmp(wallHit.x, wallHit.y, 95, p.damage, owner);
        } else {
          this.spawnWallSparks(wallHit.x, wallHit.y, wallHit.nx, wallHit.ny);
          if (p.kind === 'bullet' && Math.random() < 0.35 && this.player) {
            const f = Math.max(0, 1 - Math.hypot(wallHit.x - this.player.x, wallHit.y - this.player.y) / 700);
            if (f > 0.06) sfx.playRicochet(f);
          }
        }
        this.projectiles.splice(i, 1);
        continue;
      }

      p.x = nx;
      p.y = ny;
    }
  }

  updateGrenades(dt) {
    const grav = 880 * this.map.gravityFactor;
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const gr = this.grenades[i];
      gr.age += dt;
      gr.fuse -= dt;

      if (!gr.stuck) {
        gr.vy += grav * dt;
        gr.x += gr.vx * dt;
        gr.y += gr.vy * dt;
        gr.angle += gr.vx * 0.015 * dt * 60;
        const hit = resolveMapCircle(this.map, gr, 7, gr.type === 'proxynade' ? 0 : 0.45, 2);
        if (hit.hitWall && Math.hypot(gr.vx, gr.vy) > 95 && this.player) {
          const f = Math.max(0, 1 - Math.hypot(gr.x - this.player.x, gr.y - this.player.y) / 750);
          if (f > 0.06) sfx.playGrenadeBounce(f);
        }
        if (hit.hitWall && gr.type === 'proxynade') {
          gr.stuck = true;
          gr.vx = 0;
          gr.vy = 0;
        } else if (hit.grounded) {
          gr.vx *= 0.85;
        }
      }

      // Proximity mine trigger
      if (gr.type === 'proxynade' && gr.age > 0.75) {
        let triggered = false;
        for (const s of this.soldiers) {
          if (!s.alive || s.id === gr.ownerId) continue;
          if (Math.hypot(s.x - gr.x, s.y - gr.y) < 58) {
            triggered = true;
            break;
          }
        }
        if (triggered) gr.fuse = 0;
      }

      if (gr.fuse <= 0) {
        const owner = this.soldiers.find((s) => s.id === gr.ownerId);
        if (gr.type === 'gasnade') {
          this.gasClouds.push({
            x: gr.x,
            y: gr.y,
            radius: 105,
            life: 6.5,
            tickTimer: 0,
            owner,
          });
          sfx.playExplosion(0.45);
        } else if (gr.type === 'empnade') {
          this.triggerEmp(gr.x, gr.y, 130, 35, owner);
        } else {
          this.explode(gr.x, gr.y, 128, 95, owner, gr.type);
        }
        this.grenades.splice(i, 1);
      }
    }
  }

  updateGasClouds(dt) {
    for (let i = this.gasClouds.length - 1; i >= 0; i--) {
      const c = this.gasClouds[i];
      c.life -= dt;
      c.tickTimer -= dt;
      if (c.life <= 0) {
        this.gasClouds.splice(i, 1);
        continue;
      }
      if (c.tickTimer <= 0) {
        c.tickTimer = 0.35;
        for (const s of this.soldiers) {
          if (!s.alive) continue;
          if (Math.hypot(s.x - c.x, s.y - c.y) <= c.radius) {
            this.damageSoldier(s, 9, c.owner, 'gasnade', 0, true);
          }
        }
      }
    }
  }

  explode(x, y, radius, maxDamage, owner, weaponId) {
    const distP = this.player ? Math.hypot(x - this.player.x, y - this.player.y) : 0;
    const factor = Math.max(0, 1 - distP / 1000);
    if (factor > 0.04) sfx.playExplosion(factor);
    if (this.netMode === 'host' && this.net) {
      this.net.sendAudioCue({ k: 'exp', x: Math.round(x), y: Math.round(y), r: radius });
    }
    if (this.player && distP < 520) {
      this.shake = Math.min(18, this.shake + (1 - distP / 520) * 14);
    }

    // Core HDR starburst flare + shockwave ring + fireballs + rising smoke
    this.particles.push({ x, y, vx: 0, vy: 0, size: radius * 0.85, color: '#fff8d6', life: 0.22, maxLife: 0.22, starburst: true });
    this.particles.push({ x, y, vx: 0, vy: 0, size: radius * 0.68, color: '#ffae38', life: 0.3, maxLife: 0.3, ring: true });
    const fireCount = this.lowFx ? 8 : 18;
    const smokeCount = this.lowFx ? 5 : 12;
    for (let k = 0; k < fireCount; k++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 90 + Math.random() * 260;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: 4 + Math.random() * 6,
        color: k % 2 === 0 ? '#ff6f24' : '#ffe066',
        life: 0.28 + Math.random() * 0.22,
        maxLife: 0.5,
      });
    }
    for (let k = 0; k < smokeCount; k++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 25 + Math.random() * 90;
      this.particles.push({
        x: x + Math.cos(a) * 10,
        y: y + Math.sin(a) * 10,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 45 - Math.random() * 45,
        size: 7 + Math.random() * 8,
        color: k % 2 === 0 ? 'rgba(48,52,60,0.72)' : 'rgba(82,86,94,0.62)',
        life: 0.55 + Math.random() * 0.35,
        maxLife: 0.9,
      });
    }

    for (const s of this.soldiers) {
      if (!s.alive) continue;
      const d = Math.hypot(s.x - x, s.y - y);
      if (d <= radius) {
        const falloff = 1 - (d / radius) * 0.68;
        const dmg = Math.round(maxDamage * falloff);
        const ang = Math.atan2(s.y - y, s.x - x);
        s.vx += Math.cos(ang) * 420 * falloff;
        s.vy += Math.sin(ang) * 320 * falloff - 140;
        this.damageSoldier(s, dmg, owner, weaponId, ang, true);
      }
    }
  }

  triggerEmp(x, y, radius, damage, owner) {
    sfx.playEmp();
    this.particles.push({ x, y, vx: 0, vy: 0, size: radius * 0.7, color: '#45ecff', life: 0.32, maxLife: 0.32, ring: true });
    for (const s of this.soldiers) {
      if (!s.alive) continue;
      const d = Math.hypot(s.x - x, s.y - y);
      if (d <= radius) {
        s.empTimer = 3.2;
        s.fuel = 0;
        this.damageSoldier(s, damage, owner, 'emp', Math.atan2(s.y - y, s.x - x), true);
      }
    }
  }

  damageSoldier(target, amount, attacker, weaponId, hitAngle, bypassShield = false, hitY = null) {
    if (!target.alive) return;
    if (target.isPlayer && this.mods.godMode) {
      target.hp = target.maxHp;
      target.damageFlash = 0.16;
      this.spawnFloatText(target.x, target.y - 28, 'GOD', '#5ce675');
      return;
    }

    // Riot shield front block
    const active = target.weapons[target.activeSlot];
    if (!bypassShield && active?.id === 'riot') {
      const diff = Math.atan2(Math.sin(target.aimAngle - (hitAngle + Math.PI)), Math.cos(target.aimAngle - (hitAngle + Math.PI)));
      if (Math.abs(diff) < 1.05) {
        this.spawnWallSparks(target.x + Math.cos(target.aimAngle) * 14, target.y, Math.cos(target.aimAngle), Math.sin(target.aimAngle));
        this.spawnFloatText(target.x, target.y - 30, 'BLOCKED', '#8ad8ff');
        return;
      }
    }

    // Friendly fire is disabled in every team mode.
    if (this.isTeamMode() && attacker && attacker.id !== target.id && this.isSameTeam(attacker, target)) {
      this.spawnFloatText(target.x, target.y - 30, 'FRIENDLY', '#8ad8ff');
      return;
    }

    target.regenDelay = 4.2;
    target.damageFlash = 1.0;
    if (attacker && attacker.id !== target.id) {
      target.lastHitBy = attacker;
      target.lastHitWeapon = weaponId;
    }

    const noHeadshotWeapon = weaponId === 'melee' || weaponId === 'machete' || weaponId === 'gasnade'
      || weaponId === 'airstrike' || weaponId === 'emp' || weaponId === 'outofbounds';
    const headshotHit = !noHeadshotWeapon && hitY != null && hitY <= target.y - 14;

    // Apply the gun damage scale + headshot bonus once, so the HP loss, the
    // floating damage number and career stats all agree.
    if (!NON_GUN_DAMAGE.has(weaponId)) {
      amount = Math.round(amount * GUN_DAMAGE_SCALE * (headshotHit ? HEADSHOT_MULT : 1));
    } else {
      amount = Math.round(amount);
    }
    target.hp -= amount;

    if (attacker?.isPlayer && target.id !== attacker.id && this.matchStats
      && !['fragnade', 'gasnade', 'proxynade', 'empnade', 'smaw', 'rg6', 'airstrike', 'melee', 'machete', 'outofbounds'].includes(weaponId)) {
      this.matchStats.hits++;
      this.matchStats.damage += Math.min(amount, target.hp + amount);
      if (headshotHit) this.matchStats.headshots++;
    }

    if (attacker?.isPlayer && target.id !== attacker.id) {
      this.hitmarkerTimer = 0.16;
      this.hitmarkerKind = target.hp <= 0 ? 'kill' : (headshotHit ? 'headshot' : 'hit');
      if (this.hitmarkerSound !== false) {
        if (headshotHit) sfx.playHeadshot();
        else sfx.playHitmarker();
      }
    }

    if (target.isPlayer && attacker && attacker.id !== target.id) {
      this.damageDirs.push({
        angle: Math.atan2(attacker.y - target.y, attacker.x - target.x),
        life: 1.15,
        maxLife: 1.15,
        headshot: headshotHit,
        amount,
      });
      if (this.damageDirs.length > 4) this.damageDirs.shift();
    }

    // Blood particles + floating damage number
    for (let i = 0; i < 6; i++) {
      const a = hitAngle + (Math.random() - 0.5) * 1.1;
      const sp = 70 + Math.random() * 140;
      this.particles.push({
        x: target.x,
        y: target.y - 6,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        size: 2.5 + Math.random() * 2.5,
        color: '#c91d22',
        life: 0.35,
        maxLife: 0.35,
      });
    }
    if (this.showDamageNumbers !== false) {
      this.spawnFloatText(target.x + (Math.random() - 0.5) * 14, target.y - 28, `-${amount}`, target.isPlayer ? '#ff5959' : '#ffd147');
    }

    if (target.hp <= 0) {
      this.killSoldier(target, attacker, weaponId, { headshot: headshotHit });
    }
  }

  pushKillFeed(entry) {
    this.killFeed.unshift({
      killer: '',
      weapon: '',
      victim: '',
      text: '',
      ...entry,
      time: 3.2,
    });
    if (this.killFeed.length > 5) this.killFeed.pop();
  }

  killSoldier(victim, killer, weaponId, meta = {}) {
    const headshot = Boolean(meta.headshot);
    victim.alive = false;
    victim.hp = 0;
    victim.deaths++;
    victim.streak = 0;
    victim.respawnTimer = this.mode === 'survival' && victim.isPlayer ? 3.5 : (this.respawnDelay || 3.0);

    if (victim.isPlayer) {
      const camKiller = killer && killer.id !== victim.id ? killer : null;
      const camWeapon = camKiller ? (weaponId || 'unknown') : 'outofbounds';
      this.killcam = this.killcamEnabled === false ? null : {
        killerId: camKiller ? camKiller.id : null,
        killerName: camKiller ? camKiller.name : 'The Arena',
        killerTeam: camKiller ? camKiller.team : null,
        weaponId: camWeapon,
        weaponName: camKiller ? (WEAPONS[camWeapon]?.name || camWeapon) : 'Out of Bounds',
        headshot,
        distance: camKiller ? Math.round(Math.hypot(camKiller.x - victim.x, camKiller.y - victim.y) / 10) : 0,
        timer: 1.8,
        duration: 1.8,
      };
      if (camKiller && camKiller.alive) this.spectateTargetId = camKiller.id;
    }

    if (victim.carryingFlag) {
      const flag = this.flagById(victim.carryingFlag);
      if (flag) this.dropFlag(flag, victim.x, victim.y);
      victim.carryingFlag = null;
    }

    if (victim.isPlayer) sfx.setJetpack(false);
    if (victim.isPlayer || (this.player && Math.hypot(victim.x - this.player.x, victim.y - this.player.y) < 750)) {
      sfx.playDeath();
    }

    // Burst particles
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 180;
      this.particles.push({
        x: victim.x,
        y: victim.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 60,
        size: 3 + Math.random() * 3,
        color: i % 3 === 0 ? victim.color : '#b81d24',
        life: 0.5,
        maxLife: 0.5,
      });
    }

    this.spawnKillEffect(victim, killer);

    if (killer && killer.id !== victim.id) {
      killer.kills++;
      killer.streak++;
      if (killer.isPlayer && this.matchStats) {
        const key = weaponId || 'unknown';
        this.matchStats.weaponKills[key] = (this.matchStats.weaponKills[key] || 0) + 1;
      }

      if (this.mode === 'gungame') {
        const tier = Math.min(killer.kills, GUN_GAME_LADDER.length - 1);
        killer.gunTier = tier;
        const nextId = GUN_GAME_LADDER[tier];
        killer.weapons[0] = makeWeaponInstance(nextId);
        killer.activeSlot = 0;
        killer.dualWeapon = null;
        if (killer.isPlayer) {
          this.streakBanner = { text: `GUN GAME ${tier + 1}/${GUN_GAME_LADDER.length}: ${(WEAPONS[nextId]?.name || nextId).toUpperCase()}`, life: 2.0 };
          this.emitHud();
        }
      }

      const now = this.elapsed;
      if (now - (killer.lastKillAt ?? -999) <= 3.0) {
        killer.multiKillCount = (killer.multiKillCount || 0) + 1;
      } else {
        killer.multiKillCount = 1;
      }
      killer.lastKillAt = now;

      const firstBlood = !this.firstBloodDone;
      if (firstBlood) {
        this.firstBloodDone = true;
        if (killer.isPlayer) this.streakBanner = { text: 'FIRST BLOOD!', life: 2.0 };
      } else if (killer.isPlayer && killer.streak >= 2) {
        const titles = { 2: 'DOUBLE KILL!', 3: 'TRIPLE KILL!', 4: 'ULTRA KILL!', 5: 'RAMPAGE!' };
        this.streakBanner = { text: titles[killer.streak] || 'UNSTOPPABLE!', life: 2.0 };
      }
      const revenge = killer.lastKilledById != null && killer.lastKilledById === victim.id;
      if (revenge) killer.lastKilledById = null;
      victim.lastKilledById = killer.id;

      let event = 'kill';
      if (firstBlood) event = 'firstblood';
      else if (revenge) event = 'revenge';
      else if (killer.multiKillCount >= 4) event = 'multi';
      else if (killer.multiKillCount === 3) event = 'triple';
      else if (killer.multiKillCount === 2) event = 'double';
      else if (headshot) event = 'headshot';

      if (this.mode === 'survival' && !victim.isPlayer) {
        this.waveKills++;
      }
      const wName = weaponId === 'outofbounds' ? 'Out of Bounds' : (WEAPONS[weaponId]?.name || weaponId || 'Blast');
      this.pushKillFeed({
        killer: killer.name,
        weapon: weaponId || '',
        victim: victim.name,
        event,
        multi: killer.multiKillCount,
        headshot,
        text: `${killer.name} [${wName}] ${victim.name}`,
      });
    } else if (weaponId === 'outofbounds') {
      this.pushKillFeed({ killer: '', weapon: 'outofbounds', victim: victim.name, event: 'zone', text: `${victim.name} left combat zone` });
    } else {
      this.pushKillFeed({ killer: '', weapon: weaponId || 'explosion', victim: victim.name, event: 'blast', text: `${victim.name} blew up` });
    }

    if (killer && killer.isPlayer && !victim.isPlayer) {
      this.hitmarkerKind = 'kill';
      this.hitmarkerTimer = 0.2;
      if (this.hitmarkerSound !== false) sfx.playKillConfirm();
      this.awardKillstreak(killer);
    }

    if (this.mode === 'survival' && victim.isPlayer && victim.deaths >= 3) {
      this.finishMatch();
    }
  }

  // Equipped kill effects are cosmetic and replicated to every client because
  // they only spawn particles from data already inside the synced avatar.
  spawnKillEffect(victim, killer) {
    if (!killer || killer.id === victim.id) return;
    const effect = equippedCosmetic(killer.avatar, 'killEffect');
    const style = effect?.style || 'burst';
    const c1 = effect?.color || '#ffae38';
    const c2 = effect?.color2 || '#fff8d6';
    if (style === 'burst') return;
    const x = victim.x;
    const y = victim.y;

    this.particles.push({ x, y, vx: 0, vy: 0, size: 34, color: c1, life: 0.42, maxLife: 0.42, ring: true });
    this.particles.push({ x, y, vx: 0, vy: 0, size: 30, color: c2, life: 0.3, maxLife: 0.3, ring: true });

    const burst = (shape, count, speed, size) => {
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.5;
        const sp = speed * (0.65 + Math.random() * 0.6);
        this.particles.push({
          x, y,
          vx: Math.cos(ang) * sp,
          vy: Math.sin(ang) * sp - 30,
          size: size * (0.7 + Math.random() * 0.6),
          color: i % 3 === 0 ? c2 : c1,
          rot: ang,
          life: 0.38 + Math.random() * 0.2,
          maxLife: 0.58,
          shape,
          gravity: shape === 'cloud' ? -18 : 70,
          drag: 1.6,
        });
      }
    };

    if (style === 'skull') burst('skull', 5, 90, 6);
    else if (style === 'bolt') burst('bolt', 6, 150, 10);
    else if (style === 'frost') burst('shard', 9, 130, 5);
    else if (style === 'toxic') burst('cloud', 7, 60, 9);
    else if (style === 'star') burst('star', 8, 110, 5);
    else if (style === 'flame') {
      this.particles.push({ x, y, vx: 0, vy: 0, size: 30, color: c2, life: 0.24, maxLife: 0.24, starburst: true });
      for (let i = 0; i < 10; i++) {
        const ang = Math.random() * Math.PI * 2;
        const sp = 60 + Math.random() * 120;
        this.particles.push({
          x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 50,
          size: 3 + Math.random() * 3, color: c1, life: 0.5, maxLife: 0.5,
        });
      }
    }
  }

  // Killstreak rewards: 4 kills = UAV recon, 7 = airstrike, 10 = field medic.
  awardKillstreak(killer) {
    if (this._awardingStreak) return;
    const streak = killer.streak;
    const reward = streak === 4 ? 'uav' : streak === 7 ? 'airstrike' : streak === 10 ? 'medic' : null;
    if (!reward) return;

    this._awardingStreak = true;
    try {
      if (reward === 'uav') {
        killer.uavTimer = 8;
        this.streakBanner = { text: 'UAV RECON ONLINE', life: 2.2 };
      } else if (reward === 'airstrike') {
        this.streakBanner = { text: 'AIRSTRIKE INBOUND!', life: 2.2 };
        for (const s of this.soldiers) {
          if (!s.alive || s.isPlayer || s === killer) continue;
          this.spawnFloatText(s.x, s.y - 40, 'AIRSTRIKE', '#ffd147');
          this.damageSoldier(s, 42, killer, 'airstrike');
        }
      } else if (reward === 'medic') {
        killer.hp = Math.min(killer.maxHp, killer.hp + 60);
        killer.streak = 0;
        this.streakBanner = { text: 'FIELD MEDIC +60 HP', life: 2.2 };
      }
    } finally {
      this._awardingStreak = false;
    }
  }

  spawnWallSparks(x, y, nx, ny) {
    const base = Math.atan2(ny, nx);
    for (let i = 0; i < 5; i++) {
      const a = base + (Math.random() - 0.5) * 1.4;
      const sp = 70 + Math.random() * 130;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: 2.2,
        color: '#ffe380',
        life: 0.22,
        maxLife: 0.22,
      });
    }
  }

  spawnFloatText(x, y, text, color) {
    this.floatTexts.push({ x, y, text, color, life: 0.75 });
  }

  updateParticles(dt) {
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const sh = this.shells[i];
      sh.life -= dt;
      if (sh.life <= 0) {
        this.shells.splice(i, 1);
        continue;
      }
      sh.vy += 650 * this.map.gravityFactor * dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.angle += sh.spin * dt;
      const hit = resolveMapCircle(this.map, sh, 2.5, 0.45, 1);
      if (hit.grounded) {
        sh.vx *= 0.72;
        sh.spin *= 0.6;
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
    const particleCap = this.lowFx ? 45 : 85;
    if (this.particles.length > particleCap) {
      this.particles.splice(0, this.particles.length - particleCap);
    }
    for (const s of this.soldiers) {
      if (s.chatTimer > 0) {
        s.chatTimer -= dt;
        if (s.chatTimer <= 0) s.chatText = null;
      }
      if (s.uavTimer > 0) s.uavTimer = Math.max(0, s.uavTimer - dt);
    }
    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const fn = this.floatTexts[i];
      fn.life -= dt;
      fn.y -= 28 * dt;
      if (fn.life <= 0) this.floatTexts.splice(i, 1);
    }
    for (let i = this.killFeed.length - 1; i >= 0; i--) {
      this.killFeed[i].time -= dt;
      if (this.killFeed[i].time <= 0) this.killFeed.splice(i, 1);
    }
  }

  cycleZoom() {
    if (!this.player) return;
    const wpn = this.player.weapons[this.player.activeSlot];
    const cfg = this.getZoomConfig(wpn?.id);
    const max = Math.max(0, cfg.scales.length - 1);
    if (!Number.isFinite(this.camera.zoomDir) || this.camera.zoomDir === 0) this.camera.zoomDir = 1;
    this.camera.zoomIdx = Math.min(max, Math.max(0, this.camera.zoomIdx | 0));
    // Bounce at the ends instead of wrapping 3x straight back to 1x.
    if (this.camera.zoomIdx >= max) this.camera.zoomDir = -1;
    else if (this.camera.zoomIdx <= 0) this.camera.zoomDir = 1;
    this.camera.zoomIdx = Math.min(max, Math.max(0, this.camera.zoomIdx + this.camera.zoomDir));
  }

  clampZoomToWeapon() {
    if (!this.player) return;
    const wpn = this.player.weapons[this.player.activeSlot];
    const cfg = this.getZoomConfig(wpn?.id);
    this.camera.zoomIdx = Math.min(cfg.scales.length - 1, Math.max(0, this.camera.zoomIdx | 0));
  }

  getZoomConfig(wpnId) {
    // Zoom-out steps: 1x is the normal camera and the curve is intentionally
    // gentle. The deepest 6x step only reaches one-third scale (roughly the
    // old 3x view) so the world stays readable while still fitting the arena.
    // How far a weapon can go is limited by its range: shotguns stop at 2x,
    // SMGs/pistols at 3x, rifles at 4x, DMR/M16 at 5x and long-range optics
    // (sniper/PHASR) reach the full 6x.
    const st = WEAPONS[wpnId] || WEAPONS.deagle;
    const range = Number(st.range) || 0;
    let maxStep;
    if (range >= 1300) maxStep = 6;
    else if (range >= 1000) maxStep = 5;
    else if (range >= 750) maxStep = 4;
    else if (range >= 500) maxStep = 3;
    else if (range >= 250) maxStep = 2;
    else maxStep = 1;
    // Hidden zoom mod unlocks extra steps without changing what 1x means.
    const boost = Math.max(0, Math.round(((Number(this.mods?.zoomBoost) || 1) - 1) * 2));
    maxStep = Math.min(6, maxStep + boost);

    const DEEPEST = 1 / 3;
    const labels = [];
    const scales = [];
    for (let level = 1; level <= maxStep; level++) {
      labels.push(level);
      // Every step shares the same 6-level curve; a weapon cap only stops the
      // player early instead of re-stretching the curve to reach 1/3 scale.
      const t = (level - 1) / 5;
      scales.push(Number((1 - (1 - DEEPEST) * t).toFixed(4)));
    }
    return { scales, labels, maxStep };
  }

  showChatBubble(senderName, text, peerId = null) {
    const s = this.soldiers.find((x) => (peerId && x.peerId === peerId) || x.name === senderName);
    if (s) {
      s.chatText = String(text).slice(0, 48);
      s.chatTimer = 3.8;
    }
  }

  getSpectateTarget() {
    if (this.spectateTargetId != null) {
      const s = this.soldierById(this.spectateTargetId);
      if (s && s.alive) return s;
    }
    const alive = this.soldiers.filter((s) => s.alive && !s.isPlayer);
    const preferred = this.killcam && this.killcam.killerId != null
      ? this.soldierById(this.killcam.killerId)
      : null;
    const target = preferred && preferred.alive ? preferred : alive[0];
    if (target) this.spectateTargetId = target.id;
    return target || this.player;
  }

  cycleSpectate(dir = 1) {
    if (!this.player || this.player.alive) return null;
    const pool = this.soldiers.filter((s) => s.alive && !s.isPlayer);
    if (!pool.length) return null;
    let idx = pool.findIndex((s) => s.id === this.spectateTargetId);
    idx = idx < 0 ? 0 : (idx + dir + pool.length) % pool.length;
    this.spectateTargetId = pool[idx].id;
    this.killcam = null;
    return pool[idx];
  }

  updateCamera(dt) {
    if (!this.player) return;
    const spectating = !this.player.alive;
    const target = spectating ? this.getSpectateTarget() : this.player;
    if (!target) return;
    const wpn = target.weapons?.[target.activeSlot];
    const st = WEAPONS[wpn?.id] || WEAPONS.deagle;
    const { scales } = this.getZoomConfig(wpn?.id);
    const idx = Math.min(this.camera.zoomIdx, scales.length - 1);
    const baseScale = scales[idx] || 1;
    const viewLead = (st.viewOffset || 60) * (1 / baseScale);

    // Keep the on-screen label honest: 1x is always the normal camera on every
    // screen size and each step above it widens the view by the same factor.
    // Death cam punches in on the killer, then pulls back to a spectator frame.
    const spectateZoom = spectating ? (this.killcam ? 1.08 : 0.9) : 1;
    this.camera.targetZoom = baseScale * (this.finale ? 1.16 : 1) * spectateZoom;
    this.camera.zoom += (this.camera.targetZoom - this.camera.zoom) * Math.min(1, dt * 7);

    const aim = target.aimAngle ?? 0;
    const tx = target.x + Math.cos(aim) * viewLead * 0.9;
    const ty = target.y + Math.sin(aim) * viewLead * 0.6;
    this.camera.x += (tx - this.camera.x) * Math.min(1, dt * 8);
    this.camera.y += (ty - this.camera.y) * Math.min(1, dt * 8);
  }

  isSameTeam(a, b) {
    return Boolean(a && b && a.team && b.team && a.team === b.team);
  }

  getTeamScores() {
    if (this.mode === 'domination' || this.mode === 'ctf') {
      this.teamScores = { ...this.objectiveScore };
      return this.teamScores;
    }
    const scores = { blue: 0, red: 0 };
    for (const s of this.soldiers) {
      if (s.team && scores[s.team] !== undefined) scores[s.team] += s.kills || 0;
    }
    this.teamScores = scores;
    return scores;
  }

  beginFinale() {
    if (this.finale || this.state !== 'playing') return;
    this.finale = { timer: 1.25 };
    this.hitmarkerKind = 'kill';
    this.hitmarkerTimer = 0.24;
    this.shake = Math.min(14, this.shake + 7);
    this.streakBanner = { text: 'FINAL KILL — SLOW MOTION', life: 1.3 };
    sfx.playKillConfirm();
  }

  finishMatch() {
    this.state = 'ended';
    this.finale = null;
    sfx.setJetpack(false);
    this.emitHud();
    if (this.netMode === 'host' && this.net) {
      this.net.sendSnapshot(this.serializeSnapshot());
    }
    if (this.onMatchEnd) {
      const sorted = [...this.soldiers].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
      const teamScores = this.isTeamMode() ? this.getTeamScores() : null;
      const playerWon = teamScores
        ? Boolean(this.player?.team) && teamScores[this.player.team] > teamScores[this.player.team === 'blue' ? 'red' : 'blue']
        : this.mode === 'gungame'
          ? Boolean(this.player && this.player.kills >= this.killLimit)
          : Boolean(sorted[0]?.isPlayer);
      if (playerWon && this.mode !== 'survival') sfx.playVictory();
      this.onMatchEnd({
        mode: this.mode,
        wave: this.wave,
        standings: sorted,
        teamScores,
        win: playerWon,
        matchStats: this.matchStats ? JSON.parse(JSON.stringify(this.matchStats)) : null,
        objectives: this.getObjectiveHud(),
      });
    }
  }

  emitHud() {
    if (!this.onHudUpdate || !this.player) return;
    const p = this.player;
    const wpn = p.weapons[p.activeSlot];
    const st = WEAPONS[wpn?.id] || {};
    const { labels } = this.getZoomConfig(wpn?.id);
    const zLabel = labels[Math.min(this.camera.zoomIdx, labels.length - 1)] || 1;
    this.onHudUpdate({
      hp: Math.ceil(p.hp),
      maxHp: p.maxHp,
      fuel: Math.round(p.fuel),
      maxFuel: p.maxFuel,
      alive: p.alive,
      outOfBounds: Boolean(p.outOfBounds),
      respawnTimer: Math.ceil(p.respawnTimer),
      weaponId: wpn?.id || 'uzi',
      dualWeaponId: p.dualWeapon?.id || null,
      weaponName: (p.dualWeapon ? 'Dual ' : '') + (st.name || wpn?.id || ''),
      ammo: wpn?.ammo ?? 0,
      reserve: wpn?.reserve ?? 0,
      reloading: Boolean(wpn?.reloading),
      reloadProgress: wpn?.reloading && wpn?.reloadTotal ? Math.max(0, Math.min(1, 1 - wpn.reloadTimer / wpn.reloadTotal)) : 0,
      ammoCapacity: st.ammoCapacity || 0,
      streakBanner: this.streakBanner ? this.streakBanner.text : null,
      mods: { ...this.mods },
      grenadeType: p.activeGrenade,
      grenadeName: WEAPONS[p.activeGrenade]?.name || p.activeGrenade,
      grenadeCount: p.grenades[p.activeGrenade] || 0,
      nearPickup: p.nearPickup ? (WEAPONS[p.nearPickup.itemId]?.name || p.nearPickup.itemId) : null,
      zoomLabel: zLabel,
      kills: p.kills,
      deaths: p.deaths,
      streak: p.streak,
      timeLeft: Math.ceil(this.timeLeft),
      wave: this.wave,
      waveLeft: Math.max(0, this.waveTarget - this.waveKills),
      mode: this.mode,
      killLimit: this.killLimit,
      team: p.team || null,
      teamScores: this.isTeamMode() ? this.getTeamScores() : null,
      objectives: this.getObjectiveHud(),
      carryingFlag: p.carryingFlag || null,
      gunTier: p.gunTier || 0,
      gunTotal: GUN_GAME_LADDER.length,
      finale: Boolean(this.finale),
      spectating: !p.alive,
      spectateName: !p.alive ? (this.getSpectateTarget()?.name || '') : null,
      spectateTeam: !p.alive ? (this.getSpectateTarget()?.team || null) : null,
      spectateHp: !p.alive ? Math.max(0, Math.ceil(this.getSpectateTarget()?.hp || 0)) : null,
      killcam: this.killcam ? {
        killerName: this.killcam.killerName,
        weaponName: this.killcam.weaponName,
        headshot: Boolean(this.killcam.headshot),
        distance: this.killcam.distance,
        timer: this.killcam.timer,
        duration: this.killcam.duration,
      } : null,
      killFeed: this.killFeed,
      leaderboard: [...this.soldiers]
        .filter((s) => this.mode !== 'survival' || s.isPlayer)
        .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)
        .slice(0, 5),
    });
  }

  serializeSnapshot() {
    return {
      st: this.state,
      t: Math.round(this.timeLeft * 10) / 10,
      s: this.soldiers.map((s) => ({
        id: s.id,
        pid: s.peerId,
        nm: s.name,
        av: s.avatar,
        x: Math.round(s.x),
        y: Math.round(s.y),
        vx: Math.round(s.vx),
        vy: Math.round(s.vy),
        a: Math.round(s.aimAngle * 100) / 100,
        hp: Math.round(s.hp),
        fl: Math.round(s.fuel),
        mfl: s.maxFuel,
        g: s.grounded ? 1 : 0,
        c: s.crouching ? 1 : 0,
        j: s.jetActive ? 1 : 0,
        al: s.alive ? 1 : 0,
        rt: Math.round(s.respawnTimer * 10) / 10,
        k: s.kills,
        d: s.deaths,
        sl: s.activeSlot,
        w: s.weapons.map((w) => ({ id: w.id, am: w.ammo, rs: w.reserve, rl: w.reloading ? 1 : 0 })),
        dw: s.dualWeapon ? s.dualWeapon.id : null,
        ag: s.activeGrenade,
        gr: s.grenades,
        rf: Math.round((s.recoilAnim || 0) * 10) / 10,
        mf: Math.round((s.muzzleFlash || 0) * 10) / 10,
        ms: Math.round((s.meleeSwingTimer || 0) * 100) / 100,
        np: s.nearPickup ? s.nearPickup.id : null,
      })),
      p: this.projectiles.slice(0, 40).map((p) => ({
        x: Math.round(p.x),
        y: Math.round(p.y),
        px: Math.round(p.prevX ?? p.x),
        py: Math.round(p.prevY ?? p.y),
        vx: Math.round(p.vx),
        vy: Math.round(p.vy),
        col: p.color,
        sz: p.size,
      })),
      gr: this.grenades.slice(0, 20).map((g) => ({
        x: Math.round(g.x),
        y: Math.round(g.y),
        an: Math.round((g.angle || 0) * 100) / 100,
        ty: g.type,
        ar: g.armed ? 1 : 0,
      })),
      pk: this.pickups.map((pk) => ({
        id: pk.id,
        ac: pk.active ? 1 : 0,
        it: pk.itemId,
      })),
      kf: this.killFeed.slice(0, 4),
    };
  }

  applySnapshot(snap) {
    if (!snap || this.netMode !== 'client') return;
    if (snap.st === 'ended' && this.state === 'playing') {
      this.finishMatch();
      return;
    }
    this.timeLeft = snap.t ?? this.timeLeft;
    if (Array.isArray(snap.s)) {
      for (const sd of snap.s) {
        let s = this.soldiers.find((x) => (sd.pid && x.peerId === sd.pid) || x.id === sd.id);
        if (!s) continue;
        if (sd.nm) s.name = sd.nm;
        if (sd.av) s.avatar = sd.av;
        s.targetX = sd.x;
        s.targetY = sd.y;
        s.targetVx = sd.vx;
        s.targetVy = sd.vy;
        s.targetAim = sd.a;
        if (Math.hypot(sd.x - s.x, sd.y - s.y) > 180) {
          s.x = sd.x; s.y = sd.y;
          s.prevX = sd.x; s.prevY = sd.y;
        }
        s.hp = sd.hp;
        s.fuel = sd.fl;
        s.maxFuel = sd.mfl || 100;
        s.grounded = Boolean(sd.g);
        s.crouching = Boolean(sd.c);
        s.jetActive = Boolean(sd.j);
        s.alive = Boolean(sd.al);
        s.respawnTimer = sd.rt || 0;
        s.kills = sd.k || 0;
        s.deaths = sd.d || 0;
        s.activeSlot = sd.sl || 0;
        if (Array.isArray(sd.w)) {
          s.weapons = sd.w.map((w) => ({ id: w.id, ammo: w.am, reserve: w.rs, reloading: Boolean(w.rl), cooldown: 0 }));
        }
        s.dualWeapon = sd.dw ? makeWeaponInstance(sd.dw) : null;
        s.activeGrenade = sd.ag || 'fragnade';
        if (sd.gr) s.grenades = sd.gr;
        s.recoilAnim = sd.rf || 0;
        s.muzzleFlash = sd.mf || 0;
        s.meleeSwingTimer = sd.ms || 0;
        s.nearPickup = sd.np !== null && sd.np !== undefined ? this.pickups.find((p) => p.id === sd.np) || null : null;
      }
    }
    if (Array.isArray(snap.p)) {
      this.projectiles = snap.p.map((p) => ({
        x: p.x, y: p.y, prevX: p.px, prevY: p.py, vx: p.vx, vy: p.vy, color: p.col || '#ffe875', size: p.sz || 2.5,
      }));
    }
    if (Array.isArray(snap.gr)) {
      this.grenades = snap.gr.map((g) => ({
        x: g.x, y: g.y, prevX: g.x, prevY: g.y, angle: g.an, prevAngle: g.an, type: g.ty, armed: Boolean(g.ar),
      }));
    }
    if (Array.isArray(snap.pk)) {
      for (const pk of snap.pk) {
        const local = this.pickups[pk.id];
        if (local) {
          local.active = Boolean(pk.ac);
          local.itemId = pk.it;
        }
      }
    }
    if (Array.isArray(snap.kf)) {
      this.killFeed = snap.kf;
    }
  }

  playRemoteAudioCue(cue) {
    if (!cue || !this.player) return;
    const dist = Math.hypot((cue.x ?? this.player.x) - this.player.x, (cue.y ?? this.player.y) - this.player.y);
    const factor = Math.max(0, 1 - dist / 950);
    if (cue.k === 'shot' && factor > 0.04) {
      sfx.playShot(cue.id, factor);
    } else if (cue.k === 'exp') {
      if (factor > 0.04) sfx.playExplosion(factor);
      this.particles.push({ x: cue.x, y: cue.y, vx: 0, vy: 0, size: (cue.r || 90) * 0.85, color: '#fff8d6', life: 0.22, maxLife: 0.22, starburst: true });
      this.particles.push({ x: cue.x, y: cue.y, vx: 0, vy: 0, size: (cue.r || 90) * 0.68, color: '#ffae38', life: 0.3, maxLife: 0.3, ring: true });
    }
  }
}
