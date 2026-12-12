import React from 'react'
import { sources, postRows, ratesFor } from '../src/metrics.js'
import { dispatchOps, useDesk, loadDesk } from './desk.js'
import { PanelDialog as Dialog } from './ui.jsx'
import { displayItem, platformChoices, posterOf } from './util.js'

const fields = {
  impressions: '曝光', views: '观看', ctr: '封面点击率 %', engagementRate: '互动率 %',
  likes: '点赞', saves: '收藏', comments: '评论', shares: '转发', follows: '涨粉',
  avgWatchSeconds: '平均观看秒数', male: '男性占比 %'
}
const percent = ['male','ctr','engagementRate', ...sources]
const columns = { title: '标题', platform: '平台', impressions: '曝光', views: '观看', ctr: '点击率',
  likes: '赞', saves: '藏', comments: '评', shares: '转', engagementRate: '互动率', follows: '涨粉', male: '男:女' }

function Editor({ entry, rows, close }) {
  const [platform, choose] = React.useState(entry.platform)
  const [busy, setBusy] = React.useState(false)
  const { item } = entry
  const m = rows.find(r => r.item.id === item.id && r.platform === platform)?.metric || {}
  const save = async event => {
    event.preventDefault()
    const data = {}
    for (const [key, raw] of new FormData(event.currentTarget)) {
      const traffic = sources.includes(key)
      const value = raw === '' ? null : key === 'boosted' ? raw === 'true' : Number(raw)
      if (value === ((traffic ? m.traffic?.[key] : m[key]) ?? null)) continue
      if (traffic) (data.traffic ??= {})[key] = value
      else data[key] = value
    }
    if (!Object.keys(data).length) return close()
    setBusy(true)
    const result = await dispatchOps([{ op: 'upsert_metric', itemId: item.id, platform, data }], { label: '更新复盘' })
    setBusy(false)
    if (result && !result.errors?.length) close()
  }
  const input = ([key, label]) => <label key={key} className="md-field">{label}
    <input name={key} type="number" min="0" max={percent.includes(key) ? 100 : undefined}
      step={percent.includes(key) || key === 'avgWatchSeconds' ? 'any' : 1} placeholder="—"
      defaultValue={(sources.includes(key) ? m.traffic?.[key] : m[key]) ?? ''} />
  </label>
  return <Dialog title="单篇复盘" width={640} onClose={close}>
    <form key={platform} className="md-form" onSubmit={save}>
      <strong>{displayItem(item).title}</strong>
      <div className="md-stats-fields">
        <label className="md-field">平台<select value={platform} onChange={e => choose(e.target.value)}>
          {platformChoices().map(p => <option key={p}>{p}</option>)}</select></label>
        <label className="md-field">投流<select name="boosted" defaultValue={String(m.boosted ?? '')}>
          <option value="">未知</option><option value="true">已投流</option><option value="false">未投流</option>
        </select></label>
        {Object.entries(fields).map(input)}
      </div>
      <strong>观看来源 %</strong>
      <div className="md-stats-fields">{sources.map(s => input([s,s]))}</div>
      {m.updatedAt && <small>上次更新 {new Date(m.updatedAt).toLocaleString()}</small>}
      <div className="md-form-foot"><button disabled={busy} className="md-pill is-primary">保存数据</button></div>
    </form>
  </Dialog>
}

function cell(row, key) {
  const n = row[key]
  if (n == null) return '—'
  if (key === 'male') return n + ':' + Number((100 - n).toFixed(2))
  if (percent.includes(key)) return (row.metric[key] == null ? '≈' : '') + Number(n.toFixed(2)) + '%'
  return n
}

export function PostMetrics() {
  const state = useDesk(s => s.state)
  const [entry, edit] = React.useState(null)
  const [query, search] = React.useState('')
  const [platform, choose] = React.useState('')
  const [boost, setBoost] = React.useState('')
  const [days, setDays] = React.useState(0)
  const [[sort, dir], order] = React.useState(['publishedAt', -1])
  const published = state.items.filter(i => i.status === 'published' && !i.sample)
  const rows = postRows(published, state.metrics)
  const visible = rows.map(({ item, metric, platform }) => ({
    ...metric, ...ratesFor(metric), item, metric, platform, title: displayItem(item).title, publishedAt: item.publishedAt || metric.date
  })).filter(r => (!platform || platform === r.platform) && (!boost || boost === String(r.boosted)) &&
    (!days || Date.parse(r.publishedAt) >= Date.now() - days * 86400000) && r.title.toLowerCase().includes(query.toLowerCase()))
    .sort((a,b) => a[sort] == null ? Number(b[sort] != null) : b[sort] == null ? -1 :
      dir * (typeof a[sort] === 'string' ? a[sort].localeCompare(b[sort]) : a[sort] - b[sort]))
  return <>
  <section className="md-tile md-stats">
    <div className="md-stats-bar"><b>单篇复盘</b>
      <input aria-label="搜索标题" placeholder="搜索标题" value={query} onChange={e => search(e.target.value)} />
      <select aria-label="平台筛选" value={platform} onChange={e => choose(e.target.value)}><option value="">全部平台</option>
        {platformChoices().map(p => <option key={p}>{p}</option>)}</select>
      <select aria-label="投流筛选" value={boost} onChange={e => setBoost(e.target.value)}>
        <option value="">全部投流状态</option><option value="true">已投流</option><option value="false">未投流</option></select>
      <select aria-label="发布时间" value={days} onChange={e => setDays(+e.target.value)}>
        <option value="0">全部时间</option>{[7,30,90].map(n => <option value={n} key={n}>近 {n} 天</option>)}</select>
      <button className="md-pill" onClick={loadDesk}>刷新</button>
    </div>
    <div className="md-stats-scroll"><table><thead><tr>{Object.entries(columns).map(([key,label]) =>
      <th key={key}><button onClick={() => order([key, sort === key ? -dir : -1])}>{label}{sort === key ? dir > 0 ? ' ↑' : ' ↓' : ''}</button></th>)}</tr></thead>
      <tbody>{visible.map(r => {
        const cover = posterOf(displayItem(r.item))
        return <tr key={r.item.id + ':' + r.platform} onClick={() => edit(r)}>
          <td><button title={r.title}>{cover && <img src={cover} alt="" />}<span>{r.title}</span></button></td>
          {Object.keys(columns).slice(1).map(k => <td key={k}>{cell(r,k)}</td>)}
        </tr>
      })}</tbody></table></div>
    <small>{visible.length ? '点击标题录入或切换平台 · ≈ 为估算值' : '没有匹配的已发布内容'}</small>
  </section>
    {entry && <Editor entry={entry} rows={rows} close={() => edit(null)} />}
  </>
}
