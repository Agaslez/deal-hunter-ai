# Mobile dashboard foundation

Responsive zero-dependency dashboard served by the same Worker. Owner token lives in page memory only; logout and pagehide clear it and all displayed private records. Public assets contain no private data; same-origin authenticated API remains mandatory. The UI exposes imported direct links separately from synthetic ranking and includes import, filter, refresh, clear and fixture-scheduler controls. No external scripts or HTML injection; CSP denies inline scripts and framing.

Current limitations: no automatic email delivery, live valuation, installable PWA or push notifications. No actual iPhone/browser E2E performed yet: Node tests check assets and policy; workerd smoke verifies HTTP routes. Browser interaction, accessibility, mobile layout and auth lifecycle require real browser smoke before production. Manual owner-authorized input only. Do not publish tokens or real alert payloads.
