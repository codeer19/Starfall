import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { SkyEngine } from '../engine/SkyEngine';

const EngineContext = createContext<SkyEngine | null>(null);

/** Owns the single persistent sky canvas that every view is layered on. */
export function SkyProvider({ children }: { children: ReactNode }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [engine, setEngine] = useState<SkyEngine | null>(null);

  useEffect(() => {
    const e = new SkyEngine(canvasRef.current!);
    setEngine(e);
    // Handy for debugging and automated checks during development.
    if (import.meta.env.DEV) (window as unknown as { __sky: SkyEngine }).__sky = e;
    return () => e.destroy();
  }, []);

  return (
    <EngineContext.Provider value={engine}>
      <canvas
        ref={canvasRef}
        className="fixed inset-0 h-full w-full select-none"
        aria-label="Interactive night sky. Drag to explore, scroll to zoom, and select a star to read its story."
        role="img"
      />
      {engine && children}
    </EngineContext.Provider>
  );
}

export function useEngine(): SkyEngine {
  const e = useContext(EngineContext);
  if (!e) throw new Error('useEngine must be used inside SkyProvider');
  return e;
}
