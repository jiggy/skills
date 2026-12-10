import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, writeFile, rm, symlink, chmod, stat, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { syncSkills } from '../scripts/build.mjs'

const names = ['bonsai', 'experience-design', 'flow', 'jig', 'sley']
const owner = name => name === 'experience-design' ? 'bonsai' : name

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'skill-mirror-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const config = { version: 2, skills: Object.fromEntries(names.map(name => [name,
    { repository: 'jiggy/' + owner(name), ref: 'main', path: 'skills/' + name }])) }
  const put = async (path, content) => {
    const target = join(root, path)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, content)
    return target
  }
  await put('sources.json', JSON.stringify(config))
  for (const name of names) {
    const dir = '.sources/' + owner(name) + '/skills/' + name
    await put(dir + '/SKILL.md', '---\nname: ' + name + '\ndescription: >\n  Useful guidance\n---\n[Guide](reference/guide.md)\n\n```md\n[Example](not-a-file.md)\n```\n')
    await put(dir + '/reference/guide.md', '# Guide\n')
    await put(dir + '/LICENSE', 'License notice\n')
    await put(dir + '/assets/blob.bin', Buffer.from([0, 255, 13, 10]))
    await chmod(await put(dir + '/scripts/example.sh', '#!/bin/sh\nexit 0\n'), 0o755)
  }
  return { root, put, config }
}

test('copies complete bundles byte for byte, including executable mode; check is idempotent', async t => {
  const { root } = await fixture(t)
  assert.equal((await syncSkills({ root })).length, 25)
  for (const name of names) {
    for (const path of ['SKILL.md','reference/guide.md','LICENSE','assets/blob.bin','scripts/example.sh'])
      assert.deepEqual(await readFile(join(root,'skills',name,path)), await readFile(join(root,'.sources',owner(name),'skills',name,path)))
    assert.equal((await stat(join(root,'skills',name,'scripts/example.sh'))).mode & 0o111, 0o111)
  }
  assert.deepEqual(await syncSkills({ root, check: true }), [])
  assert.deepEqual(await syncSkills({ root }), [])
})

test('check is read-only and build removes stale authored copies and repairs drift', async t => {
  const { root, put } = await fixture(t)
  await syncSkills({ root })
  await put('skills/jig/stale.md', 'obsolete')
  await put('skills/jig/SKILL.md', 'stale')
  await chmod(join(root,'skills/jig/scripts/example.sh'),0o644)
  await assert.rejects(syncSkills({ root, check: true }), /stale/)
  assert.equal(await readFile(join(root,'skills/jig/SKILL.md'),'utf8'), 'stale')
  await syncSkills({ root })
  await assert.rejects(readFile(join(root,'skills/jig/stale.md')), /ENOENT/)
  await syncSkills({ root, check: true })
})

test('invalid later source never changes earlier published files', async t => {
  const { root, put } = await fixture(t)
  await syncSkills({ root })
  await put('.sources/bonsai/skills/bonsai/reference/guide.md', 'new')
  for (const entry of [
    '---\nname: sley\ndescription: test\n---\n[bad](../secret)',
    '---\nname: wrong\ndescription: test\n---',
    '---\nname: sley\ndescription: [invalid\n---',
    '---\nname: sley\ndescription: test\n---\n[bad](missing.md)',
  ]) {
    await put('.sources/sley/skills/sley/SKILL.md',entry)
    await assert.rejects(syncSkills({ root }))
    assert.equal(await readFile(join(root,'skills/bonsai/reference/guide.md'),'utf8'), '# Guide\n')
  }
})

test('missing bundle, private files and source or output symlinks are rejected', async t => {
  const { root, put } = await fixture(t)
  await syncSkills({ root })
  const source = join(root,'.sources/sley/skills/sley')
  await symlink(join(source,'LICENSE'), join(source,'link'))
  await assert.rejects(syncSkills({ root }), /Symbolic link/)
  await rm(join(source,'link'))
  await put('.sources/sley/skills/sley/.private','no')
  await assert.rejects(syncSkills({ root }), /Unsafe skill path/)
  await rm(join(source,'.private'))
  await rm(join(root,'skills/sley'),{recursive:true})
  await symlink(source,join(root,'skills/sley'))
  await assert.rejects(syncSkills({ root }), /real directory/)
  await rm(join(root,'skills/sley'))
  await rm(join(source,'SKILL.md'))
  await assert.rejects(syncSkills({ root }), /Missing SKILL.md/)
})

test('missing license blocks publication and removing a registry entry requires reviewed snapshot removal', async t => {
  const { root, put, config } = await fixture(t)
  await syncSkills({ root })
  await rm(join(root,'.sources/sley/skills/sley/LICENSE'))
  await assert.rejects(syncSkills({ root }), /Missing license/)
  delete config.skills.sley
  await put('sources.json',JSON.stringify(config))
  await assert.rejects(syncSkills({ root }), /Unregistered catalog entry/)
  assert.ok((await readdir(join(root,'skills'))).includes('sley'))
  await rm(join(root,'skills/sley'),{recursive:true})
  await syncSkills({ root,check:true })
})

test('registry rejects foreign repositories, branches, paths and extra fields', async t => {
  const { root, put, config } = await fixture(t)
  for (const patch of [{repository:'other/jig'}, {ref:'topic'}, {path:'../private'}, {unexpected:true}]) {
    const invalid = structuredClone(config)
    Object.assign(invalid.skills.jig,patch)
    await put('sources.json',JSON.stringify(invalid))
    await assert.rejects(syncSkills({ root }), /Unapproved|Invalid/)
  }
})
