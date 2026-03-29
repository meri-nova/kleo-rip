# kleo-rip

Headless LinkedIn post scraper. No UI. Designed for agent / Claude Code use.

## Stack
- Next.js 15 (API routes only)
- Playwright + stealth plugin
- TypeScript, pnpm

## Setup

```bash
pnpm install
pnpm run login    # one-time: opens browser, log in to LinkedIn, cookies saved
pnpm dev          # start API on localhost:3000
```

## Usage

```bash
curl -X POST http://localhost:3000/api/scrape \
  -H "Content-Type: application/json" \
  -d '{"profileUrl": "username"}'
```

### Request body

| Field | Type | Default | Description |
|---|---|---|---|
| `profileUrl` | string | required | LinkedIn username or full URL |
| `maxScrollAttempts` | number | 20 | How many scroll iterations |
| `scrollWaitMs` | number | 3000 | ms to wait between scrolls |
| `headless` | boolean | true | Run browser headlessly |

### Response

```json
{
  "success": true,
  "profileInfo": { "username": "...", "fullName": "...", "profileUrl": "...", "profileImageUrl": "..." },
  "postsCount": 42,
  "files": {
    "profile": "scraped-data/profiles/username_....json",
    "posts":   "scraped-data/posts/username_..._posts.json"
  },
  "posts": [
    {
      "content": "post text...",
      "likes": 123,
      "comments": 45,
      "reposts": 12,
      "linkedinPostUrl": "https://linkedin.com/feed/update/...",
      "postDate": "2024-01-14"
    }
  ]
}
```

## Notes
- `sessions/` is gitignored — cookies are never committed
- Re-run `pnpm run login` when the session expires (`li_at` cookie)
- Posts are sorted by likes descending in the response
