# Isolated GPT staging release

Release branch: release/gpt-staging. Do not deploy main or other contributors' branches. Staging hosts fixture scans and owner-authorized imports only; live sources and email ingestion stay disabled, and no purchase/bid is permitted.

Cloudflare Workers Builds: create/select Worker named deal-hunter-ai, connect Agaslez/deal-hunter-ai, set Settings > Build > Branch control production branch to release/gpt-staging, disable preview builds from other branches to avoid cross-track interference. Root directory /, Build command npm run release:check, Deploy command npx --yes wrangler@4.113.0 deploy. This is the isolated GPT evaluation environment, not authorization for a production release. Never put Cloudflare credentials or AGENT_TOKEN into the repository. Provision AGENT_TOKEN as a Worker secret before private API acceptance. Without it, API fails closed. No domain purchase or paid plan.

GitHub preflight runs tests and Wrangler dry-run packaging, not deployment. Actual Cloudflare deployment requires the dashboard setup to be saved, branch confirmed, and a successful Cloudflare build check. Verify deployed URL /health, unauthorized API returns 401, and authorized physical iPhone flow before evaluation. Git integration does not give GitHub agents access to Cloudflare account settings. No assumption that a Worker exists.

Official docs: https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/ and https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/
