import { GoogleGenAI, Type } from '@google/genai';
import type {
  CopilotSynthesisResponse,
  LiveQuote,
  MLSignalOutput,
  PortfolioSnapshot,
  RAGRetrievalResult,
  RiskEvaluationOutput,
  TradingTipsSummary,
} from '../../shared/types.ts';

const COPILOT_MODEL = 'gemini-4-hydrogen';

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in Settings > Secrets to run grounded LLM synthesis.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const SYSTEM_INSTRUCTION = `You are QuantDesk Copilot, a strictly grounded institutional Financial Synthesizer.

NON-NEGOTIABLE ARCHITECTURAL RULES:
1. NEVER predict stock prices, invent probabilities, or calculate position sizes, stop-losses, take-profits, slippage, or P&L yourself.
2. ALL numeric forecasts, calibrated probabilities, SHAP attributions, and validation metrics come strictly from the provided Quantitative ML Engine JSON.
3. ALL capital limits, share sizing, stop-loss/take-profit prices, exposure checks, and approval/rejection verdicts come strictly from the provided Deterministic Risk Engine JSON. Never override a risk_approved=false rejection.
4. When referencing any news or catalyst from the Recency-Aware RAG documents, you MUST cite the exact source name and ISO-8601 UTC timestamp in brackets, e.g. [Yahoo Finance RSS, 2026-11-29 08:15 UTC].
5. Keep prose concise, analytical, institutional, and free of hype. Clarify this is a paper-trading decision-support brief, not financial advice.`;

export interface CopilotSynthesisInput {
  quote: LiveQuote;
  mlSignal: MLSignalOutput;
  riskEvaluation: RiskEvaluationOutput;
  ragContext: RAGRetrievalResult;
  tradingTips: TradingTipsSummary;
  portfolio: PortfolioSnapshot;
  userQuestion?: string;
}

export async function synthesizeCopilotBrief(
  input: CopilotSynthesisInput
): Promise<CopilotSynthesisResponse> {
  const ai = createGeminiClient();

  const groundedPacket = {
    ticker: input.quote.ticker,
    live_quote: {
      price: input.quote.price,
      change_pct: input.quote.changePct,
      currency: input.quote.currency,
      provider: input.quote.provider,
      timestamp_utc: input.quote.timestamp,
    },
    portfolio_state: {
      cash_balance: input.portfolio.account.cash_balance,
      total_equity: input.portfolio.total_equity,
      open_exposure_pct: input.portfolio.open_exposure_pct,
      max_open_exposure_pct: input.portfolio.account.max_open_exposure_pct,
      max_risk_per_trade_pct: input.portfolio.account.max_risk_per_trade_pct,
      open_positions_count: input.portfolio.positions.length,
      existing_position:
        input.portfolio.positions.find((p) => p.ticker === input.quote.ticker) ?? null,
    },
    quantitative_ml_signal: {
      up_probability: input.mlSignal.up_probability,
      signal_bias: input.mlSignal.signal_bias,
      volatility_regime: input.mlSignal.volatility_regime,
      atr_14: input.mlSignal.atr_14,
      atr_pct: input.mlSignal.atr_pct,
      top_shap_drivers: input.mlSignal.top_shap_drivers.map((d) => ({
        feature: d.feature,
        value: d.featureValue,
        impact: d.impactFormatted,
      })),
      walk_forward_validation: {
        brier_score: input.mlSignal.validation_metrics.brierScore,
        roc_auc: input.mlSignal.validation_metrics.rocAuc,
        precision_at_60: input.mlSignal.validation_metrics.precisionAt60,
        purge_gap_bars: input.mlSignal.validation_metrics.purgeGapBars,
      },
    },
    deterministic_risk_engine: {
      risk_approved: input.riskEvaluation.risk_approved,
      recommended_shares: input.riskEvaluation.recommended_shares,
      estimated_fill_price: input.riskEvaluation.estimated_fill_price,
      stop_loss: input.riskEvaluation.stop_loss,
      take_profit: input.riskEvaluation.take_profit,
      risk_reward_ratio: input.riskEvaluation.risk_reward_ratio,
      trade_risk_dollars: input.riskEvaluation.trade_risk_dollars,
      trade_risk_pct: input.riskEvaluation.trade_risk_pct,
      post_trade_exposure_pct: input.riskEvaluation.post_trade_exposure_pct,
      estimated_slippage_cost: input.riskEvaluation.estimated_slippage_cost,
      estimated_fees: input.riskEvaluation.estimated_fees,
      rejection_reasons: input.riskEvaluation.rejection_reasons,
      warnings: input.riskEvaluation.warnings,
    },
    deterministic_tips_verdict: {
      verdict: input.tradingTips.verdict_label,
      summary: input.tradingTips.summary,
    },
    recency_aware_rag_documents: {
      sentiment_summary: input.ragContext.sentiment_summary,
      documents: input.ragContext.documents.map((doc) => ({
        title: doc.title,
        source: doc.source,
        scope: doc.scope,
        category: doc.category,
        impact_sentiment: doc.impact_sentiment,
        impact_level: doc.impact_level,
        published_at_utc: doc.published_at,
        age_hours: doc.age_hours,
        content: doc.content,
        url: doc.url,
      })),
    },
  };

  const promptText = input.userQuestion?.trim()
    ? `GROUNDED STRUCTURED PACKET (JSON):\n${JSON.stringify(groundedPacket, null, 2)}\n\nUSER QUESTION: ${input.userQuestion.trim()}\n\nSynthesize the structured brief AND directly answer the user's question in the "answer" field using ONLY the numbers and timestamped RAG citations provided above.`
    : `GROUNDED STRUCTURED PACKET (JSON):\n${JSON.stringify(groundedPacket, null, 2)}\n\nProduce a concise, institutional paper-trading synthesis brief grounded strictly in the JSON above. Cite RAG sources with exact UTC timestamps.`;

  const response = await ai.models.generateContent({
    model: COPILOT_MODEL,
    contents: promptText,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          stance: {
            type: Type.STRING,
            description:
              'One of ALIGNED_BUY, CAUTIOUS_WATCH, PASS_RISK_BLOCKED, DEFENSIVE_AVOID. Must be PASS_RISK_BLOCKED if deterministic risk_approved is false.',
          },
          executive_summary: {
            type: Type.STRING,
            description: '2-3 crisp sentences summarizing the ML probability, risk approval, and 72h news sentiment alignment.',
          },
          quant_signal_analysis: {
            type: Type.STRING,
            description: '2-3 sentences explaining the calibrated up_probability, top SHAP feature drivers, and walk-forward metrics.',
          },
          catalyst_assessment: {
            type: Type.STRING,
            description: '2-3 sentences synthesizing the 72-hour RAG news chunks with explicit [Source, YYYY-MM-DD HH:MM UTC] citations.',
          },
          risk_execution_plan: {
            type: Type.STRING,
            description: '2-3 sentences restating exact deterministic shares, stop_loss, take_profit, slippage, fees, and exposure limits.',
          },
          answer: {
            type: Type.STRING,
            description: 'Direct grounded answer to the user question if one was asked, else empty string.',
          },
        },
        required: [
          'stance',
          'executive_summary',
          'quant_signal_analysis',
          'catalyst_assessment',
          'risk_execution_plan',
        ],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as {
    stance?: string;
    executive_summary?: string;
    quant_signal_analysis?: string;
    catalyst_assessment?: string;
    risk_execution_plan?: string;
    answer?: string;
  };

  let stance: CopilotSynthesisResponse['stance'] = 'CAUTIOUS_WATCH';
  if (!input.riskEvaluation.risk_approved) {
    stance = 'PASS_RISK_BLOCKED';
  } else if (
    parsed.stance === 'ALIGNED_BUY' ||
    parsed.stance === 'CAUTIOUS_WATCH' ||
    parsed.stance === 'PASS_RISK_BLOCKED' ||
    parsed.stance === 'DEFENSIVE_AVOID'
  ) {
    stance = parsed.stance;
  }

  return {
    ticker: input.quote.ticker,
    model: COPILOT_MODEL,
    generated_at: new Date().toISOString(),
    executive_summary:
      parsed.executive_summary || 'Synthesis completed from structured ML, Risk, and RAG state.',
    quant_signal_analysis: parsed.quant_signal_analysis || '',
    catalyst_assessment: parsed.catalyst_assessment || '',
    risk_execution_plan: parsed.risk_execution_plan || '',
    stance,
    answer: parsed.answer?.trim() || undefined,
    citations: input.ragContext.documents.map((doc) => ({
      source: doc.source,
      published_at: doc.published_at,
      title: doc.title,
      url: doc.url,
    })),
  };
}
