import { _t } from '../core/i18n.js'
// التصدير والاستيراد — كل الصيغ مجانية
import { platform, b64ToBytes, b64ToText } from '../core/platform.js'
import { stripHtml, walk } from '../core/store.js'
import { markdownToTree } from '../ai/ai.js'

export const safeName = s => (stripHtml(s) || 'IBRA MIND').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80)
const dataUrlB64 = u => String(u).slice(String(u).indexOf(',') + 1)

// ---------- شجرة بسيطة ↔ عقد المحرك ----------
export function treeToSmm(t) {
  return { data: { text: t.title || '' }, children: (t.children || []).map(treeToSmm) }
}
export function smmToTree(n) {
  return { title: stripHtml(n?.data?.text), note: stripHtml(n?.data?.note || ''), children: (n?.children || []).map(smmToTree) }
}
export function toMarkdown(root) {
  const lines = []
  walk(root, (n, d) => {
    const t = stripHtml(n.data?.text) || ' '
    if (d === 0) lines.push('# ' + t)
    else if (d <= 2) lines.push('#'.repeat(d + 1) + ' ' + t)
    else lines.push('  '.repeat(d - 3) + '- ' + t)
    const note = stripHtml(n.data?.note || '')
    if (note) lines.push('', '> ' + note.replace(/\n/g, '\n> '), '')
  })
  return lines.join('\n') + '\n'
}
export function toIndentedText(root) {
  const out = []
  walk(root, (n, d) => out.push('\t'.repeat(d) + (stripHtml(n.data?.text) || '')))
  return out.join('\n')
}

// ---------- تصدير ----------
export async function exportMap(mm, type, { title, sheetName, transparent = false, onlyNode } = {}) {
  await (await import('./exportfont.js')).preloadExportFont()
  const name = safeName(title) + (sheetName ? ' - ' + safeName(sheetName) : '')
  const root = mm.getData()
  switch (type) {
    case 'png': case 'png-t': case 'jpg': {
      const fmt = type === 'jpg' ? 'jpg' : 'png'
      const url = await mm.export(fmt, false, name, type === 'png-t' || transparent, onlyNode || null, false)
      return platform.saveFile(`${name}.${fmt}`, dataUrlB64(url), { encoding: 'base64', filters: [{ name: _t('صورة'), extensions: [fmt] }] })
    }
    case 'svg': {
      const url = await mm.export('svg', false, name)
      return platform.saveFile(`${name}.svg`, dataUrlB64(url), { encoding: 'base64', filters: [{ name: 'SVG', extensions: ['svg'] }] })
    }
    case 'pdf': {
      const url = await mm.export('pdf', false, name, transparent, true)
      return platform.saveFile(`${name}.pdf`, dataUrlB64(url), { encoding: 'base64', filters: [{ name: 'PDF', extensions: ['pdf'] }] })
    }
    case 'xmind': {
      const url = await mm.export('xmind', false, name)
      return platform.saveFile(`${name}.xmind`, dataUrlB64(url), { encoding: 'base64', filters: [{ name: 'XMind', extensions: ['xmind'] }] })
    }
    case 'md':
      return platform.saveFile(`${name}.md`, toMarkdown(root), { filters: [{ name: 'Markdown', extensions: ['md'] }] })
    case 'txt':
      return platform.saveFile(`${name}.txt`, toIndentedText(root), { filters: [{ name: _t('نص'), extensions: ['txt'] }] })
    case 'docx': {
      const b64 = await toDocx(root, name)
      return platform.saveFile(`${name}.docx`, b64, { encoding: 'base64', filters: [{ name: 'Word', extensions: ['docx'] }] })
    }
    case 'opml': {
      const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
      const rec = n => `<outline text="${x(stripHtml(n.data?.text))}">${(n.children || []).map(rec).join('')}</outline>`
      const xml = `<?xml version="1.0" encoding="UTF-8"?><opml version="2.0"><head><title>${x(name)}</title></head><body>${rec(root)}</body></opml>`
      return platform.saveFile(`${name}.opml`, xml, { filters: [{ name: 'OPML', extensions: ['opml'] }] })
    }
  }
}

async function toDocx(root, title) {
  const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } = await import('docx')
  const kids = []
  const H = [HeadingLevel.TITLE, HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3]
  const rtlOf = t => /[\u0600-\u06FF]/.test(t)
  walk(root, (n, d) => {
    const text = stripHtml(n.data?.text) || ' '
    const rtl = rtlOf(text)
    const al = rtl ? AlignmentType.RIGHT : AlignmentType.LEFT
    const run = new TextRun({ text, rightToLeft: rtl, font: 'Arial', size: d === 0 ? 40 : d < 4 ? 30 - d * 3 : 24 })
    if (d < 4) kids.push(new Paragraph({ heading: H[d], bidirectional: rtl, alignment: al, children: [run] }))
    else kids.push(new Paragraph({ bidirectional: rtl, alignment: al, bullet: { level: Math.min(d - 4, 8) }, children: [run] }))
    const note = stripHtml(n.data?.note || '')
    if (note) { const nr = rtlOf(note); kids.push(new Paragraph({ bidirectional: nr, alignment: nr ? AlignmentType.RIGHT : AlignmentType.LEFT, children: [new TextRun({ text: note, rightToLeft: nr, italics: true, color: '666666', font: 'Arial', size: 22 })] })) }
  })
  const doc = new Document({ creator: 'IBRA MIND', title, sections: [{ properties: {}, children: kids }] })
  const blob = await Packer.toBlob(doc)
  const buf = new Uint8Array(await blob.arrayBuffer())
  const { bytesToB64 } = await import('../core/platform.js')
  return bytesToB64(buf)
}

// ---------- استيراد ----------
// يرجّع { title, sheets:[{name, data:{root, layout?, theme?}}] } أو { needsAI: text }
export async function importFile(file) {
  const name = file.name, low = name.toLowerCase()
  const base = name.replace(/\.[^.]+$/, '')
  const one = (root, extra = {}) => ({ title: stripHtml(root?.data?.text) || base, sheets: [{ name: _t('لوحة 1'), data: { root, ...extra } }] })

  if (low.endsWith('.ibmind')) {
    const doc = JSON.parse(b64ToText(file.base64))
    if (doc.type === 'flowchart') return { title: doc.title || base, flowchart: doc.content }
    return { title: doc.title || base, sheets: doc.content?.sheets || [] }
  }
  if (low.endsWith('.json') || low.endsWith('.smm')) {
    const j = JSON.parse(b64ToText(file.base64))
    if (j.app === 'IBRA MIND') return { title: j.title || base, sheets: j.content?.sheets || [], flowchart: j.type === 'flowchart' ? j.content : undefined }
    if (j.root) return one(j.root, { layout: j.layout, theme: j.theme })
    if (j.data && j.children) return one(j)
    const t = markdownToTree(JSON.stringify(j, null, 2)); return one(treeToSmm(t))
  }
  if (low.endsWith('.xmind')) {
    const { default: xmind } = await import('simple-mind-map/src/parse/xmind.js')
    const data = await xmind.parseXmindFile(b64ToBytes(file.base64))
    const list = Array.isArray(data) ? data : [data]
    return { title: stripHtml(list[0]?.data?.text) || base, sheets: list.map((r, i) => ({ name: _t('لوحة ') + (i + 1), data: { root: r } })) }
  }
  if (low.endsWith('.md') || low.endsWith('.markdown')) {
    return one(treeToSmm(markdownToTree(b64ToText(file.base64))))
  }
  if (low.endsWith('.txt')) {
    const t = markdownToTree(b64ToText(file.base64))
    if (!t.title || t.title === _t('خريطة')) t.title = base
    return one(treeToSmm(t))
  }
  if (low.endsWith('.mm') || low.endsWith('.opml')) {
    const xml = new DOMParser().parseFromString(b64ToText(file.base64), 'text/xml')
    const tag = low.endsWith('.mm') ? 'node' : 'outline'
    const attr = low.endsWith('.mm') ? 'TEXT' : 'text'
    const conv = e => ({ data: { text: e.getAttribute(attr) || '' }, children: [...e.children].filter(c => c.tagName === tag).map(conv) })
    const first = xml.querySelector(low.endsWith('.mm') ? 'map > node' : 'body > outline')
    if (!first) throw new Error(_t('الملف فارغ أو تالف'))
    return one(conv(first))
  }
  if (low.endsWith('.docx')) {
    const mammoth = (await import('mammoth/mammoth.browser.js')).default
    const { value: html } = await mammoth.convertToHtml({ arrayBuffer: b64ToBytes(file.base64).buffer })
    const d = new DOMParser().parseFromString(html, 'text/html')
    const md = []
    d.body.querySelectorAll('h1,h2,h3,h4,h5,h6,li,p').forEach(e => {
      const t = e.textContent.trim(); if (!t) return
      if (/^H\d$/.test(e.tagName)) md.push('#'.repeat(+e.tagName[1]) + ' ' + t)
      else if (e.tagName === 'LI') md.push('- ' + t)
    })
    if (md.filter(l => l.startsWith('#')).length >= 2) {
      const t = markdownToTree(md.join('\n')); if (!t.title || t.title === _t('خريطة')) t.title = base
      return one(treeToSmm(t))
    }
    return { needsAI: d.body.textContent, title: base }
  }
  if (/\.(pdf|pptx|png|jpe?g|webp|mp3|wav|m4a)$/.test(low)) return { needsAI: true, title: base }
  throw new Error(_t('صيغة غير مدعومة: ') + name)
}

export const IMPORT_ACCEPT = '.ibmind,.json,.smm,.xmind,.md,.markdown,.txt,.mm,.opml,.docx'
export const IMPORT_FILTERS = [{ name: _t('خرائط ومستندات'), extensions: ['ibmind', 'json', 'smm', 'xmind', 'md', 'markdown', 'txt', 'mm', 'opml', 'docx'] }]
