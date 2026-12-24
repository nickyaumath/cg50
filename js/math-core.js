/* ============================================================================
 * CASIO fx-CG50 Emulator - Core Math Engine (math-core.js)
 * Complete expression parser, evaluator, complex arithmetic, matrices/vectors,
 * numerical calculus (d/dx, d2/dx2, ∫dx, Σ, SolveN), exact fraction/π/surd
 * recognizer, polynomial root finder (deg 2-6), and linear system solver.
 * ============================================================================ */
(function (global) {
  'use strict';

  const CG50 = (global.CG50 = global.CG50 || {});

  // ---------- Complex Number Helpers ----------
  function C(re, im = 0) {
    return { __type: 'complex', re: +re, im: +im };
  }
  function isComplex(v) {
    return v && typeof v === 'object' && v.__type === 'complex';
  }
  function isMatrix(v) {
    return v && typeof v === 'object' && v.__type === 'matrix';
  }
  function isList(v) {
    return v && typeof v === 'object' && v.__type === 'list';
  }
  function toComplex(v) {
    if (isComplex(v)) return v;
    if (typeof v === 'number') return C(v, 0);
    throw new CalcError('Argument ERROR');
  }
  function toReal(v) {
    if (typeof v === 'number') return v;
    if (isComplex(v)) {
      if (Math.abs(v.im) < 1e-12) return v.re;
      throw new CalcError('Non-Real ERROR');
    }
    throw new CalcError('Argument ERROR');
  }
  function cleanZero(x) {
    return Math.abs(x) < 1e-13 ? 0 : x;
  }
  function simplifyComplex(c, complexMode) {
    const re = cleanZero(c.re);
    const im = cleanZero(c.im);
    if (!Number.isFinite(re) || !Number.isFinite(im)) {
      throw new CalcError('Ma ERROR');
    }
    if (im === 0) return re;
    if (complexMode === 'Real') throw new CalcError('Non-Real ERROR');
    return C(re, im);
  }

  class CalcError extends Error {
    constructor(msg) {
      super(msg);
      this.name = 'CalcError';
      this.calcMessage = msg;
    }
  }

  function cAdd(a, b) { return C(a.re + b.re, a.im + b.im); }
  function cSub(a, b) { return C(a.re - b.re, a.im - b.im); }
  function cMul(a, b) { return C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re); }
  function cDiv(a, b) {
    const d = b.re * b.re + b.im * b.im;
    if (d === 0) throw new CalcError('Ma ERROR');
    return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d);
  }
  function cAbs(a) { return Math.hypot(a.re, a.im); }
  function cArg(a) { return Math.atan2(a.im, a.re); }
  function cConj(a) { return C(a.re, -a.im); }
  function cExp(a) {
    const e = Math.exp(a.re);
    return C(e * Math.cos(a.im), e * Math.sin(a.im));
  }
  function cLn(a) {
    const r = cAbs(a);
    if (r === 0) throw new CalcError('Ma ERROR');
    return C(Math.log(r), cArg(a));
  }
  function cPow(a, b) {
    if (a.re === 0 && a.im === 0) {
      if (b.re === 0 && b.im === 0) return C(1, 0);
      if (b.re > 0 && b.im === 0) return C(0, 0);
      throw new CalcError('Ma ERROR');
    }
    if (a.im === 0 && b.im === 0) {
      if (a.re > 0) return C(Math.pow(a.re, b.re), 0);
      if (Number.isInteger(b.re)) return C(Math.pow(a.re, b.re), 0);
      // Odd integer denominator root of negative real (e.g. (-8)^(1/3))
      const frac = approxFraction(b.re, 100);
      if (frac && Math.abs(frac.n / frac.d - b.re) < 1e-12 && frac.d % 2 === 1) {
        const mag = Math.pow(Math.abs(a.re), b.re);
        return C(frac.n % 2 === 0 ? mag : -mag, 0);
      }
    }
    return cExp(cMul(b, cLn(a)));
  }
  function cSqrt(a) { return cPow(a, C(0.5, 0)); }
  function cSin(z) { return C(Math.sin(z.re) * Math.cosh(z.im), Math.cos(z.re) * Math.sinh(z.im)); }
  function cCos(z) { return C(Math.cos(z.re) * Math.cosh(z.im), -Math.sin(z.re) * Math.sinh(z.im)); }
  function cTan(z) { return cDiv(cSin(z), cCos(z)); }
  function cSinh(z) { return C(Math.sinh(z.re) * Math.cos(z.im), Math.cosh(z.re) * Math.sin(z.im)); }
  function cCosh(z) { return C(Math.cosh(z.re) * Math.cos(z.im), Math.sinh(z.re) * Math.sin(z.im)); }
  function cTanh(z) { return cDiv(cSinh(z), cCosh(z)); }

  // ---------- Matrix Helpers ----------
  function Mat(rows, cols, data) {
    const arr = [];
    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let c = 0; c < cols; c++) {
        row.push(data && data[r] && data[r][c] !== undefined ? data[r][c] : 0);
      }
      arr.push(row);
    }
    return { __type: 'matrix', rows, cols, data: arr };
  }
  function ListVal(items) {
    return { __type: 'list', items: items.slice() };
  }

  function matClone(m) {
    return Mat(m.rows, m.cols, m.data.map(r => r.slice()));
  }
  function matAdd(A, B, sign = 1) {
    if (A.rows !== B.rows || A.cols !== B.cols) throw new CalcError('Dimension ERROR');
    const out = Mat(A.rows, A.cols);
    for (let r = 0; r < A.rows; r++) {
      for (let c = 0; c < A.cols; c++) {
        out.data[r][c] = cleanZero(toReal(A.data[r][c]) + sign * toReal(B.data[r][c]));
      }
    }
    return out;
  }
  function matScale(A, k) {
    const s = toReal(k);
    const out = Mat(A.rows, A.cols);
    for (let r = 0; r < A.rows; r++) {
      for (let c = 0; c < A.cols; c++) {
        out.data[r][c] = cleanZero(toReal(A.data[r][c]) * s);
      }
    }
    return out;
  }
  function matMul(A, B) {
    if (A.cols !== B.rows) throw new CalcError('Dimension ERROR');
    const out = Mat(A.rows, B.cols);
    for (let r = 0; r < A.rows; r++) {
      for (let c = 0; c < B.cols; c++) {
        let sum = 0;
        for (let k = 0; k < A.cols; k++) sum += toReal(A.data[r][k]) * toReal(B.data[k][c]);
        out.data[r][c] = cleanZero(sum);
      }
    }
    return out;
  }
  function matTranspose(A) {
    const out = Mat(A.cols, A.rows);
    for (let r = 0; r < A.rows; r++) {
      for (let c = 0; c < A.cols; c++) out.data[c][r] = A.data[r][c];
    }
    return out;
  }
  function matIdentity(n) {
    n = Math.round(toReal(n));
    if (n < 1 || n > 20) throw new CalcError('Argument ERROR');
    const out = Mat(n, n);
    for (let i = 0; i < n; i++) out.data[i][i] = 1;
    return out;
  }
  function matDet(A) {
    if (A.rows !== A.cols) throw new CalcError('Dimension ERROR');
    const n = A.rows;
    const M = A.data.map(r => r.map(toReal));
    let det = 1;
    for (let i = 0; i < n; i++) {
      let pivot = i;
      for (let r = i + 1; r < n; r++) {
        if (Math.abs(M[r][i]) > Math.abs(M[pivot][i])) pivot = r;
      }
      if (Math.abs(M[pivot][i]) < 1e-13) return 0;
      if (pivot !== i) {
        const tmp = M[i]; M[i] = M[pivot]; M[pivot] = tmp;
        det = -det;
      }
      det *= M[i][i];
      for (let r = i + 1; r < n; r++) {
        const f = M[r][i] / M[i][i];
        for (let c = i; c < n; c++) M[r][c] -= f * M[i][c];
      }
    }
    return cleanZero(det);
  }
  function matInv(A) {
    if (A.rows !== A.cols) throw new CalcError('Dimension ERROR');
    const n = A.rows;
    const M = A.data.map((r, i) => {
      const id = new Array(n).fill(0);
      id[i] = 1;
      return r.map(toReal).concat(id);
    });
    for (let i = 0; i < n; i++) {
      let pivot = i;
      for (let r = i + 1; r < n; r++) {
        if (Math.abs(M[r][i]) > Math.abs(M[pivot][i])) pivot = r;
      }
      if (Math.abs(M[pivot][i]) < 1e-13) throw new CalcError('Ma ERROR');
      if (pivot !== i) { const tmp = M[i]; M[i] = M[pivot]; M[pivot] = tmp; }
      const p = M[i][i];
      for (let c = 0; c < 2 * n; c++) M[i][c] /= p;
      for (let r = 0; r < n; r++) {
        if (r === i) continue;
        const f = M[r][i];
        for (let c = 0; c < 2 * n; c++) M[r][c] -= f * M[i][c];
      }
    }
    const out = Mat(n, n);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) out.data[r][c] = cleanZero(M[r][c + n]);
    }
    return out;
  }
  function matPow(A, p) {
    if (A.rows !== A.cols) throw new CalcError('Dimension ERROR');
    const k = Math.round(toReal(p));
    if (Math.abs(k - toReal(p)) > 1e-9) throw new CalcError('Argument ERROR');
    if (k === 0) return matIdentity(A.rows);
    if (k === -1) return matInv(A);
    let base = k < 0 ? matInv(A) : matClone(A);
    let exp = Math.abs(k);
    let res = matIdentity(A.rows);
    while (exp > 0) {
      if (exp & 1) res = matMul(res, base);
      exp >>= 1;
      if (exp > 0) base = matMul(base, base);
    }
    return res;
  }
  function matRref(A, reduced = true) {
    const M = A.data.map(r => r.map(toReal));
    const rows = A.rows, cols = A.cols;
    let lead = 0;
    for (let r = 0; r < rows && lead < cols; r++) {
      let i = r;
      while (i < rows && Math.abs(M[i][lead]) < 1e-12) i++;
      if (i === rows) { lead++; r--; continue; }
      const tmp = M[i]; M[i] = M[r]; M[r] = tmp;
      const lv = M[r][lead];
      for (let c = 0; c < cols; c++) M[r][c] /= lv;
      for (let k = reduced ? 0 : r + 1; k < rows; k++) {
        if (k === r) continue;
        const f = M[k][lead];
        for (let c = 0; c < cols; c++) M[k][c] -= f * M[r][c];
      }
      lead++;
    }
    return Mat(rows, cols, M.map(row => row.map(cleanZero)));
  }
  function matAugment(A, B) {
    if (A.rows !== B.rows) throw new CalcError('Dimension ERROR');
    return Mat(A.rows, A.cols + B.cols, A.data.map((r, i) => r.concat(B.data[i])));
  }
  function vecFlatten(A) {
    const vals = [];
    for (let r = 0; r < A.rows; r++) for (let c = 0; c < A.cols; c++) vals.push(toReal(A.data[r][c]));
    return vals;
  }
  function dotProduct(A, B) {
    const a = vecFlatten(A), b = vecFlatten(B);
    if (a.length !== b.length) throw new CalcError('Dimension ERROR');
    return cleanZero(a.reduce((s, v, i) => s + v * b[i], 0));
  }
  function crossProduct(A, B) {
    const a = vecFlatten(A), b = vecFlatten(B);
    if (a.length === 2 && b.length === 2) return Mat(1, 3, [[0, 0, cleanZero(a[0] * b[1] - a[1] * b[0])]]);
    if (a.length !== 3 || b.length !== 3) throw new CalcError('Dimension ERROR');
    return Mat(1, 3, [[
      cleanZero(a[1] * b[2] - a[2] * b[1]),
      cleanZero(a[2] * b[0] - a[0] * b[2]),
      cleanZero(a[0] * b[1] - a[1] * b[0])
    ]]);
  }
  function vecNorm(A) {
    const a = vecFlatten(A);
    return cleanZero(Math.sqrt(a.reduce((s, v) => s + v * v, 0)));
  }

  // ---------- Exact Rational / π / Surd Recognizer ----------
  function gcd(a, b) {
    a = Math.abs(Math.round(a));
    b = Math.abs(Math.round(b));
    while (b) { const t = a % b; a = b; b = t; }
    return a || 1;
  }
  function lcm(a, b) {
    a = Math.abs(Math.round(a));
    b = Math.abs(Math.round(b));
    if (a === 0 || b === 0) return 0;
    return (a / gcd(a, b)) * b;
  }

  function approxFraction(x, maxDen = 1000, tol = 1e-10) {
    if (!Number.isFinite(x)) return null;
    const sign = x < 0 ? -1 : 1;
    const ax = Math.abs(x);
    if (ax > 1e9) return null;
    let h1 = 1, h2 = 0, k1 = 0, k2 = 1;
    let b = ax;
    for (let iter = 0; iter < 30; iter++) {
      const a = Math.floor(b);
      const h = a * h1 + h2;
      const k = a * k1 + k2;
      if (k > maxDen) break;
      h2 = h1; h1 = h;
      k2 = k1; k1 = k;
      if (Math.abs(ax - h1 / k1) <= tol * Math.max(1, ax)) {
        return { n: sign * h1, d: k1 };
      }
      const rem = b - a;
      if (rem < 1e-13) break;
      b = 1 / rem;
    }
    if (k1 > 0 && Math.abs(ax - h1 / k1) <= tol * Math.max(1, ax)) {
      return { n: sign * h1, d: k1 };
    }
    return null;
  }

  function simplifyRadical(n) {
    // Returns { out, rad } where sqrt(n) = out * sqrt(rad)
    let out = 1, rad = Math.round(n);
    for (let p = 2; p * p <= rad; p++) {
      while (rad % (p * p) === 0) {
        out *= p;
        rad /= p * p;
      }
    }
    return { out, rad };
  }

  // Recognize exact representation: integer, fraction, rational*π, rational*sqrt(k), (a ± b*sqrt(k))/c
  function recognizeExact(x, fracMode = 'd/c') {
    if (typeof x !== 'number' || !Number.isFinite(x)) return null;
    if (Math.abs(x) < 1e-12) return { type: 'int', n: 0, text: '0' };

    // 1. Integer
    if (Math.abs(x - Math.round(x)) < 1e-11 && Math.abs(x) < 1e10) {
      const n = Math.round(x);
      return { type: 'int', n, text: String(n) };
    }

    // 2. Simple fraction
    const f = approxFraction(x, 1000, 1e-10);
    if (f && f.d > 1) {
      return { type: 'frac', n: f.n, d: f.d, fracMode };
    }

    // 3. Rational multiple of π (just like Image 4: 1/12 π, 5/12 π!)
    const fPi = approxFraction(x / Math.PI, 360, 1e-9);
    if (fPi && fPi.n !== 0) {
      return { type: 'pi_frac', n: fPi.n, d: fPi.d };
    }

    // 4. Rational multiple of sqrt(k) for square-free k in 2..99
    const sqFree = [2, 3, 5, 6, 7, 10, 11, 13, 14, 15, 17, 19, 21, 22, 23, 26, 29, 30, 31, 33, 34, 35, 37, 38, 39, 41, 42, 43, 46, 47, 51, 53, 55, 57, 58, 59, 61, 62, 65, 66, 67, 69, 70, 71, 73, 74, 77, 78, 79, 82, 83, 85, 86, 87, 89, 91, 93, 94, 95, 97];
    for (const k of sqFree) {
      const fk = approxFraction(x / Math.sqrt(k), 120, 1e-9);
      if (fk && fk.n !== 0) {
        return { type: 'surd', a: 0, b: fk.n, k, d: fk.d };
      }
    }

    // 5. Quadratic surd (a + b*sqrt(k)) / d for small denominators d in 1..24
    for (const k of [2, 3, 5, 6, 7, 10, 11, 13, 14, 15, 17, 19, 21, 23, 29, 30, 33, 37, 41]) {
      const sk = Math.sqrt(k);
      for (let d = 1; d <= 12; d++) {
        const dx = d * x;
        for (let b = -12; b <= 12; b++) {
          if (b === 0) continue;
          const a = Math.round(dx - b * sk);
          if (Math.abs(a) <= 40 && Math.abs((a + b * sk) / d - x) < 1e-9) {
            const g = gcd(gcd(Math.abs(a), Math.abs(b)), d);
            return { type: 'surd', a: a / g, b: b / g, k, d: d / g };
          }
        }
      }
    }
    return null;
  }

  // ---------- Number Formatting (Norm1 / Norm2 / Fix / Sci) ----------
  function formatReal(val, setup) {
    if (!Number.isFinite(val)) return 'Math ERROR';
    val = cleanZero(val);
    if (val === 0) {
      if (setup && setup.displayMode === 'Fix') return (0).toFixed(setup.displayDigits || 2);
      if (setup && setup.displayMode === 'Sci') return (0).toExponential(Math.max(0, (setup.displayDigits || 3) - 1)).replace('e+', '×10^').replace('e', '×10^');
      return '0';
    }
    const mode = (setup && setup.displayMode) || 'Norm1';
    const digs = (setup && setup.displayDigits) || 2;
    const abs = Math.abs(val);

    if (mode === 'Fix') return val.toFixed(digs);
    if (mode === 'Sci') {
      const s = val.toExponential(Math.max(0, digs - 1));
      const [m, e] = s.split('e');
      return `${m}×10^${parseInt(e, 10)}`;
    }
    // Norm1: sci if < 1e-2 or >= 1e10; Norm2: sci if < 1e-9 or >= 1e10
    const lowThresh = mode === 'Norm2' ? 1e-9 : 1e-2;
    if (abs >= 1e10 || abs < lowThresh) {
      const s = Number(val.toPrecision(10)).toExponential();
      const [m, e] = s.split('e');
      return `${m}×10^${parseInt(e, 10)}`;
    }
    let str = Number(val.toPrecision(10)).toString();
    if (str.includes('e')) {
      const [m, e] = str.split('e');
      return `${m}×10^${parseInt(e, 10)}`;
    }
    return str;
  }

  function formatValuePlain(val, setup, preferExact = false) {
    if (typeof val === 'number') {
      if (preferExact && setup && setup.inputOutput === 'Math') {
        const ex = recognizeExact(val, setup.fracResult);
        if (ex) return exactToPlain(ex);
      }
      return formatReal(val, setup);
    }
    if (isComplex(val)) {
      if (setup && setup.complexMode === 'r∠θ') {
        const r = cAbs(val);
        let th = cArg(val);
        if (setup.angle === 'Deg') th = th * 180 / Math.PI;
        else if (setup.angle === 'Gra') th = th * 200 / Math.PI;
        return `${formatReal(r, setup)}∠${formatReal(th, setup)}`;
      }
      const reS = cleanZero(val.re) === 0 ? '' : formatReal(val.re, setup);
      const imAbs = Math.abs(val.im);
      const imNum = Math.abs(imAbs - 1) < 1e-12 ? '' : formatReal(imAbs, setup);
      if (!reS) return `${val.im < 0 ? '-' : ''}${imNum}i`;
      return `${reS}${val.im < 0 ? '-' : '+'}${imNum}i`;
    }
    if (isList(val)) {
      return '{' + val.items.map(x => formatValuePlain(x, setup, preferExact)).join(', ') + '}';
    }
    if (isMatrix(val)) {
      return '[' + val.data.map(r => '[' + r.map(x => formatValuePlain(x, setup, preferExact)).join(',') + ']').join('') + ']';
    }
    return String(val);
  }

  function exactToPlain(ex) {
    if (ex.type === 'int') return String(ex.n);
    if (ex.type === 'frac') {
      if (ex.fracMode === 'ab/c' && Math.abs(ex.n) > ex.d) {
        const sign = ex.n < 0 ? '-' : '';
        const an = Math.abs(ex.n);
        const whole = Math.floor(an / ex.d);
        const rem = an % ex.d;
        return `${sign}${whole}⌟${rem}⌟${ex.d}`;
      }
      return `${ex.n}/${ex.d}`;
    }
    if (ex.type === 'pi_frac') {
      if (ex.d === 1) return ex.n === 1 ? 'π' : ex.n === -1 ? '-π' : `${ex.n}π`;
      return `${ex.n}/${ex.d}π`;
    }
    if (ex.type === 'surd') {
      const bStr = ex.b === 1 ? `√${ex.k}` : ex.b === -1 ? `-√${ex.k}` : `${ex.b}√${ex.k}`;
      const num = ex.a === 0 ? bStr : `${ex.a}${ex.b > 0 ? '+' : ''}${bStr}`;
      return ex.d === 1 ? num : `(${num})/${ex.d}`;
    }
    return '';
  }

  // ---------- Angle Conversions ----------
  function angleToRad(x, mode) {
    if (mode === 'Deg') return x * Math.PI / 180;
    if (mode === 'Gra') return x * Math.PI / 200;
    return x;
  }
  function radToAngle(x, mode) {
    if (mode === 'Deg') return x * 180 / Math.PI;
    if (mode === 'Gra') return x * 200 / Math.PI;
    return x;
  }

  // ---------- Factorial / nPr / nCr ----------
  function factorial(n) {
    if (n < 0 || !Number.isFinite(n)) throw new CalcError('Ma ERROR');
    if (Math.abs(n - Math.round(n)) < 1e-12) {
      const k = Math.round(n);
      if (k > 170) throw new CalcError('Ma ERROR');
      let res = 1;
      for (let i = 2; i <= k; i++) res *= i;
      return res;
    }
    // Gamma(n+1) via Lanczos
    return Math.exp(CG50.StatsCore ? CG50.StatsCore.lgamma(n + 1) : lgammaBasic(n + 1));
  }
  function lgammaBasic(z) {
    const g = 7;
    const p = [0.99999999999980993, 676.5203681218851, -1259.1392167224028,
      771.32342877765313, -176.61502916214059, 12.507343278686905,
      -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lgammaBasic(1 - z);
    z -= 1;
    let x = p[0];
    for (let i = 1; i < g + 2; i++) x += p[i] / (z + i);
    const t = z + g + 0.5;
    return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
  }
  function nPr(n, r) {
    n = Math.round(n); r = Math.round(r);
    if (n < 0 || r < 0 || r > n) throw new CalcError('Ma ERROR');
    let res = 1;
    for (let i = 0; i < r; i++) res *= (n - i);
    return res;
  }
  function nCr(n, r) {
    n = Math.round(n); r = Math.round(r);
    if (n < 0 || r < 0 || r > n) throw new CalcError('Ma ERROR');
    r = Math.min(r, n - r);
    let res = 1;
    for (let i = 1; i <= r; i++) res = res * (n - r + i) / i;
    return Math.round(res);
  }

  // ---------- Tokenizer & Recursive-Descent Parser ----------
  // Supports Casio fx-CG50 syntax:
  //   - Implicit multiplication: 2x, 4sin x, 2π, (x+1)(x-1), 3Mat A, 2√5
  //   - Functions without parens for single term: sin x, cos 2x, ln 5, √2, ∛8
  //   - Multi-arg functions: SolveN(eq, var, lo, hi), d/dx(expr, x0), d2/dx2(expr, x0),
  //     ∫(expr, a, b), Σ(expr, var, a, b), logab(a, b), GCD(a,b), LCM(a,b), MOD(a,b),
  //     Augment(Mat A, Mat B), DotP(Vct A, Vct B), CrossP(Vct A, Vct B), etc.
  //   - Postfix: !, ², ⁻¹, °, r, g
  //   - Operators: +, -, ×, *, ÷, /, ^, ˣ√, nPr, nCr, ∠, → (store), =
  //   - Matrices: [[1,2][3,4]] or Mat A..Z, Vct A..Z
  //   - Lists: {1,2,3} or List 1..26
  //   - Scientific notation: ×10^ or E (e.g. 1E-5, 2.5×10^3)

  const FUNC_NAMES = [
    'SolveN', 'Solve', 'd²/dx²', 'd2/dx2', 'd/dx', '∫dx', '∫', 'Σ',
    'logab', 'sin⁻¹', 'cos⁻¹', 'tan⁻¹', 'sinh⁻¹', 'cosh⁻¹', 'tanh⁻¹',
    'asin', 'acos', 'atan', 'asinh', 'acosh', 'atanh',
    'sinh', 'cosh', 'tanh', 'sin', 'cos', 'tan',
    'log', 'ln', 'Abs', 'abs', 'Intg', 'Int', 'Frac', 'Rnd', 'GCD', 'LCM', 'MOD',
    'Arg', 'Conjg', 'ReP', 'ImP', 'Det', 'Trn', 'Identity', 'Iden', 'Augment', 'Aug',
    'Ref', 'Rref', 'Dim', 'DotP', 'CrossP', 'UnitV', 'Norm', 'Angle',
    'Sum', 'Prod', 'Mean', 'Median', 'Min', 'Max', 'Seq', 'Fill',
    'RanInt#', 'RanNorm#', 'RanBin#', 'Ran#',
    'Npd', 'Ncd', 'InvN', 'Bpd', 'Bcd', 'InvB', 'Ppd', 'Pcd', 'InvP',
    'FMin', 'FMax', 'Pol', 'Rec', '√', '∛', 'exp', 'sqrt'
  ].sort((a, b) => b.length - a.length);

  function preprocess(expr) {
    return String(expr)
      .replace(/−/g, '-')
      .replace(/×10\^/g, 'E')
      .replace(/⏨/g, 'E')
      .replace(/\*10\^/g, 'E')
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/²/g, '^2')
      .replace(/³/g, '^3')
      .replace(/⁻¹/g, '^(-1)')
      .replace(/(\d)([a-zA-Zπθ√])/g, '$1*$2') // wait: handle carefully in tokenizer instead!
      ;
  }

  function tokenize(raw) {
    const s = String(raw)
      .replace(/−/g, '-')
      .replace(/×10\^/g, '⏨')
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/(\r\n|\n)/g, ' ');

    const tokens = [];
    let i = 0;
    const len = s.length;

    while (i < len) {
      const ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }

      // Numbers (including scientific E or ⏨)
      if (/[0-9.]/.test(ch)) {
        let start = i;
        while (i < len && /[0-9.]/.test(s[i])) i++;
        if (i < len && (s[i] === 'E' || s[i] === '⏨')) {
          const next = s[i + 1];
          if (next && /[0-9+\-]/.test(next)) {
            i++;
            if (s[i] === '+' || s[i] === '-') i++;
            while (i < len && /[0-9]/.test(s[i])) i++;
          }
        }
        const numStr = s.slice(start, i).replace('⏨', 'e').replace('E', 'e');
        const val = Number(numStr);
        if (Number.isNaN(val)) throw new CalcError('Syntax ERROR');
        tokens.push({ type: 'num', value: val });
        continue;
      }

      // Special multi-char keywords: Mat A, Vct A, List 1, Ans, nPr, nCr, x√
      const rest = s.slice(i);
      const matMatch = rest.match(/^(Mat|Vct)\s*([A-Z]|Ans)\b/);
      if (matMatch) {
        tokens.push({ type: 'matref', kind: matMatch[1], name: matMatch[2] });
        i += matMatch[0].length;
        continue;
      }
      const listMatch = rest.match(/^List\s*(\d+|Ans)\b/);
      if (listMatch) {
        tokens.push({ type: 'listref', name: listMatch[1] });
        i += listMatch[0].length;
        continue;
      }
      if (/^Ans\b/.test(rest)) {
        tokens.push({ type: 'var', name: 'Ans' });
        i += 3;
        continue;
      }
      if (/^(nPr|P)(?=[0-9(\s])/.test(rest) && tokens.length && ['num', 'var', 'rparen'].includes(tokens[tokens.length - 1].type) && rest.startsWith('nPr')) {
        tokens.push({ type: 'op', value: 'nPr' });
        i += 3;
        continue;
      }
      if (rest.startsWith('nPr')) {
        tokens.push({ type: 'op', value: 'nPr' });
        i += 3;
        continue;
      }
      if (rest.startsWith('nCr')) {
        tokens.push({ type: 'op', value: 'nCr' });
        i += 3;
        continue;
      }
      if (rest.startsWith('ˣ√')) {
        tokens.push({ type: 'op', value: 'xroot' });
        i += 2;
        continue;
      }
      if (rest.startsWith('⁻¹')) {
        tokens.push({ type: 'postfix', value: 'inv' });
        i += 2;
        continue;
      }
      if (ch === '²') {
        tokens.push({ type: 'postfix', value: 'sq' });
        i++;
        continue;
      }
      if (ch === '³') {
        tokens.push({ type: 'postfix', value: 'cube' });
        i++;
        continue;
      }
      if (rest.startsWith('10^')) {
        tokens.push({ type: 'num', value: 10 });
        tokens.push({ type: 'op', value: '^' });
        i += 3;
        continue;
      }
      if (rest.startsWith('e^')) {
        tokens.push({ type: 'const', name: 'e' });
        tokens.push({ type: 'op', value: '^' });
        i += 2;
        continue;
      }
      if (rest.startsWith('▶r∠θ') || rest.startsWith('▶a+bi') || rest.startsWith('▶DMS')) {
        const tag = rest.startsWith('▶r∠θ') ? '▶r∠θ' : rest.startsWith('▶a+bi') ? '▶a+bi' : '▶DMS';
        tokens.push({ type: 'convert', value: tag });
        i += tag.length;
        continue;
      }

      // Check function names (sorted longest-first, so e.g. 'sinh' matches before 'sin',
      // while 'sinx' cleanly matches 'sin' followed by variable 'x' just like Casio!)
      let matchedFn = null;
      for (const fn of FUNC_NAMES) {
        if (rest.startsWith(fn)) {
          // Only block prefix match if remaining letters form another known identifier (e.g. 'Ans')
          const after = rest.slice(fn.length);
          if (fn === 'e' && after && /^[a-zA-Z]/.test(after)) continue;
          matchedFn = fn;
          break;
        }
      }
      if (matchedFn) {
        tokens.push({ type: 'func', name: matchedFn });
        i += matchedFn.length;
        continue;
      }

      // Constants & Variables
      if (ch === 'π') { tokens.push({ type: 'const', name: 'pi' }); i++; continue; }
      if (ch === 'e' && (!s[i + 1] || !/[a-zA-Z]/.test(s[i + 1]))) {
        tokens.push({ type: 'const', name: 'e' }); i++; continue;
      }
      if (ch === 'i' && (!s[i + 1] || !/[a-zA-Z]/.test(s[i + 1]))) {
        tokens.push({ type: 'const', name: 'i' }); i++; continue;
      }
      if (ch === 'θ') { tokens.push({ type: 'var', name: 'θ' }); i++; continue; }

      // Sequence vars in Recursion: a_{n+1}, an, bn, cn
      const seqMatch = rest.match(/^([abc])(n\+1|n\+2|n)\b/);
      if (seqMatch) {
        tokens.push({ type: 'var', name: seqMatch[0] });
        i += seqMatch[0].length;
        continue;
      }
      // Graph vars: Y1..Y20
      const yMatch = rest.match(/^Y(\d{1,2})\b/);
      if (yMatch) {
        tokens.push({ type: 'yvar', index: parseInt(yMatch[1], 10) });
        i += yMatch[0].length;
        continue;
      }
      // Single letter variable A-Z or x, t, n, r
      if (/[A-Za-z]/.test(ch)) {
        tokens.push({ type: 'var', name: ch });
        i++;
        continue;
      }

      // Operators & delimiters
      if ('+-*/^=→∠,!'.includes(ch)) {
        if (ch === ',') tokens.push({ type: 'comma' });
        else if (ch === '!') tokens.push({ type: 'postfix', value: '!' });
        else if (ch === '→') tokens.push({ type: 'store' });
        else if (ch === '=') tokens.push({ type: 'eq' });
        else tokens.push({ type: 'op', value: ch });
        i++;
        continue;
      }
      if (ch === '°') { tokens.push({ type: 'postfix', value: 'deg' }); i++; continue; }
      if (ch === '(') { tokens.push({ type: 'lparen' }); i++; continue; }
      if (ch === ')') { tokens.push({ type: 'rparen' }); i++; continue; }
      if (ch === '[') { tokens.push({ type: 'lbrack' }); i++; continue; }
      if (ch === ']') { tokens.push({ type: 'rbrack' }); i++; continue; }
      if (ch === '{') { tokens.push({ type: 'lbrace' }); i++; continue; }
      if (ch === '}') { tokens.push({ type: 'rbrace' }); i++; continue; }
      if (ch === '⏨') {
        tokens.push({ type: 'op', value: '*' });
        tokens.push({ type: 'num', value: 10 });
        tokens.push({ type: 'op', value: '^' });
        i++;
        continue;
      }
      if (ch === '⌟') {
        tokens.push({ type: 'fracsep' });
        i++;
        continue;
      }

      throw new CalcError('Syntax ERROR');
    }
    return tokens;
  }

  // Insert implicit multiplication tokens where Casio allows it
  function insertImplicitMul(tokens) {
    const out = [];
    for (let i = 0; i < tokens.length; i++) {
      const cur = tokens[i];
      if (out.length > 0) {
        const prev = out[out.length - 1];
        const prevIsVal = ['num', 'const', 'var', 'matref', 'listref', 'yvar', 'rparen', 'rbrack', 'rbrace', 'postfix'].includes(prev.type);
        const curStartsVal = ['num', 'const', 'var', 'matref', 'listref', 'yvar', 'func', 'lparen', 'lbrace'].includes(cur.type);
        if (prevIsVal && curStartsVal) {
          // Don't insert * between Mat/Vct and [ or between func and (
          // Also handle Y1(x) as function call
          if (prev.type === 'yvar' && cur.type === 'lparen') {
            // keep adjacent for Y1(x)
          } else {
            out.push({ type: 'op', value: '*', implicit: true });
          }
        }
      }
      out.push(cur);
    }
    return out;
  }

  // ---------- AST Parser ----------
  function parseTokens(rawTokens) {
    const tokens = insertImplicitMul(rawTokens);
    let pos = 0;

    function peek(off = 0) { return tokens[pos + off]; }
    function consume() { return tokens[pos++]; }

    function parseTop() {
      let left = parseEquation();
      if (peek() && peek().type === 'convert') {
        const conv = consume().value;
        left = { type: 'convert', expr: left, mode: conv };
      }
      if (peek() && peek().type === 'store') {
        consume();
        const target = consume();
        if (!target || !['var', 'matref', 'listref'].includes(target.type)) {
          throw new CalcError('Syntax ERROR');
        }
        return { type: 'store', expr: left, target };
      }
      return left;
    }

    function parseEquation() {
      let left = parseAddSub();
      if (peek() && peek().type === 'eq') {
        consume();
        const right = parseAddSub();
        return { type: 'eq', left, right };
      }
      return left;
    }

    function parseAddSub() {
      let left = parseMulDiv();
      while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const right = parseMulDiv();
        left = { type: 'binop', op, left, right };
      }
      return left;
    }

    function parseMulDiv() {
      let left = parseImplicitOrComb();
      while (peek() && peek().type === 'op' && (peek().value === '*' || peek().value === '/' || peek().value === '∠') && !peek().implicit) {
        const op = consume().value;
        const right = parseImplicitOrComb();
        left = { type: 'binop', op, left, right };
      }
      return left;
    }

    // Casio gives implicit multiplication (like 1/2π or sin 2x) higher precedence than explicit * /
    function parseImplicitOrComb() {
      let left = parseUnary();
      while (peek() && peek().type === 'op' && (peek().implicit || peek().value === 'nPr' || peek().value === 'nCr' || peek().value === 'xroot')) {
        const op = consume().value;
        const right = parseUnary();
        left = { type: 'binop', op, left, right };
      }
      return left;
    }

    function parseUnary() {
      if (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const operand = parseUnary();
        return op === '-' ? { type: 'neg', operand } : operand;
      }
      return parsePower();
    }

    function parsePower() {
      let base = parsePostfix();
      if (peek() && peek().type === 'op' && peek().value === '^') {
        consume();
        const exp = parseUnary();
        return { type: 'binop', op: '^', left: base, right: exp };
      }
      return base;
    }

    function parsePostfix() {
      let node = parsePrimary();
      while (peek() && peek().type === 'postfix') {
        const pf = consume().value;
        node = { type: 'postfix', op: pf, operand: node };
      }
      // Handle Casio fraction separator a⌟b or a⌟b⌟c
      if (peek() && peek().type === 'fracsep') {
        consume();
        const second = parsePrimary();
        if (peek() && peek().type === 'fracsep') {
          consume();
          const third = parsePrimary();
          node = { type: 'mixedfrac', whole: node, num: second, den: third };
        } else {
          node = { type: 'binop', op: '/', left: node, right: second };
        }
      }
      return node;
    }

    function parsePrimary() {
      const t = peek();
      if (!t) throw new CalcError('Syntax ERROR');

      if (t.type === 'num') { consume(); return { type: 'num', value: t.value }; }
      if (t.type === 'const') { consume(); return { type: 'const', name: t.name }; }
      if (t.type === 'var') { consume(); return { type: 'var', name: t.name }; }
      if (t.type === 'matref') { consume(); return { type: 'matref', kind: t.kind, name: t.name }; }
      if (t.type === 'listref') {
        consume();
        if (peek() && peek().type === 'lbrack') {
          consume();
          const idx = parseAddSub();
          if (!peek() || peek().type !== 'rbrack') throw new CalcError('Syntax ERROR');
          consume();
          return { type: 'listidx', name: t.name, index: idx };
        }
        return { type: 'listref', name: t.name };
      }
      if (t.type === 'yvar') {
        consume();
        if (peek() && peek().type === 'lparen') {
          consume();
          const arg = parseAddSub();
          if (peek() && peek().type === 'rparen') consume();
          return { type: 'ycall', index: t.index, arg };
        }
        return { type: 'yvar', index: t.index };
      }

      if (t.type === 'func') {
        const fn = consume().name;
        if (peek() && peek().type === 'lparen') {
          consume();
          const args = [];
          if (peek() && peek().type !== 'rparen') {
            args.push(parseEquation());
            while (peek() && peek().type === 'comma') {
              consume();
              args.push(parseEquation());
            }
          }
          // Casio allows omitting trailing closing parentheses at end of expression
          if (peek() && peek().type === 'rparen') consume();
          return { type: 'call', name: fn, args };
        } else {
          // Single-term function without parens (e.g. sin x, 4sin x, √2, Det Mat A)
          const arg = parseImplicitOrComb();
          return { type: 'call', name: fn, args: [arg] };
        }
      }

      if (t.type === 'lparen') {
        consume();
        const inner = parseEquation();
        if (peek() && peek().type === 'rparen') consume();
        return inner;
      }

      // List literal {1, 2, 3}
      if (t.type === 'lbrace') {
        consume();
        const items = [];
        if (peek() && peek().type !== 'rbrace') {
          items.push(parseAddSub());
          while (peek() && peek().type === 'comma') {
            consume();
            items.push(parseAddSub());
          }
        }
        if (peek() && peek().type === 'rbrace') consume();
        return { type: 'listlit', items };
      }

      // Matrix literal [[1,2][3,4]] or [[1,2],[3,4]]
      if (t.type === 'lbrack') {
        consume();
        const rows = [];
        while (peek() && peek().type !== 'rbrack') {
          if (peek().type === 'lbrack') {
            consume();
            const row = [];
            if (peek() && peek().type !== 'rbrack') {
              row.push(parseAddSub());
              while (peek() && peek().type === 'comma') {
                consume();
                row.push(parseAddSub());
              }
            }
            if (peek() && peek().type === 'rbrack') consume();
            rows.push(row);
            if (peek() && peek().type === 'comma') consume();
          } else {
            // Single row vector [1,2,3]
            const row = [parseAddSub()];
            while (peek() && peek().type === 'comma') {
              consume();
              row.push(parseAddSub());
            }
            rows.push(row);
          }
        }
        if (peek() && peek().type === 'rbrack') consume();
        return { type: 'matlit', rows };
      }

      throw new CalcError('Syntax ERROR');
    }

    const ast = parseTop();
    if (pos < tokens.length) throw new CalcError('Syntax ERROR');
    return ast;
  }

  function parseExpression(str) {
    const tokens = tokenize(str);
    if (tokens.length === 0) throw new CalcError('Syntax ERROR');
    return parseTokens(tokens);
  }

  // ---------- AST Evaluator ----------
  function evalAST(node, env) {
    const setup = env.setup || { angle: 'Rad', complexMode: 'Real', inputOutput: 'Math' };
    const cmode = setup.complexMode || 'Real';

    switch (node.type) {
      case 'num': return node.value;
      case 'const':
        if (node.name === 'pi') return Math.PI;
        if (node.name === 'e') return Math.E;
        if (node.name === 'i') return C(0, 1);
        throw new CalcError('Syntax ERROR');

      case 'var': {
        if (env.locals && Object.prototype.hasOwnProperty.call(env.locals, node.name)) {
          return env.locals[node.name];
        }
        if (node.name === 'x' || node.name === 'X') {
          if (env.locals && Object.prototype.hasOwnProperty.call(env.locals, 'X')) return env.locals.X;
          if (env.locals && Object.prototype.hasOwnProperty.call(env.locals, 'x')) return env.locals.x;
        }
        if (node.name === 'Ans') return env.ans !== undefined ? env.ans : 0;
        const up = node.name.toUpperCase();
        if (env.vars && Object.prototype.hasOwnProperty.call(env.vars, node.name)) return env.vars[node.name];
        if (env.vars && Object.prototype.hasOwnProperty.call(env.vars, up)) return env.vars[up];
        return 0;
      }

      case 'matref': {
        const key = node.name === 'Ans' ? 'Ans' : node.name.toUpperCase();
        const store = node.kind === 'Vct' ? env.vectors : env.matrices;
        if (key === 'Ans' && isMatrix(env.ans)) return matClone(env.ans);
        if (store && store[key]) return matClone(store[key]);
        throw new CalcError('Dimension ERROR');
      }

      case 'listref': {
        if (node.name === 'Ans' && isList(env.ans)) return ListVal(env.ans.items);
        const idx = parseInt(node.name, 10) - 1;
        if (env.lists && env.lists[idx] && env.lists[idx].length > 0) {
          return ListVal(env.lists[idx]);
        }
        throw new CalcError('Dimension ERROR');
      }

      case 'listidx': {
        const idx = parseInt(node.name, 10) - 1;
        const elem = Math.round(toReal(evalAST(node.index, env))) - 1;
        if (!env.lists || !env.lists[idx] || elem < 0 || elem >= env.lists[idx].length) {
          throw new CalcError('Dimension ERROR');
        }
        return env.lists[idx][elem];
      }

      case 'yvar':
      case 'ycall': {
        const yExpr = env.graphs && env.graphs[node.index - 1] && env.graphs[node.index - 1].expr;
        if (!yExpr) throw new CalcError('Argument ERROR');
        const xVal = node.type === 'ycall'
          ? toReal(evalAST(node.arg, env))
          : (env.locals && env.locals.x !== undefined ? env.locals.x : (env.vars && env.vars.X) || 0);
        return evaluate(yExpr, Object.assign({}, env, { locals: Object.assign({}, env.locals, { x: xVal, X: xVal }) }));
      }

      case 'listlit':
        return ListVal(node.items.map(it => toReal(evalAST(it, env))));

      case 'matlit': {
        const rows = node.rows.length;
        const cols = rows > 0 ? node.rows[0].length : 0;
        if (rows === 0 || cols === 0) throw new CalcError('Dimension ERROR');
        const data = node.rows.map(r => {
          if (r.length !== cols) throw new CalcError('Dimension ERROR');
          return r.map(el => toReal(evalAST(el, env)));
        });
        return Mat(rows, cols, data);
      }

      case 'mixedfrac': {
        const w = toReal(evalAST(node.whole, env));
        const n = toReal(evalAST(node.num, env));
        const d = toReal(evalAST(node.den, env));
        if (d === 0) throw new CalcError('Ma ERROR');
        const sign = w < 0 ? -1 : 1;
        return sign * (Math.abs(w) + n / d);
      }

      case 'neg': {
        const v = evalAST(node.operand, env);
        if (isMatrix(v)) return matScale(v, -1);
        if (isList(v)) return ListVal(v.items.map(x => -x));
        if (isComplex(v)) return simplifyComplex(C(-v.re, -v.im), cmode);
        return -v;
      }

      case 'postfix': {
        const v = evalAST(node.operand, env);
        if (node.op === 'sq') {
          if (isMatrix(v)) return matPow(v, 2);
          if (isList(v)) return ListVal(v.items.map(x => x * x));
          const c = toComplex(v);
          return simplifyComplex(cMul(c, c), cmode);
        }
        if (node.op === 'cube') {
          if (isMatrix(v)) return matPow(v, 3);
          if (isList(v)) return ListVal(v.items.map(x => x * x * x));
          const c = toComplex(v);
          return simplifyComplex(cMul(cMul(c, c), c), cmode);
        }
        if (node.op === 'inv') {
          if (isMatrix(v)) return matInv(v);
          if (isList(v)) return ListVal(v.items.map(x => { if (x === 0) throw new CalcError('Ma ERROR'); return 1 / x; }));
          return simplifyComplex(cDiv(C(1, 0), toComplex(v)), cmode);
        }
        if (node.op === '!') return factorial(toReal(v));
        if (node.op === 'deg') {
          const deg = toReal(v);
          return setup.angle === 'Rad' ? deg * Math.PI / 180 : setup.angle === 'Gra' ? deg * 10 / 9 : deg;
        }
        throw new CalcError('Syntax ERROR');
      }

      case 'binop': {
        const L = evalAST(node.left, env);
        const R = evalAST(node.right, env);

        // Matrix operations
        if (isMatrix(L) || isMatrix(R)) {
          if (node.op === '+') return matAdd(L, R, 1);
          if (node.op === '-') return matAdd(L, R, -1);
          if (node.op === '*') {
            if (isMatrix(L) && isMatrix(R)) return matMul(L, R);
            if (isMatrix(L)) return matScale(L, R);
            return matScale(R, L);
          }
          if (node.op === '/' && isMatrix(L) && !isMatrix(R)) {
            const r = toReal(R);
            if (r === 0) throw new CalcError('Ma ERROR');
            return matScale(L, 1 / r);
          }
          if (node.op === '^' && isMatrix(L)) return matPow(L, R);
          throw new CalcError('Dimension ERROR');
        }

        // List element-wise operations
        if (isList(L) || isList(R)) {
          const applyOp = (a, b) => evalBinScalar(node.op, a, b, setup);
          if (isList(L) && isList(R)) {
            if (L.items.length !== R.items.length) throw new CalcError('Dimension ERROR');
            return ListVal(L.items.map((x, idx) => toReal(applyOp(x, R.items[idx]))));
          }
          if (isList(L)) return ListVal(L.items.map(x => toReal(applyOp(x, R))));
          return ListVal(R.items.map(x => toReal(applyOp(L, x))));
        }

        return evalBinScalar(node.op, L, R, setup);
      }

      case 'eq': {
        const L = evalAST(node.left, env);
        const R = evalAST(node.right, env);
        return Math.abs(toReal(L) - toReal(R)) < 1e-10 ? 1 : 0;
      }

      case 'convert': {
        const val = evalAST(node.expr, env);
        if (node.mode === '▶r∠θ') {
          const c = toComplex(val);
          return Object.assign(C(c.re, c.im), { __forceFormat: 'polar' });
        }
        if (node.mode === '▶a+bi') {
          const c = toComplex(val);
          return Object.assign(C(c.re, c.im), { __forceFormat: 'rect' });
        }
        if (node.mode === '▶DMS') {
          const x = toReal(val);
          const sign = x < 0 ? '-' : '';
          const ax = Math.abs(x);
          const d = Math.floor(ax);
          const mf = (ax - d) * 60;
          const m = Math.floor(mf);
          const s = ((mf - m) * 60).toFixed(2).replace(/\.00$/, '');
          return { __type: 'dms', text: `${sign}${d}°${m}'${s}"`, value: x };
        }
        return val;
      }

      case 'store': {
        const val = evalAST(node.expr, env);
        if (node.target.type === 'var') {
          if (env.vars) env.vars[node.target.name.toUpperCase()] = val;
        } else if (node.target.type === 'matref') {
          if (!isMatrix(val)) throw new CalcError('Dimension ERROR');
          const store = node.target.kind === 'Vct' ? env.vectors : env.matrices;
          if (store) store[node.target.name.toUpperCase()] = matClone(val);
        } else if (node.target.type === 'listref') {
          if (!isList(val)) throw new CalcError('Dimension ERROR');
          const idx = parseInt(node.target.name, 10) - 1;
          if (env.lists && idx >= 0 && idx < 26) env.lists[idx] = val.items.slice();
        }
        return val;
      }

      case 'call':
        return evalCall(node.name, node.args, env);

      default:
        throw new CalcError('Syntax ERROR');
    }
  }

  function evalBinScalar(op, L, R, setup) {
    const cmode = setup.complexMode || 'Real';
    if (op === 'nPr') return nPr(toReal(L), toReal(R));
    if (op === 'nCr') return nCr(toReal(L), toReal(R));
    if (op === 'xroot') {
      const n = toReal(L);
      if (n === 0) throw new CalcError('Ma ERROR');
      return simplifyComplex(cPow(toComplex(R), C(1 / n, 0)), cmode);
    }
    if (op === '∠') {
      const r = toReal(L);
      const th = angleToRad(toReal(R), setup.angle);
      return simplifyComplex(C(r * Math.cos(th), r * Math.sin(th)), cmode === 'Real' ? 'a+bi' : cmode);
    }
    const a = toComplex(L), b = toComplex(R);
    switch (op) {
      case '+': return simplifyComplex(cAdd(a, b), cmode);
      case '-': return simplifyComplex(cSub(a, b), cmode);
      case '*': return simplifyComplex(cMul(a, b), cmode);
      case '/': return simplifyComplex(cDiv(a, b), cmode);
      case '^': return simplifyComplex(cPow(a, b), cmode);
      default: throw new CalcError('Syntax ERROR');
    }
  }

  // ---------- Special Function Calls ----------
  function evalCall(name, args, env) {
    const setup = env.setup || { angle: 'Rad', complexMode: 'Real' };
    const cmode = setup.complexMode || 'Real';
    const evalArg = (i) => {
      if (i >= args.length) throw new CalcError('Argument ERROR');
      return evalAST(args[i], env);
    };

    // Calculus & Solver forms (receive AST arguments directly!)
    if (name === 'd/dx' || name === 'd²/dx²' || name === 'd2/dx2') {
      if (args.length < 2) throw new CalcError('Argument ERROR');
      const exprNode = args[0];
      const x0 = toReal(evalAST(args[1], env));
      const f = (x) => toReal(evalAST(exprNode, Object.assign({}, env, { locals: Object.assign({}, env.locals, { x, X: x }) })));
      if (name === 'd/dx') return cleanZero(numericalDerivative(f, x0));
      return cleanZero(numericalSecondDerivative(f, x0));
    }

    if (name === '∫' || name === '∫dx') {
      if (args.length < 3) throw new CalcError('Argument ERROR');
      const exprNode = args[0];
      const a = toReal(evalAST(args[1], env));
      const b = toReal(evalAST(args[2], env));
      const f = (x) => toReal(evalAST(exprNode, Object.assign({}, env, { locals: Object.assign({}, env.locals, { x, X: x }) })));
      return cleanZero(adaptiveSimpson(f, a, b));
    }

    if (name === 'Σ') {
      if (args.length < 4) throw new CalcError('Argument ERROR');
      const exprNode = args[0];
      const varName = args[1].type === 'var' ? args[1].name : 'x';
      const start = Math.round(toReal(evalAST(args[2], env)));
      const end = Math.round(toReal(evalAST(args[3], env)));
      if (end - start > 50000) throw new CalcError('Argument ERROR');
      let sum = 0;
      for (let k = start; k <= end; k++) {
        const locals = Object.assign({}, env.locals, { [varName]: k, [varName.toUpperCase()]: k });
        sum += toReal(evalAST(exprNode, Object.assign({}, env, { locals })));
      }
      return cleanZero(sum);
    }

    if (name === 'SolveN' || name === 'Solve') {
      if (args.length < 1) throw new CalcError('Argument ERROR');
      const eqNode = args[0];
      const varName = args.length >= 2 && args[1].type === 'var' ? args[1].name : 'x';
      const hasBounds = args.length >= 4;
      const defaultSpan = setup.angle === 'Deg' ? 1080 : setup.angle === 'Gra' ? 1200 : 6 * Math.PI;
      const lower = hasBounds ? toReal(evalAST(args[2], env)) : -defaultSpan;
      const upper = hasBounds ? toReal(evalAST(args[3], env)) : defaultSpan;
      const f = (x) => {
        const locals = Object.assign({}, env.locals, { [varName]: x, [varName.toUpperCase()]: x, x, X: x });
        const subEnv = Object.assign({}, env, { locals });
        if (eqNode.type === 'eq') {
          return toReal(evalAST(eqNode.left, subEnv)) - toReal(evalAST(eqNode.right, subEnv));
        }
        return toReal(evalAST(eqNode, subEnv));
      };
      if (name === 'Solve') {
        const guess = args.length >= 3 ? toReal(evalAST(args[2], env)) : 0;
        const root = solveSingleRoot(f, guess, hasBounds ? lower : guess - 100, hasBounds ? upper : guess + 100);
        if (root === null) throw new CalcError('No Solution');
        return cleanZero(root);
      }
      // Find up to 11 roots so we know if >10 exist (triggers Casio "More solutions may exist.")
      const searchLo = hasBounds ? lower : -defaultSpan;
      const searchHi = hasBounds ? upper : defaultSpan;
      let roots = solveNAllRoots(f, searchLo, searchHi, 15, hasBounds ? 600 : 1200);
      let moreSolutions = false;

      if (!hasBounds) {
        if (roots.length > 10) {
          moreSolutions = true;
          // Pick 10 roots closest to 0 (matching Casio's bounded window around 0), sorted ascending
          roots.sort((a, b) => Math.abs(a) - Math.abs(b));
          roots = roots.slice(0, 10).sort((a, b) => a - b);
        } else if (roots.length > 0) {
          // Probe a wider range to check if periodic / more solutions exist outside defaultSpan
          const wider = solveNAllRoots(f, -defaultSpan * 2.5, defaultSpan * 2.5, 15, 1200);
          if (wider.length > roots.length) {
            moreSolutions = true;
            if (wider.length > 10) {
              wider.sort((a, b) => Math.abs(a) - Math.abs(b));
              roots = wider.slice(0, 10).sort((a, b) => a - b);
            } else {
              roots = wider;
            }
          }
        }
      } else if (roots.length > 10) {
        moreSolutions = true;
        roots = roots.slice(0, 10);
      }

      if (roots.length === 0) throw new CalcError('No Solution');
      const listRes = ListVal(roots);
      if (moreSolutions) listRes.__moreSolutions = true;
      return listRes;
    }

    if (name === 'FMin' || name === 'FMax') {
      if (args.length < 3) throw new CalcError('Argument ERROR');
      const exprNode = args[0];
      const a = toReal(evalAST(args[1], env));
      const b = toReal(evalAST(args[2], env));
      const f = (x) => toReal(evalAST(exprNode, Object.assign({}, env, { locals: Object.assign({}, env.locals, { x, X: x }) })));
      const res = findExtremaInInterval(f, a, b, name === 'FMax');
      return ListVal([cleanZero(res.x), cleanZero(res.y)]);
    }

    if (name === 'Seq') {
      if (args.length < 5) throw new CalcError('Argument ERROR');
      const exprNode = args[0];
      const varName = args[1].type === 'var' ? args[1].name : 'x';
      const start = toReal(evalAST(args[2], env));
      const end = toReal(evalAST(args[3], env));
      const step = toReal(evalAST(args[4], env));
      if (step === 0 || (end - start) / step < 0 || (end - start) / step > 999) throw new CalcError('Argument ERROR');
      const items = [];
      for (let v = start; step > 0 ? v <= end + 1e-12 : v >= end - 1e-12; v += step) {
        const locals = Object.assign({}, env.locals, { [varName]: v, [varName.toUpperCase()]: v });
        items.push(cleanZero(toReal(evalAST(exprNode, Object.assign({}, env, { locals })))));
      }
      return ListVal(items);
    }

    // Standard math functions (support List element-wise automatically for 1-arg funcs)
    if (name === 'Ran#') return Math.random();
    if (name === 'RanInt#') {
      const a = Math.ceil(toReal(evalArg(0))), b = Math.floor(toReal(evalArg(1)));
      if (b < a) throw new CalcError('Argument ERROR');
      if (args.length >= 3) {
        const n = Math.round(toReal(evalArg(2)));
        return ListVal(Array.from({ length: n }, () => Math.floor(Math.random() * (b - a + 1)) + a));
      }
      return Math.floor(Math.random() * (b - a + 1)) + a;
    }
    if (name === 'RanNorm#') {
      const sd = toReal(evalArg(0)), mu = toReal(evalArg(1));
      const sample = () => {
        const u1 = Math.max(1e-12, Math.random()), u2 = Math.random();
        return mu + sd * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      };
      if (args.length >= 3) return ListVal(Array.from({ length: Math.round(toReal(evalArg(2))) }, sample));
      return sample();
    }
    if (name === 'RanBin#') {
      const n = Math.round(toReal(evalArg(0))), p = toReal(evalArg(1));
      const sample = () => { let c = 0; for (let i = 0; i < n; i++) if (Math.random() < p) c++; return c; };
      if (args.length >= 3) return ListVal(Array.from({ length: Math.round(toReal(evalArg(2))) }, sample));
      return sample();
    }

    // Matrix / Vector functions
    if (name === 'Det') return matDet(evalArg(0));
    if (name === 'Trn') return matTranspose(evalArg(0));
    if (name === 'Identity' || name === 'Iden') return matIdentity(evalArg(0));
    if (name === 'Ref') return matRref(evalArg(0), false);
    if (name === 'Rref') return matRref(evalArg(0), true);
    if (name === 'Augment' || name === 'Aug') return matAugment(evalArg(0), evalArg(1));
    if (name === 'Dim') {
      const v = evalArg(0);
      if (isMatrix(v)) return ListVal([v.rows, v.cols]);
      if (isList(v)) return v.items.length;
      throw new CalcError('Argument ERROR');
    }
    if (name === 'DotP') return dotProduct(evalArg(0), evalArg(1));
    if (name === 'CrossP') return crossProduct(evalArg(0), evalArg(1));
    if (name === 'Norm') return vecNorm(evalArg(0));
    if (name === 'UnitV') {
      const v = evalArg(0);
      const n = vecNorm(v);
      if (n === 0) throw new CalcError('Ma ERROR');
      return matScale(v, 1 / n);
    }
    if (name === 'Angle') {
      const a = evalArg(0), b = evalArg(1);
      const cosT = Math.max(-1, Math.min(1, dotProduct(a, b) / (vecNorm(a) * vecNorm(b))));
      return cleanZero(radToAngle(Math.acos(cosT), setup.angle));
    }

    // List aggregates
    if (name === 'Sum') { const l = evalArg(0); return isList(l) ? cleanZero(l.items.reduce((a, b) => a + b, 0)) : toReal(l); }
    if (name === 'Prod') { const l = evalArg(0); return isList(l) ? cleanZero(l.items.reduce((a, b) => a * b, 1)) : toReal(l); }
    if (name === 'Mean') { const l = evalArg(0); return isList(l) ? cleanZero(l.items.reduce((a, b) => a + b, 0) / l.items.length) : toReal(l); }
    if (name === 'Min') { const l = evalArg(0); return isList(l) ? Math.min(...l.items) : toReal(l); }
    if (name === 'Max') { const l = evalArg(0); return isList(l) ? Math.max(...l.items) : toReal(l); }
    if (name === 'Median') {
      const l = evalArg(0);
      if (!isList(l) || l.items.length === 0) throw new CalcError('Argument ERROR');
      const s = l.items.slice().sort((a, b) => a - b);
      const m = Math.floor(s.length / 2);
      return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
    }

    // 2-arg numeric functions
    if (name === 'logab') {
      const base = toReal(evalArg(0)), x = toReal(evalArg(1));
      if (base <= 0 || base === 1 || x <= 0) throw new CalcError('Ma ERROR');
      return cleanZero(Math.log(x) / Math.log(base));
    }
    if (name === 'GCD') return gcd(toReal(evalArg(0)), toReal(evalArg(1)));
    if (name === 'LCM') return lcm(toReal(evalArg(0)), toReal(evalArg(1)));
    if (name === 'MOD') {
      const a = toReal(evalArg(0)), b = toReal(evalArg(1));
      if (b === 0) throw new CalcError('Ma ERROR');
      return cleanZero(a - b * Math.floor(a / b));
    }
    if (name === 'Pol') {
      const x = toReal(evalArg(0)), y = toReal(evalArg(1));
      return ListVal([cleanZero(Math.hypot(x, y)), cleanZero(radToAngle(Math.atan2(y, x), setup.angle))]);
    }
    if (name === 'Rec') {
      const r = toReal(evalArg(0)), th = angleToRad(toReal(evalArg(1)), setup.angle);
      return ListVal([cleanZero(r * Math.cos(th)), cleanZero(r * Math.sin(th))]);
    }

    // Distribution inline functions (if typed in Run-Matrix)
    if (CG50.StatsCore && ['Npd', 'Ncd', 'InvN', 'Bpd', 'Bcd', 'Ppd', 'Pcd'].includes(name)) {
      const S = CG50.StatsCore;
      if (name === 'Npd') return S.normalPdf(toReal(evalArg(0)), args[2] ? toReal(evalArg(2)) : 0, args[1] ? toReal(evalArg(1)) : 1);
      if (name === 'Ncd') {
        const lo = toReal(evalArg(0)), hi = toReal(evalArg(1));
        const sd = args[2] ? toReal(evalArg(2)) : 1, mu = args[3] ? toReal(evalArg(3)) : 0;
        return S.normalCdf(hi, mu, sd) - S.normalCdf(lo, mu, sd);
      }
      if (name === 'InvN') {
        const area = toReal(evalArg(0)), sd = args[1] ? toReal(evalArg(1)) : 1, mu = args[2] ? toReal(evalArg(2)) : 0;
        return S.normalInv(area, mu, sd);
      }
      if (name === 'Bpd') return S.binomPmf(Math.round(toReal(evalArg(0))), Math.round(toReal(evalArg(1))), toReal(evalArg(2)));
      if (name === 'Bcd') {
        if (args.length === 4) return S.binomCdfRange(Math.round(toReal(evalArg(0))), Math.round(toReal(evalArg(1))), Math.round(toReal(evalArg(2))), toReal(evalArg(3)));
        return S.binomCdfRange(0, Math.round(toReal(evalArg(0))), Math.round(toReal(evalArg(1))), toReal(evalArg(2)));
      }
      if (name === 'Ppd') return S.poissonPmf(Math.round(toReal(evalArg(0))), toReal(evalArg(1)));
      if (name === 'Pcd') {
        if (args.length === 3) return S.poissonCdfRange(Math.round(toReal(evalArg(0))), Math.round(toReal(evalArg(1))), toReal(evalArg(2)));
        return S.poissonCdfRange(0, Math.round(toReal(evalArg(0))), toReal(evalArg(1)));
      }
    }

    // 1-arg scalar/complex functions
    const arg = evalArg(0);
    if (isList(arg)) {
      return ListVal(arg.items.map(v => toReal(evalUnaryFunc(name, v, setup))));
    }
    return evalUnaryFunc(name, arg, setup);
  }

  function evalUnaryFunc(name, arg, setup) {
    const cmode = setup.complexMode || 'Real';
    const c = toComplex(arg);

    switch (name) {
      case '√':
      case 'sqrt':
        return simplifyComplex(cSqrt(c), cmode);
      case '∛': {
        if (c.im === 0) return cleanZero(Math.cbrt(c.re));
        return simplifyComplex(cPow(c, C(1 / 3, 0)), cmode);
      }
      case 'Abs':
      case 'abs':
        return cleanZero(cAbs(c));
      case 'Arg':
        return cleanZero(radToAngle(cArg(c), setup.angle));
      case 'Conjg':
        return simplifyComplex(cConj(c), cmode === 'Real' ? 'a+bi' : cmode);
      case 'ReP': return cleanZero(c.re);
      case 'ImP': return cleanZero(c.im);
      case 'Int': return Math.trunc(toReal(arg));
      case 'Intg': return Math.floor(toReal(arg));
      case 'Frac': { const x = toReal(arg); return cleanZero(x - Math.trunc(x)); }
      case 'Rnd': return Math.round(toReal(arg) * 1e10) / 1e10;
      case 'ln':
        if (c.im === 0 && c.re > 0) return cleanZero(Math.log(c.re));
        if (cmode === 'Real') throw new CalcError('Ma ERROR');
        return simplifyComplex(cLn(c), cmode);
      case 'log':
        if (c.im === 0 && c.re > 0) return cleanZero(Math.log10(c.re));
        if (cmode === 'Real') throw new CalcError('Ma ERROR');
        return simplifyComplex(cDiv(cLn(c), C(Math.LN10, 0)), cmode);
      case 'exp':
        return simplifyComplex(cExp(c), cmode);
      case 'sin': {
        if (c.im === 0) return cleanZero(Math.sin(angleToRad(c.re, setup.angle)));
        return simplifyComplex(cSin(c), cmode);
      }
      case 'cos': {
        if (c.im === 0) return cleanZero(Math.cos(angleToRad(c.re, setup.angle)));
        return simplifyComplex(cCos(c), cmode);
      }
      case 'tan': {
        if (c.im === 0) {
          const rad = angleToRad(c.re, setup.angle);
          if (Math.abs(Math.cos(rad)) < 1e-14) throw new CalcError('Ma ERROR');
          return cleanZero(Math.tan(rad));
        }
        return simplifyComplex(cTan(c), cmode);
      }
      case 'sin⁻¹':
      case 'asin': {
        const x = toReal(arg);
        if (x < -1 - 1e-12 || x > 1 + 1e-12) throw new CalcError('Ma ERROR');
        return cleanZero(radToAngle(Math.asin(Math.max(-1, Math.min(1, x))), setup.angle));
      }
      case 'cos⁻¹':
      case 'acos': {
        const x = toReal(arg);
        if (x < -1 - 1e-12 || x > 1 + 1e-12) throw new CalcError('Ma ERROR');
        return cleanZero(radToAngle(Math.acos(Math.max(-1, Math.min(1, x))), setup.angle));
      }
      case 'tan⁻¹':
      case 'atan':
        return cleanZero(radToAngle(Math.atan(toReal(arg)), setup.angle));
      case 'sinh': return simplifyComplex(cSinh(c), cmode);
      case 'cosh': return simplifyComplex(cCosh(c), cmode);
      case 'tanh': return simplifyComplex(cTanh(c), cmode);
      case 'sinh⁻¹':
      case 'asinh': return cleanZero(Math.asinh(toReal(arg)));
      case 'cosh⁻¹':
      case 'acosh': {
        const x = toReal(arg);
        if (x < 1) throw new CalcError('Ma ERROR');
        return cleanZero(Math.acosh(x));
      }
      case 'tanh⁻¹':
      case 'atanh': {
        const x = toReal(arg);
        if (Math.abs(x) >= 1) throw new CalcError('Ma ERROR');
        return cleanZero(Math.atanh(x));
      }
      default:
        throw new CalcError('Syntax ERROR');
    }
  }

  // ---------- Numerical Calculus & Root Finding ----------
  function numericalDerivative(f, x) {
    const h = 1e-5 * Math.max(1, Math.abs(x));
    // 5-point stencil for high accuracy
    const f1 = f(x - 2 * h), f2 = f(x - h), f3 = f(x + h), f4 = f(x + 2 * h);
    return (f1 - 8 * f2 + 8 * f3 - f4) / (12 * h);
  }

  function numericalSecondDerivative(f, x) {
    const h = 1e-4 * Math.max(1, Math.abs(x));
    const fm2 = f(x - 2 * h), fm1 = f(x - h), f0 = f(x), fp1 = f(x + h), fp2 = f(x + 2 * h);
    return (-fm2 + 16 * fm1 - 30 * f0 + 16 * fp1 - fp2) / (12 * h * h);
  }

  function adaptiveSimpson(f, a, b, tol = 1e-9, maxDepth = 14) {
    if (a === b) return 0;
    const sign = b < a ? -1 : 1;
    const lo = Math.min(a, b), hi = Math.max(a, b);
    function safeF(x) {
      try {
        const v = f(x);
        return Number.isFinite(v) ? v : 0;
      } catch { return 0; }
    }
    function simpson(x0, x2, f0, f1, f2, S, depth) {
      const xm = (x0 + x2) / 2;
      const xl = (x0 + xm) / 2, xr = (xm + x2) / 2;
      const fl = safeF(xl), fr = safeF(xr);
      const h = (x2 - x0) / 12;
      const Sleft = h * (f0 + 4 * fl + f1);
      const Sright = h * (f1 + 4 * fr + f2);
      const S2 = Sleft + Sright;
      if (depth <= 0 || Math.abs(S2 - S) <= 15 * tol) {
        return S2 + (S2 - S) / 15;
      }
      return simpson(x0, xm, f0, fl, f1, Sleft, depth - 1) +
             simpson(xm, x2, f1, fr, f2, Sright, depth - 1);
    }
    // Split into 8 subintervals first to avoid missing periodic peaks
    const nInit = 8;
    const step = (hi - lo) / nInit;
    let total = 0;
    for (let i = 0; i < nInit; i++) {
      const x0 = lo + i * step, x2 = x0 + step, x1 = (x0 + x2) / 2;
      const f0 = safeF(x0), f1 = safeF(x1), f2 = safeF(x2);
      const S = (step / 6) * (f0 + 4 * f1 + f2);
      total += simpson(x0, x2, f0, f1, f2, S, maxDepth);
    }
    return sign * total;
  }

  function brentRoot(f, a, b, tol = 1e-12) {
    let fa, fb;
    try { fa = f(a); fb = f(b); } catch { return null; }
    if (!Number.isFinite(fa) || !Number.isFinite(fb)) return null;
    if (Math.abs(fa) < 1e-13) return a;
    if (Math.abs(fb) < 1e-13) return b;
    if (fa * fb > 0) return null;

    let c = a, fc = fa, d = b - a, e = d;
    for (let iter = 0; iter < 80; iter++) {
      if (fb * fc > 0) { c = a; fc = fa; d = e = b - a; }
      if (Math.abs(fc) < Math.abs(fb)) {
        a = b; b = c; c = a;
        fa = fb; fb = fc; fc = fa;
      }
      const tol1 = 2 * Number.EPSILON * Math.abs(b) + 0.5 * tol;
      const xm = 0.5 * (c - b);
      if (Math.abs(xm) <= tol1 || Math.abs(fb) < 1e-13) {
        // Verify it's a real root and not a vertical asymptote / discontinuity!
        try {
          const check = f(b);
          if (Number.isFinite(check) && Math.abs(check) < 1e-5) return b;
        } catch { return null; }
        return null;
      }
      if (Math.abs(e) >= tol1 && Math.abs(fa) > Math.abs(fb)) {
        const s = fb / fa;
        let p, q;
        if (a === c) { p = 2 * xm * s; q = 1 - s; }
        else {
          q = fa / fc;
          const r = fb / fc;
          p = s * (2 * xm * q * (q - r) - (b - a) * (r - 1));
          q = (q - 1) * (r - 1) * (s - 1);
        }
        if (p > 0) q = -q;
        p = Math.abs(p);
        if (2 * p < Math.min(3 * xm * q - Math.abs(tol1 * q), Math.abs(e * q))) {
          e = d; d = p / q;
        } else { d = xm; e = d; }
      } else { d = xm; e = d; }
      a = b; fa = fb;
      b += Math.abs(d) > tol1 ? d : (xm > 0 ? tol1 : -tol1);
      try { fb = f(b); } catch { return null; }
      if (!Number.isFinite(fb)) return null;
    }
    return Math.abs(fb) < 1e-5 ? b : null;
  }

  function solveNAllRoots(f, lower, upper, maxRoots = 10, N = 600) {
    if (lower > upper) { const t = lower; lower = upper; upper = t; }
    const h = (upper - lower) / N;
    const roots = [];

    function addRoot(r) {
      if (r === null || !Number.isFinite(r)) return;
      if (r < lower - 1e-9 || r > upper + 1e-9) return;
      r = Math.max(lower, Math.min(upper, r));
      if (Math.abs(r) < 1e-11) r = 0;
      for (const existing of roots) {
        if (Math.abs(existing - r) < 1e-6 * Math.max(1, Math.abs(r))) return;
      }
      // Verify actual residual is small (reject poles!)
      try {
        const val = f(r);
        if (!Number.isFinite(val) || Math.abs(val) > 1e-4) return;
      } catch { return; }
      roots.push(r);
    }

    let prevX = lower;
    let prevY = safeEval(f, prevX);
    if (prevY !== null && Math.abs(prevY) < 1e-9) addRoot(prevX);

    for (let i = 1; i <= N; i++) {
      const curX = lower + i * h;
      const curY = safeEval(f, curX);
      if (curY !== null && Math.abs(curY) < 1e-9) {
        addRoot(curX);
      } else if (prevY !== null && curY !== null && prevY * curY < 0) {
        // Avoid bracketing across huge poles (e.g. tan/sec)
        if (Math.abs(curY - prevY) < 1e5 * Math.max(1, h)) {
          addRoot(brentRoot(f, prevX, curX));
        } else {
          // Still test midpoints carefully in case steep valid root
          const r = brentRoot(f, prevX, curX);
          if (r !== null) addRoot(r);
        }
      } else if (prevY !== null && curY !== null && i >= 2) {
        // Check for touching root (even multiplicity) near local minimum of |f|
        const midX = (prevX + curX) / 2;
        const midY = safeEval(f, midX);
        if (midY !== null && Math.abs(midY) < Math.min(Math.abs(prevY), Math.abs(curY)) && Math.abs(midY) < 0.05) {
          const ext = goldenSearch(x => { const v = safeEval(f, x); return v === null ? 1e9 : Math.abs(v); }, prevX, curX);
          if (ext && ext.y < 1e-7) addRoot(ext.x);
        }
      }
      prevX = curX;
      prevY = curY;
    }

    roots.sort((a, b) => a - b);
    return roots.slice(0, maxRoots);
  }

  function solveSingleRoot(f, guess, lower, upper) {
    // Try Newton-Secant from guess first
    let x = guess;
    for (let iter = 0; iter < 50; iter++) {
      const fx = safeEval(f, x);
      if (fx === null) break;
      if (Math.abs(fx) < 1e-11 && x >= lower - 1e-9 && x <= upper + 1e-9) return x;
      const h = 1e-6 * Math.max(1, Math.abs(x));
      const fxh = safeEval(f, x + h);
      if (fxh === null) break;
      const df = (fxh - fx) / h;
      if (Math.abs(df) < 1e-14) break;
      const nx = x - fx / df;
      if (!Number.isFinite(nx) || Math.abs(nx - x) > Math.max(1e6, (upper - lower) * 10)) break;
      x = nx;
    }
    // Fallback: bracket search inside [lower, upper]
    const all = solveNAllRoots(f, lower, upper, 20);
    if (all.length === 0) return null;
    all.sort((a, b) => Math.abs(a - guess) - Math.abs(b - guess));
    return all[0];
  }

  function safeEval(f, x) {
    try {
      const v = f(x);
      return Number.isFinite(v) ? v : null;
    } catch { return null; }
  }

  function goldenSearch(f, a, b, findMax = false, tol = 1e-11) {
    const phi = (Math.sqrt(5) - 1) / 2;
    let x1 = b - phi * (b - a);
    let x2 = a + phi * (b - a);
    let f1 = safeEval(f, x1), f2 = safeEval(f, x2);
    if (f1 === null || f2 === null) return null;
    for (let i = 0; i < 80 && Math.abs(b - a) > tol; i++) {
      const cond = findMax ? (f1 < f2) : (f1 > f2);
      if (cond) {
        a = x1; x1 = x2; f1 = f2;
        x2 = a + phi * (b - a);
        f2 = safeEval(f, x2);
      } else {
        b = x2; x2 = x1; f2 = f1;
        x1 = b - phi * (b - a);
        f1 = safeEval(f, x1);
      }
      if (f1 === null || f2 === null) return null;
    }
    const xm = (a + b) / 2;
    const ym = safeEval(f, xm);
    return ym === null ? null : { x: xm, y: ym };
  }

  function findExtremaInInterval(f, a, b, findMax = false) {
    const N = 200;
    const h = (b - a) / N;
    let best = null;
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const x = a + i * h;
      const y = safeEval(f, x);
      pts.push({ x, y });
    }
    for (let i = 1; i < N; i++) {
      if (pts[i - 1].y === null || pts[i].y === null || pts[i + 1].y === null) continue;
      const isExt = findMax
        ? (pts[i].y >= pts[i - 1].y && pts[i].y >= pts[i + 1].y)
        : (pts[i].y <= pts[i - 1].y && pts[i].y <= pts[i + 1].y);
      if (isExt) {
        const res = goldenSearch(f, pts[i - 1].x, pts[i + 1].x, findMax);
        if (res && (!best || (findMax ? res.y > best.y : res.y < best.y))) best = res;
      }
    }
    if (!best) {
      const fa = safeEval(f, a), fb = safeEval(f, b);
      if (fa !== null && (fb === null || (findMax ? fa >= fb : fa <= fb))) best = { x: a, y: fa };
      else if (fb !== null) best = { x: b, y: fb };
      else throw new CalcError('Ma ERROR');
    }
    return best;
  }

  function findAllLocalExtrema(f, a, b, findMax = false) {
    const N = 300;
    const h = (b - a) / N;
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const x = a + i * h;
      pts.push({ x, y: safeEval(f, x) });
    }
    const results = [];
    for (let i = 1; i < N; i++) {
      const y0 = pts[i - 1].y, y1 = pts[i].y, y2 = pts[i + 1].y;
      if (y0 === null || y1 === null || y2 === null) continue;
      const isExt = findMax ? (y1 > y0 && y1 > y2) : (y1 < y0 && y1 < y2);
      if (isExt) {
        const res = goldenSearch(f, pts[i - 1].x, pts[i + 1].x, findMax);
        if (res) {
          // Filter out pole spikes
          if (Math.abs(res.y) < 1e7) {
            if (!results.some(r => Math.abs(r.x - res.x) < 1e-4 * Math.max(1, b - a))) {
              results.push({ x: cleanZero(res.x), y: cleanZero(res.y) });
            }
          }
        }
      }
    }
    return results;
  }

  // ---------- Polynomial Root Finder (Degree 2 to 6, Real & Complex) ----------
  function solvePolynomial(coeffs) {
    // coeffs = [a_n, a_{n-1}, ..., a_0]
    let c = coeffs.slice();
    while (c.length > 1 && Math.abs(c[0]) < 1e-14) c.shift();
    const deg = c.length - 1;
    if (deg < 1) return { status: 'error', message: 'No Solution' };
    if (deg === 1) return { status: 'ok', roots: [cleanZero(-c[1] / c[0])] };

    if (deg === 2) {
      const [A, B, D0] = c;
      const disc = B * B - 4 * A * D0;
      const vx = cleanZero(-B / (2 * A));
      const vy = cleanZero(A * vx * vx + B * vx + D0);
      const vertex = { x: vx, y: vy, isMin: A > 0 };
      if (disc >= -1e-12) {
        const sd = Math.sqrt(Math.max(0, disc));
        const r1 = cleanZero((-B + sd) / (2 * A));
        const r2 = cleanZero((-B - sd) / (2 * A));
        const roots = [r1, r2].sort((a, b) => b - a);
        return { status: 'ok', roots, vertex };
      } else {
        const re = cleanZero(-B / (2 * A));
        const im = cleanZero(Math.sqrt(-disc) / (2 * Math.abs(A)));
        return { status: 'ok', roots: [C(re, im), C(re, -im)], vertex };
      }
    }

    // Normalize monic polynomial
    const lead = c[0];
    const p = c.map(v => v / lead);

    // Aberth-Ehrlich method for degree 3..6
    const n = deg;
    // Initial radius estimate (Cauchy bound)
    const maxC = Math.max(...p.slice(1).map(Math.abs));
    const R = 1 + maxC;
    const roots = [];
    for (let k = 0; k < n; k++) {
      const ang = (2 * Math.PI * k) / n + 0.123456;
      roots.push(C(R * Math.cos(ang), R * Math.sin(ang)));
    }

    function evalPolyAndDeriv(z) {
      let pv = C(p[0], 0);
      let dp = C(0, 0);
      for (let i = 1; i <= n; i++) {
        dp = cAdd(cMul(dp, z), pv);
        pv = cAdd(cMul(pv, z), C(p[i], 0));
      }
      return { pv, dp };
    }

    for (let iter = 0; iter < 300; iter++) {
      let maxDelta = 0;
      for (let i = 0; i < n; i++) {
        const { pv, dp } = evalPolyAndDeriv(roots[i]);
        if (cAbs(pv) < 1e-14) continue;
        let sum = C(0, 0);
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const diff = cSub(roots[i], roots[j]);
          if (cAbs(diff) > 1e-15) sum = cAdd(sum, cDiv(C(1, 0), diff));
        }
        const ratio = cAbs(dp) > 1e-15 ? cDiv(pv, dp) : C(1e-3, 1e-3);
        const denom = cSub(C(1, 0), cMul(ratio, sum));
        const w = cAbs(denom) > 1e-15 ? cDiv(ratio, denom) : ratio;
        roots[i] = cSub(roots[i], w);
        maxDelta = Math.max(maxDelta, cAbs(w));
      }
      if (maxDelta < 1e-13) break;
    }

    const cleaned = roots.map(z => {
      const re = cleanZero(z.re), im = Math.abs(z.im) < 1e-7 ? 0 : cleanZero(z.im);
      return im === 0 ? re : C(re, im);
    });
    // Sort real roots descending first, then complex pairs
    cleaned.sort((a, b) => {
      const aC = isComplex(a), bC = isComplex(b);
      if (aC !== bC) return aC ? 1 : -1;
      if (!aC) return b - a;
      if (Math.abs(a.re - b.re) > 1e-7) return b.re - a.re;
      return b.im - a.im;
    });
    return { status: 'ok', roots: cleaned };
  }

  // ---------- Simultaneous Linear Equations Solver (2 to 6 unknowns) ----------
  function solveLinearSystem(A, b) {
    const n = A.length;
    const M = A.map((row, i) => row.map(Number).concat([Number(b[i])]));
    let rankA = 0, rankAug = 0;
    let col = 0;
    const pivotRow = new Array(n).fill(-1);

    for (let r = 0; r < n && col < n; col++) {
      let best = r;
      for (let i = r + 1; i < n; i++) {
        if (Math.abs(M[i][col]) > Math.abs(M[best][col])) best = i;
      }
      if (Math.abs(M[best][col]) < 1e-12) continue;
      const tmp = M[r]; M[r] = M[best]; M[best] = tmp;
      const p = M[r][col];
      for (let c = col; c <= n; c++) M[r][c] /= p;
      for (let i = 0; i < n; i++) {
        if (i === r) continue;
        const f = M[i][col];
        for (let c = col; c <= n; c++) M[i][c] -= f * M[r][c];
      }
      pivotRow[col] = r;
      r++;
      rankA++;
    }

    for (let r = 0; r < n; r++) {
      let allZero = true;
      for (let c = 0; c < n; c++) if (Math.abs(M[r][c]) > 1e-10) { allZero = false; break; }
      if (!allZero) rankAug++;
      else if (Math.abs(M[r][n]) > 1e-10) return { status: 'no_solution' };
    }
    if (rankA < n) return { status: 'infinite' };
    const x = new Array(n);
    for (let c = 0; c < n; c++) x[c] = cleanZero(M[pivotRow[c]][n]);
    return { status: 'ok', values: x };
  }

  function evaluate(expr, env = {}) {
    const ast = parseExpression(expr);
    return evalAST(ast, env);
  }

  CG50.MathCore = {
    C, isComplex, isMatrix, isList, Mat, ListVal, CalcError,
    toReal, toComplex, cleanZero,
    matClone, matAdd, matScale, matMul, matTranspose, matIdentity, matDet, matInv, matPow, matRref, matAugment,
    dotProduct, crossProduct, vecNorm,
    gcd, lcm, approxFraction, simplifyRadical, recognizeExact, exactToPlain,
    formatReal, formatValuePlain,
    angleToRad, radToAngle, factorial, nPr, nCr,
    tokenize, parseExpression, evalAST, evaluate,
    numericalDerivative, numericalSecondDerivative, adaptiveSimpson,
    solveNAllRoots, solveSingleRoot, findExtremaInInterval, findAllLocalExtrema,
    solvePolynomial, solveLinearSystem
  };
})(window);
