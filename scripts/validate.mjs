import { lstat, readdir, readFile } from 'node:fs/promises'
import { basename, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parse } from 'yaml'
import { realDirectory, safePath } from './config.mjs'

const posix = path => path.split(sep).join('/')

function decodeText(bytes, source) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new Error(`Source must contain UTF-8 text: ${source}`)
  }
}

function maskCodeSpans(line) {
  const delimiters = [...line.matchAll(/`+/g)]
  const characters = line.split('')
  for (let index = 0; index < delimiters.length; index++) {
    const opening = delimiters[index]
    const end = delimiters.findIndex(
      (closing, other) => other > index && closing[0].length === opening[0].length,
    )
    if (end < 0) continue
    const closing = delimiters[end]
    characters.fill(' ', opening.index, closing.index + closing[0].length)
    index = end
  }
  return characters.join('')
}

// Recognize prose links without interpreting code examples.
async function rewriteMarkdown(text, rewrite) {
  let fence
  const lines = text.split(/(?<=\n)/)
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    const marker = /^\s*(?:>\s*)*(`{3,}|~{3,})(.*)$/.exec(line.trimEnd())
    if (marker) {
      if (!fence) fence = marker[1]
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim())
        fence = undefined
      continue
    }
    if (fence || /^(?: {4}|\t)/.test(line)) continue
    const masked = maskCodeSpans(line)
    const targets = []
    for (const expression of [
      /!?\[[^\]\n]*\]\(\s*(?:<(?<angle>[^>]+)>|(?<bare>[^\s)]+))(?:\s+["'][^\n]*?["'])?\s*\)/dg,
      /^\s{0,3}\[[^\]]+\]:\s*(?:<(?<angle>[^>]+)>|(?<bare>\S+))/dg,
      /\b(?:href|src)\s*=\s*["'](?<bare>[^"']+)["']/dg,
    ]) {
      for (const match of masked.matchAll(expression)) {
        const range = match.indices.groups.angle ?? match.indices.groups.bare
        targets.push({ start: range[0], end: range[1] })
      }
    }
    for (const { start, end } of targets.sort((a, b) => b.start - a.start))
      lines[index] =
        lines[index].slice(0, start) +
        (await rewrite(line.slice(start, end))) +
        lines[index].slice(end)
  }
  return lines.join('')
}


export async function inventory(directory, { missing = false } = {}) {
  const files = new Map()
  try { await realDirectory(directory) }
  catch (error) { if (missing && error.code === 'ENOENT') return files; throw error }
  async function visit(prefix) {
    for (const entry of (await readdir(join(directory, prefix))).sort()) {
      const path = prefix ? prefix + '/' + entry : entry
      if (!safePath(path)) throw new Error(`Unsafe skill path: ${path}`)
      const target = join(directory, path)
      const stat = await lstat(target)
      if (stat.isSymbolicLink()) throw new Error(`Symbolic link in skill: ${path}`)
      if (stat.isDirectory()) await visit(path)
      else if (stat.isFile()) files.set(path, { bytes: await readFile(target), executable: Boolean(stat.mode & 0o111) })
      else throw new Error(`Non-regular skill file: ${path}`)
    }
  }
  await visit('')
  return files
}

export async function validate(name, files) {
  const entry = files.get('SKILL.md')
  if (!entry) throw new Error(`Missing SKILL.md for ${name}`)
  const text = decodeText(entry.bytes, name + '/SKILL.md')
  const metadata = parse(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)?.[1] ?? '')
  if (metadata?.name !== name || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) ||
      name.length > 64 || typeof metadata.description !== 'string' ||
      !metadata.description.trim() || metadata.description.length > 1024)
    throw new Error(`Invalid skill metadata for ${name}`)
  if (![...files.keys()].some(path => /(?:^|\/)LICENSE(?:$|[.-])|(?:^|\/)LICENSES\//.test(path)))
    throw new Error(`Missing license instrument for ${name}`)
  await rewriteMarkdown(text, async target => {
    if (/^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i.test(target)) return target
    const path = decodeURIComponent(target.split(/[?#]/, 1)[0])
    if (path.startsWith('/') || path.includes('\\')) throw new Error(`${name}: escaping local link: ${target}`)
    const local = posix(relative('/skill', resolve('/skill', path)))
    if (!safePath(local) || (!files.has(local) && ![...files.keys()].some(p => p.startsWith(local + '/'))))
      throw new Error(`${name}: missing or escaping local link: ${target}`)
    return target
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    if (process.argv.length !== 3) throw new Error('usage: node scripts/validate.mjs PATH')
    const directory = resolve(process.argv[2])
    await validate(basename(directory), await inventory(directory))
    console.log(`Validated ${basename(directory)}.`)
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
