import { _t, applyDir, hasChosenLang, setLang } from './core/i18n.js'
// IBRA MIND — برمجة وتطوير ابراهيم الخزرجي
import '@fontsource/cairo/400.css'
import '@fontsource/cairo/600.css'
import '@fontsource/cairo/700.css'
import './styles.css'
import { $, $$, el, esc, toast, bindTips, debounce, menu } from './ui/dom.js'
import { icon } from './ui/icons.js'
import { platform } from './core/platform.js'
import { loadSettings, settings, setSettings, isDark } from './core/settings.js'
import * as store from './core/store.js'
import * as V from './ui/views.js'
import { Editor, shortcutsDialog } from './editor/editor.js'
import { FlowEditor } from './editor/flowchart.js'

const NAV = [
  { h: '#/home', label: _t('الرئيسية'), icon: 'home' },
  { h: '#/files', label: _t('ملفاتي'), icon: 'files' },
  { h: '#/favorites', label: _t('المفضلة'), icon: 'star' },
  { h: '#/templates', label: _t('القوالب'), icon: 'template' },
  { section: _t('الذكاء الاصطناعي') },
  { h: '#/ai', label: _t('أدوات الذكاء الاصطناعي'), icon: 'sparkle' },
  { act: 'ai-map', label: _t('خريطة بالذكاء الاصطناعي'), icon: 'mindmap' },
  { section: _t('أخرى') },
  { h: '#/trash', label: _t('القمامة'), icon: 'trash' },
  { h: '#/settings', label: _t('الإعدادات'), icon: 'settings' },
  { h: '#/about', label: _t('حول'), icon: 'info' }
]

let editor = null

function shell() {
  document.body.innerHTML = ''
  const app = el(`<div class="app">
    <aside class="side glass">
      <div class="brand"><img src="./ibra-mind-icon.png" alt=""><div><b>IBRA MIND</b><small>${_t('مجاني بالكامل')}</small></div><button class="icon-btn collapse" title="${_t('طي الشريط')}">${icon('chevronRight', 18)}</button></div>
      <button class="btn primary new-btn">${icon('plus', 18)}<span>${_t('جديد')}</span></button>
      <nav>${NAV.map(n => n.section ? `<div class="nav-sec">${n.section}</div>` : `<a class="nav" ${n.h ? `href="${n.h}"` : `data-act="${n.act}"`} data-tip="${n.label}">${icon(n.icon, 19)}<span>${n.label}</span></a>`).join('')}</nav>
      <div class="side-foot">
        <button class="icon-btn mode" data-tip="${_t('الوضع الفاتح/الداكن')}">${icon(isDark() ? 'sun' : 'moon', 18)}</button>
        <button class="icon-btn keys" data-tip="${_t('اختصارات لوحة المفاتيح')}">${icon('keyboard', 18)}</button>
        <a class="dev" href="#/about">${_t('برمجة وتطوير ابراهيم الخزرجي')}</a>
      </div>
    </aside>
    <main class="main">
      <header class="top"><div class="search glass">${icon('search', 18)}<input class="g-search" placeholder="${_t('ابحث بكل ملفاتك (العناوين ونصوص العقد)…')}"></div></header>
      <div class="view"></div>
    </main>
    <div class="editor-host hidden"></div>
  </div>`)
  document.body.appendChild(app)
  bindTips(document.body)
  $('.new-btn').onclick = e => menu(e.currentTarget, [
    { label: _t('خريطة ذهنية'), icon: 'mindmap', onClick: () => V.newMindMap() },
    { label: _t('خريطة بالذكاء الاصطناعي'), icon: 'sparkle', onClick: () => V.aiNewMap() },
    { label: _t('مخطط انسيابي'), icon: 'flow', onClick: () => V.newFlowchart() },
    { label: _t('من قالب'), icon: 'template', onClick: () => { location.hash = '#/templates' } },
    { label: _t('استيراد ملف'), icon: 'import', onClick: () => V.importFlow() }
  ], { align: 'end' })
  $('[data-act="ai-map"]').onclick = () => V.aiNewMap()
  $('.mode').onclick = async () => { await setSettings({ appearance: isDark() ? 'light' : 'dark' }); $('.mode').innerHTML = icon(isDark() ? 'sun' : 'moon', 18) }
  $('.keys').onclick = () => shortcutsDialog()
  $('.collapse').onclick = () => { document.body.classList.toggle('side-mini'); try { localStorage.setItem('ibm:side-mini', document.body.classList.contains('side-mini') ? '1' : '') } catch {} }
  try { if (localStorage.getItem('ibm:side-mini')) document.body.classList.add('side-mini') } catch {}
  const gs = $('.g-search')
  gs.oninput = debounce(() => { const q = gs.value.trim(); location.hash = q ? '#/search/' + encodeURIComponent(q) : '#/home' }, 300)

  // سحب وإفلات ملفات على التطبيق = استيراد
  document.addEventListener('dragover', e => { if (!editor && e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); document.body.classList.add('dropping') } })
  document.addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('dropping') })
  document.addEventListener('drop', async e => {
    document.body.classList.remove('dropping')
    if (editor || !e.dataTransfer?.files?.length) return
    if (e.target.closest('.drop')) return
    e.preventDefault()
    const { bytesToB64 } = await import('./core/platform.js')
    const files = await Promise.all([...e.dataTransfer.files].map(async f => ({ name: f.name, size: f.size, base64: bytesToB64(new Uint8Array(await f.arrayBuffer())) })))
    V.importFlow(files)
  })
}

async function closeEditor() {
  if (!editor) return
  const ed = editor; editor = null
  ed.destroy?.()
  await ed.close()
  $('.editor-host').classList.add('hidden'); $('.editor-host').innerHTML = ''
  $('.app').classList.remove('editing')
}

async function route() {
  const h = location.hash || '#/home'
  const [, page, arg] = h.match(/^#\/([^/]*)\/?(.*)$/) || []
  if (page !== 'edit') await closeEditor()
  $$('.nav').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#/' + page || (page === 'files' && a.getAttribute('href') === '#/files')))
  const view = $('.view')
  view.scrollTop = 0
  switch (page) {
    case 'edit': return openEditor(arg)
    case 'files': return V.renderFiles(view, arg || null)
    case 'favorites': return V.renderFavorites(view)
    case 'trash': return V.renderTrash(view)
    case 'templates': return V.renderTemplates(view)
    case 'ai': return V.renderAIPage(view)
    case 'settings': return V.renderSettings(view)
    case 'about': return V.renderAbout(view)
    case 'search': return V.renderSearch(view, decodeURIComponent(arg))
    default: return V.renderHome(view)
  }
}

async function openEditor(arg) {
  const [id, q] = arg.split('?')
  if (editor && editor.doc.id === id) return
  await closeEditor()
  const doc = await store.readDoc(id)
  if (!doc) { toast(_t('الملف غير موجود'), 'err'); location.hash = '#/home'; return }
  const host = $('.editor-host')
  host.classList.remove('hidden'); $('.app').classList.add('editing')
  const back = () => { location.hash = '#/home' }
  if (doc.type === 'flowchart') {
    editor = new FlowEditor(host, doc, { onBack: back })
    if (q === 'ai=1') setTimeout(() => editor?.aiDialog(), 200)
  } else {
    editor = new Editor(host, doc, { onBack: back })
  }
  await store.updateMeta(id, { openedAt: Date.now() })
}

async function openPathFile(p) {
  try { const f = await platform.readPath(p); if (f) V.importFlow([f]) } catch (e) { toast(_t('ما كدرت أفتح الملف: ') + e.message, 'err') }
}

// اختيار اللغة أول تشغيل
function chooseLanguage() {
  return new Promise(res => {
    document.documentElement.dir = 'ltr'
    document.body.innerHTML = `<div class="lang-pick">
      <div class="lang-card glass">
        <img src="./ibra-mind-icon.png" alt="">
        <h1>IBRA MIND</h1>
        <p>اختر لغة البرنامج<br><span>Choose your language</span></p>
        <div class="lang-btns">
          <button class="lang-b" data-l="ar" dir="rtl"><b>العربية</b><small>واجهة من اليمين لليسار</small></button>
          <button class="lang-b" data-l="en"><b>English</b><small>Left-to-right interface</small></button>
        </div>
        <p class="muted small">تكدر تغيّرها بعدين من الإعدادات · You can change it later in Settings</p>
      </div></div>`
    document.querySelectorAll('.lang-b').forEach(b => b.onclick = () => {
      setLang(b.dataset.l)
      if (b.dataset.l === 'en') location.reload(); else res()
    })
  })
}

async function boot() {
  if (!hasChosenLang()) await chooseLanguage()
  applyDir()
  // تحميل الخط العربي قبل رسم أي خريطة حتى تنقاس العقد صح
  try { await Promise.all(['400 14px Cairo', '700 16px Cairo', '700 22px Cairo'].map(f => document.fonts.load(f, 'عربي abc'))) } catch {}
  await loadSettings()
  await store.loadMeta()
  shell()
  window.addEventListener('hashchange', route)
  window.addEventListener('beforeunload', () => { if (editor) editor.persist({ force: true }) })
  await route()
  const pending = await platform.pendingFile()
  if (pending) openPathFile(pending)
  platform.on('open-external-file', p => openPathFile(p))
}
boot().catch(e => { console.error(e); document.body.innerHTML = `<pre style="padding:20px;direction:ltr">${esc(e.stack || e)}</pre>` })
