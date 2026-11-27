// Shared dollar-cost-averaging math. Used by the page (browser) and by the
// preview-image function (api/og.js), so both always show the same numbers.

export const usd = (n, d = 0) =>
  (n < 0 ? "-" : "") + "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
export const pct = (n) => (n >= 0 ? "+" : "") + (n * 100).toFixed(1) + "%";
export const fmtMonth = (iso) =>
  new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
export const fmtDay = (iso) =>
  new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
export const FREQS = ["daily", "weekly", "monthly"];
export const perLabel = (f) => ({ daily: "a day", weekly: "a week" })[f] || "a month";
export const freqName = (f) => ({ daily: "Daily", weekly: "Weekly" })[f] || "Monthly";

// Reads the shareable query string (?t=NVDA,SPY&start=2020-10-01&freq=monthly&amt=500&div=0).
export function parseParams(search) {
  const q = new URLSearchParams(search), p = {};
  if (q.get("t")) p.tickers = [...new Set(q.get("t").toUpperCase().split(/[\s,]+/).filter((s) => /^[A-Z0-9.\-^=]{1,15}$/.test(s)))].slice(0, 5);
  if (/^\d{4}-\d{2}-\d{2}$/.test(q.get("start") || "")) p.start = q.get("start");
  if (+q.get("amt") > 0) p.amount = +q.get("amt");
  if (FREQS.includes(q.get("freq"))) p.freq = q.get("freq");
  else if (q.get("freq") === "both") p.freq = "monthly"; // older links compared weekly and monthly
  if (q.has("div")) p.reinvest = q.get("div") !== "0";
  return p;
}

// Scheduled dates: every 7 days, or the same day each month (clamped to month end).
// Daily plans don't use this: they buy on every trading day (see simulate).
export function schedule(start, freq, endISO) {
  const out = [];
  const [y, m, d] = start.split("-").map(Number);
  for (let i = 0; ; i++) {
    let dt;
    if (freq === "weekly") dt = new Date(Date.UTC(y, m - 1, d + 7 * i));
    else {
      const last = new Date(Date.UTC(y, m + i, 0)).getUTCDate();
      dt = new Date(Date.UTC(y, m - 1 + i, Math.min(d, last)));
    }
    const iso = dt.toISOString().slice(0, 10);
    if (iso > endISO) break;
    out.push(iso);
  }
  return out;
}

// Annualized return for irregular cash flows (money-weighted).
export function xirr(flows) {
  const t0 = Date.parse(flows[0].date);
  const npv = (r) => flows.reduce((s, f) => s + f.amt / Math.pow(1 + r, (Date.parse(f.date) - t0) / 31557600000), 0);
  let lo = -0.9999, hi = 10;
  if (npv(lo) * npv(hi) > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (npv(lo) * npv(mid) <= 0) hi = mid; else lo = mid;
  }
  return (lo + hi) / 2;
}

// hist: { symbol, name, dates[], close[], adj[] } from /api/history.
// Each buy happens at the close of the first trading day on or after its scheduled date.
export function simulate(hist, start, freq, amount, reinvest) {
  const price = reinvest ? hist.adj : hist.close;
  const dates = hist.dates;
  const sched = freq === "daily" ? dates.filter((d) => d >= start) : schedule(start, freq, dates[dates.length - 1]);
  let j = 0, shares = 0, invested = 0, buys = 0;
  const flows = [];
  const buyAt = new Map();
  for (const s of sched) {
    while (j < dates.length && dates[j] < s) j++;
    if (j >= dates.length) break;
    buyAt.set(j, (buyAt.get(j) || 0) + 1);
    flows.push({ date: dates[j], amt: -amount });
  }
  const series = [];
  let first = -1;
  for (let i = 0; i < dates.length; i++) {
    const n = buyAt.get(i);
    if (n) { shares += (amount * n) / price[i]; invested += amount * n; buys += n; if (first < 0) first = i; }
    if (first >= 0) series.push({ date: dates[i], value: shares * price[i], invested });
  }
  const last = dates.length - 1;
  const value = shares * price[last];
  flows.push({ date: dates[last], amt: value });
  return {
    symbol: hist.symbol, name: hist.name, freq, amount, buys, invested, value, shares,
    gain: value - invested, ret: invested ? value / invested - 1 : 0,
    annual: buys > 1 ? xirr(flows) : null,
    avgCost: shares ? (invested / shares) * (reinvest ? hist.close[last] / hist.adj[last] : 1) : 0,
    price: hist.close[last], asOf: dates[last], firstBuy: first >= 0 ? dates[first] : null, series,
  };
}
