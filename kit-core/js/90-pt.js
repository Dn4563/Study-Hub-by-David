/* Practice Test and exams. Sections sit behind their own top tabs. One question at a time with a numbered
   palette (gray = not visited, outlined = visited, green = correct, red = incorrect, amber = partly right,
   ring = current, corner mark = flagged). Question types: mcq, tf, label, diagram, frq, saq. */
const PT = { sec: 0, secs: [], timerOn: false, elapsed: 0, iv: null, retest: null, msg: "", intro: {}, res: null, list: {} };
const TYPE_NAME = { mcq: "Multiple choice", tf: "True or false", label: "Labeling", diagram: "Diagram labeling", frq: "Free response", saq: "Short answer", wfr: "Free response" };
const newSt = () => ({ elim: [], visited: false, checked: false, sel: null, correct: null, flag: false, items: {}, work: "", abox: "", ans: {}, revealed: false, mark: null, pm: {} });
const isWritten = (q) => q.type === "frq" || q.type === "saq" || q.type === "wfr";
/* A free-response question whose every part lists accepted answers ("accept") is typed and marked automatically.
   Names ignore case and spacing; formulas keep case (Co is not CO) but accept plain digits, "(aq)" and any hydrate dot. */
const isTyped = (q) => q.type === "frq" && q.parts.every((p) => Array.isArray(p.accept) && p.accept.length);
function normAns(v, formula) {
  let t = String(v || "")
    .replace(/[₀-₉]/g, (d) => String("₀₁₂₃₄₅₆₇₈₉".indexOf(d)))
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]/g, "")
    .replace(/\(aq\)/gi, "")
    .replace(/[*•∙.]/g, "·")
    .replace(/[\u0591-\u05C7]/g, "")
    .replace(/\s+/g, "")
    .replace(/·$/, "");
  return formula ? t : t.toLowerCase();
}
const isFormulaAns = (a) => !/\s/.test(a) && /[A-Z]/.test(a) && !/^[A-Z][a-z]{3,}$/.test(a);
const typedOk = (v, acc) => acc.some((a) => normAns(v, isFormulaAns(a)) === normAns(a, isFormulaAns(a)));
/* Chemistry formula entry: a typed part whose accepted answer is a formula gets a live preview (H2SO4 shows as
   H₂SO₄, Fe3+ as Fe³⁺), a row of symbol buttons, and an optional "Boxes" mode: symbol in the middle, charge top
   right, number bottom right. Checking is unchanged (typedOk). */
const isFmlPart = (p) => Array.isArray(p.accept) && p.accept.some(isFormulaAns);
function fmtFormula(v) {
  const sub = "₀₁₂₃₄₅₆₇₈₉",
    sup = "⁰¹²³⁴⁵⁶⁷⁸⁹";
  return String(v || "")
    .replace(/->/g, "→")
    .replace(/\^(\d*)([+-])/g, (m, n, c) => n.replace(/\d/g, (d) => sup[d]) + (c === "+" ? "⁺" : "⁻"))
    .replace(/([A-Za-z)\]])(\d+)([+-])(?![\w(])/g, (m, a, n, c) => a + n.replace(/\d/g, (d) => sup[d]) + (c === "+" ? "⁺" : "⁻"))
    .replace(/([A-Za-z)\]])([+-])(?![\w(])/g, (m, a, c) => a + (c === "+" ? "⁺" : "⁻"))
    .replace(/([A-Za-z)\]])(\d+)/g, (m, a, n) => a + n.replace(/\d/g, (d) => sub[d]))
    .replace(/\*/g, "·");
}
const FBOX_N = 3;
function fboxesHTML(s, p) {
  const B = (s.boxes && s.boxes[p.k]) || [];
  const n = Math.max(FBOX_N, B.length);
  let h = '<span class="fboxes" data-fk="' + esc(p.k) + '">';
  for (let i = 0; i < n; i++) {
    const b = B[i] || ["", "", ""];
    h +=
      '<span class="fel"><input class="fsym" data-fb="0" data-i="' +
      i +
      '" maxlength="6" value="' +
      esc(b[0]) +
      '" aria-label="Part ' +
      esc(p.k) +
      ", symbol " +
      (i + 1) +
      '" placeholder="' +
      (i === 0 ? "Na" : "") +
      '"><input class="fsup" data-fb="1" data-i="' +
      i +
      '" maxlength="3" value="' +
      esc(b[1]) +
      '" aria-label="charge" placeholder="' +
      (i === 0 ? "+" : "") +
      '"><input class="fsub" data-fb="2" data-i="' +
      i +
      '" maxlength="2" value="' +
      esc(b[2]) +
      '" aria-label="number" placeholder="' +
      (i === 0 ? "2" : "") +
      '"></span>';
  }
  return h + '<button type="button" class="btn ghost small" data-act="fadd" data-k="' + esc(p.k) + '">+ symbol</button></span>';
}
/* Boxes → the answer text: each symbol, then its number; the charge goes on top in the preview. */
function fboxText(B) {
  return B.map((b) => (b[0] || "").trim() + (b[2] || "").replace(/\D/g, "") + ((b[1] || "").trim() ? "^" + (b[1] || "").trim().replace(/^(\d*)([+-])?$/, (m, n, c) => n + (c || "+")) : "")).join("");
}
document.addEventListener("input", (e) => {
  const t = e.target;
  if (!UNIT || !t.matches || !t.matches(".fboxes input")) return;
  const wrap = t.closest(".fboxes"),
    k = wrap.dataset.fk,
    c = cur3();
  c.s.boxes = c.s.boxes || {};
  const B = [];
  wrap.querySelectorAll(".fel").forEach((el) => B.push([...el.querySelectorAll("input")].map((x) => x.value)));
  c.s.boxes[k] = B;
  const inp = document.querySelector('input[data-ans="' + k + '"]');
  if (inp) {
    inp.value = fboxText(B).replace(/\^[\d]*[+-]/g, "");
    PTinput(inp);
    const pv = document.querySelector('[data-prev="' + k + '"]');
    if (pv) pv.textContent = fmtFormula(fboxText(B));
  }
});
let F_LAST = null;
document.addEventListener("focusin", (e) => {
  if (e.target && e.target.dataset && e.target.dataset.fml) F_LAST = e.target.dataset.ans;
});
ACT.fins = (t) => {
  const inp = document.querySelector('input[data-ans="' + (F_LAST || "") + '"]') || document.querySelector("input[data-fml]");
  if (!inp || inp.disabled) return;
  const a = inp.selectionStart == null ? inp.value.length : inp.selectionStart,
    b = inp.selectionEnd == null ? a : inp.selectionEnd;
  inp.value = inp.value.slice(0, a) + t.dataset.v + inp.value.slice(b);
  inp.focus();
  try {
    inp.setSelectionRange(a + t.dataset.v.length, a + t.dataset.v.length);
  } catch (e) {}
  PTinput(inp);
};
ACT.fbox = (t) => {
  SAVE.settings.fbox = t.dataset.v === "1";
  save();
  render();
};
ACT.fadd = (t) => {
  const c = cur3(),
    k = t.dataset.k;
  c.s.boxes = c.s.boxes || {};
  const B = c.s.boxes[k] || [];
  while (B.length < FBOX_N) B.push(["", "", ""]);
  B.push(["", "", ""]);
  c.s.boxes[k] = B;
  render();
};
const itemsOf = (q) => (q.type === "diagram" ? q.pins.map((p, i) => Object.assign({ t: "Pin " + (i + 1) }, p)) : q.items);

function initPT() {
  D.practice.sections.forEach((s) => {
    /* "bank" sections hold the mock midterm's questions only (js/00-core.js midData), not Practice Test sets. */
    if (s.mode === "bank") return;
    const sec = { name: s.name, mode: s.mode || "practice", exam: s.exam || s.name, tips: s.tips || [], examTips: s.examTips || [], guide: s.guide || null, grader: s.grader || null, sources: Object.assign({}, s.sources || {}), qs: s.questions.slice(), byId: {}, cur: 0, st: {}, oo: {} };
    /* Practice sets for AAQ / EBQ also hold articles and prompts this browser generated with Gemini. */
    if (sec.grader && sec.mode === "practice" && typeof gemGenerated === "function") gemGenerated(sec.grader).forEach((g) => (sec.sources[g.src.id] = g.src, sec.qs.unshift(g.q)));
    sec.qs.forEach((q) => {
      if (q.type === "tf") {
        q.options = ["True", "False"];
        q.ai = q.ans ? 0 : 1;
      } else if (q.type === "mcq") q.ai = q.ans;
      sec.byId[q.id] = q;
      sec.st[q.id] = newSt();
      if (q.type === "mcq") sec.oo[q.id] = q.options.map((o, i) => i);
    });
    sec.orig = sec.qs.map((q) => q.id);
    sec.order = sec.orig.slice();
    PT.secs.push(sec);
  });
  PTload(readJSON(PTK));
}

/* Points earned on one question, 0 to 1, or null if not answered yet. Multi-part items earn partial credit. */
function frac(q, s) {
  /* AAQ / EBQ: points from the checker (or Gemini), with any part the student overrode counted as full or zero. */
  if (q.type === "wfr") {
    if (!s.revealed) return null;
    const g = s.ai || s.auto,
      max = q.parts.reduce((n, p) => n + (p.max || 1), 0);
    const got = q.parts.reduce((n, p) => n + (s.pm[p.k] === true ? p.max || 1 : s.pm[p.k] === false ? 0 : (g && g.parts[p.k] && g.parts[p.k].pts) || 0), 0);
    return max ? got / max : 0;
  }
  if (isWritten(q)) {
    const ks = q.parts.map((p) => p.k),
      pm = s.pm || {};
    if (ks.every((k) => pm[k] !== undefined)) return ks.filter((k) => pm[k]).length / ks.length;
    return null;
  }
  if (q.type === "label" || q.type === "diagram") {
    const it = itemsOf(q);
    return s.checked ? it.filter((x, i) => s.items[i] === x.ans).length / it.length : null;
  }
  return s.checked ? (s.correct ? 1 : 0) : null;
}
function status(q, s) {
  const f = frac(q, s);
  if (f !== null) return f === 1 ? "ok" : f === 0 ? "bad" : "partial";
  return s.visited ? "vis" : "new";
}
const ptMode = () => (UI.tab === "exam" ? "exam" : "practice");
function curView() {
  const sec = PT.secs[PT.sec],
    R = PT.retest && PT.retest.sec === PT.sec ? PT.retest : null;
  return { sec: sec, R: R, ids: R ? R.ids : sec.order, st: R ? R.st : sec.st, h: R || sec };
}
function cur3() {
  const v = curView(),
    id = v.ids[v.h.cur];
  return { v: v, id: id, q: v.sec.byId[id], s: v.st[id] };
}
function secScore(sec, ids, st) {
  let pts = 0,
    n = 0;
  /* AAQ / EBQ questions count their real points (7 each); everything else counts 1 per question. */
  ids.forEach((id) => {
    const q = sec.byId[id],
      f = frac(q, st[id]),
      w = q.type === "wfr" ? q.parts.reduce((m, p) => m + (p.max || 1), 0) : 1;
    if (f !== null) {
      n += w;
      pts += f * w;
    }
  });
  return fmt1(pts) + " of " + plural(n, "point") + " so far";
}
const fmtT = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
const ul = (a) => "<ol>" + a.map((t) => "<li>" + esc(t) + "</li>").join("") + "</ol>";

function srcImg(key) {
  if (!key || !D.images) return "";
  return D.images[key] || D.images[String(key).replace(/^map_/, "")] || "";
}
function srcHTML(s) {
  if (!s) return "";
  let h = '<figure class="src"><figcaption><b>' + esc(s.title) + "</b>" + (s.attr ? '<span class="sattr">' + esc(s.attr) + "</span>" : "") + (s.label ? '<span class="slab">' + esc(s.label) + "</span>" : "") + "</figcaption>";
  const img = srcImg(s.img);
  if (img) h += '<img class="srcimg" alt="' + esc(s.alt || s.title) + '" src="' + img + '">';
  /* A source can have text, a table, or both (text first, as in a business case with a data table). */
  if (s.paras) h += s.paras.map((p, i) => '<p class="stext"><span class="pn">Paragraph ' + (i + 1) + "</span> " + esc(p) + "</p>").join("");
  else if (s.text) h += '<p class="stext">' + esc(s.text) + "</p>";
  /* Headed blocks (an article's sections, or an EBQ's sources); the table can follow a named block. */
  if (s.blocks)
    s.blocks.forEach((b) => {
      h += '<h4 class="sblock">' + esc(b.h) + '</h4><p class="stext">' + esc(b.p) + "</p>";
      if (s.table && s.tableAfter === b.h) h += tableHTML({ rows: s.table });
    });
  if (s.table && !(s.blocks && s.blocks.some((b) => b.h === s.tableAfter))) h += tableHTML({ rows: s.table });
  return h + "</figure>";
}
/* Guide text from the content (bold and line breaks allowed; everything else escaped). */
const richText = (t) => esc(t).replace(/&lt;(\/?b|br)&gt;/g, "<$1>");
function guideHTML2(blocks) {
  return blocks
    .map((b) =>
      b.h
        ? "<h4>" + richText(b.h) + "</h4>"
        : b.p
          ? "<p>" + richText(b.p) + "</p>"
          : b.rows
            ? '<dl class="grows">' + b.rows.map((r) => "<div><dt>" + richText(r[0]) + "</dt><dd>" + richText(r[1]) + "</dd></div>").join("") + "</dl>"
            : b.table
              ? '<div class="tscroll"><table class="gt"><thead><tr>' + b.table[0].map((c) => "<th>" + richText(c) + "</th>").join("") + "</tr></thead><tbody>" + b.table.slice(1).map((r) => "<tr>" + r.map((c) => "<td>" + richText(c) + "</td>").join("") + "</tr>").join("") + "</tbody></table></div>"
              : "",
    )
    .join("");
}
function introHTML(sec) {
  if (sec.guide) {
    const open = !!PT.intro[sec.name];
    let g = '<div class="intro"><button class="lnk disclose" data-act="ptintro" aria-expanded="' + open + '">' + ICON.chev + (sec.grader === "ebq" ? "How the EBQ works" : "How the AAQ works") + "</button>";
    if (open) g += (sec.examTips.length ? ul(sec.examTips) : "") + guideHTML2(sec.guide);
    return g + "</div>";
  }
  if (!sec.tips.length && !sec.examTips.length) return "";
  const open = !!PT.intro[sec.name];
  let h =
    '<div class="intro"><button class="lnk disclose" data-act="ptintro" aria-expanded="' +
    open +
    '">' +
    ICON.chev +
    (sec.examTips.length ? "How to take this test" : "How to attack these questions") +
    "</button>";
  if (open) {
    if (sec.examTips.length) h += ul(sec.examTips) + (sec.tips.length ? "<h4>Question tips</h4>" : "");
    h += ul(sec.tips);
  }
  return h + "</div>";
}

/* ---------- one question ---------- */
function choiceQHTML(q, s, sec, id, nav, topic) {
  const order = q.type === "mcq" ? sec.oo[id] : [0, 1];
  let h = '<div class="stem">' + esc(q.stem) + '</div><div class="opts' + (q.type === "tf" ? " tf" : "") + '">';
  order.forEach((oi, pos) => {
    let c = "opt";
    const ex = s.elim.indexOf(oi) >= 0;
    if (s.checked) {
      if (oi === q.ai) c += " right";
      else if (oi === s.sel) c += " wrong";
    } else if (oi === s.sel && !ex) c += " sel";
    h += q.type === "mcq" ? optRow(c, "ptopt", oi, LET[pos], esc(q.options[oi]), "ptelim", ex, s.checked) : '<div class="optrow"><button class="' + c + '" data-act="ptopt" data-k="' + oi + '"' + (s.checked ? " disabled" : "") + '><span class="ot">' + q.options[oi] + "</span></button></div>";
  });
  h += '</div><div class="qnav">';
  if (!s.checked && SAVE.settings.confirm) h += '<button class="btn" data-act="ptcheck"' + (s.sel === null ? " disabled" : "") + ">Check Answer</button>";
  h += nav + "</div>";
  if (s.checked) {
    h += '<div class="fb ' + (s.correct ? "ok" : "bad") + '"><b>' + (s.correct ? "Correct." : "Incorrect.") + "</b>" + (q.type === "tf" ? " The statement is " + (q.ans ? "true." : "false.") : "") + topic + "</div>";
    if (q.type === "mcq") {
      const od = sec.oo[id].map((oi) => ({ t: q.options[oi], ok: oi === q.ai, why: oi === q.ai ? "" : (q.why && q.why[oi]) || "" }));
      h += whyHTML(od, sec.oo[id].indexOf(s.sel), esc(q.exp));
    } else h += '<div class="why good"><p>' + esc(q.exp) + "</p></div>";
  }
  return h;
}
function labelRowsHTML(q, s) {
  return (
    '<ol class="litems">' +
    itemsOf(q)
      .map((it, i) => {
        const sel = s.items[i],
          right = s.checked && sel === it.ans;
        return (
          '<li class="litem' +
          (q.type === "diagram" ? " pinrow" : "") +
          (s.checked ? (right ? " right" : " wrong") : "") +
          '"><span class="lt"><span class="ln">' +
          (i + 1) +
          "</span>" +
          esc(q.type === "diagram" ? "" : it.t) +
          '</span><span class="lbtns" role="group" aria-label="Label for item ' +
          (i + 1) +
          '">' +
          q.labels
            .map((lb, k) => {
              let c = "lb";
              if (s.checked) {
                if (k === it.ans) c += " right";
                else if (k === sel) c += " wrong";
              } else if (k === sel) c += " sel";
              return '<button class="' + c + '" data-act="ptitem" data-i="' + i + '" data-v="' + k + '"' + (s.checked ? " disabled" : "") + ' aria-pressed="' + (k === sel) + '">' + esc(lb) + "</button>";
            })
            .join("") +
          "</span>" +
          (s.checked ? '<span class="lfb">' + (right ? "<b>Correct.</b> " : "<b>Answer: " + esc(q.labels[it.ans]) + ".</b> ") + esc(it.exp || "") + "</span>" : "") +
          "</li>"
        );
      })
      .join("") +
    "</ol>"
  );
}
function diagramHTML(q, s) {
  return (
    '<figure class="diagram"><div class="dimg"><img src="' +
    srcImg(q.img) +
    '" alt="' +
    esc(q.alt || "Diagram for this question") +
    '">' +
    q.pins
      .map((p, i) => {
        const st = s.checked ? (s.items[i] === p.ans ? " right" : " wrong") : s.items[i] !== undefined ? " set" : "";
        return '<span class="pin' + st + '" style="left:' + p.x + "%;top:" + p.y + '%">' + (i + 1) + "</span>";
      })
      .join("") +
    "</div>" +
    (q.credit ? '<figcaption class="credit">' + esc(q.credit) + "</figcaption>" : "") +
    "</figure>"
  );
}
/* AAQ / EBQ question: an answer box per part; Check grades each part with the key-word checker (or Gemini),
   showing points, what the rubric found and missed, tips, the common mistake, and the model answer. */
function wfrHTML(q, s, nav, topic, sec) {
  const g = s.ai || s.auto,
    max = q.parts.reduce((n, p) => n + (p.max || 1), 0),
    gemOn = typeof gemKey === "function" && !!gemKey();
  let h = "";
  if (s.revealed && g) {
    const f = frac(q, s),
      tot = Math.round(f * max * 10) / 10;
    h +=
      '<div class="wscore"><span class="wsl">Your score, ' +
      (s.ai ? "graded by Gemini" : "checklist grader") +
      '</span><span class="wsn">' +
      fmt1(tot) +
      " of " +
      max +
      '</span><p class="muted">' +
      (tot === max ? "Full marks. Try another one or a timed run." : tot >= max - 2 ? "Solid. Fix the parts marked below and recheck." : "Read the feedback under each part, compare with the model answer, then edit and recheck.") +
      "</p>" +
      (s.ai && s.ai.overall ? "<p>" + esc(s.ai.overall) + "</p>" : "") +
      "</div>";
  }
  if (s.aiLoading) h += '<p class="wnote">Grading with Gemini. This usually takes 5 to 20 seconds.</p>';
  if (s.aiErr) h += '<p class="wnote bad">Gemini couldn\'t grade this: ' + esc(s.aiErr) + (q.r || q.grader === "ebq" ? " Showing the checklist grader instead." : "") + "</p>";
  if (s.revealed && !g) h += '<p class="wnote">This article was generated with Gemini, so it has no checklist. Use Grade with Gemini, or compare with the model answers.</p>';
  q.parts.forEach((p) => {
    const meta = frqPart(q.grader, p.k),
      r = g && s.revealed ? g.parts[p.k] : null,
      over = s.pm[p.k];
    const pts = r ? (over === true ? p.max : over === false ? 0 : r.pts) : null;
    h +=
      '<div class="wpart"><div class="wph"><span><b>Part ' +
      esc(meta.label || p.k) +
      "</b>" +
      (meta.name ? ", " + esc(meta.name) : "") +
      (meta.verb ? ' <span class="muted">(' + esc(meta.verb) + ")</span>" : "") +
      '</span><span class="wpts' +
      (pts === null ? "" : pts === p.max ? " ok" : " no") +
      '">' +
      (pts === null ? plural(p.max, "point") : fmt1(pts) + " of " + p.max) +
      "</span></div>" +
      '<p class="wpq">' +
      esc(p.prompt) +
      '</p><textarea rows="' +
      (meta.rows || (p.max > 1 || "EF".indexOf(p.k) >= 0 ? 5 : 3)) +
      '" data-ans="' +
      esc(p.k) +
      '" aria-label="Answer for part ' +
      esc(meta.label || p.k) +
      '" placeholder="' +
      esc(meta.verb === "Identify" ? "One clear sentence" : q.grader === "ebq" ? (p.k === "A" ? "Your claim" : /ii$/.test(p.k) ? "This supports my claim because… This can be explained by…" : "Evidence… (Source #)") : "Write your answer") +
      '">' +
      esc(s.ans[p.k] || "") +
      "</textarea>";
    if (s.revealed) {
      if (r)
        h +=
          '<ul class="wchecks">' +
          r.checks.map((c) => '<li class="' + (c.ok ? "ok" : "no") + '"><span aria-hidden="true">' + (c.ok ? ICON.ok : ICON.x) + "</span> " + esc(c.text) + "</li>").join("") +
          "</ul>" +
          r.tips.map((t) => '<p class="wtip"><b>Tip:</b> ' + esc(t) + "</p>").join("");
      if (r && r.pts < r.max && meta.mistake) h += '<p class="wtip"><b>Common mistake:</b> ' + esc(meta.mistake) + "</p>";
      if (meta.tip) h += '<p class="wtip"><b>Pro tip:</b> ' + esc(meta.tip) + "</p>";
      h += "<details" + (!r || r.pts < r.max ? " open" : "") + '><summary>Model answer</summary><p>' + esc(p.model) + "</p></details>";
      h +=
        '<div class="selfmark" role="group" aria-label="Override part ' +
        esc(meta.label || p.k) +
        '"><span>Override</span><button class="mk' +
        (over === true ? " on right" : "") +
        '" data-act="ptpart" data-p="' +
        esc(p.k) +
        '" data-v="1" aria-pressed="' +
        (over === true) +
        '">I got it</button><button class="mk' +
        (over === false ? " on wrong" : "") +
        '" data-act="ptpart" data-p="' +
        esc(p.k) +
        '" data-v="0" aria-pressed="' +
        (over === false) +
        '">I missed it</button></div>';
    }
    h += "</div>";
  });
  if (s.revealed && q.grader === "ebq") {
    const ideas = ebqIdeas(q, sec.sources[q.src]);
    if (ideas.length) h += '<p class="wtip"><b>Concepts that fit this prompt:</b> ' + esc(ideas.join(", ")) + ". Other concepts from class can work too.</p>";
  }
  h +=
    '<div class="qnav"><button class="btn" data-act="ptcheck">' +
    (s.revealed ? "Recheck my answers" : "Check my answers") +
    "</button>" +
    (gemOn ? '<button class="btn sec" data-act="gemgrade"' + (s.aiLoading ? " disabled" : "") + ">Grade with Gemini</button>" : typeof gemOffBtn === "function" ? gemOffBtn() : "") +
    '<button class="btn ghost" data-act="ptclear">Clear answers</button>' +
    nav +
    "</div>" +
    '<p class="hint">' +
    (gemOn
      ? "Gemini grades against the " + (q.grader === "ebq" ? "EBQ" : "AAQ") + " rubric. AI can make mistakes, so compare with the model answer too."
      : "The checklist grader looks for the pieces the rubric requires; it can't judge your reasoning like a real reader. For AI grading, add a free Gemini key in Settings.") +
    "</p>";
  return h;
}
function writtenHTML(q, s, nav, topic, sec) {
  if (q.type === "wfr") return wfrHTML(q, s, nav, topic, sec);
  let h = q.title ? '<h3 class="qhead">' + esc(q.title) + "</h3>" : "";
  if (q.stem) h += '<div class="stem">' + esc(q.stem) + "</div>";
  if (q.lead) h += '<p class="stem">' + esc(q.lead) + "</p>";
  if (q.data && q.data.length) h += '<figure class="src"><figcaption><b>Data</b></figcaption>' + q.data.map((d) => "<p>" + esc(d) + "</p>").join("") + "</figure>";
  if (isTyped(q)) {
    const fml = q.parts.some(isFmlPart),
      boxes = fml && SAVE.settings.fbox && !s.revealed;
    h +=
      '<div class="fhead"><p class="hint">Type each answer.' +
      (fml ? " Formulas: type H2SO4 or Fe3+ and it shows as H₂SO₄ and Fe³⁺; the buttons add the other symbols." : "") +
      "</p>" +
      (fml && !s.revealed ? '<div class="seg fseg" role="group" aria-label="How to enter formulas"><button data-act="fbox" data-v="0" aria-pressed="' + !boxes + '">Type it</button><button data-act="fbox" data-v="1" aria-pressed="' + !!boxes + '">Boxes</button></div>' : "") +
      '</div><ol class="fparts typed" type="a">';
    h += q.parts
      .map((p) => {
        const v = s.ans[p.k] || "",
          mk = s.revealed ? (s.pm[p.k] ? " right" : " wrong") : "",
          isF = isFmlPart(p);
        return (
          '<li class="tpart' +
          mk +
          '"><label><span class="tq">' +
          esc(p.prompt) +
          '</span><input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" data-ans="' +
          esc(p.k) +
          '"' +
          (isF ? ' data-fml="1"' : "") +
          ' value="' +
          esc(v) +
          '"' +
          (s.revealed ? " disabled" : "") +
          (isF && boxes ? ' class="fhide" tabindex="-1"' : "") +
          ' aria-label="Answer for ' +
          esc(p.prompt) +
          '"></label>' +
          (isF && boxes ? fboxesHTML(s, p) : "") +
          (isF ? '<span class="fprev" data-prev="' + esc(p.k) + '" aria-live="polite">' + esc(fmtFormula(v)) + "</span>" : "") +
          "</li>"
        );
      })
      .join("");
    h += "</ol>";
    if (fml && !s.revealed && !boxes)
      h +=
        '<div class="ftb" role="group" aria-label="Formula symbols">' +
        [
          ["₂", "x₂", "Subscript 2"],
          ["₃", "x₃", "Subscript 3"],
          ["⁺", "⁺", "Plus charge"],
          ["⁻", "⁻", "Minus charge"],
          ["²⁺", "²⁺", "2+ charge"],
          ["(", "(", "Open parenthesis"],
          [")", ")", "Close parenthesis"],
          ["(aq)", "(aq)", "Aqueous"],
          ["(s)", "(s)", "Solid"],
          ["→", "→", "Arrow"],
          ["·", "·", "Hydrate dot"],
        ]
          .map((b) => '<button type="button" data-act="fins" data-v="' + esc(b[0]) + '" aria-label="' + b[2] + '">' + esc(b[1]) + "</button>")
          .join("") +
        "</div>";
  } else if (q.type === "frq") {
    h += '<ol class="fparts" type="a">' + q.parts.map((p) => "<li>" + esc(p.prompt) + "</li>").join("") + "</ol>";
    h += '<label class="part"><span class="pl">Work area <small>Show your steps and reasoning.</small></span><textarea rows="7" data-ans="work">' + esc(s.work) + "</textarea></label>";
    h += '<label class="part"><span class="pl">Answer box <small>Final answers, labeled a, b, c.</small></span><textarea rows="4" data-ans="abox">' + esc(s.abox) + "</textarea></label>";
  } else
    q.parts.forEach((p) => {
      h +=
        '<label class="part"><span class="pl">(' +
        esc(p.k) +
        ") " +
        esc(p.prompt) +
        '</span><textarea rows="' +
        (q.laq ? 5 : 4) +
        '" data-ans="' +
        esc(p.k) +
        '" placeholder="' +
        esc(p.ph || "Complete sentences: topic sentence, evidence, analysis.") +
        '">' +
        esc(s.ans[p.k] || "") +
        "</textarea></label>";
    });
  h += '<div class="qnav"><button class="btn" data-act="ptcheck"' + (s.revealed ? " disabled" : "") + ">Check Answer</button>" + nav + "</div>";
  if (!isTyped(q) && typeof gemAskHTML === "function") h += gemAskHTML();
  if (!s.revealed) return h;
  h += '<div class="model"><h4>' + (q.laq ? "Model essay, part by part" : q.type === "saq" ? "Model answers" : "Worked solution") + "</h4>";
  q.parts.forEach((p) => {
    h += '<div class="mpart"><p class="mk-q"><b>(' + esc(p.k) + ")</b> " + esc(p.prompt) + (p.skill ? ' <span class="skill">' + esc(p.skill) + "</span>" : "") + "</p>";
    if (p.tea)
      h +=
        '<dl class="tea"><div><dt>Topic sentence</dt><dd>' +
        esc(p.tea[0]) +
        "</dd></div><div><dt>Evidence</dt><dd>" +
        esc(p.tea[1]) +
        "</dd></div><div><dt>Analysis</dt><dd>" +
        esc(p.tea[2]) +
        "</dd></div></dl>";
    else if (isTyped(q)) h += '<p class="' + (s.pm[p.k] ? "tyes" : "tno") + '"><b>' + (s.pm[p.k] ? "Correct." : "Your answer: " + esc(s.ans[p.k] || "(blank)") + ".") + "</b> " + esc(p.model) + "</p>";
    else h += "<p>" + esc(p.model) + "</p>";
    if (p.earns) h += '<p class="earns"><b>Earns the point if:</b> ' + esc(p.earns) + "</p>";
    h += kwHTML(s, p);
    if (s.aiw && s.aiw.parts && s.aiw.parts[p.k]) h += '<p class="aiw"><b>Gemini (' + (s.aiw.parts[p.k].points ? "1 point" : "0 points") + "):</b> " + esc(s.aiw.parts[p.k].why || "") + "</p>";
    if (p.weak) h += '<p class="weak"><b>Weak answer:</b> ' + esc(p.weak) + "</p>";
    h +=
      '<div class="selfmark" role="group" aria-label="Self-mark part ' +
      esc(p.k) +
      '"><span>Part (' +
      esc(p.k) +
      ')</span><button class="mk' +
      (s.pm[p.k] === true ? " on right" : "") +
      '" data-act="ptpart" data-p="' +
      esc(p.k) +
      '" data-v="1" aria-pressed="' +
      (s.pm[p.k] === true) +
      '">I got it</button><button class="mk' +
      (s.pm[p.k] === false ? " on wrong" : "") +
      '" data-act="ptpart" data-p="' +
      esc(p.k) +
      '" data-v="0" aria-pressed="' +
      (s.pm[p.k] === false) +
      '">I missed it</button></div></div>';
  });
  const f = frac(q, s);
  if (!isTyped(q) && typeof gemKey === "function" && !gemKey()) h += '<div class="qnav">' + gemOffBtn() + "</div>";
  else if (!isTyped(q) && typeof gemKey === "function")
    h +=
      '<div class="qnav"><button class="btn sec" data-act="gemw"' +
      (s.aiwLoading ? " disabled" : "") +
      ">" +
      (s.aiwLoading ? "Grading with Gemini…" : s.aiw ? "Grade again with Gemini" : "Grade with Gemini") +
      "</button>" +
      (s.aiw && s.aiw.overall ? '<span class="muted">' + esc(s.aiw.overall) + "</span>" : "") +
      "</div>" +
      (s.aiwErr ? '<p class="wnote bad">Gemini couldn\'t grade this: ' + esc(s.aiwErr) + " Mark it yourself with the buttons above.</p>" : "");
  h += '<div class="qnav"><button class="mk" data-act="ptmark" data-v="1">All parts right</button><button class="mk" data-act="ptmark" data-v="0">All parts wrong</button></div>';
  if (f !== null) h += '<div class="fb' + (f === 1 ? " ok" : f === 0 ? " bad" : "") + '"><b>' + fmt1(f * q.parts.length) + " of " + q.parts.length + " parts</b> counted." + topic + "</div>";
  return h + "</div>";
}

function ptSectionHTML() {
  const M = ptMode();
  if (!PT.secs[PT.sec] || PT.secs[PT.sec].mode !== M) PT.sec = Math.max(0, PT.secs.findIndex((x) => x.mode === M));
  const v = curView(),
    sec = v.sec,
    ids = v.ids,
    st = v.st,
    hd = v.h;
  if (hd.cur >= ids.length) hd.cur = Math.max(0, ids.length - 1);
  const id = ids[hd.cur],
    q = sec.byId[id],
    s = st[id];
  s.visited = true;
  let h = '<section class="panel pt"><div class="rtop"><h2>' + esc(sec.name) + '</h2><span class="score">' + secScore(sec, ids, st) + "</span></div>";
  if (v.R)
    h +=
      '<div class="banner">Retest round: ' +
      ids.filter((i) => status(sec.byId[i], st[i]) === "ok").length +
      " of " +
      ids.length +
      ' now correct. Right answers here update the main section. <button class="lnk" data-act="ptendretest">Back to the full section</button></div>';
  h += introHTML(sec) + (typeof gemGenHTML === "function" ? gemGenHTML(sec) : "");
  h +=
    '<div class="pals" role="group" aria-label="Questions">' +
    ids
      .map(
        (x, n) =>
          '<button class="pal ' +
          status(sec.byId[x], st[x]) +
          (st[x].flag ? " flag" : "") +
          '" data-act="ptjump" data-n="' +
          n +
          '"' +
          (n === hd.cur ? ' aria-current="step"' : "") +
          ' aria-label="Question ' +
          (n + 1) +
          (st[x].flag ? ", flagged" : "") +
          '">' +
          (n + 1) +
          "</button>",
      )
      .join("") +
    "</div>";
  h += '<p class="qtitle">Question ' + (hd.cur + 1) + " of " + ids.length + ", " + (q.laq ? q.label || "Long essay" : TYPE_NAME[q.type]) + "</p>";
  h += srcHTML(q.src ? sec.sources[q.src] : null);
  const nav =
    '<button class="btn sec" data-act="ptprev"' +
    (hd.cur === 0 ? " disabled" : "") +
    ">Previous</button>" +
    '<button class="btn sec" data-act="ptnext"' +
    (hd.cur >= ids.length - 1 ? " disabled" : "") +
    ">Next</button>" +
    '<button class="btn ghost" data-act="ptflag" aria-pressed="' +
    !!s.flag +
    '">' +
    ICON.flag +
    (s.flag ? "Flagged" : "Flag for review") +
    "</button>";
  const tp = q.topic || q.skill;
  const topic = tp ? ' <span class="skill">' + esc(tp) + "</span>" : "";
  if (q.type === "mcq" || q.type === "tf") h += choiceQHTML(q, s, sec, id, nav, topic);
  else if (q.type === "label" || q.type === "diagram") {
    h += '<div class="stem">' + esc(q.stem) + "</div>";
    if (q.type === "diagram") h += diagramHTML(q, s);
    h += labelRowsHTML(q, s);
    const all = itemsOf(q).every((it, i) => s.items[i] !== undefined);
    h += '<div class="qnav"><button class="btn" data-act="ptcheck"' + (!all || s.checked ? " disabled" : "") + ">Check Answer</button>" + nav + "</div>";
    if (s.checked) {
      const it = itemsOf(q),
        n = it.filter((x, i) => s.items[i] === x.ans).length;
      h += '<div class="fb' + (s.correct ? " ok" : n ? "" : " bad") + '"><b>' + n + " of " + it.length + " correct.</b> You earn " + fmt1(n / it.length) + " of 1 point." + topic + "</div>";
    }
  } else h += writtenHTML(q, s, nav, topic, sec);
  return h + "</section>";
}

/* The tools that used to sit in a row above every question, now in an Options pop-up. */
function ptControls(M) {
  return '<button class="btn sec small" data-act="ptopts">Options</button>';
}
ACT.ptopts = () => {
  const M = ptMode();
  openModal({
    title: "Practice Test options",
    body: () => {
      const sec = PT.secs[PT.sec];
      return (
        "<h2>Options</h2><div class=\"mopts\">" +
        '<button data-act="pttimer" aria-pressed="' +
        PT.timerOn +
        '"><b>' +
        (PT.timerOn ? "Timer on: " + fmtT(PT.elapsed) : "Timer off") +
        "</b><span>Counts up while you work.</span></button>" +
        '<button data-act="' +
        (sec.shuffled ? "ptunshuffle" : "ptshuffle") +
        '"><b>' +
        (sec.shuffled ? "Put questions back in order" : "Shuffle the questions") +
        "</b><span>This section only.</span></button>" +
        (sec.qs.some((q) => q.type === "wfr") ? '<button data-act="ptrandom"><b>' + (sec.grader === "ebq" ? "Random prompt I haven't done" : "Random article I haven't done") + "</b><span></span></button>" : "") +
        '<button data-act="ptretest"><b>Retest missed questions</b><span>Only the ones you got wrong here.</span></button>' +
        '<button data-act="ptprint"><b>Print view</b><span>Opens a page you can print.</span></button>' +
        '<button data-act="ptresetsec"><b>Clear this section</b><span>Asks first.</span></button>' +
        '<button data-act="ptresetall"><b>' +
        (M === "exam" ? "Clear the whole mock exam" : "Clear every practice section") +
        "</b><span>Asks first.</span></button></div>" +
        '<div class="mfoot"><span></span><button class="btn" data-act="mclose">Done</button></div>'
      );
    },
  });
};
function examGroups() {
  const g = [];
  PT.secs.forEach((x) => {
    if (x.mode === "exam" && g.indexOf(x.exam) < 0) g.push(x.exam);
  });
  return g;
}
/* How far a section is: answered count, score, and whether it's done. */
function secProgress(sec) {
  const ids = sec.order,
    done = ids.filter((id) => frac(sec.byId[id], sec.st[id]) !== null).length;
  return { done: done, n: ids.length, full: done === ids.length && ids.length > 0 };
}
/* With more than 3 sections, the Practice Test opens on a list: each section's progress, and "Next up". */
function ptListHTML(M, groups) {
  const list = PT.secs.map((x, i) => [x, i]).filter((x) => x[0].mode === M);
  const next = list.find((x) => !secProgress(x[0]).full);
  let h = '<div class="toolrow"><span class="muted">' + list.filter((x) => secProgress(x[0]).full).length + " of " + list.length + ' sections done</span></div><ul class="seclist">';
  list.forEach(([x, i]) => {
    const p = secProgress(x),
      isNext = next && next[1] === i;
    h +=
      '<li class="' +
      (isNext ? "next" : "") +
      '"><span class="sn">' +
      esc(x.name) +
      '</span><span class="sp">' +
      (p.full ? "Done, " + secScore(x, x.order, x.st).replace(" so far", "") : p.done ? p.done + " of " + p.n + " answered" : plural(p.n, "question")) +
      '</span><button class="btn ' +
      (isNext ? "" : "sec ") +
      'small" data-act="ptsec" data-i="' +
      i +
      '">' +
      (isNext ? (p.done ? "Continue" : "Start") : p.full ? "Review" : p.done ? "Continue" : "Open") +
      "</button></li>";
  });
  h += "</ul>";
  if (groups.length) h += '<div class="qnav">' + groups.map((g) => '<button class="btn sec" data-act="ptres" data-g="' + esc(g) + '">' + esc(g) + " results</button>").join("") + "</div>";
  return h;
}
function ptHTML() {
  const M = ptMode();
  const groups = M === "exam" ? examGroups() : [];
  const showRes = M === "exam" && PT.res != null && groups.indexOf(PT.res) >= 0;
  const mine = PT.secs.filter((x) => x.mode === M);
  if (!mine.length) return '<section class="panel"><p class="muted">No sections here yet.</p></section>';
  if (showRes) return '<div class="toolrow"><button class="btn ghost small" data-act="ptlist">' + ICON.back + "All sections</button></div>" + resHTML(PT.res);
  if (PT.list && PT.list[M] !== false && mine.length > 3) return ptListHTML(M, groups);
  if (!PT.secs[PT.sec] || PT.secs[PT.sec].mode !== M) PT.sec = PT.secs.findIndex((x) => x.mode === M);
  let h =
    '<div class="toolrow">' +
    (mine.length > 3
      ? '<button class="btn ghost small" data-act="ptlist">' + ICON.back + "All sections</button>"
      : mine.length > 1
        ? '<div class="seg secseg" role="group" aria-label="Sections">' +
          PT.secs.map((x, i) => (x.mode !== M ? "" : '<button data-act="ptsec" data-i="' + i + '" aria-pressed="' + (i === PT.sec) + '">' + esc(x.name) + "</button>")).join("") +
          "</div>"
        : "<span></span>") +
    '<span class="ptright">' +
    (PT.timerOn ? '<span class="pttimer">' + ICON.clock + '<span id="pttime">' + fmtT(PT.elapsed) + "</span></span>" : "") +
    ptControls(M) +
    "</span></div>" +
    (PT.msg ? '<p class="msg">' + esc(PT.msg) + "</p>" : "");
  PT.msg = "";
  h += ptSectionHTML();
  if (M === "exam") h += '<div class="qnav"><button class="btn" data-act="ptres" data-g="' + esc(PT.secs[PT.sec].exam) + '">Finish and see ' + esc(PT.secs[PT.sec].exam) + " results</button></div>";
  return h;
}
ACT.ptlist = () => {
  PT.list = PT.list || {};
  PT.list[ptMode()] = true;
  PT.res = null;
  render();
  window.scrollTo(0, 0);
};

/* ---------- actions ---------- */
function PTinput(t) {
  const c = cur3(),
    k = t.dataset.ans;
  if (k === "work" || k === "abox") c.s[k] = t.value;
  else c.s.ans[k] = t.value;
  if (t.dataset.fml) {
    const pv = document.querySelector('[data-prev="' + k + '"]');
    if (pv) pv.textContent = fmtFormula(t.value);
  }
  PTsave();
}
/* A right answer in a retest round also updates the main section. */
function syncMain() {
  const R = PT.retest;
  if (!R || R.sec !== PT.sec) return;
  const sec = PT.secs[R.sec],
    c = cur3(),
    m = sec.st[c.id],
    r = R.st[c.id];
  if (frac(c.q, r) === 1) {
    Object.assign(m, { checked: r.checked, correct: r.correct, sel: r.sel, revealed: r.revealed, mark: r.mark });
    m.items = Object.assign({}, r.items);
    m.pm = Object.assign({}, r.pm);
  }
}
/* Grade one question (Check Answer, or every answered question when a timed mock is submitted). Returns false if
   there is nothing to grade yet. */
function gradeQ(q, s, sec) {
  if (q.type === "wfr") {
    /* Check (or recheck after editing): the key-word checker grades every part; earlier overrides and AI grades are dropped. */
    s.auto = frqGrade(q, sec.sources[q.src], s.ans);
    s.ai = null;
    s.aiErr = "";
    s.pm = {};
    s.revealed = true;
  } else if (isWritten(q)) {
    if (isTyped(q) && !s.revealed) q.parts.forEach((p) => (s.pm[p.k] = typedOk(s.ans[p.k], p.accept)));
    else if (hasKw(q) && !s.revealed) kwGrade(q, s);
    s.revealed = true;
  } else if (q.type === "label" || q.type === "diagram") {
    const it = itemsOf(q);
    if (s.checked || !it.every((x, i) => s.items[i] !== undefined)) return false;
    s.checked = true;
    s.correct = it.every((x, i) => s.items[i] === x.ans);
  } else {
    if (s.sel === null || s.checked) return false;
    s.checked = true;
    s.correct = s.sel === q.ai;
  }
  return true;
}
function checkCur() {
  /* A timed mock midterm is running: answers are kept, and graded when it's submitted (js/78-midterm.js). */
  if (typeof midHold === "function" && midHold()) return render();
  const c = cur3();
  if (gradeQ(c.q, c.s, c.v.sec) === false) return;
  syncMain();
  render();
}
ACT.ptsec = (t) => {
  PT.res = null;
  PT.sec = Number(t.dataset.i);
  PT.list = PT.list || {};
  PT.list[ptMode()] = false;
  render();
  window.scrollTo(0, 0);
};
ACT.ptres = (t) => {
  PT.res = t.dataset.g;
  render();
  window.scrollTo(0, 0);
};
ACT.ptintro = () => {
  const n = PT.secs[PT.sec].name;
  PT.intro[n] = !PT.intro[n];
  render();
};
ACT.ptjump = (t) => {
  curView().h.cur = Number(t.dataset.n);
  render();
};
ACT.ptprev = () => {
  const v = curView();
  if (v.h.cur > 0) v.h.cur--;
  render();
};
ACT.ptnext = () => {
  const v = curView();
  if (v.h.cur < v.ids.length - 1) v.h.cur++;
  render();
};
ACT.ptopt = (t) => {
  const c = cur3(),
    o = Number(t.dataset.k);
  if (c.s.checked || c.s.elim.indexOf(o) >= 0) return;
  c.s.sel = o;
  if (!SAVE.settings.confirm) return checkCur();
  render();
};
ACT.ptcheck = checkCur;
ACT.ptelim = (t) => {
  const c = cur3();
  if (c.s.checked) return;
  const o = Number(t.dataset.k);
  toggleElim(c.s.elim, o);
  if (c.s.sel === o) c.s.sel = null;
  render();
};
ACT.ptitem = (t) => {
  const c = cur3();
  if (c.s.checked) return;
  c.s.items[Number(t.dataset.i)] = Number(t.dataset.v);
  render();
};
ACT.ptmark = (t) => {
  const c = cur3(),
    v = t.dataset.v === "1";
  c.s.mark = v;
  c.q.parts.forEach((p) => (c.s.pm[p.k] = v));
  syncMain();
  render();
};
ACT.ptpart = (t) => {
  const c = cur3();
  c.s.pm[t.dataset.p] = t.dataset.v === "1";
  c.s.mark = null;
  syncMain();
  render();
};
/* Jump to a question in this section that hasn't been checked yet. */
ACT.ptrandom = () => {
  if (MODAL.o) closeModal(true);
  const v = curView(),
    open = v.ids.map((id, n) => (frac(v.sec.byId[id], v.st[id]) === null ? n : -1)).filter((n) => n >= 0);
  if (!open.length) {
    PT.msg = "You've checked every one in this set.";
    return render();
  }
  v.h.cur = open[Math.floor(Math.random() * open.length)];
  render();
  window.scrollTo(0, 0);
};
ACT.ptclear = () => {
  const c = cur3(),
    n = Object.values(c.s.ans || {}).filter((v) => String(v).trim()).length;
  if (n && !ask("Clear all " + plural(n, "answer") + " you wrote for this question? This can't be undone.")) return;
  c.s.ans = {};
  c.s.auto = c.s.ai = null;
  c.s.pm = {};
  c.s.revealed = false;
  c.s.aiErr = "";
  syncMain();
  render();
};
ACT.ptflag = () => {
  const c = cur3();
  c.s.flag = !c.s.flag;
  render();
};
ACT.ptshuffle = () => {
  if (MODAL.o) closeModal(true);
  const sec = PT.secs[PT.sec];
  sec.order = shuf(sec.orig);
  sec.cur = 0;
  sec.qs.forEach((q) => q.type === "mcq" && (sec.oo[q.id] = shuf(q.options.map((o, i) => i))));
  sec.shuffled = true;
  PT.retest = null;
  render();
};
ACT.ptunshuffle = () => {
  if (MODAL.o) closeModal(true);
  const sec = PT.secs[PT.sec];
  sec.order = sec.orig.slice();
  sec.cur = 0;
  sec.qs.forEach((q) => q.type === "mcq" && (sec.oo[q.id] = q.options.map((o, i) => i)));
  sec.shuffled = false;
  PT.retest = null;
  render();
};
function freshSec(sec) {
  sec.qs.forEach((q) => (sec.st[q.id] = newSt()));
  sec.cur = 0;
}
ACT.ptresetsec = () => {
  if (MODAL.o) closeModal(true);
  sure("Clear this section?", "Clear every answer in " + PT.secs[PT.sec].name + "? This can't be undone.", "Clear section", () => {
    freshSec(PT.secs[PT.sec]);
    if (PT.retest && PT.retest.sec === PT.sec) PT.retest = null;
    render();
  });
};
ACT.ptresetall = () => {
  const M = ptMode();
  if (MODAL.o) closeModal(true);
  sure(M === "exam" ? "Clear the mock exam?" : "Clear every practice section?", M === "exam" ? "Clear every answer in every exam section? This can't be undone." : "Clear every answer in every practice section? This can't be undone.", "Clear everything", () => {
    PT.secs.forEach((x) => x.mode === M && freshSec(x));
    PT.retest = null;
    PT.elapsed = 0;
    render();
  });
};
ACT.ptretest = () => {
  if (MODAL.o) closeModal(true);
  const sec = PT.secs[PT.sec],
    ids = sec.order.filter((id) => ["bad", "partial"].indexOf(status(sec.byId[id], sec.st[id])) >= 0);
  if (!ids.length) {
    PT.msg = "No missed questions in this section yet. Check some answers first.";
    return render();
  }
  const st = {};
  ids.forEach((id) => (st[id] = newSt()));
  PT.retest = { sec: PT.sec, ids: ids, st: st, cur: 0 };
  render();
};
ACT.ptendretest = () => {
  PT.retest = null;
  render();
};
function tick() {
  PT.elapsed++;
  const e = document.getElementById("pttime");
  if (e) e.textContent = fmtT(PT.elapsed);
  if (PT.elapsed % 5 === 0) PTsave();
}
ACT.pttimer = () => {
  PT.timerOn = !PT.timerOn;
  clearInterval(PT.iv);
  if (PT.timerOn) PT.iv = setInterval(tick, 1000);
  render();
};

/* ---------- printable view ---------- */
ACT.ptprint = () => {
  if (MODAL.o) closeModal(true);
  const sec = PT.secs[PT.sec],
    seen = {};
  let b = "";
  sec.order.forEach((id, n) => {
    const q = sec.byId[id];
    if (q.src && !seen[q.src]) {
      seen[q.src] = 1;
      b += srcHTML(sec.sources[q.src]);
    }
    b += '<div class="q"><b>' + (n + 1) + ".</b> ";
    if (q.type === "mcq") b += esc(q.stem) + sec.oo[id].map((oi, pos) => "<div>" + LET[pos] + ". " + esc(q.options[oi]) + "</div>").join("");
    else if (q.type === "tf") b += "True or false: " + esc(q.stem);
    else if (q.type === "label" || q.type === "diagram")
      b +=
        esc(q.stem) +
        " (" +
        q.labels.map(esc).join(" / ") +
        ")" +
        (q.type === "diagram" ? '<div><img style="max-width:100%" src="' + srcImg(q.img) + '"></div><p>' + esc(q.credit || "") + "</p>" : "") +
        itemsOf(q)
          .map((it, i) => "<div>" + (i + 1) + ". " + esc(q.type === "diagram" ? "Pin " + (i + 1) : it.t) + " ______________</div>")
          .join("");
    else
      b +=
        esc(q.title || q.lead || "") +
        " " +
        esc(q.stem || "") +
        (q.data && q.data.length ? '<div class="src">' + q.data.map(esc).join("<br>") + "</div>" : "") +
        q.parts.map((p) => "<p>(" + esc(p.k) + ") " + esc(p.prompt) + '</p><div class="ln"></div><div class="ln"></div><div class="ln"></div>').join("");
    b += "</div>";
  });
  const w = window.open("", "_blank");
  if (!w) {
    PT.msg = "Your browser blocked the print window. Allow pop-ups for this page and try again.";
    return render();
  }
  w.document.write(
    "<!doctype html><html><head><meta charset=utf-8><title>" +
      esc(sec.name) +
      "</title><style>body{font:15px/1.5 Georgia,serif;margin:28px;max-width:46rem}.src{border:1px solid #888;padding:10px;margin:14px 0}figcaption span{display:block;font-size:13px;color:#444}.q{margin:16px 0;break-inside:avoid}.ln{border-bottom:1px solid #999;height:26px}img{max-width:100%}table{border-collapse:collapse}td,th{border:1px solid #888;padding:4px 8px}</style></head><body><h2>" +
      esc(COURSE.name + ", " + UNIT.label + ": " + sec.name) +
      "</h2>" +
      b +
      "</body></html>",
  );
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
};

/* ---------- saving ---------- */
function PTpack() {
  return {
    sec: PT.sec,
    timerOn: PT.timerOn,
    elapsed: PT.elapsed,
    intro: PT.intro,
    secs: PT.secs.map((s) => ({ name: s.name, order: s.order, cur: s.cur, st: s.st, oo: s.oo, shuffled: !!s.shuffled })),
    retest: PT.retest ? { sec: PT.retest.sec, ids: PT.retest.ids, st: PT.retest.st, cur: PT.retest.cur } : null,
  };
}
function PTsave() {
  if (PTK) writeJSON(PTK, PTpack());
}
function PTload(o) {
  try {
    if (!o || !o.secs) return;
    o.secs.forEach((x) => {
      const s = PT.secs.find((y) => y.name === x.name);
      if (!s) return;
      if (Array.isArray(x.order) && x.order.length === s.orig.length && x.order.every((id) => s.byId[id])) s.order = x.order;
      if (typeof x.cur === "number") s.cur = Math.min(Math.max(0, x.cur), s.order.length - 1);
      s.shuffled = x.shuffled === undefined ? !!o.shuffled : !!x.shuffled;
      s.qs.forEach((q) => {
        const st = x.st && x.st[q.id];
        if (st && typeof st === "object") {
          const n = Object.assign(newSt(), st, { items: Object.assign({}, st.items || {}), pm: Object.assign({}, st.pm || {}), ans: Object.assign({}, st.ans || {}), elim: (st.elim || []).slice() });
          /* Old World SAQ saves kept per-part marks in "parts". */
          if (st.parts && q.type === "saq") Object.keys(st.parts).forEach((k) => st.parts[k] !== null && (n.pm[k] = st.parts[k]));
          if (st.ans && typeof st.ans === "object" && q.type === "saq") n.ans = Object.assign({}, st.ans);
          s.st[q.id] = n;
        }
        const oo = x.oo && x.oo[q.id];
        if (q.type === "mcq" && Array.isArray(oo) && oo.length === q.options.length) s.oo[q.id] = oo;
      });
    });
    if (typeof o.sec === "number" && PT.secs[o.sec]) PT.sec = o.sec;
    PT.intro = o.intro || {};
    PT.elapsed = Number(o.elapsed) || 0;
    PT.retest = null;
    if (o.retest && PT.secs[o.retest.sec] && Array.isArray(o.retest.ids)) {
      const rs = PT.secs[o.retest.sec];
      if (o.retest.ids.every((id) => rs.byId[id])) {
        PT.retest = { sec: o.retest.sec, ids: o.retest.ids, st: {}, cur: o.retest.cur || 0 };
        o.retest.ids.forEach((id) => (PT.retest.st[id] = Object.assign(newSt(), (o.retest.st || {})[id] || {})));
      }
    }
    if (o.timerOn && !PT.timerOn) {
      PT.timerOn = true;
      PT.iv = setInterval(tick, 1000);
    }
  } catch (e) {}
}
function PTreset() {
  PT.secs.forEach((s) => {
    s.qs.forEach((q) => {
      s.st[q.id] = newSt();
      if (q.type === "mcq") s.oo[q.id] = q.options.map((o, i) => i);
    });
    s.order = s.orig.slice();
    s.cur = 0;
    s.shuffled = false;
  });
  PT.retest = null;
  PT.elapsed = 0;
  PT.sec = 0;
  PTsave();
}
