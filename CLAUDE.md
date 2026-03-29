# Claude Instructions

## Project
Headless LinkedIn post scraper. No UI. Built for agent / Claude Code use.
Stack: Next.js 15 (API routes only), Playwright, TypeScript, pnpm.

## Commands
- `pnpm dev` — start API server on localhost:3000
- `pnpm build` — production build
- `pnpm lint` — lint
- `pnpm run login` — one-time LinkedIn auth (opens real browser, saves cookies)

## Architecture

```
scripts/login.ts          ← run once to authenticate; saves sessions/linkedin-cookies.json
src/lib/session.ts        ← load/save/validate cookie session
src/lib/scraper.ts        ← Playwright headless scraper (scroll + DOM extraction)
src/app/api/scrape/       ← POST /api/scrape  (the only API endpoint)
scraped-data/profiles/    ← output: profile JSON files
scraped-data/posts/       ← output: posts JSON files
```

## API — POST /api/scrape

```json
// Request
{ "profileUrl": "username"  }

// Optional fields
{ "maxScrollAttempts": 20, "scrollWaitMs": 3000, "headless": true }

// Response
{
  "success": true,
  "profileInfo": { "username", "fullName", "profileUrl", "profileImageUrl" },
  "postsCount": 42,
  "files": {
    "profile": "scraped-data/profiles/username_....json",
    "posts":   "scraped-data/posts/username_..._posts.json"
  },
  "posts": [
    {
      "content": "...",
      "likes": 123,
      "comments": 45,
      "reposts": 12,
      "linkedinPostUrl": "https://linkedin.com/feed/update/...",
      "postDate": "2024-01-14"
    }
  ]
}
```

## Output file formats

**Profile** (`scraped-data/profiles/{username}_{timestamp}.json`):
```json
{
  "profileInfo": { "profileUrl", "username", "fullName", "profileImageUrl" },
  "scrapedAt": "2024-01-15T10:30:00Z",
  "postsCount": 45
}
```

**Posts** (`scraped-data/posts/{username}_{timestamp}_posts.json`):
```json
{
  "profileUrl": "...",
  "scrapedAt": "2024-01-15T10:30:00Z",
  "posts": [ { "content", "likes", "comments", "reposts", "linkedinPostUrl", "postDate" } ]
}
```

## Notes
- `sessions/` is gitignored — never commit cookies
- `scraped-data/**/*.json` is gitignored
- Uses `playwright-extra` + stealth plugin to reduce bot detection
- Session reuse: cookies saved after each run; login only needed when `li_at` expires
