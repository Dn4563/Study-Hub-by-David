// Click-through test for a built kit: opens every tab, runs a lesson, a quiz, flashcards, every practice-test
// section, exam results, settings export/import, save and reload, reset, and the move from old storage keys.
// Fails loudly on any page error. Needs jsdom (npm install --save-dev jsdom).
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";

export async function clickthrough(htmlPath, { log = console.log } = {}) {
  const require = createRequire(pathToFileURL(htmlPath));
  const { JSDOM, VirtualConsole } = require("jsdom");
  const html = readFileSync(htmlPath, "utf8");
  const base = "https://kit.test/index.html"; // a real origin, so localStorage works
  const errors = [];
  let passed = 0;
  const ok = (cond, msg) => {
    if (!cond) throw new Error("Check failed: " + msg);
    passed++;
  };

  function open(hash, store, extra) {
    const vc = new VirtualConsole();
    vc.on("jsdomError", (e) => errors.push(e.message + (e.detail ? " " + e.detail : "")));
    vc.on("error", (...a) => errors.push(a.join(" ")));
    const dom = new JSDOM(html, {
      url: base + (hash ? "#" + hash : ""),
      runScripts: "dangerously",
      pretendToBeVisual: true,
      virtualConsole: vc,
      beforeParse(w) {
        w.confirm = () => true;
        w.__useConfirm = true;
        w.scrollTo = () => {};
        w.open = () => null;
        w.print = () => {};
        for (const [k, v] of Object.entries(store || {})) w.localStorage.setItem(k, v);
        if (extra && extra.news) w.__NEWS = extra.news;
      },
    });
    const w = dom.window,
      d = w.document;
    const q = (s) => d.querySelector(s),
      qa = (s) => [...d.querySelectorAll(s)];
    const click = (el, what) => {
      ok(el, "found " + what);
      el.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
    };
    const byText = (sel, text) => qa(sel).find((e) => e.textContent.trim().startsWith(text));
    const change = (el, v) => {
      if (el.type === "checkbox") el.checked = v;
      else el.value = v;
      el.dispatchEvent(new w.Event("change", { bubbles: true }));
    };
    const storage = () => {
      const o = {};
      for (let i = 0; i < w.localStorage.length; i++) o[w.localStorage.key(i)] = w.localStorage.getItem(w.localStorage.key(i));
      return o;
    };
    /* Switch to a tool the way the grouped tabs do (Study, Test yourself, Notes and their sub-tools). */
    const go = (t, what) => {
      ok(w.eval("hasTool(" + JSON.stringify(t) + ")"), "found " + (what || "tool " + t));
      w.eval("goTool(" + JSON.stringify(t) + ")");
    };
    return { w, d, q, qa, click, byText, change, storage, go, close: () => w.close() };
  }
  const assertNoErrors = (where) => {
    if (errors.length) throw new Error(where + ": page errors:\n  " + errors.join("\n  "));
  };

  // 1. Course home
  let P = open("");
  const course = P.w.eval("COURSE");
  const units = course.units.map((u) => u.id);
  ok(P.qa(".unitrow").length === units.length, "home lists every unit");
  ok(P.q(".hublink") && P.q(".hublink").getAttribute("href") === course.hub, "home links back to the Study Hub");
  ok(P.q(".credit a") && P.q(".credit a").getAttribute("href") === "https://dn4563.github.io/Study-Hub-by-David/" && /David Noskow/.test(P.q(".credit").textContent), "home shows the engine credit");
  // 1b. Whole-course backup on the home page; Restore also reads another kit's backup when the kit has an import map.
  ok(P.q('[data-act="bkdown"]') && P.q('[data-act="bkup"]'), "home has Download backup and Restore from backup");
  const bk = P.w.eval(`(() => {
    const u = COURSE.units[0], k = keyOf(u, "kit"), before = localStorage.getItem(k);
    writeJSON(k, { known: { "1.0.0": true }, trouble: { "1.0.1": 2 } });
    const file = JSON.stringify(backupData());
    localStorage.removeItem(k);
    const msg = readBackupFile(file);
    const back = readJSON(k) || {};
    const res = { ok: !!(back.known && back.known["1.0.0"] && back.trouble["1.0.1"] === 2), msg };
    let wrong = ""; try { restoreData({ app: "study-kit", course: "someone-else", data: { x: "1" } }); } catch (e) { wrong = e.message; }
    res.wrong = wrong;
    if (before === null) localStorage.removeItem(k); else localStorage.setItem(k, before);
    return res; })()`);
  ok(bk.ok && /Restored/.test(bk.msg), "a whole-course backup restores every unit's progress");
  ok(bk.wrong === "other course", "a backup from another course is refused");
  if (P.w.eval("!!IMPORT_MAP")) {
    const im = P.w.eval(`(() => {
      const ids = Object.keys(IMPORT_MAP.cards), a = ids[0], b = ids[ids.length - 1];
      const keep = COURSE.units.map((u) => [keyOf(u, "kit"), localStorage.getItem(keyOf(u, "kit"))]);
      COURSE.units.forEach((u) => localStorage.removeItem(keyOf(u, "kit")));
      const file = { app: IMPORT_MAP.app, data: { [IMPORT_MAP.known]: JSON.stringify({ [a]: true }), [IMPORT_MAP.miss]: JSON.stringify({ [b]: 3 }) } };
      const msg = readBackupFile(JSON.stringify(file));
      const check = (hid, f) => { const [uid, term] = IMPORT_MAP.cards[hid], u = COURSE.units.find((x) => x.id === uid);
        const id = termIds(u)[term], s = readJSON(keyOf(u, "kit")) || {}; return f(s, id); };
      const res = { known: check(a, (s, id) => !!(s.known || {})[id]), trouble: check(b, (s, id) => (s.trouble || {})[id] === 3), msg,
        unmapped: Object.keys(IMPORT_MAP.cards).filter((h) => { const [uid, term] = IMPORT_MAP.cards[h], u = COURSE.units.find((x) => x.id === uid); return !u || !termIds(u)[term]; }).length };
      keep.forEach(([k, v]) => (v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v)));
      return res; })()`);
    ok(im.known && im.trouble && /Brought over 1 known card and 1 missed term/.test(im.msg), "another kit's backup carries over known cards and missed terms: " + im.msg);
    ok(im.unmapped === 0, "every card in the import map matches a card in this kit (" + im.unmapped + " don't)");
  }
  assertNoErrors("home");
  P.close();
  // 1c. One theme for the whole site: the hub's switch (sk:theme, or its old key) sets the course home and every unit.
  P = open("", { "sk:theme": "dark" });
  ok(P.d.documentElement.getAttribute("data-theme") === "dark", "course home follows the site-wide theme");
  P.close();
  P = open(units[0], { "sk:hub:theme": "light" });
  ok(P.d.documentElement.getAttribute("data-theme") === "light", "unit follows the hub's old theme key");
  P.go("set", "Settings tab");
  P.change(P.q('select[data-pref="theme"]'), "dark");
  ok(P.w.localStorage.getItem("sk:theme") === "dark" && P.d.documentElement.getAttribute("data-theme") === "dark", "Settings theme writes the site-wide theme");
  assertNoErrors("theme");
  P.close();

  for (const unit of units) {
    // 2. Every tab renders
    P = open(unit);
    ok(P.q("h1"), "unit header");
    ok(P.q(".credit a") && /David Noskow/.test(P.q(".credit").textContent), "unit page shows the engine credit");
    const tabs = P.w.eval("TABS.map((t) => t[0])");
    for (const t of tabs) {
      P.go(t, "tab " + t);
      ok(P.q("main").innerHTML.length > 50, "tab " + t + " has content");
    }
    assertNoErrors(unit + " tabs");

    // 2a0. Hidden "Midterm bank" sections never show in the Practice Test or count toward progress.
    ok(P.w.eval("PT.secs.every((s) => s.mode !== 'bank')") && P.w.eval("TABS.length") > 0, "midterm bank sections stay out of the Practice Test");
    // 2a0b. Bank choices are evenly sized: the right answer is never the longest, and no wrong choice is padded out
    // (at most 1.6x the right answer's length, or 15 characters longer for short answers).
    const padded = P.w.eval("JSON.stringify(Object.values(UNITDATA).flatMap((d) => ((d.practice || {}).sections || []).filter((s) => s.mode === 'bank').flatMap((s) => s.questions)).filter((q) => q.type === 'mcq' && (() => { const r = q.options[q.ans].length, w = q.options.filter((o, i) => i !== q.ans).map((o) => o.length); return !(Math.max(...w) > r && Math.max(...w) <= Math.max(1.6 * r, r + 15)); })()).map((q) => q.id))");
    ok(padded === "[]", "midterm bank choices are evenly sized " + (padded === "[]" ? "" : padded));

    // 2a. Decks split by groups.json: card ids and section keys are the ones from before the split, so saved
    //     progress still matches; ids stay unique; notes, chains and scenarios point at decks that exist.
    const grp = P.w.eval(
      "(() => { const split = D.allDecks.filter((d) => d.from !== undefined); if (!split.length) return null;" +
        " const ids = ALL.map((c) => c.id), dk = new Set(D.allDecks.map((d) => d.id));" +
        " return { n: split.length, kept: split.every((d) => d.sections.every((s) => s.key0 && s.cards.every((c) => c.id0 && c.id === c.id0 && c.sec === s.key0)))," +
        " unique: new Set(ids).size === ids.length, linked: D.watch.concat(D.flows, D.sq).every((x) => dk.has(x.deck))," +
        " lessons: LESSONS.every((l) => /^[^.]+\\.\\d+\\.\\d+$/.test(l.id)) }; })()",
    );
    if (grp) {
      ok(grp.kept, "split decks keep their old card ids and section keys");
      ok(grp.unique, "card ids are unique after the split");
      ok(grp.linked, "watch-out notes, chains and scenarios point at decks that exist");
      ok(grp.lessons, "lesson ids keep the old deck.section.part form");
    }

    // 2b. Free-response unit (fr.json): its own page with Practice and a timed Mock exam. Checks the AAQ / EBQ
    // checker on the kit's model answers, Next, the confirm on Clear, the mock draw (1 AAQ + 1 EBQ), time options,
    // the countdown, Hide / Show, the 5-minute warning, time-up submit, and Gemini (fake reply, no network).
    if (P.w.eval("hasFR() ? 1 : 0")) {
      ok(P.qa(".tab").map((t) => t.dataset.t).join(",") === "fr,set", "free-response unit shows only its page and Settings");
      P.go("fr", "Free response tab");
      const asked = [];
      let answer = true;
      P.w.confirm = (m) => (asked.push(m), answer);
      const setAns = (k, v) => {
        const ta = P.q('textarea[data-fra="' + k + '"]');
        ta.value = v;
        ta.dispatchEvent(new P.w.Event("input", { bubbles: true }));
      };
      P.w.eval("D.fr.items").forEach((q) => {
        const g = P.w.eval("(() => { const q = D.fr.items.find(x => x.id === " + JSON.stringify(q.id) + "); return frqGrade(q, q.source, Object.fromEntries(q.parts.map(p => [p.k, p.model]))); })()");
        ok(g && g.total === g.max, q.id + ": its model answers get full marks from the checker (" + (g && g.total) + " of " + (g && g.max) + ")");
      });
      for (const kind of ["aaq", "ebq"]) {
        P.click(P.q('[data-act="frgo"][data-k="' + kind + '"]'), kind + " practice");
        ok(P.q(".frsrc") && P.qa('textarea[data-fra]').length >= 5, kind + ": the source and an answer box per part show");
        ok(!P.q('[data-act="frclear"]'), kind + ": Clear only shows once something is written");
        const q = P.w.eval("frCurS().q");
        q.parts.forEach((p) => setAns(p.k, p.model));
        P.click(P.q('[data-act="frcheck"]'), "Check my answers");
        ok(P.w.eval("frCurS().s.auto.total") === P.w.eval("frMax(frCurS().q)") && P.q(".wscore") && P.q(".wchecks li.ok"), kind + ": Check shows the score and checklist");
        if (kind === "aaq") {
          const wrongM = P.w.eval("Object.keys(frqCfg().methods).find(m => m !== frCurS().q.r.A.answer)");
          setAns("A", "This study is a " + wrongM + ".");
          P.click(P.q('[data-act="frcheck"]'), "Recheck");
          ok(P.w.eval("frCurS().s.auto.parts.A.pts") === 0 && /You named/.test(P.q(".wchecks").textContent), "a wrong method gets 'You named…' feedback");
          const before = P.w.eval("frPoints(frCurS().q, frCurS().s)");
          P.click(P.q('[data-act="frpart"][data-p="A"][data-v="1"]'), "override part A");
          ok(P.w.eval("frPoints(frCurS().q, frCurS().s)") === before + 1, "I got it overrides the checker");
        }
        answer = false;
        P.click(P.q('[data-act="frclear"]'), "Clear my answers (cancel)");
        ok(/Clear all/.test(asked[asked.length - 1] || "") && P.w.eval("frCurS().s.revealed"), "Clear asks first, and Cancel keeps the answers");
        answer = true;
        P.click(P.q('[data-act="frclear"]'), "Clear my answers (OK)");
        ok(!P.w.eval("frCurS().s.revealed") && P.q('textarea[data-fra="A"]').value === "", "OK clears them");
        ok(P.w.eval("FR.done[" + JSON.stringify(q.id) + "]"), kind + ": a checked question counts as done");
        P.click(P.q('[data-act="frnext"]'), "Next");
        ok(P.w.eval("frItems('" + kind + "').length") === 1 || P.w.eval("frCurS().q.id") !== q.id, kind + ": Next opens another question");
        P.click(P.q('[data-act="frgo"][data-v="home"]'), "back to the free-response page");
      }
      P.click(P.q('[data-act="frgo"][data-v="guide"]'), "How the AAQ and EBQ work");
      ok(P.qa(".frguide").length === 2, "the guide has an AAQ part and an EBQ part");
      P.click(P.q('[data-act="frgo"][data-v="home"]'), "back");
      // Mock exam
      P.click(P.q('[data-act="frgo"][data-v="mock"]'), "set up a mock exam");
      ok(P.qa('[data-act="frmult"]').length === 3, "three time options: regular, +50%, +100%");
      P.click(P.q('[data-act="frmult"][data-m="2"]'), "+100% time");
      P.click(P.q('[data-act="frstart"]'), "Start mock exam");
      const m = P.w.eval("FR.mock");
      ok(m.ids.length === 2 && P.w.eval("frById(FR.mock.ids[0]).grader") === "aaq" && P.w.eval("frById(FR.mock.ids[1]).grader") === "ebq", "the mock draws 1 AAQ + 1 EBQ");
      const mins = Math.round((m.endAt - Date.now()) / 60000);
      ok(mins === 140, "+100% time gives 140 minutes (got " + mins + ")");
      ok(/^2:19:5\d|^2:20:00/.test(P.q("#frtime").textContent) && !P.q(".frbar .wchecks"), "the countdown shows at the top and no feedback during the exam");
      P.click(P.q('[data-act="frhide"]'), "Hide timer");
      ok(!P.q("#frtime") && /Show timer/.test(P.q('[data-act="frhide"]').textContent), "Hide hides the clock and offers Show timer");
      setAns("A", "This is an experiment.");
      P.click(P.q('[data-act="frq"][data-i="1"]'), "Question 2");
      ok(P.q(".frask") && P.w.eval("FR.mock.q") === 1, "Question 2 shows the EBQ question");
      P.w.eval("FR.mock.endAt = Date.now() + 4 * 60000; FR_test.tick()");
      ok(P.q("#frtime") && P.q(".frbar.warn") && /Less than 5 minutes/.test(P.q("main").textContent), "at 5 minutes left the clock comes back and turns red");
      answer = false;
      P.click(P.q('[data-act="frsubmit"]'), "Submit (cancel)");
      ok(!P.w.eval("FR.mock.submitted") && /Submit your mock exam/.test(asked[asked.length - 1]), "Submit asks first");
      answer = true;
      P.w.eval("FR.mock.endAt = Date.now() - 10; FR_test.tick()");
      ok(P.w.eval("FR.mock.submitted && FR.mock.timeUp") && /Mock exam results/.test(P.q("main").textContent) && /Time ran out/.test(P.q("main").textContent), "time up submits and shows results");
      ok(P.w.eval("frPoints(frById(FR.mock.ids[0]), FR.mock.st[FR.mock.ids[0]])") === 1, "the mock grades what was written (part A of the AAQ)");
      P.click(P.q('[data-act="frnewmock"]'), "New mock exam");
      ok(P.q('[data-act="frstart"]'), "New mock exam goes back to the setup");
      // One question only: AAQ on its suggested 25 minutes (+50% = 38), EBQ on 45.
      ok(P.qa('[data-act="frtake"]').length === 3, "what to take: full section, AAQ only, EBQ only");
      P.click(P.q('[data-act="frtake"][data-v="aaq"]'), "AAQ only");
      P.click(P.q('[data-act="frmult"][data-m="1.5"]'), "+50% time");
      ok(/38 minutes/.test(P.q(".frsetup").textContent), "AAQ only with +50% shows 38 minutes");
      P.click(P.q('[data-act="frstart"]'), "Start AAQ only");
      ok(P.w.eval("FR.mock.ids.length") === 1 && P.w.eval("frById(FR.mock.ids[0]).grader") === "aaq" && !P.q('[data-act="frq"]'), "AAQ only draws one AAQ, with no question buttons");
      ok(Math.round((P.w.eval("FR.mock.endAt") - Date.now()) / 60000) === 38, "AAQ only with +50% runs 38 minutes");
      P.w.eval("FR.mock.endAt = Date.now() - 10; FR_test.tick()");
      ok(/AAQ score/.test(P.q(".wscore").textContent) && P.q(".frres"), "AAQ only shows its own score");
      P.click(P.q('[data-act="frnewmock"]'), "New mock exam");
      P.click(P.q('[data-act="frtake"][data-v="ebq"]'), "EBQ only");
      P.click(P.q('[data-act="frmult"][data-m="1"]'), "regular time");
      P.click(P.q('[data-act="frstart"]'), "Start EBQ only");
      ok(P.w.eval("frById(FR.mock.ids[0]).grader") === "ebq" && Math.round((P.w.eval("FR.mock.endAt") - Date.now()) / 60000) === 45, "EBQ only draws one EBQ on 45 minutes");
      P.go("set", "Settings tab");
      ok(P.q("#gemkey") && P.q(".gemsteps"), "Settings has the Gemini box with setup steps");
      assertNoErrors(unit + " free response");
      P.close();
      // Gemini grading with a fake reply (no real key or network).
      P = open(unit, { "sk:gemini": JSON.stringify({ key: "AIzaFAKE", model: "gemini-2.5-flash" }) });
      P.w.fetch = async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ parts: { A: { points: 1, earned: ["Names the method"], missing: [], tip: "Add a clue." } }, overall: "Good start." }) }] } }] }) });
      P.click(P.q('[data-act="frgo"][data-k="aaq"]'), "AAQ practice");
      ok(P.q('[data-act="frgem"]') && P.q('[data-act="frgen"]'), "with a key, Grade with Gemini and Generate appear");
      await P.w.FR_test.grade();
      ok(P.w.eval("frCurS().s.ai && frCurS().s.ai.parts.A.pts") === 1 && /graded by Gemini/.test(P.q(".wscore").textContent), "Gemini's grade is shown");
      assertNoErrors(unit + " gemini");
      P.close();
      log(`  ${unit}: OK`);
      continue;
    }
    // 2c. Practice-only unit (no cards and no fr.json): only the practice tabs.
    if (!P.w.eval('hasTool("learn")')) {
      ok(!P.w.eval('hasTool("quiz")') && !P.w.eval('hasTool("plan")') && P.w.eval('hasTool("pt")'), "practice-only unit shows only practice tools");
      log(`  ${unit}: OK`);
      continue;
    }

    // 3. One full lesson, answering wrong once so the retry path runs
    P.go("learn", "Learn tab");
    const hasIntros = P.w.eval("D.decks.some((dk) => (dk.intro || []).some(Boolean) || dk.sections.some((s) => (s.intro || []).some(Boolean)))");
    if (hasIntros) {
      const firstIntro = P.w.eval("(D.decks[0].intro || []).some(Boolean) || (D.decks[0].sections[0].intro || []).some(Boolean)");
      if (firstIntro) ok(P.q(".intro"), "first lesson shows its intro before the terms");
      P.go("guide", "Study guide tab");
      ok(P.qa(".intro").length > 0, "study guide shows the intros");
      P.go("learn", "Learn tab");
    }
    P.click(P.q('[data-act="lquiz"]'), "Quiz me");
    if (P.w.eval("MIX")) {
      // Mixed units: definition round first, then about 3 of 4 terms come back as applied questions.
      const chk = P.w.eval(`(() => {
        const all = [UI.L.item].concat(UI.L.queue).filter((it) => it.type === "card" && !it.review);
        const lesson = LESSONS[LI()];
        const withAsk = lesson.cards.filter((c) => c.asks && c.asks.length).length;
        const mc = all.filter((it) => it.form === "mc"), ap = all.filter((it) => it.form === "ap");
        const order = ap.every((a) => all.findIndex((x) => x.id === a.id && x.form === "mc") < all.indexOf(a));
        return { mc: mc.length, ap: ap.length, n: lesson.cards.length, want: Math.round(withAsk * AP_SHARE), order };
      })()`);
      ok(chk.mc === chk.n, "mixed Learn: every lesson term gets a definition question");
      ok(chk.ap === chk.want, "mixed Learn: about 3 of 4 terms come back as applied questions");
      ok(chk.order, "mixed Learn: each applied question comes after that term's definition question");
    }
    let guard = 0,
      missedOnce = false;
    while (P.q('[data-act="lopt"]') && guard++ < 60) {
      const opts = P.qa('[data-act="lopt"]');
      const right = P.w.eval("UI.L.cur.options.findIndex(o => o.ok)");
      const pick = !missedOnce ? (right + 1) % opts.length : right;
      missedOnce = true;
      P.click(opts[pick], "option");
      if (P.q('[data-act="lconfirm"]')) P.click(P.q('[data-act="lconfirm"]'), "Lock in");
      P.click(P.q('[data-act="lnext"]'), "Next");
    }
    ok(P.q(".scorebig"), "lesson summary shown");
    ok(Object.keys(P.w.eval("SAVE.trouble")).length > 0, "missed term became a trouble term");
    assertNoErrors(unit + " lesson");

    // 3b. Section review: the last part of a section split into 2+ lessons offers a short review on the whole section
    const srIdx = P.w.eval("LESSONS.findIndex(l => l.parts > 1 && l.part === l.parts - 1)");
    const soloIdx = P.w.eval("LESSONS.findIndex(l => l.parts === 1)");
    const runLesson = (what) => {
      let g = 0;
      while (P.q('[data-act="lopt"]') && g++ < 60) {
        const right = P.w.eval("UI.L.cur.options.findIndex(o => o.ok)");
        P.click(P.qa('[data-act="lopt"]')[right], what + " option");
        if (P.q('[data-act="lconfirm"]')) P.click(P.q('[data-act="lconfirm"]'), "Lock in");
        P.click(P.q('[data-act="lnext"]'), "Next");
      }
    };
    if (soloIdx >= 0) {
      P.w.eval("startLesson(" + soloIdx + ")");
      P.click(P.q('[data-act="lquiz"]'), "Quiz me (one-part section)");
      runLesson("one-part lesson");
      ok(P.q(".scorebig") && !P.q('[data-act="srstart"]'), "a one-part section has no section review");
    }
    if (srIdx >= 0) {
      P.w.eval("startLesson(" + srIdx + ")");
      P.click(P.q('[data-act="lquiz"]'), "Quiz me (last part)");
      runLesson("last-part lesson");
      P.click(P.q('[data-act="srstart"]'), "Section review button");
      const n = P.w.eval("UI.L.queue.length + 1");
      ok(n === Math.min(5, P.w.eval("secCards(LESSONS[" + srIdx + "].sec).length")), "section review has 5 questions (or the whole section if smaller)");
      ok(/Section review/.test(P.q("main .panel .rtop").textContent), "section review is labeled");
      runLesson("section review");
      ok(/Section review/.test(P.q("main h2").textContent) && P.q(".scorebig"), "section review results shown");
      const rec = P.w.eval("SAVE.secRev[LESSONS[" + srIdx + "].sec]");
      ok(rec && rec.best === rec.n, "section review score saved");
      P.click(P.q('[data-act="lmap"]'), "Lesson map");
      ok(P.q(".lmap .srb"), "lesson map shows the section review score");
      P.click(P.q('[data-act="lmap"]'), "close Lesson map");
    }
    assertNoErrors(unit + " section review");

    // 4. Quiz builder with immediate feedback, then results and retry
    P.go("quiz", "Quiz tab");
    {
      // Limits, no repeats within a quiz, and a rerun starts with different questions.
      const qq = P.w.eval(`(() => { initQ(); const keep = Object.assign({}, UI.q), focus = SAVE.settings.focus; SAVE.settings.focus = "random";
        const caps = quizCaps(); UI.q.mc = 99999; UI.q.tf = 99999; UI.q.sc = 99999; clampQ();
        const capped = UI.q.mc === caps.terms && UI.q.tf === 0 && UI.q.sc === caps.applied;
        UI.q.mc = Math.floor(caps.terms / 2); UI.q.tf = 99999; clampQ(); const tfCap = UI.q.tf === caps.terms - UI.q.mc;
        const keyOf = (q) => (q.kind === "mc" || q.kind === "tf" ? "c" + q.card.id : q.kind + ":" + q.prompt);
        UI.q.mc = caps.terms - UI.q.tf; ACT.qstart(); const all = UI.run.qs.map(keyOf); UI.run = null;
        const dup = all.length - new Set(all).size;
        const n = Math.min(5, Math.floor(caps.terms / 2)); UI.q.mc = n; UI.q.tf = 0; UI.q.sc = 0;
        ACT.qstart(); const a = UI.run.qs.map(keyOf); UI.run = null; ACT.qstart(); const b = UI.run.qs.map(keyOf); UI.run = null;
        const overlap = a.filter((k) => b.indexOf(k) >= 0).length;
        UI.q = keep; SAVE.settings.focus = focus; render();
        return { capped, tfCap, dup, total: all.length, overlap, n }; })()`);
      ok(qq.capped && qq.tfCap, "quiz numbers are capped at what the chosen decks have");
      ok(qq.dup === 0, "a full quiz never repeats a question (" + qq.total + " questions, " + qq.dup + " repeats)");
      ok(qq.overlap === 0, "a rerun starts with different questions (" + qq.overlap + " of " + qq.n + " repeated)");
    }
    if (P.w.eval("ALL.some((c) => c.asks && c.asks.length)")) {
      // The applied pool includes asks.json questions, not only scenarios.
      const ap = P.w.eval(`(() => { initQ(); const keep = Object.assign({}, UI.q); UI.q.mc = 0; UI.q.tf = 0; UI.q.sc = appliedCount();
        ACT.qstart(); const kinds = UI.run.qs.map((q) => q.kind); const n = kinds.length; UI.run = null; UI.q = keep; render();
        return { n, ap: kinds.filter((k) => k === "ap").length, sc: kinds.filter((k) => k === "sc").length, want: appliedCount() }; })()`);
      ok(ap.n === ap.want && ap.ap > 0, "quiz applied pool uses applied questions (" + ap.ap + " applied + " + ap.sc + " scenarios)");
    }
    P.click(P.q('[data-act="qstart"]'), "Start quiz");
    guard = 0;
    while (P.q('[data-act="rpick"]') && guard++ < 80) {
      P.click(P.q('[data-act="relim"]'), "cross-off");
      ok(P.q(".optrow.crossed"), "cross-off strikes a choice");
      P.click(P.q('[data-act="relim"]'), "un-cross");
      P.click(P.qa('[data-act="rpick"]')[0], "quiz option");
      if (P.q('[data-act="rconfirm"]')) P.click(P.q('[data-act="rconfirm"]'), "Lock in");
      P.click(P.q('[data-act="rnext"]'), "Next");
    }
    ok(/results/.test(P.q("main h2").textContent), "quiz results");
    ok(P.q(".breakdown"), "results break down by type and deck");
    if (P.q('[data-act="rretry"]')) P.click(P.q('[data-act="rretry"]'), "Retry missed");
    assertNoErrors(unit + " quiz");

    // 5. Flashcards (Quizlet-style): flip, sort, Back undoes, swap sides, star, browse, round results
    P.go("flash", "Flashcards tab");
    ok(!P.q('main select[data-set="fcPool"]') && P.q('[data-act="fcopts"]'), "flashcard settings sit behind an Options button");
    P.click(P.q('[data-act="fcopts"]'), "Flashcard options");
    P.change(P.q('select[data-set="fcPool"]'), "all");
    if (P.q('[data-act="fcgot"]')) {
      P.click(P.q('[data-act="fcflip"]'), "flip");
      const id0 = P.w.eval("FC.q[0]"),
        known0 = P.w.eval("!!SAVE.known['" + id0 + "']");
      P.click(P.q('[data-act="fcgot"]'), "Got it");
      ok(P.w.eval("FC.q[0]") !== id0 && P.w.eval("!!SAVE.known['" + id0 + "']"), "Got it moves on and marks the card known");
      P.click(P.q('[data-act="fcback"]'), "Back");
      ok(P.w.eval("FC.q[0]") === id0 && P.w.eval("!!SAVE.known['" + id0 + "']") === known0, "Back returns the card and undoes Got it");
      const tr0 = P.w.eval("SAVE.trouble['" + id0 + "'] || 0");
      P.click(P.q('[data-act="fcnot"]'), "Not yet");
      P.click(P.q('[data-act="fcback"]'), "Back after Not yet");
      ok((P.w.eval("SAVE.trouble['" + id0 + "'] || 0")) === tr0 && P.w.eval("FC.q[0]") === id0, "Back undoes Not yet");
      const side0 = P.w.eval("SAVE.settings.fcFirst"),
        face0 = P.q(".fcard").textContent;
      P.click(P.q('[data-act="fcswap"]'), "Swap sides");
      ok(P.w.eval("SAVE.settings.fcFirst") !== side0 && P.q(".fcard").textContent !== face0, "Swap sides shows the other side first");
      P.click(P.q('[data-act="fcswap"]'), "Swap back");
      P.click(P.q('[data-act="fcstar"]'), "Star");
      ok(P.w.eval("!!SAVE.star['" + id0 + "']"), "star saved");
      P.change(P.q('select[data-set="fcPool"]'), "starred");
      ok(P.w.eval("FC.q.length") === 1 && P.w.eval("FC.q[0]") === id0, "Starred pool holds the starred card");
      P.click(P.q('[data-act="fcnot"]'), "Not yet in starred pool");
      P.click(P.q('[data-act="fcgot"]'), "Got it in starred pool");
      ok(/Round done/.test(P.q("main").textContent) && P.q('[data-act="fclearn"]'), "round results with Keep reviewing");
      P.click(P.q('[data-act="fclearn"]'), "Keep reviewing");
      ok(P.w.eval("FC.q.length") === 1, "Keep reviewing restarts with the still-learning cards");
      P.click(P.q('[data-act="fcstar"]'), "Unstar");
      P.change(P.q('select[data-set="fcPool"]'), "all");
      P.change(P.q('select[data-set="fcMode"]'), "browse");
      ok(P.q('[data-act="fcprev"]').disabled && !P.q('[data-act="fcgot"]'), "Browse mode: Previous/Next, no sorting");
      P.click(P.q('[data-act="fcnext"]'), "Next");
      ok(P.w.eval("FC.i") === 1, "Next moves forward");
      P.click(P.q('[data-act="fcprev"]'), "Previous");
      ok(P.w.eval("FC.i") === 0, "Previous moves back");
      P.change(P.q('select[data-set="fcMode"]'), "sort");
      P.change(P.q('select[data-set="fcPool"]'), "unknown");
    }
    assertNoErrors(unit + " flashcards");

    // 6. Every practice and exam section: answer the first question
    for (const mode of ["pt", "exam"]) {
      if (!P.w.eval("hasTool(" + JSON.stringify(mode) + ")")) continue;
      P.go(mode, mode + " tab");
      const secIdx = P.w.eval("PT.secs.map((x, i) => (x.mode === ptMode() ? i : -1)).filter((i) => i >= 0)");
      if (secIdx.length > 3) ok(P.q(".seclist") && P.q(".seclist li.next"), mode + ": the section list shows progress and what's next");
      for (const i of secIdx) {
        P.w.eval("ACT.ptsec({ dataset: { i: '" + i + "' } })");
        const type = P.w.eval("cur3().q.type");
        if (type === "mcq" || type === "tf") {
          P.click(P.q('[data-act="ptopt"]'), "choice");
          if (P.q('[data-act="ptcheck"]:not([disabled])')) P.click(P.q('[data-act="ptcheck"]'), "Check Answer");
          ok(P.q(".fb"), mode + " " + i + ": feedback after check");
          if (type === "mcq") ok(P.q(".whyall") || P.q(".why"), "explanation shown");
        } else if (type === "label" || type === "diagram") {
          const n = P.w.eval("itemsOf(cur3().q).length");
          for (let k = 0; k < n; k++) P.click(P.q('[data-act="ptitem"][data-i="' + k + '"][data-v="0"]'), "label");
          P.click(P.q('[data-act="ptcheck"]'), "Check Answer");
          ok(P.q(".fb"), "label score shown");
        } else if (P.w.eval("isTyped(cur3().q)")) {
          // Typed answers: the first part typed right (plain digits, odd spacing) and the second left wrong are marked automatically.
          const parts = P.w.eval("cur3().q.parts.map(p => [p.k, p.accept[0]])");
          const plain = parts[0][1].replace(/[₀-₉]/g, (d) => String("₀₁₂₃₄₅₆₇₈₉".indexOf(d))).replace(/\(aq\)/, "");
          const inp = P.qa("input[data-ans]");
          ok(inp.length === parts.length, "one answer box per typed part");
          inp[0].value = " " + plain + " ";
          inp[0].dispatchEvent(new P.w.Event("input", { bubbles: true }));
          if (inp[1]) { inp[1].value = "not it"; inp[1].dispatchEvent(new P.w.Event("input", { bubbles: true })); }
          P.click(P.q('[data-act="ptcheck"]'), "Check Answer");
          ok(P.w.eval("cur3().s.pm['" + parts[0][0] + "']") === true, "typed answer marked right automatically");
          if (inp[1]) ok(P.w.eval("cur3().s.pm['" + parts[1][0] + "']") === false, "wrong typed answer marked wrong");
          ok(P.q(".tpart.right"), "typed part shows as right");
        } else {
          const ta = P.q("textarea[data-ans]");
          ta.value = "My answer";
          ta.dispatchEvent(new P.w.Event("input", { bubbles: true }));
          P.click(P.q('[data-act="ptcheck"]'), "Check Answer");
          ok(P.q(".model"), "model answer revealed");
          P.click(P.q('[data-act="ptmark"][data-v="1"]'), "All parts right");
          P.click(P.q('[data-act="ptpart"][data-v="0"]'), "first part missed");
          ok(P.q('.pal.partial[aria-current], .pal.bad[aria-current]'), "self-marking one part wrong gives partial credit");
        }
        P.click(P.q('[data-act="ptflag"]'), "flag");
        ok(P.q(".pal.flag"), "flag shows on palette");
        P.click(P.q('[data-act="ptnext"]'), "Next");
        P.click(P.q('[data-act="ptprev"]'), "Previous");
      }
      const opts = () => P.click(P.q('[data-act="ptopts"]'), "Practice Test options");
      opts();
      ok(P.q('#modalhost [data-act="ptresetall"]'), "reset and the other tools sit in the Options pop-up");
      P.click(P.q('[data-act="ptshuffle"]'), "Shuffle");
      opts();
      P.click(P.q('[data-act="ptunshuffle"]'), "Original order");
      opts();
      P.click(P.q('[data-act="ptretest"]'), "Retest missed");
      opts();
      P.click(P.q('[data-act="pttimer"]'), "Timer on");
      P.click(P.q('[data-act="pttimer"]'), "Timer off");
      P.click(P.q('[data-act="ptprint"]'), "Print view");
      if (mode === "exam") {
        P.w.eval("PT.retest = null; render()");
        P.click(P.q('main [data-act="ptres"]'), "exam results");
        ok(/results/.test(P.q("main h2").textContent) && P.q(".resq"), "exam results page lists questions");
      }
      assertNoErrors(unit + " " + mode);
    }

    // 6a. Written answers: formula entry (preview, symbol buttons, boxes), the key-word checker, the Gemini prompt
    // card and Gemini grading (fake reply, no network).
    {
      ok(P.w.eval("fmtFormula('H2SO4')") === "H₂SO₄" && P.w.eval("fmtFormula('Fe3+')") === "Fe³⁺" && P.w.eval("fmtFormula('CuSO4*5H2O')") === "CuSO₄·5H₂O", "formula preview formats subscripts, charges and the hydrate dot");
      ok(P.w.eval("fboxText([['Al','','2'],['S','','3']])") === "Al2S3", "boxes turn into the typed answer");
      const kw = P.w.eval("kwPart({ check: [['empire', 'dynasty'], ['tax', 'tribute']], checkLabels: ['Names it', 'How it paid'] }, 'The Ottoman Empire collected tribute.')");
      ok(kw.ok && kw.checks.length === 2, "the key-word checker gives the point when every key idea is there");
      ok(!P.w.eval("kwPart({ check: [['empire'], ['tax']] }, 'The empire grew.').ok"), "a missing key idea means no point");
      const kwBad = P.w.eval("D.practice.sections.flatMap((s) => s.questions.flatMap((q) => (q.parts || []).filter((p) => p.check && !kwPart(p, p.model).ok).map((p) => q.id + ' ' + p.k)))");
      ok(kwBad.length === 0, "every model answer passes its own key-word checklist" + (kwBad.length ? ": " + kwBad.join(", ") : ""));
      const fq = P.w.eval("(() => { for (let i = 0; i < PT.secs.length; i++) { const s = PT.secs[i], n = s.order.findIndex((id) => isTyped(s.byId[id]) && s.byId[id].parts.some(isFmlPart)); if (n >= 0) return [i, n, s.mode]; } return null; })()");
      if (fq) {
        P.go(fq[2] === "exam" ? "exam" : "pt", "formula section");
        P.w.eval("ACT.ptsec({ dataset: { i: '" + fq[0] + "' } }); curView().h.cur = " + fq[1] + "; const v = curView(); v.st[v.ids[v.h.cur]] = newSt(); render()");
        const inp = P.q("input[data-fml]");
        inp.value = "H2O";
        inp.dispatchEvent(new P.w.Event("input", { bubbles: true }));
        ok(P.q("[data-prev='" + inp.dataset.ans + "']").textContent === "H₂O", "typing a formula shows it formatted");
        inp.dispatchEvent(new P.w.FocusEvent("focusin", { bubbles: true }));
        P.click(P.q('[data-act="fins"][data-v="₂"]'), "subscript button");
        ok(/₂$/.test(P.q("input[data-fml]").value), "a symbol button adds to the answer");
        P.click(P.q('[data-act="fbox"][data-v="1"]'), "Boxes");
        ok(P.qa(".fboxes .fsym").length >= 3, "boxes mode shows symbol boxes");
        P.click(P.q('[data-act="fbox"][data-v="0"]'), "Type it");
      }
      const wq = P.w.eval("(() => { for (let i = 0; i < PT.secs.length; i++) { const s = PT.secs[i], n = s.order.findIndex((id) => { const q = s.byId[id]; return (q.type === 'saq' || q.type === 'frq') && !isTyped(q); }); if (n >= 0) return [i, n, s.mode]; } return null; })()");
      if (wq) {
        P.go(wq[2] === "exam" ? "exam" : "pt", "written section");
        P.w.eval("localStorage.removeItem('sk:gemini'); localStorage.removeItem('sk:gemini-ask'); ACT.ptsec({ dataset: { i: '" + wq[0] + "' } }); curView().h.cur = " + wq[1] + "; const v = curView(); v.st[v.ids[v.h.cur]] = newSt(); render()");
        const esc = () => P.d.dispatchEvent(new P.w.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        const askUp = () => /Get free AI grading/.test((P.q("#modalhost") || {}).textContent || "");
        P.w.eval("gemAsked = false; if (MODAL.o) closeModal(true); render()");
        ok(askUp(), "opening a written question with no key pops up the free AI grading offer");
        ok(!P.q('[data-act="gemnever"]') && P.q('#modalhost [data-act="gemlater"]') && P.q('#modalhost [data-act="gemsetup"]'), "the offer has Set up and Not now, and no Don't ask again");
        P.click(P.q('#modalhost [data-act="gemlater"]'), "Not now");
        const until = P.w.eval("JSON.parse(localStorage.getItem('sk:gemini-ask')).until - Date.now()");
        ok(!askUp() && until > 86000000 && until <= 86400000, "Not now closes it and hides it for 1 day");
        P.w.eval("gemAsked = false; render()");
        ok(!askUp(), "within that day, the offer stays hidden");
        P.w.eval("localStorage.setItem('sk:gemini-ask', JSON.stringify({ never: true })); gemAsked = false; render()");
        ok(askUp(), "an old Don't ask again flag is ignored");
        P.click(P.q('#modalhost [data-act="gemsetup"]'), "Set up");
        ok(P.q("#modalhost #gemkey") && P.q("#modalhost .gemsteps"), "Set up opens the key steps in a pop-up");
        esc();
        ok(/AI grading: off/.test(P.q(".gemhead").textContent), "the header says AI grading: off");
        P.click(P.q(".gemhead"), "header AI grading label");
        ok(P.q("#modalhost #gemkey"), "the header label opens the setup pop-up");
        esc();
        P.click(P.q('[data-act="ptcheck"]'), "Check written answer (no key)");
        ok(P.q("main .gemoff"), "with no key, Grade with Gemini shows greyed out");
        P.click(P.q("main .gemoff"), "greyed Grade with Gemini");
        ok(P.q("#modalhost #gemkey"), "the greyed button opens the setup pop-up");
        esc();
        P.w.eval("const v = curView(); v.st[v.ids[v.h.cur]] = newSt(); render()");
        P.w.eval("localStorage.setItem('sk:gemini', JSON.stringify({ key: 'AIzaFAKE', model: 'gemini-2.5-flash' }))");
        const k0 = P.w.eval("cur3().q.parts[0].k");
        P.w.fetch = async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ parts: { [k0]: { points: 1, why: "Specific and correct." } }, overall: "Good." }) }] } }] }) });
        P.w.eval("render()");
        ok(/AI grading: on/.test(P.q(".gemhead").textContent), "with a key, the header says AI grading: on");
        P.click(P.q('[data-act="ptcheck"]'), "Check written answer");
        ok(P.q('[data-act="gemw"]') && !P.q("main .gemoff"), "with a key, written answers get Grade with Gemini");
        await P.w.ACT_gemwForTest();
        ok(P.w.eval("cur3().s.pm['" + k0 + "']") === true && P.q(".aiw"), "Gemini's grade fills in the mark and its reason");
        P.w.fetch = async () => ({ ok: false, status: 429, json: async () => ({ error: { message: "Quota exceeded for this API key." } }) });
        await P.w.ACT_gemwForTest();
        ok(/key isn't working/.test(P.q("#modalhost").textContent), "a key over its limit gets the Update key pop-up");
        P.d.dispatchEvent(new P.w.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        P.w.eval("localStorage.removeItem('sk:gemini')");
      }
      assertNoErrors(unit + " written answers");
    }

    // 6b. Diagram labeling: image embedded, pins placed, partial credit
    const dg = P.w.eval("(() => { for (let i = 0; i < PT.secs.length; i++) { const s = PT.secs[i], n = s.order.findIndex((id) => s.byId[id].type === 'diagram'); if (n >= 0) return [i, n, s.mode]; } return null; })()");
    if (dg) {
      P.go((dg[2] === "exam" ? "exam" : "pt"), "practice tab");
      P.w.eval("ACT.ptsec({ dataset: { i: '" + dg[0] + "' } })");
      P.click(P.q('[data-act="ptjump"][data-n="' + dg[1] + '"]'), "diagram question");
      ok(P.q(".dimg img").getAttribute("src").startsWith("data:image/"), "diagram image is embedded");
      ok(P.q(".diagram .credit"), "diagram shows its image credit");
      const pins = P.w.eval("cur3().q.pins");
      ok(P.qa(".pin").length === pins.length, "one numbered pin per label");
      pins.forEach((pin, k) => P.click(P.q('[data-act="ptitem"][data-i="' + k + '"][data-v="' + (k === 0 ? (pin.ans + 1) % P.w.eval("cur3().q.labels.length") : pin.ans) + '"]'), "pin label"));
      P.click(P.q('[data-act="ptcheck"]'), "Check diagram");
      ok(P.qa(".pin.wrong").length === 1 && P.qa(".pin.right").length === pins.length - 1, "diagram marks each pin right or wrong");
      ok(P.q(".pal.partial[aria-current]"), "one wrong pin gives partial credit");
      assertNoErrors(unit + " diagram");
    }

    // 6d. Mixed units: no blanks in choices; neither the right nor a wrong definition choice contains the asked term.
    if (P.w.eval("MIX")) {
      const leaks = P.w.eval(`(() => { const bad = []; for (let t = 0; t < 6; t++) ALL.forEach((c) => ["t2d", "d2t"].forEach((d) => {
          const q = mcQ(c, d); if (q.kind !== "mc") return;
          q.options.forEach((o) => { if (o.t.indexOf("_____") >= 0) bad.push(c.term + ": blank in a choice");
            if (q.dir === "t2d" && hasTerm(o.t, c.term)) bad.push(c.term + ": choice contains the term"); });
          if (q.dir === "d2t" && hasTerm(q.prompt, c.term)) bad.push(c.term + ": clue contains the term"); }));
        return [...new Set(bad)]; })()`);
      ok(!leaks.length, "definition questions never give away the term: " + leaks.slice(0, 4).join("; "));
    }

    // 6e. Mixed units: review terms don't repeat in back-to-back lessons.
    if (P.w.eval("MIX") && P.w.eval("LESSONS.length > 8")) {
      const rv = P.w.eval(`(() => { LESSONS.forEach((l) => (SAVE.done[l.id] = true)); let prev = [], clash = 0;
        for (let t = 0; t < 30; t++) { startLesson(5 + (t % 3)); ACT.lquiz(); const ids = UI.L.queue.concat([UI.L.item]).filter((it) => it && it.review).map((it) => it.id);
          if (ids.some((id) => prev.indexOf(id) >= 0)) clash++; prev = ids; } SAVE.done = {}; return clash; })()`);
      ok(rv === 0, "review terms don't repeat in back-to-back lessons (" + rv + " repeats)");
    }

    // 6c. Old unit recall: at most 1 per lesson, never in a deck's first lesson, only earlier units.
    if (P.w.eval("!!UNIT.recall") && P.w.eval("earlierUnits().length > 0")) {
      const r = P.w.eval(`(() => { let lessons = 0, withRecall = 0, bad = []; const early = earlierUnits().map((u) => u.id);
        for (let t = 0; t < 300; t++) { const i = t % LESSONS.length; startLesson(i); ACT.lquiz();
          const items = UI.L.queue.concat(UI.L.item ? [UI.L.item] : []).filter((it) => it.type === "recall");
          lessons++; if (items.length) withRecall++;
          if (items.length > 1) bad.push("lesson " + i + " has " + items.length);
          if (items.length && isFirstOfDeck(LESSONS[i])) bad.push("recall in first lesson of a deck");
          items.forEach((it) => early.indexOf(it.unit) < 0 && bad.push("recall from " + it.unit)); }
        return { lessons, withRecall, bad }; })()`);
      ok(!r.bad.length, "recall limits: " + r.bad.slice(0, 3).join("; "));
      ok(r.withRecall > 0 && r.withRecall / r.lessons < 0.5, "recall shows up now and then (" + r.withRecall + " of " + r.lessons + " lessons)");
      // A wrong recall answer raises that term's trouble count in its own unit, not this one.
      const res = P.w.eval(`(() => { for (let t = 0; t < 200; t++) { startLesson(t % LESSONS.length); if (isFirstOfDeck(LESSONS[t % LESSONS.length])) continue; ACT.lquiz();
          const L = UI.L, j = L.queue.findIndex((it) => it.type === "recall"); if (j < 0) continue;
          L.queue.splice(0, j); nextLearnQ(); const q = UI.L.cur, before = (readJSON(keyOf(COURSE.units.find((u) => u.id === q.recall.unit), "kit")) || {}).trouble || {};
          const b = before[q.recall.id] || 0, firstTotal = UI.L.firstTotal; learnPick(q.options.findIndex((o) => !o.ok));
          const after = ((readJSON(keyOf(COURSE.units.find((u) => u.id === q.recall.unit), "kit")) || {}).trouble || {})[q.recall.id] || 0;
          return { ok: after === b + 1, label: /^From /.test(q.ask), noRequeue: !UI.L.queue.some((it) => it.type === "recall"), firstTotal, missList: UI.L.recallMiss.length }; } return null; })()`);
      ok(res && res.ok && res.label && res.noRequeue && res.missList === 1, "a missed recall question updates the old unit, is labeled, and is not re-queued");
      // Recall is weighted random with a cooldown: no term twice within 10 picks; a trouble term comes up more, not always.
      const rr = P.w.eval(`(() => { const u = earlierUnits()[0], k = keyOf(u, "kit"), s0 = readJSON(k) || {}; const cards = unitCards(u);
        writeJSON(k, Object.assign({}, s0, { trouble: { [cards[0].id]: 5 }, known: {}, recallSeen: {} }));
        const picks = []; for (let i = 0; i < 60; i++) { const p = pickRecall(); picks.push(p.u + ":" + p.id); }
        let repeat = 0; picks.forEach((id, i) => { if (picks.slice(Math.max(0, i - 10), i).indexOf(id) >= 0) repeat++; });
        writeJSON(k, s0); return { repeat, distinct: new Set(picks).size, all: earlierUnits().reduce((n, x) => n + unitCards(x).length, 0), hot: picks.filter((id) => id === u.id + ":" + cards[0].id).length }; })()`);
      ok(rr.repeat === 0, "recall never repeats a term within 10 picks (" + rr.repeat + " repeats)");
      ok(rr.distinct >= Math.min(40, rr.all - 2), "recall spreads across many terms (" + rr.distinct + " different in 60, of " + rr.all + ")");
      assertNoErrors(unit + " recall");
    }

    // 7. Save and reload: progress and practice answers survive
    const knownBefore = Object.keys(P.w.eval("SAVE.known")).length;
    const store = P.storage();
    ok(Object.keys(store).some((k) => k === "sk:" + course.id + ":" + unit + ":kit"), "progress saved under a namespaced key");
    P.close();
    P = open(unit, store);
    ok(Object.keys(P.w.eval("SAVE.known")).length === knownBefore, "known terms survive reload");
    ok(P.w.eval("PT.secs.some(s => Object.values(s.st).some(x => x.checked || Object.keys(x.pm).length))"), "practice answers survive reload");

    // 8. Settings: lock-in off, export, import, reset
    P.go("set", "Settings tab");
    P.change(P.q('input[data-set="confirm"]'), false);
    ok(P.w.eval("SAVE.settings.confirm") === false, "Lock in can be turned off");
    P.click(P.q('[data-act="exp"]'), "Export");
    const exported = P.q("#xport").value;
    ok(exported.length > 20, "export text");
    P.click(P.q('[data-act="resetall"]'), "Reset this unit");
    ok(Object.keys(P.w.eval("SAVE.known")).length === 0, "reset clears progress");
    P.q("#xport").value = exported;
    P.click(P.q('[data-act="imp"]'), "Import");
    ok(Object.keys(P.w.eval("SAVE.known")).length === knownBefore, "import restores progress");
    assertNoErrors(unit + " settings");
    P.close();

    // 8b. Study plan: setup, quick check on the shared question screen, labels, route, route bar, editing, reload.
    P = open(unit);
    // 8a. Start screen: opens first, three choices, the tool grid, and the pop-up (Esc closes it).
    ok(P.w.eval("UI.tab") === "start" && P.q('[data-act="tnstart"]') && P.q('[data-act="plstart"]') && P.q('[data-act="tools"]'), "a unit opens on Start with its three choices");
    ok(!/ of \d+ terms marked/.test(P.q("main").textContent) && !P.q(".meter"), "Start shows no unit-wide totals");
    P.click(P.q('[data-act="tools"]'), "Let me pick");
    ok(P.qa(".toolsgrid button").length >= 4, "Let me pick shows the tools");
    P.click(P.q('.toolsgrid [data-t="learn"]'), "Learn from the grid");
    ok(P.w.eval("UI.tab") === "learn" && P.q(".seg") && P.q(".top.slimtop"), "tools have the slim header and the Study sub-tabs");
    P.go("start", "Start");
    P.click(P.q('[data-act="focusopen"]'), "Focus timer");
    ok(P.q("#modalhost .modal"), "the focus timer opens in a pop-up");
    P.d.dispatchEvent(new P.w.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    ok(!P.q("#modalhost .modal"), "Esc closes the pop-up");
    P.click(P.q('[data-act="focusopen"]'), "Focus timer again");
    P.click(P.q('[data-act="focusgo"]'), "Start focus timer");
    ok(P.q(".fbar") && /\d+:\d\d/.test(P.q("#fclock").textContent), "the focus bar counts down at the top");
    P.w.eval("focusLeave(); render()");
    ok(P.q(".fleft") && /You left at/.test(P.q(".fleft").textContent), "leaving the tab pauses and says when you left");
    P.click(P.q('[data-act="focusback"]'), "Back to it");
    ok(!P.q(".fleft") && !P.w.eval("focusState().paused"), "Back to it resumes");
    P.click(P.q('[data-act="focusend"]'), "End focus");
    ok(!P.q(".fbar"), "End turns the timer off");
    // 8a2. Tonight's session: setup pop-up, a round read then answered, misses carried, the mixed check.
    P.click(P.q('[data-act="tnstart"]'), "Test tomorrow?");
    ok(P.q('#modalhost [data-act="tnset"][data-v="read"]'), "tonight's setup asks Read first or Quiz me first");
    P.click(P.q('#modalhost [data-act="mnext"]'), "Next");
    ok(P.qa('#modalhost select[data-mins="tonight"] option').length >= 12, "tonight's time is a dropdown up to 5 hours");
    P.change(P.q('#modalhost select[data-mins="tonight"]'), "30");
    ok(P.w.eval("UI.tnDraft.mins") === 30, "the dropdown sets tonight's time");
    {
      const r30 = P.w.eval("tonightRounds(30)"), r180 = P.w.eval("tonightRounds(180)");
      ok(r180.rounds.length >= r30.rounds.length && (!r30.left || r180.rounds.length > r30.rounds.length), "3 hours tonight fits more rounds than 30 minutes");
    }
    P.click(P.q('#modalhost [data-act="mnext"]'), "Next");
    P.click(P.q('#modalhost [data-act="mnext"]'), "Start round 1");
    ok(P.w.eval("UI.tab") === "tonight" && P.qa(".tncard").length >= 1 && P.qa(".tncard").length <= 10, "round 1 shows 1 to 10 terms to read");
    P.click(P.q('[data-act="tnquiz"]'), "Quiz me");
    {
      const nq = P.w.eval("UI.run.qs.length");
      for (let n = 0; n < nq; n++) {
        const k = n === 0 ? P.w.eval("UI.run.qs[UI.run.i].options.findIndex(o => !o.ok)") : P.w.eval("UI.run.qs[UI.run.i].options.findIndex(o => o.ok)");
        P.click(P.q('[data-act="rpick"][data-k="' + k + '"]'), "answer");
        if (P.q('[data-act="rconfirm"]')) P.click(P.q('[data-act="rconfirm"]'), "Lock in");
        P.click(P.q('[data-act="rnext"]'), "Next");
      }
    }
    ok(P.w.eval("SAVE.tonight.carry.length") === 1 && /come back/.test(P.q("main").textContent), "a missed term is carried to the next round");
    P.w.eval("SAVE.tonight.cur = SAVE.tonight.rounds.length - 1; render()");
    P.click(P.q('[data-act="tnnext"]'), "on to the mixed check");
    ok(P.w.eval("UI.run && UI.run.title") === "Mixed check", "the session ends with the mixed check");
    P.w.eval("UI.run = null; SAVE.tonight.phase = 'done'; SAVE.tonight.final = { ok: 9, n: 10 }; render()");
    ok(/Done for tonight/.test(P.q("main").textContent), "the session finishes");
    assertNoErrors(unit + " start, focus and tonight");
    P.close();
    // 8b. Study plan setup in a step-by-step pop-up.
    P = open(unit);
    P.click(P.q('[data-act="plstart"]'), "I have a few days");
    ok(P.q("#modalhost .modal .mdots"), "the plan setup is a step-by-step pop-up");
    const tmr = new Date(Date.now() + 86400000), iso = tmr.getFullYear() + "-" + String(tmr.getMonth() + 1).padStart(2, "0") + "-" + String(tmr.getDate()).padStart(2, "0");
    P.change(P.q('#modalhost input[data-plan="date"]'), iso);
    ok(/tomorrow/.test(P.q("#modalhost .hint").textContent), "test date shows as tomorrow");
    P.click(P.q('#modalhost [data-act="mnext"]'), "Next");
    ok(P.qa("#modalhost select[data-pdays] option").length === 1 && /Just today/.test(P.q("#pdayshint").textContent), "a test tomorrow leaves 1 study day");
    P.click(P.q('#modalhost [data-act="mnext"]'), "Next");
    P.change(P.q('#modalhost select[data-mins="plan"]'), "60");
    P.click(P.q('#modalhost [data-act="mnext"]'), "Next");
    P.click(P.q('#modalhost [data-act="plset"][data-k="style"][data-v="read"]'), "Read first");
    P.click(P.q('#modalhost [data-act="mnext"]'), "Next");
    const pdecks = P.w.eval("planDecks().map(d => String(d.id))");
    pdecks.forEach((id, n) => P.click(P.q('#modalhost [data-act="plset"][data-k="r:' + id + '"][data-v="' + (n === 0 ? "new" : "know") + '"]'), "rate deck"));
    P.click(P.q('#modalhost [data-act="mnext"]'), "Next");
    P.click(P.q('#modalhost [data-act="mnext"]'), "Next (quick check yes)");
    P.click(P.q('#modalhost [data-act="mnext"]'), "Next (timer off)");
    ok(/Your plan/.test(P.q("#modalhost").textContent), "the last step sums up the plan");
    P.click(P.q('#modalhost [data-act="mnext"]'), "Make my plan");
    ok(P.w.eval("UI.run && UI.run.title") === "Quick check" && P.w.eval("planTestLabel()") === "Test tomorrow", "Make my plan starts the quick check, and the header shows the test date");
    ok(P.q('[data-act="relim"]'), "quick check has cross-off");
    ok(P.q('[data-act="rskip"]'), "quick check has Skip");
    const nq = P.w.eval("UI.run.qs.length");
    for (let n = 0; n < nq; n++) {
      const right = P.w.eval("UI.run.qs[UI.run.i].options.findIndex(o => o.ok)");
      P.click(P.q('[data-act="rpick"][data-k="' + right + '"]'), "quick-check answer");
      if (P.q('[data-act="rconfirm"]')) P.click(P.q('[data-act="rconfirm"]'), "Lock in");
      ok(P.q(".fb.ok"), "explanation after answering");
      P.click(P.q('[data-act="rsure"][data-v="' + (n === nq - 1 ? "0" : "1") + '"]'), "sure or guessed");
      P.click(P.q('[data-act="rnext"]'), "Next");
    }
    ok(P.q(".plstep"), "route shows after the quick check");
    ok(P.w.eval("secLabel(planSecs()[0]).l") === "learn", "'haven't learned it' stays Learn even with a right answer");
    const lastId = P.w.eval("UI.run ? '' : (planSecs().filter(s => planState().check[s.id]).slice(-1)[0] || {}).id");
    if (lastId && P.w.eval("secRate(secById('" + lastId + "'))") === "know") ok(P.w.eval("secLabel(secById('" + lastId + "')).l") === "fix", "a right answer you guessed becomes Fix");
    const firstKey = P.w.eval("activeSteps()[0].key");
    P.click(P.q('[data-act="plmove"][data-k="' + firstKey + '"][data-v="1"]'), "move step down");
    ok(P.w.eval("activeSteps()[1].key") === firstKey, "a step can be moved");
    P.click(P.q('[data-act="plmove"][data-k="' + firstKey + '"][data-v="-1"]'), "move step back up");
    P.click(P.q('[data-act="plremove"][data-k="' + firstKey + '"]'), "remove step");
    ok(P.w.eval("activeSteps().every(s => s.key !== '" + firstKey + "')"), "a step can be removed");
    P.click(P.q('[data-act="plrestore"][data-k="' + firstKey + '"]'), "restore step");
    ok(P.w.eval("activeSteps()[0].key") === firstKey, "a removed step can be put back");
    P.click(P.qa(".plan .qnav .btn")[0], "Start my route");
    ok(P.w.eval("UI.tab") !== "plan" && P.q(".routebar"), "Start my route opens step 1 and shows the route bar");
    if (firstKey.indexOf("learn:") === 0) {
      P.w.eval("activeSteps()[0].subs.forEach(s => SAVE.done[s.lesson] = true); render()");
      ok(P.w.eval("currentStep().key") !== firstKey && P.q(".routebar"), "finishing the lessons moves the route to the next step");
    }
    const planStore = P.storage();
    P.close();
    {
      const saved = open(unit, planStore);
      saved.go("plan", "Study plan tab again");
      ok(saved.q(".plstep"), "the route is still there after a reload");
      const rk = saved.w.eval("activeSteps().find(s => s.kind === 'recheck').key");
      saved.click(saved.q('[data-act="plgo"][data-k="' + rk + '"]'), "re-check");
      const rn = saved.w.eval("UI.run.qs.length");
      for (let n = 0; n < rn; n++) {
        saved.click(saved.q('[data-act="rskip"]'), "skip");
        saved.click(saved.q('[data-act="rnext"]'), "Next");
      }
      ok(saved.q(".recheck"), "the re-check shows before and after");
      assertNoErrors(unit + " study plan");
      saved.close();
    }
    // 8c. Study plan days and minutes: exactly N days, old "90+" plans, a test 10 days out.
    {
      const pd = open(unit);
      const r = pd.w.eval(
        "(() => { const P = planState(), d = new Date(today0().getTime() + 10 * DAY); P.date = isoDay(d); P.nodate = false; P.mins = 60; P.minsExact = true;" +
          " buildRoute(); const all = schedule().length; P.days = 3; const three = schedule(); P.days = 30; const capped = schedule().length;" +
          " delete P.days; P.mins = 90; P.minsExact = false; const old = budget(); P.minsExact = true; const exact = budget();" +
          " P.nodate = true; P.date = null; const nod = schedule().length;" +
          " return { all: all, three: three.length, fin: three[2].steps.some((s) => s.final) && !three[0].steps.some((s) => s.final), capped: capped, old: old, exact: exact, nod: nod }; })()",
      );
      ok(r.all === 10, "with no days chosen, the route covers every day until the test");
      ok(r.three === 3 && r.fin, "choosing 3 days makes a 3-day route with the mock and re-check on day 3");
      ok(r.capped === 10, "more days than are left is capped at the test");
      ok(r.old === 120 && r.exact === 90, "an old 90+ plan still means 2 hours; a new 1 h 30 means 90 minutes");
      ok(r.nod === 7, "no test date: a week by default");
      assertNoErrors(unit + " plan days");
      pd.close();
    }
    // 9. Progress saved by the old single-unit kit carries over
    const u = course.units.find((x) => x.id === unit);
    if (u.legacyKeys && u.legacyKeys.kit) {
      P = open(unit, { [u.legacyKeys.kit]: JSON.stringify({ known: { "1.0.0": true }, settings: { theme: "dark" } }) });
      ok(P.w.eval("SAVE.known['1.0.0']") === true, "old saved progress is carried over");
      ok(P.d.documentElement.getAttribute("data-theme") === "dark", "old theme setting is carried over");
      assertNoErrors(unit + " migration");
      P.close();
    }
    // 9b. A save from before the Nov 27 redesign (last tab Quiz, some known and trouble cards, cards in a deck that
    //     groups.json later split): opens on Start offering Quiz, and every known card still counts.
    if (P.w.eval("ALL.length")) {
      const pick = P.w.eval("(() => { const s = ALL.filter((c) => c.id0); const a = (s.length ? s : ALL).slice(0, 3).concat(ALL.slice(-2)); return a.map((c) => c.id); })()");
      const old = { known: Object.fromEntries(pick.map((id) => [id, true])), trouble: { [pick[0]]: 2 }, done: {}, ui: { tab: "quiz", deck: 0 }, settings: { hooks: true } };
      const before = open(unit, { ["sk:" + course.id + ":" + unit + ":kit"]: JSON.stringify(old) });
      ok(before.w.eval("UI.tab") === "start" && before.w.eval("UI.resume") === "quiz", "an old save opens on Start and offers the last tool");
      ok(/Pick up where you left off/.test(before.q("main").textContent), "Start shows Pick up where you left off");
      ok(pick.every((id) => before.w.eval("!!(SAVE.known[" + JSON.stringify(id) + "] && BYID[" + JSON.stringify(id) + "])")), "known cards from an old save still match cards");
      ok(before.w.eval("SAVE.trouble[" + JSON.stringify(pick[0]) + "]") === 2, "trouble counts from an old save survive");
      assertNoErrors(unit + " old save");
      before.close();
    }
    log(`  ${unit}: OK`);
  }

  // 10. Midterm review (#mid): course row, setup pop-up, quick check, weighted daily review, read-first, unit trouble
  //     terms updated, the mock midterm (stable until "New mock"), save and reload, start over.
  P = open("mid");
  if (!P.w.eval("midOn()")) {
    ok(!P.w.eval("UNIT"), "#mid opens the course home when there is no midterm review");
    P.close();
  } else {
    const home = open("");
    ok(home.q('a.midrow[href="#mid"]'), "course home links to Midterm review");
    home.close();
    ok(/Midterm review/.test(P.q("h1").textContent), "midterm page header");
    const mtabs = P.w.eval("TABS.map((t) => t[0]).join()");
    ok(mtabs === ["mid", "exam"].concat(P.w.eval("!!midLinksTab()") ? ["links"] : [], P.w.eval("D.cheat.length") ? ["cheat"] : [], ["set"]).join(), "midterm tabs: review, mock, links (when course.json gives them a tab), cheat sheet (when units have one), settings");
    if (P.w.eval("D.cheat.length")) {
      ok(P.w.eval("D.cheat[0].page === 'The midterm: format and scope'"), "midterm cheat sheet starts with the format and scope page");
      ok(P.w.eval("midUnits().filter((u) => (UNITDATA[u.id].cheat || []).length && (!MIDCFG.cheatUnits || MIDCFG.cheatUnits.includes(u.id))).every((u) => D.cheat.some((b) => b.page && b.page.indexOf(u.label + ':') === 0))"), "midterm cheat sheet has a page for each unit");
    }
    const mu = P.w.eval("midUnits().map((u) => u.id)");
    ok(mu.length > 1, "midterm covers 2+ units");
    ok(P.w.eval("ALL.every((c) => c.unit && c.oid && c.id === c.unit + ':' + c.oid) && new Set(ALL.map((c) => c.id)).size === ALL.length"), "midterm card ids are unit-prefixed and unique");
    const mock0 = P.w.eval("PT.secs[0].qs.map((q) => q.id)");
    if (P.w.eval("MIDCFG.mc === 0"))
      ok(P.w.eval("(() => { const qs = PT.secs[0].qs, ks = MIDCFG.laqKinds || []; return qs.length === (ks.length || MIDCFG.laq || 0) && qs.every((q) => q.laq) && ks.every((k) => qs.some((q) => q.kind === k)); })()"), "essay-only mock: one prompt of each kind, no multiple choice");
    if (P.w.eval("!!(MIDCFG.saqKinds || MIDCFG.laqKinds)"))
      ok(
        P.w.eval(`(() => { const qs = PT.secs[0].qs, ids = qs.map((q) => q.id), kind = (q) => q.kind || (q.laq ? "" : q.src ? "src" : "nosrc");
          const fits = (laq, ks) => { if (!ks) return true; const got = qs.filter((q) => q.type === "saq" && !!q.laq === laq).map(kind).sort();
            return got.join() === ks.slice().sort().join(); };
          return new Set(ids).size === ids.length && fits(false, MIDCFG.saqKinds) && fits(true, MIDCFG.laqKinds); })()`),
        "mock draws one written question per listed kind (saqKinds / laqKinds), none repeated",
      );
    else ok(mock0.length >= Math.min(40, 10) && mu.every((u) => mock0.some((id) => id.startsWith(u + ":")) || !P.w.eval("UNITDATA[" + JSON.stringify(u) + "].practice.sections.some((s) => s.questions.some((q) => q.type === 'mcq'))")), "mock midterm draws from every unit with multiple choice");
    if (P.w.eval("!!MIDCFG.mcPer"))
      ok(P.w.eval("(() => { const qs = PT.secs[0].qs.filter((q) => q.type === 'mcq'); return Object.keys(MIDCFG.mcPer).every((u) => { const n = qs.filter((q) => q.unit === u).length, want = MIDCFG.mcPer[u]; return n >= want && n <= want + 1; }); })()"), "mock takes each unit's own count of multiple choice (mcPer)");
    ok(P.w.eval("PT.secs[0].qs.every((q) => !q.src || PT.secs[0].sources[q.src])"), "mock questions keep their sources");
    if (P.w.eval("!!MIDCFG.decks")) {
      // midterm.decks: a unit limited to some decks (Pre-Calc Unit 4: Decks 1-2). Nothing from its other decks may reach the
      // review, quick check, read-first terms, mock (25 different mocks) or the midterm cheat sheet.
      const bad = P.w.eval(`(() => {
        const K = "sk:" + COURSE.id + ":mid:kit", keep = localStorage.getItem(K), out = [], want = {};
        const okd = (u, k) => !MIDCFG.decks[u] || MIDCFG.decks[u].map(String).includes(String(k));
        midUnits().forEach((u) => UNITDATA[u.id].decks.forEach((dk) => { if (!dk.optional && okd(u.id, dk.id)) dk.sections.forEach((sc, si) => sc.cards.forEach((c, ci) => (want[u.id + ":" + (c.id0 || dk.id + "." + si + "." + ci)] = 1))); }));
        D.decks.forEach((dk) => okd(dk.unit, dk.id.slice(dk.unit.length + 1)) || out.push("deck " + dk.id));
        D.sq.forEach((s) => okd(s.unit, s.deck.slice(s.unit.length + 1)) || out.push("scenario " + s.id));
        if (ALL.length !== Object.keys(want).length || ALL.some((c) => !want[c.id])) out.push("cards outside the midterm decks");
        [true, false].forEach((chk) => midBuild(chk).cards.forEach((c) => want[c.id] || out.push("review card " + c.id)));
        for (let seed = 1; seed <= 25; seed++) {
          localStorage.setItem(K, JSON.stringify({ mid: { seed: seed } }));
          const m = midData(), qs = [].concat(...m.practice.sections.map((s) => s.questions));
          qs.forEach((q) => okd(q.unit, q.deck) || out.push("mock " + q.id));
          Object.keys(MIDCFG.decks).forEach((u) => { const n = qs.filter((q) => q.unit === u && q.type === "mcq").length; if (MIDCFG.mcPer && n !== MIDCFG.mcPer[u]) out.push(u + " mock count " + n); });
          m.cheat.forEach((b) => b.midterm === false && out.push("cheat " + b.title));
        }
        keep === null ? localStorage.removeItem(K) : localStorage.setItem(K, keep);
        return [...new Set(out)];
      })()`);
      ok(!bad.length, "midterm decks: only the listed decks reach the review, quick check, mock and cheat sheet" + (bad.length ? ": " + bad.slice(0, 5).join(", ") : ""));
    }

    {
      const cfg = P.w.eval("MIDCFG"),
        mk = P.w.eval("(() => { const c = {}; PT.secs[0].qs.forEach((q) => (c[q.type] = (c[q.type] || 0) + 1)); return c; })()");
      if (cfg.date) {
        ok(P.q(".midinfo") && P.q(".midinfo").textContent.includes(P.w.eval("mdDay(midSchool())")) && (!cfg.time || P.q(".midinfo").textContent.includes(cfg.time)), "the midterm page shows the school's day and time");
        ok(/^Midterm (on|today|tomorrow)|^$/.test(P.w.eval("midTestLabel()")), "the header counts down to the school's date");
      }
      ok(P.q(".midinfo") && P.q(".midinfo").textContent.includes(cfg.format || "not posted yet"), "the midterm page shows the format (or says it isn't posted)");
      {
        // Practice links (midterm.links): one new-tab link per item in course.json order, none without links.
        // With "tab", they live on their own tab (top, items, then each group's items and folded "earlier" list)
        // and Midterm review only points there; without it, one panel on Midterm review (items, then group items).
        const L = cfg.links || {},
          links = () => P.w.eval("[...document.querySelectorAll('.midlinklist a')].map((a) => a.getAttribute('href') + '|' + a.target + '|' + a.rel)"),
          fmt = (xs) => xs.map((x) => x.url + "|_blank|noopener").join();
        if (L.tab) {
          const want = [...(L.top || []), ...(L.items || []), ...(L.groups || []).flatMap((g) => [...(g.items || []), ...(g.earlier || [])])];
          ok(!P.q(".midlinklist") && P.q('.midlinkptr [data-act="tab"][data-t="links"]'), "Midterm review points to the " + L.tab + " tab instead of listing the links");
          P.click(P.q('.tabrow [data-t="links"]'), "the " + L.tab + " tab");
          ok(links().join() === fmt(want), "the " + L.tab + " tab lists all " + want.length + " links in course.json order, each in a new tab");
          ok(P.qa(".midtoplinks .midlinklist a").length === (L.top || []).length, "the top links are highlighted first");
          const groupsWithNew = (L.groups || []).filter((g) => (g.earlier || []).length && (g.items || []).length).length;
          ok(P.qa("details.midearlier:not([open])").length === groupsWithNew, "earlier links start folded away (" + groupsWithNew + " groups)");
          P.click(P.q('.tabrow [data-t="mid"]'), "back to Midterm review");
        } else {
          const want = [...(L.items || []), ...(L.groups || []).flatMap((g) => g.items || [])];
          ok(want.length ? links().join() === fmt(want) && P.qa(".midlinks").length === 1 : !P.q(".midlinks"), want.length ? "the midterm page lists " + want.length + " practice links, each in a new tab" : "no practice links section without links");
        }
      }
      if (cfg.mc) ok((mk.mcq || 0) >= Math.min(cfg.mc, 30) && (mk.mcq || 0) <= cfg.mc + 6, "the mock has about " + cfg.mc + " multiple-choice questions (" + mk.mcq + ")");
      if (cfg.aaq) ok(mk.wfr === cfg.aaq && P.w.eval("!!D.practice.frq"), "the mock has " + cfg.aaq + " AAQ, graded by the AAQ checker");
      // frq.self: show-your-work problems (math) are self-marked against a worked solution, so they need no checklist.
      if (cfg.frq) ok(mk.frq === cfg.frq.n && (cfg.frq.self || P.w.eval("PT.secs[0].qs.filter((q) => q.type === 'frq').every((q) => q.parts.every((p) => (p.check && p.check.length) || (p.accept && p.accept.length)))")), "the mock has " + cfg.frq.n + " FRQs, each with a checklist or typed answers" + (cfg.frq.self ? " (or self-marked show-your-work)" : ""));
      // pool "all": the mock draws from every multiple-choice section, not only the banks.
      const hasBank = cfg.pool !== "all" && P.w.eval("midUnits().some((u) => UNITDATA[u.id].practice.sections.some((s) => s.mode === 'bank'))");
      if (hasBank) {
        ok(P.w.eval("(() => { const bankIds = new Set(); midUnits().forEach((u) => UNITDATA[u.id].practice.sections.forEach((s) => s.mode === 'bank' && s.questions.forEach((q) => bankIds.add(u.id + ':' + q.id)))); return PT.secs[0].qs.filter((q) => q.type === 'mcq').every((q) => bankIds.has(q.id) || !midUnits().find((u) => u.id === q.unit).id || !UNITDATA[q.unit].practice.sections.some((s) => s.mode === 'bank')); })()"), "the mock's multiple choice comes from the units' midterm banks");
      }
      if (cfg.saq) ok(P.w.eval("PT.secs[0].qs.filter((q) => q.type === 'saq' && !q.laq).length") === cfg.saq, "the mock has " + cfg.saq + " SAQs");
      if (cfg.laq) ok(P.w.eval("PT.secs[0].qs.filter((q) => q.laq).length") === cfg.laq, "the mock has " + cfg.laq + " LAQ");
      ok(P.w.eval("PT.secs[0].qs.filter((q) => q.type === 'saq').every((q) => q.parts.every((p) => p.check && p.check.length) && (!q.src || PT.secs[0].sources[q.src]))"), "every SAQ and LAQ in the mock has its checklist and source");
      const types = P.w.eval("PT.secs[0].qs.map((q) => q.laq ? 'laq' : q.type)"),
        firstW = types.findIndex((t) => t !== "mcq");
      ok(firstW < 0 || types.lastIndexOf("mcq") < firstW, "written questions come after the multiple choice");
      ok(types.lastIndexOf("saq") < 0 || types.indexOf("laq") < 0 || types.lastIndexOf("saq") < types.indexOf("laq"), "SAQs come before the LAQ");
    }
    // setup: pick the first day, drop the last unit, read first, quick check on
    P.click(P.q('[data-act="midsetup"]'), "Set it up");
    ok(P.q("#modalhost .modal"), "setup opens in a pop-up");
    P.click(P.q('#modalhost [data-act="midset"][data-k="nodate"]'), "not sure yet");
    P.click(P.q('#modalhost [data-act="mnext"]'), "next");
    const drop = mu[mu.length - 1];
    P.click(P.q('#modalhost [data-act="midset"][data-k="unit"][data-v="' + drop + '"]'), "unit toggle");
    P.click(P.q('#modalhost [data-act="mnext"]'), "next");
    P.change(P.q('#modalhost select[data-mins="mid"]'), "15");
    P.click(P.q('#modalhost [data-act="mnext"]'), "next");
    P.click(P.q('#modalhost [data-act="midset"][data-k="style"][data-v="read"]'), "read first");
    P.click(P.q('#modalhost [data-act="mnext"]'), "next");
    P.click(P.q('#modalhost [data-act="mnext"]'), "next");
    ok(/Your midterm review/.test(P.q("#modalhost").textContent), "setup ends on a summary");
    P.click(P.q('#modalhost [data-act="mnext"]'), "save");
    if (P.w.eval("MIDCFG.mc === 0")) ok(P.w.eval("PT.secs[0].qs.length") === P.w.eval("(MIDCFG.laqKinds || []).length || MIDCFG.laq"), "an essay-only mock keeps its essays when a unit is left out");
    else ok(!P.w.eval("PT.secs[0].qs.some((q) => q.unit === " + JSON.stringify(drop) + " && !(q.laq && MIDCFG.laqKinds))"), "the mock leaves out a unit that isn't on the midterm (essay kinds keep their shape)");
    ok(P.w.eval("UI.run && UI.run.qs.length") === (mu.length - 1) * 3, "quick check: 3 questions per picked unit");
    // first answer wrong, the rest right
    const first = P.w.eval("(() => { const q = UI.run.qs[0]; return q.card ? { u: q.card.unit, oid: q.card.oid } : null; })()");
    P.w.eval("(() => { const R = UI.run; rpickAct(R.qs[0].options.findIndex((o) => !o.ok)); ACT.rnext(); while (!R.done) { rpickAct(R.qs[R.i].options.findIndex((o) => o.ok)); ACT.rnext(); } })()");
    ok(/By unit/.test(P.q("main").textContent), "quick check results by unit");
    if (first) ok(P.w.eval("(readJSON(keyOf(COURSE.units.find((u) => u.id === " + JSON.stringify(first.u) + "), 'kit')) || {}).trouble[" + JSON.stringify(first.oid) + "]") === 1, "a miss adds a trouble term in its own unit");
    P.w.eval("ACT.rdone()");
    ok(P.qa(".midtile .midw").filter((e) => /%/.test(e.textContent)).length === mu.length - 1, "every picked unit has a strength");
    ok(P.q(".midtile.off"), "the dropped unit shows as not on the midterm");
    // weak units get more questions
    const al = P.w.eval(
      "(() => { const keep = SAVE.mid.units; SAVE.mid.units = null; const us = midPicked(), h = SAVE.mid.hist;" +
        " const old = [h[us[0].id], h[us[1].id]]; h[us[0].id] = [0,0,0,0,0]; h[us[1].id] = [1,1,1,1,1];" +
        " const r = midAlloc(20).map((x) => x[1]); h[us[0].id] = old[0]; h[us[1].id] = old[1]; SAVE.mid.units = keep; return r; })()",
    );
    ok(al[0] > al[1] && al.reduce((a, b) => a + b, 0) >= 20, "weak units get more of today's questions (" + al.join(", ") + ")");
    // today's session, read first
    P.click(P.q('[data-act="midgo"]'), "start today's review");
    ok(P.q(".midread dt") && P.w.eval("UI.midRead.qs.length") === P.w.eval("midCount()"), "read first shows the day's terms");
    P.click(P.q('[data-act="midq"]'), "start the questions");
    P.w.eval("(() => { const R = UI.run; while (!R.done) { rpickAct(R.qs[R.i].options.findIndex((o) => o.ok)); ACT.rnext(); } ACT.rdone(); })()");
    ok(/Done today/.test(P.q("main").textContent), "today's review counts as done");
    {
      const lr = P.w.eval("(() => { const m = SAVE.mid.mins; SAVE.mid.mins = 120; const r = { rounds: midRounds(), per: midCount(), text: midDayText() }; SAVE.mid.mins = m; return r; })()");
      ok(lr.rounds > 1 && lr.per <= 45 && /2 hours a day: \d rounds of \d+ questions/.test(lr.text), "a 2-hour midterm day is split into rounds of up to 45 (" + lr.text + ")");
    }
    assertNoErrors("midterm review");
    // mock: answer one, reload keeps the same mock and answer; New mock changes it
    P.go("exam", "Mock midterm tab");
    ok(/Mock midterm/.test(P.q("main").textContent), "mock midterm opens in the practice-test view");
    const mock1 = P.w.eval("PT.secs[0].qs.map((q) => q.id).join()");
    P.w.eval("(() => { const s = PT.secs[0], id = s.order[0], q = s.byId[id], st = s.st[id]; if (q.type === 'mcq') st.sel = q.ai; else { q.parts.forEach((p) => { st.ans[p.k] = 'x'; st.pm[p.k] = true; }); st.revealed = true; } st.checked = true; PTsave(); })()");
    const store = P.storage();
    P.close();
    P = open("mid", store);
    ok(P.w.eval("PT.secs[0].qs.map((q) => q.id).join()") === mock1, "same mock after reload");
    ok(P.w.eval("midMock().done") === 1, "mock answers survive reload");
    ok(P.w.eval("SAVE.mid.setup && SAVE.mid.style === 'read' && SAVE.mid.mins === 15"), "midterm setup survives reload");
    ok(P.w.eval("UI.tab") === "exam", "the midterm page reopens on the tab used last");
    P.go("mid", "Midterm review tab");
    P.click(P.q('[data-act="midnew"]'), "New mock");
    ok(P.w.eval("PT.secs[0].qs.map((q) => q.id).join()") !== mock1 && P.w.eval("midMock().done") === 0, "New mock gives other questions and clears answers");
    // The timed mock: pick +50%, answers aren't checked while the clock runs, Submit grades everything; time running out submits too.
    if (P.w.eval("midMins()")) {
      P.click(P.q('[data-act="midmock"]'), "Take the mock midterm");
      ok(P.qa('#modalhost [data-act="midmult"]').length === 4, "mock setup offers regular, +50%, +100% and no timer");
      P.click(P.q('#modalhost [data-act="midmult"][data-m="1.5"]'), "+50%");
      P.click(P.q('#modalhost [data-act="midmstart"]'), "Start");
      const left = P.w.eval("SAVE.mid.mock.endAt - Date.now()") / 60000;
      ok(P.w.eval("UI.tab") === "exam" && Math.abs(left - P.w.eval("midMins()") * 1.5) < 1, "the mock starts with 1.5x the exam time");
      ok(P.q(".midbar #midtime") && P.d.body.classList.contains("pthold"), "the clock shows and checking is held");
      const first = P.w.eval("(() => { const s = PT.secs[0], id = s.order[s.cur]; return { id: id, type: s.byId[id].type }; })()");
      if (first.type === "mcq") {
        P.click(P.q('[data-act="ptopt"]'), "pick an answer");
        ok(P.w.eval("PT.secs[0].st[" + JSON.stringify(first.id) + "].sel") !== null && !P.w.eval("PT.secs[0].st[" + JSON.stringify(first.id) + "].checked"), "while the clock runs, an answer is saved but not checked");
      }
      P.click(P.q('[data-act="midsubmit"]'), "Submit mock");
      ok(P.w.eval("SAVE.mid.mock.submitted") && !P.q(".midbar") && !P.d.body.classList.contains("pthold"), "Submit ends the mock");
      if (first.type === "mcq") ok(P.w.eval("PT.secs[0].st[" + JSON.stringify(first.id) + "].checked"), "Submit grades every answered question");
      ok(/Mock midterm results/.test(P.q("main").textContent), "Submit opens the results");
      P.go("mid", "Midterm review tab");
      ok(/Your last mock/.test(P.q(".midmock").textContent), "the midterm page shows the last mock's score");
      P.click(P.q('.midmock [data-act="midnew"]'), "New mock");
      P.click(P.q('[data-act="midmock"]'), "Take the mock midterm");
      P.click(P.q('#modalhost [data-act="midmult"][data-m="1"]'), "Regular time");
      P.click(P.q('#modalhost [data-act="midmstart"]'), "Start");
      P.w.eval("SAVE.mid.mock.endAt = Date.now() - 1; midTick()");
      ok(P.w.eval("SAVE.mid.mock.submitted && SAVE.mid.mock.timeUp"), "when time runs out, the mock is submitted");
      assertNoErrors("timed mock");
      P.go("mid", "Midterm review tab");
    }
    P.click(P.q('[data-act="midreset"]'), "Start over");
    ok(!P.w.eval("SAVE.mid") || !P.w.eval("SAVE.mid.setup"), "Start over clears the setup");
    ok(P.q('[data-act="midsetup"]'), "after Start over the page offers setup again");
    assertNoErrors("midterm mock");
    P.close();
    log("  midterm: OK");
  }
  // 11. What's new: a returning student gets this course's news (major on its own screen, small ones on a list) and
  //     other used courses' news on an "Elsewhere" screen; unused courses are left out; Got it marks all seen.
  //     A brand-new visitor sees nothing. The course page has a What's new link.
  {
    const cid = course.id,
      news = {
        courses: { zzz: "Other Course", yyy: "Unused Course" },
        items: [
          { id: "t-major", date: "2026-11-27", size: "major", course: cid, title: "Big change here", text: "Something major." },
          { id: "t-small", date: "2026-11-26", size: "small", course: "all", title: "Small site-wide fix", text: "Something small." },
          { id: "t-else", date: "2026-11-25", size: "small", course: "zzz", title: "Other course update", text: "In another kit." },
          { id: "t-unused", date: "2026-11-25", size: "major", course: "yyy", title: "Unused course update", text: "Not for this student." },
          { id: "t-newkit", date: "2026-11-24", size: "major", course: "nnn", everyone: true, title: "New kit added", text: "Everyone hears about this." },
        ],
      };
    const back = { ["sk:" + cid + ":" + units[0] + ":kit"]: "{}", "sk:zzz:u1:kit": "{}" };
    P = open(units[0], back, { news });
    ok(P.q("#modalhost .modal") && /Big change here/.test(P.q("#modalhost").textContent), "what's new opens for a returning student, major change first");
    ok(P.qa("#modalhost .mdots i").length === 3, "what's new: major, smaller changes, elsewhere (3 screens)");
    let seenText = "";
    for (let i = 0; i < 3; i++) {
      seenText += P.q("#modalhost").textContent;
      P.click(P.q('#modalhost [data-act="mnext"]'), "Next / Got it");
    }
    ok(/Small site-wide fix/.test(seenText) && /Other Course: Other course update/.test(seenText) && /Elsewhere on the site/.test(seenText), "what's new lists small changes and other used courses");
    ok(!/Unused Course/.test(seenText), "what's new leaves out courses this browser hasn't used");
    ok(/New kit added/.test(seenText), "a new kit (everyone: true) is announced to every returning student");
    ok(/Major/.test(seenText) && /Small/.test(seenText), "what's new labels Major and Small");
    ok(!P.q("#modalhost .modal"), "Got it closes what's new");
    const after = P.storage();
    ok(news.items.every((x) => JSON.parse(after["sk:news"]).seen.includes(x.id)), "what's new marks everything seen");
    P.close();
    P = open(units[0], after, { news });
    ok(!P.q("#modalhost .modal"), "what's new doesn't come back once seen");
    P.close();
    P = open(units[0], {}, { news });
    ok(!P.q("#modalhost .modal") && JSON.parse(P.storage()["sk:news"]).seen.length === 5, "a brand-new visitor sees no pile of old news");
    P.close();
    P = open("", after, { news });
    P.click(P.q('[data-act="newsall"]'), "What's new link");
    ok(/Big change here/.test(P.q("#modalhost").textContent) && !/Other course update/.test(P.q("#modalhost").textContent), "the course page's What's new lists this course's updates");
    assertNoErrors("what's new");
    P.close();
    log("  what's new: OK");
  }
  return { passed, units };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  clickthrough(process.argv[2])
    .then((r) => console.log(`PASS: ${r.passed} checks across units ${r.units.join(", ")}`))
    .catch((e) => {
      console.error("FAIL: " + (process.env.DEBUG ? e.stack : e.message));
      process.exit(1);
    });
}
