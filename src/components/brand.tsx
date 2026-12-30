/** Original mark: an eye-like aperture framed by crop marks. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" fill="none">
      <path d="M8 1v5M1 8h5M24 1v5M31 8h-5M8 31v-5M1 24h5M24 31v-5M31 24h-5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 16c3-5 13-5 16 0-3 5-13 5-16 0Z" fill="var(--accent)" />
      <circle cx="16" cy="16" r="2.4" fill="var(--surface)" />
    </svg>
  );
}
