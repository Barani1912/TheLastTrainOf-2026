import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Route, Theme } from './journey';
import { terrainHeight, trackAngle, trackX, wrapU } from './scene/track';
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
  onFireworkBurst?: () => void;
};

export function createWorld(canvas: HTMLCanvasElement, getState: () => WorldState) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  const gl = renderer.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const glRendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
  const isSoftwareGl = /swiftshader|llvmpipe|software/i.test(glRendererStr);
  const maxDpr = (w: number) => (isSoftwareGl ? 0.72 : Math.min(devicePixelRatio, w < 741 ? 1.5 : 1.75));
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

  // Free 360° camera orbit controls (enabled ONLY once arrived at Station 2027 in Exterior/Aerial modes)
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.rotateSpeed = 0.65;
  controls.zoomSpeed = 0.85;
  controls.minDistance = 14;
  controls.maxDistance = 115;
  controls.minPolarAngle = 0.08;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.enabled = false;
  let orbitSeededKey = '';

  // Drag-to-look offsets for Window seat when arrived at Station 2027
  let winDragActive = false;
  let winDragX = 0;
  let winDragY = 0;
  let winYaw = 0;
  let winPitch = 0;
  const onWinDown = (e: PointerEvent) => {
    const s = getState();
    if (!s.arrived || s.cameraMode !== 'window') return;
    winDragActive = true;
    winDragX = e.clientX;
    winDragY = e.clientY;
  };
  const onWinMove = (e: PointerEvent) => {
    if (!winDragActive) return;
    const dx = e.clientX - winDragX;
    const dy = e.clientY - winDragY;
    winDragX = e.clientX;
    winDragY = e.clientY;
    winYaw = THREE.MathUtils.clamp(winYaw - dx * 0.0045, -1.05, 1.05);
    winPitch = THREE.MathUtils.clamp(winPitch + dy * 0.0035, -0.35, 0.68);
    dirty = true;
  };
  const onWinUp = () => {
    winDragActive = false;
  };
  canvas.addEventListener('pointerdown', onWinDown);
  window.addEventListener('pointermove', onWinMove, { passive: true });
  window.addEventListener('pointerup', onWinUp);
  window.addEventListener('pointercancel', onWinUp);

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
  const world = buildWorld(scene, initialState.seed, initialState.route, () => getState().onFireworkBurst?.());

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
  const zeroPointer = new THREE.Vector2(0, 0);
  const onPointer = (e: PointerEvent) => {
    pointer.set((e.clientX / innerWidth - 0.5) * 2, (e.clientY / innerHeight - 0.5) * 2);
  };
  window.addEventListener('pointermove', onPointer, { passive: true });

  const pickDryArrivalDist = (curTravel: number) => {
    const u = wrapU(curTravel);
    const inViaductZone = (pos: number) => pos >= 82 && pos <= 190;
    if (!inViaductZone(wrapU(u + 64))) return 64;
    const dAfter = wrapU(194 - u);
    if (dAfter >= 36 && dAfter <= 154 && !inViaductZone(wrapU(u + dAfter))) return dAfter;
    const dBefore = wrapU(78 - u);
    if (dBefore >= 36 && dBefore <= 154 && !inViaductZone(wrapU(u + dBefore))) return dBefore;
    return 64;
  };

  const desiredCamPos = new THREE.Vector3();
  const desiredLookAt = new THREE.Vector3();
  const arrCamPos = new THREE.Vector3();
  const arrLookAt = new THREE.Vector3();
  const currentCamPos = new THREE.Vector3(23, 7.2, 16);
  const currentLookAt = new THREE.Vector3(-4, 2.0, 0);
  const chimneyWorldPos = new THREE.Vector3();
  const coach1CamWorld = new THREE.Vector3();
  const coach1LookWorld = new THREE.Vector3();
  let camInitialized = false;
  let lastCameraMode: CameraMode = initialState.cameraMode;
  let arrivalBlend = initialState.arrived ? 1 : 0;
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

    const inPreviewApproach = s.previewProgress !== null && s.previewProgress >= 36 && !s.arrived;

    // Lock station in world U-space when preview approach begins, and keep synced if clock jumps
    if (inPreviewApproach) {
      const p = Math.min(1, Math.max(0, ((s.previewProgress ?? 36) - 36) / 9));
      const expectedZ = -4.0 + 90 * (1 - p) * (1 - p);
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
        const dist = pickDryArrivalDist(travel);
        stationZ = dist;
        stationWorldU = travel + dist;
      }
      const coachPos = train.cars[2].group.position;
      world.spawnWishLanterns(coachPos, 6, windowMode);
    }
    if (!s.arrived && wasArrived) {
      if (s.previewProgress !== null && s.previewProgress < 10) {
        stationZ = null;
        stationWorldU = null;
      } else if (stationZ === null) {
        stationZ = -4.0;
        stationWorldU = travel - 4.0;
      }
    }
    wasArrived = s.arrived;

    if (inPreviewApproach && s.previewProgress !== null) {
      const p = Math.min(1, Math.max(0, (s.previewProgress - 36) / 9));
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
        const targetS = Math.min(26, Math.max(2.4, distLeft * 0.95));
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
      let cruise = s.boarded ? 20.5 : 16.5;
      if (s.previewProgress !== null && s.previewProgress >= 26 && s.previewProgress < 36) {
        const projU = wrapU(travel + (36 - s.previewProgress) * 20.5 + 86);
        if (projU >= 80 && projU <= 192) {
          cruise = 30.5;
        }
      }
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

    smoothPointer.lerp(s.paused ? zeroPointer : pointer, s.paused ? 1 : Math.min(1, dt * 4));
    zoom = THREE.MathUtils.lerp(zoom, s.boarded ? 1 : 0, s.paused ? 1 : Math.min(1, dt * 2.2));
    const arrivalActive = stationZ !== null ? stationZ > -20 && stationZ < 24 : s.arrived;
    arrivalBlend = THREE.MathUtils.lerp(arrivalBlend, arrivalActive ? 1 : 0, s.paused || !camInitialized ? 1 : Math.min(1, dt * 1.4));
    (scene.fog as THREE.FogExp2).density = THREE.MathUtils.lerp(0.0085, 0.0056, arrivalBlend);
    const portrait = camera.aspect < 0.85;
    const xCenter = trackX(travel);

    const su = stationZ !== null ? stationZ + travel : travel - 4.0;
    const sx = trackX(su);
    const sz = stationZ ?? -4.0;
    const sAng = trackAngle(su);
    const cosS = Math.cos(sAng);
    const sinS = Math.sin(sAng);
    const toStationWorld = (out: THREE.Vector3, lx: number, ly: number, lz: number) => {
      out.set(sx + lx * cosS + lz * sinS, ly, sz - lx * sinS + lz * cosS);
    };

    const targetFov = windowMode
      ? portrait
        ? 60 + arrivalBlend * 14
        : 48 + arrivalBlend * 16
      : s.cameraMode === 'aerial'
        ? portrait
          ? 60 + arrivalBlend * 5
          : 46 + arrivalBlend * 8
        : portrait
          ? 60 + arrivalBlend * 4
          : 46 + arrivalBlend * 7;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, s.paused ? 1 : Math.min(1, dt * 4));
      camera.updateProjectionMatrix();
    }

    const orbitModeActive = s.arrived && !windowMode && arrivalBlend > 0.9 && stationZ !== null && Math.abs(stationZ + 4.0) < 1.5;

    if (windowMode) {
      controls.enabled = false;
      orbitSeededKey = '';
      if (!s.arrived) {
        winYaw = THREE.MathUtils.lerp(winYaw, 0, Math.min(1, dt * 6));
        winPitch = THREE.MathUtils.lerp(winPitch, 0, Math.min(1, dt * 6));
      }
      const coach1 = train.cars[2].group;
      coach1CamWorld.set(
        (portrait ? 0.46 : 0.34) - arrivalBlend * (portrait ? 1.02 : 0.96) + smoothPointer.x * 0.05 * (1 - arrivalBlend * 0.5),
        2.54 - arrivalBlend * 0.2 - smoothPointer.y * 0.03,
        -0.04 + arrivalBlend * 0.06,
      );
      const lookDist = 22.0;
      const basePitch = s.arrived ? 0.37 : 0.0;
      const lookYaw = s.arrived ? winYaw : 0;
      const lookPitch = s.arrived ? THREE.MathUtils.clamp(basePitch + winPitch, -0.25, 1.05) : 0;
      if (s.arrived) {
        coach1LookWorld.set(
          coach1CamWorld.x - Math.cos(lookYaw) * Math.cos(lookPitch) * lookDist,
          coach1CamWorld.y + Math.sin(lookPitch) * lookDist,
          coach1CamWorld.z + Math.sin(lookYaw) * Math.cos(lookPitch) * lookDist - 0.6,
        );
      } else {
        coach1LookWorld.set(
          -16.0 - arrivalBlend * 6.2,
          (portrait ? 2.52 : 2.58) + arrivalBlend * (portrait ? 8.8 : 9.4),
          0.9 - arrivalBlend * 0.6 - smoothPointer.x * 0.55,
        );
      }
      coach1.localToWorld(coach1CamWorld);
      coach1.localToWorld(coach1LookWorld);
      desiredCamPos.copy(coach1CamWorld);
      desiredLookAt.copy(coach1LookWorld);
      currentCamPos.copy(desiredCamPos);
      currentLookAt.copy(desiredLookAt);
      camera.position.copy(currentCamPos);
      camera.lookAt(currentLookAt);
      camInitialized = true;
      lastCameraMode = s.cameraMode;
      renderer.render(scene, camera);
      return;
    }

    winYaw = 0;
    winPitch = 0;

    if (orbitModeActive) {
      const seedKey = `${s.cameraMode}-${Math.round(su * 10)}`;
      if (orbitSeededKey !== seedKey) {
        orbitSeededKey = seedKey;
        if (s.cameraMode === 'aerial') {
          if (portrait) {
            toStationWorld(arrCamPos, 32.0, 29.0, 52.0);
            toStationWorld(arrLookAt, -18.5, 8.2, -1.5);
          } else {
            toStationWorld(arrCamPos, 29.0, 31.0, 44.0);
            toStationWorld(arrLookAt, -21.0, 7.5, -2.0);
          }
        } else if (portrait) {
          toStationWorld(arrCamPos, 33.0, 20.5, 54.0);
          toStationWorld(arrLookAt, -14.0, 9.8, 0.5);
        } else {
          toStationWorld(arrCamPos, 28.5, 17.5, 39.5);
          toStationWorld(arrLookAt, -14.0, 9.2, -1.5);
        }
        camera.position.copy(arrCamPos);
        controls.target.copy(arrLookAt);
        controls.enabled = true;
        controls.update();
      } else {
        controls.enabled = true;
        controls.update();
      }
      const floorY = terrainHeight(travel + camera.position.z, camera.position.x);
      if (camera.position.y < floorY + 2.2) {
        camera.position.y = floorY + 2.2;
      }
      currentCamPos.copy(camera.position);
      currentLookAt.copy(controls.target);
      camInitialized = true;
      lastCameraMode = s.cameraMode;
      renderer.render(scene, camera);
      return;
    }

    controls.enabled = false;
    orbitSeededKey = '';

    if (s.cameraMode === 'aerial') {
      const orbit = time * 0.11;
      const freeCos = Math.cos(orbit * 0.4);
      desiredCamPos.set(xCenter + (portrait ? 29 : 31) * freeCos, portrait ? 16.5 : 14.5, 18 + Math.sin(orbit * 0.5) * 12);
      desiredLookAt.set(xCenter, 1.8, -4.5);

      if (arrivalBlend > 0.001) {
        const arrivedCos = 0.58 + 0.42 * Math.cos(orbit * 0.35);
        if (portrait) {
          toStationWorld(arrCamPos, 18 + 24 * arrivedCos, 29.0, 52 + Math.sin(orbit * 0.5) * 7);
          toStationWorld(arrLookAt, -18.5, 8.2, -1.5);
        } else {
          toStationWorld(arrCamPos, 14 + 26 * arrivedCos, 31.0, 44 + Math.sin(orbit * 0.5) * 8);
          toStationWorld(arrLookAt, -21.0, 7.5, -2.0);
        }
        desiredCamPos.lerp(arrCamPos, arrivalBlend);
        desiredLookAt.lerp(arrLookAt, arrivalBlend);
      }
    } else {
      if (portrait) {
        desiredCamPos.set(
          xCenter + 21.5 - zoom * 2.0 + smoothPointer.x * 0.8,
          11.4 - zoom * 1.0 + smoothPointer.y * 0.35,
          28.0 - zoom * 2.5,
        );
        desiredLookAt.set(trackX(travel + 2.2) - 1.4, 1.8, 0.4);
      } else {
        desiredCamPos.set(
          xCenter + 23.5 - zoom * 4.0 + smoothPointer.x * 1.1,
          7.3 - zoom * 1.2 + smoothPointer.y * 0.4,
          16.5 - zoom * 2.2,
        );
        desiredLookAt.set(trackX(travel + 1.0) - (s.boarded ? 1.5 : 4.2), 2.3, 0.5);
      }
      if (arrivalBlend > 0.001) {
        if (portrait) {
          toStationWorld(arrCamPos, 33.0 + smoothPointer.x * 0.6, 20.5 + smoothPointer.y * 0.3, 54.0);
          toStationWorld(arrLookAt, -14.0, 9.8, 0.5);
        } else {
          toStationWorld(arrCamPos, 28.5 + smoothPointer.x * 0.8, 17.5 + smoothPointer.y * 0.3, 39.5);
          toStationWorld(arrLookAt, -14.0, 9.2, -1.5);
        }
        desiredCamPos.lerp(arrCamPos, arrivalBlend);
        desiredLookAt.lerp(arrLookAt, arrivalBlend);
      }
      const camTerrain = terrainHeight(travel + desiredCamPos.z, desiredCamPos.x);
      const midTerrain = terrainHeight(
        travel + desiredCamPos.z * 0.5,
        THREE.MathUtils.lerp(desiredCamPos.x, xCenter, 0.5),
      );
      desiredCamPos.y = Math.max(desiredCamPos.y, camTerrain + 2.4, midTerrain * 1.65 + 2.2);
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
    world.setPixelRatio(renderer.getPixelRatio());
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
    if (s.paused && !dirty && !controls.enabled && signature === previousSignature) {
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
    canvas.removeEventListener('pointerdown', onWinDown);
    window.removeEventListener('pointermove', onWinMove);
    window.removeEventListener('pointerup', onWinUp);
    window.removeEventListener('pointercancel', onWinUp);
    document.removeEventListener('visibilitychange', visible);
    canvas.removeEventListener('webglcontextlost', loss);
    controls.dispose();
    train.dispose();
    world.dispose();
    renderer.dispose();
  };
}
