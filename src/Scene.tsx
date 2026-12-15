import { memo, useEffect, useRef, useState } from 'react';
import LegacyScene from './LegacyScene';
import type { WorldState } from './Scene3D';

export default memo(function Scene(props: WorldState) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef(props);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    state.current = props;
  }, [props]);

  useEffect(() => {
    if (fallback) return;
    let disposed = false;
    let contextLost = false;
    let cleanup: (() => void) | undefined;
    const el = canvas.current;
    const lost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      setFallback(true);
    };
    el?.addEventListener('webglcontextlost', lost);
    import('./Scene3D')
      .then(({ createWorld }) => {
        if (disposed || contextLost || !canvas.current) return;
        try {
          cleanup = createWorld(canvas.current, () => state.current);
        } catch {
          setFallback(true);
        }
      })
      .catch(() => {
        if (!disposed) setFallback(true);
      });
    return () => {
      disposed = true;
      cleanup?.();
      el?.removeEventListener('webglcontextlost', lost);
    };
  }, [fallback]);

  if (fallback) {
    return (
      <LegacyScene
        route={props.route}
        seed={props.seed}
        paused={props.paused}
        arrived={props.arrived}
        seatTheme={props.seatTheme}
      />
    );
  }

  return (
    <canvas
      ref={canvas}
      className="landscape world-canvas"
      aria-label="A moving night train crossing a mountain viaduct beneath the stars"
      role="img"
    />
  );
});
