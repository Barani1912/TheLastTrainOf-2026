import * as THREE from 'three';
import type { Theme } from '../journey';

export interface TrainRig {
  root: THREE.Group;
  cars: { group: THREE.Group; zOffset: number; halfBase: number }[];
  drivingWheels: THREE.Object3D[];
  pilotWheels: THREE.Object3D[];
  bogieWheels: THREE.Object3D[];
  sideRods: { left: THREE.Object3D; right: THREE.Object3D; baseZ: number; baseY: number }[];
  mainRods: { left: THREE.Object3D; right: THREE.Object3D; cylZ: number; crankZ: number; baseY: number }[];
  headlightCone: THREE.Mesh;
  headlightSpot: THREE.SpotLight;
  coachBodyMat: THREE.MeshStandardMaterial;
  seatMat: THREE.MeshStandardMaterial;
  windowMat: THREE.MeshStandardMaterial;
  coach1Shell: THREE.Group;
  interiorGroup: THREE.Group;
  rainGlassMat: THREE.MeshBasicMaterial;
  rainGlassTex: THREE.CanvasTexture;
  teaSteam: THREE.Points;
  chimneyAnchor: THREE.Object3D;
  updateAnimation: (
    wheelAngle: number,
    time: number,
    dt: number,
    paused: boolean,
    isRain: boolean,
    theme: Theme,
    windowMode: boolean,
  ) => void;
  dispose: () => void;
}

const themeCoachColors: Record<Theme, string> = {
  amber: '#143531',
  sage: '#24463f',
  rose: '#4a2633',
};

const themeSeatColors: Record<Theme, string> = {
  amber: '#7a4530',
  sage: '#3f5f53',
  rose: '#75444e',
};

function createWarmGlowTexture(inner: string, outer: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.45, outer);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function createRainGlassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 65; i++) {
    const x = (Math.sin(i * 91.7) * 0.5 + 0.5) * 256;
    const y = (Math.sin(i * 47.3) * 0.5 + 0.5) * 256;
    const len = 10 + (i % 5) * 7;
    const grad = ctx.createLinearGradient(x, y, x - 4, y + len);
    grad.addColorStop(0, 'rgba(205, 226, 240, 0)');
    grad.addColorStop(0.6, 'rgba(205, 226, 240, 0.35)');
    grad.addColorStop(1, 'rgba(235, 246, 255, 0.65)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 4, y + len);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createArchedRoofGeometry(width: number, archHeight: number, length: number): THREE.ExtrudeGeometry {
  const halfW = width * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-halfW, 0);
  shape.quadraticCurveTo(0, archHeight * 2, halfW, 0);
  shape.lineTo(halfW, -0.06);
  shape.lineTo(-halfW, -0.06);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: false,
    curveSegments: 10,
  });
  geo.translate(0, 0, -length * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function createSpokedWheel(radius: number, rimMat: THREE.Material, hubMat: THREE.Material, brassMat: THREE.Material): THREE.Group {
  const wheel = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.055, 0.06, 10, 24), rimMat);
  tire.rotation.y = Math.PI / 2;
  wheel.add(tire);

  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.115, 0.03, 8, 20), brassMat);
  innerRing.rotation.y = Math.PI / 2;
  wheel.add(innerRing);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.18, 12), hubMat);
  hub.rotation.z = Math.PI / 2;
  wheel.add(hub);

  const spokeGeo = new THREE.BoxGeometry(0.05, radius * 1.75, 0.045);
  for (let s = 0; s < 5; s++) {
    const spoke = new THREE.Mesh(spokeGeo, hubMat);
    spoke.rotation.x = (s * Math.PI) / 5;
    wheel.add(spoke);
  }

  const counterWeight = new THREE.Mesh(new THREE.BoxGeometry(0.07, radius * 0.45, radius * 0.35), hubMat);
  counterWeight.position.set(0, -radius * 0.42, 0);
  wheel.add(counterWeight);

  return wheel;
}

export function buildExpressTrain(initialTheme: Theme): TrainRig {
  const root = new THREE.Group();
  const drivingWheels: THREE.Object3D[] = [];
  const pilotWheels: THREE.Object3D[] = [];
  const bogieWheels: THREE.Object3D[] = [];
  const sideRods: { left: THREE.Object3D; right: THREE.Object3D; baseZ: number; baseY: number }[] = [];
  const mainRods: { left: THREE.Object3D; right: THREE.Object3D; cylZ: number; crankZ: number; baseY: number }[] = [];

  const ironMat = new THREE.MeshStandardMaterial({ color: '#1b262d', roughness: 0.48, metalness: 0.65 });
  const darkIronMat = new THREE.MeshStandardMaterial({ color: '#10181e', roughness: 0.55, metalness: 0.55 });
  const boilerMat = new THREE.MeshStandardMaterial({ color: '#132829', roughness: 0.36, metalness: 0.45 });
  const coachBodyMat = new THREE.MeshStandardMaterial({ color: themeCoachColors[initialTheme], roughness: 0.38, metalness: 0.25 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#1a252b', roughness: 0.58, metalness: 0.32 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#cfa968', roughness: 0.26, metalness: 0.82 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#a8b7be', roughness: 0.25, metalness: 0.88 });
  const crimsonMat = new THREE.MeshStandardMaterial({ color: '#6b252a', roughness: 0.45, metalness: 0.35 });
  const windowMat = new THREE.MeshStandardMaterial({
    color: '#ffbe66',
    emissive: '#ff9633',
    emissiveIntensity: 1.18,
    roughness: 0.25,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#fff4d4',
    emissive: '#ffd98a',
    emissiveIntensity: 3.4,
    roughness: 0.15,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: '#ff6347',
    emissive: '#ff4229',
    emissiveIntensity: 2.6,
    roughness: 0.2,
  });
  const coalMat = new THREE.MeshStandardMaterial({ color: '#0d1216', roughness: 0.92, metalness: 0.1 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#4c3222', roughness: 0.5, metalness: 0.1 });
  const interiorWoodMat = new THREE.MeshLambertMaterial({ color: '#563724', emissive: '#221208' });
  const seatMat = new THREE.MeshStandardMaterial({ color: themeSeatColors[initialTheme], roughness: 0.8, metalness: 0.05 });
  const warmGlowTex = createWarmGlowTexture('rgba(255, 198, 108, 0.55)', 'rgba(255, 155, 58, 0.16)');
  const headlampGlowMat = new THREE.SpriteMaterial({
    map: warmGlowTex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const spillGlowMat = new THREE.MeshBasicMaterial({
    map: warmGlowTex,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const addBox = (parent: THREE.Object3D, size: [number, number, number], pos: [number, number, number], mat: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
    mesh.position.set(...pos);
    parent.add(mesh);
    return mesh;
  };

  // --- CAR 0: STEAM-ELECTRIC HERITAGE LOCOMOTIVE ---
  const loco = new THREE.Group();
  root.add(loco);

  addBox(loco, [2.25, 0.42, 8.1], [0, 1.12, 0.1], darkIronMat);
  addBox(loco, [2.52, 0.32, 0.28], [0, 1.06, 4.18], crimsonMat);
  addBox(loco, [2.46, 0.28, 0.22], [0, 1.06, -3.96], crimsonMat);
  // Rear drawbar coupler to tender
  addBox(loco, [0.24, 0.18, 0.85], [0, 1.04, -4.35], darkIronMat);

  // Slatted cowcatcher / pilot
  const cowBase = addBox(loco, [2.2, 0.12, 0.95], [0, 0.56, 4.58], ironMat);
  cowBase.rotation.x = 0.22;
  for (let b = -3; b <= 3; b++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.1), ironMat);
    bar.position.set(b * 0.28, 0.78, 4.62 - Math.abs(b) * 0.08);
    bar.rotation.x = -0.52;
    bar.rotation.y = b * 0.07;
    loco.add(bar);
  }

  // Main cylindrical boiler & front smokebox
  const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.94, 0.94, 4.9, 24), boilerMat);
  boiler.rotation.x = Math.PI / 2;
  boiler.position.set(0, 2.2, 1.15);
  loco.add(boiler);

  const smokebox = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 1.2, 24), darkIronMat);
  smokebox.rotation.x = Math.PI / 2;
  smokebox.position.set(0, 2.2, 3.65);
  loco.add(smokebox);

  const smokeboxDoor = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.86, 0.18, 20), ironMat);
  smokeboxDoor.rotation.x = Math.PI / 2;
  smokeboxDoor.position.set(0, 2.2, 4.28);
  loco.add(smokeboxDoor);

  const doorLatch = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 8, 16), brassMat);
  doorLatch.position.set(0, 2.2, 4.4);
  loco.add(doorLatch);

  // Gleaming brass boiler bands
  for (const bz of [-0.9, 0.2, 1.3, 2.4, 3.15]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.955, 0.028, 8, 28), brassMat);
    band.position.set(0, 2.2, bz);
    loco.add(band);
  }

  // Running board walkways & brass handrails
  for (const side of [-1, 1]) {
    addBox(loco, [0.36, 0.09, 5.4], [side * 1.14, 1.56, 1.25], ironMat);
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 5.2, 8), brassMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(side * 0.98, 2.52, 1.25);
    loco.add(rail);
  }

  // Smokestack / Chimney
  const stackBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.9, 16), darkIronMat);
  stackBody.position.set(0, 3.45, 3.55);
  loco.add(stackBody);
  const stackCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.24, 0.2, 16), brassMat);
  stackCrown.position.set(0, 3.92, 3.55);
  loco.add(stackCrown);

  const chimneyAnchor = new THREE.Object3D();
  chimneyAnchor.position.set(0, 4.05, 3.55);
  loco.add(chimneyAnchor);

  // Steam & sand domes
  const steamDome = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), brassMat);
  steamDome.scale.set(1, 1.2, 1);
  steamDome.position.set(0, 3.16, 1.45);
  loco.add(steamDome);

  const sandDome = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.42, 14), boilerMat);
  sandDome.position.set(0, 3.14, 0.15);
  loco.add(sandDome);

  // Headlamp + beam cone + SpotLight
  const lampHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.42, 16), brassMat);
  lampHousing.rotation.x = Math.PI / 2;
  lampHousing.position.set(0, 3.34, 4.05);
  loco.add(lampHousing);

  const lampLens = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 16), headlightMat);
  lampLens.rotation.x = Math.PI / 2;
  lampLens.position.set(0, 3.34, 4.26);
  loco.add(lampLens);

  const lampHalo = new THREE.Sprite(headlampGlowMat);
  lampHalo.scale.set(2.4, 2.4, 1);
  lampHalo.position.set(0, 3.34, 4.35);
  loco.add(lampHalo);

  for (const side of [-1, 1]) {
    addBox(loco, [0.16, 0.22, 0.16], [side * 0.92, 1.38, 4.24], brassMat);
    const marker = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), headlightMat);
    marker.position.set(side * 0.92, 1.38, 4.32);
    loco.add(marker);
  }

  const coneGeo = new THREE.ConeGeometry(2.8, 22, 24, 1, true);
  coneGeo.translate(0, -11, 0);
  coneGeo.rotateX(-Math.PI / 2);
  const coneMat = new THREE.MeshBasicMaterial({
    color: '#ffe4a2',
    transparent: true,
    opacity: 0.11,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const headlightCone = new THREE.Mesh(coneGeo, coneMat);
  headlightCone.position.set(0, 3.3, 4.28);
  headlightCone.rotation.x = 0.12;
  loco.add(headlightCone);

  const headlightSpot = new THREE.SpotLight('#ffe3a4', 65, 62, 0.4, 0.85, 1.3);
  headlightSpot.position.set(0, 3.34, 4.35);
  headlightSpot.target.position.set(0, 0.2, 28);
  loco.add(headlightSpot, headlightSpot.target);

  // Driver's Cab with properly aligned arched roof
  addBox(loco, [2.62, 2.15, 2.45], [0, 2.38, -2.5], boilerMat);
  const cabRoofGeo = createArchedRoofGeometry(2.82, 0.42, 2.74);
  const cabRoof = new THREE.Mesh(cabRoofGeo, roofMat);
  cabRoof.position.set(0, 3.45, -2.54);
  loco.add(cabRoof);
  addBox(loco, [2.84, 0.06, 2.76], [0, 3.44, -2.54], brassMat);

  for (const side of [-1, 1]) {
    addBox(loco, [0.05, 0.68, 0.78], [side * 1.32, 2.62, -2.25], windowMat);
    addBox(loco, [0.05, 0.68, 0.56], [side * 1.32, 2.62, -3.12], windowMat);
    addBox(loco, [0.08, 0.08, 1.7], [side * 1.34, 2.25, -2.6], brassMat);
  }

  // Front steam cylinders + piston housings + crosshead slide bars
  for (const side of [-1, 1]) {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.15, 14), darkIronMat);
    cyl.rotation.x = Math.PI / 2;
    cyl.position.set(side * 1.16, 1.02, 3.25);
    loco.add(cyl);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.08, 14), brassMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(side * 1.16, 1.02, 3.84);
    loco.add(cap);
    // Slide guide bars from cylinder toward crank
    addBox(loco, [0.05, 0.05, 1.2], [side * 1.14, 1.12, 2.1], darkIronMat);
    addBox(loco, [0.05, 0.05, 1.2], [side * 1.14, 0.92, 2.1], darkIronMat);
  }

  // 3 pairs of large spoked driving wheels aligned cleanly onto rail gauge
  const drivePositions = [-0.75, 0.8, 2.35];
  for (const wz of drivePositions) {
    for (const side of [-1, 1]) {
      const wheel = createSpokedWheel(0.72, steelMat, crimsonMat, brassMat);
      wheel.position.set(side * 0.9, 1.07, wz);
      loco.add(wheel);
      drivingWheels.push(wheel);
    }
  }

  // Coupling Side-Rods + Connecting Main Rods (left & right)
  const leftRod = addBox(loco, [0.07, 0.1, 3.3], [-1.07, 1.07, 0.8], steelMat);
  const rightRod = addBox(loco, [0.07, 0.1, 3.3], [1.07, 1.07, 0.8], steelMat);
  sideRods.push({ left: leftRod, right: rightRod, baseZ: 0.8, baseY: 1.07 });

  const leftMain = addBox(loco, [0.06, 0.09, 2.1], [-1.14, 1.04, 1.8], steelMat);
  const rightMain = addBox(loco, [0.06, 0.09, 2.1], [1.14, 1.04, 1.8], steelMat);
  mainRods.push({ left: leftMain, right: rightMain, cylZ: 2.75, crankZ: 0.8, baseY: 1.04 });

  // Leading Pilot Truck wheels
  for (const side of [-1, 1]) {
    const pw = createSpokedWheel(0.36, steelMat, ironMat, brassMat);
    pw.position.set(side * 0.89, 0.72, 3.72);
    loco.add(pw);
    pilotWheels.push(pw);
  }

  // --- CAR 1: COAL TENDER ---
  const tender = new THREE.Group();
  root.add(tender);
  addBox(tender, [2.35, 0.4, 4.35], [0, 1.1, 0], darkIronMat);
  addBox(tender, [2.42, 1.48, 4.2], [0, 2.0, 0], boilerMat);
  addBox(tender, [2.52, 0.08, 4.24], [0, 2.75, 0], brassMat);
  addBox(tender, [2.52, 0.06, 4.24], [0, 1.48, 0], brassMat);
  addBox(tender, [0.24, 0.18, 0.8], [0, 1.04, -2.35], darkIronMat);
  const coalMound = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 1), coalMat);
  coalMound.scale.set(0.95, 0.5, 1.65);
  coalMound.position.set(0, 2.76, 0.15);
  tender.add(coalMound);

  for (const bz of [-1.25, 1.25]) {
    addBox(tender, [2.1, 0.25, 0.95], [0, 0.8, bz], ironMat);
    for (const side of [-1, 1]) {
      const bw = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.41, 0.17, 16), steelMat);
      bw.rotation.z = Math.PI / 2;
      bw.position.set(side * 0.89, 0.77, bz);
      tender.add(bw);
      bogieWheels.push(bw);
    }
  }

  // --- CARS 2, 3, 4: HERITAGE SLEEPER & OBSERVATION COACHES ---
  const coachRoofGeo = createArchedRoofGeometry(2.74, 0.42, 7.66);

  const buildCoach = (isObservation: boolean) => {
    const coach = new THREE.Group();
    const shell = new THREE.Group();
    coach.add(shell);

    addBox(coach, [2.38, 0.36, 7.6], [0, 1.12, 0], darkIronMat);
    addBox(coach, [1.5, 0.36, 2.6], [0, 0.86, 0], ironMat);
    for (const bogieZ of [-2.45, 2.45]) {
      addBox(coach, [2.14, 0.26, 1.9], [0, 0.84, bogieZ], ironMat);
      for (const axle of [-0.62, 0.62]) {
        for (const side of [-1, 1]) {
          const bw = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.41, 0.17, 16), steelMat);
          bw.rotation.z = Math.PI / 2;
          bw.position.set(side * 0.89, 0.77, bogieZ + axle);
          coach.add(bw);
          const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.2, 10), brassMat);
          hub.rotation.z = Math.PI / 2;
          hub.position.copy(bw.position);
          coach.add(hub);
          bogieWheels.push(bw);
        }
      }
    }

    // Accordion vestibule bellows connecting cars
    addBox(coach, [1.56, 1.95, 0.5], [0, 2.15, 3.92], darkIronMat);
    if (!isObservation) {
      addBox(coach, [1.56, 1.95, 0.5], [0, 2.15, -3.92], darkIronMat);
    }

    // Coach body & brass waist/eaves trim
    addBox(shell, [2.56, 1.92, 7.5], [0, 2.25, 0], coachBodyMat);
    addBox(shell, [2.62, 0.065, 7.54], [0, 1.48, 0], brassMat);
    addBox(shell, [2.62, 0.065, 7.54], [0, 3.19, 0], brassMat);

    // Properly oriented full-length arched roof + clerestory monitor
    const mainRoof = new THREE.Mesh(coachRoofGeo, roofMat);
    mainRoof.position.set(0, 3.22, 0);
    shell.add(mainRoof);

    addBox(shell, [1.14, 0.24, 6.7], [0, 3.74, 0], roofMat);
    for (const side of [-1, 1]) {
      addBox(shell, [0.04, 0.11, 6.1], [side * 0.59, 3.74, 0], windowMat);
    }
    for (const vz of [-2.4, -0.8, 0.8, 2.4]) {
      const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.18, 8), brassMat);
      vent.position.set(0, 3.93, vz);
      shell.add(vent);
    }

    // 7 Framed glowing sleeper windows per side
    for (const side of [-1, 1]) {
      for (let w = 0; w < 7; w++) {
        const wz = -2.85 + w * 0.95;
        addBox(shell, [0.07, 0.96, 0.6], [side * 1.28, 2.38, wz], darkIronMat);
        addBox(shell, [0.085, 0.8, 0.44], [side * 1.29, 2.38, wz], windowMat);
        addBox(shell, [0.1, 0.06, 0.64], [side * 1.31, 1.88, wz], brassMat);
        if (w % 2 === 0) {
          addBox(shell, [0.095, 0.8, 0.1], [side * 1.295, 2.38, wz - 0.14], woodMat);
        }
      }
    }

    const spill = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 9.2), spillGlowMat);
    spill.rotation.x = -Math.PI / 2;
    spill.position.set(0, 0.16, 0);
    shell.add(spill);

    if (isObservation) {
      addBox(shell, [2.42, 0.82, 0.72], [0, 1.72, -3.95], coachBodyMat);
      addBox(shell, [2.48, 0.08, 0.76], [0, 2.15, -3.95], brassMat);
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 16), tailLightMat);
      drum.rotation.x = Math.PI / 2;
      drum.position.set(0, 1.78, -4.34);
      shell.add(drum);
      const tailHalo = new THREE.Sprite(headlampGlowMat);
      tailHalo.scale.set(1.6, 1.6, 1);
      tailHalo.position.set(0, 1.78, -4.45);
      shell.add(tailHalo);
    }

    return { coach, shell };
  };

  const c1 = buildCoach(false);
  const c2 = buildCoach(false);
  const c3 = buildCoach(true);
  root.add(c1.coach, c2.coach, c3.coach);

  // --- COZY 3D WINDOW SEAT INTERIOR BOOTH (inside Coach 1 when cameraMode === 'window') ---
  const interiorGroup = new THREE.Group();
  c1.coach.add(interiorGroup);
  interiorGroup.visible = false;

  // Cabin floor, ceiling & back wall
  addBox(interiorGroup, [2.45, 0.1, 4.8], [0, 1.38, 0], interiorWoodMat);
  addBox(interiorGroup, [2.45, 0.12, 4.8], [0, 3.44, 0], interiorWoodMat);
  addBox(interiorGroup, [0.1, 2.1, 4.8], [1.22, 2.41, 0], interiorWoodMat);

  // Panoramic mahogany window wall (-X) framed cleanly clear of top & bottom HUD rows
  addBox(interiorGroup, [0.16, 0.76, 4.8], [-1.2, 1.74, 0], interiorWoodMat); // lower wainscot
  addBox(interiorGroup, [0.16, 0.14, 4.8], [-1.2, 3.43, 0], interiorWoodMat); // slim high header
  addBox(interiorGroup, [0.18, 1.56, 0.65], [-1.2, 2.62, -2.06], interiorWoodMat); // rear pillar
  addBox(interiorGroup, [0.18, 1.56, 0.65], [-1.2, 2.62, 2.06], interiorWoodMat); // front pillar
  // Brass window frame trim + polished walnut sill ledge
  addBox(interiorGroup, [0.38, 0.07, 3.6], [-1.08, 2.12, 0], woodMat);
  addBox(interiorGroup, [0.39, 0.03, 3.62], [-1.07, 2.155, 0], brassMat);
  addBox(interiorGroup, [0.19, 0.035, 3.6], [-1.2, 3.35, 0], brassMat);

  // Subtle slender mullion accent & draped velvet curtain wings at left/right edges
  addBox(interiorGroup, [0.06, 1.2, 0.24], [-1.14, 2.74, 1.62], seatMat);
  addBox(interiorGroup, [0.06, 1.2, 0.24], [-1.14, 2.74, -1.62], seatMat);

  // Velvet upholstered window seats flanking the booth
  const seatBackL = addBox(interiorGroup, [0.92, 1.12, 0.46], [-0.72, 2.08, -1.55], seatMat);
  seatBackL.rotation.x = 0.08;
  const seatBackR = addBox(interiorGroup, [0.92, 1.12, 0.46], [-0.72, 2.08, 1.55], seatMat);
  seatBackR.rotation.x = -0.08;
  addBox(interiorGroup, [0.95, 0.24, 0.64], [-0.72, 1.62, -1.25], seatMat);
  addBox(interiorGroup, [0.95, 0.24, 0.64], [-0.72, 1.62, 1.25], seatMat);

  // Warm turned brass reading lamp on the left sill corner (with warm lit shade + bulb)
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 0.04, 14), brassMat);
  lampBase.position.set(-1.04, 2.19, 1.04);
  interiorGroup.add(lampBase);
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.3, 10), brassMat);
  lampStem.position.set(-1.04, 2.34, 1.04);
  interiorGroup.add(lampStem);
  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.16, 0.16, 16, 1, true),
    new THREE.MeshLambertMaterial({ color: '#f3c16d', emissive: '#e08d34', emissiveIntensity: 0.72, side: THREE.DoubleSide }),
  );
  shade.position.set(-1.04, 2.52, 1.04);
  interiorGroup.add(shade);
  const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), headlightMat);
  lampBulb.position.set(-1.04, 2.48, 1.04);
  interiorGroup.add(lampBulb);
  const shadeHalo = new THREE.Sprite(headlampGlowMat);
  shadeHalo.scale.set(0.85, 0.85, 1);
  shadeHalo.position.set(-1.04, 2.48, 1.04);
  interiorGroup.add(shadeHalo);

  // Ceramic teacup with handle & saucer on left-center sill (positioned cleanly above HUD dock)
  const saucer = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.065, 0.016, 16),
    new THREE.MeshStandardMaterial({ color: '#e6d7bd', roughness: 0.35 }),
  );
  saucer.position.set(-1.03, 2.178, 0.42);
  interiorGroup.add(saucer);
  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.048, 0.11, 16),
    new THREE.MeshStandardMaterial({ color: '#efe3cb', roughness: 0.38 }),
  );
  mug.position.set(-1.03, 2.24, 0.42);
  interiorGroup.add(mug);
  const mugHandle = new THREE.Mesh(
    new THREE.TorusGeometry(0.032, 0.008, 8, 12, Math.PI),
    new THREE.MeshStandardMaterial({ color: '#efe3cb', roughness: 0.38 }),
  );
  mugHandle.rotation.y = Math.PI / 2;
  mugHandle.rotation.z = -Math.PI / 2;
  mugHandle.position.set(-1.03, 2.24, 0.365);
  interiorGroup.add(mugHandle);
  const teaTop = new THREE.Mesh(new THREE.CircleGeometry(0.048, 12), new THREE.MeshBasicMaterial({ color: '#5c3621' }));
  teaTop.rotation.x = -Math.PI / 2;
  teaTop.position.set(-1.03, 2.297, 0.42);
  interiorGroup.add(teaTop);

  // Tea steam wisps
  const teaSteamPos = new Float32Array(12 * 3);
  const teaSteamGeo = new THREE.BufferGeometry();
  teaSteamGeo.setAttribute('position', new THREE.BufferAttribute(teaSteamPos, 3));
  const teaSteamTex = createWarmGlowTexture('rgba(244, 236, 220, 0.55)', 'rgba(244, 236, 220, 0.16)');
  const teaSteamMat = new THREE.PointsMaterial({
    map: teaSteamTex,
    size: 0.085,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const teaSteam = new THREE.Points(teaSteamGeo, teaSteamMat);
  interiorGroup.add(teaSteam);

  // Subtle glass pane + dt-scaled animated rain overlay for Rain route
  const rainGlassTex = createRainGlassTexture();
  const rainGlassMat = new THREE.MeshBasicMaterial({
    map: rainGlassTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(3.45, 1.22), rainGlassMat);
  glassPane.rotation.y = Math.PI / 2;
  glassPane.position.set(-1.24, 2.74, 0);
  interiorGroup.add(glassPane);

  const cars = [
    { group: loco, zOffset: 6.4, halfBase: 2.3 },
    { group: tender, zOffset: -0.25, halfBase: 1.45 },
    { group: c1.coach, zOffset: -6.8, halfBase: 2.5 },
    { group: c2.coach, zOffset: -14.8, halfBase: 2.5 },
    { group: c3.coach, zOffset: -22.8, halfBase: 2.5 },
  ];

  let lastTheme: Theme = initialTheme;
  let lastWheelAngle = Number.NaN;

  const updateAnimation = (
    wheelAngle: number,
    time: number,
    dt: number,
    paused: boolean,
    isRain: boolean,
    theme: Theme,
    windowMode: boolean,
  ) => {
    if (theme !== lastTheme) {
      lastTheme = theme;
      coachBodyMat.color.set(themeCoachColors[theme]);
      seatMat.color.set(themeSeatColors[theme]);
    }
    c1.shell.visible = !windowMode;
    interiorGroup.visible = windowMode;

    if (wheelAngle !== lastWheelAngle) {
      lastWheelAngle = wheelAngle;
      for (const w of drivingWheels) w.rotation.x = wheelAngle;
      for (const w of pilotWheels) w.rotation.x = wheelAngle * 2.0;
      for (const w of bogieWheels) w.rotation.x = wheelAngle * 1.7;

      const crankR = 0.34;
      const rodDy = Math.sin(-wheelAngle) * crankR;
      const rodDz = Math.cos(-wheelAngle) * crankR;
      for (const r of sideRods) {
        r.left.position.y = r.baseY + rodDy;
        r.left.position.z = r.baseZ + rodDz;
        r.right.position.y = r.baseY - rodDy;
        r.right.position.z = r.baseZ - rodDz;
      }

      for (const m of mainRods) {
        const cyL = m.baseY + rodDy;
        const czL = m.crankZ + rodDz;
        m.left.position.set(-1.14, (m.baseY + cyL) * 0.5, (m.cylZ + czL) * 0.5);
        m.left.rotation.x = Math.atan2(cyL - m.baseY, m.cylZ - czL);

        const cyR = m.baseY - rodDy;
        const czR = m.crankZ - rodDz;
        m.right.position.set(1.14, (m.baseY + cyR) * 0.5, (m.cylZ + czR) * 0.5);
        m.right.rotation.x = Math.atan2(cyR - m.baseY, m.cylZ - czR);
      }
    }

    if (windowMode) {
      for (let i = 0; i < 12; i++) {
        const age = (time * 0.45 + i / 12) % 1;
        teaSteamPos[i * 3] = -1.03 + Math.sin(age * 6 + i) * 0.025;
        teaSteamPos[i * 3 + 1] = 2.31 + age * 0.22;
        teaSteamPos[i * 3 + 2] = 0.42 + Math.cos(age * 4 + i) * 0.02;
      }
      teaSteamGeo.attributes.position.needsUpdate = true;
      rainGlassMat.opacity = isRain ? 0.48 : 0.05;
      if (!paused && isRain) {
        rainGlassTex.offset.y -= 0.48 * dt;
        rainGlassTex.offset.x += 0.24 * dt;
      }
    }
  };

  const dispose = () => {
    warmGlowTex.dispose();
    teaSteamTex.dispose();
    rainGlassTex.dispose();
    root.traverse(obj => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Sprite) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach(m => m.dispose());
      }
    });
  };

  return {
    root,
    cars,
    drivingWheels,
    pilotWheels,
    bogieWheels,
    sideRods,
    mainRods,
    headlightCone,
    headlightSpot,
    coachBodyMat,
    seatMat,
    windowMat,
    coach1Shell: c1.shell,
    interiorGroup,
    rainGlassMat,
    rainGlassTex,
    teaSteam,
    chimneyAnchor,
    updateAnimation,
    dispose,
  };
}
