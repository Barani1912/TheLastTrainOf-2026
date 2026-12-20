import { Temporal } from '@js-temporal/polyfill';

export const routes = {
  snow: { name: 'Snowfall express', short: 'Snow', description: 'Pine forests, quiet mountains, a little winter magic.', icon: '❄', color: '#aec6d6' },
  rain: { name: 'Midnight rain', short: 'Rain', description: 'Rain on the glass. Nowhere else you need to be.', icon: '☂', color: '#8aa7bb' },
  country: { name: 'Quiet countryside', short: 'Country', description: 'Rolling hills and the warm glow of faraway homes.', icon: '♧', color: '#aebda2' },
} as const;
export type Route = keyof typeof routes;
export type Theme = 'amber' | 'sage' | 'rose';
export type Config = { v: 1; route: Route; zone: string; seatTheme: Theme; seed: number };
export type Reflection = { leave: string; carry: string };
export const graphemes = (text: string) => Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), s => s.segment);
export const trimText = (text: string, limit: number) => graphemes(text).slice(0, limit).join('');
export function validZone(zone: unknown): zone is string {
  if (typeof zone !== 'string' || zone.length > 80) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: zone }); return true; } catch { return false; }
}
export function defaultConfig(): Config {
  let zone = 'UTC';
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { /* UTC fallback */ }
  return { v: 1, route: 'snow', zone, seatTheme: 'amber', seed: 2026 };
}
export function targetEpoch(zone: string) {
  const safeZone = validZone(zone) ? zone : 'UTC';
  try {
    return Temporal.ZonedDateTime.from({ timeZone: safeZone, year: 2027, month: 1, day: 1, hour: 0 }).epochMilliseconds;
  } catch {
    return Temporal.ZonedDateTime.from({ timeZone: 'UTC', year: 2027, month: 1, day: 1, hour: 0 }).epochMilliseconds;
  }
}
export function countdown(target: number, now: number) {
  const seconds = Math.ceil(Math.max(0, target - now) / 1000);
  return [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60];
}
export function encodeConfig(config: Config) {
  // Explicit fields ensure aliases and reflection text can never enter a shared link.
  const safe: Config = { v: 1, route: config.route, zone: config.zone, seatTheme: config.seatTheme, seed: config.seed };
  const bytes = new TextEncoder().encode(JSON.stringify(safe));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}
export function decodeConfig(hash: string): Config | null {
  if (!hash.startsWith('#ride=') || hash.length > 1024) return null;
  try {
    const bytes = Uint8Array.from(atob(hash.slice(6).replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
    const value: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!value || typeof value !== 'object') return null;
    const x = value as Record<string, unknown>;
    if (x.v !== 1 || typeof x.route !== 'string' || !validZone(x.zone) || !['amber', 'sage', 'rose'].includes(String(x.seatTheme)) || typeof x.seed !== 'number' || !Number.isInteger(x.seed) || x.seed < 0 || x.seed > 0xffffffff) return null;
    // Gracefully map retired legacy 'coast' links to 'snow' so old shared URLs continue to work.
    const route = x.route === 'coast' ? 'snow' : x.route;
    if (!Object.hasOwn(routes, route)) return null;
    return { v: 1, route: route as Route, zone: x.zone, seatTheme: x.seatTheme as Theme, seed: x.seed };
  } catch { return null; }
}
export function readStorage(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
}
export function writeStorage(key: string, value: unknown): boolean {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}
export function initialReflection(): Reflection {
  const x = readStorage('last-train-reflection-v1') as Partial<Reflection> | null;
  return { leave: typeof x?.leave === 'string' ? trimText(x.leave, 280) : '', carry: typeof x?.carry === 'string' ? trimText(x.carry, 280) : '' };
}
export const zones = [...new Set(['UTC', 'Asia/Kolkata', 'Asia/Kathmandu', 'Pacific/Kiritimati', 'America/Los_Angeles', 'Pacific/Auckland', ...Intl.supportedValuesOf('timeZone')])].sort();
