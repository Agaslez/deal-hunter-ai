# Deployment and live-source onboarding (not production approval)

M4 browser gate passed on 44c50b2: local Worker + WebKit/Chromium. This branch adds an email ingress candidate with upstream PostalMime 4.2.1 (MIT-0, zero production dependencies; https://github.com/postalsys/postal-mime/tree/v4.2.1). No credentials, sender addresses or real messages in the public repo. CI install is pinned at top level, lockfile and dependency audit still required. No deployment, DNS or forwarding changes made.

## Owner prerequisites

1. Cloudflare account on Workers Free with a workers.dev subdomain. Connect this GitHub repo in Workers & Pages only after code review and selection of the GPT release branch. Native Workers Builds can generate its own token; alternatively use scoped Workers edit token and account ID in GitHub Actions secrets, never chat or source code. https://developers.cloudflare.com/workers/ci-cd/builds/configuration/
2. Set a random private AGENT_TOKEN (>=32 characters) as a Worker secret. Keep it off screenshots and public issue text. Do not enable live imports until tested.
3. For automatic alerts, a dedicated address on a domain controlled by the owner and configured with Cloudflare Email Routing. Do not migrate existing MX records without explicit approval. Create saved searches at each marketplace; obtain user consent to route ONLY these alerts. Configure ALERT_RECIPIENT, ALERT_SENDER_DOMAINS (exact verified DMARC From domains) and ALERT_EMAIL_ENABLED=true as private Worker variables after private smoke test. No default sender addresses are assumed. The handler checks Cloudflare-authenticated DMARC alignment, recipient, limits and parses MIME; direct links are imported only. https://developers.cloudflare.com/email-service/api/route-emails/email-handler/
4. Test a real authorized alert privately. Redirect-only links, different sender domains, daily alert batching or missing price/availability can limit results. Do not bypass those limitations. Direct links are candidates, not live-verified offers.

## Release blockers

Real mail transport, live-market price/availability verification and ranking, push delivery, rate/abuse limits, dependency lock/audit, timed-alarm recovery test, performance measurement, physical iPhone and owner acceptance. No final production claim. Tests use synthetic messages. No paid plan required by design; verify current quotas and stop if they require upgrades.
