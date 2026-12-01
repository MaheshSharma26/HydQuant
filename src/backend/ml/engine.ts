import fs from 'node:fs';
import path from 'node:path';
import type {
  MLSignalOutput,
  MLValidationMetrics,
  OHLCVBar,
  ShapDriver,
  SignalBias,
  TechnicalFeatures,
  VolatilityRegime,
  WalkForwardFoldMetric,
} from '../../shared/types.ts';
import {
  computeTechnicalFeatures,
  FEATURE_LABELS,
  FEATURE_NAMES,
  featureRowToVector,
} from '../market/features.ts';

export const TRIPLE_BARRIER_HORIZON = 5;
export const UPPER_ATR_MULT = 1.5;
export const LOWER_ATR_MULT = 1.0;
export const MIN_UPPER_PCT = 0.02;
export const MIN_LOWER_PCT = 0.015;
export const WARMUP_BARS = 50;

export interface TripleBarrierSample {
  barIndex: number;
  date: string;
  features: number[];
  label: 0 | 1;
  upperBarrier: number;
  lowerBarrier: number;
  outcome: 'UPPER_HIT' | 'LOWER_HIT' | 'TIMEOUT';
}

interface TreeNode {
  isLeaf: boolean;
  leafValue: number; // log-odds increment
  featureIndex?: number;
  threshold?: number;
  left?: TreeNode;
  right?: TreeNode;
  expectedValue: number; // weighted average leaf value for TreeSHAP baseline
  sampleCount: number;
}

interface CalibratedGBDTModel {
  ticker: string;
  trainedAt: string;
  baseLogOdds: number;
  learningRate: number;
  trees: TreeNode[];
  plattA: number;
  plattB: number;
  validationMetrics: MLValidationMetrics;
}

const MODELS_DIR = path.resolve('./data/models');
const modelCache = new Map<string, { model: CalibratedGBDTModel; lastBarTime: number }>();

/**
 * Triple-Barrier Method Labeling:
 * For bar t, set upper barrier = close + max(1.5 * ATR_14, 2% * close)
 * and lower barrier = close - max(1.0 * ATR_14, 1.5% * close).
 * Over the next 5 bars (t+1..t+5), label = 1 if upper barrier is hit before
 * lower barrier; otherwise 0 (lower hit or 5-bar timeout).
 */
export function generateTripleBarrierDataset(
  bars: OHLCVBar[],
  features: TechnicalFeatures[],
  horizon: number = TRIPLE_BARRIER_HORIZON
): TripleBarrierSample[] {
  const samples: TripleBarrierSample[] = [];
  const maxStart = bars.length - horizon - 1;

  for (let i = WARMUP_BARS; i <= maxStart; i++) {
    const entryClose = bars[i].close;
    const atr = Math.max(features[i].atr_14, entryClose * 0.005);
    const upperBarrier = entryClose + Math.max(UPPER_ATR_MULT * atr, MIN_UPPER_PCT * entryClose);
    const lowerBarrier = entryClose - Math.max(LOWER_ATR_MULT * atr, MIN_LOWER_PCT * entryClose);

    let outcome: 'UPPER_HIT' | 'LOWER_HIT' | 'TIMEOUT' = 'TIMEOUT';
    for (let step = 1; step <= horizon; step++) {
      const future = bars[i + step];
      const hitLower = future.low <= lowerBarrier;
      const hitUpper = future.high >= upperBarrier;

      if (hitLower && hitUpper) {
        // Conservative assumption: if both breached in the same bar, check open proximity
        outcome = Math.abs(future.open - lowerBarrier) <= Math.abs(upperBarrier - future.open)
          ? 'LOWER_HIT'
          : 'UPPER_HIT';
        break;
      } else if (hitLower) {
        outcome = 'LOWER_HIT';
        break;
      } else if (hitUpper) {
        outcome = 'UPPER_HIT';
        break;
      }
    }

    samples.push({
      barIndex: i,
      date: bars[i].date,
      features: featureRowToVector(features[i]),
      label: outcome === 'UPPER_HIT' ? 1 : 0,
      upperBarrier: round4(upperBarrier),
      lowerBarrier: round4(lowerBarrier),
      outcome,
    });
  }

  return samples;
}

/**
 * Generates strict expanding-window Walk-Forward TimeSeriesSplit indices with a
 * purge gap of `horizon` bars between train end and test start to guarantee zero
 * label-overlap data leakage.
 */
export function createWalkForwardSplits(
  totalSamples: number,
  nSplits = 4,
  purgeGap = TRIPLE_BARRIER_HORIZON
): Array<{ trainEnd: number; testStart: number; testEnd: number }> {
  if (totalSamples < 40) {
    const trainEnd = Math.max(15, Math.floor(totalSamples * 0.65));
    const testStart = Math.min(totalSamples - 1, trainEnd + purgeGap);
    return [{ trainEnd, testStart, testEnd: totalSamples }];
  }

  const initialTrain = Math.floor(totalSamples * 0.42);
  const remaining = totalSamples - initialTrain;
  const foldStep = Math.max(8, Math.floor(remaining / nSplits));
  const splits: Array<{ trainEnd: number; testStart: number; testEnd: number }> = [];

  for (let k = 0; k < nSplits; k++) {
    const trainEnd = initialTrain + k * foldStep;
    const testStart = trainEnd + purgeGap;
    const testEnd = k === nSplits - 1 ? totalSamples : Math.min(totalSamples, testStart + foldStep);
    if (testStart < testEnd && trainEnd >= 20) {
      splits.push({ trainEnd, testStart, testEnd });
    }
  }

  return splits;
}

/**
 * Fits a LightGBM-style regularized Gradient Boosted Decision Tree binary classifier
 * (leaf-wise gain splitting with L2 leaf penalty and shrinkage learning rate).
 */
function fitGBDT(
  X: number[][],
  y: number[],
  options: { nEstimators?: number; learningRate?: number; maxDepth?: number; l2Lambda?: number } = {}
): { baseLogOdds: number; learningRate: number; trees: TreeNode[] } {
  const nEstimators = options.nEstimators ?? 48;
  const learningRate = options.learningRate ?? 0.1;
  const maxDepth = options.maxDepth ?? 3;
  const l2Lambda = options.l2Lambda ?? 1.6;

  const n = y.length;
  const posCount = y.reduce((a, b) => a + b, 0);
  const p0 = clamp(posCount / Math.max(1, n), 0.05, 0.95);
  const baseLogOdds = Math.log(p0 / (1 - p0));

  const rawScores = new Array<number>(n).fill(baseLogOdds);
  const trees: TreeNode[] = [];
  const indices = Array.from({ length: n }, (_, i) => i);

  for (let m = 0; m < nEstimators; m++) {
    const grads = new Array<number>(n);
    const hess = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      const p = sigmoid(rawScores[i]);
      grads[i] = p - y[i]; // first derivative of log-loss
      hess[i] = Math.max(1e-4, p * (1 - p)); // second derivative
    }

    const tree = buildTreeNode(X, grads, hess, indices, 0, maxDepth, l2Lambda);
    trees.push(tree);

    for (let i = 0; i < n; i++) {
      rawScores[i] += learningRate * predictTree(tree, X[i]);
    }
  }

  return { baseLogOdds, learningRate, trees };
}

function buildTreeNode(
  X: number[][],
  grads: number[],
  hess: number[],
  indices: number[],
  depth: number,
  maxDepth: number,
  l2Lambda: number
): TreeNode {
  let G = 0;
  let H = 0;
  for (let k = 0; k < indices.length; k++) {
    const idx = indices[k];
    G += grads[idx];
    H += hess[idx];
  }

  const leafValue = clamp(-G / (H + l2Lambda), -2.5, 2.5);
  const minSamplesLeaf = 6;

  if (depth >= maxDepth || indices.length < minSamplesLeaf * 2) {
    return {
      isLeaf: true,
      leafValue,
      expectedValue: leafValue,
      sampleCount: indices.length,
    };
  }

  const parentScore = (G * G) / (H + l2Lambda);
  const numFeatures = X[0].length;
  let bestGain = 1e-4;
  let bestFeature = -1;
  let bestThreshold = 0;
  let bestLeft: number[] = [];
  let bestRight: number[] = [];

  // LightGBM-style histogram binning (up to 12 quantile thresholds per feature)
  for (let f = 0; f < numFeatures; f++) {
    const sorted = [...indices].sort((a, b) => X[a][f] - X[b][f]);
    const step = Math.max(1, Math.floor(sorted.length / 12));

    let leftG = 0;
    let leftH = 0;
    let lastChecked = 0;

    for (let splitPos = minSamplesLeaf; splitPos <= sorted.length - minSamplesLeaf; splitPos += step) {
      for (let j = lastChecked; j < splitPos; j++) {
        const idx = sorted[j];
        leftG += grads[idx];
        leftH += hess[idx];
      }
      lastChecked = splitPos;

      const vLeft = X[sorted[splitPos - 1]][f];
      const vRight = X[sorted[splitPos]][f];
      if (vRight - vLeft <= 1e-9) continue;

      const rightG = G - leftG;
      const rightH = H - leftH;
      const gain =
        0.5 *
        ((leftG * leftG) / (leftH + l2Lambda) +
          (rightG * rightG) / (rightH + l2Lambda) -
          parentScore);

      if (gain > bestGain) {
        bestGain = gain;
        bestFeature = f;
        bestThreshold = (vLeft + vRight) / 2;
        bestLeft = sorted.slice(0, splitPos);
        bestRight = sorted.slice(splitPos);
      }
    }
  }

  if (bestFeature === -1 || bestLeft.length < minSamplesLeaf || bestRight.length < minSamplesLeaf) {
    return {
      isLeaf: true,
      leafValue,
      expectedValue: leafValue,
      sampleCount: indices.length,
    };
  }

  const leftNode = buildTreeNode(X, grads, hess, bestLeft, depth + 1, maxDepth, l2Lambda);
  const rightNode = buildTreeNode(X, grads, hess, bestRight, depth + 1, maxDepth, l2Lambda);
  const expectedValue =
    (leftNode.expectedValue * leftNode.sampleCount + rightNode.expectedValue * rightNode.sampleCount) /
    Math.max(1, indices.length);

  return {
    isLeaf: false,
    leafValue,
    featureIndex: bestFeature,
    threshold: bestThreshold,
    left: leftNode,
    right: rightNode,
    expectedValue,
    sampleCount: indices.length,
  };
}

function predictTree(node: TreeNode, x: number[]): number {
  let curr = node;
  while (!curr.isLeaf && curr.featureIndex !== undefined && curr.threshold !== undefined) {
    curr = x[curr.featureIndex] <= curr.threshold ? curr.left! : curr.right!;
  }
  return curr.leafValue;
}

function predictRawLogOdds(
  model: { baseLogOdds: number; learningRate: number; trees: TreeNode[] },
  x: number[]
): number {
  let score = model.baseLogOdds;
  for (let i = 0; i < model.trees.length; i++) {
    score += model.learningRate * predictTree(model.trees[i], x);
  }
  return score;
}

/**
 * Platt Scaling sigmoid calibration (CalibratedClassifierCV equivalent):
 * Fits P(y=1 | s) = sigmoid(a * s + b) on out-of-fold walk-forward raw log-odds
 * using regularized Newton/gradient descent so probabilities are well-calibrated.
 */
function fitPlattCalibration(rawLogOdds: number[], labels: number[]): { plattA: number; plattB: number } {
  if (rawLogOdds.length < 12) {
    return { plattA: 1.0, plattB: 0.0 };
  }

  let a = 1.0;
  let b = 0.0;
  const lr = 0.05;
  const reg = 0.25;

  for (let iter = 0; iter < 160; iter++) {
    let gradA = reg * (a - 1.0);
    let gradB = reg * b;
    for (let i = 0; i < rawLogOdds.length; i++) {
      const p = sigmoid(a * rawLogOdds[i] + b);
      const err = p - labels[i];
      gradA += (err * rawLogOdds[i]) / rawLogOdds.length;
      gradB += err / rawLogOdds.length;
    }
    a = clamp(a - lr * gradA, 0.55, 2.2);
    b = clamp(b - lr * gradB, -1.2, 1.2);
  }

  return { plattA: round4(a), plattB: round4(b) };
}

/**
 * Exact path-based TreeSHAP-style marginal feature attribution.
 * At each decision split along the sample's path, attributes the change in
 * expected node log-odds (child.expectedValue - parent.expectedValue) to the
 * split feature, then scales log-odds contributions into probability delta space.
 */
export function computeShapDrivers(
  model: CalibratedGBDTModel,
  featureRow: TechnicalFeatures
): ShapDriver[] {
  const x = featureRowToVector(featureRow);
  const logOddsContrib = new Array<number>(FEATURE_NAMES.length).fill(0);

  for (const tree of model.trees) {
    let curr = tree;
    while (!curr.isLeaf && curr.featureIndex !== undefined && curr.threshold !== undefined) {
      const next = x[curr.featureIndex] <= curr.threshold ? curr.left! : curr.right!;
      const delta = (next.expectedValue - curr.expectedValue) * model.learningRate;
      logOddsContrib[curr.featureIndex] += delta;
      curr = next;
    }
  }

  const baseProb = sigmoid(model.plattA * model.baseLogOdds + model.plattB);
  const rawScore = predictRawLogOdds(model, x);
  const finalProb = sigmoid(model.plattA * rawScore + model.plattB);
  const totalLogOddsDelta = logOddsContrib.reduce((s, v) => s + v, 0);
  const probDelta = finalProb - baseProb;
  const scaleToProb =
    Math.abs(totalLogOddsDelta) > 1e-6 ? probDelta / totalLogOddsDelta : model.plattA * finalProb * (1 - finalProb);

  const drivers: ShapDriver[] = FEATURE_NAMES.map((feature, idx) => {
    const impact = round4(logOddsContrib[idx] * scaleToProb);
    const sign = impact >= 0 ? '+' : '';
    return {
      feature,
      label: FEATURE_LABELS[feature],
      featureValue: round4(x[idx]),
      impact,
      impactFormatted: `${sign}${impact.toFixed(3)}`,
    };
  });

  return drivers.sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact)).slice(0, 6);
}

export function computeBrierScore(probs: number[], labels: number[]): number {
  if (probs.length === 0) return 0.25;
  let sum = 0;
  for (let i = 0; i < probs.length; i++) {
    const diff = probs[i] - labels[i];
    sum += diff * diff;
  }
  return round4(sum / probs.length);
}

export function computeRocAuc(probs: number[], labels: number[]): number {
  const pairs = probs.map((p, i) => ({ p, y: labels[i] }));
  const pos = pairs.filter((d) => d.y === 1);
  const neg = pairs.filter((d) => d.y === 0);
  if (pos.length === 0 || neg.length === 0) return 0.5;

  let wins = 0;
  for (let i = 0; i < pos.length; i++) {
    for (let j = 0; j < neg.length; j++) {
      if (pos[i].p > neg[j].p) wins += 1;
      else if (pos[i].p === neg[j].p) wins += 0.5;
    }
  }
  return round4(wins / (pos.length * neg.length));
}

export function computePrecisionAtThreshold(
  probs: number[],
  labels: number[],
  threshold = 0.6
): { precision: number | null; count: number } {
  let tp = 0;
  let predictedPos = 0;
  for (let i = 0; i < probs.length; i++) {
    if (probs[i] >= threshold) {
      predictedPos++;
      if (labels[i] === 1) tp++;
    }
  }
  return {
    precision: predictedPos > 0 ? round4(tp / predictedPos) : null,
    count: predictedPos,
  };
}

export function trainAndEvaluateTickerModel(
  ticker: string,
  bars: OHLCVBar[],
  persistArtifact = true
): { model: CalibratedGBDTModel; features: TechnicalFeatures[] } {
  const features = computeTechnicalFeatures(bars);
  const dataset = generateTripleBarrierDataset(bars, features, TRIPLE_BARRIER_HORIZON);
  const splits = createWalkForwardSplits(dataset.length, 4, TRIPLE_BARRIER_HORIZON);

  const oofRawLogOdds: number[] = [];
  const oofLabels: number[] = [];
  const foldRawByFold: Array<{ splitIdx: number; raw: number[]; labels: number[] }> = [];

  for (let s = 0; s < splits.length; s++) {
    const { trainEnd, testStart, testEnd } = splits[s];
    const trainSlice = dataset.slice(0, trainEnd);
    const testSlice = dataset.slice(testStart, testEnd);

    const foldModel = fitGBDT(
      trainSlice.map((d) => d.features),
      trainSlice.map((d) => d.label)
    );

    const rawPreds = testSlice.map((d) => predictRawLogOdds(foldModel, d.features));
    const labels = testSlice.map((d) => d.label);

    foldRawByFold.push({ splitIdx: s, raw: rawPreds, labels });
    for (let i = 0; i < rawPreds.length; i++) {
      oofRawLogOdds.push(rawPreds[i]);
      oofLabels.push(labels[i]);
    }
  }

  // Fit Platt calibration strictly on out-of-fold walk-forward predictions
  const { plattA, plattB } = fitPlattCalibration(oofRawLogOdds, oofLabels);

  const oofCalibratedProbs = oofRawLogOdds.map((s) => sigmoid(plattA * s + plattB));
  const foldMetrics: WalkForwardFoldMetric[] = foldRawByFold.map(({ splitIdx, raw, labels }) => {
    const split = splits[splitIdx];
    const probs = raw.map((r) => sigmoid(plattA * r + plattB));
    const p60 = computePrecisionAtThreshold(probs, labels, 0.6);
    const posRate = labels.reduce((a, b) => a + b, 0) / Math.max(1, labels.length);
    return {
      fold: splitIdx + 1,
      trainStart: dataset[0].date.slice(0, 10),
      trainEnd: dataset[split.trainEnd - 1].date.slice(0, 10),
      testStart: dataset[split.testStart].date.slice(0, 10),
      testEnd: dataset[split.testEnd - 1].date.slice(0, 10),
      trainSamples: split.trainEnd,
      testSamples: labels.length,
      brierScore: computeBrierScore(probs, labels),
      rocAuc: computeRocAuc(probs, labels),
      precisionAt60: p60.precision,
      positiveRate: round4(posRate),
    };
  });

  const overallP60 = computePrecisionAtThreshold(oofCalibratedProbs, oofLabels, 0.6);
  const overallPosRate =
    dataset.reduce((sum, d) => sum + d.label, 0) / Math.max(1, dataset.length);

  const validationMetrics: MLValidationMetrics = {
    brierScore: computeBrierScore(oofCalibratedProbs, oofLabels),
    rocAuc: computeRocAuc(oofCalibratedProbs, oofLabels),
    precisionAt60: overallP60.precision,
    highConfidenceCount: overallP60.count,
    totalTestSamples: oofLabels.length,
    positiveLabelRate: round4(overallPosRate),
    purgeGapBars: TRIPLE_BARRIER_HORIZON,
    horizonBars: TRIPLE_BARRIER_HORIZON,
    folds: foldMetrics,
  };

  // Fit final inference model on full labeled historical dataset
  const finalGBDT = fitGBDT(
    dataset.map((d) => d.features),
    dataset.map((d) => d.label)
  );

  const model: CalibratedGBDTModel = {
    ticker,
    trainedAt: new Date().toISOString(),
    baseLogOdds: finalGBDT.baseLogOdds,
    learningRate: finalGBDT.learningRate,
    trees: finalGBDT.trees,
    plattA,
    plattB,
    validationMetrics,
  };

  if (persistArtifact) {
    saveModelArtifact(ticker, model);
  }

  return { model, features };
}

export function generateMLSignal(
  ticker: string,
  bars: OHLCVBar[],
  forceRetrain = false
): { signal: MLSignalOutput; features: TechnicalFeatures[] } {
  const latestBarTime = bars[bars.length - 1]?.time ?? 0;
  const cached = modelCache.get(ticker);

  let model: CalibratedGBDTModel;
  let features: TechnicalFeatures[];

  if (!forceRetrain && cached && cached.lastBarTime === latestBarTime) {
    model = cached.model;
    features = computeTechnicalFeatures(bars);
  } else {
    const trained = trainAndEvaluateTickerModel(ticker, bars, true);
    model = trained.model;
    features = trained.features;
    modelCache.set(ticker, { model, lastBarTime: latestBarTime });
  }

  const latest = features[features.length - 1];
  const latestVec = featureRowToVector(latest);
  const rawLogOdds = predictRawLogOdds(model, latestVec);
  const rawProb = round4(sigmoid(rawLogOdds));
  const upProb = round4(clamp(sigmoid(model.plattA * rawLogOdds + model.plattB), 0.05, 0.95));

  const volatilityRegime = classifyVolatilityRegime(features);
  const signalBias: SignalBias =
    upProb >= 0.56 ? 'BULLISH' : upProb <= 0.44 ? 'BEARISH' : 'NEUTRAL';

  const topDrivers = computeShapDrivers(model, latest);
  const atr = Math.max(latest.atr_14, latest.close * 0.005);
  const upperPrice = round4(latest.close + Math.max(UPPER_ATR_MULT * atr, MIN_UPPER_PCT * latest.close));
  const lowerPrice = round4(latest.close - Math.max(LOWER_ATR_MULT * atr, MIN_LOWER_PCT * latest.close));

  const safeFile = sanitizeFileSlug(ticker);
  const artifactRelPath = `data/models/${safeFile}.json`;

  const signal: MLSignalOutput = {
    ticker,
    up_probability: upProb,
    raw_probability: rawProb,
    volatility_regime: volatilityRegime,
    atr_14: round4(latest.atr_14),
    atr_pct: round4(latest.atr_pct),
    signal_bias: signalBias,
    top_shap_drivers: topDrivers,
    validation_metrics: model.validationMetrics,
    triple_barrier: {
      horizon_bars: TRIPLE_BARRIER_HORIZON,
      upper_atr_mult: UPPER_ATR_MULT,
      lower_atr_mult: LOWER_ATR_MULT,
      upper_price: upperPrice,
      lower_price: lowerPrice,
    },
    latest_features: latest,
    trained_at: model.trainedAt,
    model_artifact_path: artifactRelPath,
  };

  return { signal, features };
}

function classifyVolatilityRegime(features: TechnicalFeatures[]): VolatilityRegime {
  const recent = features.slice(-120).map((f) => f.realized_vol_20d).sort((a, b) => a - b);
  if (recent.length < 10) return 'normal';
  const latestVol = features[features.length - 1].realized_vol_20d;
  const p30 = recent[Math.floor(recent.length * 0.3)];
  const p75 = recent[Math.floor(recent.length * 0.75)];
  if (latestVol <= p30) return 'low';
  if (latestVol >= p75) return 'elevated';
  return 'normal';
}

function saveModelArtifact(ticker: string, model: CalibratedGBDTModel): void {
  try {
    if (!fs.existsSync(MODELS_DIR)) {
      fs.mkdirSync(MODELS_DIR, { recursive: true });
    }
    const safeFile = sanitizeFileSlug(ticker);
    const targetPath = path.resolve(MODELS_DIR, `${safeFile}.json`);
    if (!targetPath.startsWith(MODELS_DIR + path.sep)) {
      return;
    }
    const summaryPayload = {
      ticker: model.ticker,
      trainedAt: model.trainedAt,
      treeCount: model.trees.length,
      learningRate: model.learningRate,
      plattCalibration: { a: model.plattA, b: model.plattB },
      validationMetrics: model.validationMetrics,
    };
    fs.writeFileSync(targetPath, JSON.stringify(summaryPayload, null, 2), 'utf-8');
  } catch {
    // Non-fatal if filesystem is read-only
  }
}

function sanitizeFileSlug(ticker: string): string {
  return ticker.replace(/[^A-Z0-9._-]/gi, '_').toLowerCase();
}

function sigmoid(z: number): number {
  if (z >= 0) {
    const e = Math.exp(-z);
    return 1 / (1 + e);
  }
  const e = Math.exp(z);
  return e / (1 + e);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}
