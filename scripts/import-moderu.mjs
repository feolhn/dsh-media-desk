// 一次性导入 llmrank 的 drafts 目录。默认只检查，显式 --write 才写入。
import { mkdir, readdir, readFile, writeFile, rename, copyFile, constants } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { applyOps } from '../src/ops.js'
import { parseDraft, templates } from '../src/moderu.js'

const [source, target, mode] = process.argv.slice(2)
if (!source || !target || (mode && mode !== '--write')) throw new Error('用法：node scripts/import-moderu.mjs <drafts目录> <media-desk目录> [--write]')
const file = resolve(target, 'state.json')
const before = await readFile(file, 'utf8')
const state = JSON.parse(before)
const seen = new Set(state.items.map(i => i.title))
const images = new Map()
const added = []
for (const name of (await readdir(source)).filter(f => /^\d{4}-\d\d-\d\d-.*\.json$/.test(f)).sort()) {
  const draft = parseDraft(await readFile(join(source,name), 'utf8'))
  if (seen.has(draft.title)) continue
  seen.add(draft.title)
  const { errors, receipts } = applyOps(state, [{ op: 'save_moderu', draft, day: name.slice(0,10) }])
  assert.deepEqual(errors, [])
  const item = state.items.find(i => i.id === receipts[0].target)
  const original = { title:item.title, body:item.body, tags:item.tags, ...item.moderu }
  const metric = state.metrics.find(m => m.itemId === item.id)
  if (draft.stats) original.stats = Object.fromEntries(Object.keys(draft.stats).map(k => [k, metric[k]]))
  assert.deepEqual(original, draft)
  added.push(item.id)
  for (const [index,slide] of draft.slides.entries()) {
    const legacy = !templates.includes(slide.kind)
    if (!legacy && index !== 0) continue
    const image = join(source,name.slice(0,-5), (index+1) + '.png')
    const data = await readFile(image).catch(err => { if (err.code !== 'ENOENT') throw err })
    if (!data) continue
    assert.equal(data.subarray(0,8).toString('hex'), '89504e470d0a1a0a')
    const filename = 'moderu_' + createHash('sha256').update(data).digest('hex') + '.png'
    const src = 'media-desk/files/' + filename
    images.set(filename, image)
    if (!index) item.media = { src, w:data.readUInt32BE(16), h:data.readUInt32BE(20) }
    if (legacy) (item.moderuArchive ??= []).push({ slide, src })
  }
}
const old = JSON.parse(before)
assert.deepEqual({ ...state, items: state.items.slice(added.length), metrics: state.metrics.slice(0,old.metrics.length) }, old)
console.log({ drafts: added.length, metrics:state.metrics.length-old.metrics.length, images:images.size, staticPages:state.items.filter(i => added.includes(i.id)).flatMap(i => i.moderuArchive ?? []).length })
if (mode === '--write' && added.length) {
  const backup = file + '.before-moderu-' + Date.now() + '.bak'
  await writeFile(backup, before, { flag:'wx', mode:0o600 })
  console.log('Backup', backup)
  await mkdir(join(target,'files'), { recursive:true })
  for (const [name,path] of images) {
    const dest = join(target,'files',name)
    await copyFile(path,dest,constants.COPYFILE_EXCL).catch(err => { if (err.code !== 'EEXIST') throw err })
    assert.ok((await readFile(dest)).equals(await readFile(path)))
  }
  const temp = file + '.moderu-' + process.pid
  await writeFile(temp, JSON.stringify(state), { flag:'wx', mode:0o600 })
  if (await readFile(file,'utf8') !== before) throw new Error('工作台数据已变化，已停止写入')
  await rename(temp,file)
  assert.deepEqual(JSON.parse(await readFile(file,'utf8')),state)
  console.log('Verified', file)
}
