# Upstream reuse audit — 2026-11-29

Prefer maintained upstream modules over bespoke replacements, subject to license, security, platform permissions, reproducible dependency locks and measured benefit. Public repository does not itself grant a license to copy code.

| Upstream | Verified license | Decision |
|---|---|---|
| [cloudflare/agents](https://github.com/cloudflare/agents/tree/30d843b10a3697eb8b07821d5ea7e0aedb574f4c) | MIT | Adopt scheduling, lifecycle, state and documented Web Push where useful; keep existing tested domain and authorization boundary. |
| [cloudflare/agents-starter](https://github.com/cloudflare/agents-starter/tree/4ea6a72cbabe2b62a66294214361ac106b4a247e) | MIT | Reuse the official runtime setup and targeted UI patterns; do not import the entire chat app. Upstream package specifies agents ^0.17.4 and wrangler ^4.113.0; verify actual published versions and pin exact resolved versions with a lockfile before use. |
| [hummat/deal-finder](https://github.com/hummat/deal-finder) | MIT | Architecture reference only. Scraping access not authorized for our app; no code imported. Python stack is unnecessary in current Worker architecture. |
| [nveedee/ricardo-bot](https://github.com/nveedee/ricardo-bot) | No license detected | Do not copy or deploy. HTML retrieval pattern is not evidence of authorized access. |
| [oldmoldycake/Snagr](https://github.com/oldmoldycake/Snagr) | AGPL-3.0 | Reference feature design only. Do not incorporate code without review of AGPL obligations and owner approval. Different hosting stack. |

Next gate: resolve SDK and Wrangler using npm in CI; lock exact versions, audit transitive dependencies and preserve required upstream notices. Test actual local workerd, durable SQLite and alarm recovery, auth bypass resistance, then compare against the native runtime before adoption. For iPhone notifications, start from [official Web Push guide](https://github.com/cloudflare/agents/blob/30d843b10a3697eb8b07821d5ea7e0aedb574f4c/docs/agents/push-notifications.md), with explicit opt-in and authenticated subscription endpoints. No vendor or paid service by default.

No third-party source code imported by this audit. No marketplace permission or live access established. Do not treat open-source license as authorization to collect data from third-party platforms.
