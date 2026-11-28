import { _t, LANG, setLang } from '../core/i18n.js'
// الشاشات الرئيسية: الرئيسية، ملفاتي، المفضلة، القوالب، القمامة، الإعدادات، حول
import { $, $$, el, esc, toast, menu, modal, promptBox, confirmBox, fmtDate, debounce } from './dom.js'
import { icon } from './icons.js'
import { platform, b64ToText } from '../core/platform.js'
import * as store from '../core/store.js'
import { settings, setSettings } from '../core/settings.js'
import { TEMPLATES, TEMPLATE_CATS, treeToNode } from '../data/templates.js'
import { THEMES, LAYOUTS, themeById } from '../editor/themes.js'
import { newMapContent } from '../editor/editor.js'
import { FLOW_TEMPLATES } from '../editor/flowchart.js'
import { importFile, IMPORT_ACCEPT, IMPORT_FILTERS, treeToSmm } from '../editor/io.js'
import { openAIGenerate } from '../ai/aiui.js'
import { PROVIDERS, chat } from '../ai/ai.js'

export const SITE = 'https://ibraprogram.netlify.app'
export const LINKS = [
  { id: 'site', label: _t('موقع برامجي'), url: SITE + '/', icon: 'globe', sub: 'ibraprogram.netlify.app' },
  { id: 'tg', label: _t('تيليكرام'), url: 'https://t.me/ibraprogram', icon: 'telegram', sub: 't.me/ibraprogram' },
  { id: 'tt', label: _t('تيك توك'), url: 'https://www.tiktok.com/@ibraprogram', icon: 'tiktok', sub: '@ibraprogram' }
]

const go = h => { location.hash = h }
export const openDoc = id => go('#/edit/' + id)

// ---------- إنشاء ----------
export async function newMindMap(opts = {}) {
  const doc = await store.createDoc({ type: 'mindmap', title: opts.title || _t('الفكرة الرئيسية'), content: opts.content || newMapContent(opts.title || _t('الفكرة الرئيسية')), folder: opts.folder || null })
  openDoc(doc.id)
}
export async function newFlowchart(code, title = _t('مخطط انسيابي')) {
  const doc = await store.createDoc({ type: 'flowchart', title, content: { code: code || FLOW_TEMPLATES[1].code, theme: 'default' } })
  openDoc(doc.id)
}
export function aiNewMap(initial = {}) {
  openAIGenerate({ ...initial, onCreate: async (tree) => {
    const content = newMapContent(tree.title)
    content.sheets[0].data.root = treeToSmm(tree)
    content.sheets[0].aiReveal = true
    const doc = await store.createDoc({ type: 'mindmap', title: tree.title, content })
    openDoc(doc.id)
  } })
}
export async function useTemplate(t) {
  const content = newMapContent(t.tree[0], t.theme, t.layout)
  content.sheets[0].data.root = treeToNode(t.tree)
  const doc = await store.createDoc({ type: 'mindmap', title: t.tree[0], content })
  openDoc(doc.id)
}
export async function importFlow(files) {
  if (!files) files = await platform.openFile({ accept: IMPORT_ACCEPT + ',.pdf,.pptx', filters: IMPORT_FILTERS, multi: true })
  if (!files) return
  for (const f of files) {
    try {
      const r = await importFile(f)
      if (r.needsAI) { toast(`${_t('«')}${f.name}${_t('» يحتاج تحويل بالذكاء الاصطناعي')}`, 'info', 3500); aiNewMap({ initialSource: 'file' }); continue }
      if (r.flowchart) { const d = await store.createDoc({ type: 'flowchart', title: r.title, content: r.flowchart }); if (files.length === 1) openDoc(d.id); continue }
      const content = { current: 0, sheets: r.sheets.map((s, i) => ({ id: store.uid(6), name: s.name || _t('لوحة ') + (i + 1), themeId: s.themeId || settings().defaultTheme, themeOverride: s.themeOverride, data: { layout: s.data?.layout || settings().defaultLayout, root: s.data?.root || { data: { text: r.title }, children: [] }, view: s.data?.view } })) }
      const d = await store.createDoc({ type: 'mindmap', title: r.title, content })
      toast(`${_t('تم استيراد «')}${f.name}${_t('»')}`, 'ok')
      if (files.length === 1) openDoc(d.id)
    } catch (e) { console.error(e); toast(`${_t('فشل استيراد')} ${f.name}: ${e.message}`, 'err', 6000) }
  }
}

// ---------- بطاقة ملف ----------
function docCard(d, mode) {
  const isFlow = d.type === 'flowchart'
  return `<div class="doc ${mode}" data-id="${d.id}" tabindex="0">
    <div class="doc-thumb ${isFlow ? 'flow' : ''} ${d.thumb ? 'has-img' : ''}">${d.thumb ? `<img src="${d.thumb}" alt="">` : icon(isFlow ? 'flow' : 'mindmap', 34)}${d.favorite ? `<span class="fav">${icon('star', 14)}</span>` : ''}</div>
    <div class="doc-info"><b class="doc-title">${esc(d.title)}</b>
      <small>${isFlow ? _t('مخطط انسيابي') : `${_t('خريطة ·')} ${d.nodes || 0} ${_t('عقدة')}`} · ${fmtDate(d.updatedAt)}</small>
      ${mode === 'list' ? `<span class="doc-prev">${esc((d.preview || '').slice(0, 140))}</span>` : ''}</div>
    <button class="icon-btn doc-more" title="${_t('إجراءات')}">${icon('dots', 18)}</button>
  </div>`
}
function bindDocs(box, rerender, { trash = false } = {}) {
  box.onclick = async e => {
    const card = e.target.closest('.doc'); if (!card) return
    const id = card.dataset.id
    if (e.target.closest('.doc-more')) return docMenu(e.target.closest('.doc-more'), id, rerender, trash)
    if (!trash) openDoc(id)
  }
  box.oncontextmenu = e => { const card = e.target.closest('.doc'); if (!card) return; e.preventDefault(); docMenu(card.querySelector('.doc-more'), card.dataset.id, rerender, trash) }
  box.onkeydown = e => { const card = e.target.closest('.doc'); if (card && e.key === 'Enter' && !trash) openDoc(card.dataset.id) }
}
async function docMenu(btn, id, rerender, trash) {
  const d = await store.getMeta(id)
  if (trash) return menu(btn, [
    { label: _t('استرجاع'), icon: 'undo', onClick: async () => { await store.restoreDoc(id); toast(_t('رجع الملف'), 'ok'); rerender() } },
    { label: _t('حذف نهائي'), icon: 'trash', danger: true, onClick: async () => { if (await confirmBox(`${_t('حذف «')}${d.title}${_t('» نهائياً؟ ما يرجع بعدها.')}`, { danger: true, okLabel: _t('حذف نهائي') })) { await store.deleteForever(id); rerender() } } }
  ])
  const flds = await store.folders()
  menu(btn, [
    { label: _t('فتح'), icon: 'edit', onClick: () => openDoc(id) },
    { label: d.favorite ? _t('إزالة من المفضلة') : _t('إضافة للمفضلة'), icon: 'star', onClick: async () => { await store.updateMeta(id, { favorite: !d.favorite }); rerender() } },
    { label: _t('إعادة تسمية'), icon: 'edit', onClick: async () => { const t = await promptBox(_t('اسم الملف'), d.title); if (t) { await store.renameDoc(id, t); rerender() } } },
    { label: _t('تكرار'), icon: 'copy', onClick: async () => { await store.duplicateDoc(id); toast(_t('انعملت نسخة'), 'ok'); rerender() } },
    { label: _t('نقل إلى مجلد…'), icon: 'folder', onClick: () => setTimeout(() => menu(btn, [{ label: _t('بدون مجلد'), icon: 'files', active: !d.folder, onClick: async () => { await store.updateMeta(id, { folder: null }); rerender() } }, ...flds.map(f => ({ label: f.name, icon: 'folder', active: d.folder === f.id, onClick: async () => { await store.updateMeta(id, { folder: f.id }); rerender() } }))]), 10) },
    { label: _t('حفظ كملف .ibmind'), icon: 'save', onClick: async () => { const doc = await store.readDoc(id); const r = await platform.saveFile(d.title + '.ibmind', JSON.stringify(doc), { filters: [{ name: 'IBRA MIND', extensions: ['ibmind'] }] }); if (r) toast(_t('انحفظ ✓'), 'ok') } },
    '-',
    { label: _t('نقل إلى القمامة'), icon: 'trash', danger: true, onClick: async () => { await store.trashDoc(id); toast(_t('انتقل للقمامة'), 'info'); rerender() } }
  ])
}
function docList(list, mode, empty) {
  return list.length ? `<div class="docs ${mode}">${list.map(d => docCard(d, mode)).join('')}</div>` : `<div class="empty">${empty}</div>`
}
const viewToggle = () => `<div class="seg mini vt">${['grid', 'list'].map(v => `<button class="seg-b ${settings().homeView === v ? 'on' : ''}" data-v="${v}" title="${v === 'grid' ? _t('شبكة') : _t('قائمة')}">${icon(v, 16)}</button>`).join('')}</div>`
function bindViewToggle(root, rerender) { $$('.vt .seg-b', root).forEach(b => b.onclick = async () => { await setSettings({ homeView: b.dataset.v }); rerender() }) }

const CREATE = [
  { id: 'map', label: _t('خريطة ذهنية جديدة'), icon: 'mindmap', run: () => newMindMap() },
  { id: 'ai', label: _t('خريطة بالذكاء الاصطناعي'), icon: 'sparkle', run: () => aiNewMap(), hot: true },
  { id: 'flow', label: _t('مخطط انسيابي جديد'), icon: 'flow', run: () => newFlowchart() },
  { id: 'tpl', label: _t('من قالب جاهز'), icon: 'template', run: () => go('#/templates') },
  { id: 'imp', label: _t('استيراد ملف'), icon: 'import', run: () => importFlow() }
]

// ---------- الرئيسية ----------
export async function renderHome(root) {
  const recent = (await store.listDocs()).slice(0, 24)
  const mode = settings().homeView
  root.innerHTML = `<div class="page home">
    <div class="hero glass">
      <div class="hero-text"><h1>${_t('شنو اللي براسك اليوم؟')}</h1><p>${_t('اكتب أي موضوع، والذكاء الاصطناعي يرسملك خريطة ذهنية كاملة تعدّل عليها بكيفك. مجاني بالكامل.')}</p></div>
      <div class="hero-ask"><input class="ask" placeholder="${_t('مثال: خطة لافتتاح محل، ملخص كتاب، مراجعة امتحان…')}"><button class="btn primary ask-go">${icon('sparkle', 18)}<span>${_t('ارسم الخريطة')}</span></button></div>
    </div>
    <div class="create-row">${CREATE.map(c => `<button class="create glass ${c.hot ? 'hot' : ''}" data-c="${c.id}"><span class="cr-ic">${icon(c.icon, 22)}</span><span>${c.label}</span>${icon('plus', 18, 'cr-plus')}</button>`).join('')}</div>
    <div class="sec-head"><h2>${_t('الأخيرة')}</h2>${viewToggle()}</div>
    <div class="recent"></div>
  </div>`
  const rer = () => renderHome(root)
  $('.recent', root).innerHTML = docList(recent, mode, `${icon('files', 46)}<p>${_t('ما عندك ملفات بعد.')}</p><button class="btn primary first-map">${icon('plus', 16)}<span>${_t('سوّي أول خريطة')}</span></button>`)
  bindDocs($('.recent', root), rer)
  bindViewToggle(root, rer)
  $('.first-map', root)?.addEventListener('click', () => newMindMap())
  $$('.create', root).forEach(b => b.onclick = () => CREATE.find(c => c.id === b.dataset.c).run())
  const ask = $('.ask', root)
  const fire = () => aiNewMap({ initialTopic: ask.value.trim() })
  $('.ask-go', root).onclick = fire
  ask.onkeydown = e => { if (e.key === 'Enter') fire() }
}

// ---------- ملفاتي ----------
export async function renderFiles(root, folderId = null) {
  const flds = await store.folders()
  const cur = flds.find(f => f.id === folderId) || null
  const list = await store.listDocs(folderId ? { folder: folderId } : {})
  const mode = settings().homeView
  root.innerHTML = `<div class="page files">
    <div class="sec-head"><h2>${cur ? `<a href="#/files" class="crumb">${_t('ملفاتي')}</a> / ${esc(cur.name)}` : _t('ملفاتي')}</h2>
      <div class="head-tools"><select class="sel sm sort"><option value="upd">${_t('آخر تعديل')}</option><option value="new">${_t('تاريخ الإنشاء')}</option><option value="name">${_t('الاسم')}</option></select>${viewToggle()}
      <button class="btn sm new-folder">${icon('folderPlus', 16)}<span>${_t('مجلد جديد')}</span></button>
      <button class="btn sm imp">${icon('import', 16)}<span>${_t('استيراد')}</span></button>
      <button class="btn primary sm new-map">${icon('plus', 16)}<span>${_t('خريطة جديدة')}</span></button></div></div>
    ${!cur && flds.length ? `<div class="folders">${flds.map(f => `<div class="folder glass" data-f="${f.id}">${icon('folder', 22)}<b>${esc(f.name)}</b><button class="icon-btn f-more">${icon('dots', 16)}</button></div>`).join('')}</div>` : ''}
    <div class="list-box"></div>
  </div>`
  const rer = () => renderFiles(root, folderId)
  const sortSel = $('.sort', root)
  const draw = () => {
    const s = sortSel.value
    const l = [...list].sort((a, b) => s === 'name' ? a.title.localeCompare(b.title, 'ar') : s === 'new' ? b.createdAt - a.createdAt : b.updatedAt - a.updatedAt)
    $('.list-box', root).innerHTML = docList(l, mode, `${icon('folder', 46)}<p>${cur ? _t('المجلد فارغ — انقل له ملفات من قائمة «…» بجانب أي ملف') : _t('ما عندك ملفات بعد')}</p>`)
  }
  sortSel.onchange = draw; draw()
  bindDocs($('.list-box', root), rer); bindViewToggle(root, rer)
  $('.new-map', root).onclick = () => newMindMap({ folder: folderId })
  $('.imp', root).onclick = () => importFlow()
  $('.new-folder', root).onclick = async () => { const n = await promptBox(_t('اسم المجلد'), ''); if (n) { await store.createFolder(n); rer() } }
  $$('.folder', root).forEach(f => {
    f.onclick = e => {
      if (e.target.closest('.f-more')) return menu(e.target.closest('.f-more'), [
        { label: _t('إعادة تسمية'), icon: 'edit', onClick: async () => { const n = await promptBox(_t('اسم المجلد'), flds.find(x => x.id === f.dataset.f).name); if (n) { await store.renameFolder(f.dataset.f, n); rer() } } },
        { label: _t('حذف المجلد (الملفات تبقى)'), icon: 'trash', danger: true, onClick: async () => { await store.deleteFolder(f.dataset.f); rer() } }
      ])
      go('#/files/' + f.dataset.f)
    }
  })
}

export async function renderFavorites(root) {
  const list = await store.listDocs({ favorite: true })
  root.innerHTML = `<div class="page"><div class="sec-head"><h2>${_t('المفضلة')}</h2>${viewToggle()}</div><div class="list-box"></div></div>`
  $('.list-box', root).innerHTML = docList(list, settings().homeView, `${icon('star', 46)}<p>${_t('أضف ملفات للمفضلة من قائمة «…» بجانب الملف')}</p>`)
  bindDocs($('.list-box', root), () => renderFavorites(root)); bindViewToggle(root, () => renderFavorites(root))
}

export async function renderTrash(root) {
  const list = await store.listDocs({ trash: true })
  root.innerHTML = `<div class="page"><div class="sec-head"><h2>${_t('القمامة')}</h2>${list.length ? `<button class="btn sm danger empty-trash">${icon('trash', 16)}<span>${_t('إفراغ القمامة')}</span></button>` : ''}</div>
    <p class="muted-p">${_t('الملفات المحذوفة تبقى هنا لحد ما تحذفها نهائياً. اضغط «…» للاسترجاع.')}</p><div class="list-box"></div></div>`
  $('.list-box', root).innerHTML = docList(list, 'list', `${icon('trash', 46)}<p>${_t('القمامة فارغة')}</p>`)
  bindDocs($('.list-box', root), () => renderTrash(root), { trash: true })
  $('.empty-trash', root)?.addEventListener('click', async () => { if (await confirmBox(_t('تحذف كل الملفات بالقمامة نهائياً؟'), { danger: true, okLabel: _t('إفراغ') })) { await store.emptyTrash(); renderTrash(root) } })
}

export async function renderSearch(root, q) {
  const list = await store.searchDocs(q)
  root.innerHTML = `<div class="page"><div class="sec-head"><h2>${_t('نتائج البحث عن «')}${esc(q)}${_t('»')}</h2><span class="muted">${list.length} ${_t('نتيجة')}</span></div><div class="list-box"></div></div>`
  $('.list-box', root).innerHTML = docList(list, 'list', `${icon('search', 46)}<p>${_t('ماكو نتائج — البحث يشمل العناوين ونصوص العقد')}</p>`)
  bindDocs($('.list-box', root), () => renderSearch(root, q))
}

// ---------- القوالب ----------
export function renderTemplates(root) {
  let cat = _t('الكل')
  root.innerHTML = `<div class="page templates"><div class="sec-head"><h2>${_t('القوالب')}</h2><span class="muted">${TEMPLATES.length} ${_t('قالب عربي +')} ${FLOW_TEMPLATES.length} ${_t('مخططات')}</span></div>
    <div class="chips cats">${[...TEMPLATE_CATS, _t('مخططات انسيابية')].map(c => `<button class="chip ${c === cat ? 'on' : ''}" data-c="${c}">${c}</button>`).join('')}</div>
    <div class="tpl-grid"></div></div>`
  const draw = () => {
    $$('.cats .chip', root).forEach(c => c.classList.toggle('on', c.dataset.c === cat))
    const g = $('.tpl-grid', root)
    if (cat === _t('مخططات انسيابية')) {
      g.innerHTML = FLOW_TEMPLATES.map((t, i) => `<div class="tpl glass" data-f="${i}"><div class="tpl-prev flow">${icon('flow', 40)}</div><b>${esc(t.name)}</b><small>Mermaid</small><button class="btn sm primary">${_t('استخدم')}</button></div>`).join('')
    } else {
      g.innerHTML = TEMPLATES.filter(t => cat === _t('الكل') || t.cat === cat).map(t => {
        const th = themeById(t.theme)
        return `<div class="tpl glass" data-t="${esc(t.id)}"><div class="tpl-prev" style="background:${th.config.backgroundColor}">${tplSvg(t, th)}</div>
        <b>${esc(t.title)}</b><small>${esc(t.desc)}</small><button class="btn sm primary">${_t('استخدم')}</button></div>`
      }).join('')
    }
  }
  root.onclick = e => {
    const c = e.target.closest('.cats .chip'); if (c) { cat = c.dataset.c; draw(); return }
    const t = e.target.closest('.tpl'); if (!t) return
    if (t.dataset.f != null) newFlowchart(FLOW_TEMPLATES[+t.dataset.f].code, FLOW_TEMPLATES[+t.dataset.f].name)
    else useTemplate(TEMPLATES.find(x => x.id === t.dataset.t))
  }
  draw()
}
function tplSvg(t, th) {
  const kids = t.tree[1].slice(0, 6), c = th.config
  const n = kids.length, h = 110
  const L = kids.map((k, i) => {
    const right = i % 2 === 0, row = Math.floor(i / 2), rows = Math.ceil(n / 2)
    const y = 20 + (row + 0.5) * ((h - 20) / rows), x = right ? 168 : 12
    return `<path d="M100 ${h / 2 + 5} C ${right ? 140 : 60} ${h / 2 + 5}, ${right ? 140 : 60} ${y}, ${right ? 168 : 72} ${y}" stroke="${c.lineColor}" stroke-width="2" fill="none"/>
      <rect x="${x}" y="${y - 8}" width="60" height="16" rx="5" fill="${c.second.fillColor === 'transparent' ? 'none' : c.second.fillColor}" stroke="${c.lineColor}" stroke-width="1"/>
      <text x="${x + 30}" y="${y + 4}" font-size="8" text-anchor="middle" fill="${c.second.color}" font-family="Cairo, Tahoma">${esc(k[0].slice(0, 12))}</text>`
  }).join('')
  return `<svg viewBox="0 0 240 ${h + 10}">${L}<rect x="66" y="${h / 2 - 7}" width="68" height="24" rx="7" fill="${c.root.fillColor}" stroke="${c.root.borderColor === 'transparent' ? 'none' : c.root.borderColor}"/><text x="100" y="${h / 2 + 9}" font-size="10" font-weight="700" text-anchor="middle" fill="${c.root.color}" font-family="Cairo, Tahoma">${esc(t.tree[0].slice(0, 14))}</text></svg>`
}

// ---------- الذكاء الاصطناعي (صفحة) ----------
export function renderAIPage(root) {
  const tools = [
    { t: _t('من موضوع'), d: _t('اكتب أي فكرة وتطلع خريطة'), i: 'edit', s: 'topic' },
    { t: _t('من نص طويل'), d: _t('محاضرة، مقال، ملاحظات'), i: 'note', s: 'text' },
    { t: _t('من ملف PDF / Word'), d: _t('لخّص أي مستند بخريطة'), i: 'file', s: 'file' },
    { t: _t('من صورة'), d: _t('سبورة، صفحة كتاب، خط يد'), i: 'image', s: 'image' },
    { t: _t('من تسجيل صوتي'), d: _t('محاضرة أو اجتماع'), i: 'mic', s: 'audio' },
    { t: _t('من فيديو يوتيوب'), d: _t('من نص الفيديو أو الترجمة'), i: 'youtube', s: 'youtube' },
    { t: _t('من موقع'), d: _t('أي مقال على الإنترنت'), i: 'web', s: 'web' },
    { t: _t('مخطط انسيابي'), d: _t('اوصف عملية ويترسم مخططها'), i: 'flow', s: 'flow' }
  ]
  root.innerHTML = `<div class="page ai-page"><div class="sec-head"><h2>${_t('الذكاء الاصطناعي')}</h2></div>
    <p class="muted-p">${_t('كل أدوات الذكاء الاصطناعي مجانية. يشتغل مباشرة بدون مفتاح، أو ضيف مفتاح Gemini المجاني من الإعدادات حتى يصير أسرع ويقرا الصور والصوت.')}</p>
    <div class="ai-grid">${tools.map(t => `<button class="ai-card glass" data-s="${t.s}"><span class="cr-ic">${icon(t.i, 24)}</span><b>${t.t}</b><small>${t.d}</small></button>`).join('')}</div>
    <h3 class="sub-h">${_t('داخل المحرر كمان تكدر:')}</h3>
    <div class="feat-list">${[['lightbulb', _t('تطلب أفكار جديدة لأي عقدة')], ['question', _t('أسئلة للتفكير')], ['expand', _t('توسيع أي فرع')], ['quiz', _t('مولّد اختبار من خريطتك')], ['cards', _t('بطاقات تعليمية للمراجعة')], ['chat', _t('دردشة تعرف محتوى الخريطة')]].map(([i, t]) => `<div class="feat">${icon(i, 18)}<span>${t}</span></div>`).join('')}</div>
  </div>`
  $$('.ai-card', root).forEach(b => b.onclick = async () => {
    if (b.dataset.s === 'flow') { const d = await store.createDoc({ type: 'flowchart', title: _t('مخطط انسيابي'), content: { code: `flowchart TD\n  A(["${_t('البداية')}"]) --> B["…"]`, theme: 'default' } }); openDoc(d.id + '?ai=1') }
    else aiNewMap({ initialSource: b.dataset.s })
  })
}

// ---------- الإعدادات ----------
export async function renderSettings(root) {
  const s = settings(), ai = s.ai
  const info = await platform.info()
  root.innerHTML = `<div class="page settings"><div class="sec-head"><h2>${_t('الإعدادات')}</h2></div>
    <section class="set glass"><h3>${icon('sun', 18)} ${_t('المظهر')}</h3>
      <div class="set-row"><span>${LANG === 'en' ? 'Language' : 'اللغة · Language'}</span><div class="seg app-lang">${[['ar', 'العربية'], ['en', 'English']].map(([v, l]) => `<button class="seg-b ${LANG === v ? 'on' : ''}" data-v="${v}">${l}</button>`).join('')}</div></div>
      <div class="set-row"><span>${_t('وضع التطبيق')}</span><div class="seg app-theme">${[['light', _t('فاتح')], ['dark', _t('داكن')], ['system', _t('حسب النظام')]].map(([v, l]) => `<button class="seg-b ${s.appearance === v ? 'on' : ''}" data-v="${v}">${l}</button>`).join('')}</div></div>
    </section>
    <section class="set glass"><h3>${icon('mindmap', 18)} ${_t('الخرائط الجديدة')}</h3>
      <div class="set-row"><span>${_t('التخطيط الافتراضي')}</span><select class="sel def-layout">${LAYOUTS.map(l => `<option value="${l.id}" ${s.defaultLayout === l.id ? 'selected' : ''}>${l.name}</option>`).join('')}</select></div>
      <div class="set-row"><span>${_t('السمة الافتراضية')}</span><select class="sel def-theme">${THEMES.map(t => `<option value="${t.id}" ${s.defaultTheme === t.id ? 'selected' : ''}>${t.name}</option>`).join('')}</select></div>
      <label class="set-row check"><span>${_t('سمة عشوائية لكل خريطة جديدة')}</span><input type="checkbox" class="rnd-theme" ${s.randomThemeOnNew ? 'checked' : ''}></label>
      <label class="set-row check"><span>${_t('نقر مزدوج على اللوحة يضيف فكرة حرّة')}</span><input type="checkbox" class="dbl" ${s.dblClickFreeNode ? 'checked' : ''}></label>
      <div class="set-row"><span>${_t('نسخة احتياطية تلقائية للخريطة كل')}</span><select class="sel ver-min">${[5, 10, 20, 30].map(m => `<option value="${m}" ${s.versionEveryMin === m ? 'selected' : ''}>${m} ${_t('دقائق')}</option>`).join('')}</select></div>
    </section>
    <section class="set glass ai-set"><h3>${icon('sparkle', 18)} ${_t('الذكاء الاصطناعي')}</h3>
      <p class="muted-p small">${_t('التطبيق مجاني بالكامل. اختار «مجاني بدون مفتاح» وتشتغل فوراً، أو استخدم مفتاحك المجاني من Google Gemini حتى تحصل على سرعة أعلى ودعم الصور والصوت. مفاتيحك تنحفظ على حاسبتك فقط.')}</p>
      <div class="prov-grid">${Object.entries(PROVIDERS).map(([id, p]) => `<button class="prov ${ai.provider === id ? 'on' : ''}" data-p="${id}"><b>${esc(p.name)}</b><small>${esc(p.note || (p.needsKey ? _t('يحتاج مفتاح') : ''))}</small></button>`).join('')}</div>
      <div class="prov-form"></div>
    </section>
    <section class="set glass"><h3>${icon('folder', 18)} ${_t('الملفات')}</h3>
      <div class="set-row"><span>${_t('مكان المكتبة')}</span><code class="path">${esc(info.library)}</code><button class="btn sm open-lib">${icon('folder', 15)}<span>${_t('فتح')}</span></button></div>
      <div class="set-row"><span>${_t('نسخة احتياطية لكل الملفات')}</span><div class="row-btns"><button class="btn sm backup">${icon('download', 15)}<span>${_t('تصدير الكل (zip)')}</span></button><button class="btn sm restore">${icon('import', 15)}<span>${_t('استيراد نسخة')}</span></button></div></div>
    </section>
  </div>`
  $$('.app-theme .seg-b', root).forEach(b => b.onclick = async () => { await setSettings({ appearance: b.dataset.v }); renderSettings(root) })
  $$('.app-lang .seg-b', root).forEach(b => b.onclick = async () => {
    if (b.dataset.v === LANG) return
    setLang(b.dataset.v)
    const cur = settings().ai.outputLang
    if (!cur || cur === 'العربية' || cur === 'English') await setSettings({ ai: { ...settings().ai, outputLang: b.dataset.v === 'en' ? 'English' : 'العربية' } })
    location.reload()
  })
  $('.def-layout', root).onchange = e => setSettings({ defaultLayout: e.target.value })
  $('.def-theme', root).onchange = e => setSettings({ defaultTheme: e.target.value })
  $('.rnd-theme', root).onchange = e => setSettings({ randomThemeOnNew: e.target.checked })
  $('.dbl', root).onchange = e => setSettings({ dblClickFreeNode: e.target.checked })
  $('.ver-min', root).onchange = e => setSettings({ versionEveryMin: +e.target.value })
  $('.open-lib', root).onclick = () => platform.openLibraryFolder()
  $('.backup', root).onclick = () => backupAll()
  $('.restore', root).onclick = () => restoreBackup()

  const form = $('.prov-form', root)
  const drawForm = () => {
    const id = settings().ai.provider, p = PROVIDERS[id], a = settings().ai
    form.innerHTML = `
      ${p.needsKey || id === 'custom' ? `<div class="field"><label>${_t('المفتاح (API Key)')} ${p.keyUrl ? `<a class="link get-key">${_t('احصل على مفتاح')} ${id === 'gemini' || id === 'groq' ? _t('مجاني') : ''}</a>` : ''}</label><div class="key-row"><input type="password" class="inp key" dir="ltr" value="${esc(a.keys[id] || '')}" placeholder="${id === 'custom' ? _t('اختياري') : _t('الصق المفتاح هنا')}"><button class="icon-btn show-key">${icon('eye', 16)}</button></div></div>` : ''}
      ${id === 'custom' ? `<div class="field"><label>${_t('رابط المزوّد')}</label><input class="inp curl" dir="ltr" value="${esc(a.customUrl || '')}" placeholder="http://localhost:11434/v1/chat/completions"></div>` : ''}
      ${id !== 'free' ? `<div class="field"><label>${_t('اسم النموذج')}</label><input class="inp model" dir="ltr" value="${esc(a.models[id] || p.model)}"></div>` : ''}
      <div class="row-btns"><button class="btn sm test">${icon('check', 15)}<span>${_t('تجربة الاتصال')}</span></button><span class="test-res muted"></span></div>`
    $('.get-key', form)?.addEventListener('click', () => platform.openExternal(p.keyUrl))
    $('.show-key', form)?.addEventListener('click', () => { const k = $('.key', form); k.type = k.type === 'password' ? 'text' : 'password' })
    const saveAI = () => {
      const a2 = { ...settings().ai, keys: { ...settings().ai.keys }, models: { ...settings().ai.models } }
      const k = $('.key', form); if (k) a2.keys[id] = k.value.trim()
      const m = $('.model', form); if (m) a2.models[id] = m.value.trim()
      const u = $('.curl', form); if (u) a2.customUrl = u.value.trim()
      return setSettings({ ai: a2 })
    }
    form.oninput = debounce(saveAI, 400)
    $('.test', form).onclick = async () => {
      await saveAI()
      const r = $('.test-res', form); r.className = 'test-res muted'; r.innerHTML = _t('<span class="spinner"></span> جاري الاختبار…')
      try { const t = await chat([{ role: 'user', content: _t('رد بكلمة واحدة فقط: تمام') }], { onStatus: x => { r.innerHTML = `<span class="spinner"></span> ${esc(x)}` } }); r.className = 'test-res ok'; r.textContent = _t('✓ يشتغل: ') + t.slice(0, 40) }
      catch (e) { r.className = 'test-res err'; r.textContent = e.message }
    }
  }
  $$('.prov', root).forEach(b => b.onclick = async () => { await setSettings({ ai: { ...settings().ai, provider: b.dataset.p } }); $$('.prov', root).forEach(x => x.classList.toggle('on', x === b)); drawForm() })
  drawForm()
}

async function backupAll() {
  const JSZip = (await import('jszip')).default
  const zip = new JSZip()
  const all = [...await store.listDocs(), ...await store.listDocs({ trash: true })]
  for (const d of all) { const doc = await store.readDoc(d.id); if (doc) zip.file(`${d.id}.ibmind`, JSON.stringify(doc)) }
  zip.file('library.json', JSON.stringify(await store.loadMeta()))
  const b64 = await zip.generateAsync({ type: 'base64' })
  const r = await platform.saveFile(`${_t('IBRA-MIND-نسخة-احتياطية-')}${new Date().toISOString().slice(0, 10)}.zip`, b64, { encoding: 'base64', filters: [{ name: 'ZIP', extensions: ['zip'] }] })
  if (r) toast(`${_t('انحفظت')} ${all.length} ${_t('ملفات ✓')}`, 'ok')
}
async function restoreBackup() {
  const files = await platform.openFile({ accept: '.zip', filters: [{ name: 'ZIP', extensions: ['zip'] }] }); if (!files) return
  const JSZip = (await import('jszip')).default
  const zip = await JSZip.loadAsync(files[0].base64, { base64: true })
  let n = 0
  for (const name of Object.keys(zip.files).filter(n => n.endsWith('.ibmind'))) {
    const doc = JSON.parse(await zip.file(name).async('string'))
    await store.createDoc({ type: doc.type, title: doc.title, content: doc.content }); n++
  }
  toast(`${_t('انسترجعت')} ${n} ${_t('ملفات ✓')}`, 'ok')
}

// ---------- حول + سلايد شو البرامج ----------
export async function renderAbout(root) {
  const info = await platform.info()
  root.innerHTML = `<div class="page about">
    <div class="about-card glass">
      <img src="./ibra-mind-icon.png" class="about-logo" alt="IBRA MIND">
      <div class="about-text"><h1>IBRA MIND</h1><p>${_t('استوديو الخرائط الذهنية والتفكير البصري — مجاني بالكامل، بدون حساب وبدون حدود')}</p>
        <span class="ver-badge">${_t('الإصدار')} ${esc(info.version)}</span></div>
    </div>
    <div class="credit glass"><span>${_t('برمجة وتطوير')}</span><b>${_t('ابراهيم الخزرجي')}</b></div>
    <div class="links">${LINKS.map(l => `<button class="link-card glass" data-u="${l.url}">${icon(l.icon, 24)}<span><b>${l.label}</b><small dir="ltr">${l.sub}</small></span></button>`).join('')}</div>
    <div class="sec-head"><h2>${_t('برامجي الأخرى')}</h2><button class="btn sm ghost all-apps">${icon('globe', 15)}<span>${_t('كل البرامج بالموقع')}</span></button></div>
    <div class="slideshow glass"><div class="ss-loading"><span class="spinner"></span> ${_t('جاري جلب البرامج من الموقع…')}</div></div>
  </div>`
  $$('.link-card', root).forEach(b => b.onclick = () => platform.openExternal(b.dataset.u))
  $('.all-apps', root).onclick = () => platform.openExternal(SITE + '/')
  mountSlideshow($('.slideshow', root))
}

const absUrl = u => !u ? '' : /^https?:|^data:/.test(u) ? u : SITE + (u.startsWith('/') ? '' : '/') + u
async function loadApps() {
  const KEY = 'ibm:apps-cache'
  try {
    const r = await platform.request({ url: SITE + '/api/apps', timeout: 15000 })
    if (r.ok) {
      const apps = JSON.parse(r.text).filter(a => a && a.name)
      try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), apps })) } catch {}
      return { apps, live: true }
    }
  } catch {}
  try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); if (c?.apps?.length) return { apps: c.apps, live: false } } catch {}
  return { apps: [], live: false }
}
export async function mountSlideshow(box) {
  const { apps, live } = await loadApps()
  if (!box.isConnected) return
  if (!apps.length) {
    box.innerHTML = `<div class="ss-empty">${icon('globe', 40)}<p>${_t('ما كدرت أجيب قائمة البرامج (تأكد من الإنترنت).')}</p><button class="btn primary ss-site">${icon('globe', 16)}<span>${_t('افتح موقع برامجي')}</span></button></div>`
    $('.ss-site', box).onclick = () => platform.openExternal(SITE + '/'); return
  }
  let i = 0, timer = null
  box.innerHTML = `<div class="ss-track">${apps.map((a, k) => {
    const img = absUrl(a.cover || (a.screenshots || [])[0] || a.icon)
    return `<div class="ss-slide ${k === 0 ? 'on' : ''}" data-k="${k}">
      <div class="ss-media" style="${img ? `background-image:url('${esc(img)}')` : ''}">${!img ? icon('template', 60) : ''}</div>
      <div class="ss-info">${a.icon ? `<img class="ss-icon" src="${esc(absUrl(a.icon))}" alt="">` : ''}
        <h3>${esc(a.name)}</h3><p>${esc((a.tagline || a.description || '').slice(0, 180))}</p>
        <button class="btn primary ss-open" data-u="${esc(SITE + '/app/' + encodeURIComponent(a.slug || a.id || ''))}">${icon('download', 16)}<span>${_t('عرض وتحميل')}</span></button></div></div>`
  }).join('')}</div>
    <button class="ss-nav prev" aria-label="${_t('السابق')}">${icon('chevronRight', 22)}</button><button class="ss-nav next" aria-label="${_t('التالي')}">${icon('chevronLeft', 22)}</button>
    <div class="ss-dots">${apps.map((_, k) => `<button class="ss-dot ${k === 0 ? 'on' : ''}" data-k="${k}"></button>`).join('')}</div>
    ${live ? '' : _t('<span class="ss-offline">نسخة محفوظة — بدون إنترنت</span>')}`
  $$('img.ss-icon', box).forEach(im => im.addEventListener('error', () => im.remove()))
  const show = k => {
    i = (k + apps.length) % apps.length
    $$('.ss-slide', box).forEach(s => s.classList.toggle('on', +s.dataset.k === i))
    $$('.ss-dot', box).forEach(s => s.classList.toggle('on', +s.dataset.k === i))
  }
  const play = () => { clearInterval(timer); timer = setInterval(() => { if (!box.isConnected) return clearInterval(timer); show(i + 1) }, 4500) }
  box.onclick = e => {
    if (e.target.closest('.next')) { show(i + 1); play() }
    else if (e.target.closest('.prev')) { show(i - 1); play() }
    else if (e.target.closest('.ss-dot')) { show(+e.target.closest('.ss-dot').dataset.k); play() }
    else if (e.target.closest('.ss-open')) platform.openExternal(e.target.closest('.ss-open').dataset.u)
  }
  box.onmouseenter = () => clearInterval(timer); box.onmouseleave = play
  play()
}
