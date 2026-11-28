import { _t } from '../core/i18n.js'
// واجهات الذكاء الاصطناعي: توليد خريطة (مخطط قابل للتعديل ← خريطة)، اختبار، بطاقات
import { modal, el, esc, toast } from '../ui/dom.js'
import { icon } from '../ui/icons.js'
import { platform } from '../core/platform.js'
import { settings, setSettings } from '../core/settings.js'
import { generateMap, extractText, fetchWebText, currentProvider, quizFromMap, cardsFromMap } from './ai.js'

const SOURCES = [
  { id: 'topic', name: _t('موضوع'), icon: 'edit' },
  { id: 'text', name: _t('نص طويل'), icon: 'note' },
  { id: 'file', name: _t('ملف PDF/Word'), icon: 'file' },
  { id: 'image', name: _t('صورة'), icon: 'image' },
  { id: 'audio', name: _t('صوت'), icon: 'mic' },
  { id: 'youtube', name: _t('يوتيوب'), icon: 'youtube' },
  { id: 'web', name: _t('موقع'), icon: 'web' }
]
const SUGGEST = [_t('خطة لافتتاح محل حلويات'), _t('ملخص كتاب العادات الذرية'), _t('مراجعة الفصل الأول من الفيزياء للسادس الإعدادي'), _t('أفكار محتوى لصفحة إنستغرام'), _t('تعلّم البرمجة من الصفر')]

export function providerLine() {
  const p = currentProvider()
  return `<div class="ai-provider">${icon('sparkle', 15)}<span>${_t('المزوّد:')} <b>${esc(p.name)}</b>${p.needsKey && !p.key ? _t(' — <span class="warn">ناقص المفتاح</span>') : ''}</span><a href="#/settings" class="link">${_t('تغيير')}</a></div>`
}

export function openAIGenerate({ onCreate, initialSource = 'topic', initialTopic = '' }) {
  let source = initialSource, file = null, tree = null
  const body = el(`<div class="ai-gen">
    <div class="ai-tabs">${SOURCES.map(s => `<button class="ai-tab ${s.id === source ? 'on' : ''}" data-s="${s.id}">${icon(s.icon, 18)}<span>${s.name}</span></button>`).join('')}</div>
    <div class="ai-input"></div>
    <div class="ai-opts">
      <label>${_t('مستوى التفصيل')} <select class="sel detail"><option>${_t('مختصر')}</option><option selected>${_t('متوسط')}</option><option>${_t('مفصّل جداً')}</option></select></label>
      <label>${_t('لغة الإخراج')} <select class="sel lang">${['العربية', 'English', _t('Kurdî / کوردی'), 'Türkçe', 'Français'].map(l => `<option ${l === settings().ai.outputLang ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    </div>
    ${providerLine()}
    <div class="ai-status"></div>
    <div class="ai-outline hidden"></div>
  </div>`)
  const inputBox = body.querySelector('.ai-input'), status = body.querySelector('.ai-status'), outlineBox = body.querySelector('.ai-outline')
  const setStatus = (t, cls = '') => { status.className = 'ai-status ' + cls; status.innerHTML = t ? `<span class="spinner"></span>${esc(t)}` : '' }

  const renderInput = () => {
    file = null
    body.querySelectorAll('.ai-tab').forEach(b => b.classList.toggle('on', b.dataset.s === source))
    const drop = (accept, hint) => `<div class="drop" tabindex="0">${icon('import', 28)}<div><b>${_t('اضغط لاختيار ملف')}</b> ${_t('أو اسحبه هنا')}</div><small>${hint}</small><div class="drop-file"></div></div>`
    const html = {
      topic: `<textarea class="ta" rows="4" maxlength="600" placeholder="${_t('اكتب موضوعك… مثلاً: خطة لافتتاح استوديو وشم')}">${esc(initialTopic)}</textarea>
        <div class="chips">${SUGGEST.map(s => `<button class="chip">${esc(s)}</button>`).join('')}</div>`,
      text: _t('<textarea class="ta" rows="9" placeholder="الصق أي نص طويل (مقال، محاضرة، ملاحظات…) وراح يتحول لخريطة"></textarea>'),
      file: drop('.pdf,.docx,.txt,.md,.csv', 'PDF · Word · TXT · Markdown · CSV'),
      image: drop('image/*', _t('PNG · JPG · WEBP — صورة سبورة، صفحة كتاب، ملاحظات بخط اليد')) + _t('<textarea class="ta small" rows="2" placeholder="تعليمات إضافية (اختياري)"></textarea>'),
      audio: drop('audio/*', _t('MP3 · WAV · M4A · OGG — محاضرة أو اجتماع (يحتاج Gemini)')) + _t('<textarea class="ta small" rows="2" placeholder="تعليمات إضافية (اختياري)"></textarea>'),
      youtube: `<input class="inp" placeholder="${_t('رابط الفيديو (اختياري للعنوان)')}"><textarea class="ta" rows="6" placeholder="${_t('الصق نص الفيديو (Transcript) هنا — من يوتيوب: … ← عرض النص')}"></textarea>
        <button class="btn sm sub-file">${icon('file', 15)}<span>${_t('أو اختر ملف ترجمة SRT/VTT')}</span></button><span class="sub-name muted"></span>`,
      web: _t('<input class="inp url" placeholder="https://… رابط مقال أو صفحة" dir="ltr">')
    }[source]
    inputBox.innerHTML = html
    inputBox.querySelectorAll('.chip').forEach(c => c.onclick = () => { inputBox.querySelector('textarea').value = c.textContent })
    const pick = async (accept, filters) => {
      const r = await platform.openFile({ accept, filters }); if (!r) return
      file = r[0]; const f = inputBox.querySelector('.drop-file, .sub-name'); if (f) f.textContent = `${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`
    }
    const acc = { file: ['.pdf,.docx,.txt,.md,.csv', [{ name: _t('مستندات'), extensions: ['pdf', 'docx', 'txt', 'md', 'csv'] }]], image: ['image/*', [{ name: _t('صور'), extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }]], audio: ['audio/*', [{ name: _t('صوت'), extensions: ['mp3', 'wav', 'm4a', 'ogg', 'webm', 'flac', 'aac'] }]] }[source]
    const d = inputBox.querySelector('.drop')
    if (d && acc) {
      d.onclick = () => pick(...acc)
      d.ondragover = e => { e.preventDefault(); d.classList.add('over') }
      d.ondragleave = () => d.classList.remove('over')
      d.ondrop = async e => {
        e.preventDefault(); d.classList.remove('over')
        const f = e.dataTransfer.files[0]; if (!f) return
        const { bytesToB64 } = await import('../core/platform.js')
        file = { name: f.name, size: f.size, base64: bytesToB64(new Uint8Array(await f.arrayBuffer())), mime: f.type }
        d.querySelector('.drop-file').textContent = f.name
      }
    }
    const sf = inputBox.querySelector('.sub-file')
    if (sf) sf.onclick = () => pick('.srt,.vtt,.txt', [{ name: _t('ترجمة'), extensions: ['srt', 'vtt', 'txt'] }])
    setTimeout(() => inputBox.querySelector('textarea,input')?.focus(), 50)
  }
  body.querySelectorAll('.ai-tab').forEach(b => b.onclick = () => { source = b.dataset.s; renderInput() })
  renderInput()

  const mimeOf = f => f.mime || ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', mp3: 'audio/mp3', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', webm: 'audio/webm', flac: 'audio/flac', aac: 'audio/aac' }[f.name.split('.').pop().toLowerCase()] || 'application/octet-stream')

  let sourceLabel = ''
  async function run() {
    const detail = body.querySelector('.detail').value
    await setSettings({ ai: { ...settings().ai, outputLang: body.querySelector('.lang').value } })
    const ta = inputBox.querySelector('textarea:not(.small)')?.value?.trim()
    const extra = inputBox.querySelector('textarea.small')?.value?.trim()
    const args = { detail, onStatus: t => setStatus(t) }
    if (source === 'topic') { if (!ta) throw new Error(_t('اكتب الموضوع أولاً')); args.topic = ta; sourceLabel = ta }
    else if (source === 'text') { if (!ta || ta.length < 30) throw new Error(_t('الصق نص أطول')); args.sourceText = ta; sourceLabel = _t('نص') }
    else if (source === 'file') { if (!file) throw new Error(_t('اختر ملف')); setStatus(_t('جاري قراءة الملف…')); args.sourceText = await extractText(file); sourceLabel = file.name; if (!args.sourceText.trim()) throw new Error(_t('ما لكيت نص بالملف (يمكن ملف صور ممسوح؛ جرّب تبويب «صورة» مع Gemini)')) }
    else if (source === 'image' || source === 'audio') { if (!file) throw new Error(_t('اختر ملف')); args.attachments = [{ mime: mimeOf(file), base64: file.base64 }]; args.topic = extra || (source === 'audio' ? _t('فرّغ هذا التسجيل وحوّل أهم ما فيه إلى خريطة ذهنية') : _t('حوّل محتوى هذه الصورة إلى خريطة ذهنية')); sourceLabel = file.name }
    else if (source === 'youtube') {
      let t = ta
      if (file) t = await extractText(file)
      if (!t || t.length < 30) throw new Error(_t('الصق نص الفيديو أو اختر ملف ترجمة'))
      args.sourceText = t; sourceLabel = inputBox.querySelector('.inp').value || _t('فيديو يوتيوب')
    } else if (source === 'web') {
      const url = inputBox.querySelector('.url').value.trim(); if (!url) throw new Error(_t('اكتب الرابط'))
      setStatus(_t('جاري قراءة الموقع…')); args.sourceText = await fetchWebText(url); sourceLabel = url
    }
    tree = await generateMap(args)
    setStatus('')
    showOutline()
  }

  function showOutline() {
    body.querySelector('.ai-tabs').classList.add('hidden'); inputBox.classList.add('hidden'); body.querySelector('.ai-opts').classList.add('hidden')
    outlineBox.classList.remove('hidden')
    const render = (n, depth = 0) => `<li data-d="${depth}"><div class="ol-row"><span class="ol-dot"></span><span class="ol-text" contenteditable="true">${esc(n.title)}</span>
      <button class="ol-btn add" title="${_t('إضافة فرعي')}">${icon('plus', 14)}</button>${depth ? `<button class="ol-btn del" title="${_t('حذف')}">${icon('close', 14)}</button>` : ''}</div>
      <ul>${(n.children || []).map(c => render(c, depth + 1)).join('')}</ul></li>`
    outlineBox.innerHTML = `<div class="ol-head">${icon('check', 18)}<b>${_t('راجع المخطط وعدّله قبل الإنشاء')}</b><span class="muted">${_t('اكتب، احذف، أو أضف نقاط')}</span></div><ul class="ol-root">${render(tree)}</ul>`
    outlineBox.onclick = e => {
      const li = e.target.closest('li'); if (!li) return
      if (e.target.closest('.del')) li.remove()
      if (e.target.closest('.add')) {
        const d = +li.dataset.d + 1
        const n = el(`<li data-d="${d}"><div class="ol-row"><span class="ol-dot"></span><span class="ol-text" contenteditable="true">${_t('فكرة جديدة')}</span><button class="ol-btn add">${icon('plus', 14)}</button><button class="ol-btn del">${icon('close', 14)}</button></div><ul></ul></li>`)
        li.querySelector(':scope > ul').appendChild(n); const t = n.querySelector('.ol-text'); t.focus(); document.getSelection().selectAllChildren(t)
      }
    }
    m.el.querySelector('.go').querySelector('span').textContent = _t('إنشاء الخريطة')
    m.el.querySelector('.regen').classList.remove('hidden')
  }
  const readOutline = li => ({ title: li.querySelector(':scope > .ol-row .ol-text').textContent.trim(), children: [...li.querySelectorAll(':scope > ul > li')].map(readOutline).filter(x => x.title) })

  const m = modal({ title: _t('خريطة ذهنية بالذكاء الاصطناعي'), body, wide: true, cls: 'ai-modal', actions: [
    { label: _t('إعادة توليد'), icon: 'sparkle', keep: true, onClick: async (_c, b) => { b.classList.add('hidden'); outlineBox.classList.add('hidden'); body.querySelector('.ai-tabs').classList.remove('hidden'); inputBox.classList.remove('hidden'); body.querySelector('.ai-opts').classList.remove('hidden'); m.el.querySelector('.go span').textContent = _t('توليد المخطط'); tree = null; return false } },
    { label: _t('توليد المخطط'), icon: 'sparkle', primary: true, keep: true, onClick: async (close, b) => {
      if (tree) { const t = readOutline(outlineBox.querySelector('.ol-root > li')); close(); onCreate(t, sourceLabel); return }
      b.disabled = true
      try { await run() } catch (e) { setStatus(''); status.className = 'ai-status err'; status.textContent = e.message } finally { b.disabled = false }
      return false
    } }
  ] })
  const btns = m.el.querySelectorAll('.modal-foot .btn'); btns[0].classList.add('regen', 'hidden'); btns[1].classList.add('go')
  m.el.addEventListener('click', e => { if (e.target.closest('a[href="#/settings"]')) m.close() })
}

// ---------- اختبار ----------
export async function openQuiz(md) {
  const m = modal({ title: _t('اختبار من الخريطة'), wide: true, body: `${providerLine()}<div class="ai-status"><span class="spinner"></span>${_t('جاري إنشاء الأسئلة…')}</div>` })
  try {
    const qs = await quizFromMap(md, { onStatus: t => { const s = m.body.querySelector('.ai-status'); if (s) s.innerHTML = `<span class="spinner"></span>${esc(t)}` } })
    let score = 0, answered = 0
    m.body.innerHTML = `<div class="quiz">${qs.map((q, i) => `<div class="q" data-a="${q.answer}"><div class="q-t">${i + 1}. ${esc(q.q)}</div>
      <div class="q-opts">${q.options.map((o, j) => `<button class="q-o" data-j="${j}">${esc(o)}</button>`).join('')}</div><div class="q-ex hidden">${esc(q.explain || '')}</div></div>`).join('')}
      <div class="q-score"></div></div>`
    m.body.onclick = e => {
      const b = e.target.closest('.q-o'); if (!b) return
      const q = b.closest('.q'); if (q.dataset.done) return
      q.dataset.done = 1; answered++
      const ok = +b.dataset.j === +q.dataset.a; if (ok) score++
      b.classList.add(ok ? 'ok' : 'bad'); q.querySelector(`.q-o[data-j="${q.dataset.a}"]`).classList.add('ok'); q.querySelector('.q-ex').classList.remove('hidden')
      if (answered === qs.length) m.body.querySelector('.q-score').innerHTML = `${icon('star', 20)} ${_t('نتيجتك:')} <b>${score} / ${qs.length}</b>`
    }
  } catch (e) { m.body.innerHTML = `<div class="ai-status err">${esc(e.message)}</div>` }
}

// ---------- بطاقات تعليمية ----------
export async function openCards(md) {
  const m = modal({ title: _t('بطاقات تعليمية'), wide: true, body: `${providerLine()}<div class="ai-status"><span class="spinner"></span>${_t('جاري إنشاء البطاقات…')}</div>` })
  try {
    const cards = await cardsFromMap(md, { onStatus: t => { const s = m.body.querySelector('.ai-status'); if (s) s.innerHTML = `<span class="spinner"></span>${esc(t)}` } })
    let i = 0
    m.body.innerHTML = `<div class="cards"><div class="card3d"><div class="face front"></div><div class="face back"></div></div>
      <div class="cards-nav"><button class="icon-btn prev">${icon('chevronRight', 20)}</button><span class="cnt"></span><button class="icon-btn next">${icon('chevronLeft', 20)}</button></div>
      <p class="muted center">${_t('اضغط على البطاقة حتى تقلبها')}</p></div>`
    const c = m.body.querySelector('.card3d')
    const show = () => { c.classList.remove('flip'); c.querySelector('.front').textContent = cards[i].front; c.querySelector('.back').textContent = cards[i].back; m.body.querySelector('.cnt').textContent = `${i + 1} / ${cards.length}` }
    c.onclick = () => c.classList.toggle('flip')
    m.body.querySelector('.next').onclick = () => { i = (i + 1) % cards.length; show() }
    m.body.querySelector('.prev').onclick = () => { i = (i - 1 + cards.length) % cards.length; show() }
    show()
  } catch (e) { m.body.innerHTML = `<div class="ai-status err">${esc(e.message)}</div>` }
}

export function needsKeyHint() {
  const p = currentProvider()
  if (p.needsKey && !p.key) toast(`${_t('ضيف مفتاح')} ${p.name} ${_t('من الإعدادات')}`, 'warn')
}
