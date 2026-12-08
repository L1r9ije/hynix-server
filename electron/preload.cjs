const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("hynixWindow", {
  close: () => ipcRenderer.invoke("window:close"),
  minimize: () => ipcRenderer.invoke("window:minimize")
});

contextBridge.exposeInMainWorld("hynixApi", {
  // Auth
  register: (username, password) => ipcRenderer.invoke("auth:register", { username, password }),
  login: (username, password) => ipcRenderer.invoke("auth:login", { username, password }),
  logout: () => ipcRenderer.invoke("auth:logout"),
  checkAuth: () => ipcRenderer.invoke("auth:check"),
  activateKey: (key) => ipcRenderer.invoke("auth:activate-key", { key }),

  // Settings
  getSettings: () => ipcRenderer.invoke("settings:get"),
  saveSettings: (s) => ipcRenderer.invoke("settings:save", s),
  pickFolder: () => ipcRenderer.invoke("dialog:pick-folder"),
  openDevTools: () => ipcRenderer.invoke("window:open-devtools"),

  // Versions & client
  getVersions: () => ipcRenderer.invoke("versions:get"),
  adminRequest: (payload) => ipcRenderer.invoke("admin:request", payload),
  getModCatalog: () => ipcRenderer.invoke("catalog:mods"),
  getInstalledMods: (versionId) => ipcRenderer.invoke("mods:installed", versionId),
  installMod: (slug, versionId) => ipcRenderer.invoke("mods:install", { slug, versionId }),
  removeMod: (slug, versionId) => ipcRenderer.invoke("mods:remove", { slug, versionId }),
  repairClient: (version) => ipcRenderer.invoke("client:repair", version),
  checkLauncherUpdate: () => ipcRenderer.invoke("launcher:check-update"),
  statsOnline: () => ipcRenderer.invoke("stats:online"),
  installLauncherUpdate: (update) => ipcRenderer.invoke("launcher:install-update", update),
  onModInstallProgress: (cb) => {
    const handler = (_e, payload) => cb(payload);
    ipcRenderer.on("mods:install-progress", handler);
    return () => ipcRenderer.removeListener("mods:install-progress", handler);
  },
  isClientInstalled: (v) => ipcRenderer.invoke("client:is-installed", v),
  installClient: (v) => ipcRenderer.invoke("client:install", v),
  launchClient: (v) => ipcRenderer.invoke("client:launch", v),
  onInstallProgress: (cb) => {
    const handler = (_e, payload) => cb(payload);
    ipcRenderer.on("client:install-progress", handler);
    return () => ipcRenderer.removeListener("client:install-progress", handler);
  }
});
