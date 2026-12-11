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
  ALIGNED_BUY: { text: 'Aligned Long Setup', className: 'text-emerald-400' },
  CAUTIOUS_WATCH: { text: 'Cautious / Monitor', className: 'text-[#E5C27D]' },
  PASS_RISK_BLOCKED: { text: 'Pass (Risk Guardrail Blocked)', className: 'text-rose-400' },
  DEFENSIVE_AVOID: { text: 'Defensive / Avoid', className: 'text-rose-400' },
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
      className="rounded-[2px] border border-white/10 bg-[#121212] p-4 sm:p-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="copilot-heading"
            className="font-display text-sm font-semibold text-white"
          >
            AI Trade Brief &amp; Q&amp;A
          </h2>
          <p className="mt-0.5 text-xs text-neutral-500">
            Plain-English summary grounded in the price forecast, stop-loss, and latest news
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onSynthesize()}
          disabled={isLoading}
          className="cred-btn-primary rounded-[2px] px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.1em] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          {isLoading ? 'Generating...' : `Summarize ${ticker}`}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-[2px] border border-rose-500/40 bg-rose-950/35 p-3 text-xs text-rose-200"
        >
          <div className="font-semibold text-rose-300">Summary Unavailable</div>
          <p className="mt-1">{error}</p>
        </div>
      )}

      {!synthesis && !isLoading && !error && (
        <div className="mb-4 rounded-[2px] border border-dashed border-white/15 bg-[#0A0A0A] p-4 text-xs leading-relaxed text-neutral-400">
          Click <strong className="font-semibold text-white">Summarize {ticker}</strong> or ask a question below (for example: &ldquo;Why is the target price at this level?&rdquo; or &ldquo;Is the recent news good or bad?&rdquo;).
        </div>
      )}

      {isLoading && (
        <div className="mb-4 space-y-2.5 animate-pulse" aria-busy="true">
          <div className="h-4 w-1/3 bg-white/10" />
          <div className="h-3 w-full bg-white/5" />
          <div className="h-3 w-5/6 bg-white/5" />
          <div className="h-3 w-2/3 bg-white/5" />
        </div>
      )}

      {synthesis && !isLoading && (
        <div className="mb-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3 text-xs">
            <span className={`font-semibold ${STANCE_LABELS[synthesis.stance].className}`}>
              {STANCE_LABELS[synthesis.stance].text}
            </span>
            <span className="font-mono text-[11px] text-neutral-500">
              {synthesis.model} · {formatUtcTimestamp(synthesis.generated_at)}
            </span>
          </div>

          {synthesis.answer && (
            <div className="rounded-[2px] border border-white/10 bg-[#0A0A0A] p-3.5 text-xs leading-relaxed text-neutral-200">
              <div className="mb-1 font-semibold text-[#E5C27D]">Direct Answer</div>
              <p>{synthesis.answer}</p>
            </div>
          )}

          <div className="space-y-3 text-xs leading-relaxed text-neutral-300">
            <div>
              <h3 className="font-semibold text-white">Executive Summary</h3>
              <p className="mt-1">{synthesis.executive_summary}</p>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <h3 className="font-semibold text-white">Forecast Drivers</h3>
                <p className="mt-1 text-neutral-400">{synthesis.quant_signal_analysis}</p>
              </div>
              <div>
                <h3 className="font-semibold text-white">Recent News Alignment</h3>
                <p className="mt-1 text-neutral-400">{synthesis.catalyst_assessment}</p>
              </div>
            </div>
            <div>
              <h3 className="font-semibold text-white">Execution &amp; Risk Plan</h3>
              <p className="mt-1 text-neutral-400">{synthesis.risk_execution_plan}</p>
            </div>
          </div>

          {synthesis.citations.length > 0 && (
            <div className="border-t border-white/10 pt-3">
              <div className="mb-1.5 text-[11px] font-medium text-neutral-500">
                Cited News Sources
              </div>
              <ul className="space-y-1 text-[11px] text-neutral-400">
                {synthesis.citations.slice(0, 4).map((c, idx) => (
                  <li key={idx} className="flex flex-wrap items-baseline gap-1.5">
                    <span className="font-medium text-neutral-300">{c.source}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{formatUtcTimestamp(c.published_at)}</span>
                    <span aria-hidden="true">·</span>
                    <a
                      href={safeHref(c.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="truncate text-[#E5C27D] hover:underline"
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

      <form onSubmit={handleAsk} className="flex gap-2">
        <label htmlFor="copilot-question-input" className="sr-only">
          Ask grounded copilot question
        </label>
        <input
          id="copilot-question-input"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={`Ask about ${ticker} estimated price, stop-loss, or recent news...`}
          className="w-full rounded-[2px] border border-white/15 bg-[#0A0A0A] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-[#E5C27D] focus:outline-none"
        />
        <button
          type="submit"
          disabled={isLoading}
          aria-label="Send question to copilot"
          className="inline-flex items-center gap-1.5 rounded-[2px] border border-white/15 bg-[#171717] px-3.5 py-2 text-xs font-semibold text-white hover:border-white/40 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Ask</span>
        </button>
      </form>
    </section>
  );
}
