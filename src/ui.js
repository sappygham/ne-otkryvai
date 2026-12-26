// Управление DOM-интерфейсом: стартовый экран, HUD, телефон с перепиской и уликами, записки, проверка у двери и концовки

import {
  CLUE_LIST,
  CLUES_BY_ID,
  PHONE_MESSAGES,
  VERIFICATION_QUESTIONS,
  ENDINGS,
} from './story.js';
import { getObjectiveText, getTaskChecklist, GAME_PHASE } from './state.js';

export class UIController {
  constructor(handlers) {
    this.handlers = handlers;
    this.els = {
      startScreen: document.getElementById('start-screen'),
      startBtn: document.getElementById('btn-start'),
      hud: document.getElementById('hud'),
      batteryBar: document.getElementById('hud-battery-bar'),
      batteryPct: document.getElementById('hud-battery-pct'),
      staminaBar: document.getElementById('hud-stamina-bar'),
      composureDots: document.getElementById('hud-composure'),
      objectiveText: document.getElementById('hud-objective'),
      clueCount: document.getElementById('hud-clues'),
      roomBadge: document.getElementById('hud-room'),
      keysRow: document.getElementById('hud-keys'),
      whisperBox: document.getElementById('whisper-overlay'),
      toast: document.getElementById('toast'),
      toastTitle: document.getElementById('toast-title'),
      toastSub: document.getElementById('toast-sub'),
      muteBtn: document.getElementById('btn-mute'),
      phoneBtn: document.getElementById('btn-phone'),
      phoneModal: document.getElementById('phone-modal'),
      phoneClose: document.getElementById('btn-phone-close'),
      phoneBody: document.getElementById('phone-body'),
      phoneTabs: Array.from(document.querySelectorAll('[data-phone-tab]')),
      noteModal: document.getElementById('note-modal'),
      noteTitle: document.getElementById('note-title'),
      noteLocation: document.getElementById('note-location'),
      noteContent: document.getElementById('note-content'),
      noteFact: document.getElementById('note-fact'),
      noteClose: document.getElementById('btn-note-close'),
      dialogueModal: document.getElementById('dialogue-modal'),
      dialogueLog: document.getElementById('dialogue-log'),
      dialogueQuestions: document.getElementById('dialogue-questions'),
      dialogueActions: document.getElementById('dialogue-actions'),
      dialogueClose: document.getElementById('btn-dialogue-close'),
      endingScreen: document.getElementById('ending-screen'),
      endingBadge: document.getElementById('ending-badge'),
      endingTitle: document.getElementById('ending-title'),
      endingSub: document.getElementById('ending-subtitle'),
      endingText: document.getElementById('ending-text'),
      endingStats: document.getElementById('ending-stats'),
      restartBtn: document.getElementById('btn-restart'),
    };

    this.bindEvents();
  }

  bindEvents() {
    this.els.startBtn?.addEventListener('click', () => this.handlers.onStart?.());
    this.els.restartBtn?.addEventListener('click', () => this.handlers.onRestart?.());
    this.els.muteBtn?.addEventListener('click', () => this.handlers.onToggleMute?.());
    this.els.phoneBtn?.addEventListener('click', () => this.handlers.onTogglePhone?.());
    this.els.phoneClose?.addEventListener('click', () => this.handlers.onCloseModal?.());
    this.els.noteClose?.addEventListener('click', () => this.handlers.onCloseModal?.());
    this.els.dialogueClose?.addEventListener('click', () => this.handlers.onCloseModal?.());

    for (const btn of this.els.phoneTabs) {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.phoneTab;
        this.handlers.onPhoneTab?.(tab);
      });
    }
  }

  setMuteLabel(muted) {
    if (!this.els.muteBtn) return;
    this.els.muteBtn.textContent = muted ? '🔇 Звук выкл' : '🔊 Звук вкл';
    this.els.muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  }

  syncPhase(state) {
    const p = state.phase;
    this.els.startScreen.classList.toggle('hidden', p !== GAME_PHASE.START);
    this.els.hud.classList.toggle('hidden', p === GAME_PHASE.START || p === GAME_PHASE.ENDING);
    this.els.phoneBtn?.classList.toggle('hidden', p === GAME_PHASE.START || p === GAME_PHASE.ENDING);
    this.els.phoneModal.classList.toggle('hidden', p !== GAME_PHASE.PHONE);
    this.els.noteModal.classList.toggle('hidden', p !== GAME_PHASE.NOTE);
    this.els.dialogueModal.classList.toggle('hidden', p !== GAME_PHASE.DIALOGUE);
    this.els.endingScreen.classList.toggle('hidden', p !== GAME_PHASE.ENDING);
  }

  updateHUD(state) {
    if (state.phase === GAME_PHASE.START || state.phase === GAME_PHASE.ENDING) return;

    const bat = Math.round(state.player.battery);
    this.els.batteryBar.style.width = `${bat}%`;
    this.els.batteryBar.classList.toggle('low', bat <= 20);
    this.els.batteryPct.textContent = state.player.flashlightOn && bat > 0 ? `${bat}%` : `${bat}% (выкл)`;

    const stam = Math.round(state.player.stamina);
    this.els.staminaBar.style.width = `${stam}%`;
    this.els.staminaBar.classList.toggle('exhausted', state.player.exhausted);

    this.els.objectiveText.textContent = getObjectiveText(state);
    this.els.clueCount.textContent = `${state.progress.cluesFound.length} / ${CLUE_LIST.length}`;
    this.els.roomBadge.textContent = state.player.hidingInId
      ? `${state.roomDisplayName} • в укрытии`
      : state.roomDisplayName;

    // Индикатор выдержки (2 точки)
    this.els.composureDots.innerHTML = '';
    for (let i = 0; i < state.maxComposure; i++) {
      const dot = document.createElement('span');
      dot.className = 'composure-dot' + (i < state.composure ? ' active' : '');
      this.els.composureDots.appendChild(dot);
    }

    // Ключи / электричество
    const badges = [];
    if (state.progress.keys.copper) badges.push('<span class="hud-chip chip-copper">Медный ключ</span>');
    if (state.progress.keys.iron) badges.push('<span class="hud-chip chip-iron">Железный ключ</span>');
    if (state.progress.powerOn) badges.push('<span class="hud-chip chip-power">Свет включён</span>');
    this.els.keysRow.innerHTML = badges.join('');

    // Тревожный шёпот или стук на краю экрана
    const atm = state.atmosphere;
    if (atm.whisperTimer > 0 && atm.whisperText) {
      this.els.whisperBox.classList.remove('hidden');
      this.els.whisperBox.textContent = atm.whisperText;
      this.els.whisperBox.classList.toggle('side-left', atm.whisperSide < 0);
      this.els.whisperBox.classList.toggle('side-right', atm.whisperSide >= 0);
      this.els.whisperBox.style.opacity = String(Math.min(1, atm.whisperTimer * 0.9));
    } else if (atm.knockTimer > 0 && atm.knockText) {
      this.els.whisperBox.classList.remove('hidden');
      this.els.whisperBox.textContent = atm.knockText;
      this.els.whisperBox.classList.remove('side-left', 'side-right');
      this.els.whisperBox.style.opacity = String(Math.min(1, atm.knockTimer * 0.9));
    } else {
      this.els.whisperBox.classList.add('hidden');
    }

    // Нижнее уведомление (тост)
    if (state.toast.timer > 0 && state.toast.text) {
      this.els.toast.classList.remove('hidden');
      this.els.toast.dataset.tone = state.toast.tone || 'neutral';
      this.els.toastTitle.textContent = state.toast.text;
      this.els.toastSub.textContent = state.toast.subtext || '';
      this.els.toast.style.opacity = String(Math.min(1, state.toast.timer * 1.4));
    } else {
      this.els.toast.classList.add('hidden');
    }
  }

  renderPhone(state) {
    const tab = state.activePhoneTab;
    for (const btn of this.els.phoneTabs) {
      btn.classList.toggle('active', btn.dataset.phoneTab === tab);
    }

    const body = this.els.phoneBody;
    body.innerHTML = '';

    if (tab === 'chat') {
      const wrap = document.createElement('div');
      wrap.className = 'chat-list';
      for (const msg of PHONE_MESSAGES) {
        const bubble = document.createElement('div');
        bubble.className = `chat-bubble from-${msg.from}` + (msg.corrupted ? ' corrupted' : '');
        bubble.innerHTML = `
          <div class="chat-meta">${msg.from === 'lyonya' ? 'Лёня' : msg.from === 'gleb' ? 'Вы' : 'Система'} • ${msg.time}</div>
          <div class="chat-text">${msg.text}</div>
        `;
        wrap.appendChild(bubble);
      }
      body.appendChild(wrap);
    } else if (tab === 'clues') {
      const list = document.createElement('div');
      list.className = 'clue-list';
      for (const clue of CLUE_LIST) {
        const found = state.progress.cluesFound.includes(clue.id);
        const card = document.createElement('div');
        card.className = 'clue-card' + (found ? ' found' : ' missing');
        if (found) {
          card.innerHTML = `
            <div class="clue-head"><strong>${clue.title}</strong><span>${clue.location}</span></div>
            <p class="clue-fact">${clue.keyFact}</p>
          `;
        } else {
          card.innerHTML = `
            <div class="clue-head"><strong>Не найдено</strong><span>${clue.location}</span></div>
            <p class="clue-muted">Осмотрите комнату внимательнее.</p>
          `;
        }
        list.appendChild(card);
      }
      body.appendChild(list);
    } else {
      const tasks = getTaskChecklist(state);
      const wrap = document.createElement('div');
      wrap.className = 'task-list';
      for (const t of tasks) {
        const row = document.createElement('div');
        row.className = 'task-item' + (t.done ? ' done' : '');
        row.innerHTML = `<span class="task-mark">${t.done ? '✓' : '○'}</span><span>${t.label}</span>`;
        wrap.appendChild(row);
      }
      body.appendChild(wrap);
    }
  }

  renderNote(noteClue) {
    if (!noteClue) return;
    this.els.noteTitle.textContent = noteClue.title;
    this.els.noteLocation.textContent = noteClue.location;
    this.els.noteContent.innerHTML = noteClue.body.map((p) => `<p>${p}</p>`).join('');
    this.els.noteFact.textContent = noteClue.keyFact;
  }

  renderVerificationDialogue(state) {
    const asked = state.progress.dialogueAskedIds;
    const log = this.els.dialogueLog;
    log.innerHTML = '';

    // Вступление силуэта за стеклом
    const intro = document.createElement('div');
    intro.className = 'dlg-msg from-mimic';
    intro.innerHTML = `<strong>Голос за стеклом:</strong> «Глеб… наконец-то свет загорелся. Я на крыльце, весь промок. Открой дверь, пожалуйста. Здесь кто-то ходит между деревьями…»`;
    log.appendChild(intro);

    for (const qId of asked) {
      const q = VERIFICATION_QUESTIONS.find((x) => x.id === qId);
      if (!q) continue;
      const hasClue = state.progress.cluesFound.includes(q.clueId);

      const askEl = document.createElement('div');
      askEl.className = 'dlg-msg from-player';
      askEl.innerHTML = `<strong>Вы:</strong> «${q.label}»`;
      log.appendChild(askEl);

      const ansEl = document.createElement('div');
      ansEl.className = 'dlg-msg from-mimic';
      ansEl.innerHTML = `<strong>Голос за стеклом:</strong> ${q.answer}`;
      log.appendChild(ansEl);

      const noteEl = document.createElement('div');
      noteEl.className = 'dlg-msg from-thought';
      noteEl.textContent = hasClue ? `⚠ ${q.mismatchNote} (${q.clueHint})` : `…что-то в этом ответе звучит неловко и чужо.`;
      log.appendChild(noteEl);
    }

    // Кнопки вопросов
    const qWrap = this.els.dialogueQuestions;
    qWrap.innerHTML = '';
    for (const q of VERIFICATION_QUESTIONS) {
      const already = asked.includes(q.id);
      const hasClue = state.progress.cluesFound.includes(q.clueId);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dlg-q-btn' + (already ? ' asked' : '') + (hasClue ? ' clue-linked' : '');
      btn.disabled = already;
      btn.textContent = hasClue ? `★ ${q.label}` : q.label;
      btn.addEventListener('click', () => this.handlers.onAskQuestion?.(q.id));
      qWrap.appendChild(btn);
    }

    // Финальные решения
    const aWrap = this.els.dialogueActions;
    aWrap.innerHTML = '';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'btn btn-danger';
    openBtn.textContent = 'Открыть дверь на крыльцо (впустить)';
    openBtn.addEventListener('click', () => this.handlers.onChooseEnding?.('bad_door'));
    aWrap.appendChild(openBtn);

    if (asked.length >= 2) {
      const rescueBtn = document.createElement('button');
      rescueBtn.type = 'button';
      rescueBtn.className = 'btn btn-primary';
      rescueBtn.textContent = 'Не открывать! Постучать в боковую нишу («Синий термос»)';
      rescueBtn.addEventListener('click', () => this.handlers.onExposeAndRescue?.());
      aWrap.appendChild(rescueBtn);
    }

    const fleeBtn = document.createElement('button');
    fleeBtn.type = 'button';
    fleeBtn.className = 'btn btn-ghost';
    fleeBtn.textContent = 'Вырваться через боковую калитку одному';
    fleeBtn.addEventListener('click', () => this.handlers.onChooseEnding?.('alone'));
    aWrap.appendChild(fleeBtn);
  }

  renderEnding(state) {
    const ending = ENDINGS[state.endingId] || ENDINGS.bad_door;
    this.els.endingScreen.dataset.tone = ending.tone;
    this.els.endingBadge.textContent = ending.badge;
    this.els.endingTitle.textContent = ending.title;
    this.els.endingSub.textContent = ending.subtitle;
    this.els.endingText.innerHTML = ending.paragraphs.map((p) => `<p>${p}</p>`).join('');

    const mins = Math.floor(state.elapsedRunTime / 60);
    const secs = Math.floor(state.elapsedRunTime % 60).toString().padStart(2, '0');
    this.els.endingStats.textContent = `Улики найдены: ${state.progress.cluesFound.length} из ${CLUE_LIST.length}  •  Время: ${mins}:${secs}`;
  }
}

export { CLUES_BY_ID };
