import { EyeOffIcon } from './icons';

/** A small sigil for a stargazer: their initial inside a ring of their star colour. */
export function Avatar({ name, anonymous, color, size = 32 }: { name: string; anonymous: boolean; color: string; size?: number }) {
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center rounded-full text-[12px] font-semibold"
      style={{
        width: size,
        height: size,
        background: `radial-gradient(circle at 30% 25%, ${color}38, rgba(17,21,46,0.9) 70%)`,
        boxShadow: `inset 0 0 0 1px ${color}40`,
        color,
      }}
      aria-hidden
    >
      {anonymous ? <EyeOffIcon size={size * 0.48} /> : name.slice(0, 1).toUpperCase()}
    </span>
  );
}
