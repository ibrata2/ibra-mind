import { _t } from '../core/i18n.js'
// المخطط التفصيلي (Outline): نفس الشجرة كقائمة متداخلة قابلة للتحرير ومتزامنة مع الخريطة
import { esc, debounce } from '../ui/dom.js'
import { icon } from '../ui/icons.js'
import { stripHtml } from '../core/store.js'

export class Outline {
  constructor(editor, box) {
    this.e = editor; this.box = box; this.tree = null; this.collapsed = new Set()
    this.push = debounce(() => this.apply(), 350)
    this.renderSoon = debounce(() => { if (!this.box.contains(document.activeElement)) this.render() }, 200)
    this.bind()
  }
  get mm() { return this.e.mm }

  render(focusPath, caretEnd = true) {
    if (!this.mm) return
    this.tree = this.mm.getData()
    const row = (n, path, depth) => {
      const kids = n.children || []
      const isCol = this.collapsed.has(path)
      return `<li data-p="${path}"><div class="o-row" style="--d:${depth}">
        <button class="o-bul ${kids.length ? 'has' : ''} ${isCol ? 'col' : ''}" tabindex="-1">${kids.length ? icon(isCol ? 'chevronLeft' : 'chevronDown', 13) : '<i></i>'}</button>
        <div class="o-txt ${depth === 0 ? 'root' : ''}" contenteditable="true" dir="auto" spellcheck="false">${esc(stripHtml(n.data?.text))}</div>
        ${n.data?.note ? `<span class="o-note" title="${_t('فيها ملاحظة')}">${icon('note', 13)}</span>` : ''}
      </div>${kids.length && !isCol ? `<ul>${kids.map((c, i) => row(c, path + '.' + i, depth + 1)).join('')}</ul>` : ''}</li>`
    }
    this.box.innerHTML = `<div class="o-head">${icon('outline', 16)}<b>${_t('المخطط التفصيلي')}</b><span class="muted small">${_t('Enter سطر جديد · Tab إزاحة · Shift+Tab رجوع')}</span></div><ul class="o-root">${row(this.tree, '0', 0)}</ul>`
    if (focusPath) {
      const t = this.box.querySelector(`li[data-p="${focusPath}"] > .o-row .o-txt`)
      if (t) { t.focus(); const r = document.createRange(); r.selectNodeContents(t); r.collapse(!caretEnd ? true : false); const s = getSelection(); s.removeAllRanges(); s.addRange(r) }
    }
  }
  nodeAt(path) {
    const idx = path.split('.').map(Number).slice(1)
    let n = this.tree, parent = null, i = 0
    for (const k of idx) { parent = n; i = k; n = n.children[k] }
    return { n, parent, i }
  }
  apply() { if (this.tree && this.mm) this.mm.updateData(JSON.parse(JSON.stringify(this.tree))) }

  bind() {
    const B = this.box
    B.addEventListener('input', e => {
      const t = e.target.closest('.o-txt'); if (!t) return
      const { n } = this.nodeAt(t.closest('li').dataset.p)
      n.data.text = t.textContent; n.data.richText = false
      this.push()
    })
    B.addEventListener('click', e => {
      const b = e.target.closest('.o-bul')
      if (b && b.classList.contains('has')) { const p = b.closest('li').dataset.p; this.collapsed.has(p) ? this.collapsed.delete(p) : this.collapsed.add(p); this.render(); return }
      const t = e.target.closest('.o-txt')
      if (t && this.e.view === 'split') {
        const { n } = this.nodeAt(t.closest('li').dataset.p)
        const uid = n.data?.uid; if (uid) this.mm.execCommand('GO_TARGET_NODE', uid)
      }
    })
    B.addEventListener('keydown', e => {
      const t = e.target.closest('.o-txt'); if (!t) return
      const path = t.closest('li').dataset.p
      const { n, parent, i } = this.nodeAt(path)
      const flush = () => { this.apply() }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        if (!parent) { n.children = n.children || []; n.children.unshift({ data: { text: '' }, children: [] }); flush(); return this.render(path + '.0') }
        parent.children.splice(i + 1, 0, { data: { text: '' }, children: [] })
        flush(); this.render(path.replace(/\d+$/, String(i + 1)))
      } else if (e.key === 'Tab' && !e.shiftKey) {
        e.preventDefault(); if (!parent || i === 0) return
        const prev = parent.children[i - 1]; parent.children.splice(i, 1); (prev.children ||= []).push(n)
        const np = path.replace(/\d+$/, String(i - 1)) + '.' + (prev.children.length - 1)
        this.collapsed.delete(path.replace(/\d+$/, String(i - 1)))
        flush(); this.render(np)
      } else if (e.key === 'Tab' && e.shiftKey) {
        e.preventDefault(); if (!parent) return
        const pp = path.split('.').slice(0, -1).join('.'); if (pp === '0') return
        const { parent: gp, i: pi } = this.nodeAt(pp)
        parent.children.splice(i, 1); gp.children.splice(pi + 1, 0, n)
        flush(); this.render(pp.replace(/\d+$/, String(pi + 1)))
      } else if (e.key === 'Backspace' && !t.textContent && parent) {
        e.preventDefault()
        parent.children.splice(i, 1, ...(n.children || []))
        flush()
        const prevPath = i > 0 ? path.replace(/\d+$/, String(i - 1)) : path.split('.').slice(0, -1).join('.')
        this.render(prevPath)
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const all = [...B.querySelectorAll('.o-txt')]; const k = all.indexOf(t) + (e.key === 'ArrowDown' ? 1 : -1)
        if (all[k]) { e.preventDefault(); all[k].focus() }
      }
    })
  }
}
