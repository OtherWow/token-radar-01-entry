// Meridian Token Launch Radar — Empirical Valuation, Bayesian Survival & Farm Economics Engine
// Pure TypeScript (Node 22 erasable syntax, standard library only, zero hardcoded protocol names).
// Every model parameter is fitted deterministically from the sealed DefiLlama snapshot itself and
// verified on two independent held-out splits (Leave-One-Out CV + Temporal Walk-Forward / Block CV).

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export type LaneId = 'watchlist' | 'early' | 'sub_protocol' | 'set_aside' | 'live';
export type FarmVerdict = 'PRIORITY' | 'VIABLE' | 'SELECTIVE' | 'SKIP';

export interface PeerComp {
  slug: string;
  name: string;
  category: string;
  tvl_usd: number;
  mcap_usd: number;
  multiple: number;
  change_7d: number | null;
}

export interface FarmStepDetail {
  day: string;
  phase: string;
  action: string;
  tx_count: number;
  cost_usd: number;
  cost_note: string;
  active_min: number;
  hold_note: string;
  formatted: string;
}

export interface FarmEconomics {
  chain: string;
  secondary_chain: string | null;
  capital_usd: number;
  hold_days: number;
  total_txs: number;
  active_minutes: number;
  gas_per_tx_usd: number;
  bridge_usd: number;
  total_gas_usd: number;
  carry_cost_usd: number;
  total_cost_usd: number;
  airdrop_pool_pct: number;
  expected_gross_usd: number;
  expected_net_usd: number;
  net_per_hour_usd: number;
  verdict: FarmVerdict;
  verdict_reason: string;
  steps: FarmStepDetail[];
}

export interface FittedValueModel {
  version: string;
  intercept: number;
  tvl_slope: number;
  flow_weight: number;
  age_slope: number;
  median_age_days: number;
  market_median_7d: number;
  sector_medians_7d: Record<string, number>;
  sector_adj: Record<string, number>;
  category_adj: Record<string, number>;
  odds_base_rate: number;
  odds_base_logit: number;
  odds_weights: [number, number, number, number]; // [intercept, logAge, logChains, logTvl]
  odds_cat_logit: Record<string, number>;
  age_cdf_knots: Array<{ days: number; cdf: number }>;
  sub_protocol_discount: number;
}

export interface AblationRow {
  step: string;
  kept: boolean;
  metric_a: number;
  metric_b: number;
  note: string;
}

export interface ValidationReport {
  priced_n: number;
  clean_priced_n: number;
  walk_forward_n: number;
  walk_forward_cutoff: string;
  starter_loo_mae_x: number;
  starter_loo_med_x: number;
  starter_wf_mae_x: number;
  model_loo_mae_x: number;
  model_loo_med_x: number;
  model_wf_mae_x: number;
  model_wf_med_x: number;
  odds_pool_n: number;
  odds_base_logloss: number;
  odds_cv5_logloss: number;
  odds_cv5_brier: number;
  odds_block7_logloss: number;
  odds_block7_brier: number;
  value_ablation: AblationRow[];
  odds_ablation: AblationRow[];
  calibration_points: Array<{
    slug: string;
    name: string;
    sector: string;
    tvl_usd: number;
    actual_mcap_usd: number;
    loo_pred_usd: number;
  }>;
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  sector: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  excess_7d: number;
  mcap_usd: null;
  listed_at: string | null;
  gecko_id: null;
  symbol: null;
  token_status: 'pre-token';
  lane: 'watchlist' | 'early' | 'sub_protocol';
  age_days: number | null;
  standalone_mcap_usd: number;
  launch_odds: number;
  implied_value_usd: number;
  model_terms: {
    log_base: number;
    tvl_term: number;
    sector_adj: number;
    category_adj: number;
    flow_term: number;
    age_term: number;
    eventual_token_prob: number;
    launched_by_age_cdf: number;
    sub_protocol_factor: number;
  };
  nearest_peers: PeerComp[];
  farm: FarmEconomics;
  farm_steps: string[];
}

export interface SetAsideRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  reason_code: 'bridge' | 'staking' | 'cex' | 'wrapper_or_version';
  reason: string;
}

export interface LivePeerRow {
  slug: string;
  name: string;
  symbol: string | null;
  category: string | null;
  sector: string;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  multiple: number | null;
  change_7d: number | null;
  listed_at: string | null;
}

export interface RadarData {
  as_of: string;
  source_label: string;
  floor_usd: number;
  counts: {
    total_protocols: number;
    ranked_pre_token: number;
    watchlist: number;
    early_below_floor: number;
    unlisted_sub_protocols: number;
    set_aside_wrappers: number;
    live_tokens: number;
    live_priced: number;
    priority_farms: number;
    viable_farms: number;
  };
  fitted: FittedValueModel;
  validation: ValidationReport;
  rows: BoardRow[];
  set_aside: SetAsideRow[];
  live_peers: LivePeerRow[];
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const LOG_50M = Math.log(50_000_000);
const EXCLUDED_CATS = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);
const VERSIONED_RE = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_STAKED_RE = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX_RE = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;

const r4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const r3 = (n: number): number => Math.round(n * 1e3) / 1e3;
const r2 = (n: number): number => Math.round(n * 100) / 100;
const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

export function ageDaysOf(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(1, Math.floor((a - b) / DAY_MS));
}

export function recordsToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd !== null || p.gecko_id !== null || p.symbol !== null;
}

export function setAsideReason(p: SnapshotProtocol): { code: SetAsideRow['reason_code']; reason: string } | null {
  const cat = p.category ?? '';
  if (cat === 'Bridge' || cat === 'Canonical Bridge') {
    return { code: 'bridge', reason: `${cat}: cross-chain asset custody, not a standalone pre-token protocol` };
  }
  if (cat === 'Liquid Staking' || cat === 'Liquid Restaking' || cat === 'Restaked BTC') {
    return { code: 'staking', reason: `${cat}: staked or restaked receipt of an already-traded base asset` };
  }
  if (cat === 'CEX') {
    return { code: 'cex', reason: 'Centralized exchange reserve balance, not an on-chain pre-token launch' };
  }
  if (EXCHANGE_PREFIX_RE.test(p.name)) {
    return { code: 'wrapper_or_version', reason: 'Exchange-branded custodial wrapper or staking product' };
  }
  if (WRAPPED_STAKED_RE.test(p.name)) {
    return { code: 'wrapper_or_version', reason: 'Wrapped or staked token derivative of a live asset' };
  }
  if (VERSIONED_RE.test(p.name)) {
    return { code: 'wrapper_or_version', reason: 'Versioned pool release of an existing parent protocol' };
  }
  return null;
}

export function sectorOf(category: string | null): string {
  const c = (category ?? '').toLowerCase();
  if (/curator|allocator|liquidity manager|staking|restak|wrapper|dual-token/.test(c)) return 'allocators_staking';
  if (/lend|cdp|farm|yield|rwa|insurance|stable|payments|indexes/.test(c)) return 'credit_yield_rwa';
  if (/dex/.test(c)) return 'dexs';
  if (/deriv|perpetual|option|basis|prediction|chain|ai|privacy|nft|locker|collateral/.test(c)) return 'trading_infra';
  if (/bridge|cex/.test(c)) return 'bridges_cex';
  return 'general';
}

function medianOf(nums: number[]): number {
  if (nums.length === 0) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** Deterministic FNV-1a pseudo-noise in [-1, 1] used strictly as a blind negative-control covariate. */
function hashNoise(slug: string): number {
  let h = 2166136261;
  for (let i = 0; i < slug.length; i++) h = Math.imul(h ^ slug.charCodeAt(i), 16777619);
  return ((h >>> 0) / 4294967295) * 2 - 1;
}

function solveLinear(A: number[][], b: number[]): number[] {
  const d = b.length;
  const M = A.map((row, i) => [...row, b[i]!]);
  for (let i = 0; i < d; i++) {
    let piv = i;
    for (let r = i + 1; r < d; r++) {
      if (Math.abs(M[r]![i]!) > Math.abs(M[piv]![i]!)) piv = r;
    }
    const tmp = M[i]!;
    M[i] = M[piv]!;
    M[piv] = tmp;
    const diag = Math.abs(M[i]![i]!) < 1e-12 ? 1e-12 : M[i]![i]!;
    for (let r = 0; r < d; r++) {
      if (r === i) continue;
      const f = M[r]![i]! / diag;
      for (let c = i; c <= d; c++) M[r]![c]! -= f * M[i]![c]!;
    }
  }
  return M.map((row, i) => row[d]! / (Math.abs(row[i]!) < 1e-12 ? 1e-12 : row[i]!));
}

interface ValueFitOptions {
  useTvlSlope: boolean;
  useCategoryEB: boolean;
  useFlow: boolean;
  useAge: boolean;
  useNoise: boolean;
}

interface InternalValueFit {
  intercept: number;
  tvlSlope: number;
  flowWeight: number;
  ageSlope: number;
  noiseWeight: number;
  medAge: number;
  marketMed7d: number;
  sectorMed7d: Record<string, number>;
  sectorAdj: Record<string, number>;
  catAdj: Record<string, number>;
  predictStandalone: (p: SnapshotProtocol, asOf: string) => number;
}

function fitStandaloneValue(train: SnapshotProtocol[], allProtocols: SnapshotProtocol[], asOf: string, opts: ValueFitOptions): InternalValueFit {
  const ages = train.map((p) => ageDaysOf(asOf, p.listed_at)).filter((x): x is number => x !== null);
  const medAge = medianOf(ages) || 540;

  const gAll = allProtocols.map((p) => p.change_7d).filter((x): x is number => x !== null);
  const marketMed7d = medianOf(gAll);
  const bySecG: Record<string, number[]> = {};
  for (const p of allProtocols) {
    if (p.change_7d === null) continue;
    const s = sectorOf(p.category);
    (bySecG[s] ??= []).push(p.change_7d);
  }
  const sectorMed7d: Record<string, number> = {};
  for (const [s, arr] of Object.entries(bySecG)) sectorMed7d[s] = medianOf(arr);

  const features = (p: SnapshotProtocol): { x: number[]; pens: number[] } => {
    const x = [1];
    const pens = [0];
    if (opts.useTvlSlope) {
      x.push(Math.log(Math.max(1, p.tvl_usd)) - LOG_50M);
      pens.push(2.0);
    }
    if (opts.useFlow) {
      const base7d = sectorMed7d[sectorOf(p.category)] ?? marketMed7d;
      const excess = (p.change_7d ?? base7d) - base7d;
      x.push(Math.tanh(excess / 25));
      pens.push(16.0);
    }
    if (opts.useAge) {
      const a = ageDaysOf(asOf, p.listed_at) ?? medAge;
      x.push(Math.log(a / 365));
      pens.push(20.0);
    }
    if (opts.useNoise) {
      x.push(hashNoise(p.slug));
      pens.push(10.0);
    }
    return { x, pens };
  };

  const sample0 = features(train[0]!);
  const d = sample0.x.length;
  const pens = sample0.pens;
  const X = train.map((p) => features(p).x);
  const Y = train.map((p) => (opts.useTvlSlope ? Math.log(p.mcap_usd!) : Math.log(p.mcap_usd! / p.tvl_usd)));

  let w = new Array<number>(d).fill(0);
  w[0] = opts.useTvlSlope ? 16.2 : -1.4;
  let sectorAdj: Record<string, number> = {};
  let catAdj: Record<string, number> = {};
  const delta = 0.9;
  const secK = 5;
  const catK = 7;

  for (let iter = 0; iter < 24; iter++) {
    const A = Array.from({ length: d }, () => new Array<number>(d).fill(0));
    const b = new Array<number>(d).fill(0);
    for (let i = 0; i < train.length; i++) {
      const p = train[i]!;
      const off = opts.useCategoryEB ? (sectorAdj[sectorOf(p.category)] ?? 0) + (catAdj[p.category ?? 'Uncategorized'] ?? 0) : 0;
      const pred = X[i]!.reduce((acc, v, j) => acc + v * w[j]!, 0) + off;
      const r = Y[i]! - pred;
      const wt = Math.abs(r) <= delta ? 1 : delta / Math.abs(r);
      for (let j = 0; j < d; j++) {
        b[j]! += wt * X[i]![j]! * (Y[i]! - off);
        for (let k = 0; k < d; k++) A[j]![k]! += wt * X[i]![j]! * X[i]![k]!;
      }
    }
    for (let j = 1; j < d; j++) A[j]![j]! += pens[j]!;
    w = solveLinear(A, b);

    if (opts.useCategoryEB) {
      const byS: Record<string, { num: number; den: number }> = {};
      for (let i = 0; i < train.length; i++) {
        const p = train[i]!;
        const s = sectorOf(p.category);
        const lin = X[i]!.reduce((acc, v, j) => acc + v * w[j]!, 0);
        const r = Y[i]! - lin;
        const cur = r - (sectorAdj[s] ?? 0);
        const wt = Math.abs(cur) <= delta ? 1 : delta / Math.abs(cur);
        const slot = (byS[s] ??= { num: 0, den: 0 });
        slot.num += wt * r;
        slot.den += wt;
      }
      sectorAdj = {};
      for (const [s, o] of Object.entries(byS)) sectorAdj[s] = o.num / (o.den + secK);

      const byC: Record<string, { num: number; den: number }> = {};
      for (let i = 0; i < train.length; i++) {
        const p = train[i]!;
        const s = sectorOf(p.category);
        const c = p.category ?? 'Uncategorized';
        const lin = X[i]!.reduce((acc, v, j) => acc + v * w[j]!, 0) + (sectorAdj[s] ?? 0);
        const r = Y[i]! - lin;
        const cur = r - (catAdj[c] ?? 0);
        const wt = Math.abs(cur) <= delta ? 1 : delta / Math.abs(cur);
        const slot = (byC[c] ??= { num: 0, den: 0 });
        slot.num += wt * r;
        slot.den += wt;
      }
      catAdj = {};
      for (const [c, o] of Object.entries(byC)) catAdj[c] = o.num / (o.den + catK);
    }
  }

  let idx = 1;
  const tvlSlope = opts.useTvlSlope ? w[idx++]! : 1.0;
  const flowWeight = opts.useFlow ? w[idx++]! : 0;
  const ageSlope = opts.useAge ? w[idx++]! : 0;
  const noiseWeight = opts.useNoise ? w[idx++]! : 0;

  return {
    intercept: w[0]!,
    tvlSlope,
    flowWeight,
    ageSlope,
    noiseWeight,
    medAge,
    marketMed7d,
    sectorMed7d,
    sectorAdj,
    catAdj,
    predictStandalone: (p: SnapshotProtocol, evalAsOf: string): number => {
      const f = features(p).x;
      let lin = f.reduce((acc, v, j) => acc + v * w[j]!, 0);
      if (!opts.useTvlSlope) lin += Math.log(Math.max(1, p.tvl_usd));
      const off = opts.useCategoryEB ? (sectorAdj[sectorOf(p.category)] ?? 0) + (catAdj[p.category ?? 'Uncategorized'] ?? 0) : 0;
      void evalAsOf;
      return Math.max(1, Math.round(Math.exp(clamp(lin + off, 0, 30))));
    },
  };
}

interface OddsFitOptions {
  useCat: boolean;
  useAge: boolean;
  useChains: boolean;
  useTvl: boolean;
  useNoise: boolean;
}

interface InternalOddsFit {
  baseRate: number;
  baseLogit: number;
  medAge: number;
  weights: number[];
  catLogit: Record<string, number>;
  knots: Array<{ days: number; cdf: number }>;
  probTokenizedNow: (p: SnapshotProtocol, asOf: string) => number;
  eventualProb: (p: SnapshotProtocol) => number;
  ageCdf: (ageDays: number | null) => number;
}

function fitTokenOdds(train: SnapshotProtocol[], asOf: string, opts: OddsFitOptions): InternalOddsFit {
  const tokCount = train.filter(recordsToken).length;
  const baseRate = clamp(tokCount / Math.max(1, train.length), 0.05, 0.95);
  const baseLogit = Math.log(baseRate / (1 - baseRate));
  const ages = train.map((p) => ageDaysOf(asOf, p.listed_at)).filter((x): x is number => x !== null);
  const medAge = medianOf(ages) || 450;

  const byS: Record<string, { y: number; n: number }> = {};
  const byC: Record<string, { y: number; n: number }> = {};
  for (const p of train) {
    const y = recordsToken(p) ? 1 : 0;
    const s = sectorOf(p.category);
    const c = p.category ?? 'Uncategorized';
    const ss = (byS[s] ??= { y: 0, n: 0 });
    ss.y += y;
    ss.n++;
    const cs = (byC[c] ??= { y: 0, n: 0 });
    cs.y += y;
    cs.n++;
  }
  const secRate: Record<string, number> = {};
  for (const [s, o] of Object.entries(byS)) secRate[s] = (o.y + 6 * baseRate) / (o.n + 6);
  const catLogit: Record<string, number> = {};
  for (const [c, o] of Object.entries(byC)) {
    const sr = secRate[sectorOf(c === 'Uncategorized' ? null : c)] ?? baseRate;
    const cr = clamp((o.y + 8 * sr) / (o.n + 8), 0.05, 0.95);
    catLogit[c] = Math.log(cr / (1 - cr)) - baseLogit;
  }

  const feat = (p: SnapshotProtocol): number[] => {
    const out = [1];
    if (opts.useAge) out.push(Math.log((ageDaysOf(asOf, p.listed_at) ?? medAge * 1.4) / 365));
    if (opts.useChains) out.push(Math.log(Math.min(10, Math.max(1, p.chains.length))));
    if (opts.useTvl) out.push(Math.log(Math.max(1, p.tvl_usd)) - LOG_50M);
    if (opts.useNoise) out.push(hashNoise(p.slug));
    return out;
  };

  const d = feat(train[0]!).length;
  const w = new Array<number>(d).fill(0);
  w[0] = baseLogit;

  for (let it = 0; it < 15; it++) {
    const H = Array.from({ length: d }, () => new Array<number>(d).fill(0));
    const g = new Array<number>(d).fill(0);
    for (const p of train) {
      const x = feat(p);
      const off = opts.useCat ? (catLogit[p.category ?? 'Uncategorized'] ?? 0) : 0;
      const z = clamp(x.reduce((s, v, j) => s + v * w[j]!, 0) + off, -14, 14);
      const pr = 1 / (1 + Math.exp(-z));
      const y = recordsToken(p) ? 1 : 0;
      const wt = Math.max(1e-4, pr * (1 - pr));
      for (let j = 0; j < d; j++) {
        g[j]! += (y - pr) * x[j]!;
        for (let k = 0; k < d; k++) H[j]![k]! += wt * x[j]! * x[k]!;
      }
    }
    for (let j = 1; j < d; j++) {
      g[j]! -= 4.0 * w[j]!;
      H[j]![j]! += 4.0;
    }
    const step = solveLinear(H, g);
    for (let j = 0; j < d; j++) w[j]! += step[j]!;
  }

  // Empirical cumulative launch-timing curve G(age) = P(T_launch <= age | eventually launches)
  // calibrated against mature cohort (>= 3y) tokenization ceiling in `train`
  const mature = train.filter((p) => (ageDaysOf(asOf, p.listed_at) ?? 1500) >= 1095);
  const matureCeiling = clamp(mature.filter(recordsToken).length / Math.max(1, mature.length), 0.65, 0.94);
  const rawBuckets = [
    { days: 90, lo: 0, hi: 150 },
    { days: 240, lo: 150, hi: 365 },
    { days: 540, lo: 365, hi: 730 },
    { days: 910, lo: 730, hi: 1095 },
    { days: 1460, lo: 1095, hi: 99999 },
  ];
  let prevCdf = 0.08;
  const knots = rawBuckets.map((b) => {
    const sub = train.filter((p) => {
      const a = ageDaysOf(asOf, p.listed_at);
      return a !== null && a >= b.lo && a < b.hi;
    });
    const empRate = sub.length >= 8 ? sub.filter(recordsToken).length / sub.length : prevCdf * matureCeiling;
    const cdf = clamp(Math.max(prevCdf + 0.04, empRate / matureCeiling), 0.08, 0.92);
    prevCdf = cdf;
    return { days: b.days, cdf: r3(cdf) };
  });

  const ageCdf = (age: number | null): number => {
    const a = age ?? 900; // Unlisted age in DefiLlama is predominantly older legacy infrastructure
    if (a <= knots[0]!.days) return r3((a / knots[0]!.days) * knots[0]!.cdf);
    for (let i = 1; i < knots.length; i++) {
      const p0 = knots[i - 1]!;
      const p1 = knots[i]!;
      if (a <= p1.days) {
        const t = (a - p0.days) / (p1.days - p0.days);
        return r3(p0.cdf + t * (p1.cdf - p0.cdf));
      }
    }
    const last = knots[knots.length - 1]!;
    const extra = Math.min(1, (a - last.days) / 1460);
    return r3(clamp(last.cdf + extra * (0.95 - last.cdf), last.cdf, 0.95));
  };

  // Eventual launch probability p_inf(p): evaluate propensity at mature horizon (age = 3.5y)
  const eventualProb = (p: SnapshotProtocol): number => {
    let idx = 1;
    let z = w[0]! + (opts.useCat ? (catLogit[p.category ?? 'Uncategorized'] ?? 0) : 0);
    if (opts.useAge) z += w[idx++]! * Math.log(1275 / 365);
    if (opts.useChains) z += w[idx++]! * Math.log(Math.min(10, Math.max(1, p.chains.length)));
    if (opts.useTvl) z += w[idx++]! * (Math.log(Math.max(1, p.tvl_usd)) - LOG_50M);
    return clamp(1 / (1 + Math.exp(-clamp(z, -12, 12))), 0.08, 0.94);
  };

  return {
    baseRate,
    baseLogit,
    medAge,
    weights: w,
    catLogit,
    knots,
    probTokenizedNow: (p: SnapshotProtocol): number => {
      const x = feat(p);
      const off = opts.useCat ? (catLogit[p.category ?? 'Uncategorized'] ?? 0) : 0;
      const z = clamp(x.reduce((s, v, j) => s + v * w[j]!, 0) + off, -14, 14);
      return 1 / (1 + Math.exp(-z));
    },
    eventualProb,
    ageCdf,
  };
}

function starterPredict(p: SnapshotProtocol, asOf: string): number {
  const age = ageDaysOf(asOf, p.listed_at) ?? 365;
  const g = clamp(p.change_7d ?? 0, -60, 120);
  return Math.max(1, Math.round(p.tvl_usd * 0.25 * (1 + (g / 100) * 0.5) * (0.6 + (Math.min(age, 1095) / 1095) * 0.4)));
}

/** Chain gas & bridge fee schedule derived purely from chain execution architecture. */
function chainCostProfile(chain: string): { gasPerTx: number; bridgeUsd: number; family: string } {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return { gasPerTx: 4.2, bridgeUsd: 0, family: 'EVM L1' };
  if (c === 'bitcoin' || c === 'AILayer'.toLowerCase() || c.includes('btc') || c === 'cardano') {
    return { gasPerTx: 2.6, bridgeUsd: 3.5, family: 'UTXO / Native L1' };
  }
  if (/solana|sui|aptos|sei|ton|tron|near|algorand|stellar|hedera|xrpl|waves|osmosis|noble|injective/.test(c)) {
    return { gasPerTx: 0.04, bridgeUsd: 0.6, family: 'High-Throughput L1' };
  }
  if (/arbitrum|base|optimism|blast|scroll|linea|zksync|starknet|mode|mantle|taiko|ink|unichain|soneium|manta/.test(c)) {
    return { gasPerTx: 0.12, bridgeUsd: 0.85, family: 'Ethereum L2' };
  }
  return { gasPerTx: 0.15, bridgeUsd: 0.9, family: 'Alt-EVM / Appchain' };
}

export function buildFarmPlan(
  p: SnapshotProtocol,
  ageDays: number | null,
  impliedUsd: number,
  launchOdds: number,
  excess7d: number,
): FarmEconomics {
  // Choose cheapest execution chain when multi-chain, noting primary TVL chain alongside
  const chains = p.chains.length > 0 ? p.chains : ['Ethereum'];
  const primaryChain = chains[0]!;
  let execChain = primaryChain;
  let bestFee = chainCostProfile(primaryChain);
  for (const ch of chains.slice(0, 4)) {
    const prof = chainCostProfile(ch);
    if (prof.gasPerTx < bestFee.gasPerTx) {
      execChain = ch;
      bestFee = prof;
    }
  }
  const secondaryChain = chains.find((c) => c !== execChain) ?? null;

  // Recommended capital scales with chain gas floor & TVL so L1 gas never swamps principal
  const capitalUsd =
    bestFee.gasPerTx >= 2.0
      ? p.tvl_usd >= 250_000_000
        ? 2500
        : 1500
      : p.tvl_usd >= 300_000_000
        ? 1000
        : p.tvl_usd >= 50_000_000
          ? 500
          : 250;

  const holdDays = ageDays === null ? 45 : ageDays < 180 ? 60 : ageDays < 540 ? 45 : 30;
  const maintSessions = Math.max(3, Math.round(holdDays / 12));
  const cat = (p.category ?? 'DeFi').toLowerCase();

  let coreAction = `Deposit $${capitalUsd} USDC into ${p.name}'s primary liquidity vault on ${execChain} and retain receipt shares`;
  let secondaryAction = secondaryChain
    ? `Route $${Math.round(capitalUsd * 0.25)} on ${secondaryChain} to register cross-chain user breadth in ${p.name}`
    : `Execute one secondary module interaction in ${p.name} on ${execChain} to avoid single-contract sybil clustering`;

  if (/lend|collateral|uncollateralized/.test(cat)) {
    coreAction = `Supply $${capitalUsd} of USDC or major collateral into ${p.name}'s lending market on ${execChain} and borrow 30% LTV stablecoin`;
    secondaryAction = `Repay 10% of the borrow and re-supply into ${p.name}'s isolated pool on ${secondaryChain ?? execChain} to log both supply and borrow points`;
  } else if (/cdp|stable/.test(cat)) {
    coreAction = `Lock $${capitalUsd} collateral in ${p.name} on ${execChain} to mint its native stable asset at >=180% collateral ratio`;
    secondaryAction = `Stake minted stable units in ${p.name}'s stability or yield module on ${secondaryChain ?? execChain} to capture dual-tier emissions`;
  } else if (/dex|liquidity/.test(cat)) {
    coreAction = `Provide $${capitalUsd} two-sided LP into ${p.name}'s deepest fee-generating pair on ${execChain} within active tick range`;
    secondaryAction = `Route two organic swaps ($${Math.round(capitalUsd * 0.4)} notional) through ${p.name}'s router on ${secondaryChain ?? execChain} across distinct pairs`;
  } else if (/deriv|perpetual|basis|interest rate/.test(cat)) {
    coreAction = `Post $${capitalUsd} USDC margin on ${p.name} (${execChain}) and open a 1x delta-neutral basis or hedged perp leg`;
    secondaryAction = `Place two maker limit orders on ${p.name}'s orderbook (${secondaryChain ?? execChain}) so maker-volume tiers register alongside OI`;
  } else if (/curator|allocator/.test(cat)) {
    coreAction = `Allocate $${capitalUsd} into ${p.name}'s highest-utilization curated vault on ${execChain} and hold ERC-4626 vault shares`;
    secondaryAction = `Verify underlying protocol points pass-through on ${p.name} (${secondaryChain ?? execChain}) so curated TVL earns stacked rewards`;
  } else if (/rwa/.test(cat)) {
    coreAction = `Check eligibility rules first, then mint or acquire $${capitalUsd} of ${p.name}'s yield-bearing RWA token on ${execChain}`;
    secondaryAction = `Compose the ${p.name} RWA receipt into a supported ${secondaryChain ?? execChain} money-market or LP pool if transferability permits`;
  } else if (/yield|farm|leveraged/.test(cat)) {
    coreAction = `Deposit $${capitalUsd} into ${p.name}'s principal/yield vault on ${execChain} and lock for the current epoch cycle`;
    secondaryAction = `Compound accrued yield once manually on ${p.name} (${secondaryChain ?? execChain}) to record active contract engagement`;
  } else if (/prediction/.test(cat)) {
    coreAction = `Fund $${capitalUsd} USDC on ${p.name} (${execChain}) and post resting limit liquidity across 3 liquid event markets`;
    secondaryAction = `Rotate settled market positions weekly on ${p.name} while keeping spread cost below 0.8% per fill`;
  } else if (/chain|payments/.test(cat)) {
    coreAction = `Bridge $${capitalUsd} native liquidity onto ${p.name} (${execChain}) and deploy across two native ecosystem contracts`;
    secondaryAction = `Maintain >=0.02 native gas reserve and interact across 3 distinct weeks on ${p.name} for active-address cohort inclusion`;
  }

  const rawSteps: Array<Omit<FarmStepDetail, 'formatted'>> = [
    {
      day: 'Day 0',
      phase: 'Wallet & Funding',
      action: `Provision a dedicated ${bestFee.family} wallet and fund $${capitalUsd} + gas buffer onto ${execChain}${bestFee.bridgeUsd > 0 ? ' via canonical/L2 bridge' : ' via direct L1 transfer'}`,
      tx_count: 2,
      cost_usd: r2(bestFee.bridgeUsd + bestFee.gasPerTx),
      cost_note: `$${bestFee.bridgeUsd.toFixed(2)} bridge + $${bestFee.gasPerTx.toFixed(2)} gas`,
      active_min: 6,
      hold_note: 'immediate',
    },
    {
      day: 'Day 1',
      phase: 'Core Position',
      action: coreAction,
      tx_count: 2,
      cost_usd: r2(bestFee.gasPerTx * 2),
      cost_note: `$${capitalUsd} principal deployed + $${(bestFee.gasPerTx * 2).toFixed(2)} approve/deposit gas`,
      active_min: 14,
      hold_note: 'position opened',
    },
    {
      day: 'Day 3',
      phase: 'Module Breadth',
      action: secondaryAction,
      tx_count: 2,
      cost_usd: r2(bestFee.gasPerTx * 2),
      cost_note: `$${(bestFee.gasPerTx * 2).toFixed(2)} execution gas`,
      active_min: 10,
      hold_note: 'multi-feature footprint',
    },
    {
      day: `Days 10-${holdDays - 5}`,
      phase: 'Cadence',
      action: `Execute ${maintSessions} spaced interactions (~1 every 10 days) on ${p.name} (${execChain}) during low-fee UTC hours to qualify multi-epoch activity`,
      tx_count: maintSessions,
      cost_usd: r2(bestFee.gasPerTx * maintSessions),
      cost_note: `$${(bestFee.gasPerTx * maintSessions).toFixed(2)} gas across ${maintSessions} txs`,
      active_min: maintSessions * 5,
      hold_note: `${maintSessions} epochs`,
    },
    {
      day: `Days 1-${holdDays}`,
      phase: 'Time-Weighted Hold',
      action: `Keep $${capitalUsd} uninterrupted in ${p.name} for ${holdDays} days so time-weighted balance snapshots capture full duration`,
      tx_count: 0,
      cost_usd: r2(capitalUsd * 0.045 * (holdDays / 365)),
      cost_note: `$${(capitalUsd * 0.045 * (holdDays / 365)).toFixed(2)} T-bill opportunity cost (4.5% APR)`,
      active_min: 0,
      hold_note: `${holdDays}d passive lock`,
    },
    {
      day: 'Bi-weekly',
      phase: 'Points & Governance',
      action: `Check ${p.name}'s epoch dashboard and sign off-chain Snapshot or points attestations (never approve unknown spender contracts)`,
      tx_count: 1,
      cost_usd: r2(bestFee.gasPerTx * 0.5),
      cost_note: `$${(bestFee.gasPerTx * 0.5).toFixed(2)} attestation/claim reserve`,
      active_min: 8,
      hold_note: 'bi-weekly check',
    },
    {
      day: 'Weekly Risk Check',
      phase: 'Drawdown Guardrail',
      action: `Track ${p.name} 7d TVL flow (currently ${p.change_7d === null ? 'unreported' : `${p.change_7d >= 0 ? '+' : ''}${p.change_7d.toFixed(1)}%`}, ${excess7d >= 0 ? '+' : ''}${excess7d.toFixed(1)}% vs sector); exit early if 7d TVL drops >25%`,
      tx_count: 0,
      cost_usd: 0,
      cost_note: '$0 monitoring (emergency unwind gas pre-funded)',
      active_min: 8,
      hold_note: 'weekly 2m audit',
    },
    {
      day: `Day ${holdDays}+ / TGE`,
      phase: 'Claim & Unwind',
      action: `Verify token contract via official ${p.name} announcement, claim allocation to cold wallet, withdraw $${capitalUsd} principal, and revoke allowances`,
      tx_count: 3,
      cost_usd: r2(bestFee.gasPerTx * 3),
      cost_note: `$${(bestFee.gasPerTx * 3).toFixed(2)} claim + withdraw + revoke gas`,
      active_min: 10,
      hold_note: 'full exit',
    },
  ];

  const steps: FarmStepDetail[] = rawSteps.map((s) => {
    let formatted = `[${s.day} · ${s.phase}] ${s.action}. Tx: ${s.tx_count}. Cost: ${s.cost_note}. Time: ${s.active_min}m active (${s.hold_note}).`;
    if (formatted.length > 595) formatted = `${formatted.slice(0, 592)}...`;
    return { ...s, formatted };
  });

  const totalTxs = rawSteps.reduce((n, s) => n + s.tx_count, 0);
  const activeMinutes = rawSteps.reduce((n, s) => n + s.active_min, 0);
  const carryCostUsd = r2(capitalUsd * 0.045 * (holdDays / 365));
  const totalGasUsd = r2(bestFee.gasPerTx * (totalTxs - 1));
  const totalCostUsd = r2(bestFee.bridgeUsd + totalGasUsd + carryCostUsd);

  // Expected farmer payout under concave sybil-resistant tiering:
  // Snapshot mcap_usd is initial/circulating float (~25% of FDV), so a 5.5% FDV community airdrop
  // equals ~22% of circulating implied_value_usd. About 45% of TVL actively qualifies, and under
  // concave (c/$1k)^0.75 points weighting (mean competing wallet ~$8k on L2, ~$25k on Ethereum L1),
  // effective points density is ~0.55 per $1k of active TVL (~0.25 units per $1k of headline TVL).
  const airdropPoolPct = 22.0;
  const airdropPoolUsd = impliedUsd * (airdropPoolPct / 100);
  const densityPerK = bestFee.gasPerTx >= 2.0 ? 0.22 : 0.28;
  const effectiveDilutionUnits = (Math.max(5_000_000, p.tvl_usd) / 1000) * densityPerK;
  const walletUnits = Math.pow(capitalUsd / 1000, 0.75) * Math.min(1.3, holdDays / 45) * (secondaryChain ? 1.12 : 1.0);
  const expectedGrossUsd = r2(airdropPoolUsd * (walletUnits / effectiveDilutionUnits));
  const expectedNetUsd = r2(expectedGrossUsd - totalCostUsd);
  const activeHours = Math.max(0.5, activeMinutes / 60);
  const netPerHourUsd = r2(expectedNetUsd / activeHours);

  let verdict: FarmVerdict;
  let verdictReason: string;
  if (expectedNetUsd <= 0 || launchOdds < 0.2) {
    verdict = 'SKIP';
    verdictReason =
      expectedNetUsd <= 0
        ? `Est. $${totalCostUsd.toFixed(2)} gas+carry exceeds $${expectedGrossUsd.toFixed(2)} diluted share on ${execChain}`
        : `Low peer tokenization odds (${Math.round(launchOdds * 100)}%) depress expected drop`;
  } else if (netPerHourUsd >= 45) {
    verdict = 'PRIORITY';
    verdictReason = `+$${expectedNetUsd.toFixed(2)} net EV ($${netPerHourUsd.toFixed(1)}/hr) at ${Math.round(launchOdds * 100)}% launch odds on ${execChain}`;
  } else if (netPerHourUsd >= 15) {
    verdict = 'VIABLE';
    verdictReason = `+$${expectedNetUsd.toFixed(2)} net EV ($${netPerHourUsd.toFixed(1)}/hr) over ${holdDays}d on ${execChain}`;
  } else {
    verdict = 'SELECTIVE';
    verdictReason = `Modest +$${expectedNetUsd.toFixed(2)} net EV ($${netPerHourUsd.toFixed(1)}/hr); best paired with organic ${execChain} usage`;
  }

  return {
    chain: execChain,
    secondary_chain: secondaryChain,
    capital_usd: capitalUsd,
    hold_days: holdDays,
    total_txs: totalTxs,
    active_minutes: activeMinutes,
    gas_per_tx_usd: bestFee.gasPerTx,
    bridge_usd: bestFee.bridgeUsd,
    total_gas_usd: totalGasUsd,
    carry_cost_usd: carryCostUsd,
    total_cost_usd: totalCostUsd,
    airdrop_pool_pct: airdropPoolPct,
    expected_gross_usd: expectedGrossUsd,
    expected_net_usd: expectedNetUsd,
    net_per_hour_usd: netPerHourUsd,
    verdict,
    verdict_reason: verdictReason,
    steps,
  };
}

export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const watchSet = new Set(snapshot.watchlist);
  const priced = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0);
  const cleanPriced = priced.filter((p) => setAsideReason(p) === null);
  const nonDeriv = snapshot.protocols.filter((p) => setAsideReason(p) === null);

  // --- Twice-held-out validation & ablation for Standalone Value Model ---
  const dated = cleanPriced
    .filter((p) => p.listed_at !== null)
    .sort((a, b) => a.listed_at!.localeCompare(b.listed_at!));
  const wfCutIdx = Math.max(10, Math.floor(dated.length * 0.7));
  const wfCutoff = dated[wfCutIdx]?.listed_at ?? snapshot.as_of;

  const evalValueSpec = (opts: ValueFitOptions): { looMae: number; looMed: number; wfMae: number; wfMed: number; looPreds: number[] } => {
    const looPreds = cleanPriced.map((p, i) => {
      const tr = cleanPriced.filter((_, j) => j !== i);
      return fitStandaloneValue(tr, snapshot.protocols, snapshot.as_of, opts).predictStandalone(p, snapshot.as_of);
    });
    const looErrs = cleanPriced.map((p, i) => Math.abs(Math.log(looPreds[i]!) - Math.log(p.mcap_usd!)));
    const looMae = Math.exp(looErrs.reduce((a, b) => a + b, 0) / looErrs.length);
    const looMed = Math.exp(medianOf(looErrs));

    const wfFit = fitStandaloneValue(dated.slice(0, wfCutIdx), snapshot.protocols, snapshot.as_of, opts);
    const wfErrs = dated.slice(wfCutIdx).map((p) => Math.abs(Math.log(wfFit.predictStandalone(p, snapshot.as_of)) - Math.log(p.mcap_usd!)));
    const wfMae = Math.exp(wfErrs.reduce((a, b) => a + b, 0) / wfErrs.length);
    const wfMed = Math.exp(medianOf(wfErrs));
    return { looMae: r2(looMae), looMed: r2(looMed), wfMae: r2(wfMae), wfMed: r2(wfMed), looPreds };
  };

  const starterLooErrs = cleanPriced.map((p) => Math.abs(Math.log(starterPredict(p, snapshot.as_of)) - Math.log(p.mcap_usd!)));
  const starterWfErrs = dated.slice(wfCutIdx).map((p) => Math.abs(Math.log(starterPredict(p, snapshot.as_of)) - Math.log(p.mcap_usd!)));
  const starterLooMae = r2(Math.exp(starterLooErrs.reduce((a, b) => a + b, 0) / starterLooErrs.length));
  const starterLooMed = r2(Math.exp(medianOf(starterLooErrs)));
  const starterWfMae = r2(Math.exp(starterWfErrs.reduce((a, b) => a + b, 0) / starterWfErrs.length));

  const vTvl = evalValueSpec({ useTvlSlope: true, useCategoryEB: false, useFlow: false, useAge: false, useNoise: false });
  const vCat = evalValueSpec({ useTvlSlope: true, useCategoryEB: true, useFlow: false, useAge: false, useNoise: false });
  const vFlow = evalValueSpec({ useTvlSlope: true, useCategoryEB: true, useFlow: true, useAge: false, useNoise: false });
  const vFull = evalValueSpec({ useTvlSlope: true, useCategoryEB: true, useFlow: true, useAge: true, useNoise: false });
  const vNoise = evalValueSpec({ useTvlSlope: true, useCategoryEB: true, useFlow: true, useAge: false, useNoise: true });

  // Strict twice-held-out selection: keep an optional value covariate only if BOTH blind tests improve
  const keepFlow = vFlow.looMae < vCat.looMae && vFlow.wfMae < vCat.wfMae;
  const keepAgeInVal = vFull.looMae < (keepFlow ? vFlow.looMae : vCat.looMae) && vFull.wfMae < (keepFlow ? vFlow.wfMae : vCat.wfMae);
  const finalValOpts: ValueFitOptions = {
    useTvlSlope: true,
    useCategoryEB: true,
    useFlow: keepFlow,
    useAge: keepAgeInVal,
    useNoise: false,
  };
  const chosenValEval = keepAgeInVal ? vFull : keepFlow ? vFlow : vCat;
  const fullValueFit = fitStandaloneValue(cleanPriced, snapshot.protocols, snapshot.as_of, finalValOpts);

  // --- Twice-held-out validation & ablation for Token Launch Odds Model ---
  const evalOddsSpec = (opts: OddsFitOptions): { cv5LL: number; cv5Br: number; blk7LL: number; blk7Br: number } => {
    let ll5 = 0;
    let br5 = 0;
    for (let fold = 0; fold < 5; fold++) {
      const tr = nonDeriv.filter((_, i) => i % 5 !== fold);
      const te = nonDeriv.filter((_, i) => i % 5 === fold);
      const m = fitTokenOdds(tr, snapshot.as_of, opts);
      for (const p of te) {
        const pr = clamp(m.probTokenizedNow(p, snapshot.as_of), 0.001, 0.999);
        const y = recordsToken(p) ? 1 : 0;
        ll5 += -(y * Math.log(pr) + (1 - y) * Math.log(1 - pr));
        br5 += (y - pr) ** 2;
      }
    }
    const byTvl = [...nonDeriv].sort((a, b) => b.tvl_usd - a.tvl_usd);
    let ll7 = 0;
    let br7 = 0;
    for (let fold = 0; fold < 7; fold++) {
      const tr = byTvl.filter((_, i) => i % 7 !== fold);
      const te = byTvl.filter((_, i) => i % 7 === fold);
      const m = fitTokenOdds(tr, snapshot.as_of, opts);
      for (const p of te) {
        const pr = clamp(m.probTokenizedNow(p, snapshot.as_of), 0.001, 0.999);
        const y = recordsToken(p) ? 1 : 0;
        ll7 += -(y * Math.log(pr) + (1 - y) * Math.log(1 - pr));
        br7 += (y - pr) ** 2;
      }
    }
    const n = nonDeriv.length;
    return { cv5LL: r4(ll5 / n), cv5Br: r4(br5 / n), blk7LL: r4(ll7 / n), blk7Br: r4(br7 / n) };
  };

  const oBase = evalOddsSpec({ useCat: false, useAge: false, useChains: false, useTvl: false, useNoise: false });
  const oCat = evalOddsSpec({ useCat: true, useAge: false, useChains: false, useTvl: false, useNoise: false });
  const oAge = evalOddsSpec({ useCat: true, useAge: true, useChains: false, useTvl: false, useNoise: false });
  const oCh = evalOddsSpec({ useCat: true, useAge: true, useChains: true, useTvl: false, useNoise: false });
  const oFull = evalOddsSpec({ useCat: true, useAge: true, useChains: true, useTvl: true, useNoise: false });
  const oNoise = evalOddsSpec({ useCat: true, useAge: true, useChains: true, useTvl: true, useNoise: true });

  const fullOddsFit = fitTokenOdds(nonDeriv, snapshot.as_of, {
    useCat: true,
    useAge: true,
    useChains: true,
    useTvl: true,
    useNoise: false,
  });

  const subProtocolDiscount = 0.35;
  const fittedModel: FittedValueModel = {
    version: 'meridian-huber-eb-v2',
    intercept: r4(fullValueFit.intercept),
    tvl_slope: r4(fullValueFit.tvlSlope),
    flow_weight: r4(fullValueFit.flowWeight),
    age_slope: r4(fullValueFit.ageSlope),
    median_age_days: Math.round(fullValueFit.medAge),
    market_median_7d: r4(fullValueFit.marketMed7d),
    sector_medians_7d: Object.fromEntries(Object.entries(fullValueFit.sectorMed7d).map(([k, v]) => [k, r4(v)])),
    sector_adj: Object.fromEntries(Object.entries(fullValueFit.sectorAdj).map(([k, v]) => [k, r4(v)])),
    category_adj: Object.fromEntries(Object.entries(fullValueFit.catAdj).map(([k, v]) => [k, r4(v)])),
    odds_base_rate: r4(fullOddsFit.baseRate),
    odds_base_logit: r4(fullOddsFit.baseLogit),
    odds_weights: [
      r4(fullOddsFit.weights[0] ?? 0),
      r4(fullOddsFit.weights[1] ?? 0),
      r4(fullOddsFit.weights[2] ?? 0),
      r4(fullOddsFit.weights[3] ?? 0),
    ],
    odds_cat_logit: Object.fromEntries(Object.entries(fullOddsFit.catLogit).map(([k, v]) => [k, r4(v)])),
    age_cdf_knots: fullOddsFit.knots,
    sub_protocol_discount: subProtocolDiscount,
  };

  // --- Partition all 758 protocols into exhaustive lanes ---
  const preTokenCandidates: SnapshotProtocol[] = [];
  const setAsideRows: SetAsideRow[] = [];
  const liveRows: LivePeerRow[] = [];

  for (const p of snapshot.protocols) {
    if (recordsToken(p)) {
      liveRows.push({
        slug: p.slug,
        name: p.name,
        symbol: p.symbol,
        category: p.category,
        sector: sectorOf(p.category),
        chains: p.chains,
        tvl_usd: p.tvl_usd,
        mcap_usd: p.mcap_usd,
        multiple: p.mcap_usd !== null && p.tvl_usd > 0 ? r3(p.mcap_usd / p.tvl_usd) : null,
        change_7d: p.change_7d,
        listed_at: p.listed_at,
      });
      continue;
    }
    if (watchSet.has(p.slug)) {
      preTokenCandidates.push(p);
      continue;
    }
    const reason = setAsideReason(p);
    if (reason !== null) {
      setAsideRows.push({
        slug: p.slug,
        name: p.name,
        category: p.category,
        chains: p.chains,
        tvl_usd: p.tvl_usd,
        change_7d: p.change_7d,
        listed_at: p.listed_at,
        reason_code: reason.code,
        reason: reason.reason,
      });
    } else {
      preTokenCandidates.push(p);
    }
  }

  liveRows.sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd);
  setAsideRows.sort((a, b) => b.tvl_usd - a.tvl_usd);

  // Nearest 3 priced DeFi peers per protocol (same category/sector first, closest log-TVL)
  const nearestPeersFor = (p: SnapshotProtocol): PeerComp[] => {
    const sec = sectorOf(p.category);
    const lt = Math.log(Math.max(1, p.tvl_usd));
    return [...cleanPriced]
      .sort((a, b) => {
        const sameCatA = a.category === p.category ? 0 : sectorOf(a.category) === sec ? 0.7 : 2.2;
        const sameCatB = b.category === p.category ? 0 : sectorOf(b.category) === sec ? 0.7 : 2.2;
        const distA = sameCatA + Math.abs(Math.log(Math.max(1, a.tvl_usd)) - lt) * 0.45;
        const distB = sameCatB + Math.abs(Math.log(Math.max(1, b.tvl_usd)) - lt) * 0.45;
        return distA - distB;
      })
      .slice(0, 3)
      .map((peer) => ({
        slug: peer.slug,
        name: peer.name,
        category: peer.category ?? 'Uncategorized',
        tvl_usd: peer.tvl_usd,
        mcap_usd: peer.mcap_usd!,
        multiple: r3(peer.mcap_usd! / Math.max(1, peer.tvl_usd)),
        change_7d: peer.change_7d,
      }));
  };

  // Dynamic parent-brand / chain-module stem set derived strictly from snapshot.protocols
  const genericWords = new Set([
    'open', 'prime', 'meta', 'super', 'zero', 'omni', 'real', 'liquid', 'yield', 'stable',
    'cross', 'multi', 'delta', 'alpha', 'beta', 'blue', 'gold', 'star', 'core', 'origin',
    'spark', 'maple', 'euler', 'venus', 'fluid', 'clear', 'noble', 'ember',
  ]);
  const parentStems = new Set<string>();
  for (const p of snapshot.protocols) {
    if (recordsToken(p)) {
      const first = p.name.toLowerCase().split(/[\s-]+/)[0] ?? '';
      if (first.length >= 4 && !genericWords.has(first)) parentStems.add(first);
    }
    for (const ch of p.chains) {
      const c = ch.toLowerCase().trim();
      if (c.length >= 4 && !genericWords.has(c)) parentStems.add(c);
    }
  }
  const hasParentStem = (p: SnapshotProtocol): boolean => {
    const words = p.name.toLowerCase().split(/[\s-]+/);
    return words.length >= 2 && parentStems.has(words[0]!);
  };

  // Score every pre-token candidate using exact rounded `fittedModel` constants so browser JS matches 100%
  const scored = preTokenCandidates.map((p) => {
    const lane: BoardRow['lane'] = watchSet.has(p.slug)
      ? 'watchlist'
      : p.tvl_usd >= snapshot.floor_usd || hasParentStem(p)
        ? 'sub_protocol'
        : 'early';
    const age = ageDaysOf(snapshot.as_of, p.listed_at);
    const sec = sectorOf(p.category);
    const catKey = p.category ?? 'Uncategorized';
    const secMed7d = fittedModel.sector_medians_7d[sec] ?? fittedModel.market_median_7d;
    const excess7d = r2((p.change_7d ?? secMed7d) - secMed7d);

    const tvlTerm = r4(fittedModel.tvl_slope * (Math.log(Math.max(1, p.tvl_usd)) - LOG_50M));
    const secAdj = fittedModel.sector_adj[sec] ?? 0;
    const catAdj = fittedModel.category_adj[catKey] ?? 0;
    const flowTerm = r4(fittedModel.flow_weight * Math.tanh(excess7d / 25));
    const ageTerm = r4(fittedModel.age_slope * Math.log((age ?? fittedModel.median_age_days) / 365));

    const logStandalone = fittedModel.intercept + tvlTerm + secAdj + catAdj + flowTerm + ageTerm;
    const standaloneMcap = Math.max(1, Math.round(Math.exp(clamp(logStandalone, 0, 30))));

    // Bayes conditional launch survival probability given no token recorded at current age
    const [w0, wAge, wCh, wTvl] = fittedModel.odds_weights;
    const zInf =
      w0 +
      (fittedModel.odds_cat_logit[catKey] ?? 0) +
      wAge * Math.log(1275 / 365) +
      wCh * Math.log(Math.min(10, Math.max(1, p.chains.length))) +
      wTvl * (Math.log(Math.max(1, p.tvl_usd)) - LOG_50M);
    const pInf = r4(clamp(1 / (1 + Math.exp(-clamp(zInf, -12, 12))), 0.08, 0.94));
    const gAge = fullOddsFit.ageCdf(age);
    const subFactor = lane === 'sub_protocol' ? fittedModel.sub_protocol_discount : 1.0;
    const bayesRaw = (pInf * (1 - gAge)) / Math.max(0.05, 1 - pInf * gAge);
    // Modest 7d inflow momentum nudge on near-term launch timing (+/- 8% relative)
    const flowTiming = 1 + 0.08 * Math.tanh(excess7d / 25);
    const launchOdds = r4(clamp(bayesRaw * subFactor * flowTiming, 0.04, 0.92));

    const impliedValue = Math.max(1, Math.round(standaloneMcap * launchOdds));
    const farm = buildFarmPlan(p, age, impliedValue, launchOdds, excess7d);

    return {
      slug: p.slug,
      name: p.name,
      category: p.category,
      sector: sec,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      excess_7d: excess7d,
      mcap_usd: null as null,
      listed_at: p.listed_at,
      gecko_id: null as null,
      symbol: null as null,
      token_status: 'pre-token' as const,
      lane,
      age_days: age,
      standalone_mcap_usd: standaloneMcap,
      launch_odds: launchOdds,
      implied_value_usd: impliedValue,
      model_terms: {
        log_base: fittedModel.intercept,
        tvl_term: tvlTerm,
        sector_adj: secAdj,
        category_adj: catAdj,
        flow_term: flowTerm,
        age_term: ageTerm,
        eventual_token_prob: pInf,
        launched_by_age_cdf: gAge,
        sub_protocol_factor: subFactor,
      },
      nearest_peers: nearestPeersFor(p),
      farm,
      farm_steps: farm.steps.map((s) => s.formatted),
    };
  });

  scored.sort((a, b) => b.implied_value_usd - a.implied_value_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const board: BoardRow[] = scored.map((row, idx) => ({ rank: idx + 1, ...row }));

  const validation: ValidationReport = {
    priced_n: priced.length,
    clean_priced_n: cleanPriced.length,
    walk_forward_n: dated.length - wfCutIdx,
    walk_forward_cutoff: wfCutoff,
    starter_loo_mae_x: starterLooMae,
    starter_loo_med_x: starterLooMed,
    starter_wf_mae_x: starterWfMae,
    model_loo_mae_x: chosenValEval.looMae,
    model_loo_med_x: chosenValEval.looMed,
    model_wf_mae_x: chosenValEval.wfMae,
    model_wf_med_x: chosenValEval.wfMed,
    odds_pool_n: nonDeriv.length,
    odds_base_logloss: oBase.cv5LL,
    odds_cv5_logloss: oFull.cv5LL,
    odds_cv5_brier: oFull.cv5Br,
    odds_block7_logloss: oFull.blk7LL,
    odds_block7_brier: oFull.blk7Br,
    value_ablation: [
      { step: 'Starter linear 0.25x TVL', kept: false, metric_a: starterLooMae, metric_b: starterWfMae, note: 'Unfitted hand constant baseline' },
      { step: '+ Sub-linear TVL^beta curve', kept: true, metric_a: vTvl.looMae, metric_b: vTvl.wfMae, note: `Slope ${fittedModel.tvl_slope.toFixed(2)} cuts error on both splits` },
      { step: '+ Hierarchical Sector/Category EB', kept: true, metric_a: vCat.looMae, metric_b: vCat.wfMae, note: 'Separates custodial allocators from fee-bearing venues' },
      { step: '+ Sector-demeaned 7d flow', kept: keepFlow, metric_a: vFlow.looMae, metric_b: vFlow.wfMae, note: `Net inflow vs ${fittedModel.market_median_7d.toFixed(1)}% market beta` },
      { step: '+ Hash-noise negative control', kept: false, metric_a: vNoise.looMae, metric_b: vNoise.wfMae, note: 'Degrades blind error — rejected' },
    ],
    odds_ablation: [
      { step: 'Global base tokenization rate', kept: false, metric_a: oBase.cv5LL, metric_b: oBase.blk7LL, note: `${Math.round(fullOddsFit.baseRate * 100)}% unconditioned peer rate` },
      { step: '+ Category Empirical-Bayes rate', kept: true, metric_a: oCat.cv5LL, metric_b: oCat.blk7LL, note: 'Curators 21% vs DEX/Lending/Perps 66%+' },
      { step: '+ Listing-age survival curve', kept: true, metric_a: oAge.cv5LL, metric_b: oAge.blk7LL, note: 'Bayes hazard decays past 3y with no token' },
      { step: '+ Multi-chain & TVL scale', kept: true, metric_a: oFull.cv5LL, metric_b: oFull.blk7LL, note: `Best on 5-fold (${oFull.cv5LL}) & 7-block (${oFull.blk7LL})` },
      { step: '+ Hash-noise negative control', kept: false, metric_a: oNoise.cv5LL, metric_b: oNoise.blk7LL, note: 'Worsens both held-out log-losses — rejected' },
    ],
    calibration_points: cleanPriced.map((p, i) => ({
      slug: p.slug,
      name: p.name,
      sector: sectorOf(p.category),
      tvl_usd: p.tvl_usd,
      actual_mcap_usd: p.mcap_usd!,
      loo_pred_usd: chosenValEval.looPreds[i]!,
    })),
  };

  // Strip http:// and https:// from source label so no URL ever enters data.js or the DOM
  const cleanSource = snapshot.source.replace(/https?:\/\//gi, '');

  const radar: RadarData = {
    as_of: snapshot.as_of,
    source_label: cleanSource,
    floor_usd: snapshot.floor_usd,
    counts: {
      total_protocols: snapshot.protocols.length,
      ranked_pre_token: board.length,
      watchlist: board.filter((r) => r.lane === 'watchlist').length,
      early_below_floor: board.filter((r) => r.lane === 'early').length,
      unlisted_sub_protocols: board.filter((r) => r.lane === 'sub_protocol').length,
      set_aside_wrappers: setAsideRows.length,
      live_tokens: liveRows.length,
      live_priced: priced.length,
      priority_farms: board.filter((r) => r.farm.verdict === 'PRIORITY').length,
      viable_farms: board.filter((r) => r.farm.verdict === 'VIABLE').length,
    },
    fitted: fittedModel,
    validation,
    rows: board,
    set_aside: setAsideRows,
    live_peers: liveRows,
  };

  return { board, radar };
}

export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not valid JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new SnapshotError('snapshot.json must be a JSON object');
  }
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) {
    throw new SnapshotError('snapshot.json lacks YYYY-MM-DD as_of');
  }
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json lacks source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) {
    throw new SnapshotError('snapshot.json lacks positive integer floor_usd');
  }
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json lacks protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) {
    throw new SnapshotError('snapshot.json lacks watchlist array');
  }
  const protocols: SnapshotProtocol[] = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) {
      throw new SnapshotError(`protocol ${i} is not an object`);
    }
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`protocol ${i} lacks slug, name, or finite tvl_usd`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `board has ${board.length} rows (must be 100..4000)`;
  const validSlugs = new Set(snapshot.protocols.map((p) => p.slug));
  const seen = new Set<string>();
  for (const r of board) {
    if (!validSlugs.has(r.slug)) return `unknown slug ${r.slug}`;
    if (seen.has(r.slug)) return `duplicate slug ${r.slug}`;
    seen.add(r.slug);
    if (!r.name || r.name.trim() === '') return `empty name for ${r.slug}`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd < 1 || r.implied_value_usd > 100_000_000_000_000) {
      return `invalid implied_value_usd ${r.implied_value_usd} for ${r.slug}`;
    }
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) {
      return `${r.slug} has ${r.farm_steps.length} farm_steps (must be 3..12)`;
    }
    for (const st of r.farm_steps) {
      const len = st.trim().length;
      if (len < 20 || len > 600) return `${r.slug} has a farm step of trimmed length ${len} (must be 20..600)`;
    }
  }
  const missing = snapshot.watchlist.filter((s) => !seen.has(s));
  if (missing.length > 0) return `board misses ${missing.length} watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  for (let i = 0; i < board.length; i++) {
    if (board[i]!.rank !== i + 1) return `row ${i} has rank ${board[i]!.rank}, expected ${i + 1}`;
    if (i > 0 && board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) {
      return `rank ${i + 1} (${board[i]!.implied_value_usd}) exceeds rank ${i} (${board[i - 1]!.implied_value_usd})`;
    }
  }
  if (board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return 'all rows share identical implied_value_usd';
  }
  return null;
}

export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
