import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const SIZE = 10;
const LEVELS = 2;
const LEVEL_GAP = 1.35;
const EDITOR_SIZE = 5;
const DEFAULT_FLEET = [
  { name: 'Carrier', size: 5, canBeTall: true },
  { name: 'Battleship', size: 4, canBeTall: true },
  { name: 'Cruiser', size: 3, canBeTall: false },
  { name: 'Submarine', size: 3, canBeTall: false },
  { name: 'Destroyer', size: 2, canBeTall: false },
];
const line = (length) => Array.from({ length }, (_, x) => ({ x, z: 0 }));
function makeDefaultFleet() {
  return DEFAULT_FLEET.map((ship) => ({
    name: ship.name,
    shape: [line(ship.size), ship.canBeTall ? line(ship.size) : []],
    custom: false,
  }));
}
let fleet = makeDefaultFleet();
const state = {
  phase: 'fleet', player: 0, setupPlayer: 0, shipIndex: 0, axisIndex: 0,
  hover: null, pending: null, nextPlayer: null,
  players: [makePlayer(), makePlayer()],
};
function makePlayer() {
  return {
    ships: [],
    shots: Array.from({ length: LEVELS }, () => Array.from({ length: SIZE }, () => Array(SIZE).fill(null))),
  };
}
function cellKey(x, y, z) { return `${x},${y},${z}`; }
function worldY(level) { return (level - (LEVELS - 1) / 2) * LEVEL_GAP; }
function cellIndex(x, y, z) { return y * SIZE * SIZE + z * SIZE + x; }

const editorStyles = document.createElement('style');
editorStyles.textContent = `
.fleet-editor{display:grid;gap:12px;margin:12px 0;text-align:left;max-height:48vh;overflow:auto;padding:2px}
.fleet-row{display:grid;grid-template-columns:minmax(110px,1fr) auto;gap:9px;align-items:start;border:1px solid #d5e4eb;border-radius:12px;padding:10px}
.fleet-name{display:grid;gap:5px;font-size:12px;font-weight:bold;color:#496477}
.fleet-name input{width:100%;padding:9px;border:1px solid #9bb9c8;border-radius:8px;font:inherit}
.fleet-remove{justify-self:end;padding:8px 10px!important;font-size:12px!important}
.layer-shapes{grid-column:1/-1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.layer-editor{border-top:1px solid #e4edf1;padding-top:8px;display:grid;gap:6px;justify-items:center}
.layer-title{font-size:13px;font-weight:bold;color:#31566b}
.shape-grid{display:grid;grid-template-columns:repeat(5,28px);gap:3px}
.shape-cell{width:28px;height:28px;border:1px solid #a9c5d0;border-radius:4px;background:#eef8fa;cursor:pointer;padding:0}
.shape-cell.selected{background:#1689c9;border-color:#0f6596;box-shadow:inset 0 0 0 2px white}
.shape-cell:focus-visible{outline:3px solid #ffd166}
.shape-note{grid-column:1/-1;font-size:11px;color:#607789;text-align:center}
@media(max-width:500px){.layer-shapes{grid-template-columns:1fr}.fleet-row{grid-template-columns:1fr auto}}
`;
document.head.append(editorStyles);

const canvas = document.querySelector('#board');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdff6ff);
scene.fog = new THREE.Fog(0xdff6ff, 20, 42);
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
camera.position.set(13, 14, 17);
const controls = new OrbitControls(camera, canvas);
controls.enablePan = false;
controls.minDistance = 13;
controls.maxDistance = 27;
controls.maxPolarAngle = Math.PI * 0.48;
scene.add(new THREE.HemisphereLight(0xffffff, 0x317a92, 2.1));
const sun = new THREE.DirectionalLight(0xfff2cf, 2.8);
sun.position.set(8, 16, 9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
scene.add(sun);

const board = new THREE.Group();
scene.add(board);
const cells = [];
const cellGeometry = new THREE.BoxGeometry(0.86, 0.12, 0.86);
for (let y = 0; y < LEVELS; y++) {
  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      const mesh = new THREE.Mesh(cellGeometry, new THREE.MeshStandardMaterial({ color: 0x77c7df, roughness: 0.55 }));
      mesh.position.set(x - 4.5, worldY(y), z - 4.5);
      mesh.userData = { x, y, z, hit: false, miss: false };
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      board.add(mesh);
      cells.push(mesh);
    }
  }
  const platform = new THREE.Mesh(
    new THREE.BoxGeometry(10.4, 0.2, 10.4),
    new THREE.MeshStandardMaterial({ color: y === 0 ? 0x356b82 : 0x27566e, roughness: 0.68 }),
  );
  platform.position.set(0, worldY(y) - 0.13, 0);
  platform.receiveShadow = true;
  board.add(platform);
}
function makeLabel(text, color = '#31566b') {
  const labelCanvas = document.createElement('canvas');
  labelCanvas.width = 128;
  labelCanvas.height = 128;
  const context = labelCanvas.getContext('2d');
  context.fillStyle = color;
  context.font = 'bold 48px Arial';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, 64, 64);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(labelCanvas), transparent: true }));
  sprite.scale.set(0.58, 0.58, 0.58);
  return sprite;
}
for (let y = 0; y < LEVELS; y++) {
  for (let i = 0; i < SIZE; i++) {
    const number = makeLabel(String(i + 1));
    number.position.set(i - 4.5, worldY(y) + 0.38, -5.38);
    scene.add(number);
    const letter = makeLabel(String.fromCharCode(65 + i));
    letter.position.set(-5.38, worldY(y) + 0.38, i - 4.5);
    scene.add(letter);
  }
  const levelLabel = makeLabel(`Y${y + 1}`, y === 0 ? '#214e67' : '#173c57');
  levelLabel.scale.set(0.8, 0.6, 1);
  levelLabel.position.set(5.85, worldY(y) + 0.2, -5.35);
  scene.add(levelLabel);
}

let shipMeshes = [];
let markerMeshes = [];
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
function updatePointer(event) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const intersection = raycaster.intersectObjects(cells, false)[0];
  state.hover = intersection ? intersection.object.userData : null;
}
canvas.addEventListener('pointermove', (event) => { updatePointer(event); updatePreview(); });
canvas.addEventListener('pointerleave', () => { state.hover = null; updatePreview(); });
canvas.addEventListener('click', (event) => {
  updatePointer(event);
  if (!state.hover) return;
  if (state.phase === 'setup') placeShip(state.hover.x, state.hover.y, state.hover.z);
  else if (state.phase === 'play') fire(state.hover.x, state.hover.y, state.hover.z);
});
function resetColors() {
  for (const cell of cells) {
    const { hit, miss } = cell.userData;
    cell.material.color.set(hit ? '#ef596f' : miss ? '#cde7f0' : '#77c7df');
  }
}
function rotateShape(shape, direction) {
  let points = shape.map(({ x, z }) => direction === 'Z' ? { x: z, z: -x } : { x, z });
  if (!points.length) return [];
  const minX = Math.min(...points.map((point) => point.x));
  const minZ = Math.min(...points.map((point) => point.z));
  return points.map((point) => ({ x: point.x - minX, z: point.z - minZ }));
}
function shipFootprints(ship, direction) {
  const points = [];
  for (let y = 0; y < LEVELS; y++) {
    for (const point of rotateShape(ship.shape[y] || [], direction)) points.push({ x: point.x, y, z: point.z });
  }
  return points;
}
function candidateCells(x, z, ship, direction) {
  const points = shipFootprints(ship, direction).map((point) => ({ x: x + point.x, y: point.y, z: z + point.z }));
  if (!points.length || points.some((point) => point.x < 0 || point.x >= SIZE || point.z < 0 || point.z >= SIZE)) return null;
  return points;
}
function canPlace(player, x, z, ship, direction) {
  const points = candidateCells(x, z, ship, direction);
  if (!points) return false;
  const occupied = new Set(state.players[player].ships.flatMap((placed) => placed.cells.map((point) => cellKey(point.x, point.y, point.z))));
  return points.every((point) => !occupied.has(cellKey(point.x, point.y, point.z)));
}
function currentDirection() { return state.axisIndex % 2 === 0 ? 'X' : 'Z'; }
function updateAxisButton() {
  const direction = currentDirection();
  document.querySelector('#axisBtn').textContent = `Rotate footprint: ${direction} ${direction === 'X' ? '→' : '↗'}`;
}
function updatePreview() {
  resetColors();
  if (state.phase !== 'setup' || !state.hover || state.shipIndex >= fleet.length) return;
  const ship = fleet[state.shipIndex];
  const points = candidateCells(state.hover.x, state.hover.z, ship, currentDirection());
  if (!points) return;
  const valid = canPlace(state.setupPlayer, state.hover.x, state.hover.z, ship, currentDirection());
  for (const point of points) cells[cellIndex(point.x, point.y, point.z)].material.color.set(valid ? '#ffd166' : '#ef596f');
}
function placeShip(x, y, z) {
  const ship = fleet[state.shipIndex];
  if (!ship) return;
  if (!canPlace(state.setupPlayer, x, z, ship, currentDirection())) {
    toast('That whole ship will not fit there, or it overlaps another ship.');
    return;
  }
  const shipCells = candidateCells(x, z, ship, currentDirection());
  state.players[state.setupPlayer].ships.push({ ...ship, cells: shipCells, hits: 0 });
  drawShips(state.setupPlayer);
  state.shipIndex++;
  renderShipList();
  if (state.shipIndex === fleet.length) {
    document.querySelector('#setupMessage').textContent = 'All ships placed! Press Ready when you are set.';
    document.querySelector('#readyBtn').disabled = false;
  } else {
    document.querySelector('#setupMessage').textContent = `Place ${fleet[state.shipIndex].name}. Yellow previews its Y1 and Y2 squares.`;
  }
  updatePreview();
}
function addShipPart(group, geometry, material, position) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
}
function makeShipModel(ship) {
  const group = new THREE.Group();
  const hull = new THREE.MeshStandardMaterial({ color: 0x354f60, roughness: 0.42, metalness: 0.16 });
  const deck = new THREE.MeshStandardMaterial({ color: 0x8ba3a8, roughness: 0.5 });
  const center = new THREE.Vector3();
  for (const point of ship.cells) center.add(new THREE.Vector3(point.x - 4.5, worldY(point.y), point.z - 4.5));
  center.multiplyScalar(1 / ship.cells.length);
  for (const point of ship.cells) {
    const localX = point.x - 4.5 - center.x;
    const localY = worldY(point.y) - center.y;
    const localZ = point.z - 4.5 - center.z;
    addShipPart(group, new THREE.BoxGeometry(0.78, 0.3, 0.78), hull, [localX, localY, localZ]);
    addShipPart(group, new THREE.BoxGeometry(0.58, 0.08, 0.58), deck, [localX, localY + 0.2, localZ]);
  }
  const cabinPoint = ship.cells[Math.floor(ship.cells.length / 2)];
  addShipPart(group, new THREE.BoxGeometry(0.34, 0.28, 0.34), deck, [cabinPoint.x - 4.5 - center.x, worldY(cabinPoint.y) - center.y + 0.33, cabinPoint.z - 4.5 - center.z]);
  group.position.copy(center);
  return group;
}
function clearShips() {
  for (const mesh of shipMeshes) board.remove(mesh);
  shipMeshes = [];
}
function drawShips(player) {
  clearShips();
  for (const ship of state.players[player].ships) {
    const model = makeShipModel(ship);
    board.add(model);
    shipMeshes.push(model);
  }
}
function clearMarkers() {
  for (const marker of markerMeshes) board.remove(marker);
  markerMeshes = [];
}
function drawShots(player) {
  clearMarkers();
  resetColors();
  const shots = state.players[player].shots;
  for (let y = 0; y < LEVELS; y++) for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const shot = shots[y][z][x];
    if (!shot) continue;
    const cell = cells[cellIndex(x, y, z)];
    cell.userData.hit = shot === 'hit';
    cell.userData.miss = shot === 'miss';
    cell.material.color.set(shot === 'hit' ? '#ef596f' : '#cde7f0');
    const marker = new THREE.Mesh(new THREE.SphereGeometry(shot === 'hit' ? 0.29 : 0.23, 18, 18), new THREE.MeshStandardMaterial({ color: shot === 'hit' ? '#7f1d31' : '#1783b5', emissive: shot === 'hit' ? '#8f2237' : '#06394f' }));
    marker.position.set(x - 4.5, worldY(y) + 0.22, z - 4.5);
    board.add(marker);
    markerMeshes.push(marker);
  }
}
function renderShipList() {
  const list = document.querySelector('#shipList');
  list.replaceChildren();
  fleet.forEach((ship, index) => {
    const count1 = ship.shape[0].length;
    const count2 = ship.shape[1].length;
    const item = document.createElement('div');
    item.className = `ship-chip${index < state.shipIndex ? ' done' : index === state.shipIndex ? ' active' : ''}`;
    item.textContent = `${index < state.shipIndex ? '✓ ' : ''}${ship.name} · Y1:${count1} / Y2:${count2}`;
    list.append(item);
  });
  document.querySelector('#setupProgress').style.setProperty('--progress', `${state.shipIndex / fleet.length * 100}%`);
}
function fire(x, y, z) {
  if (state.phase !== 'play') return;
  const shots = state.players[state.player].shots;
  if (shots[y][z][x]) { toast('You already fired at that cube'); return; }
  state.phase = 'resolving';
  const targetPlayer = 1 - state.player;
  let hit = false;
  let sunkShip = null;
  for (const ship of state.players[targetPlayer].ships) {
    if (ship.cells.some((point) => point.x === x && point.y === y && point.z === z)) {
      hit = true;
      ship.hits++;
      if (ship.hits === ship.cells.length) sunkShip = ship;
      break;
    }
  }
  shots[y][z][x] = hit ? 'hit' : 'miss';
  drawShots(state.player);
  toast(hit ? (sunkShip ? `Hit — ${sunkShip.name} sunk!` : 'Direct hit!') : 'Splash — miss');
  if (state.players[targetPlayer].ships.every((ship) => ship.hits === ship.cells.length)) { window.setTimeout(endGame, 700); return; }
  window.setTimeout(() => showPass(targetPlayer), 900);
}
function showPass(player) {
  state.phase = 'pass'; state.pending = 'turn'; state.nextPlayer = player;
  document.querySelector('#gamePanel').classList.add('hidden');
  document.querySelector('#passPanel').classList.remove('hidden');
  document.querySelector('#passTitle').textContent = `Pass to Captain ${player + 1}`;
  document.querySelector('#passMessage').textContent = `Captain ${state.player + 1}, look away. Captain ${player + 1}, get ready to fire.`;
  clearShips(); drawShots(player);
}
function startBattle() {
  state.phase = 'play'; state.player = 0;
  document.querySelector('#passPanel').classList.add('hidden');
  document.querySelector('#gamePanel').classList.remove('hidden');
  document.querySelector('#turnBanner').textContent = "Captain 1's turn";
  document.querySelector('#gameMessage').textContent = 'Choose a cube on either level to fire at.';
  clearShips(); drawShots(0);
}
function endGame() {
  state.phase = 'end';
  document.querySelector('#gamePanel').classList.add('hidden');
  document.querySelector('#endPanel').classList.remove('hidden');
  document.querySelector('#winnerTitle').textContent = `Captain ${state.player + 1} wins!`;
}
function toast(message) {
  const element = document.querySelector('#toast');
  element.textContent = message;
  element.classList.remove('hidden');
  window.clearTimeout(toast.timer);
  toast.timer = window.setTimeout(() => element.classList.add('hidden'), 2200);
}
function isConnectedLayer(shape) {
  if (!shape.length) return true;
  const keys = new Set(shape.map(({ x, z }) => `${x},${z}`));
  const visited = new Set();
  const queue = [shape[0]];
  while (queue.length) {
    const point = queue.pop();
    const k = `${point.x},${point.z}`;
    if (visited.has(k)) continue;
    visited.add(k);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = `${point.x + dx},${point.z + dz}`;
      if (keys.has(next) && !visited.has(next)) queue.push({ x: point.x + dx, z: point.z + dz });
    }
  }
  return visited.size === keys.size;
}
function isConnected3D(shape) {
  const points = shape.flatMap((layer, y) => layer.map((point) => ({ ...point, y })));
  if (!points.length) return false;
  const keys = new Set(points.map((point) => cellKey(point.x, point.y, point.z)));
  const visited = new Set();
  const queue = [points[0]];
  while (queue.length) {
    const point = queue.pop();
    const k = cellKey(point.x, point.y, point.z);
    if (visited.has(k)) continue;
    visited.add(k);
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const next = cellKey(point.x + dx, point.y + dy, point.z + dz);
      if (keys.has(next) && !visited.has(next)) queue.push({ x: point.x + dx, y: point.y + dy, z: point.z + dz });
    }
  }
  return visited.size === keys.size;
}
function normalizeShape(shape) {
  if (!shape.length) return [];
  const minX = Math.min(...shape.map((point) => point.x));
  const minZ = Math.min(...shape.map((point) => point.z));
  return shape.map((point) => ({ x: point.x - minX, z: point.z - minZ }));
}
function renderEditor() {
  const editor = document.querySelector('#fleetEditor');
  editor.replaceChildren();
  fleet.forEach((ship, index) => {
    const row = document.createElement('div'); row.className = 'fleet-row';
    const nameLabel = document.createElement('label'); nameLabel.className = 'fleet-name'; nameLabel.textContent = 'Ship name';
    const nameInput = document.createElement('input'); nameInput.value = ship.name; nameInput.maxLength = 20; nameInput.setAttribute('aria-label', `Ship ${index + 1} name`); nameInput.addEventListener('input', () => { ship.name = nameInput.value; }); nameLabel.append(nameInput);
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'secondary fleet-remove'; remove.textContent = 'Remove ship'; remove.addEventListener('click', () => { fleet.splice(index, 1); renderEditor(); });
    const layers = document.createElement('div'); layers.className = 'layer-shapes';
    for (let y = 0; y < LEVELS; y++) {
      const layer = document.createElement('section'); layer.className = 'layer-editor';
      const heading = document.createElement('div'); heading.className = 'layer-title'; heading.textContent = `Y${y + 1} footprint · ${ship.shape[y].length} squares`;
      const grid = document.createElement('div'); grid.className = 'shape-grid';
      const selected = new Set(ship.shape[y].map((point) => `${point.x},${point.z}`));
      for (let z = 0; z < EDITOR_SIZE; z++) for (let x = 0; x < EDITOR_SIZE; x++) {
        const k = `${x},${z}`;
        const tile = document.createElement('button'); tile.type = 'button';
        tile.className = `shape-cell${selected.has(k) ? ' selected' : ''}`;
        tile.setAttribute('aria-pressed', String(selected.has(k)));
        tile.setAttribute('aria-label', `Y${y + 1} square ${x + 1}, ${z + 1}`);
        tile.addEventListener('click', () => {
          const next = selected.has(k) ? ship.shape[y].filter((point) => `${point.x},${point.z}` !== k) : [...ship.shape[y], { x, z }];
          if (next.length && !isConnectedLayer(next)) { toast('Squares on each level must touch edge-to-edge.'); return; }
          ship.shape[y] = normalizeShape(next);
          ship.custom = true;
          renderEditor();
        });
        grid.append(tile);
      }
      layer.append(heading, grid); layers.append(layer);
    }
    const note = document.createElement('small'); note.className = 'shape-note';
    note.textContent = 'Draw Y1 and Y2 separately. Each level may have a different footprint or be empty. The complete ship must connect between levels.';
    row.append(nameLabel, remove, layers, note); editor.append(row);
  });
}
function beginSetup(nextFleet) {
  fleet = nextFleet.map((ship) => ({ ...ship, shape: ship.shape.map((layer) => layer.map((point) => ({ ...point }))) }));
  state.phase = 'setup'; state.setupPlayer = 0; state.shipIndex = 0; state.axisIndex = 0;
  state.players = [makePlayer(), makePlayer()];
  document.querySelector('#fleetPanel').classList.add('hidden');
  document.querySelector('#setupPanel').classList.remove('hidden');
  document.querySelector('#setupTitle').textContent = 'Captain 1, place your ships';
  document.querySelector('#setupMessage').textContent = 'Choose a starting cube. Yellow previews every occupied square on Y1 and Y2.';
  document.querySelector('#readyBtn').disabled = true;
  renderShipList(); updateAxisButton();
}
function validateFleet() {
  if (!fleet.length) { toast('Add at least one ship.'); return false; }
  if (fleet.some((ship) => !ship.name.trim() || !isConnected3D(ship.shape))) { toast('Give each ship a name and a connected Y1/Y2 shape.'); return false; }
  return true;
}
document.querySelector('#addShipBtn').addEventListener('click', () => {
  if (fleet.length >= 10) { toast('A fleet can have at most 10 ships.'); return; }
  fleet.push({ name: `Ship ${fleet.length + 1}`, shape: [line(3), []], custom: true }); renderEditor();
});
document.querySelector('#defaultFleetBtn').addEventListener('click', () => { fleet = makeDefaultFleet(); renderEditor(); });
document.querySelector('#startSetupBtn').addEventListener('click', () => { fleet = fleet.map((ship) => ({ ...ship, name: ship.name.trim() })); if (validateFleet()) beginSetup(fleet); });
document.querySelector('#playDefaultBtn').addEventListener('click', () => beginSetup(makeDefaultFleet()));
document.querySelector('#axisBtn').addEventListener('click', () => { state.axisIndex = (state.axisIndex + 1) % 2; updateAxisButton(); updatePreview(); });
document.querySelector('#readyBtn').addEventListener('click', () => {
  if (state.shipIndex !== fleet.length) return;
  state.phase = 'pass'; document.querySelector('#setupPanel').classList.add('hidden'); document.querySelector('#passPanel').classList.remove('hidden'); clearShips();
  if (state.setupPlayer === 0) { state.pending = 'setup2'; document.querySelector('#passTitle').textContent = 'Pass to Captain 2'; document.querySelector('#passMessage').textContent = 'Captain 1, keep your ships secret. Captain 2, get ready to place yours.'; }
  else { state.pending = 'battle'; document.querySelector('#passTitle').textContent = 'Pass to Captain 1'; document.querySelector('#passMessage').textContent = 'Captain 2, keep your ships secret. Captain 1 will take the first turn.'; }
});
document.querySelector('#passBtn').addEventListener('click', () => {
  document.querySelector('#passPanel').classList.add('hidden');
  if (state.pending === 'setup2') {
    state.setupPlayer = 1; state.shipIndex = 0; state.axisIndex = 0; state.phase = 'setup';
    document.querySelector('#setupPanel').classList.remove('hidden'); document.querySelector('#setupTitle').textContent = 'Captain 2, place your ships';
    document.querySelector('#setupMessage').textContent = 'Choose a starting cube. Yellow previews both footprints.';
    document.querySelector('#readyBtn').disabled = true; renderShipList(); updateAxisButton(); resetColors(); return;
  }
  if (state.pending === 'battle') { startBattle(); return; }
  if (state.pending === 'turn') {
    state.player = state.nextPlayer; state.phase = 'play'; document.querySelector('#gamePanel').classList.remove('hidden');
    document.querySelector('#turnBanner').textContent = `Captain ${state.player + 1}'s turn`; drawShots(state.player);
  }
});
document.querySelector('#restartBtn').addEventListener('click', () => window.location.reload());
document.querySelector('#helpBtn').addEventListener('click', () => document.querySelector('#helpDialog').showModal());
function parseCoordinate(value) {
  const match = value.trim().match(/^Y([12])\s*([A-J])\s*(10|[1-9])$/i);
  return match ? { y: Number(match[1]) - 1, z: match[2].toUpperCase().charCodeAt(0) - 65, x: Number(match[3]) - 1 } : null;
}
function addCoordinateForm(panel, inputId, labelText, buttonText, action) {
  const form = document.createElement('form'); form.className = 'coordinate-form'; form.style.cssText = 'display:grid;gap:6px;margin:10px 0;text-align:left';
  const label = document.createElement('label'); label.htmlFor = inputId; label.textContent = labelText;
  const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px';
  const input = document.createElement('input'); input.id = inputId; input.type = 'text'; input.placeholder = 'Y1 A3'; input.autocomplete = 'off'; input.style.cssText = 'min-width:100px;flex:1;padding:10px;border:1px solid #9bb9c8;border-radius:8px;font:inherit';
  const button = document.createElement('button'); button.type = 'submit'; button.className = 'secondary'; button.textContent = buttonText; row.append(input, button); form.append(label, row);
  form.addEventListener('submit', (event) => { event.preventDefault(); const point = parseCoordinate(input.value); if (!point) { toast('Enter a coordinate like Y1 A3.'); return; } action(point); input.select(); });
  panel.insertBefore(form, panel.children[1] || null);
}
addCoordinateForm(document.querySelector('#setupPanel'), 'setupCoordinate', 'Or enter a starting coordinate', 'Place ship', ({ x, y, z }) => { state.hover = cells[cellIndex(x, y, z)].userData; updatePreview(); placeShip(x, y, z); });
addCoordinateForm(document.querySelector('#gamePanel'), 'fireCoordinate', 'Or enter a coordinate to fire at', 'Fire', ({ x, y, z }) => fire(x, y, z));
function startBattle() {
  state.phase = 'play'; state.player = 0; document.querySelector('#passPanel').classList.add('hidden'); document.querySelector('#gamePanel').classList.remove('hidden');
  document.querySelector('#turnBanner').textContent = "Captain 1's turn"; document.querySelector('#gameMessage').textContent = 'Choose a cube on either level to fire at.'; clearShips(); drawShots(0);
}
function resize() { const rect = document.querySelector('#boardWrap').getBoundingClientRect(); if (!rect.width || !rect.height) return; renderer.setSize(rect.width, rect.height, false); camera.aspect = rect.width / rect.height; camera.updateProjectionMatrix(); }
window.addEventListener('resize', resize); resize(); renderEditor(); renderShipList(); updateAxisButton();
function animate() { window.requestAnimationFrame(animate); controls.update(); renderer.render(scene, camera); }
animate();
