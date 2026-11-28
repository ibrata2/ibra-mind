import { _t, isEn } from '../core/i18n.js'
// أدوات واجهة صغيرة: عناصر، نوافذ، قوائم، تنبيهات
import { icon } from './icons.js'

export const $ = (s, r = document) => r.querySelector(s)
export const $$ = (s, r = document) => [...r.querySelectorAll(s)]
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

export function el(html) {
  const t = document.createElement('template'); t.innerHTML = html.trim()
  return t.content.firstElementChild
}

// ---------- تنبيه ----------
let toastBox
export function toast(msg, type = 'info', ms = 2600) {
  if (!toastBox) { toastBox = el('<div class="toasts"></div>'); document.body.appendChild(toastBox) }
  const t = el(`<div class="toast ${type}">${esc(msg)}</div>`)
  toastBox.appendChild(t)
  requestAnimationFrame(() => t.classList.add('in'))
  setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 300) }, ms)
}

// ---------- نافذة ----------
export function modal({ title = '', body = '', wide = false, size = '', actions = [], onClose, cls = '' } = {}) {
  const m = el(`<div class="modal-back"><div class="modal glass ${wide ? 'wide' : ''} ${size} ${cls}" role="dialog" aria-modal="true">
    <div class="modal-head"><h3>${esc(title)}</h3><button class="icon-btn m-close" title="${_t('إغلاق (Esc)')}">${icon('close', 18)}</button></div>
    <div class="modal-body"></div>
    ${actions.length ? '<div class="modal-foot"></div>' : ''}
  </div></div>`)
  const bodyEl = m.querySelector('.modal-body')
  if (typeof body === 'string') bodyEl.innerHTML = body; else if (body) bodyEl.appendChild(body)
  const close = (v) => {
    if (!m.isConnected) return
    m.classList.remove('in'); document.removeEventListener('keydown', onKey, true)
    setTimeout(() => m.remove(), 180); onClose && onClose(v)
  }
  const foot = m.querySelector('.modal-foot')
  actions.forEach(a => {
    const b = el(`<button class="btn ${a.primary ? 'primary' : ''} ${a.danger ? 'danger' : ''}">${a.icon ? icon(a.icon, 16) : ''}<span>${esc(a.label)}</span></button>`)
    b.onclick = async () => { const r = a.onClick ? await a.onClick(close, b) : undefined; if (r !== false && !a.keep) close(a.value) }
    foot.appendChild(b)
  })
  const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close() } }
  document.addEventListener('keydown', onKey, true)
  m.querySelector('.m-close').onclick = () => close()
  m.addEventListener('mousedown', e => { if (e.target === m) close() })
  document.body.appendChild(m)
  requestAnimationFrame(() => m.classList.add('in'))
  return { el: m, body: bodyEl, close }
}

export function confirmBox(text, { title = _t('تأكيد'), okLabel = _t('نعم'), danger = false } = {}) {
  return new Promise(res => {
    modal({ title, body: `<p class="muted-p">${esc(text)}</p>`, onClose: v => res(v === true),
      actions: [{ label: _t('إلغاء'), value: false }, { label: okLabel, primary: !danger, danger, value: true }] })
  })
}

export function promptBox(label, value = '', { title = '', placeholder = '', okLabel = _t('حفظ'), multiline = false } = {}) {
  return new Promise(res => {
    const f = el(`<div class="field"><label>${esc(label)}</label>${multiline
      ? `<textarea rows="6" placeholder="${esc(placeholder)}">${esc(value)}</textarea>`
      : `<input type="text" value="${esc(value)}" placeholder="${esc(placeholder)}">`}</div>`)
    const inp = f.querySelector('input,textarea')
    let result = null
    const m = modal({ title: title || label, body: f, onClose: () => res(result),
      actions: [{ label: _t('إلغاء') }, { label: okLabel, primary: true, onClick: () => { result = inp.value.trim() } }] })
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !multiline) { result = inp.value.trim(); m.close() } })
    setTimeout(() => { inp.focus(); inp.select && inp.select() }, 60)
  })
}

// ---------- قائمة منسدلة ----------
let openMenu = null
export function closeMenus() { if (openMenu) { openMenu.remove(); openMenu = null } }
document.addEventListener('mousedown', e => { if (openMenu && !openMenu.contains(e.target)) closeMenus() }, true)
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenus() })

export function menu(anchor, items, { align = 'start', cls = '' } = {}) {
  closeMenus()
  const m = el(`<div class="menu glass ${cls}"></div>`)
  for (const it of items) {
    if (it === '-') { m.appendChild(el('<div class="menu-sep"></div>')); continue }
    if (it.header) { m.appendChild(el(`<div class="menu-head">${esc(it.header)}</div>`)); continue }
    const b = el(`<button class="menu-item ${it.danger ? 'danger' : ''} ${it.active ? 'active' : ''}" ${it.disabled ? 'disabled' : ''}>
      ${it.icon ? icon(it.icon, 17) : '<span class="ic-space"></span>'}<span class="mi-label">${esc(it.label)}</span>
      ${it.hint ? `<span class="mi-hint">${esc(it.hint)}</span>` : ''}${it.badge ? `<span class="mi-badge">${esc(it.badge)}</span>` : ''}</button>`)
    b.onclick = e => { e.stopPropagation(); closeMenus(); it.onClick && it.onClick() }
    m.appendChild(b)
  }
  document.body.appendChild(m)
  const r = anchor.getBoundingClientRect(), mr = m.getBoundingClientRect()
  let left = align === 'end' ? r.left : r.right - mr.width
  if (align === 'center') left = r.left + r.width / 2 - mr.width / 2
  left = Math.max(8, Math.min(left, innerWidth - mr.width - 8))
  let top = r.bottom + 6
  if (top + mr.height > innerHeight - 8) top = Math.max(8, r.top - mr.height - 6)
  m.style.left = left + 'px'; m.style.top = top + 'px'
  openMenu = m
  return m
}

// ---------- تلميح ----------
let tipEl
export function bindTips(root = document) {
  root.addEventListener('mouseover', e => {
    const t = e.target.closest('[data-tip]'); if (!t) return
    if (!tipEl) { tipEl = el('<div class="tip"></div>'); document.body.appendChild(tipEl) }
    const [title, key, desc] = t.dataset.tip.split('|')
    tipEl.innerHTML = `<div class="tip-row"><b>${esc(title)}</b>${key ? `<kbd>${esc(key)}</kbd>` : ''}</div>${desc ? `<div class="tip-desc">${esc(desc)}</div>` : ''}`
    tipEl.classList.add('in')
    const r = t.getBoundingClientRect(), tr = tipEl.getBoundingClientRect()
    let top = r.bottom + 8; if (top + tr.height > innerHeight) top = r.top - tr.height - 8
    tipEl.style.top = top + 'px'
    tipEl.style.left = Math.max(6, Math.min(r.left + r.width / 2 - tr.width / 2, innerWidth - tr.width - 6)) + 'px'
  })
  root.addEventListener('mouseout', e => { if (tipEl && e.target.closest('[data-tip]')) tipEl.classList.remove('in') })
  root.addEventListener('mousedown', () => tipEl && tipEl.classList.remove('in'))
}

export function fmtDate(t) {
  if (!t) return ''
  const d = new Date(t), now = new Date()
  const diff = (now - d) / 1000
  if (diff < 60) return _t('الآن')
  const loc = isEn ? 'en-US' : 'ar-IQ'
  if (diff < 3600) return isEn ? `${Math.floor(diff / 60)}m ago` : `قبل ${Math.floor(diff / 60)} د`
  if (d.toDateString() === now.toDateString()) return _t('اليوم ') + d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' })
  return d.toLocaleDateString(loc, { year: 'numeric', month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' })
}

export function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms) } }
