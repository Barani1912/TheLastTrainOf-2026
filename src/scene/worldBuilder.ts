import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Route } from '../journey';
import { buildStationCity } from './stationCityBuilder';
import {
  HALF_LOOP,
  LOOP_LEN,
  VIADUCT_END,
  VIADUCT_START,
  gorgeFactor,
  isOnViaduct,
  terrainHeight,
  trackAngle,
  trackSlope,
  trackX,
  wrapZ,
} from './track';

export type RoutePalette = {
  skyTop: string;
  skyHorizon: string;
  fog: string;
  ground: string;
  pine: string;
  mountain: string;
};

export const routePalettes: Record<Route, RoutePalette> = {
  snow: {
    skyTop: '#07121f',
    skyHorizon: '#1a3246',
    fog: '#1b3243',
    ground: '#8da7b8',
    pine: '#193b40',
    mountain: '#324d5c',
  },
  rain: {
    skyTop: '#050b14',
    skyHorizon: '#12202d',
    fog: '#12202d',
    ground: '#16232b',
    pine: '#102429',
    mountain: '#1d2d38',
  },
  country: {
    skyTop: '#0e1626',
    skyHorizon: '#2a3743',
    fog: '#25343f',
    ground: '#3a533e',
    pine: '#1b3d2c',
    mountain: '#344744',
  },
};

function createSoftCircleTexture(inner: string, mid: string, outer: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.42, mid);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function createSkyDome(topColor: string, horizonColor: string): {
  mesh: THREE.Mesh;
  uniforms: { uTop: { value: THREE.Color }; uHorizon: { value: THREE.Color }; uDusk: { value: number } };
} {
  const uniforms = {
    uTop: { value: new THREE.Color(topColor) },
    uHorizon: { value: new THREE.Color(horizonColor) },
    uDusk: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform float uDusk;
      void main() {
        float h = clamp(normalize(vWorldPos).y * 1.45 + 0.12, 0.0, 1.0);
        vec3 col = mix(uHorizon, uTop, pow(h, 0.72));
        float warmGlow = exp(-pow((h - 0.08) * 5.0, 2.0)) * uDusk;
        col += vec3(0.24, 0.13, 0.07) * warmGlow;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(240, 32, 20), mat);
  return { mesh, uniforms };
}

function createMountainRidge(radius: number, heightBase: number, color: string, seedOffset: number): THREE.Mesh {
  const segs = 120;
  const geo = new THREE.CylinderGeometry(radius, radius * 1.08, 1, segs, 1, true);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const angle = Math.atan2(z, x);
    if (y > 0) {
      const n =
        Math.abs(Math.sin(angle * 7 + seedOffset)) * 18 +
        Math.abs(Math.cos(angle * 15 - seedOffset * 1.7)) * 9 +
        Math.sin(angle * 29 + seedOffset * 0.4) * 3.5;
      pos.setY(i, heightBase + n);
    } else {
      pos.setY(i, -18);
    }
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({
    color,
    side: THREE.BackSide,
    flatShading: true,
  });
  return new THREE.Mesh(geo, mat);
}

function buildOrganicPineGeometry(): {
  pineGeo: THREE.BufferGeometry;
  snowCapGeo: THREE.BufferGeometry;
} {
  const boughs: THREE.BufferGeometry[] = [];
  const caps: THREE.BufferGeometry[] = [];
  const colorize = (g: THREE.BufferGeometry, r: number, gr: number, b: number) => {
    const count = g.attributes.position.count;
    const cols = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      cols[i * 3] = r;
      cols[i * 3 + 1] = gr;
      cols[i * 3 + 2] = b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  };
  const tiers = [
    { r: 1.42, h: 2.25, y: 1.45, rot: 0.15 },
    { r: 1.15, h: 2.05, y: 2.35, rot: 0.72 },
    { r: 0.88, h: 1.8, y: 3.22, rot: 1.35 },
    { r: 0.56, h: 1.5, y: 4.05, rot: 0.45 },
  ];
  for (let idx = 0; idx < tiers.length; idx++) {
    const t = tiers[idx];
    const cone = new THREE.ConeGeometry(t.r, t.h, 7, 1);
    cone.rotateY(t.rot);
    const p = cone.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < 0) {
        const vx = p.getX(i);
        const vz = p.getZ(i);
        const jitter = 0.86 + (Math.sin(i * 19.3 + idx * 7.1) * 0.5 + 0.5) * 0.28;
        p.setX(i, vx * jitter);
        p.setZ(i, vz * jitter);
      }
    }
    cone.translate(0, t.y, 0);
    cone.computeVertexNormals();
    colorize(cone, 1, 1, 1);
    boughs.push(cone);

    if (idx >= 1) {
      const cap = new THREE.ConeGeometry(t.r * 0.72, t.h * 0.44, 7, 1);
      cap.rotateY(t.rot);
      cap.translate(0, t.y + t.h * 0.26, 0);
      caps.push(cap);
    }
  }
  const trunk = new THREE.CylinderGeometry(0.16, 0.28, 2.5, 6);
  trunk.translate(0, 0.05, 0);
  colorize(trunk, 0.72, 0.48, 0.36);
  boughs.push(trunk);

  const pineGeo = mergeGeometries(boughs);
  const snowCapGeo = mergeGeometries(caps);
  boughs.forEach(g => g.dispose());
  caps.forEach(g => g.dispose());
  return { pineGeo, snowCapGeo };
}

export interface WorldEnvironment {
  update: (params: {
    travel: number;
    speed: number;
    time: number;
    dt: number;
    route: Route;
    paused: boolean;
    arrived: boolean;
    stationZ: number | null;
    chimneyWorldPos: THREE.Vector3;
  }) => void;
  spawnWishLanterns: (origin: THREE.Vector3, count?: number, windowFacing?: boolean) => void;
  setPixelRatio: (dpr: number) => void;
  dispose: () => void;
}

export function buildWorld(
  scene: THREE.Scene,
  seed: number,
  initialRoute: Route,
  onFireworkBurst?: () => void,
): WorldEnvironment {
  const seeded = (n: number) => {
    const x = Math.sin(n * 127.1 + seed * 1.37) * 43758.5453;
    return x - Math.floor(x);
  };

  const groundMat = new THREE.MeshLambertMaterial({ color: routePalettes[initialRoute].ground });
  const pineMat = new THREE.MeshLambertMaterial({ color: routePalettes[initialRoute].pine, vertexColors: true });
  const snowCapMat = new THREE.MeshLambertMaterial({ color: '#a5becb' });
  const mountainMatFar = new THREE.MeshLambertMaterial({ color: routePalettes[initialRoute].mountain, side: THREE.BackSide, flatShading: true });
  const stoneMat = new THREE.MeshLambertMaterial({ color: '#4c5b63' });
  const railSteelMat = new THREE.MeshPhongMaterial({ color: '#c4d2d9', shininess: 65, specular: '#dce8ee' });
  const railWebMat = new THREE.MeshLambertMaterial({ color: '#58646d' });
  const ballastMat = new THREE.MeshLambertMaterial({ color: '#273138' });
  const tieMat = new THREE.MeshLambertMaterial({ color: '#3b2b22' });
  const warmLampMat = new THREE.MeshBasicMaterial({ color: '#ffdf96' });
  const poleMat = new THREE.MeshLambertMaterial({ color: '#293036' });
  const cottageWallMat = new THREE.MeshLambertMaterial({ color: '#49535c' });
  const cottageRoofMat = new THREE.MeshLambertMaterial({ color: '#263139' });
  const cottageSnowRoofMat = new THREE.MeshLambertMaterial({ color: '#c8dbe3' });

  // --- SKY, MOON, STARS & AURORA ---
  const skyDome = createSkyDome(routePalettes[initialRoute].skyTop, routePalettes[initialRoute].skyHorizon);
  scene.add(skyDome.mesh);

  const moonGroup = new THREE.Group();
  moonGroup.position.set(-100, 39, -108);
  scene.add(moonGroup);

  const moonDisc = new THREE.Mesh(
    new THREE.SphereGeometry(4.8, 24, 20),
    new THREE.MeshBasicMaterial({ color: '#f2f6e8', fog: false }),
  );
  moonGroup.add(moonDisc);

  const haloTex = createSoftCircleTexture('rgba(232,244,230,0.55)', 'rgba(180,215,222,0.16)', 'rgba(120,170,190,0)');
  const moonHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: haloTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
  );
  moonHalo.scale.set(32, 32, 1);
  moonGroup.add(moonHalo);

  // Starfield (1600 stars across upper dome)
  const starCount = 1600;
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = seeded(i + 101) * Math.PI * 2;
    const phi = seeded(i + 202) * Math.PI * 0.46;
    const r = 195 + seeded(i + 303) * 30;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = Math.max(8, r * Math.cos(phi) + 8);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const tint = seeded(i + 404);
    const c = tint > 0.78 ? new THREE.Color('#ffe8c4') : tint > 0.4 ? new THREE.Color('#dceef8') : new THREE.Color('#b6d6e8');
    starCol[i * 3] = c.r;
    starCol[i * 3 + 1] = c.g;
    starCol[i * 3 + 2] = c.b;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  const starMat = new THREE.PointsMaterial({
    size: 0.72,
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    fog: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  // Aurora Borealis shader ribbon
  const auroraMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.z += sin(uv.x * 6.28318) * 14.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uOpacity;
      void main() {
        float wave = sin(vUv.x * 9.0 + uTime * 0.16) * 0.1 + sin(vUv.x * 19.0 - uTime * 0.11) * 0.045;
        float band = exp(-pow((vUv.y - 0.44 - wave) * 7.5, 2.0));
        float curtain = 0.45 + 0.55 * sin(vUv.x * 130.0 + sin(vUv.x * 16.0 + uTime * 0.25) * 4.5);
        float edge = sin(vUv.x * 3.14159);
        vec3 col = mix(vec3(0.14, 0.74, 0.56), vec3(0.28, 0.48, 0.85), vUv.x * 0.8 + 0.15 * sin(uTime * 0.1));
        gl_FragColor = vec4(col, band * edge * curtain * 0.26 * uOpacity);
      }
    `,
  });
  const aurora = new THREE.Mesh(new THREE.PlaneGeometry(240, 56, 48, 4), auroraMat);
  aurora.position.set(-68, 39, -135);
  aurora.rotation.y = 0.52;
  scene.add(aurora);

  // Horizon mountain rings
  const mountainFar = createMountainRidge(178, 12, routePalettes[initialRoute].mountain, 1.3);
  mountainFar.material = mountainMatFar;
  const mountainNear = createMountainRidge(145, 5, '#253b47', 4.1);
  scene.add(mountainFar, mountainNear);

  // --- HIGHER-RESOLUTION SEAMLESS PERIODIC TERRAIN CHUNKS (16 x 20u = 320u) ---
  const CHUNK_COUNT = 16;
  const CHUNK_LEN = LOOP_LEN / CHUNK_COUNT;
  const landGroup = new THREE.Group();
  scene.add(landGroup);

  const landChunks: {
    mesh: THREE.Mesh;
    uCenter: number;
    uStart: number;
    baseY: Float32Array;
    baseX: Float32Array;
    baseZ: Float32Array;
  }[] = [];

  const makeTerrainChunk = (uStart: number) => {
    const geo = new THREE.PlaneGeometry(240, CHUNK_LEN, 44, 6);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const baseY = new Float32Array(pos.count);
    const baseX = new Float32Array(pos.count);
    const baseZ = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const u = uStart + CHUNK_LEN / 2 + lz;
      const h = terrainHeight(u, lx);
      pos.setY(i, h);
      baseX[i] = lx;
      baseZ[i] = lz;
      baseY[i] = h;
    }
    geo.computeVertexNormals();
    return { mesh: new THREE.Mesh(geo, groundMat), baseY, baseX, baseZ };
  };

  for (let i = 0; i < CHUNK_COUNT; i++) {
    const uStart = i * CHUNK_LEN;
    const uCenter = uStart + CHUNK_LEN / 2;
    const land = makeTerrainChunk(uStart);
    landGroup.add(land.mesh);
    landChunks.push({ mesh: land.mesh, uCenter, uStart, baseY: land.baseY, baseX: land.baseX, baseZ: land.baseZ });
  }

  // River strip inside the viaduct gorge
  const river = new THREE.Mesh(
    new THREE.PlaneGeometry(160, 78),
    new THREE.MeshPhongMaterial({ color: '#1b3949', shininess: 70, specular: '#7aa6bd' }),
  );
  river.rotation.x = -Math.PI / 2;
  river.position.set(0, -5.1, 0);
  scene.add(river);

  // --- DYNAMIC CURVED 3D STEEL RAILS & GRAVEL BALLAST EMBANKMENT ---
  const RAIL_SEGS = 112;
  const buildDynamicRibbon = (mat: THREE.Material) => {
    const vertCount = (RAIL_SEGS + 1) * 2;
    const verts = new Float32Array(vertCount * 3);
    const norms = new Float32Array(vertCount * 3);
    for (let i = 0; i < vertCount; i++) norms[i * 3 + 1] = 1;
    const indices: number[] = [];
    for (let i = 0; i < RAIL_SEGS; i++) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(norms, 3));
    geo.setIndex(indices);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { geo, verts };
  };

  const ballastRibbon = buildDynamicRibbon(ballastMat);
  const leftRailTop = buildDynamicRibbon(railSteelMat);
  const rightRailTop = buildDynamicRibbon(railSteelMat);
  const leftRailWeb = buildDynamicRibbon(railWebMat);
  const rightRailWeb = buildDynamicRibbon(railWebMat);

  const updateTrackRibbons = (travel: number) => {
    const bPos = ballastRibbon.verts;
    const ltPos = leftRailTop.verts;
    const rtPos = rightRailTop.verts;
    const lwPos = leftRailWeb.verts;
    const rwPos = rightRailWeb.verts;
    for (let i = 0; i <= RAIL_SEGS; i++) {
      const z = -HALF_LOOP + (i / RAIL_SEGS) * LOOP_LEN;
      const u = z + travel;
      const cx = trackX(u);
      const slope = trackSlope(u);
      const invLen = 1 / Math.hypot(1, slope);
      const nx = invLen;
      const nz = -slope * invLen;

      const idx = i * 6;
      bPos[idx] = cx - nx * 2.18;
      bPos[idx + 1] = 0.14;
      bPos[idx + 2] = z - nz * 2.18;
      bPos[idx + 3] = cx + nx * 2.18;
      bPos[idx + 4] = 0.14;
      bPos[idx + 5] = z + nz * 2.18;

      // Left rail head (y = 0.36) & side web (y = 0.25..0.36)
      ltPos[idx] = cx - nx * 0.95;
      ltPos[idx + 1] = 0.36;
      ltPos[idx + 2] = z - nz * 0.95;
      ltPos[idx + 3] = cx - nx * 0.81;
      ltPos[idx + 4] = 0.36;
      ltPos[idx + 5] = z - nz * 0.81;

      lwPos[idx] = cx - nx * 0.81;
      lwPos[idx + 1] = 0.25;
      lwPos[idx + 2] = z - nz * 0.81;
      lwPos[idx + 3] = cx - nx * 0.81;
      lwPos[idx + 4] = 0.36;
      lwPos[idx + 5] = z - nz * 0.81;

      // Right rail head & outer side web
      rtPos[idx] = cx + nx * 0.81;
      rtPos[idx + 1] = 0.36;
      rtPos[idx + 2] = z + nz * 0.81;
      rtPos[idx + 3] = cx + nx * 0.95;
      rtPos[idx + 4] = 0.36;
      rtPos[idx + 5] = z + nz * 0.95;

      rwPos[idx] = cx + nx * 0.95;
      rwPos[idx + 1] = 0.36;
      rwPos[idx + 2] = z + nz * 0.95;
      rwPos[idx + 3] = cx + nx * 0.95;
      rwPos[idx + 4] = 0.25;
      rwPos[idx + 5] = z + nz * 0.95;
    }
    ballastRibbon.geo.attributes.position.needsUpdate = true;
    leftRailTop.geo.attributes.position.needsUpdate = true;
    rightRailTop.geo.attributes.position.needsUpdate = true;
    leftRailWeb.geo.attributes.position.needsUpdate = true;
    rightRailWeb.geo.attributes.position.needsUpdate = true;
  };

  // --- INSTANCED TIMBER SLEEPERS (TIES) sitting directly beneath the 3D rail webs ---
  const TIE_COUNT = 380;
  const ties = new THREE.InstancedMesh(new THREE.BoxGeometry(2.85, 0.14, 0.32), tieMat, TIE_COUNT);
  ties.frustumCulled = false;
  scene.add(ties);
  const tieRecords = Array.from({ length: TIE_COUNT }, (_, i) => {
    const u0 = (i / TIE_COUNT) * LOOP_LEN;
    return { u0, x: trackX(u0), angle: trackAngle(u0) };
  });

  // --- GRAND CURVE-ALIGNED STONE VIADUCT BRIDGE (u in [96, 176]) ---
  const viaductGroup = new THREE.Group();
  scene.add(viaductGroup);
  const viaductUnits: { pier: THREE.Group; u0: number; span?: THREE.Group; spanU?: number }[] = [];
  const PIER_COUNT = 8;
  for (let i = 0; i <= PIER_COUNT; i++) {
    const u0 = VIADUCT_START + (i / PIER_COUNT) * (VIADUCT_END - VIADUCT_START);
    const pierGroup = new THREE.Group();
    pierGroup.rotation.y = trackAngle(u0);

    const pier = new THREE.Mesh(new THREE.BoxGeometry(4.6, 8.6, 2.0), stoneMat);
    pier.position.set(0, -4.3, 0);
    pierGroup.add(pier);

    if (i % 2 === 0) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 6), poleMat);
      post.position.set(-2.22, 1.6, 0);
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), warmLampMat);
      lantern.position.set(-2.22, 2.75, 0);
      pierGroup.add(post, lantern);
    }
    viaductGroup.add(pierGroup);

    let spanGroup: THREE.Group | undefined;
    let spanU: number | undefined;
    if (i < PIER_COUNT) {
      const u1 = VIADUCT_START + ((i + 1) / PIER_COUNT) * (VIADUCT_END - VIADUCT_START);
      const dx = trackX(u1) - trackX(u0);
      const dz = u1 - u0;
      const chordLen = Math.hypot(dx, dz) + 0.5;
      spanU = (u0 + u1) * 0.5;

      spanGroup = new THREE.Group();
      spanGroup.rotation.y = Math.atan2(dx, dz);

      const deck = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.72, chordLen), stoneMat);
      deck.position.set(0, -0.32, 0);
      spanGroup.add(deck);
      for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.85, chordLen), stoneMat);
        wall.position.set(side * 2.25, 0.4, 0);
        spanGroup.add(wall);
      }
      const archBeam = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.58, chordLen), stoneMat);
      archBeam.position.set(0, -1.0, 0);
      spanGroup.add(archBeam);

      viaductGroup.add(spanGroup);
    }

    viaductUnits.push({ pier: pierGroup, u0, span: spanGroup, spanU });
  }

  // --- INSTANCED ORGANIC FOREST (single draw call with vertex-colored bark trunks) ---
  const { pineGeo, snowCapGeo } = buildOrganicPineGeometry();
  const TREE_COUNT = 220;
  const trees = new THREE.InstancedMesh(pineGeo, pineMat, TREE_COUNT);
  const snowCaps = new THREE.InstancedMesh(snowCapGeo, snowCapMat, TREE_COUNT);
  trees.frustumCulled = false;
  snowCaps.frustumCulled = false;
  scene.add(trees, snowCaps);

  type TreeRec = { u0: number; x: number; yLand: number; scale: number; rotY: number };
  const treeRecords: TreeRec[] = [];
  for (let i = 0; i < TREE_COUNT; i++) {
    const u0 = seeded(i + 500) * LOOP_LEN;
    const cx = trackX(u0);
    const side = seeded(i + 600) > 0.26 ? -1 : 1;
    const dx = side < 0 ? -(9.5 + seeded(i + 700) * 62) : 34 + seeded(i + 700) * 38;
    const x = cx + dx;
    const onGorge = gorgeFactor(u0) > 0.12 && Math.abs(dx) < 18;
    const scale = onGorge ? 0.01 : 0.72 + seeded(i + 800) * 1.15;
    const yLand = terrainHeight(u0, x) - 0.48;
    treeRecords.push({ u0, x, yLand, scale, rotY: seeded(i + 900) * Math.PI * 2 });
  }

  // --- TRACKSIDE TELEGRAPH / SIGNAL POLES (strictly on dry embankment, never on viaduct) ---
  const POLE_COUNT = 16;
  const poleGroup = new THREE.Group();
  scene.add(poleGroup);
  const poles: { group: THREE.Group; u0: number; xLand: number; onViaduct: boolean }[] = [];
  for (let i = 0; i < POLE_COUNT; i++) {
    const u0 = (i / POLE_COUNT) * LOOP_LEN;
    const onViaduct = gorgeFactor(u0) > 0.04;
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.6, 6), poleMat);
    shaft.position.y = 2.2;
    const crossArm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.08), poleMat);
    crossArm.position.y = 4.1;
    const signalOrb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), warmLampMat);
    signalOrb.position.set(0.42, 3.92, 0);
    g.add(shaft, crossArm, signalOrb);
    g.visible = !onViaduct;
    poleGroup.add(g);
    poles.push({
      group: g,
      u0,
      xLand: trackX(u0) - 3.6,
      onViaduct,
    });
  }

  // --- WARM-WINDOWED VILLAGE COTTAGES (-X valley side, cleared around Station 2027) ---
  type CottageRec = { group: THREE.Group; snowRoof: THREE.Mesh; u0: number; x: number; dx: number };
  const cottages: CottageRec[] = [];
  for (let i = 0; i < 10; i++) {
    let u0 = ((i + 0.5) / 10) * LOOP_LEN;
    if (isOnViaduct(u0)) u0 = (u0 + 85) % LOOP_LEN;
    const dx = -(11 + seeded(i + 1500) * 20);
    const x = trackX(u0) + dx;
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.6, 3.6), cottageWallMat);
    body.position.y = 1.3;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.4, 2.0, 4), cottageRoofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 3.55;
    const snowRoof = new THREE.Mesh(new THREE.ConeGeometry(3.52, 1.45, 4), cottageSnowRoofMat);
    snowRoof.rotation.y = Math.PI / 4;
    snowRoof.position.y = 3.82;
    const win1 = new THREE.Mesh(new THREE.BoxGeometry(4.26, 0.62, 0.72), warmLampMat);
    win1.position.set(0, 1.35, -0.75);
    const win2 = new THREE.Mesh(new THREE.BoxGeometry(4.26, 0.62, 0.72), warmLampMat);
    win2.position.set(0, 1.35, 0.75);
    const winSide = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.62, 3.66), warmLampMat);
    winSide.position.set(0, 1.35, 0);
    g.add(body, roof, snowRoof, win1, win2, winSide);
    g.rotation.y = (seeded(i + 1600) - 0.5) * 0.45;
    scene.add(g);
    cottages.push({ group: g, snowRoof, u0, x, dx });
  }

  // --- GRAND STATION 2027 ALPINE TERMINUS, CATHEDRAL & COMPLETE WINTER CITY ---
  const stationCity = buildStationCity(initialRoute, seed);
  const station = stationCity.group;
  station.visible = false;
  scene.add(station);

  // --- VOLUMETRIC BILLOWING LOCOMOTIVE STEAM ---
  const STEAM_COUNT = 64;
  const steamPositions = new Float32Array(STEAM_COUNT * 3);
  const steamAlphas = new Float32Array(STEAM_COUNT);
  const steamSizes = new Float32Array(STEAM_COUNT);
  const steamData = Array.from({ length: STEAM_COUNT }, (_, i) => ({
    age: i / STEAM_COUNT,
    x: 0,
    y: 4,
    z: 9,
    vx: (seeded(i + 2100) - 0.5) * 1.1,
    vy: 1.4 + seeded(i + 2200) * 1.1,
    vz: -1,
  }));
  let steamSeeded = false;
  const steamGeo = new THREE.BufferGeometry();
  steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPositions, 3));
  steamGeo.setAttribute('aAlpha', new THREE.BufferAttribute(steamAlphas, 1));
  steamGeo.setAttribute('aSize', new THREE.BufferAttribute(steamSizes, 1));
  const steamTex = createSoftCircleTexture('rgba(236,243,247,0.72)', 'rgba(205,220,228,0.32)', 'rgba(180,200,212,0)');
  const steamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uMap: { value: steamTex }, uPixelRatio: { value: Math.min(devicePixelRatio, 1.35) } },
    vertexShader: `
      attribute float aAlpha;
      attribute float aSize;
      varying float vAlpha;
      uniform float uPixelRatio;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        float nearFade = smoothstep(3.0, 9.0, -mvPosition.z);
        vAlpha = aAlpha * nearFade;
        gl_PointSize = clamp(aSize * uPixelRatio * (220.0 / max(10.0, -mvPosition.z)), 2.0, 68.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        gl_FragColor = vec4(tex.rgb, tex.a * vAlpha);
      }
    `,
  });
  const steamPoints = new THREE.Points(steamGeo, steamMat);
  steamPoints.frustumCulled = false;
  scene.add(steamPoints);

  // --- WEATHER PARTICLES (SNOWFLAKES / RAIN STREAKS / COUNTRY FIREFLIES) ---
  const SNOW_COUNT = 360;
  const snowPos = new Float32Array(SNOW_COUNT * 3);
  for (let i = 0; i < SNOW_COUNT; i++) {
    snowPos[i * 3] = (seeded(i + 3000) - 0.5) * 95;
    snowPos[i * 3 + 1] = seeded(i + 3100) * 32;
    snowPos[i * 3 + 2] = (seeded(i + 3200) - 0.5) * 110;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowTex = createSoftCircleTexture('rgba(240,246,250,0.95)', 'rgba(215,232,244,0.45)', 'rgba(200,220,235,0)');
  const snowMat = new THREE.PointsMaterial({
    map: snowTex,
    size: 0.34,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.frustumCulled = false;
  scene.add(snowPoints);

  const RAIN_COUNT = 600;
  const rainBase = Array.from({ length: RAIN_COUNT }, (_, i) => ({
    x: (seeded(i + 4000) - 0.5) * 90,
    y: seeded(i + 4100) * 34,
    z: (seeded(i + 4200) - 0.5) * 100,
    len: 0.95 + seeded(i + 4300) * 0.65,
  }));
  const rainPos = new Float32Array(RAIN_COUNT * 6);
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: '#b6d5ea', transparent: true, opacity: 0.48, depthWrite: false });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  scene.add(rainLines);

  const FIREFLY_COUNT = 220;
  const fireflyPos = new Float32Array(FIREFLY_COUNT * 3);
  const fireflySeed = Array.from({ length: FIREFLY_COUNT }, (_, i) => ({
    x: (seeded(i + 5000) - 0.5) * 85,
    y: 0.7 + seeded(i + 5100) * 6.5,
    z: (seeded(i + 5200) - 0.5) * 100,
    phase: seeded(i + 5300) * Math.PI * 2,
  }));
  const fireflyGeo = new THREE.BufferGeometry();
  fireflyGeo.setAttribute('position', new THREE.BufferAttribute(fireflyPos, 3));
  const fireflyTex = createSoftCircleTexture('rgba(255,232,145,1)', 'rgba(255,195,88,0.45)', 'rgba(255,170,60,0)');
  const fireflyMat = new THREE.PointsMaterial({
    map: fireflyTex,
    size: 0.58,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const fireflyPoints = new THREE.Points(fireflyGeo, fireflyMat);
  fireflyPoints.frustumCulled = false;
  scene.add(fireflyPoints);

  // --- FLOATING INTERACTIVE WISH LANTERNS (with warm glowing halo visible in ALL cameras) ---
  const LANTERN_POOL = 24;
  const lanterns: { mesh: THREE.Group; active: boolean; life: number; maxLife: number; vx: number; vy: number; vz: number }[] = [];
  const lanternGeo = new THREE.CylinderGeometry(0.22, 0.16, 0.42, 8);
  const lanternMat = new THREE.MeshBasicMaterial({ color: '#ffd584', transparent: true, opacity: 0.96 });
  const lanternHaloTex = createSoftCircleTexture('rgba(255,220,130,0.85)', 'rgba(255,170,70,0.28)', 'rgba(255,150,50,0)');
  const lanternHaloMat = new THREE.SpriteMaterial({
    map: lanternHaloTex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  for (let i = 0; i < LANTERN_POOL; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(lanternGeo, lanternMat);
    const halo = new THREE.Sprite(lanternHaloMat);
    halo.scale.set(1.85, 1.85, 1);
    g.add(body, halo);
    g.visible = false;
    scene.add(g);
    lanterns.push({ mesh: g, active: false, life: 0, maxLife: 12, vx: 0, vy: 2.2, vz: -2 });
  }
  let lanternCursor = 0;
  const spawnWishLanterns = (origin: THREE.Vector3, count = 4, windowFacing = false) => {
    for (let c = 0; c < count; c++) {
      const slot = lanterns[lanternCursor % LANTERN_POOL];
      lanternCursor++;
      slot.active = true;
      slot.life = 0;
      slot.maxLife = 11 + Math.random() * 4;
      if (windowFacing) {
        // Launch right outside Coach 1's -X window so passengers watch their lanterns rise into the night!
        slot.mesh.position.set(
          origin.x - (5.2 + Math.random() * 4.5 + c * 1.1),
          origin.y + 1.5 + Math.random() * 0.6 + c * 0.28,
          origin.z + 2.2 - c * 1.2,
        );
        slot.vx = -(0.4 + Math.random() * 0.45);
        slot.vy = 1.15 + Math.random() * 0.45;
        slot.vz = -1.1 - Math.random() * 0.7;
      } else {
        slot.mesh.position.set(
          origin.x - 1.8 - Math.random() * 2.5,
          origin.y + 3.0 + c * 0.45,
          origin.z - c * 1.4,
        );
        slot.vx = (Math.random() - 0.6) * 0.7;
        slot.vy = 1.65 + Math.random() * 0.75;
        slot.vz = -2.2 - Math.random() * 1.2;
      }
      slot.mesh.scale.setScalar(1);
      slot.mesh.visible = true;
    }
  };

  // --- REALISTIC MULTI-STAGE SKY FIREWORKS (single Points draw call + sky flash sprites) ---
  const fireworkGroup = new THREE.Group();
  fireworkGroup.visible = false;
  scene.add(fireworkGroup);

  const MAX_FW_PARTICLES = 2600;
  const fwPos = new Float32Array(MAX_FW_PARTICLES * 3);
  const fwCol = new Float32Array(MAX_FW_PARTICLES * 3);
  const fwAlpha = new Float32Array(MAX_FW_PARTICLES);
  const fwSize = new Float32Array(MAX_FW_PARTICLES);

  type FwParticle = {
    active: boolean;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    maxLife: number;
    drag: number;
    gravity: number;
    size: number;
    r0: number;
    g0: number;
    b0: number;
    r1: number;
    g1: number;
    b1: number;
    twinklePhase: number;
    twinkleAmt: number;
  };
  const fwParticles: FwParticle[] = Array.from({ length: MAX_FW_PARTICLES }, () => ({
    active: false,
    x: 0,
    y: -100,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    maxLife: 1,
    drag: 1.8,
    gravity: 3.4,
    size: 1.4,
    r0: 1,
    g0: 0.9,
    b0: 0.7,
    r1: 1,
    g1: 0.5,
    b1: 0.2,
    twinklePhase: 0,
    twinkleAmt: 0,
  }));
  let fwCursor = 0;

  const fwGeo = new THREE.BufferGeometry();
  const fwPosAttr = new THREE.BufferAttribute(fwPos, 3);
  const fwColAttr = new THREE.BufferAttribute(fwCol, 3);
  const fwAlphaAttr = new THREE.BufferAttribute(fwAlpha, 1);
  const fwSizeAttr = new THREE.BufferAttribute(fwSize, 1);
  fwPosAttr.setUsage(THREE.DynamicDrawUsage);
  fwColAttr.setUsage(THREE.DynamicDrawUsage);
  fwAlphaAttr.setUsage(THREE.DynamicDrawUsage);
  fwSizeAttr.setUsage(THREE.DynamicDrawUsage);
  fwGeo.setAttribute('position', fwPosAttr);
  fwGeo.setAttribute('aColor', fwColAttr);
  fwGeo.setAttribute('aAlpha', fwAlphaAttr);
  fwGeo.setAttribute('aSize', fwSizeAttr);

  const fwMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: { uPixelRatio: { value: Math.min(devicePixelRatio, 1.75) } },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aAlpha;
      attribute float aSize;
      varying vec3 vColor;
      varying float vAlpha;
      uniform float uPixelRatio;
      void main() {
        vColor = aColor;
        vAlpha = aAlpha;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * uPixelRatio * (280.0 / max(14.0, -mvPosition.z)), 1.5, 44.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        if (vAlpha <= 0.004) discard;
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv) * 2.0;
        if (d > 1.0) discard;
        float core = exp(-d * d * 11.0);
        float halo = exp(-d * d * 3.0) * 0.62;
        vec3 col = mix(vColor, vec3(1.0, 0.97, 0.9), core * 0.72);
        gl_FragColor = vec4(col, (core + halo) * vAlpha);
      }
    `,
  });
  const fwPoints = new THREE.Points(fwGeo, fwMat);
  fwPoints.frustumCulled = false;
  fireworkGroup.add(fwPoints);

  const fwPalettes: [string, string][] = [
    ['#ffe699', '#e6841c'], // Champagne Brocade Gold
    ['#ff3b56', '#ffd26b'], // Crimson Ruby & Gold
    ['#2ef2a4', '#fff0b3'], // Emerald Mint & Pearl
    ['#54b9ff', '#eef7ff'], // Sapphire Blue & Silver
    ['#ff6ad5', '#9d6dff'], // Orchid Rose & Royal Violet
    ['#ff7840', '#58f0e0'], // Coral Peach & Aqua
    ['#fff7d6', '#ffbc5e'], // Warm Ivory Chrysanthemum
  ];

  const FW_SHELL_POOL = 14;
  type FwShell = {
    active: boolean;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    trailAcc: number;
    flashLife: number;
    flashSprite: THREE.Sprite;
    paletteIdx: number;
    style: number;
  };
  const fwFlashTex = createSoftCircleTexture('rgba(255,255,255,0.9)', 'rgba(255,230,190,0.32)', 'rgba(255,200,150,0)');
  const fwShells: FwShell[] = Array.from({ length: FW_SHELL_POOL }, () => {
    const mat = new THREE.SpriteMaterial({
      map: fwFlashTex,
      color: '#ffffff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    fireworkGroup.add(sprite);
    return {
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      trailAcc: 0,
      flashLife: 0,
      flashSprite: sprite,
      paletteIdx: 0,
      style: 0,
    };
  });

  const emitFwParticle = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxLife: number,
    drag: number,
    gravity: number,
    size: number,
    c0: THREE.Color,
    c1: THREE.Color,
    twinkleAmt: number,
  ) => {
    const p = fwParticles[fwCursor % MAX_FW_PARTICLES];
    fwCursor++;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = 0;
    p.maxLife = maxLife;
    p.drag = drag;
    p.gravity = gravity;
    p.size = size;
    p.r0 = c0.r;
    p.g0 = c0.g;
    p.b0 = c0.b;
    p.r1 = c1.r;
    p.g1 = c1.g;
    p.b1 = c1.b;
    p.twinklePhase = Math.random() * Math.PI * 2;
    p.twinkleAmt = twinkleAmt;
  };

  const fwCol0 = new THREE.Color();
  const fwCol1 = new THREE.Color();
  const fwGoldCore = new THREE.Color('#fff1c9');
  const fwTrailEnd = new THREE.Color('#d97926');

  const launchFireworkShell = (immediateApex = false) => {
    const slot = fwShells.find(s => !s.active);
    if (!slot) return;
    slot.active = true;
    slot.paletteIdx = Math.floor(Math.random() * fwPalettes.length);
    slot.style = Math.floor(Math.random() * 5);
    // Hero sky behind the Cathedral & city (70%), plus flanking 360° sky arcs (30%) so every orbit angle has bursts
    const heroArc = Math.random() < 0.72;
    let launchX: number;
    let launchZ: number;
    if (heroArc) {
      launchX = -(38 + Math.random() * 44);
      launchZ = -56 + Math.random() * 104;
    } else {
      const ang = Math.random() * Math.PI * 2;
      const rad = 46 + Math.random() * 32;
      launchX = -20 + Math.cos(ang) * rad;
      launchZ = -2 + Math.sin(ang) * rad;
    }
    if (immediateApex) {
      slot.x = launchX;
      slot.y = 26 + Math.random() * 16;
      slot.z = launchZ;
      slot.vx = 0;
      slot.vy = 0.1;
      slot.vz = 0;
    } else {
      slot.x = launchX;
      slot.y = 6.0 + Math.random() * 3.0;
      slot.z = launchZ;
      slot.vx = (Math.random() - 0.5) * 3.6;
      slot.vy = 23.5 + Math.random() * 7.5;
      slot.vz = (Math.random() - 0.5) * 3.6;
    }
    slot.trailAcc = 0;
  };

  const detonateFireworkShell = (shell: FwShell) => {
    const [hex0, hex1] = fwPalettes[shell.paletteIdx];
    fwCol0.set(hex0);
    fwCol1.set(hex1);

    shell.flashLife = 0.36;
    shell.flashSprite.position.set(shell.x, shell.y, shell.z);
    shell.flashSprite.scale.set(22, 22, 1);
    (shell.flashSprite.material as THREE.SpriteMaterial).color.copy(fwCol0);
    (shell.flashSprite.material as THREE.SpriteMaterial).opacity = 0.72;
    shell.flashSprite.visible = true;

    const style = shell.style;
    if (style === 1) {
      // Golden Brocade Willow (long-trailing warm gold arcs)
      const count = 115;
      fwCol0.set('#ffe594');
      fwCol1.set('#cc6a16');
      for (let i = 0; i < count; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const spd = 7.5 + Math.random() * 6.0;
        const vx = Math.sin(phi) * Math.cos(theta) * spd;
        const vy = Math.cos(phi) * spd + 1.5;
        const vz = Math.sin(phi) * Math.sin(theta) * spd;
        emitFwParticle(shell.x, shell.y, shell.z, vx, vy, vz, 2.3 + Math.random() * 0.7, 1.35, 4.2, 2.8, fwCol0, fwCol1, 0.35);
      }
    } else if (style === 2) {
      // Saturn Double Ring + contrasting bright core
      const ringCount = 78;
      const tiltX = (Math.random() - 0.5) * 0.7;
      const tiltZ = (Math.random() - 0.5) * 0.7;
      for (let i = 0; i < ringCount; i++) {
        const a = (i / ringCount) * Math.PI * 2;
        const spd = 11.5 + (Math.random() - 0.5) * 1.1;
        const rx = Math.cos(a) * spd;
        const rz = Math.sin(a) * spd;
        const ry = rx * Math.sin(tiltZ) + rz * Math.sin(tiltX);
        emitFwParticle(shell.x, shell.y, shell.z, rx, ry, rz, 1.65 + Math.random() * 0.4, 2.1, 2.8, 3.0, fwCol0, fwCol1, 0.2);
      }
      for (let i = 0; i < 40; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const spd = 4.2 + Math.random() * 2.5;
        emitFwParticle(
          shell.x,
          shell.y,
          shell.z,
          Math.sin(phi) * Math.cos(theta) * spd,
          Math.cos(phi) * spd,
          Math.sin(phi) * Math.sin(theta) * spd,
          1.4 + Math.random() * 0.35,
          2.0,
          2.6,
          2.6,
          fwCol1,
          fwGoldCore,
          0.55,
        );
      }
    } else if (style === 4) {
      // Radiant Palm / Crossette Starburst (vivid golden-tinted arms + colorful secondary sparkles)
      const arms = 10;
      for (let a = 0; a < arms; a++) {
        const theta = (a / arms) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
        const phi = 0.55 + Math.random() * 1.45;
        const dirX = Math.sin(phi) * Math.cos(theta);
        const dirY = Math.cos(phi) + 0.35;
        const dirZ = Math.sin(phi) * Math.sin(theta);
        for (let seg = 0; seg < 6; seg++) {
          const spd = 6.5 + seg * 1.65;
          emitFwParticle(
            shell.x,
            shell.y,
            shell.z,
            dirX * spd,
            dirY * spd,
            dirZ * spd,
            1.6 + seg * 0.14,
            1.75,
            3.8,
            3.2 - seg * 0.22,
            seg > 3 ? fwCol0 : fwGoldCore,
            fwCol1,
            0.45,
          );
        }
      }
      for (let i = 0; i < 42; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const spd = 4.5 + Math.random() * 4.5;
        emitFwParticle(
          shell.x,
          shell.y,
          shell.z,
          Math.sin(phi) * Math.cos(theta) * spd,
          Math.cos(phi) * spd + 0.8,
          Math.sin(phi) * Math.sin(theta) * spd,
          1.4 + Math.random() * 0.4,
          2.1,
          3.0,
          2.5,
          fwCol0,
          fwCol1,
          0.6,
        );
      }
    } else {
      // Peony (style 0) or Strobe Glitter Chrysanthemum (style 3) with inner trailing embers
      const count = 128;
      const isStrobe = style === 3;
      for (let i = 0; i < count; i++) {
        const u = (i + 0.5) / count;
        const phi = Math.acos(1 - 2 * u);
        const theta = Math.PI * (1 + Math.sqrt(5)) * i + (Math.random() - 0.5) * 0.25;
        const spd = (isStrobe ? 11.2 : 9.8) + Math.random() * 5.0;
        const vx = Math.sin(phi) * Math.cos(theta) * spd;
        const vy = Math.cos(phi) * spd + 1.0;
        const vz = Math.sin(phi) * Math.sin(theta) * spd;
        emitFwParticle(
          shell.x,
          shell.y,
          shell.z,
          vx,
          vy,
          vz,
          1.75 + Math.random() * 0.65,
          1.9,
          3.2,
          isStrobe ? 3.3 : 3.0,
          fwCol0,
          fwCol1,
          isStrobe ? 0.78 : 0.25,
        );
        if (i % 3 === 0) {
          emitFwParticle(
            shell.x,
            shell.y,
            shell.z,
            vx * 0.72,
            vy * 0.72,
            vz * 0.72,
            1.1 + Math.random() * 0.35,
            2.4,
            3.6,
            1.9,
            fwGoldCore,
            fwCol1,
            0.35,
          );
        }
      }
    }
    shell.active = false;
    onFireworkBurst?.();
  };

  let fwCooldown = 0;
  let wasFwActive = false;
  let lastTravel = Number.NaN;
  let lastWorldRoute: Route | null = null;
  let lastStationZ: number | null | undefined = undefined;
  let carvedStationU: number | null = null;

  const smoothMask = (edge0: number, edge1: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  };

  const syncStationTerrainCarve = (targetStationU: number | null) => {
    if (targetStationU === null && carvedStationU === null) return;
    if (targetStationU !== null && carvedStationU !== null && Math.abs(wrapZ(targetStationU - carvedStationU)) < 0.5) {
      return;
    }
    carvedStationU = targetStationU;
    const su = targetStationU;
    const sx = su !== null ? trackX(su) : 0;
    const angle = su !== null ? trackAngle(su) : 0;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    for (const chunk of landChunks) {
      const pos = chunk.mesh.geometry.attributes.position as THREE.BufferAttribute;
      let changed = false;
      for (let i = 0; i < pos.count; i++) {
        const origY = chunk.baseY[i];
        let nextY = origY;
        if (su !== null) {
          const u = chunk.uCenter + chunk.baseZ[i];
          const dzWorld = wrapZ(u - su);
          if (Math.abs(dzWorld) < 116) {
            const dxWorld = chunk.baseX[i] - sx;
            const localX = dxWorld * cosA - dzWorld * sinA;
            const localZ = dxWorld * sinA + dzWorld * cosA;
            if (localX < -1.5 && localX > -104 && localZ > -92 && localZ < 82) {
              const mx = Math.min(smoothMask(-1.5, -5.5, localX), 1 - smoothMask(-90, -104, localX));
              const mz = Math.min(smoothMask(-92, -74, localZ), 1 - smoothMask(64, 82, localZ));
              const mask = mx * mz;
              if (mask > 0.001) {
                const targetTerraceY = localX > -33 ? -0.24 : Math.min(8.5, (Math.abs(localX) - 33) * 0.12 - 0.2);
                nextY = Math.min(origY, THREE.MathUtils.lerp(origY, targetTerraceY, mask));
              }
            }
            // Fill any sunken river/pond depression near Station 2027 with smooth natural snow/ground
            if (origY < -0.18 && Math.abs(localX) < 92) {
              const fillZMask = 1 - smoothMask(76, 116, Math.abs(dzWorld));
              const fillXMask = 1 - smoothMask(62, 92, Math.abs(localX));
              const fillMask = fillZMask * fillXMask;
              if (fillMask > 0.001) {
                const distFromTrack = Math.abs(chunk.baseX[i] - trackX(u));
                const softSlope = Math.min(2.2, Math.max(0, (distFromTrack - 8) * 0.045));
                const fillY = -0.18 + softSlope;
                nextY = Math.max(nextY, THREE.MathUtils.lerp(origY, fillY, fillMask));
              }
            }
          }
        }
        if (Math.abs(pos.getY(i) - nextY) > 1e-4) {
          pos.setY(i, nextY);
          changed = true;
        }
      }
      if (changed) {
        pos.needsUpdate = true;
        chunk.mesh.geometry.computeVertexNormals();
      }
    }
  };

  const dummy = new THREE.Object3D();
  const targetColor = new THREE.Color();

  const update: WorldEnvironment['update'] = ({
    travel,
    speed,
    time,
    dt,
    route,
    paused,
    arrived,
    stationZ,
    chimneyWorldPos,
  }) => {
    const pal = routePalettes[route];
    const blend = paused ? 1 : 1 - Math.exp(-dt * 2.5);

    skyDome.uniforms.uTop.value.lerp(targetColor.set(pal.skyTop), blend);
    skyDome.uniforms.uHorizon.value.lerp(targetColor.set(pal.skyHorizon), blend);
    skyDome.uniforms.uDusk.value = THREE.MathUtils.lerp(skyDome.uniforms.uDusk.value, route === 'country' ? 1 : 0.15, blend);
    (scene.fog as THREE.FogExp2).color.lerp(targetColor.set(pal.fog), blend);

    groundMat.color.lerp(targetColor.set(pal.ground), blend);
    pineMat.color.lerp(targetColor.set(pal.pine), blend);
    mountainMatFar.color.lerp(targetColor.set(pal.mountain), blend);

    const isSnow = route === 'snow';
    const isRain = route === 'rain';
    const isCountry = route === 'country';

    landGroup.visible = true;
    const hideRiverForStation = stationZ !== null && Math.abs(wrapZ(136 - (stationZ + travel))) < 118;
    river.visible = !hideRiverForStation;

    snowCaps.visible = isSnow;
    aurora.visible = isSnow;
    auroraMat.uniforms.uTime.value = time;
    auroraMat.uniforms.uOpacity.value = isSnow ? 1.0 : 0.0;

    snowPoints.visible = isSnow;
    rainLines.visible = isRain;
    fireflyPoints.visible = isCountry;

    const worldMoved = Math.abs(travel - lastTravel) > 1e-5 || route !== lastWorldRoute || stationZ !== lastStationZ;
    if (worldMoved) {
      lastTravel = travel;
      lastWorldRoute = route;
      lastStationZ = stationZ;

      for (const chunk of landChunks) chunk.mesh.position.z = wrapZ(chunk.uCenter - travel);

      river.position.z = wrapZ(136 - travel);

      updateTrackRibbons(travel);

      for (let i = 0; i < TIE_COUNT; i++) {
        const rec = tieRecords[i];
        dummy.position.set(rec.x, 0.18, wrapZ(rec.u0 - travel));
        dummy.rotation.set(0, rec.angle, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        ties.setMatrixAt(i, dummy.matrix);
      }
      ties.instanceMatrix.needsUpdate = true;

      const curStationU = stationZ !== null ? stationZ + travel : null;
      for (const v of viaductUnits) {
        const nearSt = curStationU !== null && Math.abs(wrapZ(v.u0 - curStationU)) < 78;
        v.pier.visible = !nearSt;
        v.pier.position.set(trackX(v.u0), 0, wrapZ(v.u0 - travel));
        if (v.span && v.spanU !== undefined) {
          v.span.visible = !nearSt;
          v.span.position.set(trackX(v.spanU), 0, wrapZ(v.spanU - travel));
        }
      }

      const nearStationCut = stationZ !== null;
      const xTrackNow = trackX(travel);
      for (let i = 0; i < TREE_COUNT; i++) {
        const r = treeRecords[i];
        const tz = wrapZ(r.u0 - travel);
        const relTrack = r.x - trackX(r.u0);
        const relWorldX = r.x - xTrackNow;
        const clearWestCourtyard = nearStationCut && Math.abs(tz - stationZ!) < 86 && relTrack < -1.0 && relTrack > -102;
        const clearEastSightline =
          nearStationCut &&
          relTrack > 0 &&
          ((Math.abs(tz - stationZ!) < 46 && relTrack < 68) ||
            (stationZ! < 36 && tz > -34 && tz < 56 && relWorldX > -4 && relWorldX < 64));
        const stationClear = clearWestCourtyard || clearEastSightline;
        const s = stationClear ? 0.001 : r.scale;
        dummy.position.set(r.x, r.yLand, tz);
        dummy.rotation.set(0, r.rotY, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        trees.setMatrixAt(i, dummy.matrix);
        if (isSnow) snowCaps.setMatrixAt(i, dummy.matrix);
      }
      trees.instanceMatrix.needsUpdate = true;
      if (isSnow) snowCaps.instanceMatrix.needsUpdate = true;

      for (const p of poles) {
        if (p.onViaduct) continue;
        const pz = wrapZ(p.u0 - travel);
        const nearStation = nearStationCut && Math.abs(pz - stationZ!) < 58;
        p.group.visible = !nearStation;
        if (!nearStation) {
          const px = p.xLand;
          p.group.position.set(px, terrainHeight(p.u0, px) - 0.1, pz);
        }
      }

      for (const c of cottages) {
        const z = wrapZ(c.u0 - travel);
        const nearStation = nearStationCut && Math.abs(z - stationZ!) < 64;
        c.group.visible = !nearStation;
        if (!nearStation) {
          c.group.position.set(c.x, terrainHeight(c.u0, c.x) - 0.15, z);
          c.snowRoof.visible = isSnow;
        }
      }

      if (stationZ !== null) {
        station.visible = true;
        const su = stationZ + travel;
        station.position.set(trackX(su), 0, stationZ);
        station.rotation.y = trackAngle(su);
        syncStationTerrainCarve(su);
      } else {
        station.visible = false;
        syncStationTerrainCarve(null);
      }
    }

    stationCity.update({
      time,
      dt,
      route,
      paused,
      visible: stationZ !== null,
      stationDist: stationZ ?? 999,
      stationU: stationZ !== null ? stationZ + travel : null,
    });

    const fwActive = arrived || (stationZ !== null && stationZ > -26 && stationZ < 85);
    if (fwActive) {
      fireworkGroup.visible = true;
      if (stationZ !== null) {
        const su = stationZ + travel;
        fireworkGroup.position.set(trackX(su), 0, stationZ);
        fireworkGroup.rotation.y = trackAngle(su);
      } else {
        fireworkGroup.position.set(trackX(travel), 0, -4.0);
        fireworkGroup.rotation.y = 0;
      }

      if (!wasFwActive) {
        launchFireworkShell(true);
        launchFireworkShell(true);
        launchFireworkShell(false);
        fwCooldown = 0.28;
      }

      if (!paused) {
        fwCooldown -= dt;
        if (fwCooldown <= 0) {
          launchFireworkShell(false);
          fwCooldown = arrived ? 0.22 + Math.random() * 0.34 : 0.55 + Math.random() * 0.55;
        }

        for (const sh of fwShells) {
          if (sh.flashLife > 0) {
            sh.flashLife = Math.max(0, sh.flashLife - dt);
            const k = sh.flashLife / 0.36;
            (sh.flashSprite.material as THREE.SpriteMaterial).opacity = k * k * 0.68;
            const sc = 22 + (1 - k) * 18;
            sh.flashSprite.scale.set(sc, sc, 1);
            if (sh.flashLife <= 0) sh.flashSprite.visible = false;
          }
          if (!sh.active) continue;
          sh.vy -= 10.2 * dt;
          sh.x += sh.vx * dt;
          sh.y += sh.vy * dt;
          sh.z += sh.vz * dt;
          sh.trailAcc += dt;
          if (sh.trailAcc >= 0.024) {
            sh.trailAcc = 0;
            emitFwParticle(
              sh.x + (Math.random() - 0.5) * 0.25,
              sh.y,
              sh.z + (Math.random() - 0.5) * 0.25,
              (Math.random() - 0.5) * 0.8,
              -1.2,
              (Math.random() - 0.5) * 0.8,
              0.38,
              2.5,
              2.0,
              1.1,
              fwGoldCore,
              fwTrailEnd,
              0,
            );
          }
          if (sh.vy <= 0.6) {
            detonateFireworkShell(sh);
          }
        }

        for (let i = 0; i < MAX_FW_PARTICLES; i++) {
          const p = fwParticles[i];
          if (!p.active) {
            fwAlpha[i] = 0;
            continue;
          }
          p.life += dt;
          if (p.life >= p.maxLife) {
            p.active = false;
            fwAlpha[i] = 0;
            continue;
          }
          const dragMul = Math.exp(-p.drag * dt);
          p.vx *= dragMul;
          p.vy = p.vy * dragMul - p.gravity * dt;
          p.vz *= dragMul;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;

          const t = p.life / p.maxLife;
          const colorBlend = Math.min(1, t * 1.25);
          fwPos[i * 3] = p.x;
          fwPos[i * 3 + 1] = p.y;
          fwPos[i * 3 + 2] = p.z;
          fwCol[i * 3] = p.r0 + (p.r1 - p.r0) * colorBlend;
          fwCol[i * 3 + 1] = p.g0 + (p.g1 - p.g0) * colorBlend;
          fwCol[i * 3 + 2] = p.b0 + (p.b1 - p.b0) * colorBlend;

          let alpha = t < 0.08 ? t / 0.08 : Math.pow(1 - (t - 0.08) / 0.92, 1.45);
          if (p.twinkleAmt > 0 && t > 0.42) {
            alpha *= 1 - p.twinkleAmt * 0.55 * (0.5 + 0.5 * Math.sin(time * 28 + p.twinklePhase));
          }
          fwAlpha[i] = Math.max(0, alpha);
          fwSize[i] = p.size * (1 - t * 0.42);
        }
        fwPosAttr.needsUpdate = true;
        fwColAttr.needsUpdate = true;
        fwAlphaAttr.needsUpdate = true;
        fwSizeAttr.needsUpdate = true;
      }
    } else {
      fireworkGroup.visible = false;
      if (wasFwActive) {
        for (const sh of fwShells) {
          sh.active = false;
          sh.flashLife = 0;
          sh.flashSprite.visible = false;
        }
        for (let i = 0; i < MAX_FW_PARTICLES; i++) {
          fwParticles[i].active = false;
          fwAlpha[i] = 0;
        }
        fwAlphaAttr.needsUpdate = true;
      }
    }
    wasFwActive = fwActive;

    // Seed steam along chimney plume on very first frame so frame 0 looks rich & grounded
    if (!steamSeeded) {
      steamSeeded = true;
      for (let i = 0; i < STEAM_COUNT; i++) {
        const s = steamData[i];
        const age = s.age;
        s.x = chimneyWorldPos.x + (seeded(i + 2100) - 0.5) * 0.6 * age;
        s.y = chimneyWorldPos.y + age * 2.1;
        s.z = chimneyWorldPos.z - age * (speed * 0.78 + 1.2) * 1.4;
        s.vx = (seeded(i + 2100) - 0.5) * 0.85;
        s.vy = 1.6 + seeded(i + 2200) * 0.9;
        s.vz = -(speed * 0.78 + 1.2);
      }
    }

    for (let i = 0; i < STEAM_COUNT; i++) {
      const s = steamData[i];
      if (!paused) {
        s.age += dt * (0.28 + speed * 0.015);
        if (s.age >= 1) {
          s.age -= 1;
          s.x = chimneyWorldPos.x + (Math.random() - 0.5) * 0.16;
          s.y = chimneyWorldPos.y;
          s.z = chimneyWorldPos.z;
          s.vx = (Math.random() - 0.5) * 0.85;
          s.vy = 1.6 + Math.random() * 0.9;
          s.vz = -(speed * 0.78 + 1.2);
        } else {
          s.x += (s.vx + Math.sin(time * 1.4 + i) * 0.35) * dt;
          s.y += s.vy * (1 - s.age * 0.45) * dt;
          s.z += s.vz * dt;
        }
      }
      steamPositions[i * 3] = s.x;
      steamPositions[i * 3 + 1] = s.y;
      steamPositions[i * 3 + 2] = s.z;
      const fadeIn = Math.min(1, s.age * 5.5);
      const fadeOut = Math.pow(Math.max(0, 1 - s.age), 1.3);
      steamAlphas[i] = fadeIn * fadeOut * (arrived ? 0.32 : 0.58);
      steamSizes[i] = 0.95 + s.age * 5.0;
    }
    steamGeo.attributes.position.needsUpdate = true;
    steamGeo.attributes.aAlpha.needsUpdate = true;
    steamGeo.attributes.aSize.needsUpdate = true;

    if (isSnow && !paused) {
      for (let i = 0; i < SNOW_COUNT; i++) {
        snowPos[i * 3] += Math.sin(time * 0.9 + i) * dt * 0.55;
        snowPos[i * 3 + 1] -= dt * (1.8 + (i % 5) * 0.22);
        snowPos[i * 3 + 2] -= dt * (speed * 0.45);
        if (snowPos[i * 3 + 1] < 0) snowPos[i * 3 + 1] = 32;
        if (snowPos[i * 3 + 2] < -55) snowPos[i * 3 + 2] += 110;
      }
      snowGeo.attributes.position.needsUpdate = true;
    }

    if (isRain) {
      for (let i = 0; i < RAIN_COUNT; i++) {
        const b = rainBase[i];
        if (!paused) {
          b.y -= dt * 26;
          b.z -= dt * (speed * 0.75 + 4);
          if (b.y < 0) b.y += 34;
          if (b.z < -50) b.z += 100;
        }
        const idx = i * 6;
        rainPos[idx] = b.x;
        rainPos[idx + 1] = b.y;
        rainPos[idx + 2] = b.z;
        rainPos[idx + 3] = b.x - 0.14;
        rainPos[idx + 4] = b.y + b.len;
        rainPos[idx + 5] = b.z + 0.42;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    if (isCountry) {
      for (let i = 0; i < FIREFLY_COUNT; i++) {
        const f = fireflySeed[i];
        if (!paused) {
          f.z -= dt * speed * 0.55;
          if (f.z < -50) f.z += 100;
        }
        fireflyPos[i * 3] = f.x + Math.sin(time * 1.4 + f.phase) * 1.1;
        fireflyPos[i * 3 + 1] = f.y + Math.cos(time * 1.9 + f.phase) * 0.45;
        fireflyPos[i * 3 + 2] = f.z;
      }
      fireflyGeo.attributes.position.needsUpdate = true;
    }

    for (const l of lanterns) {
      if (!l.active) continue;
      if (!paused) {
        l.life += dt;
        l.mesh.position.x += (l.vx + Math.sin(time * 1.2 + l.life) * 0.32) * dt;
        l.mesh.position.y += l.vy * dt;
        l.mesh.position.z += (l.vz - speed * 0.14) * dt;
        const s = 1 - Math.max(0, (l.life - l.maxLife * 0.68) / (l.maxLife * 0.32));
        l.mesh.scale.setScalar(Math.max(0.01, s));
        if (l.life >= l.maxLife) {
          l.active = false;
          l.mesh.visible = false;
        }
      }
    }
  };

  const dispose = () => {
    haloTex.dispose();
    fwFlashTex.dispose();
    lanternHaloTex.dispose();
    steamTex.dispose();
    snowTex.dispose();
    fireflyTex.dispose();
    stationCity.dispose();
    scene.traverse(obj => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.LineSegments || obj instanceof THREE.Sprite) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach(m => m.dispose());
      }
    });
  };

  const setPixelRatio = (dpr: number) => {
    steamMat.uniforms.uPixelRatio.value = Math.min(dpr, 1.35);
    fwMat.uniforms.uPixelRatio.value = Math.min(dpr, 1.75);
  };

  return { update, spawnWishLanterns, setPixelRatio, dispose };
}
