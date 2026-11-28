import type { EmployeeId } from "@/lib/maxEmployees";

/** Decorative role illustrations for the Digital Employee cards and detail band.
 *  Drawn from workspace tokens only — never invented task results. */
export function MaxEmployeeArtwork({ id }: { id: EmployeeId }) {
  return (
    <svg viewBox="0 0 280 100" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" preserveAspectRatio="xMinYMid meet" aria-hidden="true" className="h-full w-full">
      <path d="M0 88H280" strokeWidth="1" opacity=".12" />
      {id === "ecommerce" && <>
        <rect x="18" y="46" width="26" height="24" rx="2" opacity=".5" /><rect x="46" y="56" width="22" height="14" rx="2" opacity=".35" />
        <path d="M18 56H44M46 62H68" opacity=".3" />
        <path d="M86 34h14l6 30h44l6-22H104" strokeWidth="1.5" opacity=".7" /><circle cx="116" cy="72" r="4" opacity=".6" /><circle cx="146" cy="72" r="4" opacity=".6" />
        {[52, 38, 60, 30].map((h, i) => <rect key={i} x={182 + i * 22} y={78 - h} width="11" height={h} rx="2" fill="currentColor" stroke="none" opacity={.16 + i * .12} />)}
      </>}
      {id === "recruitment" && <>
        {[[16, 0], [92, 1], [168, 0]].map(([x, k], i) => <g key={i} transform={`translate(${x} ${14 + k * 6})`}>
          <rect width="72" height="66" rx="4" opacity=".45" /><circle cx="24" cy="24" r="9" opacity=".6" /><path d="M12 52c2-10 8-14 12-14s10 4 12 14" opacity=".5" />
          <path d="M42 20H62M42 30H58M42 40H62" opacity=".3" />{i === 1 && <path d="M50 50l5 5 9-11" strokeWidth="2" opacity=".9" />}
        </g>)}
        <path d="M244 30v40" strokeDasharray="4 5" opacity=".35" />
      </>}
      {id === "support" && <>
        <path d="M96 44a26 26 0 0 1 52 0" strokeWidth="1.6" opacity=".75" /><rect x="88" y="44" width="12" height="20" rx="4" opacity=".6" /><rect x="144" y="44" width="12" height="20" rx="4" opacity=".6" />
        <path d="M150 64v8a10 10 0 0 1-10 10h-12" opacity=".5" />
        {[[18, 22, 0], [196, 12, 1]].map(([x, y, k], i) => <g key={i} transform={`translate(${x} ${y})`} opacity={.5 - k * .15}>
          <rect width="58" height="34" rx="6" /><path d="M12 13h34M12 21h24" opacity=".45" />
        </g>)}
      </>}
      {id === "sdr" && <>
        <path d="M20 18h120l-40 34v30l-40 12V52z" opacity=".45" />
        {[26, 34, 42, 50].map((y, i) => <path key={i} d={`M${34 + i * 5} ${y}h${72 - i * 16}`} opacity={.5 - i * .08} />)}
        <path d="M160 40h40m-10-10 10 10-10 10" strokeWidth="1.5" opacity=".7" />
        {[[212, 22], [232, 44], [212, 66]].map(([x, y], i) => <g key={i}><circle cx={x} cy={y} r="9" opacity=".5" /><circle cx={x} cy={y} r="2.5" fill="currentColor" stroke="none" opacity=".8" /></g>)}
      </>}
      {id === "finance" && <>
        <rect x="20" y="14" width="62" height="72" rx="4" opacity=".45" /><path d="M32 30h38M32 40h30M32 50h38M32 60h22" opacity=".3" />
        <path d="M32 70h38" strokeWidth="2" opacity=".65" />
        {[0, 1, 2].map((i) => <g key={i} transform={`translate(${104 + i * 30} ${52 - i * 12})`}><ellipse cx="14" cy="8" rx="14" ry="6" opacity=".55" /><path d="M0 8v12c0 3.3 6.3 6 14 6s14-2.7 14-6V8" opacity=".4" /></g>)}
        <path d="M204 74V30m0 0-12 12m12-12 12 12" strokeWidth="1.6" opacity=".7" /><path d="M232 74V46m0 0-9 9m9-9 9 9" opacity=".4" />
      </>}
      {id === "travel" && <>
        <path d="M22 74C62 74 40 30 86 30s30 46 70 34 30-34 62-34" strokeDasharray="5 6" opacity=".5" />
        {[[22, 74], [86, 30], [156, 64], [218, 30]].map(([x, y], i) => <g key={i}><circle cx={x} cy={y} r="8" opacity=".45" /><circle cx={x} cy={y} r="2.5" fill="currentColor" stroke="none" opacity=".8" /></g>)}
        <path d="M118 50l26-9-6 22-8-8z" fill="currentColor" stroke="none" opacity=".55" />
      </>}
      {id === "marketing" && <>
        <path d="M28 40l34-14v48L28 60z" opacity=".5" /><path d="M62 34c10 6 10 26 0 32" opacity=".4" /><path d="M28 60v16h12" opacity=".45" />
        {[0, 1, 2].map((i) => <path key={i} d={`M${78 + i * 12} 30c${8 + i * 4} 12 ${8 + i * 4} 28 0 40`} opacity={.4 - i * .1} />)}
        <path d="M132 70L160 52l20 10 24-26 26-8" strokeWidth="1.6" opacity=".75" /><circle cx="230" cy="28" r="3.5" fill="currentColor" stroke="none" opacity=".9" />
        {[18, 26, 14, 30].map((h, i) => <rect key={i} x={138 + i * 26} y={82 - h} width="10" height={h} rx="2" fill="currentColor" stroke="none" opacity=".14" />)}
      </>}
      {id === "logistics" && <>
        <rect x="20" y="38" width="66" height="34" rx="3" opacity=".5" /><path d="M86 48h26l16 16v8H86z" opacity=".5" />
        <circle cx="48" cy="78" r="7" opacity=".6" /><circle cx="112" cy="78" r="7" opacity=".6" /><path d="M20 56h40M30 66h24" opacity=".3" />
        <path d="M152 60h60m-12-12 12 12-12 12" strokeWidth="1.5" opacity=".65" />
        {[0, 1].map((i) => <rect key={i} x={222 + i * 22} y={40 + i * 14} width="20" height="20" rx="2" opacity={.5 - i * .15} />)}
      </>}
    </svg>
  );
}
