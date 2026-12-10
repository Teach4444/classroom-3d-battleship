import * as THREE from 'three';

// Keep references to the active game's scene and camera so coordinate input can
// target the same board cells as the existing pointer-based game logic.
let activeScene = null;
let activeCamera = null;
const originalRender = THREE.WebGLRenderer.prototype.render;
THREE.WebGLRenderer.prototype.render = function renderWithWideLevels(scene, camera) {
  activeScene = scene;
  activeCamera = camera;
  if (!scene.userData.__fourTimesYSpacing) {
    scene.scale.y *= 4;
    scene.userData.__fourTimesYSpacing = true;
  }
  return originalRender.call(this, scene, camera);
};

const canvas = document.querySelector('#board');
const setupPanel = document.querySelector('#setupPanel');
const gamePanel = document.querySelector('#gamePanel');
const toast = (message) => {
  const element = document.querySelector('#toast');
  if (!element) return;
  element.textContent = message;
  element.classList.remove('hidden');
  window.clearTimeout(toast.timer);
  toast.timer = window.setTimeout(() => element.classList.add('hidden'), 2200);
};

function addCoordinateForm(panel, id, labelText, buttonText) {
  if (!panel || document.getElementById(id)) return;
  const form = document.createElement('form');
  form.className = 'coordinate-form';
  form.style.cssText = 'display:grid;gap:6px;margin:10px 0;text-align:left';

  const label = document.createElement('label');
  label.htmlFor = id;
  label.textContent = labelText;

  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';

  const input = document.createElement('input');
  input.id = id;
  input.type = 'text';
  input.placeholder = 'Y1 A3';
  input.autocomplete = 'off';
  input.setAttribute('aria-label', `${labelText}; format Y1 A3`);
  input.style.cssText = 'min-width:110px;flex:1;padding:10px;border:1px solid #9bb9c8;border-radius:8px;font:inherit';

  const button = document.createElement('button');
  button.type = 'submit';
  button.className = 'secondary';
  button.textContent = buttonText;
  row.append(input, button);

  const help = document.createElement('small');
  help.textContent = 'Format: level Y1 or Y2, row A–J, column 1–10 (example: Y1 A3).';
  form.append(label, row, help);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const match = input.value.trim().match(/^Y([12])\s*([A-J])\s*(10|[1-9])$/i);
    if (!match) {
      toast('Enter a coordinate like Y1 A3.');
      input.focus();
      return;
    }
    if (!activeScene || !activeCamera || !canvas) {
      toast('The board is still loading. Try again in a moment.');
      return;
    }

    const y = Number(match[1]) - 1;
    const z = match[2].toUpperCase().charCodeAt(0) - 65;
    const x = Number(match[3]) - 1;
    let targetCell = null;
    activeScene.traverse((object) => {
      const data = object.userData;
      if (object.isMesh && data && data.x === x && data.y === y && data.z === z) targetCell = object;
    });
    if (!targetCell) {
      toast('Could not find that board tile.');
      return;
    }

    targetCell.updateWorldMatrix(true, false);
    const projected = targetCell.getWorldPosition(new THREE.Vector3()).project(activeCamera);
    const rect = canvas.getBoundingClientRect();
    const clientX = rect.left + ((projected.x + 1) / 2) * rect.width;
    const clientY = rect.top + ((1 - projected.y) / 2) * rect.height;

    // The active game already handles pointer movement and clicks; synthesize
    // those events at the requested cell so its custom fleet logic is retained.
    canvas.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX, clientY }));
    canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX, clientY }));
    input.select();
  });
  panel.insertBefore(form, panel.children[1] || null);
}

addCoordinateForm(setupPanel, 'setupCoordinate', 'Or enter a starting coordinate', 'Place ship');
addCoordinateForm(gamePanel, 'fireCoordinate', 'Or enter a coordinate to fire at', 'Fire');

// Real board clicks only orbit/inspect; coordinate-generated clicks continue
// through to the active game's existing placement/fire handler.
if (canvas) {
  canvas.addEventListener('click', (event) => {
    if (!event.isTrusted) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
}
