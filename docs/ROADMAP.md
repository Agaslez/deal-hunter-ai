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

## Delivery priorities after the first autonomous Kleinanzeigen import

The fixture runtime, signed connector and private PWA exist. One independently scheduled Work Mode run completed profile read, source search and a confirmed import. Repeatability on the hourly schedule and delivery on a physical phone still require evidence. Keep real offers, profiles, receipts and task identifiers outside this public repository.

| Priority | Gap | Acceptance evidence |
|---|---|---|
| P0 | Monitor the hourly job from the private dashboard. The current automation status defaults to UNVERIFIED. | Correlate scheduled execution with a signed receipt and age. Distinguish failure, successful empty search, partial source coverage and missed run. Show stale status after missed expected runs. |
| P0 | Finish delivery after a partially successful run. Current receipts contain counts and replay suppresses notifications. | Persist per-listing delivery state. Interrupt after import, resume, verify new listings arrive once on an opted-in iPhone and unchanged items stay quiet. |
| P1 | Private saved searches by product, price, currency and location. The guide currently fixes the product to coffee machines. | Exercise two independent profiles, unknown location and price, border locations and source radius mismatch. Persist the actual criteria used. |
| P1 | Measure false positives and false negatives before expanding categories. | Use synthetic labeled machine, part, wanted and bundle cases. Track results returned, rejected by reason and accepted. |
| P1 | Turn history into a price-drop view. | Report prior and current asking price in the same currency for the same listing; handle symbolic prices, relisting, auctions and unavailable evidence. |
| P1 | Ricardo access and resale economics. | Validate an authorized Ricardo alert end to end. Keep asking prices separate from realized sale evidence; include round-trip pickup, repair, fees, FX date and uncertainty in any margin. |
| P2 | Expand to kitchen appliances, then vehicles. | Define a category-specific model and benchmark per vertical. Require stronger condition and cost evidence before displaying vehicle profit. |
| Release | Verify recovery of state and operating costs. | Restore a synthetic SQLite backup in isolation, rehearse key rotation and rollback, and record quota consumption across normal and failed runs. |

### Product references and reuse

- [Kleinanzeigen saved searches](https://hilfe.kleinanzeigen.de/hc/de/articles/17102975598492) provide new-result alerts. Our acceptance criterion adds the match reason, distance confidence and repeat-delivery behavior.
- [Ricardo saved searches](https://help.ricardo.ch/hc/de/articles/115000389585) and [watchlist reminders](https://help.ricardo.ch/hc/en-ch/articles/115000380669) provide separate search and item workflows. Preserve that distinction for auctions.
- [Keepa](https://keepa.com/) offers Amazon price history and drop alerts. Use the interaction pattern with our own observed asking-price history. Sales comparables need separate provenance.
- [entities](https://github.com/fb55/entities), BSD-2-Clause, provides strict HTML character-reference decoding in the ingestion adapter. Render decoded seller text as text. Source acquisition stays with authorized connectors.
- Project-local agent skills come from vercel-labs/skills at 281623211e5a315d8c60dc08bf5cd911c1d8fd46 and cloudflare/skills at ff191de7d903788eceaf516a514ae7d3b56b924a. They support discovery and Worker reviews in compatible repo-aware agents.
