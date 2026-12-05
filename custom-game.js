import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const SIZE = 10;
const LEVELS = 2;
const LEVEL_GAP = 1.35;
const DEFAULT_FLEET = [
  { name: 'Carrier', size: 5, canBeTall: true },
  { name: 'Battleship', size: 4, canBeTall: true },
  { name: 'Cruiser', size: 3, canBeTall: false },
  { name: 'Submarine', size: 3, canBeTall: false },
  { name: 'Destroyer', size: 2, canBeTall: false },
];
let ships = structuredClone(DEFAULT_FLEET);
const AXES = ['X', 'Y', 'Z'];
const state = {
  phase: 'fleet', setupPlayer: 0, player: 0, axisIndex: 0, shipIndex: 0,
  players: [makePlayer(), makePlayer()], hover: null,
  pendingAction: null, pendingPlayer: null,
};
function makePlayer() {
  return { ships: [], shots: Array.from({ length: LEVELS }, () => Array.from({ length: SIZE }, () => Array(SIZE).fill(null))) };
}
function cellKey(x, y, z) { return `${x},${y},${z}`; }
function worldY(level) { return (level - (LEVELS - 1) / 2) * LEVEL_GAP; }
function cellIndex(x, y, z) { return y * SIZE * SIZE + z * SIZE + x; }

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
sun.shadow.camera.left = -13;
sun.shadow.camera.right = 13;
sun.shadow.camera.top = 15;
sun.shadow.camera.bottom = -13;
scene.add(sun);

const boardGroup = new THREE.Group();
scene.add(boardGroup);
const cells = [];
const cellGeometry = new THREE.BoxGeometry(0.86, 0.12, 0.86);
for (let y = 0; y < LEVELS; y++) {
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const mesh = new THREE.Mesh(cellGeometry, new THREE.MeshStandardMaterial({ color: 0x77c7df, roughness: 0.55 }));
    mesh.position.set(x - 4.5, worldY(y), z - 4.5);
    mesh.userData = { x, y, z, hit: false, miss: false };
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    boardGroup.add(mesh);
    cells.push(mesh);
  }
  const platform = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.2, 10.4), new THREE.MeshStandardMaterial({ color: y === 0 ? 0x356b82 : 0x27566e, roughness: 0.68 }));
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
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(labelCanvas), transparent: true }));
  sprite.scale.set(0.58, 0.58, 0.58);
  return sprite;
}
for (let y = 0; y < LEVELS; y++) for (let i = 0; i < SIZE; i++) {
  const number = makeLabel(String(i + 1));
  number.position.set(i - 4.5, worldY(y) + 0.38, -5.38);
  scene.add(number);
  const letter = makeLabel(String.fromCharCode(65 + i));
  letter.position.set(-5.38, worldY(y) + 0.38, i - 4.5);
  scene.add(letter);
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
  else if (state.phase === 'game') fire(state.hover.x, state.hover.y, state.hover.z);
});
function resetPreview() {
  for (const cell of cells) {
    const { hit, miss } = cell.userData;
    cell.material.color.set(hit ? '#ef596f' : miss ? '#cde7f0' : '#77c7df');
  }
}
function candidateCells(x, y, z, size, axis, tall = false) {
  if (tall && axis === 'Y') return null;
  const result = [];
  for (let step = 0; step < size; step++) {
    const point = { x: x + (axis === 'X' ? step : 0), y, z: z + (axis === 'Z' ? step : 0) };
    if (point.x >= SIZE || point.z >= SIZE || point.y < 0 || point.y >= LEVELS) return null;
    if (tall) {
      for (let level = 0; level < LEVELS; level++) result.push({ x: point.x, y: level, z: point.z });
    } else {
      const placed = { ...point, y: axis === 'Y' ? y + step : y };
      if (placed.y >= LEVELS) return null;
      result.push(placed);
    }
  }
  return result;
}
function canPlace(player, x, y, z, size, axis, tall = false) {
  const points = candidateCells(x, y, z, size, axis, tall);
  if (!points) return false;
  const occupied = new Set(state.players[player].ships.flatMap((ship) => ship.cells.map((cell) => cellKey(cell.x, cell.y, cell.z))));
  return points.every((point) => !occupied.has(cellKey(point.x, point.y, point.z)));
}
function updatePreview() {
  resetPreview();
  if (state.phase !== 'setup' || !state.hover || state.shipIndex >= ships.length) return;
  const ship = ships[state.shipIndex];
  const axis = AXES[state.axisIndex];
  const tall = Boolean(ship.canBeTall);
  const points = candidateCells(state.hover.x, state.hover.y, state.hover.z, ship.size, axis, tall);
  if (!points) return;
  const valid = canPlace(state.setupPlayer, state.hover.x, state.hover.y, state.hover.z, ship.size, axis, tall);
  for (const point of points) cells[cellIndex(point.x, point.y, point.z)].material.color.set(valid ? '#ffd166' : '#ef596f');
}
function placeShip(x, y, z) {
  const ship = ships[state.shipIndex];
  if (!ship) return;
  const axis = AXES[state.axisIndex];
  const tall = Boolean(ship.canBeTall);
  if (!canPlace(state.setupPlayer, x, y, z, ship.size, axis, tall)) {
    toast(tall && axis === 'Y' ? 'Two-level ships span both levels; choose X or Z for their length.' : 'That ship will not fit there');
    return;
  }
  const shipCells = candidateCells(x, y, z, ship.size, axis, tall);
  state.players[state.setupPlayer].ships.push({ ...ship, axis, tall, cells: shipCells, hits: 0 });
  drawShips(state.setupPlayer);
  state.shipIndex++;
  renderShipList();
  updateTallButton();
  if (state.shipIndex === ships.length) {
    document.querySelector('#setupMessage').textContent = 'All ships placed! Press Ready when you are set.';
    document.querySelector('#readyBtn').disabled = false;
  } else {
    const nextShip = ships[state.shipIndex];
    document.querySelector('#setupMessage').textContent = `Place the ${nextShip.name} (${nextShip.size} cubes${nextShip.canBeTall ? ', spans both levels' : ''}). Choose X, Y, or Z.`;
  }
  updatePreview();
}
function addShipPart(group, geometry, material, position) {
  const part = new THREE.Mesh(geometry, material);
  part.position.set(...position);
  part.castShadow = true;
  part.receiveShadow = true;
  group.add(part);
  return part;
}
function makeShipModel(ship) {
  const group = new THREE.Group();
  const center = new THREE.Vector3();
  for (const point of ship.cells) center.add(new THREE.Vector3(point.x - 4.5, worldY(point.y), point.z - 4.5));
  center.multiplyScalar(1 / ship.cells.length);
  const hull = new THREE.MeshStandardMaterial({ color: 0x354f60, roughness: 0.42, metalness: 0.16 });
  const deck = new THREE.MeshStandardMaterial({ color: 0x718990, roughness: 0.5 });
  const cabin = new THREE.MeshStandardMaterial({ color: 0xe7e2ca, roughness: 0.52 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x263e4d, roughness: 0.48, metalness: 0.18 });
  const alongY = ship.axis === 'Y';
  const alongX = ship.axis === 'X';
  const length = ship.size * 0.78;
  if (ship.tall) {
    const hullSize = alongX ? [length, 1.86, 0.68] : [0.68, 1.86, length];
    addShipPart(group, new THREE.BoxGeometry(...hullSize), hull, [0, 0, 0]);
    for (const level of [-0.66, 0.66]) {
      const deckSize = alongX ? [length - 0.12, 0.12, 0.62] : [0.62, 0.12, length - 0.12];
      addShipPart(group, new THREE.BoxGeometry(...deckSize), deck, [0, level, 0]);
    }
    addShipPart(group, new THREE.BoxGeometry(0.62, 0.48, 0.5), cabin, [0, 0.18, 0]);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.42, 8), dark);
    mast.position.set(0, 0.64, 0);
    group.add(mast);
  } else {
    const hullSize = alongY ? [0.68, Math.max(0.9, length), 0.68] : alongX ? [length, 0.62, 0.68] : [0.68, 0.62, length];
    addShipPart(group, new THREE.BoxGeometry(...hullSize), hull, [0, 0, 0]);
    if (alongY) {
      for (const point of ship.cells) {
        const offset = (worldY(point.y) - center.y) * 0.72;
        addShipPart(group, new THREE.BoxGeometry(0.48, 0.28, 0.48), deck, [0, offset, 0]);
      }
    } else {
      const deckSize = alongX ? [Math.max(0.65, length - 0.14), 0.12, 0.58] : [0.58, 0.12, Math.max(0.65, length - 0.14)];
      addShipPart(group, new THREE.BoxGeometry(...deckSize), deck, [0, 0.37, 0]);
      addShipPart(group, new THREE.BoxGeometry(0.55, 0.48, 0.46), cabin, [0, 0.65, 0]);
    }
  }
  group.position.copy(center);
  return group;
}
function clearShipMeshes() {
  for (const mesh of shipMeshes) boardGroup.remove(mesh);
  shipMeshes = [];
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
  for (let y = 0; y < LEVELS; y++) for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const shot = shots[y][z][x];
    if (!shot) continue;
    const cell = cells[cellIndex(x, y, z)];
    cell.userData.hit = shot === 'hit';
    cell.userData.miss = shot === 'miss';
    cell.material.color.set(shot === 'hit' ? '#ef596f' : '#cde7f0');
    const marker = new THREE.Mesh(new THREE.SphereGeometry(shot === 'hit' ? 0.29 : 0.23, 18, 18), new THREE.MeshStandardMaterial({ color: shot === 'hit' ? '#7f1d31' : '#1783b5', emissive: shot === 'hit' ? '#8f2237' : '#06394f' }));
    marker.position.set(x - 4.5, worldY(y) + 0.22, z - 4.5);
    boardGroup.add(marker);
    markerMeshes.push(marker);
  }
}
function renderShipList() {
  const list = document.querySelector('#shipList');
  list.replaceChildren();
  ships.forEach((ship, index) => {
    const item = document.createElement('div');
    item.className = `ship-chip${index < state.shipIndex ? ' done' : index === state.shipIndex ? ' active' : ''}`;
    item.textContent = `${index < state.shipIndex ? '✓ ' : ''}${ship.name} · ${ship.size}${ship.canBeTall ? ' · 2 levels' : ''}`;
    list.appendChild(item);
  });
  document.querySelector('#setupProgress').style.setProperty('--progress', `${(state.shipIndex / ships.length) * 100}%`);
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
  if (state.players[targetPlayer].ships.every((ship) => ship.hits === ship.cells.length)) {
    window.setTimeout(endGame, 700);
    return;
  }
  window.setTimeout(() => showPass(targetPlayer), 900);
}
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
  document.querySelector('#gameMessage').textContent = 'Choose a cube on either level to fire at.';
  clearShipMeshes();
  drawShots(state.player);
}
function endGame() {
  state.phase = 'end';
  document.querySelector('#gamePanel').classList.add('hidden');
  document.querySelector('#endPanel').classList.remove('hidden');
  document.querySelector('#winnerTitle').textContent = `Captain ${state.player + 1} wins!`;
}
function updateAxisButton() {
  const axis = AXES[state.axisIndex];
  document.querySelector('#axisBtn').textContent = `Length direction: ${axis} ${axis === 'X' ? '→' : axis === 'Y' ? '↕' : '↗'}`;
}
function updateTallButton() {
  const ship = ships[state.shipIndex];
  const button = document.querySelector('#tallBtn');
  button.classList.toggle('hidden', !ship?.canBeTall);
  button.textContent = ship?.canBeTall ? 'Height: 2 levels (required)' : 'Height: 1 level';
  button.disabled = Boolean(ship?.canBeTall);
  button.setAttribute('aria-pressed', String(Boolean(ship?.canBeTall)));
}
function parseCoordinate(value) {
  const match = value.trim().match(/^Y([12])\s*([A-J])\s*(10|[1-9])$/i);
  if (!match) return null;
  return { y: Number(match[1]) - 1, z: match[2].toUpperCase().charCodeAt(0) - 65, x: Number(match[3]) - 1 };
}
function addCoordinateForm(panel, inputId, labelText, buttonText, onCoordinate) {
  const form = document.createElement('form');
  form.className = 'coordinate-form';
  form.style.cssText = 'display:grid;gap:6px;margin:10px 0;text-align:left';
  const label = document.createElement('label');
  label.htmlFor = inputId;
  label.textContent = labelText;
  const controlsRow = document.createElement('div');
  controlsRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px';
  const input = document.createElement('input');
  input.id = inputId;
  input.type = 'text';
  input.placeholder = 'Y1 A3';
  input.autocomplete = 'off';
  input.setAttribute('aria-label', `${labelText}. Format: Y1 A3`);
  input.style.cssText = 'min-width:110px;flex:1;padding:10px;border:1px solid #9bb9c8;border-radius:8px;font:inherit';
  const button = document.createElement('button');
  button.type = 'submit';
  button.className = 'secondary';
  button.textContent = buttonText;
  controlsRow.append(input, button);
  const help = document.createElement('small');
  help.textContent = 'Format: level Y1–Y2, row A–J, column 1–10 (example: Y1 A3)';
  form.append(label, controlsRow, help);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const point = parseCoordinate(input.value);
    if (!point) { toast('Enter a coordinate like Y1 A3.'); input.focus(); return; }
    onCoordinate(point);
    input.select();
  });
  panel.insertBefore(form, panel.children[1] || null);
}
addCoordinateForm(document.querySelector('#setupPanel'), 'setupCoordinate', 'Or enter a starting coordinate', 'Place ship', ({ x, y, z }) => {
  state.hover = cells[cellIndex(x, y, z)].userData;
  updatePreview();
  placeShip(x, y, z);
});
addCoordinateForm(document.querySelector('#gamePanel'), 'fireCoordinate', 'Or enter a coordinate to fire at', 'Fire', ({ x, y, z }) => fire(x, y, z));

function renderFleetEditor() {
  const editor = document.querySelector('#fleetEditor');
  editor.replaceChildren();
  ships.forEach((ship, index) => {
    const row = document.createElement('div');
    row.className = 'fleet-row';
    const name = document.createElement('label');
    name.className = 'fleet-field';
    name.textContent = 'Ship name';
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.maxLength = 20;
    nameInput.value = ship.name;
    nameInput.setAttribute('aria-label', `Ship ${index + 1} name`);
    name.append(nameInput);
    const size = document.createElement('label');
    size.className = 'fleet-field fleet-size';
    size.textContent = 'Length';
    const sizeInput = document.createElement('input');
    sizeInput.type = 'number';
    sizeInput.min = '1';
    sizeInput.max = String(SIZE);
    sizeInput.step = '1';
    sizeInput.value = String(ship.size);
    sizeInput.setAttribute('aria-label', `${ship.name} length in cubes`);
    size.append(sizeInput);
    const tallLabel = document.createElement('label');
    tallLabel.className = 'fleet-tall';
    const tallInput = document.createElement('input');
    tallInput.type = 'checkbox';
    tallInput.checked = ship.canBeTall;
    tallInput.setAttribute('aria-label', `${ship.name} spans two levels`);
    tallLabel.append(tallInput, document.createTextNode(' 2 levels'));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'secondary fleet-remove';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', `Remove ${ship.name}`);
    remove.addEventListener('click', () => { ships.splice(index, 1); renderFleetEditor(); });
    nameInput.addEventListener('input', () => { ship.name = nameInput.value; });
    sizeInput.addEventListener('input', () => { ship.size = Number(sizeInput.value); });
    tallInput.addEventListener('change', () => { ship.canBeTall = tallInput.checked; });
    row.append(name, size, tallLabel, remove);
    editor.append(row);
  });
}
document.querySelector('#addShipBtn').addEventListener('click', () => {
  if (ships.length >= 10) { toast('A fleet can have at most 10 ships.'); return; }
  ships.push({ name: `Ship ${ships.length + 1}`, size: 3, canBeTall: false });
  renderFleetEditor();
});
document.querySelector('#defaultFleetBtn').addEventListener('click', () => {
  ships = structuredClone(DEFAULT_FLEET);
  renderFleetEditor();
});
document.querySelector('#startSetupBtn').addEventListener('click', () => {
  const inputs = [...document.querySelectorAll('.fleet-row')];
  const nextFleet = inputs.map((row) => ({
    name: row.querySelector('input[type="text"]').value.trim(),
    size: Number(row.querySelector('input[type="number"]').value),
    canBeTall: row.querySelector('input[type="checkbox"]').checked,
  }));
  if (!nextFleet.length) { toast('Add at least one ship to start.'); return; }
  if (nextFleet.some((ship) => !ship.name || !Number.isInteger(ship.size) || ship.size < 1 || ship.size > SIZE)) {
    toast('Give every ship a name and a whole-number length from 1 to 10.'); return;
  }
  ships = nextFleet;
  state.phase = 'setup';
  document.querySelector('#fleetPanel').classList.add('hidden');
  document.querySelector('#setupPanel').classList.remove('hidden');
  document.querySelector('#setupMessage').textContent = `Choose a cube. Place all ${ships.length} ships without overlapping.`;
  renderShipList();
  updateTallButton();
});

document.querySelector('#axisBtn').addEventListener('click', () => {
  state.axisIndex = (state.axisIndex + 1) % AXES.length;
  updateAxisButton();
  updatePreview();
});
document.querySelector('#readyBtn').addEventListener('click', () => {
  if (state.shipIndex !== ships.length) return;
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
    document.querySelector('#setupMessage').textContent = `Choose a cube. Place all ${ships.length} ships without overlapping.`;
    document.querySelector('#readyBtn').disabled = true;
    renderShipList();
    updateAxisButton();
    updateTallButton();
    resetPreview();
    return;
  }
  if (state.pendingAction === 'battle') { startBattle(); return; }
  if (state.pendingAction === 'turn') {
    state.player = state.pendingPlayer;
    state.phase = 'game';
    document.querySelector('#gamePanel').classList.remove('hidden');
    document.querySelector('#turnBanner').textContent = `Captain ${state.player + 1}'s turn`;
    document.querySelector('#gameMessage').textContent = 'Choose a cube on either level to fire at.';
    drawShots(state.player);
  }
});
document.querySelector('#restartBtn').addEventListener('click', () => window.location.reload());
document.querySelector('#helpBtn').addEventListener('click', () => document.querySelector('#helpDialog').showModal());
function toast(message) {
  const element = document.querySelector('#toast');
  element.textContent = message;
  element.classList.remove('hidden');
  window.clearTimeout(toast.timer);
  toast.timer = window.setTimeout(() => element.classList.add('hidden'), 2200);
}
function resize() {
  const rect = document.querySelector('#boardWrap').getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  renderer.setSize(rect.width, rect.height, false);
  camera.aspect = rect.width / rect.height;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();
renderFleetEditor();
renderShipList();
updateAxisButton();
updateTallButton();
function animate() {
  window.requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();
