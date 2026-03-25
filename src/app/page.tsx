export default function Home() {
  return (
    <div style={{ fontFamily: 'monospace', padding: '2rem' }}>
      <h1>kleo-rip</h1>
      <p>LinkedIn post scraper — local file storage mode.</p>
      <h2>API</h2>
      <ul>
        <li><code>POST /api/scrape-local</code> — save scraped posts to <code>scraped-data/</code></li>
      </ul>
      <h2>Usage</h2>
      <ol>
        <li>Load the Chrome extension from <code>chrome-extension/</code></li>
        <li>Visit a LinkedIn profile</li>
        <li>Click &quot;Scrape Posts&quot;</li>
        <li>Posts are saved to <code>scraped-data/posts/</code></li>
      </ol>
    </div>
  )
}
