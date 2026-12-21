import maxAsset from "@/assets/max-neuron.png.asset.json";

/** The owner's original artwork, kept whole rather than redrawn or cropped. */
export function AuraMaxBrand({ size = 40, className = "" }: { size?: number; className?: string }) {
  return <img src={maxAsset.url} alt="MAX by Neuron" width={size} height={size}
    fetchPriority="high" decoding="async" className={`shrink-0 rounded-xl object-contain ${className}`}
    style={{ width: size, height: size }} />;
}