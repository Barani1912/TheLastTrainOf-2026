import { graphemes, routes } from './journey';
import type { Config, Route, Theme } from './journey';

export type TicketFormat = 'classic' | 'story';

const seatPalette: Record<Theme, { color: string; label: string }> = {
  amber: { color: '#7c4936', label: 'Amber Velvet' },
  sage: { color: '#4c6356', label: 'Alpine Sage' },
  rose: { color: '#805159', label: 'Dusty Rose' },
};

const routeBackdrop: Record<Route, { top: string; bottom: string; accent: string }> = {
  snow: { top: '#102437', bottom: '#274b5f', accent: '#cfe4ee' },
  rain: { top: '#0f1b2a', bottom: '#223848', accent: '#9dc0d4' },
  coast: { top: '#0e2838', bottom: '#215260', accent: '#c9e5dc' },
  country: { top: '#182233', bottom: '#374c45', accent: '#e5cc99' },
};

async function waitForFonts() {
  try {
    await Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 800))]);
  } catch {
    /* proceed with fallback fonts */
  }
}

function drawRouteVignette(c: CanvasRenderingContext2D, route: Route, x: number, y: number, w: number, h: number) {
  const pal = routeBackdrop[route];
  c.save();
  c.beginPath();
  c.roundRect(x, y, w, h, 8);
  c.clip();

  const grad = c.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, pal.top);
  grad.addColorStop(1, pal.bottom);
  c.fillStyle = grad;
  c.fillRect(x, y, w, h);

  // Stars & moon
  c.fillStyle = '#f4eedc';
  for (let i = 0; i < 28; i++) {
    const sx = x + (Math.sin(i * 73.1) * 0.5 + 0.5) * w;
    const sy = y + (Math.cos(i * 41.7) * 0.5 + 0.5) * h * 0.58;
    c.globalAlpha = 0.35 + (i % 3) * 0.2;
    c.beginPath();
    c.arc(sx, sy, i % 5 === 0 ? 1.5 : 0.85, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
  c.beginPath();
  c.arc(x + w - 48, y + 34, 13, 0, Math.PI * 2);
  c.fillStyle = '#f2edd7';
  c.fill();

  if (route === 'coast') {
    c.fillStyle = '#193d49';
    c.fillRect(x, y + h * 0.62, w, h * 0.38);
    c.strokeStyle = pal.accent;
    c.globalAlpha = 0.42;
    for (let r = 0; r < 6; r++) {
      c.beginPath();
      c.moveTo(x + w - 90 + r * 6, y + h * 0.67 + r * 6);
      c.lineTo(x + w - 16 - r * 4, y + h * 0.67 + r * 6);
      c.stroke();
    }
    c.globalAlpha = 1;
  } else {
    c.fillStyle = '#1b3440';
    c.beginPath();
    c.moveTo(x, y + h);
    c.lineTo(x + w * 0.2, y + h * 0.4);
    c.lineTo(x + w * 0.44, y + h * 0.72);
    c.lineTo(x + w * 0.68, y + h * 0.34);
    c.lineTo(x + w, y + h * 0.75);
    c.lineTo(x + w, y + h);
    c.closePath();
    c.fill();

    // Subtle pine silhouettes
    c.fillStyle = '#132730';
    for (let p = 0; p < 14; p++) {
      const px = x + 18 + p * (w / 14);
      const ph = 18 + (p % 3) * 8;
      const py = y + h - 18;
      c.beginPath();
      c.moveTo(px, py - ph);
      c.lineTo(px - 7, py);
      c.lineTo(px + 7, py);
      c.closePath();
      c.fill();
    }

    if (route === 'rain') {
      c.strokeStyle = 'rgba(195, 224, 240, 0.45)';
      c.lineWidth = 1.2;
      for (let r = 0; r < 24; r++) {
        const rx = x + (r * 37) % w;
        const ry = y + (r * 23) % (h - 20);
        c.beginPath();
        c.moveTo(rx, ry);
        c.lineTo(rx - 6, ry + 18);
        c.stroke();
      }
    }
  }

  // Viaduct deck + heritage steam locomotive & express coaches silhouette
  const ty = y + h - 16;
  c.fillStyle = '#0d1a22';
  c.fillRect(x, ty, w, 16);

  // Glowing headlamp beam
  const beam = c.createLinearGradient(x + 96, ty - 14, x + 28, ty - 8);
  beam.addColorStop(0, 'rgba(255, 226, 152, 0.48)');
  beam.addColorStop(1, 'rgba(255, 226, 152, 0)');
  c.fillStyle = beam;
  c.beginPath();
  c.moveTo(x + 96, ty - 14);
  c.lineTo(x + 28, ty - 22);
  c.lineTo(x + 28, ty - 2);
  c.closePath();
  c.fill();

  // Locomotive (facing left)
  const lx = x + 96;
  c.fillStyle = '#0a1319';
  c.beginPath();
  c.moveTo(lx - 6, ty - 1); // cowcatcher
  c.lineTo(lx, ty - 8);
  c.lineTo(lx, ty - 17);
  c.lineTo(lx + 40, ty - 17);
  c.lineTo(lx + 40, ty - 22); // cab
  c.lineTo(lx + 56, ty - 22);
  c.lineTo(lx + 56, ty - 1);
  c.closePath();
  c.fill();
  c.fillRect(lx + 4, ty - 26, 6, 9); // chimney
  c.beginPath();
  c.arc(lx + 24, ty - 18, 3.5, Math.PI, 0); // steam dome
  c.fill();

  // Tender + 2 arched-roof coaches
  c.fillRect(lx + 60, ty - 15, 28, 13);
  c.fillRect(lx + 92, ty - 20, 56, 18);
  c.fillRect(lx + 152, ty - 20, 56, 18);

  // Brass boiler stripe + headlamp + warm sleeper windows
  c.fillStyle = '#ffd584';
  c.beginPath();
  c.arc(lx, ty - 14, 2.2, 0, Math.PI * 2);
  c.fill();
  c.fillRect(lx + 44, ty - 18, 8, 5);
  c.fillStyle = '#ffbe63';
  for (let wIdx = 0; wIdx < 5; wIdx++) {
    c.fillRect(lx + 97 + wIdx * 10, ty - 14, 6, 6);
    c.fillRect(lx + 157 + wIdx * 10, ty - 14, 6, 6);
  }
  c.restore();
}

function drawStamp(c: CanvasRenderingContext2D, cx: number, cy: number, arrived: boolean) {
  c.save();
  c.translate(cx, cy);
  c.rotate(-0.18);
  c.strokeStyle = arrived ? 'rgba(130, 54, 46, 0.72)' : 'rgba(42, 74, 68, 0.65)';
  c.fillStyle = c.strokeStyle;
  c.lineWidth = 2.4;
  c.beginPath();
  c.arc(0, 0, 50, 0, Math.PI * 2);
  c.stroke();
  c.lineWidth = 1.1;
  c.beginPath();
  c.arc(0, 0, 44, 0, Math.PI * 2);
  c.stroke();
  c.font = '600 8.5px "DM Sans", sans-serif';
  c.textAlign = 'center';
  c.fillText(arrived ? 'STATION 2027' : 'DEPARTURE 2026', 0, -13);
  c.font = '600 13px "Cormorant Garamond", Georgia, serif';
  c.fillText(arrived ? 'ARRIVED' : 'VALID PASS', 0, 4);
  c.font = '500 8px "DM Sans", sans-serif';
  c.fillText('01 JAN · 00:00', 0, 20);
  c.restore();
}

function drawBarcode(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number) {
  c.save();
  c.fillStyle = '#2d3d3b';
  let cursor = x;
  let i = 0;
  while (cursor < x + w) {
    const barW = ((Math.abs(Math.sin(seed + i * 19.3)) * 10) % 3) + 1.5;
    const gap = ((Math.abs(Math.cos(seed + i * 11.7)) * 10) % 3) + 2;
    if (cursor + barW <= x + w) c.fillRect(cursor, y, barW, h);
    cursor += barW + gap;
    i++;
  }
  c.restore();
}

function wrapWishText(
  c: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number,
  maxHeight: number,
) {
  const paragraphs = text.split(/\r?\n/);
  let lines: string[] = [];
  let fontSize = startSize + 1;
  let lineHeight = startSize + 5;

  do {
    fontSize--;
    lineHeight = Math.round(fontSize * 1.28);
    c.font = `italic ${fontSize}px "Cormorant Garamond", Georgia, serif`;
    lines = [];

    for (const para of paragraphs) {
      const trimmed = para.trim();
      if (!trimmed) continue;
      const tokens = trimmed.split(/(\s+)/).filter(Boolean);
      let line = '';
      for (const token of tokens) {
        const candidate = line + token;
        if (c.measureText(candidate).width <= maxWidth) {
          line = candidate;
          continue;
        }
        if (line.trim()) {
          lines.push(line.trimEnd());
          line = '';
        }
        if (c.measureText(token.trimStart()).width <= maxWidth) {
          line = token.trimStart();
        } else {
          // Grapheme-level wrap only for ultra-long unbroken tokens
          let chunk = '';
          for (const g of graphemes(token.trimStart())) {
            if (c.measureText(chunk + g).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = '';
            }
            chunk += g;
          }
          line = chunk;
        }
      }
      if (line.trim()) lines.push(line.trimEnd());
    }
  } while (lines.length * lineHeight > maxHeight && fontSize > minSize);

  const maxLines = Math.max(1, Math.floor(maxHeight / lineHeight));
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
  }
  return { lines, fontSize, lineHeight };
}

export async function saveTicket(
  config: Config,
  alias: string,
  wish: string,
  options: { arrived?: boolean; format?: TicketFormat } = {},
) {
  await waitForFonts();

  const format = options.format ?? 'classic';
  const arrived = Boolean(options.arrived);
  const canvas = document.createElement('canvas');
  canvas.width = format === 'story' ? 1080 : 1200;
  canvas.height = format === 'story' ? 1920 : 800;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('Canvas unavailable');

  const W = canvas.width;
  const H = canvas.height;

  const bg = c.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#09141f');
  bg.addColorStop(1, '#122534');
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);

  c.fillStyle = '#efe7d2';
  for (let i = 0; i < 90; i++) {
    const sx = (Math.sin(i * 81.3 + config.seed) * 0.5 + 0.5) * W;
    const sy = (Math.cos(i * 37.9 + config.seed) * 0.5 + 0.5) * H;
    c.globalAlpha = 0.15 + (i % 4) * 0.12;
    c.beginPath();
    c.arc(sx, sy, i % 7 === 0 ? 1.6 : 0.85, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;

  if (format === 'classic') {
    const tx = 66;
    const ty = 86;
    const tw = 1068;
    const th = 604;
    const tearX = tx + 762;

    c.save();
    c.beginPath();
    c.roundRect(tx, ty, tw, th, 18);
    c.fillStyle = '#f3e7ce';
    c.fill();
    c.clip();

    c.fillStyle = '#1b3536';
    c.fillRect(tx, ty, tw, 10);

    c.strokeStyle = '#bfa171';
    c.lineWidth = 1.6;
    c.strokeRect(tx + 20, ty + 24, tw - 40, th - 48);

    c.setLineDash([6, 8]);
    c.strokeStyle = '#9f8f72';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(tearX, ty + 24);
    c.lineTo(tearX, ty + th - 24);
    c.stroke();
    c.setLineDash([]);

    c.fillStyle = '#31443e';
    c.font = '500 16px "DM Sans", sans-serif';
    c.fillText('THE LAST TRAIN OF 2026 · ONE-WAY PASS', tx + 46, ty + 62);

    drawRouteVignette(c, config.route, tx + 46, ty + 82, 680, 110);

    // Hero Years 2026 -> 2027 (sized & spaced cleanly above labels so '7' descender never collides)
    c.fillStyle = '#203335';
    c.font = '400 90px "Cormorant Garamond", Georgia, serif';
    c.fillText('2026', tx + 46, ty + 278);
    c.fillText('2027', tx + 478, ty + 278);

    c.strokeStyle = '#a48b63';
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(tx + 276, ty + 252);
    c.lineTo(tx + 448, ty + 252);
    c.stroke();
    c.fillStyle = '#a48b63';
    c.font = '18px Georgia, serif';
    c.textAlign = 'center';
    c.fillText('✦', tx + 362, ty + 258);
    c.textAlign = 'left';

    c.fillStyle = '#5f6b62';
    c.font = '500 13px "DM Sans", sans-serif';
    c.fillText('DEPARTURE', tx + 46, ty + 324);
    c.fillText('ARRIVAL · NEW BEGINNINGS', tx + 478, ty + 324);

    c.strokeStyle = 'rgba(148, 134, 108, 0.35)';
    c.beginPath();
    c.moveTo(tx + 46, ty + 346);
    c.lineTo(tearX - 36, ty + 346);
    c.stroke();

    c.fillStyle = '#243836';
    c.font = '500 20px "DM Sans", sans-serif';
    c.fillText(routes[config.route].name, tx + 46, ty + 380);
    c.fillStyle = '#5c6960';
    c.font = '400 15px "DM Sans", sans-serif';
    c.fillText(config.zone.replaceAll('_', ' '), tx + 46, ty + 406);

    c.fillStyle = '#243836';
    c.font = '500 20px "DM Sans", sans-serif';
    c.fillText('01 JAN 2027 · 00:00', tx + 440, ty + 380);
    c.fillStyle = '#5c6960';
    c.font = '400 15px "DM Sans", sans-serif';
    c.fillText('Carriage 06 · Seat 08A (symbolic)', tx + 440, ty + 406);

    if (alias) {
      c.fillStyle = '#2d403c';
      c.font = '500 16px "DM Sans", sans-serif';
      c.fillText(`Passenger: ${alias}`, tx + 46, ty + 444, 670);
    }

    const wishY = alias ? ty + 476 : ty + 456;
    const maxWishHeight = ty + th - 36 - wishY;
    if (wish) {
      const wrapped = wrapWishText(c, wish, 668, 25, 13, maxWishHeight);
      c.fillStyle = '#233635';
      c.font = `italic ${wrapped.fontSize}px "Cormorant Garamond", Georgia, serif`;
      wrapped.lines.forEach((line, idx) => c.fillText(line, tx + 46, wishY + idx * wrapped.lineHeight));
    } else {
      c.fillStyle = '#4f5e56';
      c.font = 'italic 25px "Cormorant Garamond", Georgia, serif';
      c.fillText('“Leave what was. Carry what matters into 2027.”', tx + 46, wishY + 14);
    }

    const stubX = tearX + 34;
    c.fillStyle = '#31443e';
    c.font = '500 13px "DM Sans", sans-serif';
    c.fillText('BOARDING STUB', stubX, ty + 62);
    c.fillStyle = '#687366';
    c.font = '400 13px "DM Sans", sans-serif';
    c.fillText(`PASS NO. 2026-${String((config.seed % 900) + 100)}`, stubX, ty + 86);

    const seat = seatPalette[config.seatTheme];
    c.fillStyle = seat.color;
    c.beginPath();
    c.arc(stubX + 10, ty + 124, 9, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#324540';
    c.font = '500 14px "DM Sans", sans-serif';
    c.fillText(seat.label, stubX + 28, ty + 129);

    drawStamp(c, tearX + 152, ty + 278, arrived);

    c.fillStyle = '#4f5d55';
    c.font = '500 13px "DM Sans", sans-serif';
    c.fillText('CARRIAGE 06 · SEAT 08A', stubX, ty + 432);
    c.fillStyle = '#687366';
    c.font = '400 12px "DM Sans", sans-serif';
    c.fillText('Symbolic private keepsake', stubX, ty + 454);

    drawBarcode(c, stubX, ty + 482, 232, 54, config.seed);
    c.restore();

    c.fillStyle = '#0d1a26';
    for (const ny of [ty, ty + th]) {
      c.beginPath();
      c.arc(tearX, ny, 16, 0, Math.PI * 2);
      c.fill();
    }
    for (const nx of [tx, tx + tw]) {
      c.beginPath();
      c.arc(nx, ty + th * 0.5, 13, 0, Math.PI * 2);
      c.fill();
    }

    c.fillStyle = '#c8d2cb';
    c.font = '400 18px "DM Sans", sans-serif';
    c.textAlign = 'center';
    c.fillText('Board your own quiet journey · The Last Train of 2026', W / 2, H - 44);
  } else {
    c.fillStyle = '#e5c387';
    c.font = '500 22px "DM Sans", sans-serif';
    c.textAlign = 'center';
    c.fillText('THE LAST TRAIN OF 2026', W / 2, 148);
    c.fillStyle = '#f3ebda';
    c.font = '400 72px "Cormorant Garamond", Georgia, serif';
    c.fillText('One last ride.', W / 2, 238);
    c.fillText('A new beginning.', W / 2, 314);

    const tx = 86;
    const ty = 400;
    const tw = 908;
    const th = 1260;

    c.save();
    c.beginPath();
    c.roundRect(tx, ty, tw, th, 24);
    c.fillStyle = '#f3e7ce';
    c.fill();
    c.clip();

    c.fillStyle = '#1b3536';
    c.fillRect(tx, ty, tw, 14);
    c.strokeStyle = '#bfa171';
    c.lineWidth = 2;
    c.strokeRect(tx + 24, ty + 30, tw - 48, th - 60);

    drawRouteVignette(c, config.route, tx + 54, ty + 64, tw - 108, 220);

    c.textAlign = 'center';
    c.fillStyle = '#203335';
    c.font = '400 128px "Cormorant Garamond", Georgia, serif';
    c.fillText('2026  ✦  2027', W / 2, ty + 432);

    c.fillStyle = '#5f6b62';
    c.font = '500 18px "DM Sans", sans-serif';
    c.fillText(`${routes[config.route].name.toUpperCase()} · CARRIAGE 06 · SEAT 08A`, W / 2, ty + 492);
    c.fillText(`01 JAN 2027 · 00:00 · ${config.zone.replaceAll('_', ' ')}`, W / 2, ty + 528);

    const seamY = ty + 865;
    c.setLineDash([8, 10]);
    c.strokeStyle = '#9f8f72';
    c.beginPath();
    c.moveTo(tx + 34, seamY);
    c.lineTo(tx + tw - 34, seamY);
    c.stroke();
    c.setLineDash([]);

    if (alias) {
      c.fillStyle = '#2d403c';
      c.font = '500 24px "DM Sans", sans-serif';
      c.fillText(`Passenger: ${alias}`, W / 2, ty + 588, tw - 120);
    }

    const storyWishY = alias ? ty + 642 : ty + 615;
    const storyWishMaxH = seamY - 26 - storyWishY;
    if (wish) {
      const wrapped = wrapWishText(c, wish, tw - 140, 36, 17, storyWishMaxH);
      c.fillStyle = '#233635';
      c.font = `italic ${wrapped.fontSize}px "Cormorant Garamond", Georgia, serif`;
      wrapped.lines.forEach((line, idx) => c.fillText(line, W / 2, storyWishY + idx * wrapped.lineHeight));
    } else {
      c.fillStyle = '#4b5a52';
      c.font = 'italic 36px "Cormorant Garamond", Georgia, serif';
      c.fillText('“Leave what was. Carry what matters.”', W / 2, ty + 700);
    }

    drawStamp(c, W / 2 - 220, seamY + 170, arrived);
    drawBarcode(c, W / 2 - 20, seamY + 130, 320, 74, config.seed);

    c.fillStyle = '#5c6960';
    c.font = '400 20px "DM Sans", sans-serif';
    c.fillText('A quiet passage between years.', W / 2, ty + th - 72);
    c.restore();

    c.fillStyle = '#0d1a26';
    for (const nx of [tx, tx + tw]) {
      c.beginPath();
      c.arc(nx, ty + 865, 20, 0, Math.PI * 2);
      c.fill();
    }

    c.fillStyle = '#c8d2cb';
    c.font = '400 24px "DM Sans", sans-serif';
    c.textAlign = 'center';
    c.fillText('Board your own journey · The Last Train of 2026', W / 2, H - 120);
  }

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Image export failed'))), 'image/png'),
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = format === 'story' ? 'last-train-2026-story.png' : 'last-train-2026-ticket.png';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
