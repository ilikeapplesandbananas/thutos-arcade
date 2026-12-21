import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const checkDist = process.argv.includes('--check-dist')
const errors = []

function walkFiles(dir, extensions) {
  const out = []
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkFiles(full, extensions))
    else if (extensions.some(ext => entry.name.endsWith(ext))) out.push(full)
  }
  return out
}

// 1. Syntax-check every JS file in js/
const jsFiles = walkFiles(path.join(root, 'js'), ['.js'])
for (const file of jsFiles) {
  const rel = path.relative(root, file)
  const src = fs.readFileSync(file, 'utf8')
  try {
    // eslint-disable-next-line no-new-func
    new Function(src)
  } catch (err) {
    errors.push(`Syntax error in ${rel}: ${err.message}`)
  }
}

// 2. Scan js/ and src/ for forbidden unsafe DOM/eval sinks
const forbidden = [
  { name: 'innerHTML', re: /\.innerHTML\b/ },
  { name: 'outerHTML', re: /\.outerHTML\b/ },
  { name: 'document.write', re: /\bdocument\.write\s*\(/ },
  { name: 'eval()', re: /\beval\s*\(/ },
  { name: 'new Function', re: /\bnew\s+Function\s*\(/ },
  { name: 'dangerouslySetInnerHTML', re: /\bdangerouslySetInnerHTML\b/ },
]

const scanFiles = [
  ...jsFiles,
  ...walkFiles(path.join(root, 'src'), ['.ts', '.tsx', '.js', '.jsx']),
]

for (const file of scanFiles) {
  const rel = path.relative(root, file)
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/)
  lines.forEach((line, idx) => {
    for (const rule of forbidden) {
      if (rule.re.test(line)) {
        errors.push(`Forbidden pattern "${rule.name}" in ${rel}:${idx + 1}`)
      }
    }
  })
}

// 3. Verify all game IDs declared in src/games.ts match registrations in js/games/*.js
const gamesPath = path.join(root, 'src', 'games.ts')
const gamesSrc = fs.readFileSync(gamesPath, 'utf8')
const gamesBlockMatch = gamesSrc.match(/export const games = \[([\s\S]*?)\] as const/)
if (!gamesBlockMatch) {
  errors.push('Could not locate `export const games = [...] as const` in src/games.ts')
} else {
  const uiIds = [...gamesBlockMatch[1].matchAll(/\bid:\s*'([^']+)'/g)].map(m => m[1])
  const engineIds = new Set()
  for (const file of walkFiles(path.join(root, 'js', 'games'), ['.js'])) {
    const src = fs.readFileSync(file, 'utf8')
    for (const m of src.matchAll(/A\.register\s*\(\s*\{[\s\S]*?\bid:\s*'([^']+)'/g)) {
      engineIds.add(m[1])
    }
  }
  for (const id of uiIds) {
    if (!engineIds.has(id)) errors.push(`Game ID "${id}" in src/games.ts is not registered in js/games/`)
  }
  for (const id of engineIds) {
    if (!uiIds.includes(id)) errors.push(`Game ID "${id}" registered in js/games/ is missing from src/games.ts`)
  }
  if (uiIds.length !== 11) {
    errors.push(`Expected 11 games in src/games.ts, found ${uiIds.length}`)
  }
}

// 4. Verify index.html has CSP and references relative assets
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
if (!indexHtml.includes('http-equiv="Content-Security-Policy"')) {
  errors.push('index.html is missing Content-Security-Policy meta tag')
}
if (!indexHtml.includes('href="assets/app.css"') || !indexHtml.includes('src="assets/app.js"')) {
  errors.push('index.html must reference relative assets/app.css and assets/app.js')
}

// 5. Optional built-asset check
if (checkDist) {
  for (const rel of ['assets/app.js', 'assets/app.css']) {
    const full = path.join(root, rel)
    if (!fs.existsSync(full) || fs.statSync(full).size === 0) {
      errors.push(`Missing or empty built asset: ${rel}`)
    }
  }
}

if (errors.length > 0) {
  console.error('Verification failed:')
  for (const e of errors) console.error('  -', e)
  process.exit(1)
}

console.log(`OK: Checked ${jsFiles.length} engine scripts, ${scanFiles.length} files for unsafe sinks, 11 registered games, and index.html CSP.`)
