import { _t, isEn } from '../core/i18n.js'
// سمات الخرائط — تصميم IBRA الخاص (كلها مجانية)
const FONT = 'Cairo, Tahoma, "Segoe UI", Arial, sans-serif'

function make({ bg, line, rootFill, rootColor, rootBorder = 'transparent', secFill, secColor, secBorder, nodeColor, nodeFill = 'transparent', nodeBorder = 'transparent', lineStyle = 'curve', radius = 10, genColor, assoc, lineWidth = 2.5, nodeLineWidth }) {
  return {
    backgroundColor: bg,
    lineColor: line,
    lineWidth,
    lineStyle,
    rootLineKeepSameInCurve: true,
    lineRadius: 8,
    generalizationLineColor: genColor || line,
    generalizationLineWidth: 2,
    associativeLineColor: assoc || line,
    associativeLineWidth: 2,
    associativeLineTextColor: nodeColor,
    associativeLineTextFontFamily: FONT,
    associativeLineActiveColor: '#E60012',
    paddingX: 18,
    paddingY: 8,
    root: { shape: 'rectangle', fillColor: rootFill, color: rootColor, fontFamily: FONT, fontSize: 22, fontWeight: 'bold', borderColor: rootBorder, borderWidth: rootBorder === 'transparent' ? 0 : 2, borderRadius: radius + 4, textAlign: 'center' },
    second: { shape: 'rectangle', marginX: 90, marginY: 34, fillColor: secFill, color: secColor, fontFamily: FONT, fontSize: 16, fontWeight: 'bold', borderColor: secBorder, borderWidth: secBorder === 'transparent' ? 0 : 1.5, borderRadius: radius, textAlign: 'center', lineWidth: nodeLineWidth || lineWidth },
    node: { shape: 'rectangle', paddingX: nodeBorder === 'transparent' && nodeFill === 'transparent' ? 6 : 14, marginX: 60, marginY: 12, fillColor: nodeFill, color: nodeColor, fontFamily: FONT, fontSize: 14, fontWeight: 'normal', borderColor: nodeBorder, borderWidth: nodeBorder === 'transparent' ? 0 : 1, borderRadius: radius - 2, textAlign: isEn ? 'left' : 'right', lineWidth: 1.6 },
    generalization: { shape: 'rectangle', marginX: 60, marginY: 40, fillColor: secFill, color: secColor, fontFamily: FONT, fontSize: 14, fontWeight: 'bold', borderColor: genColor || line, borderWidth: 1, borderRadius: radius, textAlign: 'center' }
  }
}

export const THEMES = [
  { id: 'ibra-red', name: _t('IBRA أحمر'), preview: ['#ffffff', '#E60012', '#1a1a1a'], config: make({ bg: '#fbfbfc', line: '#E60012', rootFill: '#E60012', rootColor: '#fff', secFill: '#fff', secColor: '#1a1a1a', secBorder: '#E60012', nodeColor: '#222' }) },
  { id: 'ibra-dark', name: _t('IBRA داكن'), preview: ['#121214', '#E60012', '#f5f5f5'], config: make({ bg: '#121214', line: '#ff2a3a', rootFill: '#E60012', rootColor: '#fff', secFill: '#1e1e22', secColor: '#f5f5f5', secBorder: '#ff2a3a', nodeColor: '#e6e6e6' }) },
  { id: 'glass', name: _t('زجاجي'), preview: ['#e9eef7', '#6b7cff', '#ffffff'], config: make({ bg: '#eef1f8', line: '#8a96ff', rootFill: '#5b6cff', rootColor: '#fff', secFill: 'rgba(255,255,255,0.85)', secColor: '#2a2f45', secBorder: 'rgba(91,108,255,0.45)', nodeColor: '#2a2f45', nodeFill: 'rgba(255,255,255,0.6)', nodeBorder: 'rgba(91,108,255,0.25)' }) },
  { id: 'gold', name: _t('أسود وذهبي'), preview: ['#0d0d0d', '#c9a84c', '#f3e6bd'], config: make({ bg: '#0d0d0d', line: '#c9a84c', rootFill: '#c9a84c', rootColor: '#0d0d0d', secFill: '#17140c', secColor: '#f3e6bd', secBorder: '#c9a84c', nodeColor: '#eadcb2' }) },
  { id: 'ocean', name: _t('محيط'), preview: ['#f2f8fb', '#0e7490', '#0f2a35'], config: make({ bg: '#f2f8fb', line: '#0e7490', rootFill: '#0e7490', rootColor: '#fff', secFill: '#e0f2f7', secColor: '#0f2a35', secBorder: 'transparent', nodeColor: '#14323c' }) },
  { id: 'forest', name: _t('غابة'), preview: ['#f4f8f1', '#3f7d3a', '#1d2f1b'], config: make({ bg: '#f4f8f1', line: '#4f8f46', rootFill: '#2f6b2a', rootColor: '#fff', secFill: '#e4f0df', secColor: '#1d2f1b', secBorder: 'transparent', nodeColor: '#22351f' }) },
  { id: 'sunset', name: _t('غروب'), preview: ['#fff7f1', '#f97316', '#3b1d0b'], config: make({ bg: '#fff7f1', line: '#f97316', rootFill: '#ea580c', rootColor: '#fff', secFill: '#ffedd5', secColor: '#3b1d0b', secBorder: 'transparent', nodeColor: '#3b1d0b' }) },
  { id: 'purple', name: _t('بنفسجي'), preview: ['#f7f4ff', '#7c3aed', '#24124d'], config: make({ bg: '#f7f4ff', line: '#8b5cf6', rootFill: '#6d28d9', rootColor: '#fff', secFill: '#ede9fe', secColor: '#24124d', secBorder: 'transparent', nodeColor: '#2e1a5c' }) },
  { id: 'navy', name: _t('كحلي'), preview: ['#0b1220', '#38bdf8', '#e2e8f0'], config: make({ bg: '#0b1220', line: '#38bdf8', rootFill: '#0284c7', rootColor: '#fff', secFill: '#13203a', secColor: '#e2e8f0', secBorder: '#38bdf8', nodeColor: '#cbd5e1' }) },
  { id: 'paper', name: _t('ورقي'), preview: ['#f8f3e7', '#7a5c3a', '#2f2418'], config: make({ bg: '#f8f3e7', line: '#8a6a45', rootFill: '#f8f3e7', rootColor: '#2f2418', rootBorder: '#2f2418', secFill: '#fffaf0', secColor: '#2f2418', secBorder: '#8a6a45', nodeColor: '#2f2418', lineStyle: 'straight', radius: 4 }) },
  { id: 'mint', name: _t('نعناعي'), preview: ['#f0fbf8', '#10b981', '#063b2e'], config: make({ bg: '#f0fbf8', line: '#10b981', rootFill: '#059669', rootColor: '#fff', secFill: '#fff', secColor: '#063b2e', secBorder: '#10b981', nodeColor: '#073b2f', lineStyle: 'direct' }) },
  { id: 'mono', name: _t('بسيط'), preview: ['#ffffff', '#333333', '#111111'], config: make({ bg: '#ffffff', line: '#9aa0a6', rootFill: '#111111', rootColor: '#fff', secFill: '#f2f3f5', secColor: '#111', secBorder: 'transparent', nodeColor: '#222', lineWidth: 2, radius: 6 }) }
]
export const themeById = id => THEMES.find(t => t.id === id) || THEMES[0]

// ألوان الفروع الملوّنة (قوس قزح)
export const RAINBOW = ['#E60012', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899']

export const LAYOUTS = [
  { id: 'mindMap', name: _t('خريطة ذهنية'), icon: 'mindmap' },
  { id: 'logicalStructureLeft', name: _t('منطقي (يسار)'), icon: 'child' },
  { id: 'logicalStructure', name: _t('منطقي (يمين)'), icon: 'parent' },
  { id: 'organizationStructure', name: _t('هيكل تنظيمي'), icon: 'flow' },
  { id: 'catalogOrganization', name: _t('شجرة/فهرس'), icon: 'outline' },
  { id: 'timeline', name: _t('خط زمني'), icon: 'history' },
  { id: 'timeline2', name: _t('خط زمني 2'), icon: 'history' },
  { id: 'verticalTimeline', name: _t('خط زمني عمودي'), icon: 'list' },
  { id: 'fishbone', name: _t('هيكل السمكة'), icon: 'relation' },
  { id: 'rightFishbone', name: _t('هيكل السمكة (يمين)'), icon: 'relation' }
]

export const LINE_STYLES = [
  { id: 'curve', name: _t('منحني') },
  { id: 'straight', name: _t('مستقيم') },
  { id: 'direct', name: _t('مباشر') }
]
export const SHAPES = [
  { id: 'rectangle', name: _t('مستطيل') },
  { id: 'roundedRectangle', name: _t('مدوّر') },
  { id: 'ellipse', name: _t('بيضوي') },
  { id: 'circle', name: _t('دائرة') },
  { id: 'diamond', name: _t('معيّن') },
  { id: 'parallelogram', name: _t('متوازي') },
  { id: 'octagonalRectangle', name: _t('مثمّن') },
  { id: 'outerTriangularRectangle', name: _t('سهم خارجي') },
  { id: 'innerTriangularRectangle', name: _t('سهم داخلي') }
]
