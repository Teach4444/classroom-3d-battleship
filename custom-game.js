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
const lineShape = (size) => Array.from({ length: size }, (_, x) => ({ x, z: 0 }));
let ships = DEFAULT_FLEET.map((ship) => ({ ...ship, shape: lineShape(ship.size), customShape: false }));
const state = { phase: 'fleet', setupPlayer: 0, player: 0, axisIndex: 0, shipIndex: 0,
  players: [makePlayer(), makePlayer()], hover: null, pendingAction: null, pendingPlayer: null };

function makePlayer() {
  return { ships: [], shots: Array.from({ length: LEVELS }, () => Array.from({ length: SIZE }, () => Array(SIZE).fill(null))) };
}
function cellKey(x, y, z) { return `${x},${y},${z}`; }
function worldY(level) { return (level - (LEVELS - 1) / 2) * LEVEL_GAP; }
function cellIndex(x, y, z) { return y * SIZE * SIZE + z * SIZE + x; }

const extraStyles = document.createElement('style');
extraStyles.textContent = `
.fleet-editor{display:grid;gap:12px;margin:12px 0;text-align:left;max-height:42vh;overflow:auto;padding:2px}
.fleet-row{display:grid;grid-template-columns:minmax(110px,1fr) 80px auto auto;gap:8px;align-items:end;border:1px solid #d5e4eb;border-radius:12px;padding:10px}
.fleet-field{display:grid;gap:5px;font-size:12px;font-weight:bold;color:#496477}.fleet-field input{width:100%;min-width:0;padding:9px;border:1px solid #9bb9c8;border-radius:8px;font:inherit;color:#12283f}
.fleet-tall{display:flex;align-items:center;gap:4px;white-space:nowrap;font-size:12px}.fleet-remove{padding:8px 10px!important;font-size:12px!important}
.shape-editor{grid-column:1/-1;display:grid;gap:6px;border-top:1px solid #e4edf1;padding-top:8px}.shape-editor-title{font-size:12px;color:#496477}
.shape-grid{display:grid;grid-template-columns:repeat(5,30px);gap:3px;justify-content:center}.shape-cell{width:30px;height:30px;border:1px solid #a9c5d0;border-radius:5px;background:#eef8fa;cursor:pointer;padding:0}
.shape-cell.selected{background:#1689c9;border-color:#0f6596;box-shadow:inset 0 0 0 2px #fff}.shape-cell:focus-visible{outline:3px solid #ffd166;outline-offset:1px}.fleet-hint{font-size:11px;color:#607789}
@media(max-width:520px){.fleet-row{grid-template-columns:1fr 70px auto}.fleet-tall{grid-column:1/3}.fleet-remove{grid-column:3;grid-row:2}.shape-editor{grid-column:1/-1}}
`;
document.head.append(extraStyles);

const canvas = document.querySelector('#board');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xdff6ff); scene.fog = new THREE.Fog(0xdff6ff, 20, 42);
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100); camera.position.set(13, 14, 17);
const controls = new OrbitControls(camera, canvas); controls.enablePan = false; controls.minDistance = 13; controls.maxDistance = 27; controls.maxPolarAngle = Math.PI * 0.48;
scene.add(new THREE.HemisphereLight(0xffffff, 0x317a92, 2.1));
const sun = new THREE.DirectionalLight(0xfff2cf, 2.8); sun.position.set(8, 16, 9); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.left = -13; sun.shadow.camera.right = 13; sun.shadow.camera.top = 15; sun.shadow.camera.bottom = -13; scene.add(sun);

const boardGroup = new THREE.Group(); scene.add(boardGroup);
const cells = [];
const cellGeometry = new THREE.BoxGeometry(0.86, 0.12, 0.86);
for (let y = 0; y < LEVELS; y++) {
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const mesh = new THREE.Mesh(cellGeometry, new THREE.MeshStandardMaterial({ color: 0x77c7df, roughness: 0.55 }));
    mesh.position.set(x - 4.5, worldY(y), z - 4.5); mesh.userData = { x, y, z, hit: false, miss: false }; mesh.receiveShadow = true; mesh.castShadow = true;
    boardGroup.add(mesh); cells.push(mesh);
  }
  const platform = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.2, 10.4), new THREE.MeshStandardMaterial({ color: y === 0 ? 0x356b82 : 0x27566e, roughness: 0.68 }));
  platform.position.set(0, worldY(y) - 0.13, 0); platform.receiveShadow = true; boardGroup.add(platform);
}
function makeLabel(text, color = '#31566b') {
  const labelCanvas = document.createElement('canvas'); labelCanvas.width = 128; labelCanvas.height = 128;
  const context = labelCanvas.getContext('2d'); context.fillStyle = color; context.font = 'bold 48px Arial'; context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillText(text, 64, 64);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(labelCanvas), transparent: true })); sprite.scale.set(0.58, 0.58, 0.58); return sprite;
}
for (let y = 0; y < LEVELS; y++) {
  for (let i = 0; i < SIZE; i++) {
    const number = makeLabel(String(i + 1)); number.position.set(i - 4.5, worldY(y) + 0.38, -5.38); scene.add(number);
    const letter = makeLabel(String.fromCharCode(65 + i)); letter.position.set(-5.38, worldY(y) + 0.38, i - 4.5); scene.add(letter);
  }
  const levelLabel = makeLabel(`Y${y + 1}`, y === 0 ? '#214e67' : '#173c57'); levelLabel.scale.set(0.8, 0.6, 1); levelLabel.position.set(5.85, worldY(y) + 0.2, -5.35); scene.add(levelLabel);
}

let shipMeshes = []; let markerMeshes = [];
const raycaster = new THREE.Raycaster(); const pointer = new THREE.Vector2();
function updatePointer(event) {
  const rect = canvas.getBoundingClientRect(); if (!rect.width || !rect.height) return;
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1; pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera); const intersection = raycaster.intersectObjects(cells, false)[0]; state.hover = intersection ? intersection.object.userData : null;
}
canvas.addEventListener('pointermove', (event) => { updatePointer(event); updatePreview(); });
canvas.addEventListener('pointerleave', () => { state.hover = null; updatePreview(); });
canvas.addEventListener('click', (event) => { updatePointer(event); if (!state.hover) return; if (state.phase === 'setup') placeShip(state.hover.x, state.hover.y, state.hover.z); else if (state.phase === 'game') fire(state.hover.x, state.hover.y, state.hover.z); });
function resetPreview() { for (const cell of cells) { const { hit, miss } = cell.userData; cell.material.color.set(hit ? '#ef596f' : miss ? '#cde7f0' : '#77c7df'); } }

function shapeOffsets(ship, axis) {
  const shape = ship.shape?.length ? ship.shape : lineShape(ship.size);
  let offsets = shape.map(({ x, z }) => axis === 'Z' ? { x: z, z: -x } : { x, z });
  const minX = Math.min(...offsets.map((point) => point.x)); const minZ = Math.min(...offsets.map((point) => point.z));
  return offsets.map((point) => ({ x: point.x - minX, z: point.z - minZ }));
}
function candidateCells(x, y, z, ship, axis, tall = false) {
  const offsets = shapeOffsets(ship, axis);
  if (axis === 'Y' && (ship.customShape || tall)) return null;
  const result = [];
  for (const offset of offsets) {
    const px = x + offset.x; const pz = z + offset.z;
    if (px < 0 || px >= SIZE || pz < 0 || pz >= SIZE || y < 0 || y >= LEVELS) return null;
    if (tall) for (let level = 0; level < LEVELS; level++) result.push({ x: px, y: level, z: pz });
    else {
      const py = axis === 'Y' ? y + offset.x : y;
      if (py < 0 || py >= LEVELS) return null;
      result.push({ x: px, y: py, z: pz });
    }
  }
  return result;
}
function canPlace(player, x, y, z, ship, axis, tall = false) {
  const points = candidateCells(x, y, z, ship, axis, tall); if (!points) return false;
  const occupied = new Set(state.players[player].ships.flatMap((placed) => placed.cells.map((cell) => cellKey(cell.x, cell.y, cell.z))));
  return points.every((point) => !occupied.has(cellKey(point.x, point.y, point.z)));
}
function updatePreview() {
  resetPreview(); if (state.phase !== 'setup' || !state.hover || state.shipIndex >= ships.length) return;
  const ship = ships[state.shipIndex]; const axis = currentAxis(); const tall = Boolean(ship.canBeTall);
  const points = candidateCells(state.hover.x, state.hover.y, state.hover.z, ship, axis, tall); if (!points) return;
  const valid = canPlace(state.setupPlayer, state.hover.x, state.hover.y, state.hover.z, ship, axis, tall);
  for (const point of points) cells[cellIndex(point.x, point.y, point.z)].material.color.set(valid ? '#ffd166' : '#ef596f');
}
function placeShip(x, y, z) {
  const ship = ships[state.shipIndex]; if (!ship) return;
  const axis = currentAxis(); const tall = Boolean(ship.canBeTall);
  if (!canPlace(state.setupPlayer, x, y, z, ship, axis, tall)) { toast(axis === 'Y' && (ship.customShape || tall) ? 'This footprint needs X or Z direction.' : 'That ship will not fit there.'); return; }
  const shipCells = candidateCells(x, y, z, ship, axis, tall);
  state.players[state.setupPlayer].ships.push({ ...ship, axis, tall, cells: shipCells, hits: 0 }); drawShips(state.setupPlayer); state.shipIndex++;
  renderShipList(); updateTallButton();
  if (state.shipIndex === ships.length) { document.querySelector('#setupMessage').textContent = 'All ships placed! Press Ready when you are set.'; document.querySelector('#readyBtn').disabled = false; }
  else { const next = ships[state.shipIndex]; document.querySelector('#setupMessage').textContent = `Place ${next.name} (${next.shape.length} squares${next.canBeTall ? ', spans both levels' : ''}).`; }
  updatePreview();
}
function addShipPart(group, geometry, material, position) { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(...position); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); return mesh; }
function makeShipModel(ship) {
  const group = new THREE.Group(); const hull = new THREE.MeshStandardMaterial({ color: 0x354f60, roughness: 0.42, metalness: 0.16 }); const deck = new THREE.MeshStandardMaterial({ color: 0x8ba3a8, roughness: 0.5 });
  const center = new THREE.Vector3(); for (const point of ship.cells) center.add(new THREE.Vector3(point.x - 4.5, worldY(point.y), point.z - 4.5)); center.multiplyScalar(1 / ship.cells.length);
  for (const point of ship.cells) {
    const local = [point.x - 4.5 - center.x, worldY(point.y) - center.y, point.z - 4.5 - center.z];
    addShipPart(group, new THREE.BoxGeometry(0.78, ship.tall ? 0.72 : 0.30, 0.78), hull, local);
    addShipPart(group, new THREE.BoxGeometry(0.58, 0.08, 0.58), deck, [local[0], local[1] + (ship.tall ? 0.38 : 0.20), local[2]]);
  }
  const cabinPoint = ship.cells[Math.floor(ship.cells.length / 2)];
  addShipPart(group, new THREE.BoxGeometry(0.34, 0.28, 0.34), deck, [cabinPoint.x - 4.5 - center.x, worldY(cabinPoint.y) - center.y + (ship.tall ? 0.48 : 0.33), cabinPoint.z - 4.5 - center.z]);
  group.position.copy(center); return group;
}
function clearShipMeshes() { for (const mesh of shipMeshes) boardGroup.remove(mesh); shipMeshes = []; }
function drawShips(player) { clearShipMeshes(); for (const ship of state.players[player].ships) { const model = makeShipModel(ship); boardGroup.add(model); shipMeshes.push(model); } }
function clearMarkers() { for (const mesh of markerMeshes) boardGroup.remove(mesh); markerMeshes = []; }
function drawShots(player) {
  clearMarkers(); resetPreview(); const shots = state.players[player].shots;
  for (let y = 0; y < LEVELS; y++) for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const shot = shots[y][z][x]; if (!shot) continue;
    const cell = cells[cellIndex(x, y, z)]; cell.userData.hit = shot === 'hit'; cell.userData.miss = shot === 'miss'; cell.material.color.set(shot === 'hit' ? '#ef596f' : '#cde7f0');
    const marker = new THREE.Mesh(new THREE.SphereGeometry(shot === 'hit' ? 0.29 : 0.23, 18, 18), new THREE.MeshStandardMaterial({ color: shot === 'hit' ? '#7f1d31' : '#1783b5', emissive: shot === 'hit' ? '#8f2237' : '#06394f' }));
    marker.position.set(x - 4.5, worldY(y) + 0.22, z - 4.5); boardGroup.add(marker); markerMeshes.push(marker);
  }
}
function renderShipList() {
  const list = document.querySelector('#shipList'); list.replaceChildren();
  ships.forEach((ship, index) => { const item = document.createElement('div'); item.className = `ship-chip${index < state.shipIndex ? ' done' : index === state.shipIndex ? ' active' : ''}`; item.textContent = `${index < state.shipIndex ? '✓ ' : ''}${ship.name} · ${ship.shape.length} squares${ship.canBeTall ? ' · 2 levels' : ''}`; list.append(item); });
  document.querySelector('#setupProgress').style.setProperty('--progress', `${(state.shipIndex / ships.length) * 100}%`);
}
function fire(x, y, z) {
  if (state.phase !== 'game') return; const shots = state.players[state.player].shots;
  if (shots[y][z][x]) { toast('You already fired at that cube'); return; } state.phase = 'resolving';
  const targetPlayer = 1 - state.player; let hit = false; let sunkShip = null;
  for (const ship of state.players[targetPlayer].ships) if (ship.cells.some((point) => point.x === x && point.y === y && point.z === z)) { hit = true; ship.hits++; if (ship.hits === ship.cells.length) sunkShip = ship; break; }
  shots[y][z][x] = hit ? 'hit' : 'miss'; drawShots(state.player); toast(hit ? (sunkShip ? `Hit — ${sunkShip.name} sunk!` : 'Direct hit!') : 'Splash — miss');
  if (state.players[targetPlayer].ships.every((ship) => ship.hits === ship.cells.length)) { window.setTimeout(endGame, 700); return; }
  window.setTimeout(() => showPass(targetPlayer), 900);
}
function showPass(player) { state.phase = 'pass'; state.pendingAction = 'turn'; state.pendingPlayer = player; document.querySelector('#gamePanel').classList.add('hidden'); document.querySelector('#passPanel').classList.remove('hidden'); document.querySelector('#passTitle').textContent = `Pass to Captain ${player + 1}`; document.querySelector('#passMessage').textContent = `Captain ${state.player + 1}, look away. Captain ${player + 1}, get ready to fire.`; clearShipMeshes(); drawShots(player); }
function startBattle() { state.phase = 'game'; state.player = 0; document.querySelector('#passPanel').classList.add('hidden'); document.querySelector('#gamePanel').classList.remove('hidden'); document.querySelector('#turnBanner').textContent = "Captain 1's turn"; document.querySelector('#gameMessage').textContent = 'Choose a cube on either level to fire at.'; clearShipMeshes(); drawShots(0); }
function endGame() { state.phase = 'end'; document.querySelector('#gamePanel').classList.add('hidden'); document.querySelector('#endPanel').classList.remove('hidden'); document.querySelector('#winnerTitle').textContent = `Captain ${state.player + 1} wins!`; }

function axisChoices(ship = ships[state.shipIndex]) { return !ship || ship.customShape || ship.canBeTall ? ['X', 'Z'] : ['X', 'Y', 'Z']; }
function currentAxis() { const choices = axisChoices(); return choices[state.axisIndex % choices.length]; }
function updateAxisButton() { const choices = axisChoices(); state.axisIndex %= choices.length; const axis = currentAxis(); document.querySelector('#axisBtn').textContent = `Length direction: ${axis} ${axis === 'X' ? '→' : axis === 'Y' ? '↕' : '↗'}`; }
function updateTallButton() { const ship = ships[state.shipIndex]; const button = document.querySelector('#tallBtn'); button.classList.toggle('hidden', !ship?.canBeTall); button.textContent = ship?.canBeTall ? 'Height: 2 levels (required)' : 'Height: 1 level'; button.disabled = Boolean(ship?.canBeTall); button.setAttribute('aria-pressed', String(Boolean(ship?.canBeTall))); }

function parseCoordinate(value) { const match = value.trim().match(/^Y([12])\s*([A-J])\s*(10|[1-9])$/i); if (!match) return null; return { y: Number(match[1]) - 1, z: match[2].toUpperCase().charCodeAt(0) - 65, x: Number(match[3]) - 1 }; }
function addCoordinateForm(panel, inputId, labelText, buttonText, onCoordinate) {
  const form = document.createElement('form'); form.className = 'coordinate-form'; form.style.cssText = 'display:grid;gap:6px;margin:10px 0;text-align:left';
  const label = document.createElement('label'); label.htmlFor = inputId; label.textContent = labelText;
  const row = document.createElement('div'); row.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px';
  const input = document.createElement('input'); input.id = inputId; input.type = 'text'; input.placeholder = 'Y1 A3'; input.autocomplete = 'off'; input.setAttribute('aria-label', `${labelText}. Format: Y1 A3`); input.style.cssText = 'min-width:110px;flex:1;padding:10px;border:1px solid #9bb9c8;border-radius:8px;font:inherit';
  const button = document.createElement('button'); button.type = 'submit'; button.className = 'secondary'; button.textContent = buttonText; row.append(input, button);
  const help = document.createElement('small'); help.textContent = 'Format: level Y1–Y2, row A–J, column 1–10 (example: Y1 A3)'; form.append(label, row, help);
  form.addEventListener('submit', (event) => { event.preventDefault(); const point = parseCoordinate(input.value); if (!point) { toast('Enter a coordinate like Y1 A3.'); input.focus(); return; } onCoordinate(point); input.select(); }); panel.insertBefore(form, panel.children[1] || null);
}
addCoordinateForm(document.querySelector('#setupPanel'), 'setupCoordinate', 'Or enter a starting coordinate', 'Place ship', ({ x, y, z }) => { state.hover = cells[cellIndex(x, y, z)].userData; updatePreview(); placeShip(x, y, z); });
addCoordinateForm(document.querySelector('#gamePanel'), 'fireCoordinate', 'Or enter a coordinate to fire at', 'Fire', ({ x, y, z }) => fire(x, y, z));

function isConnected(shape) {
  if (!shape.length) return false; const keys = new Set(shape.map(({ x, z }) => `${x},${z}`)); const visited = new Set(); const queue = [shape[0]];
  while (queue.length) { const point = queue.pop(); const key = `${point.x},${point.z}`; if (visited.has(key)) continue; visited.add(key); for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) { const next = `${point.x + dx},${point.z + dz}`; if (keys.has(next) && !visited.has(next)) queue.push({ x: point.x + dx, z: point.z + dz }); } }
  return visited.size === keys.size;
}
function normalizeShape(shape) { const minX = Math.min(...shape.map((point) => point.x)); const minZ = Math.min(...shape.map((point) => point.z)); return shape.map((point) => ({ x: point.x - minX, z: point.z - minZ })); }
function renderFleetEditor() {
  const editor = document.querySelector('#fleetEditor'); editor.replaceChildren();
  ships.forEach((ship, index) => {
    const row = document.createElement('div'); row.className = 'fleet-row';
    const nameLabel = document.createElement('label'); nameLabel.className = 'fleet-field'; nameLabel.textContent = 'Ship name';
    const nameInput = document.createElement('input'); nameInput.type = 'text'; nameInput.maxLength = 20; nameInput.value = ship.name; nameInput.setAttribute('aria-label', `Ship ${index + 1} name`); nameLabel.append(nameInput);
    const lengthLabel = document.createElement('label'); lengthLabel.className = 'fleet-field fleet-size'; lengthLabel.textContent = 'Squares';
    const lengthInput = document.createElement('input'); lengthInput.type = 'number'; lengthInput.min = '1'; lengthInput.max = '25'; lengthInput.value = String(ship.shape.length); lengthLabel.append(lengthInput);
    const tallLabel = document.createElement('label'); tallLabel.className = 'fleet-tall'; const tallInput = document.createElement('input'); tallInput.type = 'checkbox'; tallInput.checked = ship.canBeTall; tallLabel.append(tallInput, document.createTextNode(' 2 levels'));
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'secondary fleet-remove'; remove.textContent = 'Remove'; remove.addEventListener('click', () => { ships.splice(index, 1); renderFleetEditor(); });
    nameInput.addEventListener('input', () => { ship.name = nameInput.value; }); tallInput.addEventListener('change', () => { ship.canBeTall = tallInput.checked; });
    lengthInput.addEventListener('change', () => { const count = Number(lengthInput.value); if (!Number.isInteger(count) || count < 1 || count > 25) { toast('Choose 1–25 squares.'); lengthInput.value = String(ship.shape.length); return; } if (count < ship.shape.length) ship.shape = ship.shape.slice(0, count); while (ship.shape.length < count) { const occupied = new Set(ship.shape.map(({ x,z }) => `${x},${z}`)); let added = false; for (const point of ship.shape) for (const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]]) { const nx = point.x + dx, nz = point.z + dz; if (nx >= 0 && nx < EDITOR_SIZE && nz >= 0 && nz < EDITOR_SIZE && !occupied.has(`${nx},${nz}`)) { ship.shape.push({ x:nx,z:nz }); added = true; break; } if (added) break; } if (!added) break; } ship.size = ship.shape.length; ship.customShape = true; renderFleetEditor(); });
    const shapeEditor = document.createElement('div'); shapeEditor.className = 'shape-editor';
    const title = document.createElement('div'); title.className = 'shape-editor-title'; title.textContent = `Footprint: ${ship.shape.length} squares (click to draw)`;
    const grid = document.createElement('div'); grid.className = 'shape-grid';
    for (let z = 0; z < EDITOR_SIZE; z++) for (let x = 0; x < EDITOR_SIZE; x++) {
      const key = `${x},${z}`; const selected = ship.shape.some((point) => `${point.x},${point.z}` === key);
      const tile = document.createElement('button'); tile.type = 'button'; tile.className = `shape-cell${selected ? ' selected' : ''}`; tile.setAttribute('aria-pressed', String(selected)); tile.setAttribute('aria-label', `Toggle footprint square ${x + 1}, ${z + 1}`);
      tile.addEventListener('click', () => { let next = selected ? ship.shape.filter((point) => `${point.x},${point.z}` !== key) : [...ship.shape, { x, z }]; if (!next.length) { toast('A ship needs at least one square.'); return; } if (!isConnected(next)) { toast('Ship squares must touch edge-to-edge.'); return; } ship.shape = normalizeShape(next); ship.size = ship.shape.length; ship.customShape = true; renderFleetEditor(); }); grid.append(tile);
    }
    const hint = document.createElement('small'); hint.className = 'fleet-hint'; hint.textContent = 'Squares must touch edge-to-edge. Draw trapezoids or irregular connected polygons; use X/Z to rotate the footprint on the board.';
    shapeEditor.append(title, grid, hint); row.append(nameLabel, lengthLabel, tallLabel, remove, shapeEditor); editor.append(row);
  });
}
function beginSetup(fleet) { ships = fleet.map((ship) => ({ ...ship, size: ship.shape.length, shape: ship.shape.map((point) => ({ ...point })) })); state.phase = 'setup'; state.setupPlayer = 0; state.shipIndex = 0; state.axisIndex = 0; state.players = [makePlayer(), makePlayer()]; document.querySelector('#fleetPanel').classList.add('hidden'); document.querySelector('#setupPanel').classList.remove('hidden'); document.querySelector('#setupTitle').textContent = 'Captain 1, place your ships'; document.querySelector('#setupMessage').textContent = `Place all ${ships.length} ships. Yellow marks the footprint.`; document.querySelector('#readyBtn').disabled = true; renderShipList(); updateAxisButton(); updateTallButton(); }
function validateFleet() { if (!ships.length) { toast('Add at least one ship to start.'); return false; } if (ships.some((ship) => !ship.name.trim() || !ship.shape.length || !isConnected(ship.shape))) { toast('Give every ship a name and a connected footprint.'); return false; } return true; }
document.querySelector('#playDefaultBtn').addEventListener('click', () => beginSetup(DEFAULT_FLEET.map((ship) => ({ ...ship, shape: lineShape(ship.size), customShape: false }))));
document.querySelector('#defaultFleetBtn').addEventListener('click', () => { ships = DEFAULT_FLEET.map((ship) => ({ ...ship, shape: lineShape(ship.size), customShape: false })); renderFleetEditor(); });
document.querySelector('#addShipBtn').addEventListener('click', () => { if (ships.length >= 10) { toast('A fleet can have at most 10 ships.'); return; } ships.push({ name: `Ship ${ships.length + 1}`, size: 3, canBeTall: false, shape: lineShape(3), customShape: true }); renderFleetEditor(); });
document.querySelector('#startSetupBtn').addEventListener('click', () => { ships = ships.map((ship) => ({ ...ship, name: ship.name.trim() })); if (validateFleet()) beginSetup(ships); });
document.querySelector('#axisBtn').addEventListener('click', () => { const choices = axisChoices(); state.axisIndex = (state.axisIndex + 1) % choices.length; updateAxisButton(); updatePreview(); });
document.querySelector('#readyBtn').addEventListener('click', () => { if (state.shipIndex !== ships.length) return; state.phase = 'pass'; document.querySelector('#setupPanel').classList.add('hidden'); document.querySelector('#passPanel').classList.remove('hidden'); clearShipMeshes(); if (state.setupPlayer === 0) { state.pendingAction = 'setup2'; document.querySelector('#passTitle').textContent = 'Pass to Captain 2'; document.querySelector('#passMessage').textContent = 'Captain 1, keep your ships secret. Captain 2, get ready to place yours.'; } else { state.pendingAction = 'battle'; document.querySelector('#passTitle').textContent = 'Pass to Captain 1'; document.querySelector('#passMessage').textContent = 'Captain 2, keep your ships secret. Captain 1 will take the first turn.'; } });
document.querySelector('#passBtn').addEventListener('click', () => { document.querySelector('#passPanel').classList.add('hidden'); if (state.pendingAction === 'setup2') { state.setupPlayer = 1; state.shipIndex = 0; state.axisIndex = 0; state.phase = 'setup'; document.querySelector('#setupPanel').classList.remove('hidden'); document.querySelector('#setupTitle').textContent = 'Captain 2, place your ships'; document.querySelector('#setupMessage').textContent = `Place all ${ships.length} ships.`; document.querySelector('#readyBtn').disabled = true; renderShipList(); updateAxisButton(); updateTallButton(); resetPreview(); return; } if (state.pendingAction === 'battle') { startBattle(); return; } if (state.pendingAction === 'turn') { state.player = state.pendingPlayer; state.phase = 'game'; document.querySelector('#gamePanel').classList.remove('hidden'); document.querySelector('#turnBanner').textContent = `Captain ${state.player + 1}'s turn`; document.querySelector('#gameMessage').textContent = 'Choose a cube on either level to fire at.'; drawShots(state.player); } });
document.querySelector('#restartBtn').addEventListener('click', () => window.location.reload()); document.querySelector('#helpBtn').addEventListener('click', () => document.querySelector('#helpDialog').showModal());
function toast(message) { const element = document.querySelector('#toast'); element.textContent = message; element.classList.remove('hidden'); window.clearTimeout(toast.timer); toast.timer = window.setTimeout(() => element.classList.add('hidden'), 2400); }
function resize() { const rect = document.querySelector('#boardWrap').getBoundingClientRect(); if (!rect.width || !rect.height) return; renderer.setSize(rect.width, rect.height, false); camera.aspect = rect.width / rect.height; camera.updateProjectionMatrix(); }
window.addEventListener('resize', resize); resize(); renderFleetEditor(); renderShipList(); updateAxisButton(); updateTallButton();
function animate() { window.requestAnimationFrame(animate); controls.update(); renderer.render(scene, camera); } animate();
