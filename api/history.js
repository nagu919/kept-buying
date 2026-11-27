// GET /api/history?symbol=NVDA&from=2020-10-01  →  daily prices as JSON (see lib/prices.js)
import { getPrices } from "../lib/prices.js";

export default async function handler(req, res) {
  const q = req.query || Object.fromEntries(new URL(req.url, "http://x").searchParams);
  let status = 200, body, cache = 900;
  try {
    body = await getPrices(q.symbol, q.from);
  } catch (e) {
    status = e.status || 502;
    body = { error: e.status ? e.message : "Couldn't reach the price source. Try again in a minute." };
    cache = status === 404 ? 300 : 0;
  }
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", cache ? `public, s-maxage=${cache}, stale-while-revalidate=86400` : "no-store");
  res.end(JSON.stringify(body));
}
