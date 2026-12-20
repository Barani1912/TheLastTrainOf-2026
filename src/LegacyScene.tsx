import { memo, useEffect, useRef } from 'react';
import type { Route, Theme } from './journey';

type Props = { route: Route; paused: boolean; arrived: boolean; seatTheme: Theme; seed: number };
type Palette = { top: string; sky: string; far: string; hill: string; tree: string; ground: string };
const palettes: Record<Route, Palette> = {
  snow: { top: '#111f35', sky: '#57778c', far: '#8194a5', hill: '#536d80', tree: '#263f50', ground: '#b4c6cc' },
  rain: { top: '#111b30', sky: '#4c6575', far: '#5b7181', hill: '#374e5f', tree: '#1b3542', ground: '#485c67' },
  country: { top: '#1d2e40', sky: '#7c8b91', far: '#788a87', hill: '#536d65', tree: '#2d4f46', ground: '#748776' },
};
const mix = (a: string, b: string, t: number) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
const random = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export default memo(function Scene({ route, paused, arrived, seatTheme, seed }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const state = useRef({ route, paused, arrived, seatTheme, seed });
  useEffect(() => { state.current = { route, paused, arrived, seatTheme, seed }; }, [route, paused, arrived, seatTheme, seed]);
  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;
    let raf = 0, softTimer: ReturnType<typeof setTimeout> | null = null, last = 0, time = 0, transition = 1, current = route, lastSignature = '';
    let palette = { ...palettes[route] }, previousPalette = palette;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const width = Math.round(canvas.clientWidth * dpr), height = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; lastSignature = ''; }
    };
    const observer = new ResizeObserver(resize); observer.observe(canvas); resize();
    const polygon = (points: number[][], fill: string) => {
      ctx.fillStyle = fill; ctx.beginPath(); points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fill();
    };
    const rect = (x: number, y: number, w: number, h: number, color: string) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
    const roundRect = (x: number, y: number, w: number, h: number, r: number, fill: string) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };
    const pine = (x: number, y: number, size: number, snowy: boolean) => {
      rect(x - 2, y - size * .25, 4, size * .3, '#273d45');
      for (let j = 0; j < 4; j++) {
        const top = y - size + j * size * .18, width = size * (.15 + j * .07);
        polygon([[x, top], [x - width, top + size * .35], [x + width, top + size * .35]], palette.tree);
        if (snowy) polygon([[x, top], [x - width * .73, top + size * .25], [x - width * .15, top + size * .21], [x + width * .7, top + size * .25]], '#afc0c7');
      }
    };
    const draw = (stamp: number) => {
      const t0 = performance.now();
      const s = state.current;
      const signature = `${s.route}-${s.seatTheme}-${s.arrived}-${s.seed}-${canvas.width}-${canvas.height}`;
      if (s.paused && signature === lastSignature) { last = stamp; raf = requestAnimationFrame(draw); return; }
      lastSignature = s.paused ? signature : '';
      const dt = last ? Math.max(0, Math.min((stamp - last) / 1000, .05)) : 0; last = stamp;
      if (!s.paused) time += dt;
      if (s.route !== current) { current = s.route; previousPalette = { ...palette }; transition = 0; }
      transition = Math.min(1, transition + (s.paused ? 1 : dt / .8));
      palette = Object.fromEntries(Object.keys(palettes[current]).map(k => [k, mix(previousPalette[k as keyof Palette], palettes[current][k as keyof Palette], transition)])) as Palette;
      const scale = Math.max(canvas.width / 1200, canvas.height / 540);
      const offsetX = (canvas.width - 1200 * scale) * 0.5;
      const offsetY = (canvas.height - 540 * scale) * 0.5;
      ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
      const sky = ctx.createLinearGradient(0, 0, 0, 470); sky.addColorStop(0, palette.top); sky.addColorStop(1, palette.sky);
      ctx.fillStyle = sky; ctx.fillRect(0, 0, 1200, 540);
      // Everything outside the carriage is original, deterministically drawn artwork.
      for (let i = 0; i < 85; i++) {
        const x = random(i + s.seed) * 1200, y = 20 + random(i + 234) * 250;
        ctx.globalAlpha = .25 + random(i + 77) * .6;
        ctx.fillStyle = '#f0ead0'; ctx.beginPath(); ctx.arc(x, y, random(i) > .85 ? 1.6 : .8, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      const glow = ctx.createRadialGradient(904, 113, 0, 904, 113, 85); glow.addColorStop(0, '#d7e3d02b'); glow.addColorStop(1, '#d7e3d000'); ctx.fillStyle = glow; ctx.fillRect(810, 20, 190, 190);
      ctx.fillStyle = '#e0e6d4'; ctx.beginPath(); ctx.arc(904, 113, 26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c4d2c8'; ctx.beginPath(); ctx.arc(913, 107, 4, 0, Math.PI * 2); ctx.fill();
      for (let layer = 0; layer < 3; layer++) {
        const points = [[-20, 460]];
        const speed = [3, 8, 18][layer], offset = (time * speed) % 2400;
        for (let x = -2400; x <= 4800; x += 80) {
          const y = 260 + layer * 55 - Math.sin(x * .004 + layer * 1.7) * (65 - layer * 12) - random(x + layer * 91) * 40;
          points.push([x - offset, y]);
        }
        points.push([4800, 540]); polygon(points, [palette.far, palette.hill, palette.tree][layer]);
        if (current === 'snow' && layer === 0) {
          for (let i = 0; i < points.length - 2; i++) {
            const [x, y] = points[i]; if (y < 215) polygon([[x - 25, y + 31], [x, y], [x + 35, y + 29], [x + 8, y + 21]], '#c3cfd1');
          }
        }
      }
      polygon([[0, 403], [200, 389], [440, 412], [700, 393], [960, 410], [1200, 391], [1200, 540], [0, 540]], palette.ground);
      for (let i = -2; i < 20; i++) {
        const x = i * 87 - (time * 31) % 87;
        pine(x, 425 + random(i + 17) * 24, 70 + random(i + 48) * 78, current === 'snow');
      }
      // A tiny village with warm windows slips past in the middle distance.
      for (let i = 0; i < 5; i++) {
        const x = (i * 190 + 110 - time * 15) % 1450 + 60, y = 355 + random(i + 5) * 18;
        rect(x, y, 45, 30, '#46545b'); polygon([[x - 6, y], [x + 22, y - 21], [x + 51, y]], current === 'snow' ? '#c8d0ce' : '#283b48');
        rect(x + 8, y + 8, 7, 9, '#efc986'); rect(x + 29, y + 8, 7, 9, '#efc986');
      }
      if (current === 'snow' || current === 'rain') {
        ctx.fillStyle = '#ecf1ec99'; ctx.strokeStyle = '#b8d0df55'; ctx.lineWidth = 1;
        for (let i = 0; i < 65; i++) {
          const x = (random(i + 10) * 1400 - time * (current === 'rain' ? 39 : 15) % 1400 + 1400) % 1400;
          const y = (random(i + 89) * 600 + time * (current === 'rain' ? 250 : 20)) % 600;
          ctx.beginPath(); if (current === 'snow') { ctx.arc(x, y, 1 + random(i) * 1.8, 0, Math.PI * 2); ctx.fill(); } else { ctx.moveTo(x, y); ctx.lineTo(x - 7, y + 27); ctx.stroke(); }
        }
      }
      if (s.arrived) {
        // Colorful sky fireworks behind the sanctuary
        const fwColors = ['#ffd966', '#ff5268', '#42e89d', '#62b8ff', '#ff6ec4'];
        for (let f = 0; f < 5; f++) {
          const cycle = (time * 0.55 + f * 0.21) % 1;
          const fx = 220 + f * 185;
          const fy = 105 + (f % 2) * 42;
          const col = fwColors[f];
          ctx.globalAlpha = Math.max(0, 1 - cycle * 1.15);
          ctx.fillStyle = col;
          for (let sp = 0; sp < 18; sp++) {
            const a = (sp / 18) * Math.PI * 2;
            const r = cycle * 72;
            ctx.beginPath();
            ctx.arc(fx + Math.cos(a) * r, fy + Math.sin(a) * r + cycle * cycle * 22, 2.4 - cycle * 1.4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
        // Grand temple sanctuary & golden spire
        rect(290, 260, 280, 140, '#6a635a');
        rect(340, 200, 180, 60, '#81786d');
        rect(380, 160, 100, 40, '#968b7d');
        polygon([[395, 160], [430, 62], [465, 160]], '#f2c762');
        rect(427, 46, 6, 42, '#ffe18b');
        for (let w = 0; w < 5; w++) rect(320 + w * 48, 295, 22, 52, '#ffd680');
        rect(0, 398, 1200, 90, '#87908b'); rect(0, 398, 1200, 5, '#d1c29d');
        rect(720, 270, 7, 135, '#293d40'); rect(996, 270, 7, 135, '#293d40');
        roundRect(679, 252, 366, 74, 5, '#223d38'); ctx.strokeStyle = '#d1c49b'; ctx.lineWidth = 2; ctx.strokeRect(688, 260, 348, 58);
        ctx.fillStyle = '#f4e6bf'; ctx.font = '25px Georgia'; ctx.textAlign = 'center'; ctx.fillText('STATION 2027', 863, 299);
      }
      // Glass reflections, carved timber frame, brass details and upholstered seats.
      polygon([[260, 0], [350, 0], [600, 454], [510, 454]], '#e5ecdf06');
      polygon([[395, 0], [425, 0], [675, 454], [645, 454]], '#e5ecdf05');
      ctx.lineWidth = 78; ctx.strokeStyle = '#26312e'; ctx.beginPath(); ctx.roundRect(1, -8, 1198, 498, 77); ctx.stroke();
      ctx.lineWidth = 32; ctx.strokeStyle = '#74634e'; ctx.beginPath(); ctx.roundRect(14, 5, 1172, 466, 66); ctx.stroke();
      ctx.lineWidth = 5; ctx.strokeStyle = '#b59c71'; ctx.beginPath(); ctx.roundRect(31, 22, 1138, 432, 49); ctx.stroke();
      ctx.lineWidth = 9; ctx.strokeStyle = '#1d2a2a'; ctx.beginPath(); ctx.roundRect(40, 31, 1120, 414, 41); ctx.stroke();
      const ledge = ctx.createLinearGradient(0, 455, 0, 520); ledge.addColorStop(0, '#9f8060'); ledge.addColorStop(.15, '#b2916a'); ledge.addColorStop(.2, '#69513e'); ledge.addColorStop(1, '#443b33'); ctx.fillStyle = ledge; ctx.fillRect(0, 460, 1200, 80);
      rect(0, 464, 1200, 3, '#c5a477'); rect(0, 484, 1200, 3, '#302a25');
      for (let i = 0; i < 13; i++) rect(0, 492 + i * 4, 1200, 1, '#c8aa7110');
      const seat = { amber: '#7c4936', sage: '#4c6356', rose: '#805159' }[s.seatTheme];
      roundRect(-75, 352, 204, 230, 62, '#241f21'); roundRect(-80, 350, 190, 240, 58, seat);
      roundRect(1079, 352, 204, 230, 62, '#241f21'); roundRect(1090, 350, 190, 240, 58, seat);
      for (let i = 0; i < 5; i++) { rect(18 + i * 17, 384, 1, 160, '#e6b99b24'); rect(1130 + i * 17, 384, 1, 160, '#e6b99b24'); }
      // A warm reading lamp and a cup of tea on the window ledge.
      const lamp = ctx.createRadialGradient(170, 20, 5, 170, 20, 220); lamp.addColorStop(0, '#f6d58c32'); lamp.addColorStop(1, '#edb86a00'); ctx.fillStyle = lamp; ctx.fillRect(0, 0, 400, 240);
      rect(166, 0, 7, 39, '#b1976b'); polygon([[134, 30], [207, 30], [220, 62], [121, 62]], '#ae8a53'); rect(125, 62, 91, 4, '#ffdda0');
      ctx.strokeStyle = '#d5c3a2'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(250, 449, 11, 0, Math.PI * 2); ctx.stroke();
      roundRect(213, 430, 35, 37, 5, '#d3c4a6'); ctx.fillStyle = '#73513b'; ctx.beginPath(); ctx.ellipse(230, 431, 16, 4, 0, 0, Math.PI * 2); ctx.fill();
      if (!s.paused) { ctx.strokeStyle = '#e8ded138'; ctx.lineWidth = 2; for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.moveTo(226 + i * 9, 416); ctx.bezierCurveTo(214 + i * 9, 405, 239 + i * 9, 399, 225 + Math.sin(time + i) * 5 + i * 9, 386); ctx.stroke(); } }
      ctx.fillStyle = '#e7c693'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('CARRIAGE 06', 600, 513);
      const shade = ctx.createLinearGradient(0, 0, 1200, 0); shade.addColorStop(0, '#0a141837'); shade.addColorStop(.25, '#00000000'); shade.addColorStop(.75, '#00000000'); shade.addColorStop(1, '#0a141840'); ctx.fillStyle = shade; ctx.fillRect(0, 0, 1200, 540);
      const renderMs = performance.now() - t0;
      if (renderMs > 35) {
        softTimer = setTimeout(() => {
          softTimer = null;
          if (!document.hidden) raf = requestAnimationFrame(draw);
        }, Math.min(120, Math.round(renderMs * 0.6)));
      } else {
        raf = requestAnimationFrame(draw);
      }
    };
    const visibility = () => {
      last = 0;
      if (softTimer !== null) { clearTimeout(softTimer); softTimer = null; }
      if (document.hidden) cancelAnimationFrame(raf);
      else { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); }
    };
    document.addEventListener('visibilitychange', visibility); raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); if (softTimer !== null) clearTimeout(softTimer); observer.disconnect(); document.removeEventListener('visibilitychange', visibility); };
  }, []); // The animation reads current props from state; it never updates React per frame.
  return <canvas ref={canvasRef} className="landscape" role="img" aria-label={`${routesDescription[route]} through a warmly lit train window${arrived ? ', now at Station 2027' : ''}.`} />;
});
const routesDescription: Record<Route, string> = { snow: 'Snow-covered mountains and pine forests', rain: 'Rain falling over a quiet mountain village', country: 'Rolling green hills and little village houses' };
