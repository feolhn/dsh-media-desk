import { metricPatch } from './metrics.js'

export const templates = ['cover', 'list', 'table', 'timeline', 'quote']
const legacy = ['model', 'company', 'calendar', 'releases']
const string = s => typeof s === 'string'
const strings = arr => Array.isArray(arr) && arr.every(string)

function validSlide(s) {
  if (!s || !string(s.kind)) return false
  if (legacy.includes(s.kind)) return true
  if (!templates.includes(s.kind)) return false
  if (s.background !== undefined && !['black', 'brand'].includes(s.background)) return false
  for (const [size, max] of [[s.titleSize, s.kind === 'cover' ? 72 : 36], [s.bodySize, 32]]) {
    if (size !== undefined && (!Number.isInteger(size) || size < 1 || size > max)) return false
  }
  for (const key of ['title', 'sub', 'kicker', 'text', 'by']) {
    if (s[key] != null && !string(s[key])) return false
  }
  if (s.kind === 'quote') return !!s.text
  if (!s.title) return false
  if (s.kind === 'cover') return !s.models || strings(s.models)
  if (s.kind === 'table') {
    return strings(s.columns) && s.columns.length > 0 && s.columns.length <= 4 &&
      Array.isArray(s.rows) && s.rows.length <= 8 && s.rows.every(r => strings(r) && r.length === s.columns.length)
  }
  return Array.isArray(s.items) && s.items.length <= (s.kind === 'list' ? 6 : 8) &&
    s.items.every(it => it && ['model','label','meta','text','date'].every(k => it[k] == null || string(it[k])) &&
      string(s.kind === 'timeline' ? it.date : it.text))
}

export function parseDraft(value) {
  let draft = value
  if (string(value)) {
    try { draft = JSON.parse(value.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')) }
    catch { throw new Error('JSON 格式错误，请检查括号、引号和逗号') }
  }
  if (!draft || !string(draft.title) || !draft.title.trim() || !string(draft.body) ||
      !strings(draft.tags) || !Array.isArray(draft.slides)) throw new Error('需要 title、body、tags 和 slides')
  if (JSON.stringify(draft).length > 200000 || draft.slides.length > 30) throw new Error('稿件过大')
  draft.slides.forEach((slide, index) => {
    if (!validSlide(slide)) throw new Error(`第 ${index + 1} 页格式或数量有误，请检查模板字段和行列数`)
  })
  if (draft.title.length > 40000 || draft.body.length > 40000 || draft.tags.length > 24) throw new Error('文案或标签超出工作台限制')
  if (draft.stats != null) metricPatch(draft.stats)
  return draft
}

// 内容字段由工作台管理，只有排版和来源等额外信息放入独立命名空间。
export function saveDraft(state, op, now, actions) {
  const { title, body, tags, stats, ...layout } = parseDraft(op.draft)
  const fields = { title, body, tags: tags.filter(Boolean) }
  const receipt = op.id ? actions.update_item(state, { id: op.id, ...fields })
    : actions.add_item(state, { ...fields, kind: 'image', platform: '小红书', status: stats ? 'published' : 'draft' }, now)
  const item = state.items.find(i => i.id === receipt.target)
  item.moderu = layout
  if (!op.id && stats) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(op.day) && Number.isFinite(Date.parse(op.day))) item.publishedAt = new Date(op.day + 'T12:00:00+08:00').toISOString()
    actions.upsert_metric(state, { itemId: item.id, platform: '小红书', data: stats }, now)
  }
  return receipt
}

// 编辑器和原生对话使用同一份稿件格式，不附带复盘、归档文件路径等工作台数据。
export function toDraft({ title, body, tags, moderu }) {
  return { title, body, tags, slides: [], ...moderu }
}
