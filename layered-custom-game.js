import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const SIZE = 10;
const LEVELS = 2;
const GAP = 1.35;
const EDITOR_SIZE = 5;
const defaults = [
  { name: 'Carrier', size: 5, tall: true },
  { name: 'Battleship', size: 4, tall: true },
  { name: 'Cruiser', size: 3, tall: false },
  { name: 'Submarine', size: 3, tall: false },
  { name: 'Destroyer', size: 2, tall: false },
];
const line = (n) => Array.from({ length: n }, (_, x) => ({ x, z: 0 }));
const defaultFleet = () => defaults.map((ship) => ({
  name: ship.name,
  shape: [line(ship.size), ship.tall ? line(ship.size) : []],
  custom: false,
}));
let fleet = defaultFleet();
const game = { phase: 'fleet', player: 0, setupPlayer: 0, shipIndex: 0, axisIndex: 0, hover: null, pending: null, nextPlayer: null, players: [makePlayer(), makePlayer()] };
function makePlayer() { return { ships: [], shots: Array.from({ length: LEVELS }, () => Array.from({ length: SIZE }, () => Array(SIZE).fill(null))) }; }
function key(x, y, z) { return `${x},${y},${z}`; }
function worldY(y) { return (y - 0.5) * GAP; }
function cellIndex(x, y, z) { return y * SIZE * SIZE + z * SIZE + x; }

const editorStyles = document.createElement('style');
editorStyles.textContent = `
.fleet-editor{display:grid;gap:12px;margin:12px 0;text-align:left;max-height:48vh;overflow:auto;padding:2px}.fleet-row{display:grid;grid-template-columns:minmax(110px,1fr) auto;gap:9px;align-items:start;border:1px solid #d5e4eb;border-radius:12px;padding:10px}.fleet-name{display:grid;gap:5px;font-size:12px;font-weight:bold;color:#496477}.fleet-name input{width:100%;padding:9px;border:1px solid #9bb9c8;border-radius:8px;font:inherit}.fleet-remove{justify-self:end;padding:8px 10px!important;font-size:12px!important}.layer-shapes{grid-column:1/-1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.layer-editor{border-top:1px solid #e4edf1;padding-top:8px;display:grid;gap:6px;justify-items:center}.layer-title{font-size:13px;font-weight:bold;color:#31566b}.shape-grid{display:grid;grid-template-columns:repeat(5,28px);gap:3px}.shape-cell{width:28px;height:28px;border:1px solid #a9c5d0;border-radius:4px;background:#eef8fa;cursor:pointer;padding:0}.shape-cell.selected{background:#1689c9;border-color:#0f6596;box-shadow:inset 0 0 0 2px white}.shape-cell:focus-visible{outline:3px solid #ffd166}.shape-note{font-size:11px;color:#607789;text-align:center}.fleet-actions{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}.@media(max-width:500px){.layer-shapes{grid-template-columns:1fr}.fleet-row{grid-template-columns:1fr auto}}
`;
document.head.append(editorStyles);

const canvas = document.querySelector('#board');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xdff6ff); scene.fog = new THREE.Fog(0xdff6ff, 20, 42);
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100); camera.position.set(13, 14, 17);
const controls = new OrbitControls(camera, canvas); controls.enablePan = false; controls.minDistance = 13; controls.maxDistance = 27; controls.maxPolarAngle = Math.PI * 0.48;
scene.add(new THREE.HemisphereLight(0xffffff, 0x317a92, 2.1));
const light = new THREE.DirectionalLight(0xfff2cf, 2.8); light.position.set(8, 16, 9); light.castShadow = true; light.shadow.mapSize.set(2048, 2048); scene.add(light);
const board = new THREE.Group(); scene.add(board); const cells = [];
const cellGeometry = new THREE.BoxGeometry(0.86, 0.12, 0.86);
for (let y = 0; y < LEVELS; y++) {
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const mesh = new THREE.Mesh(cellGeometry, new THREE.MeshStandardMaterial({ color: 0x77c7df, roughness: 0.55 }));
    mesh.position.set(x - 4.5, worldY(y), z - 4.5); mesh.userData = { x, y, z, hit: false, miss: false }; mesh.receiveShadow = true; mesh.castShadow = true; board.add(mesh); cells.push(mesh);
  }
  const platform = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.2, 10.4), new THREE.MeshStandardMaterial({ color: y ? 0x27566e : 0x356b82, roughness: 0.68 }));
  platform.position.set(0, worldY(y) - 0.13, 0); platform.receiveShadow = true; board.add(platform);
}
function label(text, color = '#31566b') { const c = document.createElement('canvas'); c.width = c.height = 128; const ctx = c.getContext('2d'); ctx.fillStyle = color; ctx.font = 'bold 48px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 64, 64); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true })); s.scale.set(0.58, 0.58, 0.58); return s; }
for (let y = 0; y < LEVELS; y++) {
  for (let i = 0; i < SIZE; i++) { const n = label(String(i + 1)); n.position.set(i - 4.5, worldY(y) + 0.38, -5.38); scene.add(n); const l = label(String.fromCharCode(65 + i)); l.position.set(-5.38, worldY(y) + 0.38, i - 4.5); scene.add(l); }
  const level = label(`Y${y + 1}`, y ? '#173c57' : '#214e67'); level.scale.set(0.8, 0.6, 1); level.position.set(5.85, worldY(y) + 0.2, -5.35); scene.add(level);
}
let shipMeshes = []; let markers = [];
const raycaster = new THREE.Raycaster(); const pointer = new THREE.Vector2();
function pointerUpdate(event) { const rect = canvas.getBoundingClientRect(); if (!rect.width || !rect.height) return; pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1; pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1; raycaster.setFromCamera(pointer, camera); const hit = raycaster.intersectObjects(cells, false)[0]; game.hover = hit?.object.userData ?? null; }
canvas.addEventListener('pointermove', (event) => { pointerUpdate(event); preview(); });
canvas.addEventListener('pointerleave', () => { game.hover = null; preview(); });
canvas.addEventListener('click', (event) => { pointerUpdate(event); if (!game.hover) return; if (game.phase === 'setup') placeShip(game.hover.x, game.hover.y, game.hover.z); else if (game.phase === 'play') fire(game.hover.x, game.hover.y, game.hover.z); });
function resetColors() { for (const cell of cells) { const d = cell.userData; cell.material.color.set(d.hit ? '#ef596f' : d.miss ? '#cde7f0' : '#77c7df'); } }
function rotatedShape(shape, axis) { let points = shape.map(({ x, z }) => axis === 'Z' ? { x: z, z: -x } : { x, z }); const minX = Math.min(...points.map((p) => p.x)); const minZ = Math.min(...points.map((p) => p.z)); return points.map((p) => ({ x: p.x - minX, z: p.z - minZ })); }
function footprints(ship, axis) {
  const result = [];
  for (let y = 0; y < LEVELS; y++) for (const p of rotatedShape(ship.shape[y] || [], axis)) result.push({ x: p.x, y, z: p.z });
  return result;
}
function candidateCells(x, y, z, ship, axis) {
  const result = [];
  for (const p of footprints(ship, axis)) {
    const point = { x: x + p.x, y: p.y, z: z + p.z };
    if (point.x < 0 || point.x >= SIZE || point.z < 0 || point.z >= SIZE) return null;
    result.push(point);
  }
  return result.length ? result : null;
}
function canPlace(player, x, y, z, ship, axis) { const points = candidateCells(x, y, z, ship, axis); if (!points) return false; const occupied = new Set(game.players[player].ships.flatMap((s) => s.cells.map((p) => key(p.x, p.y, p.z)))); return points.every((p) => !occupied.has(key(p.x, p.y, p.z))); }
function axis() { return game.axisIndex % 2 === 0 ? 'X' : 'Z'; }
function updateAxis() { document.querySelector('#axisBtn').textContent = `Rotate footprint: ${axis()} ${axis() === 'X' ? '→' : '↗'}`; }
function preview() { resetColors(); if (game.phase !== 'setup' || !game.hover || game.shipIndex >= fleet.length) return; const ship = fleet[game.shipIndex]; const points = candidateCells(game.hover.x, game.hover.y, game.hover.z, ship, axis()); if (!points) return; const valid = canPlace(game.setupPlayer, game.hover.x, game.hover.y, game.hover.z, ship, axis()); for (const p of points) cells[cellIndex(p.x, p.y, p.z)].material.color.set(valid ? '#ffd166' : '#ef596f'); }
function placeShip(x, y, z) { const ship = fleet[game.shipIndex]; if (!ship) return; if (!canPlace(game.setupPlayer, x, y, z, ship, axis())) { toast('That whole ship will not fit there, or it overlaps another ship.'); return; } const shipCells = candidateCells(x, y, z, ship, axis()); game.players[game.setupPlayer].ships.push({ ...ship, cells: shipCells, hits: 0 }); drawShips(game.setupPlayer); game.shipIndex++; renderShipList(); if (game.shipIndex === fleet.length) { document.querySelector('#setupMessage').textContent = 'All ships placed! Press Ready when you are set.'; document.querySelector('#readyBtn').disabled = false; } else document.querySelector('#setupMessage').textContent = `Place ${fleet[game.shipIndex].name}. Yellow shows all occupied squares on Y1 and Y2.`; preview(); }
function addPart(group, geometry, material, pos) { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(...pos); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); }
function makeShipModel(ship) { const group = new THREE.Group(); const hull = new THREE.MeshStandardMaterial({ color: 0x354f60, roughness: 0.42, metalness: 0.16 }); const deck = new THREE.MeshStandardMaterial({ color: 0x8ba3a8, roughness: 0.5 }); const center = new THREE.Vector3(); for (const p of ship.cells) center.add(new THREE.Vector3(p.x - 4.5, worldY(p.y), p.z - 4.5)); center.multiplyScalar(1 / ship.cells.length); for (const p of ship.cells) { const x = p.x - 4.5 - center.x, y = worldY(p.y) - center.y, z = p.z - 4.5 - center.z; addPart(group, new THREE.BoxGeometry(0.78, 0.3, 0.78), hull, [x, y, z]); addPart(group, new THREE.BoxGeometry(0.58, 0.08, 0.58), deck, [x, y + 0.2, z]); } const p = ship.cells[Math.floor(ship.cells.length / 2)]; addPart(group, new THREE.BoxGeometry(0.34, 0.28, 0.34), deck, [p.x - 4.5 - center.x, worldY(p.y) - center.y + 0.33, p.z - 4.5 - center.z]); group.position.copy(center); return group; }
function clearShips() { for (const mesh of shipMeshes) board.remove(mesh); shipMeshes = []; }
function drawShips(player) { clearShips(); for (const ship of game.players[player].ships) { const model = makeShipModel(ship); board.add(model); shipMeshes.push(model); } }
function clearMarkers() { for (const marker of markers) board.remove(marker); markers = []; }
function drawShots(player) { clearMarkers(); resetColors(); const shots = game.players[player].shots; for (let y = 0; y < LEVELS; y++) for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) { const shot = shots[y][z][x]; if (!shot) continue; const cell = cells[cellIndex(x, y, z)]; cell.userData.hit = shot === 'hit'; cell.userData.miss = shot === 'miss'; cell.material.color.set(shot === 'hit' ? '#ef596f' : '#cde7f0'); const marker = new THREE.Mesh(new THREE.SphereGeometry(shot === 'hit' ? 0.29 : 0.23, 18, 18), new THREE.MeshStandardMaterial({ color: shot === 'hit' ? '#7f1d31' : '#1783b5', emissive: shot === 'hit' ? '#8f2237' : '#06394f' })); marker.position.set(x - 4.5, worldY(y) + 0.22, z - 4.5); board.add(marker); markers.push(marker); } }
function renderShipList() { const list = document.querySelector('#shipList'); list.replaceChildren(); fleet.forEach((ship, i) => { const count = ship.shape.reduce((sum, layer) => sum + layer.length, 0); const item = document.createElement('div'); item.className = `ship-chip${i < game.shipIndex ? ' done' : i === game.shipIndex ? ' active' : ''}`; item.textContent = `${i < game.shipIndex ? '✓ ' : ''}${ship.name} · ${count} squares (Y1:${ship.shape[0].length}, Y2:${ship.shape[1].length})`; list.append(item); }); document.querySelector('#setupProgress').style.setProperty('--progress', `${game.shipIndex / fleet.length * 100}%`); }
function fire(x, y, z) { if (game.phase !== 'play') return; const shots = game.players[game.player].shots; if (shots[y][z][x]) { toast('You already fired at that cube'); return; } game.phase = 'resolving'; const target = 1 - game.player; let hit = false, sunk = null; for (const ship of game.players[target].ships) if (ship.cells.some((p) => p.x === x && p.y === y && p.z === z)) { hit = true; ship.hits++; if (ship.hits === ship.cells.length) sunk = ship; break; } shots[y][z][x] = hit ? 'hit' : 'miss'; drawShots(game.player); toast(hit ? (sunk ? `Hit — ${sunk.name} sunk!` : 'Direct hit!') : 'Splash — miss'); if (game.players[target].ships.every((s) => s.hits === s.cells.length)) { window.setTimeout(endGame, 700); return; } window.setTimeout(() => showPass(target), 900); }
function showPass(player) { game.phase = 'pass'; game.pending = 'turn'; game.nextPlayer = player; document.querySelector('#gamePanel').classList.add('hidden'); document.querySelector('#passPanel').classList.remove('hidden'); document.querySelector('#passTitle').textContent = `Pass to Captain ${player + 1}`; document.querySelector('#passMessage').textContent = `Captain ${game.player + 1}, look away. Captain ${player + 1}, get ready to fire.`; clearShips(); drawShots(player); }
function startBattle() { game.phase = 'play'; game.player = 0; document.querySelector('#passPanel').classList.add('hidden'); document.querySelector('#gamePanel').classList.remove('hidden'); document.querySelector('#turnBanner').textContent = "Captain 1's turn"; document.querySelector('#gameMessage').textContent = 'Choose a cube on either level to fire at.'; clearShips(); drawShots(0); }
function endGame() { game.phase = 'end'; document.querySelector('#gamePanel').classList.add('hidden'); document.querySelector('#endPanel').classList.remove('hidden'); document.querySelector('#winnerTitle').textContent = `Captain ${game.player + 1} wins!`; }
function toast(message) { const el = document.querySelector('#toast'); el.textContent = message; el.classList.remove('hidden'); window.clearTimeout(toast.timer); toast.timer = window.setTimeout(() => el.classList.add('hidden'), 2300); }
function isConnected3D(shape) { if (!shape.length) return false; const all = shape.flatMap((layer, y) => layer.map((p) => ({ ...p, y }))); const keys = new Set(all.map((p) => key(p.x,p.y,p.z))); const seen = new Set(); const queue = [all[0]]; while (queue.length) { const p = queue.pop(), k = key(p.x,p.y,p.z); if (seen.has(k)) continue; seen.add(k); for (const [dx,dy,dz] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]) { const next = key(p.x+dx,p.y+dy,p.z+dz); if (keys.has(next) && !seen.has(next)) queue.push({x:p.x+dx,y:p.y+dy,z:p.z+dz}); } } return seen.size === keys.size; }
function renderEditor() {
  const editor = document.querySelector('#fleetEditor'); editor.replaceChildren();
  fleet.forEach((ship, index) => {
    const row = document.createElement('div'); row.className = 'fleet-row';
    const label = document.createElement('label'); label.className = 'fleet-name'; label.textContent = 'Ship name'; const input = document.createElement('input'); input.value = ship.name; input.maxLength = 20; input.setAttribute('aria-label', `Ship ${index + 1} name`); input.addEventListener('input', () => { ship.name = input.value; }); label.append(input);
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'secondary fleet-remove'; remove.textContent = 'Remove ship'; remove.addEventListener('click', () => { fleet.splice(index, 1); renderEditor(); });
    const layers = document.createElement('div'); layers.className = 'layer-shapes';
    for (let y = 0; y < LEVELS; y++) {
      const layer = document.createElement('section'); layer.className = 'layer-editor'; const heading = document.createElement('div'); heading.className = 'layer-title'; heading.textContent = `Y${y + 1} footprint · ${ship.shape[y].length} squares`;
      const grid = document.createElement('div'); grid.className = 'shape-grid'; const selected = new Set(ship.shape[y].map((p) => `${p.x},${p.z}`));
      for (let z = 0; z < EDITOR_SIZE; z++) for (let x = 0; x < EDITOR_SIZE; x++) { const k = `${x},${z}`; const tile = document.createElement('button'); tile.type = 'button'; tile.className = `shape-cell${selected.has(k) ? ' selected' : ''}`; tile.setAttribute('aria-pressed', String(selected.has(k))); tile.setAttribute('aria-label', `Y${y + 1} square ${x + 1}, ${z + 1}`); tile.addEventListener('click', () => { const next = selected.has(k) ? ship.shape[y].filter((p) => `${p.x},${p.z}` !== k) : [...ship.shape[y], {x,z}]; if (next.length && !isConnectedLayer(next)) { toast('Squares on each level must touch edge-to-edge.'); return; } ship.shape[y] = normalize(next); ship.custom = true; renderEditor(); }); grid.append(tile); }
      layer.append(heading, grid); layers.append(layer);
    }
    const note = document.createElement('small'); note.className = 'shape-note'; note.textContent = 'Draw Y1 and Y2 separately. A ship can have a different footprint, or no squares, on either level. Occupied squares across levels must connect face-to-face.';
    row.append(label, remove, layers, note); editor.append(row);
  });
}
function normalize(shape) { if (!shape.length) return []; const minX = Math.min(...shape.map((p) => p.x)), minZ = Math.min(...shape.map((p) => p.z)); return shape.map((p) => ({ x:p.x-minX, z:p.z-minZ })); }
function isConnectedLayer(shape) { if (shape.length < 2) return true; const keys = new Set(shape.map((p) => `${p.x},${p.z}`)); const seen = new Set(); const queue = [shape[0]]; while (queue.length) { const p = queue.pop(), k = `${p.x},${p.z}`; if (seen.has(k)) continue; seen.add(k); for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) { const n = `${p.x+dx},${p.z+dz}`; if (keys.has(n) && !seen.has(n)) queue.push({x:p.x+dx,z:p.z+dz}); } } return seen.size === keys.size; }
function beginSetup(nextFleet) { fleet = nextFleet.map((s) => ({...s, shape:s.shape.map((layer) => layer.map((p) => ({...p})))})); game.phase = 'setup'; game.setupPlayer = 0; game.shipIndex = 0; game.axisIndex = 0; game.players = [makePlayer(), makePlayer()]; document.querySelector('#fleetPanel').classList.add('hidden'); document.querySelector('#setupPanel').classList.remove('hidden'); document.querySelector('#setupTitle').textContent = 'Captain 1, place your ships'; document.querySelector('#setupMessage').textContent = 'Choose a starting cube. Yellow previews every occupied square on Y1 and Y2.'; document.querySelector('#readyBtn').disabled = true; renderShipList(); updateAxis(); }
function addShip(name, shape) { return { name, shape, custom:true }; }
document.querySelector('#addShipBtn').addEventListener('click', () => { if (fleet.length >= 10) { toast('A fleet can have at most 10 ships.'); return; } fleet.push(addShip(`Ship ${fleet.length+1}`, [line(3), []])); renderEditor(); });
document.querySelector('#defaultFleetBtn').addEventListener('click', () => { fleet = defaultFleet(); renderEditor(); });
document.querySelector('#startSetupBtn').addEventListener('click', () => { if (!fleet.length) { toast('Add at least one ship.'); return; } if (fleet.some((s) => !s.name.trim() || !isConnected3D(s.shape))) { toast('Give each ship a name and a connected Y1/Y2 shape.'); return; } beginSetup(fleet); });
document.querySelector('#playDefaultBtn').addEventListener('click', () => beginSetup(defaultFleet()));
document.querySelector('#axisBtn').addEventListener('click', () => { game.axisIndex = (game.axisIndex + 1) % 2; updateAxis(); preview(); });
document.querySelector('#readyBtn').addEventListener('click', () => { if (game.shipIndex !== fleet.length) return; game.phase = 'pass'; document.querySelector('#setupPanel').classList.add('hidden'); document.querySelector('#passPanel').classList.remove('hidden'); clearShips(); if (game.setupPlayer === 0) { game.pending = 'setup2'; document.querySelector('#passTitle').textContent = 'Pass to Captain 2'; document.querySelector('#passMessage').textContent = 'Captain 1, keep your ships secret. Captain 2, get ready to place yours.'; } else { game.pending = 'battle'; document.querySelector('#passTitle').textContent = 'Pass to Captain 1'; document.querySelector('#passMessage').textContent = 'Captain 2, keep your ships secret. Captain 1 will take the first turn.'; } });
document.querySelector('#passBtn').addEventListener('click', () => { document.querySelector('#passPanel').classList.add('hidden'); if (game.pending === 'setup2') { game.setupPlayer = 1; game.shipIndex = 0; game.axisIndex = 0; game.phase = 'setup'; document.querySelector('#setupPanel').classList.remove('hidden'); document.querySelector('#setupTitle').textContent = 'Captain 2, place your ships'; document.querySelector('#setupMessage').textContent = 'Choose a starting cube. Yellow previews both footprints.'; document.querySelector('#readyBtn').disabled = true; renderShipList(); updateAxis(); resetColors(); } else if (game.pending === 'battle') startBattle(); else if (game.pending === 'turn') { game.player = game.nextPlayer; game.phase = 'play'; document.querySelector('#gamePanel').classList.remove('hidden'); document.querySelector('#turnBanner').textContent = `Captain ${game.player+1}'s turn`; drawShots(game.player); } });
document.querySelector('#restartBtn').addEventListener('click', () => window.location.reload()); document.querySelector('#helpBtn').addEventListener('click', () => document.querySelector('#helpDialog').showModal());
function parseCoordinate(value) { const m = value.trim().match(/^Y([12])\s*([A-J])\s*(10|[1-9])$/i); return m ? { y:Number(m[1])-1, z:m[2].toUpperCase().charCodeAt(0)-65, x:Number(m[3])-1 } : null; }
function addCoordinate(panel, id, labelText, buttonText, action) { const form = document.createElement('form'); form.className = 'coordinate-form'; form.style.cssText = 'display:grid;gap:6px;margin:10px 0;text-align:left'; const label = document.createElement('label'); label.htmlFor=id; label.textContent=labelText; const row=document.createElement('div'); row.style.cssText='display:flex;gap:8px'; const input=document.createElement('input'); input.id=id; input.placeholder='Y1 A3'; input.style.cssText='min-width:100px;flex:1;padding:10px;border:1px solid #9bb9c8;border-radius:8px;font:inherit'; const button=document.createElement('button'); button.type='submit'; button.className='secondary'; button.textContent=buttonText; row.append(input,button); form.append(label,row); form.addEventListener('submit',(e)=>{e.preventDefault(); const p=parseCoordinate(input.value); if(!p){toast('Enter a coordinate like Y1 A3.');return;} action(p);input.select();}); panel.insertBefore(form,panel.children[1]||null); }
addCoordinate(document.querySelector('#setupPanel'),'setupCoordinate','Or enter a starting coordinate','Place ship',({x,y,z})=>{game.hover=cells[cellIndex(x,y,z)].userData;preview();placeShip(x,y,z);});
addCoordinate(document.querySelector('#gamePanel'),'fireCoordinate','Or enter a coordinate to fire at','Fire',({x,y,z})=>fire(x,y,z));
function startBattle() { game.phase='play'; game.player=0; document.querySelector('#passPanel').classList.add('hidden'); document.querySelector('#gamePanel').classList.remove('hidden'); document.querySelector('#turnBanner').textContent="Captain 1's turn"; document.querySelector('#gameMessage').textContent='Choose a cube on either level to fire at.'; clearShips(); drawShots(0); }
function showPass(player) { game.phase='pass'; game.pending='turn'; game.nextPlayer=player; document.querySelector('#gamePanel').classList.add('hidden'); document.querySelector('#passPanel').classList.remove('hidden'); document.querySelector('#passTitle').textContent=`Pass to Captain ${player+1}`; document.querySelector('#passMessage').textContent=`Captain ${game.player+1}, look away. Captain ${player+1}, get ready to fire.`; clearShips(); drawShots(player); }
function endGame() { game.phase='end'; document.querySelector('#gamePanel').classList.add('hidden'); document.querySelector('#endPanel').classList.remove('hidden'); document.querySelector('#winnerTitle').textContent=`Captain ${game.player+1} wins!`; }
function toast(message) { const el=document.querySelector('#toast');el.textContent=message;el.classList.remove('hidden');window.clearTimeout(toast.timer);toast.timer=window.setTimeout(()=>el.classList.add('hidden'),2200); }
function resize() { const rect=document.querySelector('#boardWrap').getBoundingClientRect();if(!rect.width||!rect.height)return;renderer.setSize(rect.width,rect.height,false);camera.aspect=rect.width/rect.height;camera.updateProjectionMatrix(); }
window.addEventListener('resize',resize);resize();renderEditor();renderShipList();updateAxis();
function animate(){window.requestAnimationFrame(animate);controls.update();renderer.render(scene,camera);} animate();
