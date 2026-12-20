// The see-through layer's only link to the app: it receives ink and reports a few button presses.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("skyOverlay", {
  onInk: (cb) => { ipcRenderer.on("ink", (_e, state) => cb(state)); },
  // Where the real pointer is, 0-1 of the screen, while Sky Cloud is moving it.
  onCursor: (cb) => { ipcRenderer.on("cursor", (_e, p) => cb(p)); },
  hit: (on) => ipcRenderer.send("overlay:hit", on === true),
  removed: (id) => ipcRenderer.send("overlay:removed", String(id).slice(0, 24)),
  review: (ok) => ipcRenderer.send("overlay:review", ok === true),
  idle: () => ipcRenderer.send("overlay:idle"),
});
