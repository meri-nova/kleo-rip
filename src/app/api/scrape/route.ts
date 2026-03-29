/**
 * POST /api/scrape
 *
 * Scrapes a LinkedIn profile using a headless Playwright session.
 * Saves results to scraped-data/ and returns structured JSON.
 *
 * Body:
 *   { "profileUrl": "https://linkedin.com/in/username" }
 *   or
 *   { "profileUrl": "username" }   ← bare username also accepted
 *
 * Options (all optional):
 *   { "headless": true, "maxScrollAttempts": 20, "scrollWaitMs": 3000 }
 *
 * Response:
 *   {
 *     "success": true,
 *     "profileInfo": { ... },
 *     "postsCount": 42,
 *     "files": { "profile": "...", "posts": "..." },
 *     "posts": [ { content, likes, comments, reposts, linkedinPostUrl, postDate }, ... ]
 *   }
 */

import { NextRequest, NextResponse } from 'next/server'
import { writeFile, mkdir } from 'fs/promises'
import { join } from 'path'
import { scrapeProfile, type ScrapeOptions } from '@/lib/scraper'
import { hasValidSession } from '@/lib/session'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { profileUrl, headless, maxScrollAttempts, scrollWaitMs } = body

    if (!profileUrl || typeof profileUrl !== 'string') {
      return NextResponse.json(
        { error: 'profileUrl is required (URL or bare username)' },
        { status: 400 }
      )
    }

    const sessionValid = await hasValidSession()
    if (!sessionValid) {
      return NextResponse.json(
        {
          error: 'No valid LinkedIn session. Run: pnpm run login',
          hint: 'Execute the login script to authenticate once, then retry.',
        },
        { status: 401 }
      )
    }

    const options: ScrapeOptions = {
      headless: headless !== false,
      maxScrollAttempts: maxScrollAttempts ?? 20,
      scrollWaitMs: scrollWaitMs ?? 3000,
    }

    const result = await scrapeProfile(profileUrl, options)
    const { profileInfo, posts } = result

    // Sort by likes descending
    posts.sort((a, b) => b.likes - a.likes)

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const username = profileInfo.username

    const profileData = {
      profileInfo,
      scrapedAt: result.scrapedAt,
      postsCount: posts.length,
    }

    const postsData = {
      profileUrl: profileInfo.profileUrl,
      scrapedAt: result.scrapedAt,
      posts,
    }

    // Ensure output dirs exist
    const profilesDir = join(process.cwd(), 'scraped-data', 'profiles')
    const postsDir = join(process.cwd(), 'scraped-data', 'posts')
    await mkdir(profilesDir, { recursive: true })
    await mkdir(postsDir, { recursive: true })

    const profileFileName = `${username}_${timestamp}.json`
    const postsFileName = `${username}_${timestamp}_posts.json`

    await writeFile(join(profilesDir, profileFileName), JSON.stringify(profileData, null, 2))
    await writeFile(join(postsDir, postsFileName), JSON.stringify(postsData, null, 2))

    console.log(`Saved ${posts.length} posts for @${username}`)

    return NextResponse.json({
      success: true,
      profileInfo,
      postsCount: posts.length,
      files: {
        profile: `scraped-data/profiles/${profileFileName}`,
        posts: `scraped-data/posts/${postsFileName}`,
      },
      posts,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('Scrape error:', message)

    const status = message.includes('session') || message.includes('login') ? 401 : 500
    return NextResponse.json({ error: message }, { status })
  }
}
