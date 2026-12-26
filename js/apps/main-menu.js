/* ============================================================================
 * CASIO fx-CG50 Emulator - Main Menu, SET UP, CATALOG & VARS (main-menu.js)
 * Exact 18-icon 2-page Main Menu (Images 2 & 3), SHIFT+MENU SET UP screen,
 * SHIFT+4 CATALOG browser, and VARS quick-recall menu.
 * ============================================================================ */
(function (global) {
  'use strict';

  const CG50 = (global.CG50 = global.CG50 || {});
  CG50.Apps = CG50.Apps || {};

  const MENU_ITEMS = [
    // Page 1 (Image 2)
    { key: '1', id: 'RUN', label: 'Run-Matrix', color: '#cf483e', implemented: true,
      icon: `<svg viewBox="0 0 48 30"><text x="6" y="13" fill="#fff" font-family="Arial,sans-serif" font-size="11" font-weight="700">×÷</text><text x="6" y="25" fill="#fff" font-family="Arial,sans-serif" font-size="11" font-weight="700">+−</text><rect x="24" y="11" width="16" height="15" rx="1" fill="none" stroke="#fff" stroke-width="1.5"/><rect x="27" y="14" width="4" height="4" fill="#fff"/><rect x="33" y="14" width="4" height="4" fill="#fff"/><rect x="27" y="20" width="4" height="4" fill="#fff"/><rect x="33" y="20" width="4" height="4" fill="#fff"/></svg>` },
    { key: '2', id: 'STAT', label: 'Statistics', color: '#58a89f', implemented: true,
      icon: `<svg viewBox="0 0 48 30"><circle cx="17" cy="15" r="9" fill="none" stroke="#fff" stroke-width="1.8"/><path d="M17 15 L17 6 M17 15 L24 20 M17 15 L10 19" stroke="#fff" stroke-width="1.5"/><rect x="29" y="16" width="4" height="10" fill="#fff"/><rect x="35" y="10" width="4" height="16" fill="#fff"/><rect x="41" y="19" width="3" height="7" fill="#fff"/></svg>` },
    { key: '3', id: 'EACT', label: 'eActivity', color: '#c458b8', implemented: false,
      icon: `<svg viewBox="0 0 48 30"><circle cx="16" cy="9" r="3.5" fill="#fff"/><path d="M11 26 L11 16 Q16 13 21 16 L21 26 Z" fill="#fff"/><rect x="24" y="6" width="17" height="16" fill="none" stroke="#fff" stroke-width="1.6"/><path d="M26 19 Q32 7 39 19" fill="none" stroke="#fff" stroke-width="1.5"/></svg>` },
    { key: '4', id: 'SPRD', label: 'Spreadsheet', color: '#6eb072', implemented: false,
      icon: `<svg viewBox="0 0 48 30"><rect x="10" y="5" width="28" height="20" fill="none" stroke="#fff" stroke-width="1.6"/><line x1="10" y1="11" x2="38" y2="11" stroke="#fff" stroke-width="1.4"/><line x1="10" y1="16" x2="38" y2="16" stroke="#fff" stroke-width="1.2"/><line x1="10" y1="21" x2="38" y2="21" stroke="#fff" stroke-width="1.2"/><line x1="19" y1="5" x2="19" y2="25" stroke="#fff" stroke-width="1.4"/><line x1="29" y1="5" x2="29" y2="25" stroke="#fff" stroke-width="1.2"/></svg>` },
    { key: '5', id: 'GRAPH', label: 'Graph', color: '#3b69d4', implemented: true,
      icon: `<svg viewBox="0 0 48 30"><rect x="10" y="5" width="28" height="20" fill="none" stroke="#fff" stroke-width="1.5"/><line x1="10" y1="15" x2="38" y2="15" stroke="#fff" stroke-width="1"/><line x1="24" y1="5" x2="24" y2="25" stroke="#fff" stroke-width="1"/><path d="M12 22 C16 6, 22 6, 24 15 C26 24, 32 24, 36 8" fill="none" stroke="#fff" stroke-width="1.8"/></svg>` },
    { key: '6', id: 'DYNA', label: 'Dyna Graph', color: '#39a0e8', implemented: false,
      icon: `<svg viewBox="0 0 48 30"><rect x="10" y="5" width="28" height="20" fill="none" stroke="#fff" stroke-width="1.5"/><path d="M13 7 Q24 28 35 7" fill="none" stroke="#fff" stroke-width="1.4"/><path d="M17 7 Q24 24 31 7" fill="none" stroke="#fff" stroke-width="1.4"/><path d="M20 7 Q24 20 28 7" fill="none" stroke="#fff" stroke-width="1.4"/></svg>` },
    { key: '7', id: 'TABLE', label: 'Table', color: '#5a7ce0', implemented: true,
      icon: `<svg viewBox="0 0 54 30"><text x="12" y="9" fill="#fff" font-family="Arial,sans-serif" font-size="7.5" font-weight="700" text-anchor="middle">X</text><text x="24" y="9" fill="#fff" font-family="Arial,sans-serif" font-size="7.5" font-weight="700" text-anchor="middle">Y1</text><text x="36" y="9" fill="#fff" font-family="Arial,sans-serif" font-size="7.5" font-weight="700" text-anchor="middle">Y2</text><line x1="9" y1="10.5" x2="41" y2="10.5" stroke="#fff" stroke-width="0.9"/><path d="M9.5 12 H7 V27 H9.5" fill="none" stroke="#fff" stroke-width="1.4"/><path d="M40.5 12 H43 V27 H40.5" fill="none" stroke="#fff" stroke-width="1.4"/><text x="12" y="18.5" fill="#fff" font-family="Arial,sans-serif" font-size="8" font-weight="700" text-anchor="middle">1</text><text x="24" y="18.5" fill="#fff" font-family="Arial,sans-serif" font-size="8" font-weight="700" text-anchor="middle">3</text><text x="36" y="18.5" fill="#fff" font-family="Arial,sans-serif" font-size="8" font-weight="700" text-anchor="middle">4</text><text x="12" y="26.5" fill="#fff" font-family="Arial,sans-serif" font-size="8" font-weight="700" text-anchor="middle">2</text><text x="24" y="26.5" fill="#fff" font-family="Arial,sans-serif" font-size="8" font-weight="700" text-anchor="middle">6</text><text x="36" y="26.5" fill="#fff" font-family="Arial,sans-serif" font-size="8" font-weight="700" text-anchor="middle">8</text></svg>` },
    { key: '8', id: 'RECUR', label: 'Recursion', color: '#3b69d4', implemented: true,
      icon: `<svg viewBox="0 0 48 30"><text x="22" y="13" fill="#fff" font-family="Arial,sans-serif" font-size="9.5" font-weight="700" text-anchor="middle">an =</text><text x="22" y="25" fill="#fff" font-family="Arial,sans-serif" font-size="9.5" font-weight="700" text-anchor="middle">An+B</text></svg>` },
    { key: '9', id: 'CONIC', label: 'Conic Graphs', color: '#54b4e8', implemented: false,
      icon: `<svg viewBox="0 0 48 30"><path d="M24 4 L12 24 Q24 28 36 24 Z" fill="none" stroke="#fff" stroke-width="1.6"/><ellipse cx="24" cy="18" rx="8" ry="3.5" fill="none" stroke="#fff" stroke-width="1.3"/></svg>` },
    { key: 'A', id: 'EQUA', label: 'Equation', color: '#e59656', implemented: true,
      icon: `<svg viewBox="0 0 54 30"><text x="24" y="13" fill="#fff" font-family="Arial,sans-serif" font-size="9" font-weight="700" text-anchor="middle">aX²+bX</text><text x="24" y="25" fill="#fff" font-family="Arial,sans-serif" font-size="9" font-weight="700" text-anchor="middle">+c=0</text></svg>` },
    { key: 'B', id: 'PRGM', label: 'Program', color: '#c7ba67', implemented: false,
      icon: `<svg viewBox="0 0 48 30"><polygon points="20,5 27,11 20,17 13,11" fill="none" stroke="#fff" stroke-width="1.5"/><rect x="13" y="20" width="14" height="6" fill="none" stroke="#fff" stroke-width="1.4"/><rect x="30" y="12" width="10" height="6" fill="none" stroke="#fff" stroke-width="1.4"/><line x1="20" y1="17" x2="20" y2="20" stroke="#fff" stroke-width="1.4"/><line x1="27" y1="11" x2="35" y2="11" stroke="#fff" stroke-width="1.4"/></svg>` },
    { key: 'C', id: 'FIN', label: 'Financial', color: '#e3c44b', implemented: true,
      icon: `<svg viewBox="0 0 48 30"><rect x="10" y="6" width="17" height="12" rx="1" fill="none" stroke="#fff" stroke-width="1.5"/><text x="16" y="15" fill="#fff" font-size="9" font-weight="700">$</text><rect x="22" y="12" width="16" height="12" rx="1" fill="#e3c44b" stroke="#fff" stroke-width="1.5"/><text x="27" y="21" fill="#fff" font-size="9" font-weight="700">€</text></svg>` },

    // Page 2 (Image 3)
    { key: 'D', id: 'ECON', label: 'E-CON4', color: '#4f54b3', implemented: false,
      icon: `<svg viewBox="0 0 48 30"><rect x="18" y="12" width="18" height="11" fill="none" stroke="#fff" stroke-width="1.5"/><line x1="12" y1="7" x2="12" y2="23" stroke="#fff" stroke-width="1.6"/><line x1="12" y1="18" x2="18" y2="18" stroke="#fff" stroke-width="1.5"/></svg>` },
    { key: 'E', id: 'LINK', label: 'Link', color: '#589cc4', implemented: false,
      icon: `<svg viewBox="0 0 48 30"><rect x="9" y="8" width="15" height="11" fill="none" stroke="#fff" stroke-width="1.5"/><line x1="7" y1="21" x2="26" y2="21" stroke="#fff" stroke-width="1.8"/><rect x="29" y="7" width="10" height="16" rx="1" fill="none" stroke="#fff" stroke-width="1.5"/></svg>` },
    { key: 'F', id: 'MEM', label: 'Memory', color: '#5c92cc', implemented: false,
      icon: `<svg viewBox="0 0 48 30"><path d="M11 9 L20 9 L23 12 L37 12 L34 24 L11 24 Z" fill="none" stroke="#fff" stroke-width="1.7"/></svg>` },
    { key: 'G', id: 'SYS', label: 'System', color: '#4586c9', implemented: false,
      icon: `<svg viewBox="0 0 48 30"><circle cx="24" cy="15" r="7" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="3 2"/><circle cx="24" cy="15" r="2.5" fill="#fff"/></svg>` },
    { key: 'H', id: 'PY', label: 'Python', color: '#4a6999', implemented: false,
      icon: `<svg viewBox="0 0 48 30"><rect x="18" y="6" width="11" height="9" rx="3" fill="#fff"/><rect x="19" y="15" width="11" height="9" rx="3" fill="none" stroke="#fff" stroke-width="1.8"/></svg>` },
    { key: 'I', id: 'DIST', label: 'Distribution', color: '#4b7a85', implemented: true,
      icon: `<svg viewBox="0 0 48 30"><line x1="9" y1="24" x2="39" y2="24" stroke="#fff" stroke-width="1.6"/><path d="M11 23 C17 23, 19 6, 24 6 C29 6, 31 23, 37 23" fill="none" stroke="#fff" stroke-width="1.8"/><line x1="24" y1="6" x2="24" y2="24" stroke="#fff" stroke-width="1.2"/></svg>` },
    { key: 'J', id: 'GEOM', label: 'Geometry', color: '#4a82d9', implemented: false,
      icon: `<svg viewBox="0 0 48 30"><path d="M10 23 A14 14 0 0 1 38 23 Z" fill="none" stroke="#fff" stroke-width="1.6"/><line x1="15" y1="23" x2="31" y2="11" stroke="#fff" stroke-width="1.5"/></svg>` },
    { key: 'K', id: 'PIC', label: 'Picture Plot', color: '#66a875', implemented: false,
      icon: `<svg viewBox="0 0 48 30"><line x1="11" y1="6" x2="11" y2="24" stroke="#fff" stroke-width="1.5"/><line x1="11" y1="24" x2="38" y2="24" stroke="#fff" stroke-width="1.5"/><path d="M14 21 Q24 6 35 20" fill="none" stroke="#fff" stroke-width="1.5" stroke-dasharray="2 2"/></svg>` },
    { key: 'L', id: '3DG', label: '3D Graph', color: '#3b69d4', implemented: false,
      icon: `<svg viewBox="0 0 48 30"><ellipse cx="24" cy="19" rx="12" ry="5" fill="none" stroke="#fff" stroke-width="1.4"/><path d="M12 19 A12 12 0 0 1 36 19" fill="none" stroke="#fff" stroke-width="1.6"/></svg>` },
    { key: 'M', id: 'PHYS', label: 'Physium', color: '#4775d1', implemented: false,
      icon: `<svg viewBox="0 0 48 30"><text x="13" y="13" fill="#fff" font-size="8" font-weight="700">H</text><rect x="11" y="16" width="26" height="9" fill="none" stroke="#fff" stroke-width="1.4"/></svg>` },
    { key: 'N', id: 'PROB', label: 'Prob Sim', color: '#82b076', implemented: false,
      icon: `<svg viewBox="0 0 48 30"><rect x="11" y="7" width="13" height="13" rx="2" fill="none" stroke="#fff" stroke-width="1.5"/><circle cx="15" cy="11" r="1.2" fill="#fff"/><circle cx="20" cy="16" r="1.2" fill="#fff"/><rect x="28" y="14" width="3" height="10" fill="#fff"/><rect x="33" y="9" width="3" height="15" fill="#fff"/></svg>` }
  ];

  let cursor = 0; // 0..22

  function openMenu() {
    const st = CG50.State.get();
    st.activeApp = 'MENU';
    st.overlay = null;
    render();
  }

  function launchItem(idx) {
    const item = MENU_ITEMS[idx];
    if (!item) return;
    cursor = idx;
    const st = CG50.State.get();
    if (!item.implemented) {
      st.overlay = 'NOTICE';
      st.overlayData = {
        title: item.label,
        lines: [
          `App "${item.label}" (${item.key}) is outside`,
          'the 8 emulated core modes.',
          '',
          'Implemented: 1 Run-Matrix, 2 Statistics,',
          '5 Graph, 7 Table, 8 Recursion, A Equation,',
          'C Financial, I Distribution.',
          '',
          'Press [EXIT] or [AC] to return.'
        ]
      };
      CG50.render();
      return;
    }
    st.prevApp = st.activeApp;
    st.activeApp = item.id;
    st.overlay = null;
    if (CG50.Apps[item.id] && CG50.Apps[item.id].onEnter) {
      CG50.Apps[item.id].onEnter();
    }
    CG50.render();
  }

  function render() {
    const LCD = CG50.LCD;
    LCD.renderStatusBar({ centerTitle: 'MAIN MENU' });
    LCD.renderSoftkeys(null);

    const page = cursor < 12 ? 0 : 1;
    const start = page * 12;
    const slice = MENU_ITEMS.slice(start, start + 12);

    const gridHTML = slice.map((item, idx) => {
      const globalIdx = start + idx;
      const sel = globalIdx === cursor ? ' mm-selected' : '';
      const impl = item.implemented ? '' : ' mm-dim';
      return `
        <div class="mm-tile${sel}${impl}" data-idx="${globalIdx}">
          <div class="mm-icon" style="background:${item.color}">
            ${item.icon}
            <span class="mm-key-badge">${item.key}</span>
          </div>
          <div class="mm-label">${item.label}</div>
        </div>
      `;
    }).join('');

    const scrollInd = page === 0
      ? `<div class="mm-scroll"><div class="mm-scroll-track"><div class="mm-scroll-thumb" style="top:0"></div></div><div class="mm-scroll-arr">▼</div></div>`
      : `<div class="mm-scroll"><div class="mm-scroll-arr">▲</div><div class="mm-scroll-track"><div class="mm-scroll-thumb" style="top:50%"></div></div></div>`;

    const body = LCD.setBody(`<div class="mm-wrap"><div class="mm-grid">${gridHTML}</div>${scrollInd}</div>`);
    body.querySelectorAll('.mm-tile').forEach(tile => {
      tile.addEventListener('click', () => {
        const idx = parseInt(tile.dataset.idx, 10);
        if (idx === cursor) launchItem(idx);
        else { cursor = idx; render(); }
      });
      tile.addEventListener('dblclick', () => {
        launchItem(parseInt(tile.dataset.idx, 10));
      });
    });
  }

  function handleKey(key) {
    if (key === 'RIGHT') { cursor = (cursor + 1) % MENU_ITEMS.length; render(); return true; }
    if (key === 'LEFT') { cursor = (cursor - 1 + MENU_ITEMS.length) % MENU_ITEMS.length; render(); return true; }
    if (key === 'DOWN') {
      if (cursor + 4 < MENU_ITEMS.length) cursor += 4;
      else cursor = cursor % 4;
      render();
      return true;
    }
    if (key === 'UP') {
      if (cursor - 4 >= 0) cursor -= 4;
      else {
        const col = cursor % 4;
        cursor = Math.min(MENU_ITEMS.length - 1, 20 + col);
      }
      render();
      return true;
    }
    if (key === 'EXE') { launchItem(cursor); return true; }
    // Direct shortcut key 1-9 or A-N
    const upper = String(key).toUpperCase();
    const matchIdx = MENU_ITEMS.findIndex(m => m.key === upper);
    if (matchIdx !== -1) {
      launchItem(matchIdx);
      return true;
    }
    return false;
  }

  // ---------- SET UP Overlay (SHIFT + MENU) ----------
  const SETUP_ROWS = [
    { key: 'inputOutput', label: 'Input/Output', options: [{ k: 'F1', label: 'Math', val: 'Math' }, { k: 'F2', label: 'Line', val: 'Line' }] },
    { key: 'fracResult', label: 'Frac Result', options: [{ k: 'F1', label: 'd/c', val: 'd/c' }, { k: 'F2', label: 'ab/c', val: 'ab/c' }] },
    { key: 'angle', label: 'Angle', options: [{ k: 'F1', label: 'Deg', val: 'Deg' }, { k: 'F2', label: 'Rad', val: 'Rad' }, { k: 'F3', label: 'Gra', val: 'Gra' }] },
    { key: 'complexMode', label: 'Complex Mode', options: [{ k: 'F1', label: 'Real', val: 'Real' }, { k: 'F2', label: 'a+bi', val: 'a+bi' }, { k: 'F3', label: 'r∠θ', val: 'r∠θ' }] },
    { key: 'displayMode', label: 'Display', options: [{ k: 'F1', label: 'Fix', val: 'Fix' }, { k: 'F2', label: 'Sci', val: 'Sci' }, { k: 'F3', label: 'Norm1', val: 'Norm1' }, { k: 'F4', label: 'Norm2', val: 'Norm2' }] },
    { key: 'coord', label: 'Coord', options: [{ k: 'F1', label: 'On', val: 'On' }, { k: 'F2', label: 'Off', val: 'Off' }] },
    { key: 'grid', label: 'Grid', options: [{ k: 'F1', label: 'Off', val: 'Off' }, { k: 'F2', label: 'Dot', val: 'Dot' }, { k: 'F3', label: 'Line', val: 'Line' }] },
    { key: 'axes', label: 'Axes', options: [{ k: 'F1', label: 'On', val: 'On' }, { k: 'F2', label: 'Off', val: 'Off' }, { k: 'F3', label: 'Scale', val: 'Scale' }] },
    { key: 'label', label: 'Label', options: [{ k: 'F1', label: 'On', val: 'On' }, { k: 'F2', label: 'Off', val: 'Off' }] },
    { key: 'derivative', label: 'Derivative', options: [{ k: 'F1', label: 'On', val: 'On' }, { k: 'F2', label: 'Off', val: 'Off' }] },
    { key: 'sigmaDisplay', label: 'Σ Display', options: [{ k: 'F1', label: 'On', val: 'On' }, { k: 'F2', label: 'Off', val: 'Off' }] },
    { key: 'payment', label: 'Payment', options: [{ k: 'F1', label: 'Begin', val: 'Begin' }, { k: 'F2', label: 'End', val: 'End' }] },
    { key: 'dateMode', label: 'Date Mode', options: [{ k: 'F1', label: '365', val: '365' }, { k: 'F2', label: '360', val: '360' }] }
  ];

  let setupCursor = 0;
  let setupScroll = 0;

  function renderSetup() {
    const LCD = CG50.LCD;
    const st = CG50.State.get();
    LCD.renderStatusBar({ centerTitle: 'SET UP' });

    const visibleCount = 7;
    if (setupCursor < setupScroll) setupScroll = setupCursor;
    if (setupCursor >= setupScroll + visibleCount) setupScroll = setupCursor - visibleCount + 1;

    const rowsHTML = SETUP_ROWS.slice(setupScroll, setupScroll + visibleCount).map((row, idx) => {
      const realIdx = setupScroll + idx;
      const sel = realIdx === setupCursor ? ' is-selected' : '';
      let valStr = st.setup[row.key];
      if (row.key === 'displayMode' && (valStr === 'Fix' || valStr === 'Sci')) {
        valStr = `${valStr}${st.setup.displayDigits}`;
      }
      return `<div class="cg-row${sel}" data-sidx="${realIdx}"><span>${row.label}</span><span>:${valStr}</span></div>`;
    }).join('');

    const body = LCD.setBody(`<div class="cg-list">${rowsHTML}</div>`);
    body.querySelectorAll('.cg-row').forEach(el => {
      el.addEventListener('click', () => {
        setupCursor = parseInt(el.dataset.sidx, 10);
        renderSetup();
      });
    });

    const curRow = SETUP_ROWS[setupCursor];
    const fkeys = curRow.options.map(o => o.label);
    if (curRow.key === 'displayMode' && (st.setup.displayMode === 'Fix' || st.setup.displayMode === 'Sci')) {
      fkeys[4] = 'Dig-';
      fkeys[5] = 'Dig+';
    }
    LCD.renderSoftkeys(fkeys);
  }

  function handleSetupKey(key) {
    const st = CG50.State.get();
    if (key === 'EXIT' || key === 'AC') {
      st.overlay = null;
      CG50.State.save();
      CG50.render();
      return true;
    }
    if (key === 'UP') { setupCursor = (setupCursor - 1 + SETUP_ROWS.length) % SETUP_ROWS.length; renderSetup(); return true; }
    if (key === 'DOWN') { setupCursor = (setupCursor + 1) % SETUP_ROWS.length; renderSetup(); return true; }
    const curRow = SETUP_ROWS[setupCursor];
    const opt = curRow.options.find(o => o.k === key);
    if (opt) {
      st.setup[curRow.key] = opt.val;
      CG50.State.save();
      renderSetup();
      return true;
    }
    if (curRow.key === 'displayMode' && (st.setup.displayMode === 'Fix' || st.setup.displayMode === 'Sci')) {
      if (key === 'F5') { st.setup.displayDigits = Math.max(0, st.setup.displayDigits - 1); CG50.State.save(); renderSetup(); return true; }
      if (key === 'F6') { st.setup.displayDigits = Math.min(9, st.setup.displayDigits + 1); CG50.State.save(); renderSetup(); return true; }
    }
    if (key === 'EXE') {
      // Cycle option
      const idx = curRow.options.findIndex(o => o.val === st.setup[curRow.key]);
      st.setup[curRow.key] = curRow.options[(idx + 1) % curRow.options.length].val;
      CG50.State.save();
      renderSetup();
      return true;
    }
    return true;
  }

  // ---------- CATALOG Overlay (SHIFT + 4) ----------
  const CATALOG_ITEMS = [
    { name: 'Abs(', desc: 'Absolute value |x|' },
    { name: 'Angle(', desc: 'Angle between vectors' },
    { name: 'Arg(', desc: 'Complex argument' },
    { name: 'Augment(', desc: 'Augment two matrices' },
    { name: 'Bcd(', desc: 'Binomial cumulative dist' },
    { name: 'Bpd(', desc: 'Binomial point dist' },
    { name: 'Conjg(', desc: 'Complex conjugate' },
    { name: 'CrossP(', desc: 'Vector cross product' },
    { name: 'd/dx(', desc: 'First derivative' },
    { name: 'd²/dx²(', desc: 'Second derivative' },
    { name: 'Det ', desc: 'Matrix determinant' },
    { name: 'Dim ', desc: 'Dimension of Mat/List' },
    { name: 'DotP(', desc: 'Vector dot product' },
    { name: 'FMax(', desc: 'Maximum on [a,b]' },
    { name: 'FMin(', desc: 'Minimum on [a,b]' },
    { name: 'Frac ', desc: 'Fractional part' },
    { name: 'GCD(', desc: 'Greatest common divisor' },
    { name: 'Identity ', desc: 'Identity matrix n×n' },
    { name: 'ImP ', desc: 'Imaginary part' },
    { name: 'Int ', desc: 'Integer part (trunc)' },
    { name: 'Intg ', desc: 'Floor integer' },
    { name: 'InvN(', desc: 'Inverse Normal dist' },
    { name: 'LCM(', desc: 'Least common multiple' },
    { name: 'logab(', desc: 'Log base a of b' },
    { name: 'Max(', desc: 'Maximum of list' },
    { name: 'Mean(', desc: 'Mean of list' },
    { name: 'Median(', desc: 'Median of list' },
    { name: 'Min(', desc: 'Minimum of list' },
    { name: 'MOD(', desc: 'Modulo remainder' },
    { name: 'Ncd(', desc: 'Normal cumulative dist' },
    { name: 'Norm(', desc: 'Vector magnitude' },
    { name: 'Npd(', desc: 'Normal density' },
    { name: 'Pcd(', desc: 'Poisson cumulative dist' },
    { name: 'Pol(', desc: 'Rect to Polar (x,y)' },
    { name: 'Ppd(', desc: 'Poisson point dist' },
    { name: 'Prod(', desc: 'Product of list' },
    { name: 'Ran#', desc: 'Random [0,1)' },
    { name: 'RanBin#(', desc: 'Random Binomial(n,p)' },
    { name: 'RanInt#(', desc: 'Random integer(a,b)' },
    { name: 'RanNorm#(', desc: 'Random Normal(σ,μ)' },
    { name: 'Rec(', desc: 'Polar to Rect (r,θ)' },
    { name: 'Ref ', desc: 'Row echelon form' },
    { name: 'ReP ', desc: 'Real part' },
    { name: 'Rref ', desc: 'Reduced row echelon' },
    { name: 'Seq(', desc: 'Generate sequence list' },
    { name: 'sinh(', desc: 'Hyperbolic sine' },
    { name: 'cosh(', desc: 'Hyperbolic cosine' },
    { name: 'tanh(', desc: 'Hyperbolic tangent' },
    { name: 'Solve(', desc: 'Single root solver' },
    { name: 'SolveN(', desc: 'Multi-root solver' },
    { name: 'Sum(', desc: 'Sum of list' },
    { name: 'Trn ', desc: 'Matrix transpose' },
    { name: 'UnitV(', desc: 'Unit vector' },
    { name: '∫(', desc: 'Definite integral(f,a,b)' },
    { name: 'Σ(', desc: 'Summation(f,x,a,b)' }
  ];

  let catCursor = 0;
  let catScroll = 0;

  function renderCatalog() {
    const LCD = CG50.LCD;
    LCD.renderStatusBar({ centerTitle: 'CATALOG' });
    const vis = 6;
    if (catCursor < catScroll) catScroll = catCursor;
    if (catCursor >= catScroll + vis) catScroll = catCursor - vis + 1;
    const rows = CATALOG_ITEMS.slice(catScroll, catScroll + vis).map((it, i) => {
      const idx = catScroll + i;
      const sel = idx === catCursor ? ' is-selected' : '';
      return `<div class="cg-row${sel}" data-cidx="${idx}"><span><b>${LCD.escapeHTML(it.name)}</b></span><span class="cg-dim">${LCD.escapeHTML(it.desc)}</span></div>`;
    }).join('');
    const body = LCD.setBody(`<div class="cg-list">${rows}</div>`);
    body.querySelectorAll('.cg-row').forEach(el => {
      el.addEventListener('click', () => {
        const idx = parseInt(el.dataset.cidx, 10);
        if (idx === catCursor) insertCatalogItem();
        else { catCursor = idx; renderCatalog(); }
      });
    });
    LCD.renderSoftkeys(['INPUT', null, null, null, null, 'EXIT']);
  }

  function insertCatalogItem() {
    const st = CG50.State.get();
    const item = CATALOG_ITEMS[catCursor];
    st.overlay = null;
    const app = CG50.Apps[st.activeApp];
    if (app && app.insertText) app.insertText(item.name);
    CG50.render();
  }

  function handleCatalogKey(key) {
    const st = CG50.State.get();
    if (key === 'EXIT' || key === 'AC' || key === 'F6') { st.overlay = null; CG50.render(); return true; }
    if (key === 'UP') { catCursor = (catCursor - 1 + CATALOG_ITEMS.length) % CATALOG_ITEMS.length; renderCatalog(); return true; }
    if (key === 'DOWN') { catCursor = (catCursor + 1) % CATALOG_ITEMS.length; renderCatalog(); return true; }
    if (key === 'EXE' || key === 'F1') { insertCatalogItem(); return true; }
    if (/^[A-Za-z]$/.test(key)) {
      const idx = CATALOG_ITEMS.findIndex(it => it.name.toUpperCase().startsWith(key.toUpperCase()));
      if (idx !== -1) { catCursor = idx; renderCatalog(); }
      return true;
    }
    return true;
  }

  CG50.Apps.MENU = {
    openMenu,
    render,
    handleKey,
    renderSetup,
    handleSetupKey,
    renderCatalog,
    handleCatalogKey,
    MENU_ITEMS
  };
})(window);
