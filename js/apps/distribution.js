/* ============================================================================
 * CASIO fx-CG50 Emulator - App I: Distribution (distribution.js)
 * OS 3.60+ Interactive Graphical Distribution App!
 * Supports all 8 fx-CG50 distributions:
 *   Continuous: Normal, Student-t, Chi-square, F
 *   Discrete:   Binomial, Poisson, Geometric, Hypergeometric
 * Features parameter setup screen + live interactive shaded curve/bar chart
 * with clickable tail modes (Left ◀, Right ▶, Interval ◀▶, Point/Central) and
 * live two-way Lower/Upper/x <-> p (Inverse) editing directly below the graph!
 * ============================================================================ */
(function (global) {
  'use strict';

  const CG50 = (global.CG50 = global.CG50 || {});
  CG50.Apps = CG50.Apps || {};

  const DIST_FAMILIES = [
    { id: 'normal', name: 'Normal', kind: 'cont', params: [{ k: 'sd', lbl: 'σ', val: 1 }, { k: 'mu', lbl: 'μ', val: 0 }] },
    { id: 't', name: 'Student-t', kind: 'cont', params: [{ k: 'df', lbl: 'df', val: 10 }] },
    { id: 'chi2', name: 'Chi-square', kind: 'cont', params: [{ k: 'df', lbl: 'df', val: 5 }] },
    { id: 'f', name: 'F', kind: 'cont', params: [{ k: 'd1', lbl: 'n:df', val: 5 }, { k: 'd2', lbl: 'd:df', val: 10 }] },
    { id: 'binom', name: 'Binomial', kind: 'disc', params: [{ k: 'n', lbl: 'n', val: 10 }, { k: 'p', lbl: 'p', val: 0.5 }] },
    { id: 'poisson', name: 'Poisson', kind: 'disc', params: [{ k: 'lam', lbl: 'λ', val: 4 }] },
    { id: 'geom', name: 'Geometric', kind: 'disc', params: [{ k: 'p', lbl: 'p', val: 0.3 }] },
    { id: 'hyper', name: 'Hypergeometric', kind: 'disc', params: [{ k: 'n', lbl: 'n', val: 5 }, { k: 'M', lbl: 'M', val: 10 }, { k: 'N', lbl: 'N', val: 30 }] }
  ];

  // Views: 'SELECT' | 'PARAMS' | 'GRAPH'
  let view = 'SELECT';
  let selCursor = 0, selScroll = 0;
  let paramCursor = 0, paramEditing = false, paramBuf = '';

  // Active interactive graph state
  // tailMode: 'LEFT' (X<=U) | 'RIGHT' (X>=L) | 'BETWEEN' (L<=X<=U) | 'POINT' (X=x disc) / 'CENTRAL' (sym cont)
  let tailMode = 'LEFT';
  let lower = -1, upper = 1, pointX = 3, prob = 0.5;
  let boxCursor = 0; // index into active editable boxes under graph
  let boxEditing = false, boxBuf = '';
  let saveFlash = '';

  function getFam() { return DIST_FAMILIES[selCursor]; }
  function getPMap() {
    const m = {};
    getFam().params.forEach(p => { m[p.k] = p.val; });
    return m;
  }

  function onEnter() {
    view = 'SELECT';
    paramEditing = false;
    boxEditing = false;
  }

  function initGraphDefaults() {
    const fam = getFam();
    const p = getPMap();
    if (fam.id === 'normal') {
      tailMode = 'BETWEEN'; lower = p.mu - p.sd; upper = p.mu + p.sd;
    } else if (fam.id === 't') {
      tailMode = 'BETWEEN'; lower = -1.5; upper = 1.5;
    } else if (fam.id === 'chi2') {
      tailMode = 'RIGHT'; lower = p.df; upper = p.df * 2;
    } else if (fam.id === 'f') {
      tailMode = 'RIGHT'; lower = 2; upper = 5;
    } else if (fam.id === 'binom') {
      tailMode = 'LEFT'; lower = 0; upper = Math.floor(p.n * p.p); pointX = Math.round(p.n * p.p);
    } else if (fam.id === 'poisson') {
      tailMode = 'LEFT'; lower = 0; upper = Math.floor(p.lam); pointX = Math.round(p.lam);
    } else if (fam.id === 'geom') {
      tailMode = 'LEFT'; lower = 1; upper = 3; pointX = 2;
    } else if (fam.id === 'hyper') {
      tailMode = 'LEFT'; lower = 0; upper = Math.min(p.n, Math.floor(p.n * p.M / p.N)); pointX = upper;
    }
    recomputeProbFromBounds();
    boxCursor = 0;
    boxEditing = false;
    boxBuf = '';
  }

  function recomputeProbFromBounds() {
    const fam = getFam(), p = getPMap(), S = CG50.StatsCore;
    if (fam.kind === 'cont') {
      const cdf = x => {
        if (fam.id === 'normal') return S.normalCdf(x, p.mu, p.sd);
        if (fam.id === 't') return S.tCdf(x, p.df);
        if (fam.id === 'chi2') return S.chi2Cdf(x, p.df);
        if (fam.id === 'f') return S.fCdf(x, p.d1, p.d2);
        return NaN;
      };
      if (tailMode === 'LEFT') prob = cdf(upper);
      else if (tailMode === 'RIGHT') prob = 1 - cdf(lower);
      else prob = Math.max(0, cdf(upper) - cdf(lower));
    } else {
      const pmf = k => {
        if (fam.id === 'binom') return S.binomPmf(Math.round(k), Math.round(p.n), p.p);
        if (fam.id === 'poisson') return S.poissonPmf(Math.round(k), p.lam);
        if (fam.id === 'geom') return S.geomPmf(Math.round(k), p.p);
        return S.hyperPmf(Math.round(k), Math.round(p.n), Math.round(p.M), Math.round(p.N));
      };
      const rangeCdf = (lo, hi) => {
        if (fam.id === 'binom') return S.binomCdfRange(lo, hi, Math.round(p.n), p.p);
        if (fam.id === 'poisson') return S.poissonCdfRange(lo, hi, p.lam);
        if (fam.id === 'geom') return S.geomCdfRange(lo, hi, p.p);
        return S.hyperCdfRange(lo, hi, Math.round(p.n), Math.round(p.M), Math.round(p.N));
      };
      if (tailMode === 'POINT') prob = pmf(pointX);
      else if (tailMode === 'LEFT') prob = rangeCdf(fam.id === 'geom' ? 1 : 0, upper);
      else if (tailMode === 'RIGHT') prob = rangeCdf(lower, fam.id === 'binom' ? p.n : fam.id === 'hyper' ? p.n : Infinity);
      else prob = rangeCdf(lower, upper);
    }
    prob = Number.isFinite(prob) ? Math.max(0, Math.min(1, prob)) : NaN;
  }

  function recomputeBoundsFromProb(targetP) {
    const fam = getFam(), p = getPMap(), S = CG50.StatsCore;
    if (!(targetP > 0 && targetP < 1)) return;
    prob = targetP;

    if (fam.kind === 'cont') {
      const inv = q => {
        if (fam.id === 'normal') return S.normalInv(q, p.mu, p.sd);
        if (fam.id === 't') return S.tInv(q, p.df);
        if (fam.id === 'chi2') return S.chi2Inv(q, p.df);
        return S.fInv(q, p.d1, p.d2);
      };
      if (tailMode === 'LEFT') upper = inv(targetP);
      else if (tailMode === 'RIGHT') lower = inv(1 - targetP);
      else {
        // Symmetric / Central interval around median
        lower = inv(0.5 - targetP / 2);
        upper = inv(0.5 + targetP / 2);
      }
    } else {
      const invDisc = q => {
        if (fam.id === 'binom') return S.binomInv(q, Math.round(p.n), p.p);
        if (fam.id === 'poisson') return S.poissonInv(q, p.lam);
        if (fam.id === 'geom') return S.geomInv(q, p.p);
        return S.hyperInv(q, Math.round(p.n), Math.round(p.M), Math.round(p.N));
      };
      if (tailMode === 'LEFT' || tailMode === 'POINT') {
        upper = invDisc(targetP);
        pointX = upper;
      } else if (tailMode === 'RIGHT') {
        lower = invDisc(1 - targetP);
      } else {
        lower = invDisc(Math.max(0.001, 0.5 - targetP / 2));
        upper = invDisc(Math.min(0.999, 0.5 + targetP / 2));
      }
      recomputeProbFromBounds();
    }
  }

  function getActiveBoxes() {
    const fam = getFam();
    if (fam.kind === 'disc' && tailMode === 'POINT') {
      return [{ id: 'x', label: 'x', val: pointX }, { id: 'p', label: 'p', val: prob }];
    }
    if (tailMode === 'LEFT') {
      return [{ id: 'upper', label: 'Upper', val: upper }, { id: 'p', label: 'p', val: prob }];
    }
    if (tailMode === 'RIGHT') {
      return [{ id: 'lower', label: 'Lower', val: lower }, { id: 'p', label: 'p', val: prob }];
    }
    return [
      { id: 'lower', label: 'Low', val: lower },
      { id: 'upper', label: 'Upp', val: upper },
      { id: 'p', label: 'p', val: prob }
    ];
  }

  function insertText(txt) {
    if (view === 'PARAMS') { paramEditing = true; paramBuf += txt; render(); return; }
    if (view === 'GRAPH') { boxEditing = true; boxBuf += txt; render(); return; }
  }

  function commitParam() {
    if (!paramEditing) return;
    const p = getFam().params[paramCursor];
    if (p && paramBuf.trim() !== '') {
      try {
        const v = CG50.MathCore.toReal(CG50.MathCore.evaluate(paramBuf, CG50.State.getEvalEnv()));
        if (Number.isFinite(v)) p.val = v;
      } catch {}
    }
    paramEditing = false; paramBuf = '';
  }

  function commitBox() {
    if (!boxEditing) return;
    const boxes = getActiveBoxes();
    const b = boxes[boxCursor];
    if (b && boxBuf.trim() !== '') {
      try {
        const v = CG50.MathCore.toReal(CG50.MathCore.evaluate(boxBuf, CG50.State.getEvalEnv()));
        if (Number.isFinite(v)) {
          if (b.id === 'lower') { lower = v; recomputeProbFromBounds(); }
          else if (b.id === 'upper') { upper = v; recomputeProbFromBounds(); }
          else if (b.id === 'x') { pointX = Math.round(v); recomputeProbFromBounds(); }
          else if (b.id === 'p') { recomputeBoundsFromProb(v); }
        }
      } catch {}
    }
    boxEditing = false; boxBuf = '';
  }

  function render() {
    const LCD = CG50.LCD;
    const st = CG50.State.get();
    const M = CG50.MathCore;

    if (view === 'SELECT') {
      LCD.renderStatusBar({ centerTitle: 'Distribution' });
      const vis = 7;
      if (selCursor < selScroll) selScroll = selCursor;
      if (selCursor >= selScroll + vis) selScroll = selCursor - vis + 1;

      const rows = DIST_FAMILIES.slice(selScroll, selScroll + vis).map((f, i) => {
        const idx = selScroll + i;
        const sel = idx === selCursor ? ' is-selected' : '';
        const tag = f.kind === 'cont' ? 'Continuous' : 'Discrete';
        return `<div class="cg-row${sel}" data-di="${idx}"><span>${idx + 1}: ${f.name}</span><span class="cg-dim">${tag}</span></div>`;
      }).join('');

      const body = LCD.setBody(`<div class="cg-list">${rows}</div>`);
      body.querySelectorAll('.cg-row').forEach(el => {
        el.addEventListener('click', () => {
          const idx = parseInt(el.dataset.di, 10);
          if (idx === selCursor) { paramCursor = 0; paramEditing = false; view = 'PARAMS'; render(); }
          else { selCursor = idx; render(); }
        });
      });
      LCD.renderSoftkeys(['OPEN', null, null, null, null, null]);
      return;
    }

    if (view === 'PARAMS') {
      const fam = getFam();
      LCD.renderStatusBar({ centerTitle: fam.name });
      const rows = fam.params.map((p, i) => {
        const sel = i === paramCursor ? ' is-selected' : '';
        const disp = (i === paramCursor && paramEditing) ? paramBuf + '▏' : M.formatReal(p.val, st.setup);
        return `<div class="cg-row${sel}" data-pi="${i}"><span>${p.lbl}</span><span>= ${LCD.escapeHTML(disp)}</span></div>`;
      }).join('');
      const body = LCD.setBody(`
        <div class="cg-form">
          <div class="cg-form-title">${fam.name} Parameters</div>
          ${rows}
          <div class="cg-hint">Press [EXE] or [F1] to open interactive graph</div>
        </div>
      `);
      body.querySelectorAll('.cg-row').forEach(el => {
        el.addEventListener('click', () => { commitParam(); paramCursor = parseInt(el.dataset.pi, 10); render(); });
      });
      LCD.renderSoftkeys(['DRAW', null, null, null, null, 'BACK']);
      return;
    }

    // Interactive Graphical Distribution View (OS 3.60+ style!)
    const fam = getFam();
    const p = getPMap();
    const paramSummary = fam.params.map(x => `${x.lbl}=${M.formatReal(x.val, st.setup)}`).join(' ');
    LCD.renderStatusBar({ centerTitle: fam.name, rightText: paramSummary });

    const boxes = getActiveBoxes();
    boxCursor = Math.min(boxCursor, boxes.length - 1);

    const boxesHTML = boxes.map((b, i) => {
      const sel = i === boxCursor ? ' dist-box-sel' : '';
      const disp = (i === boxCursor && boxEditing)
        ? boxBuf + '▏'
        : b.id === 'p' ? (Number.isFinite(b.val) ? b.val.toFixed(6) : 'Err') : M.formatReal(b.val, st.setup);
      return `<div class="dist-box${sel}" data-bi="${i}"><span class="dist-box-lbl">${b.label}=</span><span class="dist-box-val">${LCD.escapeHTML(disp)}</span></div>`;
    }).join('');

    let extraLine = saveFlash;
    if (!extraLine && fam.id === 'normal') {
      const zL = (lower - p.mu) / p.sd, zU = (upper - p.mu) / p.sd;
      extraLine = tailMode === 'LEFT' ? `z=${zU.toFixed(4)}` : tailMode === 'RIGHT' ? `z=${zL.toFixed(4)}` : `zLow=${zL.toFixed(3)}  zUpp=${zU.toFixed(3)}`;
    } else if (!extraLine) {
      extraLine = tailMode === 'LEFT' ? 'P(X ≤ Upper)' : tailMode === 'RIGHT' ? 'P(X ≥ Lower)' : tailMode === 'POINT' ? 'P(X = x)' : 'P(Low ≤ X ≤ Upp)';
    }

    const body = LCD.setBody(`
      <div class="dist-wrap">
        <div class="dist-canvas-host"></div>
        <div class="dist-subline">${LCD.escapeHTML(extraLine)}</div>
        <div class="dist-boxes">${boxesHTML}</div>
      </div>
    `);
    const { canvas, ctx, width: W, height: H } = LCD.createCanvas(384, 114);
    body.querySelector('.dist-canvas-host').appendChild(canvas);
    drawInteractiveDist(ctx, W, H, fam, p);

    body.querySelectorAll('.dist-box').forEach(el => {
      el.addEventListener('click', () => { commitBox(); boxCursor = parseInt(el.dataset.bi, 10); saveFlash = ''; render(); });
    });

    const f4Label = fam.kind === 'disc' ? 'X=x' : '◀●▶';
    LCD.renderSoftkeys([
      { label: '◀ Left', active: tailMode === 'LEFT' },
      { label: 'Right ▶', active: tailMode === 'RIGHT' },
      { label: '◀Mid▶', active: tailMode === 'BETWEEN' },
      { label: f4Label, active: tailMode === 'POINT' || tailMode === 'CENTRAL' },
      'PARAM',
      '→Ans'
    ]);
  }

  function drawInteractiveDist(ctx, W, H, fam, p) {
    const S = CG50.StatsCore;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    const axisY = H - 15;

    if (fam.kind === 'cont') {
      let xmin, xmax, pdf;
      if (fam.id === 'normal') {
        xmin = p.mu - 4 * p.sd; xmax = p.mu + 4 * p.sd;
        pdf = x => S.normalPdf(x, p.mu, p.sd);
      } else if (fam.id === 't') {
        xmin = -4.5; xmax = 4.5;
        pdf = x => S.tPdf(x, p.df);
      } else if (fam.id === 'chi2') {
        xmin = 0; xmax = Math.max(12, p.df + 4 * Math.sqrt(2 * p.df));
        pdf = x => S.chi2Pdf(x, p.df);
      } else {
        xmin = 0; xmax = Math.max(5, Math.min(15, 2 + 12 / Math.max(2, p.d2 - 2)));
        pdf = x => S.fPdf(x, p.d1, p.d2);
      }

      const N = 220, pts = [];
      let maxY = 0;
      for (let i = 0; i <= N; i++) {
        const x = xmin + (i / N) * (xmax - xmin);
        const y = pdf(x);
        const vy = Number.isFinite(y) ? y : 0;
        if (i > 2 && vy > maxY) maxY = vy;
        pts.push({ x, y: vy });
      }
      if (maxY <= 0) maxY = 1;
      const px = x => 16 + ((x - xmin) / (xmax - xmin)) * (W - 32);
      const py = y => axisY - (Math.min(y, maxY * 1.08) / (maxY * 1.12)) * (axisY - 8);

      const lo = tailMode === 'LEFT' ? xmin : Math.max(xmin, lower);
      const hi = tailMode === 'RIGHT' ? xmax : Math.min(xmax, upper);

      // Shaded area
      if (lo < hi) {
        ctx.fillStyle = 'rgba(0, 148, 224, 0.38)';
        ctx.beginPath();
        ctx.moveTo(px(lo), axisY);
        for (const pt of pts) if (pt.x >= lo && pt.x <= hi) ctx.lineTo(px(pt.x), py(pt.y));
        ctx.lineTo(px(hi), axisY);
        ctx.closePath();
        ctx.fill();
      }

      // Curve outline
      ctx.strokeStyle = '#075985'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      pts.forEach((pt, i) => i === 0 ? ctx.moveTo(px(pt.x), py(pt.y)) : ctx.lineTo(px(pt.x), py(pt.y)));
      ctx.stroke();

      // Vertical bound markers
      ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 1; ctx.setLineDash([3, 2]);
      if (tailMode !== 'LEFT' && lower >= xmin && lower <= xmax) {
        ctx.beginPath(); ctx.moveTo(px(lower), 6); ctx.lineTo(px(lower), axisY); ctx.stroke();
      }
      if (tailMode !== 'RIGHT' && upper >= xmin && upper <= xmax) {
        ctx.beginPath(); ctx.moveTo(px(upper), 6); ctx.lineTo(px(upper), axisY); ctx.stroke();
      }
      ctx.setLineDash([]);

      // Axis & tick labels
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(12, axisY); ctx.lineTo(W - 12, axisY); ctx.stroke();
      ctx.fillStyle = '#334155'; ctx.font = '9px "Courier Prime", "Courier New", monospace';
      for (let t = 0; t <= 4; t++) {
        const xv = xmin + (t / 4) * (xmax - xmin);
        ctx.fillText(Number(xv.toPrecision(3)), px(xv) - 8, H - 4);
      }
    } else {
      // Discrete probability bar chart!
      let kMin = 0, kMax = 10, pmf;
      if (fam.id === 'binom') { kMin = 0; kMax = Math.round(p.n); pmf = k => S.binomPmf(k, kMax, p.p); }
      else if (fam.id === 'poisson') { kMin = 0; kMax = Math.max(10, Math.ceil(p.lam + 4 * Math.sqrt(p.lam))); pmf = k => S.poissonPmf(k, p.lam); }
      else if (fam.id === 'geom') { kMin = 1; kMax = Math.min(35, Math.max(10, Math.ceil(4 / Math.max(0.05, p.p)))); pmf = k => S.geomPmf(k, p.p); }
      else { kMin = Math.max(0, Math.round(p.n - (p.N - p.M))); kMax = Math.min(Math.round(p.n), Math.round(p.M)); pmf = k => S.hyperPmf(k, Math.round(p.n), Math.round(p.M), Math.round(p.N)); }

      const bars = [];
      let maxP = 0;
      const capMax = Math.min(kMax, kMin + 40);
      for (let k = kMin; k <= capMax; k++) {
        const v = pmf(k) || 0;
        if (v > maxP) maxP = v;
        bars.push({ k, v });
      }
      if (maxP <= 0) maxP = 1;

      const slotW = (W - 32) / Math.max(1, bars.length);
      const barW = Math.max(2, slotW * 0.72);
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(12, axisY); ctx.lineTo(W - 12, axisY); ctx.stroke();

      bars.forEach((b, i) => {
        let inRange = false;
        if (tailMode === 'POINT') inRange = b.k === Math.round(pointX);
        else if (tailMode === 'LEFT') inRange = b.k <= upper;
        else if (tailMode === 'RIGHT') inRange = b.k >= lower;
        else inRange = b.k >= lower && b.k <= upper;

        const bh = (b.v / (maxP * 1.12)) * (axisY - 10);
        const x = 16 + i * slotW + (slotW - barW) / 2;
        ctx.fillStyle = inRange ? '#0284c7' : '#cbd5e1';
        ctx.fillRect(x, axisY - bh, barW, bh);
        if (bars.length <= 16 || i % Math.ceil(bars.length / 10) === 0) {
          ctx.fillStyle = '#334155'; ctx.font = '9px "Courier Prime", "Courier New", monospace';
          ctx.fillText(String(b.k), x, H - 4);
        }
      });
    }
  }

  function handleKey(key) {
    saveFlash = '';
    if (view === 'SELECT') {
      if (key === 'UP') { selCursor = (selCursor - 1 + DIST_FAMILIES.length) % DIST_FAMILIES.length; render(); return true; }
      if (key === 'DOWN') { selCursor = (selCursor + 1) % DIST_FAMILIES.length; render(); return true; }
      if (key === 'EXE' || key === 'F1') { paramCursor = 0; paramEditing = false; view = 'PARAMS'; render(); return true; }
      if (/^[1-8]$/.test(key)) { selCursor = parseInt(key, 10) - 1; paramCursor = 0; paramEditing = false; view = 'PARAMS'; render(); return true; }
      return false;
    }

    if (view === 'PARAMS') {
      const fam = getFam();
      if (key === 'EXIT' || key === 'F6') { commitParam(); view = 'SELECT'; render(); return true; }
      if (key === 'F1') { commitParam(); initGraphDefaults(); view = 'GRAPH'; render(); return true; }
      if (key === 'UP') { commitParam(); paramCursor = (paramCursor - 1 + fam.params.length) % fam.params.length; render(); return true; }
      if (key === 'DOWN') { commitParam(); paramCursor = (paramCursor + 1) % fam.params.length; render(); return true; }
      if (key === 'DEL') { if (paramEditing) { paramBuf = paramBuf.slice(0, -1); render(); } return true; }
      if (key === 'AC') { paramEditing = false; paramBuf = ''; render(); return true; }
      if (key === 'EXE') {
        if (paramEditing) {
          commitParam();
          if (paramCursor < fam.params.length - 1) { paramCursor++; render(); }
          else { initGraphDefaults(); view = 'GRAPH'; render(); }
        } else {
          initGraphDefaults(); view = 'GRAPH'; render();
        }
        return true;
      }
      if (key === 'NEG') { insertText('-'); return true; }
      if (key === 'FRAC') { insertText('/'); return true; }
      if (typeof key === 'string' && key.length === 1) { insertText(key); return true; }
      return true;
    }

    // Interactive GRAPH view
    const fam = getFam();
    const boxes = getActiveBoxes();
    if (key === 'EXIT') { commitBox(); view = 'PARAMS'; render(); return true; }
    if (key === 'F1') { commitBox(); tailMode = 'LEFT'; recomputeProbFromBounds(); boxCursor = 0; render(); return true; }
    if (key === 'F2') { commitBox(); tailMode = 'RIGHT'; recomputeProbFromBounds(); boxCursor = 0; render(); return true; }
    if (key === 'F3') { commitBox(); tailMode = 'BETWEEN'; recomputeProbFromBounds(); boxCursor = 0; render(); return true; }
    if (key === 'F4') {
      commitBox();
      tailMode = fam.kind === 'disc' ? 'POINT' : 'CENTRAL';
      recomputeProbFromBounds();
      boxCursor = 0;
      render(); return true;
    }
    if (key === 'F5') { commitBox(); view = 'PARAMS'; render(); return true; }
    if (key === 'F6') {
      commitBox();
      const b = boxes[boxCursor];
      CG50.State.get().ans = b.val;
      CG50.State.save();
      saveFlash = `Saved ${b.label} → Ans!`;
      render(); return true;
    }
    if (key === 'LEFT' || key === 'UP') { commitBox(); boxCursor = (boxCursor - 1 + boxes.length) % boxes.length; render(); return true; }
    if (key === 'RIGHT' || key === 'DOWN') { commitBox(); boxCursor = (boxCursor + 1) % boxes.length; render(); return true; }
    if (key === 'DEL') { if (boxEditing) { boxBuf = boxBuf.slice(0, -1); render(); } return true; }
    if (key === 'AC') { boxEditing = false; boxBuf = ''; render(); return true; }
    if (key === 'EXE') { commitBox(); render(); return true; }
    if (key === 'NEG') { insertText('-'); return true; }
    if (key === 'FRAC') { insertText('/'); return true; }
    if (key === 'EXP10') { insertText('×10^'); return true; }
    if (typeof key === 'string' && key.length === 1) { insertText(key); return true; }
    return true;
  }

  CG50.Apps.DIST = {
    onEnter,
    render,
    handleKey,
    insertText
  };
})(window);
