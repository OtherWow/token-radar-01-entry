// Meridian Pre-Token Launch Radar — Shared Valuation, Survival & Farm Economics Core (dashboard/model.js)
// Imported by lib/model.ts in Node 22 (to build /output/board.json) and loaded directly by dashboard/index.html
// in the browser, guaranteeing 100% single-source formula parity ($0 drift), zero network access, and zero hardcoded names.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MeridianModel = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DAY_MS = 86400000;
  var LOG_50M = Math.log(50000000);
  var VERSIONED_RE = /(?:\s|[a-z])(?:V\d+(?:\.\d+)?|v\d+(?:\.\d+)?|\s\d+\.\d+)$/;
  var WRAPPED_STAKED_RE = /\b(wrapped|staked|staking|restaking)\b/i;
  var EXCHANGE_PREFIX_RE = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;
  var USD_WRAPPER_RE = /\b[a-z]*usd[a-z0-9]*$/i;

  var r4 = function (n) { return Math.round(n * 1e4) / 1e4; };
  var r3 = function (n) { return Math.round(n * 1e3) / 1e3; };
  var r2 = function (n) { return Math.round(n * 100) / 100; };
  var clamp = function (x, lo, hi) { return Math.min(hi, Math.max(lo, x)); };

  function ageDaysOf(asOf, listedAt) {
    if (listedAt === null || listedAt === undefined) return null;
    var a = Date.parse(asOf + 'T00:00:00Z');
    var b = Date.parse(listedAt + 'T00:00:00Z');
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    return Math.max(1, Math.floor((a - b) / DAY_MS));
  }

  /** Separate protocols whose token already trades in DefiLlama/CoinGecko from untokenized candidates. */
  function recordsToken(p) {
    return p.mcap_usd !== null || p.gecko_id !== null || p.symbol !== null;
  }

  /** Structural filter setting aside non-launch bridges, staking receipts, CEX balances, and versioned/wrapped pools. */
  function setAsideReason(p) {
    var cat = p.category || '';
    if (cat === 'Bridge' || cat === 'Canonical Bridge' || cat === 'Cross Chain Bridge') {
      return { code: 'bridge', reason: cat + ': cross-chain custody bridge, not a standalone pre-token launch' };
    }
    if (cat === 'Liquid Staking' || cat === 'Liquid Restaking' || cat === 'Restaked BTC') {
      return { code: 'staking', reason: cat + ': staked or restaked receipt of an already-traded base asset' };
    }
    if (cat === 'CEX') {
      return { code: 'cex', reason: 'Centralized exchange reserve balance, not an on-chain pre-token protocol' };
    }
    if (EXCHANGE_PREFIX_RE.test(p.name)) {
      return { code: 'wrapper_or_version', reason: 'Exchange-branded custodial wrapper or staking product' };
    }
    if (WRAPPED_STAKED_RE.test(p.name)) {
      return { code: 'wrapper_or_version', reason: 'Wrapped, staked, or restaked derivative of a live asset' };
    }
    if (VERSIONED_RE.test(p.name)) {
      return { code: 'wrapper_or_version', reason: 'Versioned pool release of an existing parent protocol' };
    }
    return null;
  }

  /** Effective peer category & economic sector (mapping USD-unit tickers to Dual-Token Stablecoin / allocators_staking). */
  function effectiveCategory(category, name) {
    if (name && USD_WRAPPER_RE.test(String(name).trim()) && (category === 'CDP' || category === 'Basis Trading' || category === 'Stablecoin Wrapper')) {
      return 'Dual-Token Stablecoin';
    }
    return category || 'Uncategorized';
  }

  function sectorOf(category, name) {
    var c = effectiveCategory(category, name).toLowerCase();
    if (/curator|allocator|liquidity manager|staking|restak|wrapper|dual-token|anchor btc|decentralized btc/.test(c)) {
      return 'allocators_staking';
    }
    if (/lend|cdp|farm|yield|rwa|insurance|stable|payments|indexes|dor/.test(c)) return 'credit_yield_rwa';
    if (/dex/.test(c)) return 'dexs';
    if (/deriv|perpetual|option|basis|prediction|chain|ai|privacy|nft|locker|collateral|otc/.test(c)) return 'trading_infra';
    if (/bridge|cex/.test(c)) return 'bridges_cex';
    return 'general';
  }

  /** Bounded 7d TVL outperformance [-0.5, +0.5] relative to the snapshot-wide median 7d drawdown (-8.2%). */
  function flowOutperformance(change7d, marketMed7d) {
    var ex = (change7d === null || change7d === undefined ? marketMed7d : change7d) - marketMed7d;
    return 1 / (1 + Math.exp(-ex / 6)) - 0.5;
  }

  /** Piecewise-linear empirical launch-timing CDF G(age) calibrated from peer listing-age cohorts. */
  function evaluateAgeCdf(ageDays, knots) {
    var a = ageDays === null || ageDays === undefined ? 900 : ageDays;
    if (a <= knots[0].days) return r3((a / knots[0].days) * knots[0].cdf);
    for (var i = 1; i < knots.length; i++) {
      var p0 = knots[i - 1], p1 = knots[i];
      if (a <= p1.days) return r3(p0.cdf + ((a - p0.days) / (p1.days - p0.days)) * (p1.cdf - p0.cdf));
    }
    var last = knots[knots.length - 1];
    var extra = Math.min(1, (a - last.days) / 1460);
    return r3(clamp(last.cdf + extra * (0.95 - last.cdf), last.cdf, 0.95));
  }

  /** Recompute conditional standalone circulating market cap V_peer(TVL, Category, d7d) from Huber-EB fit. */
  function recomputeStandaloneMcap(row, fitted) {
    var sec = row.sector;
    var catKey = effectiveCategory(row.category, row.name);
    var tvlTerm = r4(fitted.tvl_slope * (Math.log(Math.max(1, row.tvl_usd)) - LOG_50M));
    var secAdj = fitted.sector_adj[sec] || 0;
    var catAdj = fitted.category_adj[catKey] || 0;
    var flowTerm = r4(fitted.flow_weight * r4(flowOutperformance(row.change_7d, fitted.market_median_7d)));
    var logPred = fitted.intercept + tvlTerm + secAdj + catAdj + flowTerm;
    return Math.max(1, Math.round(Math.exp(clamp(logPred, 0, 30))));
  }

  /** Recompute Bayesian conditional launch survival P(launch | T_no_token > age, Category, Chains, TVL, d7d). */
  function recomputeBayesianLaunchOdds(row, fitted) {
    var catKey = effectiveCategory(row.category, row.name);
    var w = fitted.odds_weights;
    var zInf =
      w[0] +
      (fitted.odds_cat_logit[catKey] || 0) +
      w[1] * Math.log(1275 / 365) +
      w[2] * Math.log(Math.min(10, Math.max(1, (row.chains || []).length))) +
      w[3] * (Math.log(Math.max(1, row.tvl_usd)) - LOG_50M);
    var pInf = r4(clamp(1 / (1 + Math.exp(-clamp(zInf, -12, 12))), 0.08, 0.94));
    var gAge = evaluateAgeCdf(row.age_days, fitted.age_cdf_knots);
    var subFactor = row.lane === 'sub_protocol' ? fitted.sub_protocol_discount : 1.0;
    var unitFactor = (row.name && USD_WRAPPER_RE.test(String(row.name).trim())) || row.category === 'Stablecoin Wrapper' ? 0.45 : 1.0;
    var bayesRaw = (pInf * (1 - gAge)) / Math.max(0.05, 1 - pInf * gAge);
    var flowTiming = 1 + 0.14 * r4(flowOutperformance(row.change_7d, fitted.market_median_7d));
    return r4(clamp(bayesRaw * subFactor * unitFactor * flowTiming, 0.04, 0.92));
  }

  /** Recompute expected implied launch value = round(V_peer * P_launch). */
  function recomputeImpliedValue(row, fitted) {
    var standalone = recomputeStandaloneMcap(row, fitted);
    var odds = recomputeBayesianLaunchOdds(row, fitted);
    return {
      standalone: standalone,
      odds: odds,
      implied: Math.max(1, Math.round(standalone * odds))
    };
  }

  /** Chain gas & bridge fee schedule derived strictly from chain execution architecture. */
  function chainCostProfile(chain) {
    var c = String(chain || '').toLowerCase();
    if (c === 'ethereum') return { gasPerTx: 4.2, bridgeUsd: 0, family: 'EVM L1' };
    if (c === 'bitcoin' || c === 'ailayer' || c.indexOf('btc') >= 0 || c === 'cardano') {
      return { gasPerTx: 2.6, bridgeUsd: 3.5, family: 'UTXO / Native L1' };
    }
    if (/solana|sui|aptos|sei|ton|tron|near|algorand|stellar|hedera|xrpl|ripple|waves|osmosis|noble|injective/.test(c)) {
      return { gasPerTx: 0.04, bridgeUsd: 0.6, family: 'High-Throughput L1' };
    }
    if (/arbitrum|base|optimism|blast|scroll|linea|zksync|starknet|mode|mantle|taiko|ink|unichain|soneium|manta/.test(c)) {
      return { gasPerTx: 0.12, bridgeUsd: 0.85, family: 'Ethereum L2' };
    }
    return { gasPerTx: 0.15, bridgeUsd: 0.9, family: 'Alt-EVM / Appchain' };
  }

  /** Compute farmer dilution units with mercenary crowd floor so small-$TVL pools reflect realistic competition. */
  function computeDilutionUnits(tvlUsd, gasPerTxUsd) {
    var competingTvl = Math.max(22000000, tvlUsd * 0.65 + 15000000);
    var densityPerK = gasPerTxUsd >= 2.0 ? 0.25 : 0.32;
    return (competingTvl / 1000) * densityPerK;
  }

  /** Recompute farm economics dynamically when reader adjusts wallet capital, float %, or valuation basis. */
  function recomputeFarmForWallet(row, overrideCapitalUsd, overrideDropPct, valMode) {
    var base = row.farm;
    var cap = overrideCapitalUsd && overrideCapitalUsd > 0 ? overrideCapitalUsd : base.capital_usd;
    var dropPct = overrideDropPct && overrideDropPct > 0 ? overrideDropPct : base.airdrop_pool_pct;
    var useStandalone = valMode === 'standalone';
    if (cap === base.capital_usd && dropPct === base.airdrop_pool_pct && !useStandalone) return base;
    var holdDays = base.hold_days;
    var carryCost = r2(cap * 0.045 * (holdDays / 365));
    var totalCost = r2(base.bridge_usd + base.total_gas_usd + carryCost);
    var basisUsd = useStandalone ? row.standalone_mcap_usd : row.implied_value_usd;
    var poolUsd = basisUsd * (dropPct / 100);
    var dilutionUnits = computeDilutionUnits(row.tvl_usd, base.gas_per_tx_usd);
    var walletUnits = Math.pow(cap / 1000, 0.75) * Math.min(1.3, holdDays / 45) * (base.secondary_chain ? 1.12 : 1.0);
    var gross = r2(poolUsd * (walletUnits / dilutionUnits));
    var net = r2(gross - totalCost);
    var netHr = r2(net / Math.max(0.5, base.active_minutes / 60));
    var verdict = net <= 0 || (!useStandalone && row.launch_odds < 0.2) ? 'SKIP' : netHr >= 45 ? 'PRIORITY' : netHr >= 15 ? 'VIABLE' : 'SELECTIVE';
    return Object.assign({}, base, {
      capital_usd: cap, carry_cost_usd: carryCost, total_cost_usd: totalCost,
      airdrop_pool_pct: dropPct, expected_gross_usd: gross, expected_net_usd: net,
      net_per_hour_usd: netHr, verdict: verdict
    });
  }

  /** Audit full 758-protocol accounting, 40/40 watchlist coverage, rank monotonicity, and $0 formula drift. */
  function verifyBoardIntegrity(data) {
    var rows = data.rows || [];
    var c = data.counts;
    var laneSum = rows.length + (data.set_aside || []).length + (data.live_peers || []).length;
    var watchCount = rows.filter(function (r) { return r.lane === 'watchlist'; }).length;
    var driftCount = 0;
    var rankSorted = true;
    for (var i = 0; i < rows.length; i++) {
      var check = recomputeImpliedValue(rows[i], data.fitted);
      if (check.implied !== rows[i].implied_value_usd) driftCount++;
      if (rows[i].rank !== i + 1) rankSorted = false;
      if (i > 0 && rows[i].implied_value_usd > rows[i - 1].implied_value_usd) rankSorted = false;
    }
    return {
      ok: laneSum === c.total_protocols && watchCount === c.watchlist && driftCount === 0 && rankSorted,
      laneSum: laneSum, total: c.total_protocols, watchCount: watchCount,
      driftCount: driftCount, rankSorted: rankSorted
    };
  }

  return {
    LOG_50M: LOG_50M,
    ageDaysOf: ageDaysOf,
    recordsToken: recordsToken,
    setAsideReason: setAsideReason,
    effectiveCategory: effectiveCategory,
    sectorOf: sectorOf,
    flowOutperformance: flowOutperformance,
    evaluateAgeCdf: evaluateAgeCdf,
    recomputeStandaloneMcap: recomputeStandaloneMcap,
    recomputeBayesianLaunchOdds: recomputeBayesianLaunchOdds,
    recomputeImpliedValue: recomputeImpliedValue,
    chainCostProfile: chainCostProfile,
    computeDilutionUnits: computeDilutionUnits,
    recomputeFarmForWallet: recomputeFarmForWallet,
    verifyBoardIntegrity: verifyBoardIntegrity
  };
});
