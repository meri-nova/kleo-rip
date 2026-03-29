/**
 * One-time LinkedIn login script.
 * Opens a real (non-headless) Chromium window so you can log in manually.
 * Saves the session cookies for future headless scraping runs.
 *
 * Usage:
 *   pnpm run login
 */

import { chromium } from 'playwright-extra'
import StealthPlugin from 'puppeteer-extra-plugin-stealth'
import { saveSession, type Cookie } from '../src/lib/session'

chromium.use(StealthPlugin())

async function main() {
  console.log('Opening browser for LinkedIn login...')
  console.log('Log in manually, then the session will be saved automatically.\n')

  const browser = await chromium.launch({
    headless: false,
    args: ['--start-maximized'],
  })

  const context = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    viewport: null, // use maximized window size
  })

  const page = await context.newPage()
  await page.goto('https://www.linkedin.com/login')

  // Wait for the user to reach the feed (successful login)
  console.log('Waiting for login... (navigate to your feed)')
  await page.waitForURL('**/feed/**', { timeout: 120_000 })

  console.log('Login detected! Saving session cookies...')
  const cookies = await context.cookies()
  await saveSession(cookies as Cookie[])

  console.log(`Saved ${cookies.length} cookies to sessions/linkedin-cookies.json`)
  console.log('You can now run scraping without logging in again.')

  await browser.close()
}

main().catch(err => {
  console.error(err.message)
  process.exit(1)
})
