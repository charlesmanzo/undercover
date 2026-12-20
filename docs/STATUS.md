# Status

The claims pilot is being built from `docs/PLAN.md`. Phases 1 and 2 of 6 are done.

## Built so far

- `backend/`: FastAPI on SQLite. On first use it seeds `backend/undercover.db` from `data/`, never from `data/evals/`. Set `UNDERCOVER_DB` to use another file. The read operations are `list_claims`, `get_claim`, `get_policy`, `get_customer_history`, `list_handlers` and `get_instructions`. The agent's instructions are in `backend/instructions.md`, and the backend serves them with the policy wording.
  - A claim is `waiting`, `in_progress`, `waiting_for_sign_off` or `decided`. `start_claim`, `add_step` and `list_steps` handle the agent's work on a claim, and `record_decision` records its decision.
  - `pay_claim` refuses any payment over the $1,000 approval limit, and any payment that isn't the approved payout. A handler's `sign_off` pays an approval over the limit.
- `agent/`: still the hello-world skeleton.
- `dashboard/`: still the hello-world page.

## Commands

- `npm run dev`: start the backend on port 8000 and the dashboard on port 5173
- `npm run reset`: reset the database to the data in `data/`
- `npm run check`: run every check
