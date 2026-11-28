/** A decorative conversation waveform, not a recording-level indicator. */
export function MeetingSignal({ active = false }: { active?: boolean }) {
  return <div className={`meeting-signal ${active ? "is-active" : ""}`} aria-hidden="true">
    <span className="meeting-signal-line" />
    {Array.from({ length: 29 }, (_, i) => <span key={i} className={`meeting-signal-bar signal-height-${(i * 7 + 3) % 5} signal-delay-${i % 5}`} />)}
    <span className="meeting-signal-line" />
  </div>;
}