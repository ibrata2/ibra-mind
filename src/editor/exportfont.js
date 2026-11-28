// تضمين خط Cairo داخل الصور المصدّرة حتى ما تنقص حروف الكلمات العربية
import ar400 from '@fontsource/cairo/files/cairo-arabic-400-normal.woff2?url'
import ar700 from '@fontsource/cairo/files/cairo-arabic-700-normal.woff2?url'
import la400 from '@fontsource/cairo/files/cairo-latin-400-normal.woff2?url'
import la700 from '@fontsource/cairo/files/cairo-latin-700-normal.woff2?url'

let css = ''
let loading = null

async function toB64(url) {
  const buf = new Uint8Array(await (await fetch(url)).arrayBuffer())
  let s = ''
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000))
  return btoa(s)
}
export function preloadExportFont() {
  if (!loading) loading = (async () => {
    const faces = [[ar400, 400, 'U+0600-06FF, U+0750-077F, U+08A0-08FF, U+FB50-FDFF, U+FE70-FEFF, U+200C-200E'], [ar700, 700, 'U+0600-06FF, U+0750-077F, U+08A0-08FF, U+FB50-FDFF, U+FE70-FEFF, U+200C-200E'], [la400, 400, 'U+0000-00FF, U+2000-206F'], [la700, 700, 'U+0000-00FF, U+2000-206F']]
    const parts = await Promise.all(faces.map(async ([u, w, r]) => `@font-face{font-family:Cairo;font-style:normal;font-weight:${w};src:url(data:font/woff2;base64,${await toB64(u)}) format('woff2');unicode-range:${r};}`))
    css = parts.join('') + 'p{margin:0;padding:0;unicode-bidi:plaintext;}'
  })().catch(e => { console.warn('font embed', e); loading = null })
  return loading
}
export function injectFont(svg) {
  if (!css) return svg
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'style')
  s.textContent = css
  svg.node.insertBefore(s, svg.node.firstChild)
  return svg
}
