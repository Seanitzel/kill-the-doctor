import * as THREE from 'three';
import {frameCorners} from 'three/addons/utils/CameraUtils.js';

let reflecting = false;

export function mirrorRenderSize(width, height, coarse = false) {
  const limit = coarse ? 768 : 2048;
  const scale = Math.min(1, limit / Math.max(width || 1, height || 1));
  return {
    width: Math.max(64, Math.round((width || 1) * scale)),
    height: Math.max(64, Math.round((height || 1) * scale)),
  };
}

export function bathroomMirror(width = 1.16, height = 1.04) {
  const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer:coarse)').matches;
  const target = new THREE.WebGLRenderTarget(64, 64, {type: THREE.HalfFloatType, samples: 0});
  const material = new THREE.ShaderMaterial({
    uniforms: {reflection: {value: target.texture}, ready: {value: false}},
    vertexShader: `
      varying vec2 mirrorUv;
      void main() {
        mirrorUv = vec2(1.0 - uv.x, uv.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D reflection;
      uniform bool ready;
      varying vec2 mirrorUv;
      void main() {
        vec3 color = ready ? .98 * texture2D(reflection, mirrorUv).rgb : vec3(.24, .29, .32);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mirror = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  const virtual = mirror.camera = new THREE.PerspectiveCamera();
  virtual.userData.ktdReflection = true;
  mirror.name = 'Working bathroom mirror';
  mirror.userData.reflection = true;
  mirror.getRenderTarget = () => target;

  const center = new THREE.Vector3(), normal = new THREE.Vector3(), eye = new THREE.Vector3();
  const bottomLeft = new THREE.Vector3(), bottomRight = new THREE.Vector3(), topLeft = new THREE.Vector3();
  let nextAt = 0, lastSeen = -Infinity, disposed = false;
  mirror.onBeforeRender = (renderer, scene, camera) => {
    if (disposed || reflecting || camera.userData.ktdReflection) return;
    center.setFromMatrixPosition(mirror.matrixWorld);
    normal.set(0, 0, 1).transformDirection(mirror.matrixWorld);
    eye.setFromMatrixPosition(camera.matrixWorld);
    const perpendicular = normal.dot(virtual.position.copy(eye).sub(center));
    if (perpendicular <= 0) return;
    const now = performance.now();
    lastSeen = now;
    if (material.uniforms.ready.value && now < nextAt) return;

    // Render exactly the area seen through the mirror, even at an oblique angle.
    // The reflected camera's right points toward the mirror's local left.
    bottomLeft.set(width / 2, -height / 2, 0).applyMatrix4(mirror.matrixWorld);
    bottomRight.set(-width / 2, -height / 2, 0).applyMatrix4(mirror.matrixWorld);
    topLeft.set(width / 2, height / 2, 0).applyMatrix4(mirror.matrixWorld);
    const distance = Math.max(.015, perpendicular);
    virtual.position.copy(eye).addScaledVector(normal, -(perpendicular + distance));
    virtual.near = distance;
    virtual.far = Math.max(distance + 1, camera.far);
    virtual.layers.mask = camera.layers.mask;
    frameCorners(virtual, bottomLeft, bottomRight, topLeft);

    const nearby = eye.distanceToSquared(center) < 25;
    const density = nearby ? (coarse ? 340 : 620) : 150;
    const size = mirrorRenderSize(width * density, height * density, coarse);
    if (target.width !== size.width || target.height !== size.height) {
      target.texture.type = renderer.extensions?.has('EXT_color_buffer_float') === false
        ? THREE.UnsignedByteType : THREE.HalfFloatType;
      target.setSize(size.width, size.height);
    }

    const previous = renderer.getRenderTarget();
    const xr = renderer.xr.enabled, shadows = renderer.shadowMap.autoUpdate;
    mirror.visible = false;
    reflecting = true;
    try {
      renderer.xr.enabled = false;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(target);
      renderer.state.buffers.depth.setMask(true);
      if (!renderer.autoClear) renderer.clear();
      renderer.render(scene, virtual);
      material.uniforms.ready.value = true;
      nextAt = now + (nearby ? 1000 / (coarse ? 18 : 30) : 100);
    } finally {
      renderer.setRenderTarget(previous);
      if (camera.viewport) renderer.state.viewport(camera.viewport);
      renderer.xr.enabled = xr;
      renderer.shadowMap.autoUpdate = shadows;
      reflecting = false;
      mirror.visible = true;
    }
  };

  mirror.userData.trimReflection = inactive => {
    if (target.width <= 64 && target.height <= 64) return;
    if (!inactive && performance.now() - lastSeen < 2500) return;
    target.setSize(64, 64);
    material.uniforms.ready.value = false;
  };
  mirror.dispose = () => {
    if (disposed) return;
    disposed = true;
    mirror.removeFromParent();
    target.dispose();
    mirror.geometry.dispose();
    material.dispose();
  };
  return mirror;
}

export function trimMirrorMemory(hospitals = [], floor = 0) {
  for (const [id, hospital] of hospitals.entries()) {
    for (const bath of hospital?.bathrooms || []) {
      for (const mirror of bath.mirrors || []) mirror.userData.trimReflection(id !== floor);
    }
  }
}
