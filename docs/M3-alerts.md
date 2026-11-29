# M3 candidate ingestion (not a live marketplace connector)

Kleinanzeigen officially supports saved-search email notifications and restricts automated collection without express written consent:
https://hilfe.kleinanzeigen.de/hc/de/articles/17102975598492
https://themen.kleinanzeigen.de/nutzungsbedingungen/

Ricardo's saved searches send daily email:
https://help.ricardo.ch/hc/de/articles/115000389585-Wie-kann-ich-eine-Suche-speichern
Its historical partner search API is documented but third parties report discontinuation in September 2026:
https://help.ricardo.ch/hc/fr/articles/115002971329-How-to-perform-a-simple-search
https://peleides.io/schnittstellen/ricardo-schnittstelle/
No confirmed current buyer API access; do not implement against assumed credentials.

Authenticated POST /api/alerts/import (text/plain, <=64 KiB) accepts owner-authorized text and extracts direct canonical listing URLs only. GET /api/alerts returns unverified candidates separately from fixture-ranked offers. POST /api/alerts/clear deletes them. No raw messages, redirect resolution, browsing, guessing prices, seller outreach or buying. The direct URL patterns are tested against synthetic examples only; real email format still requires a private opt-in smoke test.

Preferred event-driven transport: Cloudflare Email Routing into a Worker using a domain controlled by the owner, with dedicated inbox and verified routing; https://developers.cloudflare.com/email-service/get-started/route-emails/. Incoming routing is free under applicable limits; domain ownership/configuration is a prerequisite. Do not change DNS or forward the owner's email without authorization. MIME parsing, authenticated sender checks, retention scheduling, live smoke tests and notifications remain unimplemented. No actual marketplace data ingested in CI.
