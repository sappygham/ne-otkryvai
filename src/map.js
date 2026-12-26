// План дома, двери, мебель, укрытия, предметы, коллизии и поиск пути

import { MAP_COLS, MAP_ROWS, TILE_SIZE } from './state.js';

export const TILE = {
  FLOOR: 0,
  WALL: 1,
  EXTERIOR: 2,
  WINDOW: 3,
  DOOR_WAY: 4, // проём двери (проходим только если дверь открыта)
};

export const ROOMS = [
  { id: 'bedroom',  name: 'Спальня',   x1: 3,  y1: 3,  x2: 10, y2: 7,  floor: 'wood_bedroom',  wallTint: '#363d49' },
  { id: 'bathroom', name: 'Ванная',    x1: 12, y1: 3,  x2: 19, y2: 7,  floor: 'tile_bath',     wallTint: '#314145' },
  { id: 'pantry',   name: 'Кладовка',  x1: 21, y1: 3,  x2: 28, y2: 7,  floor: 'plank_pantry',  wallTint: '#3a3731' },
  { id: 'hallway',  name: 'Коридор',   x1: 3,  y1: 9,  x2: 28, y2: 11, floor: 'wood_hall',     wallTint: '#3d372e' },
  { id: 'living',   name: 'Гостиная',  x1: 3,  y1: 13, x2: 12, y2: 18, floor: 'wood_living',   wallTint: '#43352f' },
  { id: 'kitchen',  name: 'Кухня',     x1: 14, y1: 13, x2: 21, y2: 18, floor: 'tile_kitchen',  wallTint: '#3c4033' },
  { id: 'veranda',  name: 'Веранда',   x1: 23, y1: 13, x2: 28, y2: 18, floor: 'plank_veranda', wallTint: '#333a40' },
];

export const ROOMS_BY_ID = Object.fromEntries(ROOMS.map((r) => [r.id, r]));

// Лампочки, загорающиеся после включения щитка в кладовке
export const CEILING_LIGHTS = [
  { id: 'bulb_hall_w', x: 7 * TILE_SIZE, y: 10.5 * TILE_SIZE, radius: 185, color: 'rgba(255, 204, 130, 0.34)', flickerPhase: 0.4 },
  { id: 'bulb_hall_c', x: 16.5 * TILE_SIZE, y: 10.5 * TILE_SIZE, radius: 210, color: 'rgba(255, 198, 122, 0.38)', flickerPhase: 1.9 },
  { id: 'bulb_hall_e', x: 25 * TILE_SIZE, y: 10.5 * TILE_SIZE, radius: 180, color: 'rgba(255, 204, 130, 0.30)', flickerPhase: 3.1 },
  { id: 'bulb_pantry', x: 25 * TILE_SIZE, y: 5.2 * TILE_SIZE, radius: 165, color: 'rgba(220, 232, 210, 0.28)', flickerPhase: 4.5 },
  { id: 'bulb_living', x: 8 * TILE_SIZE, y: 15.8 * TILE_SIZE, radius: 180, color: 'rgba(255, 190, 118, 0.24)', flickerPhase: 2.3 },
  { id: 'bulb_kitchen', x: 18 * TILE_SIZE, y: 15.8 * TILE_SIZE, radius: 185, color: 'rgba(255, 216, 152, 0.26)', flickerPhase: 0.8 },
  { id: 'bulb_veranda', x: 26 * TILE_SIZE, y: 15.8 * TILE_SIZE, radius: 195, color: 'rgba(255, 208, 136, 0.34)', flickerPhase: 5.2 },
];

export function createDoors() {
  return [
    {
      id: 'door_bedroom',
      name: 'Дверь спальни',
      cols: [6, 7],
      rows: [8, 8],
      orientation: 'h',
      isOpen: true,
      locked: false,
      lockType: null,
      roomA: 'bedroom',
      roomB: 'hallway',
    },
    {
      id: 'door_bathroom',
      name: 'Дверь ванной',
      cols: [15, 16],
      rows: [8, 8],
      orientation: 'h',
      isOpen: true,
      locked: false,
      lockType: null,
      roomA: 'bathroom',
      roomB: 'hallway',
    },
    {
      id: 'door_pantry',
      name: 'Дверь кладовки',
      cols: [24, 25],
      rows: [8, 8],
      orientation: 'h',
      isOpen: false,
      locked: true,
      lockType: 'copper',
      roomA: 'pantry',
      roomB: 'hallway',
    },
    {
      id: 'door_living',
      name: 'Дверь гостиной',
      cols: [6, 7],
      rows: [12, 12],
      orientation: 'h',
      isOpen: true,
      locked: false,
      lockType: null,
      roomA: 'hallway',
      roomB: 'living',
    },
    {
      id: 'door_kitchen',
      name: 'Дверь кухни',
      cols: [16, 17],
      rows: [12, 12],
      orientation: 'h',
      isOpen: true,
      locked: false,
      lockType: null,
      roomA: 'hallway',
      roomB: 'kitchen',
    },
    {
      id: 'door_living_kitchen',
      name: 'Проход на кухню',
      cols: [13, 13],
      rows: [15, 16],
      orientation: 'v',
      isOpen: true,
      locked: false,
      lockType: null,
      roomA: 'living',
      roomB: 'kitchen',
      isArch: true,
    },
    {
      id: 'door_veranda',
      name: 'Дверь на веранду',
      cols: [24, 25],
      rows: [12, 12],
      orientation: 'h',
      isOpen: false,
      locked: true,
      lockType: 'power_and_iron',
      roomA: 'hallway',
      roomB: 'veranda',
    },
  ];
}

// Мебель и декорации (часть из них твёрдая для коллизий, часть — только визуал)
export function createFurniture() {
  const T = TILE_SIZE;
  return [
    // === СПАЛЬНЯ ===
    { id: 'bed', kind: 'bed', x: 3.15 * T, y: 3.15 * T, w: 2.2 * T, h: 1.9 * T, solid: true, blockLight: false },
    { id: 'nightstand', kind: 'nightstand', x: 5.55 * T, y: 3.2 * T, w: 0.72 * T, h: 0.65 * T, solid: true, blockLight: false },
    { id: 'bedroom_wardrobe', kind: 'wardrobe', x: 9.8 * T, y: 3.15 * T, w: 0.95 * T, h: 2.0 * T, solid: true, blockLight: true },
    { id: 'bedroom_dresser', kind: 'dresser', x: 3.2 * T, y: 6.85 * T, w: 1.8 * T, h: 0.8 * T, solid: true, blockLight: false },
    { id: 'bedroom_rug', kind: 'rug', x: 5.0 * T, y: 5.3 * T, w: 3.2 * T, h: 2.0 * T, solid: false, color: '#4c3e49' },

    // === ВАННАЯ ===
    { id: 'bathtub', kind: 'bathtub', x: 12.2 * T, y: 3.15 * T, w: 2.2 * T, h: 1.25 * T, solid: true, blockLight: false },
    { id: 'bath_sink', kind: 'sink', x: 17.5 * T, y: 3.15 * T, w: 1.75 * T, h: 0.78 * T, solid: true, blockLight: false },
    { id: 'bath_cabinet', kind: 'cabinet', x: 19.05 * T, y: 5.5 * T, w: 0.75 * T, h: 1.5 * T, solid: true, blockLight: false },
    { id: 'bath_mat', kind: 'rug', x: 12.8 * T, y: 4.55 * T, w: 1.4 * T, h: 0.7 * T, solid: false, color: '#4e6063' },

    // === КЛАДОВКА ===
    { id: 'pantry_rack_l', kind: 'shelf', x: 21.2 * T, y: 3.15 * T, w: 2.2 * T, h: 0.85 * T, solid: true, blockLight: true },
    { id: 'pantry_boxes', kind: 'boxes', x: 27.2 * T, y: 5.6 * T, w: 1.4 * T, h: 1.4 * T, solid: true, blockLight: false },
    { id: 'pantry_locker', kind: 'wardrobe', x: 21.2 * T, y: 5.4 * T, w: 0.9 * T, h: 1.9 * T, solid: true, blockLight: true },

    // === КОРИДОР ===
    { id: 'hall_runner', kind: 'runner', x: 3.8 * T, y: 10.0 * T, w: 23.6 * T, h: 1.0 * T, solid: false, color: '#5c342e' },
    { id: 'hall_console', kind: 'console', x: 10.3 * T, y: 9.1 * T, w: 2.2 * T, h: 0.65 * T, solid: true, blockLight: false },
    { id: 'hall_closet', kind: 'wardrobe', x: 19.0 * T, y: 9.1 * T, w: 1.8 * T, h: 0.75 * T, solid: true, blockLight: false },

    // === ГОСТИНАЯ ===
    { id: 'living_rug', kind: 'rug', x: 5.2 * T, y: 14.9 * T, w: 4.6 * T, h: 2.9 * T, solid: false, color: '#5c302b' },
    { id: 'sofa', kind: 'sofa', x: 5.9 * T, y: 17.5 * T, w: 3.2 * T, h: 1.1 * T, solid: true, blockLight: false },
    { id: 'coffee_table', kind: 'table', x: 6.4 * T, y: 15.65 * T, w: 2.2 * T, h: 1.0 * T, solid: true, blockLight: false },
    { id: 'armchair', kind: 'armchair', x: 3.35 * T, y: 15.6 * T, w: 1.15 * T, h: 1.15 * T, solid: true, blockLight: false },
    { id: 'living_sideboard', kind: 'wardrobe', x: 11.8 * T, y: 17.2 * T, w: 0.95 * T, h: 1.6 * T, solid: true, blockLight: true },
    { id: 'fireplace', kind: 'fireplace', x: 3.15 * T, y: 13.15 * T, w: 1.8 * T, h: 0.95 * T, solid: true, blockLight: false },

    // === КУХНЯ ===
    { id: 'kitchen_counter', kind: 'counter', x: 14.2 * T, y: 17.95 * T, w: 5.2 * T, h: 0.85 * T, solid: true, blockLight: false },
    { id: 'kitchen_stove', kind: 'stove', x: 19.6 * T, y: 17.95 * T, w: 1.2 * T, h: 0.85 * T, solid: true, blockLight: false },
    { id: 'kitchen_table', kind: 'table', x: 15.8 * T, y: 14.6 * T, w: 2.2 * T, h: 1.2 * T, solid: true, blockLight: false },
    { id: 'kitchen_cupboard', kind: 'wardrobe', x: 20.9 * T, y: 13.2 * T, w: 0.95 * T, h: 1.9 * T, solid: true, blockLight: true },

    // === ВЕРАНДА ===
    { id: 'veranda_mat', kind: 'rug', x: 25.0 * T, y: 17.75 * T, w: 2.0 * T, h: 0.85 * T, solid: false, color: '#3b3733' },
    { id: 'veranda_bench', kind: 'console', x: 23.25 * T, y: 15.2 * T, w: 0.8 * T, h: 2.0 * T, solid: true, blockLight: false },
    { id: 'veranda_plant', kind: 'plant', x: 23.3 * T, y: 13.4 * T, w: 0.85 * T, h: 0.85 * T, solid: true, blockLight: false },
  ];
}

// Укрытия
export const HIDING_SPOTS = [
  { id: 'hide_bed',      label: 'Спрятаться под кроватью',   exitLabel: 'Вылезти из-под кровати', x: 4.25 * TILE_SIZE, y: 5.35 * TILE_SIZE, spotX: 4.25 * TILE_SIZE, spotY: 4.15 * TILE_SIZE, room: 'bedroom', radius: 66 },
  { id: 'hide_wardrobe', label: 'Спрятаться в шкафу',        exitLabel: 'Выйти из шкафа',         x: 9.45 * TILE_SIZE, y: 4.15 * TILE_SIZE, spotX: 10.25 * TILE_SIZE, spotY: 4.15 * TILE_SIZE, room: 'bedroom', radius: 58 },
  { id: 'hide_bath',     label: 'Спрятаться за занавеской',  exitLabel: 'Выйти из-за занавески',  x: 13.3 * TILE_SIZE, y: 4.7 * TILE_SIZE, spotX: 13.2 * TILE_SIZE, spotY: 3.75 * TILE_SIZE, room: 'bathroom', radius: 60 },
  { id: 'hide_pantry',   label: 'Спрятаться в шкафчике',     exitLabel: 'Выйти из шкафчика',      x: 22.3 * TILE_SIZE, y: 6.3 * TILE_SIZE, spotX: 21.65 * TILE_SIZE, spotY: 6.3 * TILE_SIZE, room: 'pantry', radius: 62 },
  { id: 'hide_hall',     label: 'Спрятаться в вешалке',      exitLabel: 'Выйти из ниши',          x: 19.9 * TILE_SIZE, y: 10.15 * TILE_SIZE, spotX: 19.9 * TILE_SIZE, spotY: 9.45 * TILE_SIZE, room: 'hallway', radius: 60 },
  { id: 'hide_living',   label: 'Спрятаться за буфетом',     exitLabel: 'Выйти из буфета',        x: 11.4 * TILE_SIZE, y: 17.8 * TILE_SIZE, spotX: 12.25 * TILE_SIZE, spotY: 17.95 * TILE_SIZE, room: 'living', radius: 62 },
  { id: 'hide_kitchen',  label: 'Спрятаться в кладовом шкафу', exitLabel: 'Выйти из шкафа',       x: 20.5 * TILE_SIZE, y: 14.15 * TILE_SIZE, spotX: 21.35 * TILE_SIZE, spotY: 14.15 * TILE_SIZE, room: 'kitchen', radius: 60 },
];

// Интерактивные предметы: улики, ключи, батарейки, щиток, финальные двери веранды
export function createInteractables() {
  const T = TILE_SIZE;
  return [
    // === УЛИКИ (6) ===
    { id: 'clue_jacket_phone', type: 'clue', clueId: 'jacket_phone', label: 'Куртка Лёни и телефон', x: 5.9 * T, y: 4.15 * T, room: 'bedroom', color: '#8f9a66', radius: 64 },
    { id: 'clue_tenant_note', type: 'clue', clueId: 'tenant_note', label: 'Вырванная записка', x: 11.4 * T, y: 9.8 * T, room: 'hallway', color: '#d9c7a3', radius: 60 },
    { id: 'clue_photo_vyborg', type: 'clue', clueId: 'photo_vyborg', label: 'Совместное фото', x: 7.5 * T, y: 15.9 * T, room: 'living', color: '#e5d4b0', radius: 74 },
    { id: 'clue_headphones_song', type: 'clue', clueId: 'headphones_song', label: 'Наушники на столе', x: 16.9 * T, y: 15.1 * T, room: 'kitchen', color: '#9eb8c7', radius: 78 },
    { id: 'clue_fox_keychain', type: 'clue', clueId: 'fox_keychain', label: 'Медный брелок-лиса', x: 18.8 * T, y: 6.25 * T, room: 'bathroom', color: '#cf8746', radius: 66 },
    { id: 'clue_pantry_diary', type: 'clue', clueId: 'pantry_diary', label: 'Запись на щитке', x: 25.4 * T, y: 4.25 * T, room: 'pantry', color: '#d4c3a1', radius: 68 },

    // === КЛЮЧИ (2) ===
    { id: 'key_copper', type: 'key', keyId: 'copper', label: 'Медный ключ (кладовка)', x: 17.0 * T, y: 17.75 * T, room: 'kitchen', color: '#df914d', radius: 72 },
    { id: 'key_iron', type: 'key', keyId: 'iron', label: 'Железный ключ (веранда)', x: 18.35 * T, y: 4.1 * T, room: 'bathroom', color: '#c4cdd6', radius: 68 },

    // === БАТАРЕЙКИ (5) ===
    { id: 'bat_1', type: 'battery', amount: 35, label: 'Батарейка (+35%)', x: 4.1 * T, y: 6.65 * T, room: 'bedroom', color: '#e3c05b', radius: 60 },
    { id: 'bat_2', type: 'battery', amount: 35, label: 'Батарейка (+35%)', x: 26.8 * T, y: 10.6 * T, room: 'hallway', color: '#e3c05b', radius: 60 },
    { id: 'bat_3', type: 'battery', amount: 35, label: 'Батарейка (+35%)', x: 4.2 * T, y: 14.35 * T, room: 'living', color: '#e3c05b', radius: 62 },
    { id: 'bat_4', type: 'battery', amount: 35, label: 'Батарейка (+35%)', x: 20.1 * T, y: 17.45 * T, room: 'kitchen', color: '#e3c05b', radius: 64 },
    { id: 'bat_5', type: 'battery', amount: 45, label: 'Батарейка (+45%)', x: 27.6 * T, y: 4.15 * T, room: 'pantry', color: '#e3c05b', radius: 64 },

    // === ЭЛЕКТРОЩИТОК ===
    { id: 'breaker_box', type: 'breaker', label: 'Электрощиток', x: 26.3 * T, y: 3.35 * T, room: 'pantry', color: '#e6b84c', radius: 74 },

    // === ФИНАЛЬНЫЕ ТОЧКИ НА ВЕРАНДЕ ===
    { id: 'veranda_glass_door', type: 'veranda_main', label: 'Застеклённая дверь (голос снаружи)', x: 26.0 * T, y: 18.65 * T, room: 'veranda', color: '#a8d1e8', radius: 78 },
    { id: 'veranda_niche_door', type: 'veranda_niche', label: 'Боковая ниша (тихий стук)', x: 28.55 * T, y: 14.8 * T, room: 'veranda', color: '#9ab078', radius: 72 },
    { id: 'veranda_escape_window', type: 'veranda_escape', label: 'Калитка на участок (уйти одному)', x: 28.65 * T, y: 17.25 * T, room: 'veranda', color: '#b57b70', radius: 66 },
  ];
}

// Сгенерировать сетку карты
export function buildTileGrid(doors) {
  const grid = Array.from({ length: MAP_ROWS }, () =>
    Array.from({ length: MAP_COLS }, () => TILE.EXTERIOR)
  );

  // Вся коробка дома = стены
  for (let r = 2; r <= 19; r++) {
    for (let c = 2; c <= 29; c++) {
      grid[r][c] = TILE.WALL;
    }
  }

  // Вырезаем комнаты
  for (const room of ROOMS) {
    for (let r = room.y1; r <= room.y2; r++) {
      for (let c = room.x1; c <= room.x2; c++) {
        grid[r][c] = TILE.FLOOR;
      }
    }
  }

  // Проёмы дверей
  for (const d of doors) {
    for (let r = d.rows[0]; r <= d.rows[1]; r++) {
      for (let c = d.cols[0]; c <= d.cols[1]; c++) {
        grid[r][c] = TILE.DOOR_WAY;
      }
    }
  }

  // Окна (блокируют ходьбу, но красиво пропускают молнии и дождь)
  const windows = [
    // Верхняя стена (row 2)
    [5, 2], [6, 2], [7, 2],       // Спальня
    [15, 2], [16, 2],             // Ванная
    [24, 2], [25, 2],             // Кладовка
    // Нижняя стена (row 19)
    [6, 19], [7, 19], [8, 19],    // Гостиная
    [16, 19], [17, 19], [18, 19], // Кухня
    [25, 19], [26, 19],           // Застеклённая дверь веранды
    // Левая стена (col 2)
    [2, 5],                       // Спальня
    [2, 10],                      // Коридор
    [2, 15], [2, 16],             // Гостиная
    // Правая стена (col 29)
    [29, 5],                      // Кладовка
    [29, 17],                     // Калитка / окно побега на веранде
  ];
  for (const [c, r] of windows) {
    grid[r][c] = TILE.WINDOW;
  }

  return grid;
}

export function getRoomAt(x, y) {
  const c = x / TILE_SIZE;
  const r = y / TILE_SIZE;
  for (const room of ROOMS) {
    if (c >= room.x1 && c <= room.x2 + 1 && r >= room.y1 && r <= room.y2 + 1) {
      return room;
    }
  }
  return ROOMS_BY_ID.hallway;
}

export function isDoorBlocking(door) {
  return !door.isOpen;
}

// Собрать твёрдые AABB-прямоугольники (для коллизий)
export function getSolidRects(grid, doors, furniture) {
  const T = TILE_SIZE;
  const rects = [];

  for (let r = 0; r < MAP_ROWS; r++) {
    for (let c = 0; c < MAP_COLS; c++) {
      const t = grid[r][c];
      if (t === TILE.WALL || t === TILE.WINDOW || t === TILE.EXTERIOR) {
        rects.push({ x: c * T, y: r * T, w: T, h: T });
      }
    }
  }

  for (const d of doors) {
    if (isDoorBlocking(d)) {
      const x = d.cols[0] * T;
      const y = d.rows[0] * T;
      const w = (d.cols[1] - d.cols[0] + 1) * T;
      const h = (d.rows[1] - d.rows[0] + 1) * T;
      rects.push({ x, y, w, h });
    }
  }

  for (const f of furniture) {
    if (f.solid) {
      rects.push({ x: f.x, y: f.y, w: f.w, h: f.h });
    }
  }

  return rects;
}

// Плавная коллизия круга со списком AABB-прямоугольников
export function resolveCircleCollisions(entity, rects) {
  const rad = entity.radius;
  // 2 итерации убирают застревание в углах
  for (let iter = 0; iter < 2; iter++) {
    for (let i = 0; i < rects.length; i++) {
      const rect = rects[i];
      const closestX = Math.max(rect.x, Math.min(entity.x, rect.x + rect.w));
      const closestY = Math.max(rect.y, Math.min(entity.y, rect.y + rect.h));
      const dx = entity.x - closestX;
      const dy = entity.y - closestY;
      const distSq = dx * dx + dy * dy;

      if (distSq < rad * rad) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const overlap = rad - dist;
          entity.x += (dx / dist) * overlap;
          entity.y += (dy / dist) * overlap;
        } else {
          // Фоллбек, если центр оказался внутри прямоугольника
          const left = entity.x - rect.x;
          const right = rect.x + rect.w - entity.x;
          const top = entity.y - rect.y;
          const bottom = rect.y + rect.h - entity.y;
          const minSide = Math.min(left, right, top, bottom);
          if (minSide === left) entity.x = rect.x - rad;
          else if (minSide === right) entity.x = rect.x + rect.w + rad;
          else if (minSide === top) entity.y = rect.y - rad;
          else entity.y = rect.y + rect.h + rad;
        }
      }
    }
  }
}

// Отрезки стен для raycasting теней фонарика
export function buildLightOccluderSegments(grid, doors, furniture) {
  const T = TILE_SIZE;
  const segments = [];

  const isOpaque = (c, r) => {
    if (c < 0 || r < 0 || c >= MAP_COLS || r >= MAP_ROWS) return false;
    const t = grid[r][c];
    if (t === TILE.WALL) return true;
    if (t === TILE.DOOR_WAY) {
      for (const d of doors) {
        if (c >= d.cols[0] && c <= d.cols[1] && r >= d.rows[0] && r <= d.rows[1]) {
          return !d.isOpen && !d.isArch;
        }
      }
    }
    return false;
  };

  // Только граничные рёбра между непрозрачной и прозрачной клеткой (быстрее и чище!)
  for (let r = 0; r < MAP_ROWS; r++) {
    for (let c = 0; c < MAP_COLS; c++) {
      if (!isOpaque(c, r)) continue;
      const x = c * T;
      const y = r * T;
      if (!isOpaque(c, r - 1)) segments.push({ ax: x, ay: y, bx: x + T, by: y });
      if (!isOpaque(c, r + 1)) segments.push({ ax: x, ay: y + T, bx: x + T, by: y + T });
      if (!isOpaque(c - 1, r)) segments.push({ ax: x, ay: y, bx: x, by: y + T });
      if (!isOpaque(c + 1, r)) segments.push({ ax: x + T, ay: y, bx: x + T, by: y + T });
    }
  }

  // Высокие шкафы тоже отбрасывают тени
  for (const f of furniture) {
    if (f.blockLight) {
      segments.push({ ax: f.x, ay: f.y, bx: f.x + f.w, by: f.y });
      segments.push({ ax: f.x + f.w, ay: f.y, bx: f.x + f.w, by: f.y + f.h });
      segments.push({ ax: f.x + f.w, ay: f.y + f.h, bx: f.x, by: f.y + f.h });
      segments.push({ ax: f.x, ay: f.y + f.h, bx: f.x, by: f.y });
    }
  }

  return segments;
}

// Проверка прямой видимости между двумя точками
export function hasLineOfSight(ax, ay, bx, by, segments) {
  const dx = bx - ax;
  const dy = by - ay;
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    const sx = s.bx - s.ax;
    const sy = s.by - s.ay;
    const denom = dx * sy - dy * sx;
    if (Math.abs(denom) < 1e-8) continue;
    const qpx = s.ax - ax;
    const qpy = s.ay - ay;
    const t = (qpx * sy - qpy * sx) / denom;
    const u = (qpx * dy - qpy * dx) / denom;
    if (t > 0.02 && t < 0.98 && u >= 0 && u <= 1) {
      return false;
    }
  }
  return true;
}

// Проверка, проходима ли клетка для ИИ (игнорирует закрытые запертые двери)
export function isWalkableForAI(grid, doors, furniture, c, r) {
  if (c < 0 || r < 0 || c >= MAP_COLS || r >= MAP_ROWS) return false;
  const t = grid[r][c];
  if (t === TILE.WALL || t === TILE.WINDOW || t === TILE.EXTERIOR) return false;
  if (t === TILE.DOOR_WAY) {
    for (const d of doors) {
      if (c >= d.cols[0] && c <= d.cols[1] && r >= d.rows[0] && r <= d.rows[1]) {
        if (d.locked) return false;
      }
    }
  }
  // Не считать полностью заблокированной клетку, если её лишь слегка касается край мебели
  const cx = (c + 0.5) * TILE_SIZE;
  const cy = (r + 0.5) * TILE_SIZE;
  for (const f of furniture) {
    if (!f.solid) continue;
    if (cx > f.x + 4 && cx < f.x + f.w - 4 && cy > f.y + 4 && cy < f.y + f.h - 4) {
      return false;
    }
  }
  return true;
}

// Поиск пути BFS по клеткам
export function findPathBFS(grid, doors, furniture, startX, startY, goalX, goalY, opts = {}) {
  const sc = Math.max(0, Math.min(MAP_COLS - 1, Math.floor(startX / TILE_SIZE)));
  const sr = Math.max(0, Math.min(MAP_ROWS - 1, Math.floor(startY / TILE_SIZE)));
  const gc = Math.max(0, Math.min(MAP_COLS - 1, Math.floor(goalX / TILE_SIZE)));
  const gr = Math.max(0, Math.min(MAP_ROWS - 1, Math.floor(goalY / TILE_SIZE)));

  if (sc === gc && sr === gr) return [{ x: goalX, y: goalY }];

  const ignoreLocks = Boolean(opts.ignoreLocks);
  const ignoreFurniture = Boolean(opts.ignoreFurniture);

  const canEnter = (c, r) => {
    if (c < 0 || r < 0 || c >= MAP_COLS || r >= MAP_ROWS) return false;
    const t = grid[r][c];
    if (t === TILE.WALL || t === TILE.WINDOW || t === TILE.EXTERIOR) return false;
    if (t === TILE.DOOR_WAY && !ignoreLocks) {
      for (const d of doors) {
        if (c >= d.cols[0] && c <= d.cols[1] && r >= d.rows[0] && r <= d.rows[1]) {
          if (d.locked) return false;
        }
      }
    }
    if (!ignoreFurniture) {
      const cx = (c + 0.5) * TILE_SIZE;
      const cy = (r + 0.5) * TILE_SIZE;
      for (const f of furniture) {
        if (!f.solid) continue;
        if (cx > f.x + 6 && cx < f.x + f.w - 6 && cy > f.y + 6 && cy < f.y + f.h - 6) {
          return false;
        }
      }
    }
    return true;
  };

  const visited = new Uint8Array(MAP_COLS * MAP_ROWS);
  const parent = new Int32Array(MAP_COLS * MAP_ROWS).fill(-1);
  const queue = [];
  const startIdx = sr * MAP_COLS + sc;
  const goalIdx = gr * MAP_COLS + gc;
  queue.push(startIdx);
  visited[startIdx] = 1;

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  let found = false;
  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    if (curr === goalIdx) {
      found = true;
      break;
    }
    const cr = Math.floor(curr / MAP_COLS);
    const cc = curr - cr * MAP_COLS;
    for (const [dc, dr] of dirs) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc < 0 || nr < 0 || nc >= MAP_COLS || nr >= MAP_ROWS) continue;
      const nIdx = nr * MAP_COLS + nc;
      if (visited[nIdx]) continue;
      if (!canEnter(nc, nr) && nIdx !== goalIdx) continue;
      visited[nIdx] = 1;
      parent[nIdx] = curr;
      queue.push(nIdx);
    }
  }

  if (!found) return [];

  const path = [];
  let node = goalIdx;
  while (node !== -1 && node !== startIdx) {
    const nr = Math.floor(node / MAP_COLS);
    const nc = node - nr * MAP_COLS;
    path.push({ x: (nc + 0.5) * TILE_SIZE, y: (nr + 0.5) * TILE_SIZE });
    node = parent[node];
  }
  path.reverse();
  return path;
}

// Точки патрулирования для мимика по всему дому
export const PATROL_POINTS = [
  { x: 7.5 * TILE_SIZE, y: 10.5 * TILE_SIZE, room: 'hallway' },
  { x: 14.5 * TILE_SIZE, y: 10.5 * TILE_SIZE, room: 'hallway' },
  { x: 22.0 * TILE_SIZE, y: 10.5 * TILE_SIZE, room: 'hallway' },
  { x: 9.2 * TILE_SIZE, y: 15.6 * TILE_SIZE, room: 'living' },
  { x: 5.5 * TILE_SIZE, y: 14.6 * TILE_SIZE, room: 'living' },
  { x: 18.6 * TILE_SIZE, y: 15.8 * TILE_SIZE, room: 'kitchen' },
  { x: 15.5 * TILE_SIZE, y: 16.5 * TILE_SIZE, room: 'kitchen' },
  { x: 15.8 * TILE_SIZE, y: 5.4 * TILE_SIZE, room: 'bathroom' },
  { x: 7.2 * TILE_SIZE, y: 5.8 * TILE_SIZE, room: 'bedroom' },
];
