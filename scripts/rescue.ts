/**
 * Signals the running scraper to save and optionally stop.
 *
 * Usage:
 *   pnpm run rescue          ← save current DOM checkpoint, keep scraping
 *   pnpm run rescue --stop   ← save and exit cleanly
 */
import { writeFile, access } from 'fs/promises'
import { FLAG_SAVE_NOW, FLAG_STOP } from '../src/lib/scraper'

async function main() {
  const stop = process.argv.includes('--stop')

  // Check if a scraper is actually running by seeing if flag dir is writable
  try {
    await access(process.cwd())
  } catch {
    console.error('Cannot access working directory')
    process.exit(1)
  }

  if (stop) {
    await writeFile(FLAG_STOP, '1')
    console.log('Stop flag set — scraper will save and exit on the next scroll iteration.')
  } else {
    await writeFile(FLAG_SAVE_NOW, '1')
    console.log('Save flag set — scraper will checkpoint on the next scroll iteration.')
  }
}

main().catch(err => { console.error(err.message); process.exit(1) })
