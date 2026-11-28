// الذكاء الاصطناعي — مجاني: خدمة بدون مفتاح، أو مفتاحك الخاص (Gemini مجاني من Google AI Studio)
import { platform } from '../core/platform.js'
import { settings } from '../core/settings.js'

export const PROVIDERS = {
  free: { name: 'مجاني بدون مفتاح (Pollinations)', url: 'https://text.pollinations.ai/openai', kind: 'openai', model: '', needsKey: false, vision: false,
    note: 'مجاني بدون تسجيل. بطيء نسبياً وطلب واحد كل ~30 ثانية.' },
  gemini: { name: 'Google Gemini (مفتاح مجاني)', kind: 'gemini', model: 'gemini-2.5-flash', needsKey: true, vision: true, audio: true,
    note: 'خذ مفتاح مجاني من aistudio.google.com ← Get API key. يدعم الصور والصوت.', keyUrl: 'https://aistudio.google.com/apikey' },
  groq: { name: 'Groq (مفتاح مجاني)', url: 'https://api.groq.com/openai/v1/chat/completions', kind: 'openai', model: 'llama-3.3-70b-versatile', needsKey: true, vision: false,
    note: 'سريع جداً، مفتاح مجاني من console.groq.com', keyUrl: 'https://console.groq.com/keys' },
  openrouter: { name: 'OpenRouter', url: 'https://openrouter.ai/api/v1/chat/completions', kind: 'openai', model: 'meta-llama/llama-3.3-70b-instruct:free', needsKey: true, vision: false,
    note: 'فيه نماذج مجانية (اسمها ينتهي بـ :free)', keyUrl: 'https://openrouter.ai/keys' },
  openai: { name: 'OpenAI', url: 'https://api.openai.com/v1/chat/completions', kind: 'openai', model: 'gpt-4o-mini', needsKey: true, vision: true, keyUrl: 'https://platform.openai.com/api-keys' },
  anthropic: { name: 'Anthropic Claude', url: 'https://api.anthropic.com/v1/messages', kind: 'anthropic', model: 'claude-haiku-5-5', needsKey: true, vision: true, keyUrl: 'https://console.anthropic.com/' },
  custom: { name: 'رابط مخصص (متوافق مع OpenAI)', kind: 'openai', model: '', needsKey: false, vision: false, note: 'مثل Ollama أو LM Studio: http://localhost:11434/v1/chat/completions' }
}

export function currentProvider() {
  const ai = settings().ai
  const id = PROVIDERS[ai.provider] ? ai.provider : 'free'
  const p = PROVIDERS[id]
  return { id, ...p, key: ai.keys[id] || '', model: ai.models[id] || p.model, url: id === 'custom' ? ai.customUrl : p.url }
}
export const providerSupports = what => !!currentProvider()[what]

let lastFreeCall = 0
const sleep = ms => new Promise(r => setTimeout(r, ms))

/**
 * محادثة واحدة. messages: [{role, content}] ، attachments: [{mime, base64}] تنضاف لآخر رسالة
 */
export async function chat(messages, { attachments = [], json = false, temperature = 0.6, onStatus } = {}) {
  const p = currentProvider()
  if (p.needsKey && !p.key) throw new Error(`ضيف مفتاح ${p.name} من الإعدادات ← الذكاء الاصطناعي`)
  if (attachments.length && !p.vision && !(p.audio && attachments.every(a => a.mime.startsWith('audio')))) {
    if (attachments.some(a => a.mime.startsWith('audio')) && !p.audio) throw new Error('تحليل الصوت يحتاج مزوّد Gemini (مفتاح مجاني).')
    throw new Error('تحليل الصور يحتاج مزوّد يدعم الرؤية مثل Gemini (مفتاح مجاني).')
  }

  if (p.id === 'free') {
    const wait = 31000 - (Date.now() - lastFreeCall)
    if (wait > 0) { onStatus && onStatus(`الخدمة المجانية تسمح بطلب كل 30 ثانية… انتظار ${Math.ceil(wait / 1000)} ثانية`); await sleep(wait) }
    lastFreeCall = Date.now()
  }

  let req
  if (p.kind === 'gemini') {
    const sys = messages.filter(m => m.role === 'system').map(m => m.content).join('\n')
    const contents = messages.filter(m => m.role !== 'system').map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }))
    attachments.forEach(a => contents[contents.length - 1].parts.push({ inline_data: { mime_type: a.mime, data: a.base64 } }))
    req = {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(p.model)}:generateContent`,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': p.key },
      body: JSON.stringify({ contents, ...(sys ? { systemInstruction: { parts: [{ text: sys }] } } : {}), generationConfig: { temperature, ...(json ? { responseMimeType: 'application/json' } : {}) } })
    }
  } else if (p.kind === 'anthropic') {
    const sys = messages.filter(m => m.role === 'system').map(m => m.content).join('\n')
    const msgs = messages.filter(m => m.role !== 'system').map(m => ({ role: m.role, content: [{ type: 'text', text: m.content }] }))
    attachments.forEach(a => msgs[msgs.length - 1].content.unshift({ type: 'image', source: { type: 'base64', media_type: a.mime, data: a.base64 } }))
    req = {
      url: p.url,
      headers: { 'Content-Type': 'application/json', 'x-api-key': p.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: p.model, max_tokens: 8000, temperature, system: sys || undefined, messages: msgs })
    }
  } else {
    if (!p.url) throw new Error('اكتب رابط المزوّد المخصص من الإعدادات')
    const msgs = messages.map(m => ({ role: m.role, content: m.content }))
    if (attachments.length) {
      const last = msgs[msgs.length - 1]
      last.content = [{ type: 'text', text: last.content }, ...attachments.map(a => ({ type: 'image_url', image_url: { url: `data:${a.mime};base64,${a.base64}` } }))]
    }
    const body = { messages: msgs, temperature }
    if (p.model) body.model = p.model
    if (json && p.id !== 'free') body.response_format = { type: 'json_object' }
    const headers = { 'Content-Type': 'application/json' }
    if (p.key) headers.Authorization = 'Bearer ' + p.key
    if (p.id === 'openrouter') { headers['HTTP-Referer'] = 'https://ibraprogram.netlify.app'; headers['X-Title'] = 'IBRA MIND' }
    req = { url: p.url, headers, body: JSON.stringify(body) }
  }

  onStatus && onStatus('جاري التفكير…')
  const r = await platform.request({ ...req, method: 'POST', timeout: 180000 })
  if (!r.ok) throw new Error(explainError(r, p))
  let data
  try { data = JSON.parse(r.text) } catch { return r.text }
  let text = ''
  if (p.kind === 'gemini') text = (data.candidates?.[0]?.content?.parts || []).map(x => x.text || '').join('')
  else if (p.kind === 'anthropic') text = (data.content || []).map(x => x.text || '').join('')
  else text = data.choices?.[0]?.message?.content || ''
  if (!text) throw new Error('المزوّد رجّع رد فارغ، جرّب مرة ثانية.')
  return text
}

function explainError(r, p) {
  let msg = ''
  try { const j = JSON.parse(r.text); msg = j.error?.message || j.error || j.message || '' } catch { msg = (r.text || '').slice(0, 200) }
  if (r.status === 0) return 'ما كدر يتصل بالإنترنت أو المزوّد: ' + msg
  if (r.status === 401 || r.status === 403) return `المفتاح غير صحيح أو ما عنده صلاحية (${p.name}).`
  if (r.status === 429) return p.id === 'free' ? 'الخدمة المجانية مزدحمة، انتظر دقيقة وجرّب، أو ضيف مفتاح Gemini المجاني من الإعدادات.' : 'تجاوزت حد الطلبات عند المزوّد، انتظر شوية.'
  if (r.status === 404) return `اسم النموذج «${p.model}» غير موجود عند ${p.name}. غيّره من الإعدادات.`
  return `خطأ من المزوّد (${r.status}): ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`
}

// ---------- تحويل الرد إلى شجرة ----------
export function parseTree(text) {
  const s = String(text || '').replace(/```(?:json)?/g, '').trim()
  const start = s.indexOf('{'), end = s.lastIndexOf('}')
  if (start >= 0 && end > start) {
    try { const j = JSON.parse(s.slice(start, end + 1)); const t = normTree(j); if (t) return t } catch {}
  }
  return markdownToTree(s)
}
function normTree(j) {
  if (!j || typeof j !== 'object') return null
  if (j.root) return normTree(j.root)
  const title = j.title || j.text || j.name || j.topic || j.label
  if (!title) return null
  const kids = j.children || j.items || j.nodes || j.subtopics || []
  return { title: String(title).trim(), children: (Array.isArray(kids) ? kids : []).map(k => typeof k === 'string' ? { title: k, children: [] } : normTree(k)).filter(Boolean) }
}
export function markdownToTree(md) {
  const lines = String(md).split(/\r?\n/).filter(l => l.trim())
  const root = { title: '', children: [] }
  const stack = [{ level: -1, node: root }]
  for (const raw of lines) {
    let level, text
    const h = raw.match(/^(#{1,6})\s+(.*)$/)
    const b = raw.match(/^(\s*)(?:[-*+•]|\d+[.)])\s+(.*)$/)
    if (h) { level = h[1].length - 1; text = h[2] }
    else if (b) { level = 6 + Math.floor(b[1].replace(/\t/g, '  ').length / 2); text = b[2] }
    else { level = 6 + Math.floor((raw.match(/^\s*/)[0].replace(/\t/g, '  ').length) / 2); text = raw.trim() }
    text = text.replace(/\*\*|__/g, '').trim()
    if (!text) continue
    if (!root.title && level <= 0 && !h) { root.title = text; continue }
    const node = { title: text, children: [] }
    while (stack.length && stack[stack.length - 1].level >= level) stack.pop()
    ;(stack[stack.length - 1] || stack[0]).node.children.push(node)
    stack.push({ level, node })
  }
  if (!root.title) {
    if (root.children.length === 1) return root.children[0]
    root.title = 'خريطة'
  }
  return root
}

const SYSTEM = `أنت خبير في بناء الخرائط الذهنية. تكتب بلغة واضحة ومختصرة.
أرجِع JSON فقط بدون أي شرح وبدون علامات markdown، بهذا الشكل بالضبط:
{"title":"العنوان الرئيسي","children":[{"title":"فرع","children":[{"title":"فكرة","children":[]}]}]}
قواعد: 4 إلى 7 فروع رئيسية، كل فرع 2 إلى 5 أفكار، وعمق حتى 3 أو 4 مستويات عند الحاجة. كل عنوان عبارة قصيرة (أقل من 12 كلمة). لا تستخدم أسماء عشائر حقيقية؛ إذا احتجت مثالاً اكتب «العشيرة الفلانية».`

const langLine = () => `لغة الإخراج: ${settings().ai.outputLang || 'العربية'}.`

export async function generateMap({ topic, sourceText, attachments, detail = 'متوسط', onStatus }) {
  const parts = []
  if (topic) parts.push(`الموضوع أو الطلب: ${topic}`)
  if (sourceText) parts.push(`حوّل المحتوى التالي إلى خريطة ذهنية منظّمة تلخّص أهم أفكاره:\n"""\n${sourceText.slice(0, 60000)}\n"""`)
  if (attachments?.length && !sourceText && !topic) parts.push('حلّل الملف المرفق وحوّله إلى خريطة ذهنية منظّمة.')
  parts.push(`مستوى التفصيل: ${detail}. ${langLine()}`)
  const text = await chat([{ role: 'system', content: SYSTEM }, { role: 'user', content: parts.join('\n\n') }], { json: true, attachments, onStatus })
  const tree = parseTree(text)
  if (!tree || !tree.title) throw new Error('ما كدرت أفهم رد الذكاء الاصطناعي، جرّب مرة ثانية.')
  return tree
}

// أدوات العقدة
const NODE_TASKS = {
  ideas: 'اقترح من 4 إلى 6 أفكار جديدة كأبناء لهذه العقدة.',
  questions: 'اكتب من 4 إلى 6 أسئلة مهمة تساعد على التفكير بهذه العقدة.',
  expand: 'وسّع هذه العقدة إلى فرع كامل: أبناء وأحفاد (مستويين).',
  steps: 'حوّل هذه العقدة إلى خطوات عملية مرتّبة.',
  pros: 'اكتب الإيجابيات والسلبيات كفرعين (إيجابيات، سلبيات) وتحت كل واحد 3 نقاط.',
  examples: 'أعط 4 أمثلة واقعية توضّح هذه العقدة.'
}
export async function nodeAction(action, { nodeText, path, siblings, onStatus }) {
  const task = NODE_TASKS[action]
  const user = `الخريطة: ${path.join(' ← ')}\nالعقدة المحددة: «${nodeText}»\nالعقد الشقيقة الموجودة: ${siblings.join('، ') || 'لا يوجد'}\nالمطلوب: ${task}\nأرجِع JSON بالشكل {"title":"${nodeText.replace(/"/g, "'")}","children":[...]} حيث children هي الإضافات الجديدة فقط بدون تكرار الموجود. ${langLine()}`
  const text = await chat([{ role: 'system', content: SYSTEM }, { role: 'user', content: user }], { json: true, onStatus })
  return parseTree(text)
}

export async function quizFromMap(md, { count = 8, onStatus } = {}) {
  const sys = 'أنت معلّم. أرجِع JSON فقط بدون شرح.'
  const user = `اعتماداً على هذه الخريطة الذهنية:\n${md.slice(0, 30000)}\n\nاكتب ${count} أسئلة اختيار من متعدد. الشكل:\n{"questions":[{"q":"السؤال","options":["أ","ب","ج","د"],"answer":0,"explain":"شرح قصير"}]}\n${langLine()}`
  const text = await chat([{ role: 'system', content: sys }, { role: 'user', content: user }], { json: true, onStatus })
  const j = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
  return (j.questions || []).filter(q => q.q && Array.isArray(q.options))
}
export async function cardsFromMap(md, { count = 12, onStatus } = {}) {
  const sys = 'أنت معلّم. أرجِع JSON فقط بدون شرح.'
  const user = `اعتماداً على هذه الخريطة الذهنية:\n${md.slice(0, 30000)}\n\nاكتب ${count} بطاقات تعليمية (وجه: سؤال أو مصطلح، ظهر: إجابة مختصرة). الشكل:\n{"cards":[{"front":"...","back":"..."}]}\n${langLine()}`
  const text = await chat([{ role: 'system', content: sys }, { role: 'user', content: user }], { json: true, onStatus })
  const j = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
  return (j.cards || []).filter(c => c.front && c.back)
}
export async function flowFromText(desc, { onStatus } = {}) {
  const sys = 'أنت خبير مخططات انسيابية. أرجِع كود Mermaid فقط (flowchart TD) بدون شرح وبدون ```. استخدم نصوص عربية بين علامات تنصيص داخل الأشكال مثل A["نص"] و B{"سؤال؟"}.'
  const text = await chat([{ role: 'system', content: sys }, { role: 'user', content: desc + '\n' + langLine() }], { onStatus })
  return text.replace(/```(?:mermaid)?/g, '').trim()
}
export async function chatAboutMap(history, md, { onStatus } = {}) {
  const sys = `أنت مساعد داخل تطبيق خرائط ذهنية اسمه IBRA MIND. هذه الخريطة الحالية للمستخدم:\n${md.slice(0, 20000)}\nجاوب باختصار ووضوح.`
  return chat([{ role: 'system', content: sys }, ...history], { onStatus })
}

// ---------- استخراج النص من الملفات ----------
export async function extractText(file) {
  const name = file.name.toLowerCase()
  const { b64ToBytes, b64ToText } = await import('../core/platform.js')
  if (/\.(txt|md|csv|srt|vtt|json|html?)$/.test(name)) {
    let t = b64ToText(file.base64)
    if (/\.(srt|vtt)$/.test(name)) t = t.replace(/^\d+\s*$/gm, '').replace(/[\d:.,]+ --> [\d:.,]+.*$/gm, '').replace(/WEBVTT.*$/m, '')
    if (/\.html?$/.test(name)) t = htmlToText(t)
    return t
  }
  if (name.endsWith('.docx')) {
    const mammoth = (await import('mammoth/mammoth.browser.js')).default
    const r = await mammoth.extractRawText({ arrayBuffer: b64ToBytes(file.base64).buffer })
    return r.value
  }
  if (name.endsWith('.pdf')) {
    const pdfjs = await import('pdfjs-dist')
    const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
    pdfjs.GlobalWorkerOptions.workerSrc = worker
    const pdf = await pdfjs.getDocument({ data: b64ToBytes(file.base64) }).promise
    let out = ''
    for (let i = 1; i <= Math.min(pdf.numPages, 120); i++) {
      const page = await pdf.getPage(i)
      const c = await page.getTextContent()
      out += c.items.map(it => it.str).join(' ') + '\n'
    }
    return out
  }
  throw new Error('صيغة غير مدعومة: ' + file.name)
}
export function htmlToText(html) {
  const d = new DOMParser().parseFromString(html, 'text/html')
  d.querySelectorAll('script,style,noscript,nav,footer,header,svg').forEach(e => e.remove())
  return (d.body?.innerText || d.body?.textContent || '').replace(/\n{3,}/g, '\n\n').trim()
}
export async function fetchWebText(url) {
  if (!/^https?:\/\//.test(url)) url = 'https://' + url
  const r = await platform.request({ url, timeout: 30000 })
  if (!r.ok) throw new Error('ما كدرت أفتح الموقع (' + r.status + ')')
  return htmlToText(r.text).slice(0, 60000)
}
