import { useMemo, useState } from "react";
import { Activity, Boxes, Check, ChevronRight, CloudUpload, Gamepad2, KeyRound, Loader2, Package, Plus, RefreshCw, ShieldCheck, Trash2, Users, X } from "lucide-react";

const inputClass = "w-full rounded-[9px] border border-white/[0.08] bg-black/25 px-3 py-2.5 text-[12px] text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-[var(--accent)]";
const buttonClass = "inline-flex items-center justify-center gap-2 rounded-[9px] border border-white/[0.09] bg-white/[0.06] px-3 py-2 text-[11px] font-semibold text-zinc-200 transition hover:bg-white/[0.1] disabled:cursor-not-allowed disabled:opacity-50";

function Field({ label, ...props }) {
  return <label className="block space-y-1.5"><span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">{label}</span><input className={inputClass} {...props} /></label>;
}
function Panel({ title, children, action }) {
  return <section className="rounded-[12px] border border-white/[0.07] bg-white/[0.025] p-4"><div className="mb-3 flex items-center justify-between"><h3 className="text-[12px] font-bold text-zinc-100">{title}</h3>{action}</div>{children}</section>;
}
function Notice({ children, error }) {
  if (!children) return null;
  return <p className={`rounded-[9px] border px-3 py-2 text-[11px] ${error ? "border-rose-400/20 bg-rose-400/[0.06] text-rose-300" : "border-emerald-400/20 bg-emerald-400/[0.06] text-emerald-300"}`}>{children}</p>;
}

export default function AdminPage({ apiBaseUrl, adminToken, onSaveApiBaseUrl, onSaveAdminToken, onClose }) {
  const [apiUrl, setApiUrl] = useState(apiBaseUrl || "");
  const [token, setToken] = useState(adminToken || "");
  const [rememberToken, setRememberToken] = useState(Boolean(adminToken));
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("overview");
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [mods, setMods] = useState([]);
  const [versions, setVersions] = useState([]);
  const [releases, setReleases] = useState([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [modForm, setModForm] = useState({ id: "", projectId: "", name: "", category: "Производительность", description: "", enabled: true });
  const [versionForm, setVersionForm] = useState({ id: "", name: "", mcVersion: "", fabricVersion: "0.16.10", javaVersion: "21", modUrl: "", modSha1: "", modSize: "", requiredPlan: "free", status: "online", requiredModsCsv: "", description: "" });
  const [releaseForm, setReleaseForm] = useState({ version: "", downloadUrl: "", sha256: "", notes: "", platform: "win32", arch: "x64", mandatory: false, published: true });

  const request = async (method, path, body) => window.hynixApi.adminRequest({ method, path, body, token });
  const refresh = async () => {
    setError("");
    const [s, m, v, r, u] = await Promise.all([
      request("GET", "/api/admin/stats"), request("GET", "/api/admin/mods"),
      request("GET", "/api/admin/versions"), request("GET", "/api/admin/releases"),
      request("GET", "/api/admin/users"),
    ]);
    setStats(s); setMods(m.mods || []); setVersions(v.versions || []); setReleases(r.releases || []); setUsers(u.users || []);
    setConnected(true);
  };
  const connect = async (event) => {
    event?.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      await onSaveApiBaseUrl(apiUrl.trim());
      if (rememberToken) await onSaveAdminToken?.(token.trim());
      else if (adminToken) await onSaveAdminToken?.("");
      await refresh();
      setMessage("Подключение к серверу администратора успешно.");
    } catch (e) { setConnected(false); setError(e.message || "Не удалось подключиться."); }
    finally { setBusy(false); }
  };
  const runAction = async (action, successText) => {
    setBusy(true); setError(""); setMessage("");
    try { await action(); await refresh(); setMessage(successText); }
    catch (e) { setError(e.message || "Операция не выполнена."); }
    finally { setBusy(false); }
  };
  const tabs = useMemo(() => [
    ["overview", "Обзор", Activity], ["users", "Пользователи", Users], ["mods", "Моды", Package], ["versions", "Minecraft", Gamepad2], ["releases", "Обновления", CloudUpload],
  ], []);

  const fmtPlay = (seconds) => {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60);
    return h ? `${h}ч ${m}м` : `${m}м`;
  };
  const userDaysLeft = (expiresAt) => {
    if (!expiresAt) return null;
    const diff = Date.parse(expiresAt) - Date.now();
    if (!Number.isFinite(diff)) return null;
    return diff <= 0 ? "истекла" : `${Math.ceil(diff / 86400000)} дн.`;
  };
  const isOnline = (lastSeen) => lastSeen && (Date.now() - Date.parse(lastSeen)) < 5 * 60 * 1000;
  const fmtLastSeen = (lastSeen) => {
    if (!lastSeen) return "никогда";
    const diff = Date.now() - Date.parse(lastSeen);
    if (!Number.isFinite(diff)) return "—";
    if (diff < 60_000) return "только что";
    if (diff < 3600_000) return `${Math.floor(diff / 60_000)} мин назад`;
    if (diff < 86400_000) return `${Math.floor(diff / 3600_000)} ч назад`;
    return new Date(lastSeen).toLocaleDateString("ru-RU");
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#111114]/[.98]">
      <div className="drag-region flex h-12 flex-shrink-0 items-center justify-between border-b border-white/[0.07] px-5">
        <div className="flex items-center gap-2 text-[13px] font-bold text-zinc-100"><ShieldCheck size={15} className="text-[var(--accent)]"/> Hynix · Панель администратора</div>
        <button onClick={onClose} className="no-drag flex h-7 w-7 items-center justify-center rounded-[7px] text-zinc-500 hover:bg-white/[0.08] hover:text-white"><X size={14}/></button>
      </div>
      <div className="no-drag flex-1 overflow-y-auto custom-scroll p-4">
        <div className="mx-auto max-w-[850px] space-y-3">
          <Panel title="Подключение к серверу">
            <form onSubmit={connect} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <Field label="API URL" value={apiUrl} onChange={e => setApiUrl(e.target.value)} placeholder="https://api.example.com" />
              <Field label="Admin token" type="password" autoComplete="off" value={token} onChange={e => setToken(e.target.value)} placeholder="Минимум 32 символа" />
              <button disabled={busy || !apiUrl.trim() || token.length < 32} className={`${buttonClass} h-[38px]`}><ShieldCheck size={13}/>{busy ? "Подключение…" : connected ? "Переподключить" : "Подключиться"}</button>
            </form>
            <label className="mt-2 flex items-center gap-2 text-[10px] text-zinc-500"><input type="checkbox" checked={rememberToken} onChange={e => setRememberToken(e.target.checked)}/>Запомнить токен на этом устройстве (хранится локально, не отправляется никуда кроме API)</label>
            <div className="mt-2 flex items-center gap-2 text-[10px] text-zinc-600"><span className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-emerald-400" : "bg-zinc-600"}`}/>{connected ? `Подключено · ${apiUrl}` : rememberToken ? "Токен будет сохранён в локальных настройках этого устройства." : "Токен хранится только в памяти окна и не записывается в настройки."}</div>
          </Panel>
          <Notice error>{error}</Notice><Notice>{message}</Notice>
          {!connected ? <div className="rounded-[12px] border border-dashed border-white/[0.09] py-12 text-center"><KeyRound size={22} className="mx-auto mb-2 text-zinc-600"/><p className="text-[12px] font-semibold text-zinc-300">Нужна авторизация администратора</p><p className="mt-1 text-[10px] text-zinc-600">Укажи URL API и секретный токен сервера.</p></div> : <>
            <div className="flex flex-wrap gap-1.5">{tabs.map(([id, label, Icon]) => <button key={id} onClick={() => setTab(id)} className={`inline-flex items-center gap-2 rounded-[9px] border px-3 py-2 text-[11px] font-semibold ${tab === id ? "border-[var(--accent)]/40 bg-[var(--accent-soft)] text-white" : "border-white/[0.07] bg-white/[0.025] text-zinc-500 hover:text-zinc-200"}`}><Icon size={13}/>{label}</button>)}<button onClick={() => runAction(refresh, "Данные обновлены.")} className={`${buttonClass} ml-auto`}><RefreshCw size={12}/>Обновить</button></div>
            {tab === "overview" && <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[["Моды", stats?.mods], ["Версии Minecraft", stats?.game_versions], ["Релизы", stats?.releases], ["Опубликовано", stats?.publishedReleases]].map(([label, value]) => <div key={label} className="rounded-[11px] border border-white/[0.07] bg-white/[0.025] p-3"><p className="text-[9px] uppercase tracking-wider text-zinc-600">{label}</p><p className="mt-1 text-[22px] font-black text-zinc-100">{value ?? "—"}</p></div>)}</div>
              <Panel title="Быстрые действия"><div className="grid grid-cols-1 gap-2 sm:grid-cols-3"><button className={buttonClass} onClick={() => setTab("mods")}><Package size={13}/>Каталог модов</button><button className={buttonClass} onClick={() => setTab("versions")}><Gamepad2 size={13}/>Версии Minecraft</button><button className={buttonClass} onClick={() => setTab("releases")}><CloudUpload size={13}/>Новый релиз</button></div></Panel>
              <p className="text-[10px] leading-relaxed text-zinc-600">Панель управляет серверным каталогом. Изменения видны клиентам после следующего обновления каталога. Для публикации лаунчера сначала загрузи NSIS Setup-файл на HTTPS-хостинг и укажи точный SHA-256.</p>
            </>}
            {tab === "users" && <Panel title={`Пользователи · ${users.length}`} action={<span className="text-[9px] text-zinc-600">онлайн = активность за последние 5 мин</span>}><div className="space-y-1.5">{users.map(u => <div key={u.hwid_hash} className="flex items-center gap-2 rounded-[9px] bg-black/20 px-3 py-2"><span className={`h-2 w-2 flex-shrink-0 rounded-full ${isOnline(u.last_seen) ? "bg-emerald-400" : "bg-zinc-700"}`}/><div className="min-w-0 flex-1"><p className="truncate text-[11px] font-semibold text-zinc-200">{u.uid ? `#${u.uid} ` : ""}{u.username} <span className="font-normal text-zinc-600">· {u.banned ? "🚫 banned" : u.plan}{u.plan_locked ? " 🔒" : ""}</span></p><p className="text-[9px] text-zinc-600">{u.version || "—"} · в игре {fmtPlay(u.total_play_seconds)} · {u.launches || 0} запусков · {fmtLastSeen(u.last_seen)}</p></div><div className="flex-shrink-0 text-right"><p className="text-[10px] font-semibold text-zinc-300">{userDaysLeft(u.expires_at) ?? "∞"}</p><p className="text-[8px] uppercase tracking-wider text-zinc-600">подписка</p></div></div>)}{!users.length && <p className="py-6 text-center text-[11px] text-zinc-600">Пока нет данных — пользователи появятся после входа в обновлённый лоадер.</p>}</div></Panel>}
            {tab === "mods" && <div className="space-y-3">
              <Panel title="Добавить или обновить мод"><form onSubmit={e => { e.preventDefault(); runAction(async () => { await request("POST", "/api/admin/mods", modForm); setModForm({ id:"", projectId:"", name:"", category:"Производительность", description:"", enabled:true }); }, "Мод сохранён в каталоге."); }} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Field label="ID (slug)" value={modForm.id} onChange={e => setModForm({ ...modForm, id:e.target.value })} placeholder="sodium" required/>
                <Field label="Modrinth project ID/slug" value={modForm.projectId} onChange={e => setModForm({ ...modForm, projectId:e.target.value })} placeholder="sodium" required/>
                <Field label="Название" value={modForm.name} onChange={e => setModForm({ ...modForm, name:e.target.value })} required/>
                <Field label="Категория" value={modForm.category} onChange={e => setModForm({ ...modForm, category:e.target.value })}/>
                <div className="sm:col-span-2"><Field label="Описание" value={modForm.description} onChange={e => setModForm({ ...modForm, description:e.target.value })}/></div>
                <button className={`${buttonClass} sm:col-span-2`} disabled={busy}><Plus size={13}/>Сохранить мод</button>
              </form></Panel>
              <Panel title={`Каталог · ${mods.length}`}><div className="space-y-1.5">{mods.map(mod => <div key={mod.id} className="flex items-center gap-2 rounded-[9px] bg-black/20 px-3 py-2"><Package size={14} className="text-[var(--accent)]"/><div className="min-w-0 flex-1"><p className="truncate text-[11px] font-semibold text-zinc-200">{mod.name} <span className="font-normal text-zinc-600">· {mod.id}</span></p><p className="truncate text-[9px] text-zinc-600">{mod.category} · {mod.projectId}</p></div><button title="Удалить" className="rounded p-2 text-zinc-600 hover:bg-rose-400/10 hover:text-rose-300" onClick={() => runAction(() => request("DELETE", `/api/admin/mods/${encodeURIComponent(mod.id)}`), "Мод удалён.")}><Trash2 size={13}/></button></div>)}{!mods.length && <p className="py-6 text-center text-[11px] text-zinc-600">Каталог пуст.</p>}</div></Panel>
            </div>}
            {tab === "versions" && <div className="space-y-3">
              <Panel title="Опубликовать версию Minecraft"><form onSubmit={e => { e.preventDefault(); runAction(async () => { await request("POST", "/api/admin/versions", { ...versionForm, requiredMods:versionForm.requiredModsCsv.split(",").map(value => value.trim()).filter(Boolean), javaVersion:Number(versionForm.javaVersion), modSize:Number(versionForm.modSize || 0) }); setVersionForm({ ...versionForm, id:"", name:"", mcVersion:"", modUrl:"", modSha1:"", modSize:"", requiredModsCsv:"" }); }, "Версия Minecraft опубликована."); }} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Field label="ID" value={versionForm.id} onChange={e => setVersionForm({ ...versionForm, id:e.target.value })} placeholder="hynix-1.21.4" required/>
                <Field label="Название" value={versionForm.name} onChange={e => setVersionForm({ ...versionForm, name:e.target.value })} placeholder="Hynix 1.21.4" required/>
                <Field label="Minecraft version" value={versionForm.mcVersion} onChange={e => setVersionForm({ ...versionForm, mcVersion:e.target.value })} placeholder="1.21.4" required/>
                <Field label="Fabric version" value={versionForm.fabricVersion} onChange={e => setVersionForm({ ...versionForm, fabricVersion:e.target.value })} required/>
                <label className="block space-y-1.5"><span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Java</span><select className={inputClass} value={versionForm.javaVersion} onChange={e => setVersionForm({ ...versionForm, javaVersion:e.target.value })}><option value="17">17</option><option value="21">21</option></select></label>
                <label className="block space-y-1.5"><span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Тариф</span><select className={inputClass} value={versionForm.requiredPlan} onChange={e => setVersionForm({ ...versionForm, requiredPlan:e.target.value })}><option value="free">Free</option><option value="premium">Premium</option><option value="beta">Beta</option></select></label>
                <label className="block space-y-1.5"><span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Статус версии</span><select className={inputClass} value={versionForm.status} onChange={e => setVersionForm({ ...versionForm, status:e.target.value })}><option value="online">Опубликована</option><option value="offline">Скрыта</option></select></label>
                <div className="sm:col-span-2"><Field label="Hynix JAR URL (HTTPS)" value={versionForm.modUrl} onChange={e => setVersionForm({ ...versionForm, modUrl:e.target.value })} placeholder="https://.../client.jar" required/></div>
                <Field label="SHA-1 JAR (обязательно)" value={versionForm.modSha1} onChange={e => setVersionForm({ ...versionForm, modSha1:e.target.value.toLowerCase() })} placeholder="40 hex символов" minLength={40} maxLength={40} required/>
                <Field label="Размер JAR в байтах (обязательно)" value={versionForm.modSize} onChange={e => setVersionForm({ ...versionForm, modSize:e.target.value })} placeholder="число байт" inputMode="numeric" required/>
                <div className="sm:col-span-2"><Field label="Обязательные моды Modrinth (slug через запятую)" value={versionForm.requiredModsCsv} onChange={e => setVersionForm({ ...versionForm, requiredModsCsv:e.target.value })} placeholder="fabric-api, modmenu"/></div>
                <div className="sm:col-span-2"><Field label="Описание" value={versionForm.description} onChange={e => setVersionForm({ ...versionForm, description:e.target.value })}/></div>
                <button className={`${buttonClass} sm:col-span-2`} disabled={busy}><Plus size={13}/>Опубликовать версию</button>
              </form></Panel>
              <Panel title={`Версии · ${versions.length}`}><div className="space-y-1.5">{versions.map(v => <div key={v.id} className="flex items-center gap-2 rounded-[9px] bg-black/20 px-3 py-2"><Gamepad2 size={14} className="text-[var(--accent)]"/><div className="min-w-0 flex-1"><p className="truncate text-[11px] font-semibold text-zinc-200">{v.name || v.id}</p><p className="text-[9px] text-zinc-600">MC {v.mcVersion} · Fabric {v.fabricVersion} · {v.requiredPlan} · {v.status === "online" ? "опубликована" : "скрыта"}</p></div><button title="Удалить" className="rounded p-2 text-zinc-600 hover:bg-rose-400/10 hover:text-rose-300" onClick={() => runAction(() => request("DELETE", `/api/admin/versions/${encodeURIComponent(v.id)}`), "Версия удалена.")}><Trash2 size={13}/></button></div>)}</div></Panel>
            </div>}
            {tab === "releases" && <div className="space-y-3">
              <Panel title="Добавить или обновить релиз лаунчера"><p className="mb-3 text-[10px] leading-relaxed text-zinc-600">Собери `Hynix Loader-Setup-X.Y.Z.exe` через `npm run dist:win`, загрузи файл на HTTPS-хостинг и вставь прямую ссылку. SHA-256 проверяется на компьютере пользователя до запуска установщика.</p><form onSubmit={e => { e.preventDefault(); runAction(async () => { await request("POST", "/api/admin/releases", releaseForm); setReleaseForm({ ...releaseForm, version:"", downloadUrl:"", sha256:"", notes:"" }); }, "Релиз опубликован. Клиенты смогут получить его при следующей проверке обновлений."); }} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Field label="Версия X.Y.Z" value={releaseForm.version} onChange={e => setReleaseForm({ ...releaseForm, version:e.target.value })} placeholder="1.2.0" required/>
                <label className="block space-y-1.5"><span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Платформа</span><select className={inputClass} value="win32-x64" disabled><option value="win32-x64">Windows x64 · NSIS</option></select></label>
                <div className="sm:col-span-2"><Field label="Прямая HTTPS-ссылка на Setup.exe" value={releaseForm.downloadUrl} onChange={e => setReleaseForm({ ...releaseForm, downloadUrl:e.target.value })} placeholder="https://cdn.example.com/Hynix-Setup-1.2.0.exe" required/></div>
                <div className="sm:col-span-2"><Field label="SHA-256 установщика" value={releaseForm.sha256} onChange={e => setReleaseForm({ ...releaseForm, sha256:e.target.value.toLowerCase() })} placeholder="64 hex символа" required/></div>
                <div className="sm:col-span-2"><label className="block space-y-1.5"><span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Что нового</span><textarea className={`${inputClass} min-h-[72px] resize-y`} value={releaseForm.notes} onChange={e => setReleaseForm({ ...releaseForm, notes:e.target.value })} placeholder="Исправления и новые функции"/></label></div>
                <label className="flex items-center gap-2 text-[11px] text-zinc-400"><input type="checkbox" checked={releaseForm.mandatory} onChange={e => setReleaseForm({ ...releaseForm, mandatory:e.target.checked })}/>Обязательное обновление</label>
                <label className="flex items-center gap-2 text-[11px] text-zinc-400"><input type="checkbox" checked={releaseForm.published} onChange={e => setReleaseForm({ ...releaseForm, published:e.target.checked })}/>Опубликовано сразу</label>
                <button className={`${buttonClass} sm:col-span-2`} disabled={busy}><CloudUpload size={13}/>Сохранить релиз</button>
              </form></Panel>
              <Panel title={`Релизы · ${releases.length}`}><div className="space-y-1.5">{releases.map(r => <div key={r.id} className="flex items-center gap-2 rounded-[9px] bg-black/20 px-3 py-2"><CloudUpload size={14} className="text-[var(--accent)]"/><div className="min-w-0 flex-1"><p className="text-[11px] font-semibold text-zinc-200">v{r.version} · {r.published ? "опубликован" : "черновик"}</p><p className="truncate text-[9px] text-zinc-600">{r.download_url}</p></div><button title="Удалить" className="rounded p-2 text-zinc-600 hover:bg-rose-400/10 hover:text-rose-300" onClick={() => runAction(() => request("DELETE", `/api/admin/releases/${r.id}`), "Релиз удалён.")}><Trash2 size={13}/></button></div>)}</div></Panel>
            </div>}
          </>}
        </div>
      </div>
    </div>
  );
}
