import { motion } from 'framer-motion';
import { useId } from 'react';

/** A living preview of the star a moment will become. */
export function StarPreview({ color, size = 132, intensity = 1 }: { color: string; size?: number; intensity?: number }) {
  const id = useId().replace(/:/g, '');
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg className="spin-slow absolute inset-0" viewBox="0 0 100 100" aria-hidden>
        <circle cx="50" cy="50" r="46" fill="none" stroke={color} strokeOpacity=".18" strokeDasharray="1 5" />
        <circle cx="50" cy="4" r="1.3" fill="#fff" />
      </svg>
      <svg className="absolute inset-0" viewBox="0 0 100 100" aria-hidden>
        <defs>
          <radialGradient id={`halo-${id}`}>
            <stop offset="0" stopColor="#fff" />
            <stop offset=".1" stopColor={color} stopOpacity=".95" />
            <stop offset=".32" stopColor={color} stopOpacity=".32" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`spike-h-${id}`} x1="0" x2="1">
            <stop offset="0" stopColor={color} stopOpacity="0" />
            <stop offset=".5" stopColor="#fff" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`spike-v-${id}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0" />
            <stop offset=".5" stopColor="#fff" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <motion.g
          style={{ transformOrigin: '50px 50px' }}
          animate={{ scale: [1, 1.08 * intensity, 1], opacity: [0.85, 1, 0.85] }}
          transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
        >
          <circle cx="50" cy="50" r="40" fill={`url(#halo-${id})`} />
          <rect x="12" y="49.4" width="76" height="1.2" fill={`url(#spike-h-${id})`} opacity=".8" />
          <rect x="49.4" y="18" width="1.2" height="64" fill={`url(#spike-v-${id})`} opacity=".8" />
          <circle cx="50" cy="50" r="4.2" fill={color} />
          <circle cx="50" cy="50" r="2.4" fill="#fff" />
        </motion.g>
      </svg>
    </div>
  );
}
