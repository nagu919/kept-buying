// Serves the page at "/" with preview tags that match the shared link, so a post of
// /?t=NVDA&start=2020-10-01&freq=monthly&amt=500 shows that result's own preview card.
import { readFileSync } from "node:fs";
import { parseParams, usd, fmtMonth, perLabel } from "../public/dca.js";

let template;
try {
  template = readFileSync(new URL("../public/app.html", import.meta.url), "utf8");
} catch {
  template = null; // fetched from the static site below
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export default async function handler(req, res) {
  const url = new URL(req.url, "http://x");
  const proto = String(req.headers["x-forwarded-proto"] || "https").split(",")[0];
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "kept-buying.vercel.app");
  const origin = `${proto}://${host}`;

  let html = template;
  if (!html) {
    const r = await fetch(`${origin}/app.html`);
    html = await r.text();
  }

  const p = parseParams(url.search);
  let title = "What if you'd kept buying?";
  let desc = "Pick a stock, a start date and an amount. See what buying every week or month would be worth today.";
  let image = `${origin}/api/og`;
  if (p.tickers && p.tickers.length && p.start) {
    const amt = p.amount || 500;
    const freq = p.freq === "weekly" ? "weekly" : "monthly";
    const names = p.tickers.length > 1 ? p.tickers.slice(0, -1).join(", ") + " or " + p.tickers.at(-1) : p.tickers[0];
    title = `${usd(amt)} ${perLabel(freq)} into ${names} since ${fmtMonth(p.start)}`;
    desc = p.freq === "both"
      ? "Weekly vs monthly buying, compared. See what it would be worth today."
      : "See what it would be worth today, and try your own stock and start date.";
    const q = new URLSearchParams({ t: p.tickers.join(","), start: p.start, freq: p.freq || "monthly", amt: String(amt) });
    if (p.reinvest === false) q.set("div", "0");
    image = `${origin}/api/og?${q}`;
  }
  const pageUrl = origin + url.pathname + url.search;
  const block = [
    `<title>${esc(title === "What if you'd kept buying?" ? "Kept Buying" : title + " · Kept Buying")}</title>`,
    `<meta name="description" content="${esc(desc)}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${esc(pageUrl)}">`,
    `<meta property="og:image" content="${esc(image)}">`,
    `<meta name="twitter:image" content="${esc(image)}">`,
  ].join("\n");
  html = html.replace(/<!--og-->[\s\S]*?<!--\/og-->/, block);

  res.statusCode = 200;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400");
  res.end(html);
}
