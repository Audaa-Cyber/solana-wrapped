import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

type RpcSignature = { signature: string; blockTime: number | null; err: unknown };
type EnhancedTx = {
  signature?: string; timestamp?: number; type?: string; source?: string;
  fee?: number; feePayer?: string;
  nativeTransfers?: { fromUserAccount?: string; toUserAccount?: string; amount?: number }[];
  tokenTransfers?: { fromUserAccount?: string; toUserAccount?: string; mint?: string; tokenAmount?: number }[];
};
type WrappedResult = {
  address: string; year: number; generatedAt: string; source: string;
  transactionCount: number; activeDays: number; firstActivity: string | null;
  lastActivity: string | null; monthlyActivity: number[]; busiestMonth: string | null;
  totalFeesSol: number; topActivityTypes: { name: string; count: number }[];
  frequentWallets: { address: string; interactions: number }[];
  truncated: boolean; warnings: string[];
};

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const YEAR = 2026;
const START = Date.UTC(YEAR, 0, 1) / 1000;
const END = Math.floor(Date.now() / 1000);
const MAX_ENHANCED = 2000;
const MAX_RPC_SIGNATURES = 500;
const ipBuckets = new Map<string, { count: number; resetAt: number }>();
const inFlight = new Map<string, Promise<WrappedResult>>();
const MAX_ACTIVE_ANALYSES = 3;
const MAX_WAITING_ANALYSES = 12;
let activeAnalyses = 0;
const analysisQueue: (() => void)[] = [];
const providerCooldowns = new Map<string, number>();

async function withAnalysisSlot<T>(work: () => Promise<T>): Promise<T> {
  if (activeAnalyses >= MAX_ACTIVE_ANALYSES) {
    if (analysisQueue.length >= MAX_WAITING_ANALYSES) throw new Error("The analysis queue is busy. Please try again in a moment.");
    await new Promise<void>((resolve) => analysisQueue.push(resolve));
  }
  activeAnalyses++;
  try { return await work(); }
  finally {
    activeAnalyses--;
    const next = analysisQueue.shift();
    if (next) next();
  }
}

function validAddress(value: string) {
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) return false;
  let n = 0n;
  for (const char of value) {
    const digit = alphabet.indexOf(char);
    if (digit < 0) return false;
    n = n * 58n + BigInt(digit);
  }
  let bytes = 0;
  while (n > 0n) { bytes++; n >>= 8n; }
  for (const char of value) { if (char !== "1") break; bytes++; }
  return bytes === 32;
}

function rateLimit(ip: string) {
  const now = Date.now();
  if (ipBuckets.size > 4000) {
    for (const [key, value] of ipBuckets) if (value.resetAt <= now) ipBuckets.delete(key);
  }
  const bucket = ipBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    ipBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= 12) return false;
  bucket.count++;
  return true;
}

async function requestJson(url: string, init?: RequestInit, timeout = 12_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
    if (!response.ok) {
      const error = new Error(`HTTP ${response.status}`);
      const typed = error as Error & { status?: number; retryAfter?: string | null };
      typed.status = response.status;
      typed.retryAfter = response.headers.get("retry-after");
      throw error;
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function isCoolingDown(name: string) {
  return (providerCooldowns.get(name) || 0) > Date.now();
}

function markProviderFailure(name: string, error: unknown) {
  const typed = error as { status?: number; retryAfter?: string | null };
  const status = typed?.status || 0;
  if (status === 401 || status === 403 || status === 429 || status >= 500) {
    let delay = status === 401 || status === 403 ? 10 * 60_000 : status === 429 ? 60_000 : 25_000;
    if (typed.retryAfter) {
      const seconds = Number(typed.retryAfter);
      const dateDelay = Date.parse(typed.retryAfter) - Date.now();
      if (Number.isFinite(seconds)) delay = Math.max(delay, seconds * 1000);
      else if (Number.isFinite(dateDelay) && dateDelay > 0) delay = Math.max(delay, dateDelay);
    }
    providerCooldowns.set(name, Date.now() + Math.min(delay, 10 * 60_000));
  }
}

async function fetchHeliusEnhanced(address: string): Promise<EnhancedTx[]> {
  const key = process.env.HELIUS_API_KEY;
  if (!key) throw new Error("HELIUS_API_KEY is not configured");
  const all: EnhancedTx[] = [];
  let before: string | undefined;
  for (let page = 0; page < MAX_ENHANCED / 100; page++) {
    const url = new URL(`https://api.helius.xyz/v0/addresses/${address}/transactions`);
    url.searchParams.set("api-key", key);
    url.searchParams.set("limit", "100");
    if (before) url.searchParams.set("before", before);
    const batch = await requestJson(url.toString()) as EnhancedTx[];
    if (!Array.isArray(batch) || batch.length === 0) break;
    let reachedStart = false;
    for (const tx of batch) {
      if (typeof tx.timestamp === "number" && tx.timestamp < START) { reachedStart = true; break; }
      if (typeof tx.timestamp === "number" && tx.timestamp <= END) all.push(tx);
    }
    if (reachedStart || batch.length < 100) break;
    before = batch[batch.length - 1]?.signature;
    if (!before) break;
  }
  return all;
}

function rpcProviders() {
  const providers: { name: string; url: string }[] = [];
  const envs: [string, string][] = [
    ["Helius RPC", process.env.HELIUS_RPC_URL || (process.env.HELIUS_API_KEY ? `https://mainnet.helius-rpc.com/?api-key=${process.env.HELIUS_API_KEY}` : "")],
    ["Alchemy", process.env.ALCHEMY_SOLANA_RPC_URL || ""],
    ["Chainstack", process.env.CHAINSTACK_SOLANA_RPC_URL || ""],
    ["Ankr", process.env.ANKR_SOLANA_RPC_URL || ""],
    ["GetBlock", process.env.GETBLOCK_SOLANA_RPC_URL || ""],
    ["PublicNode", process.env.PUBLICNODE_SOLANA_RPC_URL || "https://solana-rpc.publicnode.com"],
  ];
  for (const [name, url] of envs) if (url && !providers.some((p) => p.url === url)) providers.push({ name, url });
  return providers;
}

async function rpcCall(url: string, method: string, params: unknown[]) {
  const body = await requestJson(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (body.error) {
    const error = new Error(body.error.message || "RPC request failed") as Error & { status?: number };
    if (body.error.code === -32005 || /rate.?limit|too many requests/i.test(error.message)) error.status = 429;
    throw error;
  }
  return body.result;
}

async function fetchRpcTransactions(address: string, url: string) {
  const signatures: RpcSignature[] = [];
  let before: string | undefined;
  let truncated = false;
  while (signatures.length < MAX_RPC_SIGNATURES) {
    const options: Record<string, unknown> = { limit: Math.min(1000, MAX_RPC_SIGNATURES - signatures.length) };
    if (before) options.before = before;
    const batch = await rpcCall(url, "getSignaturesForAddress", [address, options]) as RpcSignature[];
    if (!Array.isArray(batch) || batch.length === 0) break;
    let reachedStart = false;
    for (const item of batch) {
      if (item.blockTime !== null && item.blockTime < START) { reachedStart = true; break; }
      if (item.blockTime !== null && item.blockTime <= END) signatures.push(item);
    }
    if (reachedStart || batch.length < 1000) break;
    before = batch[batch.length - 1]?.signature;
    if (!before) break;
  }
  if (signatures.length >= MAX_RPC_SIGNATURES) truncated = true;

  const transactions: Record<string, unknown>[] = [];
  let cursor = 0;
  let failures = 0;
  let lastError: unknown;
  let rateLimited = false;
  const workers = Array.from({ length: 8 }, async () => {
    while (cursor < signatures.length && !rateLimited) {
      const item = signatures[cursor++];
      try {
        const tx = await rpcCall(url, "getTransaction", [item.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0 }]);
        if (tx) transactions.push(tx as Record<string, unknown>);
      } catch (error) {
        failures++;
        lastError = error;
        const status = (error as { status?: number })?.status;
        if (status === 429 || (error instanceof Error && /rate.?limit|too many requests/i.test(error.message))) rateLimited = true;
      }
    }
  });
  await Promise.all(workers);
  if (rateLimited || (signatures.length > 0 && failures / signatures.length > 0.4)) {
    throw lastError instanceof Error ? lastError : new Error("RPC transaction history requests failed.");
  }
  return { transactions, truncated };
}

function aggregateEnhanced(address: string, txs: EnhancedTx[], truncated = false): WrappedResult {
  const months = Array(12).fill(0) as number[];
  const types = new Map<string, number>();
  const wallets = new Map<string, number>();
  const days = new Set<string>();
  const timestamps: number[] = [];
  let fees = 0;
  for (const tx of txs) {
    const ts = Number(tx.timestamp);
    if (!Number.isFinite(ts) || ts < START || ts > END) continue;
    timestamps.push(ts);
    const date = new Date(ts * 1000);
    months[date.getUTCMonth()]++;
    days.add(date.toISOString().slice(0, 10));
    const type = tx.type || "UNKNOWN";
    types.set(type, (types.get(type) || 0) + 1);
    fees += Number(tx.fee || 0);
    for (const transfer of tx.nativeTransfers || []) {
      const other = transfer.fromUserAccount === address
        ? transfer.toUserAccount
        : transfer.toUserAccount === address ? transfer.fromUserAccount : undefined;
      if (other && other !== address) wallets.set(other, (wallets.get(other) || 0) + 1);
    }
    for (const transfer of tx.tokenTransfers || []) {
      const other = transfer.fromUserAccount === address
        ? transfer.toUserAccount
        : transfer.toUserAccount === address ? transfer.fromUserAccount : undefined;
      if (other && other !== address) wallets.set(other, (wallets.get(other) || 0) + 1);
    }
  }
  const busiest = Math.max(...months);
  const busiestIndex = months.indexOf(busiest);
  return {
    address, year: YEAR, generatedAt: new Date().toISOString(), source: "Helius Enhanced API",
    transactionCount: timestamps.length, activeDays: days.size,
    firstActivity: timestamps.length ? new Date(Math.min(...timestamps) * 1000).toISOString() : null,
    lastActivity: timestamps.length ? new Date(Math.max(...timestamps) * 1000).toISOString() : null,
    monthlyActivity: months, busiestMonth: busiest ? MONTHS[busiestIndex] : null,
    totalFeesSol: fees / 1_000_000_000,
    topActivityTypes: [...types.entries()].sort((a,b) => b[1]-a[1]).slice(0,5).map(([name,count])=>({name,count})),
    frequentWallets: [...wallets.entries()].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([address,interactions])=>({address,interactions})),
    truncated, warnings: truncated ? ["The history reached the current scan limit. Some older activity may be missing."] : [],
  };
}

function aggregateRpc(address: string, txs: Record<string, unknown>[], truncated: boolean, provider: string): WrappedResult {
  const months = Array(12).fill(0) as number[];
  const types = new Map<string, number>();
  const days = new Set<string>();
  const timestamps: number[] = [];
  let fees = 0;
  for (const raw of txs) {
    const blockTime = Number(raw.blockTime);
    if (!Number.isFinite(blockTime) || blockTime < START || blockTime > END) continue;
    timestamps.push(blockTime);
    const date = new Date(blockTime * 1000);
    months[date.getUTCMonth()]++;
    days.add(date.toISOString().slice(0, 10));
    const meta = raw.meta as { fee?: number; err?: unknown } | null;
    fees += Number(meta?.fee || 0);
    const message = (raw.transaction as { message?: { instructions?: { program?: string; programId?: string }[] } })?.message;
    const programs = new Set((message?.instructions || []).map((i) => i.program || i.programId || "unknown"));
    for (const program of programs) types.set(program, (types.get(program) || 0) + 1);
  }
  const busiest = Math.max(...months);
  return {
    address, year: YEAR, generatedAt: new Date().toISOString(), source: provider + " RPC",
    transactionCount: timestamps.length, activeDays: days.size,
    firstActivity: timestamps.length ? new Date(Math.min(...timestamps) * 1000).toISOString() : null,
    lastActivity: timestamps.length ? new Date(Math.max(...timestamps) * 1000).toISOString() : null,
    monthlyActivity: months, busiestMonth: busiest ? MONTHS[months.indexOf(busiest)] : null,
    totalFeesSol: fees / 1_000_000_000,
    topActivityTypes: [...types.entries()].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([name,count])=>({name,count})),
    frequentWallets: [],
    truncated, warnings: [
      "Fallback RPC mode provides transaction and program activity, but not reliable counterparties or enhanced transaction labels.",
      ...(truncated ? ["The history reached the current scan limit. Some activity may be missing."] : []),
    ],
  };
}

async function analyze(address: string): Promise<WrappedResult> {
  const errors: string[] = [];
  if (process.env.HELIUS_API_KEY && !isCoolingDown("Helius Enhanced")) {
    try {
      const txs = await fetchHeliusEnhanced(address);
      return aggregateEnhanced(address, txs, txs.length >= MAX_ENHANCED);
    } catch (error) {
      markProviderFailure("Helius Enhanced", error);
      errors.push("Helius Enhanced: " + (error instanceof Error ? error.message : "unavailable"));
    }
  } else if (!process.env.HELIUS_API_KEY) {
    errors.push("Helius Enhanced: API key not configured");
  } else {
    errors.push("Helius Enhanced: temporarily cooling down after a provider error");
  }

  for (const provider of rpcProviders()) {
    if (isCoolingDown(provider.name)) {
      errors.push(provider.name + ": temporarily cooling down");
      continue;
    }
    try {
      const result = await fetchRpcTransactions(address, provider.url);
      const wrapped = aggregateRpc(address, result.transactions, result.truncated, provider.name);
      wrapped.warnings = [...errors.map((entry) => entry.split(":")[0] + " was unavailable; a fallback provider was used."), ...wrapped.warnings];
      return wrapped;
    } catch (error) {
      markProviderFailure(provider.name, error);
      errors.push(provider.name + ": " + (error instanceof Error ? error.message : "unavailable"));
    }
  }
  throw new Error("All configured Solana data providers are unavailable. Add provider credentials or try again later.");
}

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(ip)) return NextResponse.json({ error: "Too many requests. Please wait a minute and try again." }, { status: 429 });
  let body: { address?: string; refresh?: boolean };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  const address = String(body.address || "").trim();
  if (!validAddress(address)) return NextResponse.json({ error: "Enter a valid 32-byte Solana wallet address." }, { status: 400 });

  const key = address + ":" + YEAR;
  let task = inFlight.get(key);
  if (!task) {
    task = withAnalysisSlot(() => analyze(address));
    inFlight.set(key, task);
  }
  try {
    const result = await task;
    return NextResponse.json(result, { headers: { "Cache-Control": "private, max-age=0, no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Wallet analysis failed.";
    const status = message.includes("queue is busy") ? 503 : 503;
    return NextResponse.json({ error: message }, { status });
  } finally {
    if (inFlight.get(key) === task) inFlight.delete(key);
  }
}
