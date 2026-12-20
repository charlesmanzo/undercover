# Status

The claims pilot is built, from `docs/PLAN.md`.

## What's built

- `backend/`: FastAPI on SQLite. On first use it seeds `backend/undercover.db` from `data/`, never from `data/evals/`. Set `UNDERCOVER_DB` to use another file.
  - It has six read operations: `list_claims`, `get_claim`, `get_policy`, `get_customer_history`, `list_handlers` and `get_instructions`. The agent's instructions are in `backend/instructions.md`, and the backend serves them with the policy wording.
  - A claim is `waiting`, `in_progress`, `waiting_for_sign_off` or `decided`. `start_claim`, `add_step` and `list_steps` handle the agent's work on a claim, and `record_decision` records its decision. The claim stays in progress until `finish_claim` ends the run. That moves it to `decided` or `waiting_for_sign_off`, or back to `waiting` if the agent recorded no decision.
  - `pay_claim` refuses any payment over the $1,000 approval limit, and any payment that isn't the approved payout. A handler's `sign_off` pays an approval over the limit.
- `agent/`: the UnderCover Agent, LangChain's `create_agent` on OpenRouter. `run(claim_id, thread_id)` reads its instructions from the backend, starts the claim, posts each step (tool call, result, reply) to the backend as it works, and finishes the claim. Its five tools call the API: `get_claim`, `get_policy`, `get_customer_history`, `record_decision` and `pay_claim`. It uses `openai/gpt-6-luna` at low reasoning effort, or the model in `MODEL_NAME`.
- `dashboard/`: React, in the brand's fonts and colors. It is always in dark mode, whatever the system setting, with Sea Green for the accents: headings, links, the active tab, table headers, counts and row tints.
  - The queue page (`#/`) shows the counts by status and every claim, refreshing every 2 seconds.
  - The claim page (`#/claims/CLM-1001`) shows the decision, the reason, the policy section, the payment, the story, items and documents, the policy and the claim history. While the claim is waiting or in progress, it follows the agent's steps every 2 seconds. A claim waiting for sign-off has a panel where a handler signs off, which pays it.
  - The instructions page (`#/instructions`) shows the agent's instructions, read only.
- `e2e/`: Playwright tests of the queue, a claim's decision, a sign-off and the instructions. They run their own backend on port 8100 with a fresh `e2e/undercover.db`, and their own dashboard on port 5174, so they never touch the dev database.

## Commands

- `npm run dev`: start the backend on port 8000 and the dashboard on http://localhost:5173
- `npm run reset`: reset the database to the data in `data/`
- `uv run -m agent`: work every waiting claim in queue order, with the backend running
- `uv run -m agent CLM-1001`: work one claim, which can also restart a claim whose run stopped partway
- `npm run check`: run every check

## Notes

- The agent hasn't been scored against the handlers' decisions in `data/evals/` yet.
- A run that stops partway, for example on a model error, leaves its claim in progress. `uv run -m agent <claim id>` works it again.
