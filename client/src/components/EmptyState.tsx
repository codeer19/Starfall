import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

/** A quiet, unfinished constellation waiting for its stars. */
function DormantConstellation() {
  const pts = [
    [24, 70], [62, 40], [104, 56], [138, 26], [150, 78],
  ];
  return (
    <svg width="176" height="104" viewBox="0 0 176 104" aria-hidden className="overflow-visible">
      <defs>
        <radialGradient id="es-g">
          <stop offset="0" stopColor="#fff" />
          <stop offset=".35" stopColor="#B9D6FF" stopOpacity=".6" />
          <stop offset="1" stopColor="#B9D6FF" stopOpacity="0" />
        </radialGradient>
      </defs>
      {pts.slice(1).map((p, i) => (
        <motion.line
          key={i}
          x1={pts[i][0]}
          y1={pts[i][1]}
          x2={p[0]}
          y2={p[1]}
          stroke="#B9D6FF"
          strokeOpacity=".35"
          strokeDasharray="2 5"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.2, delay: 0.2 + i * 0.25 }}
        />
      ))}
      {pts.map(([x, y], i) => (
        <motion.g key={i} initial={{ opacity: 0 }} animate={{ opacity: [0.35, 1, 0.35] }} transition={{ duration: 3.2, delay: i * 0.4, repeat: Infinity }}>
          <circle cx={x} cy={y} r={i === 2 ? 14 : 9} fill="url(#es-g)" />
          <circle cx={x} cy={y} r={i === 2 ? 2 : 1.3} fill="#fff" />
        </motion.g>
      ))}
      <circle cx="170" cy="40" r="3.5" fill="none" stroke="#FFDFA0" strokeOpacity=".6" strokeDasharray="1.5 2.5" />
    </svg>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <DormantConstellation />
      <h3 className="mt-6 font-display text-[26px] leading-tight text-ink">{title}</h3>
      <p className="mt-2 max-w-[300px] text-[13.5px] leading-relaxed text-mist">{body}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
