# Question-writing checklist

Every kit
- Hard, exam-style questions; no giveaways. Wrong choices are real mistakes or misconceptions a student would pick, never jokes or obviously wrong.
- Every wrong choice has a `why` saying exactly what is wrong with it; the explanation (`exp`) teaches the step.
- Right answer is never the longest choice; choices are similar length (midterm banks: longest wrong ≤ ~1.6× the right one). No repeated choices. Tests fail otherwise.
- Don't let grammar, "all of the above", or absolute words give the answer away. Shuffle where the right answer sits.
- One applied question per card in `asks.json` (two where David asked). Applied = use the idea in a new case, not restate the definition.
- Cards: one fact each; definitions explain in other words and never contain the term.
- Learn: answers use Lock in; a missed term returns 2–3 questions later asked the other way.

By subject
- History (World, Jewish History): cause, effect, comparison, continuity and change; source-based stems where the exam uses sources; passages written for the kit are labeled so.
- Business: realistic scenario with numbers (tables, revenue, costs, survey data); ask for the BEST decision; close choices. Don't copy Clifford's cases.
- Math (Pre-Calc): make the student do a step; each wrong choice is a named algebra mistake; check answers with sympy; worked solution on every item; don't copy All Things Algebra problems.
- Chemistry: multi-step calculations and applied naming/formula questions; wrong choices from real slips (charge, units, sig figs, mole ratio).
- Hebrew: mixed Hebrew/English strings need RTL isolate marks (the generator does it).

Written questions
- Split into parts (a, b, c…): multi-part items earn partial credit.
- Each part: `prompt`, `model`, and where there is one right idea a key-word `check` (`[["word","alt"], ...]`, whole words, every group must match) with `checkLabels`. The model must pass its own checklist (test fails otherwise). Use full words, not stems.
- Short typed answers can use `accept: [...]`. Self-marking and Gemini stay available.
- AP World SAQ/LEQ checklists go in `scripts/saq-src/checks.py` → `python3 scripts/saq-src/apply.py`.
