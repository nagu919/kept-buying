// GET /api/history?symbol=NVDA&from=2020-10-01
// Returns daily prices for one ticker from Yahoo Finance:
// { symbol, name, currency, dates: ["2020-10-01", ...], close: [...], adj: [...] }
// `close` is split-adjusted; `adj` is also dividend-adjusted (dividends reinvested).

const SYMBOL_RE = /^[A-Za-z0-9.\-^=]{1,15}$/;
const HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"];

function send(res, status, body, cacheSeconds) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader(
    "Cache-Control",
    cacheSeconds ? `public, s-maxage=${cacheSeconds}, stale-while-revalidate=86400` : "no-store"
  );
  res.end(JSON.stringify(body));
}

async function fetchYahoo(symbol, period1) {
  const period2 = Math.floor(Date.now() / 1000) + 86400;
  let lastErr;
  for (const host of HOSTS) {
    const url =
      `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}` +
      `?period1=${period1}&period2=${period2}&interval=1d&events=div%2Csplits&includeAdjustedClose=true`;
    try {
      const r = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; dca-calculator/1.0)", Accept: "application/json" },
      });
      const j = await r.json().catch(() => null);
      if (j && j.chart) return j.chart;
      lastErr = new Error(`Yahoo returned HTTP ${r.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("Price source unavailable");
}

module.exports = async function handler(req, res) {
  const q = req.query || Object.fromEntries(new URL(req.url, "http://x").searchParams);
  const symbol = String(q.symbol || "").trim().toUpperCase();
  const from = String(q.from || "");

  if (!SYMBOL_RE.test(symbol)) return send(res, 400, { error: "Enter a valid ticker, like NVDA or SPY." });
  const fromMs = Date.parse(from);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || isNaN(fromMs)) return send(res, 400, { error: "Start date must look like 2020-10-01." });

  try {
    // Start a few days early so the first buy has a trading day to land on.
    const chart = await fetchYahoo(symbol, Math.floor(fromMs / 1000) - 7 * 86400);
    const result = chart.result && chart.result[0];
    if (!result || !result.timestamp || !result.timestamp.length) {
      const msg = chart.error && chart.error.description;
      return send(res, 404, { error: msg && /not found|No data/i.test(msg) ? `No ticker called ${symbol}.` : `No price history for ${symbol}.` }, 300);
    }
    const meta = result.meta || {};
    const tz = meta.gmtoffset || 0;
    const quote = (result.indicators.quote || [])[0] || {};
    const adjArr = ((result.indicators.adjclose || [])[0] || {}).adjclose || [];
    const dates = [], close = [], adj = [];
    result.timestamp.forEach((t, i) => {
      const c = quote.close && quote.close[i];
      if (c == null) return;
      const a = adjArr[i] == null ? c : adjArr[i];
      dates.push(new Date((t + tz) * 1000).toISOString().slice(0, 10));
      close.push(+c.toFixed(4));
      adj.push(+a.toFixed(4));
    });
    // Use the live price for today's value when Yahoo has one.
    if (meta.regularMarketPrice && dates.length) {
      const last = close.length - 1;
      const ratio = adj[last] / close[last];
      close[last] = meta.regularMarketPrice;
      adj[last] = +(meta.regularMarketPrice * ratio).toFixed(4);
    }
    send(res, 200, {
      symbol: meta.symbol || symbol,
      name: meta.longName || meta.shortName || symbol,
      currency: meta.currency || "USD",
      dates, close, adj,
    }, 900);
  } catch (e) {
    send(res, 502, { error: "Couldn't reach the price source. Try again in a minute." });
  }
};
