/* ============================================================================
 * CASIO fx-CG50 Emulator - Live 2D Math I/O Editor (math-editor.js)
 * Interactive structured 2D textbook input for Fractions (□/□), Mixed Fractions,
 * Square/Cube Roots (√□, ∛□), and Superscript Exponents (^□) with UP/DOWN/
 * LEFT/RIGHT cursor navigation and automatic term-lifting on FRAC press.
 * ============================================================================ */
(function (global) {
  'use strict';

  const CG50 = (global.CG50 = global.CG50 || {});

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  class MathEditor {
    constructor(initialExpr = '') {
      this.root = []; // array of nodes
      // path: array of { node, slot } from root down to active seq
      this.path = [];
      this.index = 0;
      if (initialExpr) this.setFromString(initialExpr);
    }

    getSeq(path = this.path) {
      let seq = this.root;
      for (const step of path) seq = step.node[step.slot];
      return seq;
    }

    clear() {
      this.root = [];
      this.path = [];
      this.index = 0;
    }

    isEmpty() {
      return this.root.length === 0;
    }

    // Insert plain text token(s) at cursor
    insertText(str) {
      const seq = this.getSeq();
      // Split multi-char strings cleanly, keeping multi-char math tokens intact where helpful
      const tokens = tokenizeForEditor(str);
      for (const tok of tokens) {
        seq.splice(this.index, 0, { type: 'char', text: tok });
        this.index++;
      }
    }

    // Insert 2D stacked fraction (□/□):
    // Just like Casio fx-CG50: if an atom/term is immediately to the left,
    // automatically lift it into the numerator and place cursor in denominator!
    insertFrac() {
      const seq = this.getSeq();
      const lifted = [];
      // Lift contiguous numerator atom to the left (digits, '.', var, π, or matched (...) group)
      if (this.index > 0) {
        const prev = seq[this.index - 1];
        if (prev.type === 'char' && prev.text === ')') {
          // Lift matched (...) group
          let depth = 0, start = this.index - 1;
          for (let i = this.index - 1; i >= 0; i--) {
            const nd = seq[i];
            if (nd.type === 'char' && nd.text === ')') depth++;
            else if (nd.type === 'char' && nd.text === '(') {
              depth--;
              if (depth === 0) { start = i; break; }
            }
          }
          if (depth === 0) {
            const slice = seq.splice(start, this.index - start);
            this.index = start;
            // Strip outer parens if simple
            if (slice.length >= 2 && slice[0].text === '(' && slice[slice.length - 1].text === ')') {
              lifted.push(...slice.slice(1, -1));
            } else {
              lifted.push(...slice);
            }
          }
        } else {
          // Lift contiguous digits / letters / π / powers / roots (stop at +, -, ×, ÷, =, ,, (, [)
          let start = this.index;
          while (start > 0) {
            const nd = seq[start - 1];
            if (nd.type === 'char' && /^[+\-−×÷*/=,([{\s→∠]$/.test(nd.text)) break;
            if (nd.type === 'char' && nd.text.endsWith('(')) break;
            start--;
          }
          if (start < this.index) {
            lifted.push(...seq.splice(start, this.index - start));
            this.index = start;
          }
        }
      }

      const node = { type: 'frac', num: lifted, den: [] };
      seq.splice(this.index, 0, node);
      this.path.push({ node, slot: lifted.length > 0 ? 'den' : 'num' });
      this.index = 0;
    }

    // Insert 2D mixed fraction (■ □/□)
    insertMixFrac() {
      const seq = this.getSeq();
      const node = { type: 'mixfrac', whole: [], num: [], den: [] };
      seq.splice(this.index, 0, node);
      this.path.push({ node, slot: 'whole' });
      this.index = 0;
    }

    // Insert 2D square root or cube root
    insertRoot(cube = false) {
      const seq = this.getSeq();
      const node = { type: cube ? 'cbrt' : 'sqrt', body: [] };
      seq.splice(this.index, 0, node);
      this.path.push({ node, slot: 'body' });
      this.index = 0;
    }

    // Insert 2D superscript exponent
    insertPow(initialExp = '') {
      const seq = this.getSeq();
      const expNodes = initialExp ? [{ type: 'char', text: initialExp }] : [];
      const node = { type: 'pow', exp: expNodes };
      seq.splice(this.index, 0, node);
      if (initialExp) {
        // e.g. x² stays after exponent
        this.index++;
      } else {
        this.path.push({ node, slot: 'exp' });
        this.index = 0;
      }
    }

    // Insert 2D vertical Matrix template (rows × cols) — authentic Casio fx-CG50!
    insertMatrix(rows = 2, cols = 2) {
      const seq = this.getSeq();
      const node = { type: 'mat', rows, cols };
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          node[`c_${r}_${c}`] = [];
        }
      }
      seq.splice(this.index, 0, node);
      this.path.push({ node, slot: 'c_0_0' });
      this.index = 0;
    }

    // ---------- Cursor Navigation (LEFT / RIGHT / UP / DOWN) ----------
    // Returns true if cursor moved internally, false if at outer boundary (so app can use arrow)
    moveLeft() {
      const seq = this.getSeq();
      if (this.index > 0) {
        const prev = seq[this.index - 1];
        const slots = getSlots(prev);
        if (slots.length > 0) {
          const lastSlot = slots[slots.length - 1];
          this.path.push({ node: prev, slot: lastSlot });
          this.index = prev[lastSlot].length;
          return true;
        }
        this.index--;
        return true;
      }
      // At start of a nested slot: step to previous slot of same node, or exit left of node
      if (this.path.length > 0) {
        const top = this.path[this.path.length - 1];
        const slots = getSlots(top.node);
        const sIdx = slots.indexOf(top.slot);
        if (sIdx > 0) {
          top.slot = slots[sIdx - 1];
          this.index = top.node[top.slot].length;
          return true;
        }
        this.path.pop();
        const parentSeq = this.getSeq();
        this.index = parentSeq.indexOf(top.node);
        return true;
      }
      return false;
    }

    moveRight() {
      const seq = this.getSeq();
      if (this.index < seq.length) {
        const next = seq[this.index];
        const slots = getSlots(next);
        if (slots.length > 0) {
          this.path.push({ node: next, slot: slots[0] });
          this.index = 0;
          return true;
        }
        this.index++;
        return true;
      }
      if (this.path.length > 0) {
        const top = this.path[this.path.length - 1];
        const slots = getSlots(top.node);
        const sIdx = slots.indexOf(top.slot);
        // Inside a 2D matrix, RIGHT moves cell-by-cell across the row, and at end of last cell exits right!
        if (top.node.type === 'mat') {
          if (sIdx < slots.length - 1) {
            top.slot = slots[sIdx + 1];
            this.index = 0;
            return true;
          }
          this.path.pop();
          const parentSeq = this.getSeq();
          this.index = parentSeq.indexOf(top.node) + 1;
          return true;
        }
        // From numerator to denominator on RIGHT if denominator is empty (fast entry),
        // or from whole to num in mixfrac; otherwise exit right past node!
        if (sIdx < slots.length - 1 && (top.slot === 'whole' || top.node[slots[sIdx + 1]].length === 0)) {
          top.slot = slots[sIdx + 1];
          this.index = 0;
          return true;
        }
        this.path.pop();
        const parentSeq = this.getSeq();
        this.index = parentSeq.indexOf(top.node) + 1;
        return true;
      }
      return false;
    }

    moveDown() {
      // Find nearest enclosing mat / frac / mixfrac / pow
      for (let i = this.path.length - 1; i >= 0; i--) {
        const step = this.path[i];
        if (step.node.type === 'mat') {
          const [, rStr, cStr] = step.slot.split('_');
          const r = parseInt(rStr, 10), c = parseInt(cStr, 10);
          if (r + 1 < step.node.rows) {
            this.path = this.path.slice(0, i + 1);
            this.path[i].slot = `c_${r + 1}_${c}`;
            this.index = step.node[this.path[i].slot].length;
            return true;
          }
        }
        if ((step.node.type === 'frac' || step.node.type === 'mixfrac') && step.slot === 'num') {
          this.path = this.path.slice(0, i + 1);
          this.path[i].slot = 'den';
          this.index = step.node.den.length;
          return true;
        }
        if (step.node.type === 'pow') {
          this.path = this.path.slice(0, i);
          const parentSeq = this.getSeq();
          this.index = parentSeq.indexOf(step.node) + 1;
          return true;
        }
      }
      return false;
    }

    moveUp() {
      // Find nearest enclosing mat / frac / mixfrac
      for (let i = this.path.length - 1; i >= 0; i--) {
        const step = this.path[i];
        if (step.node.type === 'mat') {
          const [, rStr, cStr] = step.slot.split('_');
          const r = parseInt(rStr, 10), c = parseInt(cStr, 10);
          if (r > 0) {
            this.path = this.path.slice(0, i + 1);
            this.path[i].slot = `c_${r - 1}_${c}`;
            this.index = step.node[this.path[i].slot].length;
            return true;
          }
        }
        if ((step.node.type === 'frac' || step.node.type === 'mixfrac') && step.slot === 'den') {
          this.path = this.path.slice(0, i + 1);
          this.path[i].slot = 'num';
          this.index = step.node.num.length;
          return true;
        }
      }
      return false;
    }

    backspace() {
      const seq = this.getSeq();
      if (this.index > 0) {
        const prev = seq[this.index - 1];
        const slots = getSlots(prev);
        if (slots.length > 0) {
          // If all slots are empty, delete template; else enter last slot
          const allEmpty = slots.every(s => prev[s].length === 0);
          if (allEmpty) {
            seq.splice(this.index - 1, 1);
            this.index--;
          } else {
            const last = slots[slots.length - 1];
            this.path.push({ node: prev, slot: last });
            this.index = prev[last].length;
          }
          return true;
        }
        seq.splice(this.index - 1, 1);
        this.index--;
        return true;
      }

      // At index 0 of a nested slot
      if (this.path.length > 0) {
        const top = this.path.pop();
        const parentSeq = this.getSeq();
        const pos = parentSeq.indexOf(top.node);
        if (top.node.type === 'frac') {
          if (top.slot === 'den') {
            // Unwrap fraction: replace node with num + den, cursor at end of num
            const nLen = top.node.num.length;
            parentSeq.splice(pos, 1, ...top.node.num, ...top.node.den);
            this.index = pos + nLen;
            return true;
          }
          if (top.node.num.length === 0 && top.node.den.length === 0) {
            parentSeq.splice(pos, 1);
            this.index = pos;
            return true;
          }
          this.index = pos;
          return true;
        }
        if (top.node.type === 'sqrt' || top.node.type === 'cbrt' || top.node.type === 'pow') {
          const slot = top.slot;
          const inner = top.node[slot];
          parentSeq.splice(pos, 1, ...inner);
          this.index = pos;
          return true;
        }
        if (top.node.type === 'mixfrac') {
          const all = [...top.node.whole, ...top.node.num, ...top.node.den];
          parentSeq.splice(pos, 1, ...all);
          this.index = pos;
          return true;
        }
        if (top.node.type === 'mat') {
          const slots = getSlots(top.node);
          const allEmpty = slots.every(s => top.node[s].length === 0);
          if (allEmpty) {
            parentSeq.splice(pos, 1);
            this.index = pos;
          } else {
            const sIdx = slots.indexOf(top.slot);
            if (sIdx > 0) {
              this.path.push({ node: top.node, slot: slots[sIdx - 1] });
              this.index = top.node[slots[sIdx - 1]].length;
            } else {
              this.index = pos;
            }
          }
          return true;
        }
      }
      return false;
    }

    // ---------- Serialization to MathCore expression string ----------
    toString() {
      return seqToExpr(this.root);
    }

    // ---------- Parse plain expression string into 2D editor tree ----------
    setFromString(str) {
      this.root = exprToSeq(String(str || ''));
      this.path = [];
      this.index = this.root.length;
    }

    // ---------- Render 2D Casio Math I/O HTML ----------
    renderHTML(showCursor = true, isMathMode = true) {
      if (!isMathMode) {
        const raw = this.toString();
        return `<span class="m-line">${escapeHTML(raw)}${showCursor ? '<span class="me-caret"></span>' : ''}</span>`;
      }
      const activeSeq = showCursor ? this.getSeq() : null;
      return `<span class="me-root">${renderSeqHTML(this.root, activeSeq, this.index, true)}</span>`;
    }
  }

  function getSlots(node) {
    if (node.type === 'frac') return ['num', 'den'];
    if (node.type === 'mixfrac') return ['whole', 'num', 'den'];
    if (node.type === 'sqrt' || node.type === 'cbrt') return ['body'];
    if (node.type === 'pow') return ['exp'];
    if (node.type === 'mat') {
      const s = [];
      for (let r = 0; r < node.rows; r++) for (let c = 0; c < node.cols; c++) s.push(`c_${r}_${c}`);
      return s;
    }
    return [];
  }

  function tokenizeForEditor(str) {
    const out = [];
    let i = 0;
    const multi = ['SolveN', 'Solve', 'd²/dx²', 'd/dx', 'logab', 'sin⁻¹', 'cos⁻¹', 'tan⁻¹', 'sinh⁻¹', 'cosh⁻¹', 'tanh⁻¹', 'sinh', 'cosh', 'tanh', 'sin', 'cos', 'tan', 'log', 'ln', 'Abs', '×10^', 'Ans', 'List ', 'Mat ', 'Vct ', 'nPr', 'nCr', 'ˣ√', '⁻¹', 'an+1', 'bn+1', 'cn+1', 'an', 'bn', 'cn'];
    while (i < str.length) {
      const rest = str.slice(i);
      let matched = null;
      for (const m of multi) {
        if (rest.startsWith(m)) { matched = m; break; }
      }
      if (matched) { out.push(matched); i += matched.length; }
      else { out.push(str[i]); i++; }
    }
    return out;
  }

  function seqToExpr(seq) {
    return seq.map(node => {
      if (node.type === 'char') return node.text;
      if (node.type === 'frac') {
        const n = seqToExpr(node.num) || '0';
        const d = seqToExpr(node.den) || '1';
        return `((${n})/(${d}))`;
      }
      if (node.type === 'mixfrac') {
        const w = seqToExpr(node.whole) || '0';
        const n = seqToExpr(node.num) || '0';
        const d = seqToExpr(node.den) || '1';
        return `((${w})⌟(${n})⌟(${d}))`;
      }
      if (node.type === 'sqrt') return `√(${seqToExpr(node.body)})`;
      if (node.type === 'cbrt') return `∛(${seqToExpr(node.body)})`;
      if (node.type === 'pow') {
        const e = seqToExpr(node.exp);
        return e.length === 1 && /[0-9a-zA-Z]/.test(e) ? `^${e}` : `^(${e})`;
      }
      if (node.type === 'mat') {
        const rowStrs = [];
        for (let r = 0; r < node.rows; r++) {
          const cols = [];
          for (let c = 0; c < node.cols; c++) cols.push(seqToExpr(node[`c_${r}_${c}`]) || '0');
          rowStrs.push('[' + cols.join(',') + ']');
        }
        return '[' + rowStrs.join('') + ']';
      }
      return '';
    }).join('');
  }

  // Parse a saved string (including ((a)/(b)), √(...), ∛(...), ^(...)) back into 2D Seq
  function exprToSeq(str) {
    const seq = [];
    let i = 0;
    const findClose = (s, openIdx, openCh = '(', closeCh = ')') => {
      let d = 0;
      for (let k = openIdx; k < s.length; k++) {
        if (s[k] === openCh) d++;
        else if (s[k] === closeCh) { d--; if (d === 0) return k; }
      }
      return -1;
    };

    while (i < str.length) {
      const rest = str.slice(i);
      // Detect serialized 2D matrix [[a,b][c,d]]
      if (rest.startsWith('[[')) {
        const matEnd = findClose(str, i, '[', ']');
        if (matEnd !== -1) {
          const inner = str.slice(i + 1, matEnd);
          const rows = [];
          let p = 0, ok = true;
          while (p < inner.length) {
            if (inner[p] === '[') {
              const rEnd = findClose(inner, p, '[', ']');
              if (rEnd === -1) { ok = false; break; }
              const rowBody = inner.slice(p + 1, rEnd);
              // Split top-level commas inside row
              const cells = [];
              let depth = 0, stIdx = 0;
              for (let q = 0; q < rowBody.length; q++) {
                if ('([{'.includes(rowBody[q])) depth++;
                else if (')]}'.includes(rowBody[q])) depth--;
                else if (rowBody[q] === ',' && depth === 0) {
                  cells.push(rowBody.slice(stIdx, q));
                  stIdx = q + 1;
                }
              }
              cells.push(rowBody.slice(stIdx));
              rows.push(cells);
              p = rEnd + 1;
              if (inner[p] === ',') p++;
            } else { ok = false; break; }
          }
          if (ok && rows.length > 0 && rows.every(r => r.length === rows[0].length)) {
            const matNode = { type: 'mat', rows: rows.length, cols: rows[0].length };
            for (let r = 0; r < rows.length; r++) {
              for (let c = 0; c < rows[0].length; c++) {
                matNode[`c_${r}_${c}`] = exprToSeq(rows[r][c]);
              }
            }
            seq.push(matNode);
            i = matEnd + 1;
            continue;
          }
        }
      }
      // Detect serialized fraction ((num)/(den))
      if (rest.startsWith('((')) {
        const outerEnd = findClose(str, i);
        if (outerEnd !== -1) {
          const numEnd = findClose(str, i + 1);
          if (numEnd !== -1 && str[numEnd + 1] === '/' && str[numEnd + 2] === '(') {
            const denEnd = findClose(str, numEnd + 2);
            if (denEnd === outerEnd - 1) {
              seq.push({
                type: 'frac',
                num: exprToSeq(str.slice(i + 2, numEnd)),
                den: exprToSeq(str.slice(numEnd + 3, denEnd))
              });
              i = outerEnd + 1;
              continue;
            }
          }
        }
      }
      // Detect √(...) or ∛(...)
      if (rest.startsWith('√(') || rest.startsWith('∛(')) {
        const end = findClose(str, i + 1);
        if (end !== -1) {
          seq.push({ type: rest[0] === '∛' ? 'cbrt' : 'sqrt', body: exprToSeq(str.slice(i + 2, end)) });
          i = end + 1;
          continue;
        }
      }
      // Detect ^(...)
      if (str[i] === '^' && str[i + 1] === '(') {
        const end = findClose(str, i + 1);
        if (end !== -1) {
          seq.push({ type: 'pow', exp: exprToSeq(str.slice(i + 2, end)) });
          i = end + 1;
          continue;
        }
      }
      // Detect ^digit (single char power)
      if (str[i] === '^' && str[i + 1] && /[0-9]/.test(str[i + 1])) {
        seq.push({ type: 'pow', exp: [{ type: 'char', text: str[i + 1] }] });
        i += 2;
        continue;
      }
      // Standard character / token
      seq.push({ type: 'char', text: str[i] });
      i++;
    }
    return seq;
  }

  function renderCharHTML(text) {
    if (text === ' ') return `<span class="me-sp"> </span>`;
    if (text === 'x' || text === 'X') return `<i class="m-var">x</i>`;
    if (text === 'π') return `<span class="m-sym">π</span>`;
    if (text === '-') return `<span class="m-op">−</span>`;
    if (text === '*') return `<span class="m-op">×</span>`;
    if (text === '×10^') return `×<span class="m-dig">10</span><sup></sup>`;
    if (/^[0-9.]+$/.test(text)) return `<span class="m-dig">${escapeHTML(text)}</span>`;
    return escapeHTML(text);
  }

  function seqHasTall(seq) {
    for (const nd of seq) {
      if (nd.type === 'frac' || nd.type === 'mixfrac' || nd.type === 'mat') return true;
      if ((nd.type === 'sqrt' || nd.type === 'cbrt') && seqHasTall(nd.body)) return true;
    }
    return false;
  }

  function parenSVG(side) {
    // Crisp Casio-style curved parenthesis that stretches smoothly to ANY height
    // while preserving exact stroke thickness via vector-effect="non-scaling-stroke"!
    const d = side === 'L'
      ? 'M 8.5 1.5 C 2 7, 2 33, 8.5 38.5'
      : 'M 1.5 1.5 C 8 7, 8 33, 1.5 38.5';
    return `<svg class="me-paren-svg" viewBox="0 0 10 40" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
  }

  function renderSeqHTML(seq, activeSeq, activeIdx, isRoot = false, parenDepth = 0) {
    const isActive = seq === activeSeq;

    if (seq.length === 0) {
      if (isActive) {
        return isRoot
          ? `<span class="me-caret"></span>`
          : `<span class="me-box me-box-active"><span class="me-caret"></span></span>`;
      }
      return isRoot ? '' : `<span class="me-box"></span>`;
    }

    // Pre-scan matched '(' ... ')' pairs in this Seq so brackets stretch to fit tall content
    const matchClose = new Map();
    const stack = [];
    for (let i = 0; i < seq.length; i++) {
      const nd = seq[i];
      if (nd.type === 'char' && nd.text === '(') stack.push(i);
      else if (nd.type === 'char' && nd.text === ')' && stack.length > 0) {
        matchClose.set(stack.pop(), i);
      }
    }
    // Any unclosed '(' at top of stack also stretches over remaining items in seq!
    const unclosedStarts = new Set(stack);

    const renderRange = (start, end, depth) => {
      let out = '';
      for (let i = start; i <= end; i++) {
        if (isActive && i === activeIdx) {
          // If right after a tall group/fraction/matrix, make caret tall like Casio fx-CG50!
          const prevNd = i > 0 ? seq[i - 1] : null;
          const prevTall = prevNd && (prevNd.type === 'frac' || prevNd.type === 'mixfrac' || prevNd.type === 'mat' || (prevNd.type === 'char' && prevNd.text === ')' && seqHasTall(seq)));
          out += `<span class="me-caret${prevTall ? ' me-caret-tall' : ''}"></span>`;
        }
        if (i === end) break;
        const nd = seq[i];

        // Matched parenthesized group: ( ... )
        if (nd.type === 'char' && nd.text === '(' && matchClose.has(i)) {
          const closeIdx = matchClose.get(i);
          const innerSlice = seq.slice(i + 1, closeIdx);
          const tall = seqHasTall(innerSlice);
          const colorCls = `me-pcol-${depth % 4}`;
          const innerHTML = renderRange(i + 1, closeIdx, depth + 1);
          const openGlyph = tall ? `<span class="me-paren-stretch ${colorCls}">${parenSVG('L')}</span>` : `<span class="me-paren-norm ${colorCls}">(</span>`;
          const closeGlyph = tall ? `<span class="me-paren-stretch ${colorCls}">${parenSVG('R')}</span>` : `<span class="me-paren-norm ${colorCls}">)</span>`;
          // Caret immediately before ')' is already emitted at i === closeIdx inside renderRange(i+1, closeIdx)!
          out += `<span class="me-paren-grp${tall ? ' me-paren-tall' : ''}">${openGlyph}<span class="me-paren-inner">${innerHTML}</span>${closeGlyph}</span>`;
          i = closeIdx; // loop increment moves to closeIdx + 1
          continue;
        }

        // Unclosed '(' while typing: still stretches over what follows!
        if (nd.type === 'char' && nd.text === '(' && unclosedStarts.has(i)) {
          const restSlice = seq.slice(i + 1, end);
          const tall = seqHasTall(restSlice);
          const innerHTML = renderRange(i + 1, end, depth + 1);
          const openGlyph = tall ? `<span class="me-paren-stretch me-pcol-open">${parenSVG('L')}</span>` : `<span class="me-paren-norm">(</span>`;
          out += `<span class="me-paren-grp${tall ? ' me-paren-tall' : ''}">${openGlyph}<span class="me-paren-inner">${innerHTML}</span></span>`;
          return out;
        }

        if (nd.type === 'char') {
          out += renderCharHTML(nd.text);
        } else if (nd.type === 'frac') {
          out += `<span class="me-frac"><span class="me-num">${renderSeqHTML(nd.num, activeSeq, activeIdx, false, depth)}</span><span class="me-bar"></span><span class="me-den">${renderSeqHTML(nd.den, activeSeq, activeIdx, false, depth)}</span></span>`;
        } else if (nd.type === 'mixfrac') {
          out += `<span class="me-mix"><span class="me-whole">${renderSeqHTML(nd.whole, activeSeq, activeIdx, false, depth)}</span><span class="me-frac"><span class="me-num">${renderSeqHTML(nd.num, activeSeq, activeIdx, false, depth)}</span><span class="me-bar"></span><span class="me-den">${renderSeqHTML(nd.den, activeSeq, activeIdx, false, depth)}</span></span></span>`;
        } else if (nd.type === 'sqrt' || nd.type === 'cbrt') {
          out += `<span class="me-sqrt">${nd.type === 'cbrt' ? '<sup class="m-root-idx">3</sup>' : ''}<span class="m-rad">√</span><span class="me-rad-body">${renderSeqHTML(nd.body, activeSeq, activeIdx, false, depth)}</span></span>`;
        } else if (nd.type === 'pow') {
          out += `<sup class="me-pow">${renderSeqHTML(nd.exp, activeSeq, activeIdx, false, depth)}</sup>`;
        } else if (nd.type === 'mat') {
          let cellsHTML = '';
          for (let r = 0; r < nd.rows; r++) {
            for (let c = 0; c < nd.cols; c++) {
              cellsHTML += `<span class="me-mat-cell">${renderSeqHTML(nd[`c_${r}_${c}`], activeSeq, activeIdx, false, depth)}</span>`;
            }
          }
          out += `<span class="me-mat"><span class="m-mat-l"></span><span class="me-mat-grid" style="grid-template-columns:repeat(${nd.cols}, auto)">${cellsHTML}</span><span class="m-mat-r"></span></span>`;
        }
      }
      return out;
    };

    return renderRange(0, seq.length, parenDepth);
  }

  CG50.MathEditor = MathEditor;
  CG50.MathEditorUtils = { exprToSeq, seqToExpr, renderSeqHTML };
})(window);
