import { lstat, readFile } from 'node:fs/promises'
import { join } from 'node:path'

export const repositories = Object.freeze({
  bonsai: 'jiggy/bonsai',
  'experience-design': 'jiggy/bonsai',
  flow: 'jiggy/flow',
  jig: 'jiggy/jig',
  sley: 'jiggy/sley',
})

export function safePath(path, { repositoryLink = false } = {}) {
  return typeof path === 'string' && !path.includes('\\') && !path.includes('\0') &&
    path.split('/').every(part => part && part !== '.' && part !== '..' &&
      (repositoryLink || (!part.startsWith('.') && part !== 'AGENTS.md')))
}

export async function readJSON(path) {
  const stat = await lstat(path)
  if (!stat.isFile() || stat.isSymbolicLink())
    throw new Error(`Configuration must be a regular file, not a symbolic link: ${path}`)
  return JSON.parse(await readFile(path, 'utf8'))
}

export async function readConfig(root) {
  const config = await readJSON(join(root, 'sources.json'))
  if (config?.version !== 2 || !config.skills || typeof config.skills !== 'object' ||
      Array.isArray(config.skills) || !Object.keys(config.skills).length)
    throw new Error('Expected a version 2 source registry')
  for (const [name, source] of Object.entries(config.skills)) {
    if (!source || !Object.hasOwn(repositories, name) || source.repository !== repositories[name] || source.ref !== 'main')
      throw new Error(`Unapproved source repository or branch: ${name}`)
    if (!source || source.path !== `skills/${name}` ||
        Object.keys(source).sort().join(',') !== 'path,ref,repository')
      throw new Error(`Invalid public skill directory for ${name}`)
  }
  return config
}

export async function realDirectory(path) {
  const stat = await lstat(path)
  if (!stat.isDirectory() || stat.isSymbolicLink())
    throw new Error(`Expected a real directory: ${path}`)
}
