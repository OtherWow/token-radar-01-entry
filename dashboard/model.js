// Meridian Token Launch Radar — Browser Model & Self-Verification Module (dashboard/model.js)
// Recomputes every row's standalone valuation, Bayesian conditional launch odds, implied launch EV,
// and wallet-size-adjusted net farm economics directly from the snapshot's figures in the browser,
// verifying 100% dollar-for-dollar agreement with /output/board.json.
(function (global) {
  'use strict';

  var LOG_50M = Math.log(50000000);
  var r4 = function (n) { return Math.round(n * 1e4) / 1e4; };
  var r3 = function (n) { return Math.round(n * 1e3) / 1e3; };
  var r2 = function (n) { return Math.round(n * 100) / 100; };
  var clamp = function (x, lo, hi) { return Math.min(hi, Math.max(lo, x)); };

  /** Piecewise-linear empirical launch-timing CDF G(age) calibrated from peer listing cohorts. */
  function evaluateAgeCdf(ageDays, knots) {
    var a = ageDays === null || ageDays === undefined ? 900 : ageDays;
    if (a <= knots[0].days) return r3((a / knots[0].days) * knots[0].cdf);
    for (var i = 1; i < knots.length; i++) {
      var p0 = knots[i - 1];
      var p1 = knots[i];
      if (a <= p1.days) {
        var t = (a - p0.days) / (p1.days - p0.days);
        return r3(p0.cdf + t * (p1.cdf - p0.cdf));
      }
    }
    var last = knots[knots.length - 1];
    var extra = Math.min(1, (a - last.days) / 1460);
    return r3(clamp(last.cdf + extra * (0.95 - last.cdf), last.cdf, 0.95));
  }

  /** Recompute conditional standalone circulating market cap from Huber-Empirical-Bayes parameters. */
  function recomputeStandaloneMcap(row, fitted) {
    var sec = row.sector;
    var catKey = row.category || 'Uncategorized';
    var secMed = fitted.sector_medians_7d[sec] !== undefined ? fitted.sector_medians_7d[sec] : fitted.market_median_7d;
    var excess7d = r2((row.change_7d === null || row.change_7d === undefined ? secMed : row.change_7d) - secMed);
    var tvlTerm = r4(fitted.tvl_slope * (Math.log(Math.max(1, row.tvl_usd)) - LOG_50M));
    var secAdj = fitted.sector_adj[sec] || 0;
    var catAdj = fitted.category_adj[catKey] || 0;
    var flowTerm = r4(fitted.flow_weight * Math.tanh(excess7d / 25));
    var ageVal = row.age_days === null || row.age_days === undefined ? fitted.median_age_days : row.age_days;
    var ageTerm = r4(fitted.age_slope * Math.log(ageVal / 365));
    var logPred = fitted.intercept + tvlTerm + secAdj + catAdj + flowTerm + ageTerm;
    return Math.max(1, Math.round(Math.exp(clamp(logPred, 0, 30))));
  }

  /** Recompute Bayesian conditional launch probability P(launch | T_no_token > age, X). */
  function recomputeBayesianLaunchOdds(row, fitted) {
    var catKey = row.category || 'Uncategorized';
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
    var secMed = fitted.sector_medians_7d[row.sector] !== undefined ? fitted.sector_medians_7d[row.sector] : fitted.market_median_7d;
    var excess7d = r2((row.change_7d === null || row.change_7d === undefined ? secMed : row.change_7d) - secMed);
    var bayesRaw = (pInf * (1 - gAge)) / Math.max(0.05, 1 - pInf * gAge);
    var flowTiming = 1 + 0.08 * Math.tanh(excess7d / 25);
    return r4(clamp(bayesRaw * subFactor * flowTiming, 0.04, 0.92));
  }

  /** Recompute expected implied launch value = round(standaloneMcap * launchOdds). */
  function recomputeImpliedValue(row, fitted) {
    var standalone = recomputeStandaloneMcap(row, fitted);
    var odds = recomputeBayesianLaunchOdds(row, fitted);
    return {
      standalone: standalone,
      odds: odds,
      implied: Math.max(1, Math.round(standalone * odds))
    };
  }

  /** Recompute farm economics dynamically when the reader overrides wallet capital ($250..$10k). */
  function recomputeFarmForWallet(row, overrideCapitalUsd) {
    var base = row.farm;
    if (!overrideCapitalUsd || overrideCapitalUsd === base.capital_usd) return base;
    var cap = overrideCapitalUsd;
    var holdDays = base.hold_days;
    var carryCost = r2(cap * 0.045 * (holdDays / 365));
    var totalCost = r2(base.bridge_usd + base.total_gas_usd + carryCost);
    var poolUsd = row.implied_value_usd * (base.airdrop_pool_pct / 100);
    var densityPerK = base.gas_per_tx_usd >= 2.0 ? 0.22 : 0.28;
    var dilutionUnits = (Math.max(5000000, row.tvl_usd) / 1000) * densityPerK;
    var walletUnits = Math.pow(cap / 1000, 0.75) * Math.min(1.3, holdDays / 45) * (base.secondary_chain ? 1.12 : 1.0);
    var gross = r2(poolUsd * (walletUnits / dilutionUnits));
    var net = r2(gross - totalCost);
    var activeHours = Math.max(0.5, base.active_minutes / 60);
    var netHr = r2(net / activeHours);
    var verdict =
      net <= 0 || row.launch_odds < 0.2
        ? 'SKIP'
        : netHr >= 45
          ? 'PRIORITY'
          : netHr >= 15
            ? 'VIABLE'
            : 'SELECTIVE';
    return {
      chain: base.chain,
      secondary_chain: base.secondary_chain,
      capital_usd: cap,
      hold_days: holdDays,
      total_txs: base.total_txs,
      active_minutes: base.active_minutes,
      gas_per_tx_usd: base.gas_per_tx_usd,
      bridge_usd: base.bridge_usd,
      total_gas_usd: base.total_gas_usd,
      carry_cost_usd: carryCost,
      total_cost_usd: totalCost,
      airdrop_pool_pct: base.airdrop_pool_pct,
      expected_gross_usd: gross,
      expected_net_usd: net,
      net_per_hour_usd: netHr,
      verdict: verdict,
      verdict_reason: base.verdict_reason,
      steps: base.steps
    };
  }

  /** Audit full 758-protocol accounting, 40/40 watchlist coverage, rank monotonicity, and 0-dollar formula drift. */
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
    var ok = laneSum === c.total_protocols && watchCount === c.watchlist && driftCount === 0 && rankSorted;
    return {
      ok: ok,
      laneSum: laneSum,
      total: c.total_protocols,
      watchCount: watchCount,
      driftCount: driftCount,
      rankSorted: rankSorted
    };
  }

  global.MeridianModel = {
    recomputeStandaloneMcap: recomputeStandaloneMcap,
    recomputeBayesianLaunchOdds: recomputeBayesianLaunchOdds,
    recomputeImpliedValue: recomputeImpliedValue,
    recomputeFarmForWallet: recomputeFarmForWallet,
    verifyBoardIntegrity: verifyBoardIntegrity
  };
})(window);
