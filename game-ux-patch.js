import * as THREE from 'three';

// The current page loads layered-custom-game.js. Scale the rendered board vertically
// so its two levels are visibly separated without changing the game module itself.
const originalRender = THREE.WebGLRenderer.prototype.render;
THREE.WebGLRenderer.prototype.render = function renderWithSeparatedLevels(scene, camera) {
  if (!scene.userData.levelSpacingAdjusted) {
    scene.scale.y *= 4;
    scene.userData.levelSpacingAdjusted = true;
  }
  return originalRender.call(this, scene, camera);
};

// Ignore board clicks; ship placement and firing are coordinate-entry only.
document.addEventListener('click', (event) => {
  if (event.target.closest('#board')) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}, true);
