import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyOps } from '../src/ops.js'
import { computeInsights } from '../src/learn.js'

function setup() {
  const state = { items: [{ id: 'a', status: 'published' }], accounts: [], metrics: [] }
  const update = (data, platform = '小红书') => applyOps(state, [{ op: 'upsert_metric', itemId: 'a', platform, data }]).errors
  return { state, update }
}

test('累计值按平台覆盖，缺省字段保留，零与未知分开', () => {
  const { state, update } = setup()
  assert.deepEqual(update({ views: 10, likes: 2, traffic: { 搜索: 23.4 } }), [])
  assert.deepEqual(update({ views: 20, likes: 0, male: null, traffic: { 首页推荐: 61 } }), [])
  assert.deepEqual(update({ views: 30 }, 'X'), [])
  assert.equal(state.metrics.length, 2)
  const [row] = state.metrics
  assert.equal(row.likes, 0)
  assert.equal(row.male, null)
  assert.deepEqual(row.traffic, { 搜索: 23.4, 首页推荐: 61 })
  assert.equal(computeInsights(state).views, 50)
  assert.deepEqual(computeInsights(state).top.map(m => [m.platform, m.views]), [['X', 30], ['小红书', 20]])
})

test('无效输入不部分写入，拒绝额外画像', () => {
  const { state, update } = setup()
  for (const invalid of [{ age: {} }, { city: {} }, { male: 101 }, { likes: -1 }]) {
    assert.equal(update({ views: 1, ...invalid }).length, 1)
  }
  assert.equal(state.metrics.length, 0)
})

test('旧行保留，录入累计数后同平台不重复统计', () => {
  const { state, update } = setup()
  for (const views of [10, 20]) applyOps(state, [{ op: 'add_metric', itemId: 'a', platform: '小红书', views }])
  assert.equal(computeInsights(state).views, 30)
  assert.deepEqual(update({ views: 40 }), [])
  assert.equal(computeInsights(state).views, 40)
})
