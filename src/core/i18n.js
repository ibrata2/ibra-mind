// اللغة: عربي (الافتراضي) أو English — تنختار أول تشغيل وتتغير من الإعدادات
import EN from './i18n-en.js'

const KEY = 'ibm:lang'
function read() { try { return localStorage.getItem(KEY) } catch { return null } }

export const LANG = read() === 'en' ? 'en' : 'ar'
export const isEn = LANG === 'en'
export const hasChosenLang = () => !!read()

export function _t(s) {
  if (!isEn) return s
  const v = EN[s]
  if (v == null) { if (import.meta.env?.DEV) console.warn('[i18n] missing:', s); return s }
  return v
}
// نص بلغتين مباشرة
export const L = (ar, en) => (isEn ? en : ar)

export function setLang(l) { try { localStorage.setItem(KEY, l) } catch {} }
export function applyDir() {
  document.documentElement.lang = isEn ? 'en' : 'ar'
  document.documentElement.dir = isEn ? 'ltr' : 'rtl'
}
