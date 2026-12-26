// Автопроверка проходимости, коллизий, связности комнат, улик, диалога и концовок
import { createInitialState, MAP_COLS, MAP_ROWS, TILE_SIZE } from '../src/state.js';
import {
  createDoors,
  createFurniture,
  createInteractables,
  buildTileGrid,
  getSolidRects,
  resolveCircleCollisions,
  HIDING_SPOTS,
  TILE,
} from '../src/map.js';
import { CLUE_LIST, VERIFICATION_QUESTIONS, ENDINGS } from '../src/story.js';

function isPositionFree(x, y, radius, rects) {
  for (const r of rects) {
    const cx = Math.max(r.x, Math.min(x, r.x + r.w));
    const cy = Math.max(r.y, Math.min(y, r.y + r.h));
    const dx = x - cx;
    const dy = y - cy;
    if (dx * dx + dy * dy < (radius - 0.5) * (radius - 0.5)) {
      return false;
    }
  }
  return true;
}

// Flood-fill на мелкой сетке (12px шаг) — проверяем реальную проходимость Глеба радиусом 13px
function computeReachablePositions(startX, startY, radius, rects) {
  const step = 12;
  const cols = Math.ceil((MAP_COLS * TILE_SIZE) / step);
  const rows = Math.ceil((MAP_ROWS * TILE_SIZE) / step);
  const visited = new Uint8Array(cols * rows);

  const sc = Math.round(startX / step);
  const sr = Math.round(startY / step);
  const queue = [[sc, sr]];
  visited[sr * cols + sc] = 1;

  const reachable = [];
  let head = 0;
  while (head < queue.length) {
    const [c, r] = queue[head++];
    const x = c * step;
    const y = r * step;
    reachable.push([x, y]);

    for (const [dc, dr] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const idx = nr * cols + nc;
      if (visited[idx]) continue;
      if (!isPositionFree(nc * step, nr * step, radius, rects)) continue;
      visited[idx] = 1;
      queue.push([nc, nr]);
    }
  }
  return reachable;
}

function canReachPoint(reachable, tx, ty, interactRadius) {
  let minD = Infinity;
  for (const [x, y] of reachable) {
    const d = Math.hypot(x - tx, y - ty);
    if (d < minD) minD = d;
  }
  return { ok: minD <= interactRadius, minDist: minD };
}

function assert(cond, msg) {
  if (!cond) {
    console.error('❌ FAIL:', msg);
    process.exitCode = 1;
  } else {
    console.log('✅ OK:', msg);
  }
}

const state = createInitialState();
const doors = createDoors();
const furniture = createFurniture();
const interactables = createInteractables();
const grid = buildTileGrid(doors);

// 1. Проверка спавна Глеба и мимика
const initialRects = getSolidRects(grid, doors, furniture);
assert(
  isPositionFree(state.player.x, state.player.y, state.player.radius, initialRects),
  `Глеб спавнится на свободном месте (${state.player.x}, ${state.player.y})`
);
assert(
  isPositionFree(state.mimic.x, state.mimic.y, state.mimic.radius, initialRects),
  `Мимик спавнится на свободном месте (${state.mimic.x}, ${state.mimic.y})`
);

// 2. Этап 1: начальный доступ (без ключей)
let reachable = computeReachablePositions(state.player.x, state.player.y, state.player.radius, initialRects);
console.log(`Этап 1: достижимо ${reachable.length} точек движения`);

const stage1Items = ['clue_jacket_phone', 'clue_tenant_note', 'clue_photo_vyborg', 'clue_headphones_song', 'clue_fox_keychain', 'key_copper', 'key_iron', 'bat_1', 'bat_2', 'bat_3', 'bat_4'];
for (const id of stage1Items) {
  const it = interactables.find((x) => x.id === id);
  const res = canReachPoint(reachable, it.x, it.y, it.radius);
  assert(res.ok, `Этап 1: «${it.label}» достижим (мин. дист. ${res.minDist.toFixed(1)} <= ${it.radius})`);
}

// 3. Проверка двери кладовки и открытие медным ключом -> Этап 2
const pantryDoor = doors.find((d) => d.id === 'door_pantry');
const pantryDoorPos = [((pantryDoor.cols[0] + pantryDoor.cols[1] + 1) / 2) * TILE_SIZE, ((pantryDoor.rows[0] + pantryDoor.rows[1] + 1) / 2) * TILE_SIZE];
assert(canReachPoint(reachable, pantryDoorPos[0], pantryDoorPos[1], 72).ok, 'Дверь кладовки достижима из коридора');

pantryDoor.locked = false;
pantryDoor.isOpen = true;
const stage2Rects = getSolidRects(grid, doors, furniture);
reachable = computeReachablePositions(state.player.x, state.player.y, state.player.radius, stage2Rects);

for (const id of ['breaker_box', 'clue_pantry_diary', 'bat_5']) {
  const it = interactables.find((x) => x.id === id);
  const res = canReachPoint(reachable, it.x, it.y, it.radius);
  assert(res.ok, `Этап 2 (кладовка): «${it.label}» достижим (мин. дист. ${res.minDist.toFixed(1)} <= ${it.radius})`);
}

// 4. Открытие веранды (после щитка и железного ключа) -> Этап 3
const verandaDoor = doors.find((d) => d.id === 'door_veranda');
const verandaDoorPos = [((verandaDoor.cols[0] + verandaDoor.cols[1] + 1) / 2) * TILE_SIZE, ((verandaDoor.rows[0] + verandaDoor.rows[1] + 1) / 2) * TILE_SIZE];
assert(canReachPoint(reachable, verandaDoorPos[0], verandaDoorPos[1], 72).ok, 'Дверь веранды достижима из коридора');

verandaDoor.locked = false;
verandaDoor.isOpen = true;
const stage3Rects = getSolidRects(grid, doors, furniture);
reachable = computeReachablePositions(state.player.x, state.player.y, state.player.radius, stage3Rects);

for (const id of ['veranda_glass_door', 'veranda_niche_door', 'veranda_escape_window']) {
  const it = interactables.find((x) => x.id === id);
  const res = canReachPoint(reachable, it.x, it.y, it.radius);
  assert(res.ok, `Этап 3 (веранда): «${it.label}» достижим (мин. дист. ${res.minDist.toFixed(1)} <= ${it.radius})`);
}

// 5. Проверка всех 7 укрытий
for (const h of HIDING_SPOTS) {
  const res = canReachPoint(reachable, h.x, h.y, h.radius);
  assert(res.ok, `Укрытие «${h.label}» достижимо (мин. дист. ${res.minDist.toFixed(1)} <= ${h.radius})`);
}

// 6. Проверка полноты улик, вопросов и концовок
const mapClueIds = interactables.filter((i) => i.type === 'clue').map((i) => i.clueId);
for (const c of CLUE_LIST) {
  assert(mapClueIds.includes(c.id), `Улика «${c.id}» размещена на карте`);
}
for (const q of VERIFICATION_QUESTIONS) {
  assert(CLUE_LIST.some((c) => c.id === q.clueId), `Вопрос «${q.id}» связан с существующей уликой «${q.clueId}»`);
}
for (const endId of ['good', 'bad_door', 'alone', 'bad_caught']) {
  assert(Boolean(ENDINGS[endId]?.title && ENDINGS[endId]?.paragraphs?.length >= 2), `Концовка «${endId}» заполнена`);
}

// 7. Проверка, что окна не перекрывают дверные проёмы
let badWindow = false;
for (const d of doors) {
  for (let r = d.rows[0]; r <= d.rows[1]; r++) {
    for (let c = d.cols[0]; c <= d.cols[1]; c++) {
      if (grid[r][c] === TILE.WINDOW) badWindow = true;
    }
  }
}
assert(!badWindow, 'Окна не перекрывают дверные проёмы');

// 8. Проверка плавности коллизий (персонаж не выталкивается в NaN или за мир)
const testEntity = { x: state.player.x, y: state.player.y, radius: state.player.radius };
for (let i = 0; i < 100; i++) {
  testEntity.x -= 8;
  testEntity.y -= 6;
  resolveCircleCollisions(testEntity, stage3Rects);
}
assert(Number.isFinite(testEntity.x) && Number.isFinite(testEntity.y) && testEntity.x > 0 && testEntity.y > 0, 'Коллизии корректно удерживают игрока в углу');

if (process.exitCode) {
  console.error('\n❌ Проверка выявила проблемы!');
} else {
  console.log('\n🎉 Все проверки проходимости, улик, диалогов и концовок успешно пройдены!');
}
