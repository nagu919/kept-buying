// GET /api/og?t=NVDA&start=2020-10-01&freq=monthly&amt=500  →  1200×630 PNG preview card
// Social sites (X, LinkedIn, iMessage, Slack…) show this image when someone shares a link.
import { readFileSync } from "node:fs";
import { ImageResponse } from "@vercel/og";
import { getPrices } from "../lib/prices.js";
import { parseParams, simulate, usd, pct, fmtMonth, perLabel } from "../public/dca.js";

const W = 1200, H = 630;
const C = {
  bg: "#f6f7f5", glow: "#e9f1ed", panel: "#ffffff", fg: "#1f2a2e", muted: "#6d7a7f", faint: "#9aa5a9", line: "#e7eae8",
  accent: "#3e8a78", gain: "#2f8a63", gainSoft: "#e4f3eb", loss: "#c0583f", lossSoft: "#f9e9e4",
};
const fonts = [
  { name: "Sora", data: readFileSync(new URL("../fonts/Sora-400.woff", import.meta.url)), weight: 400, style: "normal" },
  { name: "Sora", data: readFileSync(new URL("../fonts/Sora-600.woff", import.meta.url)), weight: 600, style: "normal" },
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
      h("div", { style: { width: 18, height: 18, borderRadius: 999, background: C.accent } }),
      text({ fontSize: 24, fontWeight: 600, color: C.fg, letterSpacing: -0.3 }, "Kept Buying"),
    ),
    text({ fontSize: 22, color: C.faint }, host),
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
    h("defs", {}, h("linearGradient", { id: "fade", x1: 0, y1: 0, x2: 0, y2: 1 },
      h("stop", { offset: "0%", stopColor: C.accent, stopOpacity: 0.18 }),
      h("stop", { offset: "100%", stopColor: C.accent, stopOpacity: 0 }))),
    h("path", { d: area, fill: "url(#fade)" }),
    h("path", { d: line("invested"), fill: "none", stroke: C.faint, strokeWidth: 2.5, strokeDasharray: "4 8", strokeLinecap: "round" }),
    h("path", { d: valueLine, fill: "none", stroke: C.accent, strokeWidth: 4, strokeLinejoin: "round", strokeLinecap: "round" }),
    h("circle", { cx: x(last.date), cy: y(last.value), r: 9, fill: C.panel, stroke: C.accent, strokeWidth: 4 }),
  );
}

function resultCard(r, start, others, host) {
  const up = r.gain >= 0;
  return col({ width: W, height: H, background: C.bg, backgroundImage: `radial-gradient(900px 420px at 50% -80px, ${C.glow}, ${C.bg})`, padding: "52px 64px 0", fontFamily: "Sora", color: C.fg },
    brand(host),
    text({ fontSize: 42, fontWeight: 400, marginTop: 40, letterSpacing: -0.8, lineHeight: 1.2 },
      `${usd(r.amount)} ${perLabel(r.freq)} into ${r.symbol} since ${fmtMonth(start)}`),
    row({ alignItems: "flex-end", gap: 28, marginTop: 6 },
      text({ fontSize: 32, color: C.muted, paddingBottom: 26 }, "is worth"),
      text({ fontSize: 120, fontWeight: 600, color: C.accent, letterSpacing: -4, lineHeight: 1.05 }, usd(r.value)),
    ),
    row({ alignItems: "center", gap: 20, marginTop: 14 },
      text({ fontSize: 28, fontWeight: 600, color: up ? C.gain : C.loss, background: up ? C.gainSoft : C.lossSoft, padding: "6px 18px", borderRadius: 999 }, pct(r.ret)),
      text({ fontSize: 28, color: C.muted }, `${usd(r.invested)} put in over ${r.buys} buys${others.length ? ` · vs ${others.join(", ")}` : ""}`),
    ),
    row({ marginTop: "auto", marginBottom: 40 }, sparkline(r.series, W - 128, 140)),
  );
}

function genericCard(host) {
  return col({ width: W, height: H, background: C.bg, backgroundImage: `radial-gradient(900px 420px at 50% -80px, ${C.glow}, ${C.bg})`, padding: "52px 64px", fontFamily: "Sora", color: C.fg },
    brand(host),
    text({ fontSize: 80, fontWeight: 600, marginTop: 70, letterSpacing: -2.5, lineHeight: 1.08 }, "What if you'd kept buying?"),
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
