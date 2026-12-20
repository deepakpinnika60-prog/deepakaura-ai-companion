// What the AURA website may ask of the desktop app. Every request is checked again in main.cjs
// (sender origin, shapes, limits), so a page that is not AURA gets nothing from these calls.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("auraDesktop", {
  version: 11,
  platform: process.platform,
  sky: {
    info: () => ipcRenderer.invoke("sky:info"),
    setup: (o) => ipcRenderer.invoke("sky:setup", o),
    open: () => ipcRenderer.invoke("sky:open"),
    hide: () => ipcRenderer.send("sky:hide"),
    resize: (height) => ipcRenderer.send("sky:resize", height),
    ink: (state) => ipcRenderer.send("sky:ink", state),
    busy: (on) => ipcRenderer.send("sky:busy", on === true),
    acting: (ms) => ipcRenderer.send("sky:acting", ms),
    pairToken: () => ipcRenderer.invoke("sky:pair"),
    control: () => ipcRenderer.invoke("sky:control"),
    act: (action) => ipcRenderer.invoke("sky:act", action),
    // Shows the app's own approval card for one exact action; only a click on that card approves it.
    review: (action) => ipcRenderer.invoke("sky:review", action),
    cancelReview: () => ipcRenderer.send("sky:review-cancel"),
    // The laptop's own record of what Sky Cloud did here.
    audit: () => ipcRenderer.invoke("sky:audit"),
    onEvent: (cb) => {
      const f = (_e, event) => cb(event);
      ipcRenderer.on("sky:event", f);
      return () => ipcRenderer.removeListener("sky:event", f);
    },
  },
});
