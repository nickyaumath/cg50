/* ============================================================================
 * CASIO fx-CG50 Emulator - Global Calculator State & Persistence (state.js)
 * Manages SET UP configuration, Variables A-Z, Ans, 26 Lists, 26 Matrices/Vectors,
 * 20 Graph/Table functions, V-Window, Recursion sequences, Financial memory,
 * modifier keys (SHIFT/ALPHA/A-LOCK), and active app routing.
 * ============================================================================ */
(function (global) {
  'use strict';

  const CG50 = (global.CG50 = global.CG50 || {});
  const STORAGE_KEY = 'casio_fx_cg50_emulator_state_v1';

  const GRAPH_COLORS = [
    '#0055cc', // Y1 Blue
    '#d92323', // Y2 Red
    '#148a34', // Y3 Green
    '#b5199a', // Y4 Magenta
    '#111111', // Y5 Black
    '#008ba3', // Y6 Cyan
    '#c76b00', // Y7 Orange
    '#5e2ca5'  // Y8 Purple
  ];

  function createDefaultState() {
    const vars = {};
    for (let i = 65; i <= 90; i++) vars[String.fromCharCode(i)] = 0;
    vars.r = 0;
    vars['θ'] = 0;

    // 26 Lists (List 1..List 26)
    const lists = Array.from({ length: 26 }, () => []);
    const listSubs = Array.from({ length: 26 }, () => '');
    // Pre-populate a small helpful sample? Keep empty by default like a real calculator,
    // except users can type right away or load sample data from the side helper!

    // 26 Matrices & Vectors (Mat A..Z)
    const matrices = {};
    const vectors = {};

    // 20 Graph / Table functions (shared between App 5 Graph and App 7 Table)
    const graphs = Array.from({ length: 20 }, (_, i) => ({
      expr: '',
      exprY: '', // for Param mode (Xt, Yt)
      type: 'Y=', // 'Y=', 'r=', 'Param', 'X=', 'Y>', 'Y<', 'Y≥', 'Y≤'
      selected: true,
      color: GRAPH_COLORS[i % GRAPH_COLORS.length],
      style: 'solid' // 'solid', 'thick', 'dashed', 'dotted'
    }));

    return {
      powerOn: true,
      activeApp: 'MENU', // 'MENU', 'RUN', 'STAT', 'GRAPH', 'TABLE', 'RECUR', 'EQUA', 'FIN', 'DIST'
      prevApp: 'RUN',
      overlay: null, // null | 'SETUP' | 'CATALOG' | 'VARS' | 'ERROR' | 'NOTICE'
      overlayData: null,

      // Modifiers
      shift: false,
      alpha: false,
      alphaLock: false,

      // SET UP (SHIFT + MENU)
      setup: {
        inputOutput: 'Math',     // 'Math' | 'Line'
        angle: 'Rad',            // 'Deg' | 'Rad' | 'Gra'
        displayMode: 'Norm1',    // 'Norm1' | 'Norm2' | 'Fix' | 'Sci'
        displayDigits: 2,
        fracResult: 'd/c',       // 'd/c' | 'ab/c'
        complexMode: 'Real',     // 'Real' | 'a+bi' | 'r∠θ'
        coord: 'On',             // 'On' | 'Off'
        grid: 'Line',            // 'Off' | 'Dot' | 'Line'
        axes: 'Scale',           // 'On' | 'Off' | 'Scale'
        label: 'On',             // 'On' | 'Off'
        derivative: 'Off',       // 'On' | 'Off'
        sigmaDisplay: 'Off',     // 'On' | 'Off' (Recursion Σ column)
        payment: 'End',          // 'Begin' | 'End' (Financial TVM)
        dateMode: '365',         // '365' | '360'
        periodsAnnual: 'Annual'  // 'Annual' | 'Semi'
      },

      // Memory
      vars,
      ans: 0,
      lists,
      listSubs,
      matrices,
      vectors,

      // Graph & Table shared definitions
      graphs,
      vwin: {
        xmin: -6.3, xmax: 6.3, xscl: 1, xdot: 0.033,
        ymin: -3.1, ymax: 3.1, yscl: 1,
        tmin: 0, tmax: 2 * Math.PI, tpitch: Math.PI / 36
      },
      vwinMem: [], // V-Window STO/RCL slots 1-6

      // Table settings
      tableSet: { start: 1, end: 5, step: 1 },

      // Recursion state
      recursion: {
        type: 'an+1', // 'an', 'an+1', 'an+2'
        formulas: [
          { name: 'an', expr: '', selected: true, color: '#0055cc' },
          { name: 'bn', expr: '', selected: true, color: '#d92323' },
          { name: 'cn', expr: '', selected: true, color: '#148a34' }
        ],
        start: 1,
        end: 6,
        a0: 1, a1: 1, a2: 1,
        b0: 1, b1: 1, b2: 1,
        c0: 1, c1: 1, c2: 1
      },

      // Financial state
      financial: {
        smpl: { n: 365, I: 5, PV: -1000 },
        cmpd: { n: 60, I: 6, PV: 20000, PMT: 0, FV: 0, PY: 12, CY: 12 },
        cash: { I: 8, listIdx: 0 },
        amrt: { PM1: 1, PM2: 12 },
        conv: { n: 12, I: 6 },
        cost: { Cst: 100, Sel: 125, Mrg: 20 },
        days: { d1: '01012026', d2: '12312026', PRD: 364 },
        depr: { n: 5, I: 200, PV: 10000, FV: 1000, j: 1, Y1: 12 },
        bond: { d1: '01012026', d2: '01012031', RDV: 100, CPN: 5, PRC: -98, YLD: 5.5 }
      },

      // Statistics settings
      stat: {
        oneVarXList: 0, // List 1
        oneVarFreq: -1, // -1 means frequency = 1, >=0 means List index
        twoVarXList: 0,
        twoVarYList: 1,
        twoVarFreq: -1,
        graphs: [
          { on: true, type: 'Scatter', xList: 0, yList: 1, freq: -1, mark: 'square', color: '#0055cc', outliers: true, histStart: null, histWidth: null },
          { on: false, type: 'Scatter', xList: 0, yList: 2, freq: -1, mark: 'cross', color: '#d92323', outliers: true, histStart: null, histWidth: null },
          { on: false, type: 'Hist', xList: 0, yList: 1, freq: -1, mark: 'dot', color: '#148a34', outliers: true, histStart: null, histWidth: null }
        ]
      }
    };
  }

  let state = createDefaultState();

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      const def = createDefaultState();
      // Merge saved fields carefully
      if (saved.setup) Object.assign(def.setup, saved.setup);
      if (saved.vars) Object.assign(def.vars, saved.vars);
      if (saved.ans !== undefined) def.ans = saved.ans;
      if (Array.isArray(saved.lists)) {
        for (let i = 0; i < 26 && i < saved.lists.length; i++) def.lists[i] = saved.lists[i] || [];
      }
      if (Array.isArray(saved.listSubs)) {
        for (let i = 0; i < 26 && i < saved.listSubs.length; i++) def.listSubs[i] = saved.listSubs[i] || '';
      }
      if (saved.matrices) def.matrices = saved.matrices;
      if (saved.vectors) def.vectors = saved.vectors;
      if (Array.isArray(saved.graphs)) {
        for (let i = 0; i < 20 && i < saved.graphs.length; i++) Object.assign(def.graphs[i], saved.graphs[i]);
      }
      if (saved.vwin) Object.assign(def.vwin, saved.vwin);
      if (saved.tableSet) Object.assign(def.tableSet, saved.tableSet);
      if (saved.recursion) Object.assign(def.recursion, saved.recursion);
      if (saved.financial) {
        Object.keys(def.financial).forEach(k => {
          if (saved.financial[k]) Object.assign(def.financial[k], saved.financial[k]);
        });
      }
      if (saved.stat) Object.assign(def.stat, saved.stat);
      state = def;
    } catch (e) {
      console.warn('Could not restore fx-CG50 state:', e);
    }
  }

  let saveTimer = null;
  function saveState() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        const snapshot = {
          setup: state.setup,
          vars: state.vars,
          ans: state.ans,
          lists: state.lists,
          listSubs: state.listSubs,
          matrices: state.matrices,
          vectors: state.vectors,
          graphs: state.graphs,
          vwin: state.vwin,
          tableSet: state.tableSet,
          recursion: state.recursion,
          financial: state.financial,
          stat: state.stat
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      } catch (e) { /* ignore quota errors */ }
    }, 250);
  }

  function resetState() {
    state = createDefaultState();
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    return state;
  }

  function exportJSON() {
    return JSON.stringify({
      emulator: 'CASIO-fx-CG50',
      version: 1,
      setup: state.setup,
      vars: state.vars,
      ans: state.ans,
      lists: state.lists,
      listSubs: state.listSubs,
      matrices: state.matrices,
      vectors: state.vectors,
      graphs: state.graphs,
      vwin: state.vwin,
      tableSet: state.tableSet,
      recursion: state.recursion,
      financial: state.financial,
      stat: state.stat
    }, null, 2);
  }

  function importJSON(jsonStr) {
    const obj = JSON.parse(jsonStr);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
    loadState();
  }

  function getEvalEnv(extraLocals = null) {
    return {
      setup: state.setup,
      vars: state.vars,
      ans: state.ans,
      lists: state.lists,
      matrices: state.matrices,
      vectors: state.vectors,
      graphs: state.graphs,
      locals: extraLocals || {}
    };
  }

  function clearModifiers() {
    state.shift = false;
    if (!state.alphaLock) state.alpha = false;
  }

  CG50.State = {
    get: () => state,
    load: loadState,
    save: saveState,
    reset: resetState,
    exportJSON,
    importJSON,
    getEvalEnv,
    clearModifiers,
    GRAPH_COLORS
  };
})(window);
