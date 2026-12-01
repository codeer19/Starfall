import { AnimatePresence, motion } from 'framer-motion';
import { dismissToast, useToasts } from '../data/toasts';
import { CloseIcon } from './icons';

const TONE_COLOR = { star: '#FFDFA0', echo: '#B9D6FF', error: '#FF91C8', info: '#B6A6FF' } as const;

export function Toasts() {
  const toasts = useToasts();
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[72px] z-[60] flex flex-col items-center gap-2 px-4 md:top-24" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const color = t.color ?? TONE_COLOR[t.tone];
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: -14, scale: 0.96, filter: 'blur(6px)' }}
              animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: -10, scale: 0.97, filter: 'blur(4px)', transition: { duration: 0.25 } }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className="glass pointer-events-auto flex max-w-[min(440px,100%)] items-center gap-3 rounded-full py-2 pl-3 pr-2"
              role={t.tone === 'error' ? 'alert' : 'status'}
            >
              <span className="relative flex h-6 w-6 shrink-0 items-center justify-center">
                <span className="absolute inset-0 rounded-full opacity-40 blur-[6px]" style={{ background: color }} />
                <span className="h-1.5 w-1.5 rounded-full bg-white" style={{ boxShadow: `0 0 10px 3px ${color}` }} />
              </span>
              <div className="min-w-0 flex-1 py-0.5">
                <p className="truncate text-[13px] font-semibold text-ink">{t.title}</p>
                {t.body && <p className="truncate text-[12px] text-mist">{t.body}</p>}
              </div>
              {t.action && (
                <button
                  onClick={() => {
                    t.action!.run();
                    dismissToast(t.id);
                  }}
                  className="shrink-0 rounded-full bg-white/10 px-3 py-1.5 text-[12px] font-semibold text-ink transition hover:bg-white/20"
                >
                  {t.action.label}
                </button>
              )}
              <button onClick={() => dismissToast(t.id)} className="shrink-0 rounded-full p-1.5 text-mist transition hover:text-ink" aria-label="Dismiss">
                <CloseIcon size={14} />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
