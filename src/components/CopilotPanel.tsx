import { useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
import type { CopilotSynthesisResponse } from '../shared/types';
import { formatUtcTimestamp, safeHref } from '../utils/format';

interface CopilotPanelProps {
  ticker: string;
  synthesis: CopilotSynthesisResponse | null;
  isLoading: boolean;
  error: string | null;
  onSynthesize: (question?: string) => Promise<void>;
}

const STANCE_LABELS: Record<
  CopilotSynthesisResponse['stance'],
  { text: string; className: string }
> = {
  ALIGNED_BUY: {
    text: 'Aligned Long Setup',
    className: 'text-emerald-700 dark:text-emerald-400',
  },
  CAUTIOUS_WATCH: {
    text: 'Cautious / Monitor',
    className: 'text-amber-700 dark:text-amber-400',
  },
  PASS_RISK_BLOCKED: {
    text: 'Pass (Risk Guardrail Blocked)',
    className: 'text-rose-700 dark:text-rose-400',
  },
  DEFENSIVE_AVOID: {
    text: 'Defensive / Avoid',
    className: 'text-rose-700 dark:text-rose-400',
  },
};

export function CopilotPanel({
  ticker,
  synthesis,
  isLoading,
  error,
  onSynthesize,
}: CopilotPanelProps) {
  const [question, setQuestion] = useState('');

  const handleAsk = async (e: FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q) {
      await onSynthesize();
      return;
    }
    await onSynthesize(q);
    setQuestion('');
  };

  return (
    <section
      aria-labelledby="copilot-heading"
      className="rounded-lg border border-amber-200/90 bg-white p-4 sm:p-5 dark:border-blue-900/60 dark:bg-[#111B33]"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="copilot-heading"
            className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100"
          >
            Grounded Financial Copilot Synthesis
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Strictly synthesizes ML probabilities, deterministic risk bounds, and cited 72h RAG catalysts
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onSynthesize()}
          disabled={isLoading}
          className="rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
        >
          {isLoading ? 'Synthesizing...' : `Synthesize ${ticker} Brief`}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-md border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <div className="font-semibold">Synthesis Unavailable</div>
          <p className="mt-1">{error}</p>
        </div>
      )}

      {!synthesis && !isLoading && !error && (
        <div className="mb-4 rounded-md border border-dashed border-slate-200 p-4 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:text-slate-400">
          Click <strong className="font-semibold text-slate-800 dark:text-slate-200">Synthesize {ticker} Brief</strong> or ask a question below. The backend executes the Quantitative ML model, Deterministic Risk Engine, and 72-hour Financial RAG retrieval first, then passes the exact structured packet to Gemini for a cited synthesis.
        </div>
      )}

      {isLoading && (
        <div className="mb-4 space-y-2.5 animate-pulse" aria-busy="true">
          <div className="h-4 w-1/3 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-3 w-full rounded bg-slate-100 dark:bg-slate-800/80" />
          <div className="h-3 w-5/6 rounded bg-slate-100 dark:bg-slate-800/80" />
          <div className="h-3 w-2/3 rounded bg-slate-100 dark:bg-slate-800/80" />
        </div>
      )}

      {synthesis && !isLoading && (
        <div className="mb-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 text-xs dark:border-slate-800">
            <span className={`font-semibold ${STANCE_LABELS[synthesis.stance].className}`}>
              {STANCE_LABELS[synthesis.stance].text}
            </span>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {synthesis.model} · {formatUtcTimestamp(synthesis.generated_at)}
            </span>
          </div>

          {synthesis.answer && (
            <div className="rounded-md bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-800 dark:bg-slate-800/60 dark:text-slate-200">
              <div className="mb-1 font-semibold text-slate-900 dark:text-white">Direct Answer</div>
              <p>{synthesis.answer}</p>
            </div>
          )}

          <div className="space-y-3 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            <div>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">Executive Summary</h3>
              <p className="mt-1">{synthesis.executive_summary}</p>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                  Quantitative Signal &amp; SHAP Drivers
                </h3>
                <p className="mt-1">{synthesis.quant_signal_analysis}</p>
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                  72h Catalyst Alignment
                </h3>
                <p className="mt-1">{synthesis.catalyst_assessment}</p>
              </div>
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                Deterministic Risk Execution Plan
              </h3>
              <p className="mt-1">{synthesis.risk_execution_plan}</p>
            </div>
          </div>

          {synthesis.citations.length > 0 && (
            <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
              <div className="mb-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Grounded RAG Sources Passed to Synthesizer
              </div>
              <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                {synthesis.citations.slice(0, 4).map((c, idx) => (
                  <li key={idx} className="flex flex-wrap items-baseline gap-1.5">
                    <span className="font-medium text-slate-700 dark:text-slate-300">{c.source}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{formatUtcTimestamp(c.published_at)}</span>
                    <span aria-hidden="true">·</span>
                    <a
                      href={safeHref(c.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="truncate text-blue-700 hover:underline dark:text-blue-400"
                    >
                      {c.title}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Grounded follow-up question form */}
      <form onSubmit={handleAsk} className="flex gap-2">
        <label htmlFor="copilot-question-input" className="sr-only">
          Ask grounded copilot question
        </label>
        <input
          id="copilot-question-input"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={`Ask about ${ticker} SHAP drivers, risk bounds, or 72h catalysts...`}
          className="w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
        <button
          type="submit"
          disabled={isLoading}
          aria-label="Send question to copilot"
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Ask</span>
        </button>
      </form>
    </section>
  );
}
