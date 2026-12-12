import { toBlob } from 'html-to-image'
import { zipSync } from 'fflate'

export function download(name, blob) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name.replace(/[\\/:*?"<>|]/g, '_')
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}

export async function png(node) {
  if (node.tagName === 'IMG') {
    const res = await fetch(node.src)
    if (!res.ok) throw new Error('找不到归档图片')
    return res.blob()
  }
  await document.fonts.ready
  await Promise.all([...node.querySelectorAll('img')].map(img => img.decode()))
  const blob = await toBlob(node, { pixelRatio: 2, skipFonts: true })
  if (!blob?.size) throw new Error('图片导出失败')
  return blob
}

export async function exportPages(root, title) {
  const pages = {}
  for (const node of root.querySelectorAll('[data-slide]')) {
    const index = node.closest('[data-page]').dataset.page
    pages[index.padStart(2, '0') + '.png'] = new Uint8Array(await (await png(node)).arrayBuffer())
  }
  download(title + '.zip', new Blob([zipSync(pages, { level: 0 })], { type: 'application/zip' }))
}
