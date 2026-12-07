# IndexNow — KundliVed

IndexNow lets us tell search engines the moment a page changes, instead
of waiting for a crawl. **It covers Bing, DuckDuckGo, Yandex, Naver and
Seznam. Google does NOT use IndexNow** — Google discovery still runs
through Search Console and the sitemaps.

- **Key file (deployed):** `https://kundlived.pages.dev/43efb4672af23d23490bd220b710ee38.txt`
  — contains exactly the key, nothing else (the generator writes it
  from `tools/gen-pages/indexnow-key.txt`).
- **Automatic:** the `generate-pages` workflow submits the URLs that
  changed in each regeneration commit (see `tools/gen-pages/indexnow.mjs`).

## Ping manually (owner, one line)

```bash
curl -X POST "https://api.indexnow.org/indexnow" -H "Content-Type: application/json; charset=utf-8" -d '{"host":"kundlived.pages.dev","key":"43efb4672af23d23490bd220b710ee38","keyLocation":"https://kundlived.pages.dev/43efb4672af23d23490bd220b710ee38.txt","urlList":["https://kundlived.pages.dev/"]}'
```

Replace the `urlList` with the URLs that changed (up to 10,000 per
request). A `200` or `202` response means accepted.
