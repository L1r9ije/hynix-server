import { useState } from "react";
import { Eye, EyeOff, Key, Minus, X, User, Lock, Hash } from "lucide-react";

export default function AuthPage({ onAuth, onExit, initialUser = null }) {
  const [mode, setMode]       = useState("login");
  const [username, setUsername] = useState(initialUser?.username || "");
  const [password, setPassword] = useState("");
  const [key, setKey]         = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState("");
  const [userId, setUserId]   = useState(initialUser?.id ?? null);
  const [needsKey, setNeedsKey] = useState(Boolean(initialUser && !initialUser.plan));

  const proceedToKeyStep = (result) => {
    setUserId(result.userId);
    setUsername(result.user?.username || username.trim());
    setNeedsKey(true);
    setPassword("");
    setError("");
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError("Заполни все поля");
      return;
    }

    setError("");
    setLoading(true);
    try {
      const result = await window.hynixApi?.login?.(username.trim(), password);
      if (result?.ok) {
        if (result.user.plan) {
          onAuth(result.user);
        } else {
          proceedToKeyStep(result);
        }
      } else {
        setError(result?.reason || "Ошибка входа");
      }
    } catch {
      setError("Ошибка соединения");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError("Заполни все поля");
      return;
    }
    if (username.length < 3) {
      setError("Имя пользователя минимум 3 символа");
      return;
    }
    if (password.length < 6) {
      setError("Пароль минимум 6 символов");
      return;
    }

    setError("");
    setLoading(true);
    try {
      const result = await window.hynixApi?.register?.(username.trim(), password);
      if (result?.ok) {
        // New accounts start on the free plan; a paid key can be activated later in Settings.
        onAuth(result.user);
      } else {
        setError(result?.reason || "Ошибка регистрации");
      }
    } catch {
      setError("Ошибка соединения");
    } finally {
      setLoading(false);
    }
  };

  const handleActivateKey = async (e) => {
    e.preventDefault();
    if (!key.trim()) {
      setError("Введи ключ лицензии");
      return;
    }

    setError("");
    setLoading(true);
    try {
      const result = await window.hynixApi?.activateKey?.(key.trim());
      if (result?.ok) {
        onAuth(result.user);
      } else {
        setError(result?.reason || "Неверный ключ");
      }
    } catch {
      setError("Ошибка соединения");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex h-screen w-full items-center justify-center overflow-hidden bg-[#09090f]">
      <div className="auth-ambient auth-ambient-a" />
      <div className="auth-ambient auth-ambient-b" />

      <div className="drag-region absolute inset-x-0 top-0 flex h-10 items-center justify-end gap-1 px-3">
        <button
          onClick={() => window.hynixWindow?.minimize?.()}
          className="no-drag flex h-7 w-7 items-center justify-center rounded-[8px] text-zinc-500 transition hover:bg-white/8 hover:text-zinc-200"
        >
          <Minus size={14} />
        </button>
        <button
          onClick={onExit}
          className="no-drag flex h-7 w-7 items-center justify-center rounded-[8px] text-zinc-500 transition hover:bg-rose-500/20 hover:text-rose-300"
        >
          <X size={14} />
        </button>
      </div>

      <div className="auth-card glass-panel relative z-10 w-full max-w-[400px] rounded-[20px] p-8 mx-4">
        <div className="mb-6 flex flex-col items-center gap-3">
          <div
            className="flex h-14 w-14 items-center justify-center rounded-[16px] text-2xl font-black text-white select-none"
            style={{
              backgroundImage: "linear-gradient(135deg, var(--accent-dark), var(--accent))",
              boxShadow: "0 12px 32px var(--accent-glow)",
            }}
          >
            H
          </div>
          <div className="text-center">
            <h1 className="text-2xl font-black text-white">Hynix Loader</h1>
            <p className="mt-1 text-sm text-zinc-400">
              {needsKey ? "Активация лицензии" : (mode === "login" ? "Вход в аккаунт" : "Регистрация")}
            </p>
          </div>
        </div>

        {needsKey ? (
          <form onSubmit={handleActivateKey} className="space-y-4">
            <div className="rounded-[12px] border border-white/[0.08] bg-white/[0.04] px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Пользователь</p>
                  <p className="mt-0.5 text-[14px] font-semibold text-zinc-100">{username || "—"}</p>
                </div>
                <div className="flex items-center gap-2 rounded-[10px] border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5">
                  <Hash size={13} className="text-emerald-400" />
                  <span className="font-mono text-[13px] font-bold text-emerald-300">ID {userId}</span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold uppercase tracking-widest text-zinc-400">
                Лицензионный ключ
              </label>
              <div className="relative">
                <Key
                  size={15}
                  className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500"
                />
                <input
                  type={showKey ? "text" : "password"}
                  value={key}
                  onChange={(e) => { setKey(e.target.value); setError(""); }}
                  placeholder="HYNIX-XXXXXXXXXXXXXXXX"
                  spellCheck={false}
                  autoComplete="off"
                  className="no-drag w-full rounded-[12px] border border-white/8 bg-white/5 py-3 pl-10 pr-11 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 transition focus:border-[var(--accent)] focus:bg-white/8"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  className="no-drag absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 transition hover:text-zinc-200"
                >
                  {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {error && (
              <p className="rounded-[10px] border border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading || !key.trim()}
              className="no-drag mt-2 flex h-[52px] w-full items-center justify-center gap-2 rounded-[13px] text-sm font-extrabold text-white transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
              style={{
                backgroundImage: "linear-gradient(90deg, var(--accent-dark), var(--accent))",
                boxShadow: "0 10px 30px var(--accent-glow)",
              }}
            >
              {loading ? (
                <span
                  className="h-5 w-5 rounded-full border-2 border-white/30 spin"
                  style={{ borderTopColor: "#fff" }}
                />
              ) : (
                "АКТИВИРОВАТЬ КЛЮЧ"
              )}
            </button>
          </form>
        ) : (
          <>
            <div className="flex gap-2 mb-6">
              <button
                onClick={() => { setMode("login"); setError(""); }}
                className={`auth-mode-tab flex-1 rounded-[10px] py-2.5 text-[13px] font-medium transition ${mode === "login" ? "auth-mode-tab-active" : ""}`}
                style={mode === "login"
                  ? { backgroundColor: "rgba(255,255,255,0.1)", color: "#fff", border: "1px solid rgba(255,255,255,0.15)" }
                  : { backgroundColor: "rgba(255,255,255,0.03)", color: "#71717a", border: "1px solid transparent" }}
              >
                Вход
              </button>
              <button
                onClick={() => { setMode("register"); setError(""); }}
                className={`auth-mode-tab flex-1 rounded-[10px] py-2.5 text-[13px] font-medium transition ${mode === "register" ? "auth-mode-tab-active" : ""}`}
                style={mode === "register"
                  ? { backgroundColor: "rgba(255,255,255,0.1)", color: "#fff", border: "1px solid rgba(255,255,255,0.15)" }
                  : { backgroundColor: "rgba(255,255,255,0.03)", color: "#71717a", border: "1px solid transparent" }}
              >
                Регистрация
              </button>
            </div>

            <form onSubmit={mode === "login" ? handleLogin : handleRegister} className="space-y-4">
              <div className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-widest text-zinc-400">
                  Имя пользователя
                </label>
                <div className="relative">
                  <User
                    size={15}
                    className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500"
                  />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => { setUsername(e.target.value); setError(""); }}
                    placeholder="Username"
                    spellCheck={false}
                    autoComplete="username"
                    className="no-drag w-full rounded-[12px] border border-white/8 bg-white/5 py-3 pl-10 pr-4 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 transition focus:border-[var(--accent)] focus:bg-white/8"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-widest text-zinc-400">
                  Пароль
                </label>
                <div className="relative">
                  <Lock
                    size={15}
                    className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500"
                  />
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); setError(""); }}
                    placeholder="••••••••"
                    spellCheck={false}
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    className="no-drag w-full rounded-[12px] border border-white/8 bg-white/5 py-3 pl-10 pr-11 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 transition focus:border-[var(--accent)] focus:bg-white/8"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="no-drag absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 transition hover:text-zinc-200"
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {error && (
                <p className="rounded-[10px] border border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading || !username.trim() || !password.trim()}
                className="no-drag mt-2 flex h-[52px] w-full items-center justify-center gap-2 rounded-[13px] text-sm font-extrabold text-white transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                style={{
                  backgroundImage: "linear-gradient(90deg, var(--accent-dark), var(--accent))",
                  boxShadow: "0 10px 30px var(--accent-glow)",
                }}
              >
                {loading ? (
                  <span
                    className="h-5 w-5 rounded-full border-2 border-white/30 spin"
                    style={{ borderTopColor: "#fff" }}
                  />
                ) : (
                  mode === "login" ? "ВОЙТИ" : "СОЗДАТЬ АККАУНТ"
                )}
              </button>
            </form>
          </>
        )}

        <p className="mt-6 text-center text-[11px] text-zinc-600">
          {needsKey ? "Нет ключа? Купи на нашем " : "После регистрации получишь доступ к бесплатной версии 1.16.5. Ключи для других версий на "}
          <a
            href="https://funpay.com/users/16958892/"
            target="_blank"
            rel="noreferrer"
            className="no-drag text-zinc-400 transition hover:underline"
            style={{ color: "var(--accent)" }}
          >
            FunPay
          </a>
        </p>
      </div>
    </div>
  );
}
