import { useEffect, useState } from "react";
import { ChevronDown, FolderOpen, KeyRound, LogOut, Settings, X } from "lucide-react";
import ProgressBar from "../components/ProgressBar";

const TOTAL_RAM = 32;

function Section({ title, children }) {
  return (
    <div className="rounded-[12px] border border-white/[0.06] bg-white/[0.02] p-4">
      {title && (
        <p className="mb-4 text-[10px] font-bold uppercase tracking-widest text-zinc-600">{title}</p>
      )}
      {children}
    </div>
  );
}

function FancyCheckbox({ label, checked, onChange }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-[10px] border border-white/[0.06] bg-white/[0.03] px-3 py-2.5 transition hover:bg-white/[0.05]">
      <span
        className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-[6px] border border-zinc-600 bg-zinc-900 transition"
        style={checked ? { backgroundColor: "var(--accent)", borderColor: "var(--accent)" } : undefined}
      >
        {checked && <span className="h-2 w-2 rounded-sm bg-white" />}
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only"
      />
      <span className="text-[13px] text-zinc-300">{label}</span>
    </label>
  );
}

export default function SettingsPage({ settings, themes, onSettingsChange, onPickFolder, authData, onAuthUpdate, onLogout, onClose }) {
  const [licenseKey, setLicenseKey] = useState("");
  const [keyError, setKeyError] = useState("");
  const [keyMessage, setKeyMessage] = useState("");
  const [keyLoading, setKeyLoading] = useState(false);
  const [gamePathDraft, setGamePathDraft] = useState(settings.gamePath || "");
  const [keyFormOpen, setKeyFormOpen] = useState(
    !authData?.keyId || !authData?.expiresAt || Date.parse(authData.expiresAt) <= Date.now()
  );
  const recommended = settings.ramGb >= 4 && settings.ramGb <= 12 ? "Рекомендуется" : "Проверь значение";
  useEffect(() => {
    setGamePathDraft(settings.gamePath || "");
  }, [settings.gamePath]);


  const expiryStr = authData?.expiresAt
    ? new Date(authData.expiresAt).toLocaleDateString("ru-RU", {
        day: "2-digit", month: "long", year: "numeric",
      })
    : "—";

  const handleActivateKey = async (event) => {
    event.preventDefault();
    if (!licenseKey.trim()) return;
    setKeyError("");
    setKeyMessage("");
    setKeyLoading(true);
    try {
      const result = await window.hynixApi?.activateKey?.(licenseKey.trim());
      if (!result?.ok) {
        setKeyError(result?.reason || "Не удалось активировать ключ");
        return;
      }
      onAuthUpdate?.(result.user);
      setLicenseKey("");
      setKeyMessage("Ключ успешно активирован");
      setKeyFormOpen(false);
    } catch (error) {
      setKeyError(error?.message || "Ошибка активации ключа");
    } finally {
      setKeyLoading(false);
    }
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#111114]/95">

      <div className="drag-region flex h-12 flex-shrink-0 items-center justify-between border-b border-white/[0.06] px-5">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-zinc-200">
          <Settings size={14} className="text-[var(--accent)]" />
          Настройки
        </div>
        <button onClick={onClose} title="Закрыть настройки"
          className="no-drag flex h-7 w-7 items-center justify-center rounded-[8px] text-zinc-500 hover:bg-white/[0.07] hover:text-white">
          <X size={14} />
        </button>
      </div>

      {/* Content */}
      <div className="no-drag flex-1 overflow-y-auto custom-scroll px-5 py-4">
        <div className="space-y-3">

          {/* RAM */}
          <Section title="Производительность">
            <label className="mb-3 block text-[13px] text-zinc-400">Оперативная память</label>
            <p className="mb-2 text-[11px] text-zinc-600">Фактическое выделение автоматически ограничивается объёмом памяти компьютера.</p>
            <input
              type="range"
              min={2}
              max={TOTAL_RAM}
              step={1}
              value={settings.ramGb}
              onChange={(e) => onSettingsChange({ ramGb: Number(e.target.value) })}
              className="fancy-range mb-4"
            />
            <ProgressBar value={settings.ramGb} max={TOTAL_RAM} label={`Память · ${recommended}`} />
          </Section>

          {/* Game path */}
          <Section title="Игра">
            <label className="mb-2 block text-[13px] text-zinc-400">Папка для клиентов</label>
            <div className="flex gap-2">
              <input
                value={gamePathDraft}
                onChange={(e) => setGamePathDraft(e.target.value)}
                onBlur={() => {
                  const nextPath = gamePathDraft.trim();
                  if (nextPath && nextPath !== settings.gamePath) onSettingsChange({ gamePath: nextPath });
                  else if (!nextPath) setGamePathDraft(settings.gamePath || "");
                }}
                className="w-full rounded-[10px] border border-white/[0.07] bg-white/[0.04] px-4 py-2.5 text-[13px] text-zinc-200 outline-none transition focus:border-[var(--accent)]"
                spellCheck={false}
              />
              <button
                onClick={onPickFolder}
                title="Выбрать папку"
                className="flex items-center justify-center rounded-[10px] border border-white/[0.07] bg-white/[0.04] px-3 text-zinc-400 transition hover:border-[var(--accent)] hover:text-white"
              >
                <FolderOpen size={15} />
              </button>
            </div>
          </Section>

          {/* Theme */}
          <Section title="Интерфейс">
            <label className="mb-2 block text-[13px] text-zinc-400">Цветовая тема</label>
            <div className="relative mb-4">
              <select
                value={settings.themeId}
                onChange={(e) => onSettingsChange({ themeId: e.target.value })}
                className="fancy-select w-full appearance-none rounded-[10px] border border-white/[0.07] bg-white/[0.04] px-4 py-2.5 text-[13px] text-zinc-200 outline-none transition focus:border-[var(--accent)]"
              >
                {themes.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
              <ChevronDown
                size={14}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500"
              />
            </div>

            {/* Swatches */}
            <div className="flex flex-wrap gap-2">
              {themes.map((t) => (
                <button
                  key={t.id}
                  title={t.label}
                  onClick={() => onSettingsChange({ themeId: t.id })}
                  className="h-6 w-6 rounded-full border-2 transition hover:scale-110"
                  style={{
                    backgroundColor: t.accent,
                    borderColor: settings.themeId === t.id ? "#fff" : "transparent",
                    boxShadow: settings.themeId === t.id ? `0 0 8px ${t.accent}88` : "none",
                  }}
                />
              ))}
            </div>
          </Section>

          {/* Options */}
          <Section title="Дополнительно">
            <FancyCheckbox
              label="Закрывать лаунчер после запуска"
              checked={settings.closeAfterLaunch}
              onChange={(v) => onSettingsChange({ closeAfterLaunch: v })}
            />
          </Section>

          {/* Account */}
          <Section title="Аккаунт">
            <div className="space-y-2">
              <div className="flex items-center justify-between rounded-[10px] bg-white/[0.03] px-4 py-3">
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-zinc-600">ID</p>
                  <p className="mt-0.5 font-mono text-[13px] font-bold text-zinc-200">
                    {authData?.id ?? "—"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase tracking-widest text-zinc-600">Ник</p>
                  <p className="mt-0.5 text-[13px] text-zinc-300">{authData?.username || "—"}</p>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-[10px] bg-white/[0.03] px-4 py-3">
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-zinc-600">План</p>
                  <p className="mt-0.5 text-[13px] font-bold capitalize" style={{ color: "var(--accent)" }}>
                    {authData?.plan || "—"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase tracking-widest text-zinc-600">Истекает</p>
                  <p className="mt-0.5 text-[13px] text-zinc-300">{expiryStr}</p>
                </div>
              </div>

              <div className="rounded-[10px] bg-white/[0.03] px-4 py-3">
                <p className="text-[10px] uppercase tracking-widest text-zinc-600">Ключ</p>
                <p className="mt-0.5 font-mono text-[12px] text-zinc-400">
                  {authData?.keyId ? `${authData.keyId.slice(0, 16)}...` : "—"}
                </p>
              </div>

              {!keyFormOpen && keyMessage && (
                <p className="text-[11px] text-emerald-300">{keyMessage}</p>
              )}

              {!keyFormOpen && (
                <button
                  type="button"
                  onClick={() => { setKeyFormOpen(true); setKeyMessage(""); setKeyError(""); }}
                  className="no-drag flex w-full items-center justify-center gap-2 rounded-[10px] border border-white/[0.08] bg-white/[0.03] py-2.5 text-[12px] font-semibold text-zinc-300 transition hover:bg-white/[0.06]"
                >
                  <KeyRound size={13} /> Активировать другой ключ
                </button>
              )}

              {keyFormOpen && (
                <form onSubmit={handleActivateKey} className="space-y-2 rounded-[10px] border border-white/[0.07] bg-white/[0.025] p-3">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-zinc-500">Лицензионный ключ</label>
                  <input
                    value={licenseKey}
                    onChange={(event) => { setLicenseKey(event.target.value); setKeyError(""); }}
                    placeholder="HYNIX-XXXXXXXXXXXXXXXX"
                    autoComplete="off"
                    spellCheck={false}
                    className="w-full rounded-[8px] border border-white/[0.08] bg-black/20 px-3 py-2.5 font-mono text-[12px] text-zinc-200 outline-none focus:border-[var(--accent)]"
                  />
                  {keyError && <p className="text-[11px] text-rose-300">{keyError}</p>}
                  {keyMessage && <p className="text-[11px] text-emerald-300">{keyMessage}</p>}
                  <button
                    type="submit"
                    disabled={keyLoading || !licenseKey.trim()}
                    className="w-full rounded-[8px] bg-[var(--accent)] py-2.5 text-[11px] font-bold text-[#101014] transition hover:brightness-110 disabled:opacity-50"
                  >
                    {keyLoading ? "ПРОВЕРКА..." : "АКТИВИРОВАТЬ"}
                  </button>
                </form>
              )}

              <button
                onClick={onLogout}
                className="no-drag flex w-full items-center justify-center gap-2 rounded-[10px] border border-rose-500/20 bg-rose-500/[0.08] py-2.5 text-[13px] font-semibold text-rose-400 transition hover:bg-rose-500/[0.14]"
              >
                <LogOut size={13} />
                Сменить ключ / Выйти
              </button>
            </div>
          </Section>

        </div>
      </div>
    </div>
  );
}
