/** Restore the original orange MAX Bot identity on every MAX surface. */
export function AuraMaxBrand({ size = 40, className = "" }: { size?: number; className?: string }) {
  return (
    <img
      src="/max-orange.svg"
      alt="MAX by Neuron"
      width={size}
      height={size}
      fetchPriority="high"
      decoding="async"
      className={`shrink-0 rounded-xl object-contain ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
