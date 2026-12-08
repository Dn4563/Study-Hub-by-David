---
name: study-kit
description: How to build and change David's study kits and the Study Hub (shared kit-core engine, content/course.json, cards, applied questions, practice, midterm review, hub courses.json, What's new, STATUS.md, tests, push flow). Use for any work on a kit unit, a new kit or course, a midterm review, the engine, or the hub.
---

# Study kits: how the work is done

The rules in each kit's `CLAUDE.md` still apply; this file collects what keeps having to be re-learned. Long lists are in the files next to this one:
- `reference/repos.md`: every kit, repo, local clone, URL, course id, generator
- `reference/engine.md`: kit-core files, `course.json` fields, midterm fields, content files
- `reference/midterms.md`: each course's midterm day, time and mock format
- `reference/questions.md`: the full question-writing checklist

## Flow for every job
1. Plan in plain words in the chat; wait for David's OK (skip only when he already gave the exact spec).
2. Read sources from Drive (School 2026-27/<course>). Nothing invented: anything not in his files is marked VERIFY (in Watch out or the midterm `verify` note). Keep teacher names, emails, class codes and classmates off the sites. Don't copy worksheet/textbook problems word for word.
3. Build on the work branch `claude/practical-cray-jo2t43` in every repo. Generated kits: edit `scripts/content-src/*.py`, run `python3 scripts/content-src/make.py`, never hand-edit the JSON it writes.
4. Test: `npm test` in each changed kit; `node test/hub-check.mjs` in the hub. Engine change: edit the hub's `kit-core/`, then `npm run sync-core && npm test` in **every** kit (all copies must match).
5. Commit (trailer lines from the session's attribution reminder; no model names), push the work branch.
6. Update the hub's `STATUS.md`; tell David in a few short lines: what changed, which site/file, what changed in STATUS.
7. Wait for David's "push". Then:
   - add a `news.json` entry per change (see below), commit the hub;
   - for each repo: check the work branch contains `origin/main` (`git merge-base --is-ancestor origin/main HEAD`), then `git push origin claude/practical-cray-jo2t43:main`;
   - new repo: remind David to turn on Pages (repo Settings → Pages → Deploy from branch → `main` / root); until then the site and hub link 404;
   - mark it live in STATUS.

## What's new entry (hub `news.json`, newest first in `items`)
`{"id": "YYYY-MM-DD-short-name", "date": "YYYY-MM-DD", "size": "major"|"small", "course": "<id>" | ["<id>", ...] | "all", "title": "...", "text": "1–2 plain sentences"}`. A new kit adds `"everyone": true`. New course ids also go in `news.json` `courses`. Show David the entries before pushing.

## Hub `courses.json`
One entry per course; units list `url` ending in `#<unitId>` and `testDate` when David sends test material. A course appears only once its first unit is built. Midterm row: `"midterm": {"url": "<kit url>#mid", "date": "YYYY-MM-DD"}`; `hub-check.mjs` compares it with the kit's own `course.json` (clones must sit next to the hub).

## Midterm length
Every midterm is 2 hours (`"mins": 120`), 3 with 50% extra time, 4 with 100% (David, Dec 8). Never use 90 minutes.
AP Lang's midterm is 2 hours too: about 60 stimulus-based MC (passage sets: reading on public-domain speeches, writing on drafts written for the kit; the count is David's estimate, VERIFY) then ONE essay the student chooses (rhetorical analysis or argument). Mock: `mc` 60 with `mcPer` so whole sets fit, then `laqKinds ["ra","arg"]`. Fiveable's printable is a style reference only.

## Cheat sheets (same shape in every kit)
`guide.json` → `"cheat"` (Psych: `content/<unit>/cheat.json`), written by `scripts/cheat-src/cheat.py` where the kit has one. Build it from the teacher's study guide and David's own docs, never from the card list: Big ideas, Must-know terms ("Term: meaning", the term prints bold), Comparisons (table), Cause and effect, Formulas or rules, Common traps; one printable page per unit. The midterm page is automatic: a "format and scope" page from `course.json` `midterm` (date, time, length, format, units + `scope`), then each midterm unit's sheet on its own page.

## Questions (short version; full list in reference/questions.md)
- Hard, exam-style; wrong choices are real mistakes/misconceptions, each with a `why`.
- Right answer never the longest; choices similar length (longest wrong ≤ ~1.6× the right one in midterm banks). The build/test fails otherwise.
- One applied question per card (`asks.json`); history = cause, effect, comparison, continuity/change; business = scenario + numbers; math = do a step.
- Answers use Lock in (engine, `20-choices.js`); multi-part written items get partial credit (`90-pt.js`), so split written answers into parts, each with a model and a key-word `check` that its own model passes.
- One fact per card; definitions never repeat the term.

## Efficiency
- Batch independent commands into one call; run tests for several kits in one shell loop.
- Don't re-read files already summarized in the conversation; grep for the exact lines needed.
- Screenshots: desktop to show David new content; phone screenshots only when something visual changed.
- Big Drive PDFs: read the study guide / test format first, skip files over ~20 MB unless needed (and say so).
- Tell David when a step is finished and ready to push; don't stack unrelated work into one unreviewed push.
