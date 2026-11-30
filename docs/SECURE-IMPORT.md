# Structured connector ingestion

The existing `POST /api/bridge/alerts` endpoint now also accepts a versioned connector envelope. Legacy link-only Gmail ingestion remains supported with `ALERT_INGEST_TOKEN`. No public read API exposes listings, locations, saved filters or credentials.

## Authority

Only the owner credential authorizes administrative and private read APIs. The new Ed25519 credential signs structured imports only. Verification material in `src/runtime/ingest-key.js` is public; the corresponding private key is stored separately in the owner's private account and never committed. No existing Cloudflare secret was retrieved. `INGEST_PUBLIC_KEY` overrides the compiled verifier. Set it to an empty string to revoke signed ingestion immediately. Rotate by generating a fresh key and replacing the verifier, then revoke the old key. Deployments retain owner secrets through `--keep-vars`.

The signed message is UTF-8 `deal-hunter-ingest-v1`, `POST`, `/api/bridge/alerts`, timestamp in milliseconds, nonce, and exact JSON request body, separated by newlines. Signature: Ed25519, base64url without padding. Headers: `x-ingest-timestamp`, `x-ingest-nonce`, `x-ingest-signature`. Timestamp tolerance: five minutes. Nonce must equal batchId. Each batch ID is unique; reusing it with another payload is rejected. Idempotent retries return the original receipt without changing observations or consuming another import slot. Receipts persist 30 days. New batches are limited transactionally to 30/hour in the Durable Object.

```json
{"schemaVersion":1,"batchId":"synthetic-batch-0001","observedAt":"2026-11-29T12:00:00Z","sourceStatus":"ok","records":[]}
```

At most 100 records, 64 KiB request bytes; observedAt cannot be in the future or more than a day old. Only direct HTTPS listing URLs from the known portal are accepted. Images are restricted to the portal's image host. The import never fetches listing URLs or images server-side. Text is treated as evidence, never instructions, and rendered with textContent. SQL uses bound parameters.

The adapter intentionally records unknown availability and unknown publication dates. `source_observed` confirms a report from the authorized importer, not that the item is still for sale or its condition was independently verified. Price of 1 EUR is flagged as potentially symbolic. Exchange/donation language prevents classification as a confirmed free gift. Product-type classification rejects capsule/pod machines, moka pots and standalone parts. Missing coordinates do not match a radius filter. No FX or profit estimate is invented.

## Storage

The existing inbox tables are reused; no second listing repository is created. Schema migration 2 adds batch receipts, significant-change history, saved listings and private configuration. A single transaction writes the complete batch, history, receipt, rate counter and aggregate telemetry. source + listing ID remains unique. Older observations cannot overwrite newer records. Connector listings are retained until explicit owner deletion; legacy inbox TTL does not delete them. There is no automatic age-based deletion of current listings or history. A future retention policy must be explicitly configured and reviewed before deleting existing data. No disappearance from a search is interpreted as sold.

## Execution boundary

`scripts/import-connector.mjs PRIVATE_KEY_FILE INPUT_JSON` sends a bounded signed HTTPS request. It prints counts and a batch receipt only; it never prints credential contents or listings. Input can be the envelope above or a connector listings array. Keep both files outside the public checkout. Retry uses the same batch ID and request bytes, at most three attempts. An empty successful search and a failed search can be reported without fake records (`sourceStatus: "ok"` or `"failed"`, respectively).

A manual or inline ChatGPT automation execution does not establish unattended execution. GATE 10 and notification delivery remain UNVERIFIED until an independent scheduled run and actual delivery have evidence. A scheduled runner needs both the authorized Kleinanzeigen tool and an executor capable of signed HTTPS requests. If either is unavailable, report BLOCKED; never fall back to scraping or publishing private data in GitHub. The worker itself has no standalone Kleinanzeigen API credential.

## Rollback

Revoke signed ingestion with `INGEST_PUBLIC_KEY=""` or remove its public verifier in a subsequent commit. The owner login token and Gmail credential are unaffected. Roll back the Worker deployment if needed; no existing table or user record is dropped by this migration. New tables can remain harmlessly present.

Connector interpretation can broaden a query to unrelated household appliances or turn exclusions into literal keywords. A zero-result response is not proof that no matching items exist. The consumer independently rejects wrong product types; it never treats the source total as an imported count. A bounded retry after a source 429 succeeded during the production test. Published importer totals and replay receipts contain no listing data. New responses include notifyCount; replayed batches have notifyCount=0. An empty search or error event does not advance lastImportAt. Notification delivery is still unverified, and suppression on a replay favors avoiding duplicates over guaranteed delivery after an interrupted notification step.

## Private runner transport

Run the scripts on a managed executor which can use the authorized source connector, read its own signing files privately, and reach the fixed Worker origin over HTTPS. Use Node 24.14+ with built-in environment proxy support in proxy-managed environments. Keep the provider's proxy and CA settings. Do not copy proxy credentials, set a custom resolver, disable TLS verification or forward signed requests to another host. Fetch the scripts and their relative imports together from a reviewed commit. A resolver-only preflight can fail even when the executor's HTTPS transport works.

For a read-only authenticated probe use `node scripts/guide-runner.mjs PRIVATE_RUNNER_KEY --check`. This validates the context response and prints only HTTP status and a boolean. For normal operation omit `--check` and direct private context into a mode-0600 temporary file. A successful probe confirms this executor can read context. Scheduled execution requires a separately recorded run with the same capabilities and evidence of the actual operation.

For a remote private MCP connector, use Streamable HTTP over HTTPS with OAuth and tool-specific scopes for context, reply and import. Bind access tokens to the MCP resource, validate issuer and expiry, and keep owner administration outside the tool set. The signed bridge is an HTTPS application API. Connecting it as MCP requires a protocol adapter and configured identity provider. Never give the MCP client the owner token or a signing file.
