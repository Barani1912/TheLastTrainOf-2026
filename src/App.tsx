import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  TrainFront,
  Volume2,
  VolumeX,
  Pause,
  Play,
  Ticket,
  Feather,
  X,
  Globe2,
  ChevronDown,
  Heart,
  Check,
  Download,
  Link,
  Moon,
  Snowflake,
  CloudRain,
  Waves,
  Trees,
  RotateCcw,
  LogOut,
  ShieldCheck,
  Eye,
  Compass,
  Sparkles,
} from 'lucide-react';
import Scene from './Scene';
import type { CameraMode } from './Scene3D';
import {
  countdown,
  decodeConfig,
  defaultConfig,
  encodeConfig,
  graphemes,
  initialReflection,
  readStorage,
  routes,
  targetEpoch,
  trimText,
  writeStorage,
  zones,
} from './journey';
import type { Config, Reflection, Route, Theme } from './journey';
import { TrainAudio } from './audio';
import type { TicketFormat } from './ticket';
import gsap from 'gsap';

const routeIcons = { snow: Snowflake, rain: CloudRain, coast: Waves, country: Trees };
type ModalName = 'setup' | 'wish' | 'share' | 'about' | 'leave' | 'begin' | null;
const initialConfig = () => decodeConfig(location.hash) ?? defaultConfig();

function Modal({
  children,
  title,
  notice = '',
  onClose,
}: {
  children: ReactNode;
  title: string;
  notice?: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    if (!el.open) el.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby="modal-title" onClose={onClose}>
      <button className="close-button icon-button" aria-label="Close dialog" onClick={() => ref.current?.close()}>
        <X size={20} aria-hidden="true" />
      </button>
      <h1 id="modal-title">{title}</h1>
      {children}
      <div className="toast modal-toast" role="status" aria-live="polite">
        {notice}
      </div>
    </dialog>
  );
}

function RouteChooser({
  route,
  onChange,
  compact = false,
}: {
  route: Route;
  onChange: (route: Route) => void;
  compact?: boolean;
}) {
  return (
    <div className={`route-options ${compact ? 'compact' : ''}`} role="group" aria-label="Choose your scenery">
      {(Object.keys(routes) as Route[]).map(key => {
        const Icon = routeIcons[key];
        return (
          <button
            key={key}
            type="button"
            className={`route-option ${route === key ? 'selected' : ''}`}
            aria-pressed={route === key}
            onClick={() => onChange(key)}
          >
            <span className={`route-thumbnail ${key}`}>
              <Icon size={compact ? 17 : 22} aria-hidden="true" />
            </span>
            <span>{compact ? routes[key].short : routes[key].name}</span>
            {!compact && route === key && <Check size={15} className="route-check" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}

function TicketCard({
  config,
  alias,
  wish,
  arrived,
}: {
  config: Config;
  alias: string;
  wish: string;
  arrived: boolean;
}) {
  return (
    <div className="paper-ticket">
      <div className="ticket-top-strip" />
      <div className="ticket-inner">
        <div className="ticket-brand">
          <TrainFront size={18} aria-hidden="true" />
          <span>The last train of 2026</span>
          <span className="ticket-badge">{arrived ? 'Arrived · Station 2027' : 'One-way sleeper'}</span>
        </div>
        <div className="ticket-years">
          <span>
            2026<small>Departure</small>
          </span>
          <div className="ticket-track" aria-hidden="true">
            <span />
            <TrainFront size={17} />
            <span />
          </div>
          <span>
            2027<small>New beginnings</small>
          </span>
        </div>
        <div className="ticket-details">
          <span>
            {routes[config.route].name}
            <small>
              <span>Carriage 06 · Seat 08A</span>
              <span className="ticket-seat-badge">
                <span className={`ticket-seat-dot ${config.seatTheme}`} />
                {config.seatTheme[0].toUpperCase() + config.seatTheme.slice(1)}
              </span>
            </small>
          </span>
          <span>
            01 Jan 2027
            <small>00:00 · {config.zone.replaceAll('_', ' ')}</small>
          </span>
        </div>
        {alias && (
          <p className="ticket-person">
            Passenger: <bdi>{alias}</bdi>
          </p>
        )}
        {wish && (
          <p className="ticket-wish">
            “<bdi>{wish}</bdi>”
          </p>
        )}
        <div className="ticket-bottom">
          <span>Leave what was. Carry what matters.</span>
          <div className="barcode" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [config, setConfig] = useState<Config>(initialConfig);
  const [draft, setDraft] = useState(config);
  const [alias, setAlias] = useState('');
  const [draftAlias, setDraftAlias] = useState('');
  const [phase, setPhase] = useState<'landing' | 'riding'>('landing');
  const [cameraMode, setCameraMode] = useState<CameraMode>('exterior');
  const [modal, setModal] = useState<ModalName>(null);
  const [now, setNow] = useState(Date.now);
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [sound, setSound] = useState(false);
  const [reflection, setReflection] = useState<Reflection>(initialReflection);
  const [keep, setKeep] = useState(() => readStorage('last-train-reflection-v1') !== null);
  const [includeAlias, setIncludeAlias] = useState(false);
  const [includeWish, setIncludeWish] = useState(false);
  const [ticketFormat, setTicketFormat] = useState<TicketFormat>('classic');
  const [lanternTrigger, setLanternTrigger] = useState(0);
  const [notice, setNotice] = useState<{ text: string; scope: ModalName }>(() => {
    if (!location.hash.startsWith('#ride=')) return { text: '', scope: null };
    const decoded = decodeConfig(location.hash);
    if (!decoded) return { text: 'That ticket link could not be read. A fresh journey is ready for you.', scope: null };
    return { text: `A window seat was shared with you on the ${routes[decoded.route].name}.`, scope: null };
  });
  const [preview, setPreview] = useState<number | null>(null);
  const [previewArrived, setPreviewArrived] = useState(false);
  const [linkFallback, setLinkFallback] = useState('');
  const [exporting, setExporting] = useState(false);

  const audio = useRef<TrainAudio | null>(null);
  const previewRef = useRef<{ elapsed: number; last: number } | null>(null);
  const target = useMemo(() => targetEpoch(config.zone), [config.zone]);
  const actualArrived = now >= target;
  const arrived = preview !== null ? previewArrived : actualArrived;
  const parts = preview !== null ? countdown(45000, preview * 1000) : countdown(target, now);
  const wasArrivedRef = useRef(arrived);

  useEffect(() => {
    if (phase !== 'landing' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!document.querySelector('.hero-boarding')) return;
    const animation = gsap.context(() => {
      gsap.fromTo('.intro h1', { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, ease: 'power3.out' });
      gsap.fromTo(
        '.intro-copy, .hero-boarding',
        { y: 10, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.6, delay: 0.1, stagger: 0.06, ease: 'power2.out' },
      );
    });
    return () => animation.revert();
  }, [phase]);

  useEffect(() => {
    const onHash = () => {
      if (!location.hash.startsWith('#ride=')) return;
      const decoded = decodeConfig(location.hash);
      if (decoded) {
        setConfig(decoded);
        setDraft(decoded);
        setNotice({ text: `A window seat was shared with you on the ${routes[decoded.route].name}.`, scope: null });
      } else {
        setNotice({ text: 'That ticket link could not be read. A fresh journey is ready for you.', scope: null });
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('pageshow', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('pageshow', tick);
    };
  }, []);

  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setPaused(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const tick = () => {
      const p = previewRef.current;
      if (!p) return;
      const stamp = performance.now();
      if (!document.hidden) p.elapsed += Math.max(0, stamp - p.last);
      p.last = stamp;
      setPreview(Math.min(45, p.elapsed / 1000));
      if (p.elapsed >= 45000) {
        setPreviewArrived(true);
        previewRef.current = null;
      }
    };
    const visible = () => {
      if (previewRef.current) previewRef.current.last = performance.now();
    };
    const id = setInterval(tick, 100);
    document.addEventListener('visibilitychange', visible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', visible);
    };
  }, []);

  useEffect(() => {
    const engine = new TrainAudio();
    audio.current = engine;
    return () => {
      engine.close();
      audio.current = null;
    };
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) void audio.current?.suspend();
      else if (sound) void audio.current?.start(config.route).catch(() => setSound(false));
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [sound, config.route]);

  useEffect(() => {
    if (sound) audio.current?.setRoute(config.route);
  }, [sound, config.route]);

  useEffect(() => {
    if (sound) audio.current?.setMotion(!paused && !arrived);
  }, [sound, paused, arrived]);

  useEffect(() => {
    if (!wasArrivedRef.current && arrived && phase === 'riding' && sound) {
      audio.current?.playArrivalChime();
    }
    wasArrivedRef.current = arrived;
  }, [arrived, phase, sound]);

  useEffect(() => {
    if (!notice.text) return;
    const id = setTimeout(() => setNotice({ text: '', scope: null }), 6000);
    return () => clearTimeout(id);
  }, [notice]);

  const changeRoute = (route: Route) => setConfig(c => ({ ...c, route }));

  const toggleSound = async () => {
    if (sound) {
      audio.current?.stop();
      setSound(false);
    } else {
      try {
        await audio.current?.start(config.route);
        audio.current?.setMotion(!paused && !arrived);
        setSound(true);
      } catch {
        setNotice({ text: 'Sound is unavailable in this browser. Your quiet journey is ready.', scope: null });
      }
    }
  };

  const openSetup = () => {
    setDraft(config);
    setDraftAlias(alias);
    setModal('setup');
  };

  const board = (skip = false) => {
    const nextConfig = skip ? config : draft;
    if (!skip) {
      setConfig(draft);
      setAlias(draftAlias);
    }
    const wasLanding = phase === 'landing';
    const zoneAlreadyArrived = Date.now() >= targetEpoch(nextConfig.zone);
    setPhase('riding');
    if (wasLanding) setCameraMode('window');
    setModal(null);
    if (wasLanding && zoneAlreadyArrived) {
      startPreview();
      setNotice({ text: 'Welcome aboard. Enjoy a 45-second replay from Seat 08A.', scope: null });
    } else {
      if (sound) audio.current?.playWhistle();
      setNotice({
        text: wasLanding ? 'Welcome aboard. Seat 08A is yours — switch camera views anytime.' : 'Journey settings updated.',
        scope: null,
      });
    }
  };

  const returnHome = () => {
    setPhase('landing');
    setCameraMode('exterior');
    realRide();
  };

  const startPreview = () => {
    setPreviewArrived(false);
    setPreview(0);
    previewRef.current = { elapsed: 0, last: performance.now() };
    if (sound) audio.current?.playWhistle();
  };

  const realRide = () => {
    previewRef.current = null;
    setPreview(null);
    setPreviewArrived(false);
  };

  const updateReflection = (key: keyof Reflection, value: string) => {
    const next = { ...reflection, [key]: trimText(value, 280) };
    setReflection(next);
    if (keep && !writeStorage('last-train-reflection-v1', next)) {
      setKeep(false);
      setNotice({ text: 'Device storage is unavailable. Your words are kept for this session.', scope: 'wish' });
    }
  };

  const closeWishModal = () => {
    setModal(null);
    if (reflection.leave.trim() || reflection.carry.trim()) {
      setLanternTrigger(n => n + 1);
      setNotice({ text: 'Your words are kept safely with you. A sky lantern rises into the night.', scope: null });
    }
  };

  const shareLink = `${location.origin}${location.pathname}#ride=${encodeConfig(config)}`;
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareLink);
      setNotice({ text: 'Journey link copied. Your private words are not included.', scope: 'share' });
    } catch {
      setLinkFallback(shareLink);
    }
  };

  const exportTicket = async () => {
    setExporting(true);
    try {
      const { saveTicket } = await import('./ticket');
      await saveTicket(config, includeAlias ? alias || 'Passenger' : '', includeWish ? reflection.carry : '', {
        arrived,
        format: ticketFormat,
      });
      setNotice({ text: 'Your ticket is saved. Here’s to new beginnings.', scope: 'share' });
    } catch {
      setNotice({ text: 'The ticket could not be saved. Try again or copy your journey link.', scope: 'share' });
    } finally {
      setExporting(false);
    }
  };

  const shareNative = async () => {
    if (!navigator.share) {
      await copyLink();
      return;
    }
    try {
      await navigator.share({
        title: 'The Last Train of 2026',
        text: 'A little room for a new beginning. Take the last train of 2026.',
        url: shareLink,
      });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) await copyLink();
    }
  };

  return (
    <div className={`app ${phase === 'riding' ? 'aboard' : 'landing-mode'}`}>
      <a className="skip-link" href="#journey">
        Skip to journey
      </a>

      <section className="experience" aria-label="Your moving night train">
        <div className="scene-wrap">
          <Scene
            route={config.route}
            seed={config.seed}
            paused={paused}
            arrived={arrived}
            seatTheme={config.seatTheme}
            boarded={phase === 'riding'}
            cameraMode={cameraMode}
            previewProgress={preview}
            lanternTrigger={lanternTrigger}
          />
        </div>
      </section>

      <header className="site-header">
        <button type="button" className="brand" aria-label="The Last Train of 2026 home" onClick={returnHome}>
          <span className="brand-icon">
            <TrainFront size={22} strokeWidth={1.6} aria-hidden="true" />
          </span>
          <span>
            The last train<small>of 2026</small>
          </span>
        </button>

        <nav aria-label="Main">
          <button type="button" className="text-button about-button" onClick={() => setModal('about')}>
            About this journey
          </button>
          <button type="button" className="sound-button" onClick={() => void toggleSound()} aria-pressed={sound}>
            {sound ? <Volume2 size={16} aria-hidden="true" /> : <VolumeX size={16} aria-hidden="true" />}
            <span>Sound {sound ? 'on' : 'off'}</span>
          </button>
        </nav>
      </header>

      <main id="journey" className="stage" tabIndex={-1}>
        <div className="stage-top">
          <div className="intro">
            <p className="journey-eyebrow">
              <span aria-hidden="true" />
              {phase === 'riding'
                ? `${routes[config.route].name} · Carriage 06, Seat 08A`
                : 'A midnight journey from 2026 to 2027'}
            </p>
            <h1>
              {arrived ? (
                <>
                  Your next
                  <br />
                  chapter awaits.
                </>
              ) : phase === 'riding' ? (
                <>
                  The world can
                  <br />
                  wait a little.
                </>
              ) : (
                <>
                  One last ride.
                  <br />
                  A new beginning.
                </>
              )}
            </h1>
            <p className="intro-copy">
              {arrived
                ? 'Welcome to Station 2027. Take your time. Begin again.'
                : phase === 'riding'
                  ? 'Watch the landscape pass by. Leave something in 2026, or carry a quiet wish forward.'
                  : 'Watch a peaceful night express carry you across the turn of the year. Leave what was, and carry one wish into 2027.'}
            </p>
          </div>

          <div className="stage-controls">
            <div className="camera-switcher" role="group" aria-label="Camera perspective">
              <button
                type="button"
                className={`cam-pill ${cameraMode === 'exterior' ? 'active' : ''}`}
                aria-pressed={cameraMode === 'exterior'}
                onClick={() => setCameraMode('exterior')}
              >
                <TrainFront size={14} aria-hidden="true" />
                <span>Outside</span>
              </button>
              <button
                type="button"
                className={`cam-pill ${cameraMode === 'window' ? 'active' : ''}`}
                aria-pressed={cameraMode === 'window'}
                onClick={() => setCameraMode('window')}
              >
                <Eye size={14} aria-hidden="true" />
                <span>Window seat</span>
              </button>
              <button
                type="button"
                className={`cam-pill ${cameraMode === 'aerial' ? 'active' : ''}`}
                aria-pressed={cameraMode === 'aerial'}
                onClick={() => setCameraMode('aerial')}
              >
                <Compass size={14} aria-hidden="true" />
                <span>Aerial</span>
              </button>
            </div>
            <button
              type="button"
              className="motion-button"
              aria-label={paused ? 'Resume motion' : 'Pause motion'}
              aria-pressed={paused}
              onClick={() => setPaused(x => !x)}
            >
              {paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
            </button>
          </div>
        </div>

        <div className="stage-middle" aria-hidden="true" />

        <div className="stage-bottom">
          {phase === 'landing' && (
            <div className="hero-boarding">
              <button type="button" className="primary board-button" onClick={openSetup}>
                <Ticket size={18} aria-hidden="true" />
                <span>{actualArrived ? 'Board a replay' : 'Board the train'}</span>
                <span className="button-orbit" aria-hidden="true">
                  ✦
                </span>
              </button>
              <button
                type="button"
                className="hero-preview"
                onClick={() => {
                  setPhase('riding');
                  startPreview();
                  setNotice({ text: '45-second simulated preview started — switch views anytime.', scope: null });
                }}
              >
                <Play size={14} aria-hidden="true" />
                <span>Watch a 45-second preview</span>
              </button>
              <span className="hero-assurance">No account. No trackers. Just a quiet seat by the window.</span>
            </div>
          )}

          {phase === 'riding' && (
            <div className={`ride-status-banner ${arrived ? 'is-arrived' : ''}`}>
              {arrived ? (
                <>
                  <Sparkles size={15} className="arrival-spark" aria-hidden="true" />
                  <span>{preview !== null ? 'Preview complete · Arrived at Station 2027' : 'Welcome to Station 2027'}</span>
                </>
              ) : (
                <>
                  <span className="status-dot" aria-hidden="true" />
                  <span>
                    {preview !== null
                      ? `45-second preview · arriving in ${Math.max(0, Math.ceil(45 - preview))}s`
                      : 'Cruising toward midnight · click Outside or Window seat anytime'}
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      </main>

      <section className="command-dock" aria-label="Journey controls">
        <div className="journey-dashboard">
          <div className="scenery-control">
            <span className="control-label">Scenery</span>
            <RouteChooser route={config.route} onChange={changeRoute} compact />
          </div>

          <div className="countdown-panel">
            <div className="countdown-heading">
              <span>{preview !== null ? 'Preview arrival in' : actualArrived ? 'A new year is here' : 'A new year in'}</span>
              <button type="button" className="timezone-button" onClick={openSetup}>
                <Globe2 size={12} aria-hidden="true" />
                <span>{config.zone.replaceAll('_', ' ')}</span>
                <ChevronDown size={12} aria-hidden="true" />
              </button>
            </div>
            <div
              className="countdown"
              role="timer"
              aria-label={`${parts[0]} days, ${parts[1]} hours, ${parts[2]} minutes, ${parts[3]} seconds`}
            >
              {parts.map((part, i) => (
                <div key={i}>
                  <strong>{String(part).padStart(2, '0')}</strong>
                  <span>{['Days', 'Hours', 'Minutes', 'Seconds'][i]}</span>
                  {i < 3 && <b aria-hidden="true">:</b>}
                </div>
              ))}
            </div>
          </div>
        </div>

        {phase === 'riding' && (
          <div className="ride-actions">
            <button type="button" className="secondary" onClick={() => setModal('wish')}>
              <Feather size={16} aria-hidden="true" />
              <span>Write a wish</span>
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setIncludeAlias(false);
                setIncludeWish(false);
                setModal('share');
              }}
            >
              <Ticket size={16} aria-hidden="true" />
              <span>Share a ticket</span>
            </button>
            <button type="button" className="text-button" onClick={preview !== null ? realRide : startPreview}>
              {preview !== null ? (
                <>
                  <Moon size={15} aria-hidden="true" />
                  <span>Ride until midnight</span>
                </>
              ) : (
                <>
                  <Play size={15} aria-hidden="true" />
                  <span>Preview a 45-second journey</span>
                </>
              )}
            </button>
            {arrived && (
              <>
                <button type="button" className="text-button" onClick={startPreview}>
                  <RotateCcw size={15} aria-hidden="true" />
                  <span>Replay the journey</span>
                </button>
                <button type="button" className="primary compact-primary" onClick={() => setModal('begin')}>
                  <span>Start 2027</span>
                </button>
              </>
            )}
            <button
              type="button"
              className="icon-button leave-button"
              aria-label="Leave the train"
              onClick={() => setModal('leave')}
            >
              <LogOut size={17} aria-hidden="true" />
            </button>
          </div>
        )}

        <footer className="dock-footer">
          <span className="dock-privacy">
            <Feather size={13} aria-hidden="true" />
            <span>
              {phase === 'landing'
                ? 'Leave a little behind. Take a little hope with you.'
                : 'Your words stay private on this device.'}
            </span>
          </span>
          <span className="dock-years">
            2026 <Heart size={11} aria-hidden="true" /> 2027
          </span>
          <span className="device-note">
            {preview !== null
              ? 'Preview pauses when hidden. Real midnight unchanged.'
              : `Ends at midnight (${config.zone.replaceAll('_', ' ')})`}
            {' · '}
            <button type="button" className="text-button inline-about" onClick={() => setModal('about')}>
              About & privacy
            </button>
          </span>
        </footer>
      </section>

      <div className="toast" role="status" aria-live="polite">
        {modal === null ? notice.text : ''}
      </div>
      <div className="sr-only" aria-live="polite">
        {phase === 'riding' && arrived ? `${preview !== null ? 'Simulated preview arrival. ' : ''}Welcome to Station 2027.` : ''}
      </div>

      {modal === 'setup' && (
        <Modal title={phase === 'riding' ? 'Make yourself at home.' : 'Your next chapter awaits.'} onClose={() => setModal(null)}>
          <p className="modal-subtitle">A one-way ticket to a new beginning. Choose your view and seat.</p>
          <label className="field">
            Your name <span>optional · stays on this device</span>
            <input
              name="alias"
              autoComplete="off"
              placeholder="Passenger…"
              value={draftAlias}
              onChange={e => setDraftAlias(trimText(e.target.value, 24))}
            />
          </label>
          <label className="field">
            Your midnight
            <select name="timezone" value={draft.zone} onChange={e => setDraft({ ...draft, zone: e.target.value })}>
              {[...new Set([draft.zone, ...zones])].map(zone => (
                <option key={zone} value={zone}>
                  {zone.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
          </label>
          <p className="control-label modal-label">The view from your window</p>
          <RouteChooser route={draft.route} onChange={route => setDraft({ ...draft, route })} />
          <fieldset className="seat-picker">
            <legend>Your seat color</legend>
            {(['amber', 'sage', 'rose'] as Theme[]).map(theme => (
              <label key={theme}>
                <input
                  type="radio"
                  name="seatTheme"
                  value={theme}
                  checked={draft.seatTheme === theme}
                  onChange={() => setDraft({ ...draft, seatTheme: theme })}
                />
                <span className={`swatch ${theme}`}>{draft.seatTheme === theme && <Check size={14} aria-hidden="true" />}</span>
                {theme[0].toUpperCase() + theme.slice(1)}
              </label>
            ))}
          </fieldset>
          {phase === 'riding' && draft.zone !== config.zone && (
            <p className="privacy-note">Saving changes your midnight to {draft.zone}. Your countdown will be recalculated.</p>
          )}
          <button type="button" className="primary full" onClick={() => board()}>
            <Ticket size={18} aria-hidden="true" />
            <span>
              {phase === 'riding'
                ? 'Save journey settings'
                : now >= targetEpoch(draft.zone)
                  ? 'Replay from my window seat'
                  : 'Take my window seat'}
            </span>
          </button>
          {phase === 'landing' && (
            <button type="button" className="text-button full skip" onClick={() => board(true)}>
              Skip, just let me aboard
            </button>
          )}
        </Modal>
      )}

      {modal === 'wish' && (
        <Modal
          title="A little lighter. A little hopeful."
          notice={notice.scope === 'wish' ? notice.text : ''}
          onClose={() => setModal(null)}
        >
          <p className="modal-subtitle">No perfect words needed. These are just for you.</p>
          <label className="field reflection-field">
            What are you leaving in 2026?
            <textarea
              name="leave"
              autoComplete="off"
              dir="auto"
              rows={3}
              placeholder="Something you’re ready to let go of…"
              value={reflection.leave}
              onChange={e => updateReflection('leave', e.target.value)}
            />
            <span className="character-count">{graphemes(reflection.leave).length}/280</span>
          </label>
          <label className="field reflection-field">
            What are you taking into 2027?
            <textarea
              name="carry"
              autoComplete="off"
              dir="auto"
              rows={3}
              placeholder="A small wish. A little hope…"
              value={reflection.carry}
              onChange={e => updateReflection('carry', e.target.value)}
            />
            <span className="character-count">{graphemes(reflection.carry).length}/280</span>
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={keep}
              onChange={e => {
                const enabled = e.target.checked;
                if (writeStorage('last-train-reflection-v1', enabled ? reflection : null)) setKeep(enabled);
                else setNotice({ text: 'Device storage is unavailable. Your words stay in this session.', scope: 'wish' });
              }}
            />
            Keep on this device
          </label>
          <p className="privacy-note">
            <ShieldCheck size={16} aria-hidden="true" /> Your words stay on this device unless you choose to export them. Saved
            words are visible to anyone using this browser.
          </p>
          <div className="modal-actions">
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setReflection({ leave: '', carry: '' });
                setKeep(false);
                writeStorage('last-train-reflection-v1', null);
                setNotice({ text: 'Your words have been cleared.', scope: 'wish' });
              }}
            >
              Clear my words
            </button>
            <button type="button" className="primary" onClick={closeWishModal}>
              Back to the view
            </button>
          </div>
        </Modal>
      )}

      {modal === 'share' && (
        <Modal
          title="A ticket worth keeping."
          notice={notice.scope === 'share' ? notice.text : ''}
          onClose={() => setModal(null)}
        >
          <p className="modal-subtitle">Save a keepsake pass or invite someone to board their own train.</p>
          <TicketCard
            config={config}
            alias={includeAlias ? alias || 'Passenger' : ''}
            wish={includeWish ? reflection.carry : ''}
            arrived={arrived}
          />
          <p className="secondary-note">Seat numbers are decorative. This is a symbolic journey.</p>
          <div className="share-consent">
            <label className="check-label">
              <input type="checkbox" checked={includeAlias} onChange={e => setIncludeAlias(e.target.checked)} />
              <span>
                Include my name on the image{!alias.trim() && <small className="consent-hint"> (uses “Passenger”)</small>}
              </span>
            </label>
            <label className="check-label">
              <input type="checkbox" checked={includeWish} onChange={e => setIncludeWish(e.target.checked)} />
              <span>
                Include my wish on the image
                {!reflection.carry.trim() && <small className="consent-hint"> (none written yet)</small>}
              </span>
            </label>
          </div>
          {(includeAlias || includeWish) && (
            <p className="privacy-note">The image will include the words shown above. Only share it with people you choose.</p>
          )}
          <div className="format-toggle" role="group" aria-label="Export image size">
            <button
              type="button"
              className={`format-pill ${ticketFormat === 'classic' ? 'active' : ''}`}
              aria-pressed={ticketFormat === 'classic'}
              onClick={() => setTicketFormat('classic')}
            >
              Ticket card (3:2)
            </button>
            <button
              type="button"
              className={`format-pill ${ticketFormat === 'story' ? 'active' : ''}`}
              aria-pressed={ticketFormat === 'story'}
              onClick={() => setTicketFormat('story')}
            >
              Story card (9:16)
            </button>
          </div>
          <div className="share-buttons">
            <button type="button" className="primary" disabled={exporting} onClick={() => void exportTicket()}>
              <Download size={17} aria-hidden="true" />
              <span>{exporting ? 'Saving…' : 'Save ticket PNG'}</span>
            </button>
            <button type="button" className="secondary" onClick={() => void copyLink()}>
              <Link size={17} aria-hidden="true" />
              <span>Copy link</span>
            </button>
          </div>
          <button type="button" className="text-button full skip" onClick={() => void shareNative()}>
            Share this journey
          </button>
          {linkFallback && (
            <label className="field">
              Copy this journey link
              <input readOnly value={linkFallback} onFocus={e => e.target.select()} />
            </label>
          )}
          <p className="privacy-note">
            Links include only scenery, seat color, and timezone. Your name and private words never go into a link.
          </p>
        </Modal>
      )}

      {modal === 'about' && (
        <Modal title="For the in-between." onClose={() => setModal(null)}>
          <div className="about-copy">
            <p>
              The last train of 2026 is a small, peaceful place between the year that was and the one to come. Watch the
              landscape, leave something behind, and carry a wish into 2027.
            </p>
            <p>
              This is a symbolic, solo journey. There are no live passengers, accounts, ads, or trackers. The train arrives at
              midnight on January 1, 2027 in your chosen timezone, using your device’s clock.
            </p>
            <p>A 45-second preview lets you experience arrival any time. It is always labeled as simulated.</p>
            <h2>Your words belong to you.</h2>
            <p>
              Reflections stay in memory unless you choose “Keep on this device.” Clear them at any time in “Write a wish.”
              Ticket images include your name or wish only when you choose it. Sharing a link never shares your words.
            </p>
            <p>The 3D train, landscapes, and synthesized rail sounds were built directly for this experience.</p>
          </div>
          <button type="button" className="primary full" onClick={() => setModal(null)}>
            Back to the journey
          </button>
        </Modal>
      )}

      {modal === 'leave' && (
        <Modal title="Stepping off for now?" onClose={() => setModal(null)}>
          <p className="modal-subtitle">
            Your window seat will be here. Your words stay in this session until you close the page.
          </p>
          <div className="modal-actions">
            <button type="button" className="secondary" onClick={() => setModal(null)}>
              Stay aboard
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                setPhase('landing');
                setCameraMode('exterior');
                realRide();
                setModal(null);
                audio.current?.stop();
                setSound(false);
              }}
            >
              Leave the train
            </button>
          </div>
        </Modal>
      )}

      {modal === 'begin' && (
        <Modal title="Here’s to what comes next." onClose={() => setModal(null)}>
          <div className="about-copy">
            <p>
              {preview !== null
                ? 'That was a little glimpse of your arrival. Your real new year is still waiting at midnight.'
                : 'You’ve reached the end of this little journey. Your next chapter is yours to write.'}
            </p>
            <p>Take a breath. Carry your wish with you. There’s no perfect way to begin.</p>
          </div>
          <button
            type="button"
            className="primary full"
            onClick={() => {
              setIncludeAlias(false);
              setIncludeWish(false);
              setModal('share');
            }}
          >
            <Ticket size={17} aria-hidden="true" />
            <span>Keep a ticket from this journey</span>
          </button>
          <button type="button" className="text-button full skip" onClick={() => setModal(null)}>
            Stay with the view a little longer
          </button>
        </Modal>
      )}
    </div>
  );
}
