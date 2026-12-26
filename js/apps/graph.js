/* ============================================================================
 * CASIO fx-CG50 Emulator - App 5: Graph (graph.js)
 * Supports Y=, r= (polar), Param (Xt,Yt), X=, Inequalities (Y>, Y<, Y≥, Y≤),
 * V-Window (INIT/TRIG/STD/STO/RCL), Zoom, Trace (+ dy/dx), Sketch (Tang, Norm,
 * Inv, Vert, Hztl, Cls), and G-Solv (ROOT, MAX, MIN, Y-ICPT, ISCT, Y-CAL,
 * X-CAL, ∫dx with shaded area!).
 * ============================================================================ */
(function (global) {
  'use strict';

  const CG50 = (global.CG50 = global.CG50 || {});
  CG50.Apps = CG50.Apps || {};

  // Views: 'LIST' | 'GRAPH' | 'VWIN' | 'PROMPT'
  let view = 'LIST';
  let listCursor = 0; // 0..19
  let listScroll = 0;
  let editing = false;
  let editor = null; // CG50.MathEditor instance for live 2D Math I/O
  let editParamPart = 0; // 0 = X(t), 1 = Y(t) for Param type
  let listMenu = null; // null | 'TYPE_1' | 'TYPE_2' | 'TOOL'

  // Graph canvas interaction state
  let graphMenu = null; // null | 'ZOOM' | 'SKETCH' | 'GSOLV_1' | 'GSOLV_2'
  let traceActive = false;
  let traceCurveIdx = 0; // index into active curves list
  let traceX = 0;
  let traceNumBuf = '';

  // G-Solv results
  let gsolvState = null; // { mode, label, points: [{x,y,extra}], idx, curveIdx, shade?: {a,b,integral,area} }
  // Sketch overlays
  let sketches = []; // { type: 'tang'|'norm'|'inv'|'vert'|'hztl', ... }
  let promptState = null; // { title, fields: [{label, val}], cursor, buf, editing, onDone }

  // V-Window state
  let vwinCursor = 0;
  let vwinScroll = 0;
  let vwinBuf = '';
  let vwinEditing = false;

  const VWIN_FIELDS = [
    { key: 'xmin', label: 'Xmin' },
    { key: 'xmax', label: 'max' },
    { key: 'xscl', label: 'scale' },
    { key: 'ymin', label: 'Ymin' },
    { key: 'ymax', label: 'max' },
    { key: 'yscl', label: 'scale' },
    { key: 'tmin', label: 'T,θmin' },
    { key: 'tmax', label: 'max' },
    { key: 'tpitch', label: 'ptch' }
  ];

  function onEnter() {
    view = 'LIST';
    listMenu = null;
    graphMenu = null;
    editing = false;
  }

  function getSelectedCurves() {
    const st = CG50.State.get();
    const out = [];
    st.graphs.forEach((g, idx) => {
      if (g.selected && g.expr && g.expr.trim()) out.push({ idx, g });
    });
    return out;
  }

  function makeEvaluator(g) {
    const M = CG50.MathCore;
    const baseEnv = CG50.State.getEvalEnv();
    try {
      const ast = M.parseExpression(g.expr);
      const astY = g.type === 'Param' && g.exprY ? M.parseExpression(g.exprY) : null;
      return {
        evalX(x) {
          try {
            const v = M.evalAST(ast, Object.assign({}, baseEnv, { locals: { x, X: x, t: x, T: x, 'θ': x } }));
            const r = M.toReal(v);
            return Number.isFinite(r) ? r : NaN;
          } catch { return NaN; }
        },
        evalParam(t) {
          if (!astY) return { x: NaN, y: NaN };
          try {
            const loc = { t, T: t, x: t, X: t, 'θ': t };
            const vx = M.toReal(M.evalAST(ast, Object.assign({}, baseEnv, { locals: loc })));
            const vy = M.toReal(M.evalAST(astY, Object.assign({}, baseEnv, { locals: loc })));
            return { x: vx, y: vy };
          } catch { return { x: NaN, y: NaN }; }
        }
      };
    } catch { return null; }
  }

  function ensureEditor() {
    if (!editing || !editor) {
      editing = true;
      const g = CG50.State.get().graphs[listCursor];
      const existing = (g.type === 'Param' && editParamPart === 1) ? (g.exprY || '') : (g.expr || '');
      editor = new CG50.MathEditor(existing);
    }
    return editor;
  }

  function insertText(txt) {
    if (view === 'VWIN') { vwinEditing = true; vwinBuf += txt; render(); return; }
    if (view === 'PROMPT' && promptState) { promptState.editing = true; promptState.buf += txt; render(); return; }
    if (view === 'LIST') {
      ensureEditor().insertText(txt);
      render();
    }
  }

  function commitListEdit() {
    if (!editing || !editor) return;
    const g = CG50.State.get().graphs[listCursor];
    const exprStr = editor.toString().trim();
    if (g.type === 'Param' && editParamPart === 1) g.exprY = exprStr;
    else g.expr = exprStr;
    if (g.expr) g.selected = true;
    editing = false;
    editor = null;
    CG50.State.save();
  }

  function render() {
    if (view === 'LIST') renderList();
    else if (view === 'VWIN') renderVWin();
    else if (view === 'PROMPT') renderPrompt();
    else renderGraphCanvas();
  }

  // ---------- LIST View (Y1..Y20 - authentic Image 1 right Graph Func layout!) ----------
  function renderList() {
    const LCD = CG50.LCD;
    const st = CG50.State.get();
    const isMath = st.setup.inputOutput === 'Math';
    LCD.renderStatusBar();

    const vis = 5;
    if (listCursor < listScroll) listScroll = listCursor;
    if (listCursor >= listScroll + vis) listScroll = listCursor - vis + 1;

    const curG = st.graphs[listCursor];
    const lineGlyph = (style) => style === 'dashed' ? '---' : style === 'dotted' ? '···' : style === 'thick' ? '━━' : '──';

    let rowsHTML = '';
    for (let i = listScroll; i < Math.min(20, listScroll + vis); i++) {
      const g = st.graphs[i];
      const isCur = i === listCursor;
      const prefix = g.type === 'r=' ? `r${i + 1}` : g.type === 'Param' ? `Xt${i + 1}` : g.type === 'X=' ? `X${i + 1}` : `Y${i + 1}`;
      const sym = g.type === 'Param' ? '=' : (g.type.slice(1) || '=');
      const hasContent = Boolean((g.expr && g.expr.trim()) || (isCur && editing));
      let sepHTML;
      if (isCur && editing) {
        sepHTML = `<span style="color:${g.color}">${sym}</span>`;
      } else if (hasContent && g.selected) {
        sepHTML = isCur
          ? `<span class="gf-sel-box">${sym}</span>`
          : `<span class="gf-sel-box" style="background:${g.color};color:#fff">${sym}</span>`;
      } else if (hasContent) {
        sepHTML = `<span style="color:${g.color}">${sym}</span>`;
      } else {
        sepHTML = `<span style="color:${g.color}">:</span>`;
      }

      let exprHTML = '';
      if (isCur && editing && editor) {
        exprHTML = editor.renderHTML(true, isMath);
      } else if (g.expr && g.expr.trim()) {
        if (g.type === 'Param') {
          exprHTML = `${LCD.renderExprMathHTML(g.expr, isMath)} <span style="opacity:0.6">|</span> ${LCD.renderExprMathHTML(g.exprY || '', isMath)}`;
        } else {
          exprHTML = LCD.renderExprMathHTML(g.expr, isMath);
        }
      }

      // Real fx-CG50 (Image 1 right) always shows [ ── ] on the right when not editing
      const styleRight = !(isCur && editing)
        ? `<span class="gf-style-preview" style="color:${g.color}">[ ${lineGlyph(g.style)} ]</span>`
        : '';

      const rowCls = isCur ? (editing ? ' gf-item-editing' : ' gf-item-active') : '';
      const exprColor = (!isCur && hasContent) ? ` style="color:${g.color}"` : '';

      rowsHTML += `
        <div class="gf-item${rowCls}" data-gidx="${i}">
          <div class="gf-item-left">
            <span class="gf-ytag" style="color:${g.color}">${prefix}${sepHTML}</span>
            <span class="gf-expr-live"${exprColor}>${exprHTML}</span>
          </div>
          ${styleRight}
        </div>
      `;
    }

    const body = LCD.setBody(`
      <div class="gf-header-line"><span>Graph Func</span><span>:${LCD.escapeHTML(curG.type)}</span></div>
      <div class="gf-list-wrap">${rowsHTML}</div>
    `);
    body.querySelectorAll('.gf-item').forEach(el => {
      el.addEventListener('click', () => {
        commitListEdit();
        listCursor = parseInt(el.dataset.gidx, 10);
        renderList();
      });
    });

    if (editing) {
      // Exact fx-CG50 editing softkeys: Y | r | Xt | Yt | X
      LCD.renderSoftkeys([
        { label: 'Y', submenu: true },
        { label: 'r', submenu: true },
        { label: 'Xt', submenu: true },
        { label: 'Yt', submenu: true },
        { label: 'X', submenu: true },
        null
      ]);
    } else if (listMenu === 'DELETE') {
      LCD.renderSoftkeys(['DEL-F', 'DEL-A', null, null, null, null]);
    } else if (listMenu === 'TYPE_1') {
      LCD.renderSoftkeys(['Y=', 'r=', 'Param', 'X=', null, { next: true }]);
    } else if (listMenu === 'TYPE_2') {
      LCD.renderSoftkeys(['Y>', 'Y<', 'Y≥', 'Y≤', null, { next: true }]);
    } else if (listMenu === 'TOOL') {
      LCD.renderSoftkeys(['COLOR', 'STYLE', 'V-WIN', null, null, 'DRAW']);
    } else {
      // Exact Image 1 (right): SELECT | DELETE | TYPE | TOOL | MODIFY | DRAW
      LCD.renderSoftkeys([
        'SELECT',
        { label: 'DELETE', submenu: true },
        { label: 'TYPE', submenu: true },
        { label: 'TOOL', submenu: true },
        'MODIFY',
        'DRAW'
      ]);
    }
  }

  // ---------- V-WINDOW View ----------
  function renderVWin() {
    const LCD = CG50.LCD;
    const st = CG50.State.get();
    LCD.renderStatusBar({ centerTitle: 'View Window' });

    const vis = 7;
    if (vwinCursor < vwinScroll) vwinScroll = vwinCursor;
    if (vwinCursor >= vwinScroll + vis) vwinScroll = vwinCursor - vis + 1;

    const rows = VWIN_FIELDS.slice(vwinScroll, vwinScroll + vis).map((f, idx) => {
      const realIdx = vwinScroll + idx;
      const sel = realIdx === vwinCursor ? ' is-selected' : '';
      const disp = (realIdx === vwinCursor && vwinEditing) ? vwinBuf + '▏' : CG50.MathCore.formatReal(st.vwin[f.key], st.setup);
      return `<div class="cg-row${sel}" data-vidx="${realIdx}"><span>${f.label}</span><span>:${LCD.escapeHTML(disp)}</span></div>`;
    }).join('');

    const body = LCD.setBody(`<div class="cg-list">${rows}</div>`);
    body.querySelectorAll('.cg-row').forEach(el => {
      el.addEventListener('click', () => { commitVWin(); vwinCursor = parseInt(el.dataset.vidx, 10); renderVWin(); });
    });
    LCD.renderSoftkeys(['INIT', 'TRIG', 'STD', 'STO', 'RCL', 'DRAW']);
  }

  function commitVWin() {
    if (!vwinEditing) return;
    if (vwinBuf.trim() !== '') {
      try {
        const val = CG50.MathCore.toReal(CG50.MathCore.evaluate(vwinBuf, CG50.State.getEvalEnv()));
        CG50.State.get().vwin[VWIN_FIELDS[vwinCursor].key] = val;
        CG50.State.save();
      } catch {}
    }
    vwinEditing = false; vwinBuf = '';
  }

  // ---------- Prompt Overlay inside Graph (Y-CAL, X-CAL, ∫dx bounds) ----------
  function renderPrompt() {
    const LCD = CG50.LCD;
    if (!promptState) { view = 'GRAPH'; render(); return; }
    LCD.renderStatusBar({ centerTitle: promptState.title });
    const rows = promptState.fields.map((f, i) => {
      const sel = i === promptState.cursor ? ' is-selected' : '';
      const disp = (i === promptState.cursor && promptState.editing) ? promptState.buf + '▏' : String(f.val);
      return `<div class="cg-row${sel}"><span>${f.label}</span><span>= ${LCD.escapeHTML(disp)}</span></div>`;
    }).join('');
    LCD.setBody(`<div class="cg-form"><div class="cg-form-title">${LCD.escapeHTML(promptState.title)}</div>${rows}</div>`);
    LCD.renderSoftkeys(['OK', null, null, null, null, 'EXIT']);
  }

  // ---------- GRAPH Canvas Renderer (Authentic Image 2 & Image 4!) ----------
  function renderGraphCanvas() {
    const LCD = CG50.LCD;
    const st = CG50.State.get();
    const v = st.vwin;
    const M = CG50.MathCore;

    // Authentic fx-CG50 Graph status bar shows [Math][Rad][Norm1][d/c][Real] (clickable Deg/Rad!)
    LCD.renderStatusBar();

    // Hide softkey bar when no Graph submenu (Zoom/Sketch/G-Solv) is open (matching Image 2 right!)
    const hasSoftkeys = Boolean(graphMenu);
    const curves = getSelectedCurves();
    const showHud = Boolean(
      (gsolvState && gsolvState.points && gsolvState.points.length > 0) ||
      (traceActive && curves.length > 0) ||
      (sketches.length > 0 && sketches[sketches.length - 1].label) ||
      curves.length === 0
    );
    const canvasH = (hasSoftkeys ? 176 : 196) - (showHud ? 20 : 0);

    const wrap = LCD.setBody(`
      <div class="graph-wrap">
        <div class="graph-canvas-host"></div>
        ${showHud ? '<div class="graph-hud" id="graph-hud"></div>' : ''}
      </div>
    `);
    const host = wrap.querySelector('.graph-canvas-host');
    const hud = wrap.querySelector('#graph-hud');
    const { canvas, ctx, width: W, height: H } = LCD.createCanvas(384, canvasH);
    host.appendChild(canvas);

    const toPxX = x => ((x - v.xmin) / (v.xmax - v.xmin)) * W;
    const toPxY = y => H - ((y - v.ymin) / (v.ymax - v.ymin)) * H;

    // White LCD background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // 1. Grid & Adaptive Tick Spacing (Casio fx-CG50 light cyan grid lines like Image 2 & 4!)
    function niceStep(span, targetTicks) {
      const raw = span / Math.max(2, targetTicks);
      const pow10 = Math.pow(10, Math.floor(Math.log10(raw)));
      const norm = raw / pow10;
      const mult = norm < 1.5 ? 1 : norm < 3.5 ? 2 : norm < 7.5 ? 5 : 10;
      return mult * pow10;
    }
    const spanX = Math.max(1e-12, v.xmax - v.xmin);
    const spanY = Math.max(1e-12, v.ymax - v.ymin);
    const rawXscl = Math.abs(v.xscl) || 1;
    const rawYscl = Math.abs(v.yscl) || 1;
    const xscl = (spanX / rawXscl > 30 || spanX / rawXscl < 2) ? niceStep(spanX, 12) : rawXscl;
    const yscl = (spanY / rawYscl > 20 || spanY / rawYscl < 2) ? niceStep(spanY, 8) : rawYscl;

    if (st.setup.grid !== 'Off') {
      const xStart = Math.ceil(v.xmin / xscl) * xscl;
      const yStart = Math.ceil(v.ymin / yscl) * yscl;
      if (st.setup.grid === 'Line') {
        ctx.strokeStyle = '#bfe3ee';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        for (let x = xStart, k = 0; x <= v.xmax && k < 60; x += xscl, k++) {
          const px = toPxX(x); ctx.moveTo(px, 0); ctx.lineTo(px, H);
        }
        for (let y = yStart, k = 0; y <= v.ymax && k < 60; y += yscl, k++) {
          const py = toPxY(y); ctx.moveTo(0, py); ctx.lineTo(W, py);
        }
        ctx.stroke();
      } else if (st.setup.grid === 'Dot') {
        ctx.fillStyle = '#7bb8cc';
        for (let x = xStart, kx = 0; x <= v.xmax && kx < 50; x += xscl, kx++) {
          for (let y = yStart, ky = 0; y <= v.ymax && ky < 50; y += yscl, ky++) {
            ctx.fillRect(toPxX(x) - 0.6, toPxY(y) - 0.6, 1.3, 1.3);
          }
        }
      }
    }

    // 2. Axes + Casio x / y / 0 labels (matching Image 2 & 4!)
    if (st.setup.axes !== 'Off') {
      ctx.strokeStyle = '#2d3748';
      ctx.lineWidth = 1;
      const y0 = toPxY(0), x0 = toPxX(0);
      ctx.beginPath();
      if (y0 >= 0 && y0 <= H) { ctx.moveTo(0, y0); ctx.lineTo(W, y0); }
      if (x0 >= 0 && x0 <= W) { ctx.moveTo(x0, 0); ctx.lineTo(x0, H); }
      ctx.stroke();

      // Axis labels x, y, 0
      if (st.setup.label !== 'Off') {
        ctx.fillStyle = '#1e293b';
        ctx.font = 'bold 10px "Courier Prime", "Courier New", monospace';
        if (y0 >= 8 && y0 <= H - 4) ctx.fillText('x', W - 9, y0 - 3);
        if (x0 >= 4 && x0 <= W - 12) ctx.fillText('y', x0 + 4, 10);
        if (x0 >= 10 && x0 <= W - 6 && y0 >= 8 && y0 <= H - 10) ctx.fillText('0', x0 - 9, y0 + 10);
      }

      // Ticks & scale labels (clean nice multiples)
      if (st.setup.axes === 'Scale') {
        ctx.fillStyle = '#2d3748';
        ctx.font = '500 9px "Roboto Mono", "Consolas", monospace';
        const txY = Math.max(8, Math.min(H - 11, y0));
        const txX = Math.max(4, Math.min(W - 22, x0));
        const xLblStep = niceStep(spanX, 10);
        const yLblStep = niceStep(spanY, 6);
        const xStart = Math.ceil(v.xmin / xscl) * xscl;
        const yStart = Math.ceil(v.ymin / yscl) * yscl;
        for (let x = xStart, k = 0; x <= v.xmax && k < 60; x += xscl, k++) {
          if (Math.abs(x) < xscl * 1e-4) continue;
          const px = toPxX(x);
          ctx.beginPath(); ctx.moveTo(px, txY - 2.5); ctx.lineTo(px, txY + 2.5); ctx.stroke();
        }
        for (let x = Math.ceil(v.xmin / xLblStep) * xLblStep, k = 0; x <= v.xmax && k < 24; x += xLblStep, k++) {
          if (Math.abs(x) < xLblStep * 1e-4) continue;
          const px = toPxX(x);
          if (px > 10 && px < W - 16) ctx.fillText(Number(x.toPrecision(3)), px - 5, txY + 10);
        }
        for (let y = yStart, k = 0; y <= v.ymax && k < 60; y += yscl, k++) {
          if (Math.abs(y) < yscl * 1e-4) continue;
          const py = toPxY(y);
          ctx.beginPath(); ctx.moveTo(txX - 2.5, py); ctx.lineTo(txX + 2.5, py); ctx.stroke();
        }
        for (let y = Math.ceil(v.ymin / yLblStep) * yLblStep, k = 0; y <= v.ymax && k < 18; y += yLblStep, k++) {
          if (Math.abs(y) < yLblStep * 1e-4) continue;
          const py = toPxY(y);
          if (py > 12 && py < H - 6) ctx.fillText(Number(y.toPrecision(3)), txX - 14 > 2 ? txX - 13 : txX + 4, py + 3);
        }
      }
    }

    // 3. Integral shaded area (if active from G-Solv ∫dx)
    if (gsolvState && gsolvState.shade) {
      const sh = gsolvState.shade;
      const ev = makeEvaluator(curves[gsolvState.curveIdx].g);
      if (ev) {
        const a = Math.min(sh.a, sh.b), b = Math.max(sh.a, sh.b);
        const yZero = toPxY(0);
        ctx.fillStyle = 'rgba(0, 155, 229, 0.30)';
        ctx.beginPath();
        ctx.moveTo(toPxX(a), yZero);
        const steps = 160;
        for (let i = 0; i <= steps; i++) {
          const x = a + (i / steps) * (b - a);
          const y = ev.evalX(x);
          if (Number.isFinite(y)) ctx.lineTo(toPxX(x), Math.max(-20, Math.min(H + 20, toPxY(y))));
        }
        ctx.lineTo(toPxX(b), yZero);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 4. Plot every selected curve
    curves.forEach(({ g }) => {
      const ev = makeEvaluator(g);
      if (!ev) return;
      ctx.save();
      ctx.strokeStyle = g.color;
      ctx.lineWidth = g.style === 'thick' ? 2.4 : 1.5;
      if (g.style === 'dashed') ctx.setLineDash([5, 3]);
      else if (g.style === 'dotted') ctx.setLineDash([2, 2]);

      const isIneq = ['Y>', 'Y<', 'Y≥', 'Y≤'].includes(g.type);
      if (isIneq && (g.type === 'Y>' || g.type === 'Y<')) ctx.setLineDash([4, 3]);

      if (g.type === 'Y=' || isIneq) {
        const N = W * 2;
        const pts = [];
        ctx.beginPath();
        let penDown = false, prevPy = null;
        for (let i = 0; i <= N; i++) {
          const px = (i / N) * W;
          const x = v.xmin + (i / N) * (v.xmax - v.xmin);
          const y = ev.evalX(x);
          if (!Number.isFinite(y)) { penDown = false; prevPy = null; continue; }
          const py = toPxY(y);
          pts.push({ px, py });
          // Break across vertical asymptotes
          if (penDown && prevPy !== null && Math.abs(py - prevPy) > H * 0.9 && ((py < 0 && prevPy > H) || (py > H && prevPy < 0))) {
            penDown = false;
          }
          if (!penDown) { ctx.moveTo(px, py); penDown = true; }
          else ctx.lineTo(px, py);
          prevPy = py;
        }
        ctx.stroke();

        // Inequality shading
        if (isIneq && pts.length > 1) {
          ctx.fillStyle = g.color + '28';
          ctx.beginPath();
          const fillEdgeY = (g.type === 'Y>' || g.type === 'Y≥') ? 0 : H;
          ctx.moveTo(pts[0].px, fillEdgeY);
          pts.forEach(p => ctx.lineTo(p.px, Math.max(-10, Math.min(H + 10, p.py))));
          ctx.lineTo(pts[pts.length - 1].px, fillEdgeY);
          ctx.closePath();
          ctx.fill();
        }
      } else if (g.type === 'r=') {
        ctx.beginPath();
        let penDown = false;
        const step = Math.max(0.01, Math.abs(v.tpitch) || 0.05);
        for (let th = v.tmin; th <= v.tmax + 1e-9; th += step) {
          const r = ev.evalX(th);
          const rad = M.angleToRad(th, st.setup.angle);
          const x = r * Math.cos(rad), y = r * Math.sin(rad);
          if (!Number.isFinite(x) || !Number.isFinite(y)) { penDown = false; continue; }
          const px = toPxX(x), py = toPxY(y);
          if (!penDown) { ctx.moveTo(px, py); penDown = true; } else ctx.lineTo(px, py);
        }
        ctx.stroke();
      } else if (g.type === 'Param') {
        ctx.beginPath();
        let penDown = false;
        const step = Math.max(0.01, Math.abs(v.tpitch) || 0.05);
        for (let t = v.tmin; t <= v.tmax + 1e-9; t += step) {
          const pt = ev.evalParam(t);
          if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) { penDown = false; continue; }
          const px = toPxX(pt.x), py = toPxY(pt.y);
          if (!penDown) { ctx.moveTo(px, py); penDown = true; } else ctx.lineTo(px, py);
        }
        ctx.stroke();
      } else if (g.type === 'X=') {
        ctx.beginPath();
        let penDown = false;
        for (let i = 0; i <= H * 2; i++) {
          const y = v.ymin + (i / (H * 2)) * (v.ymax - v.ymin);
          const x = ev.evalX(y);
          if (!Number.isFinite(x)) { penDown = false; continue; }
          const px = toPxX(x), py = toPxY(y);
          if (!penDown) { ctx.moveTo(px, py); penDown = true; } else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
    });

    // 5. Sketch overlays (Tangent, Normal, Inverse, Vert, Hztl)
    sketches.forEach(sk => {
      ctx.save();
      ctx.strokeStyle = '#d9480f';
      ctx.lineWidth = 1.2;
      if (sk.type === 'tang' || sk.type === 'norm') {
        ctx.setLineDash([4, 2]);
        ctx.beginPath();
        ctx.moveTo(toPxX(v.xmin), toPxY(sk.m * v.xmin + sk.c));
        ctx.lineTo(toPxX(v.xmax), toPxY(sk.m * v.xmax + sk.c));
        ctx.stroke();
      } else if (sk.type === 'vert') {
        ctx.beginPath(); ctx.moveTo(toPxX(sk.x), 0); ctx.lineTo(toPxX(sk.x), H); ctx.stroke();
      } else if (sk.type === 'hztl') {
        ctx.beginPath(); ctx.moveTo(0, toPxY(sk.y)); ctx.lineTo(W, toPxY(sk.y)); ctx.stroke();
      } else if (sk.type === 'inv' && sk.ev) {
        ctx.strokeStyle = '#9c36b5';
        ctx.beginPath();
        let pen = false;
        for (let i = 0; i <= W * 2; i++) {
          const t = v.ymin + (i / (W * 2)) * (v.ymax - v.ymin);
          const fx = sk.ev.evalX(t);
          if (!Number.isFinite(fx)) { pen = false; continue; }
          // Inverse swaps (t, f(t)) -> (f(t), t)
          const px = toPxX(fx), py = toPxY(t);
          if (!pen) { ctx.moveTo(px, py); pen = true; } else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
    });

    // 6. Trace or G-Solv crosshair & HUD
    let hudHTML = '';
    if (gsolvState && gsolvState.points && gsolvState.points.length > 0) {
      const pt = gsolvState.points[gsolvState.idx];
      const px = toPxX(pt.x), py = toPxY(pt.y);
      drawCrosshair(ctx, px, py, '#e02424');
      if (gsolvState.shade) {
        hudHTML = `<b>∫dx=${M.formatReal(gsolvState.shade.integral, st.setup)}</b> &nbsp; Area=${M.formatReal(gsolvState.shade.area, st.setup)}`;
      } else {
        hudHTML = `<b>${gsolvState.label}</b> X=${M.formatReal(pt.x, st.setup)} &nbsp; Y=${M.formatReal(pt.y, st.setup)}${gsolvState.points.length > 1 ? ` (${gsolvState.idx + 1}/${gsolvState.points.length})` : ''}`;
      }
    } else if (traceActive && curves.length > 0) {
      traceCurveIdx = Math.min(traceCurveIdx, curves.length - 1);
      const { idx: cIdx, g } = curves[traceCurveIdx];
      const ev = makeEvaluator(g);
      const y = ev ? ev.evalX(traceX) : NaN;
      if (Number.isFinite(y)) drawCrosshair(ctx, toPxX(traceX), toPxY(y), g.color);
      let extra = '';
      if (st.setup.derivative === 'On' && ev && Number.isFinite(y)) {
        const dy = M.numericalDerivative(ev.evalX, traceX);
        extra = ` dY/dX=${M.formatReal(dy, st.setup)}`;
      }
      hudHTML = `<span style="color:${g.color}">Y${cIdx + 1}</span> X=${M.formatReal(traceX, st.setup)} Y=${Number.isFinite(y) ? M.formatReal(y, st.setup) : 'Undef'}${extra}`;
    } else if (sketches.length > 0 && sketches[sketches.length - 1].label) {
      hudHTML = sketches[sketches.length - 1].label;
    } else if (curves.length > 0) {
      hudHTML = curves.slice(0, 3).map(({ idx, g }) => `<span style="color:${g.color}">Y${idx + 1}=${LCD.escapeHTML(g.expr)}</span>`).join(' &nbsp;');
    } else {
      hudHTML = 'No selected functions. Press EXIT to enter Y1.';
    }
    if (hud) hud.innerHTML = hudHTML;

    // Allow clicking directly on canvas to trace, and scroll-wheel to zoom!
    canvas.addEventListener('click', (e) => {
      if (curves.length === 0) return;
      const rect = canvas.getBoundingClientRect();
      const fracX = (e.clientX - rect.left) / rect.width;
      traceX = v.xmin + fracX * (v.xmax - v.xmin);
      traceActive = true;
      gsolvState = null;
      renderGraphCanvas();
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      runZoom(e.deltaY < 0 ? 'IN' : 'OUT', true);
    }, { passive: false });

    // Softkeys on Graph screen: HIDDEN by default (Image 2 right), exact Image 4 on G-Solv!
    if (graphMenu === 'ZOOM') {
      LCD.renderSoftkeys(['IN', 'OUT', 'AUTO', 'ORIG', 'SQR', 'STD']);
    } else if (graphMenu === 'SKETCH') {
      LCD.renderSoftkeys(['Cls', 'Tang', 'Norm', 'Inv', 'Vert', 'Hztl']);
    } else if (graphMenu === 'GSOLV_1') {
      // Exact Image 4 top: [ROOT] [MAX] [MIN] [Y-ICEPT] [INTSECT] [▷]
      LCD.renderSoftkeys(['ROOT', 'MAX', 'MIN', 'Y-ICEPT', 'INTSECT', { next: true }]);
    } else if (graphMenu === 'GSOLV_2') {
      // Exact Image 4 bottom: [Y-CAL] [X-CAL] [∫dx (dark submenu)] [ ] [ ] [▷]
      LCD.renderSoftkeys(['Y-CAL', 'X-CAL', { label: '∫dx', submenu: true }, null, null, { next: true }]);
    } else if (graphMenu === 'GSOLV_INT') {
      LCD.renderSoftkeys(['∫dx', 'ROOT', 'INTSECT', 'MIXED', null, null]);
    } else {
      LCD.renderSoftkeys(null);
    }
  }

  function drawCrosshair(ctx, px, py, color) {
    if (px < -10 || px > 394 || py < -10 || py > 165) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px - 6, py); ctx.lineTo(px + 6, py);
    ctx.moveTo(px, py - 6); ctx.lineTo(px, py + 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px, py, 2.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // ---------- G-Solv Operations ----------
  function runGSolv(mode) {
    const curves = getSelectedCurves();
    if (curves.length === 0) return;
    const st = CG50.State.get();
    const v = st.vwin;
    const M = CG50.MathCore;
    traceCurveIdx = Math.min(traceCurveIdx, curves.length - 1);
    const ev = makeEvaluator(curves[traceCurveIdx].g);
    if (!ev) return;

    if (mode === 'ROOT') {
      const roots = M.solveNAllRoots(ev.evalX, v.xmin, v.xmax, 20);
      if (roots.length === 0) { showGraphErr('Not Found'); return; }
      gsolvState = { mode, label: 'ROOT', points: roots.map(x => ({ x, y: 0 })), idx: 0, curveIdx: traceCurveIdx };
    } else if (mode === 'MAX' || mode === 'MIN') {
      const pts = M.findAllLocalExtrema(ev.evalX, v.xmin, v.xmax, mode === 'MAX');
      if (pts.length === 0) { showGraphErr('Not Found'); return; }
      gsolvState = { mode, label: mode, points: pts, idx: 0, curveIdx: traceCurveIdx };
    } else if (mode === 'Y-ICPT') {
      const y = ev.evalX(0);
      if (!Number.isFinite(y)) { showGraphErr('Not Found'); return; }
      gsolvState = { mode, label: 'Y-ICPT', points: [{ x: 0, y }], idx: 0, curveIdx: traceCurveIdx };
    } else if (mode === 'ISCT') {
      if (curves.length < 2) { showGraphErr('Need 2 Curves'); return; }
      const c1 = traceCurveIdx;
      const c2 = (traceCurveIdx + 1) % curves.length;
      const ev2 = makeEvaluator(curves[c2].g);
      if (!ev2) return;
      const roots = M.solveNAllRoots(x => ev.evalX(x) - ev2.evalX(x), v.xmin, v.xmax, 20);
      if (roots.length === 0) { showGraphErr('Not Found'); return; }
      gsolvState = { mode, label: 'ISCT', points: roots.map(x => ({ x, y: ev.evalX(x) })), idx: 0, curveIdx: c1 };
    } else if (mode === 'Y-CAL') {
      openPrompt('Y-CAL: Enter X', [{ label: 'X', val: 0 }], (vals) => {
        const x = vals[0], y = ev.evalX(x);
        gsolvState = { mode, label: 'Y-CAL', points: [{ x, y }], idx: 0, curveIdx: traceCurveIdx };
        view = 'GRAPH'; render();
      });
      return;
    } else if (mode === 'X-CAL') {
      openPrompt('X-CAL: Enter Y', [{ label: 'Y', val: 0 }], (vals) => {
        const targetY = vals[0];
        const roots = M.solveNAllRoots(x => ev.evalX(x) - targetY, v.xmin, v.xmax, 20);
        if (roots.length === 0) { view = 'GRAPH'; showGraphErr('Not Found'); return; }
        gsolvState = { mode, label: 'X-CAL', points: roots.map(x => ({ x, y: targetY })), idx: 0, curveIdx: traceCurveIdx };
        view = 'GRAPH'; render();
      });
      return;
    } else if (mode === 'INT') {
      openPrompt('∫dx Bounds', [{ label: 'Lower', val: 0 }, { label: 'Upper', val: 2 }], (vals) => {
        const [a, b] = vals;
        const integral = M.adaptiveSimpson(ev.evalX, a, b);
        const area = M.adaptiveSimpson(x => Math.abs(ev.evalX(x)), Math.min(a, b), Math.max(a, b));
        gsolvState = {
          mode: 'INT', label: '∫dx',
          points: [{ x: (a + b) / 2, y: ev.evalX((a + b) / 2) || 0 }],
          idx: 0, curveIdx: traceCurveIdx,
          shade: { a, b, integral, area }
        };
        view = 'GRAPH'; render();
      });
      return;
    }
    graphMenu = null;
    traceActive = false;
    renderGraphCanvas();
  }

  function showGraphErr(msg) {
    const st = CG50.State.get();
    st.overlay = 'ERROR';
    st.overlayData = { title: msg, hint: 'Adjust V-Window or press [EXIT]' };
    CG50.render();
  }

  function openPrompt(title, fields, onDone) {
    promptState = { title, fields, cursor: 0, buf: '', editing: false, onDone };
    view = 'PROMPT';
    render();
  }

  // ---------- Zoom Operations ----------
  function runZoom(kind, useFocusCenter = false) {
    const st = CG50.State.get();
    const v = st.vwin;
    let cx = (v.xmin + v.xmax) / 2, cy = (v.ymin + v.ymax) / 2;
    if (useFocusCenter) {
      if (gsolvState && gsolvState.points && gsolvState.points[gsolvState.idx]) {
        cx = gsolvState.points[gsolvState.idx].x;
        cy = gsolvState.points[gsolvState.idx].y;
      } else if (traceActive) {
        const curves = getSelectedCurves();
        if (curves.length > 0) {
          const ev = makeEvaluator(curves[Math.min(traceCurveIdx, curves.length - 1)].g);
          const ty = ev ? ev.evalX(traceX) : NaN;
          cx = traceX;
          if (Number.isFinite(ty)) cy = ty;
        }
      }
    }
    const dx = (v.xmax - v.xmin) / 2, dy = (v.ymax - v.ymin) / 2;
    if (kind === 'IN') {
      v.xmin = cx - dx / 2; v.xmax = cx + dx / 2;
      v.ymin = cy - dy / 2; v.ymax = cy + dy / 2;
    } else if (kind === 'OUT') {
      v.xmin = cx - dx * 2; v.xmax = cx + dx * 2;
      v.ymin = cy - dy * 2; v.ymax = cy + dy * 2;
    } else if (kind === 'ORIG') {
      v.xmin = -6.3; v.xmax = 6.3; v.xscl = 1; v.ymin = -3.1; v.ymax = 3.1; v.yscl = 1;
    } else if (kind === 'STD') {
      v.xmin = -10; v.xmax = 10; v.xscl = 1; v.ymin = -10; v.ymax = 10; v.yscl = 1;
    } else if (kind === 'SQR') {
      // Aspect ratio 384:152 ≈ 2.52
      const halfY = (v.xmax - v.xmin) / (2 * 2.52);
      v.ymin = cy - halfY; v.ymax = cy + halfY;
    } else if (kind === 'AUTO') {
      const curves = getSelectedCurves();
      let minY = Infinity, maxY = -Infinity;
      curves.forEach(({ g }) => {
        const ev = makeEvaluator(g);
        if (!ev) return;
        for (let i = 0; i <= 100; i++) {
          const x = v.xmin + (i / 100) * (v.xmax - v.xmin);
          const y = ev.evalX(x);
          if (Number.isFinite(y) && Math.abs(y) < 1e6) {
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      });
      if (Number.isFinite(minY) && Number.isFinite(maxY)) {
        const pad = Math.max(0.5, (maxY - minY) * 0.12);
        v.ymin = minY - pad; v.ymax = maxY + pad;
        v.yscl = Math.pow(10, Math.floor(Math.log10((v.ymax - v.ymin) / 4 || 1)));
      }
    }
    CG50.State.save();
    graphMenu = null;
    renderGraphCanvas();
  }

  // ---------- Sketch Operations ----------
  function runSketch(kind) {
    const curves = getSelectedCurves();
    const M = CG50.MathCore;
    const st = CG50.State.get();
    if (kind === 'Cls') { sketches = []; graphMenu = null; renderGraphCanvas(); return; }
    if (curves.length === 0) return;
    const ev = makeEvaluator(curves[Math.min(traceCurveIdx, curves.length - 1)].g);
    if (!ev) return;

    if (kind === 'Tang' || kind === 'Norm') {
      const x0 = traceActive ? traceX : 0;
      const y0 = ev.evalX(x0);
      const slope = M.numericalDerivative(ev.evalX, x0);
      if (!Number.isFinite(y0) || !Number.isFinite(slope)) return;
      if (kind === 'Tang') {
        const c = y0 - slope * x0;
        sketches.push({ type: 'tang', m: slope, c, label: `Tang: Y=${M.formatReal(slope, st.setup)}X+(${M.formatReal(c, st.setup)})` });
      } else {
        const m = Math.abs(slope) < 1e-10 ? 1e9 : -1 / slope;
        const c = y0 - m * x0;
        sketches.push({ type: 'norm', m, c, label: `Norm: Y=${M.formatReal(m, st.setup)}X+(${M.formatReal(c, st.setup)})` });
      }
    } else if (kind === 'Inv') {
      sketches.push({ type: 'inv', ev, label: 'Inverse Graph Drawn' });
    } else if (kind === 'Vert') {
      const x0 = traceActive ? traceX : 0;
      sketches.push({ type: 'vert', x: x0, label: `Vert: X=${M.formatReal(x0, st.setup)}` });
    } else if (kind === 'Hztl') {
      const y0 = traceActive ? (ev.evalX(traceX) || 0) : 0;
      sketches.push({ type: 'hztl', y: y0, label: `Hztl: Y=${M.formatReal(y0, st.setup)}` });
    }
    graphMenu = null;
    renderGraphCanvas();
  }

  // ---------- Key Handling ----------
  function handleKey(key) {
    const st = CG50.State.get();

    // Global graph shortcuts (SHIFT+F1..F6)
    if (key === 'TRACE') { view = 'GRAPH'; traceActive = true; gsolvState = null; graphMenu = null; traceX = (st.vwin.xmin + st.vwin.xmax) / 2; render(); return true; }
    if (key === 'ZOOM') { view = 'GRAPH'; graphMenu = 'ZOOM'; render(); return true; }
    if (key === 'VWIN') { commitListEdit(); view = 'VWIN'; vwinEditing = false; render(); return true; }
    if (key === 'SKETCH') { view = 'GRAPH'; graphMenu = 'SKETCH'; render(); return true; }
    if (key === 'GSOLV') { view = 'GRAPH'; graphMenu = 'GSOLV_1'; render(); return true; }
    if (key === 'G_T') { commitListEdit(); view = view === 'GRAPH' ? 'LIST' : 'GRAPH'; graphMenu = null; render(); return true; }

    if (view === 'PROMPT' && promptState) {
      if (key === 'EXIT' || key === 'F6') { promptState = null; view = 'GRAPH'; render(); return true; }
      if (key === 'UP') { commitPromptField(); promptState.cursor = (promptState.cursor - 1 + promptState.fields.length) % promptState.fields.length; render(); return true; }
      if (key === 'DOWN') { commitPromptField(); promptState.cursor = (promptState.cursor + 1) % promptState.fields.length; render(); return true; }
      if (key === 'DEL') { if (promptState.editing) { promptState.buf = promptState.buf.slice(0, -1); render(); } return true; }
      if (key === 'EXE' || key === 'F1') {
        commitPromptField();
        if (promptState.cursor < promptState.fields.length - 1 && key === 'EXE') {
          promptState.cursor++; render();
        } else {
          const vals = promptState.fields.map(f => f.val);
          const fn = promptState.onDone;
          promptState = null;
          fn(vals);
        }
        return true;
      }
      if (key === 'NEG') { insertText('-'); return true; }
      if (key === 'FRAC') { insertText('/'); return true; }
      if (key === 'π') { insertText('π'); return true; }
      if (typeof key === 'string' && key.length === 1) { insertText(key); return true; }
      return true;
    }

    if (view === 'VWIN') {
      if (key === 'EXIT') { commitVWin(); view = 'LIST'; render(); return true; }
      if (key === 'F1') { Object.assign(st.vwin, { xmin: -6.3, xmax: 6.3, xscl: 1, ymin: -3.1, ymax: 3.1, yscl: 1 }); CG50.State.save(); render(); return true; }
      if (key === 'F2') {
        const isDeg = st.setup.angle === 'Deg';
        Object.assign(st.vwin, isDeg
          ? { xmin: -360, xmax: 360, xscl: 90, ymin: -1.6, ymax: 1.6, yscl: 0.5 }
          : { xmin: -2 * Math.PI, xmax: 2 * Math.PI, xscl: Math.PI / 2, ymin: -1.6, ymax: 1.6, yscl: 0.5 });
        CG50.State.save(); render(); return true;
      }
      if (key === 'F3') { Object.assign(st.vwin, { xmin: -10, xmax: 10, xscl: 1, ymin: -10, ymax: 10, yscl: 1 }); CG50.State.save(); render(); return true; }
      if (key === 'F4') { st.vwinMem[0] = Object.assign({}, st.vwin); CG50.State.save(); render(); return true; }
      if (key === 'F5' && st.vwinMem[0]) { Object.assign(st.vwin, st.vwinMem[0]); CG50.State.save(); render(); return true; }
      if (key === 'F6') { commitVWin(); view = 'GRAPH'; render(); return true; }
      if (key === 'UP') { commitVWin(); vwinCursor = (vwinCursor - 1 + VWIN_FIELDS.length) % VWIN_FIELDS.length; render(); return true; }
      if (key === 'DOWN') { commitVWin(); vwinCursor = (vwinCursor + 1) % VWIN_FIELDS.length; render(); return true; }
      if (key === 'DEL') { if (vwinEditing) { vwinBuf = vwinBuf.slice(0, -1); render(); } return true; }
      if (key === 'AC') { vwinEditing = false; vwinBuf = ''; render(); return true; }
      if (key === 'EXE') { commitVWin(); vwinCursor = (vwinCursor + 1) % VWIN_FIELDS.length; render(); return true; }
      if (key === 'NEG') { insertText('-'); return true; }
      if (key === 'π') { insertText('π'); return true; }
      if (typeof key === 'string' && key.length === 1) { insertText(key); return true; }
      return true;
    }

    if (view === 'GRAPH') {
      // Authentic Casio fx-CG50 instant +/- zoom on Graph screen!
      if (key === '+') { runZoom('IN', true); return true; }
      if (key === '-') { runZoom('OUT', true); return true; }
      if (key === 'EXIT') {
        if (graphMenu) { graphMenu = null; render(); }
        else { view = 'LIST'; traceActive = false; gsolvState = null; render(); }
        return true;
      }
      if (/^F[1-6]$/.test(key)) {
        if (graphMenu === 'ZOOM') {
          const map = ['IN', 'OUT', 'AUTO', 'ORIG', 'SQR', 'STD'];
          runZoom(map[parseInt(key[1], 10) - 1]); return true;
        }
        if (graphMenu === 'SKETCH') {
          const map = ['Cls', 'Tang', 'Norm', 'Inv', 'Vert', 'Hztl'];
          runSketch(map[parseInt(key[1], 10) - 1]); return true;
        }
        if (graphMenu === 'GSOLV_1') {
          if (key === 'F6') { graphMenu = 'GSOLV_2'; render(); return true; }
          const map = ['ROOT', 'MAX', 'MIN', 'Y-ICPT', 'ISCT'];
          runGSolv(map[parseInt(key[1], 10) - 1]); return true;
        }
        if (graphMenu === 'GSOLV_2') {
          if (key === 'F6') { graphMenu = 'GSOLV_1'; render(); return true; }
          if (key === 'F1') { runGSolv('Y-CAL'); return true; }
          if (key === 'F2') { runGSolv('X-CAL'); return true; }
          if (key === 'F3') { graphMenu = 'GSOLV_INT'; render(); return true; }
          return true;
        }
        if (graphMenu === 'GSOLV_INT') {
          if (['F1', 'F2', 'F3', 'F4'].includes(key)) { runGSolv('INT'); return true; }
          return true;
        }
        // Default Graph screen: F1..F6 directly trigger Trace/Zoom/V-Win/Sketch/G-Solv/G↔T (even with hidden bar!)
        if (key === 'F1') { traceActive = !traceActive; gsolvState = null; traceX = (st.vwin.xmin + st.vwin.xmax) / 2; render(); return true; }
        if (key === 'F2') { graphMenu = 'ZOOM'; render(); return true; }
        if (key === 'F3') { view = 'VWIN'; render(); return true; }
        if (key === 'F4') { graphMenu = 'SKETCH'; render(); return true; }
        if (key === 'F5') { graphMenu = 'GSOLV_1'; render(); return true; }
        if (key === 'F6') { view = 'LIST'; render(); return true; }
      }
      // Pan / Trace / G-Solv step with arrow keys
      const stepX = (st.vwin.xmax - st.vwin.xmin) / 40;
      const stepY = (st.vwin.ymax - st.vwin.ymin) / 20;
      if (gsolvState && gsolvState.points && gsolvState.points.length > 0) {
        if (key === 'RIGHT') { gsolvState.idx = (gsolvState.idx + 1) % gsolvState.points.length; render(); return true; }
        if (key === 'LEFT') { gsolvState.idx = (gsolvState.idx - 1 + gsolvState.points.length) % gsolvState.points.length; render(); return true; }
        if (key === 'UP' || key === 'DOWN') {
          const curves = getSelectedCurves();
          traceCurveIdx = (traceCurveIdx + 1) % Math.max(1, curves.length);
          runGSolv(gsolvState.mode);
          return true;
        }
      } else if (traceActive) {
        if (key === 'RIGHT') { traceX += stepX; render(); return true; }
        if (key === 'LEFT') { traceX -= stepX; render(); return true; }
        if (key === 'UP' || key === 'DOWN') {
          const curves = getSelectedCurves();
          traceCurveIdx = (traceCurveIdx + (key === 'DOWN' ? 1 : curves.length - 1)) % Math.max(1, curves.length);
          render(); return true;
        }
      } else {
        // Pan viewport!
        if (key === 'LEFT') { st.vwin.xmin -= stepX * 3; st.vwin.xmax -= stepX * 3; render(); return true; }
        if (key === 'RIGHT') { st.vwin.xmin += stepX * 3; st.vwin.xmax += stepX * 3; render(); return true; }
        if (key === 'UP') { st.vwin.ymin += stepY * 3; st.vwin.ymax += stepY * 3; render(); return true; }
        if (key === 'DOWN') { st.vwin.ymin -= stepY * 3; st.vwin.ymax -= stepY * 3; render(); return true; }
      }
      return true;
    }

    // LIST View keys
    const curG = st.graphs[listCursor];
    if (/^F[1-6]$/.test(key)) {
      if (editing && editor) {
        const ins = ['Y', 'r', 'Xt', 'Yt', 'X'][parseInt(key[1], 10) - 1];
        if (ins) { editor.insertText(ins); render(); }
        return true;
      }
      if (listMenu === 'TYPE_1') {
        if (key === 'F6') { listMenu = 'TYPE_2'; render(); return true; }
        const t = ['Y=', 'r=', 'Param', 'X='][parseInt(key[1], 10) - 1];
        if (t) { curG.type = t; listMenu = null; CG50.State.save(); render(); }
        return true;
      }
      if (listMenu === 'TYPE_2') {
        if (key === 'F6') { listMenu = 'TYPE_1'; render(); return true; }
        const t = ['Y>', 'Y<', 'Y≥', 'Y≤'][parseInt(key[1], 10) - 1];
        if (t) { curG.type = t; listMenu = null; CG50.State.save(); render(); }
        return true;
      }
      if (listMenu === 'DELETE') {
        if (key === 'F1') { editing = false; editor = null; curG.expr = ''; curG.exprY = ''; listMenu = null; CG50.State.save(); render(); return true; }
        if (key === 'F2') { editing = false; editor = null; st.graphs.forEach(g => { g.expr = ''; g.exprY = ''; }); listMenu = null; CG50.State.save(); render(); return true; }
        return true;
      }
      if (listMenu === 'TOOL') {
        if (key === 'F1') {
          const cols = CG50.State.GRAPH_COLORS;
          curG.color = cols[(cols.indexOf(curG.color) + 1) % cols.length];
          CG50.State.save(); render(); return true;
        }
        if (key === 'F2') {
          const styles = ['solid', 'thick', 'dashed', 'dotted'];
          curG.style = styles[(styles.indexOf(curG.style) + 1) % styles.length];
          CG50.State.save(); render(); return true;
        }
        if (key === 'F3') { listMenu = null; view = 'VWIN'; render(); return true; }
        if (key === 'F6') { commitListEdit(); listMenu = null; view = 'GRAPH'; render(); return true; }
        return true;
      }
      if (key === 'F1') { commitListEdit(); curG.selected = !curG.selected; CG50.State.save(); render(); return true; }
      if (key === 'F2') { commitListEdit(); listMenu = 'DELETE'; render(); return true; }
      if (key === 'F3') { commitListEdit(); listMenu = 'TYPE_1'; render(); return true; }
      if (key === 'F4') { commitListEdit(); listMenu = 'TOOL'; render(); return true; }
      if (key === 'F5') { commitListEdit(); ensureEditor(); render(); return true; }
      if (key === 'F6') { commitListEdit(); view = 'GRAPH'; graphMenu = null; sketches = []; gsolvState = null; render(); return true; }
    }

    if (key === 'EXIT') {
      if (listMenu) { listMenu = null; render(); return true; }
      if (editing) { editing = false; editor = null; render(); return true; }
      return false;
    }
    if (key === 'LEFT') {
      if (!editing && curG.expr) ensureEditor();
      if (editing && editor) { editor.moveLeft(); render(); }
      return true;
    }
    if (key === 'RIGHT') {
      if (!editing && curG.expr) { ensureEditor(); editor.path = []; editor.index = 0; }
      if (editing && editor) { editor.moveRight(); render(); }
      return true;
    }
    if (key === 'UP') {
      if (editing && editor && editor.moveUp()) { render(); return true; }
      commitListEdit(); listCursor = (listCursor - 1 + 20) % 20; render(); return true;
    }
    if (key === 'DOWN') {
      if (editing && editor && editor.moveDown()) { render(); return true; }
      commitListEdit(); listCursor = (listCursor + 1) % 20; render(); return true;
    }
    if (key === 'DEL') {
      if (editing && editor) { editor.backspace(); render(); }
      else { curG.expr = ''; curG.exprY = ''; CG50.State.save(); render(); }
      return true;
    }
    if (key === 'AC') { editing = false; editor = null; render(); return true; }
    if (key === 'EXE') {
      if (editing) {
        commitListEdit();
        if (curG.type === 'Param' && editParamPart === 0) {
          editParamPart = 1; editing = true; editor = new CG50.MathEditor(curG.exprY || '');
        } else {
          editParamPart = 0;
          listCursor = (listCursor + 1) % 20;
        }
        render();
      } else {
        view = 'GRAPH'; graphMenu = null; sketches = []; gsolvState = null; render();
      }
      return true;
    }
    if (key === 'FRAC') {
      const ed = ensureEditor();
      if (st.setup.inputOutput === 'Math') ed.insertFrac();
      else ed.insertText('/');
      render(); return true;
    }
    if (key === 'MIXFRAC') {
      const ed = ensureEditor();
      if (st.setup.inputOutput === 'Math') ed.insertMixFrac();
      else ed.insertText('⌟');
      render(); return true;
    }
    if (key === '√') {
      const ed = ensureEditor();
      if (st.setup.inputOutput === 'Math') ed.insertRoot(false);
      else ed.insertText('√(');
      render(); return true;
    }
    if (key === '∛') {
      const ed = ensureEditor();
      if (st.setup.inputOutput === 'Math') ed.insertRoot(true);
      else ed.insertText('∛(');
      render(); return true;
    }
    if (key === '^') {
      const ed = ensureEditor();
      if (st.setup.inputOutput === 'Math') ed.insertPow();
      else ed.insertText('^');
      render(); return true;
    }
    if (key === 'x²') {
      const ed = ensureEditor();
      if (st.setup.inputOutput === 'Math') ed.insertPow('2');
      else ed.insertText('²');
      render(); return true;
    }
    if (key === 'NEG') { insertText('-'); return true; }
    if (key === 'XTHETA') {
      insertText(curG.type === 'r=' ? 'θ' : curG.type === 'Param' ? 'T' : 'x');
      return true;
    }
    if (key === 'EXP10') { insertText('×10^'); return true; }
    const direct = {
      'sin': 'sin ', 'sin⁻¹': 'sin⁻¹ ', 'cos': 'cos ', 'cos⁻¹': 'cos⁻¹ ', 'tan': 'tan ', 'tan⁻¹': 'tan⁻¹ ',
      'ln': 'ln ', 'log': 'log ', '10^': '10^(', 'e^': 'e^(', 'x⁻¹': '⁻¹', 'π': 'π'
    };
    if (direct[key]) { insertText(direct[key]); return true; }
    if (typeof key === 'string' && key.length === 1) { insertText(key); return true; }
    return false;
  }

  function commitPromptField() {
    if (!promptState || !promptState.editing) return;
    if (promptState.buf.trim() !== '') {
      try {
        promptState.fields[promptState.cursor].val = CG50.MathCore.toReal(CG50.MathCore.evaluate(promptState.buf, CG50.State.getEvalEnv()));
      } catch {}
    }
    promptState.editing = false;
    promptState.buf = '';
  }

  CG50.Apps.GRAPH = {
    onEnter,
    render,
    handleKey,
    insertText
  };
})(window);
