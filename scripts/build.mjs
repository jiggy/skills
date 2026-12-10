import { mkdir, readdir, rm, rmdir, writeFile, chmod } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { readConfig, realDirectory } from './config.mjs'
import { inventory, validate } from './validate.mjs'

async function removeEmpty(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const path = join(directory, entry.name)
    await removeEmpty(path)
    if (!(await readdir(path)).length) await rmdir(path)
  }
}

export async function syncSkills({ root, sourcesRoot = join(root, '.sources'), check = false }) {
  root = resolve(root)
  const manifest = await readConfig(root)
  await realDirectory(sourcesRoot)
  const outputRoot = join(root, 'skills')
  try { await realDirectory(outputRoot) }
  catch (error) { if (error.code !== 'ENOENT') throw error }
  const plans = [], changes = []
  for (const [name, source] of Object.entries(manifest.skills).sort()) {
    const sourceRoot = join(sourcesRoot, source.repository.split('/')[1])
    await realDirectory(sourceRoot)
    await realDirectory(join(sourceRoot, 'skills'))
    const files = await inventory(join(sourceRoot, source.path))
    await validate(name, files)
    const directory = join(outputRoot, name)
    const existing = await inventory(directory, { missing: true })
    const removed = [...existing.keys()].filter(path => !files.has(path))
    const updated = [...files.keys()].filter(path => {
      const before = existing.get(path), after = files.get(path)
      return !before || before.executable !== after.executable || !before.bytes.equals(after.bytes)
    })
    for (const path of [...removed, ...updated]) changes.push(`skills/${name}/${path}`)
    plans.push({ directory, files, removed, updated })
  }
  // An intentional catalog retirement must be a reviewed removal of the
  // registry entry AND the old snapshot, not an accidental upstream deletion.
  let existingNames = []
  try { existingNames = await readdir(outputRoot) }
  catch (error) { if (error.code !== 'ENOENT') throw error }
  for (const name of existingNames)
    if (!Object.hasOwn(manifest.skills, name)) throw new Error(`Unregistered catalog entry: ${name}`)
  changes.sort()
  if (check) {
    if (changes.length) throw new Error(`Skill bundles are stale:\n${changes.join('\n')}\nRun npm run build.`)
    return changes
  }
  // Validate every source and destination before changing any generated files.
  // Publication is a single Git commit after a successful check.
  for (const { directory, files, removed, updated } of plans) {
    await mkdir(directory, { recursive: true })
    for (const path of removed) await rm(join(directory, path))
    await removeEmpty(directory)
    for (const path of updated) {
      const target = join(directory, path), file = files.get(path)
      await mkdir(dirname(target), { recursive: true })
      await writeFile(target, file.bytes)
      await chmod(target, file.executable ? 0o755 : 0o644)
    }
  }
  return changes
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    let root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
    let check = false
    let selectedRoot = false
    const args = process.argv.slice(2)
    while (args.length) {
      const arg = args.shift()
      if (arg === '--check' && !check) check = true
      else if (arg === '--root' && !selectedRoot && args[0] && !args[0].startsWith('--')) {
        root = resolve(args.shift())
        selectedRoot = true
      } else throw new Error('usage: node scripts/build.mjs [--check] [--root PATH]')
    }
    const changes = await syncSkills({ root, check })
    console.log(
      check
        ? 'Skill bundles are current.'
        : `Synchronized ${changes.length} generated skill files.`,
    )
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
