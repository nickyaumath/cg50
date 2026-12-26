/* ============================================================================
 * CASIO fx-CG50 Emulator - Main Controller, Keypad, Keyboard & Demos (main.js)
 * Connects the physical fx-CG50 keypad (Image 4), PC keyboard shortcuts,
 * SHIFT/ALPHA modifier resolution, global overlays (SET UP, CATALOG, ERROR,
 * NOTICE), side helper panel, and interactive demo loaders.
 * ============================================================================ */
(function (global) {
  'use strict';

  const CG50 = (global.CG50 = global.CG50 || {});

  // Complete Image 4 key resolution table: { normal, shift, alpha }
  const KEY_MAP = {
    F1:     { normal: 'F1', shift: 'TRACE', alpha: 'F1' },
    F2:     { normal: 'F2', shift: 'ZOOM', alpha: 'F2' },
    F3:     { normal: 'F3', shift: 'VWIN', alpha: 'F3' },
    F4:     { normal: 'F4', shift: 'SKETCH', alpha: 'F4' },
    F5:     { normal: 'F5', shift: 'GSOLV', alpha: 'F5' },
    F6:     { normal: 'F6', shift: 'G_T', alpha: 'F6' },

    OPTN:   { normal: 'OPTN', shift: 'OPTN', alpha: 'OPTN' },
    VARS:   { normal: 'VARS', shift: 'VARS', alpha: 'VARS' },
    MENU:   { normal: 'MENU', shift: 'SETUP', alpha: 'MENU' },
    EXIT:   { normal: 'EXIT', shift: 'QUIT', alpha: 'EXIT' },

    SQ:     { normal: 'x²', shift: '√', alpha: 'r' },
    POW:    { normal: '^', shift: 'ˣ√', alpha: 'θ' },

    XTHETA: { normal: 'XTHETA', shift: '∠', alpha: 'A' },
    LOG:    { normal: 'log', shift: '10^', alpha: 'B' },
    LN:     { normal: 'ln', shift: 'e^', alpha: 'C' },
    SIN:    { normal: 'sin', shift: 'sin⁻¹', alpha: 'D' },
    COS:    { normal: 'cos', shift: 'cos⁻¹', alpha: 'E' },
    TAN:    { normal: 'tan', shift: 'tan⁻¹', alpha: 'F' },

    FRAC:   { normal: 'FRAC', shift: 'MIXFRAC', alpha: 'G' },
    S_D:    { normal: 'S_D', shift: 'MIX_FRAC_TOGGLE', alpha: 'H' },
    LPAREN: { normal: '(', shift: '∛', alpha: 'I' },
    RPAREN: { normal: ')', shift: 'x⁻¹', alpha: 'J' },
    COMMA:  { normal: ',', shift: ',', alpha: 'K' },
    ARROW:  { normal: '→', shift: '→', alpha: 'L' },

    '7':    { normal: '7', shift: '7', alpha: 'M' },
    '8':    { normal: '8', shift: '8', alpha: 'N' },
    '9':    { normal: '9', shift: '9', alpha: 'O' },
    DEL:    { normal: 'DEL', shift: 'DEL', alpha: 'DEL' },
    AC:     { normal: 'AC', shift: 'OFF', alpha: 'AC' },

    '4':    { normal: '4', shift: 'CATALOG', alpha: 'P' },
    '5':    { normal: '5', shift: '5', alpha: 'Q' },
    '6':    { normal: '6', shift: '6', alpha: 'R' },
    MUL:    { normal: '×', shift: '{', alpha: 'S' },
    DIV:    { normal: '÷', shift: '}', alpha: 'T' },

    '1':    { normal: '1', shift: 'List', alpha: 'U' },
    '2':    { normal: '2', shift: 'Mat', alpha: 'V' },
    '3':    { normal: '3', shift: '3', alpha: 'W' },
    ADD:    { normal: '+', shift: '[', alpha: 'X' },
    SUB:    { normal: '-', shift: ']', alpha: 'Y' },

    '0':    { normal: '0', shift: 'i', alpha: 'Z' },
    DOT:    { normal: '.', shift: '=', alpha: ' ' },
    EXP10:  { normal: 'EXP10', shift: 'π', alpha: '"' },
    NEG:    { normal: 'NEG', shift: 'Ans', alpha: 'NEG' },
    EXE:    { normal: 'EXE', shift: 'EXE', alpha: 'EXE' },

    UP:     { normal: 'UP', shift: 'UP', alpha: 'UP' },
    DOWN:   { normal: 'DOWN', shift: 'DOWN', alpha: 'DOWN' },
    LEFT:   { normal: 'LEFT', shift: 'LEFT', alpha: 'LEFT' },
    RIGHT:  { normal: 'RIGHT', shift: 'RIGHT', alpha: 'RIGHT' }
  };

  function render() {
    const st = CG50.State.get();
    const LCD = CG50.LCD;
    const offEl = document.getElementById('lcd-off-screen');

    if (!st.powerOn) {
      offEl.classList.remove('hidden');
      return;
    }
    offEl.classList.add('hidden');

    if (st.overlay === 'SETUP') {
      LCD.setOverlay(null);
      CG50.Apps.MENU.renderSetup();
      return;
    }
    if (st.overlay === 'CATALOG') {
      LCD.setOverlay(null);
      CG50.Apps.MENU.renderCatalog();
      return;
    }

    const app = CG50.Apps[st.activeApp] || CG50.Apps.MENU;
    app.render();

    if (st.overlay === 'ERROR' || st.overlay === 'NOTICE' || st.overlay === 'WARNING') {
      const d = st.overlayData || { title: 'ERROR', hint: '' };
      const isNotice = st.overlay === 'NOTICE';
      const isWarning = st.overlay === 'WARNING';
      const bodyLines = d.lines
        ? d.lines.map(l => `<div>${LCD.escapeHTML(l || '\u00A0')}</div>`).join('')
        : `<div>${LCD.escapeHTML(d.hint || 'Press [EXIT] or [AC]')}</div>`;
      if (isWarning) {
        LCD.setOverlay(`
          <div class="lcd-dialog lcd-dialog-warn">
            <div class="lcd-warn-banner">${LCD.escapeHTML(d.title)}</div>
            <div class="lcd-warn-body">${bodyLines}</div>
          </div>
        `);
      } else {
        LCD.setOverlay(`
          <div class="lcd-dialog">
            <div class="lcd-dialog-title${isNotice ? ' is-notice' : ''}">${LCD.escapeHTML(d.title)}</div>
            <div class="lcd-dialog-body">${bodyLines}</div>
          </div>
        `);
      }
    } else {
      LCD.setOverlay(null);
    }
  }

  CG50.render = render;

  function pressPhysicalKey(rawKey) {
    const st = CG50.State.get();

    // Power off state: only AC/ON wakes it up
    if (!st.powerOn) {
      if (rawKey === 'AC') { st.powerOn = true; render(); }
      return;
    }

    // Dismiss Error / Notice / Warning overlay on EXIT, AC, or EXE
    if (st.overlay === 'ERROR' || st.overlay === 'NOTICE' || st.overlay === 'WARNING') {
      if (rawKey === 'EXIT' || rawKey === 'AC' || rawKey === 'EXE') {
        st.overlay = null;
        st.overlayData = null;
        CG50.State.clearModifiers();
        render();
      }
      return;
    }

    // Modifiers: SHIFT & ALPHA / A-LOCK
    if (rawKey === 'SHIFT') {
      st.shift = !st.shift;
      if (st.shift) { st.alpha = false; st.alphaLock = false; }
      render();
      return;
    }
    if (rawKey === 'ALPHA') {
      if (st.shift) {
        st.shift = false;
        st.alphaLock = !st.alphaLock;
        st.alpha = st.alphaLock;
      } else if (st.alphaLock) {
        st.alphaLock = false;
        st.alpha = false;
      } else {
        st.alpha = !st.alpha;
      }
      render();
      return;
    }

    // Resolve mapped key based on SHIFT / ALPHA state
    const entry = KEY_MAP[rawKey];
    let resolved = rawKey;
    if (entry) {
      if (st.shift) resolved = entry.shift;
      else if (st.alpha || st.alphaLock) resolved = entry.alpha;
      else resolved = entry.normal;
    }
    CG50.State.clearModifiers();

    // Global commands
    if (resolved === 'OFF') { st.powerOn = false; render(); return; }
    if (resolved === 'MENU') { CG50.Apps.MENU.openMenu(); return; }
    if (resolved === 'QUIT') {
      st.overlay = null;
      const app = CG50.Apps[st.activeApp];
      if (app && app.onEnter) app.onEnter();
      render();
      return;
    }
    if (resolved === 'SETUP') {
      st.overlay = st.overlay === 'SETUP' ? null : 'SETUP';
      render();
      return;
    }
    if (resolved === 'CATALOG') {
      st.overlay = st.overlay === 'CATALOG' ? null : 'CATALOG';
      render();
      return;
    }

    // Route to active overlay
    if (st.overlay === 'SETUP') { CG50.Apps.MENU.handleSetupKey(resolved); return; }
    if (st.overlay === 'CATALOG') { CG50.Apps.MENU.handleCatalogKey(resolved); return; }

    // Route to active app
    const app = CG50.Apps[st.activeApp] || CG50.Apps.MENU;
    app.handleKey(resolved);
  }

  // ---------- Hardware & Keyboard Wiring ----------
  function initUI() {
    CG50.State.load();
    CG50.LCD.init({
      status: document.getElementById('lcd-status'),
      body: document.getElementById('lcd-body'),
      softkeys: document.getElementById('lcd-softkeys'),
      overlay: document.getElementById('lcd-overlay')
    }, (fkey) => pressPhysicalKey(fkey));

    // Bind physical buttons
    document.querySelectorAll('[data-key]').forEach(btn => {
      btn.addEventListener('click', () => pressPhysicalKey(btn.dataset.key));
    });

    // PC Keyboard bindings (including tap-Shift for SHIFT button, Shift+S/C/T for arcsin/arccos/arctan,
    // Alt+H for index ^, Alt+A for Ans, Alt+S/C/T for sin/cos/tan)
    let shiftSoloPending = false;

    document.addEventListener('keyup', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (e.key === 'Shift' && shiftSoloPending) {
        shiftSoloPending = false;
        pressPhysicalKey('SHIFT');
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      const k = e.key;

      if (k === 'Shift') {
        if (!e.repeat) shiftSoloPending = true;
        return;
      }
      // Any other key pressed while Shift is held cancels solo-Shift toggle
      shiftSoloPending = false;

      const stCur = CG50.State.get();

      if (e.altKey) {
        const low = k.toLowerCase();
        if (low === 'm') { e.preventDefault(); pressPhysicalKey('MENU'); return; }
        if (low === 'e') { e.preventDefault(); pressPhysicalKey('EXIT'); return; }
        if (low === 'o') { e.preventDefault(); pressPhysicalKey('OPTN'); return; }
        if (low === 'u') { e.preventDefault(); stCur.overlay = stCur.overlay === 'SETUP' ? null : 'SETUP'; render(); return; }
        if (low === 'd') { e.preventDefault(); pressPhysicalKey('S_D'); return; }
        if (low === 'h') { e.preventDefault(); pressPhysicalKey('POW'); return; }
        if (low === 'a') { e.preventDefault(); stCur.shift = true; pressPhysicalKey('NEG'); return; }
        if (low === 's') { e.preventDefault(); pressPhysicalKey('SIN'); return; }
        if (low === 'c') { e.preventDefault(); pressPhysicalKey('COS'); return; }
        if (low === 't') { e.preventDefault(); pressPhysicalKey('TAN'); return; }
      }

      if (/^F[1-6]$/.test(k)) { e.preventDefault(); pressPhysicalKey(k); return; }
      if (k === 'Enter') { e.preventDefault(); pressPhysicalKey('EXE'); return; }
      if (k === 'Backspace') { e.preventDefault(); pressPhysicalKey('DEL'); return; }
      if (k === 'Escape') { e.preventDefault(); pressPhysicalKey('AC'); return; }
      if (k === 'Delete') { e.preventDefault(); pressPhysicalKey('AC'); return; }
      if (k === 'ArrowUp') { e.preventDefault(); pressPhysicalKey('UP'); return; }
      if (k === 'ArrowDown') { e.preventDefault(); pressPhysicalKey('DOWN'); return; }
      if (k === 'ArrowLeft') { e.preventDefault(); pressPhysicalKey('LEFT'); return; }
      if (k === 'ArrowRight') { e.preventDefault(); pressPhysicalKey('RIGHT'); return; }

      if (/^[0-9]$/.test(k)) { e.preventDefault(); pressPhysicalKey(k); return; }
      if (k === '.') { e.preventDefault(); pressPhysicalKey('DOT'); return; }
      if (k === '+') { e.preventDefault(); pressPhysicalKey('ADD'); return; }
      if (k === '-') { e.preventDefault(); pressPhysicalKey('SUB'); return; }
      if (k === '*') { e.preventDefault(); pressPhysicalKey('MUL'); return; }
      if (k === '/') { e.preventDefault(); pressPhysicalKey('FRAC'); return; }
      if (k === '^') { e.preventDefault(); pressPhysicalKey('POW'); return; }
      if (k === '(') { e.preventDefault(); pressPhysicalKey('LPAREN'); return; }
      if (k === ')') { e.preventDefault(); pressPhysicalKey('RPAREN'); return; }
      if (k === ',') { e.preventDefault(); pressPhysicalKey('COMMA'); return; }
      if (k === '=') {
        e.preventDefault();
        stCur.shift = true;
        pressPhysicalKey('DOT');
        return;
      }

      // Shift+S / Shift+C / Shift+T (or calculator SHIFT active + s/c/t) -> arcsin / arccos / arctan
      if (!e.ctrlKey && !e.metaKey && !e.altKey && stCur.activeApp !== 'MENU' && stCur.overlay === null && !stCur.alpha && !stCur.alphaLock) {
        if ((e.shiftKey || stCur.shift) && (k === 'S' || k === 's')) { e.preventDefault(); stCur.shift = true; pressPhysicalKey('SIN'); return; }
        if ((e.shiftKey || stCur.shift) && (k === 'C' || k === 'c')) { e.preventDefault(); stCur.shift = true; pressPhysicalKey('COS'); return; }
        if ((e.shiftKey || stCur.shift) && (k === 'T' || k === 't')) { e.preventDefault(); stCur.shift = true; pressPhysicalKey('TAN'); return; }
      }

      if (k === 'x' || k === 'X') {
        if (stCur.activeApp !== 'MENU') { e.preventDefault(); pressPhysicalKey('XTHETA'); return; }
      }

      // Fast lowercase math keyboard shortcuts (r -> √, p -> π)
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && stCur.activeApp !== 'MENU' && stCur.overlay === null && !stCur.alpha && !stCur.alphaLock) {
        if (k === 'r') { e.preventDefault(); stCur.shift = true; pressPhysicalKey('SQ'); return; }
        if (k === 'p') { e.preventDefault(); stCur.shift = true; pressPhysicalKey('EXP10'); return; }
      }

      // Allow typing letters directly in MENU, CATALOG, or variable letters
      if (/^[a-zA-Z]$/.test(k) && !e.ctrlKey && !e.metaKey) {
        if (stCur.activeApp === 'MENU') {
          e.preventDefault();
          CG50.Apps.MENU.handleKey(k.toUpperCase());
          return;
        }
        if (stCur.overlay === 'CATALOG') {
          e.preventDefault();
          CG50.Apps.MENU.handleCatalogKey(k.toUpperCase());
          return;
        }
        const app = CG50.Apps[stCur.activeApp];
        if (app && app.insertText && stCur.overlay === null) {
          e.preventDefault();
          app.insertText(k);
        }
      }
    });

    // Side panel toggle & zoom
    const sidePanel = document.getElementById('side-panel');
    const toggleBtn = document.getElementById('btn-toggle-panel');
    toggleBtn.addEventListener('click', () => {
      const hidden = sidePanel.classList.toggle('hidden');
      toggleBtn.textContent = hidden ? 'Show Helper Panel' : 'Hide Helper Panel';
    });

    let scale = 1.0;
    const scaleLabel = document.getElementById('scale-label');
    const calcStage = document.querySelector('.calc-stage');
    const chassisEl = document.getElementById('cg50-chassis');
    const updateScale = (next) => {
      scale = Math.max(0.55, Math.min(1.35, next));
      document.documentElement.style.setProperty('--calc-scale', scale.toFixed(3));
      scaleLabel.textContent = `${Math.round(scale * 100)}%`;
      // Keep layout height synced with CSS transform scale so there's no extra blank gap below
      if (calcStage && chassisEl) {
        const baseH = chassisEl.offsetHeight || 790;
        calcStage.style.minHeight = `${Math.ceil(baseH * scale) + 12}px`;
      }
    };
    const autoFitMobile = () => {
      const vw = window.innerWidth;
      if (vw < 492) {
        updateScale((vw - 16) / 468);
        if (!sidePanel.classList.contains('hidden')) {
          sidePanel.classList.add('hidden');
          toggleBtn.textContent = 'Show Helper Panel';
        }
      } else {
        updateScale(scale < 0.75 ? 1.0 : scale);
      }
    };
    window.addEventListener('resize', autoFitMobile);
    setTimeout(autoFitMobile, 0);
    document.getElementById('btn-scale-down').addEventListener('click', () => updateScale(scale - 0.1));
    document.getElementById('btn-scale-up').addEventListener('click', () => updateScale(scale + 0.1));

    // Quick Mode Jump buttons
    document.querySelectorAll('[data-jump]').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.jump;
        const st = CG50.State.get();
        st.powerOn = true;
        if (target === 'SETUP') { st.overlay = 'SETUP'; render(); return; }
        st.overlay = null;
        if (target === 'MENU') { CG50.Apps.MENU.openMenu(); return; }
        st.activeApp = target;
        if (CG50.Apps[target] && CG50.Apps[target].onEnter) CG50.Apps[target].onEnter();
        render();
      });
    });

    // Interactive Quick Demos
    document.getElementById('demo-solven').addEventListener('click', () => {
      const st = CG50.State.get();
      st.powerOn = true; st.overlay = null;
      st.setup.angle = 'Rad'; st.setup.inputOutput = 'Math';
      st.activeApp = 'RUN';
      CG50.Apps.RUN.onEnter();
      CG50.Apps.RUN.insertText('SolveN(4sin x = 1/cos x, x, 0, π/2)');
      CG50.Apps.RUN.handleKey('EXE');
      render();
    });

    document.getElementById('demo-graph').addEventListener('click', () => {
      const st = CG50.State.get();
      st.powerOn = true; st.overlay = null;
      st.setup.angle = 'Rad';
      st.graphs[0].expr = 'X^3 - 3X'; st.graphs[0].type = 'Y='; st.graphs[0].selected = true;
      st.graphs[1].expr = 'sin(X)'; st.graphs[1].type = 'Y='; st.graphs[1].selected = true;
      Object.assign(st.vwin, { xmin: -4, xmax: 4, xscl: 1, ymin: -3, ymax: 3, yscl: 1 });
      CG50.State.save();
      st.activeApp = 'GRAPH';
      CG50.Apps.GRAPH.onEnter();
      CG50.Apps.GRAPH.handleKey('F6');
    });

    document.getElementById('demo-stat').addEventListener('click', () => {
      const st = CG50.State.get();
      st.powerOn = true; st.overlay = null;
      st.lists[0] = [1, 2, 3, 4, 5, 6, 7];
      st.lists[1] = [2.1, 3.9, 6.2, 8.1, 9.8, 12.3, 14.0];
      st.lists[2] = [-10000, 3000, 3500, 4000, 4500];
      CG50.State.save();
      st.activeApp = 'STAT';
      CG50.Apps.STAT.onEnter();
      render();
    });

    document.getElementById('demo-recur').addEventListener('click', () => {
      const st = CG50.State.get();
      st.powerOn = true; st.overlay = null;
      st.recursion.type = 'an+1';
      st.recursion.formulas[0].expr = '0.5an + 3';
      st.recursion.formulas[0].selected = true;
      st.recursion.start = 1; st.recursion.end = 10; st.recursion.a0 = 1;
      st.setup.sigmaDisplay = 'On';
      CG50.State.save();
      st.activeApp = 'RECUR';
      CG50.Apps.RECUR.onEnter();
      CG50.Apps.RECUR.handleKey('F6');
    });

    document.getElementById('demo-dist').addEventListener('click', () => {
      const st = CG50.State.get();
      st.powerOn = true; st.overlay = null;
      st.activeApp = 'DIST';
      CG50.Apps.DIST.onEnter();
      CG50.Apps.DIST.handleKey('EXE'); // Enter Normal params
      CG50.Apps.DIST.handleKey('F1');  // Jump straight to interactive curve
    });

    // Export / Import / Reset
    document.getElementById('btn-export').addEventListener('click', () => {
      const blob = new Blob([CG50.State.exportJSON()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'fx-cg50-state.json'; a.click();
      URL.revokeObjectURL(url);
    });
    const importInput = document.getElementById('import-file');
    document.getElementById('btn-import').addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try { CG50.State.importJSON(reader.result); render(); }
        catch { alert('Invalid state JSON file.'); }
      };
      reader.readAsText(file);
    });
    document.getElementById('btn-reset').addEventListener('click', () => {
      if (confirm('Reset all calculator memory, lists, graphs, and settings to factory defaults?')) {
        CG50.State.reset();
        CG50.Apps.MENU.openMenu();
      }
    });

    // Boot directly to authentic Main Menu (Image 2)!
    CG50.Apps.MENU.openMenu();
  }

  document.addEventListener('DOMContentLoaded', initUI);
})(window);
