# Kept Buying

A what-if calculator: put the same dollar amount into a stock every week or month from a start date, and see what it's worth today.

## How it fits together

| File | What it does |
| --- | --- |
| `public/app.html` | The web page. |
| `public/dca.js` | The calculation, shared by the page and the preview image. |
| `lib/prices.js` | Fetches daily prices from Yahoo Finance. |
| `api/history.js` | `/api/history?symbol=NVDA&from=2020-10-01`: prices for the page. The browser can't call Yahoo directly because Yahoo blocks requests from other websites. |
| `api/page.js` | Serves the page at `/` with preview tags that match the link being shared. |
| `api/og.js` | `/api/og?t=NVDA&start=2020-10-01&freq=monthly&amt=500`: the 1200×630 preview image social sites show. |
| `fonts/` | Sora (400 and 600), used in the preview image (SIL Open Font License). |

Shareable links look like `/?t=NVDA&start=2020-10-01&freq=monthly&amt=500`. Add `&div=0` to ignore dividends; `freq` can be `daily` (every trading day), `weekly` or `monthly`.

## Run it on your computer

Requires Node 18 or newer.

```bash
npm install
```

```bash
node server.js
```

Then open http://localhost:3000.

## Deploying

The repository is connected to Vercel. Every push to `main` deploys automatically. Prices are cached for 15 minutes and preview images for an hour, so traffic from social media doesn't hit Yahoo for every visitor.

To check a preview card after deploying, paste a link into https://www.opengraph.xyz.
