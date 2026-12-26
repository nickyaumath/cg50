/* ============================================================================
 * CASIO fx-CG50 Emulator - LCD Display & 2D Math I/O Renderer (lcd.js)
 * Authentic 384×216 color LCD layout: top status bar (battery, SHIFT/ALPHA,
 * Math/Rad/Norm1/d/c/Real badges), main DOM + Canvas viewport, bottom F1-F6
 * softkey bar, and Casio Natural Textbook Math I/O HTML formatter.
 * ============================================================================ */
(function (global) {
  'use strict';

  const CG50 = (global.CG50 = global.CG50 || {});

  let statusEl = null;
  let bodyEl = null;
  let softkeysEl = null;
  let overlayEl = null;
  let onSoftkeyClick = null;

  function init(els, softkeyHandler) {
    statusEl = els.status;
    bodyEl = els.body;
    softkeysEl = els.softkeys;
    overlayEl = els.overlay;
    onSoftkeyClick = softkeyHandler;
  }

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ---------- Status Bar (authentic fx-CG50 top bar) ----------
  function renderStatusBar(opts = {}) {
    if (!statusEl) return;
    const st = CG50.State.get();
    const s = st.setup;

    let modHTML = '';
    if (st.shift) {
      modHTML += `<span class="lcd-mod lcd-mod-shift">S</span>`;
    }
    if (st.alphaLock) {
      modHTML += `<span class="lcd-mod lcd-mod-alpha">A</span>`;
    } else if (st.alpha) {
      modHTML += `<span class="lcd-mod lcd-mod-alpha">a</span>`;
    }

    const batterySVG = `<svg class="lcd-bat" viewBox="0 0 14 20" width="10" height="14">
      <rect x="4" y="1" width="6" height="2" fill="#333"/>
      <rect x="1.5" y="3" width="11" height="15" rx="1" fill="none" stroke="#333" stroke-width="1.5"/>
      <rect x="3.5" y="5.5" width="7" height="3" fill="#2d6cdf"/>
      <rect x="3.5" y="9.5" width="7" height="3" fill="#2d6cdf"/>
      <rect x="3.5" y="13.5" width="7" height="2.8" fill="#2d6cdf"/>
    </svg>`;

    if (opts.centerTitle) {
      const isAngRight = opts.rightText === 'Deg' || opts.rightText === 'Rad' || opts.rightText === 'Gra';
      const rightHTML = isAngRight
        ? `<button type="button" class="lcd-badge lcd-badge-btn" id="lcd-angle-toggle" title="Click to toggle Deg ↔ Rad">${escapeHTML(opts.rightText)}</button>`
        : (opts.rightText ? escapeHTML(opts.rightText) : '');
      statusEl.innerHTML = `
        <div class="lcd-status-left">${batterySVG}${modHTML}</div>
        <div class="lcd-status-title">${escapeHTML(opts.centerTitle)}</div>
        <div class="lcd-status-right">${rightHTML}</div>
      `;
      const angBtn = statusEl.querySelector('#lcd-angle-toggle');
      if (angBtn) {
        angBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          st.setup.angle = st.setup.angle === 'Deg' ? 'Rad' : 'Deg';
          CG50.State.save();
          if (CG50.render) CG50.render();
        });
      }
      return;
    }

    const badges = opts.badges || [
      s.inputOutput,
      s.angle,
      s.displayMode === 'Fix' ? `Fix${s.displayDigits}` : s.displayMode === 'Sci' ? `Sci${s.displayDigits}` : s.displayMode,
      s.fracResult,
      s.complexMode
    ];

    const badgesHTML = badges.map(b => {
      if (b === 'Deg' || b === 'Rad' || b === 'Gra') {
        return `<button type="button" class="lcd-badge lcd-badge-btn" id="lcd-angle-toggle" title="Click to toggle Deg ↔ Rad">${escapeHTML(b)}</button>`;
      }
      return `<span class="lcd-badge">${escapeHTML(b)}</span>`;
    }).join('');
    statusEl.innerHTML = `
      <div class="lcd-status-left">${batterySVG}${modHTML}${badgesHTML}</div>
      <div class="lcd-status-right">${opts.rightText ? escapeHTML(opts.rightText) : ''}</div>
    `;
    const angBtn = statusEl.querySelector('#lcd-angle-toggle');
    if (angBtn) {
      angBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        st.setup.angle = st.setup.angle === 'Deg' ? 'Rad' : 'Deg';
        CG50.State.save();
        if (CG50.render) CG50.render();
      });
    }
  }

  // ---------- F1–F6 Softkey Bar (Authentic fx-CG50 two-style tabs: white outlined actions & ▷ vs dark chamfered submenus!) ----------
  // items: null (hide bar completely) | array of up to 6 entries:
  //   null | string | { label, submenu?: bool, active?: bool, html?: string, next?: bool }
  function renderSoftkeys(items = []) {
    if (!softkeysEl) return;
    if (items === null) {
      softkeysEl.innerHTML = '';
      softkeysEl.classList.add('hidden');
      return;
    }
    softkeysEl.classList.remove('hidden');
    let html = '';
    for (let i = 0; i < 6; i++) {
      const it = items[i];
      if (!it) {
        html += `<div class="lcd-fkey lcd-fkey-empty" data-fkey="F${i + 1}"></div>`;
      } else if (typeof it === 'string') {
        const isNext = it === '▶' || it === '▷';
        const isSub = !isNext && (it.startsWith('▶') || it.startsWith('▸'));
        const cls = isNext ? 'lcd-fkey lcd-fkey-next' : isSub ? 'lcd-fkey lcd-fkey-sub' : 'lcd-fkey lcd-fkey-action';
        const label = isNext ? '▷' : it;
        html += `<button type="button" class="${cls}" data-fkey="F${i + 1}">${escapeHTML(label)}</button>`;
      } else {
        const cls = it.next
          ? 'lcd-fkey lcd-fkey-next'
          : it.active
            ? 'lcd-fkey lcd-fkey-active'
            : it.submenu
              ? 'lcd-fkey lcd-fkey-sub'
              : 'lcd-fkey lcd-fkey-action';
        const inner = it.html || escapeHTML(it.next ? '▷' : (it.label || ''));
        html += `<button type="button" class="${cls}" data-fkey="F${i + 1}">${inner}</button>`;
      }
    }
    softkeysEl.innerHTML = html;
    softkeysEl.querySelectorAll('button.lcd-fkey').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (onSoftkeyClick) onSoftkeyClick(btn.dataset.fkey);
      });
    });
  }

  function setBody(html) {
    if (!bodyEl) return null;
    bodyEl.innerHTML = html;
    return bodyEl;
  }

  function getBody() { return bodyEl; }

  function setOverlay(html) {
    if (!overlayEl) return;
    if (!html) {
      overlayEl.innerHTML = '';
      overlayEl.classList.add('hidden');
    } else {
      overlayEl.innerHTML = html;
      overlayEl.classList.remove('hidden');
    }
  }

  // ---------- 2D Math I/O Natural Textbook Renderer ----------
  // Converts exact value objects or expressions into crisp Casio Math I/O HTML
  function renderExactHTML(ex) {
    if (!ex) return '';
    if (ex.type === 'int') return `<span class="m-num">${ex.n}</span>`;
    if (ex.type === 'frac') {
      const sign = ex.n < 0 ? '<span class="m-op">−</span>' : '';
      const an = Math.abs(ex.n);
      if (ex.fracMode === 'ab/c' && an > ex.d) {
        const w = Math.floor(an / ex.d);
        const r = an % ex.d;
        return `${sign}<span class="m-num">${w}</span><span class="m-frac"><span class="m-num-top"><span class="m-num">${r}</span></span><span class="m-den"><span class="m-num">${ex.d}</span></span></span>`;
      }
      return `${sign}<span class="m-frac"><span class="m-num-top"><span class="m-num">${an}</span></span><span class="m-den"><span class="m-num">${ex.d}</span></span></span>`;
    }
    if (ex.type === 'pi_frac') {
      const sign = ex.n < 0 ? '<span class="m-op">−</span>' : '';
      const an = Math.abs(ex.n);
      if (ex.d === 1) {
        return `${sign}${an === 1 ? '' : `<span class="m-num">${an}</span>`}<span class="m-sym">π</span>`;
      }
      // Just like Image 4: { 1/12 π, 5/12 π }
      return `${sign}<span class="m-frac"><span class="m-num-top"><span class="m-num">${an}</span></span><span class="m-den"><span class="m-num">${ex.d}</span></span></span><span class="m-sym">π</span>`;
    }
    if (ex.type === 'surd') {
      const mkRad = (b, k) => {
        const ab = Math.abs(b);
        return `${ab === 1 ? '' : `<span class="m-num">${ab}</span>`}<span class="m-sqrt"><span class="m-rad">√</span><span class="m-rad-body"><span class="m-num">${k}</span></span></span>`;
      };
      let numHTML = '';
      if (ex.a === 0) {
        numHTML = `${ex.b < 0 ? '−' : ''}${mkRad(ex.b, ex.k)}`;
      } else {
        numHTML = `<span class="m-num">${ex.a}</span>${ex.b < 0 ? '−' : '+'}${mkRad(ex.b, ex.k)}`;
      }
      if (ex.d === 1) return numHTML;
      return `<span class="m-frac"><span class="m-num-top">${numHTML}</span><span class="m-den"><span class="m-num">${ex.d}</span></span></span>`;
    }
    return '';
  }

  function renderValueHTML(val, setup, preferExact = true) {
    const M = CG50.MathCore;
    if (val && val.__type === 'dms') {
      return `<span class="m-num">${escapeHTML(val.text)}</span>`;
    }
    if (typeof val === 'number') {
      if (preferExact && setup && setup.inputOutput === 'Math') {
        const ex = M.recognizeExact(val, setup.fracResult);
        if (ex) return renderExactHTML(ex);
      }
      return formatNumHTML(M.formatReal(val, setup));
    }
    if (M.isComplex(val)) {
      const usePolar = val.__forceFormat === 'polar' || (val.__forceFormat !== 'rect' && setup && setup.complexMode === 'r∠θ');
      if (usePolar) {
        const r = Math.hypot(val.re, val.im);
        let th = Math.atan2(val.im, val.re);
        if (setup.angle === 'Deg') th = th * 180 / Math.PI;
        else if (setup.angle === 'Gra') th = th * 200 / Math.PI;
        return `${formatNumHTML(M.formatReal(r, setup))}<span class="m-op">∠</span>${formatNumHTML(M.formatReal(th, setup))}`;
      }
      const reZero = Math.abs(val.re) < 1e-12;
      const reHTML = reZero ? '' : renderValueHTML(val.re, setup, preferExact);
      const imAbs = Math.abs(val.im);
      const imHTML = Math.abs(imAbs - 1) < 1e-12 ? '' : renderValueHTML(imAbs, setup, preferExact);
      if (reZero) return `${val.im < 0 ? '−' : ''}${imHTML}<span class="m-sym">i</span>`;
      return `${reHTML}${val.im < 0 ? '−' : '+'}${imHTML}<span class="m-sym">i</span>`;
    }
    if (M.isList(val)) {
      const inner = val.items.map(x => renderValueHTML(x, setup, preferExact)).join('<span class="m-comma">, </span>');
      const hasFrac = inner.includes('m-frac');
      if (hasFrac) {
        const lBrace = `<svg class="m-brace-svg" viewBox="0 0 10 40" preserveAspectRatio="none"><path d="M 8.5 1.5 C 4 1.5, 4.5 16, 1.5 20 C 4.5 24, 4 38.5, 8.5 38.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
        const rBrace = `<svg class="m-brace-svg" viewBox="0 0 10 40" preserveAspectRatio="none"><path d="M 1.5 1.5 C 6 1.5, 5.5 16, 8.5 20 C 5.5 24, 6 38.5, 1.5 38.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
        return `<span class="m-list-tall"><span class="m-brace-stretch">${lBrace}</span><span class="m-list-items">${inner}</span><span class="m-brace-stretch">${rBrace}</span></span>`;
      }
      return `<span class="m-brace">{</span>${inner}<span class="m-brace">}</span>`;
    }
    if (M.isMatrix(val)) {
      const cellsHTML = val.data.flat().map(c =>
        `<span class="m-mat-cell">${renderValueHTML(c, setup, preferExact)}</span>`
      ).join('');
      return `<span class="m-mat"><span class="m-mat-l"></span><span class="m-mat-grid" style="grid-template-columns:repeat(${val.cols}, auto)">${cellsHTML}</span><span class="m-mat-r"></span></span>`;
    }
    return escapeHTML(String(val));
  }

  function formatNumHTML(s) {
    if (s.includes('×10^')) {
      const [m, e] = s.split('×10^');
      return `<span class="m-num">${escapeHTML(m)}</span>×<span class="m-num">10</span><sup class="m-num">${escapeHTML(e)}</sup>`;
    }
    return `<span class="m-num">${escapeHTML(s)}</span>`;
  }

  // Pretty-print a linear input string into Casio Math I/O HTML (for history & display)
  function renderExprMathHTML(expr, isMathMode = true) {
    if (!isMathMode) return `<span class="m-line">${escapeHTML(expr)}</span>`;
    if (CG50.MathEditorUtils && (/\(\([^)]*\)\/\([^)]*\)\)/.test(expr) || expr.includes('[['))) {
      const seq = CG50.MathEditorUtils.exprToSeq(expr);
      return `<span class="me-root">${CG50.MathEditorUtils.renderSeqHTML(seq, null, -1, true)}</span>`;
    }
    const s = formatPrettyExpr(expr);
    return `<span class="m-expr">${s}</span>`;
  }

  function formatPrettyExpr(str) {
    // Format common Casio templates cleanly into 2D Math I/O HTML
    const s = String(str);
    // Split on top-level '=' or ',' or '+' or '-' only when formatting fractions
    // Use a lightweight token-aware formatter
    let out = '';
    let i = 0;
    while (i < s.length) {
      const rest = s.slice(i);
      // Template: √( ... )
      if (rest.startsWith('√(') || rest.startsWith('∛(')) {
        const isCube = rest.startsWith('∛(');
        const end = findMatchingParen(s, i + 1);
        if (end !== -1) {
          const inner = s.slice(i + 2, end);
          out += `<span class="m-sqrt">${isCube ? '<sup class="m-root-idx">3</sup>' : ''}<span class="m-rad">√</span><span class="m-rad-body">${formatPrettyExpr(inner)}</span></span>`;
          i = end + 1;
          continue;
        }
      }
      // Template: logab(base, val)
      if (rest.startsWith('logab(')) {
        const end = findMatchingParen(s, i + 5);
        if (end !== -1) {
          const parts = splitTopArgs(s.slice(i + 6, end));
          if (parts.length === 2) {
            out += `log<sub>${formatPrettyExpr(parts[0])}</sub>(${formatPrettyExpr(parts[1])})`;
            i = end + 1;
            continue;
          }
        }
      }
      // Template: Abs( ... )
      if (rest.startsWith('Abs(')) {
        const end = findMatchingParen(s, i + 3);
        if (end !== -1) {
          out += `<span class="m-abs">|${formatPrettyExpr(s.slice(i + 4, end))}|</span>`;
          i = end + 1;
          continue;
        }
      }
      // Template: d/dx(expr, x0)
      if (rest.startsWith('d/dx(')) {
        const end = findMatchingParen(s, i + 4);
        if (end !== -1) {
          const parts = splitTopArgs(s.slice(i + 5, end));
          if (parts.length >= 2) {
            out += `<span class="m-frac"><span class="m-num-top">d</span><span class="m-den">dx</span></span>(${formatPrettyExpr(parts[0])})<span class="m-eval-at">|<sub>x=${formatPrettyExpr(parts[1])}</sub></span>`;
            i = end + 1;
            continue;
          }
        }
      }
      // Template: ∫(expr, a, b)
      if (rest.startsWith('∫(')) {
        const end = findMatchingParen(s, i + 1);
        if (end !== -1) {
          const parts = splitTopArgs(s.slice(i + 2, end));
          if (parts.length >= 3) {
            out += `<span class="m-int"><span class="m-int-sym">∫</span><span class="m-int-lim"><sup>${formatPrettyExpr(parts[2])}</sup><sub>${formatPrettyExpr(parts[1])}</sub></span></span>(${formatPrettyExpr(parts[0])})dx`;
            i = end + 1;
            continue;
          }
        }
      }
      // Template: Σ(expr, var, a, b)
      if (rest.startsWith('Σ(')) {
        const end = findMatchingParen(s, i + 1);
        if (end !== -1) {
          const parts = splitTopArgs(s.slice(i + 2, end));
          if (parts.length >= 4) {
            out += `<span class="m-sigma"><sup class="m-sig-hi">${formatPrettyExpr(parts[3])}</sup><span class="m-sig-sym">Σ</span><sub class="m-sig-lo">${escapeHTML(parts[1])}=${formatPrettyExpr(parts[2])}</sub></span>(${formatPrettyExpr(parts[0])})`;
            i = end + 1;
            continue;
          }
        }
      }
      // Inline fraction: simple numerator / simple denominator (e.g. 1/cos x or (a+b)/(c+d) or 3/4)
      if (s[i] === '/' || s[i] === '÷') {
        // Wrap previous token & next token into stacked fraction
        const prev = extractLastAtomHTML(out);
        const nextAtom = readNextAtom(s, i + 1);
        if (prev && nextAtom) {
          out = prev.before + `<span class="m-frac"><span class="m-num-top">${prev.atom}</span><span class="m-den">${formatPrettyExpr(nextAtom.text)}</span></span>`;
          i = nextAtom.end;
          continue;
        }
      }
      // Exponent ^(...) or ^digit
      if (s[i] === '^') {
        if (s[i + 1] === '(') {
          const end = findMatchingParen(s, i + 1);
          if (end !== -1) {
            out += `<sup>${formatPrettyExpr(s.slice(i + 2, end))}</sup>`;
            i = end + 1;
            continue;
          }
        } else {
          const nextAtom = readNextAtom(s, i + 1);
          if (nextAtom) {
            out += `<sup>${formatPrettyExpr(nextAtom.text)}</sup>`;
            i = nextAtom.end;
            continue;
          }
        }
      }
      // Highlight variable x italic and digits in crisp Casio calculator font
      if (s[i] === 'x' && (!s[i - 1] || !/[a-zA-Z]/.test(s[i - 1])) && (!s[i + 1] || !/[a-zA-Z]/.test(s[i + 1]))) {
        out += `<i class="m-var">x</i>`;
        i++;
        continue;
      }
      if (/[0-9]/.test(s[i])) {
        let j = i;
        while (j < s.length && /[0-9.]/.test(s[j])) j++;
        out += `<span class="m-dig">${escapeHTML(s.slice(i, j))}</span>`;
        i = j;
        continue;
      }
      out += escapeHTML(s[i]);
      i++;
    }
    return out;
  }

  function findMatchingParen(s, openIdx) {
    let depth = 0;
    for (let i = openIdx; i < s.length; i++) {
      if (s[i] === '(') depth++;
      else if (s[i] === ')') {
        depth--;
        if (depth === 0) return i;
      }
    }
    return -1;
  }

  function splitTopArgs(s) {
    const parts = [];
    let depth = 0, start = 0;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '(' || s[i] === '[' || s[i] === '{') depth++;
      else if (s[i] === ')' || s[i] === ']' || s[i] === '}') depth--;
      else if (s[i] === ',' && depth === 0) {
        parts.push(s.slice(start, i).trim());
        start = i + 1;
      }
    }
    parts.push(s.slice(start).trim());
    return parts;
  }

  function readNextAtom(s, start) {
    let i = start;
    while (i < s.length && s[i] === ' ') i++;
    if (i >= s.length) return null;
    if (s[i] === '(') {
      const end = findMatchingParen(s, i);
      if (end !== -1) return { text: s.slice(i + 1, end), end: end + 1 };
    }
    // Check trig/func atom like cos x or sin(x)
    const mFn = s.slice(i).match(/^(sin⁻¹|cos⁻¹|tan⁻¹|sin|cos|tan|ln|log|√|∛)\s*([a-zA-Z0-9πθ]+|\([^)]*\))/);
    if (mFn) return { text: mFn[0], end: i + mFn[0].length };
    const mTok = s.slice(i).match(/^(-?[0-9.]+|[A-Za-zπθ])/);
    if (mTok) return { text: mTok[0], end: i + mTok[0].length };
    return null;
  }

  function extractLastAtomHTML(html) {
    // Match trailing number, var, or parenthesized group
    const m = html.match(/^(.*?)(\([^()]*\)|[0-9.]+|<i class="m-var">x<\/i>|[A-Za-zπθ])$/);
    if (!m) return null;
    let atom = m[2];
    if (atom.startsWith('(') && atom.endsWith(')')) atom = atom.slice(1, -1);
    return { before: m[1], atom };
  }

  // ---------- High-DPI Canvas Helper inside LCD ----------
  function createCanvas(width = 384, height = 172) {
    const canvas = document.createElement('canvas');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.className = 'lcd-canvas';
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    return { canvas, ctx, width, height };
  }

  CG50.LCD = {
    init,
    escapeHTML,
    renderStatusBar,
    renderSoftkeys,
    setBody,
    getBody,
    setOverlay,
    renderExactHTML,
    renderValueHTML,
    renderExprMathHTML,
    formatNumHTML,
    createCanvas
  };
})(window);
