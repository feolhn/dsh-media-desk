import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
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
