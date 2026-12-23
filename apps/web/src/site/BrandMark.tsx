import logoMark from '../assets/logo-mark.png';

export { logoMark };

/**
 * Approved Son Yorum! mark on its own dark tile, so the colors read the same on every theme.
 * Decorative: the surrounding text carries the brand name.
 */
export function BrandMark({ size, className = '' }: { size: number; className?: string }) {
  return (
    <img
      src={logoMark}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      decoding="async"
      draggable={false}
      className={`block shrink-0 rounded-[22%] ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
