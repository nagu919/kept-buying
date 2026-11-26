# Kept Buying

A what-if calculator: put the same dollar amount into a stock every week or month from a start date, and see what it's worth today.

- `public/index.html`: the whole web page (no build step)
- `api/history.js`: a small server function that fetches daily prices from Yahoo Finance. The browser can't fetch Yahoo directly because Yahoo blocks requests from other websites.

## Run it on your computer

```bash
node server.js
```

Then open http://localhost:3000. Requires Node 18 or newer. No `npm install` needed.

## Put it on the internet (free, about 5 minutes)

1. Push this folder to a GitHub repository.
2. Go to vercel.com, sign in with GitHub, click **Add New → Project**, and import the repo.
3. Keep the default settings and click **Deploy**.

You get a public URL like `kept-buying.vercel.app`. Each result has a shareable link, for example
`/?t=NVDA&start=2020-10-01&freq=monthly&amt=500`.

Prices are cached for 15 minutes on Vercel's edge, so heavy traffic from social media doesn't hit Yahoo for every visitor.
