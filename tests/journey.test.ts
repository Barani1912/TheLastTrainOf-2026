import { describe, expect, it, vi } from 'vitest';
import {
  countdown,
  decodeConfig,
  defaultConfig,
  encodeConfig,
  readStorage,
  routes,
  targetEpoch,
  trimText,
  validZone,
  writeStorage,
  zones,
} from '../src/journey';
import type { Route, Theme } from '../src/journey';
import { HALF_LOOP, LOOP_LEN, gorgeFactor, terrainHeight, trackAngle, trackSlope, trackX, wrapZ } from '../src/scene/track';
import { TrainAudio } from '../src/audio';

describe('midnight in the passenger timezone', () => {
  it.each([
    ['UTC', '2027-01-01T00:00:00Z'],
    ['Asia/Kolkata', '2026-12-31T18:30:00Z'],
    ['Asia/Kathmandu', '2026-12-31T18:15:00Z'],
    ['Pacific/Kiritimati', '2026-12-31T10:00:00Z'],
    ['America/Los_Angeles', '2027-01-01T08:00:00Z'],
    ['Pacific/Auckland', '2026-12-31T11:00:00Z'],
  ])('%s targets the real local midnight', (zone, instant) => expect(targetEpoch(zone)).toBe(Date.parse(instant)));

  it('falls back safely when timezone is invalid', () => {
    expect(validZone('Mars/Train')).toBe(false);
    expect(targetEpoch('invalid')).toBe(targetEpoch('UTC'));
  });

  it('ceil rounds seconds and clamps arrival without rolling to 2028', () => {
    expect(countdown(86401001, 0)).toEqual([1, 0, 0, 2]);
    expect(countdown(100, 101)).toEqual([0, 0, 0, 0]);
  });

  it('recomputes from a fresh clock after suspension or clock jumps', () => {
    expect(countdown(100000, 1000)[3]).toBe(39);
    expect(countdown(100000, 100001)).toEqual([0, 0, 0, 0]);
    expect(countdown(100000, 0)[3]).toBe(40);
  });
});

describe('public share contract', () => {
  it('roundtrips safe settings and strips private values', () => {
    const input = { ...defaultConfig(), zone: 'Asia/Kathmandu', leave: 'private', carry: 'secret wish', alias: 'private name' };
    const decoded = decodeConfig('#ride=' + encodeConfig(input));
    expect(decoded?.zone).toBe(input.zone);
    expect(Object.keys(decoded!)).toEqual(['v', 'route', 'zone', 'seatTheme', 'seed']);
  });

  it.each(['snow', 'rain', 'country'] as Route[])('roundtrips route %s within URL length budget', route => {
    const cfg = { ...defaultConfig(), route, seatTheme: 'rose' as Theme, seed: 0xffffffff };
    const hash = '#ride=' + encodeConfig(cfg);
    expect(hash.length).toBeLessThan(1024);
    expect(decodeConfig(hash)).toEqual(cfg);
  });

  it('gracefully maps retired legacy coast route links to snow', () => {
    const legacy = '#ride=' + btoa(JSON.stringify({ v: 1, route: 'coast', zone: 'UTC', seatTheme: 'amber', seed: 42 }));
    expect(decodeConfig(legacy)).toEqual({ v: 1, route: 'snow', zone: 'UTC', seatTheme: 'amber', seed: 42 });
  });

  it.each(['#ride=???', '#ride=' + 'x'.repeat(2000), '#ride=bnVsbA', '#ride=eyJ2IjoyfQ', '#other=abc'])(
    'rejects malformed or oversized input %s',
    hash => expect(decodeConfig(hash)).toBe(null),
  );

  it('rejects prototype keys, invalid seeds, and unknown settings', () => {
    const hashProto = '#ride=' + btoa(JSON.stringify({ ...defaultConfig(), route: '__proto__' }));
    const hashBadSeed = '#ride=' + btoa(JSON.stringify({ ...defaultConfig(), seed: -1 }));
    const hashBadTheme = '#ride=' + btoa(JSON.stringify({ ...defaultConfig(), seatTheme: 'neon' }));
    expect(decodeConfig(hashProto)).toBeNull();
    expect(decodeConfig(hashBadSeed)).toBeNull();
    expect(decodeConfig(hashBadTheme)).toBeNull();
  });
});

describe('private multilingual reflection and defensive storage', () => {
  it('counts emoji sequences as a single grapheme', () => {
    expect(trimText('👨‍👩‍👧‍👦💛abc', 2)).toBe('👨‍👩‍👧‍👦💛');
  });

  it('handles Tamil and RTL without breaking text', () => {
    expect(trimText('தமிழ்', 99)).toBe('தமிழ்');
    expect(trimText('أمل', 2)).toBe('أم');
  });

  it('handles unavailable storage gracefully without throwing', () => {
    expect(readStorage('nonexistent-key')).toBeNull();
    expect(typeof writeStorage('last-train-test-key', null)).toBe('boolean');
  });
});

describe('periodic endless railway and terrain geometry', () => {
  it('tracks and terrain tile seamlessly at LOOP_LEN boundaries', () => {
    expect(trackX(0)).toBeCloseTo(trackX(LOOP_LEN), 6);
    expect(trackSlope(0)).toBeCloseTo(trackSlope(LOOP_LEN), 6);
    for (const x of [-40, -10, 0, 12, 45]) {
      expect(terrainHeight(0, x)).toBeCloseTo(terrainHeight(LOOP_LEN, x), 6);
    }
  });

  it('wraps relative Z positions cleanly inside [-HALF_LOOP, +HALF_LOOP)', () => {
    for (const u of [-500, -160, -0.5, 0, 159.9, 160, 320, 999]) {
      const w = wrapZ(u);
      expect(w).toBeGreaterThanOrEqual(-HALF_LOOP);
      expect(w).toBeLessThan(HALF_LOOP);
    }
  });

  it('defines a sunken gorge strictly inside the viaduct span and all three routes exist', () => {
    expect(gorgeFactor(0)).toBe(0);
    expect(gorgeFactor(136)).toBe(1);
    expect(Object.keys(routes)).toEqual(['snow', 'rain', 'country']);
    expect(trackAngle(0)).toBeCloseTo(trackAngle(LOOP_LEN), 6);
  });
});

describe('all IANA zones and TrainAudio state machine', () => {
  it('computes valid 2027 target epochs across every supported zone and legacy alias', () => {
    for (const z of [...zones, 'Asia/Calcutta']) {
      const epoch = targetEpoch(z);
      expect(Number.isFinite(epoch)).toBe(true);
      expect(epoch).toBeGreaterThan(Date.parse('2026-12-30T00:00:00Z'));
      expect(epoch).toBeLessThan(Date.parse('2027-01-02T00:00:00Z'));
    }
  });

  it('mutes rail clacks on pause/arrival and prevents stale start() after stop()', async () => {
    const gains: { value: number; setTargetAtTime: ReturnType<typeof vi.fn>; cancelScheduledValues: ReturnType<typeof vi.fn> }[] = [];
    const makeGain = () => {
      const g = {
        gain: {
          value: 1,
          setTargetAtTime: vi.fn((v: number) => {
            g.gain.value = v;
          }),
          cancelScheduledValues: vi.fn(),
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
      };
      gains.push(g.gain);
      return g;
    };

    let resolveResume!: () => void;
    class MockAudioContext {
      sampleRate = 48000;
      currentTime = 10;
      state: AudioContextState = 'running';
      destination = {};
      resume = vi.fn(() => new Promise<void>(r => { resolveResume = r; }));
      suspend = vi.fn(async () => { this.state = 'suspended'; });
      close = vi.fn(async () => { this.state = 'closed'; });
      createGain = vi.fn(() => makeGain());
      createBiquadFilter = vi.fn(() => ({ type: 'lowpass', frequency: { value: 0 }, Q: { value: 0 }, connect: vi.fn() }));
      createBuffer = vi.fn((ch: number, len: number) => ({
        numberOfChannels: ch,
        length: len,
        getChannelData: () => new Float32Array(len),
      }));
      createBufferSource = vi.fn(() => ({ buffer: null, loop: false, connect: vi.fn(), start: vi.fn(), stop: vi.fn() }));
      createOscillator = vi.fn(() => ({
        type: 'sine',
        frequency: { value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      }));
    }

    vi.stubGlobal('AudioContext', MockAudioContext);
    try {
      const audio = new TrainAudio();
      // Start then immediately stop before async resume resolves
      const pending = audio.start('snow');
      audio.stop();
      resolveResume();
      await pending;
      // Rail source was never started because stop() superseded start()
      expect(gains.length).toBe(0);

      // Now start cleanly and confirm setMotion(false) zeros railGain
      const p2 = audio.start('rain');
      resolveResume();
      await p2;
      // gains: [0]=master, [1]=sfxGain, [2]=railGain, [3]=rainGain, [4]=windGain
      expect(gains[2].value).toBe(0.54);
      audio.setMotion(false);
      expect(gains[2].value).toBe(0);
      expect(gains[0].value).toBe(0.42);
      audio.playWhistle();
      audio.playArrivalChime();
      const gainsBeforeBurst = gains.length;
      audio.playFireworkBurst();
      expect(gains.length).toBeGreaterThan(gainsBeforeBurst);
      // Rate-limited within 320ms
      const gainsAfterBurst = gains.length;
      audio.playFireworkBurst();
      expect(gains.length).toBe(gainsAfterBurst);
      audio.stop();
      expect(gains[0].value).toBe(0);
      audio.playFireworkBurst();
      expect(gains.length).toBe(gainsAfterBurst);
      audio.close();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
