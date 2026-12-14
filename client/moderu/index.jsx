import React from 'react'
import { dispatchOps, setDesk, useDesk, toast, report, uploadFile, loadDesk, fetchModeruPrompt } from '../desk.js'
import { PanelDialog as Dialog } from '../ui.jsx'
import { parseDraft, templates, toDraft } from '../../src/moderu.js'
import { SlideView, SlideControls } from './slides.jsx'
import { download, exportPages, png } from './export.js'
import css from './slides.css'

// 切换页面时保留未保存的输入，重新加载插件时从工作台恢复。
const pending = new Map()
const print = value => JSON.stringify(value, null, 2)
const supported = slide => templates.includes(slide.kind)
const empty = { topic: '', title: '', body: '', tags: [], slides: [] }

function Import({ close, items }) {
  const [text, change] = React.useState('')
  const [error, warn] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  async function submit(files) {
    setBusy(true)
    try {
      const seen = new Set(items.filter(i => i.moderu).map(i => i.title))
      const ops = []
      let skipped = 0
      for (const file of files) {
        const draft = parseDraft(await file.text())
        if (seen.has(draft.title)) { skipped++; continue }
        seen.add(draft.title)
        ops.push({ op: 'save_moderu', draft, day: file.name?.slice(0,10) })
      }
      if (!ops.length) throw new Error('同名稿件已存在，请直接编辑或修改标题')
      const result = await dispatchOps(ops, { label: '导入模志稿件', silent: true })
      if (!result || result.errors.length) throw new Error(result?.errors[0] || '导入失败')
      setDesk({ moderuId: result.receipts[0].target })
      toast(`已导入 ${ops.length} 篇，跳过同名 ${skipped} 篇`, { undo: true })
      close()
    } catch (err) { warn(err.message) }
    finally { setBusy(false) }
  }
  return <Dialog title="导入模志稿件" onClose={close} width={600}>
    <div className="md-form">
      <label className="md-field">粘贴 LLM 输出的 JSON
        <textarea rows={11} placeholder={print(empty)} value={text} onChange={e => change(e.target.value)} />
      </label>
      <small>也可多选旧稿。带 stats 的稿件将作为已发布的小红书内容导入，按文件名提取日期。同名稿件跳过。</small>
      {error && <p role="alert">{error}</p>}
      <div className="md-form-foot">
        <label className="md-pill">选择 JSON 文件<input type="file" hidden accept=".json" multiple disabled={busy}
          onChange={e => { const files = [...e.target.files]; e.target.value = ''; if (files.length) submit(files) }} /></label>
        <button className="md-pill is-primary" disabled={busy || !text.trim()} onClick={() => submit([{ text: () => text }])}>导入并预览</button>
      </div>
    </div>
  </Dialog>
}

function Editor({ item }) {
  const [, refresh] = React.useReducer(n => n + 1, 0)
  const draft = pending.get(item.id) ?? toDraft(item)
  const change = next => {
    pending.set(item.id, next)
    refresh()
  }
  const [raw, setRaw] = React.useState(null)
  const [error, warn] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const root = React.useRef(null)
  const patch = fields => change({ ...draft, ...fields })
  const archived = draft.slides.map(slide => item.moderuArchive?.find(entry => print(entry.slide) === print(slide))?.src)
  const pages = draft.slides.filter((slide,i) => supported(slide) || archived[i]).length
  const run = async fn => {
    setBusy(true)
    try { await fn() } catch (err) { report(err) } finally { setBusy(false) }
  }
  const save = async () => {
    const result = await dispatchOps([{ op: 'save_moderu', id: item.id, draft: parseDraft(draft) }], { label: '保存模志稿件' })
    if (result && !result.errors.length) {
      if (pending.get(item.id) === draft) pending.delete(item.id)
      refresh()
      toast('稿件已保存', { undo: true })
    }
  }
  const apply = () => {
    try {
      const next = parseDraft(raw)
      if (next.stats) throw new Error('已有稿件请在复盘页更新数据')
      change(next)
      setRaw(null)
      warn('')
    } catch (err) { warn(err.message) }
  }
  const copy = async () => {
    await navigator.clipboard.writeText([draft.title, draft.body, draft.tags.map(t => '#' + t).join(' ')].join('\n\n'))
    toast('已复制标题、正文和标签')
  }
  const cover = async node => {
    const { src } = await uploadFile(await png(node))
    await dispatchOps([{ op: 'update_item', id: item.id, media: { src, w: 750, h: 1000 } }], { label: '设为内容封面' })
  }
  return <>
    <div className="md-mz-bar">
      <button className="md-pill is-primary" disabled={busy} onClick={() => run(save)}>保存稿件</button>
      <button className="md-pill" onClick={() => { warn(''); setRaw(print(draft)) }}>编辑 JSON</button>
      <button className="md-pill" onClick={() => run(copy)}>复制文案</button>
      <button className="md-pill" onClick={() => download(draft.title + '.json', new Blob([print(draft)], { type: 'application/json' }))}>下载 JSON</button>
      <button className="md-pill" disabled={!pages || busy} onClick={() => run(() => exportPages(root.current, draft.title))}>导出 {pages} 张 PNG</button>
      {pending.has(item.id) && <small>有未保存的修改</small>}
    </div>
    <div className="md-mz-copy">
      <input aria-label="稿件标题" value={draft.title} onChange={e => patch({ title: e.target.value })} />
      <textarea aria-label="稿件正文" rows={6} value={draft.body} onChange={e => patch({ body: e.target.value })} />
      <input aria-label="标签" value={draft.tags.join(' ')} placeholder="标签用空格分隔"
        onChange={e => patch({ tags: e.target.value.split(' ') })} />
      <small>标题 {[...draft.title].length}/20 · 每段 X 字数估算 {draft.body.split(/\n\s*\n/).filter(Boolean).map(t =>
        [...t.trim()].reduce((n,c) => n + (c.codePointAt(0) <= 0x10ff ? 1 : 2), 0)).join(' · ')}</small>
      {Array.isArray(draft.sources) && draft.sources.length > 0 && <details><summary>核对来源</summary>
        {draft.sources.map((s,i) => <p key={i}>{String(s?.title || '')} {String(s?.url || '')}</p>)}
      </details>}
    </div>
    {pages < draft.slides.length && <p>旧版数据页保留在 JSON 中，不参与导出。可在「编辑 JSON」里替换。</p>}
    <div className="md-mz-pages" ref={root}>
      {draft.slides.map((slide, i) => <div className="studio-slide" key={i} data-page={i+1}>
        <div className="md-mz-bar"><b>{i+1} · {slide.kind}</b>
          {(supported(slide) || archived[i]) && <>
            <button className="md-pill" disabled={busy} onClick={e => {
              const node = e.currentTarget.closest('[data-page]').querySelector('[data-slide]')
              run(async () => download(draft.title + '-' + (i+1) + (slide.kind === 'cover' ? '-' + (node.dataset.vendor || 'black') : '') + '.png', await png(node)))
            }}>下载 PNG</button>
            <button className="md-pill" disabled={busy} onClick={e => {
              const node = e.currentTarget.closest('[data-page]').querySelector('[data-slide]')
              run(() => cover(node))
            }}>设为封面</button>
          </>}
        </div>
        {supported(slide) && <SlideControls slide={slide} change={fields => patch({
          slides: draft.slides.map((page, index) => index === i ? { ...page, ...fields } : page)
        })} />}
        {supported(slide) ? <SlideView slide={slide} /> : archived[i] ?
          <><img data-slide="" className="md-mz-archive" src={archived[i]} alt="旧版图文" /><small>已归档的静态图片</small></> :
          <small>旧版数据页，未渲染</small>}
      </div>)}
    </div>
    {raw !== null && <Dialog title="编辑 JSON" width={720} onClose={() => setRaw(null)}>
      <div className="md-form">
        <textarea rows={18} value={raw} onChange={e => setRaw(e.target.value)} aria-label="稿件 JSON" />
        {error && <p role="alert">{error}</p>}
        <button className="md-pill is-primary" onClick={apply}>应用到预览</button>
      </div>
    </Dialog>}
  </>
}

export function Moderu() {
  const items = useDesk(s => s.state.items)
  const id = useDesk(s => s.moderuId)
  const [adding, show] = React.useState(false)
  const drafts = items.filter(i => i.moderu || i.id === id)
  const item = drafts.find(i => i.id === id) || drafts[0]
  return <div className="md-board-page md-mz">
    <style>{css}</style>
    <section className="md-mz-panel">
      <div className="md-mz-bar"><h2>模志</h2>
        {item && <select aria-label="选择稿件" value={item.id} onChange={e => setDesk({ moderuId: e.target.value })}>
          {drafts.map(i => <option key={i.id} value={i.id}>{i.title}</option>)}</select>}
        <button className="md-pill is-primary" onClick={() => show(true)}>导入 JSON</button>
        <button className="md-pill" onClick={() => fetchModeruPrompt().then(({ prompt }) => navigator.clipboard.writeText(prompt)).then(() => toast('已复制写稿提示词')).catch(report)}>复制写稿提示词</button>
        <button className="md-pill" onClick={loadDesk}>刷新</button>
      </div>
      {item ? <Editor key={item.id} item={item} /> : <p>粘贴稿件或选择旧稿，预览封面、列表、表格、时间线和金句。</p>}
    </section>
    {adding && <Import close={() => show(false)} items={items} />}
  </div>
}
