import { _t } from './i18n.js'
// المكتبة: الملفات والمجلدات والمفضلة والقمامة — كلها محلية وبدون حدود
import { platform } from './platform.js'

export const uid = (n = 12) => {
  const a = 'abcdefghijklmnopqrstuvwxyz0123456789'
  let s = ''; const r = crypto.getRandomValues(new Uint8Array(n))
  for (const x of r) s += a[x % a.length]
  return s
}

let meta = null
const listeners = new Set()
export const onLibraryChange = fn => (listeners.add(fn), () => listeners.delete(fn))
const emit = () => listeners.forEach(f => { try { f() } catch (e) { console.error(e) } })

export async function loadMeta() {
  if (!meta) {
    meta = await platform.lib.meta()
    meta.docs ||= {}; meta.folders ||= []
  }
  return meta
}
async function saveMeta() { await platform.lib.saveMeta(meta); emit() }

export async function listDocs({ folder, trash = false, favorite = false, type } = {}) {
  await loadMeta()
  let list = Object.values(meta.docs).filter(d => !!d.deletedAt === trash)
  if (favorite) list = list.filter(d => d.favorite)
  if (folder !== undefined) list = list.filter(d => (d.folder || null) === folder)
  if (type) list = list.filter(d => d.type === type)
  return list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
}
export const getMeta = async id => (await loadMeta()).docs[id] || null

export async function createDoc({ type = 'mindmap', title = _t('خريطة بدون عنوان'), content, folder = null }) {
  await loadMeta()
  const id = uid()
  const now = Date.now()
  const doc = { app: 'IBRA MIND', format: 1, id, type, title, createdAt: now, updatedAt: now, content }
  await platform.lib.write(id, doc)
  meta.docs[id] = { id, type, title, folder, favorite: false, createdAt: now, updatedAt: now, preview: previewText(content), nodes: countNodes(content) }
  await saveMeta()
  return doc
}

export async function readDoc(id) { return platform.lib.read(id) }

export async function saveDoc(doc) {
  await loadMeta()
  doc.updatedAt = Date.now()
  await platform.lib.write(doc.id, doc)
  const m = meta.docs[doc.id] || (meta.docs[doc.id] = { id: doc.id, createdAt: doc.createdAt || Date.now(), folder: null, favorite: false })
  Object.assign(m, { type: doc.type, title: doc.title, updatedAt: doc.updatedAt, preview: previewText(doc.content), nodes: countNodes(doc.content) })
  await saveMeta()
}

export async function updateMeta(id, patch) { await loadMeta(); if (meta.docs[id]) { Object.assign(meta.docs[id], patch); await saveMeta() } }
export async function renameDoc(id, title) {
  const doc = await readDoc(id); if (!doc) return
  doc.title = title
  if (doc.type === 'mindmap' && doc.content?.sheets?.length === 1) {
    const root = doc.content.sheets[0].data?.root
    if (root?.data) { root.data.text = title; if (root.data.richText) root.data.richText = false }
  }
  await saveDoc(doc)
}
export async function duplicateDoc(id) {
  const doc = await readDoc(id); if (!doc) return null
  const m = await getMeta(id)
  return createDoc({ type: doc.type, title: doc.title + _t(' (نسخة)'), content: JSON.parse(JSON.stringify(doc.content)), folder: m?.folder || null })
}
export const trashDoc = id => updateMeta(id, { deletedAt: Date.now() })
export const restoreDoc = id => updateMeta(id, { deletedAt: null })
export async function deleteForever(id) { await loadMeta(); delete meta.docs[id]; await platform.lib.remove(id); await saveMeta() }
export async function emptyTrash() { for (const d of await listDocs({ trash: true })) await deleteForever(d.id) }

export async function folders() { await loadMeta(); return meta.folders }
export async function createFolder(name) { await loadMeta(); const f = { id: uid(8), name }; meta.folders.push(f); await saveMeta(); return f }
export async function renameFolder(id, name) { await loadMeta(); const f = meta.folders.find(x => x.id === id); if (f) { f.name = name; await saveMeta() } }
export async function deleteFolder(id) {
  await loadMeta()
  meta.folders = meta.folders.filter(f => f.id !== id)
  for (const d of Object.values(meta.docs)) if (d.folder === id) d.folder = null
  await saveMeta()
}

// بحث بالعناوين ومحتوى العقد
export async function searchDocs(q) {
  q = normalize(q); if (!q) return []
  await loadMeta()
  return Object.values(meta.docs).filter(d => !d.deletedAt && (normalize(d.title).includes(q) || normalize(d.preview || '').includes(q)))
}
export function normalize(s) {
  return String(s || '').toLowerCase().replace(/[ً-ٰٟ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim()
}

// ---------- أدوات الشجرة ----------
export function stripHtml(s) {
  if (!s) return ''
  if (!/[<&]/.test(s)) return s
  const d = document.createElement('div'); d.innerHTML = s
  return (d.textContent || '').replace(/​|﻿/g, '').trim()
}
export function walk(node, fn, depth = 0, parent = null) {
  if (!node) return
  fn(node, depth, parent)
  ;(node.children || []).forEach(c => walk(c, fn, depth + 1, node))
}
function previewText(content) {
  const out = []
  try {
    if (content?.sheets) for (const s of content.sheets) walk(s.data?.root, n => { const t = stripHtml(n.data?.text); if (t) out.push(t) })
    else if (content?.code) out.push(content.code)
  } catch {}
  return out.join(' · ').slice(0, 4000)
}
function countNodes(content) {
  let n = 0
  try { if (content?.sheets) for (const s of content.sheets) walk(s.data?.root, () => n++) } catch {}
  return n
}
