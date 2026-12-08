import { Minus, Send, Settings, X, Sparkles, ShoppingBag, ShieldCheck, Download, Loader2 } from "lucide-react";
import { useState, useEffect } from "react";

export default function TopBar({ authData, onLogout, onSettings, onMinimize, onClose, settingsActive, onAdmin, adminActive, updateInfo, updateInstalling, onInstallUpdate }) {
  const userIdDisplay = authData?.id ? `ID: ${authData.id}` : "—";
  const usernameDisplay = authData?.username || "—";
  const [timeLeft, setTimeLeft] = useState("");

  const planColors = {
    free:     "text-zinc-400",
    premium:  "text-violet-400",
    beta:     "text-amber-400",
  };
  const planColor = planColors[authData?.plan?.toLowerCase()] || "text-zinc-400";

  // Таймер подписки
  useEffect(() => {
    if (!authData?.expiresAt || authData?.plan === "free") {
      setTimeLeft("");
      return;
    }

    const updateTimeLeft = () => {
      const now = new Date();
      const expiresAt = new Date(authData.expiresAt);
      const diff = expiresAt - now;

      if (diff <= 0) {
        setTimeLeft("Истекла");
        return;
      }

      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

      if (days > 0) {
        setTimeLeft(`${days}д ${hours}ч`);
      } else if (hours > 0) {
        setTimeLeft(`${hours}ч ${minutes}м`);
      } else {
        setTimeLeft(`${minutes}м`);
      }
    };

    updateTimeLeft();
    const interval = setInterval(updateTimeLeft, 60000); // Обновляем каждую минуту

    return () => clearInterval(interval);
  }, [authData?.expiresAt, authData?.plan]);

  return (
    <header className="launcher-topbar drag-region flex h-[58px] flex-shrink-0 items-center gap-2 border-b border-white/[0.06] px-3">

      {/* Logo pill */}
      <div className="topbar-segment no-drag flex h-9 items-center gap-2.5 rounded-[10px] px-3">
        <img
          src="./logo.png"
          alt="Hynix"
          className="h-5 w-5 object-contain"
          onError={(e) => { e.currentTarget.style.display = "none"; }}
        />
        <span className="text-[13px] font-bold text-white">Hynix</span>
      </div>

      {/* Welcome pill */}
      <div className="topbar-segment no-drag flex h-9 min-w-0 items-center gap-2 rounded-[10px] px-3">
        <Sparkles size={13} className="flex-shrink-0 text-[var(--accent)]" />
        <span className="truncate text-[12px] font-medium text-zinc-200">Привет, {usernameDisplay}!</span>
      </div>

      {/* User ID pill */}
      <div className="topbar-segment no-drag flex h-9 items-center gap-2 rounded-[10px] px-3">
        <div className="h-[7px] w-[7px] rounded-full bg-emerald-400" />
        <span className="font-mono text-[12px] text-zinc-300">{userIdDisplay}</span>
      </div>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Right: plan + actions */}
      <div className="topbar-segment no-drag flex h-9 items-center gap-1 rounded-[10px] px-2">

        {/* Plan badge */}
        <div className="mr-2 flex min-w-[68px] flex-col items-end leading-none">
          <span className={`text-[13px] font-bold capitalize ${planColor}`}>
            {authData?.plan || "free"}
          </span>
          <span className="text-[10px] text-zinc-600">
            {timeLeft ? `⏰ ${timeLeft}` : "план активен"}
          </span>
        </div>

        {updateInfo?.available && (
          <button onClick={onInstallUpdate} disabled={updateInstalling} title={`${updateInfo.mandatory ? "Обязательное обновление" : "Установить обновление"} ${updateInfo.version}`}
            className="flex h-8 items-center gap-1.5 rounded-[8px] bg-emerald-400/10 px-2.5 text-[10px] font-bold text-emerald-300 hover:bg-emerald-400/20 disabled:opacity-60">
            {updateInstalling ? <Loader2 size={13} className="spin"/> : <Download size={13}/>} {updateInstalling ? "Подготовка…" : updateInfo.version}
          </button>
        )}

        {authData?.isAdmin && (
          <button onClick={onAdmin} title="Панель администратора"
            className={`flex h-8 w-8 items-center justify-center rounded-[8px] transition ${adminActive ? "bg-white/10 text-white" : "text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"}`}>
            <ShieldCheck size={15}/>
          </button>
        )}

        {/* Settings */}
        <button
          onClick={onSettings}
          title="Настройки"
          className={`topbar-icon flex h-8 w-8 items-center justify-center rounded-[8px] transition ${
            settingsActive ? "bg-white/10 text-white" : "text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
          }`}
        >
          <Settings size={15} className={settingsActive ? "icon-spin" : ""} />
        </button>

        {/* FunPay */}
        <a
          href="https://funpay.com/users/16958892/"
          target="_blank"
          rel="noreferrer"
          title="FunPay"
          className="flex h-8 w-8 items-center justify-center rounded-[8px] text-zinc-500 transition hover:bg-white/[0.06] hover:text-zinc-200"
        >
          <ShoppingBag size={15} />
        </a>

        {/* Telegram */}
        <a
          href="https://t.me/HynixDlc"
          target="_blank"
          rel="noreferrer"
          title="Telegram · Hynix DLC"
          className="flex h-8 w-8 items-center justify-center rounded-[8px] text-zinc-500 transition hover:bg-white/[0.06] hover:text-zinc-200"
        >
          <Send size={15} />
        </a>

        {/* Logout */}
        <button
          onClick={onLogout}
          title="Выйти"
          className="flex h-8 w-8 items-center justify-center rounded-[8px] text-zinc-500 transition hover:bg-rose-500/20 hover:text-rose-400"
        >
          <X size={15} />
        </button>

        <div className="mx-1.5 h-4 w-px bg-white/10" />

        {/* Minimize */}
        <button
          onClick={onMinimize}
          title="Свернуть"
          className="flex h-8 w-8 items-center justify-center rounded-[8px] text-zinc-500 transition hover:bg-white/[0.06] hover:text-zinc-200"
        >
          <Minus size={15} />
        </button>

        {/* Close */}
        <button
          onClick={onClose}
          title="Закрыть"
          className="flex h-8 w-8 items-center justify-center rounded-[8px] text-zinc-500 transition hover:bg-rose-500/20 hover:text-rose-400"
        >
          <X size={15} />
        </button>

      </div>
    </header>
  );
}
