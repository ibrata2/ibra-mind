// إعدادات التطبيق
import { platform } from './platform.js'
import { isEn } from './i18n.js'

const DEFAULTS = {
  appearance: 'system',          // light | dark | system
  defaultLayout: 'mindMap',
  defaultTheme: 'ibra-red',
  randomThemeOnNew: false,
  autosaveMs: 1200,
  versionEveryMin: 10,
  dblClickFreeNode: false,
  showMiniMap: false,
  rainbowLines: false,
  ai: {
    provider: 'free',             // free | gemini | openai | anthropic | openrouter | groq | custom
    keys: {},
    models: {},
    customUrl: '',
    outputLang: isEn ? 'English' : 'العربية'
  },
  homeView: 'grid'
}

let S = null
const subs = new Set()

export async function loadSettings() {
  const saved = (await platform.settings.get()) || {}
  S = { ...DEFAULTS, ...saved, ai: { ...DEFAULTS.ai, ...(saved.ai || {}), keys: { ...(saved.ai?.keys || {}) }, models: { ...(saved.ai?.models || {}) } } }
  applyAppearance()
  return S
}
export const settings = () => S
export async function setSettings(patch) {
  S = { ...S, ...patch }
  await platform.settings.set(S)
  applyAppearance()
  subs.forEach(f => f(S))
}
export const onSettings = f => (subs.add(f), () => subs.delete(f))

const mq = window.matchMedia('(prefers-color-scheme: dark)')
mq.addEventListener('change', () => applyAppearance())
export function isDark() {
  const a = S?.appearance || 'system'
  return a === 'dark' || (a === 'system' && mq.matches)
}
export function applyAppearance() {
  document.documentElement.dataset.theme = isDark() ? 'dark' : 'light'
}
