import { _t, isEn } from '../core/i18n.js'
// اللوحة الجانبية للمحرر: أسلوب العقدة، السمة، التخطيط، الأيقونات، الملاحظة، الإصدارات، الدردشة
import { nodeIconList } from 'simple-mind-map/src/svg/icons.js'
import { $, $$, el, esc, toast, fmtDate, confirmBox, debounce } from '../ui/dom.js'
import { icon } from '../ui/icons.js'
import { platform } from '../core/platform.js'
import { settings, setSettings } from '../core/settings.js'
import { THEMES, themeById, LAYOUTS, LINE_STYLES, SHAPES, RAINBOW } from './themes.js'

const COLORS = ['#E60012', '#f97316', '#eab308', '#22c55e', '#10b981', '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6', '#ec4899', '#111111', '#555555', '#9ca3af', '#ffffff', 'transparent']
const FONTS = [['Cairo, Tahoma, sans-serif', 'Cairo'], ['Tajawal, Tahoma, sans-serif', 'Tajawal'], ['Tahoma, sans-serif', 'Tahoma'], ['"Segoe UI", sans-serif', 'Segoe UI'], ['Arial, sans-serif', 'Arial'], ['"Times New Roman", serif', 'Times'], ['"Traditional Arabic", serif', 'Traditional Arabic'], ['"Courier New", monospace', 'Courier']]
const ICON_GROUPS = { priority: _t('الأولوية'), progress: _t('التقدّم'), expression: _t('تعابير'), sign: _t('رموز') }

export class StylePanel {
  constructor(editor, box) {
    this.e = editor; this.box = box; this.tab = 'node'; this.mode = null
    this.chat = []
  }
  get mm() { return this.e.mm }
  get isOpen() { return !this.box.classList.contains('hidden') }
  toggle() { this.isOpen && ['node', 'theme', 'layout', 'icon'].includes(this.mode) ? this.close() : this.open(this.tab || 'node') }
  open(tab, focus) {
    this.mode = tab
    if (['node', 'theme', 'layout', 'icon'].includes(tab)) this.tab = tab
    this.box.classList.remove('hidden')
    this.e.ed.classList.add('panel-open')
    this.render(focus)
    setTimeout(() => this.mm?.resize(), 50)
  }
  close() { this.box.classList.add('hidden'); this.e.ed.classList.remove('panel-open'); this.mode = null; setTimeout(() => this.mm?.resize(), 50) }
  refresh() { if (this.isOpen) this.render() }
  onSelection() { if (this.isOpen && ['node', 'icon', 'note'].includes(this.mode)) this.render() }

  render(focus) {
    const m = this.mode
    const styleTabs = ['icon', 'layout', 'theme', 'node']
    const head = styleTabs.includes(m)
      ? `<div class="p-tabs">${[['node', _t('أسلوب')], ['theme', _t('السمة')], ['layout', _t('التخطيط')], ['icon', _t('أيقونة')]].map(([id, n]) => `<button class="p-tab ${m === id ? 'on' : ''}" data-tab="${id}">${n}</button>`).join('')}</div>`
      : `<div class="p-title">${icon({ note: 'note', history: 'history', chat: 'chat' }[m], 18)}<b>${{ note: _t('الملاحظة'), history: _t('تاريخ الإصدارات'), chat: _t('دردشة الذكاء الاصطناعي') }[m]}</b></div>`
    this.box.innerHTML = `<button class="icon-btn p-close" title="${_t('إغلاق')}">${icon('close', 16)}</button>${head}<div class="p-body"></div>`
    $('.p-close', this.box).onclick = () => this.close()
    $$('.p-tab', this.box).forEach(b => b.onclick = () => this.open(b.dataset.tab))
    const body = $('.p-body', this.box)
    ;({ node: () => this.renderNode(body, focus), theme: () => this.renderTheme(body), layout: () => this.renderLayout(body), icon: () => this.renderIcons(body), note: () => this.renderNote(body), history: () => this.renderHistory(body), chat: () => this.renderChat(body) })[m]()
  }

  // ---------- أسلوب العقدة ----------
  renderNode(body, focus) {
    const nodes = this.e.active
    if (!nodes.length) { body.innerHTML = `<div class="p-empty">${icon('style', 40)}<p>${_t('حدد عقدة حتى تغيّر شكلها')}</p></div>`; return }
    const n = nodes[0]
    const g = p => { try { return n.getStyle(p) } catch { return '' } }
    const sw = (prop, val) => `<div class="swatches" data-prop="${prop}">${COLORS.map(c => `<button class="sw ${c === 'transparent' ? 'none' : ''} ${String(val).toLowerCase() === c.toLowerCase() ? 'on' : ''}" data-v="${c}" style="--c:${c}" title="${c === 'transparent' ? _t('بدون') : c}"></button>`).join('')}<label class="sw pick" title="${_t('لون مخصص')}"><input type="color" data-prop="${prop}" value="${/^#[0-9a-f]{6}$/i.test(val) ? val : '#E60012'}"></label></div>`
    body.innerHTML = `
      <section><h4>${_t('الشكل')}</h4><div class="shape-grid">${SHAPES.map(s => `<button class="shape-b ${g('shape') === s.id ? 'on' : ''}" data-shape="${s.id}"><span class="shp shp-${s.id}"></span><small>${s.name}</small></button>`).join('')}</div></section>
      <section><h4>${_t('لون التعبئة')}</h4>${sw('fillColor', g('fillColor'))}</section>
      <section class="${focus === 'text' ? 'flash' : ''}"><h4>${_t('النص')}</h4>
        <div class="row2"><select class="sel" data-prop="fontFamily">${FONTS.map(([v, l]) => `<option value='${v}' ${String(g('fontFamily')).startsWith(v.split(',')[0]) ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <select class="sel" data-prop="fontSize">${[10, 12, 13, 14, 16, 18, 20, 22, 24, 28, 32, 40, 48].map(s => `<option ${+g('fontSize') === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
        <div class="fmt-row">
          <button class="fmt ${g('fontWeight') === 'bold' ? 'on' : ''}" data-toggle="fontWeight:bold:normal"><b>B</b></button>
          <button class="fmt ${g('fontStyle') === 'italic' ? 'on' : ''}" data-toggle="fontStyle:italic:normal"><i>I</i></button>
          <button class="fmt ${g('textDecoration') === 'underline' ? 'on' : ''}" data-toggle="textDecoration:underline:none"><u>U</u></button>
          <button class="fmt ${g('textDecoration') === 'line-through' ? 'on' : ''}" data-toggle="textDecoration:line-through:none"><s>S</s></button>
          <span class="sep"></span>
          ${(isEn ? [['left', _t('يسار')], ['center', _t('وسط')], ['right', _t('يمين')]] : [['right', _t('يمين')], ['center', _t('وسط')], ['left', _t('يسار')]]).map(([a, l]) => `<button class="fmt sm ${g('textAlign') === a ? 'on' : ''}" data-set="textAlign:${a}">${l}</button>`).join('')}
        </div>
        <h5>${_t('لون النص')}</h5>${sw('color', g('color'))}
      </section>
      <section><h4>${_t('الحدود')}</h4>
        <div class="row3"><select class="sel" data-prop="borderWidth">${[0, 1, 2, 3, 4, 6].map(s => `<option value="${s}" ${+g('borderWidth') === s ? 'selected' : ''}>${s}px</option>`).join('')}</select>
        <select class="sel" data-prop="borderDasharray"><option value="none" ${g('borderDasharray') === 'none' ? 'selected' : ''}>${_t('متصل')}</option><option value="5,5" ${g('borderDasharray') === '5,5' ? 'selected' : ''}>${_t('متقطع')}</option><option value="2,4" ${g('borderDasharray') === '2,4' ? 'selected' : ''}>${_t('منقّط')}</option></select>
        <select class="sel" data-prop="borderRadius">${[0, 4, 8, 12, 18, 30].map(s => `<option value="${s}" ${+g('borderRadius') === s ? 'selected' : ''}>${_t('تدوير')} ${s}</option>`).join('')}</select></div>
        ${sw('borderColor', g('borderColor'))}
      </section>
      <section><h4>${_t('خط الربط')}</h4>
        <div class="row2"><select class="sel" data-prop="lineWidth">${[1, 1.5, 2, 3, 4, 6].map(s => `<option value="${s}" ${+g('lineWidth') === s ? 'selected' : ''}>${s}px</option>`).join('')}</select>
        <select class="sel" data-prop="lineDasharray"><option value="none">${_t('متصل')}</option><option value="6,4" ${g('lineDasharray') === '6,4' ? 'selected' : ''}>${_t('متقطع')}</option><option value="2,4" ${g('lineDasharray') === '2,4' ? 'selected' : ''}>${_t('منقّط')}</option></select></div>
        ${sw('lineColor', g('lineColor'))}
      </section>
      <section class="p-foot">
        <label class="check"><input type="checkbox" class="same-level"><span>${_t('تطبيق على كل عقد نفس المستوى')}</span></label>
        <button class="btn sm ghost reset">${icon('undo', 15)}<span>${_t('إزالة التنسيق المخصص')}</span></button>
      </section>`
    const targets = () => {
      if (!$('.same-level', body)?.checked) return this.e.active
      const lv = n.layerIndex, out = []
      const walk = x => { if (x.layerIndex === lv) out.push(x); (x.children || []).forEach(walk) }
      walk(this.mm.renderer.root); return out
    }
    const set = (prop, v) => { targets().forEach(t => this.mm.execCommand('SET_NODE_STYLE', t, prop, v)); }
    body.onclick = e => {
      const s = e.target.closest('.sw:not(.pick)'); if (s) { set(s.parentElement.dataset.prop, s.dataset.v); s.parentElement.querySelectorAll('.sw').forEach(x => x.classList.toggle('on', x === s)); return }
      const sh = e.target.closest('.shape-b'); if (sh) { set('shape', sh.dataset.shape); $$('.shape-b', body).forEach(x => x.classList.toggle('on', x === sh)); return }
      const tg = e.target.closest('[data-toggle]'); if (tg) { const [p, on, off] = tg.dataset.toggle.split(':'); const v = tg.classList.contains('on') ? off : on; set(p, v); tg.classList.toggle('on'); return }
      const st = e.target.closest('[data-set]'); if (st) { const [p, v] = st.dataset.set.split(':'); set(p, v); st.parentElement.querySelectorAll('[data-set]').forEach(x => x.classList.toggle('on', x === st)); return }
      if (e.target.closest('.reset')) { targets().forEach(t => this.mm.execCommand('REMOVE_CUSTOM_STYLES', t)); toast(_t('رجع التنسيق الافتراضي'), 'ok'); setTimeout(() => this.render(), 50) }
    }
    body.onchange = e => {
      const p = e.target.dataset.prop; if (!p) return
      let v = e.target.value; if (['fontSize', 'borderWidth', 'borderRadius', 'lineWidth'].includes(p)) v = +v
      set(p, v)
    }
    body.oninput = e => { if (e.target.type === 'color') set(e.target.dataset.prop, e.target.value) }
  }

  // ---------- السمة ----------
  applyTheme() {
    const sh = this.e.sheet
    this.mm.setThemeConfig({ ...themeById(sh.themeId).config, ...(sh.themeOverride || {}) })
    this.e.markDirtyQuiet()
  }
  renderTheme(body) {
    const sh = this.e.sheet, ov = sh.themeOverride || {}
    const cur = themeById(sh.themeId)
    body.innerHTML = `
      <button class="btn primary block rnd">${icon('sparkle', 16)}<span>${_t('تغيير المظهر عشوائياً')}</span></button>
      <section><h4>${_t('السمات')}</h4><div class="theme-grid">${THEMES.map(t => `<button class="theme-b ${t.id === sh.themeId ? 'on' : ''}" data-id="${t.id}">
        <svg viewBox="0 0 120 70"><rect width="120" height="70" rx="8" fill="${t.preview[0]}"/><path d="M60 35 C 80 35, 80 16, 100 16 M60 35 C 80 35, 80 54, 100 54 M60 35 C 40 35, 40 16, 20 16 M60 35 C 40 35, 40 54, 20 54" stroke="${t.preview[1]}" stroke-width="2.5" fill="none"/>
        <rect x="42" y="27" width="36" height="16" rx="5" fill="${t.config.root.fillColor}" stroke="${t.config.root.borderColor === 'transparent' ? 'none' : t.config.root.borderColor}"/>
        ${[[96, 10], [96, 48], [4, 10], [4, 48]].map(([x, y]) => `<rect x="${x}" y="${y}" width="20" height="12" rx="3" fill="${t.config.second.fillColor === 'transparent' ? t.preview[0] : t.config.second.fillColor}" stroke="${t.preview[1]}" stroke-width="1"/>`).join('')}</svg>
        <small>${t.name}</small></button>`).join('')}</div></section>
      <section><h4>${_t('الخلفية')}</h4><div class="swatches" data-k="backgroundColor">${['', '#ffffff', '#f6f7fb', '#fff8f0', '#f0fbf8', '#121214', '#0b1220', '#1a1a2e'].map(c => `<button class="sw ${!c ? 'auto' : ''} ${(ov.backgroundColor || '') === c ? 'on' : ''}" data-v="${c}" style="--c:${c || cur.config.backgroundColor}" title="${c ? c : _t('حسب السمة')}"></button>`).join('')}<label class="sw pick"><input type="color" value="${ov.backgroundColor || '#ffffff'}"></label></div></section>
      <section><h4>${_t('نمط الخطوط')}</h4><div class="seg">${LINE_STYLES.map(l => `<button class="seg-b ${(ov.lineStyle || cur.config.lineStyle) === l.id ? 'on' : ''}" data-line="${l.id}">${l.name}</button>`).join('')}</div>
        <label class="check"><input type="checkbox" class="rainbow" ${settings().rainbowLines ? 'checked' : ''}><span>${_t('فروع بألوان قوس قزح')}</span></label>
        <label class="check"><input type="checkbox" class="marker" ${(ov.showLineMarker ?? cur.config.showLineMarker) ? 'checked' : ''}><span>${_t('أسهم على الخطوط')}</span></label>
      </section>`
    const setOv = (k, v) => { sh.themeOverride = { ...(sh.themeOverride || {}) }; if (v === '' || v == null) delete sh.themeOverride[k]; else sh.themeOverride[k] = v; this.applyTheme() }
    body.onclick = e => {
      const t = e.target.closest('.theme-b'); if (t) { sh.themeId = t.dataset.id; sh.themeOverride = {}; this.applyTheme(); this.render(); return }
      if (e.target.closest('.rnd')) { const o = THEMES.filter(x => x.id !== sh.themeId); sh.themeId = o[Math.floor(Math.random() * o.length)].id; sh.themeOverride = {}; this.applyTheme(); this.render(); return }
      const s = e.target.closest('.swatches[data-k] .sw:not(.pick)'); if (s) { setOv('backgroundColor', s.dataset.v); this.render(); return }
      const l = e.target.closest('[data-line]'); if (l) { setOv('lineStyle', l.dataset.line); this.render() }
    }
    body.oninput = e => { if (e.target.type === 'color') setOv('backgroundColor', e.target.value) }
    body.onchange = async e => {
      if (e.target.classList.contains('rainbow')) {
        await setSettings({ rainbowLines: e.target.checked })
        this.mm.rainbowLines?.updateRainLinesConfig({ open: e.target.checked, colorsList: RAINBOW })
      }
      if (e.target.classList.contains('marker')) setOv('showLineMarker', e.target.checked)
    }
  }

  // ---------- التخطيط ----------
  renderLayout(body) {
    const cur = this.mm.getLayout()
    body.innerHTML = `<section><h4>${_t('نوع التخطيط')}</h4><div class="layout-grid">${LAYOUTS.map(l => `<button class="layout-b ${l.id === cur ? 'on' : ''}" data-id="${l.id}"><span class="lay lay-${l.id}">${layoutSvg(l.id)}</span><small>${l.name}</small></button>`).join('')}</div></section>
      <p class="muted-p small">${_t('كل التخطيطات مجانية. نفس البيانات تتحول فوراً لأي شكل.')}</p>`
    body.onclick = e => {
      const b = e.target.closest('.layout-b'); if (!b) return
      this.mm.setLayout(b.dataset.id); this.e.markDirtyQuiet(); setTimeout(() => this.mm.view.fit(), 80)
      $$('.layout-b', body).forEach(x => x.classList.toggle('on', x === b))
    }
  }

  // ---------- الأيقونات ----------
  renderIcons(body) {
    const nodes = this.e.active
    const cur = nodes[0]?.getData('icon') || []
    body.innerHTML = (nodes.length ? '' : `<div class="p-empty small"><p>${_t('حدد عقدة أولاً')}</p></div>`) + nodeIconList.filter(g => ICON_GROUPS[g.type]).map(g => `<section><h4>${ICON_GROUPS[g.type]}</h4><div class="icon-grid">${g.list.map(i => {
      const id = g.type + '_' + i.name
      return `<button class="icon-b ${cur.includes(id) ? 'on' : ''}" data-id="${id}" data-type="${g.type}" ${nodes.length ? '' : 'disabled'}>${i.icon}</button>`
    }).join('')}</div></section>`).join('') + `<button class="btn sm ghost clear-ic" ${nodes.length ? '' : 'disabled'}>${icon('close', 14)}<span>${_t('إزالة كل الأيقونات')}</span></button>`
    body.onclick = e => {
      if (e.target.closest('.clear-ic')) { this.e.active.forEach(n => this.mm.execCommand('SET_NODE_ICON', n, [])); this.render(); return }
      const b = e.target.closest('.icon-b'); if (!b) return
      this.e.active.forEach(n => {
        let list = [...(n.getData('icon') || [])]
        if (list.includes(b.dataset.id)) list = list.filter(x => x !== b.dataset.id)
        else { list = list.filter(x => !x.startsWith(b.dataset.type + '_')); list.push(b.dataset.id) }
        this.mm.execCommand('SET_NODE_ICON', n, list)
      })
      setTimeout(() => this.render(), 30)
    }
  }

  // ---------- الملاحظة ----------
  renderNote(body) {
    const n = this.e.active[0]
    if (!n) { body.innerHTML = `<div class="p-empty">${icon('note', 40)}<p>${_t('حدد عقدة حتى تكتب ملاحظة عليها')}</p></div>`; return }
    body.innerHTML = `<div class="note-for">${_t('على:')} <b>${esc(stripTags(n.getData('text')))}</b></div>
      <div class="rt-bar">
        <button data-c="bold" title="${_t('عريض')}"><b>B</b></button><button data-c="italic" title="${_t('مائل')}"><i>I</i></button><button data-c="underline" title="${_t('تسطير')}"><u>U</u></button>
        <button data-c="hiliteColor" data-v="#fff3a3" title="${_t('تمييز')}">${icon('brush', 15)}</button>
        <button data-c="insertUnorderedList" title="${_t('قائمة')}">${icon('list', 15)}</button><button data-c="insertOrderedList" title="${_t('قائمة مرقّمة')}">1.</button>
        <button data-c="removeFormat" title="${_t('إزالة التنسيق')}">${icon('close', 14)}</button>
      </div>
      <div class="rt" contenteditable="true" dir="auto" data-ph="${_t('اكتب ملاحظتك… (تنحفظ تلقائياً)')}">${n.getData('note') || ''}</div>
      <div class="muted small">${_t('Shift + Enter لسطر جديد · Esc للإغلاق')}</div>`
    const rt = $('.rt', body)
    const saveNote = debounce(() => { const html = rt.innerHTML.replace(/<br>$/, '').trim(); this.mm.execCommand('SET_NODE_NOTE', n, rt.textContent.trim() ? html : '') }, 400)
    rt.oninput = saveNote
    rt.onkeydown = e => { if (e.key === 'Escape') { saveNote(); this.close() } }
    $('.rt-bar', body).onmousedown = e => e.preventDefault()
    $('.rt-bar', body).onclick = e => { const b = e.target.closest('button'); if (!b) return; document.execCommand(b.dataset.c, false, b.dataset.v || null); saveNote() }
    setTimeout(() => { rt.focus(); const r = document.createRange(); r.selectNodeContents(rt); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r) }, 30)
  }

  // ---------- الإصدارات ----------
  async renderHistory(body) {
    body.innerHTML = `<div class="ver-new"><input class="inp vname" placeholder="${_t('اسم النسخة (اختياري)')}"><button class="btn primary sm vsave">${icon('save', 15)}<span>${_t('إضافة')}</span></button></div><div class="ver-list"><span class="spinner"></span></div>`
    $('.vsave', body).onclick = async () => { await this.e.saveVersion($('.vname', body).value.trim() || _t('نسخة يدوية'), true); this.render() }
    const list = await platform.versions.list(this.e.doc.id)
    $('.ver-list', body).innerHTML = list.length ? list.map(v => `<div class="ver ${v.manual ? 'manual' : ''}">
      <div><b>${esc(v.name || (v.manual ? _t('نسخة') : _t('حفظ تلقائي')))}</b><small>${fmtDate(v.time)}</small></div>
      <button class="btn sm restore" data-f="${esc(v.file)}">${_t('استرجاع')}</button><button class="icon-btn del" data-f="${esc(v.file)}" title="${_t('حذف')}">${icon('trash', 15)}</button></div>`).join('')
      : `<div class="p-empty small"><p>${_t('ماكو نسخ بعد. النسخ التلقائية تنحفظ كل')} ${settings().versionEveryMin || 10} ${_t('دقائق من التعديل.')}</p></div>`
    body.onclick = async e => {
      const r = e.target.closest('.restore'); if (r) return this.e.restoreVersion(r.dataset.f)
      const d = e.target.closest('.del'); if (d && await confirmBox(_t('حذف هذه النسخة؟'), { danger: true, okLabel: _t('حذف') })) { await platform.versions.remove(this.e.doc.id, d.dataset.f); this.render() }
    }
  }

  // ---------- الدردشة ----------
  renderChat(body) {
    body.innerHTML = `${this.e.providerLine()}<div class="chat-list">${this.chat.length ? '' : `<div class="bubble ai">${_t('أهلاً! أنا مساعد IBRA MIND. اسألني أي شي عن خريطتك: لخّصها، اقترح فروع، أو اشرح فكرة.')}</div>`}${this.chat.map(m => `<div class="bubble ${m.role === 'user' ? 'me' : 'ai'}">${esc(m.content)}</div>`).join('')}</div>
      <div class="chat-in"><textarea rows="2" placeholder="${_t('اكتب سؤالك…')}"></textarea><button class="btn primary sm send">${icon('chevronLeft', 16)}</button></div>`
    const list = $('.chat-list', body), ta = $('textarea', body)
    list.scrollTop = list.scrollHeight
    const send = async () => {
      const q = ta.value.trim(); if (!q) return
      ta.value = ''; this.chat.push({ role: 'user', content: q })
      list.insertAdjacentHTML('beforeend', `<div class="bubble me">${esc(q)}</div><div class="bubble ai wait"><span class="spinner"></span></div>`)
      list.scrollTop = list.scrollHeight
      try {
        const a = await this.e.chatSend(this.chat.slice(-12))
        this.chat.push({ role: 'assistant', content: a })
      } catch (e) { this.chat.pop(); toast(e.message, 'err', 6000) }
      if (this.mode === 'chat') this.render()
    }
    $('.send', body).onclick = send
    ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }
    setTimeout(() => ta.focus(), 30)
  }
}

function stripTags(s) { const d = document.createElement('div'); d.innerHTML = s || ''; return d.textContent }

function layoutSvg(id) {
  const L = 'stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"'
  const box = (x, y, w = 14, h = 8) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="currentColor" opacity=".85"/>`
  const s = {
    mindMap: `${box(23, 21, 14)}<path d="M23 25 C15 25 15 12 8 12 M23 25 C15 25 15 38 8 38 M37 25 C45 25 45 12 52 12 M37 25 C45 25 45 38 52 38" ${L}/>`,
    logicalStructureLeft: `${box(40, 21)}<path d="M40 25 C30 25 30 10 22 10 M40 25 H22 M40 25 C30 25 30 40 22 40" ${L}/>${box(6, 6)}${box(6, 21)}${box(6, 36)}`,
    logicalStructure: `${box(6, 21)}<path d="M20 25 C30 25 30 10 38 10 M20 25 H38 M20 25 C30 25 30 40 38 40" ${L}/>${box(40, 6)}${box(40, 21)}${box(40, 36)}`,
    organizationStructure: `${box(23, 5)}<path d="M30 13 V22 M12 22 H48 M12 22 V30 M30 22 V30 M48 22 V30" ${L}/>${box(5, 30)}${box(23, 30)}${box(41, 30)}`,
    catalogOrganization: `${box(23, 4)}<path d="M30 12 V18 M14 18 H44 M14 18 V44 M44 18 V44 M14 28 H20 M14 40 H20 M44 28 H50" ${L}/>${box(20, 24, 10, 7)}${box(20, 36, 10, 7)}`,
    timeline: `<path d="M4 25 H56" ${L}/>${box(6, 21, 10)}${box(25, 21, 10)}${box(44, 21, 10)}<path d="M11 21 V12 M30 29 V38 M49 21 V12" ${L}/>`,
    timeline2: `<path d="M4 25 H56" ${L}/>${box(6, 21, 10)}${box(25, 21, 10)}${box(44, 21, 10)}<path d="M11 21 V12 M30 21 V12 M49 21 V12" ${L}/>`,
    verticalTimeline: `<path d="M30 4 V46" ${L}/>${box(23, 4)}${box(23, 21)}${box(23, 38)}<path d="M37 12 H48 M23 29 H12" ${L}/>`,
    fishbone: `<path d="M4 25 H50 M14 25 L22 10 M30 25 L38 10 M14 25 L22 40 M30 25 L38 40" ${L}/>${box(48, 21, 10)}`,
    rightFishbone: `<path d="M10 25 H56 M46 25 L38 10 M30 25 L22 10 M46 25 L38 40 M30 25 L22 40" ${L}/>${box(2, 21, 10)}`
  }[id] || ''
  return `<svg viewBox="0 0 60 50" width="60" height="50">${s}</svg>`
}
