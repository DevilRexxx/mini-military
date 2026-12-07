// Phaser 4 GPU WebGL Arena Scene Bridge for Mini Military
// Powers GPU chunked terrain caching (<=1024px slices for mobile WebGL safety),
// multi-layer parallax, GPU particle emitters, additive lighting & shockwaves,
// articulated GPU soldier sprites, camera shake, and rock-solid automatic 2D fallback.
import { computeAimLaser } from './aim.js';

export class PhaserArenaBridge {
  constructor(canvas, hostRenderer, art) {
    this.canvas = canvas;
    this.host = hostRenderer;
    this.art = art;
    this.game = null;
    this.scene = null;
    this.ready = false;
    this.failed = false;
    this.latestGame = null;
    // Render the 3D-ish world at a slightly lower internal resolution on
    // phones and upscale it with CSS. The HUD stays full resolution, so text
    // stays crisp while the expensive WebGL scene gets much cheaper.
    this.renderScale = hostRenderer.lowFx ? 0.8 : 1;
    this.curW = Math.max(320, Math.round((hostRenderer.viewW || 960) * this.renderScale));
    this.curH = Math.max(180, Math.round((hostRenderer.viewH || 540) * this.renderScale));
    this.lowFx = Boolean(hostRenderer.lowFx);
    this.minimumFx = Boolean(hostRenderer.minimumFx);
    this.active = true;

    if (typeof window === 'undefined' || typeof window.Phaser === 'undefined' || !canvas) {
      this.failed = true;
      return;
    }
    const Phaser = window.Phaser;
    const bridge = this;

    class ArenaScene extends Phaser.Scene {
      constructor() {
        super('ArenaScene');
        this.mapKey = null;
        this.mapChunkKeys = [];
        this.mapSprites = [];
        this.bgSprite = null;
        this.bgTheme = null;
        this.oobGfx = null;
        this.worldGfx = null;
        this.soldiersMap = new Map();
        this.pickupPool = [];
        this.grenadePool = [];
        this.floatTextsPool = [];
        this.bakedParts = new Set();
        this.emitFire = null;
        this.emitSpark = null;
        this.emitSmoke = null;
        this.emitBlood = null;
        this.lastShakeTrigger = 0;
        this.errCount = 0;
      }

      create() {
        try {
          bridge.scene = this;
          this.cameras.main.setBackgroundColor('#0d131d');
          this.bakeParticleTextures();
          this.bakeAllWeaponAndNadeTextures();

          this.oobGfx = this.add.graphics().setDepth(4);
          this.worldGfx = this.add.graphics().setDepth(18);

          this.emitSmoke = this.add.particles(0, 0, 'fx_smoke', {
            lifespan: { min: 260, max: 620 },
            speed: { min: 18, max: 110 },
            scale: { start: 0.35, end: 1.45 },
            alpha: { start: 0.62, end: 0 },
            gravityY: -45,
            emitting: false,
          }).setDepth(21);

          this.emitFire = this.add.particles(0, 0, 'fx_glow', {
            lifespan: { min: 140, max: 360 },
            speed: { min: 30, max: 210 },
            scale: { start: 0.72, end: 0.08 },
            alpha: { start: 0.95, end: 0 },
            tint: [0xfff08a, 0xff8c1a, 0xff3b1f],
            blendMode: Phaser.BlendModes.ADD,
            gravityY: -90,
            emitting: false,
          }).setDepth(24);

          this.emitSpark = this.add.particles(0, 0, 'fx_spark', {
            lifespan: { min: 120, max: 290 },
            speed: { min: 90, max: 360 },
            scale: { start: 0.9, end: 0.15 },
            alpha: { start: 1, end: 0 },
            tint: [0xffffff, 0xfde047, 0xf97316],
            blendMode: Phaser.BlendModes.ADD,
            gravityY: 260,
            emitting: false,
          }).setDepth(25);

          this.emitBlood = this.add.particles(0, 0, 'fx_blood', {
            lifespan: { min: 220, max: 460 },
            speed: { min: 45, max: 195 },
            scale: { start: 0.75, end: 0.25 },
            alpha: { start: 0.9, end: 0 },
            gravityY: 520,
            emitting: false,
          }).setDepth(22);

          bridge.ready = true;
          // The menu may have already asked the bridge to idle before Phaser
          // finished booting; honour that so we do not burn a hidden 60fps.
          if (!bridge.active && bridge.game?.loop) {
            try { bridge.game.loop.sleep(); } catch { /* ignore */ }
          }
        } catch (err) {
          console.error('Phaser create fallback:', err);
          bridge.ready = false;
          bridge.failed = true;
        }
      }

      makeCanvasTex(key, w, h, drawFn) {
        if (this.textures.exists(key)) return;
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const g = c.getContext('2d');
        drawFn(g, w, h);
        this.textures.addCanvas(key, c);
      }

      bakeParticleTextures() {
        this.makeCanvasTex('fx_glow', 48, 48, (g) => {
          const rg = g.createRadialGradient(24, 24, 2, 24, 24, 23);
          rg.addColorStop(0, 'rgba(255,255,255,1)');
          rg.addColorStop(0.35, 'rgba(255,215,105,0.85)');
          rg.addColorStop(0.75, 'rgba(255,105,20,0.32)');
          rg.addColorStop(1, 'rgba(255,60,0,0)');
          g.fillStyle = rg;
          g.fillRect(0, 0, 48, 48);
        });

        this.makeCanvasTex('fx_spark', 20, 8, (g) => {
          g.fillStyle = '#ffffff';
          g.beginPath();
          g.roundRect(1, 1.5, 18, 5, 2.5);
          g.fill();
        });

        this.makeCanvasTex('fx_smoke', 48, 48, (g) => {
          const rg = g.createRadialGradient(24, 24, 4, 24, 24, 22);
          rg.addColorStop(0, 'rgba(215,220,228,0.75)');
          rg.addColorStop(0.55, 'rgba(130,138,150,0.45)');
          rg.addColorStop(1, 'rgba(70,76,86,0)');
          g.fillStyle = rg;
          g.fillRect(0, 0, 48, 48);
        });

        this.makeCanvasTex('fx_blood', 14, 14, (g) => {
          g.fillStyle = '#dc2626';
          g.beginPath();
          g.arc(7, 7, 5.5, 0, Math.PI * 2);
          g.fill();
        });

        this.makeCanvasTex('fx_ring', 96, 96, (g) => {
          const rg = g.createRadialGradient(48, 48, 28, 48, 48, 46);
          rg.addColorStop(0, 'rgba(255,190,60,0)');
          rg.addColorStop(0.55, 'rgba(255,195,80,0.75)');
          rg.addColorStop(0.85, 'rgba(255,120,25,0.85)');
          rg.addColorStop(1, 'rgba(255,80,0,0)');
          g.fillStyle = rg;
          g.fillRect(0, 0, 96, 96);
        });

        this.makeCanvasTex('fx_shadow', 40, 14, (g) => {
          g.fillStyle = 'rgba(0,0,0,0.34)';
          g.beginPath();
          g.ellipse(20, 7, 17, 5, 0, 0, Math.PI * 2);
          g.fill();
        });

        this.makeCanvasTex('fx_leg', 16, 24, (g) => {
          g.strokeStyle = '#12151b';
          g.lineWidth = 7.5;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(8, 3);
          g.lineTo(8, 17);
          g.stroke();
          g.strokeStyle = '#334155';
          g.lineWidth = 4.2;
          g.stroke();
          g.fillStyle = '#111419';
          g.fillRect(4, 15, 9, 6);
        });
      }

      bakeAllWeaponAndNadeTextures() {
        const { WEAPONS, drawDetailedWeapon, drawDetailedGrenade } = bridge.art;
        for (const id of Object.keys(WEAPONS || {})) {
          this.makeCanvasTex(`wpn_${id}`, 112, 48, (g) => {
            drawDetailedWeapon(g, id, 46, 24, 1, false);
          });
        }
        for (const nade of ['fragnade', 'gasnade', 'proxynade', 'empnade']) {
          this.makeCanvasTex(`nade_${nade}`, 40, 40, (g) => {
            drawDetailedGrenade(g, nade, 20, 20, 0, 0, 0, 1);
          });
        }
      }

      ensureBackdrop(game, viewW, viewH, camZ = 1) {
        const map = game.map;
        const theme = map?.theme || 'jungle';
        const img = bridge.art.getBackdropImage(theme);
        const bgKey = `bg_tex_${theme}`;
        const hasLoaded = Boolean(img && img.naturalWidth > 0);
        const texStateKey = `${theme}_${hasLoaded ? 1 : 0}`;

        if (this.bgTheme !== texStateKey || !this.textures.exists(bgKey)) {
          if (this.textures.exists(bgKey)) this.textures.remove(bgKey);
          const c = document.createElement('canvas');
          if (hasLoaded) {
            const maxDim = 1024;
            const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
            c.width = Math.max(256, Math.round(img.naturalWidth * scale));
            c.height = Math.max(256, Math.round(img.naturalHeight * scale));
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          } else {
            const th = bridge.art.THEMES[theme] || bridge.art.THEMES.jungle;
            c.width = 512;
            c.height = 512;
            const g = c.getContext('2d');
            const sky = g.createLinearGradient(0, 0, 0, 512);
            sky.addColorStop(0, th.skyTop);
            sky.addColorStop(0.6, th.skyMid);
            sky.addColorStop(1, th.skyBot);
            g.fillStyle = sky;
            g.fillRect(0, 0, 512, 512);
          }
          this.textures.addCanvas(bgKey, c);
          if (this.bgSprite) this.bgSprite.destroy();
          this.bgSprite = this.add.tileSprite(0, 0, viewW * 2.4, viewH * 2.4, bgKey)
            .setScrollFactor(0)
            .setDepth(-10);
          this.bgTheme = texStateKey;
        }

        if (this.bgSprite) {
          const texSrc = this.textures.get(bgKey)?.getSourceImage();
          const sc = texSrc?.height ? Math.max(viewW / texSrc.width, viewH / texSrc.height) * 1.15 : 1;
          const effZ = Math.max(0.05, camZ);
          this.bgSprite.setPosition(viewW * 0.5, viewH * 0.5);
          this.bgSprite.setSize(viewW / Math.max(0.25, sc) + 40, viewH / Math.max(0.25, sc) + 40);
          this.bgSprite.setScale(sc / effZ);
          this.bgSprite.tilePositionX = (game.camera?.x || 0) * 0.14;
          this.bgSprite.tilePositionY = (game.camera?.y || 0) * 0.04;
        }
      }

      ensureMapTexture(game) {
        const map = game.map;
        if (!map) return;
        const mKey = `${map.id}_${map.width}`;
        if (this.mapKey === mKey && this.mapSprites.length > 0) return;

        if (!bridge.host.tileCache || bridge.host.cachedMapId !== mKey) {
          bridge.host.buildMapCache(map);
        }

        for (const sp of this.mapSprites) sp.destroy();
        this.mapSprites = [];
        for (const ck of this.mapChunkKeys) {
          if (this.textures.exists(ck)) this.textures.remove(ck);
        }
        this.mapChunkKeys = [];

        // Slice wide maps into <=1024px chunks so every mobile GPU WebGL MAX_TEXTURE_SIZE works cleanly
        const src = bridge.host.tileCache;
        const chunkW = 1024;
        const chunkH = 1024;
        for (let cy = 0; cy < src.height; cy += chunkH) {
          const ch = Math.min(chunkH, src.height - cy);
          for (let cx = 0; cx < src.width; cx += chunkW) {
            const cw = Math.min(chunkW, src.width - cx);
            const sliceKey = `map_${mKey}_${cx}_${cy}`;
            const sliceCanvas = document.createElement('canvas');
            sliceCanvas.width = cw;
            sliceCanvas.height = ch;
            sliceCanvas.getContext('2d').drawImage(src, cx, cy, cw, ch, 0, 0, cw, ch);
            this.textures.addCanvas(sliceKey, sliceCanvas);
            this.mapChunkKeys.push(sliceKey);
            const sp = this.add.image(cx, cy, sliceKey).setOrigin(0, 0).setDepth(2);
            this.mapSprites.push(sp);
          }
        }
        this.mapKey = mKey;

        const mapMaxW = map.width * map.tileSize;
        const mapMaxH = map.height * map.tileSize;
        this.oobGfx.clear();
        this.oobGfx.lineStyle(2.5, 0xef4444, 0.52);
        for (let dx = 0; dx < mapMaxW; dx += 24) {
          this.oobGfx.lineBetween(dx, -480, Math.min(mapMaxW, dx + 13), -480);
          this.oobGfx.lineBetween(dx, mapMaxH + 420, Math.min(mapMaxW, dx + 13), mapMaxH + 420);
        }
      }

      getSoldierAvatarKey(s) {
        const av = s.avatar || {};
        return [
          av.skin || 'peach',
          av.suit || 'olive',
          av.hat || 'helmet',
          av.hair || 'short',
          av.hairColor || 'black',
          av.beard || 'stubble',
          av.eyewear || 'classic',
          av.pack || 'twin',
        ].join('|');
      }

      ensureSoldierPartTextures(s, avKey) {
        if (this.bakedParts.has(avKey)) return;
        this.bakedParts.add(avKey);
        const av = s.avatar || {};
        const suit = bridge.art.SUIT_PRESETS[av.suit] || bridge.art.SUIT_PRESETS.olive;
        const packId = av.pack || 'twin';

        this.makeCanvasTex(`pack_${avKey}`, 64, 64, (g) => {
          g.translate(32, 32);
          bridge.art.drawJetpack(g, 1, 0, packId, false, 100, 100, 0);
        });
        this.makeCanvasTex(`torso_${avKey}`, 56, 56, (g) => {
          g.translate(28, 28);
          bridge.art.drawCommandoTorso(g, 1, 0, suit);
        });
        this.makeCanvasTex(`head_${avKey}`, 64, 72, (g) => {
          g.translate(32, 46);
          bridge.art.drawCommandoHead(g, 1, 0, suit, av, 0);
        });
      }

      getOrCreateSoldierNode(s, idx) {
        const avKey = this.getSoldierAvatarKey(s);
        this.ensureSoldierPartTextures(s, avKey);

        let node = this.soldiersMap.get(idx);
        if (!node) {
          const cont = this.add.container(s.x, s.y).setDepth(12);
          const shadow = this.add.image(0, 26, 'fx_shadow');
          const jetGlow = this.add.image(-12, 16, 'fx_glow')
            .setBlendMode(Phaser.BlendModes.ADD)
            .setScale(0.55, 0.85)
            .setVisible(false);
          const legBack = this.add.image(-3, 9, 'fx_leg').setOrigin(0.5, 0.15);
          const legFront = this.add.image(3, 9, 'fx_leg').setOrigin(0.5, 0.15);
          const pack = this.add.image(0, 0, `pack_${avKey}`);
          const torso = this.add.image(0, 0, `torso_${avKey}`);
          const head = this.add.image(0, -18, `head_${avKey}`);
          const wpn = this.add.image(4, -2, 'wpn_uzi').setOrigin(46 / 112, 0.5);
          const dualWpn = this.add.image(4, -2, 'wpn_uzi').setOrigin(46 / 112, 0.5).setVisible(false);
          const muzzleOrb = this.add.image(0, 0, 'fx_glow')
            .setBlendMode(Phaser.BlendModes.ADD)
            .setScale(0.75)
            .setVisible(false);
          const hpGfx = this.add.graphics();
          // Text is authored large and counter-scaled so it stays crisp and
          // screen-sized at every zoom level (including 6x zoom-out).
          const nameTxt = this.add.text(0, -45, s.name || 'Commando', {
            fontFamily: 'system-ui, sans-serif',
            fontSize: '44px',
            fontStyle: 'bold',
            color: s.isPlayer ? '#86efac' : '#f8fafc',
            stroke: '#000000',
            strokeThickness: 12,
          }).setOrigin(0.5, 0.5).setScale(0.25);
          const chatTxt = this.add.text(0, -64, '', {
            fontFamily: 'system-ui, sans-serif',
            fontSize: '42px',
            fontStyle: 'bold',
            color: '#f8fafc',
            backgroundColor: '#0f1723',
            padding: { x: 24, y: 12 },
          }).setOrigin(0.5, 0.5).setScale(0.25).setVisible(false);

          cont.add([shadow, jetGlow, legBack, legFront, pack, torso, head, dualWpn, wpn, muzzleOrb, hpGfx, nameTxt, chatTxt]);
          node = { cont, shadow, jetGlow, legBack, legFront, pack, torso, head, wpn, dualWpn, muzzleOrb, hpGfx, nameTxt, chatTxt, avKey };
          this.soldiersMap.set(idx, node);
        } else if (node.avKey !== avKey) {
          node.pack.setTexture(`pack_${avKey}`);
          node.torso.setTexture(`torso_${avKey}`);
          node.head.setTexture(`head_${avKey}`);
          node.avKey = avKey;
        }
        return node;
      }

      spawnShockwave(x, y, size) {
        const ring = this.add.image(x, y, 'fx_ring')
          .setBlendMode(Phaser.BlendModes.ADD)
          .setScale(0.25)
          .setDepth(23);
        const maxScale = Math.max(0.9, (size || 70) / 42);
        this.tweens.add({
          targets: ring,
          scaleX: maxScale,
          scaleY: maxScale,
          alpha: 0,
          duration: 320,
          ease: 'Quad.easeOut',
          onComplete: () => ring.destroy(),
        });
      }

      syncSoldiers(game, alpha) {
        const lerp = (a, b) => a + (b - a) * alpha;
        const lerpAng = (a, b) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * alpha;

        for (let idx = 0; idx < game.soldiers.length; idx++) {
          const s = game.soldiers[idx];
          const node = this.getOrCreateSoldierNode(s, idx);
          if (!s.alive) {
            node.cont.setVisible(false);
            continue;
          }
          node.cont.setVisible(true);

          const sx = lerp(s.prevX ?? s.x, s.x);
          const sy = lerp(s.prevY ?? s.y, s.y);
          const sAim = lerpAng(s.prevAimAngle ?? s.aimAngle, s.aimAngle);
          const sLean = lerp(s.prevLeanAngle ?? (s.leanAngle || 0), s.leanAngle || 0);
          const sWalk = lerp(s.prevWalkPhase ?? (s.walkPhase || 0), s.walkPhase || 0);
          const facing = Math.cos(sAim) >= 0 ? 1 : -1;

          node.cont.setPosition(sx, sy);
          node.cont.setScale(s.crouching ? 0.94 : 1, s.crouching ? 0.85 : 1);
          node.cont.setRotation(sLean);

          node.shadow.setVisible(s.grounded);
          node.pack.setFlipX(facing < 0);
          node.torso.setFlipX(facing < 0);
          node.head.setFlipX(facing < 0);

          if (s.crouching) {
            node.legBack.setRotation(-facing * 0.45);
            node.legFront.setRotation(facing * 0.45);
          } else if (!s.grounded) {
            node.legBack.setRotation(facing * 0.25);
            node.legFront.setRotation(facing * 0.12);
          } else if (Math.abs(s.vx) > 8) {
            const ang = Math.sin(sWalk) * 0.65;
            node.legBack.setRotation(-ang);
            node.legFront.setRotation(ang);
          } else {
            node.legBack.setRotation(0.06);
            node.legFront.setRotation(-0.06);
          }

          const wpnId = s.weapons?.[s.activeSlot]?.id || 'uzi';
          const wpnKey = this.textures.exists(`wpn_${wpnId}`) ? `wpn_${wpnId}` : 'wpn_uzi';
          if (node.wpn.texture.key !== wpnKey) node.wpn.setTexture(wpnKey);
          const rec = (s.recoilAnim || 0) * 5.2;
          const swingAng = (s.meleeSwingTimer || 0) > 0 ? Math.sin((s.meleeSwingTimer / 0.25) * Math.PI) * 1.05 * facing : 0;
          node.wpn.setPosition(facing * 4 - Math.cos(sAim) * rec, -2 - Math.sin(sAim) * rec);
          node.wpn.setRotation(sAim + swingAng);
          node.wpn.setFlipY(facing < 0);

          if (s.dualWeapon?.id) {
            const dKey = this.textures.exists(`wpn_${s.dualWeapon.id}`) ? `wpn_${s.dualWeapon.id}` : wpnKey;
            if (node.dualWpn.texture.key !== dKey) node.dualWpn.setTexture(dKey);
            node.dualWpn.setVisible(true);
            node.dualWpn.setPosition(facing * 6, 3);
            node.dualWpn.setRotation(sAim + 0.08 * facing);
            node.dualWpn.setFlipY(facing < 0);
          } else {
            node.dualWpn.setVisible(false);
          }

          const jetOn = Boolean(s.jetActive && s.fuel > 0 && !s.empTimer);
          node.jetGlow.setVisible(jetOn);
          if (jetOn) {
            const isBoost = (s.maxFuel || 100) > 110 || s.avatar?.pack === 'nitro';
            node.jetGlow.setPosition(-facing * 13, 15);
            node.jetGlow.setTint(isBoost ? 0x38bdf8 : 0xff7b1c);
            node.jetGlow.setScale(0.42 + Math.random() * 0.25, 0.72 + Math.random() * 0.35);
            if (!bridge.lowFx && !bridge.minimumFx && Math.random() < 0.48) {
              this.emitFire.emitParticleAt(sx - facing * 13, sy + 16, 1);
            }
          }

          const flashing = (s.muzzleFlash || 0) > 0.15;
          node.muzzleOrb.setVisible(flashing);
          if (flashing) {
            const mx = Math.cos(sAim) * 32;
            const my = -2 + Math.sin(sAim) * 32;
            node.muzzleOrb.setPosition(mx, my);
            node.muzzleOrb.setTint(wpnId === 'phasr' || wpnId === 'emp' ? 0x48e8ff : 0xfde047);
            node.muzzleOrb.setAlpha(Math.min(1, s.muzzleFlash));
            if (s.muzzleFlash > 0.72 && !s._gpuFlashed) {
              s._gpuFlashed = true;
              this.emitSpark.explode(bridge.minimumFx ? 0 : bridge.lowFx ? 2 : 4, sx + mx, sy + my);
            }
          } else {
            s._gpuFlashed = false;
          }

          const nameVal = s.name || 'Commando';
          if (node._name !== nameVal) {
            node._name = nameVal;
            node.nameTxt.setText(nameVal);
          }
          const nameColor = s.isPlayer ? '#86efac' : '#f8fafc';
          if (node._nameColor !== nameColor) {
            node._nameColor = nameColor;
            node.nameTxt.setColor(nameColor);
          }
          const hpKey = s.isPlayer ? -1 : Math.round(s.hp * 4);
          if (node._hpKey !== hpKey) {
            node._hpKey = hpKey;
            node.hpGfx.clear();
            if (!s.isPlayer) {
              const pct = Math.max(0, Math.min(1, s.hp / Math.max(1, s.maxHp)));
              node.hpGfx.fillStyle(0x0a0d14, 0.78);
              node.hpGfx.fillRect(-19, -39, 38, 6);
              node.hpGfx.fillStyle(pct > 0.5 ? 0x43d96b : pct > 0.25 ? 0xf5b324 : 0xff3b3b, 1);
              node.hpGfx.fillRect(-18, -38, 36 * pct, 4);
            }
          }

          if (s.chatText && s.chatTimer > 0) {
            if (node._chat !== s.chatText) {
              node._chat = s.chatText;
              node.chatTxt.setText(s.chatText);
            }
            node.chatTxt.setVisible(true);
          } else {
            node.chatTxt.setVisible(false);
          }
        }

        for (const [idx, node] of this.soldiersMap.entries()) {
          if (idx >= game.soldiers.length) node.cont.setVisible(false);
        }
      }

      syncPickupsAndGrenades(game, alpha) {
        const lerp = (a, b) => a + (b - a) * alpha;
        const pickups = (game.pickups || []).filter((p) => p.active);
        while (this.pickupPool.length < pickups.length) {
          const cont = this.add.container(0, 0).setDepth(8);
          const ring = this.add.image(0, 0, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setScale(0.95).setTint(0x38bdf8);
          const img = this.add.image(0, 0, 'wpn_uzi').setScale(0.75);
          const lbl = this.add.text(0, -24, '', {
            fontFamily: 'system-ui, sans-serif',
            fontSize: '40px',
            fontStyle: 'bold',
            color: '#fde047',
            stroke: '#000',
            strokeThickness: 10,
          }).setOrigin(0.5, 0.5).setScale(0.25);
          cont.add([ring, img, lbl]);
          this.pickupPool.push({ cont, ring, img, lbl });
        }
        const pickupInvZ = 1 / Math.max(0.05, game.camera?.zoom || 1);
        for (let i = 0; i < this.pickupPool.length; i++) {
          const slot = this.pickupPool[i];
          if (i >= pickups.length) {
            slot.cont.setVisible(false);
            continue;
          }
          const pk = pickups[i];
          const near = game.player?.nearPickup?.id === pk.id;
          slot.lbl.setScale(0.25 * pickupInvZ).setY(-24 * pickupInvZ);
          const bob = Math.sin(game.elapsed * 3.5 + pk.x * 0.05) * 4;
          slot.cont.setVisible(true).setPosition(pk.x, pk.y + bob);
          const key = this.textures.exists(`wpn_${pk.weaponId}`) ? `wpn_${pk.weaponId}` : 'wpn_uzi';
          if (slot.img.texture.key !== key) slot.img.setTexture(key);
          slot.ring.setTint(near ? 0xfacc15 : 0x38bdf8);
          slot.ring.setScale(near ? 1.2 : 0.92);
          const st = bridge.art.WEAPONS?.[pk.weaponId];
          slot.lbl.setText(st?.name || pk.weaponId);
        }

        const nades = game.grenades || [];
        while (this.grenadePool.length < nades.length) {
          const sp = this.add.image(0, 0, 'nade_fragnade').setDepth(14);
          this.grenadePool.push(sp);
        }
        for (let i = 0; i < this.grenadePool.length; i++) {
          const sp = this.grenadePool[i];
          if (i >= nades.length) {
            sp.setVisible(false);
            continue;
          }
          const gr = nades[i];
          const key = this.textures.exists(`nade_${gr.type}`) ? `nade_${gr.type}` : 'nade_fragnade';
          if (sp.texture.key !== key) sp.setTexture(key);
          sp.setVisible(true);
          sp.setPosition(lerp(gr.prevX ?? gr.x, gr.x), lerp(gr.prevY ?? gr.y, gr.y));
          sp.setRotation(lerp(gr.prevAngle ?? gr.angle, gr.angle));
        }
      }

      syncWorldEffects(game, alpha) {
        const g = this.worldGfx;
        g.clear();
        const lerp = (a, b) => a + (b - a) * alpha;

        for (const cloud of game.gasClouds || []) {
          const a = Math.min(1, cloud.life / 1.5) * 0.36;
          g.fillStyle(0x65d630, a);
          g.fillCircle(cloud.x, cloud.y, cloud.radius);
          g.fillStyle(0x9be858, a * 0.55);
          g.fillCircle(cloud.x - 10, cloud.y - 6, cloud.radius * 0.65);
        }

        for (const sh of game.shells || []) {
          g.fillStyle(0xe5b94c, 1);
          g.fillRect(sh.x - 3, sh.y - 1.5, 6, 3);
        }

        for (const p of game.projectiles || []) {
          if (p.kind === 'saw') {
            g.fillStyle(0xdbe2ea, 1);
            g.lineStyle(2, 0x0f172a, 1);
            g.fillCircle(p.x, p.y, 10);
            g.strokeCircle(p.x, p.y, 10);
          } else if (p.kind === 'rocket') {
            g.fillStyle(0xdc2626, 1);
            g.fillCircle(p.x, p.y, 6);
            g.fillStyle(0xfef08a, 0.9);
            g.fillCircle(p.x - p.vx * 0.012, p.y - p.vy * 0.012, 4.5);
            if (!bridge.minimumFx && Math.random() < (bridge.lowFx ? 0.2 : 0.65)) this.emitSmoke.emitParticleAt(p.x, p.y, 1);
          } else if (p.kind === 'flame') {
            const a = Math.max(0.2, p.life / p.maxLife);
            g.fillStyle(a > 0.5 ? 0xffea61 : 0xff6b1a, a * 0.8);
            g.fillCircle(p.x, p.y, 8 + (1 - a) * 14);
          } else if (p.kind === 'emp') {
            g.lineStyle(3, 0x48e8ff, 1);
            g.strokeCircle(p.x, p.y, 10);
            g.fillStyle(0xc9faff, 1);
            g.fillCircle(p.x, p.y, 4);
          } else if (p.kind === 'beam') {
            g.lineStyle(p.width || 3, 0x48f0ff, 0.95);
            g.lineBetween(p.prevX, p.prevY, p.x, p.y);
          } else {
            // Tracer round: a short hot streak plus a warm bloom trail.
            const tx = p.x - (p.vx || 0) * 0.022;
            const ty = p.y - (p.vy || 0) * 0.022;
            g.lineStyle(7, 0xffb020, 0.12);
            g.lineBetween(tx, ty, p.x, p.y);
            g.lineStyle(2.4, 0xffe169, 0.92);
            g.lineBetween(tx, ty, p.x, p.y);
            g.fillStyle(0xfffbe6, 0.9);
            g.fillCircle(p.x, p.y, 1.8);
          }
        }

        for (const pt of game.particles || []) {
          if (pt.starburst) {
            if (!pt._gpuFired) {
              pt._gpuFired = true;
              this.emitFire.explode(bridge.minimumFx ? 5 : bridge.lowFx ? 9 : 22, pt.x, pt.y);
              this.emitSpark.explode(bridge.minimumFx ? 3 : bridge.lowFx ? 7 : 16, pt.x, pt.y);
              this.emitSmoke.explode(bridge.minimumFx ? 2 : bridge.lowFx ? 5 : 12, pt.x, pt.y);
              this.spawnShockwave(pt.x, pt.y, pt.size || 72);
              const nowMs = Date.now();
              if (nowMs - this.lastShakeTrigger > 90) {
                this.lastShakeTrigger = nowMs;
                this.cameras.main.shake(175, 0.011);
              }
            }
          } else if (pt.ring) {
            if (!pt._gpuFired) {
              pt._gpuFired = true;
              this.spawnShockwave(pt.x, pt.y, pt.size || 64);
            }
          } else {
            let a = Math.max(0, pt.life / pt.maxLife);
            let hex = 0xf97316;
            const c = pt.color;
            if (typeof c === 'string') {
              if (c.startsWith('#')) {
                const parsed = parseInt(c.slice(1), 16);
                if (!Number.isNaN(parsed)) hex = parsed;
              } else if (c.startsWith('rgba(') || c.startsWith('rgb(')) {
                const nums = c.match(/[\d.]+/g);
                if (nums && nums.length >= 3) {
                  hex = ((+nums[0] & 255) << 16) | ((+nums[1] & 255) << 8) | (+nums[2] & 255);
                  if (nums.length >= 4) a *= Number(nums[3]) || 1;
                }
              }
            }
            g.fillStyle(hex, a);
            g.fillCircle(pt.x, pt.y, pt.size);
          }
        }

        const objBlue = 0x3b82f6;
        const objRed = 0xef4444;
        for (const zone of game.objectives || []) {
          const col = zone.owner === 'blue' ? objBlue : zone.owner === 'red' ? objRed : zone.contested ? 0xfbbf24 : 0x94a3b8;
          g.fillStyle(col, 0.1);
          g.fillCircle(zone.x, zone.y + 14, zone.radius * 0.7);
          g.lineStyle(3, col, 0.85);
          g.strokeCircle(zone.x, zone.y + 14, zone.radius);
          if (zone.progress > 0 && zone.progress < 1) {
            g.lineStyle(5, 0xfde047, 0.95);
            g.strokeCircle(zone.x, zone.y + 14, zone.radius * zone.progress);
          }
        }
        for (const flag of game.flags || []) {
          let fx = flag.x;
          let fy = flag.y;
          if (flag.carrier != null) {
            const carrier = game.soldiers.find((s) => s.id === flag.carrier);
            if (carrier) {
              fx = carrier.x;
              fy = carrier.y - 38;
            }
          }
          const col = flag.team === 'blue' ? objBlue : objRed;
          g.lineStyle(3, 0xe2e8f0, 0.95);
          g.lineBetween(fx, fy, fx, fy - 46);
          g.fillStyle(col, 1);
          g.fillTriangle(fx + 1, fy - 45, fx + 31, fy - 37, fx + 1, fy - 28);
        }

        const laser = computeAimLaser(game, alpha);
        if (laser) {
          const pulse = 0.75 + 0.25 * Math.sin((game.elapsed || 0) * 9.5);
          g.lineStyle(7, laser.hex, 0.07 + 0.05 * pulse);
          g.lineBetween(laser.x1, laser.y1, laser.x2, laser.y2);
          g.lineStyle(2.1, laser.hex, 0.3 + 0.18 * pulse);
          g.lineBetween(laser.x1, laser.y1, laser.x2, laser.y2);
          g.lineStyle(0.8, 0xffffff, 0.45 + 0.3 * pulse);
          g.lineBetween(laser.x1, laser.y1, laser.x2, laser.y2);
          g.fillStyle(laser.hex, 0.95);
          g.fillCircle(laser.x2, laser.y2, 2.1);
          g.lineStyle(1, laser.hex, 0.35);
          g.strokeCircle(laser.x2, laser.y2, 5.2);
        }

        if (game.mods?.wallHack && player) {
          const px0 = lerp(player.prevX ?? player.x, player.x);
          const py0 = lerp(player.prevY ?? player.y, player.y);
          for (const s of game.soldiers) {
            if (!s.alive || s.isPlayer) continue;
            const ex = lerp(s.prevX ?? s.x, s.x);
            const ey = lerp(s.prevY ?? s.y, s.y);
            g.lineStyle(1.4, 0xff304f, 0.5);
            g.lineBetween(px0, py0 - 6, ex, ey - 6);
            g.lineStyle(2.2, 0xff2a55, 0.9);
            g.strokeRect(ex - 16, ey - 32, 32, 54);
          }
        }

        const floats = game.floatTexts || [];
        while (this.floatTextsPool.length < floats.length) {
          const tObj = this.add.text(0, 0, '', {
            fontFamily: 'Impact, system-ui, sans-serif',
            fontSize: '52px',
            color: '#ffffff',
            stroke: '#111111',
            strokeThickness: 14,
          }).setOrigin(0.5, 0.5).setScale(0.25).setDepth(26);
          this.floatTextsPool.push(tObj);
        }
        const floatInvZ = 1 / Math.max(0.05, game.camera?.zoom || 1);
        for (let i = 0; i < this.floatTextsPool.length; i++) {
          const tObj = this.floatTextsPool[i];
          if (i >= floats.length) {
            tObj.setVisible(false);
            continue;
          }
          const fn = floats[i];
          tObj.setVisible(true)
            .setPosition(fn.x, fn.y)
            .setText(fn.text)
            .setColor(fn.color || '#ffffff')
            .setScale(0.25 * floatInvZ)
            .setAlpha(Math.min(1, fn.life / 0.45));
        }
      }

      syncFrame(game) {
        if (!game || !this.cameras?.main) return;
        const viewW = bridge.host.viewW || 960;
        const viewH = bridge.host.viewH || 540;
        if (game.state === 'menu') {
          for (const sp of this.mapSprites) sp.setVisible(false);
          if (this.bgSprite) this.bgSprite.setVisible(false);
          if (this.worldGfx) this.worldGfx.clear();
          if (this.oobGfx) this.oobGfx.clear();
          for (const node of this.soldiersMap.values()) node.cont.setVisible(false);
          for (const p of this.pickupPool) p.cont.setVisible(false);
          for (const g of this.grenadePool) g.setVisible(false);
          for (const f of this.floatTextsPool) f.setVisible(false);
          return;
        }

        const alpha = game.renderAlpha ?? 1;
        const cam = game.camera;
        const camX = (cam.prevX ?? cam.x) + (cam.x - (cam.prevX ?? cam.x)) * alpha;
        const camY = (cam.prevY ?? cam.y) + (cam.y - (cam.prevY ?? cam.y)) * alpha;
        const camZ = (cam.prevZoom ?? cam.zoom) + (cam.zoom - (cam.prevZoom ?? cam.zoom)) * alpha;

        this.ensureBackdrop(game, viewW, viewH, camZ);
        this.ensureMapTexture(game);
        for (const sp of this.mapSprites) sp.setVisible(true);
        if (this.bgSprite) this.bgSprite.setVisible(true);

        this.cameras.main.setZoom(Math.max(0.05, camZ * this.renderScale));
        this.cameras.main.centerOn(camX, camY);

        // Keep world-space labels screen-sized so zooming out to 6x shows the
        // whole map without shrinking names/HP bars into unreadable pixels.
        const invZ = 1 / Math.max(0.05, camZ * this.renderScale);
        const labelScale = 0.25 * invZ;
        for (const node of this.soldiersMap.values()) {
          node.hpGfx.setScale(invZ);
          node.nameTxt.setScale(labelScale).setY(-45 * invZ);
          node.chatTxt.setScale(labelScale).setY(-64 * invZ);
        }

        this.syncPickupsAndGrenades(game, alpha);
        this.syncSoldiers(game, alpha);
        this.syncWorldEffects(game, alpha);
      }

      update() {
        if (!bridge.latestGame || bridge.failed) return;
        try {
          this.syncFrame(bridge.latestGame);
        } catch (err) {
          this.errCount++;
          console.error('Phaser syncFrame error:', err);
          if (this.errCount > 2) {
            bridge.ready = false;
            bridge.failed = true;
          }
        }
      }
    }

    try {
      // Phaser.AUTO guesses the renderer from browser flags and throws "Must
      // set explicit renderType" when WebGL is unavailable (some WebViews and
      // headless test runs). Probe once and pick explicitly so we always boot.
      let canWebGL = false;
      try {
        const probe = document.createElement('canvas');
        canWebGL = Boolean(probe.getContext('webgl2') || probe.getContext('webgl'));
      } catch { canWebGL = false; }
      this.renderType = canWebGL ? Phaser.WEBGL : Phaser.CANVAS;
      this.game = new Phaser.Game({
        type: this.renderType,
        canvas,
        width: this.curW,
        height: this.curH,
        scale: {
          mode: Phaser.Scale.NONE,
          autoCenter: Phaser.Scale.NO_CENTER,
        },
        input: false,
        disableContextMenu: false,
        backgroundColor: '#0d131d',
        antialias: !bridge.lowFx,
        powerPreference: 'high-performance',
        banner: false,
        audio: { noAudio: true },
        scene: [ArenaScene],
      });
    } catch (err) {
      console.error('Phaser init failed, falling back to 2D:', err);
      this.failed = true;
      this.ready = false;
    }
  }

  resize(w, h) {
    if (this.failed || !this.game || !this.game.scale) return;
    const rw = Math.max(320, Math.round(w * this.renderScale));
    const rh = Math.max(180, Math.round(h * this.renderScale));
    if (this.curW !== rw || this.curH !== rh) {
      this.curW = rw;
      this.curH = rh;
      try {
        this.game.scale.resize(rw, rh);
      } catch { /* ignore */ }
    }
    // Phaser's canvas is smaller than the stage now; stretch it back to fill.
    if (this.canvas) {
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
    }
  }

  setRenderScale(scale) {
    const next = Math.max(0.6, Math.min(1, Number(scale) || 1));
    if (Math.abs(next - this.renderScale) < 0.01) return;
    this.renderScale = next;
    this.curW = 0;
    this.curH = 0;
    this.resize(this.host.viewW || 960, this.host.viewH || 540);
  }

  sync(game) {
    this.latestGame = game;
  }

  // Stop Phaser's own render/physics loop while the player is in the menus or
  // on a results overlay. The DOM menu keeps animating, so this only removes
  // wasted GPU/CPU work behind it (a big win on phones and tablets).
  setActive(on) {
    const want = Boolean(on);
    this.active = want;
    if (this.failed || !this.game || !this.game.loop) return;
    // Reconcile with the real TimeStep state instead of trusting a flag:
    // Phaser may start its loop after this bridge was already told to idle.
    const running = this.game.loop.running !== false;
    try {
      if (want && !running) this.game.loop.wake();
      else if (!want && running) this.game.loop.sleep();
    } catch { /* ignore */ }
  }
}
