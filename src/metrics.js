const counts = ['impressions', 'views', 'likes', 'saves', 'comments', 'shares', 'follows']
const rates = ['male', 'ctr', 'engagementRate']
export const sources = ['首页推荐', '搜索', '个人主页', '关注页面', '其他来源']
const percent = n => Number.isFinite(n) && n >= 0 && n <= 100

// 省略表示保留，null 表示清空。整条校验通过后才写入。
export function metricPatch(input, previous = {}) {
  const patch = {}
  for (const [key, value] of Object.entries(input ?? {})) {
    if (key === 'traffic' && value !== null) {
      if (typeof value !== 'object' || Array.isArray(value)) throw new Error('观看来源格式错误')
      const traffic = { ...previous.traffic }
      for (const [source, share] of Object.entries(value)) {
        if (!sources.includes(source) || (share !== null && !percent(share))) throw new Error('观看来源格式错误')
        traffic[source] = share
      }
      patch.traffic = traffic
      continue
    }
    let valid
    if (counts.includes(key)) valid = Number.isSafeInteger(value) && value >= 0
    else if (rates.includes(key)) valid = percent(value)
    else if (key === 'boosted') valid = typeof value === 'boolean'
    else if (key === 'avgWatchSeconds') valid = Number.isFinite(value) && value >= 0
    else if (key !== 'traffic') throw new Error('不支持的复盘字段')
    if (value !== null && !valid) throw new Error('复盘指标数值无效')
    patch[key] = value
  }
  if (!Object.keys(patch).length) throw new Error('未提供复盘数据')
  return patch
}

// 复盘列表和工具都按内容、平台选择同一条记录。
export function postRows(items, metrics) {
  return items.filter(i => i.status === 'published').flatMap(item => {
    const rows = new Map()
    for (const m of metrics) {
      if (m.itemId !== item.id || (m.sample && !item.sample)) continue
      const old = rows.get(m.platform)
      if (!old || m.cumulative || (!old.cumulative && (m.externalId || !old.externalId))) rows.set(m.platform, m)
    }
    if (!rows.size) rows.set(item.platform || '小红书', {})
    return [...rows].map(([platform, metric]) => ({ item, platform, metric }))
  })
}

export function ratesFor(m) {
  const ctr = m.views != null && m.impressions > 0 ? 100 * m.views / m.impressions : null
  const engagement = m.views > 0 && m.likes != null && m.saves != null
    ? 100 * (m.likes + m.saves + (m.comments ?? 0)) / m.views : null
  return { ctr: m.ctr ?? ctr, engagementRate: m.engagementRate ?? engagement }
}
