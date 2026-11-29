# Local platform integration gate

Run `node scripts/platform-smoke.mjs` on Linux with Node 22 and npm registry access. Uses the Wrangler version specified by the audited upstream starter, pinned at 4.113.0. The GitHub workflow uses ephemeral local workerd, no Cloudflare account, remote bindings or deployment. This is an initial platform smoke gate, not a reproducible locked dependency tree: the CLI's transitive dependencies are not locked in this repo yet. Do not promote to production until resolved dependencies are reviewed and locked.

The smoke test verifies unauthorized access, method restrictions, a fixture scan, SQLite persistence across a complete runtime restart, cooldown, and alarm configuration enable/disable. It does not wait an hour to observe alarm delivery, test live data, load test, or validate production security. Actual timed alarm and recovery tests remain pending.

References: https://developers.cloudflare.com/workers/local-development/ and https://developers.cloudflare.com/workers/local-development/local-data/.
