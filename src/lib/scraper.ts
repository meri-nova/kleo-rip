import { chromium } from 'playwright-extra'
import StealthPlugin from 'puppeteer-extra-plugin-stealth'
import { writeFile, readFile, unlink, mkdir } from 'fs/promises'
import { join } from 'path'
import { loadSession, saveSession, type Cookie } from './session'
import type { Page } from 'playwright'

// Flag files — create these to signal the running scraper
export const FLAG_SAVE_NOW = join(process.cwd(), '.scraper-save-now')   // save checkpoint and keep going
export const FLAG_STOP     = join(process.cwd(), '.scraper-stop')       // save and exit cleanly

chromium.use(StealthPlugin())

export interface PostData {
  content: string
  likes: number
  comments: number
  reposts: number
  linkedinPostUrl: string
  postDate: string
}

export interface ProfileInfo {
  profileUrl: string
  username: string
  fullName: string
  profileImageUrl: string
}

export interface ScrapeResult {
  profileInfo: ProfileInfo
  posts: PostData[]
  scrapedAt: string
}

export interface ScrapeOptions {
  maxScrollAttempts?: number   // default: 500 — stops via noNewPosts detection
  scrollWaitMs?: number        // default: 3000
  headless?: boolean           // default: true
  saveEveryScrolls?: number    // default: 150 posts — checkpoint save interval
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

// Extraction script as a raw string — esbuild must not transform this since
// it runs inside the browser context, not Node.js.
const EXTRACTION_SCRIPT = `
(function() {
  function getText(el) { return (el && el.textContent) ? el.textContent.trim() : '' }

  function parseNum(text) {
    if (!text) return 0
    var clean = text.replace(/[,\\s]/g, '')
    var match = clean.match(/(\\d+\\.?\\d*)[KMB]?/i)
    if (!match) return 0
    var num = parseFloat(match[1])
    var suffix = clean.slice(-1).toLowerCase()
    if (suffix === 'k') return Math.round(num * 1000)
    if (suffix === 'm') return Math.round(num * 1000000)
    if (suffix === 'b') return Math.round(num * 1000000000)
    return Math.round(num)
  }

  function isRepost(el) {
    var header = el.querySelector('.update-components-header__text-view')
    return !!(header && header.textContent && header.textContent.trim())
  }

  var containers = document.querySelectorAll('.feed-shared-update-v2')
  var results = []

  containers.forEach(function(el) {
    if (isRepost(el)) return

    var content =
      getText(el.querySelector('.feed-shared-update-v2__description .break-words')) ||
      getText(el.querySelector('.feed-shared-update-v2__description'))

    var likes    = parseNum(getText(el.querySelector('.social-details-social-counts__reactions-count')))
    var comments = parseNum(getText(el.querySelector('.social-details-social-counts__comments .social-details-social-counts__count-value')))
    var repostEl = el.querySelector('[aria-label*="repost"]')
    var reposts  = parseNum((repostEl && repostEl.getAttribute('aria-label') || '').replace(/.*?(\\d+)\\s*repost.*/i, '$1'))

    var linkedinPostUrl = ''
    var directLink = el.querySelector('a[href*="/posts/"], a[href*="/pulse/"]')
    if (directLink) {
      linkedinPostUrl = directLink.href
    } else {
      var urn = el.getAttribute('data-urn')
      if (urn && urn.includes('activity:')) {
        var id = urn.split('activity:')[1]
        if (id) linkedinPostUrl = 'https://www.linkedin.com/feed/update/urn:li:activity:' + id + '/'
      }
    }
    if (!linkedinPostUrl) linkedinPostUrl = 'https://www.linkedin.com/feed/update/unknown-' + Date.now()

    var postDate = new Date().toISOString().split('T')[0]
    var dateEl = el.querySelector('.update-components-actor__sub-description')
    if (dateEl) {
      var dt = dateEl.getAttribute('datetime')
      if (dt) postDate = new Date(dt).toISOString().split('T')[0]
    }

    var hasContent   = content.length > 1
    var hasEngagement = likes > 0 || comments > 0 || reposts > 0
    if (!hasContent && !hasEngagement) return

    results.push({
      content: hasContent ? content : '[Image/Video Post - ' + likes + 'L ' + comments + 'C ' + reposts + 'R]',
      likes: likes, comments: comments, reposts: reposts,
      linkedinPostUrl: linkedinPostUrl, postDate: postDate
    })
  })

  return results
})()
`

async function extractFromPage(page: Page): Promise<PostData[]> {
  return page.evaluate(EXTRACTION_SCRIPT) as Promise<PostData[]>
}

async function saveCheckpoint(
  profileInfo: ProfileInfo,
  posts: PostData[],
  postsFilePath: string,
  profileFilePath: string,
  label: string
) {
  const sorted = [...posts].sort((a, b) => b.likes - a.likes)
  await writeFile(profileFilePath, JSON.stringify(
    { profileInfo, scrapedAt: new Date().toISOString(), postsCount: sorted.length },
    null, 2
  ))
  await writeFile(postsFilePath, JSON.stringify(
    { profileUrl: profileInfo.profileUrl, scrapedAt: new Date().toISOString(), posts: sorted },
    null, 2
  ))
  console.log(`  💾 ${label}: saved ${sorted.length} posts`)
}

// ── Main scraper ─────────────────────────────────────────────────────────────

export async function scrapeProfile(
  profileUrl: string,
  options: ScrapeOptions = {}
): Promise<ScrapeResult> {
  const {
    maxScrollAttempts = 500,
    scrollWaitMs = 3000,
    headless = true,
    saveEveryScrolls = 150,
  } = options

  const base = profileUrl.startsWith('http') ? profileUrl : `https://www.linkedin.com/in/${profileUrl}`
  const username = base.split('/in/')[1]?.replace(/\/$/, '').split('/')[0] || ''
  if (!username) throw new Error(`Could not extract username from: ${profileUrl}`)

  const activityUrl = `https://www.linkedin.com/in/${username}/recent-activity/all/`

  const cookies = await loadSession()
  if (!cookies) throw new Error('No LinkedIn session found. Run: pnpm run login')

  // ── Prepare output file paths up front so checkpoint saves work ─────────
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const profilesDir = join(process.cwd(), 'scraped-data', 'profiles')
  const postsDir    = join(process.cwd(), 'scraped-data', 'posts')
  await mkdir(profilesDir, { recursive: true })
  await mkdir(postsDir, { recursive: true })

  const profileFileName = `${username}_${timestamp}.json`
  const postsFileName   = `${username}_${timestamp}_posts.json`
  const profileFilePath = join(profilesDir, profileFileName)
  const postsFilePath   = join(postsDir, postsFileName)

  // Clean up any leftover flag files from a previous run
  await unlink(FLAG_SAVE_NOW).catch(() => {})
  await unlink(FLAG_STOP).catch(() => {})

  const browser = await chromium.launch({ headless })

  // ── Graceful stop on Ctrl+C or SIGTERM ───────────────────────────────────
  let shouldStop = false
  let activePage: Page | null = null
  const stopHandler = async () => {
    shouldStop = true
    console.log('\n⚠️  Stop signal — saving current progress...')
    if (activePage) {
      try {
        const checkpoint = await extractFromPage(activePage)
        await saveCheckpoint(profileInfo as ProfileInfo, checkpoint, postsFilePath, profileFilePath, 'Emergency save on signal')
      } catch (e) {
        console.error('Emergency save failed:', e)
      }
    }
    process.exit(0)
  }
  // profileInfo not yet available — declare placeholder updated after page load
  let profileInfo: ProfileInfo = { profileUrl: '', username, fullName: username, profileImageUrl: '' }
  process.once('SIGINT', stopHandler)
  process.once('SIGTERM', stopHandler)

  try {
    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      viewport: { width: 1280, height: 900 },
      locale: 'en-US',
    })

    await context.addCookies(cookies as Parameters<typeof context.addCookies>[0])
    const page = await context.newPage()
    activePage = page

    await page.route('**/*.{png,jpg,jpeg,gif,webp,svg,woff,woff2,ttf}', route => route.abort())

    console.log(`Navigating to activity page: ${activityUrl}`)
    await page.goto(activityUrl, { waitUntil: 'load', timeout: 30_000 })

    if (page.url().includes('/login') || page.url().includes('/checkpoint')) {
      const updatedCookies = await context.cookies()
      await saveSession(updatedCookies as Cookie[])
      throw new Error('LinkedIn session expired. Run: pnpm run login')
    }

    await sleep(3000)

    profileInfo = await page.evaluate((u: string) => {
      const fullName =
        document.querySelector('.profile-creator-shared-feed-update__mini-container .visually-hidden')?.textContent?.trim() ||
        document.querySelector('h1')?.textContent?.trim() ||
        document.querySelector('.feed-identity-module__actor-meta .t-bold')?.textContent?.trim() ||
        u
      return { profileUrl: `https://www.linkedin.com/in/${u}/`, username: u, fullName, profileImageUrl: '' }
    }, username)

    // ── Scroll loop with incremental saves ───────────────────────────────────
    console.log(`Scrolling to load posts... (checkpoint every ${saveEveryScrolls} scrolls)`)
    let noNewPostsCount = 0
    let lastPostCount   = 0

    for (let attempt = 0; attempt < maxScrollAttempts; attempt++) {
      if (shouldStop) break

      // ── Check flag files ──────────────────────────────────────────────────
      const saveNowFlag = await readFile(FLAG_SAVE_NOW).then(() => true).catch(() => false)
      const stopFlag    = await readFile(FLAG_STOP).then(() => true).catch(() => false)

      if (saveNowFlag) {
        await unlink(FLAG_SAVE_NOW).catch(() => {})
        const checkpoint = await extractFromPage(page)
        await saveCheckpoint(profileInfo, checkpoint, postsFilePath, profileFilePath, `Flag save at scroll ${attempt + 1}`)
      }

      if (stopFlag) {
        await unlink(FLAG_STOP).catch(() => {})
        console.log('🛑 Stop flag detected — saving and exiting...')
        shouldStop = true
        break
      }

      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
      await sleep(scrollWaitMs)

      if (shouldStop) break

      const showMoreClicked = await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('button'))
        const btn  = btns.find(b => b.textContent?.toLowerCase().includes('show more') && !b.disabled)
        if (btn) { btn.click(); return true }
        return false
      })

      if (showMoreClicked) {
        console.log(`  [${attempt + 1}] Clicked "Show more"`)
        await sleep(scrollWaitMs)
      }

      const currentCount = await page.evaluate(
        () => document.querySelectorAll('.feed-shared-update-v2').length
      )

      console.log(`  [${attempt + 1}] Posts in DOM: ${currentCount}`)

      if (currentCount === lastPostCount) {
        noNewPostsCount++
        if (noNewPostsCount >= 3) {
          console.log('No new posts loaded after 3 attempts — stopping scroll.')
          break
        }
      } else {
        noNewPostsCount = 0
        lastPostCount   = currentCount
      }

      // ── Checkpoint save every N scrolls ────────────────────────────────────
      if ((attempt + 1) % saveEveryScrolls === 0) {
        const checkpoint = await extractFromPage(page)
        await saveCheckpoint(profileInfo, checkpoint, postsFilePath, profileFilePath,
          `Checkpoint at scroll ${attempt + 1}`)
      }
    }

    // ── Final extraction and save ─────────────────────────────────────────────
    console.log('Extracting posts...')
    const posts = await extractFromPage(page)

    const finalCookies = await context.cookies()
    await saveSession(finalCookies as Cookie[])

    await saveCheckpoint(profileInfo, posts, postsFilePath, profileFilePath, 'Final save')
    console.log(`Extracted ${posts.length} posts from ${username}`)

    return { profileInfo, posts: [...posts].sort((a, b) => b.likes - a.likes), scrapedAt: new Date().toISOString() }
  } finally {
    process.off('SIGINT', stopHandler)
    process.off('SIGTERM', stopHandler)
    await browser.close()
  }
}
