// Динамическое освещение: raycast конус фонарика, тени стен, лампочки, ночник, молнии, пыль и виньетка

import { TILE_SIZE } from './state.js';
import { CEILING_LIGHTS } from './map.js';

export class LightingSystem {
  constructor() {
    this.lightCanvas = document.createElement('canvas');
    this.lightCtx = this.lightCanvas.getContext('2d');
    this.grainCanvas = document.createElement('canvas');
    this.grainCanvas.width = 180;
    this.grainCanvas.height = 180;
    this.generateGrainTexture();
    this.dust = Array.from({ length: 70 }, () => ({
      x: Math.random() * 1536,
      y: Math.random() * 1056,
      r: 0.9 + Math.random() * 1.8,
      vx: -6 + Math.random() * 12,
      vy: -8 + Math.random() * 16,
      phase: Math.random() * Math.PI * 2,
    }));
  }

  generateGrainTexture() {
    const ctx = this.grainCanvas.getContext('2d');
    const img = ctx.createImageData(180, 180);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.random() * 255;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 20;
    }
    ctx.putImageData(img, 0, 0);
  }

  resize(width, height) {
    // Оптимизированная буферная карта света
    const scale = 0.75;
    this.lightCanvas.width = Math.max(1, Math.floor(width * scale));
    this.lightCanvas.height = Math.max(1, Math.floor(height * scale));
    this.scale = scale;
  }

  updateDust(dt) {
    for (const p of this.dust) {
      p.phase += dt * 1.2;
      p.x += (p.vx + Math.sin(p.phase) * 4) * dt;
      p.y += (p.vy + Math.cos(p.phase * 0.8) * 3) * dt;
      if (p.x < 96) p.x = 1440;
      if (p.x > 1440) p.x = 96;
      if (p.y < 96) p.y = 960;
      if (p.y > 960) p.y = 96;
    }
  }

  // Пускаем луч и находим ближайшее пересечение с отрезками стен
  castRay(ox, oy, angle, maxDist, segments) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let closest = maxDist;

    for (let i = 0; i < segments.length; i++) {
      const s = segments[i];
      const sx = s.bx - s.ax;
      const sy = s.by - s.ay;
      const denom = dx * sy - dy * sx;
      if (Math.abs(denom) < 1e-7) continue;

      const qpx = s.ax - ox;
      const qpy = s.ay - oy;
      const t = (qpx * sy - qpy * sx) / denom;
      if (t < 0 || t >= closest) continue;
      const u = (qpx * dy - qpy * dx) / denom;
      if (u >= 0 && u <= 1) {
        closest = t;
      }
    }

    return {
      x: ox + dx * closest,
      y: oy + dy * closest,
      dist: closest,
    };
  }

  buildConePolygon(ox, oy, angle, halfAngle, maxDist, segments, rayCount = 46) {
    const pts = [{ x: ox, y: oy }];
    const step = (halfAngle * 2) / rayCount;
    for (let i = 0; i <= rayCount; i++) {
      const a = angle - halfAngle + i * step;
      pts.push(this.castRay(ox, oy, a, maxDist, segments));
    }
    return pts;
  }

  buildRadialPolygon(ox, oy, maxDist, segments, rayCount = 42) {
    const pts = [];
    const step = (Math.PI * 2) / rayCount;
    for (let i = 0; i < rayCount; i++) {
      pts.push(this.castRay(ox, oy, i * step, maxDist, segments));
    }
    return pts;
  }

  renderLighting(mainCtx, viewW, viewH, state, segments) {
    if (this.lightCanvas.width === 0 || this.lightCanvas.height === 0) {
      this.resize(viewW, viewH);
    }
    const ctx = this.lightCtx;
    const sc = this.scale || 0.75;
    const lw = this.lightCanvas.width;
    const lh = this.lightCanvas.height;

    const camX = state.camera.x - viewW / 2;
    const camY = state.camera.y - viewH / 2;

    // 1. Базовая глубокая темнота (мягче при вспышке молнии или включённом электричестве)
    const powerLift = state.progress.powerOn ? 0.08 : 0;
    const flash = state.atmosphere.lightningFlash;
    const baseDarkAlpha = Math.max(0.45, 0.985 - powerLift - flash * 0.50);

    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, lw, lh);
    if (flash > 0.05) {
      const b = Math.round(14 + flash * 34);
      ctx.fillStyle = `rgba(9, 13, ${b}, ${baseDarkAlpha})`;
    } else {
      ctx.fillStyle = `rgba(5, 7, 11, ${baseDarkAlpha})`;
    }
    ctx.fillRect(0, 0, lw, lh);

    // 2. Вырезаем свет через destination-out
    ctx.globalCompositeOperation = 'destination-out';

    const toLocal = (wx, wy) => ({ x: (wx - camX) * sc, y: (wy - camY) * sc });

    // Лёгкий холодный ореол вокруг Глеба, чтобы игрок не слеп полностью
    const pLoc = toLocal(state.player.x, state.player.y);
    const hideDim = state.player.hidingInId ? 0.72 : 1;
    const auraRadius = (state.player.flashlightOn && state.player.battery > 0 ? 115 : 78) * hideDim * sc;
    const auraPoly = this.buildRadialPolygon(state.player.x, state.player.y, auraRadius / sc, segments, 32);
    ctx.save();
    ctx.beginPath();
    auraPoly.forEach((pt, idx) => {
      const lp = toLocal(pt.x, pt.y);
      if (idx === 0) ctx.moveTo(lp.x, lp.y);
      else ctx.lineTo(lp.x, lp.y);
    });
    ctx.closePath();
    const auraGrad = ctx.createRadialGradient(pLoc.x, pLoc.y, 4 * sc, pLoc.x, pLoc.y, auraRadius);
    auraGrad.addColorStop(0, `rgba(255,255,255,${state.player.hidingInId ? 0.56 : 0.78})`);
    auraGrad.addColorStop(0.55, 'rgba(255,255,255,0.28)');
    auraGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = auraGrad;
    ctx.fill();
    ctx.restore();

    // Конус фонарика (с перекрытием от стен и мебели)
    const beamActive =
      state.player.flashlightOn &&
      state.player.battery > 0 &&
      !state.player.hidingInId &&
      state.player.flashlightFlicker > 0.15;

    let conePoly = null;
    if (beamActive) {
      const range = state.player.flashlightRange * (state.player.battery < 18 ? 0.78 : 1);
      const half = state.player.flashlightHalfAngle;
      const originX = state.player.x + Math.cos(state.player.angle) * 8;
      const originY = state.player.y + Math.sin(state.player.angle) * 8;
      conePoly = this.buildConePolygon(originX, originY, state.player.angle, half, range, segments, 50);

      const oLoc = toLocal(originX, originY);
      ctx.save();
      ctx.beginPath();
      conePoly.forEach((pt, idx) => {
        const lp = toLocal(pt.x, pt.y);
        if (idx === 0) ctx.moveTo(lp.x, lp.y);
        else ctx.lineTo(lp.x, lp.y);
      });
      ctx.closePath();
      const grad = ctx.createRadialGradient(oLoc.x, oLoc.y, 6 * sc, oLoc.x, oLoc.y, range * sc);
      const strength = Math.min(1, state.player.flashlightFlicker);
      grad.addColorStop(0, `rgba(255,255,255,${0.99 * strength})`);
      grad.addColorStop(0.45, `rgba(255,255,255,${0.88 * strength})`);
      grad.addColorStop(0.8, `rgba(255,255,255,${0.36 * strength})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();
    }

    // Ночник в спальне (тёплый угасающий отблеск)
    if (state.atmosphere.bedroomNightlight > 0.04) {
      const nlX = 5.9 * TILE_SIZE;
      const nlY = 3.55 * TILE_SIZE;
      const nlR = 135 * sc;
      const lp = toLocal(nlX, nlY);
      const pulse = 0.85 + Math.sin(state.time * 4.5) * 0.12;
      const grad = ctx.createRadialGradient(lp.x, lp.y, 4 * sc, lp.x, lp.y, nlR);
      grad.addColorStop(0, `rgba(255,255,255,${0.7 * state.atmosphere.bedroomNightlight * pulse})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(lp.x, lp.y, nlR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Тлеющие угли в камине гостиной
    {
      const fx = 4.05 * TILE_SIZE;
      const fy = 13.7 * TILE_SIZE;
      const fr = 115 * sc;
      const lp = toLocal(fx, fy);
      const fPulse = 0.65 + Math.sin(state.time * 6.3) * 0.15;
      const grad = ctx.createRadialGradient(lp.x, lp.y, 4 * sc, lp.x, lp.y, fr);
      grad.addColorStop(0, `rgba(255,255,255,${0.48 * fPulse})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(lp.x, lp.y, fr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Потолочные лампочки после восстановления электричества
    if (state.progress.powerOn) {
      for (const bulb of CEILING_LIGHTS) {
        const flick =
          Math.sin(state.time * 11 + bulb.flickerPhase) > 0.94
            ? 0.45
            : 0.92 + Math.sin(state.time * 2.4 + bulb.flickerPhase) * 0.08;
        const lp = toLocal(bulb.x, bulb.y);
        const r = bulb.radius * sc;
        const grad = ctx.createRadialGradient(lp.x, lp.y, 4 * sc, lp.x, lp.y, r);
        grad.addColorStop(0, `rgba(255,255,255,${0.76 * flick})`);
        grad.addColorStop(0.55, `rgba(255,255,255,${0.32 * flick})`);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(lp.x, lp.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Слабое синеватое свечение из окон (усиливается при молнии)
    const winAlpha = 0.22 + flash * 0.72;
    const winPositions = [
      { x: 6.5 * TILE_SIZE, y: 2.8 * TILE_SIZE, r: 120 },
      { x: 16 * TILE_SIZE, y: 2.8 * TILE_SIZE, r: 110 },
      { x: 25 * TILE_SIZE, y: 2.8 * TILE_SIZE, r: 110 },
      { x: 7.5 * TILE_SIZE, y: 18.8 * TILE_SIZE, r: 130 },
      { x: 17.5 * TILE_SIZE, y: 18.8 * TILE_SIZE, r: 125 },
      { x: 26 * TILE_SIZE, y: 18.8 * TILE_SIZE, r: 145 },
      { x: 2.8 * TILE_SIZE, y: 10.5 * TILE_SIZE, r: 110 },
    ];
    for (const w of winPositions) {
      const lp = toLocal(w.x, w.y);
      const r = w.r * sc;
      const grad = ctx.createRadialGradient(lp.x, lp.y, 4 * sc, lp.x, lp.y, r);
      grad.addColorStop(0, `rgba(255,255,255,${winAlpha})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(lp.x, lp.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Накладываем маску темноты поверх основного холста
    mainCtx.drawImage(this.lightCanvas, 0, 0, viewW, viewH);

    // 4. Тёплый цветовой отблеск фонарика + пылинки в луче
    if (beamActive && conePoly) {
      mainCtx.save();
      mainCtx.translate(-camX, -camY);
      mainCtx.globalCompositeOperation = 'screen';
      mainCtx.beginPath();
      conePoly.forEach((pt, idx) => {
        if (idx === 0) mainCtx.moveTo(pt.x, pt.y);
        else mainCtx.lineTo(pt.x, pt.y);
      });
      mainCtx.closePath();
      const ox = state.player.x + Math.cos(state.player.angle) * 8;
      const oy = state.player.y + Math.sin(state.player.angle) * 8;
      const range = state.player.flashlightRange * (state.player.battery < 18 ? 0.78 : 1);
      const warm = mainCtx.createRadialGradient(ox, oy, 8, ox, oy, range);
      const f = state.player.flashlightFlicker;
      warm.addColorStop(0, `rgba(255, 224, 166, ${0.34 * f})`);
      warm.addColorStop(0.5, `rgba(235, 190, 120, ${0.14 * f})`);
      warm.addColorStop(1, 'rgba(180, 130, 80, 0)');
      mainCtx.fillStyle = warm;
      mainCtx.fill();

      // Пыль внутри луча света (клип по полигону конуса)
      mainCtx.clip();
      mainCtx.fillStyle = `rgba(255, 238, 200, ${0.52 * f})`;
      for (const p of this.dust) {
        const dx = p.x - ox;
        const dy = p.y - oy;
        if (dx * dx + dy * dy > range * range) continue;
        const alpha = 0.25 + Math.sin(p.phase * 2.1) * 0.25;
        mainCtx.globalAlpha = Math.max(0.08, alpha * f);
        mainCtx.beginPath();
        mainCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        mainCtx.fill();
      }
      mainCtx.restore();
    }

    // 5. Тёплые отблески от ночника, камина и лампочек
    mainCtx.save();
    mainCtx.translate(-camX, -camY);
    mainCtx.globalCompositeOperation = 'screen';

    if (state.atmosphere.bedroomNightlight > 0.04) {
      const nlX = 5.9 * TILE_SIZE;
      const nlY = 3.55 * TILE_SIZE;
      const g = mainCtx.createRadialGradient(nlX, nlY, 4, nlX, nlY, 120);
      g.addColorStop(0, `rgba(255, 180, 96, ${0.34 * state.atmosphere.bedroomNightlight})`);
      g.addColorStop(1, 'rgba(255, 140, 60, 0)');
      mainCtx.fillStyle = g;
      mainCtx.beginPath();
      mainCtx.arc(nlX, nlY, 120, 0, Math.PI * 2);
      mainCtx.fill();
    }

    {
      const fx = 4.05 * TILE_SIZE;
      const fy = 13.7 * TILE_SIZE;
      const g = mainCtx.createRadialGradient(fx, fy, 4, fx, fy, 95);
      g.addColorStop(0, 'rgba(255, 118, 52, 0.28)');
      g.addColorStop(1, 'rgba(180, 60, 20, 0)');
      mainCtx.fillStyle = g;
      mainCtx.beginPath();
      mainCtx.arc(fx, fy, 95, 0, Math.PI * 2);
      mainCtx.fill();
    }

    if (state.progress.powerOn) {
      for (const bulb of CEILING_LIGHTS) {
        const flick = Math.sin(state.time * 11 + bulb.flickerPhase) > 0.94 ? 0.45 : 1;
        const g = mainCtx.createRadialGradient(bulb.x, bulb.y, 4, bulb.x, bulb.y, bulb.radius);
        g.addColorStop(0, bulb.color);
        g.addColorStop(1, 'rgba(255, 190, 110, 0)');
        mainCtx.globalAlpha = flick;
        mainCtx.fillStyle = g;
        mainCtx.beginPath();
        mainCtx.arc(bulb.x, bulb.y, bulb.radius, 0, Math.PI * 2);
        mainCtx.fill();
      }
      mainCtx.globalAlpha = 1;
    }

    // Вспышка молнии по краям окон
    if (flash > 0.08) {
      mainCtx.fillStyle = `rgba(190, 218, 255, ${flash * 0.14})`;
      mainCtx.fillRect(camX, camY, viewW, viewH);
    }
    mainCtx.restore();

    // 6. Сильное дыхание/виньетка напряжения + краевые тени
    const tension = state.atmosphere.tension;
    const pulse = 0.5 + 0.5 * Math.sin(state.time * (2.6 + tension * 5.8));
    const vigInner = Math.max(viewW, viewH) * (0.28 - tension * 0.10);
    const vigOuter = Math.max(viewW, viewH) * 0.68;
    const vig = mainCtx.createRadialGradient(
      viewW / 2,
      viewH / 2,
      Math.max(40, vigInner),
      viewW / 2,
      viewH / 2,
      vigOuter
    );
    const redTint = tension > 0.52 ? Math.round((tension - 0.52) * 90) : 0;
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(${redTint}, 2, 6, ${Math.min(0.92, 0.42 + tension * 0.38 + pulse * tension * 0.12)})`);
    mainCtx.fillStyle = vig;
    mainCtx.fillRect(0, 0, viewW, viewH);

    // Тревожная тень на краю экрана от мимика
    if (state.atmosphere.edgeShadowAlpha > 0.02) {
      const side = state.atmosphere.whisperSide;
      const sx = side < 0 ? 0 : viewW;
      const gx = mainCtx.createRadialGradient(sx, viewH * 0.5, 20, sx, viewH * 0.5, 340);
      gx.addColorStop(0, `rgba(10, 4, 8, ${state.atmosphere.edgeShadowAlpha * 0.85})`);
      gx.addColorStop(1, 'rgba(0, 0, 0, 0)');
      mainCtx.fillStyle = gx;
      mainCtx.fillRect(0, 0, viewW, viewH);
    }

    // Вспышка удара / испуга
    if (state.damageFlash > 0.01) {
      mainCtx.fillStyle = `rgba(120, 12, 18, ${state.damageFlash * 0.55})`;
      mainCtx.fillRect(0, 0, viewW, viewH);
    }

    // 7. Лёгкое плёночное зерно
    mainCtx.save();
    mainCtx.globalAlpha = 0.08 + tension * 0.08;
    const ox = Math.floor((state.time * 120) % 180);
    const oy = Math.floor((state.time * 93) % 180);
    const pattern = mainCtx.createPattern(this.grainCanvas, 'repeat');
    if (pattern) {
      mainCtx.translate(-ox, -oy);
      mainCtx.fillStyle = pattern;
      mainCtx.fillRect(ox, oy, viewW, viewH);
    }
    mainCtx.restore();
  }
}
