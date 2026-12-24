/* ============================================================================
 * CASIO fx-CG50 Emulator - App 8: Recursion (recursion.js)
 * Supports TYPE: an (explicit), an+1 (1st-order recurrence), an+2 (2nd-order
 * recurrence e.g. Fibonacci), n/an/bn/cn inserts, SET (Start/End/a0/a1/b0/c0),
 * Σ Display partial sums, Table, G-CON / G-PLT, and interactive WEB (Cobweb)
 * convergence diagram!
 * ============================================================================ */
(function (global) {
  'use strict';

  const CG50 = (global.CG50 = global.CG50 || {});
  CG50.Apps = CG50.Apps || {};

  // Views: 'FORM' | 'SET' | 'TABL' | 'PLOT' | 'WEB'
  let view = 'FORM';
  let formCursor = 0; // 0: a, 1: b, 2: c
  let formEditing = false, formBuf = '';
  let formMenu = null; // null | 'TYPE' | 'VARS'

  let setCursor = 0, setScroll = 0, setEditing = false, setBuf = '';
  let seqTable = []; // [{ n, a, b, c, sa, sb, sc }]
  let tblRow = 0, tblCol = 0, tblScroll = 0;
  let plotConnected = true;

  // Cobweb / WEB state
  let webStep = 0;

  function onEnter() {
    view = 'FORM';
    formMenu = null;
    formEditing = false;
  }

  function getSeqLabel(idx, type) {
    const base = ['a', 'b', 'c'][idx];
    if (type === 'an') return `${base}n`;
    if (type === 'an+1') return `${base}n+1`;
    return `${base}n+2`;
  }

  function computeSequences() {
    const st = CG50.State.get();
    const rec = st.recursion;
    const M = CG50.MathCore;
    const start = Math.max(0, Math.round(rec.start));
    const end = Math.min(start + 150, Math.max(start, Math.round(rec.end)));

    const asts = rec.formulas.map(f => {
      if (!f.selected || !f.expr || !f.expr.trim()) return null;
      try { return M.parseExpression(f.expr); } catch { return null; }
    });

    const A = {}, B = {}, C = {};
    // Seed initial values depending on Start (0 or 1)
    if (rec.type === 'an+1') {
      A[start] = rec.a0; B[start] = rec.b0; C[start] = rec.c0;
    } else if (rec.type === 'an+2') {
      A[start] = rec.a0; A[start + 1] = rec.a1;
      B[start] = rec.b0; B[start + 1] = rec.b1;
      C[start] = rec.c0; C[start + 1] = rec.c1;
    }

    const baseEnv = CG50.State.getEvalEnv();
    const evalOne = (ast, locals) => {
      if (!ast) return NaN;
      try {
        return M.toReal(M.evalAST(ast, Object.assign({}, baseEnv, { locals })));
      } catch { return NaN; }
    };

    for (let n = start; n <= end; n++) {
      if (rec.type === 'an') {
        const loc = { n, N: n };
        A[n] = evalOne(asts[0], loc);
        B[n] = evalOne(asts[1], loc);
        C[n] = evalOne(asts[2], loc);
      } else if (rec.type === 'an+1') {
        if (n < end) {
          const loc = { n, N: n, an: A[n] ?? 0, bn: B[n] ?? 0, cn: C[n] ?? 0 };
          A[n + 1] = evalOne(asts[0], loc);
          B[n + 1] = evalOne(asts[1], loc);
          C[n + 1] = evalOne(asts[2], loc);
        }
      } else if (rec.type === 'an+2') {
        if (n + 2 <= end) {
          const loc = {
            n, N: n,
            an: A[n] ?? 0, 'an+1': A[n + 1] ?? 0,
            bn: B[n] ?? 0, 'bn+1': B[n + 1] ?? 0,
            cn: C[n] ?? 0, 'cn+1': C[n + 1] ?? 0
          };
          A[n + 2] = evalOne(asts[0], loc);
          B[n + 2] = evalOne(asts[1], loc);
          C[n + 2] = evalOne(asts[2], loc);
        }
      }
    }

    seqTable = [];
    let sa = 0, sb = 0, sc = 0;
    for (let n = start; n <= end; n++) {
      if (Number.isFinite(A[n])) sa += A[n];
      if (Number.isFinite(B[n])) sb += B[n];
      if (Number.isFinite(C[n])) sc += C[n];
      seqTable.push({
        n,
        a: asts[0] ? A[n] : undefined,
        b: asts[1] ? B[n] : undefined,
        c: asts[2] ? C[n] : undefined,
        sa: asts[0] ? sa : undefined,
        sb: asts[1] ? sb : undefined,
        sc: asts[2] ? sc : undefined
      });
    }
    tblRow = 0; tblCol = 0; tblScroll = 0;
  }

  function insertText(txt) {
    if (view === 'FORM') {
      if (!formEditing) { formEditing = true; formBuf = CG50.State.get().recursion.formulas[formCursor].expr || ''; }
      formBuf += txt; render();
    } else if (view === 'SET') {
      setEditing = true; setBuf += txt; render();
    }
  }

  function commitForm() {
    if (!formEditing) return;
    const f = CG50.State.get().recursion.formulas[formCursor];
    f.expr = formBuf.trim();
    if (f.expr) f.selected = true;
    formEditing = false; formBuf = '';
    CG50.State.save();
  }

  function getSetFields() {
    const rec = CG50.State.get().recursion;
    const s = Math.max(0, Math.round(rec.start));
    const list = [
      { key: 'start', label: 'Start' },
      { key: 'end', label: 'End' }
    ];
    if (rec.type === 'an+1') {
      list.push({ key: 'a0', label: `a${s}` }, { key: 'b0', label: `b${s}` }, { key: 'c0', label: `c${s}` });
    } else if (rec.type === 'an+2') {
      list.push(
        { key: 'a0', label: `a${s}` }, { key: 'a1', label: `a${s + 1}` },
        { key: 'b0', label: `b${s}` }, { key: 'b1', label: `b${s + 1}` },
        { key: 'c0', label: `c${s}` }, { key: 'c1', label: `c${s + 1}` }
      );
    }
    return list;
  }

  function commitSet() {
    if (!setEditing) return;
    const fields = getSetFields();
    if (setBuf.trim() !== '' && fields[setCursor]) {
      try {
        CG50.State.get().recursion[fields[setCursor].key] = CG50.MathCore.toReal(CG50.MathCore.evaluate(setBuf, CG50.State.getEvalEnv()));
        CG50.State.save();
      } catch {}
    }
    setEditing = false; setBuf = '';
  }

  function render() {
    const LCD = CG50.LCD;
    const st = CG50.State.get();
    const rec = st.recursion;
    const M = CG50.MathCore;

    if (view === 'FORM') {
      LCD.renderStatusBar({ centerTitle: 'Recursion', rightText: rec.type });
      const rows = rec.formulas.map((f, i) => {
        const sel = i === formCursor ? ' is-selected' : '';
        const lbl = getSeqLabel(i, rec.type);
        const eq = f.selected && f.expr ? '<span class="gf-sel-eq">=</span>' : '=';
        const disp = (i === formCursor && formEditing) ? `${LCD.escapeHTML(formBuf)}<span class="rm-cursor"></span>` : LCD.escapeHTML(f.expr || '');
        return `<div class="cg-row gf-row${sel}" data-ridx="${i}"><span class="gf-tag"><i class="gf-swatch" style="background:${f.color}"></i>${lbl}${eq}</span><span class="gf-expr">${disp}</span></div>`;
      }).join('');
      const hint = rec.type === 'an'
        ? 'Explicit: e.g. an = 3n + 2'
        : rec.type === 'an+1'
          ? '1st-order: e.g. an+1 = 0.5an + 3 (press F4 for an)'
          : '2nd-order: e.g. an+2 = an+1 + an (Fibonacci!)';
      const body = LCD.setBody(`
        <div class="cg-list">${rows}</div>
        <div class="cg-hint" style="padding:6px 8px">${hint}<br>Σ Display: <b>${st.setup.sigmaDisplay}</b> (change in SET or SET UP)</div>
      `);
      body.querySelectorAll('.gf-row').forEach(el => {
        el.addEventListener('click', () => { commitForm(); formCursor = parseInt(el.dataset.ridx, 10); render(); });
      });

      if (formMenu === 'TYPE') {
        LCD.renderSoftkeys(['an', 'an+1', 'an+2', null, null, null]);
      } else if (formMenu === 'VARS') {
        LCD.renderSoftkeys(['n', 'an', 'an+1', 'bn', 'bn+1', 'cn']);
      } else {
        LCD.renderSoftkeys(['SEL', 'DEL', { label: 'TYPE', submenu: true }, { label: 'n,an..', submenu: true }, 'SET', 'TABL']);
      }
      return;
    }

    if (view === 'SET') {
      LCD.renderStatusBar({ centerTitle: 'Table Setting' });
      const fields = getSetFields();
      const vis = 6;
      if (setCursor < setScroll) setScroll = setCursor;
      if (setCursor >= setScroll + vis) setScroll = setCursor - vis + 1;
      const rows = fields.slice(setScroll, setScroll + vis).map((f, i) => {
        const idx = setScroll + i;
        const sel = idx === setCursor ? ' is-selected' : '';
        const disp = (idx === setCursor && setEditing) ? setBuf + '▏' : M.formatReal(rec[f.key], st.setup);
        return `<div class="cg-row${sel}" data-sidx="${idx}"><span>${f.label}</span><span>:${LCD.escapeHTML(disp)}</span></div>`;
      }).join('');
      const body = LCD.setBody(`
        <div class="cg-list">${rows}</div>
        <div class="cg-cell-bar">Σ Display: ${st.setup.sigmaDisplay} (F2 to toggle)</div>
      `);
      body.querySelectorAll('.cg-row').forEach(el => {
        el.addEventListener('click', () => { commitSet(); setCursor = parseInt(el.dataset.sidx, 10); render(); });
      });
      LCD.renderSoftkeys(['TABL', st.setup.sigmaDisplay === 'On' ? 'Σ:ON' : 'Σ:OFF', 'a0:0', 'a0:1', null, 'EXIT']);
      return;
    }

    if (view === 'PLOT') { renderSeqPlot(); return; }
    if (view === 'WEB') { renderWebPlot(); return; }

    // TABL view
    LCD.renderStatusBar({ centerTitle: 'Recursion Table' });
    const cols = [{ label: 'n', key: 'n' }];
    const keys = [['a', 'an', 'sa', 'Σan', rec.formulas[0].color], ['b', 'bn', 'sb', 'Σbn', rec.formulas[1].color], ['c', 'cn', 'sc', 'Σcn', rec.formulas[2].color]];
    keys.forEach(([k, lbl, sk, slbl, col]) => {
      if (seqTable.length && seqTable[0][k] !== undefined) {
        cols.push({ label: lbl, key: k, color: col });
        if (st.setup.sigmaDisplay === 'On') cols.push({ label: slbl, key: sk, color: col });
      }
    });
    tblCol = Math.min(tblCol, cols.length - 1);

    const maxCols = Math.min(4, cols.length);
    const colStart = Math.max(0, Math.min(tblCol - maxCols + 1, cols.length - maxCols));
    const maxRows = 5;
    if (tblRow < tblScroll) tblScroll = tblRow;
    if (tblRow >= tblScroll + maxRows) tblScroll = tblRow - maxRows + 1;

    let hdr = '';
    for (let c = colStart; c < colStart + maxCols; c++) {
      const style = cols[c].color ? ` style="color:${cols[c].color}"` : '';
      hdr += `<th${style}>${cols[c].label}</th>`;
    }
    let trs = '';
    let selInfo = '';
    for (let r = tblScroll; r < Math.min(seqTable.length, tblScroll + maxRows); r++) {
      trs += '<tr>';
      for (let c = colStart; c < colStart + maxCols; c++) {
        const val = seqTable[r][cols[c].key];
        const sel = (r === tblRow && c === tblCol) ? ' cg-cell-sel' : '';
        const disp = Number.isFinite(val) ? M.formatReal(val, st.setup) : '---';
        if (r === tblRow && c === tblCol) selInfo = `${cols[c].label}(n=${seqTable[r].n}) = ${Number.isFinite(val) ? val : '---'}`;
        trs += `<td class="cg-cell${sel}" data-r="${r}" data-c="${c}">${LCD.escapeHTML(disp)}</td>`;
      }
      trs += '</tr>';
    }
    const body = LCD.setBody(`
      <div class="cg-sheet-wrap">
        <table class="cg-sheet"><thead><tr>${hdr}</tr></thead><tbody>${trs}</tbody></table>
        <div class="cg-cell-bar">${LCD.escapeHTML(selInfo)}</div>
      </div>
    `);
    body.querySelectorAll('td.cg-cell').forEach(td => {
      td.addEventListener('click', () => { tblRow = parseInt(td.dataset.r, 10); tblCol = parseInt(td.dataset.c, 10); render(); });
    });
    LCD.renderSoftkeys(['FORM', st.setup.sigmaDisplay === 'On' ? 'Σ:ON' : 'Σ:OFF', 'G-CON', 'G-PLT', 'WEB', 'SET']);
  }

  function renderSeqPlot() {
    const LCD = CG50.LCD;
    const rec = CG50.State.get().recursion;
    LCD.renderStatusBar({ centerTitle: plotConnected ? 'Recursion G-CON' : 'Recursion G-PLT' });
    const wrap = LCD.setBody(`<div class="graph-wrap"><div class="graph-canvas-host"></div><div class="graph-hud">Press [EXIT] to return to Table</div></div>`);
    const { canvas, ctx, width: W, height: H } = LCD.createCanvas(384, 152);
    wrap.querySelector('.graph-canvas-host').appendChild(canvas);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);

    const ns = seqTable.map(r => r.n);
    const series = [
      { key: 'a', color: rec.formulas[0].color },
      { key: 'b', color: rec.formulas[1].color },
      { key: 'c', color: rec.formulas[2].color }
    ].filter(s => seqTable.length && seqTable[0][s.key] !== undefined);

    let minX = Math.min(...ns), maxX = Math.max(...ns);
    let minY = Infinity, maxY = -Infinity;
    series.forEach(s => seqTable.forEach(r => { if (Number.isFinite(r[s.key])) { minY = Math.min(minY, r[s.key]); maxY = Math.max(maxY, r[s.key]); } }));
    if (!Number.isFinite(minY)) { minY = -5; maxY = 5; }
    if (minX === maxX) { minX -= 1; maxX += 1; }
    if (minY === maxY) { minY -= 1; maxY += 1; }
    const px = x => 16 + ((x - minX) / (maxX - minX)) * (W - 32);
    const py = y => H - 14 - ((y - minY) / (maxY - minY)) * (H - 28);

    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
    if (minY <= 0 && maxY >= 0) { ctx.beginPath(); ctx.moveTo(0, py(0)); ctx.lineTo(W, py(0)); ctx.stroke(); }

    series.forEach(s => {
      const pts = seqTable.filter(r => Number.isFinite(r[s.key]));
      if (plotConnected && pts.length > 1) {
        ctx.strokeStyle = s.color; ctx.lineWidth = 1.6;
        ctx.beginPath();
        pts.forEach((r, i) => i === 0 ? ctx.moveTo(px(r.n), py(r[s.key])) : ctx.lineTo(px(r.n), py(r[s.key])));
        ctx.stroke();
      }
      ctx.fillStyle = s.color;
      pts.forEach(r => ctx.fillRect(px(r.n) - 2.5, py(r[s.key]) - 2.5, 5, 5));
    });
    LCD.renderSoftkeys(['TABL', null, 'G-CON', 'G-PLT', 'WEB', null]);
  }

  function renderWebPlot() {
    const LCD = CG50.LCD;
    const st = CG50.State.get();
    const rec = st.recursion;
    const M = CG50.MathCore;
    LCD.renderStatusBar({ centerTitle: 'WEB Graph (Cobweb)' });

    const vals = seqTable.map(r => r.a).filter(Number.isFinite);
    if (rec.type !== 'an+1' || vals.length < 2) {
      LCD.setBody(`<div class="cg-menu-splash"><div class="cg-splash-title">WEB requires an+1</div><div class="cg-splash-sub">Define a 1st-order recurrence an+1 = f(an)</div></div>`);
      LCD.renderSoftkeys(['TABL', null, null, null, null, 'EXIT']);
      return;
    }

    const stepIdx = Math.min(webStep, vals.length - 2);
    const hudText = `n=${seqTable[stepIdx].n}  an=${M.formatReal(vals[stepIdx], st.setup)}  an+1=${M.formatReal(vals[stepIdx + 1], st.setup)}  [EXE:Next]`;
    const wrap = LCD.setBody(`<div class="graph-wrap"><div class="graph-canvas-host"></div><div class="graph-hud">${LCD.escapeHTML(hudText)}</div></div>`);
    const { canvas, ctx, width: W, height: H } = LCD.createCanvas(384, 152);
    wrap.querySelector('.graph-canvas-host').appendChild(canvas);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);

    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (lo === hi) { lo -= 2; hi += 2; }
    const pad = (hi - lo) * 0.2;
    lo -= pad; hi += pad;
    const px = x => ((x - lo) / (hi - lo)) * W;
    const py = y => H - ((y - lo) / (hi - lo)) * H;

    // Axes
    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
    if (lo <= 0 && hi >= 0) {
      ctx.beginPath(); ctx.moveTo(0, py(0)); ctx.lineTo(W, py(0));
      ctx.moveTo(px(0), 0); ctx.lineTo(px(0), H); ctx.stroke();
    }
    // Line y = x
    ctx.strokeStyle = '#64748b'; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(W, 0); ctx.stroke();
    ctx.setLineDash([]);

    // Curve y = f(x)
    try {
      const ast = M.parseExpression(rec.formulas[0].expr);
      const baseEnv = CG50.State.getEvalEnv();
      ctx.strokeStyle = '#0055cc'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      let pen = false;
      for (let i = 0; i <= 200; i++) {
        const x = lo + (i / 200) * (hi - lo);
        const y = M.toReal(M.evalAST(ast, Object.assign({}, baseEnv, { locals: { an: x, n: 1 } })));
        if (!Number.isFinite(y)) { pen = false; continue; }
        if (!pen) { ctx.moveTo(px(x), py(y)); pen = true; } else ctx.lineTo(px(x), py(y));
      }
      ctx.stroke();
    } catch {}

    // Cobweb segments up to webStep
    ctx.strokeStyle = '#d92323'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(px(vals[0]), py(0));
    for (let i = 0; i <= stepIdx; i++) {
      ctx.lineTo(px(vals[i]), py(vals[i + 1]));
      ctx.lineTo(px(vals[i + 1]), py(vals[i + 1]));
    }
    ctx.stroke();

    LCD.renderSoftkeys(['TABL', 'STEP', 'ALL', 'RESET', null, 'EXIT']);
  }

  function handleKey(key) {
    const st = CG50.State.get();
    const rec = st.recursion;

    if (view === 'WEB') {
      if (key === 'EXIT' || key === 'F1' || key === 'F6') { view = 'TABL'; render(); return true; }
      if (key === 'EXE' || key === 'F2' || key === 'RIGHT') { webStep = Math.min(seqTable.length - 2, webStep + 1); render(); return true; }
      if (key === 'LEFT') { webStep = Math.max(0, webStep - 1); render(); return true; }
      if (key === 'F3') { webStep = Math.max(0, seqTable.length - 2); render(); return true; }
      if (key === 'F4') { webStep = 0; render(); return true; }
      return true;
    }

    if (view === 'PLOT') {
      if (key === 'EXIT' || key === 'F1') { view = 'TABL'; render(); return true; }
      if (key === 'F3') { plotConnected = true; render(); return true; }
      if (key === 'F4') { plotConnected = false; render(); return true; }
      if (key === 'F5') { webStep = 0; view = 'WEB'; render(); return true; }
      return true;
    }

    if (view === 'SET') {
      const fields = getSetFields();
      if (key === 'EXIT' || key === 'F6') { commitSet(); view = 'FORM'; render(); return true; }
      if (key === 'F1') { commitSet(); computeSequences(); view = 'TABL'; render(); return true; }
      if (key === 'F2') { st.setup.sigmaDisplay = st.setup.sigmaDisplay === 'On' ? 'Off' : 'On'; CG50.State.save(); render(); return true; }
      if (key === 'F3') { rec.start = 0; CG50.State.save(); render(); return true; }
      if (key === 'F4') { rec.start = 1; CG50.State.save(); render(); return true; }
      if (key === 'UP') { commitSet(); setCursor = (setCursor - 1 + fields.length) % fields.length; render(); return true; }
      if (key === 'DOWN') { commitSet(); setCursor = (setCursor + 1) % fields.length; render(); return true; }
      if (key === 'DEL') { if (setEditing) { setBuf = setBuf.slice(0, -1); render(); } return true; }
      if (key === 'EXE') { commitSet(); setCursor = (setCursor + 1) % fields.length; render(); return true; }
      if (key === 'NEG') { insertText('-'); return true; }
      if (typeof key === 'string' && key.length === 1) { insertText(key); return true; }
      return true;
    }

    if (view === 'TABL') {
      if (key === 'EXIT' || key === 'F1') { view = 'FORM'; render(); return true; }
      if (key === 'F2') { st.setup.sigmaDisplay = st.setup.sigmaDisplay === 'On' ? 'Off' : 'On'; CG50.State.save(); render(); return true; }
      if (key === 'F3') { plotConnected = true; view = 'PLOT'; render(); return true; }
      if (key === 'F4') { plotConnected = false; view = 'PLOT'; render(); return true; }
      if (key === 'F5') { webStep = 0; view = 'WEB'; render(); return true; }
      if (key === 'F6') { view = 'SET'; render(); return true; }
      if (key === 'UP') { tblRow = Math.max(0, tblRow - 1); render(); return true; }
      if (key === 'DOWN') { tblRow = Math.min(seqTable.length - 1, tblRow + 1); render(); return true; }
      if (key === 'LEFT') { tblCol = Math.max(0, tblCol - 1); render(); return true; }
      if (key === 'RIGHT') { tblCol++; render(); return true; }
      return true;
    }

    // FORM view
    if (/^F[1-6]$/.test(key)) {
      if (formMenu === 'TYPE') {
        const types = ['an', 'an+1', 'an+2'];
        const t = types[parseInt(key[1], 10) - 1];
        if (t) { rec.type = t; formMenu = null; CG50.State.save(); render(); }
        return true;
      }
      if (formMenu === 'VARS') {
        const vars = ['n', 'an', 'an+1', 'bn', 'bn+1', 'cn'];
        const v = vars[parseInt(key[1], 10) - 1];
        if (v) insertText(v);
        return true;
      }
      if (key === 'F1') { commitForm(); rec.formulas[formCursor].selected = !rec.formulas[formCursor].selected; CG50.State.save(); render(); return true; }
      if (key === 'F2') { formEditing = false; formBuf = ''; rec.formulas[formCursor].expr = ''; CG50.State.save(); render(); return true; }
      if (key === 'F3') { commitForm(); formMenu = 'TYPE'; render(); return true; }
      if (key === 'F4') { formMenu = 'VARS'; render(); return true; }
      if (key === 'F5') { commitForm(); view = 'SET'; render(); return true; }
      if (key === 'F6') { commitForm(); computeSequences(); view = 'TABL'; render(); return true; }
    }

    if (key === 'EXIT') {
      if (formMenu) { formMenu = null; render(); return true; }
      if (formEditing) { formEditing = false; formBuf = ''; render(); return true; }
      return false;
    }
    if (key === 'UP') { commitForm(); formCursor = (formCursor + 2) % 3; render(); return true; }
    if (key === 'DOWN') { commitForm(); formCursor = (formCursor + 1) % 3; render(); return true; }
    if (key === 'DEL') { if (formEditing) { formBuf = formBuf.slice(0, -1); render(); } else { rec.formulas[formCursor].expr = ''; CG50.State.save(); render(); } return true; }
    if (key === 'AC') { formEditing = false; formBuf = ''; render(); return true; }
    if (key === 'EXE') {
      if (formEditing) { commitForm(); formCursor = (formCursor + 1) % 3; render(); }
      else { computeSequences(); view = 'TABL'; render(); }
      return true;
    }
    if (key === 'NEG') { insertText('-'); return true; }
    if (key === 'XTHETA') { insertText('n'); return true; }
    if (key === 'FRAC') { insertText('/'); return true; }
    const direct = { 'sin': 'sin(', 'cos': 'cos(', 'tan': 'tan(', 'ln': 'ln(', 'log': 'log(', '√': '√(', 'x²': '²', '^': '^', 'π': 'π' };
    if (direct[key]) { insertText(direct[key]); return true; }
    if (typeof key === 'string' && key.length === 1) { insertText(key); return true; }
    return false;
  }

  CG50.Apps.RECUR = {
    onEnter,
    render,
    handleKey,
    insertText
  };
})(window);
