# UC-05 / UC-06 exploration (29 Nov 2026)

Exploratory browser run of the create screen (`/requisition/create/`) and the resubmit screen (`/requisition/<pk>/update/`) **before** the use cases were specified, on the seeded data (`scripts/team/seed_team.py`).
Every planned flow was driven once in Chromium; `results.json` holds, per flow, the message shown and the persisted requisition (status, lines, stock, outward transactions, notifications) read back with `tests/team/e2e/helpers/db_state.py`. The screenshots are named after the flow (`UC05-main-…`, `UC06-E1-…`).
These observations are the basis of the UC-05 / UC-06 specifications in `docs/15_use_cases.md`.
