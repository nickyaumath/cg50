/* ============================================================================
 * CASIO fx-CG50 Emulator - App C: Financial (financial.js)
 * Complete 2-page fx-CG50 Financial app:
 * Page 1: SMPL (Simple Interest), CMPD (Compound Interest TVM w/ Begin/End &
 *         graph), CASH (NPV/IRR/PBP/NFV), AMRT (Amortization), CONV (EFF/APR)
 * Page 2: COST (Cost/Sell/Margin), DAYS (Day Count), DEPR (SL/FP/SYD/DB),
 *         BOND (Price/Yield).
 * ============================================================================ */
(function (global) {
  'use strict';

  const CG50 = (global.CG50 = global.CG50 || {});
  CG50.Apps = CG50.Apps || {};

  // Views: 'HOME' | 'SMPL' | 'CMPD' | 'CASH' | 'AMRT' | 'CONV' | 'COST' | 'DAYS' | 'DEPR' | 'BOND' | 'RESULT' | 'TVM_GRAPH'
  let view = 'HOME';
  let homePage = 0; // 0 or 1
  let cursor = 0, scroll = 0;
  let editing = false, buf = '';
  let resultBox = null; // { title, backView, rows: [[label, val]] }

  function onEnter() {
    view = 'HOME';
    homePage = 0;
    cursor = 0; scroll = 0; editing = false; buf = '';
  }

  // ---------- TVM Core Mathematics (exact Casio fx-CG50 sign & P/Y, C/Y convention) ----------
  function effectiveRatePerPayment(I, PY, CY) {
    const rNom = I / 100;
    if (rNom === 0) return 0;
    return Math.pow(1 + rNom / CY, CY / PY) - 1;
  }

  function tvmResidual(n, I, PV, PMT, FV, PY, CY, isBegin) {
    const i = effectiveRatePerPayment(I, PY, CY);
    if (Math.abs(i) < 1e-13) return PV + PMT * n + FV;
    const S = isBegin ? (1 + i) : 1;
    const p = Math.pow(1 + i, n);
    return PV * p + PMT * S * ((p - 1) / i) + FV;
  }

  function solveTVM(target, f, isBegin) {
    const { n, I, PV, PMT, FV, PY, CY } = f;
    const i = effectiveRatePerPayment(I, PY, CY);
    const S = isBegin ? (1 + i) : 1;

    if (target === 'FV') {
      if (Math.abs(i) < 1e-13) return -(PV + PMT * n);
      const p = Math.pow(1 + i, n);
      return -(PV * p + PMT * S * ((p - 1) / i));
    }
    if (target === 'PV') {
      if (Math.abs(i) < 1e-13) return -(FV + PMT * n);
      const p = Math.pow(1 + i, n);
      return -(FV + PMT * S * ((p - 1) / i)) / p;
    }
    if (target === 'PMT') {
      if (n === 0) return NaN;
      if (Math.abs(i) < 1e-13) return -(PV + FV) / n;
      const p = Math.pow(1 + i, n);
      return -(PV * p + FV) / (S * ((p - 1) / i));
    }
    if (target === 'n') {
      if (Math.abs(i) < 1e-13) return PMT === 0 ? NaN : -(PV + FV) / PMT;
      const num = PMT * S - FV * i;
      const den = PMT * S + PV * i;
      if (den === 0 || num / den <= 0) return NaN;
      return Math.log(num / den) / Math.log(1 + i);
    }
    if (target === 'I') {
      // Solve tvmResidual(n, rate, ...) = 0 using bracket + Brent/Secant
      const fn = rate => tvmResidual(n, rate, PV, PMT, FV, PY, CY, isBegin);
      const roots = CG50.MathCore.solveNAllRoots(fn, -99, 200, 5);
      if (roots.length > 0) {
        roots.sort((a, b) => Math.abs(a - (I || 5)) - Math.abs(b - (I || 5)));
        return roots[0];
      }
      return CG50.MathCore.solveSingleRoot(fn, I || 5, -99, 500);
    }
    return NaN;
  }

  function calcAmortization(f, pm1, pm2, isBegin) {
    const i = effectiveRatePerPayment(f.I, f.PY, f.CY);
    let bal = f.PV;
    let sumInt = 0, sumPrn = 0;
    let lastInt = 0, lastPrn = 0;
    const p1 = Math.max(1, Math.round(pm1)), p2 = Math.max(p1, Math.round(pm2));
    for (let k = 1; k <= p2; k++) {
      let interest, principal;
      if (isBegin && k === 1) {
        interest = 0;
        principal = f.PMT;
      } else if (isBegin) {
        interest = -bal * i;
        principal = f.PMT - interest; // sign convention
        // Standard balance recurrence for Begin mode:
        const bPrev = bal;
        interest = -(bPrev + f.PMT) * i;
        principal = f.PMT - interest;
      } else {
        interest = -bal * i;
        principal = f.PMT - interest;
      }
      // Clean sign-consistent update: bal_{k} = bal_{k-1}*(1+i) + PMT (End)
      if (!isBegin) {
        const intPart = -(bal * i);
        const prnPart = f.PMT - intPart;
        bal = bal + prnPart; // Wait: if PV=+20000, PMT=-386.66, intPart=-100, prnPart=-286.66 -> bal shrinks by 286.66!
        lastInt = intPart;
        lastPrn = prnPart;
      } else {
        const bAfterPmt = bal + f.PMT;
        const intPart = k === 1 ? 0 : -(bAfterPmt * i);
        const prnPart = f.PMT - intPart;
        bal = bAfterPmt * (1 + i);
        lastInt = intPart;
        lastPrn = prnPart;
      }
      if (k >= p1) {
        sumInt += lastInt;
        sumPrn += lastPrn;
      }
    }
    return { BAL: bal, INT: lastInt, PRN: lastPrn, sumINT: sumInt, sumPRN: sumPrn };
  }

  function parseDateMMDDYYYY(str) {
    const s = String(str).replace(/\D/g, '').padStart(8, '0');
    const mm = parseInt(s.slice(0, 2), 10) || 1;
    const dd = parseInt(s.slice(2, 4), 10) || 1;
    const yyyy = parseInt(s.slice(4, 8), 10) || 2026;
    return new Date(yyyy, mm - 1, dd);
  }
  function formatDateMMDDYYYY(d) {
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const yyyy = String(d.getFullYear()).padStart(4, '0');
    return `${mm}/${dd}/${yyyy}`;
  }

  // ---------- View Field Specs ----------
  function getFieldsForView(v) {
    const fin = CG50.State.get().financial;
    const st = CG50.State.get();
    if (v === 'SMPL') return [
      { key: 'n', label: 'n (Days)', obj: fin.smpl },
      { key: 'I', label: 'I%', obj: fin.smpl },
      { key: 'PV', label: 'PV', obj: fin.smpl }
    ];
    if (v === 'CMPD') return [
      { key: 'n', label: 'n', obj: fin.cmpd },
      { key: 'I', label: 'I%', obj: fin.cmpd },
      { key: 'PV', label: 'PV', obj: fin.cmpd },
      { key: 'PMT', label: 'PMT', obj: fin.cmpd },
      { key: 'FV', label: 'FV', obj: fin.cmpd },
      { key: 'PY', label: 'P/Y', obj: fin.cmpd },
      { key: 'CY', label: 'C/Y', obj: fin.cmpd }
    ];
    if (v === 'CASH') return [
      { key: 'I', label: 'I%', obj: fin.cash },
      { key: 'listIdx', label: 'Csh', obj: fin.cash, type: 'list' }
    ];
    if (v === 'AMRT') return [
      { key: 'PM1', label: 'PM1', obj: fin.amrt },
      { key: 'PM2', label: 'PM2', obj: fin.amrt },
      { key: 'I', label: 'I% (CMPD)', obj: fin.cmpd },
      { key: 'PV', label: 'PV (CMPD)', obj: fin.cmpd },
      { key: 'PMT', label: 'PMT (CMPD)', obj: fin.cmpd },
      { key: 'PY', label: 'P/Y', obj: fin.cmpd },
      { key: 'CY', label: 'C/Y', obj: fin.cmpd }
    ];
    if (v === 'CONV') return [
      { key: 'n', label: 'n (Comp/Yr)', obj: fin.conv },
      { key: 'I', label: 'I%', obj: fin.conv }
    ];
    if (v === 'COST') return [
      { key: 'Cst', label: 'Cost', obj: fin.cost },
      { key: 'Sel', label: 'Sell', obj: fin.cost },
      { key: 'Mrg', label: 'Margin (%)', obj: fin.cost }
    ];
    if (v === 'DAYS') return [
      { key: 'd1', label: 'd1 (MMDDYYYY)', obj: fin.days, type: 'date' },
      { key: 'd2', label: 'd2 (MMDDYYYY)', obj: fin.days, type: 'date' },
      { key: 'PRD', label: 'PRD (Days)', obj: fin.days }
    ];
    if (v === 'DEPR') return [
      { key: 'n', label: 'n (Life)', obj: fin.depr },
      { key: 'I', label: 'I% (DB%)', obj: fin.depr },
      { key: 'PV', label: 'PV (Cost)', obj: fin.depr },
      { key: 'FV', label: 'FV (Salvage)', obj: fin.depr },
      { key: 'j', label: 'j (Year)', obj: fin.depr },
      { key: 'Y1', label: 'Y-1 (Months)', obj: fin.depr }
    ];
    if (v === 'BOND') return [
      { key: 'd1', label: 'd1 (Settle)', obj: fin.bond, type: 'date' },
      { key: 'd2', label: 'd2 (Maturity)', obj: fin.bond, type: 'date' },
      { key: 'RDV', label: 'RDV', obj: fin.bond },
      { key: 'CPN', label: 'CPN%', obj: fin.bond },
      { key: 'PRC', label: 'PRC', obj: fin.bond },
      { key: 'YLD', label: 'YLD%', obj: fin.bond }
    ];
    return [];
  }

  function insertText(txt) {
    if (view === 'HOME' || view === 'RESULT' || view === 'TVM_GRAPH') return;
    editing = true;
    buf += txt;
    render();
  }

  function commitField() {
    if (!editing) return;
    const fields = getFieldsForView(view);
    const f = fields[cursor];
    if (f && buf.trim() !== '') {
      if (f.type === 'date') {
        f.obj[f.key] = buf.replace(/\D/g, '').slice(0, 8);
      } else if (f.type !== 'list') {
        try {
          f.obj[f.key] = CG50.MathCore.toReal(CG50.MathCore.evaluate(buf, CG50.State.getEvalEnv()));
        } catch {}
      }
      CG50.State.save();
    }
    editing = false;
    buf = '';
  }

  function render() {
    const LCD = CG50.LCD;
    const st = CG50.State.get();
    const M = CG50.MathCore;

    if (view === 'HOME') {
      LCD.renderStatusBar({ centerTitle: 'FINANCIAL', rightText: `Pmt:${st.setup.payment}` });
      const items = homePage === 0
        ? [
          ['F1 : Simple Interest', 'SMPL'],
          ['F2 : Compound Interest (TVM)', 'CMPD'],
          ['F3 : Cash Flow (NPV/IRR)', 'CASH'],
          ['F4 : Amortization', 'AMRT'],
          ['F5 : Conversion (EFF/APR)', 'CONV']
        ]
        : [
          ['F1 : Cost / Sell / Margin', 'COST'],
          ['F2 : Day Count', 'DAYS'],
          ['F3 : Depreciation', 'DEPR'],
          ['F4 : Bond Calculation', 'BOND']
        ];
      const rows = items.map(([lbl, id]) => `<div class="cg-splash-opt" data-v="${id}">${lbl}</div>`).join('');
      const body = LCD.setBody(`<div class="cg-menu-splash"><div class="cg-splash-title">Financial ${homePage + 1}/2</div>${rows}</div>`);
      body.querySelectorAll('.cg-splash-opt').forEach(el => {
        el.addEventListener('click', () => { view = el.dataset.v; cursor = 0; scroll = 0; editing = false; render(); });
      });
      LCD.renderSoftkeys(homePage === 0
        ? ['SMPL', 'CMPD', 'CASH', 'AMRT', 'CONV', { label: '▶', next: true }]
        : ['COST', 'DAYS', 'DEPR', 'BOND', null, { label: '▶', next: true }]
      );
      return;
    }

    if (view === 'RESULT' && resultBox) {
      LCD.renderStatusBar({ centerTitle: resultBox.title });
      const rows = resultBox.rows.map(([k, v]) => {
        const s = typeof v === 'number' ? (Number.isFinite(v) ? M.formatReal(v, st.setup) : 'Math ERROR') : String(v);
        return `<div class="cg-row"><span>${LCD.escapeHTML(k)}</span><span>= ${LCD.escapeHTML(s)}</span></div>`;
      }).join('');
      LCD.setBody(`<div class="cg-list">${rows}</div><div class="cg-cell-bar">Press [EXIT] or [F1] to return</div>`);
      LCD.renderSoftkeys(['REPT', null, null, null, null, 'EXIT']);
      return;
    }

    if (view === 'TVM_GRAPH') {
      renderTVMGraph();
      return;
    }

    // Standard financial form screen
    const titles = {
      SMPL: 'Simple Interest', CMPD: 'Compound Interest', CASH: 'Cash Flow',
      AMRT: 'Amortization', CONV: 'Conversion', COST: 'Cost/Sell/Margin',
      DAYS: 'Day Count', DEPR: 'Depreciation', BOND: 'Bond Calculation'
    };
    LCD.renderStatusBar({ centerTitle: titles[view] || view, rightText: view === 'CMPD' || view === 'AMRT' ? st.setup.payment : '' });
    const fields = getFieldsForView(view);
    const vis = 6;
    if (cursor < scroll) scroll = cursor;
    if (cursor >= scroll + vis) scroll = cursor - vis + 1;

    const rows = fields.slice(scroll, scroll + vis).map((f, i) => {
      const idx = scroll + i;
      const sel = idx === cursor ? ' is-selected' : '';
      let disp;
      if (idx === cursor && editing) disp = buf + '▏';
      else if (f.type === 'list') disp = `List ${f.obj[f.key] + 1}`;
      else if (f.type === 'date') disp = formatDateMMDDYYYY(parseDateMMDDYYYY(f.obj[f.key]));
      else disp = M.formatReal(f.obj[f.key], st.setup);
      return `<div class="cg-row${sel}" data-fi="${idx}"><span>${LCD.escapeHTML(f.label)}</span><span>= ${LCD.escapeHTML(disp)}</span></div>`;
    }).join('');

    const body = LCD.setBody(`<div class="cg-list">${rows}</div>`);
    body.querySelectorAll('.cg-row').forEach(el => {
      el.addEventListener('click', () => { commitField(); cursor = parseInt(el.dataset.fi, 10); render(); });
    });

    const fkeyMap = {
      SMPL: ['SI', 'SFV', null, null, null, 'EXIT'],
      CMPD: ['n', 'I%', 'PV', 'PMT', 'FV', 'GRPH'],
      CASH: ['NPV', 'IRR', 'PBP', 'NFV', 'LIST+', 'EXIT'],
      AMRT: ['BAL', 'INT', 'PRN', 'ΣINT', 'ΣPRN', 'ALL'],
      CONV: ['EFF', 'APR', null, null, null, 'EXIT'],
      COST: ['CST', 'SEL', 'MRG', null, null, 'EXIT'],
      DAYS: ['PRD', 'd2', null, null, null, 'EXIT'],
      DEPR: ['SL', 'FP', 'SYD', 'DB', null, 'EXIT'],
      BOND: ['PRC', 'YLD', null, null, null, 'EXIT']
    };
    LCD.renderSoftkeys(fkeyMap[view] || []);
  }

  function renderTVMGraph() {
    const LCD = CG50.LCD;
    const f = CG50.State.get().financial.cmpd;
    const isBegin = CG50.State.get().setup.payment === 'Begin';
    LCD.renderStatusBar({ centerTitle: 'Cash Flow Diagram' });
    const wrap = LCD.setBody(`<div class="graph-wrap"><div class="graph-canvas-host"></div><div class="graph-hud">n=${f.n} I%=${f.I} PV=${f.PV.toFixed(2)} PMT=${f.PMT.toFixed(2)} FV=${f.FV.toFixed(2)}</div></div>`);
    const { canvas, ctx, width: W, height: H } = LCD.createCanvas(384, 152);
    wrap.querySelector('.graph-canvas-host').appendChild(canvas);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);

    // Draw loan/investment balance curve over n periods
    const steps = Math.max(1, Math.min(360, Math.round(f.n)));
    const i = effectiveRatePerPayment(f.I, f.PY, f.CY);
    const bals = [f.PV];
    let b = f.PV;
    for (let k = 1; k <= steps; k++) {
      b = isBegin ? (b + f.PMT) * (1 + i) : b * (1 + i) + f.PMT;
      bals.push(b);
    }
    let minB = Math.min(...bals, 0), maxB = Math.max(...bals, 0);
    if (minB === maxB) { minB -= 1; maxB += 1; }
    const px = k => 22 + (k / steps) * (W - 40);
    const py = v => H - 18 - ((v - minB) / (maxB - minB)) * (H - 34);

    ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(20, py(0)); ctx.lineTo(W - 14, py(0)); ctx.stroke();
    ctx.strokeStyle = '#0055cc'; ctx.lineWidth = 1.8;
    ctx.beginPath();
    bals.forEach((v, k) => k === 0 ? ctx.moveTo(px(k), py(v)) : ctx.lineTo(px(k), py(v)));
    ctx.stroke();
    ctx.fillStyle = '#334155'; ctx.font = '8px monospace';
    ctx.fillText('Balance over n periods', 26, 14);
    LCD.renderSoftkeys(['REPT', null, null, null, null, 'EXIT']);
  }

  function showResult(title, rows) {
    resultBox = { title, backView: view, rows };
    view = 'RESULT';
    render();
  }

  function handleSoftkey(fk) {
    const st = CG50.State.get();
    const fin = st.financial;
    const isBegin = st.setup.payment === 'Begin';
    commitField();

    if (view === 'SMPL') {
      const { n, I, PV } = fin.smpl;
      const daysYr = st.setup.dateMode === '360' ? 360 : 365;
      const SI = -PV * (I / 100) * (n / daysYr);
      const SFV = -(PV - SI);
      if (fk === 'F1') { showResult('Simple Interest', [['SI', SI], ['SFV', -(PV + (-SI))]]); return true; }
      if (fk === 'F2') { showResult('Simple Interest', [['SFV', -PV + SI], ['SI', SI]]); return true; }
      if (fk === 'F6') { view = 'HOME'; render(); return true; }
    }

    if (view === 'CMPD') {
      if (fk === 'F6') { view = 'TVM_GRAPH'; render(); return true; }
      const map = { F1: 'n', F2: 'I', F3: 'PV', F4: 'PMT', F5: 'FV' };
      const target = map[fk];
      if (target) {
        const val = solveTVM(target, fin.cmpd, isBegin);
        if (Number.isFinite(val)) {
          fin.cmpd[target] = CG50.MathCore.cleanZero(val);
          CG50.State.save();
          showResult(`Compound Interest (${target})`, [[target === 'I' ? 'I%' : target, fin.cmpd[target]]]);
        } else {
          showResult('Compound Interest', [[target, 'No Solution']]);
        }
        return true;
      }
    }

    if (view === 'CASH') {
      if (fk === 'F5') { fin.cash.listIdx = (fin.cash.listIdx + 1) % 26; render(); return true; }
      if (fk === 'F6') { view = 'HOME'; render(); return true; }
      const cfs = st.lists[fin.cash.listIdx] || [];
      if (cfs.length === 0) { showResult('Cash Flow', [['Error', `List ${fin.cash.listIdx + 1} is empty`]]); return true; }
      const r = fin.cash.I / 100;
      const npvAt = (rate) => cfs.reduce((acc, cf, t) => acc + cf / Math.pow(1 + rate, t), 0);
      if (fk === 'F1') { showResult('Cash Flow', [['NPV', npvAt(r)]]); return true; }
      if (fk === 'F2') {
        const irr = CG50.MathCore.solveSingleRoot(rate => npvAt(rate), 0.1, -0.99, 10);
        showResult('Cash Flow', [['IRR (%)', irr !== null ? irr * 100 : NaN]]);
        return true;
      }
      if (fk === 'F3') {
        let cum = 0, pbp = NaN;
        for (let t = 0; t < cfs.length; t++) {
          const prev = cum; cum += cfs[t];
          if (t > 0 && prev < 0 && cum >= 0) { pbp = (t - 1) + (-prev) / cfs[t]; break; }
        }
        showResult('Cash Flow', [['PBP', pbp]]); return true;
      }
      if (fk === 'F4') {
        const nfv = npvAt(r) * Math.pow(1 + r, cfs.length - 1);
        showResult('Cash Flow', [['NFV', nfv]]); return true;
      }
    }

    if (view === 'AMRT') {
      const res = calcAmortization(fin.cmpd, fin.amrt.PM1, fin.amrt.PM2, isBegin);
      if (fk === 'F1') { showResult('Amortization', [['BAL', res.BAL]]); return true; }
      if (fk === 'F2') { showResult('Amortization', [['INT', res.INT]]); return true; }
      if (fk === 'F3') { showResult('Amortization', [['PRN', res.PRN]]); return true; }
      if (fk === 'F4') { showResult('Amortization', [['ΣINT', res.sumINT]]); return true; }
      if (fk === 'F5') { showResult('Amortization', [['ΣPRN', res.sumPRN]]); return true; }
      if (fk === 'F6') { showResult('Amortization', [['BAL', res.BAL], ['INT', res.INT], ['PRN', res.PRN], ['ΣINT', res.sumINT], ['ΣPRN', res.sumPRN]]); return true; }
    }

    if (view === 'CONV') {
      const { n, I } = fin.conv;
      if (fk === 'F1') { const eff = (Math.pow(1 + (I / 100) / n, n) - 1) * 100; showResult('Conversion', [['EFF (%)', eff]]); return true; }
      if (fk === 'F2') { const apr = n * (Math.pow(1 + I / 100, 1 / n) - 1) * 100; showResult('Conversion', [['APR (%)', apr]]); return true; }
      if (fk === 'F6') { view = 'HOME'; render(); return true; }
    }

    if (view === 'COST') {
      const c = fin.cost;
      if (fk === 'F1') { c.Cst = c.Sel * (1 - c.Mrg / 100); showResult('Cost/Sell/Margin', [['Cost', c.Cst]]); return true; }
      if (fk === 'F2') { c.Sel = c.Cst / (1 - c.Mrg / 100); showResult('Cost/Sell/Margin', [['Sell', c.Sel]]); return true; }
      if (fk === 'F3') { c.Mrg = ((c.Sel - c.Cst) / c.Sel) * 100; showResult('Cost/Sell/Margin', [['Margin (%)', c.Mrg]]); return true; }
      if (fk === 'F6') { view = 'HOME'; render(); return true; }
    }

    if (view === 'DAYS') {
      const d = fin.days;
      const dt1 = parseDateMMDDYYYY(d.d1), dt2 = parseDateMMDDYYYY(d.d2);
      if (fk === 'F1') {
        const diff = Math.round((dt2 - dt1) / 86400000);
        d.PRD = diff;
        showResult('Day Count', [['PRD (Days)', diff]]); return true;
      }
      if (fk === 'F2') {
        const out = new Date(dt1.getTime() + d.PRD * 86400000);
        showResult('Day Count', [['d2', formatDateMMDDYYYY(out)]]); return true;
      }
      if (fk === 'F6') { view = 'HOME'; render(); return true; }
    }

    if (view === 'DEPR') {
      const { n, I, PV, FV, j } = fin.depr;
      if (fk === 'F1') { // Straight-Line
        const sl = (PV - FV) / n;
        const rdv = Math.max(FV, PV - sl * j);
        showResult('Depreciation (SL)', [['SL', sl], ['RDV', rdv]]); return true;
      }
      if (fk === 'F2') { // Fixed Percentage
        const rate = 1 - Math.pow(FV / PV, 1 / n);
        let bv = PV, dep = 0;
        for (let k = 1; k <= j; k++) { dep = bv * rate; bv -= dep; }
        showResult('Depreciation (FP)', [['FP', dep], ['RDV', bv]]); return true;
      }
      if (fk === 'F3') { // Sum of Years' Digits
        const sumY = (n * (n + 1)) / 2;
        const dep = ((n - j + 1) / sumY) * (PV - FV);
        let acc = 0;
        for (let k = 1; k <= j; k++) acc += ((n - k + 1) / sumY) * (PV - FV);
        showResult('Depreciation (SYD)', [['SYD', dep], ['RDV', PV - acc]]); return true;
      }
      if (fk === 'F4') { // Declining Balance
        const rate = (I / 100) / n;
        let bv = PV, dep = 0;
        for (let k = 1; k <= j; k++) { dep = Math.min(bv - FV, bv * rate); bv -= dep; }
        showResult('Depreciation (DB)', [['DB', dep], ['RDV', bv]]); return true;
      }
      if (fk === 'F6') { view = 'HOME'; render(); return true; }
    }

    if (view === 'BOND') {
      const b = fin.bond;
      const dt1 = parseDateMMDDYYYY(b.d1), dt2 = parseDateMMDDYYYY(b.d2);
      const yrs = Math.max(0.5, (dt2 - dt1) / (365.25 * 86400000));
      const m = st.setup.periodsAnnual === 'Semi' ? 2 : 1;
      const n = Math.round(yrs * m);
      const cpnPmt = (b.CPN / 100) * 100 / m;
      const priceFromYield = (yld) => {
        const y = (yld / 100) / m;
        let p = 0;
        for (let k = 1; k <= n; k++) p += cpnPmt / Math.pow(1 + y, k);
        p += b.RDV / Math.pow(1 + y, n);
        return -p;
      };
      if (fk === 'F1') {
        b.PRC = priceFromYield(b.YLD);
        showResult('Bond Calculation', [['PRC', b.PRC], ['INT', 0], ['CST', b.PRC]]); return true;
      }
      if (fk === 'F2') {
        const y = CG50.MathCore.solveSingleRoot(yld => priceFromYield(yld) - b.PRC, b.YLD || 5, -50, 100);
        if (y !== null) b.YLD = y;
        showResult('Bond Calculation', [['YLD (%)', y ?? NaN]]); return true;
      }
      if (fk === 'F6') { view = 'HOME'; render(); return true; }
    }
    return true;
  }

  function handleKey(key) {
    if (view === 'HOME') {
      if (key === 'F6') { homePage = 1 - homePage; render(); return true; }
      const map0 = { F1: 'SMPL', F2: 'CMPD', F3: 'CASH', F4: 'AMRT', F5: 'CONV' };
      const map1 = { F1: 'COST', F2: 'DAYS', F3: 'DEPR', F4: 'BOND' };
      const target = (homePage === 0 ? map0 : map1)[key];
      if (target) { view = target; cursor = 0; scroll = 0; editing = false; render(); return true; }
      return false;
    }
    if (view === 'RESULT') {
      if (key === 'EXIT' || key === 'F1' || key === 'F6' || key === 'EXE') { view = resultBox ? resultBox.backView : 'HOME'; render(); return true; }
      return true;
    }
    if (view === 'TVM_GRAPH') {
      if (key === 'EXIT' || key === 'F1' || key === 'F6') { view = 'CMPD'; render(); return true; }
      return true;
    }

    if (/^F[1-6]$/.test(key)) return handleSoftkey(key);
    const fields = getFieldsForView(view);
    if (key === 'EXIT') { commitField(); view = 'HOME'; render(); return true; }
    if (key === 'UP') { commitField(); cursor = (cursor - 1 + fields.length) % fields.length; render(); return true; }
    if (key === 'DOWN') { commitField(); cursor = (cursor + 1) % fields.length; render(); return true; }
    if (key === 'DEL') { if (editing) { buf = buf.slice(0, -1); render(); } return true; }
    if (key === 'AC') { editing = false; buf = ''; render(); return true; }
    if (key === 'EXE') { commitField(); cursor = (cursor + 1) % fields.length; render(); return true; }
    if (key === 'NEG') { insertText('-'); return true; }
    if (key === 'FRAC') { insertText('/'); return true; }
    if (typeof key === 'string' && key.length === 1) { insertText(key); return true; }
    return true;
  }

  CG50.Apps.FIN = {
    onEnter,
    render,
    handleKey,
    insertText
  };
})(window);
