import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const SIZE = 10;
const SHIPS = [
  { name: 'Carrier', size: 5 },
  { name: 'Battleship', size: 4 },
  { name: 'Cruiser', size: 3 },
  { name: 'Submarine', size: 3 },
  { name: 'Destroyer', size: 2 },
];
const state = {
  phase: 'setup',
  setupPlayer: 0,
  player: 0,
  horizontal: true,
  shipIndex: 0,
  players: [makePlayer(), makePlayer()],
  hover: null,
  pendingAction: null,
  pendingPlayer: null,
};
function makePlayer() {
  return {
    ships: [],
    shots: Array.from({ length: SIZE }, () => Array(SIZE).fill(null)),
  };
}

const canvas = document.querySelector('#board');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdff6ff);
scene.fog = new THREE.Fog(0xdff6ff, 18, 38);
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
camera.position.set(11, 13, 15);
const controls = new OrbitControls(camera, canvas);
controls.enablePan = false;
controls.minDistance = 12;
controls.maxDistance = 25;
controls.maxPolarAngle = Math.PI * 0.48;
scene.add(new THREE.HemisphereLight(0xffffff, 0x317a92, 2));
const sun = new THREE.DirectionalLight(0xfff2cf, 2);
sun.position.set(8, 15, 8);
sun.castShadow = true;
scene.add(sun);

const boardGroup = new THREE.Group();
scene.add(boardGroup);
const cells = [];
const cellGeometry = new THREE.BoxGeometry(0.86, 0.12, 0.86);
for (let z = 0; z < SIZE; z++) {
  for (let x = 0; x < SIZE; x++) {
    const mesh = new THREE.Mesh(
      cellGeometry,
      new THREE.MeshStandardMaterial({ color: 0x77c7df, roughness: 0.55 }),
    );
    mesh.position.set(x - 4.5, 0.05, z - 4.5);
    mesh.userData = { x, z, hit: false, miss: false };
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    boardGroup.add(mesh);
    cells.push(mesh);
  }
}
const frame = new THREE.Mesh(
  new THREE.BoxGeometry(10.4, 0.25, 10.4),
  new THREE.MeshStandardMaterial({ color: 0x356b82, roughness: 0.7 }),
);
frame.position.y = -0.12;
frame.receiveShadow = true;
boardGroup.add(frame);

function makeLabel(text) {
  const labelCanvas = document.createElement('canvas');
  labelCanvas.width = 128;
  labelCanvas.height = 128;
  const context = labelCanvas.getContext('2d');
  context.fillStyle = '#31566b';
  context.font = 'bold 54px Arial';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, 64, 64);
  const texture = new THREE.CanvasTexture(labelCanvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
  sprite.scale.set(0.55, 0.55, 0.55);
  return sprite;
}
for (let i = 0; i < SIZE; i++) {
  const number = makeLabel(i + 1);
  number.position.set(i - 4.5, 0.7, -5.35);
  scene.add(number);
  const letter = makeLabel(String.fromCharCode(65 + i));
  letter.position.set(-5.35, 0.7, i - 4.5);
  scene.add(letter);
}

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let shipMeshes = [];
let markerMeshes = [];
function updatePointer(event) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(cells, false)[0];
  state.hover = hit ? hit.object.userData : null;
}
canvas.addEventListener('pointermove', (event) => {
  updatePointer(event);
  updatePreview();
});
canvas.addEventListener('pointerleave', () => {
  state.hover = null;
  updatePreview();
});
canvas.addEventListener('click', (event) => {
  updatePointer(event);
  if (!state.hover) return;
  if (state.phase === 'setup') placeShip(state.hover.x, state.hover.z);
  else if (state.phase === 'game') fire(state.hover.x, state.hover.z);
});

function resetPreview() {
  for (const cell of cells) {
    const { hit, miss } = cell.userData;
    cell.material.color.set(hit ? '#ef596f' : miss ? '#cde7f0' : '#77c7df');
  }
}
function updatePreview() {
  resetPreview();
  if (state.phase !== 'setup' || !state.hover || state.shipIndex >= SHIPS.length) return;
  const ship = SHIPS[state.shipIndex];
  const valid = canPlace(state.setupPlayer, state.hover.x, state.hover.z, ship.size, state.horizontal);
  for (let i = 0; i < ship.size; i++) {
    const x = state.hover.x + (state.horizontal ? i : 0);
    const z = state.hover.z + (state.horizontal ? 0 : i);
    const cell = cells[z * SIZE + x];
    if (cell) cell.material.color.set(valid ? '#ffd166' : '#ef596f');
  }
}
function canPlace(player, x, z, size, horizontal) {
  if ((horizontal && x + size > SIZE) || (!horizontal && z + size > SIZE)) return false;
  const existingShips = state.players[player].ships;
  for (let i = 0; i < size; i++) {
    const px = x + (horizontal ? i : 0);
    const pz = z + (horizontal ? 0 : i);
    if (existingShips.some((ship) => ship.cells.some((cell) => cell.x === px && cell.z === pz))) return false;
  }
  return true;
}
function placeShip(x, z) {
  const ship = SHIPS[state.shipIndex];
  if (!ship) return;
  if (!canPlace(state.setupPlayer, x, z, ship.size, state.horizontal)) {
    toast('That ship will not fit there');
    return;
  }
  const shipCells = [];
  for (let i = 0; i < ship.size; i++) {
    shipCells.push({ x: x + (state.horizontal ? i : 0), z: z + (state.horizontal ? 0 : i) });
  }
  state.players[state.setupPlayer].ships.push({ ...ship, cells: shipCells, hits: 0 });
  drawShips(state.setupPlayer);
  state.shipIndex++;
  renderShipList();
  if (state.shipIndex === SHIPS.length) {
    document.querySelector('#setupMessage').textContent = 'All ships placed! Press Ready when you are set.';
    document.querySelector('#readyBtn').disabled = false;
  } else {
    const nextShip = SHIPS[state.shipIndex];
    document.querySelector('#setupMessage').textContent = `Now place the ${nextShip.name} (${nextShip.size} squares)`;
  }
  updatePreview();
}
function clearShipMeshes() {
  for (const mesh of shipMeshes) boardGroup.remove(mesh);
  shipMeshes = [];
}
function drawShips(player) {
  clearShipMeshes();
  for (const ship of state.players[player].ships) {
    const first = ship.cells[0];
    const last = ship.cells[ship.cells.length - 1];
    const horizontal = ship.cells.length === 1 || ship.cells[0].z === ship.cells[1].z;
    const length = ship.cells.length;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(horizontal ? length - 0.15 : 0.72, 0.48, horizontal ? 0.72 : length - 0.15),
      new THREE.MeshStandardMaterial({ color: 0x3d6677, roughness: 0.55 }),
    );
    mesh.position.set((first.x + last.x) / 2 - 4.5, 0.38, (first.z + last.z) / 2 - 4.5);
    mesh.castShadow = true;
    boardGroup.add(mesh);
    shipMeshes.push(mesh);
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
  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      const shot = shots[z][x];
      if (!shot) continue;
      const cell = cells[z * SIZE + x];
      cell.userData.hit = shot === 'hit';
      cell.userData.miss = shot === 'miss';
      cell.material.color.set(shot === 'hit' ? '#ef596f' : '#cde7f0');
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(shot === 'hit' ? 0.34 : 0.28, 20, 20),
        new THREE.MeshStandardMaterial({
          color: shot === 'hit' ? '#7f1d31' : '#1783b5',
          emissive: shot === 'hit' ? '#8f2237' : '#06394f',
        }),
      );
      marker.position.set(x - 4.5, shot === 'hit' ? 0.48 : 0.38, z - 4.5);
      boardGroup.add(marker);
      markerMeshes.push(marker);
    }
  }
}
function renderShipList() {
  const list = document.querySelector('#shipList');
  list.replaceChildren();
  SHIPS.forEach((ship, index) => {
    const item = document.createElement('div');
    item.className = `ship-chip${index < state.shipIndex ? ' done' : index === state.shipIndex ? ' active' : ''}`;
    item.textContent = `${index < state.shipIndex ? '✓ ' : ''}${ship.name} · ${ship.size}`;
    list.appendChild(item);
  });
  document.querySelector('#setupProgress').style.setProperty('--progress', `${(state.shipIndex / SHIPS.length) * 100}%`);
}

function fire(x, z) {
  const shots = state.players[state.player].shots;
  if (shots[z][x]) {
    toast('You already fired here');
    return;
  }
  const targetPlayer = 1 - state.player;
  let hit = false;
  let sunkShip = null;
  for (const ship of state.players[targetPlayer].ships) {
    if (ship.cells.some((cell) => cell.x === x && cell.z === z)) {
      hit = true;
      ship.hits++;
      if (ship.hits === ship.cells.length) sunkShip = ship;
      break;
    }
  }
  shots[z][x] = hit ? 'hit' : 'miss';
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
  document.querySelector('#passMessage').textContent = `Captain ${state.player + 1}, look away from the screen!`;
  clearShipMeshes();
  drawShots(player);
}
function startBattle() {
  state.phase = 'game';
  state.player = 0;
  document.querySelector('#passPanel').classList.add('hidden');
  document.querySelector('#gamePanel').classList.remove('hidden');
  document.querySelector('#turnBanner').textContent = "Captain 1's turn";
  document.querySelector('#gameMessage').textContent = 'Choose a square on the grid to fire.';
  clearShipMeshes();
  drawShots(state.player);
}
function endGame() {
  state.phase = 'end';
  document.querySelector('#gamePanel').classList.add('hidden');
  document.querySelector('#endPanel').classList.remove('hidden');
  document.querySelector('#winnerTitle').textContent = `Captain ${state.player + 1} wins!`;
}

 document.querySelector('#rotateBtn').addEventListener('click', () => {
  state.horizontal = !state.horizontal;
  document.querySelector('#direction').textContent = state.horizontal ? 'Horizontal' : 'Vertical';
  updatePreview();
});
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
    state.horizontal = true;
    state.phase = 'setup';
    document.querySelector('#setupPanel').classList.remove('hidden');
    document.querySelector('#setupTitle').textContent = 'Captain 2, place your ships';
    document.querySelector('#setupMessage').textContent = 'Choose a spot on the sea. Ships cannot overlap.';
    document.querySelector('#direction').textContent = 'Horizontal';
    document.querySelector('#readyBtn').disabled = true;
    renderShipList();
    resetPreview();
    return;
  }
  if (state.pendingAction === 'battle') {
    startBattle();
    return;
  }
  if (state.pendingAction === 'turn') {
    state.player = state.pendingPlayer;
    state.phase = 'game';
    document.querySelector('#gamePanel').classList.remove('hidden');
    document.querySelector('#turnBanner').textContent = `Captain ${state.player + 1}'s turn`;
    document.querySelector('#gameMessage').textContent = 'Choose a square on the grid to fire.';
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
  toast.timer = window.setTimeout(() => element.classList.add('hidden'), 1800);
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
renderShipList();
function animate() {
  window.requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();
