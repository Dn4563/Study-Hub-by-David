# Engine and content layout

## kit-core (hub) → each kit's `core/`
- Edit only the hub's `kit-core/`; in each kit run `npm run sync-core` then `npm test`. Every kit's copy must match.
- `js/` load order: `00-core` (state, `midData`, `midSecs`) · `05-modal` (`openModal({title, body, wide, onClose})`, `closeModal`, `MODAL.o`, `minsSelectHTML`) · `06-news` · `10-shell` (topbars) · `12-start` · `20-choices` (cross-off, **Lock in**, per-choice whys) · `30-runner` · `40-learn` (learnMix, recall) · `50-guide` · `60-flash` · `70-quiz` · `75-plan` · `76-tonight` · `77-focus` · `78-midterm` (`#mid`) · `80-settings` · `85-backup` · `90-pt` (Practice Test, `gradeQ`, partial credit) · `91-kwcheck` (key-word checklist: whole words after lowercasing and stripping punctuation; every group must match) · `92-frqcheck` (Phineas's AAQ checker) · `93-gemini` (per-student key in the browser only; setup pop-up, `gemOffBtn`, `gemHeadHTML`) · `94-fr` · `95-results` · `99-boot`.
- `build-lib.mjs`, `parse-lib.mjs` (merges bank.json), `test-lib.mjs` (jsdom click-through, choice-length and checklist checks), `kit.css`, `tokens.css`.

## `content/course.json`
- Course: `id`, `name`, `tagline`, `hub`, `accent`, `accentDark`, `examTab`, optional `lang: "he"`.
- Unit: `id`, `dir`, `label`, `title`, `blurb`, `learnMix: true` (always), `recall: true` (every unit after the first), optional `legacyKeys`.
- `midterm`: `date`, `time`, `extraTime`, `mins`, `format`, `note`, `verify`, `units` (default all), `mc` (MC count; 0 = none), `mcPer {unitId: n}`, `saq`, `laq`, `saqKinds`/`laqKinds` (one written question per listed `kind`, no repeats), `aaq` (Psych), `frq {n, units, self}` (`self: true` = show-your-work problems self-marked against a worked solution, no checklist needed; Pre-Calc). MC comes from each unit's hidden `bank.json` ("Midterm bank", `mode: "bank"`) when present, else all practice.

## Unit folder `content/<dir>/`
- `cards.md`: `# Deck N: name`, `> intro`, `## Section`, `> section intro`, table `| Term | Definition | Hook |`.
- `asks.json`: `{term: [{q, right, wrong: [[choice, why], ...], exp}]}` — one+ applied question per card.
- `practice.json`: `{sections: [{name, mode: practice|exam|bank, tips, questions}]}`; MCQ `{id, type: "mcq", topic, stem, options, ans, exp, why: [per option, "" for the right one]}`; written `{type: "frq"|"saq", parts: [{k, prompt, model, check: [[word, alt], ...], checkLabels, accept}]}`; LAQ `saq` with `laq: true` and rubric boxes; `kind`, `label` for midterm drawing.
- `guide.json` (flows, tables, cheat lists), `watch.md` (Watch out; VERIFY notes live here), `scenarios.json`, `trees.md`, `bank.json`.

## Hub
- `courses.json`: courses, units (`url` with `#unitId`, `testDate`), `links` (`before`/`after` text allowed), `midterm {url, date}`.
- `news.json`: `courses` map + `items` (newest first).
- `test/hub-check.mjs` (Playwright; needs kit clones next to the hub).
