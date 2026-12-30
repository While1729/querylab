import { ShieldCheck, Table2 } from 'lucide-react';

/** Decorative "workbench in action" card for the landing hero. */
export function HeroPreview() {
  return (
    <div className="relative mx-auto w-full max-w-[540px] px-1 sm:px-6 lg:px-0" aria-hidden="true">
      <div className="absolute -inset-6 rounded-[42px] bg-[radial-gradient(60%_60%_at_50%_45%,rgba(62,164,127,0.3),rgba(246,180,84,0.16)_55%,transparent_78%)] blur-2xl" />

      <div className="absolute -bottom-5 -left-3 z-20 hidden animate-float items-center gap-2.5 rounded-2xl border border-white/70 bg-white/95 px-3 py-2.5 shadow-lift backdrop-blur sm:flex">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-600">
          <Table2 className="h-4 w-4" />
        </span>
        <span>
          <span className="block font-mono text-[11px] font-semibold text-ink-900">orders.csv</span>
          <span className="block text-[10px] text-ink-400">240 rows · parsed locally</span>
        </span>
      </div>

      <div className="absolute -right-3 -top-4 z-20 hidden animate-float-slow items-center gap-2 rounded-2xl border border-white/70 bg-white/95 px-3.5 py-2.5 shadow-lift backdrop-blur sm:flex">
        <ShieldCheck className="h-4 w-4 text-brand-600" />
        <span>
          <span className="block text-[11px] font-semibold text-ink-900">0 bytes uploaded</span>
          <span className="block text-[10px] text-ink-400">everything stays in this tab</span>
        </span>
      </div>

      <div className="relative rotate-[0.7deg] rounded-[30px] border border-white/10 bg-brand-950 p-4 shadow-lift sm:p-5">
        <div className="ql-grid-dark pointer-events-none absolute inset-0 rounded-[30px] opacity-70" />
        <div className="relative">
          <div className="flex items-center justify-between gap-3 px-1">
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-red-400/80" />
              <span className="h-2 w-2 rounded-full bg-amber-400/80" />
              <span className="h-2 w-2 rounded-full bg-brand-300/80" />
            </div>
            <span className="hidden truncate font-mono text-[9.5px] uppercase tracking-[0.18em] text-brand-100/40 sm:inline">
              querylab / local session
            </span>
            <span className="flex shrink-0 items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-brand-200/70">
              <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-brand-300" />
              offline-ready
            </span>
          </div>

          <div className="mt-3 rounded-2xl border border-white/10 bg-[#0a1813]/85 p-3.5 font-mono text-[11px] leading-[1.75] text-brand-50/90 sm:text-[11.5px]">
            <div className="mb-2 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.16em] text-brand-200/45">
              <span>SQL · SQLite WebAssembly</span>
              <span className="text-brand-200/75">12.4 ms</span>
            </div>
            <pre className="overflow-hidden whitespace-pre-wrap font-mono">
              <span className="font-semibold text-[#8fe9c3]">SELECT</span> region,{' '}
              <span className="text-[#f5b49f]">ROUND</span>(<span className="font-semibold text-[#8fe9c3]">SUM</span>(revenue), 2){' '}
              <span className="font-semibold text-[#8fe9c3]">AS</span> revenue{'\n'}
              <span className="font-semibold text-[#8fe9c3]">FROM</span> orders{' '}
              <span className="font-semibold text-[#8fe9c3]">WHERE</span> status ={' '}
              <span className="text-[#ffd08a]">&apos;completed&apos;</span>
              {'\n'}
              <span className="font-semibold text-[#8fe9c3]">GROUP BY</span> region{' '}
              <span className="font-semibold text-[#8fe9c3]">ORDER BY</span> revenue{' '}
              <span className="font-semibold text-[#8fe9c3]">DESC</span>;
            </pre>
          </div>

          <div className="mt-3 rounded-2xl bg-[#f7f8f3] p-4 text-ink-900 shadow-inner">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink-400">
                  Revenue by region
                </p>
                <p className="mt-1 text-[18px] font-semibold tracking-[-0.02em] text-ink-950">
                  $84,920{' '}
                  <span className="text-[11px] font-semibold tracking-normal text-brand-600">+18.4%</span>
                </p>
              </div>
              <span className="rounded-md border border-line bg-white px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-ink-500">
                bar · 4 rows
              </span>
            </div>

            <svg viewBox="0 0 420 152" className="mt-2 w-full" aria-hidden="true">
              {[28, 60, 92, 124].map((y) => (
                <line key={y} x1="26" x2="406" y1={y} y2={y} stroke="#e3e8e1" strokeWidth="1" strokeDasharray={y === 124 ? undefined : '3 5'} />
              ))}
              {[
                { x: 48, h: 88, fill: '#1d6048', value: '$32.4k', label: 'N. America' },
                { x: 144, h: 72, fill: '#277e5f', value: '$26.1k', label: 'Europe' },
                { x: 240, h: 58, fill: '#3ea47f', value: '$19.8k', label: 'Asia Pac.' },
                { x: 336, h: 32, fill: '#e9a33f', value: '$6.6k', label: 'LatAm' },
              ].map((bar) => (
                <g key={bar.label}>
                  <rect x={bar.x} y={124 - bar.h} width="44" height={bar.h} rx="7" fill={bar.fill} />
                  <text x={bar.x + 22} y={124 - bar.h - 7} textAnchor="middle" fontSize="10" fontWeight="600" fill="#4e6259">
                    {bar.value}
                  </text>
                  <text x={bar.x + 22} y="143" textAnchor="middle" fontSize="10" fill="#7e9087">
                    {bar.label}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}