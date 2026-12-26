/* ============================================================================
 * CASIO fx-CG50 Emulator - App 1: Run-Matrix (run-matrix.js)
 * Authentic Math I/O calculation screen (Image 4), S↔D exact/decimal toggle,
 * F1 JUMP / F2 DELETE / F3 ▶MAT/VCT (full Matrix & Vector editor) / F4 MATH,
 * and complete multi-page OPTN menus (LIST, MAT/VCT, CPLX, CALC, STAT, HYP,
 * PROB, NUM, ANGL, DIST).
 * ============================================================================ */
(function (global) {
  'use strict';

  const CG50 = (global.CG50 = global.CG50 || {});
  CG50.Apps = CG50.Apps || {};

  // Sub-views inside Run-Matrix: 'CALC' | 'MAT_LIST' | 'MAT_DIM' | 'MAT_EDIT' | 'MAT_INLINE_DIM'
  let view = 'CALC';
  let history = []; // { expr, result, exactMode: bool, isError?: bool }
  let editor = new CG50.MathEditor();
  let histNavIdx = -1; // -1 = editing current input; 0..history.length-1 = highlighted history item
  let lastResultExact = true;

  // Softkey menu stack for CALC view
  // null = default [JUMP, DELETE, ▶MAT/VCT, MATH]
  let menuPath = null;

  // Matrix / Vector editor state
  let matMode = 'Mat'; // 'Mat' | 'Vct'
  let matListCursor = 0; // 0..25 (A..Z)
  let matListScroll = 0;
  let editMatName = 'A';
  let dimRows = '2', dimCols = '2', dimField = 0;
  let editRow = 0, editCol = 0, editCellBuf = '', editCellActive = false;

  // Hardware-faithful fx-CG50 Run-Matrix F1-F4 & OPTN menu trees!
  const MENUS = {
    DEFAULT: [
      { label: 'JUMP', submenu: true },
      { label: 'DELETE', submenu: true },
      { label: '▶MAT/VCT', submenu: true },
      { label: 'MATH', submenu: true },
      null,
      null
    ],
    JUMP: ['TOP', 'BOTTOM', 'PAGEUP', 'PAGEDWN', null, null],
    DELETE: ['DEL-L', 'DEL-A', null, null, null, null],

    // F4 MATH (Page 1 & Page 2 — exact fx-CG50, NO SolveN/Solve here!)
    MATH_1: [{ label: 'MAT/VCT', submenu: true }, 'logab', 'Abs', 'd/dx', 'd²/dx²', { next: true }],
    MATH_2: ['∫dx', 'Σ(', null, null, null, { next: true }],
    MATH_MAT_1: ['2×2', '3×3', 'm×n', '2×1', '3×1', { next: true }],
    MATH_MAT_2: ['1×2', '1×3', null, null, null, { next: true }],

    // OPTN Top-Level (Page 1 & Page 2 — exact hardware F1..F5 slots!)
    OPTN_1: [
      { label: 'LIST', submenu: true },
      { label: 'MAT/VCT', submenu: true },
      { label: 'CPLX', submenu: true },
      { label: 'CALC', submenu: true },
      { label: 'STAT', submenu: true },
      { next: true }
    ],
    OPTN_2: [
      { label: 'CONVERT', submenu: true },
      { label: 'HYP', submenu: true },
      { label: 'PROB', submenu: true },
      { label: 'NUM', submenu: true },
      { label: 'ANGL', submenu: true },
      { next: true }
    ],

    // OPTN -> F1 LIST
    OPTN_LIST_1: ['List', 'L→M', 'Dim', 'Fill', 'Seq', { next: true }],
    OPTN_LIST_2: ['Min', 'Max', 'Mean', 'Med', 'Sum', { next: true }],
    OPTN_LIST_3: ['Prod', null, null, null, null, { next: true }],

    // OPTN -> F2 MAT/VCT (exact fx-CG50 order)
    OPTN_MAT_1: ['Mat', 'M→L', 'Det', 'Trn', 'Aug', { next: true }],
    OPTN_MAT_2: ['Iden', 'Dim', 'Fill', 'Ref', 'Rref', { next: true }],
    OPTN_MAT_3: ['Vct', 'DotP', 'CrossP', 'Angle', 'UnitV', { next: true }],
    OPTN_MAT_4: ['Norm', null, null, null, null, { next: true }],

    // OPTN -> F3 CPLX
    OPTN_CPLX_1: ['i', 'Abs', 'Arg', 'Conjg', 'ReP', { next: true }],
    OPTN_CPLX_2: ['ImP', '▶r∠θ', '▶a+bi', null, null, { next: true }],

    // OPTN -> F4 CALC (Image 6: logab at F4 on Page 2!)
    OPTN_CALC_1: ['Solve', 'd/dx', 'd²/dx²', '∫dx', 'SolveN', { next: true }],
    OPTN_CALC_2: ['FMin', 'FMax', 'Σ(', 'logab', null, { next: true }],

    // OPTN -> F5 STAT (DIST lives under OPTN -> STAT -> F3 DIST!)
    OPTN_STAT: ['x̂', 'ŷ', { label: 'DIST', submenu: true }, null, null, null],
    OPTN_DIST_1: [
      { label: 'NORM', submenu: true },
      { label: 't', submenu: true },
      { label: 'CHI', submenu: true },
      { label: 'F', submenu: true },
      { label: 'BINM', submenu: true },
      { next: true }
    ],
    OPTN_DIST_2: [
      { label: 'POIS', submenu: true },
      { label: 'GEO', submenu: true },
      { label: 'HYPR', submenu: true },
      null, null,
      { next: true }
    ],
    OPTN_DIST_NORM: ['Npd', 'Ncd', 'InvN', null, null, null],
    OPTN_DIST_BINM: ['Bpd', 'Bcd', 'InvB', null, null, null],
    OPTN_DIST_POIS: ['Ppd', 'Pcd', 'InvP', null, null, null],

    // OPTN -> F6 -> F1..F5
    OPTN_CONVERT: ['×2.54', '÷2.54', '×1.609', '÷1.609', null, null],
    OPTN_HYP: ['sinh', 'cosh', 'tanh', 'sinh⁻¹', 'cosh⁻¹', 'tanh⁻¹'],
    OPTN_PROB_1: ['x!', 'nPr', 'nCr', { label: 'RAND', submenu: true }, null, null],
    OPTN_RAND: ['Ran#', 'Int', 'Norm', 'Bin', null, null],
    OPTN_NUM_1: ['Abs', 'Int', 'Frac', 'Rnd', 'Intg', { next: true }],
    OPTN_NUM_2: ['GCD', 'LCM', 'MOD', null, null, { next: true }],
    OPTN_ANGL_1: ['°', 'r', 'g', '°\'"', '▶DMS', { next: true }],
    OPTN_ANGL_2: ['Pol(', 'Rec(', null, null, null, { next: true }]
  };

  function onEnter() {
    view = 'CALC';
    menuPath = null;
  }

  function insertText(txt, moveCursorBack = 0) {
    if (view === 'MAT_EDIT') {
      editCellActive = true;
      editCellBuf += txt;
      render();
      return;
    }
    if (view === 'MAT_DIM') {
      if (/^[0-9]$/.test(txt)) {
        if (dimField === 0) dimRows = (dimRows === '0' ? '' : dimRows) + txt;
        else dimCols = (dimCols === '0' ? '' : dimCols) + txt;
        render();
      }
      return;
    }
    // If input is empty and user presses binary operator (+, -, ×, ÷, ^, ²), auto-insert Ans like a real Casio!
    if (editor.isEmpty() && histNavIdx === -1 && history.length > 0 && ['+', '-', '×', '÷', '^', '²', '⁻¹', '!'].includes(txt)) {
      editor.insertText('Ans');
    }
    histNavIdx = -1;
    editor.insertText(txt);
    for (let k = 0; k < moveCursorBack; k++) editor.moveLeft();
    render();
  }

  function executeExpression() {
    const st = CG50.State.get();
    // If user highlighted a history line and hits EXE, copy it to input
    if (histNavIdx >= 0 && histNavIdx < history.length) {
      editor.setFromString(history[histNavIdx].expr);
      histNavIdx = -1;
      render();
      return;
    }
    const expr = editor.toString().trim();
    if (!expr) {
      // Pressing EXE on empty line repeats last calculation if available
      if (history.length > 0 && !history[history.length - 1].isError) {
        editor.setFromString(history[history.length - 1].expr);
        render();
      }
      return;
    }

    try {
      const env = CG50.State.getEvalEnv();
      const result = CG50.MathCore.evaluate(expr, env);
      st.ans = result;
      if (CG50.MathCore.isMatrix(result)) st.matrices.Ans = CG50.MathCore.matClone(result);
      lastResultExact = st.setup.inputOutput === 'Math';
      history.push({ expr, result, exactMode: lastResultExact, isError: false });
      if (history.length > 40) history.shift();
      editor.clear();
      histNavIdx = -1;
      CG50.State.save();
      if (result && result.__moreSolutions) {
        st.overlay = 'WARNING';
        st.overlayData = {
          title: 'WARNING!',
          lines: ['More solutions', 'may exist.', '', 'Press:[EXIT]']
        };
      }
    } catch (err) {
      const msg = err && err.calcMessage ? err.calcMessage : 'Syntax ERROR';
      st.overlay = 'ERROR';
      st.overlayData = { title: msg, hint: 'Press [EXIT] or [AC] to edit' };
    }
    CG50.render();
  }

  function render() {
    const LCD = CG50.LCD;
    const st = CG50.State.get();

    if (view === 'MAT_LIST') { renderMatList(); return; }
    if (view === 'MAT_DIM' || view === 'MAT_INLINE_DIM') { renderMatDim(); return; }
    if (view === 'MAT_EDIT') { renderMatEdit(); return; }

    LCD.renderStatusBar();
    const activeMenu = menuPath ? (MENUS[menuPath] || MENUS.DEFAULT) : MENUS.DEFAULT;
    LCD.renderSoftkeys(activeMenu);

    const isMath = st.setup.inputOutput === 'Math';
    let histHTML = '';
    history.forEach((item, idx) => {
      const sel = idx === histNavIdx ? ' rm-hist-sel' : '';
      const exprHTML = LCD.renderExprMathHTML(item.expr, isMath);
      const ansHTML = LCD.renderValueHTML(item.result, st.setup, item.exactMode);
      histHTML += `
        <div class="rm-entry${sel}" data-hidx="${idx}">
          <div class="rm-expr">${exprHTML}</div>
          <div class="rm-ans">${ansHTML}</div>
        </div>
      `;
    });

    // Current input line with live 2D Math I/O editor!
    const inputHTML = editor.isEmpty() && histNavIdx === -1
      ? `<span class="me-box me-box-active"><span class="me-caret"></span></span>`
      : editor.renderHTML(histNavIdx === -1, isMath);

    const body = LCD.setBody(`
      <div class="rm-screen" id="rm-scroll">
        ${histHTML}
        <div class="rm-input-line${histNavIdx === -1 ? ' rm-active' : ''}">
          ${inputHTML}
        </div>
      </div>
    `);

    const sc = body.querySelector('#rm-scroll');
    if (sc) {
      if (histNavIdx === -1) sc.scrollTop = sc.scrollHeight;
      else {
        const selEl = sc.querySelector('.rm-hist-sel');
        if (selEl) selEl.scrollIntoView({ block: 'nearest' });
      }
    }
    body.querySelectorAll('.rm-entry').forEach(el => {
      el.addEventListener('click', () => {
        const idx = parseInt(el.dataset.hidx, 10);
        editor.setFromString(history[idx].expr);
        histNavIdx = -1;
        render();
      });
    });
  }

  // ---------- Matrix / Vector Editor Views ----------
  function getMatStore() {
    const st = CG50.State.get();
    return matMode === 'Vct' ? st.vectors : st.matrices;
  }

  function renderMatList() {
    const LCD = CG50.LCD;
    const store = getMatStore();
    const label = matMode === 'Vct' ? 'Vector' : 'Matrix';
    LCD.renderStatusBar({ centerTitle: `${label} Editor` });
    const vis = 7;
    if (matListCursor < matListScroll) matListScroll = matListCursor;
    if (matListCursor >= matListScroll + vis) matListScroll = matListCursor - vis + 1;

    let rowsHTML = '';
    for (let i = matListScroll; i < Math.min(26, matListScroll + vis); i++) {
      const letter = String.fromCharCode(65 + i);
      const m = store[letter];
      const dimStr = m ? `${m.rows}×${m.cols}` : 'None';
      const sel = i === matListCursor ? ' is-selected' : '';
      rowsHTML += `<div class="cg-row${sel}" data-midx="${i}"><span>${matMode} ${letter}</span><span>:${dimStr}</span></div>`;
    }
    const body = LCD.setBody(`<div class="cg-list">${rowsHTML}</div>`);
    body.querySelectorAll('.cg-row').forEach(el => {
      el.addEventListener('click', () => {
        const idx = parseInt(el.dataset.midx, 10);
        if (idx === matListCursor) openSelectedMat();
        else { matListCursor = idx; renderMatList(); }
      });
    });
    LCD.renderSoftkeys(['EDIT', 'DEL', 'DEL-A', 'DIM', null, matMode === 'Mat' ? 'M↔V' : 'V↔M']);
  }

  function openSelectedMat() {
    editMatName = String.fromCharCode(65 + matListCursor);
    const store = getMatStore();
    if (!store[editMatName]) {
      dimRows = matMode === 'Vct' ? '1' : '2';
      dimCols = matMode === 'Vct' ? '3' : '2';
      dimField = matMode === 'Vct' ? 1 : 0;
      view = 'MAT_DIM';
    } else {
      editRow = 0; editCol = 0; editCellActive = false; editCellBuf = '';
      view = 'MAT_EDIT';
    }
    render();
  }

  function renderMatDim() {
    const LCD = CG50.LCD;
    const isInline = view === 'MAT_INLINE_DIM';
    LCD.renderStatusBar({ centerTitle: isInline ? 'Matrix m × n' : `${matMode} ${editMatName} Dimension` });
    LCD.setBody(`
      <div class="cg-form">
        <div class="cg-form-title">${isInline ? 'Insert m × n Matrix' : `Set ${matMode} ${editMatName} Size`}</div>
        <div class="cg-row${dimField === 0 ? ' is-selected' : ''}"><span>m (Rows)</span><span>: ${dimRows}</span></div>
        <div class="cg-row${dimField === 1 ? ' is-selected' : ''}"><span>n (Cols)</span><span>: ${dimCols}</span></div>
        <div class="cg-hint">Enter 1..6 and press [EXE]</div>
      </div>
    `);
    LCD.renderSoftkeys(['OK', null, null, null, null, 'EXIT']);
  }

  function renderMatEdit() {
    const LCD = CG50.LCD;
    const st = CG50.State.get();
    const m = getMatStore()[editMatName];
    if (!m) { view = 'MAT_LIST'; render(); return; }
    LCD.renderStatusBar({ centerTitle: `${matMode} ${editMatName} (${m.rows}×${m.cols})` });

    const maxColsVis = Math.min(4, m.cols);
    const colStart = Math.max(0, Math.min(editCol - maxColsVis + 1, m.cols - maxColsVis));
    const maxRowsVis = Math.min(5, m.rows);
    const rowStart = Math.max(0, Math.min(editRow - maxRowsVis + 1, m.rows - maxRowsVis));

    let hdr = '<th class="cg-th-idx"></th>';
    for (let c = colStart; c < colStart + maxColsVis; c++) hdr += `<th>${c + 1}</th>`;
    let trs = '';
    for (let r = rowStart; r < rowStart + maxRowsVis; r++) {
      trs += `<tr><td class="cg-td-idx">${r + 1}</td>`;
      for (let c = colStart; c < colStart + maxColsVis; c++) {
        const sel = (r === editRow && c === editCol) ? ' cg-cell-sel' : '';
        const disp = (r === editRow && c === editCol && editCellActive)
          ? editCellBuf + '▏'
          : CG50.MathCore.formatReal(m.data[r][c], st.setup);
        trs += `<td class="cg-cell${sel}" data-r="${r}" data-c="${c}">${LCD.escapeHTML(disp)}</td>`;
      }
      trs += '</tr>';
    }

    const curVal = m.data[editRow][editCol];
    const body = LCD.setBody(`
      <div class="cg-sheet-wrap">
        <table class="cg-sheet"><thead><tr>${hdr}</tr></thead><tbody>${trs}</tbody></table>
        <div class="cg-cell-bar">[${editRow + 1},${editCol + 1}] = ${LCD.escapeHTML(editCellActive ? editCellBuf : String(curVal))}</div>
      </div>
    `);
    body.querySelectorAll('td.cg-cell').forEach(td => {
      td.addEventListener('click', () => {
        commitMatCell();
        editRow = parseInt(td.dataset.r, 10);
        editCol = parseInt(td.dataset.c, 10);
        renderMatEdit();
      });
    });
    LCD.renderSoftkeys(['ROW+', 'COL+', 'ROW-', 'COL-', 'ZERO', 'DONE']);
  }

  function commitMatCell() {
    if (!editCellActive) return;
    const m = getMatStore()[editMatName];
    if (m && editCellBuf.trim() !== '') {
      try {
        const val = CG50.MathCore.toReal(CG50.MathCore.evaluate(editCellBuf, CG50.State.getEvalEnv()));
        m.data[editRow][editCol] = val;
        CG50.State.save();
      } catch { /* keep previous */ }
    }
    editCellActive = false;
    editCellBuf = '';
  }

  // ---------- Softkey Dispatch ----------
  function handleFKey(fk) {
    const idx = parseInt(fk[1], 10) - 1;
    const st = CG50.State.get();

    if (view === 'MAT_LIST') {
      const letter = String.fromCharCode(65 + matListCursor);
      const store = getMatStore();
      if (fk === 'F1') { openSelectedMat(); return true; }
      if (fk === 'F2') { delete store[letter]; CG50.State.save(); render(); return true; }
      if (fk === 'F3') { Object.keys(store).forEach(k => delete store[k]); CG50.State.save(); render(); return true; }
      if (fk === 'F4') {
        editMatName = letter;
        const m = store[letter];
        dimRows = m ? String(m.rows) : (matMode === 'Vct' ? '1' : '2');
        dimCols = m ? String(m.cols) : (matMode === 'Vct' ? '3' : '2');
        dimField = 0;
        view = 'MAT_DIM';
        render();
        return true;
      }
      if (fk === 'F6') { matMode = matMode === 'Mat' ? 'Vct' : 'Mat'; render(); return true; }
      return true;
    }

    if (view === 'MAT_DIM' || view === 'MAT_INLINE_DIM') {
      if (fk === 'F1') { confirmMatDim(); return true; }
      if (fk === 'F6') { view = view === 'MAT_INLINE_DIM' ? 'CALC' : 'MAT_LIST'; render(); return true; }
      return true;
    }

    if (view === 'MAT_EDIT') {
      const m = getMatStore()[editMatName];
      commitMatCell();
      if (fk === 'F1' && m.rows < 9) { m.rows++; m.data.push(new Array(m.cols).fill(0)); CG50.State.save(); render(); return true; }
      if (fk === 'F2' && m.cols < 9) { m.cols++; m.data.forEach(r => r.push(0)); CG50.State.save(); render(); return true; }
      if (fk === 'F3' && m.rows > 1) { m.rows--; m.data.pop(); editRow = Math.min(editRow, m.rows - 1); CG50.State.save(); render(); return true; }
      if (fk === 'F4' && m.cols > 1) { m.cols--; m.data.forEach(r => r.pop()); editCol = Math.min(editCol, m.cols - 1); CG50.State.save(); render(); return true; }
      if (fk === 'F5') { m.data.forEach(r => r.fill(0)); CG50.State.save(); render(); return true; }
      if (fk === 'F6') { view = 'MAT_LIST'; render(); return true; }
      return true;
    }

    // CALC view softkey menus
    const cur = menuPath || 'DEFAULT';
    if (cur === 'DEFAULT') {
      if (fk === 'F1') { menuPath = 'JUMP'; render(); return true; }
      if (fk === 'F2') { menuPath = 'DELETE'; render(); return true; }
      if (fk === 'F3') { view = 'MAT_LIST'; render(); return true; }
      if (fk === 'F4') { menuPath = 'MATH_1'; render(); return true; }
      return false;
    }
    if (cur === 'JUMP') {
      if (fk === 'F1' && history.length) { histNavIdx = 0; render(); return true; }
      if (fk === 'F2') { histNavIdx = -1; render(); return true; }
      if (fk === 'F3' && history.length) { histNavIdx = Math.max(0, (histNavIdx === -1 ? history.length : histNavIdx) - 3); render(); return true; }
      if (fk === 'F4') { histNavIdx = histNavIdx === -1 ? -1 : Math.min(history.length - 1, histNavIdx + 3); render(); return true; }
      return true;
    }
    if (cur === 'DELETE') {
      if (fk === 'F1') {
        if (histNavIdx >= 0) { history.splice(histNavIdx, 1); histNavIdx = -1; }
        else { editor.clear(); }
        menuPath = null; render(); return true;
      }
      if (fk === 'F2') { history = []; editor.clear(); histNavIdx = -1; menuPath = null; render(); return true; }
      return true;
    }
    if (cur === 'MATH_1') {
      if (fk === 'F1') { menuPath = 'MATH_MAT_1'; render(); return true; }
      if (fk === 'F2') { insertText('logab(,)', 2); return true; }
      if (fk === 'F3') { insertText('Abs()', 1); return true; }
      if (fk === 'F4') { insertText('d/dx(,)', 2); return true; }
      if (fk === 'F5') { insertText('d²/dx²(,)', 2); return true; }
      if (fk === 'F6') { menuPath = 'MATH_2'; render(); return true; }
    }
    if (cur === 'MATH_2') {
      if (fk === 'F1') { insertText('∫(,,)', 3); return true; }
      if (fk === 'F2') { insertText('Σ(,x,,)', 5); return true; }
      if (fk === 'F6') { menuPath = 'MATH_1'; render(); return true; }
      return true;
    }
    if (cur === 'MATH_MAT_1') {
      if (fk === 'F1') { editor.insertMatrix(2, 2); menuPath = null; render(); return true; }
      if (fk === 'F2') { editor.insertMatrix(3, 3); menuPath = null; render(); return true; }
      if (fk === 'F3') { dimRows = '2'; dimCols = '3'; dimField = 0; view = 'MAT_INLINE_DIM'; render(); return true; }
      if (fk === 'F4') { editor.insertMatrix(2, 1); menuPath = null; render(); return true; }
      if (fk === 'F5') { editor.insertMatrix(3, 1); menuPath = null; render(); return true; }
      if (fk === 'F6') { menuPath = 'MATH_MAT_2'; render(); return true; }
      return true;
    }
    if (cur === 'MATH_MAT_2') {
      if (fk === 'F1') { editor.insertMatrix(1, 2); menuPath = null; render(); return true; }
      if (fk === 'F2') { editor.insertMatrix(1, 3); menuPath = null; render(); return true; }
      if (fk === 'F6') { menuPath = 'MATH_MAT_1'; render(); return true; }
      return true;
    }
    if (cur === 'OPTN_1') {
      const map = ['OPTN_LIST_1', 'OPTN_MAT_1', 'OPTN_CPLX_1', 'OPTN_CALC_1', 'OPTN_STAT', 'OPTN_2'];
      if (map[idx]) { menuPath = map[idx]; render(); return true; }
    }
    if (cur === 'OPTN_2') {
      const map = ['OPTN_CONVERT', 'OPTN_HYP', 'OPTN_PROB_1', 'OPTN_NUM_1', 'OPTN_ANGL_1', 'OPTN_1'];
      if (map[idx]) { menuPath = map[idx]; render(); return true; }
    }
    if (cur === 'OPTN_LIST_1') {
      if (fk === 'F6') { menuPath = 'OPTN_LIST_2'; render(); return true; }
      const ins = ['List ', null, 'Dim ', 'Fill(', 'Seq(,x,,,)'];
      if (ins[idx]) insertText(ins[idx], ins[idx].includes('Seq') ? 5 : 0);
      return true;
    }
    if (cur === 'OPTN_LIST_2') {
      if (fk === 'F6') { menuPath = 'OPTN_LIST_3'; render(); return true; }
      const ins = ['Min(', 'Max(', 'Mean(', 'Median(', 'Sum('];
      if (ins[idx]) insertText(ins[idx]);
      return true;
    }
    if (cur === 'OPTN_LIST_3') {
      if (fk === 'F6') { menuPath = 'OPTN_LIST_1'; render(); return true; }
      if (fk === 'F1') insertText('Prod(');
      return true;
    }
    if (cur === 'OPTN_MAT_1') {
      if (fk === 'F6') { menuPath = 'OPTN_MAT_2'; render(); return true; }
      const ins = ['Mat ', null, 'Det ', 'Trn ', 'Augment(,)'];
      if (ins[idx]) insertText(ins[idx], ins[idx].endsWith(',)') ? 2 : 0);
      return true;
    }
    if (cur === 'OPTN_MAT_2') {
      if (fk === 'F6') { menuPath = 'OPTN_MAT_3'; render(); return true; }
      const ins = ['Identity ', 'Dim ', 'Fill(', 'Ref ', 'Rref '];
      if (ins[idx]) insertText(ins[idx]);
      return true;
    }
    if (cur === 'OPTN_MAT_3') {
      if (fk === 'F6') { menuPath = 'OPTN_MAT_4'; render(); return true; }
      const ins = ['Vct ', 'DotP(,)', 'CrossP(,)', 'Angle(,)', 'UnitV('];
      if (ins[idx]) insertText(ins[idx], ins[idx].endsWith(',)') ? 2 : 0);
      return true;
    }
    if (cur === 'OPTN_MAT_4') {
      if (fk === 'F6') { menuPath = 'OPTN_MAT_1'; render(); return true; }
      if (fk === 'F1') insertText('Norm(');
      return true;
    }
    if (cur === 'OPTN_CPLX_1') {
      if (fk === 'F6') { menuPath = 'OPTN_CPLX_2'; render(); return true; }
      const ins = ['i', 'Abs(', 'Arg(', 'Conjg(', 'ReP '];
      if (ins[idx]) insertText(ins[idx]);
      return true;
    }
    if (cur === 'OPTN_CPLX_2') {
      if (fk === 'F6') { menuPath = 'OPTN_CPLX_1'; render(); return true; }
      const ins = ['ImP ', '▶r∠θ', '▶a+bi'];
      if (ins[idx]) insertText(ins[idx]);
      return true;
    }
    if (cur === 'OPTN_CALC_1') {
      if (fk === 'F6') { menuPath = 'OPTN_CALC_2'; render(); return true; }
      const ins = [['Solve(', 0], ['d/dx(,)', 2], ['d²/dx²(,)', 2], ['∫(,,)', 3], ['SolveN(', 0]];
      if (ins[idx]) insertText(ins[idx][0], ins[idx][1]);
      return true;
    }
    if (cur === 'OPTN_CALC_2') {
      if (fk === 'F6') { menuPath = 'OPTN_CALC_1'; render(); return true; }
      const ins = [['FMin(,,)', 3], ['FMax(,,)', 3], ['Σ(,x,,)', 5], ['logab(,)', 2]];
      if (ins[idx]) insertText(ins[idx][0], ins[idx][1]);
      return true;
    }
    if (cur === 'OPTN_STAT') {
      if (fk === 'F3') { menuPath = 'OPTN_DIST_1'; render(); return true; }
      return true;
    }
    if (cur === 'OPTN_DIST_1') {
      if (fk === 'F1') { menuPath = 'OPTN_DIST_NORM'; render(); return true; }
      if (fk === 'F5') { menuPath = 'OPTN_DIST_BINM'; render(); return true; }
      if (fk === 'F6') { menuPath = 'OPTN_DIST_2'; render(); return true; }
      return true;
    }
    if (cur === 'OPTN_DIST_2') {
      if (fk === 'F1') { menuPath = 'OPTN_DIST_POIS'; render(); return true; }
      if (fk === 'F6') { menuPath = 'OPTN_DIST_1'; render(); return true; }
      return true;
    }
    if (cur === 'OPTN_DIST_NORM') { const ins = ['Npd(', 'Ncd(', 'InvN(']; if (ins[idx]) insertText(ins[idx]); return true; }
    if (cur === 'OPTN_DIST_BINM') { const ins = ['Bpd(', 'Bcd(', 'InvB(']; if (ins[idx]) insertText(ins[idx]); return true; }
    if (cur === 'OPTN_DIST_POIS') { const ins = ['Ppd(', 'Pcd(', 'InvP(']; if (ins[idx]) insertText(ins[idx]); return true; }
    if (cur === 'OPTN_CONVERT') {
      const ins = ['×2.54', '÷2.54', '×1.609344', '÷1.609344'];
      if (ins[idx]) insertText(ins[idx]);
      return true;
    }
    if (cur === 'OPTN_HYP') {
      const ins = ['sinh(', 'cosh(', 'tanh(', 'sinh⁻¹(', 'cosh⁻¹(', 'tanh⁻¹('];
      if (ins[idx]) insertText(ins[idx]);
      return true;
    }
    if (cur === 'OPTN_PROB_1') {
      if (fk === 'F4') { menuPath = 'OPTN_RAND'; render(); return true; }
      const ins = ['!', 'nPr', 'nCr'];
      if (ins[idx]) insertText(ins[idx]);
      return true;
    }
    if (cur === 'OPTN_RAND') {
      const ins = ['Ran#', 'RanInt#(,)', 'RanNorm#(,)', 'RanBin#(,)'];
      if (ins[idx]) insertText(ins[idx], ins[idx].endsWith(',)') ? 2 : 0);
      return true;
    }
    if (cur === 'OPTN_NUM_1') {
      if (fk === 'F6') { menuPath = 'OPTN_NUM_2'; render(); return true; }
      const ins = ['Abs(', 'Int ', 'Frac ', 'Rnd(', 'Intg '];
      if (ins[idx]) insertText(ins[idx]);
      return true;
    }
    if (cur === 'OPTN_NUM_2') {
      if (fk === 'F6') { menuPath = 'OPTN_NUM_1'; render(); return true; }
      const ins = ['GCD(,)', 'LCM(,)', 'MOD(,)'];
      if (ins[idx]) insertText(ins[idx], 2);
      return true;
    }
    if (cur === 'OPTN_ANGL_1') {
      if (fk === 'F6') { menuPath = 'OPTN_ANGL_2'; render(); return true; }
      const ins = ['°', null, null, '°', '▶DMS'];
      if (ins[idx]) insertText(ins[idx]);
      return true;
    }
    if (cur === 'OPTN_ANGL_2') {
      if (fk === 'F6') { menuPath = 'OPTN_ANGL_1'; render(); return true; }
      const ins = ['Pol(,)', 'Rec(,)'];
      if (ins[idx]) insertText(ins[idx], 2);
      return true;
    }
    return false;
  }

  function confirmMatDim() {
    const maxD = view === 'MAT_INLINE_DIM' ? 6 : 9;
    const r = Math.max(1, Math.min(maxD, parseInt(dimRows, 10) || 2));
    const c = Math.max(1, Math.min(maxD, parseInt(dimCols, 10) || 2));
    if (view === 'MAT_INLINE_DIM') {
      view = 'CALC';
      menuPath = null;
      editor.insertMatrix(r, c);
      render();
      return;
    }
    const store = getMatStore();
    const old = store[editMatName];
    const m = CG50.MathCore.Mat(r, c);
    if (old) {
      for (let i = 0; i < Math.min(r, old.rows); i++) {
        for (let j = 0; j < Math.min(c, old.cols); j++) m.data[i][j] = old.data[i][j];
      }
    }
    store[editMatName] = m;
    CG50.State.save();
    editRow = 0; editCol = 0; editCellActive = false; editCellBuf = '';
    view = 'MAT_EDIT';
    render();
  }

  function handleKey(key) {
    const st = CG50.State.get();

    if (/^F[1-6]$/.test(key)) return handleFKey(key);

    // Matrix/Vector sub-views
    if (view === 'MAT_LIST') {
      if (key === 'EXIT') { view = 'CALC'; render(); return true; }
      if (key === 'UP') { matListCursor = (matListCursor + 25) % 26; render(); return true; }
      if (key === 'DOWN') { matListCursor = (matListCursor + 1) % 26; render(); return true; }
      if (key === 'EXE') { openSelectedMat(); return true; }
      if (/^[A-Z]$/.test(key)) { matListCursor = key.charCodeAt(0) - 65; render(); return true; }
      return true;
    }

    if (view === 'MAT_DIM' || view === 'MAT_INLINE_DIM') {
      if (key === 'EXIT') { view = view === 'MAT_INLINE_DIM' ? 'CALC' : 'MAT_LIST'; render(); return true; }
      if (key === 'UP' || key === 'DOWN') { dimField = 1 - dimField; render(); return true; }
      if (key === 'DEL') {
        if (dimField === 0) dimRows = dimRows.slice(0, -1) || '1';
        else dimCols = dimCols.slice(0, -1) || '1';
        render(); return true;
      }
      if (key === 'EXE') {
        if (dimField === 0 && (view === 'MAT_INLINE_DIM' || matMode === 'Mat')) { dimField = 1; render(); }
        else confirmMatDim();
        return true;
      }
      if (/^[0-9]$/.test(key)) {
        if (dimField === 0) dimRows = key;
        else dimCols = key;
        render(); return true;
      }
      return true;
    }

    if (view === 'MAT_EDIT') {
      const m = getMatStore()[editMatName];
      if (key === 'EXIT') { commitMatCell(); view = 'MAT_LIST'; render(); return true; }
      if (key === 'AC') { editCellActive = false; editCellBuf = ''; render(); return true; }
      if (key === 'DEL') {
        if (editCellActive) { editCellBuf = editCellBuf.slice(0, -1); render(); }
        return true;
      }
      if (key === 'UP') { commitMatCell(); editRow = (editRow - 1 + m.rows) % m.rows; render(); return true; }
      if (key === 'DOWN') { commitMatCell(); editRow = (editRow + 1) % m.rows; render(); return true; }
      if (key === 'LEFT') { commitMatCell(); editCol = (editCol - 1 + m.cols) % m.cols; render(); return true; }
      if (key === 'RIGHT') { commitMatCell(); editCol = (editCol + 1) % m.cols; render(); return true; }
      if (key === 'EXE') {
        commitMatCell();
        editCol++;
        if (editCol >= m.cols) { editCol = 0; editRow = (editRow + 1) % m.rows; }
        render(); return true;
      }
      if (key === 'NEG') { insertText('-'); return true; }
      if (typeof key === 'string' && key.length <= 6) { insertText(key); return true; }
      return true;
    }

    // CALC view keys
    if (key === 'OPTN') {
      menuPath = (menuPath && menuPath.startsWith('OPTN')) ? null : 'OPTN_1';
      render(); return true;
    }
    if (key === 'EXIT') {
      if (menuPath) {
        if (menuPath === 'MATH_MAT_1' || menuPath === 'MATH_MAT_2') menuPath = 'MATH_1';
        else if (menuPath === 'OPTN_RAND') menuPath = 'OPTN_PROB_1';
        else if (menuPath.startsWith('OPTN_DIST_')) menuPath = (menuPath === 'OPTN_DIST_1' || menuPath === 'OPTN_DIST_2') ? 'OPTN_STAT' : 'OPTN_DIST_1';
        else if (menuPath.startsWith('OPTN_') && menuPath !== 'OPTN_1' && menuPath !== 'OPTN_2') menuPath = 'OPTN_1';
        else menuPath = null;
        render();
      }
      return true;
    }
    if (key === 'AC') {
      editor.clear(); histNavIdx = -1;
      render(); return true;
    }
    if (key === 'DEL') {
      if (histNavIdx === -1) { editor.backspace(); render(); }
      return true;
    }
    if (key === 'LEFT') {
      if (histNavIdx !== -1) {
        editor.setFromString(history[histNavIdx].expr); histNavIdx = -1;
      } else { editor.moveLeft(); }
      render(); return true;
    }
    if (key === 'RIGHT') {
      if (histNavIdx !== -1) {
        editor.setFromString(history[histNavIdx].expr); editor.path = []; editor.index = 0; histNavIdx = -1;
      } else { editor.moveRight(); }
      render(); return true;
    }
    if (key === 'UP') {
      if (histNavIdx === -1 && editor.moveUp()) { render(); return true; }
      if (history.length > 0) {
        histNavIdx = histNavIdx === -1 ? history.length - 1 : Math.max(0, histNavIdx - 1);
        render();
      }
      return true;
    }
    if (key === 'DOWN') {
      if (histNavIdx === -1 && editor.moveDown()) { render(); return true; }
      if (histNavIdx !== -1) {
        histNavIdx++;
        if (histNavIdx >= history.length) histNavIdx = -1;
        render();
      }
      return true;
    }
    if (key === 'S_D') {
      // Toggle exact symbolic vs decimal on last or highlighted history entry!
      const idx = histNavIdx >= 0 ? histNavIdx : history.length - 1;
      if (idx >= 0 && history[idx]) {
        history[idx].exactMode = !history[idx].exactMode;
        render();
      }
      return true;
    }
    if (key === 'MIX_FRAC_TOGGLE') {
      st.setup.fracResult = st.setup.fracResult === 'd/c' ? 'ab/c' : 'd/c';
      CG50.State.save();
      render();
      return true;
    }
    if (key === 'EXE') { executeExpression(); return true; }
    if (key === 'NEG') { insertText('-'); return true; }
    if (key === 'XTHETA') { insertText('x'); return true; }
    if (key === 'FRAC') {
      histNavIdx = -1;
      if (st.setup.inputOutput === 'Math') editor.insertFrac();
      else editor.insertText('/');
      render(); return true;
    }
    if (key === 'MIXFRAC') {
      histNavIdx = -1;
      if (st.setup.inputOutput === 'Math') editor.insertMixFrac();
      else editor.insertText('⌟');
      render(); return true;
    }
    if (key === '√') {
      histNavIdx = -1;
      if (st.setup.inputOutput === 'Math') editor.insertRoot(false);
      else editor.insertText('√(');
      render(); return true;
    }
    if (key === '∛') {
      histNavIdx = -1;
      if (st.setup.inputOutput === 'Math') editor.insertRoot(true);
      else editor.insertText('∛(');
      render(); return true;
    }
    if (key === '^') {
      histNavIdx = -1;
      if (editor.isEmpty() && history.length > 0) editor.insertText('Ans');
      if (st.setup.inputOutput === 'Math') editor.insertPow();
      else editor.insertText('^');
      render(); return true;
    }
    if (key === 'x²') {
      histNavIdx = -1;
      if (editor.isEmpty() && history.length > 0) editor.insertText('Ans');
      if (st.setup.inputOutput === 'Math') editor.insertPow('2');
      else editor.insertText('²');
      render(); return true;
    }
    if (key === 'EXP10') { insertText('×10^'); return true; }

    // Direct token inserts (authentic fx-CG50: sin/cos/tan/ln/log insert trailing space, no forced '(')
    const directTokens = {
      'log': ['log ', 0], '10^': ['10^(', 0], 'ln': ['ln ', 0], 'e^': ['e^(', 0],
      'sin': ['sin ', 0], 'sin⁻¹': ['sin⁻¹ ', 0], 'cos': ['cos ', 0], 'cos⁻¹': ['cos⁻¹ ', 0],
      'tan': ['tan ', 0], 'tan⁻¹': ['tan⁻¹ ', 0],
      'x⁻¹': ['⁻¹', 0], 'ˣ√': ['ˣ√', 0],
      'Ans': ['Ans', 0], 'π': ['π', 0], 'i': ['i', 0], '→': ['→', 0], '=': ['=', 0],
      'List': ['List ', 0], 'Mat': ['Mat ', 0], '∠': ['∠', 0]
    };
    if (directTokens[key]) {
      insertText(directTokens[key][0], directTokens[key][1]);
      return true;
    }
    if (typeof key === 'string' && key.length === 1) {
      insertText(key);
      return true;
    }
    return false;
  }

  CG50.Apps.RUN = {
    onEnter,
    render,
    handleKey,
    insertText
  };
})(window);
