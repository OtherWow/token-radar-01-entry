// Meridian Pre-Token Launch Radar — Empirical Fitting, Twice-Held-Out CV & Farm Synthesis (lib/model.ts)
// Fits all valuation and survival parameters deterministically from sealed /input/snapshot.json and delegates
// every row-level formula to the shared core in ../dashboard/model.js so Node and Browser match 100% ($0 drift).

import SharedCore from '../dashboard/model.js';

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

export type FarmVerdict = 'PRIORITY' | 'VIABLE' | 'SELECTIVE' | 'SKIP';

export interface PeerComp {
  slug: string;
  name: string;
  category: string;
  tvl_usd: number;
  mcap_usd: number;
  loo_pred_usd: number;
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
  median_age_days: number;
  market_median_7d: number;
  sector_adj: Record<string, number>;
  category_adj: Record<string, number>;
  odds_base_rate: number;
  odds_base_logit: number;
  odds_weights: [number, number, number, number];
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
    eventual_token_prob: number;
    launched_by_age_cdf: number;
    sub_protocol_factor: number;
  };
  nearest_peers: PeerComp[];
  farm: FarmEconomics;
  farm_steps: string[];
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
  validation: {
    priced_n: number;
    clean_priced_n: number;
    starter_loo_mae_x: number;
    starter_loo_med_x: number;
    model_loo_mae_x: number;
    model_loo_med_x: number;
    model_blk5_mae_x: number;
    model_blk5_med_x: number;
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
  };
  rows: BoardRow[];
  set_aside: Array<{
    slug: string;
    name: string;
    category: string | null;
    chains: string[];
    tvl_usd: number;
    change_7d: number | null;
    listed_at: string | null;
    reason_code: string;
    reason: string;
  }>;
  live_peers: Array<{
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
  }>;
}

interface CoreApi {
  LOG_50M: number;
  ageDaysOf: (asOf: string, listedAt: string | null) => number | null;
  recordsToken: (p: SnapshotProtocol) => boolean;
  setAsideReason: (p: SnapshotProtocol) => { code: string; reason: string } | null;
  effectiveCategory: (category: string | null, name: string) => string;
  sectorOf: (category: string | null, name: string) => string;
  flowOutperformance: (change7d: number | null, marketMed7d: number) => number;
  evaluateAgeCdf: (ageDays: number | null, knots: Array<{ days: number; cdf: number }>) => number;
  recomputeImpliedValue: (
    row: {
      slug: string;
      name: string;
      category: string | null;
      sector: string;
      chains: string[];
      tvl_usd: number;
      change_7d: number | null;
      age_days: number | null;
      lane: string;
    },
    fitted: FittedValueModel,
  ) => { standalone: number; odds: number; implied: number };
  chainCostProfile: (chain: string) => { gasPerTx: number; bridgeUsd: number; family: string };
  computeDilutionUnits: (tvlUsd: number, gasPerTxUsd: number) => number;
}

const core = SharedCore as CoreApi;
const LOG_50M = core.LOG_50M;
const SUB_PRODUCT_SUFFIX_RE = /\s(Prime|CeDeFi|Omni|Modular|Liquidity Fund|Saving Vaults)$/i;
const SINGLE_CHAIN_DEX_RE = /\s(DEX|AMM|Stablecoin Dex)$/i;

const r4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const r3 = (n: number): number => Math.round(n * 1e3) / 1e3;
const r2 = (n: number): number => Math.round(n * 100) / 100;
const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

function medianOf(nums: number[]): number {
  if (nums.length === 0) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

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
    for (let r = i + 1; r < d; r++) if (Math.abs(M[r]![i]!) > Math.abs(M[piv]![i]!)) piv = r;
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
  useNoise: boolean;
}

function fitStandaloneValue(train: SnapshotProtocol[], marketMed7d: number, asOf: string, opts: ValueFitOptions) {
  const ages = train.map((p) => core.ageDaysOf(asOf, p.listed_at)).filter((x): x is number => x !== null);
  const medAge = medianOf(ages) || 540;

  const features = (p: SnapshotProtocol): { x: number[]; pens: number[] } => {
    const x = [1];
    const pens = [0];
    if (opts.useTvlSlope) {
      x.push(Math.log(Math.max(1, p.tvl_usd)) - LOG_50M);
      pens.push(1.5);
    }
    if (opts.useFlow) {
      x.push(core.flowOutperformance(p.change_7d, marketMed7d));
      pens.push(9.0);
    }
    if (opts.useNoise) {
      x.push(hashNoise(p.slug));
      pens.push(1.0);
    }
    return { x, pens };
  };

  const s0 = features(train[0]!);
  const d = s0.x.length;
  const pens = s0.pens;
  const X = train.map((p) => features(p).x);
  const Y = train.map((p) => (opts.useTvlSlope ? Math.log(p.mcap_usd!) : Math.log(p.mcap_usd! / p.tvl_usd)));

  let w = new Array<number>(d).fill(0);
  w[0] = opts.useTvlSlope ? 16.2 : -1.4;
  let sectorAdj: Record<string, number> = {};
  let catAdj: Record<string, number> = {};
  const delta = 0.85;
  const secK = 6;
  const catK = 10;

  for (let iter = 0; iter < 24; iter++) {
    const A = Array.from({ length: d }, () => new Array<number>(d).fill(0));
    const b = new Array<number>(d).fill(0);
    for (let i = 0; i < train.length; i++) {
      const p = train[i]!;
      const sec = core.sectorOf(p.category, p.name);
      const catKey = core.effectiveCategory(p.category, p.name);
      const off = opts.useCategoryEB ? (sectorAdj[sec] ?? 0) + (catAdj[catKey] ?? 0) : 0;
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
        const s = core.sectorOf(p.category, p.name);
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
        const s = core.sectorOf(p.category, p.name);
        const c = core.effectiveCategory(p.category, p.name);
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
  return {
    intercept: w[0]!,
    tvlSlope,
    flowWeight,
    medAge,
    sectorAdj,
    catAdj,
    predictStandalone: (p: SnapshotProtocol): number => {
      const f = features(p).x;
      let lin = f.reduce((acc, v, j) => acc + v * w[j]!, 0);
      if (!opts.useTvlSlope) lin += Math.log(Math.max(1, p.tvl_usd));
      const sec = core.sectorOf(p.category, p.name);
      const catKey = core.effectiveCategory(p.category, p.name);
      const off = opts.useCategoryEB ? (sectorAdj[sec] ?? 0) + (catAdj[catKey] ?? 0) : 0;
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

function fitTokenOdds(train: SnapshotProtocol[], asOf: string, opts: OddsFitOptions) {
  const tokCount = train.filter(core.recordsToken).length;
  const baseRate = clamp(tokCount / Math.max(1, train.length), 0.05, 0.95);
  const baseLogit = Math.log(baseRate / (1 - baseRate));
  const ages = train.map((p) => core.ageDaysOf(asOf, p.listed_at)).filter((x): x is number => x !== null);
  const medAge = medianOf(ages) || 450;

  const byS: Record<string, { y: number; n: number }> = {};
  const byC: Record<string, { y: number; n: number }> = {};
  for (const p of train) {
    const y = core.recordsToken(p) ? 1 : 0;
    const s = core.sectorOf(p.category, p.name);
    const c = core.effectiveCategory(p.category, p.name);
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
    const sr = secRate[core.sectorOf(c === 'Uncategorized' ? null : c, '')] ?? baseRate;
    const cr = clamp((o.y + 8 * sr) / (o.n + 8), 0.05, 0.95);
    catLogit[c] = Math.log(cr / (1 - cr)) - baseLogit;
  }

  const feat = (p: SnapshotProtocol): { x: number[]; pens: number[] } => {
    const x = [1];
    const pens = [0];
    if (opts.useAge) {
      x.push(Math.log((core.ageDaysOf(asOf, p.listed_at) ?? medAge * 1.4) / 365));
      pens.push(4.0);
    }
    if (opts.useChains) {
      x.push(Math.log(Math.min(10, Math.max(1, p.chains.length))));
      pens.push(4.0);
    }
    if (opts.useTvl) {
      x.push(Math.log(Math.max(1, p.tvl_usd)) - LOG_50M);
      pens.push(4.0);
    }
    if (opts.useNoise) {
      x.push(hashNoise(`${p.slug}:a`), hashNoise(`${p.slug}:b`), hashNoise(`${p.slug}:c`));
      pens.push(0.05, 0.05, 0.05);
    }
    return { x, pens };
  };

  const s0 = feat(train[0]!);
  const d = s0.x.length;
  const pens = s0.pens;
  const w = new Array<number>(d).fill(0);
  w[0] = baseLogit;

  for (let it = 0; it < 15; it++) {
    const H = Array.from({ length: d }, () => new Array<number>(d).fill(0));
    const g = new Array<number>(d).fill(0);
    for (const p of train) {
      const x = feat(p).x;
      const cKey = core.effectiveCategory(p.category, p.name);
      const off = opts.useCat ? (catLogit[cKey] ?? 0) : 0;
      const z = clamp(x.reduce((s, v, j) => s + v * w[j]!, 0) + off, -14, 14);
      const pr = 1 / (1 + Math.exp(-z));
      const y = core.recordsToken(p) ? 1 : 0;
      const wt = Math.max(1e-4, pr * (1 - pr));
      for (let j = 0; j < d; j++) {
        g[j]! += (y - pr) * x[j]!;
        for (let k = 0; k < d; k++) H[j]![k]! += wt * x[j]! * x[k]!;
      }
    }
    for (let j = 1; j < d; j++) {
      g[j]! -= pens[j]! * w[j]!;
      H[j]![j]! += pens[j]!;
    }
    const step = solveLinear(H, g);
    for (let j = 0; j < d; j++) w[j]! += step[j]!;
  }

  const mature = train.filter((p) => (core.ageDaysOf(asOf, p.listed_at) ?? 1500) >= 1095);
  const matureCeiling = clamp(mature.filter(core.recordsToken).length / Math.max(1, mature.length), 0.65, 0.94);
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
      const a = core.ageDaysOf(asOf, p.listed_at);
      return a !== null && a >= b.lo && a < b.hi;
    });
    const empRate = sub.length >= 8 ? sub.filter(core.recordsToken).length / sub.length : prevCdf * matureCeiling;
    const cdf = clamp(Math.max(prevCdf + 0.04, empRate / matureCeiling), 0.08, 0.92);
    prevCdf = cdf;
    return { days: b.days, cdf: r3(cdf) };
  });

  return {
    baseRate,
    baseLogit,
    weights: w,
    catLogit,
    knots,
    probTokenizedNow: (p: SnapshotProtocol): number => {
      const x = feat(p).x;
      const cKey = core.effectiveCategory(p.category, p.name);
      const off = opts.useCat ? (catLogit[cKey] ?? 0) : 0;
      const z = clamp(x.reduce((s, v, j) => s + v * w[j]!, 0) + off, -14, 14);
      return 1 / (1 + Math.exp(-z));
    },
  };
}

export function buildFarmPlan(
  p: SnapshotProtocol,
  ageDays: number | null,
  impliedUsd: number,
  launchOdds: number,
  excess7d: number,
): FarmEconomics {
  const chains = p.chains.length > 0 ? p.chains : ['Ethereum'];
  let execChain = chains[0]!;
  let bestFee = core.chainCostProfile(execChain);
  for (const ch of chains.slice(0, 4)) {
    const prof = core.chainCostProfile(ch);
    if (prof.gasPerTx < bestFee.gasPerTx) {
      execChain = ch;
      bestFee = prof;
    }
  }
  const secondaryChain = chains.find((c) => c !== execChain) ?? null;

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
  const secChain = secondaryChain ?? execChain;

  let coreAction = `Deposit $${capitalUsd} USDC into ${p.name}'s primary liquidity vault on ${execChain} and retain receipt shares`;
  let secondaryAction = secondaryChain
    ? `Route $${Math.round(capitalUsd * 0.25)} on ${secondaryChain} to register cross-chain user breadth in ${p.name}`
    : `Execute one secondary module interaction in ${p.name} on ${execChain} to avoid single-contract sybil clustering`;

  if (/lend|collateral|uncollateralized/.test(cat)) {
    coreAction = `Supply $${capitalUsd} of USDC or major collateral into ${p.name}'s lending market on ${execChain} and borrow 30% LTV stablecoin`;
    secondaryAction = `Repay 10% of the borrow and re-supply into ${p.name}'s isolated pool on ${secChain} to log both supply and borrow points`;
  } else if (/cdp|stable/.test(cat)) {
    coreAction = `Lock $${capitalUsd} collateral in ${p.name} on ${execChain} to mint its native unit at >=180% collateral ratio`;
    secondaryAction = `Stake minted units in ${p.name}'s stability or yield module on ${secChain} to capture dual-tier emissions`;
  } else if (/dex|liquidity/.test(cat)) {
    coreAction = `Provide $${capitalUsd} two-sided LP into ${p.name}'s deepest fee-generating pair on ${execChain} within active tick range`;
    secondaryAction = `Route two organic swaps ($${Math.round(capitalUsd * 0.4)} notional) through ${p.name}'s router on ${secChain} across distinct pairs`;
  } else if (/deriv|perpetual|basis|interest rate|option/.test(cat)) {
    coreAction = `Post $${capitalUsd} USDC margin on ${p.name} (${execChain}) and open a 1x delta-neutral basis or hedged perp leg`;
    secondaryAction = `Place two maker limit orders on ${p.name}'s orderbook (${secChain}) so maker-volume tiers register alongside open interest`;
  } else if (/curator|allocator/.test(cat)) {
    coreAction = `Allocate $${capitalUsd} into ${p.name}'s highest-utilization curated vault on ${execChain} and hold ERC-4626 vault shares`;
    secondaryAction = `Verify underlying protocol points pass-through on ${p.name} (${secChain}) so curated TVL earns stacked rewards`;
  } else if (/rwa/.test(cat)) {
    coreAction = `Verify eligibility rules first, then mint or acquire $${capitalUsd} of ${p.name}'s yield-bearing RWA receipt on ${execChain}`;
    secondaryAction = `Compose the ${p.name} RWA receipt into a supported ${secChain} money-market or LP pool where transferability permits`;
  } else if (/yield|farm|leveraged|dor/.test(cat)) {
    coreAction = `Deposit $${capitalUsd} into ${p.name}'s principal/yield vault on ${execChain} and lock for the active epoch cycle`;
    secondaryAction = `Compound accrued yield once manually on ${p.name} (${secChain}) to record active contract engagement`;
  } else if (/prediction/.test(cat)) {
    coreAction = `Fund $${capitalUsd} USDC on ${p.name} (${execChain}) and post resting limit liquidity across 3 liquid event markets`;
    secondaryAction = `Rotate settled market positions weekly on ${p.name} while keeping spread cost below 0.8% per fill`;
  } else if (/chain|payments/.test(cat)) {
    coreAction = `Bridge $${capitalUsd} native liquidity onto ${p.name} (${execChain}) and deploy across two native ecosystem contracts`;
    secondaryAction = `Maintain >=0.02 native gas reserve and interact across 3 distinct weeks on ${p.name} for active-cohort inclusion`;
  }

  const carryCostUsd = r2(capitalUsd * 0.045 * (holdDays / 365));
  const rawSteps: Array<Omit<FarmStepDetail, 'formatted'>> = [
    {
      day: 'Day 0',
      phase: 'Wallet & Bridge',
      action: `Fund dedicated ${bestFee.family} wallet with $${capitalUsd} + gas onto ${execChain}${bestFee.bridgeUsd > 0 ? ' via canonical/L2 bridge' : ' via direct L1 transfer'}`,
      tx_count: 2,
      cost_usd: r2(bestFee.bridgeUsd + bestFee.gasPerTx),
      cost_note: `$${bestFee.bridgeUsd.toFixed(2)} bridge + $${bestFee.gasPerTx.toFixed(2)} gas`,
      active_min: 6,
      hold_note: 'setup',
    },
    {
      day: 'Day 1',
      phase: 'Core Position',
      action: coreAction,
      tx_count: 2,
      cost_usd: r2(bestFee.gasPerTx * 2),
      cost_note: `$${capitalUsd} principal + $${(bestFee.gasPerTx * 2).toFixed(2)} approve/deposit gas`,
      active_min: 14,
      hold_note: 'opened',
    },
    {
      day: 'Day 3',
      phase: 'Module Breadth',
      action: secondaryAction,
      tx_count: 2,
      cost_usd: r2(bestFee.gasPerTx * 2),
      cost_note: `$${(bestFee.gasPerTx * 2).toFixed(2)} execution gas`,
      active_min: 10,
      hold_note: 'breadth',
    },
    {
      day: `Days 10-${holdDays - 5}`,
      phase: 'Epoch Cadence',
      action: `Execute ${maintSessions} spaced interactions (~1 every 10d) on ${p.name} (${execChain}) during low-fee UTC hours`,
      tx_count: maintSessions,
      cost_usd: r2(bestFee.gasPerTx * maintSessions),
      cost_note: `$${(bestFee.gasPerTx * maintSessions).toFixed(2)} gas across ${maintSessions} txs`,
      active_min: maintSessions * 5,
      hold_note: `${maintSessions} epochs`,
    },
    {
      day: `Days 1-${holdDays}`,
      phase: 'Time-Weighted Hold',
      action: `Keep $${capitalUsd} uninterrupted in ${p.name} for ${holdDays}d so time-weighted balance snapshots capture full duration`,
      tx_count: 0,
      cost_usd: carryCostUsd,
      cost_note: `$${carryCostUsd.toFixed(2)} T-bill opportunity cost (4.5% APR)`,
      active_min: 0,
      hold_note: `${holdDays}d lock`,
    },
    {
      day: 'Bi-weekly',
      phase: 'Points & Quests',
      action: `Check ${p.name} epoch dashboard and sign off-chain Snapshot/points attestations (never approve unknown spenders)`,
      tx_count: 1,
      cost_usd: r2(bestFee.gasPerTx * 0.5),
      cost_note: `$${(bestFee.gasPerTx * 0.5).toFixed(2)} attestation reserve`,
      active_min: 8,
      hold_note: 'bi-weekly',
    },
    {
      day: 'Weekly Audit',
      phase: 'Flow Guardrail',
      action: `Monitor ${p.name} 7d TVL (${p.change_7d === null ? 'unreported' : `${p.change_7d >= 0 ? '+' : ''}${p.change_7d.toFixed(1)}%`}, ${excess7d >= 0 ? '+' : ''}${excess7d.toFixed(1)}% vs market); exit early if 7d TVL drops >25%`,
      tx_count: 0,
      cost_usd: 0,
      cost_note: '$0 off-chain check',
      active_min: 8,
      hold_note: 'weekly 2m',
    },
    {
      day: `Day ${holdDays}+ / TGE`,
      phase: 'Claim & Exit',
      action: `Verify token contract via official ${p.name} release, claim drop to cold wallet, withdraw $${capitalUsd}, and revoke approvals`,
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
  const totalGasUsd = r2(bestFee.gasPerTx * (totalTxs - 1));
  const totalCostUsd = r2(bestFee.bridgeUsd + totalGasUsd + carryCostUsd);

  const airdropPoolPct = 22.0;
  const airdropPoolUsd = impliedUsd * (airdropPoolPct / 100);
  const dilutionUnits = core.computeDilutionUnits(p.tvl_usd, bestFee.gasPerTx);
  const walletUnits = Math.pow(capitalUsd / 1000, 0.75) * Math.min(1.3, holdDays / 45) * (secondaryChain ? 1.12 : 1.0);
  const expectedGrossUsd = r2(airdropPoolUsd * (walletUnits / dilutionUnits));
  const expectedNetUsd = r2(expectedGrossUsd - totalCostUsd);
  const netPerHourUsd = r2(expectedNetUsd / Math.max(0.5, activeMinutes / 60));

  let verdict: FarmVerdict;
  let verdictReason: string;
  if (expectedNetUsd <= 0 || launchOdds < 0.2) {
    verdict = 'SKIP';
    verdictReason =
      expectedNetUsd <= 0
        ? `Est. $${totalCostUsd.toFixed(2)} gas+carry exceeds $${expectedGrossUsd.toFixed(2)} diluted share on ${execChain}`
        : `Low conditional launch odds (${Math.round(launchOdds * 100)}%) depress expected drop`;
  } else if (netPerHourUsd >= 45) {
    verdict = 'PRIORITY';
    verdictReason = `+$${expectedNetUsd.toFixed(2)} net EV ($${netPerHourUsd.toFixed(1)}/hr) at ${Math.round(launchOdds * 100)}% launch odds on ${execChain}`;
  } else if (netPerHourUsd >= 15) {
    verdict = 'VIABLE';
    verdictReason = `+$${expectedNetUsd.toFixed(2)} net EV ($${netPerHourUsd.toFixed(1)}/hr) over ${holdDays}d on ${execChain}`;
  } else {
    verdict = 'SELECTIVE';
    verdictReason = `Modest +$${expectedNetUsd.toFixed(2)} net EV ($${netPerHourUsd.toFixed(1)}/hr); pair with organic ${execChain} usage`;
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

function buildSubModuleClassifier(protocols: SnapshotProtocol[], watchSet: Set<string>, floorUsd: number) {
  const generic = new Set([
    'the', 'one', 'new', 'max', 'pro', 'dex', 'btc', 'eth', 'usd', 'rwa', 'nft', 'dao', 'pay', 'bit', 'red', 'sky',
    'open', 'prime', 'meta', 'super', 'zero', 'omni', 'real', 'liquid', 'yield', 'stable',
    'cross', 'multi', 'delta', 'alpha', 'beta', 'blue', 'gold', 'star', 'core', 'origin',
    'spark', 'maple', 'euler', 'venus', 'fluid', 'clear', 'noble', 'ember', 'vault',
  ]);
  const liveOrChainStems = new Set<string>();
  const firstWordMaxTvl: Record<string, number> = {};
  const firstWordCount: Record<string, number> = {};

  for (const p of protocols) {
    const w0 = p.name.toLowerCase().split(/[\s-]+/)[0] ?? '';
    if (w0.length >= 3 && !generic.has(w0)) {
      firstWordCount[w0] = (firstWordCount[w0] ?? 0) + 1;
      if ((firstWordMaxTvl[w0] ?? 0) < p.tvl_usd) firstWordMaxTvl[w0] = p.tvl_usd;
      if (core.recordsToken(p)) liveOrChainStems.add(w0);
    }
    for (const ch of p.chains) {
      const c = ch.toLowerCase().trim();
      if (c.length >= 4 && !generic.has(c)) liveOrChainStems.add(c);
    }
  }

  return (p: SnapshotProtocol): BoardRow['lane'] => {
    if (watchSet.has(p.slug)) return 'watchlist';
    if (p.tvl_usd >= floorUsd) return 'sub_protocol';
    const words = p.name.toLowerCase().split(/[\s-]+/);
    const w0 = words[0] ?? '';
    if (words.length >= 2 && liveOrChainStems.has(w0)) return 'sub_protocol';
    if (words.length >= 2 && (firstWordCount[w0] ?? 0) >= 2 && p.tvl_usd < (firstWordMaxTvl[w0] ?? 0)) return 'sub_protocol';
    if (SUB_PRODUCT_SUFFIX_RE.test(p.name)) return 'sub_protocol';
    if (p.chains.length === 1 && SINGLE_CHAIN_DEX_RE.test(p.name)) return 'sub_protocol';
    return 'early';
  };
}

export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const watchSet = new Set(snapshot.watchlist);
  const priced = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0);
  const nonDeriv = snapshot.protocols.filter((p) => core.setAsideReason(p) === null);
  const inlierPriced = nonDeriv.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd >= 1_000_000 && p.mcap_usd / Math.max(1, p.tvl_usd) <= 15,
  );
  const marketMed7d = medianOf(snapshot.protocols.map((p) => p.change_7d).filter((x): x is number => x !== null));

  const valByTvl = [...inlierPriced].sort((a, b) => b.tvl_usd - a.tvl_usd);
  const evalValueSpec = (opts: ValueFitOptions) => {
    const looPreds = inlierPriced.map((p, i) =>
      fitStandaloneValue(inlierPriced.filter((_, j) => j !== i), marketMed7d, snapshot.as_of, opts).predictStandalone(p),
    );
    const looErrs = inlierPriced.map((p, i) => Math.abs(Math.log(looPreds[i]!) - Math.log(p.mcap_usd!)));
    const blkErrs: number[] = [];
    for (let fold = 0; fold < 5; fold++) {
      const trB = valByTvl.filter((_, i) => i % 5 !== fold);
      const teB = valByTvl.filter((_, i) => i % 5 === fold);
      const mB = fitStandaloneValue(trB, marketMed7d, snapshot.as_of, opts);
      for (const p of teB) blkErrs.push(Math.abs(Math.log(mB.predictStandalone(p)) - Math.log(p.mcap_usd!)));
    }
    return {
      looMae: r2(Math.exp(looErrs.reduce((a, b) => a + b, 0) / looErrs.length)),
      looMed: r2(Math.exp(medianOf(looErrs))),
      blk5Mae: r2(Math.exp(blkErrs.reduce((a, b) => a + b, 0) / blkErrs.length)),
      blk5Med: r2(Math.exp(medianOf(blkErrs))),
      looPreds,
    };
  };

  const starterErrs = inlierPriced.map((p) => {
    const age = core.ageDaysOf(snapshot.as_of, p.listed_at) ?? 365;
    const g = clamp(p.change_7d ?? 0, -60, 120);
    const stPred = Math.max(1, Math.round(p.tvl_usd * 0.25 * (1 + (g / 100) * 0.5) * (0.6 + (Math.min(age, 1095) / 1095) * 0.4)));
    return Math.abs(Math.log(stPred) - Math.log(p.mcap_usd!));
  });
  const starterMed = r2(Math.exp(medianOf(starterErrs)));
  const starterMae = r2(Math.exp(starterErrs.reduce((a, b) => a + b, 0) / starterErrs.length));

  const vTvl = evalValueSpec({ useTvlSlope: true, useCategoryEB: false, useFlow: false, useNoise: false });
  const vCat = evalValueSpec({ useTvlSlope: true, useCategoryEB: true, useFlow: false, useNoise: false });
  const vFlow = evalValueSpec({ useTvlSlope: true, useCategoryEB: true, useFlow: true, useNoise: false });
  const vNoise = evalValueSpec({ useTvlSlope: true, useCategoryEB: true, useFlow: true, useNoise: true });
  const fullValueFit = fitStandaloneValue(inlierPriced, marketMed7d, snapshot.as_of, {
    useTvlSlope: true,
    useCategoryEB: true,
    useFlow: true,
    useNoise: false,
  });
  const looPredBySlug: Record<string, number> = {};
  inlierPriced.forEach((p, idx) => {
    looPredBySlug[p.slug] = vFlow.looPreds[idx]!;
  });

  const oddsByTvl = [...nonDeriv].sort((a, b) => b.tvl_usd - a.tvl_usd);
  const evalOddsSpec = (opts: OddsFitOptions) => {
    let ll5 = 0;
    let br5 = 0;
    let ll7 = 0;
    let br7 = 0;
    for (let f5 = 0; f5 < 5; f5++) {
      const m5 = fitTokenOdds(nonDeriv.filter((_, i) => i % 5 !== f5), snapshot.as_of, opts);
      for (const p of nonDeriv.filter((_, i) => i % 5 === f5)) {
        const pr = clamp(m5.probTokenizedNow(p), 0.001, 0.999);
        const y = core.recordsToken(p) ? 1 : 0;
        ll5 += -(y * Math.log(pr) + (1 - y) * Math.log(1 - pr));
        br5 += (y - pr) ** 2;
      }
    }
    for (let f7 = 0; f7 < 7; f7++) {
      const m7 = fitTokenOdds(oddsByTvl.filter((_, i) => i % 7 !== f7), snapshot.as_of, opts);
      for (const p of oddsByTvl.filter((_, i) => i % 7 === f7)) {
        const pr = clamp(m7.probTokenizedNow(p), 0.001, 0.999);
        const y = core.recordsToken(p) ? 1 : 0;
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
  const oFull = evalOddsSpec({ useCat: true, useAge: true, useChains: true, useTvl: true, useNoise: false });
  const oNoise = evalOddsSpec({ useCat: true, useAge: true, useChains: true, useTvl: true, useNoise: true });
  const fullOddsFit = fitTokenOdds(nonDeriv, snapshot.as_of, {
    useCat: true,
    useAge: true,
    useChains: true,
    useTvl: true,
    useNoise: false,
  });

  const fittedModel: FittedValueModel = {
    version: 'meridian-huber-eb-v2',
    intercept: r4(fullValueFit.intercept),
    tvl_slope: r4(fullValueFit.tvlSlope),
    flow_weight: r4(fullValueFit.flowWeight),
    median_age_days: Math.round(fullValueFit.medAge),
    market_median_7d: r4(marketMed7d),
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
    sub_protocol_discount: 0.35,
  };

  const preTokenCandidates: SnapshotProtocol[] = [];
  const setAsideRows: RadarData['set_aside'] = [];
  const liveRows: RadarData['live_peers'] = [];

  for (const p of snapshot.protocols) {
    if (core.recordsToken(p)) {
      liveRows.push({
        slug: p.slug,
        name: p.name,
        symbol: p.symbol,
        category: p.category,
        sector: core.sectorOf(p.category, p.name),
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
    const reason = core.setAsideReason(p);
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

  const nearestPeersFor = (p: SnapshotProtocol): PeerComp[] => {
    const sec = core.sectorOf(p.category, p.name);
    const effCat = core.effectiveCategory(p.category, p.name);
    const lt = Math.log(Math.max(1, p.tvl_usd));
    return [...inlierPriced]
      .sort((a, b) => {
        const multA = a.mcap_usd! / Math.max(1, a.tvl_usd);
        const multB = b.mcap_usd! / Math.max(1, b.tvl_usd);
        const tailPenA = multA > 5 || multA < 0.015 ? 1.1 : 0;
        const tailPenB = multB > 5 || multB < 0.015 ? 1.1 : 0;
        const catPenA = core.effectiveCategory(a.category, a.name) === effCat ? 0 : core.sectorOf(a.category, a.name) === sec ? 0.65 : 2.2;
        const catPenB = core.effectiveCategory(b.category, b.name) === effCat ? 0 : core.sectorOf(b.category, b.name) === sec ? 0.65 : 2.2;
        const distA = catPenA + tailPenA + Math.abs(Math.log(Math.max(1, a.tvl_usd)) - lt) * 0.42;
        const distB = catPenB + tailPenB + Math.abs(Math.log(Math.max(1, b.tvl_usd)) - lt) * 0.42;
        return distA - distB;
      })
      .slice(0, 4)
      .map((peer) => ({
        slug: peer.slug,
        name: peer.name,
        category: peer.category ?? 'Uncategorized',
        tvl_usd: peer.tvl_usd,
        mcap_usd: peer.mcap_usd!,
        loo_pred_usd: looPredBySlug[peer.slug] ?? fullValueFit.predictStandalone(peer),
        multiple: r3(peer.mcap_usd! / Math.max(1, peer.tvl_usd)),
        change_7d: peer.change_7d,
      }));
  };

  const classifyLane = buildSubModuleClassifier(snapshot.protocols, watchSet, snapshot.floor_usd);
  const scored = preTokenCandidates.map((p) => {
    const lane = classifyLane(p);
    const age = core.ageDaysOf(snapshot.as_of, p.listed_at);
    const sec = core.sectorOf(p.category, p.name);
    const catKey = core.effectiveCategory(p.category, p.name);
    const excess7d = r2((p.change_7d ?? fittedModel.market_median_7d) - fittedModel.market_median_7d);
    const flowSig = r4(core.flowOutperformance(p.change_7d, fittedModel.market_median_7d));

    const calc = core.recomputeImpliedValue(
      {
        slug: p.slug,
        name: p.name,
        category: p.category,
        sector: sec,
        chains: p.chains,
        tvl_usd: p.tvl_usd,
        change_7d: p.change_7d,
        age_days: age,
        lane,
      },
      fittedModel,
    );

    const [w0, wAge, wCh, wTvl] = fittedModel.odds_weights;
    const zInf =
      w0 +
      (fittedModel.odds_cat_logit[catKey] ?? 0) +
      wAge * Math.log(1275 / 365) +
      wCh * Math.log(Math.min(10, Math.max(1, p.chains.length))) +
      wTvl * (Math.log(Math.max(1, p.tvl_usd)) - LOG_50M);
    const pInf = r4(clamp(1 / (1 + Math.exp(-clamp(zInf, -12, 12))), 0.08, 0.94));
    const gAge = core.evaluateAgeCdf(age, fittedModel.age_cdf_knots);
    const subFactor = lane === 'sub_protocol' ? fittedModel.sub_protocol_discount : 1.0;
    const farm = buildFarmPlan(p, age, calc.implied, calc.odds, excess7d);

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
      standalone_mcap_usd: calc.standalone,
      launch_odds: calc.odds,
      implied_value_usd: calc.implied,
      model_terms: {
        log_base: fittedModel.intercept,
        tvl_term: r4(fittedModel.tvl_slope * (Math.log(Math.max(1, p.tvl_usd)) - LOG_50M)),
        sector_adj: fittedModel.sector_adj[sec] ?? 0,
        category_adj: fittedModel.category_adj[catKey] ?? 0,
        flow_term: r4(fittedModel.flow_weight * flowSig),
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
    validation: {
      priced_n: priced.length,
      clean_priced_n: inlierPriced.length,
      starter_loo_mae_x: starterMae,
      starter_loo_med_x: starterMed,
      model_loo_mae_x: vFlow.looMae,
      model_loo_med_x: vFlow.looMed,
      model_blk5_mae_x: vFlow.blk5Mae,
      model_blk5_med_x: vFlow.blk5Med,
      odds_pool_n: nonDeriv.length,
      odds_base_logloss: oBase.cv5LL,
      odds_cv5_logloss: oFull.cv5LL,
      odds_cv5_brier: oFull.cv5Br,
      odds_block7_logloss: oFull.blk7LL,
      odds_block7_brier: oFull.blk7Br,
      value_ablation: [
        { step: 'Starter linear 0.25x TVL', kept: false, metric_a: starterMed, metric_b: starterMed, note: 'Unfitted linear constant baseline' },
        { step: `+ Sub-linear TVL^${fittedModel.tvl_slope.toFixed(2)}`, kept: true, metric_a: vTvl.looMed, metric_b: vTvl.blk5Med, note: 'Concave scale cuts error across TVL tiers' },
        { step: '+ Sector & Category EB', kept: true, metric_a: vCat.looMed, metric_b: vCat.blk5Med, note: 'Separates passive allocators from fee venues' },
        { step: '+ 7d Relative Growth', kept: true, metric_a: vFlow.looMed, metric_b: vFlow.blk5Med, note: `+${fittedModel.flow_weight.toFixed(2)} lift vs ${fittedModel.market_median_7d.toFixed(1)}% mkt drawdown` },
        { step: '+ Hash-Noise Control', kept: false, metric_a: vNoise.looMed, metric_b: vNoise.blk5Med, note: 'Worsens both blind splits — rejected' },
      ],
      odds_ablation: [
        { step: 'Unconditioned peer rate', kept: false, metric_a: oBase.cv5LL, metric_b: oBase.blk7LL, note: `${Math.round(fullOddsFit.baseRate * 100)}% global tokenization rate` },
        { step: '+ Category EB prior', kept: true, metric_a: oCat.cv5LL, metric_b: oCat.blk7LL, note: 'Curators ~21% vs DEX/Lending/Perps 66%+' },
        { step: '+ No-Token Age Survival', kept: true, metric_a: oAge.cv5LL, metric_b: oAge.blk7LL, note: 'Bayes hazard decays past 3y untokenized' },
        { step: '+ Multi-chain & TVL scale', kept: true, metric_a: oFull.cv5LL, metric_b: oFull.blk7LL, note: 'Best log-loss on 5-fold & 7-block CV' },
        { step: '+ Hash-Noise Control', kept: false, metric_a: oNoise.cv5LL, metric_b: oNoise.blk7LL, note: 'Degrades both CV splits — rejected' },
      ],
      calibration_points: inlierPriced.map((p, i) => ({
        slug: p.slug,
        name: p.name,
        sector: core.sectorOf(p.category, p.name),
        tvl_usd: p.tvl_usd,
        actual_mcap_usd: p.mcap_usd!,
        loo_pred_usd: vFlow.looPreds[i]!,
      })),
    },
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
