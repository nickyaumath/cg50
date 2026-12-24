/* ============================================================================
 * CASIO fx-CG50 Emulator - App A: Equation (equation.js)
 * F1 SIML (Simultaneous 2..6 unknowns with exact fractions & No/Inf Soln),
 * F2 POLY (Polynomial deg 2..6 real & complex roots + quadratic vertex + S↔D),
 * F3 SOLV (General equation solver for any variable with Lower/Upper & Lft/Rgt).
 * ============================================================================ */
(function (global) {
  'use strict';

  const CG50 = (global.CG50 = global.CG50 || {});
  CG50.Apps = CG50.Apps || {};

  // Views: 'HOME' | 'SIML_N' | 'SIML_IN' | 'SIML_OUT' | 'POLY_N' | 'POLY_IN' | 'POLY_OUT' | 'SOLV_EQ' | 'SOLV_VARS' | 'SOLV_OUT'
  let view = 'HOME';
  let exactOut = true;

  // SIML state
  let simlN = 2;
  let simlMat = [[2, 1, 5], [1, -1, 1]]; // rows: n, cols: n+1
  let simlR = 0, simlC = 0, simlBuf = '', simlEditing = false;
  let simlResult = null;
  let simlOutCursor = 0;

  // POLY state
  let polyDeg = 2;
  let polyCoef = [1, -3, 2]; // aX^n + ... + c = 0
  let polyC = 0, polyBuf = '', polyEditing = false;
  let polyResult = null;
  let polyOutCursor = 0;

  // SOLV state
  let solvEq = 'V=U+A*T';
  let solvVars = []; // [{ name, value }]
  let solvLower = -9e9, solvUpper = 9e9;
  let solvCursor = 0, solvBuf = '', solvEditing = false;
  let solvResult = null;

  function onEnter() {
    view = 'HOME';
  }

  function initSiml(n) {
    simlN = n;
    simlMat = Array.from({ length: n }, () => new Array(n + 1).fill(0));
    simlR = 0; simlC = 0; simlBuf = ''; simlEditing = false;
    view = 'SIML_IN';
  }

  function initPoly(deg) {
    polyDeg = deg;
    polyCoef = new Array(deg + 1).fill(0);
    polyCoef[0] = 1;
    polyC = 0; polyBuf = ''; polyEditing = false;
    view = 'POLY_IN';
  }

  function extractSolvVars() {
    const st = CG50.State.get();
    const tokens = CG50.MathCore.tokenize(solvEq);
    const seen = new Set();
    const list = [];
    tokens.forEach(t => {
      if (t.type === 'var' && t.name !== 'Ans') {
        const nm = t.name.toUpperCase();
        if (!seen.has(nm)) {
          seen.add(nm);
          const prev = solvVars.find(v => v.name === nm);
          list.push({ name: nm, value: prev ? prev.value : (typeof st.vars[nm] === 'number' ? st.vars[nm] : 0) });
        }
      }
    });
    if (list.length === 0) list.push({ name: 'X', value: 0 });
    solvVars = list;
    solvCursor = 0;
    solvEditing = false;
    solvBuf = '';
  }

  function insertText(txt) {
    if (view === 'SOLV_EQ') {
      solvEq += txt;
      render();
      return;
    }
    if (view === 'SIML_IN') { simlEditing = true; simlBuf += txt; render(); return; }
    if (view === 'POLY_IN') { polyEditing = true; polyBuf += txt; render(); return; }
    if (view === 'SOLV_VARS') { solvEditing = true; solvBuf += txt; render(); return; }
  }

  function evalBuf(buf, fallback = 0) {
    try {
      return CG50.MathCore.toReal(CG50.MathCore.evaluate(buf, CG50.State.getEvalEnv()));
    } catch { return fallback; }
  }

  function commitSiml() {
    if (!simlEditing) return;
    if (simlBuf.trim() !== '') simlMat[simlR][simlC] = evalBuf(simlBuf, simlMat[simlR][simlC]);
    simlEditing = false; simlBuf = '';
  }

  function commitPoly() {
    if (!polyEditing) return;
    if (polyBuf.trim() !== '') polyCoef[polyC] = evalBuf(polyBuf, polyCoef[polyC]);
    polyEditing = false; polyBuf = '';
  }

  function commitSolvVar() {
    if (!solvEditing) return;
    if (solvBuf.trim() !== '') {
      const val = evalBuf(solvBuf, 0);
      if (solvCursor < solvVars.length) {
        solvVars[solvCursor].value = val;
        CG50.State.get().vars[solvVars[solvCursor].name] = val;
      } else if (solvCursor === solvVars.length) {
        solvLower = val;
      } else {
        solvUpper = val;
      }
    }
    solvEditing = false; solvBuf = '';
  }

  function render() {
    const LCD = CG50.LCD;
    const st = CG50.State.get();
    const M = CG50.MathCore;

    if (view === 'HOME') {
      LCD.renderStatusBar({ centerTitle: 'EQUATION' });
      LCD.setBody(`
        <div class="cg-menu-splash">
          <div class="cg-splash-title">Select Type</div>
          <div class="cg-splash-opt" data-act="F1">F1 : Simultaneous</div>
          <div class="cg-splash-opt" data-act="F2">F2 : Polynomial</div>
          <div class="cg-splash-opt" data-act="F3">F3 : Solver</div>
        </div>
      `);
      LCD.getBody().querySelectorAll('.cg-splash-opt').forEach(el => {
        el.addEventListener('click', () => handleKey(el.dataset.act));
      });
      LCD.renderSoftkeys(['SIML', 'POLY', 'SOLV', null, null, null]);
      return;
    }

    if (view === 'SIML_N') {
      LCD.renderStatusBar({ centerTitle: 'Simultaneous' });
      LCD.setBody(`
        <div class="cg-menu-splash">
          <div class="cg-splash-title">Number of Unknowns?</div>
          <div class="cg-splash-sub">anX + bnY + ... = Cn</div>
          <div class="cg-splash-sub">Press F1(2) to F5(6)</div>
        </div>
      `);
      LCD.renderSoftkeys(['2', '3', '4', '5', '6', null]);
      return;
    }

    if (view === 'SIML_IN') {
      LCD.renderStatusBar({ centerTitle: `Simultaneous (${simlN})` });
      const colNames = ['a', 'b', 'c', 'd', 'e', 'f'];
      const eqHeader = Array.from({ length: simlN }, (_, i) => `${colNames[i]}n${['X', 'Y', 'Z', 'T', 'U', 'V'][i]}`).join('+') + '=Cn';
      const maxCols = Math.min(4, simlN + 1);
      const colStart = Math.max(0, Math.min(simlC - maxCols + 1, (simlN + 1) - maxCols));

      let hdr = '<th class="cg-th-idx"></th>';
      for (let c = colStart; c < colStart + maxCols; c++) {
        hdr += `<th>${c < simlN ? colNames[c] : 'C'}</th>`;
      }
      let trs = '';
      for (let r = 0; r < simlN; r++) {
        trs += `<tr><td class="cg-td-idx">${r + 1}</td>`;
        for (let c = colStart; c < colStart + maxCols; c++) {
          const sel = (r === simlR && c === simlC) ? ' cg-cell-sel' : '';
          const txt = (r === simlR && c === simlC && simlEditing) ? simlBuf + '▏' : M.formatReal(simlMat[r][c], st.setup);
          trs += `<td class="cg-cell${sel}" data-r="${r}" data-c="${c}">${LCD.escapeHTML(txt)}</td>`;
        }
        trs += '</tr>';
      }
      const body = LCD.setBody(`
        <div class="cg-sheet-wrap">
          <div class="cg-eq-banner">${eqHeader}</div>
          <table class="cg-sheet"><thead><tr>${hdr}</tr></thead><tbody>${trs}</tbody></table>
          <div class="cg-cell-bar">${simlC < simlN ? colNames[simlC] : 'C'}${simlR + 1} = ${LCD.escapeHTML(simlEditing ? simlBuf : String(simlMat[simlR][simlC]))}</div>
        </div>
      `);
      body.querySelectorAll('td.cg-cell').forEach(td => {
        td.addEventListener('click', () => {
          commitSiml();
          simlR = parseInt(td.dataset.r, 10);
          simlC = parseInt(td.dataset.c, 10);
          render();
        });
      });
      LCD.renderSoftkeys(['SOLV', 'CLR', 'EDIT', null, null, null]);
      return;
    }

    if (view === 'SIML_OUT') {
      LCD.renderStatusBar({ centerTitle: `Simultaneous (${simlN})` });
      if (simlResult.status !== 'ok') {
        const msg = simlResult.status === 'infinite' ? 'Infinitely Many Solutions' : 'No Solution';
        LCD.setBody(`<div class="cg-menu-splash"><div class="cg-splash-title">${msg}</div><div class="cg-splash-sub">Press [EXIT] to edit</div></div>`);
        LCD.renderSoftkeys(['REPT', null, null, null, null, null]);
        return;
      }
      const varNames = ['X', 'Y', 'Z', 'T', 'U', 'V'];
      const rows = simlResult.values.map((v, i) => {
        const sel = i === simlOutCursor ? ' is-selected' : '';
        return `<div class="cg-row${sel}" data-oidx="${i}"><span>${varNames[i]}</span><span class="cg-math-val">${LCD.renderValueHTML(v, st.setup, exactOut)}</span></div>`;
      }).join('');
      const selVal = simlResult.values[simlOutCursor];
      const body = LCD.setBody(`
        <div class="cg-list">${rows}</div>
        <div class="cg-cell-bar">${varNames[simlOutCursor]} = ${M.formatReal(selVal, st.setup)} (S↔D)</div>
      `);
      body.querySelectorAll('.cg-row').forEach(el => {
        el.addEventListener('click', () => { simlOutCursor = parseInt(el.dataset.oidx, 10); render(); });
      });
      LCD.renderSoftkeys(['REPT', null, null, null, null, null]);
      return;
    }

    if (view === 'POLY_N') {
      LCD.renderStatusBar({ centerTitle: 'Polynomial' });
      LCD.setBody(`
        <div class="cg-menu-splash">
          <div class="cg-splash-title">Degree?</div>
          <div class="cg-splash-sub">aXⁿ + bXⁿ⁻¹ + ... = 0</div>
          <div class="cg-splash-sub">Press F1(2) to F5(6)</div>
        </div>
      `);
      LCD.renderSoftkeys(['2', '3', '4', '5', '6', null]);
      return;
    }

    if (view === 'POLY_IN') {
      LCD.renderStatusBar({ centerTitle: `Polynomial (Deg ${polyDeg})` });
      const letters = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
      const sup = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶'];
      const header = Array.from({ length: polyDeg + 1 }, (_, i) => {
        const p = polyDeg - i;
        return p === 0 ? letters[i] : p === 1 ? `${letters[i]}X` : `${letters[i]}X${sup[p]}`;
      }).join('+') + '=0';

      const maxCols = Math.min(4, polyDeg + 1);
      const colStart = Math.max(0, Math.min(polyC - maxCols + 1, (polyDeg + 1) - maxCols));
      let hdr = '', row = '';
      for (let c = colStart; c < colStart + maxCols; c++) {
        hdr += `<th>${letters[c]}</th>`;
        const sel = c === polyC ? ' cg-cell-sel' : '';
        const txt = (c === polyC && polyEditing) ? polyBuf + '▏' : M.formatReal(polyCoef[c], st.setup);
        row += `<td class="cg-cell${sel}" data-c="${c}">${LCD.escapeHTML(txt)}</td>`;
      }
      const body = LCD.setBody(`
        <div class="cg-sheet-wrap">
          <div class="cg-eq-banner">${header}</div>
          <table class="cg-sheet"><thead><tr>${hdr}</tr></thead><tbody><tr>${row}</tr></tbody></table>
          <div class="cg-cell-bar">${letters[polyC]} = ${LCD.escapeHTML(polyEditing ? polyBuf : String(polyCoef[polyC]))}</div>
        </div>
      `);
      body.querySelectorAll('td.cg-cell').forEach(td => {
        td.addEventListener('click', () => { commitPoly(); polyC = parseInt(td.dataset.c, 10); render(); });
      });
      LCD.renderSoftkeys(['SOLV', 'CLR', 'EDIT', null, null, null]);
      return;
    }

    if (view === 'POLY_OUT') {
      LCD.renderStatusBar({ centerTitle: `Polynomial (Deg ${polyDeg})` });
      if (!polyResult || polyResult.status !== 'ok') {
        LCD.setBody(`<div class="cg-menu-splash"><div class="cg-splash-title">No Solution</div></div>`);
        LCD.renderSoftkeys(['REPT', null, null, null, null, null]);
        return;
      }
      const items = polyResult.roots.map((r, i) => ({ label: `x${i + 1}`, val: r }));
      if (polyResult.vertex) {
        const tag = polyResult.vertex.isMin ? 'Min' : 'Max';
        items.push({ label: `X${tag}`, val: polyResult.vertex.x });
        items.push({ label: `Y${tag}`, val: polyResult.vertex.y });
      }
      const vis = 6;
      const start = Math.max(0, Math.min(polyOutCursor - vis + 1, Math.max(0, items.length - vis)));
      const rows = items.slice(start, start + vis).map((it, idx) => {
        const realIdx = start + idx;
        const sel = realIdx === polyOutCursor ? ' is-selected' : '';
        return `<div class="cg-row${sel}" data-pidx="${realIdx}"><span>${it.label}</span><span class="cg-math-val">${LCD.renderValueHTML(it.val, st.setup, exactOut)}</span></div>`;
      }).join('');
      const cur = items[polyOutCursor] || items[0];
      const body = LCD.setBody(`
        <div class="cg-list">${rows}</div>
        <div class="cg-cell-bar">${cur.label} = ${LCD.escapeHTML(M.formatValuePlain(cur.val, st.setup, false))} (S↔D)</div>
      `);
      body.querySelectorAll('.cg-row').forEach(el => {
        el.addEventListener('click', () => { polyOutCursor = parseInt(el.dataset.pidx, 10); render(); });
      });
      LCD.renderSoftkeys(['REPT', null, null, null, null, null]);
      return;
    }

    if (view === 'SOLV_EQ') {
      LCD.renderStatusBar({ centerTitle: 'Solver' });
      LCD.setBody(`
        <div class="cg-form">
          <div class="cg-form-title">Input Equation (SHIFT+. for =)</div>
          <div class="cg-eq-input">Eq:${LCD.escapeHTML(solvEq)}<span class="rm-cursor"></span></div>
          <div class="cg-hint">Example: V=U+A*T or 4sin(X)=1/cos(X)</div>
        </div>
      `);
      LCD.renderSoftkeys(['EXE', 'CLR', null, null, null, null]);
      return;
    }

    if (view === 'SOLV_VARS') {
      LCD.renderStatusBar({ centerTitle: 'Solver' });
      const rowsData = solvVars.map(v => ({ label: v.name, val: v.value }));
      rowsData.push({ label: 'Lower', val: solvLower });
      rowsData.push({ label: 'Upper', val: solvUpper });

      const rows = rowsData.map((r, i) => {
        const sel = i === solvCursor ? ' is-selected' : '';
        const disp = (i === solvCursor && solvEditing) ? solvBuf + '▏' : M.formatReal(r.val, st.setup);
        return `<div class="cg-row${sel}" data-vidx="${i}"><span>${r.label}</span><span>= ${LCD.escapeHTML(disp)}</span></div>`;
      }).join('');

      const body = LCD.setBody(`
        <div class="cg-eq-banner">Eq:${LCD.escapeHTML(solvEq)}</div>
        <div class="cg-list">${rows}</div>
      `);
      body.querySelectorAll('.cg-row').forEach(el => {
        el.addEventListener('click', () => { commitSolvVar(); solvCursor = parseInt(el.dataset.vidx, 10); render(); });
      });
      LCD.renderSoftkeys(['REPT', null, null, null, null, 'SOLV']);
      return;
    }

    if (view === 'SOLV_OUT') {
      LCD.renderStatusBar({ centerTitle: 'Solver Result' });
      LCD.setBody(`
        <div class="cg-eq-banner">Eq:${LCD.escapeHTML(solvEq)}</div>
        <div class="cg-list">
          <div class="cg-row is-selected"><span>${solvResult.varName}</span><span class="cg-math-val">${LCD.renderValueHTML(solvResult.val, st.setup, exactOut)}</span></div>
          <div class="cg-row"><span>Lft</span><span>= ${M.formatReal(solvResult.lft, st.setup)}</span></div>
          <div class="cg-row"><span>Rgt</span><span>= ${M.formatReal(solvResult.rgt, st.setup)}</span></div>
        </div>
        <div class="cg-cell-bar">${solvResult.varName} = ${M.formatReal(solvResult.val, st.setup)} (S↔D)</div>
      `);
      LCD.renderSoftkeys(['REPT', null, null, null, null, null]);
    }
  }

  function runSimlSolve() {
    commitSiml();
    const A = simlMat.map(r => r.slice(0, simlN));
    const b = simlMat.map(r => r[simlN]);
    simlResult = CG50.MathCore.solveLinearSystem(A, b);
    simlOutCursor = 0;
    exactOut = CG50.State.get().setup.inputOutput === 'Math';
    view = 'SIML_OUT';
    render();
  }

  function runPolySolve() {
    commitPoly();
    polyResult = CG50.MathCore.solvePolynomial(polyCoef);
    polyOutCursor = 0;
    exactOut = CG50.State.get().setup.inputOutput === 'Math';
    view = 'POLY_OUT';
    render();
  }

  function runSolv() {
    commitSolvVar();
    if (solvCursor >= solvVars.length) solvCursor = 0;
    const target = solvVars[solvCursor];
    const env = CG50.State.getEvalEnv();
    const locals = {};
    solvVars.forEach(v => { locals[v.name] = v.value; locals[v.name.toLowerCase()] = v.value; });

    try {
      const ast = CG50.MathCore.parseExpression(solvEq);
      const evalSide = (node, x) => {
        const loc = Object.assign({}, locals, { [target.name]: x, [target.name.toLowerCase()]: x });
        return CG50.MathCore.toReal(CG50.MathCore.evalAST(node, Object.assign({}, env, { locals: loc })));
      };
      const f = (x) => ast.type === 'eq' ? evalSide(ast.left, x) - evalSide(ast.right, x) : evalSide(ast, x);
      const lo = Math.max(-1e7, solvLower), hi = Math.min(1e7, solvUpper);
      const root = CG50.MathCore.solveSingleRoot(f, target.value, lo, hi);
      if (root === null) {
        CG50.State.get().overlay = 'ERROR';
        CG50.State.get().overlayData = { title: 'No Solution', hint: 'Try a closer initial guess or bounds' };
        CG50.render();
        return;
      }
      target.value = CG50.MathCore.cleanZero(root);
      CG50.State.get().vars[target.name] = target.value;
      const lft = ast.type === 'eq' ? evalSide(ast.left, target.value) : evalSide(ast, target.value);
      const rgt = ast.type === 'eq' ? evalSide(ast.right, target.value) : 0;
      solvResult = { varName: target.name, val: target.value, lft, rgt };
      exactOut = CG50.State.get().setup.inputOutput === 'Math';
      view = 'SOLV_OUT';
      CG50.State.save();
      render();
    } catch (e) {
      CG50.State.get().overlay = 'ERROR';
      CG50.State.get().overlayData = { title: e.calcMessage || 'Syntax ERROR', hint: 'Check equation syntax' };
      CG50.render();
    }
  }

  function handleKey(key) {
    if (view === 'HOME') {
      if (key === 'F1') { view = 'SIML_N'; render(); return true; }
      if (key === 'F2') { view = 'POLY_N'; render(); return true; }
      if (key === 'F3') { view = 'SOLV_EQ'; render(); return true; }
      return false;
    }
    if (view === 'SIML_N') {
      if (key === 'EXIT') { view = 'HOME'; render(); return true; }
      if (/^F[1-5]$/.test(key)) { initSiml(parseInt(key[1], 10) + 1); render(); return true; }
      if (/^[2-6]$/.test(key)) { initSiml(parseInt(key, 10)); render(); return true; }
      return true;
    }
    if (view === 'SIML_IN') {
      if (key === 'EXIT') { commitSiml(); view = 'HOME'; render(); return true; }
      if (key === 'F1') { runSimlSolve(); return true; }
      if (key === 'F2') { initSiml(simlN); render(); return true; }
      if (key === 'F3') { simlEditing = true; simlBuf = String(simlMat[simlR][simlC]); render(); return true; }
      if (key === 'UP') { commitSiml(); simlR = (simlR - 1 + simlN) % simlN; render(); return true; }
      if (key === 'DOWN') { commitSiml(); simlR = (simlR + 1) % simlN; render(); return true; }
      if (key === 'LEFT') { commitSiml(); simlC = (simlC - 1 + simlN + 1) % (simlN + 1); render(); return true; }
      if (key === 'RIGHT') { commitSiml(); simlC = (simlC + 1) % (simlN + 1); render(); return true; }
      if (key === 'DEL') { if (simlEditing) { simlBuf = simlBuf.slice(0, -1); render(); } return true; }
      if (key === 'AC') { simlEditing = false; simlBuf = ''; render(); return true; }
      if (key === 'EXE') {
        if (simlEditing) {
          commitSiml();
          simlC++;
          if (simlC > simlN) { simlC = 0; simlR = (simlR + 1) % simlN; }
          render();
        } else {
          runSimlSolve();
        }
        return true;
      }
      if (key === 'NEG') { insertText('-'); return true; }
      if (key === 'FRAC') { insertText('/'); return true; }
      if (typeof key === 'string' && key.length === 1) { insertText(key); return true; }
      return true;
    }
    if (view === 'SIML_OUT') {
      if (key === 'EXIT' || key === 'F1') { view = 'SIML_IN'; render(); return true; }
      if (key === 'S_D') { exactOut = !exactOut; render(); return true; }
      if (key === 'UP') { simlOutCursor = (simlOutCursor - 1 + simlN) % simlN; render(); return true; }
      if (key === 'DOWN') { simlOutCursor = (simlOutCursor + 1) % simlN; render(); return true; }
      return true;
    }
    if (view === 'POLY_N') {
      if (key === 'EXIT') { view = 'HOME'; render(); return true; }
      if (/^F[1-5]$/.test(key)) { initPoly(parseInt(key[1], 10) + 1); render(); return true; }
      if (/^[2-6]$/.test(key)) { initPoly(parseInt(key, 10)); render(); return true; }
      return true;
    }
    if (view === 'POLY_IN') {
      if (key === 'EXIT') { commitPoly(); view = 'HOME'; render(); return true; }
      if (key === 'F1') { runPolySolve(); return true; }
      if (key === 'F2') { initPoly(polyDeg); render(); return true; }
      if (key === 'F3') { polyEditing = true; polyBuf = String(polyCoef[polyC]); render(); return true; }
      if (key === 'LEFT') { commitPoly(); polyC = (polyC - 1 + polyDeg + 1) % (polyDeg + 1); render(); return true; }
      if (key === 'RIGHT') { commitPoly(); polyC = (polyC + 1) % (polyDeg + 1); render(); return true; }
      if (key === 'DEL') { if (polyEditing) { polyBuf = polyBuf.slice(0, -1); render(); } return true; }
      if (key === 'AC') { polyEditing = false; polyBuf = ''; render(); return true; }
      if (key === 'EXE') {
        if (polyEditing) { commitPoly(); polyC = (polyC + 1) % (polyDeg + 1); render(); }
        else runPolySolve();
        return true;
      }
      if (key === 'NEG') { insertText('-'); return true; }
      if (key === 'FRAC') { insertText('/'); return true; }
      if (typeof key === 'string' && key.length === 1) { insertText(key); return true; }
      return true;
    }
    if (view === 'POLY_OUT') {
      const count = (polyResult && polyResult.roots ? polyResult.roots.length : 0) + (polyResult && polyResult.vertex ? 2 : 0);
      if (key === 'EXIT' || key === 'F1') { view = 'POLY_IN'; render(); return true; }
      if (key === 'S_D') { exactOut = !exactOut; render(); return true; }
      if (key === 'UP' && count > 0) { polyOutCursor = (polyOutCursor - 1 + count) % count; render(); return true; }
      if (key === 'DOWN' && count > 0) { polyOutCursor = (polyOutCursor + 1) % count; render(); return true; }
      return true;
    }
    if (view === 'SOLV_EQ') {
      if (key === 'EXIT') { view = 'HOME'; render(); return true; }
      if (key === 'F2' || key === 'AC') { solvEq = ''; render(); return true; }
      if (key === 'DEL') { solvEq = solvEq.slice(0, -1); render(); return true; }
      if (key === 'EXE' || key === 'F1') {
        if (solvEq.trim()) { extractSolvVars(); view = 'SOLV_VARS'; render(); }
        return true;
      }
      if (key === 'NEG') { insertText('-'); return true; }
      if (key === 'XTHETA') { insertText('X'); return true; }
      if (key === 'FRAC') { insertText('/'); return true; }
      if (key === 'EXP10') { insertText('×10^'); return true; }
      const map = { 'sin': 'sin(', 'cos': 'cos(', 'tan': 'tan(', 'ln': 'ln(', 'log': 'log(', '√': '√(', 'x²': '²', '^': '^', 'π': 'π', '=': '=' };
      if (map[key]) { insertText(map[key]); return true; }
      if (typeof key === 'string' && key.length === 1) { insertText(key); return true; }
      return true;
    }
    if (view === 'SOLV_VARS') {
      const total = solvVars.length + 2;
      if (key === 'EXIT' || key === 'F1') { commitSolvVar(); view = 'SOLV_EQ'; render(); return true; }
      if (key === 'F6') { runSolv(); return true; }
      if (key === 'UP') { commitSolvVar(); solvCursor = (solvCursor - 1 + total) % total; render(); return true; }
      if (key === 'DOWN') { commitSolvVar(); solvCursor = (solvCursor + 1) % total; render(); return true; }
      if (key === 'DEL') { if (solvEditing) { solvBuf = solvBuf.slice(0, -1); render(); } return true; }
      if (key === 'AC') { solvEditing = false; solvBuf = ''; render(); return true; }
      if (key === 'EXE') {
        if (solvEditing) { commitSolvVar(); solvCursor = (solvCursor + 1) % total; render(); }
        else runSolv();
        return true;
      }
      if (key === 'NEG') { insertText('-'); return true; }
      if (key === 'FRAC') { insertText('/'); return true; }
      if (key === 'EXP10') { insertText('×10^'); return true; }
      if (typeof key === 'string' && key.length === 1) { insertText(key); return true; }
      return true;
    }
    if (view === 'SOLV_OUT') {
      if (key === 'EXIT' || key === 'F1' || key === 'EXE') { view = 'SOLV_VARS'; render(); return true; }
      if (key === 'S_D') { exactOut = !exactOut; render(); return true; }
      return true;
    }
    return false;
  }

  CG50.Apps.EQUA = {
    onEnter,
    render,
    handleKey,
    insertText
  };
})(window);
