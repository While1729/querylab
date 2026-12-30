import type { ComponentType } from 'react';
import {
  ArrowRight,
  BarChart3,
  Check,
  Cpu,
  Download,
  FolderOpen,
  GraduationCap,
  Loader2,
  Lock,
  Play,
  ShoppingBag,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import { getSampleDatasets } from '../data/samples';
import type { SampleIcon } from '../data/samples';
import { formatNumber } from '../lib/format';
import { cn } from '../lib/ui';
import { GithubMark } from './icons';
import { HeroPreview } from './HeroPreview';

interface LandingProps {
  engineReady: boolean;
  busy: boolean;
  onBrowse: () => void;
  onLoadSample: (sampleId: string) => void;
}

const SAMPLES = getSampleDatasets();

const SAMPLE_TONES: Record<SampleIcon, { Icon: ComponentType<{ className?: string }>; box: string }> = {
  orders: { Icon: ShoppingBag, box: 'border-amber-200 bg-amber-50 text-amber-600' },
  github: { Icon: GithubMark, box: 'border-brand-200 bg-brand-50 text-brand-700' },
  scores: { Icon: GraduationCap, box: 'border-sky-200 bg-sky-50 text-sky-600' },
};

const FEATURES = [
  {
    Icon: Cpu,
    title: 'SQLite compiled to WASM',
    text: 'A real SQL engine runs in a Web Worker — no server round-trips, works offline.',
  },
  {
    Icon: BarChart3,
    title: 'Instant SVG charts',
    text: 'Turn any result into bar, line, scatter, or pie charts with a free choice of axes.',
  },
  {
    Icon: Download,
    title: 'Exports that travel',
    text: 'Download results as CSV, JSON, or a clean Markdown report with SQL and metadata.',
  },
  {
    Icon: Lock,
    title: 'Private by architecture',
    text: 'No backend, no accounts, no analytics, no CDN. Close the tab and your data is gone.',
  },
];

export function Landing({ engineReady, busy, onBrowse, onLoadSample }: LandingProps) {
  const interactionDisabled = !engineReady || busy;

  return (
    <div className="ql-paper-grid min-h-full">
      <div className="mx-auto w-full max-w-[1180px] px-5 pb-16 pt-8 sm:px-8 lg:px-10 lg:pt-12">
        <section className="grid items-center gap-12 xl:grid-cols-[1.04fr_0.96fr] xl:gap-8 min-[1420px]:gap-12">
          <div className="animate-fade-up">
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white/75 px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brand-800 shadow-sm backdrop-blur">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-400 opacity-60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-brand-500" />
              </span>
              Local-first SQL canvas
            </div>

            <h1 className="mt-5 text-[1.95rem] font-semibold leading-[1.07] tracking-[-0.04em] text-ink-950 sm:text-[2.85rem] xl:text-[2.6rem] min-[1420px]:text-[3.05rem]">
              Query sensitive data.
              <span className="relative mt-1 block w-fit text-[0.86em] text-brand-700">
                Without uploading a byte.
                <svg
                  className="absolute -bottom-2 left-0 h-2.5 w-full text-amber-400"
                  viewBox="0 0 320 12"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path d="M3 8.5C70 3.5 170 2 317 6.5" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
                </svg>
              </span>
            </h1>

            <p className="mt-7 max-w-[540px] text-[15px] leading-[1.75] text-ink-600 sm:text-base">
              Drop a CSV, JSON, or SQLite file and explore it with real SQL, instant charts, and share-ready exports —
              entirely inside your browser. <span className="font-medium text-ink-800">No installs. No sign-up. No server.</span>
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onBrowse}
                disabled={interactionDisabled}
                data-testid="hero-import-btn"
                className="group inline-flex h-12 items-center gap-2.5 rounded-xl bg-brand-900 px-5 text-sm font-semibold text-white shadow-glow transition hover:bg-brand-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-55"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderOpen className="h-4 w-4" />}
                Import a file
                <ArrowRight className="h-4 w-4 opacity-60 transition group-hover:translate-x-0.5" />
              </button>
              <button
                type="button"
                onClick={() => onLoadSample('ecommerce')}
                disabled={interactionDisabled}
                data-testid="hero-sample-btn"
                className="inline-flex h-12 items-center gap-2 rounded-xl border border-ink-200 bg-white/85 px-5 text-sm font-semibold text-ink-800 shadow-sm transition hover:border-brand-300 hover:bg-white disabled:cursor-not-allowed disabled:opacity-55"
              >
                <Sparkles className="h-4 w-4 text-amber-500" />
                Explore a sample
              </button>
            </div>

            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[12px] text-ink-500">
              {['No account needed', 'Works offline', 'Open source · MIT'].map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-brand-600" strokeWidth={2.5} />
                  {item}
                </span>
              ))}
            </div>
          </div>

          <div className="animate-fade-up [animation-delay:120ms]">
            <HeroPreview />
          </div>
        </section>

        <section id="samples" className="mt-14 lg:mt-20" aria-label="Sample datasets">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brand-600">
                No files handy?
              </p>
              <h2 className="mt-1.5 text-[1.65rem] font-semibold tracking-[-0.03em] text-ink-950">
                Start with a sample dataset
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-500">
                Three synthetic datasets with ready-made SQL presets. Click once — QueryLab loads the tables, runs the
                starter query, and hands you the canvas.
              </p>
            </div>
            <span className="hidden rounded-full border border-line bg-white/70 px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-ink-500 sm:inline-flex">
              3 curated datasets
            </span>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {SAMPLES.map((sample) => {
              const tone = SAMPLE_TONES[sample.icon];
              return (
                <article
                  key={sample.id}
                  data-testid={`sample-card-${sample.id}`}
                  className="group flex flex-col rounded-2xl border border-line bg-white p-5 shadow-card transition duration-300 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lift"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className={cn('flex h-11 w-11 items-center justify-center rounded-xl border', tone.box)}>
                      <tone.Icon className="h-5 w-5" />
                    </span>
                    <span className="rounded-full bg-paper px-2.5 py-1 font-mono text-[10px] text-ink-500">
                      {sample.tables.length} tables
                    </span>
                  </div>
                  <h3 className="mt-4 text-[17px] font-semibold tracking-[-0.015em] text-ink-950">{sample.title}</h3>
                  <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-brand-600">
                    {sample.tagline}
                  </p>
                  <p className="mt-2.5 flex-1 text-[13px] leading-relaxed text-ink-500">{sample.description}</p>
                  <div className="mt-4 rounded-xl border border-line/80 bg-paper/70 px-3 py-2.5">
                    <div className="font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-ink-400">
                      Starter query
                    </div>
                    <div className="mt-1 text-[12.5px] font-medium text-ink-800">{sample.queries[0].title}</div>
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <span className="font-mono text-[11px] text-ink-400">{formatNumber(sample.totalRows)} rows</span>
                    <button
                      type="button"
                      onClick={() => onLoadSample(sample.id)}
                      disabled={interactionDisabled}
                      data-testid={`load-sample-${sample.id}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-ink-950 px-3.5 text-xs font-semibold text-white transition hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3 w-3 fill-current" />}
                      Load dataset
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <button
          type="button"
          onClick={onBrowse}
          disabled={interactionDisabled}
          data-testid="landing-dropzone"
          className="group mt-6 flex w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-ink-200 bg-white/45 px-6 py-7 text-center transition hover:border-brand-400 hover:bg-brand-50/60 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-row sm:gap-4 sm:text-left"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-line bg-white text-brand-700 shadow-sm transition group-hover:border-brand-200">
            <UploadCloud className="h-5 w-5" />
          </span>
          <span>
            <span className="block text-sm font-semibold text-ink-800">
              Drop CSV, TSV, JSON, or SQLite anywhere — or click to browse
            </span>
            <span className="mt-1 block text-xs text-ink-500">
              Up to 100 MB per file · decoded locally in a Web Worker · disappears when you close the tab
            </span>
          </span>
        </button>

        <div className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 xl:grid-cols-4">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="bg-white/85 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                  <feature.Icon className="h-4 w-4" />
                </span>
                <h3 className="text-[13px] font-semibold text-ink-900">{feature.title}</h3>
              </div>
              <p className="mt-2 text-[12px] leading-relaxed text-ink-500">{feature.text}</p>
            </div>
          ))}
        </div>

        <p className="mt-8 text-center text-[11.5px] leading-relaxed text-ink-400">
          QueryLab is free and open source under the MIT license. Your files are never uploaded, tracked, or cached on a
          server.
        </p>
      </div>
    </div>
  );
}