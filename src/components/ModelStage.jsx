import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

let sharedLoader = null;
function getLoader() {
  if (!sharedLoader) sharedLoader = new GLTFLoader();
  return sharedLoader;
}

function disposeObject(root) {
  if (!root) return;
  root.traverse((node) => {
    if (!node.isMesh) return;
    node.geometry?.dispose();
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      if (!material) continue;
      for (const value of Object.values(material)) {
        if (value && value.isTexture) value.dispose();
      }
      material.dispose();
    }
  });
}

function parseDegrees(value, fallback) {
  const number = parseFloat(String(value));
  return Number.isFinite(number) ? number : fallback;
}

/**
 * A small turntable viewer for GLB files.
 * - Non-interactive stages (cards) spin slowly by themselves.
 * - Interactive stages (hero, detail, upload preview) let you drag to orbit,
 *   pinch or scroll to zoom, and resume the spin after a short pause.
 */
export default function ModelStage({
  src,
  alt,
  interactive = false,
  autoRotate = true,
  exposure = 1.15,
  fieldOfView = '30deg',
  rotationPerSecond = '16deg',
  className = '',
}) {
  const stageRef = useRef(null);
  const mountRef = useRef(null);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    const stage = stageRef.current;
    const mount = mountRef.current;
    if (!stage || !mount || !src) return undefined;

    setStatus('loading');

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setStatus('error');
      return undefined;
    }

    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, interactive ? 2 : 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping ?? THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02 * exposure;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = renderer.domElement;
    canvas.className = 'model-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    mount.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(parseDegrees(fieldOfView, 30), 1, 0.05, 200);
    const pivot = new THREE.Group();
    scene.add(pivot);

    // Soft studio lighting: a room environment plus a few shaped lights.
    const pmrem = new THREE.PMREMGenerator(renderer);
    let envTarget = null;
    try {
      const room = new RoomEnvironment();
      envTarget = pmrem.fromScene(room, 0.04);
      scene.environment = envTarget.texture;
      scene.environmentIntensity = 0.85;
      room.dispose();
    } catch {
      // The direct lights below still give a usable preview.
    }
    pmrem.dispose();

    const keyLight = new THREE.DirectionalLight(0xfff8ef, 2.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.radius = 6;
    keyLight.shadow.bias = -0.0006;
    scene.add(keyLight);
    scene.add(keyLight.target);

    const fillLight = new THREE.DirectionalLight(0xffe8d6, 0.65);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xdbe6ff, 0.9);
    scene.add(rimLight);

    // A soft contact shadow on an invisible floor.
    const shadowMaterial = new THREE.ShadowMaterial({
      color: 0x1a1612,
      opacity: 0.19,
      transparent: true,
    });
    const shadowFloor = new THREE.Mesh(new THREE.CircleGeometry(1, 48), shadowMaterial);
    shadowFloor.rotation.x = -Math.PI / 2;
    shadowFloor.receiveShadow = true;
    shadowFloor.visible = false;
    scene.add(shadowFloor);

    const elevation = THREE.MathUtils.degToRad(9);
    const spinSpeed = THREE.MathUtils.degToRad(parseDegrees(rotationPerSecond, 16));
    const rotateSensitivity = 0.0085;
    let radius = 1;
    let baseDistance = 5;
    let zoomFactor = 1;

    function updateCamera() {
      const verticalFov = THREE.MathUtils.degToRad(camera.fov);
      const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * camera.aspect);
      const fitFov = Math.min(verticalFov, horizontalFov);
      baseDistance = (radius / Math.max(Math.sin(fitFov / 2), 0.05)) * 1.06;
      const distance = baseDistance * zoomFactor;
      camera.position.set(0, Math.sin(elevation) * distance, Math.cos(elevation) * distance);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
    }

    function resize() {
      const width = stage.clientWidth;
      const height = stage.clientHeight;
      if (width === 0 || height === 0) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      updateCamera();
    }

    let loadedModel = null;
    let disposed = false;
    let rafId = 0;
    let lastFrame = performance.now();
    let lastInteract = 0;
    let inView = true;
    let velocity = 0;
    let isDragging = false;
    let lastMoveTime = 0;
    let pinchStart = 0;
    let zoomAtPinch = 1;
    const pointers = new Map();

    const resumeDelay = interactive ? 2600 : 0;

    function markInteraction() {
      lastInteract = performance.now();
    }

    function pauseSpin(ms = 3500) {
      lastInteract = performance.now() + ms;
    }

    function pointerDistance() {
      const points = Array.from(pointers.values());
      return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    }

    function onPointerDown(event) {
      if (!interactive || event.button > 0) return;
      event.preventDefault();
      canvas.setPointerCapture?.(event.pointerId);
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 1) {
        isDragging = true;
        velocity = 0;
        lastMoveTime = performance.now();
        canvas.classList.add('is-dragging');
      } else if (pointers.size === 2) {
        isDragging = false;
        pinchStart = pointerDistance();
        zoomAtPinch = zoomFactor;
      }
      pauseSpin();
    }

    function onPointerMove(event) {
      if (!interactive || !pointers.has(event.pointerId)) return;
      const previous = pointers.get(event.pointerId);
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

      if (pointers.size === 1) {
        const now = performance.now();
        const deltaSeconds = Math.max((now - lastMoveTime) / 1000, 0.008);
        const deltaX = event.clientX - previous.x;
        const step = deltaX * rotateSensitivity;
        pivot.rotation.y += step;
        velocity = THREE.MathUtils.clamp(step / deltaSeconds, -7, 7);
        lastMoveTime = now;
      } else if (pointers.size === 2 && pinchStart > 0) {
        const distance = Math.max(pointerDistance(), 1);
        zoomFactor = THREE.MathUtils.clamp(zoomAtPinch * (distance / pinchStart), 0.55, 1.55);
        updateCamera();
      }
      pauseSpin();
    }

    function onPointerEnd(event) {
      if (!interactive || !pointers.has(event.pointerId)) return;
      pointers.delete(event.pointerId);
      if (pointers.size === 0) {
        isDragging = false;
        canvas.classList.remove('is-dragging');
        pauseSpin(resumeDelay);
      } else if (pointers.size === 1) {
        lastMoveTime = performance.now();
        pinchStart = 0;
      }
    }

    function onWheel(event) {
      if (!interactive) return;
      event.preventDefault();
      zoomFactor = THREE.MathUtils.clamp(zoomFactor * (1 + event.deltaY * 0.0012), 0.55, 1.55);
      updateCamera();
      pauseSpin(resumeDelay);
    }

    function onDragStart(event) {
      event.preventDefault();
    }

    if (interactive) {
      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerup', onPointerEnd);
      canvas.addEventListener('pointercancel', onPointerEnd);
      canvas.addEventListener('lostpointercapture', onPointerEnd);
      canvas.addEventListener('wheel', onWheel, { passive: false });
      canvas.addEventListener('dragstart', onDragStart);
    }

    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(stage);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        inView = entries.some((entry) => entry.isIntersecting);
      },
      { rootMargin: '80px' },
    );
    intersectionObserver.observe(stage);

    function renderFrame(now) {
      rafId = requestAnimationFrame(renderFrame);
      const delta = Math.min((now - lastFrame) / 1000, 0.05);
      lastFrame = now;
      if (!loadedModel || !inView) return;
      // Pause background stages while a modal is open; modal stages keep moving.
      if (document.body.classList.contains('modal-open') && !stage.closest('.modal-backdrop')) return;

      if (!isDragging && Math.abs(velocity) > 0.002) {
        pivot.rotation.y += velocity * delta;
        velocity *= Math.exp(-delta * 4.2);
      } else if (!isDragging) {
        velocity = 0;
      }

      if (autoRotate && !isDragging && now >= lastInteract) {
        pivot.rotation.y += spinSpeed * delta;
      }

      renderer.render(scene, camera);
    }

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(renderFrame);

    getLoader().load(
      src,
      (gltf) => {
        if (disposed) {
          disposeObject(gltf.scene);
          return;
        }

        const model = gltf.scene;
        model.traverse((node) => {
          if (!node.isMesh) return;
          node.castShadow = true;
          const materials = Array.isArray(node.material) ? node.material : [node.material];
          for (const material of materials) {
            if (material && 'envMapIntensity' in material) material.envMapIntensity = 1;
          }
        });

        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        model.position.sub(center);

        pivot.add(model);
        loadedModel = model;
        pivot.rotation.y = 0.32;

        radius = Math.max(size.length() / 2, 0.02);
        const floorY = box.min.y - center.y - 0.01;

        shadowFloor.position.y = floorY;
        const floorSize = Math.max(size.x, size.z) * 1.35;
        shadowFloor.scale.set(floorSize, floorSize, 1);
        shadowFloor.visible = true;

        keyLight.position.set(radius * 1.9, radius * 5.6, radius * 3.6);
        keyLight.target.position.set(0, floorY, 0);
        keyLight.target.updateMatrixWorld();
        keyLight.shadow.camera.left = -radius * 2.2;
        keyLight.shadow.camera.right = radius * 2.2;
        keyLight.shadow.camera.top = radius * 2.4;
        keyLight.shadow.camera.bottom = -radius * 2.2;
        keyLight.shadow.camera.near = 0.05;
        keyLight.shadow.camera.far = radius * 16;
        keyLight.shadow.camera.updateProjectionMatrix();
        keyLight.shadow.normalBias = radius * 0.018;
        keyLight.shadow.needsUpdate = true;

        fillLight.position.set(-radius * 3.6, radius * 2, radius * 2.2);
        rimLight.position.set(-radius * 2, radius * 3.6, -radius * 4.4);

        updateCamera();
        lastFrame = performance.now();
        setStatus('ready');
      },
      undefined,
      () => {
        if (!disposed) setStatus('error');
      },
    );

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();

      if (interactive) {
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', onPointerEnd);
        canvas.removeEventListener('pointercancel', onPointerEnd);
        canvas.removeEventListener('lostpointercapture', onPointerEnd);
        canvas.removeEventListener('wheel', onWheel);
        canvas.removeEventListener('dragstart', onDragStart);
      }

      if (loadedModel) {
        pivot.remove(loadedModel);
        disposeObject(loadedModel);
      }
      shadowFloor.geometry.dispose();
      shadowMaterial.dispose();
      envTarget?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    };
  }, [src, interactive, autoRotate, exposure, fieldOfView, rotationPerSecond]);

  return (
    <div
      ref={stageRef}
      className={`model-stage ${interactive ? 'is-interactive' : ''} ${status === 'ready' ? 'is-ready' : ''} ${className}`.trim()}
      role="img"
      aria-label={alt}
    >
      <div className="model-mount" ref={mountRef} />
      {status === 'loading' && <span className="model-loader" aria-hidden="true" />}
      {status === 'error' && <span className="model-fallback">3D preview unavailable</span>}
    </div>
  );
}
