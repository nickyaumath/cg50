/* ============================================================================
 * CASIO fx-CG50 Emulator - App 7: Table (table.js)
 * Shares Y1-Y20 functions with Graph. Supports SET (Start/End/Step), TABL with
 * editable X values, optional Y' derivative column, ROW (Del/Ins/Add), G-CON
 * (connected graph), and G-PLT (scatter point plot).
 * ============================================================================ */
(function (global) {
  'use strict';

  const CG50 = (global.CG50 = global.CG50 || {});
  CG50.Apps = CG50.Apps || {};

  // Views: 'FUNC' | 'SET' | 'TABL' | 'PLOT'
  let view = 'FUNC';
  let funcCursor = 0, funcScroll = 0;
  let funcEditing = false, funcBuf = '';

  let setCursor = 0, setBuf = '', setEditing = false;

  let xValues = [];
  let tblRow = 0, tblCol = 0, tblScroll = 0;
  let tblBuf = '', tblEditing = false;
  let rowMenu = false;
  let plotConnected = true;

  function onEnter() {
    view = 'FUNC';
    funcEditing = false;
    rowMenu = false;
  }

  function buildXValues() {
    const ts = CG50.State.get().tableSet;
    const step = Math.abs(ts.step) || 1;
    const dir = ts.end >= ts.start ? 1 : -1;
    xValues = [];
    for (let x = ts.start, count = 0; count < 200; x += dir * step, count++) {
      if (dir > 0 && x > ts.end + 1e-10) break;
      if (dir < 0 && x < ts.end - 1e-10) break;
      xValues.push(CG50.MathCore.cleanZero(x));
    }
    if (xValues.length === 0) xValues = [0];
    tblRow = 0; tblCol = 0; tblScroll = 0;
  }

  function getSelectedFuncs() {
    const st = CG50.State.get();
    const out = [];
    st.graphs.forEach((g, idx) => {
      if (g.selected && g.expr && g.expr.trim()) out.push({ idx, g });
    });
    return out;
  }

  function evalFuncAt(g, x) {
    const M = CG50.MathCore;
    try {
      const env = CG50.State.getEvalEnv({ x, X: x, t: x, T: x, 'θ': x });
      return M.toReal(M.evaluate(g.expr, env));
    } catch { return NaN; }
  }

  function insertText(txt) {
    if (view === 'FUNC') {
      if (!funcEditing) { funcEditing = true; funcBuf = CG50.State.get().graphs[funcCursor].expr || ''; }
      funcBuf += txt; render();
    } else if (view === 'SET') {
      setEditing = true; setBuf += txt; render();
    } else if (view === 'TABL' && tblCol === 0) {
      tblEditing = true; tblBuf += txt; render();
    }
  }

  function commitFunc() {
    if (!funcEditing) return;
    const g = CG50.State.get().graphs[funcCursor];
    g.expr = funcBuf.trim();
    if (g.expr) g.selected = true;
    funcEditing = false; funcBuf = '';
    CG50.State.save();
  }

  function commitSet() {
    if (!setEditing) return;
    const keys = ['start', 'end', 'step'];
    if (setBuf.trim() !== '') {
      try {
        CG50.State.get().tableSet[keys[setCursor]] = CG50.MathCore.toReal(CG50.MathCore.evaluate(setBuf, CG50.State.getEvalEnv()));
        CG50.State.save();
      } catch {}
    }
    setEditing = false; setBuf = '';
  }

  function commitTblX() {
    if (!tblEditing) return;
    if (tblBuf.trim() !== '') {
      try {
        xValues[tblRow] = CG50.MathCore.toReal(CG50.MathCore.evaluate(tblBuf, CG50.State.getEvalEnv()));
      } catch {}
    }
    tblEditing = false; tblBuf = '';
  }

  function render() {
    const LCD = CG50.LCD;
    const st = CG50.State.get();
    const M = CG50.MathCore;

    if (view === 'FUNC') {
      LCD.renderStatusBar({ centerTitle: 'Table Func' });
      const vis = 7;
      if (funcCursor < funcScroll) funcScroll = funcCursor;
      if (funcCursor >= funcScroll + vis) funcScroll = funcCursor - vis + 1;
      let rows = '';
      for (let i = funcScroll; i < Math.min(20, funcScroll + vis); i++) {
        const g = st.graphs[i];
        const sel = i === funcCursor ? ' is-selected' : '';
        const eqBadge = g.selected && g.expr ? `<span class="gf-sel-eq">=</span>` : `<span>=</span>`;
        const exprDisp = (i === funcCursor && funcEditing) ? `${LCD.escapeHTML(funcBuf)}<span class="rm-cursor"></span>` : LCD.escapeHTML(g.expr || '');
        rows += `<div class="cg-row gf-row${sel}" data-fidx="${i}"><span class="gf-tag"><i class="gf-swatch" style="background:${g.color}"></i>Y${i + 1}${eqBadge}</span><span class="gf-expr">${exprDisp}</span></div>`;
      }
      const body = LCD.setBody(`<div class="cg-list">${rows}</div>`);
      body.querySelectorAll('.gf-row').forEach(el => {
        el.addEventListener('click', () => { commitFunc(); funcCursor = parseInt(el.dataset.fidx, 10); render(); });
      });
      LCD.renderSoftkeys(['SEL', 'DEL', null, null, 'SET', 'TABL']);
      return;
    }

    if (view === 'SET') {
      LCD.renderStatusBar({ centerTitle: 'Table Setting' });
      const ts = st.tableSet;
      const fields = [['Start', ts.start], ['End', ts.end], ['Step', ts.step]];
      const rows = fields.map(([lbl, val], i) => {
        const sel = i === setCursor ? ' is-selected' : '';
        const disp = (i === setCursor && setEditing) ? setBuf + '▏' : M.formatReal(val, st.setup);
        return `<div class="cg-row${sel}" data-sidx="${i}"><span>${lbl}</span><span>:${LCD.escapeHTML(disp)}</span></div>`;
      }).join('');
      const body = LCD.setBody(`<div class="cg-form"><div class="cg-form-title">Table Range</div>${rows}</div>`);
      body.querySelectorAll('.cg-row').forEach(el => {
        el.addEventListener('click', () => { commitSet(); setCursor = parseInt(el.dataset.sidx, 10); render(); });
      });
      LCD.renderSoftkeys(['TABL', null, null, null, null, 'EXIT']);
      return;
    }

    if (view === 'PLOT') {
      renderTablePlot();
      return;
    }

    // TABL view
    LCD.renderStatusBar({ centerTitle: 'Table' });
    const funcs = getSelectedFuncs();
    const cols = [{ label: 'X', kind: 'X' }];
    funcs.forEach(f => {
      cols.push({ label: `Y${f.idx + 1}`, kind: 'Y', g: f.g, color: f.g.color });
      if (st.setup.derivative === 'On') {
        cols.push({ label: `Y'${f.idx + 1}`, kind: 'DY', g: f.g, color: f.g.color });
      }
    });
    tblCol = Math.min(tblCol, cols.length - 1);

    const maxColsVis = Math.min(4, cols.length);
    const colStart = Math.max(0, Math.min(tblCol - maxColsVis + 1, cols.length - maxColsVis));
    const maxRowsVis = 5;
    if (tblRow < tblScroll) tblScroll = tblRow;
    if (tblRow >= tblScroll + maxRowsVis) tblScroll = tblRow - maxRowsVis + 1;

    let hdr = '';
    for (let c = colStart; c < colStart + maxColsVis; c++) {
      const style = cols[c].color ? ` style="color:${cols[c].color}"` : '';
      hdr += `<th${style}>${cols[c].label}</th>`;
    }

    let trs = '';
    let selectedFullVal = '';
    for (let r = tblScroll; r < Math.min(xValues.length, tblScroll + maxRowsVis); r++) {
      trs += '<tr>';
      for (let c = colStart; c < colStart + maxColsVis; c++) {
        const col = cols[c];
        const x = xValues[r];
        let val = x;
        if (col.kind === 'Y') val = evalFuncAt(col.g, x);
        else if (col.kind === 'DY') val = M.numericalDerivative(t => evalFuncAt(col.g, t), x);
        const sel = (r === tblRow && c === tblCol) ? ' cg-cell-sel' : '';
        let disp;
        if (r === tblRow && c === tblCol && tblEditing) disp = tblBuf + '▏';
        else disp = Number.isFinite(val) ? M.formatReal(val, st.setup) : 'ERROR';
        if (r === tblRow && c === tblCol) {
          selectedFullVal = `${col.label}(${x}) = ${Number.isFinite(val) ? val : 'ERROR'}`;
        }
        trs += `<td class="cg-cell${sel}" data-r="${r}" data-c="${c}">${LCD.escapeHTML(disp)}</td>`;
      }
      trs += '</tr>';
    }

    const body = LCD.setBody(`
      <div class="cg-sheet-wrap">
        <table class="cg-sheet"><thead><tr>${hdr}</tr></thead><tbody>${trs}</tbody></table>
        <div class="cg-cell-bar">${LCD.escapeHTML(tblEditing ? 'X = ' + tblBuf : selectedFullVal)}</div>
      </div>
    `);
    body.querySelectorAll('td.cg-cell').forEach(td => {
      td.addEventListener('click', () => {
        commitTblX();
        tblRow = parseInt(td.dataset.r, 10);
        tblCol = parseInt(td.dataset.c, 10);
        render();
      });
    });

    if (rowMenu) {
      LCD.renderSoftkeys(['DEL', 'INS', 'ADD', null, null, 'BACK']);
    } else {
      LCD.renderSoftkeys(['FORM', 'DEL', { label: 'ROW', submenu: true }, 'SET', 'G-CON', 'G-PLT']);
    }
  }

  function renderTablePlot() {
    const LCD = CG50.LCD;
    const funcs = getSelectedFuncs();
    LCD.renderStatusBar({ centerTitle: plotConnected ? 'Table G-CON' : 'Table G-PLT' });
    const wrap = LCD.setBody(`<div class="graph-wrap"><div class="graph-canvas-host"></div><div class="graph-hud">Press [EXIT] to return to Table</div></div>`);
    const { canvas, ctx, width: W, height: H } = LCD.createCanvas(384, 152);
    wrap.querySelector('.graph-canvas-host').appendChild(canvas);

    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    const ptsByCurve = funcs.map(f => ({
      color: f.g.color,
      pts: xValues.map(x => ({ x, y: evalFuncAt(f.g, x) })).filter(p => Number.isFinite(p.y))
    }));
    let minX = Math.min(...xValues), maxX = Math.max(...xValues);
    let minY = Infinity, maxY = -Infinity;
    ptsByCurve.forEach(c => c.pts.forEach(p => { if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y; }));
    if (!Number.isFinite(minY)) { minY = -5; maxY = 5; }
    if (minX === maxX) { minX -= 1; maxX += 1; }
    if (minY === maxY) { minY -= 1; maxY += 1; }
    const padX = (maxX - minX) * 0.1, padY = (maxY - minY) * 0.12;
    minX -= padX; maxX += padX; minY -= padY; maxY += padY;

    const px = x => ((x - minX) / (maxX - minX)) * W;
    const py = y => H - ((y - minY) / (maxY - minY)) * H;

    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1;
    if (minY <= 0 && maxY >= 0) { ctx.beginPath(); ctx.moveTo(0, py(0)); ctx.lineTo(W, py(0)); ctx.stroke(); }
    if (minX <= 0 && maxX >= 0) { ctx.beginPath(); ctx.moveTo(px(0), 0); ctx.lineTo(px(0), H); ctx.stroke(); }

    ptsByCurve.forEach(c => {
      if (plotConnected && c.pts.length > 1) {
        ctx.strokeStyle = c.color; ctx.lineWidth = 1.6;
        ctx.beginPath();
        c.pts.forEach((p, i) => i === 0 ? ctx.moveTo(px(p.x), py(p.y)) : ctx.lineTo(px(p.x), py(p.y)));
        ctx.stroke();
      }
      ctx.fillStyle = c.color;
      c.pts.forEach(p => { ctx.fillRect(px(p.x) - 2.5, py(p.y) - 2.5, 5, 5); });
    });

    LCD.renderSoftkeys(['TABL', null, null, null, 'G-CON', 'G-PLT']);
  }

  function handleKey(key) {
    const st = CG50.State.get();

    if (view === 'PLOT') {
      if (key === 'EXIT' || key === 'F1') { view = 'TABL'; render(); return true; }
      if (key === 'F5') { plotConnected = true; render(); return true; }
      if (key === 'F6') { plotConnected = false; render(); return true; }
      return true;
    }

    if (view === 'SET') {
      if (key === 'EXIT' || key === 'F6') { commitSet(); view = 'FUNC'; render(); return true; }
      if (key === 'F1') { commitSet(); buildXValues(); view = 'TABL'; render(); return true; }
      if (key === 'UP') { commitSet(); setCursor = (setCursor + 2) % 3; render(); return true; }
      if (key === 'DOWN') { commitSet(); setCursor = (setCursor + 1) % 3; render(); return true; }
      if (key === 'DEL') { if (setEditing) { setBuf = setBuf.slice(0, -1); render(); } return true; }
      if (key === 'EXE') { commitSet(); setCursor = (setCursor + 1) % 3; render(); return true; }
      if (key === 'NEG') { insertText('-'); return true; }
      if (typeof key === 'string' && key.length === 1) { insertText(key); return true; }
      return true;
    }

    if (view === 'TABL') {
      if (rowMenu) {
        if (key === 'EXIT' || key === 'F6') { rowMenu = false; render(); return true; }
        if (key === 'F1' && xValues.length > 1) { xValues.splice(tblRow, 1); tblRow = Math.min(tblRow, xValues.length - 1); rowMenu = false; render(); return true; }
        if (key === 'F2') { xValues.splice(tblRow, 0, xValues[tblRow]); rowMenu = false; render(); return true; }
        if (key === 'F3') { xValues.push(xValues[xValues.length - 1] + (st.tableSet.step || 1)); tblRow = xValues.length - 1; rowMenu = false; render(); return true; }
        return true;
      }
      if (key === 'EXIT' || key === 'F1') { commitTblX(); view = 'FUNC'; render(); return true; }
      if (key === 'F2' && xValues.length > 1) { xValues.splice(tblRow, 1); tblRow = Math.min(tblRow, xValues.length - 1); render(); return true; }
      if (key === 'F3') { commitTblX(); rowMenu = true; render(); return true; }
      if (key === 'F4') { commitTblX(); view = 'SET'; render(); return true; }
      if (key === 'F5') { commitTblX(); plotConnected = true; view = 'PLOT'; render(); return true; }
      if (key === 'F6') { commitTblX(); plotConnected = false; view = 'PLOT'; render(); return true; }
      if (key === 'UP') { commitTblX(); tblRow = Math.max(0, tblRow - 1); render(); return true; }
      if (key === 'DOWN') { commitTblX(); tblRow = Math.min(xValues.length - 1, tblRow + 1); render(); return true; }
      if (key === 'LEFT') { commitTblX(); tblCol = Math.max(0, tblCol - 1); render(); return true; }
      if (key === 'RIGHT') { commitTblX(); tblCol++; render(); return true; }
      if (key === 'DEL') { if (tblEditing) { tblBuf = tblBuf.slice(0, -1); render(); } return true; }
      if (key === 'EXE') {
        if (tblEditing) { commitTblX(); tblRow = Math.min(xValues.length - 1, tblRow + 1); render(); }
        return true;
      }
      if (tblCol === 0) {
        if (key === 'NEG') { insertText('-'); return true; }
        if (typeof key === 'string' && key.length === 1) { insertText(key); return true; }
      }
      return true;
    }

    // FUNC view
    const curG = st.graphs[funcCursor];
    if (key === 'F1') { commitFunc(); curG.selected = !curG.selected; CG50.State.save(); render(); return true; }
    if (key === 'F2') { funcEditing = false; funcBuf = ''; curG.expr = ''; CG50.State.save(); render(); return true; }
    if (key === 'F5') { commitFunc(); view = 'SET'; render(); return true; }
    if (key === 'F6') { commitFunc(); buildXValues(); view = 'TABL'; render(); return true; }
    if (key === 'EXIT') { if (funcEditing) { funcEditing = false; funcBuf = ''; render(); return true; } return false; }
    if (key === 'UP') { commitFunc(); funcCursor = (funcCursor - 1 + 20) % 20; render(); return true; }
    if (key === 'DOWN') { commitFunc(); funcCursor = (funcCursor + 1) % 20; render(); return true; }
    if (key === 'DEL') { if (funcEditing) { funcBuf = funcBuf.slice(0, -1); render(); } else { curG.expr = ''; CG50.State.save(); render(); } return true; }
    if (key === 'AC') { funcEditing = false; funcBuf = ''; render(); return true; }
    if (key === 'EXE') {
      if (funcEditing) { commitFunc(); funcCursor = (funcCursor + 1) % 20; render(); }
      else { buildXValues(); view = 'TABL'; render(); }
      return true;
    }
    if (key === 'NEG') { insertText('-'); return true; }
    if (key === 'XTHETA') { insertText('X'); return true; }
    if (key === 'FRAC') { insertText('/'); return true; }
    const direct = { 'sin': 'sin(', 'cos': 'cos(', 'tan': 'tan(', 'ln': 'ln(', 'log': 'log(', '√': '√(', 'x²': '²', '^': '^', 'π': 'π' };
    if (direct[key]) { insertText(direct[key]); return true; }
    if (typeof key === 'string' && key.length === 1) { insertText(key); return true; }
    return false;
  }

  CG50.Apps.TABLE = {
    onEnter,
    render,
    handleKey,
    insertText
  };
})(window);
