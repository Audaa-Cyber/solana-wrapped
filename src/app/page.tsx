"use client";

import { useState, type FormEvent } from "react";
import { ArrowDownRight, ArrowUpRight, Check, ChevronRight, Copy, Sparkles, Wallet, Zap, RefreshCw, AlertTriangle } from "lucide-react";
import { getCachedResult, saveCachedResult, CACHE_TTL_MS } from "../lib/cache";
import type { WrappedResult } from "../lib/types";

const sampleWallet = "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosg8Q";
const MONTH_LABELS = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];

const chapters = [
  { eyebrow: "01 / THE YEAR IN NUMBERS", title: "You kept the network busy.", body: "A little swap here. A little mint there. You were not exactly sitting still.", stat: "1,435", label: "transactions", detail: "+18% from last year", tone: "lime" },
  { eyebrow: "02 / YOUR INNER CIRCLE", title: "You had your regulars.", body: "These are the wallets you crossed paths with the most.", stat: "03", label: "frequent connections", detail: "Your on-chain familiar faces", tone: "violet" },
  { eyebrow: "03 / YOUR SOLANA PERSONALITY", title: "The Explorer.", body: "New protocols, new corners, same curiosity. You like to see what is out there.", stat: "EXPLORER", label: "your 2026 energy", detail: "Curiosity looks good on-chain.", tone: "lime" },
];

export default function Home() {
  const [address, setAddress] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [demoOpen, setDemoOpen] = useState(false);
  const [chapter, setChapter] = useState(0);
  const [copied, setCopied] = useState(false);
  const [analysis, setAnalysis] = useState<WrappedResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [cacheLabel, setCacheLabel] = useState("");

  function isValidSolanaAddress(value: string) {
    return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value.trim());
  }

  async function runAnalysis(forceRefresh = false) {
    const wallet = address.trim();
    setNotice("");
    if (!wallet) { setError("Add a Solana wallet address first."); return; }
    if (!isValidSolanaAddress(wallet)) { setError("That address doesn't look right. Check it and try again."); return; }
    setError("");
    setLoading(true);
    let fallbackAvailable = false;
    try {
      const cached = await getCachedResult(wallet);
      if (!forceRefresh && cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
        setAnalysis(cached.result);
        setCacheLabel("Loaded from this device · " + new Date(cached.cachedAt).toLocaleString());
        setNotice("Your Wrapped was loaded from this device. No blockchain request needed.");
        return;
      }
      if (cached) { setAnalysis(cached.result); setCacheLabel("Cached on this device · " + new Date(cached.cachedAt).toLocaleString()); fallbackAvailable = true; }
      const response = await fetch("/api/analyze", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: wallet, refresh: forceRefresh }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not analyze this wallet.");
      const result = payload as WrappedResult;
      setAnalysis(result);
      const savedLocally = await saveCachedResult(wallet, result);
      setCacheLabel(savedLocally ? "Saved on this device · " + new Date().toLocaleString() : "Local browser cache unavailable");
      setNotice("Your 2026 Solana Wrapped is ready.");
    } catch (cause) {
      if (fallbackAvailable) setNotice("Could not refresh right now. Showing your last saved Wrapped.");
      else setError(cause instanceof Error ? cause.message : "Wallet analysis failed. Try again.");
    } finally { setLoading(false); }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runAnalysis();
  }

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(sampleWallet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  const activeChapter = chapters[chapter];

  return (
    <main className="site-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <header className="topbar">
        <a className="wordmark" href="#" aria-label="Solana Wrapped home">
          <span className="brand-mark"><i /><i /><i /></span>
          <span>solana <b>wrapped</b></span>
          <span className="year-pill">2026</span>
        </a>
        <div className="topbar-right">
          <span className="edition-dot" />
          <span>THE YEAR IN CHAIN</span>
        </div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> YOUR ON-CHAIN YEARBOOK</div>
          <h1>Your 2026 on<br /><span>Solana, wrapped.</span></h1>
          <p className="hero-lede">Every swap. Every mint. Every late-night transaction. Let’s see what your wallet got up to this year.</p>

          <form className="lookup-form" onSubmit={handleSubmit} noValidate>
            <label htmlFor="wallet-address">YOUR SOLANA WALLET</label>
            <div className="input-row">
              <Wallet size={18} strokeWidth={1.8} />
              <input
                id="wallet-address"
                value={address}
                onChange={(event) => { setAddress(event.target.value); setError(""); setNotice(""); setAnalysis(null); }}
                placeholder="Paste wallet address"
                autoComplete="off"
                spellCheck={false}
                aria-describedby={error ? "wallet-error" : notice ? "wallet-notice" : "wallet-hint"}
              />
              <button type="submit" className="submit-button" disabled={loading}>{loading ? <><RefreshCw size={15} className="spin" /> Analyzing wallet…</> : <>Unwrap my year <ChevronRight size={17} /></>}</button>
            </div>
            {error && <p className="form-message error" id="wallet-error">{error}</p>}
            {notice && <p className="form-message success" id="wallet-notice">{notice}</p>}
            {!error && !notice && <p className="form-hint" id="wallet-hint">Public wallet address only. No connection needed.</p>}
          </form>

          {analysis && (
            <section className="analysis-result" aria-live="polite">
              <div className="analysis-topline">
                <div><span className="eyebrow-line" /> YOUR 2026 WALLET RECAP</div>
                <button className="refresh-button" onClick={() => void runAnalysis(true)} disabled={loading}>
                  <RefreshCw size={13} className={loading ? "spin" : ""} /> Refresh
                </button>
              </div>
              <div className="analysis-stats">
                <div><strong>{analysis.transactionCount.toLocaleString()}</strong><span>TRANSACTIONS</span></div>
                <div><strong>{analysis.activeDays.toLocaleString()}</strong><span>ACTIVE DAYS</span></div>
                <div><strong>{analysis.totalFeesSol.toFixed(4)}</strong><span>FEES · SOL</span></div>
              </div>
              <div className="analysis-months">
                <div className="analysis-months-head"><span>ACTIVITY THROUGH THE YEAR</span><span>{analysis.busiestMonth ? "PEAK · " + analysis.busiestMonth.toUpperCase() : "NO ACTIVITY FOUND"}</span></div>
                <div className="analysis-bars">{analysis.monthlyActivity.map((count, index) => <div key={index} title={MONTH_LABELS[index] + ": " + count + " transactions"}><i style={{ height: Math.max(3, (count / Math.max(1, ...analysis.monthlyActivity)) * 100) + "%" }} /><small>{MONTH_LABELS[index]}</small></div>)}</div>
              </div>
              {analysis.topActivityTypes.length > 0 && <div className="analysis-types"><span>TOP ACTIVITY</span>{analysis.topActivityTypes.slice(0, 3).map((item) => <b key={item.name}>{item.name.replaceAll("_", " ").toLowerCase()} <i>{item.count}</i></b>)}</div>}
              {analysis.frequentWallets.length > 0 && <div className="analysis-counterparties"><span>YOUR INNER CIRCLE</span>{analysis.frequentWallets.slice(0, 3).map((wallet) => <div key={wallet.address}><code>{wallet.address.slice(0, 5)}…{wallet.address.slice(-5)}</code><b>{wallet.interactions} interactions</b></div>)}</div>}
              {(analysis.firstActivity || analysis.lastActivity) && <div className="analysis-dates"><span>FIRST ACTIVITY <b>{analysis.firstActivity ? new Date(analysis.firstActivity).toLocaleDateString() : "—"}</b></span><span>LATEST ACTIVITY <b>{analysis.lastActivity ? new Date(analysis.lastActivity).toLocaleDateString() : "—"}</b></span></div>}
              {analysis.warnings.length > 0 && <div className="analysis-warning"><AlertTriangle size={14} /> <span>{analysis.warnings[0]}</span></div>}
              <div className="analysis-foot"><span>{analysis.source} · {cacheLabel}</span><span>{analysis.truncated ? "PARTIAL HISTORY" : "2026 DATA"}</span></div>
            </section>
          )}

          <button className="example-link" onClick={() => { setDemoOpen(true); setChapter(0); }}>
            <span className="example-play">↗</span> See an example <span className="link-arrow">→</span>
          </button>
          <div className="privacy-note"><span className="privacy-check"><Check size={11} /></span> No login, no wallet connection, no seed phrase. Ever.</div>
        </div>

        <div className="hero-art" aria-label="Abstract Solana-inspired orbit illustration">
          <div className="orbit orbit-a" />
          <div className="orbit orbit-b" />
          <div className="orbit orbit-c" />
          <div className="orbit-core">
            <div className="core-glow" />
            <div className="sol-symbol"><span /><span /><span /></div>
            <div className="core-caption">ON-CHAIN<br />ALL YEAR</div>
          </div>
          <div className="float-chip chip-top"><span className="chip-icon">↗</span><span><b>1,435</b><small>transactions</small></span></div>
          <div className="float-chip chip-bottom"><span className="chip-icon purple">◎</span><span><b>17 protocols</b><small>explored this year</small></span></div>
          <div className="orbit-point point-one" />
          <div className="orbit-point point-two" />
          <div className="orbit-point point-three" />
          <div className="art-index">SW / 026</div>
        </div>
      </section>

      <section className="proof-strip">
        <div className="proof-item"><span className="proof-icon"><Zap size={15} /></span><span>MADE FOR SOLANA</span></div>
        <div className="proof-separator" />
        <div className="proof-item"><span className="proof-icon"><Wallet size={15} /></span><span>ANY SOLANA WALLET</span></div>
        <div className="proof-separator" />
        <div className="proof-item"><span className="proof-icon"><Sparkles size={15} /></span><span>JUST YOUR PUBLIC ACTIVITY</span></div>
      </section>

      <section className="preview-section" id="example">
        <div className="section-heading">
          <div><div className="eyebrow"><span className="eyebrow-line" /> A LITTLE SNEAK PEEK</div><h2>Here’s what your year<br />could look like.</h2></div>
          <p>Real activity. A little personality.<br />One very shareable recap.</p>
        </div>
        <div className="preview-grid">
          <div className="preview-card preview-card-dark">
            <div className="card-topline"><span>YOUR YEAR IN NUMBERS</span><span className="card-number">01 / 03</span></div>
            <div className="big-stat">1,435<span>txs</span></div>
            <p>You made moves. <span>1,435 times, actually.</span></p>
            <div className="activity-bars"><i style={{height:"28%"}}/><i style={{height:"44%"}}/><i style={{height:"36%"}}/><i style={{height:"65%"}}/><i style={{height:"52%"}}/><i style={{height:"78%"}}/><i style={{height:"48%"}}/><i style={{height:"92%"}}/><i style={{height:"70%"}}/><i style={{height:"100%"}}/><i style={{height:"62%"}}/><i style={{height:"84%"}}/></div>
            <div className="bars-labels"><span>JAN</span><span>DEC</span></div>
          </div>
          <div className="preview-card preview-card-lime">
            <div className="card-topline"><span>YOUR ON-CHAIN PERSONALITY</span><span className="card-number">03 / 03</span></div>
            <div className="personality-stamp"><span>THE</span><b>EXPLORER</b><Sparkles size={24} /></div>
            <p>Curious by nature.<br />On-chain by choice.</p>
            <div className="stamp-orbit"><span /><span /><span /></div>
          </div>
          <div className="preview-card preview-card-violet">
            <div className="card-topline"><span>YOUR INNER CIRCLE</span><span className="card-number">02 / 03</span></div>
            <div className="circle-stack"><span>7x</span><span>9q</span><span>4m</span></div>
            <div className="circle-title">Your usual suspects.</div>
            <p>Three wallets kept<br />showing up.</p>
            <div className="circle-foot">3 FREQUENT CONNECTIONS</div>
          </div>
        </div>
        <div className="preview-disclaimer">EXAMPLE DATA FOR PREVIEW PURPOSES ONLY</div>
      </section>

      <section className="bottom-cta">
        <div className="bottom-orb"><div className="sol-symbol"><span /><span /><span /></div></div>
        <div><div className="eyebrow"><span className="eyebrow-line" /> YOUR YEAR IS WAITING</div><h2>Go on. Take a look<br />at your 2026.</h2></div>
        <button className="bottom-button" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>Unwrap your year <ArrowUpRight size={18} /></button>
      </section>

      <footer className="footer">
        <a className="wordmark footer-brand" href="#"><span className="brand-mark"><i /><i /><i /></span><span>solana <b>wrapped</b></span></a>
        <p>Made for the people who make Solana move.</p>
        <span className="footer-note">AN INDEPENDENT COMMUNITY PROJECT · NOT AFFILIATED WITH SOLANA</span>
      </footer>

      {demoOpen && (
        <div className="demo-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDemoOpen(false); }}>
          <section className="demo-modal" role="dialog" aria-modal="true" aria-labelledby="demo-title">
            <div className="demo-modal-head"><span>THE 2026 RECAP / EXAMPLE</span><button onClick={() => setDemoOpen(false)} aria-label="Close example">×</button></div>
            <div className="demo-progress">{chapters.map((item, index) => <button key={item.eyebrow} aria-label={`Show chapter ${index + 1}`} className={index === chapter ? "active" : ""} onClick={() => setChapter(index)} />)}</div>
            <div className={`demo-content ${activeChapter.tone}`}>
              <span className="demo-eyebrow">{activeChapter.eyebrow}</span>
              <h2 id="demo-title">{activeChapter.title}</h2>
              <p>{activeChapter.body}</p>
              <div className="demo-stat">{activeChapter.stat}</div>
              <div className="demo-label">{activeChapter.label}</div>
              <div className="demo-detail">{activeChapter.detail}</div>
            </div>
            <div className="demo-modal-foot"><button className="copy-demo" onClick={copyAddress}>{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? "Copied example address" : "Copy example address"}</button><div className="demo-controls"><span>{chapter + 1} / {chapters.length}</span><button onClick={() => setChapter((chapter + 1) % chapters.length)} aria-label="Next chapter"><ArrowDownRight size={18} /></button></div></div>
          </section>
        </div>
      )}
    </main>
  );
}