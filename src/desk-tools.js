import { applyOps, PLATFORMS } from './ops.js'
import { sources, postRows } from './metrics.js'

const string = { type: 'string' }
const number = { type: 'number' }
const object = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false })
const output = { schema: string, render: (_, text) => [{ type: 'text', text }] }

export function deskTools(store) {
  const write = (label, op) => store.mutate(label, state => {
    const { errors, receipts } = applyOps(state, [op])
    if (errors.length) throw new Error(errors[0])
    return JSON.stringify(receipts[0])
  })
  return [
    {
      name: 'media_find_posts', description: '查找已发布内容及各平台复盘数据。按标题片段查找，留空列出最近内容。匹配不唯一时先向用户核实。',
      parameters: object({ query: string, offset: { type: 'integer' } }), output,
      async execute({ query = '', offset = 0 }) {
        const { items, metrics } = await store.read()
        const posts = items.filter(i => !i.sample && i.status === 'published' &&
          [i.title, i.production?.title].some(t => t?.toLowerCase().includes(query.trim().toLowerCase())))
          .sort((a,b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''))
        return JSON.stringify({ total: posts.length, posts: posts.slice(offset, offset + 30).map(i => ({
          itemId: i.id, title: i.production?.title || i.title, platform: i.platform, publishedAt: i.publishedAt,
          metrics: postRows([i], metrics).map(r => r.metric).filter(m => m.id)
        })) })
      }
    },
    {
      name: 'media_update_metrics',
      description: '用户要求录入后台截图时，合并同篇截图并用 media_find_posts 定位唯一帖子，直接更新指定平台累计值。只传明确可读字段，不猜测，百分比填 24 表示 24%。ctr 是封面点击率，male 是男性占比，follows 是涨粉，boosted 是投流。忽略城市和年龄。',
      parameters: object({ itemId: string, platform: { ...string, enum: PLATFORMS }, data: object({
        boosted: { type: 'boolean' }, impressions: number, views: number, likes: number, saves: number,
        shares: number, comments: number, follows: number, ctr: number, engagementRate: number, male: number,
        avgWatchSeconds: number, traffic: object(Object.fromEntries(sources.map(key => [key, number])))
      }) }, ['itemId','platform','data']), output,
      execute: ({ itemId, platform, data }) => write('录入复盘', { op: 'upsert_metric', itemId, platform, data })
    },
    {
      name: 'moderu_create_draft',
      description: '创建模志稿件。传 JSON 字符串 {topic,title,body,tags:string[],sources:[{title,url}],slides:[]}。每页有 kind 和 title。cover 支持 kicker/sub/models，list 有 items[{label,text,model?,meta?}] 最多6项，table 有 columns 和 rows 字符串矩阵最多4列8行，timeline 有 items[{date,label,text}] 最多8项，quote 有 text/by。不带 stats。',
      parameters: object({ json: string }, ['json']), output,
      execute({ json }) {
        const draft = JSON.parse(json)
        if (draft?.stats) throw new Error('新稿不能带复盘数据')
        return write('创建模志稿件', { op: 'save_moderu', draft })
      }
    }
  ]
}
