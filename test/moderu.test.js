import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { applyOps } from '../src/ops.js'
import { Store } from '../src/store.js'
import { deskTools } from '../src/desk-tools.js'
import { parseDraft, templates } from '../src/moderu.js'
import { postRows, ratesFor } from '../src/metrics.js'

const draft = {
  topic: 'draft', title: '测试图文', body: '正文', tags: ['AI'],
  slides: [
    { kind: 'cover', title: '首图', models: ['Kimi'] },
    { kind: 'list', title: '列表', items: [{ label: 'A', text: 'B' }] },
    { kind: 'table', title: '表格', columns: ['C'], rows: [['D']] },
    { kind: 'timeline', title: '时间线', items: [{ date: '2026-11', text: 'E' }] },
    { kind: 'quote', text: 'F' }
  ]
}

test('五种模板和 Markdown 代码块可导入，错误字段指出页码', () => {
  const parsed = parseDraft('```json\n' + JSON.stringify(draft) + '\n```')
  assert.deepEqual(parsed.slides.map(s => s.kind), templates)
  for (const bad of [{kind:'cover',title:{}}, {kind:'timeline',title:'t',items:[{}]}, {kind:'table',title:'t',columns:['A'],rows:[[]]}]) {
    assert.throws(() => parseDraft({ ...draft, slides: [bad] }), /第 1 页/)
  }
})

test('旧稿按日期导入，保留旧数据页，后续编辑不重复写入复盘', () => {
  const state = { items: [], metrics: [] }
  const legacy = { ...draft, slides: [{ kind:'company',company:'x' }], stats:{ views:20, male:0, boosted:false } }
  const op = { op:'save_moderu', draft:legacy, day:'2026-11-11' }
  assert.deepEqual(applyOps(state,[op]).errors, [])
  const [item] = state.items
  assert.equal(item.status, 'published')
  assert.equal(item.publishedAt.slice(0,10), op.day)
  assert.deepEqual(item.moderu.slides, legacy.slides)
  assert.equal(item.moderu.stats, undefined)
  assert.deepEqual(applyOps(state,[{ ...op, id:item.id, draft:{ ...draft, title:'改稿' } }]).errors, [])
  assert.equal(state.items.length,1)
  assert.equal(item.title,'改稿')
  assert.equal(state.metrics.length,1)
  assert.equal(state.metrics[0].male,0)
  assert.equal(state.metrics[0].boosted,false)
  assert.equal(applyOps(state,[{...op,draft:{...legacy,stats:{age:5}}}]).errors.length,1)
  assert.equal(state.items.length,1)
})

test('DSH 工具创建、查询、按平台局部更新、重新加载和撤销', async t => {
  const root = await mkdtemp(join(tmpdir(),'moderu-'))
  t.after(() => rm(root,{ recursive:true, force:true }))
  const store = new Store(root)
  const [find,update,create] = deskTools(store)
  const { target:itemId } = JSON.parse(await create.execute({json:JSON.stringify(draft)}))
  await assert.rejects(update.execute({ itemId, platform:'X',data:{views:1} }))
  await store.mutate('发布',state => applyOps(state,[{op:'update_item',id:itemId,status:'published'}]))
  const data = { impressions:16677,views:3710,ctr:24,engagementRate:1.5,likes:25,saves:16,comments:6 }
  await update.execute({itemId,platform:'小红书',data})
  await update.execute({itemId,platform:'小红书',data:{traffic:{搜索:23.4},male:93}})
  await update.execute({itemId,platform:'X',data:{views:10}})
  const result = JSON.parse(await find.execute({query:'测试图文'}))
  assert.equal(result.total,1)
  assert.equal(result.posts[0].metrics.length,2)
  const state = await new Store(root).read()
  const rows = postRows(state.items.filter(i => i.id === itemId),state.metrics)
  assert.equal(rows.length,2)
  assert.equal(rows[0].metric.traffic.搜索,23.4)
  assert.deepEqual(ratesFor(rows[0].metric), {ctr:24,engagementRate:1.5})
  assert.deepEqual(ratesFor(rows[1].metric), {ctr:null,engagementRate:null})
  await store.undoLast()
  assert.equal(JSON.parse(await find.execute({query:'测试图文'})).posts[0].metrics.length,1)
})

test('模志原生对话读取同版提示词和唯一参考稿，歧义时只列候选', async t => {
  const root = await mkdtemp(join(tmpdir(),'moderu-read-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const reference = { ...draft, sources: [{ title: '资料', url: 'https://example.com' }] }
  const { title, body, tags, ...moderu } = reference
  const item = { id: 'a', title, body, tags, moderu, status: 'draft', moderuArchive: ['private'] }
  const items = [item, { ...item, id:'b', title:'测试图文续篇', status:'published' },
    { ...item, id:'c', sample:true }, { ...item, id:'d', moderu:undefined }]
  const tools = deskTools({ root, read: async () => ({ items }) })
  const readPrompt = () => tools.find(t => t.name === 'moderu_get_prompt').execute({})
  const prompt = await readPrompt()
  const file = join(root, 'prompt.md')
  await writeFile(file, '个人规范')
  assert.equal(await readPrompt(), '个人规范')
  await writeFile(file, '最新规范')
  assert.equal(await readPrompt(), '最新规范')
  await rm(file)
  assert.equal(await readPrompt(), prompt)
  assert.match(prompt, /确认输出/)
  for (const kind of templates) assert.ok(prompt.includes(kind))
  const get = async args => JSON.parse(await tools.find(t => t.name === 'moderu_get_draft').execute(args))
  assert.equal((await get({})).matches.length, 2)
  const choices = (await get({ query:'测试' })).matches
  assert.deepEqual(choices.map(m => m.itemId), ['a','b'])
  assert.ok(choices.every(m => !('body' in m)))
  assert.deepEqual(await get({ itemId:'a' }), { itemId:'a', draft:reference })
  assert.equal((await get({ query:'续篇' })).itemId,'b')
  assert.deepEqual(await get({ itemId:'c' }), {matches:[]})
})

test('封面主题与逐页字号随稿件保存，不修改厂商信息', () => {
  const state = { items: [], metrics: [] }
  const slides = [{ ...draft.slides[0], background: 'black', titleSize: 42 }, { ...draft.slides[1], titleSize: 24, bodySize: 15 }]
  assert.deepEqual(applyOps(state,[{ op:'save_moderu',draft:{...draft,slides} }]).errors, [])
  assert.deepEqual(state.items[0].moderu.slides, slides)
  for (const invalid of [{ titleSize: 99 }, { bodySize: -1 }, { background: 'x' }]) {
    assert.throws(() => parseDraft({ ...draft, slides: [{ ...slides[0], ...invalid }] }))
  }
})
