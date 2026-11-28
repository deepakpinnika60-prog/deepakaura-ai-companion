/** Decorative task illustrations use workspace tokens, never invented task results. */
export function MaxIdeaArtwork({ title, index }: { title: string; index: number }) {
  const variant = /Engineer/.test(title) ? "code" : /Trip|day/.test(title) ? "route" : /brief|Inbox|Drive|report|Brain|Review/.test(title) ? "pages" : /Swarm/.test(title) ? "network" : "chart";
  return (
    <svg viewBox="0 0 280 100" fill="none" aria-hidden="true" className={`max-idea-art ${index % 3 === 0 ? "text-aura" : index % 3 === 1 ? "text-max-mint" : "text-max-blue"}`}>
      <path d="M20 82H260M40 18V82M90 18V82M140 18V82M190 18V82M240 18V82" stroke="currentColor" opacity=".08" />
      {variant === "chart" && <>
        {[26, 39, 31, 53, 65, 56, 72].map((height, i) => <rect key={i} x={43+i*28} y={82-height} width="13" height={height} rx="2" fill="currentColor" opacity={i === 6 ? .85 : .13 + i*.05} />)}
        <path d="M40 66L72 54L100 60L128 38L156 27L184 35L224 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="224" cy="13" r="3" fill="currentColor" />
      </>}
      {variant === "pages" && <>
        <g transform="translate(85 6) rotate(-9 45 40)" opacity=".4"><rect width="88" height="80" rx="4" fill="var(--card)" stroke="currentColor" /><path d="M15 20H61M15 30H73M15 40H61M15 50H69" stroke="currentColor" opacity=".4" /></g>
        <g transform="translate(121 13) rotate(6 45 40)"><rect width="88" height="80" rx="4" fill="var(--card)" stroke="currentColor" opacity=".9" /><path d="M14 18H42" stroke="currentColor" strokeWidth="3" /><path d="M14 30H72M14 37H63M14 44H72" stroke="currentColor" opacity=".3" /><rect x="14" y="56" width="13" height="20" rx="1" fill="currentColor" opacity=".3" /><rect x="34" y="62" width="13" height="14" rx="1" fill="currentColor" opacity=".5" /><rect x="54" y="51" width="13" height="25" rx="1" fill="currentColor" opacity=".8" /></g>
      </>}
      {variant === "code" && <>
        <rect x="57" y="12" width="168" height="77" rx="4" fill="var(--card)" stroke="currentColor" opacity=".6" /><path d="M57 27H225" stroke="currentColor" opacity=".2" />
        {[67,75,83].map(x => <circle key={x} cx={x} cy="20" r="2" fill="currentColor" opacity=".5" />)}
        <path d="M76 41H110M86 51H153M86 61H131M76 71H103" stroke="currentColor" strokeWidth="3" opacity=".65" /><path d="M166 55L173 62L190 44" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </>}
      {variant === "route" && <>
        <path d="M54 71C95 71 67 27 115 27S145 74 184 59S206 22 234 22" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 4" />
        {[[54,71],[115,27],[184,59],[234,22]].map(([x,y], i) => <g key={i}><circle cx={x} cy={y} r="10" fill="var(--card)" stroke="currentColor" opacity=".7" /><circle cx={x} cy={y} r="3" fill="currentColor" /></g>)}
      </>}
      {variant === "network" && <>
        <path d="M140 50L63 23M140 50L60 77M140 50L218 20M140 50L220 78" stroke="currentColor" strokeWidth="1.5" opacity=".5" />
        {[[63,23],[60,77],[218,20],[220,78]].map(([x,y], i) => <rect key={i} x={(x ?? 0)-12} y={(y ?? 0)-9} width="24" height="18" rx="3" fill="var(--card)" stroke="currentColor" />)}
        <rect x="118" y="28" width="44" height="44" rx="6" fill="var(--card)" stroke="currentColor" /><path d="M132 50H148M140 42V58" stroke="currentColor" strokeWidth="2" />
      </>}
    </svg>
  );
}