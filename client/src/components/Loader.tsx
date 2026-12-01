import { motion } from 'framer-motion';
import { useMemo } from 'react';
import { StarMark } from './Brand';

/** Motes of light drift together and ignite into a star. */
export function StarForming({ size = 120, label }: { size?: number; label?: string }) {
  const motes = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2 + Math.random() * 0.4;
        const d = 38 + Math.random() * 18;
        return { x: Math.cos(a) * d, y: Math.sin(a) * d, delay: Math.random() * 1.2, color: i % 3 ? '#B9D6FF' : '#FFDFA0' };
      }),
    [],
  );
  return (
    <div className="flex flex-col items-center gap-5" role="status" aria-live="polite">
      <div className="relative" style={{ width: size, height: size }}>
        {motes.map((m, i) => (
          <motion.span
            key={i}
            className="absolute left-1/2 top-1/2 h-[3px] w-[3px] rounded-full"
            style={{ background: m.color, boxShadow: `0 0 8px 1px ${m.color}` }}
            initial={{ x: m.x, y: m.y, opacity: 0 }}
            animate={{ x: [m.x, 0], y: [m.y, 0], opacity: [0, 1, 0] }}
            transition={{ duration: 1.8, delay: m.delay, repeat: Infinity, ease: [0.4, 0, 0.2, 1] }}
          />
        ))}
        <motion.div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ width: size * 0.5, height: size * 0.5, background: 'radial-gradient(circle, rgba(255,240,210,0.9) 0%, rgba(255,223,160,0.35) 22%, rgba(255,223,160,0) 70%)' }}
          animate={{ scale: [0.6, 1.05, 0.6], opacity: [0.5, 1, 0.5] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.div
          className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white"
          style={{ boxShadow: '0 0 14px 4px rgba(255,236,200,0.9)' }}
        />
      </div>
      {label && <p className="font-display text-xl italic text-mist">{label}</p>}
    </div>
  );
}

export function SkyLoader({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  return (
    <motion.div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-void"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 1.1, ease: [0.22, 1, 0.36, 1] } }}
    >
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,rgba(107,78,255,0.12),transparent_60%)]" />
      {error ? (
        <div className="relative flex max-w-sm flex-col items-center gap-4 px-6 text-center">
          <StarMark size={40} />
          <h1 className="font-display text-3xl">The sky is clouded over</h1>
          <p className="text-sm leading-relaxed text-mist">{error}</p>
          <button onClick={onRetry} className="mt-2 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-void transition hover:bg-white">
            Try again
          </button>
        </div>
      ) : (
        <div className="relative flex flex-col items-center gap-6">
          <StarForming size={140} />
          <div className="flex flex-col items-center gap-2">
            <span className="text-[12px] font-semibold tracking-[0.5em] text-ink/80">STARFALL</span>
            <span className="font-display text-lg italic text-mist">The sky is forming…</span>
          </div>
        </div>
      )}
    </motion.div>
  );
}
