# GPT release acceptance policy — owner requirement (2026-11-29)

No feature may be called production-ready solely because code exists, a deployment succeeds, or a progress estimate reaches 100%.

For every feature maintain: scope and acceptance criteria; implementation commit; positive, negative and boundary tests where applicable; CI run and exact job evidence; real deployed integration evidence; physical-device owner smoke where relevant; known limitations and final verdict.

Statuses:
- NOT_IMPLEMENTED: no code.
- IMPLEMENTED: code exists, not fully verified.
- CI_PASS: applicable automated tests passed at exact revision.
- STAGING_VERIFIED: deployed behavior verified with relevant integration tests; synthetic data does not prove live functionality.
- BLOCKED: missing evidence, failing test, external dependency or unresolved safety/security issue.
- PRODUCTION_ACCEPTED: all applicable evidence is green, real-world acceptance criteria met, no unresolved release blocker, explicit owner acceptance. No implied acceptance.

Marketplace acceptance specifically requires authorized real source, actual listing links, observed timestamps, price/currency and sale type, condition evidence distinguished from physical verification, requested distance filter, deduplication, stale/unavailable handling, and proof of automatic operation and notifications where claimed. Unknown data must remain unknown; zero price must not be inferred. No paid services without owner approval.

Every release must preserve authentication, private data and owner secrets. Never publish secrets or personal search data in public evidence. Do not alter Claude branches or main.

Current overall verdict: NOT PRODUCTION_ACCEPTED. Existing CI and owner login evidence demonstrate staging features, not live marketplace readiness. Progress percentages are estimates only. Record feature-specific evidence before advancing any acceptance status.
