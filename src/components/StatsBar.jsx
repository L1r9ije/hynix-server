import { useEffect, useState } from "react";

/**
 * Показывает реальное количество пользователей онлайн.
 * Данные приходят с Hynix API (последняя активность < 5 минут).
 * Если API не настроен — отображается «—».
 */
export default function StatsBar() {
  const [online, setOnline] = useState(null);

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const result = await window.hynixApi?.statsOnline?.();
        if (alive) setOnline(typeof result?.online === "number" ? result.online : null);
      } catch {
        if (alive) setOnline(null);
      }
    }

    load();
    const id = setInterval(load, 30_000); // обновляем каждые 30 сек
    return () => { alive = false; clearInterval(id); };
  }, []);

  return (
    <div className="no-drag flex items-center gap-0.5 px-5 py-2 border-b border-white/[0.04]"
         style={{ background: "rgba(255,255,255,0.012)" }}>
      <div className="flex items-center gap-2.5">
        <div className="flex items-center gap-1.5">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 bg-emerald-400" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          </span>
          <span
            className="text-[11px] tracking-wide"
            style={{
              fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
              fontWeight: 500,
              letterSpacing: "0.03em",
              color: "rgba(161,161,170,0.7)",
            }}
          >
            Онлайн
          </span>
          <span
            style={{
              fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
              fontSize: "12px",
              fontWeight: 700,
              letterSpacing: "0.01em",
              fontVariantNumeric: "tabular-nums",
              color: "#4ade80",
            }}
          >
            {online === null ? "—" : online}
          </span>
        </div>
      </div>
    </div>
  );
}
