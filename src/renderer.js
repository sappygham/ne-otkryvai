// Процедурный рендерер 2D-мира: фактурные полы, обои, дождь и лес, мебель, персонажи, подсказки

import { MAP_COLS, MAP_ROWS, TILE_SIZE, WORLD_WIDTH, WORLD_HEIGHT } from './state.js';
import { ROOMS, TILE, CEILING_LIGHTS } from './map.js';

export class WorldRenderer {
  constructor() {
    this.patterns = {};
    this.rainDrops = Array.from({ length: 140 }, () => ({
      x: Math.random() * WORLD_WIDTH,
      y: Math.random() * WORLD_HEIGHT,
      len: 16 + Math.random() * 18,
      speed: 440 + Math.random() * 180,
      alpha: 0.16 + Math.random() * 0.22,
    }));
    this.trees = [
      { x: 46, y: 58, r: 34 }, { x: 140, y: 38, r: 40 }, { x: 280, y: 42, r: 30 },
      { x: 460, y: 30, r: 36 }, { x: 640, y: 40, r: 38 }, { x: 860, y: 34, r: 42 },
      { x: 1090, y: 46, r: 36 }, { x: 1290, y: 36, r: 40 }, { x: 1460, y: 60, r: 38 },
      { x: 38, y: 270, r: 36 }, { x: 32, y: 480, r: 40 }, { x: 42, y: 740, r: 35 },
      { x: 38, y: 970, r: 42 }, { x: 220, y: 1018, r: 38 }, { x: 520, y: 1010, r: 34 },
      { x: 930, y: 1016, r: 36 }, { x: 1490, y: 290, r: 38 }, { x: 1495, y: 560, r: 42 },
      { x: 1492, y: 830, r: 34 }, { x: 1470, y: 1004, r: 40 },
    ];
    this.initTextures();
  }

  makeWoodPattern(base, grain, seam) {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    const g = c.getContext('2d');
    g.fillStyle = base;
    g.fillRect(0, 0, 96, 96);

    for (let y = 0; y < 96; y += 24) {
      g.fillStyle = y % 48 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.04)';
      g.fillRect(0, y, 96, 24);
      // Волокна
      g.strokeStyle = grain;
      g.lineWidth = 1;
      for (let k = 0; k < 5; k++) {
        g.beginPath();
        const yy = y + 3 + k * 4.5;
        g.moveTo(0, yy);
        g.bezierCurveTo(32, yy + (k % 2 ? 1.5 : -1.5), 64, yy - 1, 96, yy);
        g.stroke();
      }
      // Стык досок
      g.fillStyle = seam;
      g.fillRect(0, y, 96, 1.5);
      const offset = (y / 24) % 2 === 0 ? 34 : 68;
      g.fillRect(offset, y, 1.5, 24);
    }
    return c;
  }

  makeTilePattern(c1, c2, grout) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = grout;
    g.fillRect(0, 0, 64, 64);
    for (let r = 0; r < 2; r++) {
      for (let col = 0; col < 2; col++) {
        g.fillStyle = (r + col) % 2 === 0 ? c1 : c2;
        g.fillRect(col * 32 + 1.5, r * 32 + 1.5, 29, 29);
        g.fillStyle = 'rgba(255,255,255,0.03)';
        g.fillRect(col * 32 + 2, r * 32 + 2, 28, 3);
      }
    }
    return c;
  }

  initTextures() {
    this.textures = {
      wood_bedroom: this.makeWoodPattern('#3c312b', 'rgba(22,16,13,0.45)', '#221a16'),
      wood_hall: this.makeWoodPattern('#423328', 'rgba(24,16,11,0.52)', '#241a13'),
      wood_living: this.makeWoodPattern('#3f2c24', 'rgba(20,12,10,0.48)', '#211511'),
      plank_pantry: this.makeWoodPattern('#38342f', 'rgba(20,18,16,0.5)', '#1e1c18'),
      plank_veranda: this.makeWoodPattern('#2f3439', 'rgba(14,18,22,0.5)', '#191d22'),
      tile_bath: this.makeTilePattern('#3f5155', '#354549', '#202a2d'),
      tile_kitchen: this.makeTilePattern('#4c4b3f', '#3c3c33', '#23231d'),
    };
  }

  ensurePatterns(ctx) {
    if (Object.keys(this.patterns).length > 0) return;
    for (const [k, canvas] of Object.entries(this.textures)) {
      this.patterns[k] = ctx.createPattern(canvas, 'repeat');
    }
  }

  update(dt) {
    for (const drop of this.rainDrops) {
      drop.x -= drop.speed * 0.24 * dt;
      drop.y += drop.speed * dt;
      if (drop.y > WORLD_HEIGHT) {
        drop.y = -20;
        drop.x = Math.random() * (WORLD_WIDTH + 180);
      }
      if (drop.x < -30) {
        drop.x = WORLD_WIDTH + 40;
      }
    }
  }

  renderWorld(ctx, viewW, viewH, state, world) {
    this.ensurePatterns(ctx);

    const camX = state.camera.x - viewW / 2;
    const camY = state.camera.y - viewH / 2;

    // Небольшая тряска экрана
    const shakeX = state.screenShake > 0 ? (Math.random() - 0.5) * state.screenShake * 10 : 0;
    const shakeY = state.screenShake > 0 ? (Math.random() - 0.5) * state.screenShake * 10 : 0;

    ctx.save();
    ctx.fillStyle = '#090c11';
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.translate(-camX + shakeX, -camY + shakeY);

    // 1. Ночной лес и земля снаружи дома
    this.renderExterior(ctx, state);

    // 2. Полы комнат с процедурными текстурами
    for (const room of ROOMS) {
      const x = room.x1 * TILE_SIZE;
      const y = room.y1 * TILE_SIZE;
      const w = (room.x2 - room.x1 + 1) * TILE_SIZE;
      const h = (room.y2 - room.y1 + 1) * TILE_SIZE;
      ctx.fillStyle = this.patterns[room.floor] || '#3a2d24';
      ctx.fillRect(x, y, w, h);

      // Лёгкая тень по периметру стен (эффект глубины)
      const rim = ctx.createLinearGradient(x, y, x, y + 18);
      rim.addColorStop(0, 'rgba(0,0,0,0.45)');
      rim.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rim;
      ctx.fillRect(x, y, w, 18);

      // Едва заметные подписи комнат, вписанные в фактуру пола
      ctx.save();
      ctx.font = '600 11px Georgia, "Times New Roman", serif';
      ctx.fillStyle = 'rgba(225, 210, 186, 0.14)';
      ctx.textAlign = 'center';
      ctx.fillText(room.name.toUpperCase(), x + w / 2, y + h - 10);
      ctx.restore();
    }

    // Полы под открытыми дверными проёмами
    for (const d of world.doors) {
      const x = d.cols[0] * TILE_SIZE;
      const y = d.rows[0] * TILE_SIZE;
      const w = (d.cols[1] - d.cols[0] + 1) * TILE_SIZE;
      const h = (d.rows[1] - d.rows[0] + 1) * TILE_SIZE;
      ctx.fillStyle = '#332720';
      ctx.fillRect(x, y, w, h);
    }

    // Жуткие влажные следы в ванной
    this.renderBathFootprints(ctx);

    // 3. Ковры и нижний декор
    for (const f of world.furniture) {
      if (!f.solid) {
        this.renderFurnitureItem(ctx, f, state);
      }
    }

    // 4. Стены и окна
    this.renderWallsAndWindows(ctx, world.grid, state);

    // 5. Двери (с замками / открытые)
    this.renderDoors(ctx, world.doors, state);

    // 6. Твёрдая мебель
    for (const f of world.furniture) {
      if (f.solid) {
        this.renderFurnitureItem(ctx, f, state);
      }
    }

    // 7. Интерактивные предметы (улики, ключи, батарейки, щиток, двери веранды)
    this.renderInteractables(ctx, world.interactables, state);

    // 8. Лампочки на потолке (слабые точки)
    this.renderCeilingBulbs(ctx, state);

    // 9. Мимик и его след
    this.renderMimic(ctx, state);

    // 10. Глеб
    this.renderPlayer(ctx, state);

    // 11. Дождь снаружи дома
    this.renderRainOutside(ctx, state);

    // 12. Контур крон сосен вокруг дома
    this.renderTrees(ctx, state);

    ctx.restore();
  }

  renderExterior(ctx, state) {
    const flash = state.atmosphere.lightningFlash;
    const g = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    g.addColorStop(0, flash > 0.1 ? '#1a2433' : '#0c1218');
    g.addColorStop(1, flash > 0.1 ? '#16202d' : '#0a0f14');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Дорожка у веранды и крыльцо (юг)
    ctx.fillStyle = '#1f2328';
    ctx.fillRect(24.5 * TILE_SIZE, 19.8 * TILE_SIZE, 3 * TILE_SIZE, 120);
    // Контур крыльца
    ctx.fillStyle = '#2b2824';
    ctx.fillRect(24.3 * TILE_SIZE, 19.85 * TILE_SIZE, 3.4 * TILE_SIZE, 26);

    // Лужицы, отражающие молнию
    ctx.fillStyle = flash > 0.1 ? 'rgba(130, 175, 220, 0.25)' : 'rgba(50, 70, 90, 0.18)';
    ctx.beginPath();
    ctx.ellipse(26.2 * TILE_SIZE, 20.6 * TILE_SIZE, 48, 12, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  renderBathFootprints(ctx) {
    ctx.save();
    ctx.fillStyle = 'rgba(18, 28, 32, 0.58)';
    const steps = [
      [14.0, 4.6], [14.4, 5.0], [14.9, 5.4], [15.3, 6.0], [15.6, 6.6], [15.8, 7.2],
    ];
    for (let i = 0; i < steps.length; i++) {
      const [c, r] = steps[i];
      ctx.beginPath();
      ctx.ellipse(c * TILE_SIZE, r * TILE_SIZE, 6, 3.2, 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  renderWallsAndWindows(ctx, grid, state) {
    const T = TILE_SIZE;
    const flash = state.atmosphere.lightningFlash;

    for (let r = 0; r < MAP_ROWS; r++) {
      for (let c = 0; c < MAP_COLS; c++) {
        const t = grid[r][c];
        const x = c * T;
        const y = r * T;
        if (t === TILE.WALL) {
          // Толстая стена дома с тонкой фаской обоев
          ctx.fillStyle = '#181a1f';
          ctx.fillRect(x, y, T, T);
          ctx.fillStyle = '#252930';
          ctx.fillRect(x + 3, y + 3, T - 6, T - 6);
          ctx.fillStyle = '#111317';
          ctx.fillRect(x + 7, y + 7, T - 14, T - 14);
        } else if (t === TILE.WINDOW) {
          // Рама окна + мокрое стекло
          ctx.fillStyle = '#1b1d22';
          ctx.fillRect(x, y, T, T);
          const glassColor = flash > 0.1
            ? `rgba(175, 210, 245, ${0.42 + flash * 0.45})`
            : 'rgba(54, 78, 102, 0.65)';
          ctx.fillStyle = glassColor;
          ctx.fillRect(x + 4, y + 14, T - 8, T - 28);
          ctx.strokeStyle = '#333b44';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 4, y + 14, T - 8, T - 28);
          // Переплёт
          ctx.beginPath();
          ctx.moveTo(x + T / 2, y + 14);
          ctx.lineTo(x + T / 2, y + T - 14);
          ctx.stroke();

          // Особая пометка на главной застеклённой двери веранды
          if (r === 19 && (c === 25 || c === 26)) {
            ctx.fillStyle = state.progress.unlockedVeranda
              ? 'rgba(195, 218, 232, 0.4)'
              : 'rgba(120, 145, 165, 0.35)';
            ctx.fillRect(x + 2, y + 10, T - 4, T - 20);
          }
        }
      }
    }
  }

  renderDoors(ctx, doors, state) {
    const T = TILE_SIZE;
    for (const d of doors) {
      const x = d.cols[0] * T;
      const y = d.rows[0] * T;
      const w = (d.cols[1] - d.cols[0] + 1) * T;
      const h = (d.rows[1] - d.rows[0] + 1) * T;

      if (d.isArch) {
        // Арка между гостиной и кухней
        ctx.fillStyle = 'rgba(20, 15, 12, 0.35)';
        ctx.fillRect(x, y, w, 5);
        ctx.fillRect(x, y + h - 5, w, 5);
        continue;
      }

      if (d.isOpen) {
        // Приоткрытое полотно вдоль косяка
        ctx.fillStyle = '#5a3f2d';
        if (d.orientation === 'h') {
          ctx.fillRect(x + 2, y + 6, 8, h - 10);
          ctx.fillStyle = '#2d221b';
          ctx.fillRect(x, y + 4, 4, h - 8);
          ctx.fillRect(x + w - 4, y + 4, 4, h - 8);
        } else {
          ctx.fillRect(x + 6, y + 2, w - 10, 8);
        }
      } else {
        // Закрытое полотно двери
        const wood = d.locked ? '#4d3026' : '#5e402e';
        ctx.fillStyle = wood;
        ctx.fillRect(x + 2, y + 14, w - 4, 20);
        ctx.strokeStyle = '#261712';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 2, y + 14, w - 4, 20);

        // Замочная скважина / индикатор
        if (d.locked) {
          let glow = '#d98f49';
          if (d.lockType === 'power_and_iron') {
            glow = state.progress.powerOn ? '#c9d7e3' : '#b85147';
          }
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(x + w / 2, y + 24, 5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = '#c8aa74';
          ctx.beginPath();
          ctx.arc(x + w - 16, y + 24, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  renderFurnitureItem(ctx, f, state) {
    ctx.save();
    switch (f.kind) {
      case 'rug':
      case 'runner': {
        ctx.fillStyle = f.color || '#54302d';
        ctx.fillRect(f.x, f.y, f.w, f.h);
        ctx.strokeStyle = 'rgba(214, 184, 134, 0.22)';
        ctx.lineWidth = 2;
        ctx.strokeRect(f.x + 6, f.y + 6, f.w - 12, f.h - 12);
        break;
      }
      case 'bed': {
        // Рама
        ctx.fillStyle = '#402c22';
        ctx.fillRect(f.x, f.y, f.w, f.h);
        // Матрас и одеяло
        ctx.fillStyle = '#8b8d94';
        ctx.fillRect(f.x + 6, f.y + 8, f.w - 12, f.h - 14);
        // Подушки
        ctx.fillStyle = '#c9c6be';
        ctx.fillRect(f.x + 12, f.y + 12, 36, 26);
        ctx.fillRect(f.x + f.w - 48, f.y + 12, 36, 26);
        // Одеяло тёмно-синее (смятое)
        ctx.fillStyle = '#334252';
        ctx.fillRect(f.x + 6, f.y + 42, f.w - 12, f.h - 48);
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(f.x + 12, f.y + 46, f.w - 28, 12);
        break;
      }
      case 'nightstand': {
        ctx.fillStyle = '#4a3325';
        ctx.fillRect(f.x, f.y, f.w, f.h);
        ctx.strokeStyle = '#291b13';
        ctx.strokeRect(f.x, f.y, f.w, f.h);
        // Маленький ночник
        ctx.fillStyle = state.atmosphere.bedroomNightlight > 0.08 ? '#f5b864' : '#6f6256';
        ctx.beginPath();
        ctx.arc(f.x + f.w / 2, f.y + f.h / 2, 7, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'wardrobe':
      case 'cabinet': {
        ctx.fillStyle = '#3a271d';
        ctx.fillRect(f.x, f.y, f.w, f.h);
        ctx.strokeStyle = '#21150f';
        ctx.lineWidth = 2;
        ctx.strokeRect(f.x, f.y, f.w, f.h);
        // Дверцы и ручки
        ctx.strokeStyle = 'rgba(255,230,200,0.12)';
        ctx.strokeRect(f.x + 4, f.y + 4, f.w - 8, f.h - 8);
        ctx.fillStyle = '#b9996b';
        if (f.h > f.w) {
          ctx.fillRect(f.x + 6, f.y + f.h / 2 - 4, 3, 8);
        } else {
          ctx.fillRect(f.x + f.w / 2 - 4, f.y + f.h - 9, 8, 3);
        }
        break;
      }
      case 'dresser':
      case 'console': {
        ctx.fillStyle = '#4a3427';
        ctx.fillRect(f.x, f.y, f.w, f.h);
        ctx.strokeStyle = '#241812';
        ctx.strokeRect(f.x, f.y, f.w, f.h);
        break;
      }
      case 'bathtub': {
        ctx.fillStyle = '#8b999c';
        ctx.fillRect(f.x, f.y, f.w, f.h);
        ctx.fillStyle = '#3c5056';
        ctx.fillRect(f.x + 8, f.y + 8, f.w - 16, f.h - 16);
        // Занавеска с краю
        ctx.fillStyle = 'rgba(185, 198, 195, 0.45)';
        ctx.fillRect(f.x + f.w - 22, f.y + 4, 18, f.h - 8);
        break;
      }
      case 'sink': {
        ctx.fillStyle = '#6c7a7e';
        ctx.fillRect(f.x, f.y, f.w, f.h);
        ctx.fillStyle = '#2d3a3e';
        ctx.beginPath();
        ctx.ellipse(f.x + f.w / 2, f.y + f.h / 2 + 2, 18, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'shelf':
      case 'boxes': {
        ctx.fillStyle = f.kind === 'boxes' ? '#5c4631' : '#3d332a';
        ctx.fillRect(f.x, f.y, f.w, f.h);
        ctx.strokeStyle = '#221c16';
        ctx.lineWidth = 2;
        ctx.strokeRect(f.x, f.y, f.w, f.h);
        if (f.kind === 'boxes') {
          ctx.beginPath();
          ctx.moveTo(f.x, f.y);
          ctx.lineTo(f.x + f.w, f.y + f.h);
          ctx.stroke();
        }
        break;
      }
      case 'sofa': {
        ctx.fillStyle = '#4f3530';
        ctx.fillRect(f.x, f.y, f.w, f.h);
        ctx.fillStyle = '#684740';
        ctx.fillRect(f.x + 10, f.y + 6, f.w - 20, f.h - 18);
        ctx.strokeStyle = '#2b1b18';
        ctx.strokeRect(f.x, f.y, f.w, f.h);
        break;
      }
      case 'armchair': {
        ctx.fillStyle = '#5a3d35';
        ctx.fillRect(f.x, f.y, f.w, f.h);
        ctx.fillStyle = '#704d43';
        ctx.fillRect(f.x + 8, f.y + 8, f.w - 16, f.h - 16);
        break;
      }
      case 'table': {
        ctx.fillStyle = '#523a29';
        ctx.fillRect(f.x, f.y, f.w, f.h);
        ctx.strokeStyle = '#261a12';
        ctx.lineWidth = 2;
        ctx.strokeRect(f.x, f.y, f.w, f.h);
        break;
      }
      case 'fireplace': {
        ctx.fillStyle = '#3b3735';
        ctx.fillRect(f.x, f.y, f.w, f.h);
        ctx.fillStyle = '#181412';
        ctx.fillRect(f.x + 14, f.y + 10, f.w - 28, f.h - 14);
        // Тлеющие угли
        ctx.fillStyle = `rgba(255, 118, 48, ${0.55 + Math.sin(state.time * 5.2) * 0.25})`;
        ctx.beginPath();
        ctx.arc(f.x + f.w / 2, f.y + f.h / 2 + 4, 11, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'counter': {
        ctx.fillStyle = '#4e483c';
        ctx.fillRect(f.x, f.y, f.w, f.h);
        ctx.strokeStyle = '#27231d';
        ctx.strokeRect(f.x, f.y, f.w, f.h);
        // Кружка чая
        ctx.fillStyle = '#b4b8b5';
        ctx.beginPath();
        ctx.arc(f.x + 56, f.y + 18, 6, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'stove': {
        ctx.fillStyle = '#2f3236';
        ctx.fillRect(f.x, f.y, f.w, f.h);
        ctx.fillStyle = '#15171a';
        for (const [ox, oy] of [[16, 14], [40, 14], [16, 30], [40, 30]]) {
          ctx.beginPath();
          ctx.arc(f.x + ox, f.y + oy, 6, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'plant': {
        ctx.fillStyle = '#573a2c';
        ctx.beginPath();
        ctx.arc(f.x + f.w / 2, f.y + f.h / 2, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2d4736';
        for (let a = 0; a < 5; a++) {
          const ang = a * (Math.PI * 2 / 5) + 0.3;
          ctx.beginPath();
          ctx.ellipse(
            f.x + f.w / 2 + Math.cos(ang) * 10,
            f.y + f.h / 2 + Math.sin(ang) * 10,
            9, 4.5, ang, 0, Math.PI * 2
          );
          ctx.fill();
        }
        break;
      }
    }
    ctx.restore();
  }

  renderInteractables(ctx, items, state) {
    const pulse = 0.55 + 0.45 * Math.sin(state.time * 4.2);

    for (const item of items) {
      if (state.progress.pickupsTaken.includes(item.id)) continue;

      ctx.save();
      const x = item.x;
      const y = item.y;

      // Еле заметный мягкий отблеск, чтобы игрок не упускал предметы
      const halo = ctx.createRadialGradient(x, y, 2, x, y, 18);
      halo.addColorStop(0, item.type === 'veranda_escape' ? 'rgba(190,105,95,0.28)' : `rgba(255,222,155,${0.26 * pulse})`);
      halo.addColorStop(1, 'rgba(255,222,155,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, 18, 0, Math.PI * 2);
      ctx.fill();

      if (item.type === 'clue') {
        if (item.clueId === 'jacket_phone') {
          // Тёплая оливковая куртка Лёни и светящийся телефон
          ctx.fillStyle = '#626f48';
          ctx.beginPath();
          ctx.ellipse(x, y, 14, 10, 0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#8fa9c2';
          ctx.fillRect(x + 6, y - 5, 7, 11);
        } else if (item.clueId === 'photo_vyborg') {
          ctx.fillStyle = '#ebe1cc';
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(-0.18);
          ctx.fillRect(-8, -9, 16, 18);
          ctx.fillStyle = '#4c6173';
          ctx.fillRect(-6, -7, 12, 10);
          ctx.restore();
        } else if (item.clueId === 'headphones_song') {
          ctx.strokeStyle = '#9db4c0';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(x, y, 8, Math.PI, 0);
          ctx.stroke();
          ctx.fillStyle = '#2a3036';
          ctx.fillRect(x - 10, y - 2, 5, 7);
          ctx.fillRect(x + 5, y - 2, 5, 7);
        } else if (item.clueId === 'fox_keychain') {
          ctx.fillStyle = '#d4823d';
          ctx.beginPath();
          ctx.moveTo(x, y - 7);
          ctx.lineTo(x + 7, y + 6);
          ctx.lineTo(x - 7, y + 6);
          ctx.closePath();
          ctx.fill();
        } else {
          // Записка
          ctx.fillStyle = '#e0d0ad';
          ctx.fillRect(x - 7, y - 9, 14, 18);
          ctx.strokeStyle = '#73654e';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x - 4, y - 4);
          ctx.lineTo(x + 4, y - 4);
          ctx.moveTo(x - 4, y);
          ctx.lineTo(x + 4, y);
          ctx.moveTo(x - 4, y + 4);
          ctx.lineTo(x + 2, y + 4);
          ctx.stroke();
        }
      } else if (item.type === 'key') {
        ctx.strokeStyle = item.color;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(x - 4, y, 5, 0, Math.PI * 2);
        ctx.moveTo(x + 1, y);
        ctx.lineTo(x + 10, y);
        ctx.moveTo(x + 7, y);
        ctx.lineTo(x + 7, y + 4);
        ctx.moveTo(x + 10, y);
        ctx.lineTo(x + 10, y + 3);
        ctx.stroke();
      } else if (item.type === 'battery') {
        ctx.fillStyle = '#33363b';
        ctx.fillRect(x - 6, y - 8, 12, 16);
        ctx.fillStyle = '#e2bd56';
        ctx.fillRect(x - 6, y - 8, 12, 6);
        ctx.fillStyle = '#c4c9cf';
        ctx.fillRect(x - 3, y - 10, 6, 2);
      } else if (item.type === 'breaker') {
        ctx.fillStyle = '#474c52';
        ctx.fillRect(x - 16, y - 12, 32, 24);
        ctx.strokeStyle = '#1f2326';
        ctx.strokeRect(x - 16, y - 12, 32, 24);
        ctx.fillStyle = state.progress.powerOn ? '#6ad47b' : '#df574c';
        ctx.beginPath();
        ctx.arc(x, y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (item.type === 'veranda_main') {
        ctx.strokeStyle = state.progress.mimicExposed ? '#d45a50' : '#a9d0e6';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 10 + pulse * 3, 0, Math.PI * 2);
        ctx.stroke();
      } else if (item.type === 'veranda_niche') {
        // Дверца боковой ниши, где тихо ждёт настоящий Лёня
        ctx.fillStyle = '#475240';
        ctx.fillRect(x - 6, y - 22, 14, 44);
        ctx.strokeStyle = state.progress.mimicExposed ? '#a5d483' : '#798c6f';
        ctx.lineWidth = state.progress.mimicExposed ? 2.5 : 1.5;
        ctx.strokeRect(x - 6, y - 22, 14, 44);
      } else if (item.type === 'veranda_escape') {
        ctx.fillStyle = '#5c403a';
        ctx.fillRect(x - 4, y - 16, 12, 32);
      }
      ctx.restore();
    }
  }

  renderCeilingBulbs(ctx, state) {
    for (const b of CEILING_LIGHTS) {
      ctx.fillStyle = state.progress.powerOn ? '#ffdf9e' : '#3a3a3d';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  renderMimic(ctx, state) {
    const m = state.mimic;
    if (!m.active && !m.verandaSilhouette) return;

    // Размытый тёмный шлейф
    for (const tr of m.trail) {
      ctx.fillStyle = `rgba(10, 12, 14, ${tr.alpha * 0.65})`;
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, 13, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.angle);

    // Слегка неестественное покачивание и вытянутые плечи
    const sway = Math.sin(m.swayPhase) * 2.2;
    const isStunned = m.state === 'stunned';
    ctx.globalAlpha = isStunned ? 0.55 + Math.sin(state.time * 28) * 0.3 : 0.96;

    // Плечи (копия оливковой куртки Лёни, но слишком тёмная)
    ctx.fillStyle = '#252b22';
    ctx.beginPath();
    ctx.ellipse(0, sway, 12, 19, 0, 0, Math.PI * 2);
    ctx.fill();

    // Голова
    ctx.fillStyle = '#141317';
    ctx.beginPath();
    ctx.arc(3, sway * 0.6, 10.5, 0, Math.PI * 2);
    ctx.fill();

    // Бледные узкие точки глаз (появляются вблизи или за стеклом веранды)
    const dist = Math.hypot(state.player.x - m.x, state.player.y - m.y);
    if (dist < 280 || m.verandaSilhouette) {
      ctx.fillStyle = m.verandaSilhouette ? '#e8eef5' : 'rgba(235, 224, 210, 0.85)';
      ctx.beginPath();
      ctx.arc(9, -3.5 + sway * 0.6, 1.5, 0, Math.PI * 2);
      ctx.arc(9, 3.5 + sway * 0.6, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  renderPlayer(ctx, state) {
    const p = state.player;
    if (p.hidingInId) {
      // В укрытии едва заметный контур
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#8fa0ad';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    const bob = p.isMoving ? Math.sin(p.bobPhase) * 1.4 : 0;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    // Мягкая тень под ногами
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(-1, 2, 14, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    // Плечи (тёплый серый свитер Глеба)
    ctx.fillStyle = '#737d87';
    ctx.beginPath();
    ctx.ellipse(0, bob, 10.5, 14.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Рука с фонариком
    ctx.fillStyle = '#87919c';
    ctx.fillRect(4, 5, 11, 5);
    ctx.fillStyle = '#2c2f33';
    ctx.fillRect(13, 5.5, 6, 4);
    if (p.flashlightOn && p.battery > 0) {
      ctx.fillStyle = '#ffe5ad';
      ctx.beginPath();
      ctx.arc(19.5, 7.5, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Голова и волосы
    ctx.fillStyle = '#d4b49c';
    ctx.beginPath();
    ctx.arc(1.5, bob * 0.5, 8.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#332822';
    ctx.beginPath();
    ctx.arc(-1, bob * 0.5, 8.6, Math.PI * 0.55, Math.PI * 1.45);
    ctx.fill();

    ctx.restore();
  }

  renderRainOutside(ctx, state) {
    const flash = state.atmosphere.lightningFlash;
    ctx.save();
    ctx.lineWidth = 1.25;
    for (const d of this.rainDrops) {
      const c = Math.floor(d.x / TILE_SIZE);
      const r = Math.floor(d.y / TILE_SIZE);
      // Рисуем дождь только за пределами коробки дома
      if (c >= 3 && c <= 28 && r >= 3 && r <= 18) continue;
      ctx.strokeStyle = `rgba(182, 208, 232, ${Math.min(0.65, d.alpha + flash * 0.25)})`;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - d.len * 0.24, d.y + d.len);
      ctx.stroke();
    }
    ctx.restore();
  }

  renderTrees(ctx, state) {
    const flash = state.atmosphere.lightningFlash;
    ctx.save();
    for (const tr of this.trees) {
      const sway = Math.sin(state.time * 1.5 + tr.x * 0.02) * 3.5;
      ctx.fillStyle = flash > 0.1 ? '#111a20' : '#090e11';
      ctx.beginPath();
      ctx.arc(tr.x + sway, tr.y, tr.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = flash > 0.1 ? '#18262e' : '#0f161a';
      ctx.beginPath();
      ctx.arc(tr.x + sway - 4, tr.y - 4, tr.r * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  renderWorldPrompts(ctx, viewW, viewH, state) {
    const near = state.nearestInteractable;
    const camX = state.camera.x - viewW / 2;
    const camY = state.camera.y - viewH / 2;

    ctx.save();

    // Подсказка [E] над ближайшим интерактивным объектом
    if (near && state.phase === 'playing') {
      const sx = near.x - camX;
      const sy = near.y - camY - 26;
      const keyTxt = '[E]';
      const label = near.label;
      ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const textW = ctx.measureText(`${keyTxt} ${label}`).width;
      const padX = 12;
      const boxW = textW + padX * 2;
      const boxH = 28;
      const bx = Math.max(12, Math.min(viewW - boxW - 12, sx - boxW / 2));
      const by = Math.max(12, Math.min(viewH - boxH - 12, sy - boxH));

      ctx.fillStyle = 'rgba(12, 14, 18, 0.88)';
      ctx.strokeStyle = 'rgba(226, 200, 152, 0.45)';
      ctx.lineWidth = 1;
      this.roundRect(ctx, bx, by, boxW, boxH, 6);
      ctx.fill();
      ctx.stroke();

      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#f0cb83';
      ctx.fillText(keyTxt, bx + padX, by + boxH / 2);
      const kw = ctx.measureText(keyTxt + ' ').width;
      ctx.fillStyle = '#eee6d8';
      ctx.fillText(label, bx + padX + kw, by + boxH / 2);
    }

    // Приглушённая волна стука на двери
    if (state.atmosphere.knockTimer > 0 && state.phase === 'playing') {
      const alpha = Math.min(1, state.atmosphere.knockTimer / 1.5);
      const kx = state.atmosphere.knockX - camX;
      const ky = state.atmosphere.knockY - camY;
      const r = 14 + (3.0 - state.atmosphere.knockTimer) * 26;
      ctx.strokeStyle = `rgba(220, 205, 185, ${alpha * 0.42})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(kx, ky, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}
