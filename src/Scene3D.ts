import * as THREE from 'three';
import type { Route, Theme } from './journey';
import { trackX } from './scene/track';
import { buildExpressTrain } from './scene/trainBuilder';
import { buildWorld, routePalettes } from './scene/worldBuilder';

export type CameraMode = 'exterior' | 'window' | 'aerial';

export type WorldState = {
  route: Route;
  paused: boolean;
  arrived: boolean;
  seatTheme: Theme;
  seed: number;
  boarded: boolean;
  cameraMode: CameraMode;
  previewProgress: number | null;
  lanternTrigger: number;
};

export function createWorld(canvas: HTMLCanvasElement, getState: () => WorldState) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  const gl = renderer.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const glRendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
  const isSoftwareGl = /swiftshader|llvmpipe|software/i.test(glRendererStr);
  const maxDpr = (w: number) => (isSoftwareGl ? 0.72 : Math.min(devicePixelRatio, w < 741 ? 1.15 : 1.35));
  renderer.setPixelRatio(maxDpr(innerWidth));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.24;

  const initialState = getState();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(routePalettes[initialState.route].skyTop);
  scene.fog = new THREE.FogExp2(routePalettes[initialState.route].fog, 0.0085);

  const camera = new THREE.PerspectiveCamera(48, 1, 0.15, 320);
  camera.position.set(23, 7.2, 16);

  const hemi = new THREE.HemisphereLight('#a8d4ec', '#162730', 2.05);
  scene.add(hemi);
  const moonlight = new THREE.DirectionalLight('#bfdcf0', 2.8);
  moonlight.position.set(-48, 52, -32);
  scene.add(moonlight);
  const rimWarm = new THREE.DirectionalLight('#f2b676', 0.9);
  rimWarm.position.set(30, 14, 24);
  scene.add(rimWarm);

  const train = buildExpressTrain(initialState.seatTheme);
  scene.add(train.root);
  const world = buildWorld(scene, initialState.seed, initialState.route);

  let raf = 0;
  let softTimer: ReturnType<typeof setTimeout> | null = null;
  let last = 0;
  let time = 0;
  let travel = 42;
  let speed = initialState.arrived ? 0 : 16;
  let wheelAngle = 0;
  let zoom = initialState.boarded ? 1 : 0;
  let stationZ: number | null = initialState.arrived ? -4.0 : null;
  let stationWorldU: number | null = initialState.arrived ? travel - 4.0 : null;
  let wasArrived = initialState.arrived;
  let wasApproach = false;
  let lastLanternTrigger = initialState.lanternTrigger;
  let dirty = true;
  let previousSignature = '';

  const pointer = new THREE.Vector2();
  const smoothPointer = new THREE.Vector2();
  const onPointer = (e: PointerEvent) => {
    pointer.set((e.clientX / innerWidth - 0.5) * 2, (e.clientY / innerHeight - 0.5) * 2);
  };
  window.addEventListener('pointermove', onPointer, { passive: true });

  const desiredCamPos = new THREE.Vector3();
  const desiredLookAt = new THREE.Vector3();
  const currentCamPos = new THREE.Vector3(23, 7.2, 16);
  const currentLookAt = new THREE.Vector3(-4, 2.0, 0);
  const chimneyWorldPos = new THREE.Vector3();
  const coach1CamWorld = new THREE.Vector3();
  const coach1LookWorld = new THREE.Vector3();
  let camInitialized = false;
  let lastCameraMode: CameraMode = initialState.cameraMode;
  let contextLost = false;

  const stepAndRender = (dt: number) => {
    if (contextLost || gl.isContextLost()) return;
    const s = getState();
    const windowMode = s.cameraMode === 'window';
    if (!s.paused) {
      time += dt;
    }

    if (s.lanternTrigger !== lastLanternTrigger) {
      lastLanternTrigger = s.lanternTrigger;
      const coachPos = train.cars[2].group.position;
      world.spawnWishLanterns(coachPos, 5, windowMode);
    }

    const inPreviewApproach = s.previewProgress !== null && s.previewProgress >= 38 && !s.arrived;

    // Lock station in world U-space when preview approach begins, and keep synced if clock jumps
    if (inPreviewApproach) {
      const p = Math.min(1, Math.max(0, ((s.previewProgress ?? 38) - 38) / 7));
      const expectedZ = -4.0 + 70 * (1 - p) * (1 - p);
      if (!wasApproach || stationWorldU === null) {
        stationWorldU = travel + expectedZ;
      } else {
        const curZ = stationWorldU - travel;
        if (Math.abs(curZ - expectedZ) > 3.5) {
          travel += curZ - expectedZ;
        }
      }
    }
    wasApproach = inPreviewApproach;

    if (s.arrived && !wasArrived) {
      if (s.paused || s.previewProgress !== null) {
        if (stationWorldU !== null) {
          const remaining = stationWorldU - travel - -4.0;
          if (remaining > 0) travel += remaining;
        }
        stationZ = -4.0;
        stationWorldU = travel - 4.0;
        speed = 0;
      } else if (stationZ === null) {
        stationZ = 24;
        stationWorldU = travel + 24;
      }
      const coachPos = train.cars[2].group.position;
      world.spawnWishLanterns(coachPos, 6, windowMode);
    }
    if (!s.arrived && wasArrived) {
      if (stationZ === null) {
        stationZ = -4.0;
        stationWorldU = travel - 4.0;
      }
    }
    wasArrived = s.arrived;

    if (inPreviewApproach && s.previewProgress !== null) {
      const p = Math.min(1, Math.max(0, (s.previewProgress - 38) / 7));
      const targetS = 20 * (1 - p);
      speed = s.paused ? 0 : targetS;
      if (!s.paused) {
        travel += speed * dt;
      }
      if (stationWorldU !== null) {
        stationZ = stationWorldU - travel;
      }
    } else if (s.arrived) {
      if (stationZ === null) {
        stationZ = -4.0;
        stationWorldU = travel - 4.0;
      }
      if (stationZ > -4.0 && !s.paused) {
        const distLeft = stationZ - -4.0;
        const targetS = Math.min(14, Math.max(1.8, distLeft * 0.85));
        speed = THREE.MathUtils.lerp(speed, targetS, Math.min(1, dt * 4.5));
        const step = Math.min(distLeft, speed * dt);
        travel += step;
        stationZ -= step;
        if (stationZ <= -3.99) {
          stationZ = -4.0;
          speed = 0;
        }
      } else {
        stationZ = -4.0;
        speed = 0;
      }
    } else {
      const cruise = s.boarded ? 20.5 : 16.5;
      const targetS = s.paused ? 0 : cruise;
      speed = THREE.MathUtils.lerp(speed, targetS, s.paused ? 1 : Math.min(1, dt * 1.8));
      if (!s.paused) {
        travel += speed * dt;
        if (stationZ !== null) {
          stationZ -= speed * dt;
          if (stationZ < -145) {
            stationZ = null;
            stationWorldU = null;
          }
        }
      }
    }

    if (!s.paused) {
      wheelAngle -= (speed * dt) / 0.72;
    }

    for (const car of train.cars) {
      const z = car.zOffset;
      const xF = trackX(z + car.halfBase + travel);
      const xR = trackX(z - car.halfBase + travel);
      car.group.position.set((xF + xR) * 0.5, 0, z);
      car.group.rotation.y = Math.atan2(xF - xR, 2 * car.halfBase);
      if (!s.paused && speed > 0.2) {
        car.group.position.y = Math.sin(time * 11 + z * 0.4) * 0.014 * Math.min(1, speed / 14);
      }
    }

    train.updateAnimation(wheelAngle, time, dt, s.paused, s.route === 'rain', s.seatTheme, windowMode);
    train.root.updateMatrixWorld(true);
    train.chimneyAnchor.getWorldPosition(chimneyWorldPos);

    world.update({
      travel,
      speed,
      time,
      dt,
      route: s.route,
      paused: s.paused,
      arrived: s.arrived,
      stationZ,
      chimneyWorldPos,
    });

    smoothPointer.lerp(s.paused ? new THREE.Vector2(0, 0) : pointer, s.paused ? 1 : Math.min(1, dt * 4));
    zoom = THREE.MathUtils.lerp(zoom, s.boarded ? 1 : 0, s.paused ? 1 : Math.min(1, dt * 2.2));
    const portrait = camera.aspect < 0.85;
    const xCenter = trackX(travel);

    const targetFov = windowMode ? (portrait ? 56 : 48) : portrait ? 54 : 46;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, s.paused ? 1 : Math.min(1, dt * 4));
      camera.updateProjectionMatrix();
    }

    if (windowMode) {
      const coach1 = train.cars[2].group;
      coach1CamWorld.set(portrait ? 0.46 : 0.34 + smoothPointer.x * 0.05, 2.54 - smoothPointer.y * 0.03, -0.04);
      coach1LookWorld.set(-16.0, portrait ? 2.34 : 2.42, 0.9 - smoothPointer.x * 0.55);
      coach1.localToWorld(coach1CamWorld);
      coach1.localToWorld(coach1LookWorld);
      desiredCamPos.copy(coach1CamWorld);
      desiredLookAt.copy(coach1LookWorld);
    } else if (s.cameraMode === 'aerial') {
      const orbit = time * 0.11;
      desiredCamPos.set(
        xCenter + (portrait ? 27 : 30) * Math.cos(orbit * 0.4),
        portrait ? 16.5 : 14.5,
        18 + Math.sin(orbit * 0.5) * 14,
      );
      desiredLookAt.set(xCenter, 1.8, -4.5);
    } else {
      if (portrait) {
        desiredCamPos.set(
          xCenter + 24.5 - zoom * 2.5 + smoothPointer.x * 0.8,
          10.2 - zoom * 0.9 + smoothPointer.y * 0.35,
          30.5 - zoom * 3.0,
        );
        desiredLookAt.set(trackX(travel + 1.2) - 0.6, 1.0, 1.0);
      } else {
        desiredCamPos.set(
          xCenter + 23.5 - zoom * 4.0 + smoothPointer.x * 1.1,
          7.3 - zoom * 1.2 + smoothPointer.y * 0.4,
          16.5 - zoom * 2.2,
        );
        desiredLookAt.set(trackX(travel + 1.0) - (s.boarded ? 1.5 : 4.2), 2.1, 0.5);
      }
    }

    const switchingSnap = s.cameraMode !== lastCameraMode && (windowMode || lastCameraMode === 'window');
    lastCameraMode = s.cameraMode;
    if (!camInitialized || s.paused || switchingSnap) {
      currentCamPos.copy(desiredCamPos);
      currentLookAt.copy(desiredLookAt);
      camInitialized = true;
    } else {
      const camLerp = windowMode ? 1 : Math.min(1, dt * 4.5);
      currentCamPos.lerp(desiredCamPos, camLerp);
      currentLookAt.lerp(desiredLookAt, camLerp);
    }

    camera.position.copy(currentCamPos);
    camera.lookAt(currentLookAt);
    renderer.render(scene, camera);
  };

  const resize = () => {
    if (contextLost || gl.isContextLost()) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    renderer.setPixelRatio(maxDpr(w));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    dirty = true;
    stepAndRender(0);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  canvas.dataset.worldReady = '1';

  const scheduleNext = () => {
    if (contextLost) return;
    if (isSoftwareGl) {
      softTimer = setTimeout(() => {
        softTimer = null;
        if (!document.hidden && !contextLost) raf = requestAnimationFrame(draw);
      }, 90);
    } else {
      raf = requestAnimationFrame(draw);
    }
  };

  const draw = (stamp: number) => {
    if (contextLost || gl.isContextLost()) return;
    const s = getState();
    const signature = `${s.route}-${s.arrived}-${s.seatTheme}-${s.boarded}-${s.cameraMode}-${s.previewProgress ?? 'real'}-${s.lanternTrigger}`;
    if (s.paused && !dirty && signature === previousSignature) {
      last = stamp;
      scheduleNext();
      return;
    }

    const dt = last ? Math.max(0, Math.min((stamp - last) / 1000, 0.05)) : 0.016;
    last = stamp;
    previousSignature = signature;
    dirty = false;

    stepAndRender(dt);
    scheduleNext();
  };

  const visible = () => {
    if (contextLost || gl.isContextLost()) return;
    last = 0;
    if (softTimer !== null) {
      clearTimeout(softTimer);
      softTimer = null;
    }
    cancelAnimationFrame(raf);
    if (!document.hidden) {
      dirty = true;
      raf = requestAnimationFrame(draw);
    }
  };
  document.addEventListener('visibilitychange', visible);
  raf = requestAnimationFrame(draw);

  const loss = (e: Event) => {
    e.preventDefault();
    contextLost = true;
    cancelAnimationFrame(raf);
    if (softTimer !== null) {
      clearTimeout(softTimer);
      softTimer = null;
    }
  };
  canvas.addEventListener('webglcontextlost', loss);

  return () => {
    delete canvas.dataset.worldReady;
    cancelAnimationFrame(raf);
    if (softTimer !== null) clearTimeout(softTimer);
    observer.disconnect();
    window.removeEventListener('pointermove', onPointer);
    document.removeEventListener('visibilitychange', visible);
    canvas.removeEventListener('webglcontextlost', loss);
    train.dispose();
    world.dispose();
    renderer.dispose();
  };
}
