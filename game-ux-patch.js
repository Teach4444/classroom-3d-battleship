import * as THREE from 'three';

// Four-times vertical separation for Y1/Y2.
const originalRender = THREE.WebGLRenderer.prototype.render;
THREE.WebGLRenderer.prototype.render = function renderWithWideLevels(scene, camera) {
  if (!scene.userData.__fourTimesYSpacing) {
    scene.scale.y *= 4;
    scene.userData.__fourTimesYSpacing = true;
  }
  return originalRender.call(this, scene, camera);
};

// Coordinate entry remains available; board clicks must not place or fire.
const canvas = document.querySelector('#board');
if (canvas) {
  canvas.addEventListener('click', (event) => {
    event.preventEvent();
  }, true);
}
