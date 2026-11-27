// Fetches daily prices for one ticker from Yahoo Finance.
// Returns { symbol, name, currency, dates: ["2020-10-01", ...], close: [...], adj: [...] }
// `close` is split-adjusted; `adj` is also dividend-adjusted (dividends reinvested).
// Throws an Error with .status (400, 404 or 502) and a message safe to show visitors.

export const SYMBOL_RE = /^[A-Za-z0-9.\-^=]{1,15}$/;
const HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"];

function fail(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

async function fetchChart(symbol, period1) {
  const period2 = Math.floor(Date.now() / 1000) + 86400;
  for (const host of HOSTS) {
    const url =
      `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}` +
      `?period1=${period1}&period2=${period2}&interval=1d&events=div%2Csplits&includeAdjustedClose=true`;
    try {
      const r = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; kept-buying/1.0)", Accept: "application/json" },
      });
      const j = await r.json().catch(() => null);
      if (j && j.chart) return j.chart;
    } catch {
      // try the next host
    }
  }
  throw fail(502, "Couldn't reach the price source. Try again in a minute.");
}

export async function getPrices(rawSymbol, from) {
  const symbol = String(rawSymbol || "").trim().toUpperCase();
  if (!SYMBOL_RE.test(symbol)) throw fail(400, "Enter a valid ticker, like NVDA or SPY.");
  const fromMs = Date.parse(from);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(from)) || isNaN(fromMs)) throw fail(400, "Start date must look like 2020-10-01.");

  // Start a few days early so the first buy has a trading day to land on.
  const chart = await fetchChart(symbol, Math.floor(fromMs / 1000) - 7 * 86400);
  const result = chart.result && chart.result[0];
  if (!result || !result.timestamp || !result.timestamp.length) {
    const msg = chart.error && chart.error.description;
    throw fail(404, msg && /not found|No data/i.test(msg) ? `No ticker called ${symbol}.` : `No price history for ${symbol}.`);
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
  return {
    symbol: meta.symbol || symbol,
    name: meta.longName || meta.shortName || symbol,
    currency: meta.currency || "USD",
    dates, close, adj,
  };
}
