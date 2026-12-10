import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const SIZE = 10;
const LEVELS = 2;
const LEVEL_GAP = 1.35 * 4;
const SHIPS = [
  { name: 'Carrier', size: 5, twoLevels: true },
  { name: 'Battleship', size: 4, twoLevels: true },
  { name: 'Cruiser', size: 3 },
  { name: 'Submarine', size: 3 },
  { name: 'Destroyer', size: 2 },
];

const state = {
  phase: 'setup', setupPlayer: 0, player: 0, shipIndex: 0,
  axisIndex: 0, players: [makePlayer(), makePlayer()],
  pendingAction: null, pendingPlayer: null,
};

function makePlayer() {
  return {
    ships: [],
    shots: Array.from({ length: LEVELS }, () =>
      Array.from({ length: SIZE }, () => Array(SIZE).fill(null))
    ),
  };
}

function worldY(level) { return (level - (LEVELS - 1) / 2) * LEVEL_GAP; }
function cellKey(x, y, z) { return `${x},${y},${z}`; }
function cellIndex(x, y, z) { return y * SIZE * SIZE + z * SIZE + x; }

const canvas = document.querySelector('#board');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdff6ff);
scene.fog = new THREE.Fog(0xdff6ff, 35, 70);
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
camera.position.set(17, 22, 22);
const controls = new OrbitControls(camera, canvas);
controls.enablePan = false;
controls.minDistance = 18;
controls.maxDistance = 42;
controls.maxPolarAngle = Math.PI * 0.48;
scene.add(new THREE.HemisphereLight(0xffffff, 0x317a92, 2.1));
const sun = new THREE.DirectionalLight(0xfff2cf, 2.8);
sun.position.set(8, 20, 9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
scene.add(sun);

const boardGroup = new THREE.Group();
scene.add(boardGroup);
const cells = [];
const cellGeometry = new THREE.BoxGeometry(0.86, 0.12, 0.86);

for (let y = 0; y < LEVELS; y++) {
  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      const mesh = new THREE.Mesh(
        cellGeometry,
        new THREE.MeshStandardMaterial({ color: 0x77c7df, roughness: 0.55 }),
      );
      mesh.position.set(x - 4.5, worldY(y), z - 4.5);
      mesh.userData = { x, y, z, hit: false, miss: false };
      mesh.receiveShadow = true;
      boardGroup.add(mesh);
      cells.push(mesh);
    }
  }
  const platform = new THREE.Mesh(
    new THREE.BoxGeometry(10.4, 0.2, 10.4),
    new THREE.MeshStandardMaterial({
      color: y === 0 ? 0x356b82 : 0x27566e,
      roughness: 0.68,
    }),
  );
  platform.position.set(0, worldY(y) - 0.13, 0);
  platform.receiveShadow = true;
  boardGroup.add(platform);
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
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(labelCanvas), transparent: true,
  }));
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

function resetPreview() {
  for (const cell of cells) {
    const { hit, miss } = cell.userData;
    cell.material.color.set(hit ? '#ef596f' : miss ? '#cde7f0' : '#77c7df');
  }
}

function candidateCells(x, y, z, size, axis, twoLevels = false) {
  if (twoLevels && axis === 'Y') return null;
  const result = [];
  for (let step = 0; step < size; step++) {
    const point = {
      x: x + (axis === 'X' ? step : 0),
      y,
      z: z + (axis === 'Z' ? step : 0),
    };
    if (point.x >= SIZE || point.z >= SIZE || point.y < 0 || point.y >= LEVELS) return null;
    if (twoLevels) {
      for (let level = 0; level < LEVELS; level++) {
        result.push({ x: point.x, y: level, z: point.z });
      }
    } else {
      const placed = { ...point, y: axis === 'Y' ? y + step : y };
      if (placed.y >= LEVELS) return null;
      result.push(placed);
    }
  }
  return result;
}

function canPlace(player, x, y, z, ship, axis) {
  const points = candidateCells(x, y, z, ship.size, axis, ship.twoLevels);
  if (!points) return false;
  const occupied = new Set(state.players[player].ships.flatMap((s) =>
    s.cells.map((p) => cellKey(p.x, p.y, p.z))
  ));
  return points.every((p) => !occupied.has(cellKey(p.x, p.y, p.z)));
}

function previewCoordinate(point) {
  resetPreview();
  if (state.phase !== 'setup' || state.shipIndex >= SHIPS.length) return;
  const ship = SHIPS[state.shipIndex];
  const axis = AXES[state.axisIndex];
  const points = candidateCells(point.x, point.y, point.z, ship.size, axis, ship.twoLevels);
  if (!points) return;
  const valid = canPlace(state.setupPlayer, point.x, point.y, point.z, ship, axis);
  for (const p of points) {
    cells[cellIndex(p.x, p.y, p.z)].material.color.set(valid ? '#ffd166' : '#ef596f');
  }
}

function clearShipMeshes() {
  for (const mesh of shipMeshes) boardGroup.remove(mesh);
  shipMeshes = [];
}

function addPart(group, geometry, material, position) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function makeShipModel(ship) {
  const group = new THREE.Group();
  const center = new THREE.Vector3();
  for (const p of ship.cells) {
    center.add(new THREE.Vector3(p.x - 4.5, worldY(p.y), p.z - 4.5));
  }
  center.multiplyScalar(1 / ship.cells.length);

  const hull = new THREE.MeshStandardMaterial({ color: 0x354f60, roughness: 0.42, metalness: 0.16 });
  const deck = new THREE.MeshStandardMaterial({ color: ship.name === 'Carrier' ? 0xa6b2b1 : 0x718990, roughness: 0.5 });
  const cabin = new THREE.MeshStandardMaterial({ color: 0xe7e2ca, roughness: 0.52 });

  if (ship.twoLevels) {
    const alongX = ship.axis === 'X';
    const length = ship.size * 0.78;
    const hullSize = alongX ? [length, LEVEL_GAP + 0.5, 0.68] : [0.68, LEVEL_GAP + 0.5, length];
    addPart(group, new THREE.BoxGeometry(...hullSize), hull, [0, 0, 0]);
    for (const level of [-LEVEL_GAP / 2, LEVEL_GAP / 2]) {
      const deckSize = alongX ? [length - 0.12, 0.12, 0.62] : [0.62, 0.12, length - 0.12];
      addPart(group, new THREE.BoxGeometry(...deckSize), deck, [0, level, 0]);
    }
  } else {
    for (const p of ship.cells) {
      addPart(
        group,
        new THREE.BoxGeometry(0.78, 0.55, 0.78),
        hull,
        [p.x - 4.5 - center.x, worldY(p.y) - center.y, p.z - 4.5 - center.z],
      );
    }
    if (ship.cells.length) {
      const p = ship.cells[Math.floor(ship.cells.length / 2)];
      addPart(group, new THREE.BoxGeometry(0.34, 0.28, 0.34), cabin,
        [p.x - 4.5 - center.x, worldY(p.y) - center.y + 0.42, p.z - 4.5 - center.z]);
    }
  }
  group.position.copy(center);
  return group;
}

function drawShips(player) {
  clearShipMeshes();
  for (const ship of state.players[player].ships) {
    const model = makeShipModel(ship);
    boardGroup.add(model);
    shipMeshes.push(model);
  }
}

function clearMarkers() {
  for (const mesh of markerMeshes) boardGroup.remove(mesh);
  markerMeshes = [];
}

function drawShots(player) {
  clearMarkers();
  resetPreview();
  const shots = state.players[player].shots;
  for (let y = 0; y < LEVELS; y++) {
    for (let z = 0; z < SIZE; z++) {
      for (let x = 0; x < SIZE; x++) {
        const shot = shots[y][z][x];
        if (!shot) continue;
        const cell = cells[cellIndex(x, y, z)];
        cell.userData.hit = shot === 'hit';
        cell.userData.miss = shot === 'miss';
        cell.material.color.set(shot === 'hit' ? '#ef596f' : '#cde7f0');
        const marker = new THREE.Mesh(
          new THREE.SphereGeometry(shot === 'hit' ? 0.29 : 0.23, 18, 18),
          new THREE.MeshStandardMaterial({ color: shot === 'hit' ? '#7f1d31' : '#1783b5' }),
        );
        marker.position.set(x - 4.5, worldY(y) + 0.22, z - 4.5);
        boardGroup.add(marker);
        markerMeshes.push(marker);
      }
    }
  }
}

function renderShipList() {
  const list = document.querySelector('#shipList');
  list.replaceChildren();
  SHIPS.forEach((ship, index) => {
    const item = document.createElement('div');
    item.className = `ship-chip${index < state.shipIndex ? ' done' : index === state.shipIndex ? ' active' : ''}`;
    item.textContent = `${index < state.shipIndex ? '✓ ' : ''}${ship.name} · ${ship.size}${ship.twoLevels ? ' · 2 levels' : ''}`;
    list.appendChild(item);
  });
  document.querySelector('#setupProgress').style.setProperty('--progress', `${(state.shipIndex / SHIPS.length) * 100}%`);
}

function toast(message) {
  const element = document.querySelector('#toast');
  element.textContent = message;
  element.classList.remove('hidden');
  window.clearTimeout(toast.timer);
  toast.timer = window.setTimeout(() => element.classList.add('hidden'), 2200);
}

function placeShip(point) {
  const ship = SHIPS[state.shipIndex];
  if (!ship) return;
  const axis = AXES[state.axisIndex];
  if (!canPlace(state.setupPlayer, point.x, point.y, point.z, ship, axis)) {
    toast('That ship will not fit there or overlaps another ship');
    return;
  }
  const shipCells = candidateCells(point.x, point.y, point.z, ship.size, axis, ship.twoLevels);
  state.players[state.setupPlayer].ships.push({ ...ship, axis, cells: shipCells, hits: 0 });
  drawShips(state.setupPlayer);
  state.shipIndex++;
  renderShipList();
  if (state.shipIndex === SHIPS.length) {
    document.querySelector('#setupMessage').textContent = 'All ships placed! Press Ready when you are set.';
    document.querySelector('#readyBtn').disabled = false;
  } else {
    const next = SHIPS[state.shipIndex];
    document.querySelector('#setupMessage').textContent = `Place ${next.name} (${next.size} cubes${next.twoLevels ? ', 2 levels' : ''}). Enter a coordinate.`;
  }
  previewCoordinate(point);
}

function fire(x, y, z) {
  if (state.phase !== 'game') return;
  const shots = state.players[state.player].shots;
  if (shots[y][z][x]) { toast('You already fired at that cube'); return; }
  state.phase = 'resolving';
  const targetPlayer = 1 - state.player;
  let hit = false;
  let sunkShip = null;
  for (const ship of state.players[targetPlayer].ships) {
    if (ship.cells.some((p) => p.x === x && p.y === y && p.z === z)) {
      hit = true;
      ship.hits++;
      if (ship.hits === ship.cells.length) sunkShip = ship;
      break;
    }
  }
  shots[y][z][x] = hit ? 'hit' : 'miss';
  drawShots(state.player);
  toast(hit ? (sunkShip ? `Hit — ${sunkShip.name} sunk!` : 'Direct hit!') : 'Splash — miss');
  if (state.players[targetPlayer].ships.every((ship) => ship.hits === ship.cells.length)) {
    window.setTimeout(endGame, 700);
  } else {
    window.setTimeout(() => showPass(targetPlayer), 900);
  }
}

function parseCoordinate(value) {
  const match = value.trim().match(/^Y([12])\s*([A-J])\s*(10|[1-9])$/i);
  if (!match) return null;
  return {
    y: Number(match[1]) - 1,
    z: match[2].toUpperCase().charCodeAt(0) - 65,
    x: Number(match[3]) - 1,
  };
}

function addCoordinateForm(panel, inputId, labelText, buttonText, action) {
  const form = document.createElement('form');
  form.style.cssText = 'display:grid;gap:6px;margin:10px 0;text-align:left';
  const label = document.createElement('label');
  label.htmlFor = inputId;
  label.textContent = labelText;
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
  const input = document.createElement('input');
  input.id = inputId;
  input.type = 'text';
  input.placeholder = 'Y1 A3';
  input.autocomplete = 'off';
  input.style.cssText = 'min-width:110px;flex:1;padding:10px;border:1px solid #9bb9c8;border-radius:8px;font:inherit';
  const button = document.createElement('button');
  button.type = 'submit';
  button.className = 'secondary';
  button.textContent = buttonText;
  row.append(input, button);
  const help = document.createElement('small');
  help.textContent = 'Level Y1–Y2 · Row A–J · Column 1–10';
  form.append(label, row, help);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const point = parseCoordinate(input.value);
    if (!point) { toast('Enter a coordinate like Y1 A3'); input.focus(); return; }
    action(point);
    input.select();
  });
  panel.insertBefore(form, panel.children[1] || null);
}

addCoordinateForm(document.querySelector('#setupPanel'), 'setupCoordinate', 'Enter a starting coordinate', 'Place ship', (point) => {
  previewCoordinate(point);
  placeShip(point);
});
addCoordinateForm(document.querySelector('#gamePanel'), 'fireCoordinate', 'Enter a coordinate to fire at', 'Fire', (point) => {
  fire(point.x, point.y, point.z);
});

// Coordinate entry only: prevent board clicks from placing or firing.
canvas.addEventListener('click', (event) => {
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);

const AXES = ['X', 'Y', 'Z'];
function updateAxisButton() {
  document.querySelector('#axisBtn').textContent = `Length direction: ${AXES[state.axisIndex]} ${state.axisIndex === 0 ? '→' : state.axisIndex === 1 ? '↕' : '↗'}`;
}
document.querySelector('#axisBtn').addEventListener('click', () => {
  state.axisIndex = (state.axisIndex + 1) % AXES.length;
  updateAxisButton();
  resetPreview();
});

function showPass(player) {
  state.phase = 'pass';
  state.pendingPlayer = player;
  state.pendingAction = 'turn';
  document.querySelector('#gamePanel').classList.add('hidden');
  document.querySelector('#passPanel').classList.remove('hidden');
  document.querySelector('#passTitle').textContent = `Pass to Captain ${player + 1}`;
  document.querySelector('#passMessage').textContent = `Captain ${state.player + 1}, look away. Captain ${player + 1}, get ready to fire.`;
  clearShipMeshes();
  drawShots(player);
}

function startBattle() {
  state.phase = 'game';
  state.player = 0;
  document.querySelector('#passPanel').classList.add('hidden');
  document.querySelector('#gamePanel').classList.remove('hidden');
  document.querySelector('#turnBanner').textContent = "Captain 1's turn";
  document.querySelector('#gameMessage').textContent = 'Enter a coordinate on either level to fire.';
  clearShipMeshes();
  drawShots(state.player);
}

function endGame() {
  state.phase = 'end';
  document.querySelector('#gamePanel').classList.add('hidden');
  document.querySelector('#endPanel').classList.remove('hidden');
  document.querySelector('#winnerTitle').textContent = `Captain ${state.player + 1} wins!`;
}

document.querySelector('#readyBtn').addEventListener('click', () => {
  if (state.shipIndex !== SHIPS.length) return;
  state.phase = 'pass';
  document.querySelector('#setupPanel').classList.add('hidden');
  document.querySelector('#passPanel').classList.remove('hidden');
  clearShipMeshes();
  if (state.setupPlayer === 0) {
    state.pendingPlayer = 1;
    state.pendingAction = 'setup2';
    document.querySelector('#passTitle').textContent = 'Pass to Captain 2';
    document.querySelector('#passMessage').textContent = 'Captain 1, keep your ships secret. Captain 2, get ready to place yours.';
  } else {
    state.pendingPlayer = 0;
    state.pendingAction = 'battle';
    document.querySelector('#passTitle').textContent = 'Pass to Captain 1';
    document.querySelector('#passMessage').textContent = 'Captain 2, keep your ships secret. Captain 1 will take the first turn.';
  }
});

document.querySelector('#passBtn').addEventListener('click', () => {
  document.querySelector('#passPanel').classList.add('hidden');
  if (state.pendingAction === 'setup2') {
    state.setupPlayer = 1;
    state.shipIndex = 0;
    state.axisIndex = 0;
    state.phase = 'setup';
    document.querySelector('#setupPanel').classList.remove('hidden');
    document.querySelector('#setupTitle').textContent = 'Captain 2, place your ships';
    document.querySelector('#setupMessage').textContent = 'Enter coordinates to place ships. Carrier and Battleship occupy both levels.';
    document.querySelector('#readyBtn').disabled = true;
    renderShipList();
    updateAxisButton();
    resetPreview();
  } else if (state.pendingAction === 'battle') {
    startBattle();
  } else if (state.pendingAction === 'turn') {
    state.player = state.pendingPlayer;
    state.phase = 'game';
    document.querySelector('#gamePanel').classList.remove('hidden');
    document.querySelector('#turnBanner').textContent = `Captain ${state.player + 1}'s turn`;
    document.querySelector('#gameMessage').textContent = 'Enter a coordinate on either level to fire.';
    drawShots(state.player);
  }
});

document.querySelector('#restartBtn').addEventListener('click', () => window.location.reload());
document.querySelector('#helpBtn').addEventListener('click', () => document.querySelector('#helpDialog').showModal());

function resize() {
  const rect = document.querySelector('#boardWrap').getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  renderer.setSize(rect.width, rect.height, false);
  camera.aspect = rect.width / rect.height;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();
renderShipList();
updateAxisButton();

function animate() {
  window.requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();
