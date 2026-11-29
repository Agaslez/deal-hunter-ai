# Delivery plan

Objective: an event-driven marketplace monitor that prioritizes actionable offers; infrastructure budget target CHF 0 within verified free quotas. No paid API by default. Start with one runtime and modular providers, not multiple LLM agents.

| Milestone | Output | Gate |
|---|---|---|
| M0 | Source audit, tested scoring core, public repo hygiene | Unit tests; explicit source status |
| M1 | Typed provider contract, normalized schema, fixture ingestion and ranking | Offline tests for invalid/unknown fields, retries and partial failures |
| M2 | Cloudflare Agents SDK, SQLite storage, scheduler and idempotent price-change events | Local Workers tests, restart persistence, quota guard, authentication, lockfile |
| M3 | One permitted real data feed per provider; initially Kleinanzeigen and Ricardo | Official access documentation and live smoke test, report limitations |
| M4 | Mobile-first private dashboard, filters, direct listing links, configured notifications | iPhone smoke, duplicate notification tests, no public personal data |
| M5 | Optional Workers AI classification/valuation, only for uncertain cases | Evidence-backed benchmark, prompt-injection tests, cost ceiling |
| M6 | Production review and optional owner-approved deploy | All tests green, no secrets, rollback procedure, verified free tier |

Architecture: source adapter -> normalized offer -> SQLite observation history -> deterministic ranking -> private inbox/notification. Include original currency, FX source/time, fixed price vs auction, publication vs observation time, location precision, availability, listing link, benchmark provenance, pickup and cross-border costs. Treat missing values as unknown; exclude stale and unverified results from high-confidence scores. Price-change events must survive restarts. Prefer event-driven authorized feeds to repeated browser polling.

Immediate Codex task: M1 only. Do not deploy. No live scraping. Produce a draft PR with tests, a clear schema and fixtures, no personal information, and an explicit provider status matrix. Keep M2+ separate. Existing bootstrap is not production-ready.
