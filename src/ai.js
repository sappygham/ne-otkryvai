// ИИ сущности-мимика: патрулирование, реакция на свет и бег, стук в двери, шёпот и потеря игрока при скрытии

import { TILE_SIZE } from './state.js';
import {
  PATROL_POINTS,
  findPathBFS,
  hasLineOfSight,
  getRoomAt,
  resolveCircleCollisions,
} from './map.js';
import { MIMIC_WHISPERS, MIMIC_KNOCKS } from './story.js';

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function awakenMimic(state) {
  if (state.mimic.active) return;
  state.mimic.active = true;
  state.mimic.state = 'patrol';
  state.mimic.stateTimer = 2;
  state.mimic.x = 18.6 * TILE_SIZE;
  state.mimic.y = 16.6 * TILE_SIZE;
  state.progress.mimicAwakened = true;
}

export function moveMimicToVerandaSilhouette(state) {
  const m = state.mimic;
  m.verandaSilhouette = true;
  m.state = 'veranda_wait';
  m.x = 26.0 * TILE_SIZE;
  m.y = 19.85 * TILE_SIZE;
  m.angle = -Math.PI / 2;
  m.path = [];
}

function chooseNextPatrolPoint(state, doors) {
  const candidates = PATROL_POINTS.filter((pt) => {
    // Не патрулировать запертую кладовку
    if (pt.room === 'pantry' && !state.progress.unlockedPantry) return false;
    // Не заходить в стартовую спальню, пока не восстановлен свет
    if (pt.room === 'bedroom' && !state.progress.powerOn) return false;
    // Избегать точки, где мимик уже стоит
    const dx = pt.x - state.mimic.x;
    const dy = pt.y - state.mimic.y;
    return dx * dx + dy * dy > 160 * 160;
  });
  const pool = candidates.length > 0 ? candidates : PATROL_POINTS;
  return pickRandom(pool);
}

export function updateMimicAI(state, dt, world, audio, callbacks) {
  const m = state.mimic;
  const p = state.player;
  const atm = state.atmosphere;

  m.swayPhase += dt * 3.1;

  // Затухание шёпота / стука / краевой тени
  if (atm.whisperTimer > 0) {
    atm.whisperTimer = Math.max(0, atm.whisperTimer - dt);
  }
  if (atm.knockTimer > 0) {
    atm.knockTimer = Math.max(0, atm.knockTimer - dt);
  }
  atm.edgeShadowAlpha = Math.max(0, atm.edgeShadowAlpha - dt * 0.45);

  if (!m.active || m.verandaSilhouette) {
    return;
  }

  // Если игрок открыл веранду — мимик переходит к стеклянной двери как финальная сцена
  if (state.progress.unlockedVeranda && p.currentRoom === 'veranda') {
    moveMimicToVerandaSilhouette(state);
    return;
  }

  // Обновляем след теней
  if (Math.random() < dt * 8) {
    m.trail.push({ x: m.x, y: m.y, alpha: 0.36 });
    if (m.trail.length > 10) m.trail.shift();
  }
  for (let i = m.trail.length - 1; i >= 0; i--) {
    m.trail[i].alpha -= dt * 0.65;
    if (m.trail[i].alpha <= 0) m.trail.splice(i, 1);
  }

  const dx = p.x - m.x;
  const dy = p.y - m.y;
  const distToPlayer = Math.hypot(dx, dy);

  // Реакция на близость мимика — тревожный шёпот и тени на краю экрана
  if (distToPlayer < 460 && !p.hidingInId) {
    m.whisperCooldown -= dt;
    if (m.whisperCooldown <= 0) {
      atm.whisperText = pickRandom(MIMIC_WHISPERS);
      atm.whisperTimer = 3.1;
      atm.whisperSide = Math.random() < 0.5 ? -1 : 1;
      atm.edgeShadowAlpha = 0.85;
      audio?.playMimicWhisper(Math.max(0.25, 1 - distToPlayer / 480));
      m.whisperCooldown = 9 + Math.random() * 8;
    }
  } else if (distToPlayer < 260 && p.hidingInId) {
    m.whisperCooldown -= dt * 0.8;
    if (m.whisperCooldown <= 0) {
      atm.whisperText = '«Я знаю, что ты рядом... слышу дыхание.»';
      atm.whisperTimer = 2.6;
      atm.whisperSide = Math.random() < 0.5 ? -1 : 1;
      atm.edgeShadowAlpha = 0.7;
      audio?.playMimicWhisper(0.55);
      m.whisperCooldown = 10 + Math.random() * 7;
    }
  }

  // Стук в ближайшую закрытую дверь
  m.knockCooldown -= dt;
  if (m.knockCooldown <= 0 && m.state !== 'stunned') {
    const nearClosedDoor = world.doors.find((d) => {
      if (d.isOpen || d.isArch) return false;
      const cx = ((d.cols[0] + d.cols[1] + 1) / 2) * TILE_SIZE;
      const cy = ((d.rows[0] + d.rows[1] + 1) / 2) * TILE_SIZE;
      return Math.hypot(cx - p.x, cy - p.y) < 380 && Math.hypot(cx - m.x, cy - m.y) < 340;
    });
    if (nearClosedDoor) {
      const cx = ((nearClosedDoor.cols[0] + nearClosedDoor.cols[1] + 1) / 2) * TILE_SIZE;
      const cy = ((nearClosedDoor.rows[0] + nearClosedDoor.rows[1] + 1) / 2) * TILE_SIZE;
      atm.knockText = pickRandom(MIMIC_KNOCKS);
      atm.knockTimer = 3.0;
      atm.knockX = cx;
      atm.knockY = cy;
      audio?.playDoorKnock();
      m.knockCooldown = 14 + Math.random() * 9;
    } else {
      m.knockCooldown = 4.5;
    }
  }

  // Проверка состояния оглушения
  if (m.state === 'stunned') {
    m.stunTimer -= dt;
    if (m.stunTimer <= 0) {
      m.state = 'retreating';
      const far = chooseNextPatrolPoint(state, world.doors);
      m.targetX = far.x;
      m.targetY = far.y;
      m.path = findPathBFS(world.grid, world.doors, world.furniture, m.x, m.y, far.x, far.y);
      m.stateTimer = 6;
    }
    return;
  }

  // Проверяем, видит ли и слышит ли мимик игрока
  const lightBoost = p.flashlightOn && p.battery > 0 && !p.hidingInId ? 1.55 : 0.65;
  const detectRange = (state.progress.powerOn ? 230 : 205) * lightBoost;
  const hasLOS =
    distToPlayer < detectRange &&
    hasLineOfSight(m.x, m.y, p.x, p.y, world.occluders);

  const playerVisible =
    hasLOS && (!p.hidingInId || m.sawHideSpotId === p.hidingInId);

  const hearsPlayer =
    !p.hidingInId &&
    p.noiseLevel > 0.35 &&
    distToPlayer < 210 + p.noiseLevel * 240;

  if (playerVisible) {
    m.awareness = Math.min(1, m.awareness + dt * (distToPlayer < 130 ? 2.4 : 1.05));
    m.lastSeenPlayerX = p.x;
    m.lastSeenPlayerY = p.y;
    if (m.awareness >= 0.45 && m.state !== 'retreating') {
      m.state = 'chase';
      m.stateTimer = 5.5;
    }
  } else if (hearsPlayer && m.state !== 'retreating') {
    m.awareness = Math.min(1, m.awareness + dt * 0.75);
    m.lastSeenPlayerX = p.x;
    m.lastSeenPlayerY = p.y;
    if (m.state === 'patrol') {
      m.state = 'investigate';
      m.targetX = p.x;
      m.targetY = p.y;
      m.path = findPathBFS(world.grid, world.doors, world.furniture, m.x, m.y, p.x, p.y);
      m.stateTimer = 7;
    }
  } else {
    m.awareness = Math.max(0, m.awareness - dt * 0.28);
  }

  // Переходы между состояниями
  m.stateTimer -= dt;
  m.pathRecalcTimer -= dt;

  if (m.state === 'chase') {
    if (!playerVisible && m.stateTimer <= 0) {
      m.state = 'investigate';
      m.targetX = m.lastSeenPlayerX;
      m.targetY = m.lastSeenPlayerY;
      m.path = findPathBFS(
        world.grid,
        world.doors,
        world.furniture,
        m.x,
        m.y,
        m.targetX,
        m.targetY
      );
      m.stateTimer = 4.5;
    } else if (m.pathRecalcTimer <= 0) {
      m.pathRecalcTimer = 0.45;
      m.path = findPathBFS(
        world.grid,
        world.doors,
        world.furniture,
        m.x,
        m.y,
        m.lastSeenPlayerX,
        m.lastSeenPlayerY
      );
    }
  } else if (m.state === 'investigate') {
    if (m.stateTimer <= 0 || m.path.length === 0) {
      m.state = 'patrol';
      const next = chooseNextPatrolPoint(state, world.doors);
      m.targetX = next.x;
      m.targetY = next.y;
      m.path = findPathBFS(world.grid, world.doors, world.furniture, m.x, m.y, next.x, next.y);
      m.stateTimer = 8;
    }
  } else if (m.state === 'retreating') {
    if (m.stateTimer <= 0 || m.path.length === 0) {
      m.state = 'patrol';
      m.sawHideSpotId = null;
    }
  } else {
    // patrol
    if (m.path.length === 0 || m.stateTimer <= 0) {
      const next = chooseNextPatrolPoint(state, world.doors);
      m.targetX = next.x;
      m.targetY = next.y;
      m.path = findPathBFS(world.grid, world.doors, world.furniture, m.x, m.y, next.x, next.y);
      m.stateTimer = 11;
    }
  }

  // Скорость (усиливается слегка после включения электричества — финал ближе!)
  const powerMult = state.progress.powerOn ? 1.12 : 1.0;
  let speed = m.speedPatrol * powerMult;
  if (m.state === 'investigate') speed = m.speedInvestigate * powerMult;
  if (m.state === 'chase') speed = m.speedChase * powerMult;
  if (m.state === 'retreating') speed = m.speedInvestigate * 1.15;

  // Движение по пути
  if (m.path.length > 0) {
    const wp = m.path[0];
    const wdx = wp.x - m.x;
    const wdy = wp.y - m.y;
    const wdist = Math.hypot(wdx, wdy);

    if (wdist < 16) {
      m.path.shift();
    } else {
      const vx = (wdx / wdist) * speed;
      const vy = (wdy / wdist) * speed;
      m.x += vx * dt;
      m.y += vy * dt;
      m.angle = Math.atan2(wdy, wdx);
    }
  }

  // Если рядом с незапертой закрытой дверью — медленно приоткрывает её со скрипом
  for (const d of world.doors) {
    if (d.locked || d.isOpen) continue;
    const cx = ((d.cols[0] + d.cols[1] + 1) / 2) * TILE_SIZE;
    const cy = ((d.rows[0] + d.rows[1] + 1) / 2) * TILE_SIZE;
    if (Math.hypot(cx - m.x, cy - m.y) < 54) {
      d.isOpen = true;
      world.rebuildGeometry();
      if (Math.hypot(cx - p.x, cy - p.y) < 420) {
        audio?.playDoorCreak(0.65);
        atm.knockText = 'Скрипнула дверь…';
        atm.knockTimer = 1.8;
        atm.knockX = cx;
        atm.knockY = cy;
      }
    }
  }

  // Коллизии со стенами/мебелью (только по твёрдым препятствиям; мимик проходит мягко)
  resolveCircleCollisions(m, world.solidRects);
  m.lastKnownRoom = getRoomAt(m.x, m.y).id;

  // Столкновение с игроком
  if (!p.hidingInId && m.state !== 'stunned' && m.state !== 'retreating') {
    const finalDist = Math.hypot(p.x - m.x, p.y - m.y);
    if (finalDist < p.radius + m.radius + 4) {
      callbacks.onPlayerCaught?.();
    }
  }
}
