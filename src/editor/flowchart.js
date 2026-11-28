// محرر المخطط الانسيابي — Mermaid مع معاينة حيّة، قوالب، ذكاء اصطناعي، تصدير
import { $, el, esc, toast, menu, debounce, promptBox } from '../ui/dom.js'
import { icon } from '../ui/icons.js'
import { platform } from '../core/platform.js'
import { saveDoc } from '../core/store.js'
import { isDark } from '../core/settings.js'
import { flowFromText } from '../ai/ai.js'
import { providerLine } from '../ai/aiui.js'
import { safeName } from './io.js'

export const FLOW_TEMPLATES = [
  { name: 'عملية بسيطة', code: `flowchart TD\n  A(["البداية"]) --> B["استلام الطلب"]\n  B --> C["تجهيز الطلب"]\n  C --> D["التوصيل"]\n  D --> E(["النهاية"])` },
  { name: 'قرار (نعم/لا)', code: `flowchart TD\n  A(["البداية"]) --> B["فحص الحالة"]\n  B --> C{"هل الحالة مناسبة؟"}\n  C -- نعم --> D["المتابعة"]\n  C -- لا --> E["التحويل للمختص"]\n  D --> F(["النهاية"])\n  E --> F` },
  { name: 'حجز موعد', code: `flowchart TD\n  A(["زبون يتواصل"]) --> B["اختيار الخدمة"]\n  B --> C{"يوجد موعد فارغ؟"}\n  C -- نعم --> D["تأكيد الحجز"]\n  C -- لا --> E["اقتراح وقت آخر"]\n  E --> B\n  D --> F["تذكير قبل يوم"]\n  F --> G(["الجلسة"])` },
  { name: 'تسلسل عمل (أقسام)', code: `flowchart LR\n  subgraph S1["الاستقبال"]\n    A["تسجيل الزبون"]\n  end\n  subgraph S2["الفني"]\n    B["التنفيذ"] --> C["المراجعة"]\n  end\n  subgraph S3["الحسابات"]\n    D["الدفع"]\n  end\n  A --> B\n  C --> D` },
  { name: 'تسلسل زمني (Sequence)', code: `sequenceDiagram\n  participant Z as الزبون\n  participant S as الاستوديو\n  Z->>S: طلب حجز\n  S-->>Z: المواعيد المتاحة\n  Z->>S: تأكيد\n  S-->>Z: رسالة تأكيد` },
  { name: 'مخطط جانت (Gantt)', code: `gantt\n  title خطة المشروع\n  dateFormat YYYY-MM-DD\n  section التخطيط\n  دراسة السوق :a1, 2026-12-01, 7d\n  الميزانية :after a1, 5d\n  section التنفيذ\n  التجهيز :2026-12-15, 14d\n  الافتتاح :milestone, 2027-01-01, 1d` },
  { name: 'فطيرة (نِسب)', code: `pie title مصادر الزبائن\n  "إنستغرام" : 45\n  "تيك توك" : 30\n  "الأصدقاء" : 15\n  "أخرى" : 10` }
]
const SNIPPETS = [
  { label: 'خطوة', icon: 'note', s: 'X["خطوة جديدة"]' },
  { label: 'قرار', icon: 'question', s: 'X{"سؤال؟"}' },
  { label: 'بداية/نهاية', icon: 'play', s: 'X(["بداية"])' },
  { label: 'بيانات', icon: 'file', s: 'X[/"بيانات"/]' },
  { label: 'قاعدة بيانات', icon: 'layout', s: 'X[("قاعدة بيانات")]' },
  { label: 'سهم', icon: 'chevronLeft', s: 'A --> B' },
  { label: 'سهم بنص', icon: 'chevronLeft', s: 'A -- "نص" --> B' },
  { label: 'مجموعة', icon: 'boundary', s: 'subgraph G["مجموعة"]\n  \nend' }
]

let mermaidMod = null
async function getMermaid() {
  if (!mermaidMod) mermaidMod = (await import('mermaid')).default
  return mermaidMod
}

export class FlowEditor {
  constructor(root, doc, { onBack }) {
    this.root = root; this.doc = doc; this.onBack = onBack
    this.doc.content ||= { code: FLOW_TEMPLATES[1].code, theme: 'default' }
    this.save = debounce(() => this.persist(), 900)
    this.renderPreview = debounce(() => this.draw(), 350)
    this.build()
  }
  build() {
    this.root.innerHTML = ''
    const ed = el(`<div class="editor flow">
      <div class="ed-top"><div class="ed-bar ed-file glass">
        <button class="icon-btn back" data-tip="رجوع">${icon('back', 20)}</button>
        <input class="title-inp" value="${esc(this.doc.title)}">
        <span class="save-state saved">${icon('check', 14)}<span>محفوظ</span></span>
      </div>
      <div class="ed-bar ed-tools glass">
        <button class="btn sm tpl">${icon('template', 16)}<span>قوالب</span></button>
        <button class="btn sm ai">${icon('sparkle', 16)}<span>توليد بالذكاء</span></button>
        <span class="sep"></span>
        ${SNIPPETS.map((s, i) => `<button class="tool snip" data-i="${i}" data-tip="${s.label}||إدراج بمكان المؤشر">${icon(s.icon, 18)}</button>`).join('')}
        <span class="sep"></span>
        <select class="sel sm dir" data-tip="الاتجاه"><option value="TD">من الأعلى للأسفل</option><option value="LR">من اليسار لليمين</option><option value="RL">من اليمين لليسار</option><option value="BT">من الأسفل للأعلى</option></select>
        <select class="sel sm theme"><option value="default">فاتح</option><option value="dark">داكن</option><option value="forest">أخضر</option><option value="neutral">رمادي</option><option value="base">أساسي</option></select>
      </div>
      <div class="ed-bar ed-actions glass">
        <button class="icon-btn export" data-tip="تصدير||PNG · SVG · كود">${icon('download', 19)}</button>
      </div></div>
      <div class="flow-body">
        <div class="flow-code glass"><div class="fc-head">${icon('edit', 15)}<b>الكود</b><a class="link small help">شلون أكتب؟</a></div><textarea spellcheck="false" dir="ltr"></textarea><div class="fc-err"></div></div>
        <div class="flow-prev"><div class="fp-inner"></div></div>
      </div>
      <div class="ed-bar ed-view glass">
        <button class="icon-btn zout">${icon('zoomOut', 17)}</button><span class="zoom-val">100%</span><button class="icon-btn zin">${icon('zoomIn', 17)}</button><button class="icon-btn fit">${icon('fit', 17)}</button>
      </div>
    </div>`)
    this.root.appendChild(ed); this.ed = ed
    this.ta = $('textarea', ed)
    this.ta.value = this.doc.content.code
    $('.theme', ed).value = this.doc.content.theme || 'default'
    const m = this.doc.content.code.match(/^\s*(?:flowchart|graph)\s+(TD|TB|LR|RL|BT)/m); if (m) $('.dir', ed).value = m[1] === 'TB' ? 'TD' : m[1]
    this.zoom = 1
    this.bind(); this.draw()
    platform.setTitle(this.doc.title)
  }
  bind() {
    const ed = this.ed
    $('.back', ed).onclick = () => this.onBack()
    $('.title-inp', ed).onchange = e => { this.doc.title = e.target.value.trim() || 'مخطط انسيابي'; platform.setTitle(this.doc.title); this.changed() }
    this.ta.oninput = () => { this.changed(); this.renderPreview() }
    this.ta.onkeydown = e => { if (e.key === 'Tab') { e.preventDefault(); this.insert('  ') } }
    $('.theme', ed).onchange = e => { this.doc.content.theme = e.target.value; this.changed(); this.draw() }
    $('.dir', ed).onchange = e => {
      const v = e.target.value
      if (/^\s*(flowchart|graph)\s+\w+/m.test(this.ta.value)) this.ta.value = this.ta.value.replace(/^(\s*(?:flowchart|graph))\s+\w+/m, `$1 ${v}`)
      else this.ta.value = `flowchart ${v}\n` + this.ta.value
      this.changed(); this.draw()
    }
    $('.tpl', ed).onclick = e => menu(e.currentTarget, FLOW_TEMPLATES.map(t => ({ label: t.name, icon: 'flow', onClick: () => { this.ta.value = t.code; this.changed(); this.draw() } })), { align: 'end' })
    $('.ai', ed).onclick = () => this.aiDialog()
    ed.querySelectorAll('.snip').forEach(b => b.onclick = () => {
      const s = SNIPPETS[+b.dataset.i].s.replace(/X/g, 'N' + Math.random().toString(36).slice(2, 5).toUpperCase())
      this.insert('\n  ' + s)
    })
    $('.export', ed).onclick = e => menu(e.currentTarget, [
      { label: 'PNG', icon: 'image', onClick: () => this.exportImg('png') },
      { label: 'PNG شفاف', icon: 'image', onClick: () => this.exportImg('png', true) },
      { label: 'SVG', icon: 'image', onClick: () => this.exportImg('svg') },
      { label: 'ملف IBRA MIND', icon: 'save', onClick: () => platform.saveFile(safeName(this.doc.title) + '.ibmind', JSON.stringify(this.doc), { filters: [{ name: 'IBRA MIND', extensions: ['ibmind'] }] }) },
      { label: 'نسخ الكود', icon: 'copy', onClick: async () => { await navigator.clipboard.writeText(this.ta.value); toast('انتسخ ✓', 'ok') } }
    ], { align: 'end' })
    $('.help', ed).onclick = () => platform.openExternal('https://mermaid.js.org/syntax/flowchart.html')
    const setZ = z => { this.zoom = Math.max(0.2, Math.min(4, z)); $('.fp-inner', ed).style.transform = `scale(${this.zoom})`; $('.zoom-val', ed).textContent = Math.round(this.zoom * 100) + '%' }
    $('.zin', ed).onclick = () => setZ(this.zoom + 0.15)
    $('.zout', ed).onclick = () => setZ(this.zoom - 0.15)
    $('.fit', ed).onclick = () => setZ(1)
    $('.flow-prev', ed).addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); setZ(this.zoom - Math.sign(e.deltaY) * 0.1) } }, { passive: false })
  }
  insert(text) {
    const ta = this.ta, s = ta.selectionStart, e2 = ta.selectionEnd
    ta.value = ta.value.slice(0, s) + text + ta.value.slice(e2)
    ta.selectionStart = ta.selectionEnd = s + text.length; ta.focus()
    this.changed(); this.renderPreview()
  }
  changed() {
    this.doc.content.code = this.ta.value
    const st = $('.save-state', this.ed); st.className = 'save-state saving'; st.querySelector('span').textContent = 'جاري الحفظ…'
    this.save()
  }
  async persist() {
    await saveDoc(this.doc)
    const st = $('.save-state', this.ed); if (st) { st.className = 'save-state saved'; st.querySelector('span').textContent = 'محفوظ' }
  }
  async draw() {
    const mermaid = await getMermaid()
    mermaid.initialize({ startOnLoad: false, theme: this.doc.content.theme || 'default', securityLevel: 'strict', fontFamily: 'Cairo, Tahoma, sans-serif', flowchart: { htmlLabels: true, curve: 'basis' } })
    const out = $('.fp-inner', this.ed), err = $('.fc-err', this.ed)
    try {
      const id = 'mmd' + Date.now()
      const { svg } = await mermaid.render(id, this.ta.value)
      out.innerHTML = svg; err.textContent = ''; this.svg = svg
      document.getElementById('d' + id)?.remove()
    } catch (e) {
      err.textContent = 'خطأ بالكود: ' + String(e.message || e).split('\n')[0]
      document.querySelectorAll('[id^="dmmd"]').forEach(x => x.remove())
    }
  }
  async aiDialog() {
    const desc = await promptBox('اوصف العملية اللي تريد مخططها', '', { title: 'مخطط انسيابي بالذكاء الاصطناعي', multiline: true, okLabel: 'توليد', placeholder: 'مثال: خطوات استقبال زبون بالاستوديو من الحجز لحد الدفع' })
    if (!desc) return
    const busy = el(`<div class="ai-busy glass"><span class="spinner"></span><span class="t">جاري التوليد…</span></div>`); this.ed.appendChild(busy)
    try { this.ta.value = await flowFromText(desc, { onStatus: t => { busy.querySelector('.t').textContent = t } }); this.changed(); await this.draw() }
    catch (e) { toast(e.message, 'err', 6000) } finally { busy.remove() }
  }
  async exportImg(type, transparent) {
    const svgEl = $('.fp-inner svg', this.ed); if (!svgEl) return toast('صحّح الكود أولاً', 'warn')
    const name = safeName(this.doc.title)
    const clone = svgEl.cloneNode(true)
    const bb = svgEl.getBBox ? svgEl.viewBox.baseVal : null
    const w = Math.ceil(bb?.width || svgEl.getBoundingClientRect().width), h = Math.ceil(bb?.height || svgEl.getBoundingClientRect().height)
    clone.setAttribute('width', w); clone.setAttribute('height', h); clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    const str = new XMLSerializer().serializeToString(clone)
    if (type === 'svg') return platform.saveFile(name + '.svg', str, { filters: [{ name: 'SVG', extensions: ['svg'] }] }).then(r => r && toast('تم الحفظ ✓', 'ok'))
    const img = new Image(); const k = 3
    img.onload = async () => {
      const c = document.createElement('canvas'); c.width = w * k + 80; c.height = h * k + 80
      const ctx = c.getContext('2d')
      if (!transparent) { ctx.fillStyle = (this.doc.content.theme === 'dark') ? '#1f2020' : '#ffffff'; ctx.fillRect(0, 0, c.width, c.height) }
      ctx.drawImage(img, 40, 40, w * k, h * k)
      const b64 = c.toDataURL('image/png').split(',')[1]
      const r = await platform.saveFile(name + '.png', b64, { encoding: 'base64', filters: [{ name: 'PNG', extensions: ['png'] }] }); if (r) toast('تم الحفظ ✓', 'ok')
    }
    img.onerror = () => toast('فشل التصدير', 'err')
    img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(str)))
  }
  async close() { await this.persist() }
  destroy() {}
  providerLine() { return providerLine() }
}
