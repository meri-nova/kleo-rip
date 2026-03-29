export default function Home() {
  return (
    <div style={{ fontFamily: 'monospace', padding: '2rem', maxWidth: '720px' }}>
      <h1>kleo-rip</h1>
      <p>Headless LinkedIn post scraper. Designed for agent / Claude Code use.</p>

      <h2>Setup</h2>
      <pre>{`pnpm install
pnpm run login          # one-time: opens browser for manual LinkedIn login
pnpm dev                # start API server on localhost:3000`}</pre>

      <h2>API</h2>
      <h3>POST /api/scrape</h3>
      <pre>{`// Request
{
  "profileUrl": "https://linkedin.com/in/username",
  // or just: "profileUrl": "username"

  // optional
  "maxScrollAttempts": 20,
  "scrollWaitMs": 3000,
  "headless": true
}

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
}`}</pre>
    </div>
  )
}
