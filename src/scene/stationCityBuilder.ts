import * as THREE from 'three';
import type { Route } from '../journey';
import { trackAngle, trackSlope, trackX } from './track';

export type StationCityHandle = {
  group: THREE.Group;
  update: (params: {
    time: number;
    dt: number;
    route: Route;
    paused: boolean;
    visible: boolean;
    stationDist: number;
    stationU: number | null;
  }) => void;
  dispose: () => void;
};

type BuildingStyle = 'cream' | 'warmStone' | 'slateBlue' | 'mutedRose' | 'timber';

type ChimRecord = {
  x: number;
  y: number;
  z: number;
  phase: number;
  speed: number;
};

function makeSeeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createSnowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c9dbe6';
  ctx.fillRect(0, 0, 256, 256);
  const rand = makeSeeded(9921);
  for (let i = 0; i < 420; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 3 + rand() * 14;
    ctx.fillStyle = rand() > 0.45 ? 'rgba(232,243,250,0.22)' : 'rgba(148,176,196,0.18)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftCircleTexture(inner: string, mid: string, outer: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.4, mid);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function createStoneMasonryTexture(baseHex: string, mortarHex: string, snowTint = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, 256, 256);

  const rand = makeSeeded(baseHex.length * 9137 + 41);
  const rows = 8;
  const rowH = 256 / rows;
  const base = new THREE.Color(baseHex);
  const work = new THREE.Color();

  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const colW = 256 / cols;
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let cl = -1; cl <= cols; cl++) {
      const shade = 0.86 + rand() * 0.24;
      work.copy(base).multiplyScalar(shade);
      if (snowTint && rand() > 0.72) work.lerp(new THREE.Color('#c8d8e0'), 0.14);
      ctx.fillStyle = `#${work.getHexString()}`;
      ctx.fillRect(cl * colW + offset + 2, r * rowH + 2, colW - 4, rowH - 4);

      // Subtle upper highlight bevel
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(cl * colW + offset + 2, r * rowH + 2, colW - 4, 3);
      // Subtle lower shadow
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(cl * colW + offset + 2, (r + 1) * rowH - 5, colW - 4, 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCobblePlazaTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#5f7079';
  ctx.fillRect(0, 0, 256, 256);

  const rand = makeSeeded(2027);
  const rows = 12;
  const cols = 8;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 === 0 ? 0 : cw * 0.5;
    for (let cl = -1; cl <= cols; cl++) {
      const v = 56 + Math.floor(rand() * 28);
      const b = v + 14;
      ctx.fillStyle = `rgb(${v},${v + 7},${b})`;
      ctx.fillRect(cl * cw + off + 1.5, r * rh + 1.5, cw - 3, rh - 3);
      if (rand() > 0.65) {
        ctx.fillStyle = 'rgba(210, 226, 236, 0.24)';
        ctx.fillRect(cl * cw + off + 1.5, r * rh + 1.5, cw - 3, rh * 0.35);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 7);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSlateRoofTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1b262e';
  ctx.fillRect(0, 0, 256, 256);

  const rand = makeSeeded(7731);
  const rows = 16;
  const cols = 10;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 === 0 ? 0 : cw * 0.5;
    for (let cl = -1; cl <= cols; cl++) {
      const tone = Math.floor(28 + rand() * 22);
      ctx.fillStyle = `rgb(${tone},${tone + 9},${tone + 18})`;
      ctx.fillRect(cl * cw + off + 1, r * rh + 1, cw - 2, rh - 2);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(cl * cw + off + 1, r * rh + 1, cw - 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGoldRibbedTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    grad.addColorStop(t, i % 2 === 0 ? '#ffd87a' : '#b7791b');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(255,244,200,0.2)';
  for (let y = 0; y < 256; y += 32) {
    ctx.fillRect(0, y, 256, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAlpineFacadeTextures(style: BuildingStyle): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const palettes: Record<BuildingStyle, { wall: string; base: string; trim: string; timber: string; seed: number }> = {
    cream: { wall: '#cbc1b0', base: '#7e7568', trim: '#e6dccb', timber: '#4a3628', seed: 101 },
    warmStone: { wall: '#9f9384', base: '#635b52', trim: '#c7bba8', timber: '#3d2e24', seed: 202 },
    slateBlue: { wall: '#5e707d', base: '#3d4a54', trim: '#a6b4bd', timber: '#2c343a', seed: 303 },
    mutedRose: { wall: '#9a7b75', base: '#604e4a', trim: '#cfbdb7', timber: '#3d2c28', seed: 404 },
    timber: { wall: '#6e523e', base: '#4c4641', trim: '#9c7f64', timber: '#3b291e', seed: 505 },
  };
  const p = palettes[style];
  const rand = makeSeeded(p.seed);

  const cMap = document.createElement('canvas');
  cMap.width = 256;
  cMap.height = 384;
  const ctx = cMap.getContext('2d')!;

  const cEm = document.createElement('canvas');
  cEm.width = 256;
  cEm.height = 384;
  const em = cEm.getContext('2d')!;
  em.fillStyle = '#000000';
  em.fillRect(0, 0, 256, 384);

  // Wall base coat
  ctx.fillStyle = p.wall;
  ctx.fillRect(0, 0, 256, 384);

  // Subtle vertical plaster/weathering streaks
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect(rand() * 256, 0, 4 + rand() * 14, 384);
  }

  // Ground-floor stone plinth / arcade band
  ctx.fillStyle = p.base;
  ctx.fillRect(0, 304, 256, 80);
  ctx.fillStyle = p.trim;
  ctx.fillRect(0, 300, 256, 6);

  // Half-timber alpine cross-beams
  if (style === 'timber' || style === 'cream') {
    ctx.fillStyle = p.timber;
    for (const y of [100, 200]) ctx.fillRect(0, y, 256, 7);
    for (const x of [0, 62, 126, 190, 249]) ctx.fillRect(x, 0, 7, 300);
    if (style === 'timber') {
      ctx.strokeStyle = p.timber;
      ctx.lineWidth = 4;
      for (const y of [0, 100, 200]) {
        ctx.beginPath();
        ctx.moveTo(4, y + 4);
        ctx.lineTo(62, y + 100);
        ctx.moveTo(252, y + 4);
        ctx.lineTo(194, y + 100);
        ctx.stroke();
      }
    }
  } else {
    // Classic European floor cornice belts
    ctx.fillStyle = p.trim;
    for (const y of [96, 198]) ctx.fillRect(0, y, 256, 5);
  }

  // Ground floor glowing shopfronts / arched windows
  const shopCount = 3;
  for (let i = 0; i < shopCount; i++) {
    const sx = 16 + i * 78;
    const sw = 62;
    const sh = 56;
    const sy = 318;
    const lit = rand() > 0.22;
    ctx.fillStyle = p.timber;
    ctx.fillRect(sx - 3, sy - 3, sw + 6, sh + 6);

    const winGrad = ctx.createLinearGradient(sx, sy, sx, sy + sh);
    if (lit) {
      winGrad.addColorStop(0, '#ffd485');
      winGrad.addColorStop(1, '#c97e31');
      ctx.fillStyle = winGrad;
      ctx.fillRect(sx, sy, sw, sh);
      em.fillStyle = winGrad;
      em.fillRect(sx, sy, sw, sh);
    } else {
      ctx.fillStyle = '#18242e';
      ctx.fillRect(sx, sy, sw, sh);
    }
    // Mullions
    ctx.fillStyle = p.timber;
    ctx.fillRect(sx + sw * 0.5 - 1.5, sy, 3, sh);
    ctx.fillRect(sx, sy + sh * 0.45, sw, 2.5);
    em.fillStyle = '#000000';
    em.fillRect(sx + sw * 0.5 - 1.5, sy, 3, sh);
    em.fillRect(sx, sy + sh * 0.45, sw, 2.5);
  }

  // Upper 3 stories of multi-pane alpine windows with varied warmth
  const rows = 3;
  const cols = 4;
  for (let r = 0; r < rows; r++) {
    const wy = 24 + r * 98;
    for (let cl = 0; cl < cols; cl++) {
      const wx = 18 + cl * 60;
      const ww = 34;
      const wh = 54;
      // Timber shutters on cream/timber styles
      if (style === 'cream' || style === 'mutedRose') {
        ctx.fillStyle = '#2d4542';
        ctx.fillRect(wx - 7, wy, 6, wh);
        ctx.fillRect(wx + ww + 1, wy, 6, wh);
      }
      // Stone frame + sill
      ctx.fillStyle = p.trim;
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
      ctx.fillRect(wx - 4, wy + wh + 2, ww + 8, 5);

      const roll = rand();
      if (roll > 0.32) {
        const warmColorTop = roll > 0.78 ? '#fff0c8' : roll > 0.55 ? '#ffd484' : '#f4ae56';
        const warmColorBot = roll > 0.78 ? '#e3b86d' : roll > 0.55 ? '#c47b2c' : '#8c4f1d';
        const wg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        wg.addColorStop(0, warmColorTop);
        wg.addColorStop(1, warmColorBot);
        ctx.fillStyle = wg;
        ctx.fillRect(wx, wy, ww, wh);
        em.fillStyle = wg;
        em.fillRect(wx, wy, ww, wh);
        // Subtle curtain corner shadow
        if (rand() > 0.55) {
          em.fillStyle = 'rgba(0,0,0,0.35)';
          em.fillRect(wx, wy, ww * 0.25, wh);
          em.fillRect(wx + ww * 0.75, wy, ww * 0.25, wh);
        }
      } else {
        ctx.fillStyle = '#1b2833';
        ctx.fillRect(wx, wy, ww, wh);
      }

      // Window cross mullions
      ctx.fillStyle = p.timber;
      ctx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
      ctx.fillRect(wx, wy + wh * 0.42, ww, 2);
      em.fillStyle = '#000000';
      em.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
      em.fillRect(wx, wy + wh * 0.42, ww, 2);
    }
  }

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  const emissiveMap = new THREE.CanvasTexture(cEm);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.ClampToEdgeWrapping;
  return { map, emissiveMap };
}

function createCathedralWindowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#ffe89e');
  grad.addColorStop(0.55, '#f2b14a');
  grad.addColorStop(1, '#c96f2e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  // Subtle jewel-toned stained glass diamond lattice
  ctx.strokeStyle = '#332215';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 120, 248);
  ctx.fillStyle = 'rgba(205, 86, 62, 0.25)';
  ctx.fillRect(10, 10, 48, 80);
  ctx.fillStyle = 'rgba(72, 165, 195, 0.22)';
  ctx.fillRect(70, 10, 48, 80);
  ctx.beginPath();
  ctx.moveTo(64, 0);
  ctx.lineTo(64, 256);
  for (let y = 32; y < 256; y += 32) {
    ctx.moveTo(0, y);
    ctx.lineTo(128, y);
  }
  ctx.stroke();

  // Arched Gothic top tracery circle
  ctx.beginPath();
  ctx.arc(64, 54, 28, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRoseWindowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#181412';
  ctx.fillRect(0, 0, 256, 256);

  const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
  g.addColorStop(0, '#fff4cf');
  g.addColorStop(0.35, '#ffbe55');
  g.addColorStop(0.7, '#d46c38');
  g.addColorStop(1, '#263a52');
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();

  ctx.strokeStyle = '#241d17';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(128, 128, 68, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI * 2) / 12;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(128 + Math.cos(a) * 116, 128 + Math.sin(a) * 116);
    ctx.stroke();
    ctx.fillStyle = i % 2 === 0 ? 'rgba(92, 178, 210, 0.38)' : 'rgba(220, 92, 74, 0.36)';
    ctx.beginPath();
    ctx.arc(128 + Math.cos(a + Math.PI / 12) * 90, 128 + Math.sin(a + Math.PI / 12) * 90, 12, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStationCanopyGlassTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#1f3644');
  grad.addColorStop(0.5, '#3b515c');
  grad.addColorStop(1, '#20333f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#132028';
  ctx.lineWidth = 4;
  for (let x = 0; x <= 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }
  for (let y = 0; y <= 128; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStationSignTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0e2c28';
  ctx.fillRect(0, 0, 640, 160);
  ctx.strokeStyle = '#e0be80';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 620, 140);
  ctx.strokeStyle = 'rgba(224,190,128,0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, 600, 120);
  ctx.fillStyle = '#faf0d6';
  ctx.font = '600 54px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('STATION 2027', 320, 68);
  ctx.fillStyle = '#e0be80';
  ctx.font = '500 20px sans-serif';
  ctx.fillText('WELCOMES YOU', 320, 118);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createClockTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 20, 128, 128, 122);
  g.addColorStop(0, '#fff7de');
  g.addColorStop(1, '#e8cfa0');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#a47d3d';
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.strokeStyle = '#1d2b2e';
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    ctx.lineWidth = i % 3 === 0 ? 5 : 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 86, 128 + Math.sin(a) * 86);
    ctx.lineTo(128 + Math.cos(a) * 102, 128 + Math.sin(a) * 102);
    ctx.stroke();
  }
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128, 44);
  ctx.moveTo(128, 128);
  ctx.lineTo(128, 60);
  ctx.stroke();
  ctx.fillStyle = '#1d2b2e';
  ctx.beginPath();
  ctx.arc(128, 128, 8, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Computes where the real curved railway track crosses a station-local Z = lz slice. */
function trackLocalAt(su: number, lz: number): { lx: number; ang: number } {
  const sx = trackX(su);
  const sAng = trackAngle(su);
  const cosA = Math.cos(sAng);
  const sinA = Math.sin(sAng);
  let du = lz * cosA;
  for (let it = 0; it < 3; it++) {
    const dxW = trackX(su + du) - sx;
    const curLz = dxW * sinA + du * cosA;
    const slope = trackSlope(su + du);
    du += (lz - curLz) / Math.max(0.25, slope * sinA + cosA);
  }
  const dxW = trackX(su + du) - sx;
  const lx = dxW * cosA - du * sinA;
  return { lx, ang: trackAngle(su + du) - sAng };
}

/** Builds a clean extruded architectural slab whose -X/+X edges follow arbitrary functions of local Z. */
function buildCurvedSlabGeometry(
  z0: number,
  z1: number,
  segs: number,
  yBot: number,
  yTop: number,
  xLeftFn: (z: number) => number,
  xRightFn: (z: number) => number,
  uvScale = 0.08,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  const pushQuad = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    n: [number, number, number],
    uv0: [number, number],
    uv1: [number, number],
    uv2: [number, number],
    uv3: [number, number],
  ) => {
    for (const [p, uv] of [
      [p0, uv0],
      [p1, uv1],
      [p2, uv2],
      [p0, uv0],
      [p2, uv2],
      [p3, uv3],
    ] as const) {
      positions.push(p[0], p[1], p[2]);
      normals.push(n[0], n[1], n[2]);
      uvs.push(uv[0], uv[1]);
    }
  };

  const zs: number[] = [];
  const xLs: number[] = [];
  const xRs: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const z = z0 + ((z1 - z0) * i) / segs;
    zs.push(z);
    xLs.push(xLeftFn(z));
    xRs.push(xRightFn(z));
  }

  for (let i = 0; i < segs; i++) {
    const za = zs[i];
    const zb = zs[i + 1];
    const xla = xLs[i];
    const xra = xRs[i];
    const xlb = xLs[i + 1];
    const xrb = xRs[i + 1];
    // Top face (+Y)
    pushQuad(
      [xla, yTop, za],
      [xlb, yTop, zb],
      [xrb, yTop, zb],
      [xra, yTop, za],
      [0, 1, 0],
      [xla * uvScale, za * uvScale],
      [xlb * uvScale, zb * uvScale],
      [xrb * uvScale, zb * uvScale],
      [xra * uvScale, za * uvScale],
    );
    // Outer -X wall
    pushQuad(
      [xla, yBot, za],
      [xlb, yBot, zb],
      [xlb, yTop, zb],
      [xla, yTop, za],
      [-1, 0, 0],
      [za * uvScale, yBot * uvScale],
      [zb * uvScale, yBot * uvScale],
      [zb * uvScale, yTop * uvScale],
      [za * uvScale, yTop * uvScale],
    );
    // Inner +X wall facing the curved track
    pushQuad(
      [xra, yBot, za],
      [xra, yTop, za],
      [xrb, yTop, zb],
      [xrb, yBot, zb],
      [1, 0, 0],
      [za * uvScale, yBot * uvScale],
      [za * uvScale, yTop * uvScale],
      [zb * uvScale, yTop * uvScale],
      [zb * uvScale, yBot * uvScale],
    );
  }
  // Rear end cap (-Z)
  pushQuad(
    [xLs[0], yBot, zs[0]],
    [xLs[0], yTop, zs[0]],
    [xRs[0], yTop, zs[0]],
    [xRs[0], yBot, zs[0]],
    [0, 0, -1],
    [xLs[0] * uvScale, yBot * uvScale],
    [xLs[0] * uvScale, yTop * uvScale],
    [xRs[0] * uvScale, yTop * uvScale],
    [xRs[0] * uvScale, yBot * uvScale],
  );
  // Front end cap (+Z)
  const n = segs;
  pushQuad(
    [xLs[n], yBot, zs[n]],
    [xRs[n], yBot, zs[n]],
    [xRs[n], yTop, zs[n]],
    [xLs[n], yTop, zs[n]],
    [0, 0, 1],
    [xLs[n] * uvScale, yBot * uvScale],
    [xRs[n] * uvScale, yBot * uvScale],
    [xRs[n] * uvScale, yTop * uvScale],
    [xLs[n] * uvScale, yTop * uvScale],
  );

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

/** Creates a pitched triangular prism roof (ridge along Z) with overhanging eaves and optional thick snow blanket. */
function makePitchedRoofGeometry(widthX: number, ridgeH: number, lengthZ: number): THREE.ExtrudeGeometry {
  const hw = widthX * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(0, ridgeH);
  shape.lineTo(hw, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: lengthZ, bevelEnabled: false });
  geo.translate(0, 0, -lengthZ * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/** Creates a classic European curved train-shed arch canopy profile extruded along Z. */
function makeVaultCanopyGeometry(spanX: number, riseY: number, thickness: number, lengthZ: number): THREE.ExtrudeGeometry {
  const hw = spanX * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.quadraticCurveTo(0, riseY + thickness, hw, 0);
  shape.lineTo(hw, -thickness);
  shape.quadraticCurveTo(0, riseY, -hw, -thickness);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: lengthZ, bevelEnabled: false, curveSegments: 14 });
  geo.translate(0, 0, -lengthZ * 0.5);
  geo.computeVertexNormals();
  return geo;
}

export function buildStationCity(initialRoute: Route, seed: number): StationCityHandle {
  const rand = makeSeeded(seed * 31 + 2027);
  const group = new THREE.Group();
  const texturesToDispose: THREE.Texture[] = [];
  const registerTex = <T extends THREE.Texture>(t: T): T => {
    texturesToDispose.push(t);
    return t;
  };

  // --- Shared procedural PBR textures ---
  const ashlarTex = registerTex(createStoneMasonryTexture('#c8bfb0', '#595147', true));
  ashlarTex.repeat.set(3, 2);
  const darkStoneTex = registerTex(createStoneMasonryTexture('#5c676e', '#2f383e', false));
  darkStoneTex.repeat.set(4, 2);
  const cobbleTex = registerTex(createCobblePlazaTexture());
  const slateRoofTex = registerTex(createSlateRoofTexture());
  const goldRibTex = registerTex(createGoldRibbedTexture());
  const lancetTex = registerTex(createCathedralWindowTexture());
  const roseTex = registerTex(createRoseWindowTexture());
  const canopyGlassTex = registerTex(createStationCanopyGlassTexture());
  const signTex = registerTex(createStationSignTexture());
  const clockTex = registerTex(createClockTexture());
  const snowTex = registerTex(createSnowTexture());
  const spireHaloTex = registerTex(createSoftCircleTexture('rgba(255,226,142,0.72)', 'rgba(255,178,68,0.22)', 'rgba(255,150,48,0)'));
  const lampHaloTex = registerTex(createSoftCircleTexture('rgba(255,214,132,0.72)', 'rgba(255,172,72,0.22)', 'rgba(255,148,48,0)'));
  const cityGlowTex = registerTex(createSoftCircleTexture('rgba(255,196,112,0.42)', 'rgba(240,148,74,0.14)', 'rgba(220,120,50,0)'));
  const smokeTex = registerTex(createSoftCircleTexture('rgba(226,236,244,0.68)', 'rgba(195,212,224,0.28)', 'rgba(170,190,206,0)'));

  const facadeStyles: BuildingStyle[] = ['cream', 'warmStone', 'slateBlue', 'mutedRose', 'timber'];
  const facadeMats = new Map<BuildingStyle, THREE.MeshStandardMaterial>();
  for (const st of facadeStyles) {
    const { map, emissiveMap } = createAlpineFacadeTextures(st);
    registerTex(map);
    registerTex(emissiveMap);
    facadeMats.set(
      st,
      new THREE.MeshStandardMaterial({
        map,
        emissiveMap,
        emissive: new THREE.Color('#ffdfb0'),
        emissiveIntensity: 0.92,
        roughness: 0.78,
        metalness: 0.04,
      }),
    );
  }

  // --- Shared architectural materials ---
  const stoneMat = new THREE.MeshStandardMaterial({ map: darkStoneTex, color: '#9aa4aa', roughness: 0.86, metalness: 0.05 });
  const marbleMat = new THREE.MeshStandardMaterial({ map: ashlarTex, color: '#e2dacb', roughness: 0.58, metalness: 0.06 });
  const trimStoneMat = new THREE.MeshStandardMaterial({ color: '#cfc5b4', roughness: 0.62, metalness: 0.05 });
  const plazaMat = new THREE.MeshStandardMaterial({ map: cobbleTex, color: '#a8b7be', roughness: 0.68, metalness: 0.08 });
  const slateRoofMat = new THREE.MeshStandardMaterial({ map: slateRoofTex, color: '#8da1ad', roughness: 0.58, metalness: 0.22 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1d272c', roughness: 0.44, metalness: 0.68 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#4d3728', roughness: 0.82, metalness: 0.05 });
  const snowBlanketMat = new THREE.MeshStandardMaterial({ map: snowTex, color: '#cfe0eb', roughness: 0.9, metalness: 0.02 });
  const goldSpireMat = new THREE.MeshStandardMaterial({
    map: goldRibTex,
    color: '#ffe086',
    emissive: '#b57312',
    emissiveIntensity: 0.52,
    roughness: 0.18,
    metalness: 0.88,
  });
  const canopyGlassMat = new THREE.MeshStandardMaterial({
    map: canopyGlassTex,
    emissive: '#4d3720',
    emissiveIntensity: 0.45,
    roughness: 0.24,
    metalness: 0.35,
    transparent: true,
    opacity: 0.9,
  });
  const lancetGlowMat = new THREE.MeshBasicMaterial({ map: lancetTex });
  const roseGlowMat = new THREE.MeshBasicMaterial({ map: roseTex });
  const portalGlowMat = new THREE.MeshBasicMaterial({ color: '#ffca72' });
  const warmLampMat = new THREE.MeshBasicMaterial({ color: '#ffe4a3' });
  const pineGreenMat = new THREE.MeshLambertMaterial({ color: '#173832' });
  const snowCapsToToggle: THREE.Object3D[] = [];

  const spireHaloMat = new THREE.SpriteMaterial({
    map: spireHaloTex,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const lampHaloMat = new THREE.SpriteMaterial({
    map: lampHaloTex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const portalHaloMat = new THREE.SpriteMaterial({
    map: spireHaloTex,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  const isSnowInit = initialRoute === 'snow';
  const trackSnow = <T extends THREE.Object3D>(obj: T): T => {
    obj.visible = isSnowInit;
    snowCapsToToggle.push(obj);
    return obj;
  };

  // --- Soft warm city atmospheric glow behind the town (makes night skyline feel genuinely lit) ---
  const cityGlowSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: cityGlowTex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  cityGlowSprite.position.set(-46, 11.5, -4);
  cityGlowSprite.scale.set(112, 42, 1);
  group.add(cityGlowSprite);

  // Subtle warm local plaza bounce lights (auto-attenuated when far away)
  const plazaLightMain = new THREE.PointLight('#ffca7a', 26, 48, 1.5);
  plazaLightMain.position.set(-12.5, 8.2, -3.0);
  const plazaLightNorth = new THREE.PointLight('#ffc36b', 18, 42, 1.5);
  plazaLightNorth.position.set(-22, 10.5, -28);
  const plazaLightSouth = new THREE.PointLight('#ffc36b', 18, 42, 1.5);
  plazaLightSouth.position.set(-22, 10.5, 22);
  group.add(plazaLightMain, plazaLightNorth, plazaLightSouth);

  // =========================================================================
  // 1. GRAND ALPINE TERMINUS PLATFORM, TOWN PLAZA & VAULTED IRON TRAIN SHEDS
  //    All trackside edges dynamically hug the real curved railway track!
  // =========================================================================
  const platSubPier = new THREE.Mesh(new THREE.BufferGeometry(), stoneMat);
  const stationPlatform = new THREE.Mesh(new THREE.BufferGeometry(), plazaMat);
  const stationCoping = new THREE.Mesh(new THREE.BufferGeometry(), trimStoneMat);
  const stationGoldEdge = new THREE.Mesh(new THREE.BufferGeometry(), goldSpireMat);
  const civicSubBase = new THREE.Mesh(new THREE.BufferGeometry(), stoneMat);
  const civicDeck = new THREE.Mesh(new THREE.BufferGeometry(), plazaMat);
  group.add(platSubPier, stationPlatform, stationCoping, stationGoldEdge, civicSubBase, civicDeck);

  // Twin flanking curved iron-and-glass train shed wings (aligned tangent to curved track!)
  const shedGlassGeo = makeVaultCanopyGeometry(5.6, 1.35, 0.14, 17.5);
  const shedSnowGeo = makeVaultCanopyGeometry(5.85, 1.4, 0.22, 17.7);
  const shedRibGeo = makeVaultCanopyGeometry(5.76, 1.4, 0.2, 0.22);
  const shedWings: { wingGroup: THREE.Group; wingZ: number }[] = [];

  for (const wingZ of [-17.6, 10.6]) {
    const wingGroup = new THREE.Group();
    wingGroup.position.set(0, 0, wingZ);
    const glassRoof = new THREE.Mesh(shedGlassGeo, canopyGlassMat);
    glassRoof.position.set(-5.4, 4.95, 0);
    const snowRoof = trackSnow(new THREE.Mesh(shedSnowGeo, snowBlanketMat));
    snowRoof.position.set(-5.4, 5.14, 0);
    wingGroup.add(glassRoof, snowRoof);

    for (const rz of [-8.4, -4.2, 0, 4.2, 8.4]) {
      const rib = new THREE.Mesh(shedRibGeo, ironMat);
      rib.position.set(-5.4, 4.98, rz);
      wingGroup.add(rib);
    }
    for (const pz of [-8.0, -2.7, 2.7, 8.0]) {
      for (const px of [-7.9, -2.9]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 4.15, 8), ironMat);
        col.position.set(px, 2.95, pz);
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.42), ironMat);
        base.position.set(px, 1.04, pz);
        wingGroup.add(col, base);
      }
    }
    for (const lz of [-6.0, 0, 6.0]) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 6), ironMat);
      cord.position.set(-5.4, 5.15, lz);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), warmLampMat);
      orb.position.set(-5.4, 4.58, lz);
      const halo = new THREE.Sprite(lampHaloMat);
      halo.scale.set(4.0, 4.0, 1);
      halo.position.set(-5.4, 4.58, lz);
      wingGroup.add(cord, orb, halo);
    }
    group.add(wingGroup);
    shedWings.push({ wingGroup, wingZ });
  }

  // Station benches aligned to the curved platform
  const benchHandles: { bench: THREE.Group; z: number }[] = [];
  for (const bz of [-21, -13, -7.2, 5.6, 13.5]) {
    const bench = new THREE.Group();
    bench.position.set(-6.0, 0, bz);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 2.4), woodMat);
    seat.position.set(0, 1.38, 0);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 2.4), woodMat);
    back.position.set(-0.32, 1.72, 0);
    bench.add(seat, back);
    for (const lo of [-0.95, 0.95]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.46, 0.1), ironMat);
      leg.position.set(0, 1.15, lo);
      bench.add(leg);
    }
    group.add(bench);
    benchHandles.push({ bench, z: bz });
  }

  // Hanging marquee STATION 2027 sign & backlit clock
  const signMaterials = [
    new THREE.MeshBasicMaterial({ map: signTex }),
    new THREE.MeshBasicMaterial({ map: signTex }),
    ironMat,
    ironMat,
    ironMat,
    ironMat,
  ];
  const signMainGroup = new THREE.Group();
  signMainGroup.position.set(-3.2, 0, 4.4);
  const signBoardMain = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 4.8), signMaterials);
  signBoardMain.position.set(0, 4.18, 0);
  signMainGroup.add(signBoardMain);
  for (const bz of [-1.9, 1.9]) {
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.65, 6), ironMat);
    br.position.set(0, 4.85, bz);
    signMainGroup.add(br);
  }
  // Dedicated low signboard framed cleanly above the bottom timing pill inside Window Seat view
  const signWinGroup = new THREE.Group();
  signWinGroup.position.set(-6.3, 0, -1.65);
  const signBoardWindow = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.56, 2.2), signMaterials);
  signBoardWindow.position.set(0, 2.28, 0);
  signWinGroup.add(signBoardWindow);
  for (const bz of [-0.87, 0.87]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.54, 6), ironMat);
    post.position.set(0, 1.48, bz);
    signWinGroup.add(post);
  }
  const clockFace = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.62, 0.14, 24),
    [ironMat, new THREE.MeshBasicMaterial({ map: clockTex }), new THREE.MeshBasicMaterial({ map: clockTex })],
  );
  clockFace.rotation.z = Math.PI / 2;
  clockFace.position.set(-3.0, 4.12, 0.4);
  group.add(signMainGroup, signWinGroup, clockFace);

  // =========================================================================
  // 2. MONUMENTAL 2027 ALPINE CATHEDRAL / SANCTUARY & GOLDEN SPEAR SPIRE
  // =========================================================================
  const temple = new THREE.Group();
  group.add(temple);

  // Stepped ashlar terrace & broad grand staircases
  const tPier = new THREE.Mesh(new THREE.BoxGeometry(22.5, 6.2, 33), stoneMat);
  tPier.position.set(-19.5, -3.1, -3.0);
  const terrace1 = new THREE.Mesh(new THREE.BoxGeometry(22.0, 1.75, 32.0), stoneMat);
  terrace1.position.set(-19.5, 0.55, -3.0);
  const terrace2 = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.86, 29.0), marbleMat);
  terrace2.position.set(-20.4, 1.82, -3.0);
  const terraceTrim = new THREE.Mesh(new THREE.BoxGeometry(18.85, 0.16, 29.35), goldSpireMat);
  terraceTrim.position.set(-20.4, 2.13, -3.0);
  const terraceSnow = trackSnow(new THREE.Mesh(new THREE.BoxGeometry(18.4, 0.12, 28.8), snowBlanketMat));
  terraceSnow.position.set(-20.4, 2.31, -3.0);
  temple.add(tPier, terrace1, terrace2, terraceTrim, terraceSnow);

  for (let st = 0; st < 5; st++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.28, 13.4), marbleMat);
    step.position.set(-8.6 - st * 0.48, 0.96 + st * 0.27, -3.0);
    temple.add(step);
  }

  // Grand stone balustrades framing the staircase
  for (const bz of [-10.0, 4.0]) {
    const railBase = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.95, 0.65), trimStoneMat);
    railBase.position.set(-9.7, 1.68, bz);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), warmLampMat);
    orb.position.set(-8.5, 2.48, bz);
    const halo = new THREE.Sprite(lampHaloMat);
    halo.scale.set(3.2, 3.2, 1);
    halo.position.set(-8.5, 2.48, bz);
    temple.add(railBase, orb, halo);
  }

  // Central Cathedral Sanctum Hall with Pitched Snow-Laden Roof & Buttresses
  const sanctumBody = new THREE.Mesh(new THREE.BoxGeometry(11.4, 7.0, 15.6), marbleMat);
  sanctumBody.position.set(-22.2, 5.7, -3.0);
  const sanctumBelt = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.28, 16.0), trimStoneMat);
  sanctumBelt.position.set(-22.2, 5.9, -3.0);
  const sanctumGoldBelt = new THREE.Mesh(new THREE.BoxGeometry(11.9, 0.14, 16.1), goldSpireMat);
  sanctumGoldBelt.position.set(-22.2, 9.25, -3.0);
  temple.add(sanctumBody, sanctumBelt, sanctumGoldBelt);

  // Steep cathedral pitched roof running along Z + snow blanket
  const cathRoof = new THREE.Mesh(makePitchedRoofGeometry(12.6, 3.2, 16.4), slateRoofMat);
  cathRoof.position.set(-22.2, 9.25, -3.0);
  const cathSnow = trackSnow(new THREE.Mesh(makePitchedRoofGeometry(12.9, 3.3, 16.6), snowBlanketMat));
  cathSnow.position.set(-22.2, 9.48, -3.0);
  temple.add(cathRoof, cathSnow);

  // Grand arched front portico colonnade (8 fluted columns with plinths & gilded capitals)
  const colGeo = new THREE.CylinderGeometry(0.28, 0.34, 5.6, 12);
  const colBaseGeo = new THREE.BoxGeometry(0.9, 0.42, 0.9);
  const colCapGeo = new THREE.CylinderGeometry(0.5, 0.32, 0.38, 12);
  for (let ci = 0; ci < 8; ci++) {
    const cz = -15.2 + ci * 3.48;
    const col = new THREE.Mesh(colGeo, marbleMat);
    col.position.set(-15.0, 5.1, cz);
    const base = new THREE.Mesh(colBaseGeo, stoneMat);
    base.position.set(-15.0, 2.42, cz);
    const cap = new THREE.Mesh(colCapGeo, goldSpireMat);
    cap.position.set(-15.0, 8.0, cz);
    temple.add(col, base, cap);

    if (ci % 2 === 1) {
      const sh = new THREE.Sprite(lampHaloMat);
      sh.scale.set(3.4, 3.4, 1);
      sh.position.set(-14.5, 5.0, cz);
      temple.add(sh);
    }
  }
  const entablature = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.7, 27.6), marbleMat);
  entablature.position.set(-15.0, 8.48, -3.0);
  const entabGold = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 27.8), goldSpireMat);
  entabGold.position.set(-15.0, 8.88, -3.0);
  const entabSnow = trackSnow(new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.24, 27.8), snowBlanketMat));
  entabSnow.position.set(-15.0, 9.05, -3.0);
  temple.add(entablature, entabGold, entabSnow);

  // Projecting Cathedral Entrance Portal + Ornate Rose Window + Glowing Stained Glass Lancets
  const portalGable = new THREE.Mesh(makePitchedRoofGeometry(6.2, 2.3, 2.2), marbleMat);
  portalGable.rotation.y = Math.PI / 2;
  portalGable.position.set(-15.8, 8.9, -3.0);
  const portalSnow = trackSnow(new THREE.Mesh(makePitchedRoofGeometry(6.5, 2.35, 2.35), snowBlanketMat));
  portalSnow.rotation.y = Math.PI / 2;
  portalSnow.position.set(-15.8, 9.1, -3.0);
  const portalFrame = new THREE.Mesh(new THREE.BoxGeometry(0.7, 4.8, 4.2), goldSpireMat);
  portalFrame.position.set(-16.4, 4.65, -3.0);
  const portalArch = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.72, 20, 1, false, 0, Math.PI), goldSpireMat);
  portalArch.rotation.z = Math.PI / 2;
  portalArch.position.set(-16.4, 6.9, -3.0);
  const portalInner = new THREE.Mesh(new THREE.BoxGeometry(0.78, 4.4, 3.4), portalGlowMat);
  portalInner.position.set(-16.36, 4.5, -3.0);
  const portalInnerArch = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.78, 20, 1, false, 0, Math.PI), portalGlowMat);
  portalInnerArch.rotation.z = Math.PI / 2;
  portalInnerArch.position.set(-16.36, 6.82, -3.0);
  // Mount Rose Window proudly flush on the front pediment face so it is never occluded by portalGable!
  const roseRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.14, 10, 28), goldSpireMat);
  roseRing.rotation.y = Math.PI / 2;
  roseRing.position.set(-14.62, 10.02, -3.0);
  const roseWin = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.14, 0.18, 28), [goldSpireMat, roseGlowMat, roseGlowMat]);
  roseWin.rotation.z = Math.PI / 2;
  roseWin.position.set(-14.65, 10.02, -3.0);
  const roseHalo = new THREE.Sprite(portalHaloMat);
  roseHalo.scale.set(4.4, 4.4, 1);
  roseHalo.position.set(-14.25, 10.02, -3.0);
  temple.add(portalGable, portalSnow, portalFrame, portalArch, portalInner, portalInnerArch, roseRing, roseWin, roseHalo);

  // Stained-glass lancet windows flanking portal
  for (const wz of [-8.8, -7.0, -5.3, -0.7, 1.0, 2.8]) {
    const winMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.8, 0.98), lancetGlowMat);
    winMesh.position.set(-16.42, 5.15, wz);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.26, 4.05, 1.18), trimStoneMat);
    frame.position.set(-16.45, 5.15, wz);
    temple.add(frame, winMesh);
  }
  const sanctumLightHalo = new THREE.Sprite(portalHaloMat);
  sanctumLightHalo.scale.set(9.0, 6.2, 1);
  sanctumLightHalo.position.set(-15.5, 5.1, -3.0);
  temple.add(sanctumLightHalo);

  // Twin Flanking Gothic/Alpine Belfry Bell-Towers with steep slate spires & golden spear finials
  for (const sideZ of [-13.2, 7.2]) {
    const towerBase = new THREE.Mesh(new THREE.BoxGeometry(6.8, 10.4, 6.4), marbleMat);
    towerBase.position.set(-21.8, 7.35, sideZ);
    const belfryBelt = new THREE.Mesh(new THREE.BoxGeometry(7.25, 0.34, 6.85), trimStoneMat);
    belfryBelt.position.set(-21.8, 12.6, sideZ);
    const belfryLantern = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.8, 5.4), stoneMat);
    belfryLantern.position.set(-21.8, 14.1, sideZ);
    const belfryGlow = new THREE.Mesh(new THREE.BoxGeometry(5.78, 1.75, 2.2), lancetGlowMat);
    belfryGlow.position.set(-21.8, 14.1, sideZ);
    const frontWin = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.2, 1.5), lancetGlowMat);
    frontWin.position.set(-18.3, 6.6, sideZ);
    const upperWin = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.2, 1.2), lancetGlowMat);
    upperWin.position.set(-18.3, 10.4, sideZ);
    const spireRoof = new THREE.Mesh(new THREE.ConeGeometry(4.1, 6.2, 8), slateRoofMat);
    spireRoof.position.set(-21.8, 18.55, sideZ);
    // Clean upper-slope snow cap matching exact cone pitch (no jagged mid-skirt)
    const spireSnow = trackSnow(new THREE.Mesh(new THREE.ConeGeometry(3.25, 4.92, 8), snowBlanketMat));
    spireSnow.position.set(-21.8, 19.35, sideZ);
    const finialShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, 2.4, 8), goldSpireMat);
    finialShaft.position.set(-21.8, 22.1, sideZ);
    const finialBlade = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.9, 4), goldSpireMat);
    finialBlade.position.set(-21.8, 23.95, sideZ);
    const sideHalo = new THREE.Sprite(spireHaloMat);
    sideHalo.scale.set(3.4, 3.4, 1);
    sideHalo.position.set(-21.8, 24.9, sideZ);
    temple.add(
      towerBase,
      belfryBelt,
      belfryLantern,
      belfryGlow,
      frontWin,
      upperWin,
      spireRoof,
      spireSnow,
      finialShaft,
      finialBlade,
      sideHalo,
    );
  }

  // Central Tiered Octagonal Drum, Ribbed Gilded Dome, Ornate Cupola & Monumental Golden Spear Pinnacle
  const drumBase = new THREE.Mesh(new THREE.BoxGeometry(8.6, 2.1, 10.8), marbleMat);
  drumBase.position.set(-22.2, 10.9, -3.0);
  const drumTrim = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.24, 11.2), goldSpireMat);
  drumTrim.position.set(-22.2, 12.0, -3.0);
  const drumOct = new THREE.Mesh(new THREE.CylinderGeometry(3.85, 4.15, 3.0, 8), marbleMat);
  drumOct.position.set(-22.2, 13.55, -3.0);
  for (let wi = 0; wi < 8; wi++) {
    const a = (wi * Math.PI * 2) / 8;
    const dw = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.75, 0.92), lancetGlowMat);
    dw.position.set(-22.2 + Math.cos(a) * 3.92, 13.55, -3.0 + Math.sin(a) * 3.92);
    dw.rotation.y = -a;
    temple.add(dw);
  }
  const domeRing = new THREE.Mesh(new THREE.CylinderGeometry(4.05, 4.15, 0.35, 16), goldSpireMat);
  domeRing.position.set(-22.2, 15.1, -3.0);
  const goldenDome = new THREE.Mesh(
    new THREE.SphereGeometry(3.85, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
    goldSpireMat,
  );
  goldenDome.position.set(-22.2, 15.18, -3.0);
  const cupolaDrum = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 1.8, 10), marbleMat);
  cupolaDrum.position.set(-22.2, 19.3, -3.0);
  const cupolaGlow = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.95, 10), portalGlowMat);
  cupolaGlow.position.set(-22.2, 19.3, -3.0);
  const cupolaCap = new THREE.Mesh(new THREE.ConeGeometry(1.38, 1.3, 10), goldSpireMat);
  cupolaCap.position.set(-22.2, 20.8, -3.0);

  // Monumental Golden Spear / Spire Pinnacle
  const kalashaOrb = new THREE.Mesh(new THREE.SphereGeometry(0.58, 12, 10), goldSpireMat);
  kalashaOrb.position.set(-22.2, 21.85, -3.0);
  const mainSpearShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.3, 3.6, 8), goldSpireMat);
  mainSpearShaft.position.set(-22.2, 23.75, -3.0);
  const spearGuard = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.2, 0.38), goldSpireMat);
  spearGuard.position.set(-22.2, 25.35, -3.0);
  const mainSpearBlade = new THREE.Mesh(new THREE.ConeGeometry(0.62, 2.8, 4), goldSpireMat);
  mainSpearBlade.position.set(-22.2, 26.75, -3.0);
  const spearApexHalo = new THREE.Sprite(spireHaloMat);
  spearApexHalo.scale.set(7.2, 7.2, 1);
  spearApexHalo.position.set(-22.2, 27.95, -3.0);
  temple.add(
    drumBase,
    drumTrim,
    drumOct,
    domeRing,
    goldenDome,
    cupolaDrum,
    cupolaGlow,
    cupolaCap,
    kalashaOrb,
    mainSpearShaft,
    spearGuard,
    mainSpearBlade,
    spearApexHalo,
  );

  // Ornate Triumphal Arrival Archway (dynamically centered & rotated over curved rails at z = +18.2!)
  const gateGroup = new THREE.Group();
  gateGroup.position.set(0, 0, 18.2);
  for (const side of [-1, 1]) {
    const gateSubPier = new THREE.Mesh(new THREE.BoxGeometry(1.2, 5.0, 1.3), stoneMat);
    gateSubPier.position.set(side * 3.15, -2.5, 0);
    const gatePier = new THREE.Mesh(new THREE.BoxGeometry(1.05, 6.8, 1.15), marbleMat);
    gatePier.position.set(side * 3.15, 3.3, 0);
    const gateCap = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.32, 1.42), goldSpireMat);
    gateCap.position.set(side * 3.15, 6.82, 0);
    const gateLamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), warmLampMat);
    gateLamp.position.set(side * 2.45, 5.7, 0);
    const gateLampHalo = new THREE.Sprite(lampHaloMat);
    gateLampHalo.scale.set(3.4, 3.4, 1);
    gateLampHalo.position.set(side * 2.45, 5.7, 0);
    gateGroup.add(gateSubPier, gatePier, gateCap, gateLamp, gateLampHalo);
  }
  const gateCrossBeam = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.96, 1.15), stoneMat);
  gateCrossBeam.position.set(0, 7.36, 0);
  const gateGoldTrim = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.18, 1.28), goldSpireMat);
  gateGoldTrim.position.set(0, 6.88, 0);
  const gateSnowCap = trackSnow(new THREE.Mesh(new THREE.BoxGeometry(7.75, 0.24, 1.3), snowBlanketMat));
  gateSnowCap.position.set(0, 7.95, 0);
  const gateCrown = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.5, 4), goldSpireMat);
  gateCrown.rotation.y = Math.PI / 4;
  gateCrown.position.set(0, 8.65, 0);
  const gateSpear = new THREE.Mesh(new THREE.ConeGeometry(0.22, 2.0, 4), goldSpireMat);
  gateSpear.position.set(0, 10.15, 0);
  const gateSpearHalo = new THREE.Sprite(spireHaloMat);
  gateSpearHalo.scale.set(4.5, 4.5, 1);
  gateSpearHalo.position.set(0, 11.1, 0);
  gateGroup.add(gateCrossBeam, gateGoldTrim, gateSnowCap, gateCrown, gateSpear, gateSpearHalo);
  group.add(gateGroup);

  // =========================================================================
  // 3. COMPLETE ALPINE SNOW CITY — FLANKING AVENUE, MID-HILL TOWN & SKYLINE
  // =========================================================================
  const chimneys: ChimRecord[] = [];
  const cityLightPositions: number[] = [];
  const cityLightColors: number[] = [];
  const addCityLight = (x: number, y: number, z: number, warm = 1) => {
    cityLightPositions.push(x, y, z);
    const c = warm > 0.7 ? new THREE.Color('#ffe09e') : warm > 0.35 ? new THREE.Color('#ffc470') : new THREE.Color('#ffdcb0');
    cityLightColors.push(c.r, c.g, c.b);
  };

  type BuildingSpec = {
    x: number;
    z: number;
    baseY: number;
    w: number; // X width
    d: number; // Z length
    h: number; // Wall height
    roofH: number;
    style: BuildingStyle;
    rotY?: number;
    ridgeAlongZ?: boolean;
    hasDormers?: boolean;
    hasTurret?: boolean;
    hasChimney?: boolean;
    hasBalcony?: boolean;
    hasClockTower?: boolean;
    hasSteeple?: boolean;
  };

  const addAlpineBuilding = (spec: BuildingSpec) => {
    const bGroup = new THREE.Group();
    bGroup.position.set(spec.x, spec.baseY, spec.z);
    if (spec.rotY) bGroup.rotation.y = spec.rotY;

    // Deep stone retaining foundation pier so zero buildings ever float on steep mountain slopes
    const foundH = 18;
    const found = new THREE.Mesh(new THREE.BoxGeometry(spec.w + 0.45, foundH, spec.d + 0.45), stoneMat);
    found.position.y = -foundH * 0.5 + 0.2;
    bGroup.add(found);

    // Textured multi-story facade box
    const wallMat = facadeMats.get(spec.style)!;
    const body = new THREE.Mesh(new THREE.BoxGeometry(spec.w, spec.h, spec.d), wallMat);
    body.position.y = spec.h * 0.5;
    bGroup.add(body);

    // Overhanging wooden cornice eaves belt
    const eave = new THREE.Mesh(new THREE.BoxGeometry(spec.w + 0.55, 0.24, spec.d + 0.55), woodMat);
    eave.position.y = spec.h;
    bGroup.add(eave);

    // Authentic steep pitched Alpine gable roof + sculpted snow blanket cap
    const rW = (spec.ridgeAlongZ ? spec.w : spec.d) + 1.15;
    const rL = (spec.ridgeAlongZ ? spec.d : spec.w) + 0.9;
    const roofGeo = makePitchedRoofGeometry(rW, spec.roofH, rL);
    const roofMesh = new THREE.Mesh(roofGeo, slateRoofMat);
    roofMesh.position.y = spec.h + 0.08;
    if (!spec.ridgeAlongZ) roofMesh.rotation.y = Math.PI / 2;
    bGroup.add(roofMesh);

    const snowGeo = makePitchedRoofGeometry(rW + 0.28, spec.roofH + 0.14, rL + 0.22);
    const snowMesh = trackSnow(new THREE.Mesh(snowGeo, snowBlanketMat));
    snowMesh.position.y = spec.h + 0.28;
    if (!spec.ridgeAlongZ) snowMesh.rotation.y = Math.PI / 2;
    bGroup.add(snowMesh);

    // Optional roof dormer windows with crisp gable snow caps & glowing panes
    if (spec.hasDormers && spec.ridgeAlongZ && spec.d >= 6.5) {
      const count = spec.d >= 11 ? 3 : 2;
      for (let i = 0; i < count; i++) {
        const dz = -spec.d * 0.28 + (i / (count - 1)) * spec.d * 0.56;
        const dx = spec.w * 0.34;
        const dy = spec.h + spec.roofH * 0.36;
        const dBox = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.25, 1.2), wallMat);
        dBox.position.set(dx, dy, dz);
        const dWin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.78, 0.68), warmLampMat);
        dWin.position.set(dx + 0.7, dy - 0.04, dz);
        const dRoof = new THREE.Mesh(makePitchedRoofGeometry(1.5, 0.62, 1.72), slateRoofMat);
        dRoof.position.set(dx + 0.04, dy + 0.6, dz);
        dRoof.rotation.y = Math.PI / 2;
        const dSnow = trackSnow(new THREE.Mesh(makePitchedRoofGeometry(1.62, 0.66, 1.8), snowBlanketMat));
        dSnow.position.set(dx + 0.04, dy + 0.72, dz);
        dSnow.rotation.y = Math.PI / 2;
        bGroup.add(dBox, dWin, dRoof, dSnow);
      }
    }

    // Optional alpine timber balcony with open railing posts facing track (+X)
    if (spec.hasBalcony) {
      const bLen = spec.d * 0.66;
      const bY = spec.h * 0.52;
      const bal = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, bLen), woodMat);
      bal.position.set(spec.w * 0.5 + 0.34, bY, 0);
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, bLen), woodMat);
      topRail.position.set(spec.w * 0.5 + 0.64, bY + 0.64, 0);
      const balSnow = trackSnow(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, bLen), snowBlanketMat));
      balSnow.position.set(spec.w * 0.5 + 0.64, bY + 0.74, 0);
      bGroup.add(bal, topRail, balSnow);
      const posts = Math.max(4, Math.floor(bLen / 1.1));
      for (let pi = 0; pi <= posts; pi++) {
        const pz = -bLen * 0.48 + (pi / posts) * (bLen * 0.96);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.08), ironMat);
        post.position.set(spec.w * 0.5 + 0.64, bY + 0.32, pz);
        bGroup.add(post);
      }
    }

    // Optional stone chimney with rising smoke plume anchor
    if (spec.hasChimney) {
      const cx = (rand() - 0.5) * spec.w * 0.45;
      const cz = (rand() - 0.5) * spec.d * 0.45;
      const chH = spec.roofH + 1.4;
      const chim = new THREE.Mesh(new THREE.BoxGeometry(0.75, chH, 0.75), stoneMat);
      chim.position.set(cx, spec.h + chH * 0.42, cz);
      const chimCap = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.18, 0.96), trimStoneMat);
      chimCap.position.set(cx, spec.h + chH * 0.92, cz);
      bGroup.add(chim, chimCap);
      if (chimneys.length < 18) {
        chimneys.push({
          x: spec.x + cx,
          y: spec.baseY + spec.h + chH,
          z: spec.z + cz,
          phase: rand(),
          speed: 0.25 + rand() * 0.18,
        });
      }
    }

    // Optional corner octagonal alpine turret with conical spire (grand hotels / guildhalls)
    if (spec.hasTurret) {
      const tx = spec.w * 0.46;
      const tz = (rand() > 0.5 ? 1 : -1) * spec.d * 0.46;
      const tShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.72, spec.h + 2.8, 8), marbleMat);
      tShaft.position.set(tx, (spec.h + 2.8) * 0.5, tz);
      const tCone = new THREE.Mesh(new THREE.ConeGeometry(2.05, 4.4, 8), slateRoofMat);
      tCone.position.set(tx, spec.h + 4.9, tz);
      const tSnow = trackSnow(new THREE.Mesh(new THREE.ConeGeometry(1.56, 3.35, 8), snowBlanketMat));
      tSnow.position.set(tx, spec.h + 5.5, tz);
      const tFinial = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.1, 6), goldSpireMat);
      tFinial.position.set(tx, spec.h + 7.4, tz);
      bGroup.add(tShaft, tCone, tSnow, tFinial);
    }

    // Optional civic clocktower or alpine church steeple
    if (spec.hasClockTower) {
      const ctH = spec.h + 9.5;
      const ctShaft = new THREE.Mesh(new THREE.BoxGeometry(3.8, ctH, 3.8), marbleMat);
      ctShaft.position.set(0, ctH * 0.5, 0);
      const ctClock = new THREE.Mesh(
        new THREE.CylinderGeometry(1.05, 1.05, 0.18, 18),
        [ironMat, new THREE.MeshBasicMaterial({ map: clockTex }), new THREE.MeshBasicMaterial({ map: clockTex })],
      );
      ctClock.rotation.z = Math.PI / 2;
      ctClock.position.set(1.94, ctH - 2.2, 0);
      const ctRoof = new THREE.Mesh(new THREE.ConeGeometry(2.85, 6.4, 4), slateRoofMat);
      ctRoof.rotation.y = Math.PI / 4;
      ctRoof.position.set(0, ctH + 3.2, 0);
      const ctSnow = trackSnow(new THREE.Mesh(new THREE.ConeGeometry(2.94, 5.2, 4), snowBlanketMat));
      ctSnow.rotation.y = Math.PI / 4;
      ctSnow.position.set(0, ctH + 2.8, 0);
      const ctFinial = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.8, 6), goldSpireMat);
      ctFinial.position.set(0, ctH + 7.1, 0);
      bGroup.add(ctShaft, ctClock, ctRoof, ctSnow, ctFinial);
    } else if (spec.hasSteeple) {
      const stH = spec.h + 11.5;
      const stShaft = new THREE.Mesh(new THREE.BoxGeometry(3.2, stH, 3.2), marbleMat);
      stShaft.position.set(0, stH * 0.5, 0);
      const stWin = new THREE.Mesh(new THREE.BoxGeometry(3.38, 1.6, 1.1), lancetGlowMat);
      stWin.position.set(0, stH - 2.2, 0);
      const stRoof = new THREE.Mesh(new THREE.ConeGeometry(2.35, 8.2, 8), slateRoofMat);
      stRoof.position.set(0, stH + 4.1, 0);
      const stSnow = trackSnow(new THREE.Mesh(new THREE.ConeGeometry(2.44, 6.6, 8), snowBlanketMat));
      stSnow.position.set(0, stH + 3.6, 0);
      const stSpire = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.6, 6), goldSpireMat);
      stSpire.position.set(0, stH + 8.7, 0);
      bGroup.add(stShaft, stWin, stRoof, stSnow, stSpire);
    }

    // Add soft twinkling pinpoint lights representing warm balcony/street illumination
    if (rand() > 0.35) {
      addCityLight(spec.x + spec.w * 0.56, spec.baseY + 1.8, spec.z + (rand() - 0.5) * spec.d * 0.6, rand());
      addCityLight(spec.x + spec.w * 0.56, spec.baseY + spec.h * 0.62, spec.z + (rand() - 0.5) * spec.d * 0.5, rand());
    }

    group.add(bGroup);
    return bGroup;
  };

  // --- TIER 1: Flanking Station Avenue & Grand Alpine Hotels (dynamically kept clear of curved rails) ---
  const tier1Buildings: BuildingSpec[] = [
    // North wing (behind locomotive toward -Z)
    { x: -16.8, z: -26.5, baseY: 0.4, w: 9.2, d: 11.4, h: 7.4, roofH: 3.4, style: 'cream', ridgeAlongZ: true, hasDormers: true, hasTurret: true, hasBalcony: true, hasChimney: true },
    { x: -18.5, z: -38.8, baseY: 0.5, w: 8.4, d: 9.2, h: 6.2, roofH: 3.2, style: 'timber', ridgeAlongZ: true, hasBalcony: true, hasChimney: true },
    { x: -17.2, z: -48.6, baseY: 0.6, w: 7.6, d: 8.6, h: 5.8, roofH: 3.0, style: 'mutedRose', ridgeAlongZ: false, hasChimney: true },
    { x: -27.5, z: -23.0, baseY: 1.4, w: 8.2, d: 9.6, h: 7.8, roofH: 3.5, style: 'warmStone', ridgeAlongZ: true, hasDormers: true, hasChimney: true },
    { x: -29.2, z: -34.2, baseY: 1.6, w: 8.6, d: 10.2, h: 6.8, roofH: 3.3, style: 'slateBlue', ridgeAlongZ: true, hasBalcony: true, hasChimney: true },
    { x: -28.0, z: -45.5, baseY: 1.8, w: 7.8, d: 9.0, h: 6.4, roofH: 3.1, style: 'cream', ridgeAlongZ: false, hasChimney: true },

    // South wing (ahead of locomotive toward +Z)
    { x: -17.0, z: 21.8, baseY: 0.4, w: 9.6, d: 12.2, h: 8.0, roofH: 3.6, style: 'mutedRose', ridgeAlongZ: true, hasDormers: true, hasTurret: true, hasBalcony: true, hasChimney: true },
    { x: -18.2, z: 34.4, baseY: 0.5, w: 8.2, d: 9.0, h: 6.4, roofH: 3.3, style: 'timber', ridgeAlongZ: true, hasBalcony: true, hasChimney: true },
    { x: -17.4, z: 44.2, baseY: 0.6, w: 7.4, d: 8.2, h: 5.6, roofH: 2.9, style: 'cream', ridgeAlongZ: false, hasChimney: true },
    { x: -27.6, z: 18.2, baseY: 1.4, w: 8.4, d: 9.8, h: 7.6, roofH: 3.4, style: 'slateBlue', ridgeAlongZ: true, hasDormers: true, hasChimney: true },
    { x: -29.0, z: 29.8, baseY: 1.7, w: 8.8, d: 10.4, h: 7.0, roofH: 3.2, style: 'warmStone', ridgeAlongZ: true, hasBalcony: true, hasChimney: true },
    { x: -28.2, z: 41.2, baseY: 1.9, w: 7.6, d: 8.8, h: 6.2, roofH: 3.0, style: 'timber', ridgeAlongZ: false, hasChimney: true },
  ];
  const tier1Handles = tier1Buildings.map(spec => ({
    group: addAlpineBuilding(spec),
    origX: spec.x,
    z: spec.z,
    halfW: spec.w * 0.5,
  }));

  // --- TIER 2: Mid-Hill Stepped Alpine Town District (Clock Tower, Church Steeple & Dense Townhouses) ---
  const tier2Specs: BuildingSpec[] = [
    { x: -41.5, z: -20.5, baseY: 3.2, w: 9.0, d: 10.5, h: 8.6, roofH: 3.4, style: 'warmStone', ridgeAlongZ: true, hasClockTower: true, hasDormers: true },
    { x: -43.5, z: 19.5, baseY: 3.4, w: 8.6, d: 10.8, h: 7.8, roofH: 3.8, style: 'cream', ridgeAlongZ: true, hasSteeple: true },
  ];
  const zSlotsTier2 = [-56, -45, -34, -10, 0, 9.5, 31, 41.5, 52];
  for (let i = 0; i < zSlotsTier2.length; i++) {
    const tz = zSlotsTier2[i];
    const xBase = -39.5 - (rand() * 8.5);
    const st = facadeStyles[(i * 2 + Math.floor(rand() * 3)) % facadeStyles.length];
    tier2Specs.push({
      x: xBase,
      z: tz + (rand() - 0.5) * 2.5,
      baseY: 2.6 + rand() * 2.2,
      w: 7.4 + rand() * 3.0,
      d: 7.6 + rand() * 3.6,
      h: 6.6 + rand() * 4.4,
      roofH: 2.8 + rand() * 1.4,
      style: st,
      ridgeAlongZ: rand() > 0.35,
      hasDormers: rand() > 0.4,
      hasBalcony: rand() > 0.45,
      hasChimney: rand() > 0.3,
    });
  }
  // Second mid-hill row slightly deeper
  for (let z = -60; z <= 56; z += 11.5) {
    if (Math.abs(z + 3) < 7) continue; // preserve central Cathedral dome breathing room
    const xBase = -54 - rand() * 8.5;
    tier2Specs.push({
      x: xBase,
      z: z + (rand() - 0.5) * 3.2,
      baseY: 4.8 + rand() * 2.8,
      w: 7.6 + rand() * 3.2,
      d: 8.0 + rand() * 3.6,
      h: 7.8 + rand() * 5.2,
      roofH: 3.0 + rand() * 1.6,
      style: facadeStyles[Math.floor(rand() * facadeStyles.length)],
      ridgeAlongZ: rand() > 0.3,
      hasDormers: rand() > 0.55,
      hasTurret: rand() > 0.82,
      hasChimney: rand() > 0.45,
    });
  }
  tier2Specs.forEach(addAlpineBuilding);

  // --- TIER 3: Complete Distant Illuminated Winter City Skyline climbing the mountains ---
  for (let z = -88; z <= 78; z += 11.2) {
    const xDist = -69 - rand() * 16;
    const isGrand = rand() > 0.72;
    const h = 8.5 + rand() * 7.8 + (isGrand ? 3.5 : 0);
    const w = 8.2 + rand() * 3.8;
    const d = 8.2 + rand() * 4.4;
    addAlpineBuilding({
      x: xDist,
      z: z + (rand() - 0.5) * 3.5,
      baseY: 6.5 + rand() * 3.8,
      w,
      d,
      h,
      roofH: 3.2 + rand() * 1.8,
      style: facadeStyles[Math.floor(rand() * facadeStyles.length)],
      ridgeAlongZ: rand() > 0.35,
      hasTurret: isGrand && rand() > 0.45,
      hasSteeple: !isGrand && rand() > 0.88,
    });
  }
  // Upper citadel ridge row for deep silhouette richness behind the cathedral
  for (let z = -76; z <= 68; z += 16) {
    const xTop = -88 - rand() * 12;
    addAlpineBuilding({
      x: xTop,
      z: z + (rand() - 0.5) * 4.0,
      baseY: 9.2 + rand() * 3.5,
      w: 9.5 + rand() * 4.0,
      d: 10.0 + rand() * 4.5,
      h: 9.0 + rand() * 6.5,
      roofH: 3.6 + rand() * 2.0,
      style: facadeStyles[Math.floor(rand() * facadeStyles.length)],
      ridgeAlongZ: true,
      hasTurret: rand() > 0.55,
    });
  }

  // =========================================================================
  // 4. STREETLAMPS, FESTOON LIGHTS, FAIRY-LIT PLAZA PINES & CHIMNEY SMOKE
  // =========================================================================
  const lampCoords: [number, number, number][] = [];
  // Platform & avenue boulevard lamps
  for (const lz of [-46, -34, -22, -11.5, 5.5, 17, 29, 41]) {
    lampCoords.push([-10.2, 0.9, lz]);
    lampCoords.push([-23.5, 0.5, lz]);
  }
  // Mid-hill avenue streetlamps
  for (const lz of [-48, -32, -16, 12, 28, 44]) {
    lampCoords.push([-35.0, 2.2, lz]);
    lampCoords.push([-48.5, 4.2, lz]);
  }
  const lampPoleGeo = new THREE.CylinderGeometry(0.06, 0.1, 4.2, 6);
  const lampBulbGeo = new THREE.SphereGeometry(0.22, 8, 8);
  const lampPoles = new THREE.InstancedMesh(lampPoleGeo, ironMat, lampCoords.length);
  const lampBulbs = new THREE.InstancedMesh(lampBulbGeo, warmLampMat, lampCoords.length);
  const lampHalos: (THREE.Sprite | null)[] = [];
  const dummy = new THREE.Object3D();
  lampCoords.forEach(([lx, ly, lz], i) => {
    dummy.position.set(lx, ly + 2.1, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lampPoles.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx, ly + 4.35, lz);
    dummy.updateMatrix();
    lampBulbs.setMatrixAt(i, dummy.matrix);

    if (i < 16) {
      const h = new THREE.Sprite(lampHaloMat);
      h.scale.set(3.2, 3.2, 1);
      h.position.set(lx, ly + 4.35, lz);
      group.add(h);
      lampHalos.push(h);
    } else {
      lampHalos.push(null);
    }
    addCityLight(lx, ly + 4.4, lz, 0.9);
  });
  lampPoles.instanceMatrix.needsUpdate = true;
  lampBulbs.instanceMatrix.needsUpdate = true;
  group.add(lampPoles, lampBulbs);

  // Warm overhead festoon string lights draped along station avenue
  const festoonPos: number[] = [];
  const festoonPairs: [[number, number, number], [number, number, number]][] = [
    [[-10.2, 5.1, -22], [-10.2, 5.1, -11.5]],
    [[-10.2, 5.1, 5.5], [-10.2, 5.1, 17]],
    [[-10.2, 5.1, -34], [-10.2, 5.1, -22]],
    [[-10.2, 5.1, 17], [-10.2, 5.1, 29]],
    [[-14.6, 8.2, -16], [-10.2, 5.1, -11.5]],
    [[-14.6, 8.2, 10], [-10.2, 5.1, 5.5]],
  ];
  for (const [a, b] of festoonPairs) {
    const pts = 9;
    for (let i = 0; i <= pts; i++) {
      const t = i / pts;
      const sag = Math.sin(t * Math.PI) * 0.9;
      const fx = THREE.MathUtils.lerp(a[0], b[0], t);
      const fy = THREE.MathUtils.lerp(a[1], b[1], t) - sag;
      const fz = THREE.MathUtils.lerp(a[2], b[2], t);
      festoonPos.push(fx, fy, fz);
    }
  }
  const festoonGeo = new THREE.BufferGeometry();
  festoonGeo.setAttribute('position', new THREE.Float32BufferAttribute(festoonPos, 3));
  const festoonPoints = new THREE.Points(
    festoonGeo,
    new THREE.PointsMaterial({
      map: lampHaloTex,
      color: '#ffdf9a',
      size: 0.72,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  group.add(festoonPoints);

  // Decorated Evergreen Plaza Pines wrapped in spiraling golden fairy lights
  const fairyCoords: number[] = [];
  const plazaTrees: [number, number, number, number][] = [
    [-12.0, 0.85, -17.5, 1.05],
    [-12.0, 0.85, 11.8, 1.1],
    [-12.8, 0.7, -31.8, 0.95],
    [-12.8, 0.7, 26.8, 0.98],
    [-25.8, 1.3, -16.8, 1.18],
    [-25.8, 1.3, 10.6, 1.15],
  ];
  const plazaTreeHandles: { tree: THREE.Group; origX: number; z: number }[] = [];
  for (const [px, py, pz, sc] of plazaTrees) {
    const tree = new THREE.Group();
    tree.position.set(px, py, pz);
    tree.scale.setScalar(sc);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 1.4, 6), woodMat);
    trunk.position.y = 0.7;
    tree.add(trunk);
    for (let tier = 0; tier < 3; tier++) {
      const r = 1.65 - tier * 0.42;
      const h = 2.4 - tier * 0.3;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), pineGreenMat);
      cone.position.y = 1.8 + tier * 1.35;
      tree.add(cone);
      const cap = trackSnow(new THREE.Mesh(new THREE.ConeGeometry(r * 0.76, h * 0.46, 8), snowBlanketMat));
      cap.position.y = 2.25 + tier * 1.35;
      tree.add(cap);
    }
    const topper = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), goldSpireMat);
    topper.position.y = 5.75;
    tree.add(topper);
    group.add(tree);
    plazaTreeHandles.push({ tree, origX: px, z: pz });

    for (let fi = 0; fi < 16; fi++) {
      const t = fi / 15;
      const ang = t * Math.PI * 6;
      const rr = (1.55 - t * 1.25) * sc;
      fairyCoords.push(px + Math.cos(ang) * rr, py + (1.2 + t * 4.1) * sc, pz + Math.sin(ang) * rr);
    }
  }
  const fairyGeo = new THREE.BufferGeometry();
  fairyGeo.setAttribute('position', new THREE.Float32BufferAttribute(fairyCoords, 3));
  const fairyLights = new THREE.Points(
    fairyGeo,
    new THREE.PointsMaterial({
      map: lampHaloTex,
      color: '#ffe299',
      size: 0.65,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  group.add(fairyLights);

  // Distant twinkling warm city light halo cloud (single batched Points draw call)
  const cityLightGeo = new THREE.BufferGeometry();
  cityLightGeo.setAttribute('position', new THREE.Float32BufferAttribute(cityLightPositions, 3));
  cityLightGeo.setAttribute('color', new THREE.Float32BufferAttribute(cityLightColors, 3));
  const cityLights = new THREE.Points(
    cityLightGeo,
    new THREE.PointsMaterial({
      map: lampHaloTex,
      size: 1.9,
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  group.add(cityLights);

  // Subtle drifting chimney smoke wisps from snow-town houses
  const SMOKE_PER_CHIM = 4;
  const smokeTotal = chimneys.length * SMOKE_PER_CHIM;
  const smokePos = new Float32Array(Math.max(1, smokeTotal) * 3);
  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const smokePoints = new THREE.Points(
    smokeGeo,
    new THREE.PointsMaterial({
      map: smokeTex,
      size: 2.8,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    }),
  );
  group.add(smokePoints);

  let syncedStationU: number | null = null;
  const swapGeometry = (mesh: THREE.Mesh, next: THREE.BufferGeometry) => {
    mesh.geometry.dispose();
    mesh.geometry = next;
  };

  /** Aligns platforms, civic plaza, archway, train sheds, flanking hotels, lamps, and east chalets to real curved track & terrain. */
  const syncToStationCurve = (su: number) => {
    if (syncedStationU !== null && Math.abs(su - syncedStationU) < 0.25) return;
    syncedStationU = su;

    const curveAt = (z: number) => trackLocalAt(su, z);
    // 1) Curved main platform & retaining pier (z = -28..+24) hugging the exact steel rails at safe clearance
    swapGeometry(
      platSubPier,
      buildCurvedSlabGeometry(
        -28,
        24,
        20,
        -6.25,
        -0.05,
        z => curveAt(z).lx - 8.95,
        z => curveAt(z).lx - 2.02,
      ),
    );
    swapGeometry(
      stationPlatform,
      buildCurvedSlabGeometry(
        -28,
        24,
        20,
        -0.07,
        0.95,
        z => curveAt(z).lx - 8.8,
        z => curveAt(z).lx - 1.98,
      ),
    );
    swapGeometry(
      stationCoping,
      buildCurvedSlabGeometry(
        -28,
        24,
        20,
        0.87,
        1.01,
        z => curveAt(z).lx - 2.26,
        z => curveAt(z).lx - 1.92,
      ),
    );
    swapGeometry(
      stationGoldEdge,
      buildCurvedSlabGeometry(
        -28,
        24,
        20,
        0.87,
        1.03,
        z => curveAt(z).lx - 1.95,
        z => curveAt(z).lx - 1.82,
      ),
    );

    // 2) Curved civic avenue plaza strictly behind the rails (-X side) so tracks are 100% visible everywhere!
    const civicRightFn = (z: number) => Math.min(-8.4, curveAt(z).lx - 8.55);
    const civicLeftFn = (z: number) => Math.min(-36.5, civicRightFn(z) - 8.0);
    swapGeometry(civicSubBase, buildCurvedSlabGeometry(-57, 49, 28, -6.55, -0.05, civicLeftFn, civicRightFn));
    swapGeometry(civicDeck, buildCurvedSlabGeometry(-57, 49, 28, -0.21, 0.51, civicLeftFn, civicRightFn));

    // 3) Center & rotate Triumphal Archway directly over the curved rails at z = +18.2
    const gateCurve = curveAt(18.2);
    gateGroup.position.set(gateCurve.lx, 0, 18.2);
    gateGroup.rotation.y = gateCurve.ang;

    // 4) Align vaulted iron-and-glass train sheds tangent to curved track
    for (const w of shedWings) {
      const wc = curveAt(w.wingZ);
      w.wingGroup.position.set(wc.lx, 0, w.wingZ);
      w.wingGroup.rotation.y = wc.ang;
    }

    // 5) Align platform benches, signs & clock to curved platform edge
    for (const bh of benchHandles) {
      const bc = curveAt(bh.z);
      bh.bench.position.set(bc.lx - 6.0, 0, bh.z);
      bh.bench.rotation.y = bc.ang;
    }
    const smc = curveAt(4.4);
    signMainGroup.position.set(smc.lx - 3.2, 0, 4.4);
    signMainGroup.rotation.y = smc.ang;
    const swc = curveAt(-1.65);
    signWinGroup.position.set(swc.lx - 6.3, 0, -1.65);
    signWinGroup.rotation.y = swc.ang;
    const clc = curveAt(0.4);
    clockFace.position.set(clc.lx - 3.0, 4.12, 0.4);
    clockFace.rotation.set(0, clc.ang, Math.PI / 2);

    // 6) Keep all flanking Tier 1 hotels/chalets safely clear of the curved track (never overlapping rails!)
    for (const th of tier1Handles) {
      const tc = curveAt(th.z);
      th.group.position.x = Math.min(th.origX, tc.lx - th.halfW - 5.2);
    }

    // 7) Keep front avenue lamps & plaza pines off the rails
    lampCoords.forEach(([origX, ly, lz], i) => {
      const lc = curveAt(lz);
      const safeX = origX > -15 ? Math.min(origX, lc.lx - 9.4) : Math.min(origX, lc.lx - 12.0);
      dummy.position.set(safeX, ly + 2.1, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lampPoles.setMatrixAt(i, dummy.matrix);

      dummy.position.set(safeX, ly + 4.35, lz);
      dummy.updateMatrix();
      lampBulbs.setMatrixAt(i, dummy.matrix);
      const h = lampHalos[i];
      if (h) h.position.set(safeX, ly + 4.35, lz);
    });
    lampPoles.instanceMatrix.needsUpdate = true;
    lampBulbs.instanceMatrix.needsUpdate = true;

    for (const pt of plazaTreeHandles) {
      const tc = curveAt(pt.z);
      pt.tree.position.x = Math.min(pt.origX, tc.lx - 9.6);
    }
  };

  // Seed default curve alignment for straight origin
  syncToStationCurve(0);

  const update: StationCityHandle['update'] = ({ time, route, visible, stationDist, stationU }) => {
    group.visible = visible;
    if (!visible) return;
    if (stationU !== null) syncToStationCurve(stationU);

    const isSnow = route === 'snow';
    const isRain = route === 'rain';

    for (const sc of snowCapsToToggle) sc.visible = isSnow;

    // Adapt roof sheen on Rain vs Snow/Country
    slateRoofMat.roughness = isRain ? 0.24 : isSnow ? 0.62 : 0.56;
    plazaMat.roughness = isRain ? 0.28 : 0.68;

    // Pulse golden spire halos softly
    const pulse = 1 + Math.sin(time * 2.4) * 0.12;
    spearApexHalo.scale.set(7.2 * pulse, 7.2 * pulse, 1);
    gateSpearHalo.scale.set(3.8 * pulse, 3.8 * pulse, 1);

    // Distance fade for local plaza lights so dark countryside rides stay calm
    const nearFactor = Math.max(0, Math.min(1, 1 - Math.abs(stationDist) / 90));
    plazaLightMain.intensity = 28 * nearFactor;
    plazaLightNorth.intensity = 18 * nearFactor;
    plazaLightSouth.intensity = 18 * nearFactor;

    // Animate drifting chimney smoke
    if (smokeTotal > 0) {
      for (let i = 0; i < chimneys.length; i++) {
        const ch = chimneys[i];
        for (let k = 0; k < SMOKE_PER_CHIM; k++) {
          const idx = (i * SMOKE_PER_CHIM + k) * 3;
          const age = (ch.phase + k / SMOKE_PER_CHIM + time * ch.speed * 0.42) % 1;
          smokePos[idx] = ch.x + Math.sin(time * 0.8 + i + k) * 0.8 * age - age * 1.4;
          smokePos[idx + 1] = ch.y + age * 6.5;
          smokePos[idx + 2] = ch.z - age * 1.6;
        }
      }
      smokeGeo.attributes.position.needsUpdate = true;
    }
  };

  const dispose = () => {
    texturesToDispose.forEach(t => t.dispose());
    group.traverse(obj => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Sprite) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach(m => m.dispose());
      }
    });
  };

  return { group, update, dispose };
}
