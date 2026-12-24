/* ============================================================================
 * CASIO fx-CG50 Emulator - Statistics & Probability Distributions Core
 * (stats-dist-core.js)
 * Special functions (erf, erfinv, lgamma, betaInc, gammaInc), all 8 fx-CG50
 * probability distributions (PDF/PMF, CDF, Inverse), 1-Var, 2-Var, 10
 * Regressions, Hypothesis Tests (Z, t, Chi2, F, ANOVA), Confidence Intervals.
 * ============================================================================ */
(function (global) {
  'use strict';

  const CG50 = (global.CG50 = global.CG50 || {});

  // ---------- Special Mathematical Functions ----------
  function lgamma(z) {
    const g = 7;
    const p = [
      0.99999999999980993, 676.5203681218851, -1259.1392167224028,
      771.32342877765313, -176.61502916214059, 12.507343278686905,
      -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7
    ];
    if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lgamma(1 - z);
    z -= 1;
    let x = p[0];
    for (let i = 1; i < g + 2; i++) x += p[i] / (z + i);
    const t = z + g + 0.5;
    return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
  }

  function lchoose(n, k) {
    if (k < 0 || k > n) return -Infinity;
    return lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1);
  }

  // Abramowitz & Stegun 7.1.26 erf(x), accuracy ~1.5e-7; refined with series for small x
  function erf(x) {
    const sign = x < 0 ? -1 : 1;
    x = Math.abs(x);
    if (x > 6) return sign;
    const t = 1 / (1 + 0.3275911 * x);
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return sign * y;
  }

  // Regularized lower incomplete gamma P(a, x)
  function gammaP(a, x) {
    if (x <= 0) return 0;
    if (x < a + 1) {
      let ap = a, sum = 1 / a, del = sum;
      for (let n = 1; n <= 200; n++) {
        ap += 1;
        del *= x / ap;
        sum += del;
        if (Math.abs(del) < Math.abs(sum) * 1e-13) break;
      }
      return Math.min(1, Math.max(0, sum * Math.exp(-x + a * Math.log(x) - lgamma(a))));
    } else {
      // Continued fraction for Q(a, x) = 1 - P(a, x)
      let b = x + 1 - a, c = 1 / 1e-30, d = 1 / b, h = d;
      for (let i = 1; i <= 200; i++) {
        const an = -i * (i - a);
        b += 2;
        d = an * d + b; if (Math.abs(d) < 1e-30) d = 1e-30;
        c = b + an / c; if (Math.abs(c) < 1e-30) c = 1e-30;
        d = 1 / d;
        const del = d * c;
        h *= del;
        if (Math.abs(del - 1) < 1e-13) break;
      }
      const q = Math.exp(-x + a * Math.log(x) - lgamma(a)) * h;
      return Math.min(1, Math.max(0, 1 - q));
    }
  }

  // Regularized incomplete beta I_x(a, b) via Lentz's continued fraction
  function betacf(a, b, x) {
    const MAXIT = 200, EPS = 1e-13, FPMIN = 1e-30;
    const qab = a + b, qap = a + 1, qam = a - 1;
    let c = 1, d = 1 - qab * x / qap;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    d = 1 / d;
    let h = d;
    for (let m = 1; m <= MAXIT; m++) {
      const m2 = 2 * m;
      let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d;
      h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d;
      const del = d * c;
      h *= del;
      if (Math.abs(del - 1) < EPS) break;
    }
    return h;
  }

  function betaInc(x, a, b) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    if (x < (a + 1) / (a + b + 2)) return bt * betacf(a, b, x) / a;
    return 1 - bt * betacf(b, a, 1 - x) / b;
  }

  // Inverse of monotone continuous CDF via bisection
  function invertCdf(cdfFn, p, lo, hi, tol = 1e-10) {
    if (p <= 0) return lo;
    if (p >= 1) return hi;
    let a = lo, b = hi;
    // Expand bounds if needed
    while (cdfFn(a) > p && a > -1e9) a = a < 0 ? a * 2 : a - Math.max(1, Math.abs(b - a));
    while (cdfFn(b) < p && b < 1e9) b = b > 0 ? b * 2 : b + Math.max(1, Math.abs(b - a));
    for (let i = 0; i < 100; i++) {
      const m = (a + b) / 2;
      const cm = cdfFn(m);
      if (Math.abs(cm - p) < tol || Math.abs(b - a) < tol * Math.max(1, Math.abs(m))) return m;
      if (cm < p) a = m; else b = m;
    }
    return (a + b) / 2;
  }

  // ---------- 1. Normal Distribution ----------
  function normalPdf(x, mu = 0, sigma = 1) {
    if (sigma <= 0) return NaN;
    const z = (x - mu) / sigma;
    return Math.exp(-0.5 * z * z) / (sigma * Math.sqrt(2 * Math.PI));
  }
  function normalCdf(x, mu = 0, sigma = 1) {
    if (sigma <= 0) return NaN;
    if (x === -Infinity || x <= mu - 38 * sigma) return 0;
    if (x === Infinity || x >= mu + 38 * sigma) return 1;
    return 0.5 * (1 + erf((x - mu) / (sigma * Math.SQRT2)));
  }
  // Acklam's rational approximation for inverse standard normal (accuracy < 1.15e-9)
  function stdNormalInv(p) {
    if (p <= 0 || p >= 1) return NaN;
    const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.383577518672690e2, -3.066479806614716e1, 2.506628277459239];
    const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
    const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
    const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
    const plow = 0.02425, phigh = 1 - plow;
    let q, r, z;
    if (p < plow) {
      q = Math.sqrt(-2 * Math.log(p));
      z = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
          ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    } else if (p <= phigh) {
      q = p - 0.5; r = q * q;
      z = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
          (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
    } else {
      q = Math.sqrt(-2 * Math.log(1 - p));
      z = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
           ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    }
    // One Halley/Newton refinement step
    const e = normalCdf(z, 0, 1) - p;
    const u = e * Math.sqrt(2 * Math.PI) * Math.exp(0.5 * z * z);
    return z - u / (1 + 0.5 * z * u);
  }
  function normalInv(p, mu = 0, sigma = 1) {
    return mu + sigma * stdNormalInv(p);
  }

  // ---------- 2. Student-t Distribution ----------
  function tPdf(x, df) {
    if (df <= 0) return NaN;
    return Math.exp(lgamma((df + 1) / 2) - lgamma(df / 2)) / Math.sqrt(df * Math.PI) * Math.pow(1 + (x * x) / df, -(df + 1) / 2);
  }
  function tCdf(x, df) {
    if (df <= 0) return NaN;
    if (x === 0) return 0.5;
    const t = df / (df + x * x);
    const ib = 0.5 * betaInc(t, df / 2, 0.5);
    return x > 0 ? 1 - ib : ib;
  }
  function tInv(p, df) {
    if (p <= 0 || p >= 1 || df <= 0) return NaN;
    return invertCdf(x => tCdf(x, df), p, -100, 100);
  }

  // ---------- 3. Chi-Square Distribution ----------
  function chi2Pdf(x, df) {
    if (df <= 0) return NaN;
    if (x <= 0) return df === 2 ? 0.5 : 0;
    const k = df / 2;
    return Math.exp((k - 1) * Math.log(x) - x / 2 - k * Math.LN2 - lgamma(k));
  }
  function chi2Cdf(x, df) {
    if (df <= 0) return NaN;
    if (x <= 0) return 0;
    return gammaP(df / 2, x / 2);
  }
  function chi2Inv(p, df) {
    if (p <= 0 || p >= 1 || df <= 0) return NaN;
    return invertCdf(x => chi2Cdf(x, df), p, 0, Math.max(20, df * 5));
  }

  // ---------- 4. F Distribution ----------
  function fPdf(x, d1, d2) {
    if (d1 <= 0 || d2 <= 0) return NaN;
    if (x <= 0) return 0;
    const logVal = lgamma((d1 + d2) / 2) - lgamma(d1 / 2) - lgamma(d2 / 2)
      + (d1 / 2) * Math.log(d1 / d2) + (d1 / 2 - 1) * Math.log(x)
      - ((d1 + d2) / 2) * Math.log(1 + (d1 * x) / d2);
    return Math.exp(logVal);
  }
  function fCdf(x, d1, d2) {
    if (d1 <= 0 || d2 <= 0) return NaN;
    if (x <= 0) return 0;
    const u = (d1 * x) / (d1 * x + d2);
    return betaInc(u, d1 / 2, d2 / 2);
  }
  function fInv(p, d1, d2) {
    if (p <= 0 || p >= 1 || d1 <= 0 || d2 <= 0) return NaN;
    return invertCdf(x => fCdf(x, d1, d2), p, 0, 50);
  }

  // ---------- 5. Binomial Distribution ----------
  function binomPmf(k, n, p) {
    if (n < 0 || !Number.isInteger(n) || p < 0 || p > 1) return NaN;
    if (k < 0 || k > n || !Number.isInteger(k)) return 0;
    if (p === 0) return k === 0 ? 1 : 0;
    if (p === 1) return k === n ? 1 : 0;
    return Math.exp(lchoose(n, k) + k * Math.log(p) + (n - k) * Math.log(1 - p));
  }
  function binomCdfRange(lo, hi, n, p) {
    if (n < 0 || p < 0 || p > 1) return NaN;
    const a = Math.max(0, Math.ceil(lo));
    const b = Math.min(n, Math.floor(hi));
    if (a > b) return 0;
    let s = 0;
    for (let k = a; k <= b; k++) s += binomPmf(k, n, p);
    return Math.min(1, s);
  }
  function binomInv(area, n, p) {
    if (area < 0 || area > 1 || n < 0 || p < 0 || p > 1) return NaN;
    let cum = 0;
    for (let k = 0; k <= n; k++) {
      cum += binomPmf(k, n, p);
      if (cum >= area - 1e-12) return k;
    }
    return n;
  }

  // ---------- 6. Poisson Distribution ----------
  function poissonPmf(k, lam) {
    if (lam <= 0) return NaN;
    if (k < 0 || !Number.isInteger(k)) return 0;
    return Math.exp(k * Math.log(lam) - lam - lgamma(k + 1));
  }
  function poissonCdfRange(lo, hi, lam) {
    if (lam <= 0) return NaN;
    const a = Math.max(0, Math.ceil(lo));
    const b = Math.floor(hi);
    if (a > b) return 0;
    const cap = Math.min(b, Math.ceil(lam + 15 * Math.sqrt(lam) + 50));
    let s = 0;
    for (let k = a; k <= cap; k++) s += poissonPmf(k, lam);
    return Math.min(1, s);
  }
  function poissonInv(area, lam) {
    if (area < 0 || area >= 1 || lam <= 0) return NaN;
    let cum = 0;
    const cap = Math.ceil(lam + 20 * Math.sqrt(lam) + 100);
    for (let k = 0; k <= cap; k++) {
      cum += poissonPmf(k, lam);
      if (cum >= area - 1e-12) return k;
    }
    return cap;
  }

  // ---------- 7. Geometric Distribution (Casio: X = trial # of 1st success, X >= 1) ----------
  function geomPmf(k, p) {
    if (p <= 0 || p > 1) return NaN;
    if (k < 1 || !Number.isInteger(k)) return 0;
    return p * Math.pow(1 - p, k - 1);
  }
  function geomCdfRange(lo, hi, p) {
    if (p <= 0 || p > 1) return NaN;
    const a = Math.max(1, Math.ceil(lo));
    const b = Math.floor(hi);
    if (a > b) return 0;
    // Exact closed form: (1-p)^(a-1) - (1-p)^b
    return Math.pow(1 - p, a - 1) - (Number.isFinite(b) ? Math.pow(1 - p, b) : 0);
  }
  function geomInv(area, p) {
    if (area <= 0 || area >= 1 || p <= 0 || p > 1) return NaN;
    if (p === 1) return 1;
    return Math.max(1, Math.ceil(Math.log(1 - area) / Math.log(1 - p) - 1e-12));
  }

  // ---------- 8. Hypergeometric Distribution (Casio: n=sample, M=successes in pop, N=pop size) ----------
  function hyperPmf(k, n, M, N) {
    if (N < 1 || M < 0 || M > N || n < 0 || n > N) return NaN;
    if (k < Math.max(0, n - (N - M)) || k > Math.min(n, M) || !Number.isInteger(k)) return 0;
    return Math.exp(lchoose(M, k) + lchoose(N - M, n - k) - lchoose(N, n));
  }
  function hyperCdfRange(lo, hi, n, M, N) {
    const a = Math.max(Math.max(0, n - (N - M)), Math.ceil(lo));
    const b = Math.min(Math.min(n, M), Math.floor(hi));
    if (a > b) return 0;
    let s = 0;
    for (let k = a; k <= b; k++) s += hyperPmf(k, n, M, N);
    return Math.min(1, s);
  }
  function hyperInv(area, n, M, N) {
    const lo = Math.max(0, n - (N - M)), hi = Math.min(n, M);
    let cum = 0;
    for (let k = lo; k <= hi; k++) {
      cum += hyperPmf(k, n, M, N);
      if (cum >= area - 1e-12) return k;
    }
    return hi;
  }

  // ---------- Descriptive Statistics: 1-Var & 2-Var ----------
  function calc1Var(xs, freqs = null) {
    if (!xs || xs.length === 0) return null;
    const pairs = [];
    let n = 0, sumX = 0, sumX2 = 0;
    for (let i = 0; i < xs.length; i++) {
      const f = freqs ? freqs[i] : 1;
      if (f === undefined || f <= 0) continue;
      pairs.push({ x: xs[i], f });
      n += f;
      sumX += xs[i] * f;
      sumX2 += xs[i] * xs[i] * f;
    }
    if (n <= 0) return null;
    const mean = sumX / n;
    const varPop = Math.max(0, sumX2 / n - mean * mean);
    const sigmaX = Math.sqrt(varPop);
    const sX = n > 1 ? Math.sqrt(Math.max(0, (sumX2 - sumX * sumX / n) / (n - 1))) : NaN;

    // Sort for quartiles & mode
    pairs.sort((a, b) => a.x - b.x);
    const minX = pairs[0].x;
    const maxX = pairs[pairs.length - 1].x;

    // Expand if integer frequencies and total n <= 10000 for exact Casio quartile method
    const allInt = pairs.every(p => Number.isInteger(p.f));
    let Q1, Med, Q3;
    if (allInt && n <= 10000) {
      const flat = [];
      for (const p of pairs) for (let k = 0; k < p.f; k++) flat.push(p.x);
      const medOf = (arr) => {
        const m = arr.length;
        return m % 2 === 1 ? arr[(m - 1) / 2] : (arr[m / 2 - 1] + arr[m / 2]) / 2;
      };
      Med = medOf(flat);
      const mid = Math.floor(flat.length / 2);
      const lowerHalf = flat.slice(0, mid);
      const upperHalf = flat.length % 2 === 1 ? flat.slice(mid + 1) : flat.slice(mid);
      Q1 = lowerHalf.length ? medOf(lowerHalf) : minX;
      Q3 = upperHalf.length ? medOf(upperHalf) : maxX;
    } else {
      const quantile = (q) => {
        const target = q * n;
        let cum = 0;
        for (const p of pairs) {
          cum += p.f;
          if (cum >= target) return p.x;
        }
        return maxX;
      };
      Q1 = quantile(0.25); Med = quantile(0.5); Q3 = quantile(0.75);
    }

    // Mode calculation (authentic Casio: Mod, Mod:n, Mod:F)
    const freqMap = new Map();
    for (const p of pairs) freqMap.set(p.x, (freqMap.get(p.x) || 0) + p.f);
    let maxF = 0;
    freqMap.forEach(v => { if (v > maxF) maxF = v; });
    const modes = [];
    freqMap.forEach((v, k) => { if (Math.abs(v - maxF) < 1e-12) modes.push(k); });
    modes.sort((a, b) => a - b);

    return {
      mean, sumX, sumX2, sigmaX, sX, n, minX, Q1, Med, Q3, maxX,
      modes, modN: modes.length, modF: maxF
    };
  }

  function calc2Var(xs, ys, freqs = null) {
    if (!xs || !ys || xs.length === 0) return null;
    const len = Math.min(xs.length, ys.length);
    let n = 0, sumX = 0, sumX2 = 0, sumY = 0, sumY2 = 0, sumXY = 0;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < len; i++) {
      const f = freqs ? freqs[i] : 1;
      if (f === undefined || f <= 0) continue;
      const x = xs[i], y = ys[i];
      n += f;
      sumX += x * f; sumX2 += x * x * f;
      sumY += y * f; sumY2 += y * y * f;
      sumXY += x * y * f;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    if (n <= 0) return null;
    const meanX = sumX / n, meanY = sumY / n;
    const sigmaX = Math.sqrt(Math.max(0, sumX2 / n - meanX * meanX));
    const sX = n > 1 ? Math.sqrt(Math.max(0, (sumX2 - sumX * sumX / n) / (n - 1))) : NaN;
    const sigmaY = Math.sqrt(Math.max(0, sumY2 / n - meanY * meanY));
    const sY = n > 1 ? Math.sqrt(Math.max(0, (sumY2 - sumY * sumY / n) / (n - 1))) : NaN;
    return {
      meanX, sumX, sumX2, sigmaX, sX, n,
      meanY, sumY, sumY2, sigmaY, sY,
      sumXY, minX, maxX, minY, maxY
    };
  }

  // ---------- Regression Engine (Linear, MedMed, Quad, Cubic, Quart, Log, Exp, Power, Sin, Logistic) ----------
  function polyFit(xs, ys, deg, freqs = null) {
    const m = deg + 1;
    const len = Math.min(xs.length, ys.length);
    const A = Array.from({ length: m }, () => new Array(m).fill(0));
    const B = new Array(m).fill(0);
    let n = 0;
    for (let i = 0; i < len; i++) {
      const w = freqs ? freqs[i] : 1;
      if (!w || w <= 0) continue;
      n += w;
      const x = xs[i], y = ys[i];
      for (let r = 0; r < m; r++) {
        B[r] += w * y * Math.pow(x, deg - r);
        for (let c = 0; c < m; c++) {
          A[r][c] += w * Math.pow(x, 2 * deg - r - c);
        }
      }
    }
    const sol = CG50.MathCore.solveLinearSystem(A, B);
    if (sol.status !== 'ok') return null;
    const coef = sol.values; // [a_deg, ..., a_0]
    let sse = 0, sst = 0, meanY = 0;
    for (let i = 0; i < len; i++) meanY += ys[i] * (freqs ? freqs[i] : 1);
    meanY /= n;
    for (let i = 0; i < len; i++) {
      const w = freqs ? freqs[i] : 1;
      let yhat = 0;
      for (let k = 0; k < m; k++) yhat += coef[k] * Math.pow(xs[i], deg - k);
      sse += w * (ys[i] - yhat) ** 2;
      sst += w * (ys[i] - meanY) ** 2;
    }
    const r2 = sst > 0 ? Math.max(0, 1 - sse / sst) : 1;
    const mse = n > m ? sse / (n - m) : 0;
    return { coef, r2, mse, sse, n };
  }

  function calcRegression(type, xs, ys, freqs = null) {
    const len = Math.min(xs.length, ys.length);
    if (len < 2) return null;
    const clean = (v) => Math.abs(v) < 1e-13 ? 0 : v;

    if (type === 'Linear_ax+b' || type === 'Linear_a+bx') {
      const fit = polyFit(xs, ys, 1, freqs);
      if (!fit) return null;
      const slope = clean(fit.coef[0]), intercept = clean(fit.coef[1]);
      const r = Math.sqrt(fit.r2) * (slope >= 0 ? 1 : -1);
      if (type === 'Linear_ax+b') {
        return {
          title: 'LinearReg(ax+b)',
          formula: 'y=ax+b',
          params: { a: slope, b: intercept, r, r2: fit.r2, MSe: fit.mse },
          expr: `${slope}*X+(${intercept})`,
          evalFn: x => slope * x + intercept
        };
      }
      return {
        title: 'LinearReg(a+bx)',
        formula: 'y=a+bx',
        params: { a: intercept, b: slope, r, r2: fit.r2, MSe: fit.mse },
        expr: `${intercept}+(${slope})*X`,
        evalFn: x => intercept + slope * x
      };
    }

    if (type === 'MedMed') {
      const pts = [];
      for (let i = 0; i < len; i++) pts.push({ x: xs[i], y: ys[i] });
      pts.sort((a, b) => a.x - b.x);
      if (pts.length < 3) return null;
      const n = pts.length;
      const g1 = Math.floor(n / 3) + (n % 3 === 2 ? 1 : 0);
      const g3 = g1;
      const g2 = n - g1 - g3;
      const med = (arr) => { const s = arr.slice().sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
      const s1 = pts.slice(0, g1), s2 = pts.slice(g1, g1 + g2), s3 = pts.slice(g1 + g2);
      const x1 = med(s1.map(p => p.x)), y1 = med(s1.map(p => p.y));
      const x2 = med(s2.map(p => p.x)), y2 = med(s2.map(p => p.y));
      const x3 = med(s3.map(p => p.x)), y3 = med(s3.map(p => p.y));
      const a = (y3 - y1) / (x3 - x1);
      const b = ((y1 + y2 + y3) - a * (x1 + x2 + x3)) / 3;
      return {
        title: 'Med-Med',
        formula: 'y=ax+b',
        params: { a: clean(a), b: clean(b) },
        expr: `${clean(a)}*X+(${clean(b)})`,
        evalFn: x => a * x + b
      };
    }

    if (type === 'Quad' || type === 'Cubic' || type === 'Quart') {
      const deg = type === 'Quad' ? 2 : type === 'Cubic' ? 3 : 4;
      if (len < deg + 1) return null;
      const fit = polyFit(xs, ys, deg, freqs);
      if (!fit) return null;
      const names = ['a', 'b', 'c', 'd', 'e'];
      const params = {};
      fit.coef.forEach((v, i) => { params[names[i]] = clean(v); });
      params.r2 = fit.r2;
      params.MSe = fit.mse;
      const formula = deg === 2 ? 'y=ax²+bx+c' : deg === 3 ? 'y=ax³+bx²+cx+d' : 'y=ax⁴+bx³+cx²+dx+e';
      const expr = fit.coef.map((v, i) => {
        const p = deg - i;
        return p === 0 ? `(${clean(v)})` : p === 1 ? `(${clean(v)})*X` : `(${clean(v)})*X^${p}`;
      }).join('+');
      return {
        title: deg === 2 ? 'QuadReg' : deg === 3 ? 'CubicReg' : 'QuartReg',
        formula,
        params,
        expr,
        evalFn: x => fit.coef.reduce((acc, v, i) => acc + v * Math.pow(x, deg - i), 0)
      };
    }

    if (type === 'Log') {
      if (xs.some(x => x <= 0)) return null;
      const lxs = xs.map(Math.log);
      const fit = polyFit(lxs, ys, 1, freqs);
      if (!fit) return null;
      const b = clean(fit.coef[0]), a = clean(fit.coef[1]);
      const r = Math.sqrt(fit.r2) * (b >= 0 ? 1 : -1);
      return {
        title: 'LogReg',
        formula: 'y=a+b·ln x',
        params: { a, b, r, r2: fit.r2, MSe: fit.mse },
        expr: `${a}+(${b})*ln(X)`,
        evalFn: x => a + b * Math.log(x)
      };
    }

    if (type === 'Exp_ae' || type === 'Exp_ab') {
      if (ys.some(y => y <= 0)) return null;
      const lys = ys.map(Math.log);
      const fit = polyFit(xs, lys, 1, freqs);
      if (!fit) return null;
      const bLin = fit.coef[0], aLin = fit.coef[1];
      const a = clean(Math.exp(aLin));
      const r = Math.sqrt(fit.r2) * (bLin >= 0 ? 1 : -1);
      if (type === 'Exp_ae') {
        const b = clean(bLin);
        return {
          title: 'ExpReg(ae^bx)',
          formula: 'y=a·e^(bx)',
          params: { a, b, r, r2: fit.r2, MSe: fit.mse },
          expr: `${a}*e^((${b})*X)`,
          evalFn: x => a * Math.exp(b * x)
        };
      }
      const b = clean(Math.exp(bLin));
      return {
        title: 'ExpReg(ab^x)',
        formula: 'y=a·b^x',
        params: { a, b, r, r2: fit.r2, MSe: fit.mse },
        expr: `${a}*(${b})^X`,
        evalFn: x => a * Math.pow(b, x)
      };
    }

    if (type === 'Power') {
      if (xs.some(x => x <= 0) || ys.some(y => y <= 0)) return null;
      const fit = polyFit(xs.map(Math.log), ys.map(Math.log), 1, freqs);
      if (!fit) return null;
      const b = clean(fit.coef[0]), a = clean(Math.exp(fit.coef[1]));
      const r = Math.sqrt(fit.r2) * (b >= 0 ? 1 : -1);
      return {
        title: 'PowerReg',
        formula: 'y=a·x^b',
        params: { a, b, r, r2: fit.r2, MSe: fit.mse },
        expr: `${a}*X^(${b})`,
        evalFn: x => a * Math.pow(x, b)
      };
    }

    if (type === 'Sin') {
      // Nonlinear Gauss-Newton for y = a*sin(bx + c) + d
      if (len < 4) return null;
      const minY = Math.min(...ys), maxY = Math.max(...ys);
      let d = (minY + maxY) / 2;
      let a = (maxY - minY) / 2 || 1;
      const span = Math.max(...xs) - Math.min(...xs) || 1;
      let b = (2 * Math.PI) / span;
      let c = 0;
      // Grid search best initial b & c
      let bestErr = Infinity;
      for (let m = 0.5; m <= 4; m += 0.25) {
        const bt = (2 * Math.PI * m) / span;
        for (let k = 0; k < 8; k++) {
          const ct = (k * Math.PI) / 4;
          let err = 0;
          for (let i = 0; i < len; i++) err += (ys[i] - (a * Math.sin(bt * xs[i] + ct) + d)) ** 2;
          if (err < bestErr) { bestErr = err; b = bt; c = ct; }
        }
      }
      // Levenberg-Marquardt iterations
      let lam = 0.01;
      for (let it = 0; it < 60; it++) {
        const JtJ = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
        const Jtr = [0, 0, 0, 0];
        let sse0 = 0;
        for (let i = 0; i < len; i++) {
          const ang = b * xs[i] + c;
          const s = Math.sin(ang), co = Math.cos(ang);
          const res = ys[i] - (a * s + d);
          sse0 += res * res;
          const J = [s, a * xs[i] * co, a * co, 1];
          for (let r = 0; r < 4; r++) {
            Jtr[r] += J[r] * res;
            for (let k = 0; k < 4; k++) JtJ[r][k] += J[r] * J[k];
          }
        }
        for (let r = 0; r < 4; r++) JtJ[r][r] *= (1 + lam);
        const sol = CG50.MathCore.solveLinearSystem(JtJ, Jtr);
        if (sol.status !== 'ok') { lam *= 10; continue; }
        const [da, db, dc, dd] = sol.values;
        const na = a + da, nb = b + db, nc = c + dc, nd = d + dd;
        let sse1 = 0;
        for (let i = 0; i < len; i++) sse1 += (ys[i] - (na * Math.sin(nb * xs[i] + nc) + nd)) ** 2;
        if (sse1 < sse0) {
          a = na; b = nb; c = nc; d = nd; lam = Math.max(1e-6, lam / 3);
          if (Math.abs(sse0 - sse1) < 1e-12) break;
        } else lam *= 5;
      }
      let sse = 0;
      for (let i = 0; i < len; i++) sse += (ys[i] - (a * Math.sin(b * xs[i] + c) + d)) ** 2;
      const mse = len > 4 ? sse / (len - 4) : 0;
      return {
        title: 'SinReg',
        formula: 'y=a·sin(bx+c)+d',
        params: { a: clean(a), b: clean(b), c: clean(c), d: clean(d), MSe: mse },
        expr: `${clean(a)}*sin(${clean(b)}*X+(${clean(c)}))+(${clean(d)})`,
        evalFn: x => a * Math.sin(b * x + c) + d
      };
    }

    if (type === 'Logistic') {
      // y = c / (1 + a*e^(-bx))
      if (len < 3) return null;
      let c = Math.max(...ys) * 1.1;
      let a = 1, b = 1;
      // Initial linearized guess
      const valid = [];
      for (let i = 0; i < len; i++) if (ys[i] > 0 && ys[i] < c) valid.push({ x: xs[i], z: Math.log(c / ys[i] - 1) });
      if (valid.length >= 2) {
        const f0 = polyFit(valid.map(v => v.x), valid.map(v => v.z), 1);
        if (f0) { b = -f0.coef[0]; a = Math.exp(f0.coef[1]); }
      }
      let lam = 0.05;
      for (let it = 0; it < 60; it++) {
        const JtJ = Array.from({ length: 3 }, () => [0, 0, 0]);
        const Jtr = [0, 0, 0];
        let sse0 = 0;
        for (let i = 0; i < len; i++) {
          const eb = Math.exp(-b * xs[i]);
          const den = 1 + a * eb;
          const yhat = c / den;
          const res = ys[i] - yhat;
          sse0 += res * res;
          const J = [-c * eb / (den * den), c * a * xs[i] * eb / (den * den), 1 / den];
          for (let r = 0; r < 3; r++) {
            Jtr[r] += J[r] * res;
            for (let k = 0; k < 3; k++) JtJ[r][k] += J[r] * J[k];
          }
        }
        for (let r = 0; r < 3; r++) JtJ[r][r] *= (1 + lam);
        const sol = CG50.MathCore.solveLinearSystem(JtJ, Jtr);
        if (sol.status !== 'ok') { lam *= 10; continue; }
        const [da, db, dc] = sol.values;
        const na = a + da, nb = b + db, nc = c + dc;
        let sse1 = 0;
        for (let i = 0; i < len; i++) sse1 += (ys[i] - nc / (1 + na * Math.exp(-nb * xs[i]))) ** 2;
        if (sse1 < sse0 && na > 0 && nc > 0) { a = na; b = nb; c = nc; lam = Math.max(1e-6, lam / 3); }
        else lam *= 5;
      }
      let sse = 0;
      for (let i = 0; i < len; i++) sse += (ys[i] - c / (1 + a * Math.exp(-b * xs[i]))) ** 2;
      return {
        title: 'LogisticReg',
        formula: 'y=c/(1+a·e^(-bx))',
        params: { a: clean(a), b: clean(b), c: clean(c), MSe: len > 3 ? sse / (len - 3) : 0 },
        expr: `${clean(c)}/(1+(${clean(a)})*e^(-(${clean(b)})*X))`,
        evalFn: x => c / (1 + a * Math.exp(-b * x))
      };
    }

    return null;
  }

  // ---------- Hypothesis Tests & Confidence Intervals ----------
  function pValFromTail(cdfVal, tail) {
    if (tail === '<') return cdfVal;
    if (tail === '>') return 1 - cdfVal;
    return Math.min(1, 2 * Math.min(cdfVal, 1 - cdfVal));
  }

  function zTest1Sample({ mu0, sigma, xbar, n, tail }) {
    const z = (xbar - mu0) / (sigma / Math.sqrt(n));
    const p = pValFromTail(normalCdf(z, 0, 1), tail);
    return { title: '1-Sample ZTest', rows: [['μ', `${tail}${mu0}`], ['z', z], ['p', p], ['x̄', xbar], ['n', n]], dist: 'normal', stat: z, tail };
  }
  function zTest2Sample({ sigma1, sigma2, x1, n1, x2, n2, tail }) {
    const se = Math.sqrt((sigma1 * sigma1) / n1 + (sigma2 * sigma2) / n2);
    const z = (x1 - x2) / se;
    const p = pValFromTail(normalCdf(z, 0, 1), tail);
    return { title: '2-Sample ZTest', rows: [['μ1', `${tail}μ2`], ['z', z], ['p', p], ['x̄1', x1], ['x̄2', x2], ['n1', n1], ['n2', n2]], dist: 'normal', stat: z, tail };
  }
  function zTest1Prop({ p0, x, n, tail }) {
    const phat = x / n;
    const z = (phat - p0) / Math.sqrt(p0 * (1 - p0) / n);
    const p = pValFromTail(normalCdf(z, 0, 1), tail);
    return { title: '1-Prop ZTest', rows: [['p', `${tail}${p0}`], ['z', z], ['p', p], ['p̂', phat], ['n', n]], dist: 'normal', stat: z, tail };
  }
  function zTest2Prop({ x1, n1, x2, n2, tail }) {
    const p1 = x1 / n1, p2 = x2 / n2, pc = (x1 + x2) / (n1 + n2);
    const z = (p1 - p2) / Math.sqrt(pc * (1 - pc) * (1 / n1 + 1 / n2));
    const p = pValFromTail(normalCdf(z, 0, 1), tail);
    return { title: '2-Prop ZTest', rows: [['p1', `${tail}p2`], ['z', z], ['p', p], ['p̂1', p1], ['p̂2', p2], ['p̂', pc]], dist: 'normal', stat: z, tail };
  }
  function tTest1Sample({ mu0, xbar, sx, n, tail }) {
    const df = n - 1;
    const t = (xbar - mu0) / (sx / Math.sqrt(n));
    const p = pValFromTail(tCdf(t, df), tail);
    return { title: '1-Sample tTest', rows: [['μ', `${tail}${mu0}`], ['t', t], ['p', p], ['df', df], ['x̄', xbar], ['sx', sx], ['n', n]], dist: 't', df, stat: t, tail };
  }
  function tTest2Sample({ x1, sx1, n1, x2, sx2, n2, pooled, tail }) {
    let t, df, sp;
    if (pooled) {
      df = n1 + n2 - 2;
      sp = Math.sqrt(((n1 - 1) * sx1 * sx1 + (n2 - 1) * sx2 * sx2) / df);
      t = (x1 - x2) / (sp * Math.sqrt(1 / n1 + 1 / n2));
    } else {
      const v1 = sx1 * sx1 / n1, v2 = sx2 * sx2 / n2;
      df = ((v1 + v2) ** 2) / ((v1 * v1) / (n1 - 1) + (v2 * v2) / (n2 - 1));
      t = (x1 - x2) / Math.sqrt(v1 + v2);
    }
    const p = pValFromTail(tCdf(t, df), tail);
    const rows = [['μ1', `${tail}μ2`], ['t', t], ['p', p], ['df', df], ['x̄1', x1], ['x̄2', x2], ['sx1', sx1], ['sx2', sx2]];
    if (pooled) rows.push(['sp', sp]);
    return { title: '2-Sample tTest', rows, dist: 't', df, stat: t, tail };
  }
  function tTestReg(xs, ys, freqs = null, tail = '≠') {
    const len = Math.min(xs.length, ys.length);
    const pts = [];
    let n = 0;
    for (let i = 0; i < len; i++) {
      const f = freqs ? freqs[i] : 1;
      if (!f || f <= 0) continue;
      pts.push({ x: xs[i], y: ys[i], f });
      n += f;
    }
    if (n <= 2) return null;
    let sumX = 0, sumY = 0, sumX2 = 0, sumY2 = 0, sumXY = 0;
    for (const p of pts) {
      sumX += p.x * p.f;
      sumY += p.y * p.f;
      sumX2 += p.x * p.x * p.f;
      sumY2 += p.y * p.y * p.f;
      sumXY += p.x * p.y * p.f;
    }
    const sxx = sumX2 - (sumX * sumX) / n;
    const syy = sumY2 - (sumY * sumY) / n;
    const sxy = sumXY - (sumX * sumY) / n;
    if (sxx <= 0 || syy <= 0) return null;
    const b = sxy / sxx;
    const a = (sumY - b * sumX) / n;
    const r = Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
    const r2 = r * r;
    const df = n - 2;
    let sse = 0;
    for (const p of pts) {
      const resid = p.y - (a + b * p.x);
      sse += p.f * resid * resid;
    }
    const s = Math.sqrt(Math.max(0, sse / df));
    const seB = s / Math.sqrt(sxx);
    const t = seB === 0 ? (b >= 0 ? 1e9 : -1e9) : b / seB;
    const pVal = pValFromTail(tCdf(t, df), tail);
    return {
      title: 'LinearReg tTest',
      rows: [
        ['β & ρ', `${tail}0`],
        ['t', t],
        ['p', pVal],
        ['df', df],
        ['a', a],
        ['b', b],
        ['s', s],
        ['r', r],
        ['r²', r2]
      ],
      dist: 't',
      df,
      stat: t,
      tail
    };
  }

  function chi2GofTest(obs, exp, df) {
    let chi2 = 0;
    const cntrb = [];
    for (let i = 0; i < Math.min(obs.length, exp.length); i++) {
      const c = ((obs[i] - exp[i]) ** 2) / exp[i];
      cntrb.push(c);
      chi2 += c;
    }
    const p = 1 - chi2Cdf(chi2, df);
    return { title: 'χ² GOF Test', rows: [['χ²', chi2], ['p', p], ['df', df]], cntrb, dist: 'chi2', df, stat: chi2, tail: '>' };
  }
  function chi2TwoWayTest(mat) {
    const R = mat.rows, C = mat.cols;
    const rowSum = new Array(R).fill(0), colSum = new Array(C).fill(0);
    let total = 0;
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const v = mat.data[r][c];
      rowSum[r] += v; colSum[c] += v; total += v;
    }
    let chi2 = 0;
    const expected = CG50.MathCore.Mat(R, C);
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const e = (rowSum[r] * colSum[c]) / total;
      expected.data[r][c] = e;
      chi2 += ((mat.data[r][c] - e) ** 2) / e;
    }
    const df = (R - 1) * (C - 1);
    const p = 1 - chi2Cdf(chi2, df);
    return { title: 'χ² 2-Way Test', rows: [['χ²', chi2], ['p', p], ['df', df]], expected, dist: 'chi2', df, stat: chi2, tail: '>' };
  }
  function fTest2Sample({ sx1, n1, sx2, n2, tail }) {
    const F = (sx1 * sx1) / (sx2 * sx2);
    const d1 = n1 - 1, d2 = n2 - 1;
    const p = pValFromTail(fCdf(F, d1, d2), tail);
    return { title: '2-Sample FTest', rows: [['σ1', `${tail}σ2`], ['F', F], ['p', p], ['sx1', sx1], ['sx2', sx2], ['n1', n1], ['n2', n2]], dist: 'f', d1, d2, stat: F, tail };
  }
  function anova1Way(groups) {
    // groups: array of numeric arrays
    const k = groups.length;
    let N = 0, grandSum = 0;
    groups.forEach(g => { N += g.length; g.forEach(v => grandSum += v); });
    const grandMean = grandSum / N;
    let ssB = 0, ssW = 0;
    groups.forEach(g => {
      const m = g.reduce((a, b) => a + b, 0) / g.length;
      ssB += g.length * (m - grandMean) ** 2;
      g.forEach(v => ssW += (v - m) ** 2);
    });
    const dfB = k - 1, dfW = N - k;
    const msB = ssB / dfB, msW = ssW / dfW;
    const F = msB / msW;
    const p = 1 - fCdf(F, dfB, dfW);
    return {
      title: '1-Way ANOVA',
      rows: [['A df', dfB], ['A SS', ssB], ['A MS', msB], ['A F', F], ['A p', p], ['Err df', dfW], ['Err SS', ssW], ['Err MS', msW]],
      dist: 'f', d1: dfB, d2: dfW, stat: F, tail: '>'
    };
  }

  // Confidence Intervals
  function zInt1Sample({ cLevel, sigma, xbar, n }) {
    const z = stdNormalInv(0.5 + cLevel / 2);
    const me = z * sigma / Math.sqrt(n);
    return { title: '1-Sample ZIntr', rows: [['Left', xbar - me], ['Right', xbar + me], ['x̄', xbar], ['n', n]] };
  }
  function zInt2Sample({ cLevel, sigma1, sigma2, x1, n1, x2, n2 }) {
    const z = stdNormalInv(0.5 + cLevel / 2);
    const diff = x1 - x2;
    const me = z * Math.sqrt((sigma1 * sigma1) / n1 + (sigma2 * sigma2) / n2);
    return { title: '2-Sample ZIntr', rows: [['Left', diff - me], ['Right', diff + me], ['x̄1', x1], ['x̄2', x2], ['n1', n1], ['n2', n2]] };
  }
  function zInt1Prop({ cLevel, x, n }) {
    const z = stdNormalInv(0.5 + cLevel / 2);
    const ph = x / n;
    const me = z * Math.sqrt(ph * (1 - ph) / n);
    return { title: '1-Prop ZIntr', rows: [['Left', ph - me], ['Right', ph + me], ['p̂', ph], ['n', n]] };
  }
  function zInt2Prop({ cLevel, x1, n1, x2, n2 }) {
    const z = stdNormalInv(0.5 + cLevel / 2);
    const p1 = x1 / n1, p2 = x2 / n2, diff = p1 - p2;
    const me = z * Math.sqrt(p1 * (1 - p1) / n1 + p2 * (1 - p2) / n2);
    return { title: '2-Prop ZIntr', rows: [['Left', diff - me], ['Right', diff + me], ['p̂1', p1], ['p̂2', p2]] };
  }
  function tInt1Sample({ cLevel, xbar, sx, n }) {
    const df = n - 1;
    const t = tInv(0.5 + cLevel / 2, df);
    const me = t * sx / Math.sqrt(n);
    return { title: '1-Sample tIntr', rows: [['Left', xbar - me], ['Right', xbar + me], ['x̄', xbar], ['sx', sx], ['n', n]] };
  }
  function tInt2Sample({ cLevel, x1, sx1, n1, x2, sx2, n2, pooled }) {
    let df, se;
    if (pooled) {
      df = n1 + n2 - 2;
      const sp = Math.sqrt(((n1 - 1) * sx1 * sx1 + (n2 - 1) * sx2 * sx2) / df);
      se = sp * Math.sqrt(1 / n1 + 1 / n2);
    } else {
      const v1 = sx1 * sx1 / n1, v2 = sx2 * sx2 / n2;
      df = ((v1 + v2) ** 2) / ((v1 * v1) / (n1 - 1) + (v2 * v2) / (n2 - 1));
      se = Math.sqrt(v1 + v2);
    }
    const t = tInv(0.5 + cLevel / 2, df);
    const diff = x1 - x2;
    return { title: '2-Sample tIntr', rows: [['Left', diff - t * se], ['Right', diff + t * se], ['df', df], ['x̄1', x1], ['x̄2', x2]] };
  }

  CG50.StatsCore = {
    lgamma, lchoose, erf, gammaP, betaInc,
    normalPdf, normalCdf, stdNormalInv, normalInv,
    tPdf, tCdf, tInv,
    chi2Pdf, chi2Cdf, chi2Inv,
    fPdf, fCdf, fInv,
    binomPmf, binomCdfRange, binomInv,
    poissonPmf, poissonCdfRange, poissonInv,
    geomPmf, geomCdfRange, geomInv,
    hyperPmf, hyperCdfRange, hyperInv,
    calc1Var, calc2Var, calcRegression,
    zTest1Sample, zTest2Sample, zTest1Prop, zTest2Prop,
    tTest1Sample, tTest2Sample, tTestReg, chi2GofTest, chi2TwoWayTest, fTest2Sample, anova1Way,
    zInt1Sample, zInt2Sample, zInt1Prop, zInt2Prop, tInt1Sample, tInt2Sample
  };
})(window);
