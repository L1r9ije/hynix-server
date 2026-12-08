"use strict";

const { app, BrowserWindow, dialog, ipcMain, shell } = require("electron");
const { createWriteStream, createReadStream }  = require("node:fs");
const { promises: fs }                         = require("node:fs");
const { request: httpRequest }                 = require("node:http");
const { request: httpsRequest }                = require("node:https");
const { createHash, randomUUID, randomBytes, scryptSync, timingSafeEqual } = require("node:crypto");
const { networkInterfaces, totalmem }        = require("node:os");
const { dirname, join, basename, delimiter, relative, sep } = require("node:path");
const { pathToFileURL }                         = require("node:url");
const { spawn }                                = require("node:child_process");

// ── Config ────────────────────────────────────────────────────────────────────

const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) app.quit();
else app.on("second-instance", () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
});

const TG_TOKEN = process.env.HYNIX_TELEGRAM_BOT_TOKEN || process.env.BOT_TOKEN;
const TG_CHAT  = process.env.HYNIX_TELEGRAM_CHAT_ID || process.env.ADMIN_CHAT_ID;

const MOJANG_VERSIONS_URL = "https://launchermeta.mojang.com/mc/game/version_manifest_v2.json";
const FABRIC_META_URL     = "https://meta.fabricmc.net/v2";
const JAVA21_URL_WIN64    = "https://api.adoptium.net/v3/binary/latest/21/ga/windows/x64/jre/hotspot/normal/eclipse?project=jdk";
const JAVA17_URL_WIN64    = "https://api.adoptium.net/v3/binary/latest/17/ga/windows/x64/jre/hotspot/normal/eclipse?project=jdk";
const MODRINTH_API_URL = "https://api.modrinth.com/v2";
let telegramConfigWarningShown = false;
const REVOKED_KEY_HASHES = new Set([
  "45a365be24f9e4cd1ddd3d86fbd85fb7e1b60cb86db71a8d67d774fb282a49f2",
  "dae7e3feea9f77a51f10b29691b48e9c8283ab9a99551f1fa76f1443ca5f5fe8",
]);
const ADMIN_USERNAMES = new Set(["l1r9ije"]);

const settingsDefaults = {
  ramGb: 6,
  gamePath: "C:\\HynixLoader",
  themeId: "sky",
  closeAfterLaunch: false,
  nick: "Player",
  apiBaseUrl: "",
  adminToken: "",
};

function getSettingsPath() {
  return join(app.getPath("userData"), "hynix-settings.json");
}
function getAuthPath() {
  return join(app.getPath("userData"), "hynix-auth.json");
}
function getDbPath() {
  return join(app.getPath("userData"), "hynix-keys.json");
}
function getUsersPath() {
  return join(app.getPath("userData"), "hynix-users.json");
}

// ── Window ────────────────────────────────────────────────────────────────────

let mainWindow = null;
let installInProgress = false;

function createWindow() {
  const isDev = !app.isPackaged && process.argv.includes("--dev");
  const rendererPath = join(__dirname, "../dist/index.html");
  const devUrl = "http://localhost:5173";
  const allowedFileUrl = pathToFileURL(rendererPath).toString();

  mainWindow = new BrowserWindow({
    width: 1060, height: 640, minWidth: 980, minHeight: 620,
    resizable: false, maximizable: false, fullscreenable: false,
    frame: false, transparent: true, backgroundColor: "#00000000",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      devTools: isDev,
      preload: join(__dirname, "preload.cjs")
    }
  });

  const isAllowedNavigation = (rawUrl) => {
    try {
      const candidate = new URL(rawUrl);
      if (isDev) return candidate.origin === new URL(devUrl).origin;
      return candidate.protocol === "file:" && candidate.href === allowedFileUrl;
    } catch {
      return false;
    }
  };

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!isAllowedNavigation(url)) event.preventDefault();
  });
  mainWindow.webContents.on("will-redirect", (event, url) => {
    if (!isAllowedNavigation(url)) event.preventDefault();
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const target = new URL(url);
      const allowedExternalHosts = ["funpay.com", "modrinth.com", "t.me"];
      const isAllowedHost = allowedExternalHosts.some((host) =>
        target.hostname === host || target.hostname.endsWith(`.${host}`)
      );
      if (target.protocol === "https:" && isAllowedHost) {
        shell.openExternal(target.toString()).catch((error) => console.warn("[WINDOW] External link failed:", error.message));
      }
    } catch {}
    return { action: "deny" };
  });

  if (isDev) mainWindow.loadURL(devUrl);
  else mainWindow.loadFile(rendererPath);
}

function isTrustedRenderer(event) {
  return Boolean(
    mainWindow &&
    !mainWindow.isDestroyed() &&
    event?.sender === mainWindow.webContents &&
    event?.senderFrame === mainWindow.webContents.mainFrame
  );
}

async function readUpdates() {
  for (const candidate of [join(__dirname, "..", "updates.json"), join(process.resourcesPath, "updates.json")]) {
    try {
      return JSON.parse(await fs.readFile(candidate, "utf-8"));
    } catch {}
  }
  return { versions: [] };
}

// ── Hynix control API ──────────────────────────────────────────────────────────

async function getApiBaseUrl() {
  const settings = await loadSettings();
  let configured = settings.apiBaseUrl || process.env.HYNIX_API_BASE_URL || "";
  if (!configured) {
    for (const candidate of [join(__dirname, "..", "server-config.json"), join(process.resourcesPath || "", "server-config.json")]) {
      try {
        const config = JSON.parse(await fs.readFile(candidate, "utf-8"));
        if (typeof config.apiBaseUrl === "string" && config.apiBaseUrl.trim()) {
          configured = config.apiBaseUrl.trim();
          break;
        }
      } catch {}
    }
  }
  if (!configured) return "";
  const parsed = new URL(configured);
  const isLocalHttp = parsed.protocol === "http:" && ["localhost", "127.0.0.1"].includes(parsed.hostname);
  if (parsed.protocol !== "https:" && !isLocalHttp) throw new Error("API URL должен использовать HTTPS (HTTP разрешён только для localhost).");
  return parsed.toString().replace(/\/$/, "");
}

async function apiFetch(path, { method = "GET", token = "", body, timeoutMs = 45000 } = {}) {
  const base = await getApiBaseUrl();
  if (!base) throw new Error("Не настроен адрес Hynix API. Укажи его в настройках лаунчера.");
  const url = new URL(path, `${base}/`);
  if (url.origin !== new URL(base).origin || !url.pathname.startsWith("/api/")) throw new Error("Недопустимый адрес API.");
  const headers = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  // Render free усыпляет сервис: первый запрос после паузы может ждать старт контейнера.
  // Поэтому GET повторяется один раз при сетевом сбое или таймауте, а POST — нет (чтобы не дублировать операции).
  const attempts = method === "GET" ? 2 : 1;
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const apiError = new Error(data.error || `Hynix API: HTTP ${response.status}`);
        apiError.noRetry = true;
        throw apiError;
      }
      return data;
    } catch (error) {
      if (error?.noRetry) throw error;
      lastError = error;
    } finally {
      clearTimeout(timeout);
    }
    if (attempt + 1 < attempts) await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  throw lastError;
}

async function readBundledMods() {
  for (const candidate of [join(__dirname, "..", "catalog", "mods.json"), join(process.resourcesPath || "", "catalog", "mods.json")]) {
    try {
      const parsed = JSON.parse(await fs.readFile(candidate, "utf-8"));
      if (Array.isArray(parsed)) return parsed;
    } catch {}
  }
  return [];
}

async function checkLauncherUpdate() {
  if (process.platform !== "win32") return { available: false, reason: "Автообновление сейчас настроено только для Windows x64." };
  const current = app.getVersion();
  if (!await getApiBaseUrl()) return { available: false, current, reason: "Hynix API не настроен." };
  const query = new URLSearchParams({ platform: "win32", arch: process.arch === "ia32" ? "ia32" : "x64", current });
  const result = await apiFetch(`/api/updates/latest?${query.toString()}`);
  if (!result.available) return { available: false, current };
  if (!/^\d+\.\d+\.\d+$/.test(String(result.version || "")) ||
      !/^https:\/\//i.test(String(result.downloadUrl || "")) ||
      !/^[a-f0-9]{64}$/i.test(String(result.sha256 || ""))) {
    throw new Error("Сервер прислал некорректные данные обновления.");
  }
  return { ...result, current, manualOnly: Boolean(process.env.PORTABLE_EXECUTABLE_FILE) };
}

async function fileSha256(filePath) {
  const hash = createHash("sha256");
  await new Promise((resolve, reject) => {
    const input = createReadStream(filePath);
    input.on("data", (chunk) => hash.update(chunk));
    input.once("error", reject);
    input.once("end", resolve);
  });
  return hash.digest("hex");
}

async function installLauncherUpdate(update) {
  if (!app.isPackaged) throw new Error("Обновление можно установить только в собранной версии лаунчера.");
  if (process.platform !== "win32") throw new Error("Автоустановка обновлений поддерживается только в Windows x64.");
  if (!update || !/^\d+\.\d+\.\d+$/.test(String(update.version || "")) ||
      !/^https:\/\//i.test(String(update.downloadUrl || "")) ||
      !/^[a-f0-9]{64}$/i.test(String(update.sha256 || ""))) {
    throw new Error("Некорректные данные обновления.");
  }
  if (process.env.PORTABLE_EXECUTABLE_FILE) {
    await shell.openExternal(update.downloadUrl);
    return { ok: true, manual: true, message: "Для portable-сборки открыл страницу загрузки. Установи новую версию вручную." };
  }
  const installerPath = join(app.getPath("temp"), `HynixLoader-${update.version}-setup.exe`);
  await fs.rm(installerPath, { force: true }).catch(() => {});
  await downloadFile(update.downloadUrl, installerPath, null);
  const digest = await fileSha256(installerPath);
  if (digest.toLowerCase() !== update.sha256.toLowerCase()) {
    await fs.rm(installerPath, { force: true }).catch(() => {});
    throw new Error("SHA-256 установщика не совпадает. Обновление отменено.");
  }
  await new Promise((resolve, reject) => {
    const child = spawn(installerPath, ["/S"], { detached: true, stdio: "ignore", windowsHide: true });
    child.once("error", reject);
    child.once("spawn", () => { child.unref(); resolve(); });
  });
  setTimeout(() => app.quit(), 500);
  return { ok: true, message: "Установщик обновления запущен." };
}


async function readGameVersions() {
  if (await getApiBaseUrl()) {
    try {
      const remote = await apiFetch("/api/catalog/versions");
      if (Array.isArray(remote.versions)) return { versions: remote.versions };
    } catch (error) {
      console.warn(`[VERSIONS] Remote catalog unavailable; using local updates.json: ${error.message}`);
    }
  }
  const local = await readUpdates();
  const usable = (local.versions || []).filter((item) =>
    item && item.status !== "offline" && typeof item.modUrl === "string" &&
    item.modUrl.startsWith("https://") && !item.modUrl.includes("YOUR_MOD_URL_HERE")
  );
  return { ...local, versions: usable };
}

// ── Settings ──────────────────────────────────────────────────────────────────

async function loadSettings() {
  let loaded = {};
  try { loaded = JSON.parse(await fs.readFile(getSettingsPath(), "utf-8")); } catch {}
  if (loaded.gamePath === "C:\\Documents\\Hynix" || loaded.gamePath === "C:\\Documents\\Hynix\\") {
    loaded.gamePath = "C:\\HynixLoader";
  }
  if (!loaded.apiBaseUrl) {
    for (const candidate of [join(__dirname, "..", "server-config.json"), join(process.resourcesPath || "", "server-config.json")]) {
      try {
        const config = JSON.parse(await fs.readFile(candidate, "utf-8"));
        if (typeof config.apiBaseUrl === "string" && config.apiBaseUrl.trim()) { loaded.apiBaseUrl = config.apiBaseUrl.trim(); break; }
      } catch {}
    }
  }
  return { ...settingsDefaults, ...loaded };
}

async function saveSettings(next) {
  const current = await loadSettings();
  const input = next && typeof next === "object" && !Array.isArray(next) ? next : {};
  const requestedRam = Number(input.ramGb);
  const merged = {
    ...settingsDefaults,
    ...current,
    ramGb: Number.isFinite(requestedRam)
      ? Math.min(32, Math.max(2, Math.round(requestedRam)))
      : current.ramGb,
    gamePath: typeof input.gamePath === "string" && input.gamePath.trim()
      ? input.gamePath.trim()
      : current.gamePath,
    themeId: typeof input.themeId === "string" ? input.themeId : current.themeId,
    closeAfterLaunch: typeof input.closeAfterLaunch === "boolean"
      ? input.closeAfterLaunch
      : current.closeAfterLaunch,
    nick: typeof input.nick === "string" ? input.nick.slice(0, 32) : current.nick,
    apiBaseUrl: typeof input.apiBaseUrl === "string" ? input.apiBaseUrl.trim().replace(/\/$/, "").slice(0, 300) : current.apiBaseUrl,
    adminToken: typeof input.adminToken === "string" ? input.adminToken.trim().slice(0, 256) : current.adminToken,
  };
  await fs.mkdir(dirname(getSettingsPath()), { recursive: true });
  await fs.writeFile(getSettingsPath(), JSON.stringify(merged, null, 2), "utf-8");
  return merged;
}

// ── HWID ──────────────────────────────────────────────────────────────────────

function fabricGameDir(gameDir, version) {
  const safeId = String(version?.id || version?.mcVersion || "client").replace(/[^a-zA-Z0-9._-]/g, "_");
  return join(gameDir, "versions", "client", "game", safeId);
}

function getHWID() {
  const macs = [];
  for (const ifaces of Object.values(networkInterfaces()))
    for (const iface of ifaces)
      if (!iface.internal && iface.mac && iface.mac !== "00:00:00:00:00:00") macs.push(iface.mac);
  return createHash("md5").update(macs.sort().join("|") + "|" + process.platform).digest("hex");
}

// ── Key database ──────────────────────────────────────────────────────────────

async function loadDb() {
  try { return JSON.parse(await fs.readFile(getDbPath(), "utf-8")); } catch { return { keys: [] }; }
}
async function saveDb(db) {
  await fs.mkdir(dirname(getDbPath()), { recursive: true });
  await fs.writeFile(getDbPath(), JSON.stringify(db, null, 2), "utf-8");
}
function isAdminUser(user) {
  if (!user) return false;
  // Админ — только по нику. id===1 опасно: на чистой установке первый же аккаунт получал админку.
  return ADMIN_USERNAMES.has(String(user.username || "").trim().toLowerCase());
}

function sanitizeUser(user) {
  if (!user) return null;
  const { password, ...safe } = user;
  return { ...safe, isAdmin: isAdminUser(user) };
}

function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

function verifyPassword(password, storedHash) {
  if (typeof storedHash !== "string") return { ok: false, needsUpgrade: false };

  try {
    if (storedHash.startsWith("scrypt$")) {
      const [, saltHex, hashHex] = storedHash.split("$");
      const salt = Buffer.from(saltHex || "", "hex");
      const expected = Buffer.from(hashHex || "", "hex");
      if (salt.length !== 16 || expected.length !== 64) {
        return { ok: false, needsUpgrade: false };
      }
      const actual = scryptSync(password, salt, expected.length);
      return { ok: timingSafeEqual(actual, expected), needsUpgrade: false };
    }

    // Existing accounts used plain SHA-256. Verify once, then upgrade on login.
    const expected = Buffer.from(storedHash, "hex");
    const actual = createHash("sha256").update(password).digest();
    const ok = expected.length === actual.length && timingSafeEqual(actual, expected);
    return { ok, needsUpgrade: ok };
  } catch {
    return { ok: false, needsUpgrade: false };
  }
}

// ── User database ──────────────────────────────────────────────────────────────

async function loadUsers() {
  try { return JSON.parse(await fs.readFile(getUsersPath(), "utf-8")); } catch { return { users: [], nextId: 1 }; }
}
async function saveUsers(usersDb) {
  await fs.mkdir(dirname(getUsersPath()), { recursive: true });
  await fs.writeFile(getUsersPath(), JSON.stringify(usersDb, null, 2), "utf-8");
}
async function revokeEmbeddedTestKeys() {
  const db = await loadDb();
  const keys = Array.isArray(db.keys) ? db.keys : [];
  const revokedKeys = new Set(
    keys
      .filter((entry) => typeof entry.key === "string" && REVOKED_KEY_HASHES.has(createHash("sha256").update(entry.key).digest("hex")))
      .map((entry) => entry.key)
  );
  if (!revokedKeys.size) return;

  db.keys = keys.filter((entry) => !revokedKeys.has(entry.key));
  await saveDb(db);

  const usersDb = await loadUsers();
  if (!Array.isArray(usersDb.users)) return;
  let changed = false;
  for (const user of usersDb.users) {
    if (!revokedKeys.has(user.keyId)) continue;
    user.keyId = null;
    user.plan = "free";
    user.expiresAt = null;
    changed = true;
  }
  if (changed) await saveUsers(usersDb);
}
async function registerUser(username, password, hwid) {
  if (typeof username !== "string" || typeof password !== "string") {
    return { ok: false, reason: "Укажи имя пользователя и пароль" };
  }
  username = username.trim();
  if (username.length < 3 || username.length > 24) {
    return { ok: false, reason: "Имя пользователя должно содержать от 3 до 24 символов" };
  }
  if (password.length < 6 || password.length > 128) {
    return { ok: false, reason: "Пароль должен содержать от 6 до 128 символов" };
  }

  const usersDb = await loadUsers();
  if (!Array.isArray(usersDb.users)) usersDb.users = [];
  
  if (usersDb.users.find((u) => u.username === username)) {
    return { ok: false, reason: "Имя пользователя уже занято" };
  }
  
  const hwidOwner = usersDb.users.find((u) => u.hwid === hwid);
  if (hwidOwner && !isAdminUser(hwidOwner)) {
    return { ok: false, reason: "На этом устройстве уже есть аккаунт" };
  }
  if (usersDb.users.length >= 100) {
    return { ok: false, reason: "Достигнут лимит аккаунтов (100)" };
  }
  
  const maxExistingId = usersDb.users.reduce((max, user) => Math.max(max, Number(user.id) || 0), 0);
  const userId = Number.isInteger(usersDb.nextId) && usersDb.nextId > maxExistingId
    ? usersDb.nextId
    : maxExistingId + 1;
  const newUser = {
    id: userId,
    username,
    password: hashPassword(password),
    hwid,
    createdAt: new Date().toISOString(),
    keyId: null,
    plan: "free",
    expiresAt: null
  };
  
  usersDb.users.push(newUser);
  usersDb.nextId = userId + 1;
  await saveUsers(usersDb);
  
  await sendTelegram(`👤 <b>Новый пользователь!</b>\n🆔 ID: ${userId}\n👤 ${escapeTelegramHtml(username)}\n💻 <code>${hwid.slice(0,12)}...</code>\n⏰ ${new Date().toLocaleString("ru-RU")}`);
  
  return { ok: true, userId: userId, user: sanitizeUser(newUser) };
}
async function loginUser(username, password, hwid) {
  if (typeof username !== "string" || typeof password !== "string" || !password.length || password.length > 128) {
    return { ok: false, reason: "Укажи корректные имя пользователя и пароль" };
  }
  const usersDb = await loadUsers();
  const users = Array.isArray(usersDb.users) ? usersDb.users : [];
  const user = users.find((u) => u.username === username.trim());
  
  if (!user) {
    return { ok: false, reason: "Пользователь не найден" };
  }
  
  const verification = verifyPassword(password, user.password);
  if (!verification.ok) {
    return { ok: false, reason: "Неверный пароль" };
  }
  if (verification.needsUpgrade) {
    user.password = hashPassword(password);
    await saveUsers(usersDb);
  }
  
  // Если HWID пустой - привязываем новый
  if (!user.hwid || user.hwid === "") {
    user.hwid = hwid;
    await saveUsers(usersDb);
  } else if (user.hwid !== hwid) {
    return { ok: false, reason: "Аккаунт привязан к другому устройству" };
  }
  
  return { ok: true, userId: user.id, user: sanitizeUser(user) };
}
async function redeemServerKey(user, key) {
  if (!await getApiBaseUrl()) return null;
  try {
    return await apiFetch("/api/keys/redeem", {
      method: "POST",
      body: { key, hwid: user.hwid, username: user.username },
    });
  } catch (error) {
    return { ok: false, reason: error.message };
  }
}

async function getUserById(userId) {
  const usersDb = await loadUsers();
  return usersDb.users.find((u) => u.id === userId) || null;
}
async function linkKeyToUser(userId, key) {
  if (typeof key !== "string" || !key.trim()) return { ok: false, reason: "Введи лицензионный ключ" };
  const usersDb = await loadUsers();
  const user = (Array.isArray(usersDb.users) ? usersDb.users : []).find((u) => u.id === userId);
  if (!user) return { ok: false, reason: "Пользователь не найден" };
  
  const db = await loadDb();
  const keyEntry = (Array.isArray(db.keys) ? db.keys : []).find((k) => k.key === key.trim());
  if (!keyEntry) {
    const remote = await redeemServerKey(user, key.trim());
    if (remote?.ok) {
      user.keyId = key.trim();
      user.plan = remote.plan || "premium";
      user.expiresAt = remote.expiresAt || null;
      await saveUsers(usersDb);
      await sendTelegram(`🔑 <b>Ключ активирован (сервер)!</b>\n🆔 ID: ${userId}\n👤 ${escapeTelegramHtml(user.username)}\n📦 ${user.plan}\n⏰ ${new Date().toLocaleString("ru-RU")}`);
      return { ok: true, user: sanitizeUser(user) };
    }
    return { ok: false, reason: remote?.reason || "Ключ не найден" };
  }
  const alreadyOwnedByUser = user.keyId === key.trim();
  if (keyEntry.status === "banned" || keyEntry.status === "revoked") return { ok: false, reason: "Ключ заблокирован" };
  if (!alreadyOwnedByUser && keyEntry.status !== "available") return { ok: false, reason: "Ключ уже использован или недоступен" };
  if (!["premium", "beta"].includes(keyEntry.plan)) return { ok: false, reason: "У ключа указан неизвестный тариф" };
  if (keyEntry.hwid && keyEntry.hwid !== user.hwid) return { ok: false, reason: "Ключ привязан к другому устройству" };
  if (keyEntry.expiresAt) {
    const expiry = Date.parse(keyEntry.expiresAt);
    if (!Number.isFinite(expiry)) return { ok: false, reason: "У ключа некорректная дата окончания" };
    if (expiry <= Date.now()) return { ok: false, reason: "Срок действия истёк" };
  }
  const durationDays = Number(keyEntry.durationDays);
  if (!keyEntry.expiresAt && (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 3650)) {
    return { ok: false, reason: "У ключа некорректный срок действия" };
  }
  if (alreadyOwnedByUser && user.plan) {
    return { ok: true, user: sanitizeUser(user) };
  }

  keyEntry.hwid = user.hwid;
  keyEntry.status = "used";
  keyEntry.usedAt = new Date().toISOString();
  if (!keyEntry.expiresAt) {
    keyEntry.expiresAt = new Date(Date.now() + durationDays * 86_400_000).toISOString();
  }

  user.keyId = key.trim();
  user.plan = keyEntry.plan;
  user.expiresAt = keyEntry.expiresAt;

  await saveDb(db);
  await saveUsers(usersDb);

  await sendTelegram(`🔑 <b>Ключ активирован!</b>\n🆔 ID: ${userId}\n👤 ${escapeTelegramHtml(user.username)}\n📦 ${keyEntry.plan}\n⏰ ${new Date().toLocaleString("ru-RU")}`);

  return { ok: true, user: sanitizeUser(user) };
}

// ── Version access check ───────────────────────────────────────────────────────

function canAccessVersion(userPlan, versionRequiredPlan, expiresAt) {
  if (userPlan !== "free" && (!expiresAt || !Number.isFinite(Date.parse(expiresAt)) || Date.parse(expiresAt) <= Date.now())) {
    return false;
  }

  // Free users can only access free versions (1.16.5)
  if (userPlan === "free") {
    return versionRequiredPlan === "free";
  }
  // Premium users can access premium and free versions
  if (userPlan === "premium") {
    return versionRequiredPlan === "premium" || versionRequiredPlan === "free";
  }
  // Beta users can access all versions
  if (userPlan === "beta") {
    return true;
  }
  // Fallback
  return false;
}

// ── Auth ──────────────────────────────────────────────────────────────────────

async function loadAuth() {
  try { return JSON.parse(await fs.readFile(getAuthPath(), "utf-8")); } catch { return null; }
}
async function saveAuth(data) {
  await fs.mkdir(dirname(getAuthPath()), { recursive: true });
  await fs.writeFile(getAuthPath(), JSON.stringify(data, null, 2), "utf-8");
}
async function clearAuth() { await fs.rm(getAuthPath(), { force: true }).catch(() => {}); }

// ── Telegram ──────────────────────────────────────────────────────────────────

function escapeTelegramHtml(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function sendTelegram(text) {
  if (!TG_TOKEN || !TG_CHAT) {
    if (!telegramConfigWarningShown) {
      console.warn("[TELEGRAM] Notifications are disabled; set HYNIX_TELEGRAM_BOT_TOKEN and HYNIX_TELEGRAM_CHAT_ID.");
      telegramConfigWarningShown = true;
    }
    return Promise.resolve();
  }

  return new Promise((done) => {
    const body = JSON.stringify({ chat_id: TG_CHAT, text, parse_mode: "HTML" });
    const req = httpsRequest({ hostname: "api.telegram.org", path: `/bot${TG_TOKEN}/sendMessage`, method: "POST", headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) } }, (resp) => {
      resp.resume();
      if (resp.statusCode !== 200) {
        console.warn(`[TELEGRAM] Notification failed with HTTP ${resp.statusCode}.`);
      }
      done();
    });
    req.on("error", (error) => {
      console.warn(`[TELEGRAM] Notification failed: ${error.message}`);
      done();
    });
    req.setTimeout(8000, () => {
      req.destroy(new Error("Telegram request timed out"));
    });
    req.write(body); req.end();
  });
}

// ── Usage stats reporting ─────────────────────────────────────────────────────

let statsTimer = null;
let statsUser = null;
let lastReportedVersionId = "";

function stopStatsReporter() {
  if (statsTimer) clearInterval(statsTimer);
  statsTimer = null;
  statsUser = null;
}

async function reportStatsPing(event) {
  if (!statsUser) return;
  try {
    if (!await getApiBaseUrl()) return;
    await apiFetch("/api/stats/ping", {
      method: "POST",
      timeoutMs: 90000,
      body: {
        hwidHash: createHash("sha256").update(getHWID()).digest("hex"),
        username: statsUser.username,
        plan: statsUser.plan || "free",
        expiresAt: statsUser.expiresAt || null,
        event,
        version: lastReportedVersionId,
        clientVersion: app.getVersion(),
      },
    });
  } catch (error) {
    console.warn(`[STATS] Ping failed: ${error.message}`);
  }
}

function startStatsReporter(user) {
  stopStatsReporter();
  if (!user?.username) return;
  statsUser = { username: user.username, plan: user.plan || "free", expiresAt: user.expiresAt || null };
  reportStatsPing("launch");
  statsTimer = setInterval(() => reportStatsPing("heartbeat"), 60_000);
  statsTimer.unref?.();
}

// ── Network helpers ───────────────────────────────────────────────────────────

function fetchJson(url, redirectCount = 0) {
  return new Promise((res, rej) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
      if (parsedUrl.protocol !== "https:") throw new Error("Only HTTPS URLs are allowed");
      if (redirectCount > 10) throw new Error("Too many metadata redirects");
    } catch (error) {
      rej(error);
      return;
    }

    const requester = parsedUrl.protocol === "https:" ? httpsRequest : httpRequest;
    const req = requester(parsedUrl, { headers: { "User-Agent": "HynixLoader/1.0" } }, (resp) => {
      if (resp.statusCode >= 300 && resp.statusCode < 400 && resp.headers.location) {
        resp.resume();
        try {
          const nextUrl = new URL(resp.headers.location, parsedUrl);
          if (parsedUrl.protocol === "https:" && nextUrl.protocol !== "https:") {
            return rej(new Error("Refusing an insecure metadata redirect"));
          }
          return fetchJson(nextUrl.toString(), redirectCount + 1).then(res).catch(rej);
        } catch (error) {
          return rej(error);
        }
      }
      if (resp.statusCode !== 200) {
        resp.resume();
        return rej(new Error(`HTTP ${resp.statusCode} ${parsedUrl}`));
      }
      let data = "";
      resp.setEncoding("utf8");
      resp.on("data", (chunk) => { data += chunk; });
      resp.on("end", () => {
        try { res(JSON.parse(data)); } catch (error) { rej(error); }
      });
      resp.on("error", rej);
    });
    req.on("error", rej);
    req.setTimeout(30000, () => req.destroy(new Error("timeout")));
    req.end();
  });
}

function downloadFile(fileUrl, outputPath, onProgress, retries = 3) {
  console.log(`[DOWNLOAD] Starting: ${fileUrl}`);
  console.log(`[DOWNLOAD] To: ${outputPath}`);
  
  return new Promise((res, rej) => {
    let initialProtocol;
    try {
      initialProtocol = new URL(fileUrl).protocol;
      if (initialProtocol !== "https:") throw new Error("Downloads require HTTPS");
    } catch (error) {
      rej(error);
      return;
    }

    let completed = false;
    const attempt = (requestUrl, retryCount, redirectCount = 0) => {
      console.log(`[DOWNLOAD] Attempt ${retryCount + 1}/${retries + 1}`);
      const tempPath = `${outputPath}.${randomUUID()}.part`;
      let parsedUrl;
      try {
        parsedUrl = new URL(requestUrl);
        if (parsedUrl.protocol !== "https:") throw new Error("Downloads require HTTPS");
        if (initialProtocol === "https:" && parsedUrl.protocol !== "https:") throw new Error("Refusing an insecure download redirect");
      } catch (error) {
        completed = true;
        rej(error);
        return;
      }
      if (redirectCount > 10) {
        completed = true;
        rej(new Error("Too many download redirects"));
        return;
      }
      const requester = parsedUrl.protocol === "https:" ? httpsRequest : httpRequest;
      let req;
      let resp;
      let stream;
      let attemptFinished = false;
      let streamFinished = false;

      const fail = (error) => {
        if (attemptFinished || completed) return;
        attemptFinished = true;
        req?.destroy();
        resp?.destroy();
        if (stream && !stream.destroyed) stream.destroy();

        const cleanup = async () => {
          if (stream && !stream.closed) await new Promise((resolveClose) => stream.once("close", resolveClose));
          await fs.rm(tempPath, { force: true });
        };
        cleanup().then(() => {
          if (retryCount < retries) {
            console.log(`[DOWNLOAD] Retrying after failure: ${error.message}`);
            setTimeout(() => attempt(requestUrl, retryCount + 1, redirectCount), 2000);
          } else {
            completed = true;
            rej(error);
          }
        }).catch((cleanupError) => {
          completed = true;
          rej(new AggregateError([error, cleanupError], "Download failed and its temporary file could not be removed."));
        });
      };

      req = requester(requestUrl, { headers: { "User-Agent": "HynixLoader/1.0", Accept: "*/*" } }, (response) => {
        resp = response;
        console.log(`[DOWNLOAD] Response status: ${resp.statusCode}`);
        
        if (resp.statusCode >= 300 && resp.statusCode < 400 && resp.headers.location) {
          console.log(`[DOWNLOAD] Redirecting to: ${resp.headers.location}`);
          resp.resume();
          let nextUrl;
          try {
            nextUrl = new URL(resp.headers.location, parsedUrl);
          } catch (error) {
            return fail(error);
          }
          if (redirectCount >= 10) return fail(new Error("Too many download redirects"));
          if (initialProtocol === "https:" && nextUrl.protocol !== "https:") {
            return fail(new Error("Refusing an insecure download redirect"));
          }
          attemptFinished = true;
          return attempt(nextUrl.toString(), retryCount, redirectCount + 1);
        }
        if (resp.statusCode !== 200) {
          console.log(`[DOWNLOAD] Failed with status: ${resp.statusCode}`);
          resp.resume();
          return fail(new Error(`HTTP ${resp.statusCode}`));
        }
        
        console.log(`[DOWNLOAD] Starting download...`);
        stream = createWriteStream(tempPath, { flags: "wx" });
        const total = Number(resp.headers["content-length"] || 0);
        let downloaded = 0;
        
        resp.on("data", (chunk) => {
          downloaded += chunk.length;
          if (onProgress) onProgress({ percent: total > 0 ? Math.min(100, (downloaded / total) * 100) : 0, downloaded, total, totalKnown: total > 0 });
        });
        resp.on("error", fail);
        stream.on("error", fail);
        stream.on("finish", () => {
          streamFinished = true;
        });
        stream.on("close", async () => {
          if (!streamFinished || attemptFinished || completed) return;
          if (total > 0 && downloaded !== total) {
            return fail(new Error(`Incomplete download: expected ${total} bytes, received ${downloaded}`));
          }
          try {
            await fs.rename(tempPath, outputPath);
            attemptFinished = true;
            completed = true;
            console.log(`[DOWNLOAD] Completed: ${downloaded} bytes`);
            onProgress && onProgress({ percent: 100, downloaded, total, totalKnown: total > 0 });
            res();
          } catch (error) {
            fail(error);
          }
        });
        resp.pipe(stream);
      });
      
      req.on("error", (err) => {
        console.log(`[DOWNLOAD] Request error: ${err.message}`);
        fail(err);
      });
      
      req.setTimeout(600000, () => { // 10 минут таймаут
        console.log(`[DOWNLOAD] Timeout on attempt ${retryCount + 1}`);
        fail(new Error("download_timeout"));
      });
      
      req.end();
    };
    attempt(fileUrl, 0);
  });
}

async function isArtifactValid(filePath, artifact = {}) {
  try {
    const stat = await fs.stat(filePath);
    if (!stat.isFile() || stat.size <= 0) return false;

    const expectedSize = Number(artifact.size);
    if (Number.isSafeInteger(expectedSize) && expectedSize > 0 && stat.size !== expectedSize) {
      return false;
    }

    const expectedSha1 = typeof artifact.sha1 === "string" ? artifact.sha1.trim().toLowerCase() : "";
    if (expectedSha1) {
      if (!/^[a-f0-9]{40}$/.test(expectedSha1)) return false;
      const hash = createHash("sha1");
      await new Promise((resolve, reject) => {
        const input = createReadStream(filePath);
        input.on("data", (chunk) => hash.update(chunk));
        input.once("error", reject);
        input.once("end", resolve);
      });
      if (hash.digest("hex") !== expectedSha1) return false;
    }

    return true;
  } catch {
    return false;
  }
}

async function isZipArchive(filePath) {
  let handle;
  try {
    handle = await fs.open(filePath, "r");
    const header = Buffer.alloc(4);
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    return bytesRead === 4 &&
      header[0] === 0x50 && header[1] === 0x4b &&
      (
        (header[2] === 0x03 && header[3] === 0x04) ||
        (header[2] === 0x05 && header[3] === 0x06) ||
        (header[2] === 0x07 && header[3] === 0x08)
      );
  } catch {
    return false;
  } finally {
    await handle?.close().catch(() => {});
  }
}

async function ensureVerifiedDownload(fileUrl, outputPath, artifact = {}, onProgress = null, validator = null) {
  const hasExpectedSha1 = typeof artifact.sha1 === "string" && /^[a-f0-9]{40}$/i.test(artifact.sha1.trim());
  const hasExpectedSize = Number.isSafeInteger(Number(artifact.size)) && Number(artifact.size) > 0;
  if ((hasExpectedSha1 || hasExpectedSize) && await isArtifactValid(outputPath, artifact)) return false;

  const stagingPath = `${outputPath}.verified-${randomUUID()}`;
  await fs.mkdir(dirname(outputPath), { recursive: true });
  try {
    await downloadFile(fileUrl, stagingPath, onProgress);
    if (!await isArtifactValid(stagingPath, artifact) || (validator && !await validator(stagingPath))) {
      throw new Error(`Файл не прошёл проверку целостности/формата: ${basename(outputPath)}. Файл не установлен.`);
    }

    // Replace the old file only after the new download has passed integrity checks.
    await fs.rm(outputPath, { force: true });
    await fs.rename(stagingPath, outputPath);
    return true;
  } finally {
    await fs.rm(stagingPath, { force: true }).catch(() => {});
  }
}

function fileExists(p) { return fs.access(p).then(() => true).catch(() => false); }

// ── Extract helpers ───────────────────────────────────────────────────────────

async function extractZip(zipPath, destination) {
  // Expand-Archive only accepts files with a .zip extension; Minecraft native
  // classifiers are distributed as .jar files, so stage them under a .zip name.
  let archivePath = zipPath;
  let tempZip = null;
  if (!/\.zip$/i.test(zipPath)) {
    tempZip = join(app.getPath("temp"), `hynix_extract_${randomUUID()}.zip`);
    await fs.copyFile(zipPath, tempZip);
    archivePath = tempZip;
  }
  try {
    await new Promise((res, rej) => {
      const ps = spawn("powershell", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command",
        `Expand-Archive -LiteralPath '${archivePath.replace(/'/g, "''")}' -DestinationPath '${destination.replace(/'/g, "''")}' -Force`
      ], { windowsHide: true });
      let stderr = "";
      ps.stderr.on("data", (c) => (stderr += c));
      ps.on("close", (code) => code === 0 ? res() : rej(new Error(stderr || `extract_failed_${code}`)));
      ps.on("error", rej);
    });
  } finally {
    if (tempZip) await fs.rm(tempZip, { force: true }).catch(() => {});
  }
}

// Find the single folder inside an extracted archive (adoptium puts jre inside a subfolder)
async function findSubdir(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const subdirs = entries.filter((e) => e.isDirectory());
  return subdirs.length === 1 ? join(dir, subdirs[0].name) : dir;
}

// ── Java ──────────────────────────────────────────────────────────────────────

function javaDir(gameDir, javaVersion) { return join(gameDir, "runtime", `java${javaVersion}`); }
function javaExe(gameDir, javaVersion) { return join(javaDir(gameDir, javaVersion), "bin", "javaw.exe"); }

async function isJavaRuntimeDirectoryPresent(runtimeDir) {
  const required = [
    join(runtimeDir, "bin", "javaw.exe"),
    join(runtimeDir, "bin", "java.exe"),
    join(runtimeDir, "bin", "java.dll"),
    join(runtimeDir, "bin", "server", "jvm.dll"),
    join(runtimeDir, "lib", "modules"),
    join(runtimeDir, "conf", "security", "java.security"),
  ];
  for (const file of required) {
    try {
      const stat = await fs.stat(file);
      if (!stat.isFile() || stat.size < 64) return false;
    } catch { return false; }
  }
  return true;
}

async function isJavaRuntimePresent(gameDir, javaVersion) {
  return isJavaRuntimeDirectoryPresent(javaDir(gameDir, javaVersion));
}

async function listFilesRecursive(directory) {
  const result = [];
  const entries = await fs.readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) result.push(...await listFilesRecursive(fullPath));
    else if (entry.isFile()) result.push(fullPath);
  }
  return result;
}

async function areNativesPresent(nativesDir) {
  if (!await fileExists(join(nativesDir, ".extracted"))) return false;
  let manifest;
  try { manifest = JSON.parse(await fs.readFile(join(nativesDir, ".hynix-natives.json"), "utf-8")); }
  catch { return false; }
  if (!Array.isArray(manifest) || manifest.length === 0) return false;
  const files = manifest.filter((item) => item && typeof item.path === "string" &&
    !item.path.startsWith("/") && !item.path.split(/[\/]/).includes("..") &&
    /^[a-f0-9]{40}$/i.test(String(item.sha1 || "")) && Number(item.size) > 0);
  if (files.length !== manifest.length || !files.some((item) => item.path.toLowerCase().endsWith(".dll"))) return false;
  const results = await Promise.all(files.map((item) =>
    isArtifactValid(join(nativesDir, item.path), { sha1: item.sha1, size: item.size })
  ));
  return results.every(Boolean);
}

async function ensureJava(gameDir, javaVersion, emit) {
  const runtimeDir = javaDir(gameDir, javaVersion);
  if (await isJavaRuntimePresent(gameDir, javaVersion)) return;
  const stagingDir = `${runtimeDir}.staging-${randomUUID()}`;
  const backupDir = `${runtimeDir}.backup-${randomUUID()}`;
  const url = Number(javaVersion) === 21
    ? JAVA21_URL_WIN64
    : Number(javaVersion) === 17
      ? JAVA17_URL_WIN64
      : null;
  if (!url) throw new Error(`Неподдерживаемая версия Java: ${javaVersion}. Доступны Java 17 и 21.`);

  const tmpZip = join(app.getPath("temp"), `hynix_java${javaVersion}_${randomUUID()}.zip`);
  const tmpDir = join(app.getPath("temp"), `hynix_java${javaVersion}_${randomUUID()}`);
  let movedOld = false;
  try {
    emit({ phase: "java", label: `Скачивание Java ${javaVersion}...`, percent: 0 });
    await downloadFile(url, tmpZip, (p) => emit({ phase: "java", label: `Java ${javaVersion} · ${Math.round(p.percent)}%`, percent: p.percent, downloadedBytes: p.downloaded, totalBytes: p.total, totalKnown: p.totalKnown }));

    emit({ phase: "java", label: "Распаковка и проверка Java...", percent: 100 });
    await fs.mkdir(tmpDir, { recursive: true });
    await extractZip(tmpZip, tmpDir);
    const subdir = await findSubdir(tmpDir);
    await fs.mkdir(stagingDir, { recursive: true });
    const items = await fs.readdir(subdir);
    for (const item of items) {
      await fs.cp(join(subdir, item), join(stagingDir, item), { recursive: true, force: true });
    }
    if (!await isJavaRuntimeDirectoryPresent(stagingDir)) {
      throw new Error(`Архив Java ${javaVersion} распакован не полностью или повреждён.`);
    }

    try {
      await fs.rename(runtimeDir, backupDir);
      movedOld = true;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    try {
      await fs.rename(stagingDir, runtimeDir);
    } catch (error) {
      if (movedOld) await fs.rename(backupDir, runtimeDir).catch(() => {});
      throw error;
    }
    if (movedOld) await removeDirWithRetry(backupDir);
  } finally {
    await fs.rm(tmpZip, { force: true }).catch(() => {});
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    await fs.rm(stagingDir, { recursive: true, force: true }).catch(() => {});
    if (await isJavaRuntimePresent(gameDir, javaVersion)) {
      await removeDirWithRetry(backupDir).catch(() => {});
    }
  }
}

// ── Minecraft version meta ────────────────────────────────────────────────────

async function getMcVersionMeta(mcVersion) {
  const manifest = await fetchJson(MOJANG_VERSIONS_URL);
  const entry = manifest.versions.find((v) => v.id === mcVersion);
  if (!entry) throw new Error(`MC version ${mcVersion} not found in manifest`);
  return fetchJson(entry.url);
}

// ── Download MC client jar ────────────────────────────────────────────────────

async function ensureMcClient(gameDir, mcVersion, meta, emit) {
  const versionDir = join(gameDir, "versions", mcVersion);
  const jarPath = join(versionDir, `${mcVersion}.jar`);
  const jsonPath = join(versionDir, `${mcVersion}.json`);
  await fs.mkdir(versionDir, { recursive: true });

  if (!meta.downloads?.client?.url) throw new Error(`В метаданных Minecraft ${mcVersion} отсутствует ссылка на клиентский JAR`);
  if (!await isArtifactValid(jarPath, meta.downloads.client)) {
    emit({ phase: "client", label: "Проверка / скачивание Minecraft...", percent: 0 });
    await ensureVerifiedDownload(meta.downloads.client.url, jarPath, meta.downloads.client, (p) =>
      emit({ phase: "client", label: `Minecraft client · ${Math.round(p.percent)}%`, percent: p.percent, downloadedBytes: p.downloaded, totalBytes: p.total, totalKnown: p.totalKnown })
    );
  }

  // The JSON is also required at launch, even when the JAR was left by an older/partial install.
  await fs.writeFile(jsonPath, JSON.stringify(meta, null, 2), "utf-8");
}

// ── Download libraries ────────────────────────────────────────────────────────

function isLibAllowed(lib) {
  if (!Array.isArray(lib.rules) || lib.rules.length === 0) return true;
  const arch = process.arch === "x64" ? "x86_64" : process.arch === "ia32" ? "x86" : process.arch;
  let allowed = false;

  for (const rule of lib.rules) {
    const osRule = rule.os || {};
    const matches =
      (!osRule.name || osRule.name === "windows") &&
      (!osRule.arch || osRule.arch === arch);
    if (matches) allowed = rule.action === "allow";
  }
  return allowed;
}

function getWindowsNativeKey(lib) {
  const rawKey = lib.natives?.windows;
  if (typeof rawKey !== "string") return null;
  const archValue = process.arch === "ia32" ? "32" : "64";
  return rawKey.replace(/\$\{arch\}/g, archValue);
}

function getLibArtifact(lib) {
  // Vanilla MC format
  if (lib.downloads?.artifact) return lib.downloads.artifact;
  // Fabric format - library может иметь прямую ссылку
  if (lib.url) {
    // Конвертируем Maven ID в путь
    const mavenId = lib.id || lib.name;
    const parts = mavenId.split(':');
    const group = parts[0].replace(/\./g, '/');
    const artifact = parts[1];
    const version = parts[2];
    const jarName = `${artifact}-${version}.jar`;
    const path = `${group}/${artifact}/${version}/${jarName}`;
    return { url: new URL(path, lib.url.endsWith("/") ? lib.url : `${lib.url}/`).toString(), path, sha1: lib.sha1, size: lib.size };
  }
  // natives
  const nativeKey = getWindowsNativeKey(lib);
  if (nativeKey && lib.downloads?.classifiers?.[nativeKey]) return lib.downloads.classifiers[nativeKey];
  return null;
}

async function ensureLibraries(gameDir, meta, emit) {
  const libs = (meta.libraries || []).filter(isLibAllowed);
  let done = 0;
  
  // Параллельная загрузка (до 8 одновременно)
  const CONCURRENT_DOWNLOADS = 8;
  const chunks = [];
  for (let i = 0; i < libs.length; i += CONCURRENT_DOWNLOADS) {
    chunks.push(libs.slice(i, i + CONCURRENT_DOWNLOADS));
  }
  
  for (const chunk of chunks) {
    const results = await Promise.allSettled(chunk.map(async (lib) => {
      const artifact = getLibArtifact(lib);
      if (!artifact?.url) { done++; return; }
      const dest = join(gameDir, "libraries", artifact.path);
      if (!await isArtifactValid(dest, artifact)) {
        await fs.mkdir(dirname(dest), { recursive: true });
        await ensureVerifiedDownload(artifact.url, dest, artifact);
      }
      done++;
      emit({ phase: "libraries", label: `Библиотеки · ${done}/${libs.length}`, percent: Math.round((done / libs.length) * 100) });
    }));
    const failed = results.find((result) => result.status === "rejected");
    if (failed) throw failed.reason;
  }
}

// ── Download assets ───────────────────────────────────────────────────────────

async function ensureAssets(gameDir, meta, emit) {
  const indexInfo = meta.assetIndex;
  const indexDest = join(gameDir, "assets", "indexes", `${indexInfo.id}.json`);
  await fs.mkdir(dirname(indexDest), { recursive: true });

  let indexData;
  if (await isArtifactValid(indexDest, indexInfo)) {
    try {
      indexData = JSON.parse(await fs.readFile(indexDest, "utf-8"));
    } catch {
      await fs.rm(indexDest, { force: true });
    }
  }
  if (!indexData) {
    emit({ phase: "assets", label: "Проверка / скачивание индекса ассетов...", percent: 0 });
    await ensureVerifiedDownload(indexInfo.url, indexDest, indexInfo, null);
    indexData = JSON.parse(await fs.readFile(indexDest, "utf-8"));
  }

  // Asset indexes can map several logical names to the same content hash.
  // Deduplicate by hash to avoid concurrent writes to one physical asset path.
  const objectsByHash = new Map();
  for (const object of Object.values(indexData.objects || {})) {
    const hash = String(object.hash || "").toLowerCase();
    if (!objectsByHash.has(hash)) objectsByHash.set(hash, object);
  }
  const objects = [...objectsByHash.values()];
  const total = objects.length;
  let done = 0;
  
  // Параллельная загрузка ассетов (до 16 одновременно)
  const CONCURRENT_DOWNLOADS = 16;
  const chunks = [];
  for (let i = 0; i < objects.length; i += CONCURRENT_DOWNLOADS) {
    chunks.push(objects.slice(i, i + CONCURRENT_DOWNLOADS));
  }
  
  for (const chunk of chunks) {
    const results = await Promise.allSettled(chunk.map(async (obj) => {
      const hash = obj.hash;
      const subdir = hash.slice(0, 2);
      const dest = join(gameDir, "assets", "objects", subdir, hash);
      if (!/^[a-f0-9]{40}$/i.test(hash)) throw new Error("В индексе ассетов Minecraft обнаружен некорректный SHA-1.");
      if (!await isArtifactValid(dest, { sha1: hash, size: obj.size })) {
        await fs.mkdir(dirname(dest), { recursive: true });
        const url = `https://resources.download.minecraft.net/${subdir}/${hash}`;
        await ensureVerifiedDownload(url, dest, { sha1: hash, size: obj.size });
      }
      done++;
      emit({ phase: "assets", label: `Ассеты · ${done}/${total}`, percent: Math.round((done / total) * 100) });
    }));
    const failed = results.find((result) => result.status === "rejected");
    if (failed) throw failed.reason;
  }
}

async function areAssetsPresent(gameDir, meta) {
  const indexInfo = meta?.assetIndex;
  if (!indexInfo?.id || !indexInfo?.url) return false;
  const indexPath = join(gameDir, "assets", "indexes", `${indexInfo.id}.json`);
  if (!await isArtifactValid(indexPath, indexInfo)) return false;
  let indexData;
  try { indexData = JSON.parse(await fs.readFile(indexPath, "utf-8")); }
  catch { return false; }

  // Asset objects are content-addressed by SHA-1. Verify the digest as well as
  // file size so same-size corruption is detected before Minecraft starts.
  const uniqueObjects = new Map();
  for (const object of Object.values(indexData.objects || {})) {
    const hash = String(object.hash || "").toLowerCase();
    if (!/^[a-f0-9]{40}$/.test(hash) || !Number.isSafeInteger(Number(object.size)) || Number(object.size) <= 0) return false;
    uniqueObjects.set(hash, { hash, size: Number(object.size) });
  }
  const objects = [...uniqueObjects.values()];
  const concurrency = 12;
  for (let offset = 0; offset < objects.length; offset += concurrency) {
    const batch = objects.slice(offset, offset + concurrency);
    const checks = await Promise.all(batch.map(async ({ hash, size }) => {
      const objectPath = join(gameDir, "assets", "objects", hash.slice(0, 2), hash);
      return isArtifactValid(objectPath, { sha1: hash, size });
    }));
    if (checks.some((valid) => !valid)) return false;
  }
  return true;
}

async function readModCatalog() {
  if (await getApiBaseUrl()) {
    try {
      const response = await apiFetch("/api/catalog/mods");
      if (Array.isArray(response.mods)) return response.mods;
    } catch (error) {
      console.warn(`[MODS] Remote catalog unavailable; using bundled catalog: ${error.message}`);
    }
  }
  return readBundledMods();
}

async function readInstalledMods(modsDir) {
  try {
    const raw = await fs.readFile(join(modsDir, ".hynix-mods.json"), "utf-8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch { return {}; }
}

async function readModIntegrity(modsDir) {
  try {
    const raw = await fs.readFile(join(modsDir, ".hynix-integrity.json"), "utf-8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch { return {}; }
}

async function calculateFileIntegrity(filePath) {
  const hash = createHash("sha1");
  await new Promise((resolve, reject) => {
    const input = createReadStream(filePath);
    input.on("data", (chunk) => hash.update(chunk));
    input.once("error", reject);
    input.once("end", resolve);
  });
  const stat = await fs.stat(filePath);
  return { sha1: hash.digest("hex"), size: stat.size };
}

async function installModFromModrinth(event, slug, versionId) {
  const updates = await readGameVersions();
  const version = updates.versions?.find((entry) => entry.id === versionId);
  if (!version) throw new Error("Выбранная версия клиента не найдена.");
  const auth = await loadAuth();
  const user = auth?.userId ? await getUserById(auth.userId) : null;
  if (!user || auth.hwid !== getHWID() || user.hwid !== getHWID() ||
      !canAccessVersion(user.plan, version.requiredPlan || "free", user.expiresAt)) {
    throw new Error("Нет доступа к выбранной версии Minecraft.");
  }
  const catalog = await readModCatalog();
  const entry = catalog.find((item) => item.id === slug && item.enabled !== false);
  if (!entry) throw new Error("Мод не найден в каталоге или отключён администратором.");
  const projectId = String(entry.projectId || entry.id);
  if (!/^[A-Za-z0-9_-]{2,100}$/.test(projectId)) throw new Error("Некорректный Modrinth project ID.");
  const mcVersion = version.mcVersion;
  const query = new URLSearchParams({ loaders: JSON.stringify(["fabric"]), game_versions: JSON.stringify([mcVersion]) });
  const versions = await fetchJson(`${MODRINTH_API_URL}/project/${encodeURIComponent(projectId)}/version?${query.toString()}`);
  if (!Array.isArray(versions) || versions.length === 0) {
    throw new Error(`${entry.name || projectId}: нет версии для Minecraft ${mcVersion} и Fabric.`);
  }
  const selected = versions[0];
  const installTargets = [selected];
  for (const dep of (selected.dependencies || []).filter((item) => item.dependency_type === "required").slice(0, 12)) {
    let depVersion = null;
    if (dep.version_id) {
      depVersion = await fetchJson(`${MODRINTH_API_URL}/version/${encodeURIComponent(dep.version_id)}`);
    } else if (dep.project_id) {
      const depQuery = new URLSearchParams({ loaders: JSON.stringify(["fabric"]), game_versions: JSON.stringify([mcVersion]) });
      const matches = await fetchJson(`${MODRINTH_API_URL}/project/${encodeURIComponent(dep.project_id)}/version?${depQuery.toString()}`);
      depVersion = Array.isArray(matches) ? matches[0] : null;
    }
    if (depVersion) installTargets.push(depVersion);
  }

  const settings = await loadSettings();
  const modsDir = join(fabricGameDir(settings.gamePath, version), "mods");
  await fs.mkdir(modsDir, { recursive: true });
  const installedMap = await readInstalledMods(modsDir);
  const newFiles = [];
  let downloaded = 0;
  for (const target of installTargets) {
    const file = (target.files || []).find((item) => item.primary) || (target.files || []).find((item) => String(item.filename || "").toLowerCase().endsWith(".jar"));
    if (!file || !file.url || !file.hashes?.sha1 || !/^[a-f0-9]{40}$/i.test(file.hashes.sha1)) {
      throw new Error(`Modrinth не предоставил проверяемый JAR для ${target.name || target.id}.`);
    }
    const filename = String(file.filename || "").replace(/[\\/]/g, "_").replace(/[^a-zA-Z0-9._+-]/g, "_");
    if (!filename.toLowerCase().endsWith(".jar") || filename.length > 180 || filename.startsWith(".")) {
      throw new Error("Modrinth вернул недопустимое имя JAR-файла.");
    }
    const destination = join(modsDir, filename);
    emitModProgress(event, { phase: "download", slug, label: `Скачивание ${filename}`, percent: 0 });
    await ensureVerifiedDownload(file.url, destination, { sha1: file.hashes.sha1, size: file.size }, (progress) => {
      emitModProgress(event, { phase: "download", slug, label: `${filename} · ${Math.round(progress.percent)}%`, percent: progress.percent, downloadedBytes: progress.downloaded, totalBytes: progress.total, totalKnown: progress.totalKnown });
    }, isZipArchive);
    newFiles.push(filename);
    downloaded++;
  }

  const ownFiles = newFiles.slice(0, 1);
  const oldFiles = Array.isArray(installedMap[slug]?.files) ? installedMap[slug].files : [];
  for (const oldFile of oldFiles) {
    if (ownFiles.includes(oldFile)) continue;
    const oldPath = join(modsDir, basename(oldFile));
    await fs.rm(oldPath, { force: true }).catch(() => {});
  }
  installedMap[slug] = {
    name: entry.name || projectId,
    projectId,
    versionId: selected.id,
    versionNumber: selected.version_number,
    mcVersion,
    files: ownFiles,
    dependencies: newFiles.slice(1),
    installedAt: new Date().toISOString(),
  };
  await fs.writeFile(join(modsDir, ".hynix-mods.json"), JSON.stringify(installedMap, null, 2), "utf-8");
  emitModProgress(event, { phase: "done", slug, label: `${entry.name || projectId} установлен`, percent: 100 });
  return { ok: true, name: entry.name || projectId, files: newFiles, downloaded };
}

function emitModProgress(event, payload) {
  if (event?.sender && !event.sender.isDestroyed()) event.sender.send("mods:install-progress", payload);
}

async function removeInstalledMod(slug, versionId) {
  const updates = await readGameVersions();
  const version = updates.versions?.find((entry) => entry.id === versionId);
  if (!version) throw new Error("Выбранная версия клиента не найдена.");
  const settings = await loadSettings();
  const modsDir = join(fabricGameDir(settings.gamePath, version), "mods");
  const installedMap = await readInstalledMods(modsDir);
  const entry = installedMap[slug];
  if (!entry) return { ok: true, removed: false };
  for (const file of (entry.files || [])) await fs.rm(join(modsDir, basename(file)), { force: true });
  delete installedMap[slug];
  await fs.writeFile(join(modsDir, ".hynix-mods.json"), JSON.stringify(installedMap, null, 2), "utf-8");
  return { ok: true, removed: true };
}

// ── Fabric ────────────────────────────────────────────────────────────────────

async function ensureFabric(gameDir, mcVersion, fabricVersion, emit) {
  const profileId = `fabric-loader-${fabricVersion}-${mcVersion}`;
  const profileJson = join(gameDir, "versions", profileId, `${profileId}.json`);
  
  console.log(`[FABRIC] === FABRIC INSTALLATION START ===`);
  console.log(`[FABRIC] Profile ID: ${profileId}`);
  console.log(`[FABRIC] Profile path: ${profileJson}`);
  console.log(`[FABRIC] Profile exists: ${await fileExists(profileJson)}`);
  
  emit({ phase: "fabric", label: "Скачивание Fabric...", percent: 0 });
  console.log(`[FABRIC] Fetching meta from: ${FABRIC_META_URL}/versions/loader/${mcVersion}/${fabricVersion}/profile/json`);
  
  try {
    const meta = await fetchJson(`${FABRIC_META_URL}/versions/loader/${mcVersion}/${fabricVersion}/profile/json`);
    console.log(`[FABRIC] Meta received successfully`);
    console.log(`[FABRIC] Libraries count in meta: ${meta.libraries?.length || 0}`);
    console.log(`[FABRIC] Main class: ${meta.mainClass}`);
    console.log(`[FABRIC] Fabric version type: ${meta.type}`);
    
    await fs.mkdir(dirname(profileJson), { recursive: true });

    // Download fabric libraries before replacing the previously working profile.
    const libs = (meta.libraries || []).filter(isLibAllowed);
    console.log(`[FABRIC] Filtered libraries count: ${libs.length}`);
    
    let done = 0;
    let downloaded = 0;
    let skipped = 0;
    
    for (const lib of libs) {
      const artifact = getLibArtifact(lib);
      if (!artifact?.url) { 
        console.log(`[FABRIC] Skipping lib (no URL): ${lib.name}`);
        done++; 
        continue; 
      }
      const dest = artifact.path ? join(gameDir, "libraries", artifact.path) : null;
      
      if (!dest) {
        console.log(`[FABRIC] Skipping lib (no path): ${lib.name}`);
        done++;
        continue;
      }
      
      if (!await isArtifactValid(dest, artifact)) {
        console.log(`[FABRIC] Downloading/verifying: ${artifact.path} from ${artifact.url}`);
        await fs.mkdir(dirname(dest), { recursive: true });
        await ensureVerifiedDownload(artifact.url, dest, artifact);
        downloaded++;
        console.log(`[FABRIC] Downloaded and verified: ${artifact.path}`);
      } else {
        skipped++;
        console.log(`[FABRIC] Already verified: ${artifact.path}`);
      }
      done++;
      emit({ phase: "fabric", label: `Fabric libs · ${done}/${libs.length}`, percent: Math.round((done / libs.length) * 100) });
    }

    console.log(`[FABRIC] Installation summary:`);
    console.log(`[FABRIC] Total: ${libs.length}, Downloaded: ${downloaded}, Skipped: ${skipped}`);
    
    // Проверка ключевых библиотек
    const fabricLoaderJar = libs.find(l => l.name.includes('fabric-loader'));
    if (fabricLoaderJar) {
      const loaderArtifact = getLibArtifact(fabricLoaderJar);
      if (!loaderArtifact) {
        console.log(`[FABRIC] ERROR: fabric-loader artifact is null!`);
        throw new Error('fabric-loader artifact is null');
      }
      const loaderPath = loaderArtifact.path ? join(gameDir, "libraries", loaderArtifact.path) : null;
      const loaderExists = loaderPath ? await fileExists(loaderPath) : false;
      console.log(`[FABRIC] Fabric loader jar check: ${loaderExists} - ${loaderPath}`);
      
      if (!loaderExists) {
        console.log(`[FABRIC] ERROR: Fabric loader jar not found! This is critical.`);
        throw new Error(`Fabric loader jar not found at ${loaderPath}`);
      }
    } else {
      console.log(`[FABRIC] ERROR: fabric-loader not found in libraries list!`);
      throw new Error('fabric-loader library not found in Fabric metadata');
    }

    await fs.writeFile(profileJson, JSON.stringify(meta, null, 2), "utf-8");
    console.log(`[FABRIC] Profile JSON saved`);

    console.log(`[FABRIC] Installation complete, returning profileId: ${profileId}`);
    return profileId;
  } catch (e) {
    console.log(`[FABRIC] ERROR during installation: ${e.message}`);
    console.log(`[FABRIC] Stack: ${e.stack}`);
    throw e;
  }
}

// ── Mod ───────────────────────────────────────────────────────────────────────

async function ensureMod(gameDir, version, emit) {
  const modUrl = version.modUrl;
  if (!modUrl || modUrl === "YOUR_MOD_URL_HERE") {
    throw new Error(`Для Minecraft ${version.mcVersion} не настроена ссылка на JAR клиента. Укажите прямую ссылку в updates.json.`);
  }
  const modFileName = `Hynix-${version.mcVersion}.jar`;
  const gameDataDir = fabricGameDir(gameDir, version);
  const modsDir = join(gameDataDir, "mods");
  const dest = join(modsDir, modFileName);
  await fs.mkdir(modsDir, { recursive: true });
  const integrityMap = await readModIntegrity(modsDir);
  const cachedIntegrity = integrityMap[modFileName] || {};
  const expectedIntegrity = {
    sha1: version.modSha1 || cachedIntegrity.sha1,
    size: Number(version.modSize || cachedIntegrity.size || 0),
  };
  emit({ phase: "mod", label: "Скачивание и проверка мода...", percent: 0 });
  if (expectedIntegrity.sha1 || expectedIntegrity.size > 0) {
    await ensureVerifiedDownload(modUrl, dest, expectedIntegrity, (p) =>
      emit({ phase: "mod", label: `Мод · ${Math.round(p.percent)}%`, percent: p.percent, downloadedBytes: p.downloaded, totalBytes: p.total, totalKnown: p.totalKnown }),
      isZipArchive
    );
  } else if (!await isZipArchive(dest)) {
    // Legacy version entries may not ship a checksum. Download once over HTTPS,
    // validate the archive, then pin its SHA-1 locally (trust-on-first-use).
    await ensureVerifiedDownload(modUrl, dest, {}, (p) =>
      emit({ phase: "mod", label: `Мод · ${Math.round(p.percent)}%`, percent: p.percent, downloadedBytes: p.downloaded, totalBytes: p.total, totalKnown: p.totalKnown }),
      isZipArchive
    );
  }
  if (!await isZipArchive(dest)) throw new Error(`Файл ${modFileName} не является корректным JAR/ZIP архивом.`);
  integrityMap[modFileName] = await calculateFileIntegrity(dest);
  await fs.writeFile(join(modsDir, ".hynix-integrity.json"), JSON.stringify(integrityMap, null, 2), "utf-8");

  for (const slug of version.requiredMods || []) {
    emit({ phase: "mod", label: `Поиск зависимости ${slug}...`, percent: 0 });
    const params = new URLSearchParams({
      game_versions: JSON.stringify([version.mcVersion]),
      loaders: JSON.stringify(["fabric"]),
    });
    const releases = await fetchJson(`${MODRINTH_API_URL}/project/${encodeURIComponent(slug)}/version?${params}`);
    const release = releases.find((candidate) => candidate.files?.length);
    const file = release?.files.find((candidate) => candidate.primary) || release?.files[0];
    if (!file?.url || !file.filename) {
      throw new Error(`Не найдена совместимая версия зависимости ${slug} для Minecraft ${version.mcVersion}.`);
    }
    const dependencyName = basename(file.filename);
    const dependencyPath = join(gameDataDir, "mods", dependencyName);
    const dependencyIntegrity = { sha1: file.hashes?.sha1, size: file.size };
    if (!await isArtifactValid(dependencyPath, dependencyIntegrity)) {
      emit({ phase: "mod", label: `Скачивание и проверка ${slug}...`, percent: 0 });
      await ensureVerifiedDownload(file.url, dependencyPath, dependencyIntegrity, (p) =>
        emit({ phase: "mod", label: `${slug} · ${Math.round(p.percent)}%`, percent: p.percent, downloadedBytes: p.downloaded, totalBytes: p.total, totalKnown: p.totalKnown })
      );
    }
  }
}

// ── Resolve natives ───────────────────────────────────────────────────────────

async function extractNatives(gameDir, mcVersion, meta) {
  const nativesDir = join(gameDir, "versions", mcVersion, "natives");
  const stagingDir = `${nativesDir}.staging-${randomUUID()}`;
  const backupDir = `${nativesDir}.backup-${randomUUID()}`;
  await fs.mkdir(stagingDir, { recursive: true });
  let movedOld = false;
  try {
    const libs = (meta.libraries || []).filter(isLibAllowed);
    for (const lib of libs) {
      const nativeKey = getWindowsNativeKey(lib);
      if (!nativeKey) continue;
      const artifact = lib.downloads?.classifiers?.[nativeKey];
      if (!artifact?.path) continue;
      const libPath = join(gameDir, "libraries", artifact.path);
      if (!await isArtifactValid(libPath, artifact)) {
        if (!artifact.url) throw new Error(`Не найдена нативная библиотека Minecraft: ${artifact.path}`);
        await fs.mkdir(dirname(libPath), { recursive: true });
        await ensureVerifiedDownload(artifact.url, libPath, artifact);
      }
      await extractZip(libPath, stagingDir);
    }

    // Minecraft 1.21.9+ ships natives as regular library artifacts named
    // "<maven>:natives-<platform>" instead of classifiers under lib.natives.
    // Only OS name is filtered by rules, so pick the classifier matching this arch.
    const nativeSuffix = process.arch === "ia32" ? ":natives-windows-x86"
      : process.arch === "arm64" ? ":natives-windows-arm64"
      : ":natives-windows";
    for (const lib of libs) {
      if (!String(lib.name || "").endsWith(nativeSuffix)) continue;
      const artifact = getLibArtifact(lib);
      if (!artifact?.path) continue;
      const libPath = join(gameDir, "libraries", artifact.path);
      if (!await isArtifactValid(libPath, artifact)) {
        if (!artifact.url) throw new Error(`Не найдена нативная библиотека Minecraft: ${artifact.path}`);
        await fs.mkdir(dirname(libPath), { recursive: true });
        await ensureVerifiedDownload(artifact.url, libPath, artifact);
      }
      await extractZip(libPath, stagingDir);
    }

    const extractedFiles = await listFilesRecursive(stagingDir);
    const nativeDlls = extractedFiles.filter((file) => file.toLowerCase().endsWith(".dll"));
    if (!nativeDlls.length) throw new Error("Не удалось извлечь Windows native DLL из библиотек Minecraft.");
    const nativeManifest = await Promise.all(nativeDlls.map(async (file) => ({
      path: relative(stagingDir, file).split(sep).join("/"),
      ...(await calculateFileIntegrity(file)),
    })));
    await fs.writeFile(join(stagingDir, ".hynix-natives.json"), JSON.stringify(nativeManifest, null, 2), "utf-8");
    await fs.writeFile(join(stagingDir, ".extracted"), "1");
    if (!await areNativesPresent(stagingDir)) throw new Error("Проверка целостности извлечённых native DLL не пройдена.");
    try {
      await fs.rename(nativesDir, backupDir);
      movedOld = true;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    try {
      await fs.rename(stagingDir, nativesDir);
    } catch (error) {
      if (movedOld) await fs.rename(backupDir, nativesDir).catch(() => {});
      throw error;
    }
    if (movedOld) await removeDirWithRetry(backupDir);
    return nativesDir;
  } finally {
    await fs.rm(stagingDir, { recursive: true, force: true }).catch(() => {});
    // If the new directory was committed successfully, this removes a stale backup.
    if (await fileExists(nativesDir)) await removeDirWithRetry(backupDir).catch(() => {});
  }
}

// Windows может держать DLL залоченными (антивирус, только что закрывшийся javaw) —
// даём несколько попыток с паузой, чтобы не ронять запуск игры.
async function removeDirWithRetry(dir, attempts = 5) {
  for (let i = 0; i < attempts; i++) {
    try {
      await fs.rm(dir, { recursive: true, force: true });
      return;
    } catch (error) {
      if (i === attempts - 1) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500 * (i + 1)));
    }
  }
}

// ── Build classpath ───────────────────────────────────────────────────────────

function collectLibPaths(gameDir, meta) {
  return (meta.libraries || [])
    .filter(isLibAllowed)
    .map((lib) => getLibArtifact(lib)?.path)
    .filter(Boolean)
    .map((p) => join(gameDir, "libraries", p));
}

async function buildClasspath(gameDir, mcVersion, mcMeta, fabricMeta) {
  const parts = [];
  // Fabric libs first (they override vanilla)
  if (fabricMeta) {
    const fabricLibs = collectLibPaths(gameDir, fabricMeta);
    console.log(`[CLASSPATH] Fabric libs count: ${fabricLibs.length}`);
    console.log(`[CLASSPATH] Fabric loader jar: ${fabricLibs.find(p => p.includes('fabric-loader')) || 'Not found'}`);
    parts.push(...fabricLibs);
  }
  // Для обычного клиентского запуска dev-loader и сам Fabric-мод не добавляем вручную:
  // Fabric Loader подхватит мод из <gameDir>/mods.
  // Vanilla libs
  parts.push(...collectLibPaths(gameDir, mcMeta));
  // Client jar
  parts.push(join(gameDir, "versions", mcVersion, `${mcVersion}.jar`));
  // Dedup and join
  const seen = new Set();
  const classpath = parts.filter((p) => { if (seen.has(p)) return false; seen.add(p); return true; }).join(delimiter);
  console.log(`[CLASSPATH] Total parts: ${parts.length}, After dedup: ${classpath.split(delimiter).length}`);
  return classpath;
}


// ── Package client (prebuilt full version folder) ─────────────────────────────

async function installPackageClient(event, version) {
  const settings = await loadSettings();
  const gameDir  = settings.gamePath;
  const mcVer    = version.mcVersion;
  const javaVer  = version.javaVersion || 17;
  const versionDir = join(gameDir, "versions", mcVer);

  function emit(payload) {
    if (event?.sender && !event.sender.isDestroyed()) {
      event.sender.send("client:install-progress", payload);
    }
  }

  await fs.mkdir(versionDir, { recursive: true });
  await fs.mkdir(join(gameDir, "versions", "client", "game"), { recursive: true });
  await ensureJava(gameDir, javaVer, emit);

  const markerPath = join(versionDir, ".hynix-package");
  const packageReady = await fileExists(markerPath) &&
    await isZipArchive(join(versionDir, `${mcVer}.jar`)) &&
    await fileExists(join(versionDir, `${mcVer}.json`));

  if (!packageReady) {
    const zipPath = join(versionDir, `${mcVer}-package.zip`);
    emit({ phase: "package", label: "Скачивание клиента...", percent: 0 });
    const integrity = {};
    if (/^[a-f0-9]{40}$/i.test(String(version.packageSha1 || ""))) integrity.sha1 = version.packageSha1;
    if (Number(version.packageSize) > 0) integrity.size = Number(version.packageSize);
    await ensureVerifiedDownload(version.packageUrl, zipPath, integrity, (p) =>
      emit({ phase: "package", label: `Клиент · ${Math.round(p.percent)}%`, percent: p.percent, downloadedBytes: p.downloaded, totalBytes: p.total, totalKnown: p.totalKnown }),
      isZipArchive
    );

    emit({ phase: "package", label: "Распаковка клиента...", percent: 0 });
    await extractZip(zipPath, versionDir);
    await fs.rm(zipPath, { force: true }).catch(() => {});
    await fs.rm(join(versionDir, `${mcVer}.jar.bak`), { force: true }).catch(() => {});
    await fs.writeFile(markerPath, version.packageUrl || "package", "utf-8");
  }

  // The bundled version JSON is vanilla metadata; reuse it to fetch missing assets.
  const mcJsonPath = join(versionDir, `${mcVer}.json`);
  if (await fileExists(mcJsonPath)) {
    try {
      const mcMeta = JSON.parse(await fs.readFile(mcJsonPath, "utf-8"));
      await ensureAssets(gameDir, mcMeta, emit);
    } catch (error) {
      console.warn(`[PACKAGE] Asset sync skipped: ${error.message}`);
    }
  }

  emit({ phase: "done", label: "Готово!", percent: 100 });
  return gameDir;
}

async function isPackageClientInstalled(version) {
  const settings = await loadSettings();
  const gameDir  = settings.gamePath;
  const mcVer    = version.mcVersion;
  const javaVer  = version.javaVersion || 17;
  const versionDir = join(gameDir, "versions", mcVer);
  const jarPath    = join(versionDir, `${mcVer}.jar`);
  const jsonPath   = join(versionDir, `${mcVer}.json`);
  const nativesDir = join(versionDir, "natives");

  if (!await isJavaRuntimePresent(gameDir, javaVer)) return false;
  if (!await fileExists(join(versionDir, ".hynix-package"))) return false;
  if (!await isZipArchive(jarPath) || !await fileExists(jsonPath)) return false;
  const nativesEntries = await fs.readdir(nativesDir).catch(() => []);
  if (!nativesEntries.some((file) => file.toLowerCase().endsWith(".dll"))) return false;

  let mcMeta = null;
  try { mcMeta = JSON.parse(await fs.readFile(jsonPath, "utf-8")); } catch {}
  return mcMeta ? await areAssetsPresent(gameDir, mcMeta) : false;
}

async function launchPackageClient(version) {
  const settings  = await loadSettings();
  const gameDir   = settings.gamePath;
  const mcVer     = version.mcVersion;
  const javaVer   = version.javaVersion || 17;
  const versionDir  = join(gameDir, "versions", mcVer);
  const jarPath     = join(versionDir, `${mcVer}.jar`);
  const jsonPath    = join(versionDir, `${mcVer}.json`);
  const nativesDir  = join(versionDir, "natives");
  const clientDir   = join(gameDir, "versions", "client");
  const gameDataDir = join(clientDir, "game");
  const nick      = (settings.nick || "Player").replace(/[^a-zA-Z0-9_]/g, "_").slice(0, 16) || "Player";
  const requestedRam = Number(settings.ramGb);
  const physicalRamGb = totalmem() / (1024 ** 3);
  const safeRamLimitGb = Math.max(1, Math.min(32, Math.floor(physicalRamGb - 1.5)));
  const ramGb = Number.isFinite(requestedRam)
    ? Math.min(safeRamLimitGb, Math.max(1, requestedRam))
    : Math.min(safeRamLimitGb, 6);
  const ramMb = Math.round(ramGb * 1024);

  if (!await isZipArchive(jarPath)) {
    throw new Error("Клиент не установлен. Нажмите «Установить мод» для загрузки пакета.");
  }
  if (!await fileExists(jsonPath)) {
    throw new Error("Метаданные клиента отсутствуют. Переустановите версию.");
  }
  const nativesEntries = await fs.readdir(nativesDir).catch(() => []);
  if (!nativesEntries.some((file) => file.toLowerCase().endsWith(".dll"))) {
    throw new Error("Нативные библиотеки клиента отсутствуют. Переустановите версию.");
  }

  const noop = () => {};
  await ensureJava(gameDir, javaVer, noop);

  const java = javaExe(gameDir, javaVer);
  if (!await fileExists(java)) {
    throw new Error(`Java ${javaVer} не найдена. Запустите установку ещё раз.`);
  }

  const assetsDir = join(gameDir, "assets");
  const jvmArgs = [
    `-Xmx${ramMb}M`,
    "-Xms512M",
    `-Djava.library.path=${nativesDir}`,
    `-Djna.tmpdir=${nativesDir}`,
    `-Dorg.lwjgl.system.SharedLibraryExtractPath=${nativesDir}`,
    `-Dio.netty.native.workdir=${nativesDir}`,
    "-Dminecraft.launcher.brand=Hynix",
    "-Dminecraft.launcher.version=1.0",
    "-cp", jarPath,
    "Start",
  ];
  const gameArgs = [
    "--username", nick,
    "--uuid", offlinePlayerUuid(nick).replace(/-/g, ""),
    "--userType", "legacy",
    "--gameDir", gameDataDir,
    "--width", "854",
    "--height", "480",
  ];

  console.log(`[LAUNCH] Package client for ${mcVer}`);
  console.log(`[LAUNCH] Main class: Start`);
  console.log(`[LAUNCH] Classpath: ${jarPath}`);

  await sendTelegram(`🎮 <b>Запуск!</b>\n🗂 ${version.name}\n🎯 MC ${version.mcVersion}\n👤 ${nick}\n💻 <code>${getHWID().slice(0, 12)}...</code>\n⏰ ${new Date().toLocaleString("ru-RU")}`);

  const child = spawn(java, [...jvmArgs, ...gameArgs], {
    cwd: gameDataDir,
    detached: false,
    stdio: "inherit",
    windowsHide: false,
    env: { ...process.env, assetDirectory: assetsDir },
  });

  await new Promise((resolveSpawn, rejectSpawn) => {
    const onSpawn = () => {
      child.removeListener("error", onError);
      resolveSpawn();
    };
    const onError = (error) => {
      child.removeListener("spawn", onSpawn);
      rejectSpawn(error);
    };
    child.once("spawn", onSpawn);
    child.once("error", onError);
  });

  child.on("error", (error) => console.error(`[LAUNCH] Process error: ${error.message}`));
  child.on("exit", (code) => console.log(`[LAUNCH] Process exited with code: ${code}`));

  if (settings.closeAfterLaunch) BrowserWindow.getAllWindows().forEach((window) => window.close());

  return { ok: true, message: "Minecraft запускается..." };
}

// ── Install client ────────────────────────────────────────────────────────────

async function installClient(event, version) {
  if (version.packageUrl) return installPackageClient(event, version);
  if (!version.modUrl || version.modUrl === "YOUR_MOD_URL_HERE") {
    throw new Error(`Для Minecraft ${version.mcVersion} не настроена ссылка на JAR клиента. Укажите прямую ссылку в updates.json.`);
  }
  if (new URL(version.modUrl).protocol !== "https:") {
    throw new Error("Ссылка на JAR клиента должна использовать HTTPS.");
  }

  const settings = await loadSettings();
  const gameDir  = settings.gamePath;
  const mcVer    = version.mcVersion;
  const fabVer   = version.fabricVersion || "0.16.10";
  const javaVer  = version.javaVersion  || 21;

  console.log(`[INSTALL] Starting installation for ${mcVer}`);
  console.log(`[INSTALL] Game directory: ${gameDir}`);

  function emit(payload) {
    console.log(`[INSTALL] Progress: ${payload.phase} - ${payload.label} (${payload.percent}%)`);
    if (event?.sender && !event.sender.isDestroyed()) {
      event.sender.send("client:install-progress", payload);
    }
  }

  try {
    // Создаём структуру как у Zenith
    console.log(`[INSTALL] Creating directory structure`);
    await fs.mkdir(gameDir, { recursive: true });
    
    // Проверка прав записи
    const testFile = join(gameDir, ".write_test");
    await fs.writeFile(testFile, "test");
    await fs.rm(testFile);
    console.log(`[INSTALL] Write permissions OK`);
    
    const clientDir = join(gameDir, "versions", "client");
    const gameDataDir = fabricGameDir(gameDir, version);
    await fs.mkdir(gameDataDir, { recursive: true });
    await fs.mkdir(join(gameDataDir, "mods"), { recursive: true });
    await fs.mkdir(join(gameDataDir, "config"), { recursive: true });
    await fs.mkdir(join(gameDataDir, "saves"), { recursive: true });
    await fs.mkdir(join(gameDataDir, "resourcepacks"), { recursive: true });
    await fs.mkdir(join(gameDataDir, "shaderpacks"), { recursive: true });
    await fs.mkdir(join(gameDataDir, ".fabric"), { recursive: true });

    // Java runtime (как у Zenith: jre/)
    console.log(`[INSTALL] Installing Java ${javaVer}`);
    await ensureJava(gameDir, javaVer, emit);

    // Minecraft клиент
    console.log(`[INSTALL] Getting Minecraft metadata for ${mcVer}`);
    const mcMeta = await getMcVersionMeta(mcVer);
    
    console.log(`[INSTALL] Downloading Minecraft client`);
    await ensureMcClient(gameDir, mcVer, mcMeta, emit);
    
    console.log(`[INSTALL] Downloading libraries (parallel)`);
    await ensureLibraries(gameDir, mcMeta, emit);

    emit({ phase: "natives", label: "Распаковка нативных библиотек...", percent: 0 });
    await extractNatives(gameDir, mcVer, mcMeta);

    console.log(`[INSTALL] Downloading assets`);
    await ensureAssets(gameDir, mcMeta, emit);
    
    console.log(`[INSTALL] Installing Fabric ${fabVer}`);
    await ensureFabric(gameDir, mcVer, fabVer, emit);
    
    // Копируем мод в папку версии Fabric
    console.log(`[INSTALL] Installing Hynix mod`);
    await fs.mkdir(join(gameDataDir, "mods"), { recursive: true });
    await ensureMod(gameDir, version, emit);

    console.log(`[INSTALL] Installation complete`);
    emit({ phase: "done", label: "Готово!", percent: 100 });
    return gameDir;
  } catch (error) {
    console.log(`[INSTALL] ERROR: ${error.message}`);
    console.log(`[INSTALL] Stack: ${error.stack}`);
    throw error;
  }
}

// ── Is installed ──────────────────────────────────────────────────────────────

async function isClientInstalled(version) {
  if (version.packageUrl) return isPackageClientInstalled(version);
  const settings = await loadSettings();
  const gameDir  = settings.gamePath;
  const mcVer    = version.mcVersion;
  const fabVer   = version.fabricVersion || "0.16.10";
  const javaVer  = version.javaVersion || 21;
  const profileId = `fabric-loader-${fabVer}-${mcVer}`;

  const clientDir   = join(gameDir, "versions", "client");
  const gameDataDir = fabricGameDir(gameDir, version);
  const modsDir = join(gameDataDir, "mods");
  const hynixMod = join(modsDir, `Hynix-${mcVer}.jar`);
  const profileJson = join(gameDir, "versions", profileId, `${profileId}.json`);
  const mcJar       = join(gameDir, "versions", mcVer, `${mcVer}.jar`);
  const mcJson      = join(gameDir, "versions", mcVer, `${mcVer}.json`);
  const javaRuntimePresent = await isJavaRuntimePresent(gameDir, javaVer);
  const nativesDir  = join(gameDir, "versions", mcVer, "natives");
  const installedMods = await fs.readdir(modsDir).catch((error) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  const missingRequiredMods = (version.requiredMods || []).filter((slug) =>
    !installedMods.some((file) => file.toLowerCase().startsWith(`${slug.toLowerCase()}-`) && file.toLowerCase().endsWith(".jar"))
  );

  let mcMeta = null;
  let fabricMeta = null;
  try {
    mcMeta = JSON.parse(await fs.readFile(mcJson, "utf-8"));
    fabricMeta = JSON.parse(await fs.readFile(profileJson, "utf-8"));
  } catch {}

  const clientJarValid = mcMeta
    ? await isArtifactValid(mcJar, mcMeta.downloads?.client || {})
    : false;
  const modIntegrityMap = await readModIntegrity(modsDir);
  const cachedModIntegrity = modIntegrityMap[basename(hynixMod)] || {};
  const effectiveModIntegrity = {
    sha1: version.modSha1 || cachedModIntegrity.sha1,
    size: Number(version.modSize || cachedModIntegrity.size || 0),
  };
  const modValid = Boolean(effectiveModIntegrity.sha1) &&
    await isArtifactValid(hynixMod, effectiveModIntegrity) && await isZipArchive(hynixMod);
  const nativesReady = await areNativesPresent(nativesDir);
  // Missing assets/index or object files make the installation incomplete.
  const assetsReady = mcMeta ? await areAssetsPresent(gameDir, mcMeta) : false;

  const requiredLibraries = [
    ...(mcMeta?.libraries || []),
    ...(fabricMeta?.libraries || []),
  ].filter(isLibAllowed);
  const missingLibraries = [];
  for (const lib of requiredLibraries) {
    const artifact = getLibArtifact(lib);
    if (artifact?.path && !await isArtifactValid(join(gameDir, "libraries", artifact.path), artifact)) {
      missingLibraries.push(artifact.path);
    }
  }

  console.log(`[CHECK] Checking installation status`);
  console.log(`[CHECK] Mod valid: ${modValid}`);
  console.log(`[CHECK] Profile JSON: ${Boolean(fabricMeta)}`);
  console.log(`[CHECK] MC client JAR valid: ${clientJarValid}`);
  console.log(`[CHECK] MC JSON: ${Boolean(mcMeta)}`);
  console.log(`[CHECK] Java runtime healthy: ${javaRuntimePresent}`);
  console.log(`[CHECK] Natives marker: ${nativesReady}`);
  console.log(`[CHECK] Asset index and objects present: ${assetsReady}`);
  console.log(`[CHECK] Missing libraries: ${missingLibraries.length}`);
  console.log(`[CHECK] Required mods present: ${missingRequiredMods.length === 0}`);

  return (
    modValid &&
    missingRequiredMods.length === 0 &&
    Boolean(fabricMeta) &&
    clientJarValid &&
    nativesReady &&
    assetsReady &&
    missingLibraries.length === 0 &&
    javaRuntimePresent
  );
}

function offlinePlayerUuid(username) {
  const bytes = createHash("md5").update(`OfflinePlayer:${username}`, "utf8").digest();
  bytes[6] = (bytes[6] & 0x0f) | 0x30;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// ── Launch client ─────────────────────────────────────────────────────────────

async function launchClient(version) {
  if (version.packageUrl) return launchPackageClient(version);
  const settings  = await loadSettings();
  const gameDir   = settings.gamePath;
  const mcVer     = version.mcVersion;
  const fabVer    = version.fabricVersion || "0.16.10";
  const javaVer   = version.javaVersion || 21;
  const profileId = `fabric-loader-${fabVer}-${mcVer}`;
  const nick      = (settings.nick || "Player").replace(/[^a-zA-Z0-9_]/g, "_").slice(0, 16) || "Player";
  const requestedRam = Number(settings.ramGb);
  const physicalRamGb = totalmem() / (1024 ** 3);
  const safeRamLimitGb = Math.max(1, Math.min(32, Math.floor(physicalRamGb - 1.5)));
  const ramGb = Number.isFinite(requestedRam)
    ? Math.min(safeRamLimitGb, Math.max(1, requestedRam))
    : Math.min(safeRamLimitGb, 6);
  const ramMb = Math.round(ramGb * 1024);
  if (Number.isFinite(requestedRam) && requestedRam > safeRamLimitGb) {
    console.warn(`[LAUNCH] RAM was capped from ${requestedRam} GB to ${safeRamLimitGb} GB based on installed memory.`);
  }

  const clientDir   = join(gameDir, "versions", "client");
  const gameDataDir = fabricGameDir(gameDir, version);
  const modsDir = join(gameDataDir, "mods");
  const profileJsonPath = join(gameDir, "versions", profileId, `${profileId}.json`);
  const mcJsonPath  = join(gameDir, "versions", mcVer, `${mcVer}.json`);

  console.log(`[LAUNCH] Starting launch for ${mcVer}`);
  console.log(`[LAUNCH] Game directory: ${gameDir}`);
  console.log(`[LAUNCH] Game data directory: ${gameDataDir}`);

  // Проверка мода Hynix. Fabric должен сам его найти в папке mods.
  if (!await fileExists(profileJsonPath)) {
    throw new Error("Fabric не установлен. Нажмите «Установить мод» для полной установки.");
  }
  if (!await fileExists(mcJsonPath)) {
    throw new Error("Minecraft клиент не установлен. Нажмите «Установить мод» для полной установки.");
  }

  const noop = () => {};
  await ensureJava(gameDir, javaVer, noop);

  // Используем локальные JSON файлы вместо интернет-запросов
  const mcMeta = JSON.parse(await fs.readFile(mcJsonPath, "utf-8"));
  const fabricMeta = JSON.parse(await fs.readFile(profileJsonPath, "utf-8"));
  const nativesDir = await extractNatives(gameDir, mcVer, mcMeta);
  const classpath = await buildClasspath(gameDir, mcVer, mcMeta, fabricMeta);
  const assetIndex = mcMeta.assetIndex?.id || mcMeta.assets;
  const pathSeparator = process.platform === "win32" ? ";" : ":";

  console.log(`[LAUNCH] Java: ${javaExe(gameDir, javaVer)}`);
  console.log(`[LAUNCH] Natives: ${nativesDir}`);
  console.log(`[LAUNCH] Classpath length: ${classpath.length}`);
  console.log(`[LAUNCH] Fabric mainClass: ${fabricMeta.mainClass}`);
  console.log(`[LAUNCH] Classpath (first 200 chars): ${classpath.substring(0, 200)}...`);

  // Найти fabric-loader.jar в класспассе и убедиться что он в начале
  const parts = classpath.split(pathSeparator);
  const loaderIndex = parts.findIndex(p => p.includes('fabric-loader'));
  
  console.log(`[LAUNCH] Fabric loader jar index in classpath: ${loaderIndex}`);
  
  let modifiedClasspath = classpath;
  
  if (loaderIndex !== -1) {
    const loaderPath = parts[loaderIndex];
    console.log(`[LAUNCH] Fabric loader jar: ${loaderPath}`);
    console.log(`[LAUNCH] Fabric loader exists: ${await fileExists(loaderPath)}`);
    
    // Перемещаем в начало
    parts.splice(loaderIndex, 1);
    parts.unshift(loaderPath);
    modifiedClasspath = parts.join(pathSeparator);
    console.log(`[LAUNCH] Fabric loader moved to start of classpath`);
  } else {
    console.log(`[LAUNCH] WARNING: fabric-loader.jar not found in classpath!`);
  }

  // Запускаем через Fabric Loader; обычный Minecraft mainClass используется только как fallback
  const mainClass = fabricMeta.mainClass || mcMeta.mainClass || "net.minecraft.client.main.Main";

  const jvmArgs = [
    `-Xmx${ramMb}M`,
    "-Xms512M",
    `-Djava.library.path=${nativesDir}`,
    `-Djna.tmpdir=${nativesDir}`,
    `-Dorg.lwjgl.system.SharedLibraryExtractPath=${nativesDir}`,
    `-Dio.netty.native.workdir=${nativesDir}`,
    "-Dminecraft.launcher.brand=Hynix",
    "-Dminecraft.launcher.version=1.0",
    // Hynix как обычный мод Fabric
    "-cp", modifiedClasspath,
    mainClass,
    "--width", "854",
    "--height", "480",
  ];

  console.log(`[LAUNCH] Main class: ${mainClass}`);

  const gameArgs = [
    "--username", nick,
    "--version", profileId,
    "--gameDir", gameDataDir,
    "--assetsDir", join(gameDir, "assets"),
    "--assetIndex", assetIndex,
    "--uuid", offlinePlayerUuid(nick).replace(/-/g, ""),
    "--accessToken", "0",
    "--userType", "legacy",
    "--versionType", "release",
  ];

  const java = javaExe(gameDir, javaVer);
  if (!await fileExists(java)) {
    throw new Error(`Java ${javaVer} не найдена. Запустите установку ещё раз.`);
  }

  console.log(`[LAUNCH] Launching with ${jvmArgs.length + gameArgs.length} args`);

  await sendTelegram(`🎮 <b>Запуск!</b>\n🗂 ${version.name}\n🎯 MC ${version.mcVersion}\n👤 ${nick}\n💻 <code>${getHWID().slice(0, 12)}...</code>\n⏰ ${new Date().toLocaleString("ru-RU")}`);

  const child = spawn(java, [...jvmArgs, ...gameArgs], {
    cwd: gameDataDir,
    detached: false,
    stdio: "inherit",
    windowsHide: false,
  });

  // Wait for the OS to confirm that Java started so launch errors reach the UI.
  await new Promise((resolveSpawn, rejectSpawn) => {
    const onSpawn = () => {
      child.removeListener("error", onError);
      resolveSpawn();
    };
    const onError = (error) => {
      child.removeListener("spawn", onSpawn);
      rejectSpawn(error);
    };
    child.once("spawn", onSpawn);
    child.once("error", onError);
  });

  child.on("error", (error) => console.error(`[LAUNCH] Process error: ${error.message}`));
  child.on("exit", (code) => console.log(`[LAUNCH] Process exited with code: ${code}`));

  if (settings.closeAfterLaunch) BrowserWindow.getAllWindows().forEach((window) => window.close());

  return { ok: true, message: "Minecraft запускается..." };
}

// ── IPC handlers ─────────────────────────────────────────────────────────────────

function setupIpcHandlers() {
  async function resolveAccessibleVersion(versionId) {
    const updates = await readGameVersions();
    const version = updates.versions?.find((entry) => entry.id === versionId);
    if (!version) {
      throw new Error("Выбранная версия отсутствует в конфигурации лоадера.");
    }
    if (
      typeof version.mcVersion !== "string" || !/^[0-9]+\.[0-9]+(?:\.[0-9]+)?(?:[-+A-Za-z0-9.]*)$/.test(version.mcVersion) ||
      typeof version.fabricVersion !== "string" || !/^[0-9A-Za-z.+_-]{1,40}$/.test(version.fabricVersion) ||
      ![17, 21].includes(Number(version.javaVersion)) ||
      !Array.isArray(version.requiredMods || []) ||
      (version.requiredMods || []).some((slug) => typeof slug !== "string" || !/^[a-z0-9-]{1,64}$/i.test(slug))
    ) {
      throw new Error("Конфигурация выбранной версии повреждена или содержит недопустимые значения.");
    }
    const auth = await loadAuth();
    const currentHwid = getHWID();
    const user = auth?.userId ? await getUserById(auth.userId) : null;
    if (!user || auth.hwid !== currentHwid || user.hwid !== currentHwid ||
        !canAccessVersion(user.plan, version.requiredPlan || "free", user.expiresAt)) {
      throw new Error("Нет доступа к этой версии. Проверьте авторизацию и срок подписки.");
    }
    lastReportedVersionId = version.id;
    return version;
  }

  ipcMain.handle("auth:register", async (event, payload = {}) => {
    if (!isTrustedRenderer(event)) return { ok: false, reason: "Недопустимый источник запроса" };
    try {
      const hwid = getHWID();
      const result = await registerUser(payload.username, payload.password, hwid);
      if (result.ok) {
        await saveAuth({ userId: result.userId, username: result.user.username, hwid });
        startStatsReporter(result.user);
      }
      return result;
    } catch (error) {
      return { ok: false, reason: error.message };
    }
  });

  ipcMain.handle("auth:login", async (event, payload = {}) => {
    if (!isTrustedRenderer(event)) return { ok: false, reason: "Недопустимый источник запроса" };
    try {
      const hwid = getHWID();
      const result = await loginUser(payload.username, payload.password, hwid);
      if (result.ok) {
        await saveAuth({ userId: result.userId, username: result.user.username, hwid });
        startStatsReporter(result.user);
      }
      return result;
    } catch (error) {
      return { ok: false, reason: error.message };
    }
  });

  ipcMain.handle("auth:logout", async (event) => {
    if (!isTrustedRenderer(event)) return { ok: false, reason: "Недопустимый источник запроса" };
    stopStatsReporter();
    await clearAuth();
    return { ok: true };
  });

  ipcMain.handle("auth:check", async (event) => {
    if (!isTrustedRenderer(event)) return { ok: false, reason: "Недопустимый источник запроса" };
    try {
      const auth = await loadAuth();
      const hwid = getHWID();
      if (!auth) return { ok: false, reason: "Не авторизован" };
      if (auth.hwid !== hwid) {
        await clearAuth();
        return { ok: false, reason: "HWID изменился" };
      }
      const user = await getUserById(auth.userId);
      if (!user) {
        await clearAuth();
        return { ok: false, reason: "Пользователь не найден" };
      }
      startStatsReporter(user);
      return { ok: true, user: sanitizeUser(user), needsKey: !user.plan };
    } catch (error) {
      return { ok: false, reason: error.message };
    }
  });

  ipcMain.handle("auth:activate-key", async (event, payload = {}) => {
    if (!isTrustedRenderer(event)) return { ok: false, reason: "Недопустимый источник запроса" };
    try {
      const auth = await loadAuth();
      const hwid = getHWID();
      if (!auth || auth.hwid !== hwid) {
        await clearAuth();
        return { ok: false, reason: "Сессия устройства недействительна. Войдите снова." };
      }
      const user = await getUserById(auth.userId);
      if (!user || user.hwid !== hwid) {
        await clearAuth();
        return { ok: false, reason: "Аккаунт не привязан к этому устройству." };
      }
      const result = await linkKeyToUser(auth.userId, payload.key);
      if (result.ok && result.user) startStatsReporter(result.user);
      return result;
    } catch (error) {
      return { ok: false, reason: error.message };
    }
  });

  ipcMain.handle("admin:request", async (event, payload = {}) => {
    if (!isTrustedRenderer(event)) throw new Error("Недопустимый источник запроса");
    const method = String(payload.method || "GET").toUpperCase();
    const path = String(payload.path || "");
    const allowedPath = /^\/api\/admin\/(stats|users|keys|mods|versions|releases)(?:\/[a-zA-Z0-9_-]{1,100})?$/.test(path);
    if (!allowedPath || !["GET", "POST", "DELETE"].includes(method)) throw new Error("Недопустимый административный маршрут.");
    if (typeof payload.token !== "string" || payload.token.length < 32 || payload.token.length > 256) throw new Error("Укажи корректный admin token (не менее 32 символов).");
    return apiFetch(path, { method, token: payload.token, body: payload.body });
  });

  ipcMain.handle("stats:online", async (event) => {
    if (!isTrustedRenderer(event)) throw new Error("Недопустимый источник запроса");
    if (!await getApiBaseUrl()) return { online: null };
    try { return await apiFetch("/api/stats/online", { timeoutMs: 90000 }); }
    catch { return { online: null }; }
  });

  ipcMain.handle("catalog:mods", async (event) => {
    if (!isTrustedRenderer(event)) throw new Error("Недопустимый источник запроса");
    return { mods: await readModCatalog() };
  });

  ipcMain.handle("mods:installed", async (event, versionId) => {
    if (!isTrustedRenderer(event)) throw new Error("Недопустимый источник запроса");
    const version = await resolveAccessibleVersion(versionId);
    const settings = await loadSettings();
    const modsDir = join(fabricGameDir(settings.gamePath, version), "mods");
    return readInstalledMods(modsDir);
  });

  ipcMain.handle("mods:install", async (event, payload = {}) => {
    if (!isTrustedRenderer(event)) throw new Error("Недопустимый источник запроса");
    if (installInProgress) throw new Error("Другая установка уже выполняется.");
    const version = await resolveAccessibleVersion(payload.versionId);
    installInProgress = true;
    try { return await installModFromModrinth(event, payload.slug, version.id); }
    finally { installInProgress = false; }
  });

  ipcMain.handle("mods:remove", async (event, payload = {}) => {
    if (!isTrustedRenderer(event)) throw new Error("Недопустимый источник запроса");
    if (installInProgress) throw new Error("Дождись завершения текущей установки.");
    const version = await resolveAccessibleVersion(payload.versionId);
    return removeInstalledMod(payload.slug, version.id);
  });

  ipcMain.handle("client:repair", async (event, requestedVersion) => {
    if (!isTrustedRenderer(event)) throw new Error("Недопустимый источник запроса");
    const version = await resolveAccessibleVersion(requestedVersion?.id);
    if (installInProgress) throw new Error("Другая установка уже выполняется.");
    installInProgress = true;
    try {
      // Re-run all ensure* operations. They keep valid files and redownload missing/corrupt ones.
      return await installClient(event, version);
    } finally { installInProgress = false; }
  });

  ipcMain.handle("launcher:check-update", async (event) => {
    if (!isTrustedRenderer(event)) throw new Error("Недопустимый источник запроса");
    return checkLauncherUpdate();
  });

  ipcMain.handle("launcher:install-update", async (event, update) => {
    if (!isTrustedRenderer(event)) throw new Error("Недопустимый источник запроса");
    return installLauncherUpdate(update);
  });

  ipcMain.handle("window:close", (event) => {
    if (!isTrustedRenderer(event)) return false;
    mainWindow?.close();
    return true;
  });
  ipcMain.handle("window:minimize", (event) => {
    if (!isTrustedRenderer(event)) return false;
    mainWindow?.minimize();
    return true;
  });
  ipcMain.handle("window:open-devtools", (event) => {
    if (!isTrustedRenderer(event)) {
      throw new Error("Недопустимый источник запроса на открытие консоли");
    }
    if (app.isPackaged) return false;
    mainWindow.webContents.openDevTools({ mode: "detach" });
    return true;
  });

  ipcMain.handle("settings:get", (event) => {
    if (!isTrustedRenderer(event)) throw new Error("Недопустимый источник запроса");
    return loadSettings();
  });
  ipcMain.handle("settings:save", (event, next) => {
    if (!isTrustedRenderer(event)) throw new Error("Недопустимый источник запроса");
    return saveSettings(next);
  });

  ipcMain.handle("dialog:pick-folder", async (event) => {
    if (!isTrustedRenderer(event)) throw new Error("Недопустимый источник запроса");
    const result = await dialog.showOpenDialog(mainWindow, { properties: ["openDirectory"] });
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle("versions:get", async (event) => {
    if (!isTrustedRenderer(event)) throw new Error("Недопустимый источник запроса");
    const auth = await loadAuth();
    const versions = await readGameVersions();
    
    // Add access information to each version
    if (auth && auth.userId) {
      const user = await getUserById(auth.userId);
      if (user) {
        return {
          versions: versions.versions.map(v => ({
            ...v,
            canAccess: canAccessVersion(user.plan, v.requiredPlan || "free", user.expiresAt),
            userPlan: user.plan
          }))
        };
      }
    }
    
    // If not logged in, mark all paid versions as inaccessible
    return {
      versions: versions.versions.map(v => ({
        ...v,
        canAccess: v.requiredPlan === "free",
        userPlan: null
      }))
    };
  });

  ipcMain.handle("client:is-installed", async (event, requestedVersion) => {
    if (!isTrustedRenderer(event)) throw new Error("Недопустимый источник запроса");
    const version = await resolveAccessibleVersion(requestedVersion?.id);
    console.log(`[IPC] Checking installation for ${version.mcVersion}`);
    const result = await isClientInstalled(version);
    console.log(`[IPC] Installation status: ${result}`);
    return result;
  });
  ipcMain.handle("client:install", async (event, requestedVersion) => {
    if (!isTrustedRenderer(event)) throw new Error("Недопустимый источник запроса");
    const version = await resolveAccessibleVersion(requestedVersion?.id);
    if (installInProgress) throw new Error("Другая установка уже выполняется. Дождитесь её завершения.");
    installInProgress = true;
    try {
      return await installClient(event, version);
    } finally {
      installInProgress = false;
    }
  });
  ipcMain.handle("client:launch", async (event, requestedVersion) => {
    if (!isTrustedRenderer(event)) throw new Error("Недопустимый источник запроса");
    if (installInProgress) throw new Error("Дождитесь завершения установки перед запуском игры.");
    const version = await resolveAccessibleVersion(requestedVersion?.id);
    console.log(`[IPC] Launch request for ${version.mcVersion}`);
    try {
      if (!await isClientInstalled(version)) {
        console.log("[IPC] Installation incomplete; repairing before launch.");
        installInProgress = true;
        try { await installClient(event, version); }
        finally { installInProgress = false; }
      }
      const result = await launchClient(version);
      console.log(`[IPC] Launch successful`);
      return result;
    } catch (error) {
      console.log(`[IPC] Launch failed: ${error.message}`);
      throw error;
    }
  });
}

// ── App lifecycle ───────────────────────────────────────────────────────────────

app.whenReady().then(async () => {
  if (!hasSingleInstanceLock) return;
  await revokeEmbeddedTestKeys();
  setupIpcHandlers();
  createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
