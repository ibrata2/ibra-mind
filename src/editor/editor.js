import { _t, isEn } from '../core/i18n.js'
// محرر الخريطة الذهنية — IBRA MIND
import MindMap from 'simple-mind-map'
import Drag from 'simple-mind-map/src/plugins/Drag.js'
import Select from 'simple-mind-map/src/plugins/Select.js'
import KeyboardNavigation from 'simple-mind-map/src/plugins/KeyboardNavigation.js'
import Export from 'simple-mind-map/src/plugins/Export.js'
import ExportPDF from 'simple-mind-map/src/plugins/ExportPDF.js'
import ExportXMind from 'simple-mind-map/src/plugins/ExportXMind.js'
import AssociativeLine from 'simple-mind-map/src/plugins/AssociativeLine.js'
import OuterFrame from 'simple-mind-map/src/plugins/OuterFrame.js'
import Demonstrate from 'simple-mind-map/src/plugins/Demonstrate.js'
import Search from 'simple-mind-map/src/plugins/Search.js'
import Painter from 'simple-mind-map/src/plugins/Painter.js'
import RichText from 'simple-mind-map/src/plugins/RichText.js'
import Formula from 'simple-mind-map/src/plugins/Formula.js'
import NodeImgAdjust from 'simple-mind-map/src/plugins/NodeImgAdjust.js'
import RainbowLines from 'simple-mind-map/src/plugins/RainbowLines.js'

import { $, $$, el, esc, toast, menu, modal, promptBox, confirmBox, debounce, fmtDate } from '../ui/dom.js'
import { icon } from '../ui/icons.js'
import { platform } from '../core/platform.js'
import { saveDoc, stripHtml, uid, updateMeta } from '../core/store.js'
import { settings } from '../core/settings.js'
import { THEMES, themeById, RAINBOW } from './themes.js'
import { exportMap, toMarkdown, treeToSmm } from './io.js'
import { preloadExportFont, injectFont } from './exportfont.js'
import { StylePanel } from './panels.js'
import { Outline } from './outline.js'
import { nodeAction, chatAboutMap } from '../ai/ai.js'
import { openQuiz, openCards, providerLine } from '../ai/aiui.js'

let pluginsReady = false
function usePlugins() {
  if (pluginsReady) return
  ;[Drag, Select, KeyboardNavigation, Export, ExportPDF, ExportXMind, AssociativeLine, OuterFrame, Demonstrate, Search, Painter, RichText, Formula, NodeImgAdjust, RainbowLines].forEach(p => MindMap.usePlugin(p))
  pluginsReady = true
}

export const newMapContent = (rootText = _t('الفكرة الرئيسية'), themeId, layout) => {
  const s = settings()
  let tid = themeId || s.defaultTheme
  if (!themeId && s.randomThemeOnNew) tid = THEMES[Math.floor(Math.random() * THEMES.length)].id
  return { current: 0, sheets: [{ id: uid(6), name: _t('لوحة 1'), themeId: tid, data: { layout: layout || s.defaultLayout, root: { data: { text: rootText }, children: [] } } }] }
}

const FRAME_STYLE = { strokeColor: '#E60012', fill: 'rgba(230,0,18,0.04)', textFill: '#E60012', color: '#fff', fontFamily: 'Cairo, Tahoma, sans-serif', fontWeight: 'bold', radius: 12, strokeWidth: 2, strokeDasharray: '6,4', textAlign: isEn ? 'left' : 'right', textFillRadius: 8, textFillPadding: [6, 4, 6, 4] }

const TOOLS = [
  { id: 'child', icon: 'child', tip: _t('عقدة فرعية|Tab|أضف عقدة تحت العقدة المحددة'), needNode: true },
  { id: 'sibling', icon: 'sibling', tip: _t('عقدة شقيقة|Enter|أضف عقدة بعد العقدة المحددة'), needNode: true, noRoot: true },
  { id: 'parent', icon: 'parent', tip: _t('عقدة أب|Shift+Tab|ضع عقدة فوق العقدة المحددة'), needNode: true, noRoot: true },
  '|',
  { id: 'painter', icon: 'brush', tip: _t('نسخ التنسيق|Ctrl+G|انسخ تنسيق العقدة وطبّقه على غيرها'), needNode: true },
  { id: 'text', icon: 'text', tip: _t('نص|—|الخط والحجم واللون'), needNode: true },
  { id: 'insert', icon: 'insert', tip: _t('إدخال||صورة، ملاحظة، رابط، أيقونة، وسم، معادلة') },
  { id: 'task', icon: 'task', tip: _t('مهمة||تاريخ استحقاق وأولوية وإنجاز'), needNode: true },
  { id: 'boundary', icon: 'boundary', tip: _t('حدّ|Ctrl+Alt+B|إطار حول فرع أو عدة عقد'), needNode: true, noRoot: true },
  { id: 'summary', icon: 'summary', tip: _t('ملخّص|Ctrl+Alt+T|قوس يجمع عقد مع عقدة خلاصة'), needNode: true, noRoot: true },
  { id: 'relation', icon: 'relation', tip: _t('علاقة|F4|سهم حرّ بين أي عقدتين'), needNode: true },
  '|',
  { id: 'present', icon: 'present', tip: _t('عرض تقديمي|F5|اعرض الخريطة خطوة خطوة') },
  { id: 'ai', icon: 'sparkle', tip: _t('الذكاء الاصطناعي||أفكار، أسئلة، توسيع، اختبار، بطاقات'), cls: 'ai' },
  { id: 'style', icon: 'style', tip: _t('أسلوب||السمة، التخطيط، شكل العقدة، الأيقونات') }
]

export class Editor {
  constructor(root, doc, { onBack }) {
    usePlugins()
    preloadExportFont()
    this.root = root; this.doc = doc; this.onBack = onBack
    this.active = []
    this.sheetIdx = Math.min(doc.content.current || 0, doc.content.sheets.length - 1)
    this.dirty = false
    this.lastVersion = Date.now()
    this.view = 'map'
    this.save = debounce(() => this.persist(), settings().autosaveMs || 1200)
    this.build()
  }
  get sheet() { return this.doc.content.sheets[this.sheetIdx] }

  build() {
    this.root.innerHTML = ''
    const ed = el(`<div class="editor">
      <div class="ed-top"><div class="ed-bar ed-file glass">
        <button class="icon-btn back" data-tip="${_t('رجوع|Esc|للقائمة الرئيسية')}">${icon('back', 20)}</button>
        <input class="title-inp" value="${esc(this.doc.title)}" spellcheck="false">
        <span class="save-state" data-tip="${_t('الحفظ تلقائي||كل تعديل ينحفظ على حاسبتك')}">${icon('check', 14)}<span>${_t('محفوظ')}</span></span>
        <button class="icon-btn undo" data-tip="${_t('تراجع|Ctrl+Z')}">${icon('undo', 18)}</button>
        <button class="icon-btn redo" data-tip="${_t('إعادة|Ctrl+Y')}">${icon('redo', 18)}</button>
      </div>
      <div class="ed-bar ed-tools glass">${TOOLS.map(t => t === '|' ? '<span class="sep"></span>' : `<button class="tool ${t.cls || ''}" data-t="${t.id}" data-tip="${t.tip}">${icon(t.icon, 20)}</button>`).join('')}</div>
      <div class="ed-bar ed-actions glass">
        <button class="icon-btn chat-btn" data-tip="${_t('دردشة الذكاء الاصطناعي||اسأل عن خريطتك')}">${icon('chat', 19)}</button>
        <button class="btn primary sm share">${icon('share', 16)}<span>${_t('مشاركة')}</span></button>
        <button class="icon-btn export" data-tip="${_t('تصدير||صورة، PDF، Word، Markdown، XMind…')}">${icon('download', 19)}</button>
        <button class="icon-btn more" data-tip="${_t('المزيد')}">${icon('dots', 19)}</button>
      </div></div>
      <div class="ed-body">
        <div class="ed-canvas"><div class="mm-host"></div></div>
        <div class="ed-outline hidden"></div>
        <aside class="ed-panel hidden"></aside>
      </div>
      <div class="ed-bar ed-sheets glass"><div class="sheet-tabs"></div><button class="icon-btn add-sheet" data-tip="${_t('لوحة جديدة||أكثر من خريطة بنفس الملف')}">${icon('plus', 17)}</button></div>
      <div class="ed-bar ed-view glass">
        <button class="view-sel">${icon('mindmap', 16)}<span>${_t('الخريطة الذهنية')}</span>${icon('chevronDown', 14)}</button>
        <span class="sep"></span>
        <button class="icon-btn zout" data-tip="${_t('تصغير|Ctrl+-')}">${icon('zoomOut', 17)}</button>
        <button class="zoom-val" data-tip="${_t('إعادة الحجم 100%')}">100%</button>
        <button class="icon-btn zin" data-tip="${_t('تكبير|Ctrl+')}=">${icon('zoomIn', 17)}</button>
        <button class="icon-btn fit" data-tip="${_t('ملاءمة الشاشة|Ctrl+0')}">${icon('fit', 17)}</button>
        <button class="icon-btn fs" data-tip="${_t('ملء الشاشة|F11')}">${icon('fullscreen', 17)}</button>
      </div>
      <div class="search-bar glass hidden">
        ${icon('search', 16)}<input class="s-q" placeholder="${_t('ابحث بالخريطة…')}"><span class="s-info muted"></span>
        <button class="icon-btn s-next" data-tip="${_t('التالي|Enter')}">${icon('chevronDown', 16)}</button>
        <input class="s-r" placeholder="${_t('استبدال بـ…')}"><button class="btn sm s-rep">${_t('استبدال')}</button><button class="btn sm s-all">${_t('الكل')}</button>
        <button class="icon-btn s-close">${icon('close', 16)}</button>
      </div>
      <div class="note-tip hidden"></div>
    </div>`)
    this.root.appendChild(ed)
    this.ed = ed
    this.host = $('.mm-host', ed)
    this.panel = new StylePanel(this, $('.ed-panel', ed))
    this.outline = new Outline(this, $('.ed-outline', ed))
    this.bind()
    this.mount()
  }

  mount() {
    const s = settings()
    const theme = themeById(this.sheet.themeId)
    const data = this.sheet.data || {}
    this.mm = new MindMap({
      el: this.host,
      data: data.root,
      layout: data.layout || s.defaultLayout,
      theme: 'default',
      themeConfig: { ...theme.config, ...(this.sheet.themeOverride || {}) },
      viewData: null,
      fit: true,
      readonly: false,
      enableShortcutOnlyWhenMouseInSvg: true,
      defaultInsertSecondLevelNodeText: _t('فرع رئيسي'),
      defaultInsertBelowSecondLevelNodeText: _t('فكرة'),
      defaultGeneralizationText: _t('الخلاصة'),
      defaultAssociativeLineText: _t('علاقة'),
      defaultOuterFrameText: _t('عنوان الحد'),
      emptyTextMeasureHeightText: _t('أبجد abc 123'),
      textAutoWrapWidth: 340,
      maxTag: 6,
      mousewheelAction: 'move',
      mouseScaleCenterUseMousePosition: true,
      isShowCreateChildBtnIcon: true,
      enableFreeDrag: false,
      selectTextOnEnterEditText: true,
      alwaysShowExpandBtn: false,
      fitPadding: 80,
      exportPaddingX: 40,
      exportPaddingY: 40,
      minExportImgCanvasScale: 2,
      hoverRectColor: '#E60012',
      dragPlaceholderRectFill: '#E60012',
      rainbowLinesConfig: { open: !!s.rainbowLines, colorsList: RAINBOW },
      demonstrateConfig: { padding: 60, margin: 40, boxShadowColor: 'rgba(0,0,0,0.75)', borderRadius: '10px', transition: 'all 0.35s', zIndex: 9999, borderColor: '#E60012', openBlankMode: false },
      getKatexOutputType: () => 'mathml',
      handleBeingExportSvg: svg => injectFont(svg),
      customHyperlinkJump: link => platform.openExternal(link),
      customNoteContentShow: {
        show: (content, left, top) => { const t = $('.note-tip', this.ed); t.innerHTML = content; t.style.left = left + 'px'; t.style.top = top + 'px'; t.classList.remove('hidden') },
        hide: () => $('.note-tip', this.ed)?.classList.add('hidden')
      },
      handleIsSplitByWrapOnPasteCreateNewNode: () => Promise.resolve(true),
      errorHandler: (code, err) => console.warn('mm', code, err)
    })
    const mm = this.mm
    mm.on('node_active', (_n, list) => { this.active = list || []; this.updateTools(); this.panel.onSelection() })
    mm.on('data_change', () => this.changed())
    mm.on('view_data_change', () => { if (this.sheet) this.markDirtyQuiet() })
    mm.on('back_forward', (index, len) => { this.histIdx = index; this.histLen = len; this.updateUndo() })
    mm.on('scale', sc => { $('.zoom-val', this.ed).textContent = Math.round(sc * 100) + '%' })
    mm.on('exit_demonstrate', () => this.ed.classList.remove('presenting'))
    mm.on('painter_start', () => this.ed.classList.add('painting'))
    mm.on('painter_end', () => this.ed.classList.remove('painting'))
    mm.on('search_info_change', ({ currentIndex, total }) => { $('.s-info', this.ed).textContent = total ? `${currentIndex + 1} / ${total}` : _t('لا نتائج') })
    if (!this.host._dbl) {
      this.host._dbl = true
      this.host.addEventListener('dblclick', e => {
        if (!settings().dblClickFreeNode || !this.mm) return
        if (e.target.closest('.smm-node, foreignObject, .smm-text-edit-wrap')) return
        if (e.target.tagName === 'svg' || e.target.closest('svg') === this.mm.svg.node) {
          if (!e.target.closest('g.smm-node')) this.addFloatingIdea()
        }
      })
    }
    this.renderSheets(); this.updateTools(); this.updateUndo()
    platform.setTitle(this.doc.title)
    if (this.view !== 'map') this.outline.render()
    if (this.sheet.aiReveal) this.reveal()
  }
  // بناء تدريجي للخريطة بعد توليدها بالذكاء الاصطناعي (مستوى بعد مستوى)
  reveal() {
    delete this.sheet.aiReveal
    const mm = this.mm
    mm.execCommand('UNEXPAND_TO_LEVEL', 1)
    setTimeout(() => mm.view.fit(), 50)
    let lv = 1
    const step = () => {
      if (!this.mm) return
      lv++
      if (lv > 4) { mm.execCommand('EXPAND_ALL'); setTimeout(() => { mm.view.fit(); this.markDirtyQuiet() }, 350); return }
      mm.execCommand('UNEXPAND_TO_LEVEL', lv)
      setTimeout(() => mm.view.fit(), 60)
      setTimeout(step, 650)
    }
    setTimeout(step, 700)
    toast(_t('خريطتك جاهزة ✨ — كل شي قابل للتعديل'), 'ok', 3200)
  }

  // ---------- الحفظ ----------
  changed() {
    this.dirty = true
    this.setState('saving')
    this.save()
    if (this.view !== 'map') this.outline.renderSoon()
    // اسم الملف يتبع العقدة الجذرية إذا ما غيّره المستخدم يدوياً
    if (!this.doc.titleLocked && this.sheetIdx === 0) {
      const t = stripHtml(this.mm.getData()?.data?.text)
      if (t && t !== this.doc.title) { this.doc.title = t; $('.title-inp', this.ed).value = t; platform.setTitle(t) }
    }
    const nm = stripHtml(this.mm.getData()?.data?.text)
    if (nm && this.sheet.autoName !== false && this.sheet.name !== nm.slice(0, 30)) { this.sheet.name = nm.slice(0, 30); this.renderSheets() }
  }
  markDirtyQuiet() { this.dirty = true; this.save() }
  collect() {
    this.sheet.data = this.mm.getData(true)
    delete this.sheet.data.theme // السمة محفوظة كمعرّف
    this.doc.content.current = this.sheetIdx
  }
  async persist({ force } = {}) {
    if (!this.mm || (!this.dirty && !force)) return
    this.collect()
    try {
      await saveDoc(this.doc)
      this.dirty = false
      this.setState('saved')
      const every = (settings().versionEveryMin || 10) * 60000
      if (Date.now() - this.lastVersion > every) { this.lastVersion = Date.now(); await this.saveVersion('', false) }
    } catch (e) { console.error(e); this.setState('error') }
  }
  setState(s) {
    const st = $('.save-state', this.ed); if (!st) return
    st.className = 'save-state ' + s
    st.querySelector('span').textContent = { saving: _t('جاري الحفظ…'), saved: _t('محفوظ'), error: _t('فشل الحفظ!') }[s]
  }
  async saveVersion(name = '', manual = true) {
    this.collect()
    await platform.versions.save(this.doc.id, { time: Date.now(), name, manual, title: this.doc.title, content: JSON.parse(JSON.stringify(this.doc.content)) })
    if (manual) toast(_t('انحفظت نسخة ') + (name ? _t('«') + name + _t('»') : ''), 'ok')
  }
  async makeThumb() {
    try {
      const url = await this.mm.export('png', false, 'thumb', false, null, false)
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url })
      const W = 360, H = 200, c = document.createElement('canvas'); c.width = W; c.height = H
      const ctx = c.getContext('2d'); ctx.fillStyle = themeById(this.doc.content.sheets[0].themeId).config.backgroundColor || '#fff'; ctx.fillRect(0, 0, W, H)
      const k = Math.min(W / img.width, H / img.height) * 0.92
      ctx.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) / 2, img.width * k, img.height * k)
      await updateMeta(this.doc.id, { thumb: c.toDataURL('image/jpeg', 0.72) })
    } catch (e) { console.warn('thumb', e) }
  }
  async close() {
    if (this.sheetIdx === 0 || this.doc.content.sheets.length === 1) await this.makeThumb()
    await this.persist({ force: this.dirty })
    if (this.dirty === false) await this.saveVersion('', false).catch(() => {})
    try { this.mm.destroy() } catch {}
    this.mm = null
    platform.setTitle('')
  }

  // ---------- اللوحات ----------
  renderSheets() {
    const box = $('.sheet-tabs', this.ed)
    box.innerHTML = this.doc.content.sheets.map((s, i) => `<button class="sheet ${i === this.sheetIdx ? 'on' : ''}" data-i="${i}">${esc(s.name || _t('لوحة ') + (i + 1))}</button>`).join('')
  }
  async switchSheet(i) {
    if (i === this.sheetIdx) return
    this.collect()
    this.sheetIdx = i
    this.mm.destroy(); this.host.innerHTML = ''
    this.mount(); this.panel.refresh()
    this.markDirtyQuiet()
  }
  async addSheet() {
    this.collect()
    const s = { id: uid(6), name: _t('لوحة ') + (this.doc.content.sheets.length + 1), themeId: this.sheet.themeId, data: { layout: this.sheet.data?.layout || settings().defaultLayout, root: { data: { text: _t('لوحة جديدة') }, children: [] } } }
    this.doc.content.sheets.push(s)
    await this.switchSheet(this.doc.content.sheets.length - 1)
  }
  sheetMenu(btn, i) {
    const sheets = this.doc.content.sheets
    menu(btn, [
      { label: _t('إعادة تسمية'), icon: 'edit', onClick: async () => { const n = await promptBox(_t('اسم اللوحة'), sheets[i].name); if (n) { sheets[i].name = n; sheets[i].autoName = false; this.renderSheets(); this.markDirtyQuiet() } } },
      { label: _t('تكرار'), icon: 'copy', onClick: async () => { this.collect(); const c = JSON.parse(JSON.stringify(sheets[i])); c.id = uid(6); c.name += _t(' (نسخة)'); c.autoName = false; sheets.splice(i + 1, 0, c); this.renderSheets(); this.markDirtyQuiet() } },
      { label: _t('حذف'), icon: 'trash', danger: true, disabled: sheets.length < 2, onClick: async () => {
        if (!(await confirmBox(`${_t('حذف «')}${sheets[i].name}${_t('»؟')}`, { danger: true, okLabel: _t('حذف') }))) return
        sheets.splice(i, 1); const ni = Math.max(0, Math.min(this.sheetIdx, sheets.length - 1))
        this.sheetIdx = -1; this.mm.destroy(); this.host.innerHTML = ''; this.sheetIdx = ni; this.mount(); this.markDirtyQuiet()
      } }
    ], { align: 'end' })
  }

  // ---------- الأدوات ----------
  updateTools() {
    const hasNode = this.active.length > 0, isRoot = this.active.some(n => n.isRoot)
    $$('.ed-tools .tool', this.ed).forEach(b => {
      const t = TOOLS.find(x => x.id === b.dataset.t)
      b.disabled = (t.needNode && !hasNode) || (t.noRoot && isRoot)
    })
  }
  updateUndo() {
    $('.undo', this.ed).disabled = !(this.histIdx > 0)
    $('.redo', this.ed).disabled = !(this.histIdx < (this.histLen || 0) - 1)
  }
  exec(...a) { this.mm.execCommand(...a) }
  firstActive() { return this.active[0] || null }

  tool(id, btn) {
    const mm = this.mm, node = this.firstActive()
    switch (id) {
      case 'child': return this.exec('INSERT_CHILD_NODE')
      case 'sibling': return this.exec('INSERT_NODE')
      case 'parent': return this.exec('INSERT_PARENT_NODE')
      case 'painter': return mm.painter.startPainter()
      case 'text': return this.panel.open('node', 'text')
      case 'insert': return this.insertMenu(btn)
      case 'task': return this.taskDialog(node)
      case 'boundary': return mm.outerFrame.addOuterFrame([], { text: _t('عنوان الحد'), ...FRAME_STYLE })
      case 'summary': return this.exec('ADD_GENERALIZATION')
      case 'relation': toast(_t('اضغط على العقدة الثانية حتى ترسم العلاقة'), 'info'); return mm.associativeLine.createLineFromActiveNode()
      case 'present': return this.present()
      case 'ai': return this.aiMenu(btn)
      case 'style': return this.panel.toggle()
    }
  }
  present() {
    this.ed.classList.add('presenting')
    this.mm.demonstrate.enter()
    toast(_t('العرض التقديمي: الأسهم أو المسافة للتنقل، Esc للخروج'), 'info', 3500)
  }

  insertMenu(btn) {
    const node = this.firstActive()
    const need = () => { if (!node) { toast(_t('حدد عقدة أولاً'), 'warn'); return false } return true }
    menu(btn, [
      { label: _t('صورة'), icon: 'image', onClick: () => need() && this.insertImage(node) },
      { label: _t('ملاحظة'), icon: 'note', onClick: () => need() && this.panel.open('note') },
      { label: _t('رابط تشعبي'), icon: 'link', onClick: () => need() && this.insertLink(node) },
      { label: _t('أيقونة / ملصق'), icon: 'icons', onClick: () => need() && this.panel.open('icon') },
      { label: _t('وسم (Tag)'), icon: 'tag', onClick: () => need() && this.insertTag(node) },
      { label: _t('معادلة رياضية'), icon: 'formula', onClick: () => need() && this.insertFormula() },
      { label: _t('عقدة عائمة (فكرة حرة)'), icon: 'lightbulb', onClick: () => this.addFloatingIdea() },
      '-',
      { label: _t('جدول (كفرع)'), icon: 'grid', onClick: () => need() && this.insertTable(node) }
    ], { align: 'center' })
  }
  async insertImage(node) {
    const r = await platform.openFile({ accept: 'image/*', filters: [{ name: _t('صور'), extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'] }] })
    if (!r) return
    const f = r[0]; const ext = f.name.split('.').pop().toLowerCase()
    const mime = { jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml' }[ext] || 'image/' + ext
    const url = `data:${mime};base64,${f.base64}`
    const img = new Image()
    img.onload = () => {
      const max = 260, k = Math.min(1, max / Math.max(img.width, img.height))
      this.exec('SET_NODE_IMAGE', node, { url, title: f.name, width: Math.round(img.width * k), height: Math.round(img.height * k) })
    }
    img.src = url
  }
  async insertLink(node) {
    const cur = node.getData('hyperlink') || ''
    const url = await promptBox(_t('الرابط'), cur, { placeholder: 'https://…' })
    if (url === null) return
    const title = url ? await promptBox(_t('عنوان الرابط (اختياري)'), node.getData('hyperlinkTitle') || '') : ''
    this.exec('SET_NODE_HYPERLINK', node, url ? (/^https?:\/\//.test(url) ? url : 'https://' + url) : '', title || '')
  }
  async insertTag(node) {
    const tags = (node.getData('tag') || []).map(t => typeof t === 'string' ? t : t.text)
    const v = await promptBox(_t('الوسوم (افصل بينها بفاصلة)'), tags.join(_t('، ')))
    if (v === null) return
    this.exec('SET_NODE_TAG', node, v.split(/[،,]/).map(s => s.trim()).filter(Boolean))
  }
  async insertFormula() {
    const v = await promptBox(_t('اكتب المعادلة بصيغة LaTeX'), '', { placeholder: _t('مثال: a^2 + b^2 = c^2') })
    if (v) this.exec('INSERT_FORMULA', v)
  }
  async insertTable(node) {
    const v = await promptBox(_t('اكتب الأعمدة مفصولة بفاصلة'), _t('العمود 1، العمود 2، العمود 3'))
    if (!v) return
    const cols = v.split(/[،,]/).map(s => s.trim()).filter(Boolean)
    this.exec('INSERT_MULTI_CHILD_NODE', [node], cols.map(c => ({ data: { text: c }, children: [{ data: { text: '…' } }] })))
  }
  addFloatingIdea() {
    const root = this.mm.renderer.root
    this.exec('INSERT_CHILD_NODE', true, [root], { text: _t('فكرة حرّة') })
  }
  taskDialog(node) {
    if (!node) return
    const t = node.getData('ibTask') || {}
    const body = el(`<div class="form">
      <div class="field"><label>${_t('تاريخ الاستحقاق')}</label><input type="date" class="d" value="${esc(t.due || '')}"></div>
      <div class="field"><label>${_t('الأولوية')}</label><div class="seg">${['', '1', '2', '3'].map(p => `<button class="seg-b ${String(t.priority || '') === p ? 'on' : ''}" data-p="${p}">${p ? 'P' + (+p - 1) : _t('بدون')}</button>`).join('')}</div></div>
      <label class="check"><input type="checkbox" class="done" ${t.done ? 'checked' : ''}><span>${_t('منجزة ✓')}</span></label>
    </div>`)
    let pr = String(t.priority || '')
    body.querySelectorAll('.seg-b').forEach(b => b.onclick = () => { pr = b.dataset.p; body.querySelectorAll('.seg-b').forEach(x => x.classList.toggle('on', x === b)) })
    modal({ title: _t('مهمة'), body, actions: [
      { label: _t('إزالة المهمة'), danger: true, onClick: () => this.applyTask(node, null) },
      { label: _t('حفظ'), primary: true, onClick: () => this.applyTask(node, { due: body.querySelector('.d').value, priority: pr, done: body.querySelector('.done').checked }) }
    ] })
  }
  applyTask(node, task) {
    const icons = (node.getData('icon') || []).filter(i => !/^(priority|progress)_/.test(i))
    const tags = (node.getData('tag') || []).filter(t => !String(typeof t === 'string' ? t : t.text).startsWith('📅'))
    if (task) {
      if (task.priority) icons.unshift('priority_' + task.priority)
      icons.unshift(task.done ? 'progress_8' : 'progress_1')
      if (task.due) tags.unshift('📅 ' + task.due)
    }
    this.exec('SET_NODE_DATA', node, { ibTask: task || null })
    this.exec('SET_NODE_ICON', node, icons)
    this.exec('SET_NODE_TAG', node, tags)
  }

  // ---------- الذكاء الاصطناعي ----------
  aiMenu(btn) {
    const node = this.firstActive()
    const nodeItems = [
      ['ideas', _t('أفكار جديدة'), 'lightbulb'], ['questions', _t('أسئلة للتفكير'), 'question'], ['expand', _t('توسيع الفرع'), 'expand'],
      ['steps', _t('تحويل لخطوات'), 'list'], ['pros', _t('إيجابيات وسلبيات'), 'split'], ['examples', _t('أمثلة واقعية'), 'pin']
    ].map(([id, label, ic]) => ({ label, icon: ic, disabled: !node, onClick: () => this.runNodeAI(id, node) }))
    menu(btn, [
      { header: node ? _t('على العقدة المحددة') : _t('حدد عقدة لأدوات العقدة') }, ...nodeItems, '-',
      { header: _t('على الخريطة كاملة') },
      { label: _t('مولّد اختبار'), icon: 'quiz', onClick: () => openQuiz(toMarkdown(this.mm.getData())) },
      { label: _t('بطاقات تعليمية'), icon: 'cards', onClick: () => openCards(toMarkdown(this.mm.getData())) },
      { label: _t('دردشة حول الخريطة'), icon: 'chat', onClick: () => this.panel.open('chat') }
    ], { align: 'center' })
  }
  async runNodeAI(action, node) {
    const path = []; let p = node
    while (p) { path.unshift(stripHtml(p.getData('text'))); p = p.parent }
    const siblings = (node.children || []).map(c => stripHtml(c.getData('text')))
    const busy = el(`<div class="ai-busy glass"><span class="spinner"></span><span class="t">${_t('الذكاء الاصطناعي يفكّر…')}</span></div>`)
    this.ed.appendChild(busy)
    try {
      const tree = await nodeAction(action, { nodeText: path[path.length - 1], path, siblings, onStatus: t => { busy.querySelector('.t').textContent = t } })
      const kids = (tree.children || []).map(treeToSmm)
      if (!kids.length) throw new Error(_t('ما رجع أفكار جديدة'))
      this.exec('INSERT_MULTI_CHILD_NODE', [node], kids)
      this.exec('SET_NODE_EXPAND', node, true)
      setTimeout(() => { try { this.mm.renderer.moveNodeToCenter(node) } catch {} }, 300)
      toast(`${_t('انضافت')} ${kids.length} ${_t('عقد')}`, 'ok')
    } catch (e) { toast(e.message, 'err', 6000) } finally { busy.remove() }
  }

  // ---------- تصدير ومشاركة ----------
  exportMenu(btn) {
    const go = async type => {
      try {
        this.mm.renderer.textEdit?.hideEditTextBox?.()
        const busy = el(_t('<div class="ai-busy glass"><span class="spinner"></span><span>جاري التصدير…</span></div>')); this.ed.appendChild(busy)
        const r = await exportMap(this.mm, type, { title: this.doc.title, sheetName: this.doc.content.sheets.length > 1 ? this.sheet.name : '' }).finally(() => busy.remove())
        if (r) toast(_t('تم الحفظ ✓'), 'ok')
      } catch (e) { console.error(e); toast(_t('فشل التصدير: ') + e.message, 'err', 6000) }
    }
    menu(btn, [
      { header: _t('صور') },
      { label: 'PNG', icon: 'image', hint: _t('دقة عالية'), onClick: () => go('png') },
      { label: _t('PNG شفاف'), icon: 'image', onClick: () => go('png-t') },
      { label: 'JPG', icon: 'image', onClick: () => go('jpg') },
      { label: 'SVG', icon: 'image', hint: _t('متجه'), onClick: () => go('svg') },
      { header: _t('مستندات') },
      { label: 'PDF', icon: 'file', onClick: () => go('pdf') },
      { label: 'Word', icon: 'file', hint: 'docx', onClick: () => go('docx') },
      { label: 'Markdown', icon: 'file', onClick: () => go('md') },
      { label: _t('نص بمسافات'), icon: 'file', hint: 'txt', onClick: () => go('txt') },
      { header: _t('خرائط') },
      { label: _t('ملف IBRA MIND'), icon: 'save', hint: '.ibmind', onClick: () => this.saveAsFile() },
      { label: 'XMind', icon: 'mindmap', onClick: () => go('xmind') },
      { label: 'OPML', icon: 'outline', onClick: () => go('opml') },
      '-',
      { label: _t('طباعة'), icon: 'file', onClick: () => this.print() }
    ], { align: 'end' })
  }
  async saveAsFile() {
    this.collect()
    const name = (this.doc.title || 'IBRA MIND').replace(/[\\/:*?"<>|]+/g, ' ')
    const r = await platform.saveFile(name + '.ibmind', JSON.stringify(this.doc), { filters: [{ name: 'IBRA MIND', extensions: ['ibmind'] }] })
    if (r) toast(_t('انحفظ الملف ✓'), 'ok')
  }
  async print() {
    const url = await this.mm.export('png', false, 'print', false, null, true)
    const w = el(`<div class="print-sheet"><img src="${url}"></div>`)
    document.body.appendChild(w); document.body.classList.add('printing')
    setTimeout(() => { window.print(); document.body.classList.remove('printing'); w.remove() }, 300)
  }
  shareDialog() {
    const body = el(`<div class="share">
      <p class="muted-p">${_t('IBRA MIND يشتغل بدون سيرفرات وبدون حساب — ملفاتك تبقى على حاسبتك. شارك خريطتك بهذه الطرق:')}</p>
      <div class="share-grid">
        <button class="share-b" data-a="png">${icon('image', 26)}<b>${_t('صورة')}</b><small>${_t('للواتساب والسوشيال')}</small></button>
        <button class="share-b" data-a="pdf">${icon('file', 26)}<b>PDF</b><small>${_t('للطباعة والإرسال')}</small></button>
        <button class="share-b" data-a="file">${icon('save', 26)}<b>${_t('ملف IBRA MIND')}</b><small>${_t('يقدر صاحبك يعدّل عليه')}</small></button>
        <button class="share-b" data-a="copy">${icon('copy', 26)}<b>${_t('نسخ كنص')}</b><small>${_t('Markdown للحافظة')}</small></button>
      </div></div>`)
    const m = modal({ title: _t('مشاركة الخريطة'), body })
    body.onclick = async e => {
      const b = e.target.closest('.share-b'); if (!b) return
      m.close()
      if (b.dataset.a === 'file') return this.saveAsFile()
      if (b.dataset.a === 'copy') { await navigator.clipboard.writeText(toMarkdown(this.mm.getData())); return toast(_t('انتسخت الخريطة كنص ✓'), 'ok') }
      const r = await exportMap(this.mm, b.dataset.a, { title: this.doc.title }); if (r) toast(_t('تم الحفظ ✓'), 'ok')
    }
  }

  moreMenu(btn) {
    const data = this.mm.getData()
    let nodes = 0, chars = 0, imgs = 0, notes = 0
    const walkN = n => { nodes++; chars += stripHtml(n.data?.text).length; if (n.data?.image) imgs++; if (n.data?.note) notes++; (n.children || []).forEach(walkN) }
    walkN(data)
    menu(btn, [
      { label: _t('وضع التركيز'), icon: 'focus', hint: 'F11', onClick: () => this.toggleFocus() },
      { label: _t('تقسيم الشاشة (مخطط + خريطة)'), icon: 'split', onClick: () => this.setView('split') },
      { label: _t('بحث واستبدال'), icon: 'search', hint: 'Ctrl+F', onClick: () => this.openSearch() },
      '-',
      { label: _t('تاريخ الإصدارات'), icon: 'history', onClick: () => this.panel.open('history') },
      { label: _t('احفظ كنسخة'), icon: 'save', onClick: async () => { const n = await promptBox(_t('اسم النسخة'), _t('نسخة ') + new Date().toLocaleDateString('ar-IQ')); if (n !== null) this.saveVersion(n, true) } },
      { label: _t('إعادة تعيين التخطيط'), icon: 'layout', onClick: () => { this.exec('RESET_LAYOUT'); toast(_t('رجع ترتيب العقد تلقائي'), 'ok') } },
      { label: _t('توسيع الكل'), icon: 'expand', onClick: () => this.exec('EXPAND_ALL') },
      { label: _t('طي الكل'), icon: 'compress', onClick: () => this.exec('UNEXPAND_ALL') },
      '-',
      { label: _t('اختصارات لوحة المفاتيح'), icon: 'keyboard', onClick: () => shortcutsDialog() },
      { label: _t('إعدادات المحرر'), icon: 'settings', onClick: () => { location.hash = '#/settings' } },
      '-',
      { header: `${_t('العقد:')} ${nodes} ${_t('· الأحرف:')} ${chars.toLocaleString(isEn ? 'en-US' : 'ar-IQ')} ${_t('· الصور:')} ${imgs} ${_t('· الملاحظات:')} ${notes}` }
    ], { align: 'start' })
  }
  async toggleFocus() {
    const on = !this.ed.classList.contains('focus-mode')
    this.ed.classList.toggle('focus-mode', on)
    await platform.fullscreen(on)
    setTimeout(() => this.mm.resize(), 250)
  }
  setView(v) {
    this.view = v
    const names = { map: ['mindmap', _t('الخريطة الذهنية')], outline: ['outline', _t('المخطط التفصيلي')], split: ['split', _t('المخطط + الخريطة')] }
    $('.view-sel', this.ed).innerHTML = `${icon(names[v][0], 16)}<span>${names[v][1]}</span>${icon('chevronDown', 14)}`
    this.ed.dataset.view = v
    $('.ed-outline', this.ed).classList.toggle('hidden', v === 'map')
    if (v !== 'map') this.outline.render()
    setTimeout(() => this.mm.resize(), 60)
  }
  openSearch() {
    const bar = $('.search-bar', this.ed); bar.classList.remove('hidden')
    const q = $('.s-q', bar); q.focus(); q.select()
  }

  bind() {
    const ed = this.ed
    $('.back', ed).onclick = () => this.onBack()
    const ti = $('.title-inp', ed)
    ti.onchange = () => { const v = ti.value.trim() || _t('بدون عنوان'); this.doc.title = v; this.doc.titleLocked = true; platform.setTitle(v); this.markDirtyQuiet() }
    ti.onkeydown = e => { if (e.key === 'Enter') ti.blur() }
    $('.undo', ed).onclick = () => this.exec('BACK')
    $('.redo', ed).onclick = () => this.exec('FORWARD')
    $('.ed-tools', ed).onclick = e => { const b = e.target.closest('.tool'); if (b && !b.disabled) this.tool(b.dataset.t, b) }
    $('.export', ed).onclick = e => this.exportMenu(e.currentTarget)
    $('.share', ed).onclick = () => this.shareDialog()
    $('.more', ed).onclick = e => this.moreMenu(e.currentTarget)
    $('.chat-btn', ed).onclick = () => this.panel.open('chat')
    $('.sheet-tabs', ed).onclick = e => { const b = e.target.closest('.sheet'); if (b) this.switchSheet(+b.dataset.i) }
    $('.sheet-tabs', ed).oncontextmenu = e => { const b = e.target.closest('.sheet'); if (b) { e.preventDefault(); this.sheetMenu(b, +b.dataset.i) } }
    $('.sheet-tabs', ed).ondblclick = e => { const b = e.target.closest('.sheet'); if (b) this.sheetMenu(b, +b.dataset.i) }
    $('.add-sheet', ed).onclick = () => this.addSheet()
    $('.zin', ed).onclick = () => this.mm.view.enlarge()
    $('.zout', ed).onclick = () => this.mm.view.narrow()
    $('.zoom-val', ed).onclick = () => this.mm.view.setScale(1)
    $('.fit', ed).onclick = () => this.mm.view.fit()
    $('.fs', ed).onclick = () => this.toggleFocus()
    $('.view-sel', ed).onclick = e => menu(e.currentTarget, [
      { label: _t('الخريطة الذهنية'), icon: 'mindmap', active: this.view === 'map', onClick: () => this.setView('map') },
      { label: _t('المخطط التفصيلي'), icon: 'outline', active: this.view === 'outline', onClick: () => this.setView('outline') },
      { label: _t('المخطط + الخريطة'), icon: 'split', active: this.view === 'split', onClick: () => this.setView('split') }
    ], { align: 'end' })
    // بحث
    const sb = $('.search-bar', ed)
    $('.s-q', sb).onkeydown = e => { if (e.key === 'Enter') this.mm.search.search($('.s-q', sb).value) ; if (e.key === 'Escape') $('.s-close', sb).click() }
    $('.s-q', sb).oninput = debounce(() => this.mm.search.search($('.s-q', sb).value), 250)
    $('.s-next', sb).onclick = () => this.mm.search.search($('.s-q', sb).value)
    $('.s-rep', sb).onclick = () => this.mm.search.replace($('.s-r', sb).value, true)
    $('.s-all', sb).onclick = () => this.mm.search.replaceAll($('.s-r', sb).value)
    $('.s-close', sb).onclick = () => { sb.classList.add('hidden'); this.mm.search.endSearch() }

    this.keyHandler = e => {
      if (!this.mm || document.querySelector('.modal-back')) return
      const typing = e.target.closest('input,textarea,[contenteditable="true"],.ql-editor')
      const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey
      if (ctrl && k === 'f') { e.preventDefault(); this.openSearch() }
      else if (ctrl && k === 's') { e.preventDefault(); this.persist({ force: true }); toast(_t('محفوظ ✓'), 'ok', 1200) }
      else if (e.key === 'F11') { e.preventDefault(); this.toggleFocus() }
      else if (e.key === 'F5') { e.preventDefault(); this.present() }
      else if (typing) return
      else if (ctrl && e.altKey && k === 'b') { e.preventDefault(); this.tool('boundary') }
      else if (ctrl && e.altKey && k === 't') { e.preventDefault(); this.tool('summary') }
      else if (e.key === 'F4') { e.preventDefault(); this.tool('relation') }
      else if (ctrl && k === 'g') { e.preventDefault(); if (this.active.length) this.tool('painter') }
      else if (ctrl && (k === '=' || k === '+')) { e.preventDefault(); this.mm.view.enlarge() }
      else if (ctrl && k === '-') { e.preventDefault(); this.mm.view.narrow() }
      else if (ctrl && k === '0') { e.preventDefault(); this.mm.view.fit() }
    }
    document.addEventListener('keydown', this.keyHandler)
    const shiftAsCtrl = e => { if (e.shiftKey && !e.ctrlKey) try { Object.defineProperty(e, 'ctrlKey', { get: () => true }) } catch {} }
    ;['mousedown', 'mouseup', 'click'].forEach(t => this.host.addEventListener(t, shiftAsCtrl, true))
    this.resizeObs = new ResizeObserver(debounce(() => this.mm && this.mm.resize(), 80))
    this.resizeObs.observe($('.ed-canvas', ed))
  }
  destroy() {
    document.removeEventListener('keydown', this.keyHandler)
    this.resizeObs?.disconnect()
  }

  // ---------- دردشة ----------
  async chatSend(history) {
    return chatAboutMap(history, toMarkdown(this.mm.getData()))
  }
  providerLine() { return providerLine() }

  // ---------- الإصدارات ----------
  async restoreVersion(file) {
    const v = await platform.versions.read(this.doc.id, file); if (!v) return
    if (!(await confirmBox(_t('ترجع الخريطة لهذه النسخة؟ (النسخة الحالية تنحفظ قبلها تلقائياً)'), { okLabel: _t('استرجاع') }))) return
    await this.saveVersion(_t('قبل الاسترجاع'), true)
    this.doc.content = v.content; this.sheetIdx = Math.min(v.content.current || 0, v.content.sheets.length - 1)
    this.mm.destroy(); this.host.innerHTML = ''; this.mount(); this.panel.refresh(); await this.persist({ force: true })
    toast(_t('رجعت النسخة ✓'), 'ok')
  }
}

export function shortcutsDialog() {
  const rows = [
    ['Tab', _t('عقدة فرعية')], ['Enter', _t('عقدة شقيقة')], ['Shift + Tab', _t('عقدة أب')], ['Delete', _t('حذف العقدة')], [_t('F2 / نقر مزدوج'), _t('تعديل النص')],
    ['Space', _t('طي/توسيع الفرع')], ['Ctrl + Z / Ctrl + Y', _t('تراجع / إعادة')], ['Ctrl + C / X / V', _t('نسخ / قص / لصق')], ['Ctrl + A', _t('تحديد الكل')],
    ['Ctrl + G', _t('نسخ التنسيق')], ['Ctrl + Alt + B', _t('حدّ')], ['Ctrl + Alt + T', _t('ملخّص')], ['F4', _t('علاقة')], ['Ctrl + F', _t('بحث واستبدال')],
    ['Ctrl + = / -', _t('تكبير / تصغير')], ['Ctrl + 0', _t('ملاءمة الشاشة')], ['F5', _t('عرض تقديمي')], ['F11', _t('وضع التركيز')], ['Ctrl + S', _t('حفظ فوري')],
    [_t('الأسهم'), _t('التنقل بين العقد')], [_t('Shift / Ctrl + نقر'), _t('تحديد عدة عقد')], [_t('زر الفأرة الأيمن + سحب'), _t('تحديد بمستطيل')]
  ]
  modal({ title: _t('اختصارات لوحة المفاتيح'), body: `<div class="keys">${rows.map(([k, d]) => `<div class="key-row"><span>${esc(d)}</span><kbd>${esc(k)}</kbd></div>`).join('')}</div>` })
}
