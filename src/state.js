// Общее состояние и константы игры «Не открывай, это я»

export const TILE_SIZE = 48;
export const MAP_COLS = 32;
export const MAP_ROWS = 22;
export const WORLD_WIDTH = MAP_COLS * TILE_SIZE;
export const WORLD_HEIGHT = MAP_ROWS * TILE_SIZE;

export const GAME_PHASE = {
  START: 'start',
  PLAYING: 'playing',
  PAUSED: 'paused',
  NOTE: 'note',
  PHONE: 'phone',
  DIALOGUE: 'dialogue',
  CAUGHT_FLASH: 'caught_flash',
  ENDING: 'ending',
};

export const INITIAL_KEYS = {
  copper: false, // Ключ от кладовки (кухня)
  iron: false,   // Ключ от веранды (ванная)
};

export function createInitialState() {
  return {
    phase: GAME_PHASE.START,
    previousPhase: GAME_PHASE.PLAYING,
    time: 0,
    elapsedRunTime: 0,
    introBannerTimer: 0,
    endingId: null,
    caughtByMimic: false,
    caughtFlashTimer: 0,
    screenShake: 0,
    damageFlash: 0,
    stunCooldown: 0,
    composure: 2, // Глеб может один раз вырваться/отшатнуть мимика вспышкой
    maxComposure: 2,

    player: {
      x: 6.6 * TILE_SIZE,
      y: 5.4 * TILE_SIZE,
      radius: 13,
      angle: -2.2,
      targetAngle: -2.2,
      speedWalk: 122,
      speedSprint: 196,
      vx: 0,
      vy: 0,
      isMoving: false,
      isSprinting: false,
      stepTimer: 0,
      bobPhase: 0,
      stamina: 100,
      maxStamina: 100,
      exhausted: false,
      flashlightOn: true,
      battery: 100,
      maxBattery: 100,
      flashlightFlicker: 1,
      flashlightRange: 300,
      flashlightHalfAngle: 0.44, // ~50° полный конус
      hidingInId: null,
      hideCooldown: 0,
      preHideX: 6.6 * TILE_SIZE,
      preHideY: 5.4 * TILE_SIZE,
      currentRoom: 'bedroom',
      noiseLevel: 0, // 0..1
      footstepParity: 0,
    },

    camera: {
      x: 6.6 * TILE_SIZE,
      y: 5.4 * TILE_SIZE,
    },

    progress: {
      keys: { ...INITIAL_KEYS },
      powerOn: false,
      checkedJacket: false,
      unlockedPantry: false,
      unlockedVeranda: false,
      mimicAwakened: false,
      mimicExposed: false,
      realLyonyaAnswered: false,
      dialogueAskedIds: [],
      dialogueStarted: false,
      cluesFound: [], // массив id улик
      pickupsTaken: [], // массив id батареек/ключей
      notesRead: [],
    },

    // Система напряжения и атмосферных событий
    atmosphere: {
      tension: 0.14,       // 0..1
      darknessTime: 0,     // сколько секунд в полной темноте
      lightningFlash: 0,   // 0..1
      nextLightning: 6.5,  // сек до следующей молнии
      thunderPending: -1,  // таймер до раската грома
      thunderIntensity: 0.7,
      bedroomNightlight: 1, // постепенно гаснет после начала
      whisperText: '',
      whisperTimer: 0,
      whisperSide: 1,      // -1 слева, 1 справа
      edgeShadowAlpha: 0,
      knockText: '',
      knockTimer: 0,
      knockX: 0,
      knockY: 0,
    },

    // Мимик
    mimic: {
      active: false,
      x: 18.6 * TILE_SIZE,
      y: 16.6 * TILE_SIZE,
      radius: 14,
      angle: Math.PI,
      state: 'dormant', // dormant | patrol | investigate | chase | knock | stunned | retreating
      stateTimer: 0,
      targetX: 18.6 * TILE_SIZE,
      targetY: 16.6 * TILE_SIZE,
      path: [],
      pathRecalcTimer: 0,
      speedPatrol: 68,
      speedInvestigate: 96,
      speedChase: 132,
      lastSeenPlayerX: 0,
      lastSeenPlayerY: 0,
      awareness: 0,       // 0..1
      whisperCooldown: 7,
      knockCooldown: 11,
      stunTimer: 0,
      alpha: 1,
      swayPhase: 0,
      trail: [],
      lastKnownRoom: 'kitchen',
      sawHideSpotId: null,
      verandaSilhouette: false, // стоит за стеклом веранды в финале
    },

    // Сообщения / уведомления в нижней части экрана
    toast: {
      text: '',
      subtext: '',
      timer: 0,
      maxTimer: 4,
      tone: 'neutral', // neutral | clue | key | warn | power
    },

    // Текущая открытая записка
    activeNote: null,
    activePhoneTab: 'chat', // chat | clues | tasks

    // Ввод
    input: {
      keys: new Set(),
      mouseScreenX: 640,
      mouseScreenY: 360,
      hasMouseMoved: false,
    },

    // Ближайший интерактивный объект
    nearestInteractable: null,

    // Звук
    muted: false,
    audioReady: false,

    // Текущая комната (для UI)
    roomToastTimer: 0,
    roomDisplayName: 'Спальня',
  };
}

export function getObjectiveText(state) {
  const { progress } = state;
  if (!progress.checkedJacket) {
    return 'Осмотрите куртку Лёни и телефон у кровати';
  }
  if (!progress.powerOn && !progress.keys.copper) {
    return 'Найдите медный ключ от кладовки (ищите на кухне)';
  }
  if (!progress.powerOn && progress.keys.copper && !progress.unlockedPantry) {
    return 'Откройте кладовку медным ключом и включите щиток';
  }
  if (!progress.powerOn && progress.unlockedPantry) {
    return 'Включите электрощиток в кладовке';
  }
  if (!progress.keys.iron) {
    return 'Найдите железный ключ от веранды (проверьте ванную)';
  }
  if (!progress.unlockedVeranda) {
    return 'Откройте веранду железным ключом (восток от коридора)';
  }
  if (!progress.mimicExposed) {
    return 'Проверьте силуэт за стеклянной дверью на веранде';
  }
  return 'Заберите настоящего Лёню из боковой ниши веранды';
}

export function getTaskChecklist(state) {
  const { progress } = state;
  return [
    {
      id: 'jacket',
      done: progress.checkedJacket,
      label: 'Осмотреть куртку Лёни и проверить переписку',
    },
    {
      id: 'copper',
      done: progress.keys.copper,
      label: 'Найти медный ключ от кладовки (кухня)',
    },
    {
      id: 'power',
      done: progress.powerOn,
      label: 'Восстановить электричество (щиток в кладовке)',
    },
    {
      id: 'iron',
      done: progress.keys.iron,
      label: 'Найти железный ключ от веранды (ванная)',
    },
    {
      id: 'veranda',
      done: progress.unlockedVeranda,
      label: 'Выйти на веранду и добраться до выхода',
    },
    {
      id: 'verify',
      done: progress.mimicExposed,
      label: 'Распознать, кто настоящий Лёня, по общим деталям',
    },
  ];
}
