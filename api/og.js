// GET /api/og?t=NVDA&start=2020-10-01&freq=monthly&amt=500  →  1200×630 PNG preview card
// Social sites (X, LinkedIn, iMessage, Slack…) show this image when someone shares a link.
import { readFileSync } from "node:fs";
import { ImageResponse } from "@vercel/og";
import { getPrices } from "../lib/prices.js";
import { parseParams, simulate, usd, pct, fmtMonth, perLabel } from "../public/dca.js";

const W = 1200, H = 630;
const C = {
  bg: "#0d1117", panel: "#151b24", fg: "#e8edf3", muted: "#93a0b2", line: "#263040",
  accent: "#6f95ff", gain: "#3ccf91", loss: "#ff7a66",
};
const fonts = [
  { name: "Sora", data: readFileSync(new URL("../fonts/Sora-400.woff", import.meta.url)), weight: 400, style: "normal" },
  { name: "Sora", data: readFileSync(new URL("../fonts/Sora-700.woff", import.meta.url)), weight: 700, style: "normal" },
];

// Tiny element helper for Satori: h("div", {style}, ...children)
const h = (type, props, ...children) => ({
  type,
  props: { ...props, children: children.length === 1 ? children[0] : children.length ? children : undefined },
});
const row = (style, ...kids) => h("div", { style: { display: "flex", ...style } }, ...kids);
const col = (style, ...kids) => h("div", { style: { display: "flex", flexDirection: "column", ...style } }, ...kids);
const text = (style, s) => h("div", { style: { display: "flex", ...style } }, s);

function brand(host) {
  return row({ justifyContent: "space-between", alignItems: "center", width: "100%" },
    row({ alignItems: "center", gap: 14 },
      h("div", { style: { width: 22, height: 22, borderRadius: 6, background: C.accent } }),
      text({ fontSize: 26, fontWeight: 700, color: C.fg, letterSpacing: -0.5 }, "Kept Buying"),
    ),
    text({ fontSize: 22, color: C.muted }, host),
  );
}

function sparkline(series, w, hgt) {
  const k = Math.max(1, Math.floor(series.length / 160));
  const pts = series.filter((_, i) => i % k === 0 || i === series.length - 1);
  const t0 = Date.parse(pts[0].date), t1 = Date.parse(pts[pts.length - 1].date) || t0 + 1;
  const vmax = Math.max(...pts.map((p) => Math.max(p.value, p.invested))) || 1;
  const x = (d) => ((Date.parse(d) - t0) / (t1 - t0 || 1)) * (w - 12) + 6;
  const y = (v) => 6 + (1 - v / vmax) * (hgt - 12);
  const line = (key) => pts.map((p, i) => (i ? "L" : "M") + x(p.date).toFixed(1) + "," + y(p[key]).toFixed(1)).join("");
  const valueLine = line("value");
  const area = valueLine + `L${x(pts[pts.length - 1].date).toFixed(1)},${hgt}L${x(pts[0].date).toFixed(1)},${hgt}Z`;
  const last = pts[pts.length - 1];
  return h("svg", { width: w, height: hgt, viewBox: `0 0 ${w} ${hgt}` },
    h("path", { d: area, fill: C.accent, fillOpacity: 0.14 }),
    h("path", { d: line("invested"), fill: "none", stroke: C.muted, strokeWidth: 3, strokeDasharray: "8 7" }),
    h("path", { d: valueLine, fill: "none", stroke: C.accent, strokeWidth: 5, strokeLinejoin: "round", strokeLinecap: "round" }),
    h("circle", { cx: x(last.date), cy: y(last.value), r: 9, fill: C.accent }),
  );
}

function resultCard(r, start, others, host) {
  const up = r.gain >= 0;
  return col({ width: W, height: H, background: C.bg, padding: "52px 64px 0", fontFamily: "Sora", color: C.fg },
    brand(host),
    text({ fontSize: 44, fontWeight: 700, marginTop: 40, letterSpacing: -1, lineHeight: 1.15 },
      `${usd(r.amount)} ${perLabel(r.freq)} into ${r.symbol} since ${fmtMonth(start)}`),
    row({ alignItems: "flex-end", gap: 28, marginTop: 6 },
      text({ fontSize: 34, color: C.muted, paddingBottom: 26 }, "is worth"),
      text({ fontSize: 124, fontWeight: 700, color: C.accent, letterSpacing: -4, lineHeight: 1.05 }, usd(r.value)),
    ),
    row({ alignItems: "center", gap: 20, marginTop: 14 },
      text({ fontSize: 30, fontWeight: 700, color: up ? C.gain : C.loss, background: up ? "rgba(60,207,145,0.14)" : "rgba(255,122,102,0.14)", padding: "6px 18px", borderRadius: 999 }, pct(r.ret)),
      text({ fontSize: 28, color: C.muted }, `${usd(r.invested)} put in over ${r.buys} buys${others.length ? ` · vs ${others.join(", ")}` : ""}`),
    ),
    row({ marginTop: "auto", marginBottom: 40 }, sparkline(r.series, W - 128, 140)),
  );
}

function genericCard(host) {
  return col({ width: W, height: H, background: C.bg, padding: "52px 64px", fontFamily: "Sora", color: C.fg },
    brand(host),
    text({ fontSize: 84, fontWeight: 700, marginTop: 70, letterSpacing: -3, lineHeight: 1.05 }, "What if you'd kept buying?"),
    text({ fontSize: 34, color: C.muted, marginTop: 28, lineHeight: 1.4 },
      "Pick a stock, a start date and an amount. See what buying every week or month would be worth today."),
  );
}

export default async function handler(req, res) {
  const url = new URL(req.url, "http://x");
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "kept-buying.vercel.app").replace(/:\d+$/, "");
  const p = parseParams(url.search);
  let el, cache = 86400;
  if (p.tickers && p.tickers.length && p.start) {
    try {
      const amount = p.amount || 500;
      const freqs = p.freq === "both" ? ["monthly", "weekly"] : [p.freq || "monthly"];
      const settled = await Promise.allSettled(p.tickers.map((t) => getPrices(t, p.start)));
      const results = [];
      for (const s of settled) {
        if (s.status !== "fulfilled" || !s.value.dates.length) continue;
        for (const f of freqs) {
          const r = simulate(s.value, p.start, f, amount, p.reinvest !== false);
          if (r.buys) results.push(r);
        }
      }
      if (results.length) {
        const best = results.reduce((a, b) => (b.value > a.value ? b : a));
        const others = [...new Set(results.map((r) => r.symbol))].filter((s) => s !== best.symbol);
        el = resultCard(best, p.start, others, host);
        cache = 3600;
      }
    } catch {
      // fall through to the generic card
    }
  }
  if (!el) { el = genericCard(host); if (p.tickers) cache = 300; }

  const img = new ImageResponse(el, { width: W, height: H, fonts });
  const buf = Buffer.from(await img.arrayBuffer());
  res.statusCode = 200;
  res.setHeader("Content-Type", "image/png");
  res.setHeader("Cache-Control", `public, max-age=600, s-maxage=${cache}, stale-while-revalidate=86400`);
  res.end(buf);
}
