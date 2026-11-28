const { contextBridge, ipcRenderer } = require('electron')

const call = (ch, ...a) => ipcRenderer.invoke(ch, ...a)

contextBridge.exposeInMainWorld('ibra', {
  isDesktop: true,
  lib: {
    meta: () => call('lib:meta'),
    saveMeta: m => call('lib:saveMeta', m),
    read: id => call('lib:read', id),
    write: (id, doc) => call('lib:write', id, doc),
    remove: id => call('lib:remove', id),
    openFolder: () => call('lib:openFolder')
  },
  versions: {
    list: id => call('ver:list', id),
    save: (id, v) => call('ver:save', id, v),
    read: (id, f) => call('ver:read', id, f),
    remove: (id, f) => call('ver:remove', id, f)
  },
  settings: { get: () => call('settings:get'), set: s => call('settings:set', s) },
  file: {
    save: o => call('file:save', o),
    open: o => call('file:open', o),
    readPath: p => call('file:readPath', p),
    pending: () => call('file:pending'),
    showInFolder: p => call('file:showInFolder', p)
  },
  net: { request: o => call('net:request', o) },
  app: {
    info: () => call('app:info'),
    openExternal: u => call('app:openExternal', u),
    fullscreen: on => call('app:fullscreen', on),
    setTitle: t => call('app:setTitle', t)
  },
  on: (ch, fn) => {
    const ok = ['open-external-file', 'fullscreen']
    if (ok.includes(ch)) ipcRenderer.on(ch, (_e, ...a) => fn(...a))
  }
})
