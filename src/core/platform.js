import { _t } from './i18n.js'
// طبقة المنصة: سطح المكتب (Electron) أو المتصفح (للتجربة)
const D = window.ibra

const LS = {
  get(k, f) { try { const v = localStorage.getItem('ibm:' + k); return v == null ? f : JSON.parse(v) } catch { return f } },
  set(k, v) { try { localStorage.setItem('ibm:' + k, JSON.stringify(v)) } catch (e) { console.warn(e) } },
  del(k) { try { localStorage.removeItem('ibm:' + k) } catch {} }
}

export const isDesktop = !!(D && D.isDesktop)

export function b64ToBytes(b64) {
  const bin = atob(b64); const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}
export function bytesToB64(bytes) {
  let s = ''; const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk))
  return btoa(s)
}
export function b64ToText(b64) { return new TextDecoder().decode(b64ToBytes(b64)) }

export const platform = {
  lib: isDesktop ? D.lib : {
    meta: async () => LS.get('meta', { docs: {}, folders: [] }),
    saveMeta: async m => LS.set('meta', m),
    read: async id => LS.get('doc:' + id, null),
    write: async (id, doc) => LS.set('doc:' + id, doc),
    remove: async id => { LS.del('doc:' + id); LS.del('ver:' + id) },
    openFolder: async () => alert(_t('مجلد المكتبة متاح بنسخة سطح المكتب'))
  },
  versions: isDesktop ? D.versions : {
    list: async id => (LS.get('ver:' + id, [])).map(v => ({ file: String(v.time), name: v.name, time: v.time, manual: v.manual })).reverse(),
    save: async (id, v) => { const l = LS.get('ver:' + id, []); l.push(v); LS.set('ver:' + id, l.slice(-25)) },
    read: async (id, f) => LS.get('ver:' + id, []).find(v => String(v.time) === String(f)) || null,
    remove: async (id, f) => LS.set('ver:' + id, LS.get('ver:' + id, []).filter(v => String(v.time) !== String(f)))
  },
  settings: isDesktop ? D.settings : { get: async () => LS.get('settings', {}), set: async s => LS.set('settings', s) },

  async saveFile(name, data, { encoding = 'text', filters = [] } = {}) {
    if (isDesktop) return D.file.save({ name, data, encoding, filters })
    const blob = encoding === 'base64' ? new Blob([b64ToBytes(data)]) : new Blob([data], { type: 'text/plain;charset=utf-8' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    return name
  },
  async openFile({ accept = '', filters = [], multi = false } = {}) {
    if (isDesktop) return D.file.open({ filters, multi })
    return new Promise(res => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = accept; inp.multiple = multi
      inp.onchange = async () => {
        if (!inp.files.length) return res(null)
        res(await Promise.all([...inp.files].map(async f => ({ name: f.name, size: f.size, base64: bytesToB64(new Uint8Array(await f.arrayBuffer())) }))))
      }
      inp.click()
    })
  },
  readPath: p => isDesktop ? D.file.readPath(p) : null,
  pendingFile: () => isDesktop ? D.file.pending() : null,

  async request({ url, method = 'GET', headers = {}, body, timeout }) {
    if (isDesktop) return D.net.request({ url, method, headers, body, timeout })
    try {
      const r = await fetch(url, { method, headers, body })
      return { ok: r.ok, status: r.status, text: await r.text() }
    } catch (e) { return { ok: false, status: 0, text: String(e.message || e) } }
  },
  async info() { return isDesktop ? D.app.info() : { version: '1.0.0', library: _t('المتصفح'), platform: 'web' } },
  openExternal(url) { if (isDesktop) D.app.openExternal(url); else window.open(url, '_blank', 'noopener') },
  async fullscreen(on) {
    if (isDesktop) return D.app.fullscreen(on)
    if (on === false || (on == null && document.fullscreenElement)) { if (document.fullscreenElement) await document.exitFullscreen(); return false }
    await document.documentElement.requestFullscreen(); return true
  },
  setTitle(t) { if (isDesktop) D.app.setTitle(t); document.title = t ? t + ' — IBRA MIND' : 'IBRA MIND' },
  openLibraryFolder() { return platform.lib.openFolder() },
  on(ch, fn) { if (isDesktop) D.on(ch, fn) }
}
