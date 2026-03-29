/**
 * CLI scraper — runs headless scrape directly without needing the dev server.
 *
 * Usage:
 *   pnpm run scrape <username or LinkedIn URL>
 *
 * Examples:
 *   pnpm run scrape satyanadella
 *   pnpm run scrape https://linkedin.com/in/satyanadella
 */

import { writeFile, mkdir } from 'fs/promises'
import { join } from 'path'
import { scrapeProfile } from '../src/lib/scraper'
import { hasValidSession } from '../src/lib/session'

async function main() {
  const input = process.argv[2]

  if (!input) {
    console.error('Usage: pnpm run scrape <username or LinkedIn URL>')
    process.exit(1)
  }

  const sessionValid = await hasValidSession()
  if (!sessionValid) {
    console.error('No valid LinkedIn session. Run: pnpm run login')
    process.exit(1)
  }

  console.log(`Scraping: ${input}\n`)

  const result = await scrapeProfile(input)
  const { profileInfo, posts } = result

  // Sort by likes
  posts.sort((a, b) => b.likes - a.likes)

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const username = profileInfo.username

  const profilesDir = join(process.cwd(), 'scraped-data', 'profiles')
  const postsDir = join(process.cwd(), 'scraped-data', 'posts')
  await mkdir(profilesDir, { recursive: true })
  await mkdir(postsDir, { recursive: true })

  const profileFileName = `${username}_${timestamp}.json`
  const postsFileName = `${username}_${timestamp}_posts.json`

  await writeFile(
    join(profilesDir, profileFileName),
    JSON.stringify({ profileInfo, scrapedAt: result.scrapedAt, postsCount: posts.length }, null, 2)
  )
  await writeFile(
    join(postsDir, postsFileName),
    JSON.stringify({ profileUrl: profileInfo.profileUrl, scrapedAt: result.scrapedAt, posts }, null, 2)
  )

  console.log(`\n✓ ${profileInfo.fullName} (@${username})`)
  console.log(`✓ ${posts.length} posts scraped`)
  console.log(`✓ scraped-data/posts/${postsFileName}`)

  if (posts.length > 0) {
    console.log('\nTop 3 posts by likes:')
    posts.slice(0, 3).forEach((p, i) => {
      console.log(`  ${i + 1}. [${p.likes}L ${p.comments}C] ${p.content.slice(0, 80)}...`)
    })
  }
}

main().catch(err => {
  console.error(err.message)
  process.exit(1)
})
