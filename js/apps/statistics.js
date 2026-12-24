/* ============================================================================
 * CASIO fx-CG50 Emulator - App 2: Statistics (statistics.js)
 * 26 Lists spreadsheet editor, GRPH (Scatter, xyLine, Hist, MedBox, Bar + Reg
 * overlay), CALC (1-Var, 2-Var, 10 Regressions + Copy to Y1), TEST (Z, t, χ²,
 * F, 1-Way ANOVA), INTR (Z, t), and classic form-based DIST (all 8 families).
 * ============================================================================ */
(function (global) {
  'use strict';

  const CG50 = (global.CG50 = global.CG50 || {});
  CG50.Apps = CG50.Apps || {};

  // Views: 'LIST' | 'CALC_SET' | 'GRAPH_SET' | 'RESULT' | 'STAT_PLOT' | 'FORM'
  let view = 'LIST';
  let row = 0, col = 0, rowScroll = 0, colScroll = 0; // row === -1 highlights the List N header for List Formulas!
  let cellEditing = false, cellBuf = '';

  // LIST softkey menu
  let listMenu = 'MAIN_1'; // MAIN_1, MAIN_2, GRPH, CALC, REG_1, REG_2, REG_LIN, REG_EXP, TEST, TEST_Z, TEST_T, TEST_CHI, INTR, INTR_Z, INTR_T, DIST_1, DIST_2, DIST_SUB

  // Result view state
  let resultData = null; // { title, rows: [[k,v]], scroll, reg?: obj, drawSpec?: obj }
  // Graph set state
  let gSetIdx = 0, gSetCursor = 0;
  // Calc set state
  let cSetCursor = 0;
  // Stat Plot state
  let plotGraphIdx = 0;
  let plotReg = null;
  let plotMenu = null;
  // Form state (for TEST, INTR, DIST)
  let formState = null; // { title, fields: [{key,label,type:'num'|'choice'|'list'|'mat',val,choices?}], cursor, scroll, editing, buf, onCalc, onDraw? }
  let activeDistFamily = 'NORM';

  function onEnter() {
    view = 'LIST';
    listMenu = 'MAIN_1';
    cellEditing = false;
  }

  function insertText(txt) {
    if (view === 'LIST') { cellEditing = true; cellBuf += txt; render(); return; }
    if (view === 'FORM' && formState) {
      const vis = getVisibleFormFields(formState);
      const f = vis[formState.cursor];
      if (f && f.type === 'num') { formState.editing = true; formState.buf += txt; render(); }
    }
  }

  function commitListCell() {
    if (!cellEditing) return;
    const lists = CG50.State.get().lists;
    if (row === -1) {
      // Evaluating a List Header Formula (e.g. List 1 * 2, ln(List 1), List 1 - List 2, Seq(x^2,x,1,5,1))
      const expr = cellBuf.trim();
      cellEditing = false;
      cellBuf = '';
      if (!expr) return;
      try {
        const res = CG50.MathCore.evaluate(expr, CG50.State.getEvalEnv());
        if (CG50.MathCore.isList(res)) {
          lists[col] = res.items.map(v => CG50.MathCore.cleanZero(CG50.MathCore.toReal(v)));
          CG50.State.save();
        } else {
          const val = CG50.MathCore.toReal(res);
          const len = Math.max(1, lists[col].length);
          lists[col] = new Array(len).fill(val);
          CG50.State.save();
        }
      } catch (err) {
        showErr(err && err.calcMessage ? err.calcMessage : 'Syntax ERROR');
      }
      return;
    }
    const L = lists[col];
    if (cellBuf.trim() !== '') {
      try {
        const val = CG50.MathCore.toReal(CG50.MathCore.evaluate(cellBuf, CG50.State.getEvalEnv()));
        while (L.length < row) L.push(0);
        L[row] = val;
        CG50.State.save();
      } catch {}
    }
    cellEditing = false;
    cellBuf = '';
  }

  function getListData(idx) {
    return (CG50.State.get().lists[idx] || []).slice();
  }

  function render() {
    if (view === 'LIST') renderList();
    else if (view === 'CALC_SET') renderCalcSet();
    else if (view === 'GRAPH_SET') renderGraphSet();
    else if (view === 'RESULT') renderResult();
    else if (view === 'STAT_PLOT') renderStatPlot();
    else if (view === 'FORM') renderForm();
  }

  // ---------- LIST Editor ----------
  function renderList() {
    const LCD = CG50.LCD;
    const st = CG50.State.get();
    const M = CG50.MathCore;
    LCD.renderStatusBar({ centerTitle: 'Statistics' });

    const visCols = 4, visRows = 5;
    if (col < colScroll) colScroll = col;
    if (col >= colScroll + visCols) colScroll = col - visCols + 1;
    if (row >= 0) {
      if (row < rowScroll) rowScroll = row;
      if (row >= rowScroll + visRows) rowScroll = row - visRows + 1;
    } else {
      rowScroll = 0;
    }

    let hdr = '<th class="cg-th-idx"></th>';
    for (let c = colScroll; c < colScroll + visCols; c++) {
      const hSel = (row === -1 && c === col) ? ' cg-th-sel' : '';
      hdr += `<th class="cg-th-list${hSel}" data-hc="${c}">List ${c + 1}</th>`;
    }

    let trs = '';
    for (let r = rowScroll; r < rowScroll + visRows; r++) {
      trs += `<tr><td class="cg-td-idx">${r + 1}</td>`;
      for (let c = colScroll; c < colScroll + visCols; c++) {
        const L = st.lists[c];
        const hasVal = r < L.length;
        const sel = (r === row && c === col) ? ' cg-cell-sel' : '';
        let disp = '';
        if (r === row && c === col && cellEditing) disp = cellBuf + '▏';
        else if (hasVal) disp = M.formatReal(L[r], st.setup);
        trs += `<td class="cg-cell${sel}" data-r="${r}" data-c="${c}">${LCD.escapeHTML(disp)}</td>`;
      }
      trs += '</tr>';
    }

    let bar;
    if (row === -1) {
      bar = cellEditing
        ? `List ${col + 1} = ${cellBuf}▏`
        : `List ${col + 1} (Formula: type e.g. List 1×2, ln(List 1))`;
    } else {
      const curVal = st.lists[col][row];
      bar = `List ${col + 1}[${row + 1}] = ${cellEditing ? cellBuf : (curVal !== undefined ? curVal : '')}`;
    }
    const body = LCD.setBody(`
      <div class="cg-sheet-wrap">
        <table class="cg-sheet"><thead><tr>${hdr}</tr></thead><tbody>${trs}</tbody></table>
        <div class="cg-cell-bar">${LCD.escapeHTML(bar)}</div>
      </div>
    `);
    body.querySelectorAll('th.cg-th-list').forEach(th => {
      th.addEventListener('click', () => {
        commitListCell();
        row = -1;
        col = parseInt(th.dataset.hc, 10);
        renderList();
      });
    });
    body.querySelectorAll('td.cg-cell').forEach(td => {
      td.addEventListener('click', () => {
        commitListCell();
        row = parseInt(td.dataset.r, 10);
        col = parseInt(td.dataset.c, 10);
        renderList();
      });
    });

    if (row === -1 && cellEditing) {
      LCD.renderSoftkeys(['List', 'ln(', 'log(', '√(', 'Seq(', 'CLR']);
      return;
    }

    const fkeyMap = {
      MAIN_1: [{ label: 'GRPH', submenu: true }, { label: 'CALC', submenu: true }, { label: 'TEST', submenu: true }, { label: 'INTR', submenu: true }, { label: 'DIST', submenu: true }, { label: '▶', next: true }],
      MAIN_2: ['SORT-A', 'SORT-D', 'DEL', 'DEL-A', 'INS', { label: '▶', next: true }],
      GRPH: ['GPH1', 'GPH2', 'GPH3', 'SEL', null, 'SET'],
      CALC: ['1VAR', '2VAR', { label: 'REG', submenu: true }, null, null, 'SET'],
      REG_1: [{ label: 'X', submenu: true }, 'Med', 'X²', 'X³', 'X⁴', { label: '▶', next: true }],
      REG_2: ['Log', { label: 'Exp', submenu: true }, 'Pwr', 'Sin', 'Lgst', { label: '▶', next: true }],
      REG_LIN: ['ax+b', 'a+bx', null, null, null, null],
      REG_EXP: ['ae^bx', 'ab^x', null, null, null, null],
      TEST: [{ label: 'Z', submenu: true }, { label: 't', submenu: true }, { label: 'CHI', submenu: true }, 'F', 'ANOV', null],
      TEST_Z: ['1-S', '2-S', '1-P', '2-P', null, null],
      TEST_T: ['1-S', '2-S', 'REG', null, null, null],
      TEST_CHI: ['GOF', '2WAY', null, null, null, null],
      INTR: [{ label: 'Z', submenu: true }, { label: 't', submenu: true }, null, null, null, null],
      INTR_Z: ['1-S', '2-S', '1-P', '2-P', null, null],
      INTR_T: ['1-S', '2-S', null, null, null, null],
      DIST_1: [{ label: 'NORM', submenu: true }, { label: 't', submenu: true }, { label: 'CHI', submenu: true }, { label: 'F', submenu: true }, { label: 'BINM', submenu: true }, { label: '▶', next: true }],
      DIST_2: [{ label: 'POIS', submenu: true }, { label: 'GEO', submenu: true }, { label: 'HYPR', submenu: true }, null, null, { label: '▶', next: true }],
      DIST_SUB: getDistSubKeys()
    };
    LCD.renderSoftkeys(fkeyMap[listMenu] || fkeyMap.MAIN_1);
  }

  function getDistSubKeys() {
    const map = {
      NORM: ['Npd', 'Ncd', 'InvN'],
      t: ['tpd', 'tcd', 'Invt'],
      CHI: ['Cpd', 'Ccd', 'InvC'],
      F: ['Fpd', 'Fcd', 'InvF'],
      BINM: ['Bpd', 'Bcd', 'InvB'],
      POIS: ['Ppd', 'Pcd', 'InvP'],
      GEO: ['Gpd', 'Gcd', 'InvG'],
      HYPR: ['Hpd', 'Hcd', 'InvH']
    };
    const arr = map[activeDistFamily] || ['Npd', 'Ncd', 'InvN'];
    return [arr[0], arr[1], arr[2], null, null, null];
  }

  // ---------- CALC SET & GRAPH SET ----------
  function renderCalcSet() {
    const LCD = CG50.LCD;
    const s = CG50.State.get().stat;
    LCD.renderStatusBar({ centerTitle: '1Var / 2Var SET' });
    const rows = [
      ['1Var XList', `List ${s.oneVarXList + 1}`],
      ['1Var Freq', s.oneVarFreq < 0 ? '1' : `List ${s.oneVarFreq + 1}`],
      ['2Var XList', `List ${s.twoVarXList + 1}`],
      ['2Var YList', `List ${s.twoVarYList + 1}`],
      ['2Var Freq', s.twoVarFreq < 0 ? '1' : `List ${s.twoVarFreq + 1}`]
    ];
    const html = rows.map(([k, v], i) => `<div class="cg-row${i === cSetCursor ? ' is-selected' : ''}" data-i="${i}"><span>${k}</span><span>:${v}</span></div>`).join('');
    const body = LCD.setBody(`<div class="cg-list">${html}</div>`);
    body.querySelectorAll('.cg-row').forEach(el => el.addEventListener('click', () => { cSetCursor = parseInt(el.dataset.i, 10); renderCalcSet(); }));
    LCD.renderSoftkeys(['LIST-', 'LIST+', 'FREQ=1', null, null, 'EXIT']);
  }

  function renderGraphSet() {
    const LCD = CG50.LCD;
    const g = CG50.State.get().stat.graphs[gSetIdx];
    LCD.renderStatusBar({ centerTitle: `StatGraph ${gSetIdx + 1}` });
    const rows = [
      ['StatGraph', `Graph${gSetIdx + 1}`],
      ['Graph Type', g.type],
      ['XList', `List ${g.xList + 1}`],
      ['YList', `List ${g.yList + 1}`],
      ['Frequency', g.freq < 0 ? '1' : `List ${g.freq + 1}`],
      ['Outliers', g.outliers ? 'On' : 'Off']
    ];
    const html = rows.map(([k, v], i) => `<div class="cg-row${i === gSetCursor ? ' is-selected' : ''}" data-i="${i}"><span>${k}</span><span>:${v}</span></div>`).join('');
    const body = LCD.setBody(`<div class="cg-list">${html}</div>`);
    body.querySelectorAll('.cg-row').forEach(el => el.addEventListener('click', () => { gSetCursor = parseInt(el.dataset.i, 10); renderGraphSet(); }));
    if (gSetCursor === 0) LCD.renderSoftkeys(['GPH1', 'GPH2', 'GPH3', null, null, 'DRAW']);
    else if (gSetCursor === 1) LCD.renderSoftkeys(['Scat', 'xyLn', 'Hist', 'Box', 'Bar', 'DRAW']);
    else LCD.renderSoftkeys(['PREV', 'NEXT', 'FREQ=1', null, null, 'DRAW']);
  }

  // ---------- RESULT Screen ----------
  function renderResult() {
    const LCD = CG50.LCD;
    const st = CG50.State.get();
    const M = CG50.MathCore;
    if (!resultData) { view = 'LIST'; render(); return; }
    LCD.renderStatusBar({ centerTitle: resultData.title });
    const vis = 7;
    const rows = resultData.rows.slice(resultData.scroll, resultData.scroll + vis).map(([k, v]) => {
      const valStr = typeof v === 'number' ? (Number.isFinite(v) ? M.formatReal(v, st.setup) : 'Undef') : String(v);
      return `<div class="cg-row"><span>${LCD.escapeHTML(k)}</span><span>= ${LCD.escapeHTML(valStr)}</span></div>`;
    }).join('');
    const hint = resultData.rows.length > vis ? `<div class="cg-cell-bar">▲▼ Scroll (${resultData.scroll + 1}-${Math.min(resultData.rows.length, resultData.scroll + vis)}/${resultData.rows.length})</div>` : '';
    LCD.setBody(`<div class="cg-list">${rows}</div>${hint}`);

    const fkeys = [null, null, null, null, null, 'EXIT'];
    if (resultData.reg) { fkeys[4] = 'COPY'; fkeys[5] = 'DRAW'; }
    else if (resultData.drawSpec) { fkeys[5] = 'DRAW'; }
    LCD.renderSoftkeys(fkeys);
  }

  // ---------- STAT PLOT / DISTRIBUTION CURVE DRAW ----------
  function renderStatPlot() {
    const LCD = CG50.LCD;
    const st = CG50.State.get();
    const M = CG50.MathCore;
    const S = CG50.StatsCore;

    // If drawing a Test / Dist shaded curve from resultData.drawSpec
    if (resultData && resultData.drawSpec) {
      const spec = resultData.drawSpec;
      LCD.renderStatusBar({ centerTitle: spec.title });
      const wrap = LCD.setBody(`<div class="graph-wrap"><div class="graph-canvas-host"></div><div class="graph-hud">${LCD.escapeHTML(spec.hud)}</div></div>`);
      const { canvas, ctx, width: W, height: H } = LCD.createCanvas(384, 152);
      wrap.querySelector('.graph-canvas-host').appendChild(canvas);
      drawDistributionCurve(ctx, W, H, spec);
      LCD.renderSoftkeys(['BACK', null, null, null, null, 'EXIT']);
      return;
    }

    const g = st.stat.graphs[plotGraphIdx];
    const xs = getListData(g.xList);
    const ys = getListData(g.yList);
    LCD.renderStatusBar({ centerTitle: `StatGraph${plotGraphIdx + 1} (${g.type})` });
    const hud = plotReg ? `${plotReg.title}: ${plotReg.formula}` : `X:List${g.xList + 1} (${xs.length} pts)`;
    const wrap = LCD.setBody(`<div class="graph-wrap"><div class="graph-canvas-host"></div><div class="graph-hud">${LCD.escapeHTML(hud)}</div></div>`);
    const { canvas, ctx, width: W, height: H } = LCD.createCanvas(384, 152);
    wrap.querySelector('.graph-canvas-host').appendChild(canvas);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);

    if (xs.length === 0) {
      ctx.fillStyle = '#334155'; ctx.font = '11px monospace';
      ctx.fillText('No data in List ' + (g.xList + 1), 110, 80);
    } else if (g.type === 'Scatter' || g.type === 'xyLine') {
      const n = Math.min(xs.length, ys.length);
      if (n > 0) {
        let minX = Math.min(...xs.slice(0, n)), maxX = Math.max(...xs.slice(0, n));
        let minY = Math.min(...ys.slice(0, n)), maxY = Math.max(...ys.slice(0, n));
        if (minX === maxX) { minX -= 1; maxX += 1; }
        if (minY === maxY) { minY -= 1; maxY += 1; }
        const px = x => 24 + ((x - minX) / (maxX - minX)) * (W - 44);
        const py = y => H - 18 - ((y - minY) / (maxY - minY)) * (H - 34);
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(20, H - 14); ctx.lineTo(W - 10, H - 14); ctx.moveTo(20, 10); ctx.lineTo(20, H - 14); ctx.stroke();

        if (g.type === 'xyLine') {
          ctx.strokeStyle = g.color; ctx.lineWidth = 1.4;
          ctx.beginPath();
          for (let i = 0; i < n; i++) i === 0 ? ctx.moveTo(px(xs[i]), py(ys[i])) : ctx.lineTo(px(xs[i]), py(ys[i]));
          ctx.stroke();
        }
        ctx.fillStyle = g.color;
        for (let i = 0; i < n; i++) ctx.fillRect(px(xs[i]) - 2.5, py(ys[i]) - 2.5, 5, 5);

        if (plotReg && plotReg.evalFn) {
          ctx.strokeStyle = '#d92323'; ctx.lineWidth = 1.6;
          ctx.beginPath();
          let pen = false;
          for (let i = 0; i <= 150; i++) {
            const x = minX + (i / 150) * (maxX - minX);
            const y = plotReg.evalFn(x);
            if (!Number.isFinite(y)) { pen = false; continue; }
            if (!pen) { ctx.moveTo(px(x), py(y)); pen = true; } else ctx.lineTo(px(x), py(y));
          }
          ctx.stroke();
        }
      }
    } else if (g.type === 'Hist') {
      const minX = Math.min(...xs), maxX = Math.max(...xs);
      const bins = Math.min(12, Math.max(4, Math.ceil(Math.sqrt(xs.length))));
      const width = (maxX - minX || 1) / bins;
      const counts = new Array(bins).fill(0);
      xs.forEach(x => {
        const b = Math.min(bins - 1, Math.floor((x - minX) / width));
        counts[b]++;
      });
      const maxC = Math.max(...counts, 1);
      const barW = (W - 44) / bins;
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(22, H - 16); ctx.lineTo(W - 14, H - 16); ctx.stroke();
      counts.forEach((c, i) => {
        const bh = (c / maxC) * (H - 36);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(22 + i * barW, H - 16 - bh, barW - 1, bh);
        ctx.strokeStyle = '#0369a1';
        ctx.strokeRect(22 + i * barW, H - 16 - bh, barW - 1, bh);
      });
      ctx.fillStyle = '#334155'; ctx.font = '9px "Courier Prime", "Courier New", monospace';
      ctx.fillText(M.formatReal(minX, st.setup), 20, H - 5);
      ctx.fillText(M.formatReal(maxX, st.setup), W - 44, H - 5);
    } else if (g.type === 'MedBox') {
      const stats = S.calc1Var(xs);
      if (stats) {
        const iqr = stats.Q3 - stats.Q1;
        const loFence = stats.Q1 - 1.5 * iqr, hiFence = stats.Q3 + 1.5 * iqr;
        const inliers = g.outliers ? xs.filter(x => x >= loFence && x <= hiFence) : xs;
        const outliers = g.outliers ? xs.filter(x => x < loFence || x > hiFence) : [];
        const wMin = Math.min(...inliers), wMax = Math.max(...inliers);
        let lo = stats.minX, hi = stats.maxX;
        if (lo === hi) { lo -= 1; hi += 1; }
        const px = x => 26 + ((x - lo) / (hi - lo)) * (W - 52);
        const cy = H / 2 - 4, bh = 38;
        ctx.strokeStyle = '#0055cc'; ctx.lineWidth = 1.6;
        // Whiskers
        ctx.beginPath();
        ctx.moveTo(px(wMin), cy); ctx.lineTo(px(stats.Q1), cy);
        ctx.moveTo(px(wMin), cy - 12); ctx.lineTo(px(wMin), cy + 12);
        ctx.moveTo(px(stats.Q3), cy); ctx.lineTo(px(wMax), cy);
        ctx.moveTo(px(wMax), cy - 12); ctx.lineTo(px(wMax), cy + 12);
        ctx.stroke();
        // Box
        ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.fillRect(px(stats.Q1), cy - bh / 2, px(stats.Q3) - px(stats.Q1), bh);
        ctx.strokeRect(px(stats.Q1), cy - bh / 2, px(stats.Q3) - px(stats.Q1), bh);
        // Median
        ctx.strokeStyle = '#d92323'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(px(stats.Med), cy - bh / 2); ctx.lineTo(px(stats.Med), cy + bh / 2); ctx.stroke();
        // Outliers
        ctx.fillStyle = '#d92323';
        outliers.forEach(o => { ctx.beginPath(); ctx.arc(px(o), cy, 2.8, 0, Math.PI * 2); ctx.fill(); });
        // Axis labels
        ctx.fillStyle = '#334155'; ctx.font = '9px "Courier Prime", "Courier New", monospace';
        ctx.fillText(`min:${M.formatReal(stats.minX, st.setup)} Q1:${M.formatReal(stats.Q1, st.setup)} Med:${M.formatReal(stats.Med, st.setup)} Q3:${M.formatReal(stats.Q3, st.setup)} max:${M.formatReal(stats.maxX, st.setup)}`, 10, H - 6);
      }
    } else if (g.type === 'Bar') {
      const maxV = Math.max(...xs.map(Math.abs), 1);
      const bw = Math.max(4, (W - 44) / xs.length - 3);
      ctx.strokeStyle = '#334155'; ctx.beginPath(); ctx.moveTo(20, H - 16); ctx.lineTo(W - 14, H - 16); ctx.stroke();
      xs.forEach((v, i) => {
        const bh = (Math.max(0, v) / maxV) * (H - 36);
        ctx.fillStyle = CG50.State.GRAPH_COLORS[i % CG50.State.GRAPH_COLORS.length];
        ctx.fillRect(24 + i * (bw + 3), H - 16 - bh, bw, bh);
      });
    }

    if (plotMenu === 'CALC') {
      LCD.renderSoftkeys(['X', 'X²', 'X³', 'Log', 'Exp', 'Pwr']);
    } else {
      LCD.renderSoftkeys(['CALC', '1VAR', null, null, plotReg ? 'COPY' : null, 'EXIT']);
    }
  }

  function drawDistributionCurve(ctx, W, H, spec) {
    const S = CG50.StatsCore;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    let xmin = -4, xmax = 4, pdf;
    if (spec.dist === 'normal') {
      const mu = spec.mu || 0, sd = spec.sigma || 1;
      xmin = mu - 4 * sd; xmax = mu + 4 * sd;
      pdf = x => S.normalPdf(x, mu, sd);
    } else if (spec.dist === 't') {
      xmin = -4.5; xmax = 4.5;
      pdf = x => S.tPdf(x, spec.df || 10);
    } else if (spec.dist === 'chi2') {
      const df = spec.df || 5;
      xmin = 0; xmax = Math.max(12, df + 4 * Math.sqrt(2 * df));
      pdf = x => S.chi2Pdf(x, df);
    } else if (spec.dist === 'f') {
      xmin = 0; xmax = 6;
      pdf = x => S.fPdf(x, spec.d1 || 5, spec.d2 || 10);
    } else return;

    const N = 220;
    const pts = [];
    let maxY = 0;
    for (let i = 0; i <= N; i++) {
      const x = xmin + (i / N) * (xmax - xmin);
      const y = pdf(x);
      const vy = Number.isFinite(y) ? y : 0;
      if (vy > maxY && i > 1) maxY = vy;
      pts.push({ x, y: vy });
    }
    if (maxY <= 0) maxY = 1;
    const px = x => 16 + ((x - xmin) / (xmax - xmin)) * (W - 32);
    const py = y => H - 18 - (Math.min(y, maxY * 1.1) / (maxY * 1.12)) * (H - 32);

    // Shade region
    ctx.fillStyle = 'rgba(14, 165, 233, 0.35)';
    const shadeInterval = (lo, hi) => {
      const a = Math.max(xmin, lo), b = Math.min(xmax, hi);
      if (a >= b) return;
      ctx.beginPath();
      ctx.moveTo(px(a), H - 18);
      for (const p of pts) if (p.x >= a && p.x <= b) ctx.lineTo(px(p.x), py(p.y));
      ctx.lineTo(px(b), H - 18);
      ctx.closePath();
      ctx.fill();
    };
    if (spec.tail === '<') shadeInterval(xmin, spec.stat);
    else if (spec.tail === '>') shadeInterval(spec.stat, xmax);
    else if (spec.tail === '≠') { const a = Math.abs(spec.stat); shadeInterval(xmin, -a); shadeInterval(a, xmax); }
    else if (spec.lo !== undefined && spec.hi !== undefined) shadeInterval(spec.lo, spec.hi);

    // Axis & curve
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(12, H - 18); ctx.lineTo(W - 12, H - 18); ctx.stroke();
    ctx.strokeStyle = '#0369a1'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    pts.forEach((p, i) => i === 0 ? ctx.moveTo(px(p.x), py(p.y)) : ctx.lineTo(px(p.x), py(p.y)));
    ctx.stroke();
  }

  // ---------- FORM View (TEST / INTR / DIST, with dynamic Data: List vs Variable!) ----------
  function openForm(cfg) {
    formState = {
      title: cfg.title,
      fields: cfg.fields,
      cursor: 0,
      scroll: 0,
      editing: false,
      buf: '',
      onCalc: cfg.onCalc,
      onDraw: cfg.onDraw || null
    };
    view = 'FORM';
    renderForm();
  }

  function getVisibleFormFields(fs) {
    const dataField = fs.fields.find(f => f.key === 'dataMode');
    const mode = dataField ? dataField.val : null;
    return fs.fields.filter(f => !f.onlyMode || f.onlyMode === mode);
  }

  function commitFormField() {
    if (!formState || !formState.editing) return;
    const vis = getVisibleFormFields(formState);
    const f = vis[formState.cursor];
    if (f && f.type === 'num' && formState.buf.trim() !== '') {
      try { f.val = CG50.MathCore.toReal(CG50.MathCore.evaluate(formState.buf, CG50.State.getEvalEnv())); } catch {}
    }
    formState.editing = false;
    formState.buf = '';
  }

  function renderForm() {
    const LCD = CG50.LCD;
    const st = CG50.State.get();
    const M = CG50.MathCore;
    const fs = formState;
    const visFields = getVisibleFormFields(fs);
    if (fs.cursor >= visFields.length) fs.cursor = visFields.length - 1;
    LCD.renderStatusBar({ centerTitle: fs.title });

    const vis = 6;
    if (fs.cursor < fs.scroll) fs.scroll = fs.cursor;
    if (fs.cursor >= fs.scroll + vis) fs.scroll = fs.cursor - vis + 1;

    const rows = visFields.slice(fs.scroll, fs.scroll + vis).map((f, i) => {
      const idx = fs.scroll + i;
      const sel = idx === fs.cursor ? ' is-selected' : '';
      let disp;
      if (idx === fs.cursor && fs.editing) disp = fs.buf + '▏';
      else if (f.type === 'list') disp = `List ${f.val + 1}`;
      else if (f.type === 'freq') disp = f.val < 0 ? '1' : `List ${f.val + 1}`;
      else if (f.type === 'mat') disp = `Mat ${f.val}`;
      else if (f.type === 'num') disp = M.formatReal(f.val, st.setup);
      else disp = String(f.val);
      return `<div class="cg-row${sel}" data-fi="${idx}"><span>${LCD.escapeHTML(f.label)}</span><span>:${LCD.escapeHTML(disp)}</span></div>`;
    }).join('');

    const body = LCD.setBody(`<div class="cg-list">${rows}</div>`);
    body.querySelectorAll('.cg-row').forEach(el => {
      el.addEventListener('click', () => { commitFormField(); fs.cursor = parseInt(el.dataset.fi, 10); renderForm(); });
    });

    const curF = visFields[fs.cursor];
    const fkeys = ['CALC', fs.onDraw ? 'DRAW' : null, null, null, null, 'EXIT'];
    if (curF && curF.type === 'choice') {
      curF.choices.forEach((ch, idx) => { if (idx < 4) fkeys[idx] = ch; });
      fkeys[4] = 'CALC';
      fkeys[5] = fs.onDraw ? 'DRAW' : 'EXIT';
    } else if (curF && (curF.type === 'list' || curF.type === 'mat')) {
      fkeys[2] = 'PREV'; fkeys[3] = 'NEXT';
    } else if (curF && curF.type === 'freq') {
      fkeys[2] = 'FREQ=1'; fkeys[3] = 'LIST-'; fkeys[4] = 'LIST+';
    }
    LCD.renderSoftkeys(fkeys);
  }

  // ---------- Calculations Launchers ----------
  function run1Var() {
    const s = CG50.State.get().stat;
    const xs = getListData(s.oneVarXList);
    const fr = s.oneVarFreq < 0 ? null : getListData(s.oneVarFreq);
    const res = CG50.StatsCore.calc1Var(xs, fr);
    if (!res) { showErr('No Data in List ' + (s.oneVarXList + 1)); return; }
    resultData = {
      title: '1-Variable',
      scroll: 0,
      rows: [
        ['x̄', res.mean], ['Σx', res.sumX], ['Σx²', res.sumX2],
        ['σx', res.sigmaX], ['sx', res.sX], ['n', res.n],
        ['minX', res.minX], ['Q1', res.Q1], ['Med', res.Med],
        ['Q3', res.Q3], ['maxX', res.maxX],
        ['Mod', res.modes.slice(0, 3).join(',')], ['Mod:n', res.modN], ['Mod:F', res.modF]
      ]
    };
    view = 'RESULT'; render();
  }

  function run2Var() {
    const s = CG50.State.get().stat;
    const xs = getListData(s.twoVarXList), ys = getListData(s.twoVarYList);
    const fr = s.twoVarFreq < 0 ? null : getListData(s.twoVarFreq);
    const res = CG50.StatsCore.calc2Var(xs, ys, fr);
    if (!res) { showErr('Need Data in List ' + (s.twoVarXList + 1) + ' & ' + (s.twoVarYList + 1)); return; }
    resultData = {
      title: '2-Variable',
      scroll: 0,
      rows: [
        ['x̄', res.meanX], ['Σx', res.sumX], ['Σx²', res.sumX2], ['σx', res.sigmaX], ['sx', res.sX], ['n', res.n],
        ['ȳ', res.meanY], ['Σy', res.sumY], ['Σy²', res.sumY2], ['σy', res.sigmaY], ['sy', res.sY],
        ['Σxy', res.sumXY], ['minX', res.minX], ['maxX', res.maxX], ['minY', res.minY], ['maxY', res.maxY]
      ]
    };
    view = 'RESULT'; render();
  }

  function runReg(type) {
    const s = CG50.State.get().stat;
    const xs = getListData(s.twoVarXList), ys = getListData(s.twoVarYList);
    const fr = s.twoVarFreq < 0 ? null : getListData(s.twoVarFreq);
    const reg = CG50.StatsCore.calcRegression(type, xs, ys, fr);
    if (!reg) { showErr('Dimension / Domain ERROR'); return; }
    const rows = Object.entries(reg.params).map(([k, v]) => [k === 'r2' ? 'r²' : k, v]);
    rows.push(['Formula', reg.formula]);
    resultData = { title: reg.title, scroll: 0, rows, reg };
    plotReg = reg;
    view = 'RESULT'; render();
  }

  function openTestForm(kind) {
    const S = CG50.StatsCore;
    const getMap = (fields) => Object.fromEntries(fields.map(f => [f.key, f.val]));
    const statsFromList = (listIdx, freqIdx) => {
      const xs = getListData(listIdx);
      const fr = freqIdx < 0 ? null : getListData(freqIdx);
      return S.calc1Var(xs, fr);
    };
    const finish = (res, draw = false) => {
      if (!res) { showErr('Insufficient Data'); return; }
      const drawSpec = res.dist ? {
        title: res.title, dist: res.dist, df: res.df, d1: res.d1, d2: res.d2, stat: res.stat, tail: res.tail,
        hud: `${res.rows[1][0]}=${CG50.MathCore.formatReal(res.stat, CG50.State.get().setup)}  p=${CG50.MathCore.formatReal(res.rows[2][1], CG50.State.get().setup)}`
      } : null;
      resultData = { title: res.title, scroll: 0, rows: res.rows, drawSpec };
      view = (draw && drawSpec) ? 'STAT_PLOT' : 'RESULT';
      render();
    };

    if (kind === 'Z1S') {
      const run = (f, draw) => {
        const m = getMap(f);
        if (m.dataMode === 'List') {
          const st1 = statsFromList(m.list, m.freq);
          if (!st1) { showErr('List ' + (m.list + 1) + ' is empty'); return; }
          m.xbar = st1.mean; m.n = st1.n;
        }
        finish(S.zTest1Sample(m), draw);
      };
      openForm({
        title: '1-Sample ZTest',
        fields: [
          { key: 'dataMode', label: 'Data', type: 'choice', val: 'List', choices: ['List', 'Variable'] },
          { key: 'tail', label: 'μ', type: 'choice', val: '≠', choices: ['≠', '<', '>'] },
          { key: 'mu0', label: 'μ0', type: 'num', val: 0 },
          { key: 'sigma', label: 'σ', type: 'num', val: 1 },
          { key: 'list', label: 'List', type: 'list', val: 0, onlyMode: 'List' },
          { key: 'freq', label: 'Freq', type: 'freq', val: -1, onlyMode: 'List' },
          { key: 'xbar', label: 'x̄', type: 'num', val: 0.5, onlyMode: 'Variable' },
          { key: 'n', label: 'n', type: 'num', val: 30, onlyMode: 'Variable' }
        ],
        onCalc: f => run(f, false),
        onDraw: f => run(f, true)
      });
    } else if (kind === 'Z2S') {
      const run = (f, draw) => {
        const m = getMap(f);
        if (m.dataMode === 'List') {
          const s1 = statsFromList(m.list1, m.freq1), s2 = statsFromList(m.list2, m.freq2);
          if (!s1 || !s2) { showErr('Fill List ' + (m.list1 + 1) + ' & List ' + (m.list2 + 1)); return; }
          m.x1 = s1.mean; m.n1 = s1.n; m.x2 = s2.mean; m.n2 = s2.n;
        }
        finish(S.zTest2Sample(m), draw);
      };
      openForm({
        title: '2-Sample ZTest',
        fields: [
          { key: 'dataMode', label: 'Data', type: 'choice', val: 'List', choices: ['List', 'Variable'] },
          { key: 'tail', label: 'μ1', type: 'choice', val: '≠', choices: ['≠', '<', '>'] },
          { key: 'sigma1', label: 'σ1', type: 'num', val: 1 },
          { key: 'sigma2', label: 'σ2', type: 'num', val: 1 },
          { key: 'list1', label: 'List1', type: 'list', val: 0, onlyMode: 'List' },
          { key: 'list2', label: 'List2', type: 'list', val: 1, onlyMode: 'List' },
          { key: 'freq1', label: 'Freq1', type: 'freq', val: -1, onlyMode: 'List' },
          { key: 'freq2', label: 'Freq2', type: 'freq', val: -1, onlyMode: 'List' },
          { key: 'x1', label: 'x̄1', type: 'num', val: 10, onlyMode: 'Variable' },
          { key: 'n1', label: 'n1', type: 'num', val: 30, onlyMode: 'Variable' },
          { key: 'x2', label: 'x̄2', type: 'num', val: 9.5, onlyMode: 'Variable' },
          { key: 'n2', label: 'n2', type: 'num', val: 30, onlyMode: 'Variable' }
        ],
        onCalc: f => run(f, false),
        onDraw: f => run(f, true)
      });
    } else if (kind === 'Z1P') {
      openForm({
        title: '1-Prop ZTest',
        fields: [
          { key: 'tail', label: 'p', type: 'choice', val: '≠', choices: ['≠', '<', '>'] },
          { key: 'p0', label: 'p0', type: 'num', val: 0.5 },
          { key: 'x', label: 'x', type: 'num', val: 60 },
          { key: 'n', label: 'n', type: 'num', val: 100 }
        ],
        onCalc: f => finish(S.zTest1Prop(getMap(f)), false),
        onDraw: f => finish(S.zTest1Prop(getMap(f)), true)
      });
    } else if (kind === 'Z2P') {
      openForm({
        title: '2-Prop ZTest',
        fields: [
          { key: 'tail', label: 'p1', type: 'choice', val: '≠', choices: ['≠', '<', '>'] },
          { key: 'x1', label: 'x1', type: 'num', val: 45 },
          { key: 'n1', label: 'n1', type: 'num', val: 100 },
          { key: 'x2', label: 'x2', type: 'num', val: 35 },
          { key: 'n2', label: 'n2', type: 'num', val: 100 }
        ],
        onCalc: f => finish(S.zTest2Prop(getMap(f)), false),
        onDraw: f => finish(S.zTest2Prop(getMap(f)), true)
      });
    } else if (kind === 'T1S') {
      const run = (f, draw) => {
        const m = getMap(f);
        if (m.dataMode === 'List') {
          const s1 = statsFromList(m.list, m.freq);
          if (!s1 || s1.n < 2) { showErr('Need >=2 values in List ' + (m.list + 1)); return; }
          m.xbar = s1.mean; m.sx = s1.sX; m.n = s1.n;
        }
        finish(S.tTest1Sample(m), draw);
      };
      openForm({
        title: '1-Sample tTest',
        fields: [
          { key: 'dataMode', label: 'Data', type: 'choice', val: 'List', choices: ['List', 'Variable'] },
          { key: 'tail', label: 'μ', type: 'choice', val: '≠', choices: ['≠', '<', '>'] },
          { key: 'mu0', label: 'μ0', type: 'num', val: 0 },
          { key: 'list', label: 'List', type: 'list', val: 0, onlyMode: 'List' },
          { key: 'freq', label: 'Freq', type: 'freq', val: -1, onlyMode: 'List' },
          { key: 'xbar', label: 'x̄', type: 'num', val: 0.6, onlyMode: 'Variable' },
          { key: 'sx', label: 'sx', type: 'num', val: 1.2, onlyMode: 'Variable' },
          { key: 'n', label: 'n', type: 'num', val: 20, onlyMode: 'Variable' }
        ],
        onCalc: f => run(f, false),
        onDraw: f => run(f, true)
      });
    } else if (kind === 'T2S') {
      const run = (f, draw) => {
        const m = getMap(f);
        m.pooled = m.pooled === 'On';
        if (m.dataMode === 'List') {
          const s1 = statsFromList(m.list1, m.freq1), s2 = statsFromList(m.list2, m.freq2);
          if (!s1 || s1.n < 2 || !s2 || s2.n < 2) { showErr('Need >=2 values in List ' + (m.list1 + 1) + ' & List ' + (m.list2 + 1)); return; }
          m.x1 = s1.mean; m.sx1 = s1.sX; m.n1 = s1.n;
          m.x2 = s2.mean; m.sx2 = s2.sX; m.n2 = s2.n;
        }
        finish(S.tTest2Sample(m), draw);
      };
      openForm({
        title: '2-Sample tTest',
        fields: [
          { key: 'dataMode', label: 'Data', type: 'choice', val: 'List', choices: ['List', 'Variable'] },
          { key: 'tail', label: 'μ1', type: 'choice', val: '≠', choices: ['≠', '<', '>'] },
          { key: 'list1', label: 'List1', type: 'list', val: 0, onlyMode: 'List' },
          { key: 'list2', label: 'List2', type: 'list', val: 1, onlyMode: 'List' },
          { key: 'freq1', label: 'Freq1', type: 'freq', val: -1, onlyMode: 'List' },
          { key: 'freq2', label: 'Freq2', type: 'freq', val: -1, onlyMode: 'List' },
          { key: 'x1', label: 'x̄1', type: 'num', val: 12, onlyMode: 'Variable' },
          { key: 'sx1', label: 'sx1', type: 'num', val: 2, onlyMode: 'Variable' },
          { key: 'n1', label: 'n1', type: 'num', val: 15, onlyMode: 'Variable' },
          { key: 'x2', label: 'x̄2', type: 'num', val: 10, onlyMode: 'Variable' },
          { key: 'sx2', label: 'sx2', type: 'num', val: 2.2, onlyMode: 'Variable' },
          { key: 'n2', label: 'n2', type: 'num', val: 15, onlyMode: 'Variable' },
          { key: 'pooled', label: 'Pooled', type: 'choice', val: 'Off', choices: ['Off', 'On'] }
        ],
        onCalc: f => run(f, false),
        onDraw: f => run(f, true)
      });
    } else if (kind === 'TREG') {
      const run = (f, draw) => {
        const m = getMap(f);
        const xs = getListData(m.xList), ys = getListData(m.yList);
        const fr = m.freq < 0 ? null : getListData(m.freq);
        if (Math.min(xs.length, ys.length) < 3) { showErr('Need >=3 pairs in List ' + (m.xList + 1) + ' & ' + (m.yList + 1)); return; }
        finish(S.tTestReg(xs, ys, fr, m.tail), draw);
      };
      openForm({
        title: 'LinearReg tTest',
        fields: [
          { key: 'tail', label: 'β & ρ', type: 'choice', val: '≠', choices: ['≠', '<', '>'] },
          { key: 'xList', label: 'XList', type: 'list', val: 0 },
          { key: 'yList', label: 'YList', type: 'list', val: 1 },
          { key: 'freq', label: 'Freq', type: 'freq', val: -1 }
        ],
        onCalc: f => run(f, false),
        onDraw: f => run(f, true)
      });
    } else if (kind === 'CHIGOF') {
      openForm({
        title: 'χ² GOF Test',
        fields: [
          { key: 'obs', label: 'Observed', type: 'list', val: 0 },
          { key: 'exp', label: 'Expected', type: 'list', val: 1 },
          { key: 'df', label: 'df', type: 'num', val: 3 },
          { key: 'cntrb', label: 'CNTRB', type: 'list', val: 2 }
        ],
        onCalc: f => {
          const m = getMap(f);
          const obs = getListData(m.obs), exp = getListData(m.exp);
          if (!obs.length || !exp.length) { showErr('Fill Observed & Expected Lists'); return; }
          const res = S.chi2GofTest(obs, exp, m.df);
          CG50.State.get().lists[m.cntrb] = res.cntrb;
          CG50.State.save();
          finish(res, false);
        },
        onDraw: f => {
          const m = getMap(f);
          const obs = getListData(m.obs), exp = getListData(m.exp);
          if (!obs.length || !exp.length) { showErr('Fill Observed & Expected Lists'); return; }
          const res = S.chi2GofTest(obs, exp, m.df);
          CG50.State.get().lists[m.cntrb] = res.cntrb;
          CG50.State.save();
          finish(res, true);
        }
      });
    } else if (kind === 'CHI2WAY') {
      openForm({
        title: 'χ² 2-Way Test',
        fields: [
          { key: 'obsMat', label: 'Observed', type: 'mat', val: 'A' },
          { key: 'expMat', label: 'Expected', type: 'mat', val: 'B' }
        ],
        onCalc: f => {
          const m = getMap(f);
          const mat = CG50.State.get().matrices[m.obsMat];
          if (!mat || mat.rows < 2 || mat.cols < 2) { showErr('Define Mat ' + m.obsMat + ' in Run-Matrix'); return; }
          const res = S.chi2TwoWayTest(mat);
          CG50.State.get().matrices[m.expMat] = res.expected;
          CG50.State.save();
          finish(res, false);
        },
        onDraw: f => {
          const m = getMap(f);
          const mat = CG50.State.get().matrices[m.obsMat];
          if (!mat || mat.rows < 2 || mat.cols < 2) { showErr('Define Mat ' + m.obsMat + ' in Run-Matrix'); return; }
          const res = S.chi2TwoWayTest(mat);
          CG50.State.get().matrices[m.expMat] = res.expected;
          CG50.State.save();
          finish(res, true);
        }
      });
    } else if (kind === 'F2S') {
      const run = (f, draw) => {
        const m = getMap(f);
        if (m.dataMode === 'List') {
          const s1 = statsFromList(m.list1, m.freq1), s2 = statsFromList(m.list2, m.freq2);
          if (!s1 || s1.n < 2 || !s2 || s2.n < 2) { showErr('Need >=2 values in List ' + (m.list1 + 1) + ' & List ' + (m.list2 + 1)); return; }
          m.sx1 = s1.sX; m.n1 = s1.n; m.sx2 = s2.sX; m.n2 = s2.n;
        }
        finish(S.fTest2Sample(m), draw);
      };
      openForm({
        title: '2-Sample FTest',
        fields: [
          { key: 'dataMode', label: 'Data', type: 'choice', val: 'List', choices: ['List', 'Variable'] },
          { key: 'tail', label: 'σ1', type: 'choice', val: '≠', choices: ['≠', '<', '>'] },
          { key: 'list1', label: 'List1', type: 'list', val: 0, onlyMode: 'List' },
          { key: 'list2', label: 'List2', type: 'list', val: 1, onlyMode: 'List' },
          { key: 'freq1', label: 'Freq1', type: 'freq', val: -1, onlyMode: 'List' },
          { key: 'freq2', label: 'Freq2', type: 'freq', val: -1, onlyMode: 'List' },
          { key: 'sx1', label: 'sx1', type: 'num', val: 3.1, onlyMode: 'Variable' },
          { key: 'n1', label: 'n1', type: 'num', val: 12, onlyMode: 'Variable' },
          { key: 'sx2', label: 'sx2', type: 'num', val: 2.0, onlyMode: 'Variable' },
          { key: 'n2', label: 'n2', type: 'num', val: 12, onlyMode: 'Variable' }
        ],
        onCalc: f => run(f, false),
        onDraw: f => run(f, true)
      });
    } else if (kind === 'ANOVA') {
      openForm({
        title: '1-Way ANOVA',
        fields: [
          { key: 'l1', label: 'Group 1', type: 'list', val: 0 },
          { key: 'l2', label: 'Group 2', type: 'list', val: 1 },
          { key: 'l3', label: 'Group 3', type: 'list', val: 2 }
        ],
        onCalc: f => {
          const groups = f.map(x => getListData(x.val)).filter(g => g.length > 0);
          if (groups.length < 2) { showErr('Need >=2 non-empty Lists'); return; }
          finish(S.anova1Way(groups), false);
        }
      });
    }
  }

  function openIntrForm(kind) {
    const S = CG50.StatsCore;
    const getMap = (fields) => Object.fromEntries(fields.map(f => [f.key, f.val]));
    const statsFromList = (listIdx, freqIdx) => S.calc1Var(getListData(listIdx), freqIdx < 0 ? null : getListData(freqIdx));
    const show = (res) => { resultData = { title: res.title, scroll: 0, rows: res.rows }; view = 'RESULT'; render(); };
    if (kind === 'Z1S') openForm({
      title: '1-Sample ZIntr',
      fields: [
        { key: 'dataMode', label: 'Data', type: 'choice', val: 'List', choices: ['List', 'Variable'] },
        { key: 'cLevel', label: 'C-Level', type: 'num', val: 0.95 },
        { key: 'sigma', label: 'σ', type: 'num', val: 1 },
        { key: 'list', label: 'List', type: 'list', val: 0, onlyMode: 'List' },
        { key: 'freq', label: 'Freq', type: 'freq', val: -1, onlyMode: 'List' },
        { key: 'xbar', label: 'x̄', type: 'num', val: 10, onlyMode: 'Variable' },
        { key: 'n', label: 'n', type: 'num', val: 30, onlyMode: 'Variable' }
      ],
      onCalc: f => {
        const m = getMap(f);
        if (m.dataMode === 'List') { const s1 = statsFromList(m.list, m.freq); if (!s1) { showErr('List ' + (m.list + 1) + ' is empty'); return; } m.xbar = s1.mean; m.n = s1.n; }
        show(S.zInt1Sample(m));
      }
    });
    else if (kind === 'Z2S') openForm({
      title: '2-Sample ZIntr',
      fields: [
        { key: 'dataMode', label: 'Data', type: 'choice', val: 'List', choices: ['List', 'Variable'] },
        { key: 'cLevel', label: 'C-Level', type: 'num', val: 0.95 },
        { key: 'sigma1', label: 'σ1', type: 'num', val: 1 },
        { key: 'sigma2', label: 'σ2', type: 'num', val: 1 },
        { key: 'list1', label: 'List1', type: 'list', val: 0, onlyMode: 'List' },
        { key: 'list2', label: 'List2', type: 'list', val: 1, onlyMode: 'List' },
        { key: 'freq1', label: 'Freq1', type: 'freq', val: -1, onlyMode: 'List' },
        { key: 'freq2', label: 'Freq2', type: 'freq', val: -1, onlyMode: 'List' },
        { key: 'x1', label: 'x̄1', type: 'num', val: 10, onlyMode: 'Variable' },
        { key: 'n1', label: 'n1', type: 'num', val: 30, onlyMode: 'Variable' },
        { key: 'x2', label: 'x̄2', type: 'num', val: 9, onlyMode: 'Variable' },
        { key: 'n2', label: 'n2', type: 'num', val: 30, onlyMode: 'Variable' }
      ],
      onCalc: f => {
        const m = getMap(f);
        if (m.dataMode === 'List') { const s1 = statsFromList(m.list1, m.freq1), s2 = statsFromList(m.list2, m.freq2); if (!s1 || !s2) { showErr('Fill both Lists'); return; } m.x1 = s1.mean; m.n1 = s1.n; m.x2 = s2.mean; m.n2 = s2.n; }
        show(S.zInt2Sample(m));
      }
    });
    else if (kind === 'Z1P') openForm({
      title: '1-Prop ZIntr',
      fields: [{ key: 'cLevel', label: 'C-Level', type: 'num', val: 0.95 }, { key: 'x', label: 'x', type: 'num', val: 58 }, { key: 'n', label: 'n', type: 'num', val: 100 }],
      onCalc: f => show(S.zInt1Prop(getMap(f)))
    });
    else if (kind === 'Z2P') openForm({
      title: '2-Prop ZIntr',
      fields: [{ key: 'cLevel', label: 'C-Level', type: 'num', val: 0.95 }, { key: 'x1', label: 'x1', type: 'num', val: 55 }, { key: 'n1', label: 'n1', type: 'num', val: 100 }, { key: 'x2', label: 'x2', type: 'num', val: 45 }, { key: 'n2', label: 'n2', type: 'num', val: 100 }],
      onCalc: f => show(S.zInt2Prop(getMap(f)))
    });
    else if (kind === 'T1S') openForm({
      title: '1-Sample tIntr',
      fields: [
        { key: 'dataMode', label: 'Data', type: 'choice', val: 'List', choices: ['List', 'Variable'] },
        { key: 'cLevel', label: 'C-Level', type: 'num', val: 0.95 },
        { key: 'list', label: 'List', type: 'list', val: 0, onlyMode: 'List' },
        { key: 'freq', label: 'Freq', type: 'freq', val: -1, onlyMode: 'List' },
        { key: 'xbar', label: 'x̄', type: 'num', val: 10, onlyMode: 'Variable' },
        { key: 'sx', label: 'sx', type: 'num', val: 2, onlyMode: 'Variable' },
        { key: 'n', label: 'n', type: 'num', val: 20, onlyMode: 'Variable' }
      ],
      onCalc: f => {
        const m = getMap(f);
        if (m.dataMode === 'List') { const s1 = statsFromList(m.list, m.freq); if (!s1 || s1.n < 2) { showErr('Need >=2 values in List ' + (m.list + 1)); return; } m.xbar = s1.mean; m.sx = s1.sX; m.n = s1.n; }
        show(S.tInt1Sample(m));
      }
    });
    else if (kind === 'T2S') openForm({
      title: '2-Sample tIntr',
      fields: [
        { key: 'dataMode', label: 'Data', type: 'choice', val: 'List', choices: ['List', 'Variable'] },
        { key: 'cLevel', label: 'C-Level', type: 'num', val: 0.95 },
        { key: 'list1', label: 'List1', type: 'list', val: 0, onlyMode: 'List' },
        { key: 'list2', label: 'List2', type: 'list', val: 1, onlyMode: 'List' },
        { key: 'freq1', label: 'Freq1', type: 'freq', val: -1, onlyMode: 'List' },
        { key: 'freq2', label: 'Freq2', type: 'freq', val: -1, onlyMode: 'List' },
        { key: 'x1', label: 'x̄1', type: 'num', val: 12, onlyMode: 'Variable' },
        { key: 'sx1', label: 'sx1', type: 'num', val: 2, onlyMode: 'Variable' },
        { key: 'n1', label: 'n1', type: 'num', val: 15, onlyMode: 'Variable' },
        { key: 'x2', label: 'x̄2', type: 'num', val: 10, onlyMode: 'Variable' },
        { key: 'sx2', label: 'sx2', type: 'num', val: 2.2, onlyMode: 'Variable' },
        { key: 'n2', label: 'n2', type: 'num', val: 15, onlyMode: 'Variable' },
        { key: 'pooled', label: 'Pooled', type: 'choice', val: 'Off', choices: ['Off', 'On'] }
      ],
      onCalc: f => {
        const m = getMap(f); m.pooled = m.pooled === 'On';
        if (m.dataMode === 'List') { const s1 = statsFromList(m.list1, m.freq1), s2 = statsFromList(m.list2, m.freq2); if (!s1 || s1.n < 2 || !s2 || s2.n < 2) { showErr('Need >=2 values in both Lists'); return; } m.x1 = s1.mean; m.sx1 = s1.sX; m.n1 = s1.n; m.x2 = s2.mean; m.sx2 = s2.sX; m.n2 = s2.n; }
        show(S.tInt2Sample(m));
      }
    });
  }

  function openDistForm(subIdx) {
    const S = CG50.StatsCore;
    const M = CG50.MathCore;
    const st = CG50.State.get();
    const getMap = f => Object.fromEntries(f.map(x => [x.key, x.val]));
    const show = (title, rows, drawSpec = null, draw = false) => {
      resultData = { title, scroll: 0, rows, drawSpec };
      view = (draw && drawSpec) ? 'STAT_PLOT' : 'RESULT';
      render();
    };

    if (activeDistFamily === 'NORM') {
      if (subIdx === 0) openForm({
        title: 'Normal P.D.',
        fields: [{ key: 'x', label: 'x', type: 'num', val: 0 }, { key: 'sd', label: 'σ', type: 'num', val: 1 }, { key: 'mu', label: 'μ', type: 'num', val: 0 }],
        onCalc: f => { const m = getMap(f); show('Normal P.D.', [['p', S.normalPdf(m.x, m.mu, m.sd)]]); }
      });
      else if (subIdx === 1) openForm({
        title: 'Normal C.D.',
        fields: [{ key: 'lo', label: 'Lower', type: 'num', val: -1 }, { key: 'hi', label: 'Upper', type: 'num', val: 1 }, { key: 'sd', label: 'σ', type: 'num', val: 1 }, { key: 'mu', label: 'μ', type: 'num', val: 0 }],
        onCalc: f => {
          const m = getMap(f);
          const p = S.normalCdf(m.hi, m.mu, m.sd) - S.normalCdf(m.lo, m.mu, m.sd);
          const zL = (m.lo - m.mu) / m.sd, zU = (m.hi - m.mu) / m.sd;
          show('Normal C.D.', [['p', p], ['z:Low', zL], ['z:Upp', zU]], { title: 'Normal C.D.', dist: 'normal', mu: m.mu, sigma: m.sd, lo: m.lo, hi: m.hi, hud: `p=${M.formatReal(p, st.setup)}` }, false);
        },
        onDraw: f => {
          const m = getMap(f);
          const p = S.normalCdf(m.hi, m.mu, m.sd) - S.normalCdf(m.lo, m.mu, m.sd);
          show('Normal C.D.', [['p', p]], { title: 'Normal C.D.', dist: 'normal', mu: m.mu, sigma: m.sd, lo: m.lo, hi: m.hi, hud: `p=${M.formatReal(p, st.setup)}` }, true);
        }
      });
      else openForm({
        title: 'Inverse Normal',
        fields: [{ key: 'tail', label: 'Tail', type: 'choice', val: 'Left', choices: ['Left', 'Right', 'Central'] }, { key: 'area', label: 'Area', type: 'num', val: 0.95 }, { key: 'sd', label: 'σ', type: 'num', val: 1 }, { key: 'mu', label: 'μ', type: 'num', val: 0 }],
        onCalc: f => {
          const m = getMap(f);
          if (m.tail === 'Central') {
            const x1 = S.normalInv(0.5 - m.area / 2, m.mu, m.sd), x2 = S.normalInv(0.5 + m.area / 2, m.mu, m.sd);
            show('Inverse Normal', [['x1InvN', x1], ['x2InvN', x2]]);
          } else {
            const p = m.tail === 'Left' ? m.area : 1 - m.area;
            show('Inverse Normal', [['xInvN', S.normalInv(p, m.mu, m.sd)]]);
          }
        }
      });
    } else if (activeDistFamily === 'BINM') {
      if (subIdx === 0) openForm({
        title: 'Binomial P.D.',
        fields: [{ key: 'x', label: 'x', type: 'num', val: 3 }, { key: 'n', label: 'Numtrial', type: 'num', val: 10 }, { key: 'p', label: 'p', type: 'num', val: 0.5 }],
        onCalc: f => { const m = getMap(f); show('Binomial P.D.', [['p', S.binomPmf(Math.round(m.x), Math.round(m.n), m.p)]]); }
      });
      else if (subIdx === 1) openForm({
        title: 'Binomial C.D.',
        fields: [{ key: 'lo', label: 'Lower', type: 'num', val: 0 }, { key: 'hi', label: 'Upper', type: 'num', val: 3 }, { key: 'n', label: 'Numtrial', type: 'num', val: 10 }, { key: 'p', label: 'p', type: 'num', val: 0.5 }],
        onCalc: f => { const m = getMap(f); show('Binomial C.D.', [['p', S.binomCdfRange(m.lo, m.hi, Math.round(m.n), m.p)]]); }
      });
      else openForm({
        title: 'Inverse Binomial',
        fields: [{ key: 'area', label: 'Area', type: 'num', val: 0.9 }, { key: 'n', label: 'Numtrial', type: 'num', val: 10 }, { key: 'p', label: 'p', type: 'num', val: 0.5 }],
        onCalc: f => { const m = getMap(f); show('Inverse Binomial', [['xInvB', S.binomInv(m.area, Math.round(m.n), m.p)]]); }
      });
    } else if (activeDistFamily === 'POIS') {
      if (subIdx === 0) openForm({
        title: 'Poisson P.D.',
        fields: [{ key: 'x', label: 'x', type: 'num', val: 2 }, { key: 'lam', label: 'μ (λ)', type: 'num', val: 3 }],
        onCalc: f => { const m = getMap(f); show('Poisson P.D.', [['p', S.poissonPmf(Math.round(m.x), m.lam)]]); }
      });
      else if (subIdx === 1) openForm({
        title: 'Poisson C.D.',
        fields: [{ key: 'lo', label: 'Lower', type: 'num', val: 0 }, { key: 'hi', label: 'Upper', type: 'num', val: 2 }, { key: 'lam', label: 'μ (λ)', type: 'num', val: 3 }],
        onCalc: f => { const m = getMap(f); show('Poisson C.D.', [['p', S.poissonCdfRange(m.lo, m.hi, m.lam)]]); }
      });
      else openForm({
        title: 'Inverse Poisson',
        fields: [{ key: 'area', label: 'Area', type: 'num', val: 0.9 }, { key: 'lam', label: 'μ (λ)', type: 'num', val: 3 }],
        onCalc: f => { const m = getMap(f); show('Inverse Poisson', [['xInvP', S.poissonInv(m.area, m.lam)]]); }
      });
    } else if (activeDistFamily === 't') {
      if (subIdx === 0) openForm({ title: 'Student-t P.D.', fields: [{ key: 'x', label: 'x', type: 'num', val: 1 }, { key: 'df', label: 'df', type: 'num', val: 10 }], onCalc: f => { const m = getMap(f); show('Student-t P.D.', [['p', S.tPdf(m.x, m.df)]]); } });
      else if (subIdx === 1) openForm({ title: 'Student-t C.D.', fields: [{ key: 'lo', label: 'Lower', type: 'num', val: -2 }, { key: 'hi', label: 'Upper', type: 'num', val: 2 }, { key: 'df', label: 'df', type: 'num', val: 10 }], onCalc: f => { const m = getMap(f); show('Student-t C.D.', [['p', S.tCdf(m.hi, m.df) - S.tCdf(m.lo, m.df)]]); } });
      else openForm({ title: 'Inverse Student-t', fields: [{ key: 'area', label: 'Area (Right)', type: 'num', val: 0.05 }, { key: 'df', label: 'df', type: 'num', val: 10 }], onCalc: f => { const m = getMap(f); show('Inverse Student-t', [['xInvt', S.tInv(1 - m.area, m.df)]]); } });
    } else if (activeDistFamily === 'CHI') {
      if (subIdx === 0) openForm({ title: 'χ² P.D.', fields: [{ key: 'x', label: 'x', type: 'num', val: 3 }, { key: 'df', label: 'df', type: 'num', val: 5 }], onCalc: f => { const m = getMap(f); show('χ² P.D.', [['p', S.chi2Pdf(m.x, m.df)]]); } });
      else if (subIdx === 1) openForm({ title: 'χ² C.D.', fields: [{ key: 'lo', label: 'Lower', type: 'num', val: 0 }, { key: 'hi', label: 'Upper', type: 'num', val: 5 }, { key: 'df', label: 'df', type: 'num', val: 5 }], onCalc: f => { const m = getMap(f); show('χ² C.D.', [['p', S.chi2Cdf(m.hi, m.df) - S.chi2Cdf(m.lo, m.df)]]); } });
      else openForm({ title: 'Inverse χ²', fields: [{ key: 'area', label: 'Area (Right)', type: 'num', val: 0.05 }, { key: 'df', label: 'df', type: 'num', val: 5 }], onCalc: f => { const m = getMap(f); show('Inverse χ²', [['xInvC', S.chi2Inv(1 - m.area, m.df)]]); } });
    } else if (activeDistFamily === 'F') {
      if (subIdx === 0) openForm({ title: 'F P.D.', fields: [{ key: 'x', label: 'x', type: 'num', val: 2 }, { key: 'd1', label: 'n:df', type: 'num', val: 5 }, { key: 'd2', label: 'd:df', type: 'num', val: 10 }], onCalc: f => { const m = getMap(f); show('F P.D.', [['p', S.fPdf(m.x, m.d1, m.d2)]]); } });
      else if (subIdx === 1) openForm({ title: 'F C.D.', fields: [{ key: 'lo', label: 'Lower', type: 'num', val: 0 }, { key: 'hi', label: 'Upper', type: 'num', val: 3 }, { key: 'd1', label: 'n:df', type: 'num', val: 5 }, { key: 'd2', label: 'd:df', type: 'num', val: 10 }], onCalc: f => { const m = getMap(f); show('F C.D.', [['p', S.fCdf(m.hi, m.d1, m.d2) - S.fCdf(m.lo, m.d1, m.d2)]]); } });
      else openForm({ title: 'Inverse F', fields: [{ key: 'area', label: 'Area (Right)', type: 'num', val: 0.05 }, { key: 'd1', label: 'n:df', type: 'num', val: 5 }, { key: 'd2', label: 'd:df', type: 'num', val: 10 }], onCalc: f => { const m = getMap(f); show('Inverse F', [['xInvF', S.fInv(1 - m.area, m.d1, m.d2)]]); } });
    } else if (activeDistFamily === 'GEO') {
      if (subIdx === 0) openForm({ title: 'Geometric P.D.', fields: [{ key: 'x', label: 'x', type: 'num', val: 3 }, { key: 'p', label: 'p', type: 'num', val: 0.25 }], onCalc: f => { const m = getMap(f); show('Geometric P.D.', [['p', S.geomPmf(Math.round(m.x), m.p)]]); } });
      else if (subIdx === 1) openForm({ title: 'Geometric C.D.', fields: [{ key: 'lo', label: 'Lower', type: 'num', val: 1 }, { key: 'hi', label: 'Upper', type: 'num', val: 4 }, { key: 'p', label: 'p', type: 'num', val: 0.25 }], onCalc: f => { const m = getMap(f); show('Geometric C.D.', [['p', S.geomCdfRange(m.lo, m.hi, m.p)]]); } });
      else openForm({ title: 'Inverse Geometric', fields: [{ key: 'area', label: 'Area', type: 'num', val: 0.8 }, { key: 'p', label: 'p', type: 'num', val: 0.25 }], onCalc: f => { const m = getMap(f); show('Inverse Geometric', [['xInvG', S.geomInv(m.area, m.p)]]); } });
    } else if (activeDistFamily === 'HYPR') {
      if (subIdx === 0) openForm({ title: 'Hypergeo P.D.', fields: [{ key: 'x', label: 'x', type: 'num', val: 2 }, { key: 'n', label: 'n (sample)', type: 'num', val: 5 }, { key: 'M', label: 'M (succ)', type: 'num', val: 10 }, { key: 'N', label: 'N (pop)', type: 'num', val: 30 }], onCalc: f => { const m = getMap(f); show('Hypergeo P.D.', [['p', S.hyperPmf(Math.round(m.x), Math.round(m.n), Math.round(m.M), Math.round(m.N))]]); } });
      else if (subIdx === 1) openForm({ title: 'Hypergeo C.D.', fields: [{ key: 'lo', label: 'Lower', type: 'num', val: 0 }, { key: 'hi', label: 'Upper', type: 'num', val: 2 }, { key: 'n', label: 'n', type: 'num', val: 5 }, { key: 'M', label: 'M', type: 'num', val: 10 }, { key: 'N', label: 'N', type: 'num', val: 30 }], onCalc: f => { const m = getMap(f); show('Hypergeo C.D.', [['p', S.hyperCdfRange(m.lo, m.hi, Math.round(m.n), Math.round(m.M), Math.round(m.N))]]); } });
      else openForm({ title: 'Inverse Hypergeo', fields: [{ key: 'area', label: 'Area', type: 'num', val: 0.9 }, { key: 'n', label: 'n', type: 'num', val: 5 }, { key: 'M', label: 'M', type: 'num', val: 10 }, { key: 'N', label: 'N', type: 'num', val: 30 }], onCalc: f => { const m = getMap(f); show('Inverse Hypergeo', [['xInvH', S.hyperInv(m.area, Math.round(m.n), Math.round(m.M), Math.round(m.N))]]); } });
    }
  }

  function showErr(msg) {
    const st = CG50.State.get();
    st.overlay = 'ERROR';
    st.overlayData = { title: msg, hint: 'Press [EXIT] to return' };
    CG50.render();
  }

  // ---------- Key Handling ----------
  function handleKey(key) {
    const st = CG50.State.get();

    if (view === 'RESULT') {
      if (key === 'EXIT') { view = 'LIST'; resultData = null; render(); return true; }
      if (key === 'UP') { resultData.scroll = Math.max(0, resultData.scroll - 1); render(); return true; }
      if (key === 'DOWN') { resultData.scroll = Math.min(Math.max(0, resultData.rows.length - 7), resultData.scroll + 1); render(); return true; }
      if (key === 'F5' && resultData.reg) {
        st.graphs[0].expr = resultData.reg.expr;
        st.graphs[0].type = 'Y=';
        st.graphs[0].selected = true;
        CG50.State.save();
        st.overlay = 'NOTICE';
        st.overlayData = { title: 'Copied to Y1', lines: ['Regression equation saved to Y1:', resultData.reg.formula, '', 'Open App 5 (Graph) to analyze!'] };
        CG50.render();
        return true;
      }
      if (key === 'F6') {
        if (resultData.reg) { plotGraphIdx = 0; plotReg = resultData.reg; resultData.drawSpec = null; view = 'STAT_PLOT'; render(); return true; }
        if (resultData.drawSpec) { view = 'STAT_PLOT'; render(); return true; }
        view = 'LIST'; resultData = null; render(); return true;
      }
      return true;
    }

    if (view === 'STAT_PLOT') {
      if (key === 'EXIT') {
        if (plotMenu) { plotMenu = null; render(); return true; }
        if (resultData && resultData.drawSpec) { view = 'RESULT'; render(); return true; }
        view = 'LIST'; plotReg = null; render(); return true;
      }
      if (resultData && resultData.drawSpec) {
        if (key === 'F1') { view = 'RESULT'; render(); return true; }
        if (key === 'F6') { view = 'LIST'; resultData = null; render(); return true; }
        return true;
      }
      if (plotMenu === 'CALC' && /^F[1-6]$/.test(key)) {
        const types = ['Linear_ax+b', 'Quad', 'Cubic', 'Log', 'Exp_ae', 'Power'];
        const g = st.stat.graphs[plotGraphIdx];
        plotReg = CG50.StatsCore.calcRegression(types[parseInt(key[1], 10) - 1], getListData(g.xList), getListData(g.yList));
        plotMenu = null; render(); return true;
      }
      if (key === 'F1') { plotMenu = 'CALC'; render(); return true; }
      if (key === 'F2') { run1Var(); return true; }
      if (key === 'F5' && plotReg) {
        st.graphs[0].expr = plotReg.expr; st.graphs[0].selected = true; CG50.State.save();
        showErr('Copied to Graph Y1!'); return true;
      }
      if (key === 'F6') { view = 'LIST'; plotReg = null; render(); return true; }
      return true;
    }

    if (view === 'CALC_SET') {
      const s = st.stat;
      const keys = ['oneVarXList', 'oneVarFreq', 'twoVarXList', 'twoVarYList', 'twoVarFreq'];
      if (key === 'EXIT' || key === 'F6') { view = 'LIST'; CG50.State.save(); render(); return true; }
      if (key === 'UP') { cSetCursor = (cSetCursor + 4) % 5; render(); return true; }
      if (key === 'DOWN') { cSetCursor = (cSetCursor + 1) % 5; render(); return true; }
      const k = keys[cSetCursor];
      const isFreq = k.includes('Freq');
      if (key === 'F1' || key === 'LEFT') { s[k] = Math.max(isFreq ? -1 : 0, s[k] - 1); render(); return true; }
      if (key === 'F2' || key === 'RIGHT') { s[k] = Math.min(25, s[k] + 1); render(); return true; }
      if (key === 'F3' && isFreq) { s[k] = -1; render(); return true; }
      return true;
    }

    if (view === 'GRAPH_SET') {
      const g = st.stat.graphs[gSetIdx];
      if (key === 'EXIT') { view = 'LIST'; CG50.State.save(); render(); return true; }
      if (key === 'F6') { plotGraphIdx = gSetIdx; plotReg = null; resultData = null; view = 'STAT_PLOT'; CG50.State.save(); render(); return true; }
      if (key === 'UP') { gSetCursor = (gSetCursor + 5) % 6; render(); return true; }
      if (key === 'DOWN') { gSetCursor = (gSetCursor + 1) % 6; render(); return true; }
      if (gSetCursor === 0) {
        if (key === 'F1') gSetIdx = 0; if (key === 'F2') gSetIdx = 1; if (key === 'F3') gSetIdx = 2;
        render(); return true;
      }
      if (gSetCursor === 1) {
        const ts = ['Scatter', 'xyLine', 'Hist', 'MedBox', 'Bar'];
        const i = parseInt(key[1], 10) - 1;
        if (ts[i]) { g.type = ts[i]; render(); return true; }
      }
      if (gSetCursor === 2) { if (key === 'F1' || key === 'LEFT') g.xList = (g.xList + 25) % 26; if (key === 'F2' || key === 'RIGHT') g.xList = (g.xList + 1) % 26; render(); return true; }
      if (gSetCursor === 3) { if (key === 'F1' || key === 'LEFT') g.yList = (g.yList + 25) % 26; if (key === 'F2' || key === 'RIGHT') g.yList = (g.yList + 1) % 26; render(); return true; }
      if (gSetCursor === 4) { if (key === 'F1') g.freq = Math.max(-1, g.freq - 1); if (key === 'F2') g.freq = Math.min(25, g.freq + 1); if (key === 'F3') g.freq = -1; render(); return true; }
      if (gSetCursor === 5) { if (key === 'F1' || key === 'F2' || key === 'EXE') g.outliers = !g.outliers; render(); return true; }
      return true;
    }

    if (view === 'FORM' && formState) {
      const fs = formState;
      const visFields = getVisibleFormFields(fs);
      const curF = visFields[fs.cursor];
      if (key === 'EXIT') { commitFormField(); view = 'LIST'; formState = null; render(); return true; }
      if (key === 'UP') { commitFormField(); fs.cursor = (fs.cursor - 1 + visFields.length) % visFields.length; render(); return true; }
      if (key === 'DOWN') { commitFormField(); fs.cursor = (fs.cursor + 1) % visFields.length; render(); return true; }
      if (key === 'DEL') { if (fs.editing) { fs.buf = fs.buf.slice(0, -1); render(); } return true; }
      if (key === 'AC') { fs.editing = false; fs.buf = ''; render(); return true; }

      if (curF && curF.type === 'choice' && /^F[1-4]$/.test(key)) {
        const ci = parseInt(key[1], 10) - 1;
        if (curF.choices[ci]) { curF.val = curF.choices[ci]; render(); return true; }
      }
      if (curF && curF.type === 'choice' && key === 'F5') { commitFormField(); fs.onCalc(fs.fields); return true; }
      if (curF && curF.type === 'choice' && key === 'F6') { commitFormField(); if (fs.onDraw) fs.onDraw(fs.fields); else { view = 'LIST'; render(); } return true; }

      if (curF && curF.type === 'list') {
        if (key === 'F3' || key === 'LEFT') { curF.val = (curF.val + 25) % 26; render(); return true; }
        if (key === 'F4' || key === 'RIGHT') { curF.val = (curF.val + 1) % 26; render(); return true; }
      }
      if (curF && curF.type === 'freq') {
        if (key === 'F3') { curF.val = -1; render(); return true; }
        if (key === 'F4' || key === 'LEFT') { curF.val = Math.max(-1, curF.val - 1); render(); return true; }
        if (key === 'F5' || key === 'RIGHT') { curF.val = Math.min(25, curF.val + 1); render(); return true; }
      }
      if (curF && curF.type === 'mat') {
        if (key === 'F3' || key === 'LEFT') { curF.val = String.fromCharCode(((curF.val.charCodeAt(0) - 65 + 25) % 26) + 65); render(); return true; }
        if (key === 'F4' || key === 'RIGHT') { curF.val = String.fromCharCode(((curF.val.charCodeAt(0) - 65 + 1) % 26) + 65); render(); return true; }
      }

      if (key === 'F1' && (!curF || curF.type !== 'choice')) { commitFormField(); fs.onCalc(fs.fields); return true; }
      if (key === 'F2' && fs.onDraw && (!curF || curF.type !== 'choice')) { commitFormField(); fs.onDraw(fs.fields); return true; }
      if (key === 'F6' && (!curF || curF.type !== 'choice')) { commitFormField(); view = 'LIST'; formState = null; render(); return true; }
      if (key === 'EXE') {
        if (fs.editing) { commitFormField(); fs.cursor = Math.min(visFields.length - 1, fs.cursor + 1); render(); }
        else if (fs.cursor < visFields.length - 1) { fs.cursor++; render(); }
        else { commitFormField(); fs.onCalc(fs.fields); }
        return true;
      }
      if (key === 'NEG') { insertText('-'); return true; }
      if (key === 'FRAC') { insertText('/'); return true; }
      if (key === 'EXP10') { insertText('×10^'); return true; }
      if (typeof key === 'string' && key.length === 1) { insertText(key); return true; }
      return true;
    }

    // LIST view softkeys
    if (/^F[1-6]$/.test(key)) {
      if (row === -1 && cellEditing) {
        const ins = ['List ', 'ln(', 'log(', '√(', 'Seq(,x,1,10,1)', null][parseInt(key[1], 10) - 1];
        if (key === 'F6') { cellBuf = ''; render(); return true; }
        if (ins) { cellBuf += ins; render(); return true; }
        return true;
      }
      commitListCell();
      const i = parseInt(key[1], 10) - 1;
      if (listMenu === 'MAIN_1') {
        const m = ['GRPH', 'CALC', 'TEST', 'INTR', 'DIST_1', 'MAIN_2'][i];
        listMenu = m; render(); return true;
      }
      if (listMenu === 'MAIN_2') {
        const L = st.lists[col];
        if (key === 'F1') { L.sort((a, b) => a - b); CG50.State.save(); render(); return true; }
        if (key === 'F2') { L.sort((a, b) => b - a); CG50.State.save(); render(); return true; }
        if (key === 'F3' && row >= 0 && row < L.length) { L.splice(row, 1); CG50.State.save(); render(); return true; }
        if (key === 'F4') { st.lists[col] = []; row = 0; CG50.State.save(); render(); return true; }
        if (key === 'F5' && row >= 0) { L.splice(row, 0, 0); CG50.State.save(); render(); return true; }
        if (key === 'F6') { listMenu = 'MAIN_1'; render(); return true; }
      }
      if (listMenu === 'GRPH') {
        if (i < 3) { plotGraphIdx = i; plotReg = null; resultData = null; view = 'STAT_PLOT'; render(); return true; }
        if (key === 'F4' || key === 'F6') { gSetCursor = 0; view = 'GRAPH_SET'; render(); return true; }
      }
      if (listMenu === 'CALC') {
        if (key === 'F1') { run1Var(); return true; }
        if (key === 'F2') { run2Var(); return true; }
        if (key === 'F3') { listMenu = 'REG_1'; render(); return true; }
        if (key === 'F6') { view = 'CALC_SET'; render(); return true; }
      }
      if (listMenu === 'REG_1') {
        if (key === 'F1') { listMenu = 'REG_LIN'; render(); return true; }
        if (key === 'F2') { runReg('MedMed'); return true; }
        if (key === 'F3') { runReg('Quad'); return true; }
        if (key === 'F4') { runReg('Cubic'); return true; }
        if (key === 'F5') { runReg('Quart'); return true; }
        if (key === 'F6') { listMenu = 'REG_2'; render(); return true; }
      }
      if (listMenu === 'REG_2') {
        if (key === 'F1') { runReg('Log'); return true; }
        if (key === 'F2') { listMenu = 'REG_EXP'; render(); return true; }
        if (key === 'F3') { runReg('Power'); return true; }
        if (key === 'F4') { runReg('Sin'); return true; }
        if (key === 'F5') { runReg('Logistic'); return true; }
        if (key === 'F6') { listMenu = 'REG_1'; render(); return true; }
      }
      if (listMenu === 'REG_LIN') {
        if (key === 'F1') { runReg('Linear_ax+b'); return true; }
        if (key === 'F2') { runReg('Linear_a+bx'); return true; }
      }
      if (listMenu === 'REG_EXP') {
        if (key === 'F1') { runReg('Exp_ae'); return true; }
        if (key === 'F2') { runReg('Exp_ab'); return true; }
      }
      if (listMenu === 'TEST') {
        if (key === 'F1') { listMenu = 'TEST_Z'; render(); return true; }
        if (key === 'F2') { listMenu = 'TEST_T'; render(); return true; }
        if (key === 'F3') { listMenu = 'TEST_CHI'; render(); return true; }
        if (key === 'F4') { openTestForm('F2S'); return true; }
        if (key === 'F5') { openTestForm('ANOVA'); return true; }
      }
      if (listMenu === 'TEST_Z') { const m = ['Z1S', 'Z2S', 'Z1P', 'Z2P'][i]; if (m) openTestForm(m); return true; }
      if (listMenu === 'TEST_T') { const m = ['T1S', 'T2S', 'TREG'][i]; if (m) openTestForm(m); return true; }
      if (listMenu === 'TEST_CHI') { const m = ['CHIGOF', 'CHI2WAY'][i]; if (m) openTestForm(m); return true; }
      if (listMenu === 'INTR') {
        if (key === 'F1') { listMenu = 'INTR_Z'; render(); return true; }
        if (key === 'F2') { listMenu = 'INTR_T'; render(); return true; }
      }
      if (listMenu === 'INTR_Z') { const m = ['Z1S', 'Z2S', 'Z1P', 'Z2P'][i]; if (m) openIntrForm(m); return true; }
      if (listMenu === 'INTR_T') { const m = ['T1S', 'T2S'][i]; if (m) openIntrForm(m); return true; }
      if (listMenu === 'DIST_1') {
        if (key === 'F6') { listMenu = 'DIST_2'; render(); return true; }
        const fams = ['NORM', 't', 'CHI', 'F', 'BINM'];
        if (fams[i]) { activeDistFamily = fams[i]; listMenu = 'DIST_SUB'; render(); }
        return true;
      }
      if (listMenu === 'DIST_2') {
        if (key === 'F6') { listMenu = 'DIST_1'; render(); return true; }
        const fams = ['POIS', 'GEO', 'HYPR'];
        if (fams[i]) { activeDistFamily = fams[i]; listMenu = 'DIST_SUB'; render(); }
        return true;
      }
      if (listMenu === 'DIST_SUB') {
        if (i < 3) openDistForm(i);
        return true;
      }
      return true;
    }

    // Navigation & editing inside List editor (row === -1 is the List N formula header!)
    if (key === 'EXIT') {
      if (cellEditing) { cellEditing = false; cellBuf = ''; render(); return true; }
      if (listMenu !== 'MAIN_1') { listMenu = 'MAIN_1'; render(); return true; }
      return false;
    }
    if (key === 'UP') { commitListCell(); row = Math.max(-1, row - 1); render(); return true; }
    if (key === 'DOWN') { commitListCell(); row = Math.min(99, row + 1); render(); return true; }
    if (key === 'LEFT') { commitListCell(); col = Math.max(0, col - 1); render(); return true; }
    if (key === 'RIGHT') { commitListCell(); col = Math.min(25, col + 1); render(); return true; }
    if (key === 'DEL') {
      if (cellEditing) { cellBuf = cellBuf.slice(0, -1); render(); }
      else if (row >= 0 && row < st.lists[col].length) { st.lists[col].splice(row, 1); CG50.State.save(); render(); }
      return true;
    }
    if (key === 'AC') { cellEditing = false; cellBuf = ''; render(); return true; }
    if (key === 'EXE') {
      const wasHeader = row === -1;
      commitListCell();
      row = wasHeader ? 0 : Math.min(99, row + 1);
      render(); return true;
    }
    if (key === 'NEG') { insertText('-'); return true; }
    if (key === 'FRAC') { insertText('/'); return true; }
    if (key === 'EXP10') { insertText('×10^'); return true; }
    if (key === 'List') { insertText('List '); return true; }
    const statFuncs = {
      'ln': 'ln(', 'log': 'log(', '10^': '10^(', 'e^': 'e^(', '√': '√(', '∛': '∛(',
      'sin': 'sin(', 'cos': 'cos(', 'tan': 'tan(', 'x²': '²', 'x⁻¹': '⁻¹', '^': '^', 'π': 'π'
    };
    if (statFuncs[key]) { insertText(statFuncs[key]); return true; }
    if (typeof key === 'string' && key.length === 1) { insertText(key); return true; }
    return false;
  }

  CG50.Apps.STAT = {
    onEnter,
    render,
    handleKey,
    insertText
  };
})(window);
