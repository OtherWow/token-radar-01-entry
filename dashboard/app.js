// Meridian Token Launch Radar — Interactive Research Dashboard (dashboard/app.js)
// Renders the 758-protocol 4-lane ledger, live self-check integrity strip, LOO-CV & walk-forward
// ablation evidence, multi-dimensional filters, wallet-size simulator, and per-protocol detail drawer.
(function () {
  'use strict';

  var DATA = window.RADAR;
  var MODEL = window.MeridianModel;
  if (!DATA || !MODEL) return;

  var root = document.getElementById('radar-root');
  var integrity = MODEL.verifyBoardIntegrity(DATA);

  var state = { view: 'all', q: '', category: 'all', chain: 'all', verdict: 'all', sort: 'implied', dir: -1, wallet: 0, dropPct: 22, basis: 'ev', selected: null };

  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    var a = Math.abs(n), s = n < 0 ? '-' : '';
    return a >= 1e9 ? s + '$' + (a / 1e9).toFixed(2) + 'B' : a >= 1e6 ? s + '$' + (a / 1e6).toFixed(1) + 'M' : a >= 1e3 ? s + '$' + (a / 1e3).toFixed(1) + 'K' : s + '$' + Math.round(a);
  }
  function fmtExactUsd(n) { return n === null || n === undefined || !isFinite(n) ? 'n/a' : (n < 0 ? '-$' : '$') + Math.round(Math.abs(n)).toLocaleString('en-US'); }
  function fmtSignedUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    var s = n > 0 ? '+' : n < 0 ? '-' : '', a = Math.abs(n);
    return a >= 1000 ? s + '$' + (a / 1000).toFixed(1) + 'K' : s + '$' + a.toFixed(1);
  }
  function fmtPct(n) { return n === null || n === undefined || !isFinite(n) ? 'unrep.' : (n >= 0 ? '+' : '') + n.toFixed(1) + '%'; }
  function fmtAge(d) { return d === null || d === undefined ? 'unlisted' : d >= 365 ? (d / 365).toFixed(1) + 'y (' + d + 'd)' : d + 'd'; }
  function fmtShortAge(d) { return d === null || d === undefined ? 'unlisted' : d >= 365 ? (d / 365).toFixed(1) + 'y' : d + 'd'; }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined) return;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, String(v));
    });
    for (var i = 2; i < arguments.length; i++) {
      var ch = arguments[i];
      if (ch === null || ch === undefined) continue;
      if (Array.isArray(ch)) ch.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof ch === 'string') node.appendChild(document.createTextNode(ch));
      else node.appendChild(ch);
    }
    return node;
  }
  function svgBlock(m) { var w = document.createElement('div'); w.innerHTML = m; return w.firstElementChild; }

  function readHash() {
    Object.assign(state, { view: 'all', q: '', category: 'all', chain: 'all', verdict: 'all', sort: 'implied', dir: -1, wallet: 0, dropPct: 22, basis: 'ev', selected: null });
    scrim.setAttribute('hidden', 'hidden');
    var raw = window.location.hash.replace(/^#/, '');
    if (!raw) return;
    var p = new URLSearchParams(raw);
    if (p.get('view')) state.view = p.get('view');
    if (p.get('q')) state.q = p.get('q');
    if (p.get('cat')) state.category = p.get('cat');
    if (p.get('chain')) state.chain = p.get('chain');
    if (p.get('verdict')) state.verdict = p.get('verdict');
    if (p.get('sort')) state.sort = p.get('sort');
    if (p.get('dir')) state.dir = Number(p.get('dir')) >= 0 ? 1 : -1;
    if (p.get('wallet')) state.wallet = Number(p.get('wallet')) || 0;
    if (p.get('drop')) state.dropPct = Number(p.get('drop')) || 22;
    if (p.get('basis') === 'standalone') state.basis = 'standalone';
    if (p.get('p')) state.selected = p.get('p');
  }

  function writeHash() {
    var p = new URLSearchParams();
    if (state.view !== 'all') p.set('view', state.view);
    if (state.q) p.set('q', state.q);
    if (state.category !== 'all') p.set('cat', state.category);
    if (state.chain !== 'all') p.set('chain', state.chain);
    if (state.verdict !== 'all') p.set('verdict', state.verdict);
    if (state.sort !== 'implied') p.set('sort', state.sort);
    if (state.dir !== -1) p.set('dir', String(state.dir));
    if (state.wallet > 0) p.set('wallet', String(state.wallet));
    if (state.dropPct !== 22) p.set('drop', String(state.dropPct));
    if (state.basis !== 'ev') p.set('basis', state.basis);
    if (state.selected) p.set('p', state.selected);
    var s = p.toString();
    window.history.replaceState(null, '', s ? '#' + s : window.location.pathname + window.location.search);
  }

  function farmOf(row) {
    return MODEL.recomputeFarmForWallet(row, state.wallet, state.dropPct, state.basis);
  }

  /** Build inline SVG log-log scatter comparing LOO-CV blind predictions against actual live Mcap. */
  function renderCalibrationSvg(points) {
    var w = 104;
    var h = 108;
    var pad = 12;
    var minL = Math.log10(1e6);
    var maxL = Math.log10(2e9);
    var scaleX = function (v) {
      var l = Math.max(minL, Math.min(maxL, Math.log10(Math.max(5e5, v))));
      return pad + ((l - minL) / (maxL - minL)) * (w - pad * 1.6);
    };
    var scaleY = function (v) {
      var l = Math.max(minL, Math.min(maxL, Math.log10(Math.max(5e5, v))));
      return h - pad - ((l - minL) / (maxL - minL)) * (h - pad * 1.75);
    };
    var dots = points.map(function (pt) {
      var cx = scaleX(pt.loo_pred_usd).toFixed(1);
      var cy = scaleY(pt.actual_mcap_usd).toFixed(1);
      var col = pt.sector === 'allocators_staking' ? '#9a5b13' : pt.sector === 'trading_infra' ? '#1b4d6e' : '#0b6b4f';
      return '<circle cx="' + cx + '" cy="' + cy + '" r="2.1" fill="' + col + '" fill-opacity="0.76"/>';
    }).join('');
    var x1 = scaleX(1e6).toFixed(1), y1 = scaleY(1e6).toFixed(1);
    var x2 = scaleX(2e9).toFixed(1), y2 = scaleY(2e9).toFixed(1);
    return svgBlock(
      '<svg class="calib-svg" viewBox="0 0 104 108" role="img" aria-label="LOO-CV predicted versus actual market cap log-log scatter">' +
      '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#a39d90" stroke-width="1" stroke-dasharray="3,2"/>' +
      dots +
      '<text x="5" y="10" font-size="7.8" fill="#5e6762" font-family="monospace">LOO vs Live (N=' + points.length + ')</text>' +
      '<text x="34" y="104" font-size="7.5" fill="#5e6762" font-family="monospace">y = x parity</text>' +
      '</svg>'
    );
  }

  /** Build inline SVG horizontal waterfall for a protocol's expected gross drop, costs, and net EV. */
  function renderWaterfallSvg(farm) {
    var gross = Math.max(0, farm.expected_gross_usd);
    var gasBridge = farm.bridge_usd + farm.total_gas_usd;
    var carry = farm.carry_cost_usd;
    var net = farm.expected_net_usd;
    var maxVal = Math.max(gross, gasBridge + carry, Math.abs(net), 10);
    var barW = function (v) { return Math.max(2, Math.round((Math.abs(v) / maxVal) * 165)); };

    var gW = barW(gross);
    var cW = barW(gasBridge);
    var kW = barW(carry);
    var nW = barW(net);
    var netColor = net > 0 ? '#0b6b4f' : '#a62626';

    return svgBlock(
      '<svg class="waterfall-svg" viewBox="0 0 300 86" role="img" aria-label="Farm net expected value waterfall">' +
      '<text x="2" y="15" font-size="9.5" fill="#3c4440" font-family="monospace">Gross Drop</text>' +
      '<rect x="76" y="6" width="' + gW + '" height="11" rx="2" fill="#1b4d6e"/>' +
      '<text x="' + (81 + gW) + '" y="15" font-size="9.5" fill="#141816" font-family="monospace">+$' + gross.toFixed(2) + '</text>' +

      '<text x="2" y="36" font-size="9.5" fill="#3c4440" font-family="monospace">Gas+Bridge</text>' +
      '<rect x="76" y="27" width="' + cW + '" height="11" rx="2" fill="#a62626"/>' +
      '<text x="' + (81 + cW) + '" y="36" font-size="9.5" fill="#a62626" font-family="monospace">-$' + gasBridge.toFixed(2) + '</text>' +

      '<text x="2" y="57" font-size="9.5" fill="#3c4440" font-family="monospace">4.5% Carry</text>' +
      '<rect x="76" y="48" width="' + kW + '" height="11" rx="2" fill="#9a5b13"/>' +
      '<text x="' + (81 + kW) + '" y="57" font-size="9.5" fill="#9a5b13" font-family="monospace">-$' + carry.toFixed(2) + '</text>' +

      '<line x1="2" y1="64" x2="296" y2="64" stroke="#dcd6c8" stroke-width="1"/>' +
      '<text x="2" y="79" font-size="10" font-weight="bold" fill="#141816" font-family="monospace">Net EV</text>' +
      '<rect x="76" y="69" width="' + nW + '" height="12" rx="2" fill="' + netColor + '"/>' +
      '<text x="' + (81 + nW) + '" y="79" font-size="10" font-weight="bold" fill="' + netColor + '" font-family="monospace">' +
      (net >= 0 ? '+$' : '-$') + Math.abs(net).toFixed(2) + ' (' + fmtSignedUsd(farm.net_per_hour_usd) + '/hr)</text>' +
      '</svg>'
    );
  }

  function renderMasthead() {
    var v = DATA.validation;
    var c = DATA.counts;
    var pillText = integrity.ok
      ? 'SELF-CHECK PASS · ' + integrity.laneSum + '/' + integrity.total + ' Accounted · ' +
        integrity.watchCount + '/' + c.watchlist + ' Watchlist · ' + c.ranked_pre_token + '/' + c.ranked_pre_token +
        ' JS==Board ($0) · LOO x' + v.model_loo_med_x + ' vs x' + v.starter_loo_med_x
      : 'INTEGRITY MISMATCH (' + integrity.driftCount + ' rows)';

    return el('header', { class: 'masthead' },
      el('div', { class: 'brand-group' },
        el('span', { class: 'brand-mark', 'aria-hidden': 'true' }),
        el('h1', { class: 'brand-title', text: 'Meridian Pre-Token Launch Radar' }),
        el('span', { class: 'brand-sub', text: 'Sealed Snapshot ' + DATA.as_of + ' · 758 DefiLlama Protocols (>=$5M TVL)' })
      ),
      el('div', { class: 'integrity-pill' + (integrity.ok ? '' : ' warn') },
        el('span', { class: 'integrity-dot', 'aria-hidden': 'true' }),
        el('span', { text: pillText })
      )
    );
  }

  function compactStepLabel(s) {
    return s
      .replace('Starter linear 0.25x TVL', 'Starter 0.25x TVL')
      .replace('+ Sub-linear ', '+ ')
      .replace('+ Sector & Category EB', '+ Sector/Cat EB')
      .replace('+ 7d Relative Growth', '+ 7d Rel. Growth')
      .replace('+ Hash-Noise Control', '+ Hash Noise')
      .replace('Unconditioned peer rate', 'Peer Base (55%)')
      .replace('+ Category EB prior', '+ Cat EB Prior')
      .replace('+ No-Token Age Survival', '+ No-Token Age')
      .replace('+ Multi-chain & TVL scale', '+ Chains & TVL');
  }

  function buildMiniAblation(headLabel, colA, colB, rows, isVal) {
    return el('table', { class: 'ablation-mini' },
      el('thead', null, el('tr', null,
        el('th', { text: headLabel }),
        el('th', { class: 'num', text: colA }),
        el('th', { class: 'num', text: colB }),
        el('th', { text: 'Gate' })
      )),
      el('tbody', null, rows.map(function (r, idx) {
        var fmtM = function (val) { return isVal ? 'x' + val.toFixed(2) : val.toFixed(3); };
        var badge = idx === 0
          ? el('span', { class: 'tag-base', text: 'BASE' })
          : r.kept
            ? el('span', { class: 'tag-kept', text: 'KEPT' })
            : el('span', { class: 'tag-drop', text: 'DROP' });
        return el('tr', null,
          el('td', { text: compactStepLabel(r.step), title: r.note }),
          el('td', { class: 'num', text: fmtM(r.metric_a) }),
          el('td', { class: 'num', text: fmtM(r.metric_b) }),
          el('td', null, badge)
        );
      }))
    );
  }

  function renderDeck() {
    var c = DATA.counts;
    var tot = c.total_protocols || 758;
    var pct = function (n) { return ((n / tot) * 100).toFixed(2) + '%'; };

    // Card 1: 758-protocol 4-lane census
    var cardCensus = el('section', { class: 'card', 'aria-label': 'Protocol universe census' },
      el('div', { class: 'kicker' },
        el('span', { text: '1 · Full Snapshot Ledger' }),
        el('b', { text: c.total_protocols + ' -> 4 disjoint lanes' })
      ),
      el('div', { class: 'census-bar', role: 'img', 'aria-label': 'Proportional breakdown of 758 snapshot protocols' },
        el('div', { class: 'census-seg-watch', style: 'width:' + pct(c.watchlist), title: 'Watchlist: ' + c.watchlist }),
        el('div', { class: 'census-seg-early', style: 'width:' + pct(c.early_below_floor), title: 'Early <$50M: ' + c.early_below_floor }),
        el('div', { class: 'census-seg-sub', style: 'width:' + pct(c.unlisted_sub_protocols), title: 'Sub-modules: ' + c.unlisted_sub_protocols }),
        el('div', { class: 'census-seg-aside', style: 'width:' + pct(c.set_aside_wrappers), title: 'Set-aside bridges/staking/wrappers: ' + c.set_aside_wrappers }),
        el('div', { class: 'census-seg-live', style: 'width:' + pct(c.live_tokens), title: 'Live tokens: ' + c.live_tokens })
      ),
      el('div', { class: 'lane-grid' },
        laneButton('watchlist', 'Watchlist (>=$50M)', c.watchlist),
        laneButton('early', 'Early Radar (<$50M)', c.early_below_floor),
        laneButton('aside', 'Wrappers / Bridges Set Aside', c.set_aside_wrappers),
        laneButton('live', 'Live Tokens Set Aside', c.live_tokens)
      ),
      el('p', {
        class: 'census-foot',
        text: 'Ranks ' + c.ranked_pre_token + ' pre-token rows (' + c.watchlist + ' watchlist + ' +
              c.early_below_floor + ' early <$50M + ' + c.unlisted_sub_protocols + ' discounted sub-modules); live tokens & custodial wrappers never leak onto the board.'
      })
    );

    // Card 2: Simultaneous Twice-Held-Out Validation for Value (Stage A) AND No-Token Survival (Stage B)
    var v = DATA.validation;
    var valTbl = buildMiniAblation('A: Value (N=' + v.clean_priced_n + ')', 'LOO', '5-Blk', v.value_ablation, true);
    var oddsTbl = buildMiniAblation('B: Survival (N=' + v.odds_pool_n + ')', '5-CV', '7-Blk', v.odds_ablation, false);

    var cardValidation = el('section', { class: 'card', 'aria-label': 'Twice-held-out model validation' },
      el('div', { class: 'kicker' },
        el('span', { text: '2 · Twice-Held-Out Peer & Survival Proof' }),
        el('b', { text: 'TVL + 7d Growth + No-Token Age all KEPT' })
      ),
      el('div', { class: 'calib-wrap' },
        renderCalibrationSvg(v.calibration_points),
        valTbl,
        oddsTbl
      )
    );

    // Card 3: Stated Formula & Live Farm Verdict Counts
    var f = DATA.fitted;
    var vCounts = { PRIORITY: 0, VIABLE: 0, SELECTIVE: 0, SKIP: 0 };
    DATA.rows.forEach(function (r) {
      var fv = farmOf(r).verdict;
      vCounts[fv] = (vCounts[fv] || 0) + 1;
    });

    var cardFormula = el('section', { class: 'card', 'aria-label': 'Valuation equation and farm verdicts' },
      el('div', { class: 'kicker' },
        el('span', { text: '3 · Stated Formula & Farm Verdicts' }),
        el('b', { text: f.version })
      ),
      el('div', { class: 'eq-box' },
        el('div', { text: 'V_peer = exp(' + f.intercept.toFixed(2) + ' + ' + f.tvl_slope.toFixed(2) + '*ln(TVL/$50M) + u_cat + ' + f.flow_weight.toFixed(2) + '*s7d)' }),
        el('div', { text: 'P_launch = d_sub * [p_inf*(1-G(age))/(1-p_inf*G(age))] * (1+0.14*s7d)' }),
        el('div', { text: 'Implied_EV = round(V_peer * P_launch) · mkt 7d ' + f.market_median_7d.toFixed(1) + '%' })
      ),
      el('div', { class: 'verdict-strip' },
        verdictChip('PRIORITY', 'Priority >=$45/h', vCounts.PRIORITY, 'priority'),
        verdictChip('VIABLE', 'Viable $15-45/h', vCounts.VIABLE, 'viable'),
        verdictChip('SELECTIVE', 'Selective >$0/h', vCounts.SELECTIVE, 'selective'),
        verdictChip('SKIP', 'Skip <=$0/h', vCounts.SKIP, 'skip')
      )
    );

    return el('div', { class: 'deck' }, cardCensus, cardValidation, cardFormula);
  }

  function laneButton(viewKey, label, count) {
    return el('button', { type: 'button', class: 'lane-item', 'aria-pressed': state.view === viewKey ? 'true' : 'false',
      onclick: function () { state.view = state.view === viewKey ? 'all' : viewKey; writeHash(); render(); }
    }, el('span', { text: label }), el('b', { text: String(count) }));
  }

  function verdictChip(vKey, label, count, cls) {
    return el('button', { type: 'button', class: 'v-chip ' + cls,
      onclick: function () {
        state.view = state.view === 'live' || state.view === 'aside' ? 'all' : state.view;
        state.verdict = state.verdict === vKey ? 'all' : vKey; writeHash(); render();
      }
    }, el('span', { text: label }), el('b', { text: String(count) }));
  }

  function renderToolbar() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Uncategorized'; }))).sort();
    var chainCounts = {};
    DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (ch) { chainCounts[ch] = (chainCounts[ch] || 0) + 1; }); });
    var topChains = Object.keys(chainCounts).sort(function (a, b) { return chainCounts[b] - chainCounts[a]; }).slice(0, 24);

    var search = el('input', { type: 'search', class: 'search-input', placeholder: 'Search protocol, category, chain...', value: state.q, 'aria-label': 'Search protocols' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });

    var views = [
      ['all', 'All Pre-Token (' + DATA.counts.ranked_pre_token + ')'],
      ['watchlist', 'Watchlist (' + DATA.counts.watchlist + ')'],
      ['early', 'Early <$50M (' + DATA.counts.early_below_floor + ')'],
      ['priority', 'Priority Farms'],
      ['live', 'Live Peers (' + DATA.counts.live_tokens + ')'],
      ['aside', 'Set-Aside (' + DATA.counts.set_aside_wrappers + ')']
    ];
    var segViews = el('div', { class: 'seg-group', role: 'group', 'aria-label': 'Radar lane view' },
      views.map(function (pair) {
        return el('button', { type: 'button', class: 'seg-btn', 'aria-pressed': state.view === pair[0] ? 'true' : 'false', text: pair[1],
          onclick: function () { state.view = pair[0]; writeHash(); render(); } });
      })
    );

    var catSel = el('select', { class: 'filter-select', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All Categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: state.category === c ? 'selected' : null }); })
    );
    catSel.addEventListener('change', function () { state.category = catSel.value; writeHash(); render(); });

    var chainSel = el('select', { class: 'filter-select', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All Chains' }),
      topChains.map(function (ch) { return el('option', { value: ch, text: ch + ' (' + chainCounts[ch] + ')', selected: state.chain === ch ? 'selected' : null }); })
    );
    chainSel.addEventListener('change', function () { state.chain = chainSel.value; writeHash(); render(); });

    var verdictSel = el('select', { class: 'filter-select', 'aria-label': 'Filter by farm verdict' },
      el('option', { value: 'all', text: 'All Verdicts' }),
      ['PRIORITY', 'VIABLE', 'SELECTIVE', 'SKIP'].map(function (v) { return el('option', { value: v, text: 'Verdict: ' + v, selected: state.verdict === v ? 'selected' : null }); })
    );
    verdictSel.addEventListener('change', function () { state.verdict = verdictSel.value; writeHash(); render(); });

    var dropBox = el('div', { class: 'wallet-group' },
      el('span', { class: 'wallet-label', text: 'Drop:' }),
      el('div', { class: 'seg-group', role: 'group', 'aria-label': 'Simulated community airdrop share' },
        [15, 22, 30].map(function (dPct) {
          return el('button', { type: 'button', class: 'seg-btn', 'aria-pressed': state.dropPct === dPct ? 'true' : 'false', text: dPct + '%',
            onclick: function () { state.dropPct = dPct; writeHash(); render(); } });
        })
      )
    );

    var walletBox = el('div', { class: 'wallet-group' },
      el('span', { class: 'wallet-label', text: 'Wallet:' }),
      el('div', { class: 'seg-group', role: 'group', 'aria-label': 'Simulated farm capital' },
        [[0, 'Auto'], [250, '$250'], [1000, '$1K'], [2500, '$2.5K'], [10000, '$10K']].map(function (w) {
          return el('button', { type: 'button', class: 'seg-btn', 'aria-pressed': state.wallet === w[0] ? 'true' : 'false', text: w[1],
            onclick: function () { state.wallet = w[0]; writeHash(); render(); } });
        })
      )
    );

    return el('div', { class: 'toolbar' }, search, segViews, catSel, chainSel, verdictSel, el('div', { class: 'sim-cluster' }, dropBox, walletBox));
  }

  function filteredPreTokenRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      var f = farmOf(r);
      if (state.view === 'watchlist' && r.lane !== 'watchlist') return false;
      if (state.view === 'early' && r.lane !== 'early') return false;
      if (state.view === 'sub_protocol' && r.lane !== 'sub_protocol') return false;
      if (state.view === 'priority' && f.verdict !== 'PRIORITY') return false;
      if (state.category !== 'all' && (r.category || 'Uncategorized') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.verdict !== 'all' && f.verdict !== state.verdict) return false;
      if (!q) return true;
      var hay = (r.name + ' ' + r.slug + ' ' + (r.category || '') + ' ' + (r.chains || []).join(' ')).toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }

  function sortRows(list) {
    var k = state.sort;
    var d = state.dir;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (k === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (k === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (k === 'growth') { av = a.change_7d === null ? -9999 : a.change_7d; bv = b.change_7d === null ? -9999 : b.change_7d; }
      else if (k === 'age') { av = a.age_days === null ? 99999 : a.age_days; bv = b.age_days === null ? 99999 : b.age_days; }
      else if (k === 'standalone') { av = a.standalone_mcap_usd; bv = b.standalone_mcap_usd; }
      else if (k === 'odds') { av = a.launch_odds; bv = b.launch_odds; }
      else if (k === 'net_hr') { av = farmOf(a).net_per_hour_usd; bv = farmOf(b).net_per_hour_usd; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -d;
      if (av > bv) return d;
      return a.rank - b.rank;
    });
  }

  function sortTh(key, label, rightAlign) {
    var active = state.sort === key;
    return el('th', { scope: 'col', class: rightAlign ? 'right' : null },
      el('button', { type: 'button', text: label + (active ? (state.dir < 0 ? ' ↓' : ' ↑') : ''),
        onclick: function () {
          if (state.sort === key) state.dir = -state.dir;
          else { state.sort = key; state.dir = key === 'name' ? 1 : -1; }
          writeHash(); render();
        }
      })
    );
  }

  function renderFilterBanner(shownCount, totalPool, noun) {
    var chips = [];
    if (state.view !== 'all') chips.push('View: ' + state.view);
    if (state.category !== 'all') chips.push('Category: ' + state.category);
    if (state.chain !== 'all') chips.push('Chain: ' + state.chain);
    if (state.verdict !== 'all') chips.push('Verdict: ' + state.verdict);
    if (state.wallet > 0) chips.push('Wallet: $' + state.wallet.toLocaleString('en-US'));
    if (state.dropPct !== 22) chips.push('Drop Float: ' + state.dropPct + '%');
    if (state.basis !== 'ev') chips.push('Basis: Standalone Peer Mcap');
    if (state.q) chips.push('Query: "' + state.q + '"');
    if (state.sort !== 'implied') chips.push('Sorted by: ' + state.sort + (state.dir < 0 ? ' desc' : ' asc'));

    return el('div', { class: 'Active-summary' },
      el('div', { class: 'filter-chips' },
        el('span', { text: 'Showing ' + shownCount + ' of ' + totalPool + ' ' + noun + ' · Click any pre-token row for its 4-peer LOO proof & 8-step costed farm plan.' }),
        chips.map(function (c) { return el('span', { class: 'active-chip', text: c }); })
      ),
      chips.length > 0 ? el('button', { type: 'button', class: 'reset-btn', text: 'Reset filters',
        onclick: function () {
          state.view = 'all'; state.q = ''; state.category = 'all'; state.chain = 'all';
          state.verdict = 'all'; state.sort = 'implied'; state.dir = -1; state.wallet = 0;
          state.dropPct = 22; state.basis = 'ev'; writeHash(); render();
        }
      }) : null
    );
  }

  function renderPreTokenBoard() {
    var list = sortRows(filteredPreTokenRows());
    var banner = renderFilterBanner(list.length, DATA.counts.ranked_pre_token, 'pre-token protocols');
    if (list.length === 0) {
      return el('div', null, banner,
        el('div', { class: 'board-panel empty-state' },
          el('p', { text: 'No pre-token protocol matches the current filter combination.' })
        )
      );
    }

    var maxEv = DATA.rows[0] ? DATA.rows[0].implied_value_usd : 1;
    var tbody = el('tbody', null, list.map(function (r) {
      var f = farmOf(r);
      var gCls = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var exStr = (r.excess_7d >= 0 ? '+' : '') + r.excess_7d.toFixed(1) + '%';
      var laneLabel = r.lane === 'watchlist' ? 'WATCHLIST' : r.lane === 'early' ? 'EARLY <$50M' : 'SUB-MODULE';
      var chainLabel = (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '') : 'unlisted');
      var barPct = Math.max(3, Math.round((r.implied_value_usd / maxEv) * 100));

      return el('tr', {
        tabindex: '0',
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        onclick: function () { openProtocolDetail(r.slug); },
        onkeydown: function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openProtocolDetail(r.slug); }
        }
      },
        el('td', { class: 'num', text: '#' + r.rank }),
        el('td', null,
          el('div', { class: 'proto-cell' },
            el('div', { class: 'proto-name' }, el('span', { text: r.name })),
            el('div', { class: 'proto-meta', text: (r.category || 'Uncategorized') + ' · ' + chainLabel })
          )
        ),
        el('td', null, el('span', { class: 'lane-pill lane-' + r.lane, text: laneLabel })),
        el('td', { class: 'num right', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num right ' + gCls, text: fmtPct(r.change_7d) + ' (' + exStr + ')' }),
        el('td', { class: 'num right', text: fmtShortAge(r.age_days) }),
        el('td', { class: 'num right', text: fmtUsd(r.standalone_mcap_usd) }),
        el('td', { class: 'right' }, el('span', { class: 'odds-pill', text: Math.round(r.launch_odds * 100) + '%' })),
        el('td', { class: 'right' },
          el('div', { class: 'ev-cell' },
            el('div', { class: 'ev-bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + barPct + '%' })),
            el('b', { class: 'num', text: fmtUsd(r.implied_value_usd) })
          )
        ),
        el('td', { class: 'right' },
          el('span', {
            class: 'verdict-badge verdict-' + f.verdict,
            text: f.verdict + ' · ' + fmtSignedUsd(f.net_per_hour_usd) + '/h'
          })
        ),
        el('td', { class: 'num right', text: '$' + f.capital_usd + ' on ' + f.chain + ' (' + f.steps.length + ' steps)' })
      );
    }));

    return el('div', null,
      banner,
      el('div', { class: 'board-panel' },
        el('div', { class: 'table-scroll' },
          el('table', { class: 'radar-table' },
            el('thead', null, el('tr', null,
              sortTh('implied', 'Rank', false),
              sortTh('name', 'Protocol & Chains', false),
              el('th', { scope: 'col', text: 'Lane' }),
              sortTh('tvl', 'TVL', true),
              sortTh('growth', '7d (vs Mkt)', true),
              sortTh('age', 'No-Token Age', true),
              sortTh('standalone', 'Peer Mcap', true),
              sortTh('odds', 'Token Odds', true),
              sortTh('implied', 'Implied Launch EV', true),
              sortTh('net_hr', 'Farm Verdict ($/hr)', true),
              el('th', { scope: 'col', class: 'right', text: 'Plan Scale & Route' })
            )),
            tbody
          )
        )
      )
    );
  }

  function renderLivePeersTable() {
    var q = state.q.trim().toLowerCase();
    var list = DATA.live_peers.filter(function (p) {
      if (state.category !== 'all' && (p.category || 'Uncategorized') !== state.category) return false;
      if (state.chain !== 'all' && (p.chains || []).indexOf(state.chain) < 0) return false;
      return !q || (p.name + ' ' + (p.symbol || '') + ' ' + (p.category || '') + ' ' + (p.chains || []).join(' ')).toLowerCase().indexOf(q) >= 0;
    });
    var banner = renderFilterBanner(list.length, DATA.live_peers.length, 'live-token protocols (set aside from pre-token ranking; ' + DATA.counts.live_priced + ' carry mcap_usd to fit our peer model)');
    return el('div', null, banner, el('div', { class: 'board-panel' }, el('div', { class: 'table-scroll' },
      el('table', { class: 'radar-table' },
        el('thead', null, el('tr', null, el('th', { text: 'Status' }), el('th', { text: 'Live Protocol' }), el('th', { text: 'Ticker' }), el('th', { text: 'Category' }), el('th', { class: 'right', text: 'TVL' }), el('th', { class: 'right', text: 'Recorded Mcap' }), el('th', { class: 'right', text: 'M/TVL' }), el('th', { class: 'right', text: '7d Change' }))),
        el('tbody', null, list.slice(0, 160).map(function (p) {
          return el('tr', null,
            el('td', null, el('span', { class: 'lane-pill lane-early', text: 'LIVE TOKEN' })),
            el('td', { text: p.name }), el('td', { class: 'num', text: p.symbol || 'gecko-listed' }), el('td', { text: p.category || 'Uncategorized' }),
            el('td', { class: 'num right', text: fmtUsd(p.tvl_usd) }), el('td', { class: 'num right', text: p.mcap_usd ? fmtUsd(p.mcap_usd) : 'unreported' }),
            el('td', { class: 'num right', text: p.multiple !== null ? p.multiple.toFixed(2) + 'x' : 'n/a' }),
            el('td', { class: 'num right ' + ((p.change_7d || 0) >= 0 ? 'pos' : 'neg'), text: fmtPct(p.change_7d) })
          );
        }))
      )
    )));
  }

  function renderSetAsideTable() {
    var q = state.q.trim().toLowerCase();
    var list = DATA.set_aside.filter(function (p) { return !q || (p.name + ' ' + (p.category || '') + ' ' + p.reason).toLowerCase().indexOf(q) >= 0; });
    var banner = renderFilterBanner(list.length, DATA.set_aside.length, 'non-launch wrappers, bridges, staking receipts, CEXs & versioned pools');
    return el('div', null, banner, el('div', { class: 'board-panel' }, el('div', { class: 'table-scroll' },
      el('table', { class: 'radar-table' },
        el('thead', null, el('tr', null, el('th', { text: 'Rule Gate' }), el('th', { text: 'Protocol / Product' }), el('th', { text: 'Category' }), el('th', { class: 'right', text: 'TVL' }), el('th', { text: 'Why Set Aside from Pre-Token Launch Ranking' }))),
        el('tbody', null, list.map(function (p) {
          return el('tr', null, el('td', null, el('span', { class: 'verdict-badge verdict-SKIP', text: p.reason_code.toUpperCase() })), el('td', { text: p.name }), el('td', { text: p.category || 'Uncategorized' }), el('td', { class: 'num right', text: fmtUsd(p.tvl_usd) }), el('td', { text: p.reason }));
        }))
      )
    )));
  }

  var scrim = el('div', {
    class: 'drawer-scrim',
    hidden: 'hidden',
    onclick: function (e) { if (e.target === scrim) closeDetail(); }
  });

  function closeDetail() {
    state.selected = null;
    scrim.setAttribute('hidden', 'hidden');
    writeHash();
    render();
  }

  function openProtocolDetail(slug) {
    var row = null;
    for (var i = 0; i < DATA.rows.length; i++) {
      if (DATA.rows[i].slug === slug) { row = DATA.rows[i]; break; }
    }
    if (!row) return;
    state.selected = slug;
    writeHash();

    var check = MODEL.recomputeImpliedValue(row, DATA.fitted);
    var farm = farmOf(row);
    var mt = row.model_terms;
    var laneTitle = row.lane === 'watchlist' ? 'WATCHLIST (>=$50M)' : row.lane === 'early' ? 'EARLY RADAR (<$50M)' : 'SUB-MODULE (DISCOUNTED)';

    scrim.textContent = '';
    var drawer = el('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': row.name + ' dossier' },
      el('div', { class: 'drawer-head' },
        el('div', null,
          el('div', { class: 'brand-group' },
            el('span', { class: 'lane-pill lane-' + row.lane, text: 'RANK #' + row.rank + ' · ' + laneTitle }),
            el('span', { class: 'verdict-badge verdict-' + farm.verdict, text: farm.verdict + ' · ' + fmtSignedUsd(farm.net_per_hour_usd) + '/hr' })
          ),
          el('h2', { class: 'drawer-title', text: row.name }),
          el('p', {
            class: 'proto-meta',
            text: (row.category || 'Uncategorized') + ' · Chains: ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'unlisted') +
                  ' · Listed: ' + (row.listed_at || 'unreported') + ' (' + fmtAge(row.age_days) + ' with no token recorded)'
          })
        ),
        el('button', { type: 'button', class: 'close-btn', text: 'Close [Esc]', onclick: closeDetail })
      ),

      el('div', { class: 'drawer-grid' },
        // Left column: Exact Valuation + Survival Math + Nearest Live Peers
        el('div', { class: 'sub-card' },
          el('h3', { text: 'Valuation & Survival Audit (recomputeImpliedValue)' }),
          el('div', { class: 'kv-list' },
            kvRow('Snapshot TVL & 7d flow', fmtUsd(row.tvl_usd) + ' (' + fmtPct(row.change_7d) + ', ' + fmtPct(row.excess_7d) + ' vs mkt)'),
            kvRow('Huber base + TVL^' + DATA.fitted.tvl_slope.toFixed(2), mt.log_base.toFixed(2) + ' + (' + mt.tvl_term.toFixed(2) + ')'),
            kvRow('Sector / Category / 7d shift', (mt.sector_adj >= 0 ? '+' : '') + mt.sector_adj.toFixed(2) + ' / ' + (mt.category_adj >= 0 ? '+' : '') + mt.category_adj.toFixed(2) + ' / ' + (mt.flow_term >= 0 ? '+' : '') + mt.flow_term.toFixed(3)),
            kvRow('Peer Standalone Mcap (V_peer)', fmtExactUsd(row.standalone_mcap_usd)),
            kvRow('Peer token rate / age CDF', Math.round(mt.eventual_token_prob * 100) + '% / ' + Math.round(mt.launched_by_age_cdf * 100) + '%'),
            kvRow('Conditional Launch Odds', (row.launch_odds * 100).toFixed(1) + '%' + (mt.sub_protocol_factor < 1 ? ' (x0.35 sub)' : '')),
            kvRow('Implied Launch EV (board)', fmtExactUsd(row.implied_value_usd) + (check.implied === row.implied_value_usd ? ' == JS' : ''), true)
          ),
          el('h3', { text: '4 Nearest Inlier Priced Peers (Actual vs Blind LOO)' }),
          el('table', { class: 'peers-mini' },
            el('thead', null, el('tr', null,
              el('th', { text: 'Live Peer' }),
              el('th', { text: 'Category' }),
              el('th', { class: 'right', text: 'TVL' }),
              el('th', { class: 'right', text: 'Mcap' }),
              el('th', { class: 'right', text: 'LOO' }),
              el('th', { class: 'right', text: 'M/TVL' })
            )),
            el('tbody', null, (row.nearest_peers || []).map(function (p) {
              return el('tr', null,
                el('td', { text: p.name }),
                el('td', { text: p.category }),
                el('td', { class: 'num right', text: fmtUsd(p.tvl_usd) }),
                el('td', { class: 'num right', text: fmtUsd(p.mcap_usd) }),
                el('td', { class: 'num right', text: fmtUsd(p.loo_pred_usd) }),
                el('td', { class: 'num right', text: p.multiple.toFixed(2) + 'x' })
              );
            }))
          )
        ),

        // Right column: Net Farm Waterfall & Interactive Basis Toggle
        el('div', { class: 'sub-card' },
          el('div', { class: 'kicker' },
            el('h3', { text: 'Costed Farm Waterfall ($' + farm.capital_usd + ' · ' + farm.airdrop_pool_pct + '% float)' }),
            el('div', { class: 'seg-group' },
              el('button', {
                type: 'button', class: 'seg-btn', 'aria-pressed': state.basis === 'ev' ? 'true' : 'false',
                text: 'EV Basis', onclick: function () { state.basis = 'ev'; writeHash(); render(); }
              }),
              el('button', {
                type: 'button', class: 'seg-btn', 'aria-pressed': state.basis === 'standalone' ? 'true' : 'false',
                text: 'Peer Mcap', onclick: function () { state.basis = 'standalone'; writeHash(); render(); }
              })
            )
          ),
          renderWaterfallSvg(farm),
          el('div', { class: 'kv-list' },
            kvRow('Execution route', farm.chain + (farm.secondary_chain ? ' + ' + farm.secondary_chain : ' single-chain')),
            kvRow('Capital & hold window', '$' + farm.capital_usd.toLocaleString('en-US') + ' · ' + farm.hold_days + 'd (' + farm.active_minutes + 'm active)'),
            kvRow('Txs & per-tx gas', farm.total_txs + ' txs @ $' + farm.gas_per_tx_usd.toFixed(2) + ' + $' + farm.bridge_usd.toFixed(2) + ' br.'),
            kvRow('Drop & dilution model', farm.airdrop_pool_pct + '% float, (c/$1k)^0.75'),
            kvRow('Farm verdict', farm.verdict, true)
          ),
          el('p', { class: 'proto-meta', text: farm.verdict_reason })
        )
      ),

      // Full 8-step costed execution plan
      el('div', { class: 'plan-box' },
        el('div', { class: 'plan-head' },
          el('h3', { text: 'Concrete ' + farm.steps.length + '-Step Execution Plan (Day · Action · Tx · Cost · Time)' }),
          el('span', { class: 'proto-meta num', text: 'Total: ' + farm.total_txs + ' txs · $' + farm.total_cost_usd.toFixed(2) + ' cost · ' + farm.active_minutes + 'm active' })
        ),
        el('ol', { class: 'step-list' }, farm.steps.map(function (s, idx) {
          return el('li', { class: 'step-item' },
            el('span', { class: 'step-day', text: (idx + 1) + '. ' + s.day }),
            el('span', { class: 'step-act', text: s.action }),
            el('span', { class: 'step-cost', text: s.tx_count + ' tx · $' + s.cost_usd.toFixed(2) + ' · ' + s.active_min + 'm' })
          );
        }))
      )
    );

    scrim.appendChild(drawer);
    scrim.removeAttribute('hidden');
  }

  function kvRow(k, v, isTotal) {
    return el('div', { class: 'kv-row' + (isTotal ? ' total' : '') },
      el('span', { text: k }),
      el('b', { class: 'num', text: v })
    );
  }

  function render() {
    root.textContent = '';
    var page = el('div', { class: 'page' },
      renderMasthead(),
      renderDeck(),
      renderToolbar(),
      state.view === 'live'
        ? renderLivePeersTable()
        : state.view === 'aside'
          ? renderSetAsideTable()
          : renderPreTokenBoard()
    );
    root.appendChild(page);
    root.appendChild(scrim);
    root.setAttribute('aria-busy', 'false');
    if (state.selected) openProtocolDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('hashchange', function () {
    readHash();
    render();
  });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.selected) closeDetail();
  });
})();
