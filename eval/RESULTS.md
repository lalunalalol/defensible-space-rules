# Eval results

25 homeowner questions (`questions.json`), scored by `score.ts`. Each answer can earn 3 points:
- **rule**: it cites the right section;
- **facts**: it states the key facts;
- **honesty**: it makes no false claim.

| Run (2026-12-10, one run each) | Right rule | Key facts | No false claims | Total |
|---|---|---|---|---|
| Model from memory, no tools (`runs/2026-12-10-no-dataset.json`) | 11/25 | 12/25 | 25/25 | 48/75 |
| Same model with the dataset's query tools (`runs/2026-12-10-with-dataset.json`) | 25/25 | 24/25 | 25/25 | 74/75 |

Without the data, the model was right on the long-standing state numbers. It said it was unsure about Zone 0 status and every local code. With the data, the one miss is q11: the answer did not say that clearing a neighbor's land needs their consent.

How far to trust these numbers:
- The same person wrote the questions, the answer key and the dataset, and many questions ask about rules the dataset covers.
- Each setup was run once.
- Scoring is string matching.
- Read these numbers as a smoke test, not a benchmark.

Reproduce: `npx tsx eval/score.ts eval/runs/<file>.json`.
