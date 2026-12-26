// Главный игровой цикл: ввод, физика, взаимодействия, гроза, ИИ, звук и рендеринг

import {
  createInitialState,
  GAME_PHASE,
  TILE_SIZE,
  WORLD_WIDTH,
  WORLD_HEIGHT,
} from './state.js';
import {
  createDoors,
  createFurniture,
  createInteractables,
  buildTileGrid,
  getSolidRects,
  buildLightOccluderSegments,
  resolveCircleCollisions,
  getRoomAt,
  HIDING_SPOTS,
} from './map.js';
import { CLUES_BY_ID } from './story.js';
import { LightingSystem } from './lighting.js';
import { WorldRenderer } from './renderer.js';
import { SoundEngine } from './audio.js';
import { UIController } from './ui.js';
import {
  awakenMimic,
  moveMimicToVerandaSilhouette,
  updateMimicAI,
} from './ai.js';

export class HorrorGame {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.lighting = new LightingSystem();
    this.renderer = new WorldRenderer();
    this.audio = new SoundEngine();
    this.rafId = null;
    this.lastTime = 0;

    this.ui = new UIController({
      onStart: () => this.startGame(),
      onRestart: () => this.restartGame(),
      onToggleMute: () => this.toggleMute(),
      onTogglePhone: () => this.togglePhone(),
      onCloseModal: () => this.closeModal(),
      onPhoneTab: (tab) => {
        this.state.activePhoneTab = tab;
        this.ui.renderPhone(this.state);
      },
      onAskQuestion: (qId) => this.askVerificationQuestion(qId),
      onExposeAndRescue: () => this.exposeMimicAndPromptNiche(),
      onChooseEnding: (id) => this.triggerEnding(id),
    });

    this.resetWorld();
    this.bindInputs();
    this.resize();
    window.addEventListener('resize', () => this.resize());

    this.ui.syncPhase(this.state);
    this.ui.setMuteLabel(this.state.muted);
    this.loop = this.loop.bind(this);
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  resetWorld() {
    this.state = createInitialState();
    this.world = {
      doors: createDoors(),
      furniture: createFurniture(),
      interactables: createInteractables(),
      grid: [],
      solidRects: [],
      occluders: [],
      rebuildGeometry: () => {
        this.world.solidRects = getSolidRects(
          this.world.grid,
          this.world.doors,
          this.world.furniture
        );
        this.world.occluders = buildLightOccluderSegments(
          this.world.grid,
          this.world.doors,
          this.world.furniture
        );
      },
    };
    this.world.grid = buildTileGrid(this.world.doors);
    this.world.rebuildGeometry();
    this.audio.setPowerHum(false);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.viewW = w;
    this.viewH = h;
    this.canvas.width = Math.max(1, Math.floor(w * dpr));
    this.canvas.height = Math.max(1, Math.floor(h * dpr));
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.lighting.resize(w, h);
  }

  startGame() {
    this.audio.init();
    this.audio.setMuted(this.state.muted);
    this.state.phase = GAME_PHASE.PLAYING;
    this.state.input.keys.clear();
    this.showToast(
      'Свет погас.',
      'Осмотрите куртку Лёни и телефон у кровати [E]. Телефон: [Tab]',
      'neutral',
      6
    );
    this.ui.syncPhase(this.state);
    this.ui.updateHUD(this.state);
  }

  restartGame() {
    const wasMuted = this.state.muted;
    this.resetWorld();
    this.state.muted = wasMuted;
    this.audio.init();
    this.audio.setMuted(wasMuted);
    this.state.phase = GAME_PHASE.PLAYING;
    this.ui.syncPhase(this.state);
    this.ui.updateHUD(this.state);
    this.showToast(
      'Снова гроза.',
      'Найдите ключи, включите щиток и проверьте голос у двери.',
      'neutral',
      5
    );
  }

  toggleMute() {
    this.audio.init();
    this.state.muted = !this.state.muted;
    this.audio.setMuted(this.state.muted);
    this.ui.setMuteLabel(this.state.muted);
  }

  togglePhone() {
    if (this.state.phase === GAME_PHASE.PLAYING) {
      this.state.phase = GAME_PHASE.PHONE;
      this.state.input.keys.clear();
      this.ui.syncPhase(this.state);
      this.ui.renderPhone(this.state);
    } else if (this.state.phase === GAME_PHASE.PHONE) {
      this.closeModal();
    }
  }

  closeModal() {
    if (
      this.state.phase === GAME_PHASE.PHONE ||
      this.state.phase === GAME_PHASE.NOTE ||
      this.state.phase === GAME_PHASE.DIALOGUE
    ) {
      this.state.phase = GAME_PHASE.PLAYING;
      this.state.input.keys.clear();
      this.ui.syncPhase(this.state);
    }
  }

  showToast(text, subtext = '', tone = 'neutral', duration = 4.2) {
    this.state.toast = {
      text,
      subtext,
      tone,
      timer: duration,
      maxTimer: duration,
    };
  }

  bindInputs() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;

      if (this.state.phase === GAME_PHASE.START || this.state.phase === GAME_PHASE.ENDING) {
        if (code === 'Enter' || code === 'Space') {
          e.preventDefault();
          if (this.state.phase === GAME_PHASE.START) this.startGame();
        }
        return;
      }

      if (code === 'Escape') {
        if (this.state.phase !== GAME_PHASE.PLAYING) {
          this.closeModal();
        }
        return;
      }

      if (code === 'Tab' || code === 'KeyI') {
        e.preventDefault();
        if (this.state.phase === GAME_PHASE.PLAYING || this.state.phase === GAME_PHASE.PHONE) {
          this.togglePhone();
        }
        return;
      }

      if (code === 'KeyM') {
        this.toggleMute();
        return;
      }

      if (this.state.phase !== GAME_PHASE.PLAYING) {
        if (code === 'KeyE' && this.state.phase === GAME_PHASE.NOTE) {
          this.closeModal();
        }
        return;
      }

      this.state.input.keys.add(code);

      if (code === 'KeyF') {
        this.toggleFlashlight();
      } else if (code === 'KeyE') {
        this.handleInteract();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.state.input.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.state.input.keys.clear();
    });

    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.state.input.mouseScreenX = e.clientX - rect.left;
      this.state.input.mouseScreenY = e.clientY - rect.top;
      this.state.input.hasMouseMoved = true;
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      if (this.state.phase !== GAME_PHASE.PLAYING) return;
      this.audio.init();
      this.toggleFlashlight();
    });
  }

  toggleFlashlight() {
    if (this.state.player.hidingInId) return;
    if (this.state.player.battery <= 0 && !this.state.player.flashlightOn) {
      this.showToast('Фонарик разряжен', 'Найдите батарейку в доме.', 'warn', 2.8);
      return;
    }
    this.state.player.flashlightOn = !this.state.player.flashlightOn;
    this.audio.playFlashlightClick(this.state.player.flashlightOn);
  }

  // Найти ближайший доступный объект для [E]
  findNearestInteractable() {
    const p = this.state.player;
    if (p.hidingInId) {
      const spot = HIDING_SPOTS.find((s) => s.id === p.hidingInId);
      if (spot) {
        return { kind: 'exit_hide', x: spot.x, y: spot.y, label: spot.exitLabel, ref: spot };
      }
    }

    let best = null;
    let bestDist = Infinity;

    const consider = (cand, x, y, maxR) => {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= maxR && d < bestDist) {
        bestDist = d;
        best = cand;
      }
    };

    // Предметы / улики / ключи / батарейки / щиток / веранда
    for (const item of this.world.interactables) {
      if (this.state.progress.pickupsTaken.includes(item.id)) continue;
      consider({ kind: 'item', x: item.x, y: item.y, label: item.label, ref: item }, item.x, item.y, item.radius);
    }

    // Двери
    for (const d of this.world.doors) {
      if (d.isArch) continue;
      const cx = ((d.cols[0] + d.cols[1] + 1) / 2) * TILE_SIZE;
      const cy = ((d.rows[0] + d.rows[1] + 1) / 2) * TILE_SIZE;
      let lbl = d.isOpen ? `Закрыть: ${d.name}` : `Открыть: ${d.name}`;
      if (d.locked) {
        if (d.lockType === 'copper') lbl = `${d.name} (нужен медный ключ)`;
        if (d.lockType === 'power_and_iron') lbl = `${d.name} (щиток + железный ключ)`;
      }
      consider({ kind: 'door', x: cx, y: cy, label: lbl, ref: d }, cx, cy, 72);
    }

    // Укрытия
    for (const spot of HIDING_SPOTS) {
      consider({ kind: 'hide', x: spot.x, y: spot.y, label: spot.label, ref: spot }, spot.x, spot.y, spot.radius);
    }

    return best;
  }

  handleInteract() {
    const near = this.state.nearestInteractable;
    if (!near) return;

    const p = this.state.player;
    const prog = this.state.progress;

    if (near.kind === 'exit_hide') {
      p.hidingInId = null;
      p.x = p.preHideX;
      p.y = p.preHideY;
      this.audio.playDoorCreak(0.45);
      return;
    }

    if (near.kind === 'hide') {
      const spot = near.ref;
      p.preHideX = p.x;
      p.preHideY = p.y;
      p.hidingInId = spot.id;
      p.x = spot.spotX;
      p.y = spot.spotY;
      p.flashlightOn = false;
      this.audio.playDoorCreak(0.45);

      // Если мимик видел вход в укрытие прямо рядом — он запомнил
      const m = this.state.mimic;
      if (m.active && m.state === 'chase' && Math.hypot(m.x - p.preHideX, m.y - p.preHideY) < 120) {
        m.sawHideSpotId = spot.id;
      } else {
        m.sawHideSpotId = null;
      }
      this.showToast('Вы спрятались', 'Выключенный фонарик и тишина спасут вас. [E] — выйти', 'neutral', 3.4);
      return;
    }

    if (near.kind === 'door') {
      const d = near.ref;
      if (d.locked) {
        if (d.lockType === 'copper') {
          if (prog.keys.copper) {
            d.locked = false;
            d.isOpen = true;
            prog.unlockedPantry = true;
            this.world.rebuildGeometry();
            this.audio.playUnlock();
            this.showToast('Кладовка открыта', 'Внутри электрощиток.', 'key', 4);
          } else {
            this.audio.playDoorKnock();
            this.showToast('Заперто', 'Нужен медный ключ — поищите на кухне.', 'warn', 3.4);
          }
          return;
        }
        if (d.lockType === 'power_and_iron') {
          if (!prog.powerOn && !prog.keys.iron) {
            this.showToast('Заперто на электромагнит', 'Включите щиток в кладовке и найдите железный ключ в ванной.', 'warn', 4.5);
          } else if (!prog.powerOn) {
            this.showToast('Нет электричества', 'Сначала включите щиток в кладовке.', 'warn', 3.8);
          } else if (!prog.keys.iron) {
            this.showToast('Замок заперт', 'Нужен железный ключ — проверьте ванную.', 'warn', 3.8);
          } else {
            d.locked = false;
            d.isOpen = true;
            prog.unlockedVeranda = true;
            this.world.rebuildGeometry();
            moveMimicToVerandaSilhouette(this.state);
            this.audio.playUnlock();
            this.showToast('Веранда открыта', 'За стеклянной дверью кто-то стоит…', 'key', 4.8);
          }
          return;
        }
      }

      d.isOpen = !d.isOpen;
      this.world.rebuildGeometry();
      this.audio.playDoorCreak(0.8);
      if (d.id === 'door_bedroom' && !prog.mimicAwakened && d.isOpen) {
        awakenMimic(this.state);
      }
      return;
    }

    if (near.kind === 'item') {
      const item = near.ref;

      if (item.type === 'clue') {
        const clue = CLUES_BY_ID[item.clueId];
        if (!prog.cluesFound.includes(item.clueId)) {
          prog.cluesFound.push(item.clueId);
          this.audio.playPickup('clue');
        }
        if (item.clueId === 'jacket_phone') {
          prog.checkedJacket = true;
          awakenMimic(this.state);
          this.state.atmosphere.bedroomNightlight = 0.25;
        }
        this.state.activeNote = clue;
        this.state.phase = GAME_PHASE.NOTE;
        this.state.input.keys.clear();
        this.ui.syncPhase(this.state);
        this.ui.renderNote(clue);
        return;
      }

      if (item.type === 'key') {
        prog.keys[item.keyId] = true;
        prog.pickupsTaken.push(item.id);
        this.audio.playPickup('key');
        if (item.keyId === 'copper') {
          this.showToast('Найден медный ключ', 'Им открывается кладовка справа по коридору.', 'key', 4.5);
        } else {
          this.showToast('Найден железный ключ', 'Он подходит к двери веранды.', 'key', 4.5);
        }
        return;
      }

      if (item.type === 'battery') {
        if (p.battery >= p.maxBattery) {
          this.showToast('Заряд уже полный', 'Батарейка оставлена про запас.', 'neutral', 2.4);
          return;
        }
        p.battery = Math.min(p.maxBattery, p.battery + item.amount);
        prog.pickupsTaken.push(item.id);
        this.audio.playPickup('battery');
        this.showToast(`+${item.amount}% к фонарику`, `Текущий заряд: ${Math.round(p.battery)}%`, 'neutral', 2.8);
        return;
      }

      if (item.type === 'breaker') {
        if (!prog.powerOn) {
          prog.powerOn = true;
          this.audio.playBreakerThrow();
          this.audio.playThunder(0.95);
          this.state.atmosphere.lightningFlash = 0.9;
          this.state.screenShake = 0.6;
          awakenMimic(this.state);
          this.showToast(
            'Электричество восстановлено!',
            'Лампочки гудят. Замок на веранде теперь можно открыть железным ключом.',
            'power',
            5.2
          );
        } else {
          this.showToast('Щиток уже включён', 'Напряжение подано на веранду.', 'neutral', 2.5);
        }
        return;
      }

      if (item.type === 'veranda_main') {
        prog.dialogueStarted = true;
        this.state.phase = GAME_PHASE.DIALOGUE;
        this.state.input.keys.clear();
        this.ui.syncPhase(this.state);
        this.ui.renderVerificationDialogue(this.state);
        return;
      }

      if (item.type === 'veranda_niche') {
        if (prog.mimicExposed) {
          this.triggerEnding('good');
        } else {
          this.audio.playDoorKnock();
          this.showToast(
            'Тихий шёпот изнутри…',
            '«…не шуми… сначала проверь, кто стучит в стекло…»',
            'clue',
            4.6
          );
        }
        return;
      }

      if (item.type === 'veranda_escape') {
        this.triggerEnding('alone');
        return;
      }
    }
  }

  askVerificationQuestion(qId) {
    if (!this.state.progress.dialogueAskedIds.includes(qId)) {
      this.state.progress.dialogueAskedIds.push(qId);
      this.audio.playMimicWhisper(0.42);
    }
    this.ui.renderVerificationDialogue(this.state);
  }

  exposeMimicAndPromptNiche() {
    this.state.progress.mimicExposed = true;
    this.audio.playUnlock();
    this.triggerEnding('good');
  }

  onPlayerCaught() {
    if (this.state.phase !== GAME_PHASE.PLAYING) return;
    this.audio.playSting();
    this.state.screenShake = 1.4;
    this.state.damageFlash = 1.0;

    if (this.state.composure > 1) {
      // Первая поимка — Глеб отбивается яркой вспышкой фонарика
      this.state.composure -= 1;
      this.state.mimic.state = 'stunned';
      this.state.mimic.stunTimer = 3.8;
      this.state.mimic.awareness = 0;
      const dx = this.state.mimic.x - this.state.player.x;
      const dy = this.state.mimic.y - this.state.player.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      this.state.mimic.x += (dx / len) * 52;
      this.state.mimic.y += (dy / len) * 52;
      resolveCircleCollisions(this.state.mimic, this.world.solidRects);
      this.showToast(
        'Вы успели отбиться!',
        'Бегите и прячьтесь в шкаф или под кровать [E]!',
        'warn',
        4.2
      );
      return;
    }

    this.state.composure = 0;
    this.triggerEnding('bad_caught');
  }

  triggerEnding(endingId) {
    this.state.endingId = endingId;
    this.state.phase = GAME_PHASE.ENDING;
    this.state.input.keys.clear();

    if (endingId === 'good') {
      this.audio.playWarmEndingChord();
    } else if (endingId === 'alone') {
      this.audio.playAloneEnding();
    } else {
      this.audio.playSting();
    }

    this.ui.syncPhase(this.state);
    this.ui.renderEnding(this.state);
  }

  update(dt) {
    const s = this.state;
    s.time += dt;

    // Дождь и молнии идут даже на стартовом экране для атмосферы
    this.renderer.update(dt);
    this.lighting.updateDust(dt);
    this.updateStorm(dt);

    if (s.phase !== GAME_PHASE.PLAYING) {
      // Плавное затухание вспышек
      s.screenShake = Math.max(0, s.screenShake - dt * 3);
      s.damageFlash = Math.max(0, s.damageFlash - dt * 2.5);
      return;
    }

    s.elapsedRunTime += dt;
    s.screenShake = Math.max(0, s.screenShake - dt * 3.5);
    s.damageFlash = Math.max(0, s.damageFlash - dt * 2.2);

    if (s.toast.timer > 0) {
      s.toast.timer = Math.max(0, s.toast.timer - dt);
    }

    // Постепенное угасание ночника в спальне
    if (s.progress.checkedJacket && s.atmosphere.bedroomNightlight > 0.14) {
      s.atmosphere.bedroomNightlight = Math.max(0.14, s.atmosphere.bedroomNightlight - dt * 0.08);
    }

    this.updatePlayer(dt);
    this.updateFlashlight(dt);

    // Обновление ИИ мимика
    updateMimicAI(s, dt, this.world, this.audio, {
      onPlayerCaught: () => this.onPlayerCaught(),
    });

    // Напряжение (зависит от близости мимика и темноты)
    this.updateTension(dt);
    this.audio.updateHeartbeat(dt, s.atmosphere.tension);

    // Поиск ближайшего интерактивного объекта
    s.nearestInteractable = this.findNearestInteractable();

    // Плавное слежение камеры
    const targetCamX = Math.max(
      this.viewW / 2 - 120,
      Math.min(WORLD_WIDTH - this.viewW / 2 + 120, s.player.x)
    );
    const targetCamY = Math.max(
      this.viewH / 2 - 100,
      Math.min(WORLD_HEIGHT - this.viewH / 2 + 100, s.player.y)
    );
    // Если экран больше карты — центрируем дом
    const cx = this.viewW >= WORLD_WIDTH ? WORLD_WIDTH / 2 : targetCamX;
    const cy = this.viewH >= WORLD_HEIGHT ? WORLD_HEIGHT / 2 : targetCamY;
    const smooth = 1 - Math.exp(-8.5 * dt);
    s.camera.x += (cx - s.camera.x) * smooth;
    s.camera.y += (cy - s.camera.y) * smooth;

    this.ui.updateHUD(s);
  }

  updateStorm(dt) {
    const atm = this.state.atmosphere;
    atm.lightningFlash = Math.max(0, atm.lightningFlash - dt * 2.1);

    atm.nextLightning -= dt;
    if (atm.nextLightning <= 0) {
      atm.lightningFlash = 0.72 + Math.random() * 0.28;
      atm.thunderPending = 0.55 + Math.random() * 1.1;
      atm.thunderIntensity = 0.55 + Math.random() * 0.45;
      atm.nextLightning = 13 + Math.random() * 14;
    }

    if (atm.thunderPending > 0) {
      atm.thunderPending -= dt;
      if (atm.thunderPending <= 0) {
        this.audio.playThunder(atm.thunderIntensity);
      }
    }
  }

  updatePlayer(dt) {
    const p = this.state.player;
    const keys = this.state.input.keys;

    // Поворот фонарика за курсором мыши
    if (this.state.input.hasMouseMoved) {
      const worldMouseX = this.state.input.mouseScreenX + (this.state.camera.x - this.viewW / 2);
      const worldMouseY = this.state.input.mouseScreenY + (this.state.camera.y - this.viewH / 2);
      p.targetAngle = Math.atan2(worldMouseY - p.y, worldMouseX - p.x);
      let diff = p.targetAngle - p.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.angle += diff * Math.min(1, dt * 16);
    }

    if (p.hidingInId) {
      p.isMoving = false;
      p.noiseLevel = 0;
      p.stamina = Math.min(p.maxStamina, p.stamina + dt * 22);
      if (p.stamina > 28) p.exhausted = false;
      return;
    }

    let ix = 0;
    let iy = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) iy -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) iy += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;

    p.isMoving = ix !== 0 || iy !== 0;

    const wantSprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    p.isSprinting = p.isMoving && wantSprint && !p.exhausted && p.stamina > 1;

    if (p.isSprinting) {
      p.stamina = Math.max(0, p.stamina - dt * 26);
      if (p.stamina <= 0.5) p.exhausted = true;
    } else {
      p.stamina = Math.min(p.maxStamina, p.stamina + dt * (p.isMoving ? 10 : 20));
      if (p.exhausted && p.stamina >= 28) p.exhausted = false;
    }

    if (p.isMoving) {
      const len = Math.hypot(ix, iy);
      ix /= len;
      iy /= len;
      const spd = p.isSprinting ? p.speedSprint : p.speedWalk;
      p.x += ix * spd * dt;
      p.y += iy * spd * dt;

      resolveCircleCollisions(p, this.world.solidRects);

      // Если мышь не двигалась — поворачиваемся по движению
      if (!this.state.input.hasMouseMoved) {
        p.angle = Math.atan2(iy, ix);
      }

      p.bobPhase += dt * (p.isSprinting ? 13 : 8.5);
      p.noiseLevel = p.isSprinting ? 0.92 : 0.24;

      p.stepTimer -= dt;
      if (p.stepTimer <= 0) {
        const room = getRoomAt(p.x, p.y);
        this.audio.playFootstep(p.isSprinting, room.floor);
        p.stepTimer = p.isSprinting ? 0.28 : 0.44;
      }
    } else {
      p.noiseLevel = Math.max(0, p.noiseLevel - dt * 2.5);
      p.stepTimer = 0.08;
    }

    const room = getRoomAt(p.x, p.y);
    p.currentRoom = room.id;
    this.state.roomDisplayName = room.name;

    // Пробуждаем мимика, как только Глеб выходит из спальни в коридор
    if (room.id !== 'bedroom' && !this.state.progress.mimicAwakened) {
      awakenMimic(this.state);
    }

    // Если открыли веранду и вошли внутрь — переводим мимика на крыльцо за стекло
    if (this.state.progress.unlockedVeranda && room.id === 'veranda' && !this.state.mimic.verandaSilhouette) {
      moveMimicToVerandaSilhouette(this.state);
    }
  }

  updateFlashlight(dt) {
    const p = this.state.player;
    if (p.flashlightOn && !p.hidingInId && p.battery > 0) {
      // Комфортный расход заряда (~2.5 мин на полном заряде + 5 батареек)
      p.battery = Math.max(0, p.battery - dt * 0.68);
      if (p.battery <= 0) {
        p.flashlightOn = false;
        this.audio.playFlashlightClick(false);
        this.showToast('Фонарик погас', 'Нужна батарейка!', 'warn', 3.5);
      }
    }

    // Мерцание при низком заряде или близости мимика
    const mDist = this.state.mimic.active ? Math.hypot(this.state.mimic.x - p.x, this.state.mimic.y - p.y) : 999;
    let flicker = 1;
    if (p.battery < 22 && Math.sin(this.state.time * 23) > 0.78) {
      flicker *= 0.42;
    }
    if (mDist < 220 && Math.random() < dt * 7.5) {
      flicker *= 0.35;
    }
    p.flashlightFlicker += (flicker - p.flashlightFlicker) * Math.min(1, dt * 18);
  }

  updateTension(dt) {
    const s = this.state;
    const p = s.player;
    const m = s.mimic;
    const atm = s.atmosphere;

    const inDark = (!p.flashlightOn || p.battery <= 0) && !s.progress.powerOn;
    if (inDark) {
      atm.darknessTime = Math.min(25, atm.darknessTime + dt);
    } else {
      atm.darknessTime = Math.max(0, atm.darknessTime - dt * 2.2);
    }

    let targetTension = 0.14 + Math.min(0.32, atm.darknessTime * 0.025);
    if (m.active && !m.verandaSilhouette) {
      const dist = Math.hypot(p.x - m.x, p.y - m.y);
      if (dist < 420) {
        targetTension += (1 - dist / 420) * 0.52;
      }
      if (m.state === 'chase') {
        targetTension = Math.max(targetTension, 0.9);
      }
    } else if (m.verandaSilhouette && p.currentRoom === 'veranda') {
      targetTension = 0.62;
    }

    targetTension = Math.max(0.1, Math.min(1, targetTension));
    atm.tension += (targetTension - atm.tension) * Math.min(1, dt * 1.9);
  }

  render() {
    this.renderer.renderWorld(this.ctx, this.viewW, this.viewH, this.state, this.world);
    this.lighting.renderLighting(this.ctx, this.viewW, this.viewH, this.state, this.world.occluders);
    this.renderer.renderWorldPrompts(this.ctx, this.viewW, this.viewH, this.state);
  }

  loop(now) {
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    this.update(dt);
    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  }
}
