# Solana Wrapped 2026

An independent, privacy-conscious year-in-review for public Solana wallet activity.

## Run locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000.

## Provider configuration

Set provider URLs and keys in server-only environment variables. Never prefix these values with `NEXT_PUBLIC_`.

- `HELIUS_API_KEY`: primary enhanced transaction-history provider.
- `HELIUS_RPC_URL`: optional Helius standard RPC endpoint. If omitted, it is derived from the Helius API key.
- `ALCHEMY_SOLANA_RPC_URL`, `CHAINSTACK_SOLANA_RPC_URL`, `ANKR_SOLANA_RPC_URL`, `GETBLOCK_SOLANA_RPC_URL`: optional provider-issued RPC URLs.
- `PUBLICNODE_SOLANA_RPC_URL`: final best-effort public RPC fallback. Public endpoints can rate-limit and are not production capacity guarantees.

Helius Enhanced is attempted first; if it fails, configured standard JSON-RPC endpoints are tried in order. Standard RPC fallback results intentionally expose fewer insights than enhanced results.

## Privacy and caching

- Wallet analytics are cached in the visitor's browser using IndexedDB for 12 hours.
- No wallet analytics are written to a server database.
- The server receives only a public wallet address and returns derived public activity.
- No wallet connection, private key, or seed phrase is requested.
- Visitors can clear their browser data to remove their local cached Wrapped.

## Load protection

- The API deduplicates simultaneous analyses for the same address within one running server instance.
- A basic per-IP rate limit is applied in the API route (12 analyses per minute per IP, per running server instance).
- A bounded in-memory queue allows up to 3 active analyses and 12 waiting analyses per running server instance.
- Providers returning rate-limit or server errors are temporarily cooled down; the API respects provider `Retry-After` headers when supplied.
- RPC fallback scans are capped at 500 signatures; Helius Enhanced history is capped at 2,000 transactions per analysis.
- In-memory rate limiting, deduplication, provider cooldowns, and the queue are per server instance. For multi-instance production deployments, add a shared Redis/Upstash limiter, distributed request locks, and a durable queue.
- Provider quotas are not unlimited. Configure and load-test each endpoint before a public launch.

## Analytics included

- Transaction count and active days in 2026.
- First/last activity and monthly activity.
- Network fees paid by the wallet.
- Most common transaction types (Helius) or invoked programs (standard RPC).
- Frequent counterparties when enhanced transfer data is available.

No portfolio PnL, historical USD value, token profit, or investment performance is inferred. Those require separate historical pricing and cost-basis data.

## Current limitations

- The year window is UTC and ends at the current server time.
- Standard RPC fallback has a smaller scan cap and may not return complete history.
- PublicNode is a best-effort emergency fallback, not guaranteed high-volume infrastructure.
- Local cache is browser/device-specific and can be cleared by the user.
- For a high-traffic launch, add a shared cache/queue and test provider-specific quotas and historical-method availability.
- This repository does not include provider API keys. Configure them in local `.env.local` and your hosting platform's environment settings.
