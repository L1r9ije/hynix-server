import { useState, useEffect } from "react";
import { Play, Clock, Sparkles, Box, Layers, Gauge, Grid2X2, Search, ExternalLink, Cpu, Leaf, Monitor, Map, Menu, Heart, Eye, Palette, CloudSun, Sun, Puzzle, Server, Package, Info, Send, ShoppingBag, Terminal, Check, CircleAlert, ArrowUpRight, MessageCircle, ShieldCheck, Download, Wrench, Loader2 } from "lucide-react";
import StatsBar from "../components/StatsBar";

const LOGO_PATH = "./logo.png";
const TABS = [
  { label: "Версии", icon: Server },
  { label: "Ресурспаки", icon: Package },
  { label: "Моды", icon: Puzzle },
  { label: "Информация", icon: Info },
];
const PLAN_NAMES = { free: "Бесплатная", premium: "Premium", beta: "Beta" };

const RESOURCE_PACKS = [
  { id: "faithful", name: "Faithful 32x", description: "Знакомый ванильный Minecraft, но с более чёткими текстурами 32×32. Хороший выбор, если хочется обновить картинку и сохранить оригинальный стиль.", category: "Классика", details: ["32×32", "Ванильный стиль"], downloadUrl: "https://modrinth.com/resourcepack/faithful", icon: Layers, color: "#a78bfa" },
  { id: "stay-true", name: "Stay True", description: "Мягко переработанные ванильные текстуры: больше деталей, уютные блоки и цельный стиль без ощущения совсем другой игры.", category: "Классика", details: ["Ванильный стиль", "Блоки и природа"], downloadUrl: "https://modrinth.com/resourcepack/stay-true", icon: Leaf, color: "#34d399" },
  { id: "bare-bones", name: "Bare Bones", description: "Минималистичная мультяшная графика, вдохновлённая официальными трейлерами Minecraft. Чистые цвета и простые формы.", category: "Минимализм", details: ["Мультяшный стиль", "Лёгкая графика"], downloadUrl: "https://modrinth.com/resourcepack/bare-bones", icon: Box, color: "#fbbf24" },
  { id: "mizunos-16-craft", name: "Mizuno's 16 Craft", description: "Детализированные текстуры 16×16 с тёплой палитрой. Подходит для строительства, уютных миров и декоративных сборок.", category: "Детализация", details: ["16×16", "Декор и строительство"], downloadUrl: "https://modrinth.com/resourcepack/mizunos-16-craft", icon: Palette, color: "#fb923c" },
  { id: "fresh-animations", name: "Fresh Animations", description: "Добавляет выразительные анимации мобам и делает их движения живее. Для работы могут потребоваться дополнительные моды — проверь описание проекта.", category: "Анимации", details: ["Анимации мобов", "Проверь зависимости"], downloadUrl: "https://modrinth.com/resourcepack/fresh-animations", icon: Sparkles, color: "#38bdf8" },
  { id: "dramatic-skys", name: "Dramatic Skys", description: "Атмосферные облака, закаты и небесные пейзажи. Меняет вид неба, сохраняя узнаваемую атмосферу Minecraft.", category: "Атмосфера", details: ["Облака и небо", "Пейзажи"], downloadUrl: "https://modrinth.com/resourcepack/dramatic-skys", icon: CloudSun, color: "#60a5fa" },
  { id: "visual-enchantments", name: "Visual Enchantments", description: "Показывает зачарования на предметах и броне через заметные визуальные эффекты. Удобно отличать экипировку с первого взгляда.", category: "Интерфейс", details: ["Эффекты чар", "Предметы и броня"], downloadUrl: "https://modrinth.com/resourcepack/visual-enchantments", icon: Sun, color: "#c084fc" },
  { id: "programmer-art", name: "Programmer Art", description: "Возвращает классический вид текстур из ранних версий Minecraft. Для тех, кому ближе оригинальная пиксельная графика.", category: "Классика", details: ["Ретро", "Оригинальные текстуры"], downloadUrl: "https://modrinth.com/resourcepack/programmer-art-ultimate", icon: Eye, color: "#f472b6" },
];

const MODS = [
  { id: "sodium", name: "Sodium", description: "Перерабатывает рендеринг Minecraft, чтобы повысить FPS и сделать графику плавнее. Один из самых популярных вариантов оптимизации для Fabric.", category: "Производительность", details: ["Больше FPS", "Fabric"], downloadUrl: "https://modrinth.com/mod/sodium", icon: Gauge, color: "#34d399" },
  { id: "lithium", name: "Lithium", description: "Оптимизирует игровые системы и обработку мира. Помогает снизить нагрузку без изменения привычной механики игры.", category: "Производительность", details: ["Оптимизация логики", "Fabric"], downloadUrl: "https://modrinth.com/mod/lithium", icon: Cpu, color: "#38bdf8" },
  { id: "ferrite-core", name: "FerriteCore", description: "Сокращает расход оперативной памяти Minecraft. Полезен на больших сборках и компьютерах с ограниченным объёмом RAM.", category: "Производительность", details: ["Меньше RAM", "Лёгкий мод"], downloadUrl: "https://modrinth.com/mod/ferrite-core", icon: Leaf, color: "#a3e635" },
  { id: "iris", name: "Iris Shaders", description: "Загрузчик шейдеров для Fabric, совместимый с Sodium. Позволяет использовать шейдерпаки и настраивать визуальный стиль игры.", category: "Графика", details: ["Шейдеры", "Совместим с Sodium"], downloadUrl: "https://modrinth.com/mod/iris", icon: Eye, color: "#a78bfa" },
  { id: "modmenu", name: "Mod Menu", description: "Добавляет в меню игры список установленных модов и быстрый переход к их настройкам, если мод поддерживает конфигурацию.", category: "Интерфейс", details: ["Список модов", "Быстрые настройки"], downloadUrl: "https://modrinth.com/mod/modmenu", icon: Menu, color: "#fbbf24" },
  { id: "appleskin", name: "AppleSkin", description: "Показывает насыщение и восстановление голода: видны скрытые значения еды и ожидаемое пополнение шкалы голода.", category: "Интерфейс", details: ["Голод и насыщение", "Подсказки еды"], downloadUrl: "https://modrinth.com/mod/appleskin", icon: Heart, color: "#fb7185" },
  { id: "xaeros-minimap", name: "Xaero's Minimap", description: "Компактная настраиваемая мини-карта с точками интереса и отображением окружения. Удобно ориентироваться в больших мирах.", category: "Исследование", details: ["Мини-карта", "Точки интереса"], downloadUrl: "https://modrinth.com/mod/xaeros-minimap", icon: Map, color: "#60a5fa" },
  { id: "litematica", name: "Litematica", description: "Помогает строить по схемам: показывает проекцию постройки в мире и позволяет сверяться с расположением блоков.", category: "Строительство", details: ["Схемы построек", "Помощник строителя"], downloadUrl: "https://modrinth.com/mod/litematica", icon: Grid2X2, color: "#c084fc" },
  { id: "entityculling", name: "Entity Culling", description: "Не отображает сущности и блок-сущности, скрытые за стенами. Может повысить производительность в насыщенных постройках и на серверах.", category: "Производительность", details: ["Оптимизация рендера", "Скрытые объекты"], downloadUrl: "https://modrinth.com/mod/entityculling", icon: Monitor, color: "#2dd4bf" },
  { id: "jade", name: "Jade", description: "Показывает полезную информацию о блоке или существе, на которое направлен прицел: содержимое, состояние и дополнительные данные.", category: "Интерфейс", details: ["Подсказки блоков", "Информация о существах"], downloadUrl: "https://modrinth.com/mod/jade", icon: Puzzle, color: "#f97316" },
];

const MC_BADGE = {
  "1.16.5": "bg-amber-500/15 text-amber-300 border-amber-500/25",
  "1.21.4": "bg-violet-500/15 text-violet-300 border-violet-500/25",
  "1.21.8": "bg-sky-500/15 text-sky-300 border-sky-500/25",
  "1.21.11": "bg-emerald-500/15 text-emerald-300 border-emerald-500/25",
  "1.21+":  "bg-sky-500/15 text-sky-300 border-sky-500/25",
  "1.16+":  "bg-amber-500/15 text-amber-300 border-amber-500/25",
};

// ── Row компоненты ────────────────────────────────────────────────────────────

function VersionRow({ version, selected, onSelect, onBuy }) {
  const badge = MC_BADGE[version.mcVersion] || "bg-zinc-700/30 text-zinc-400 border-zinc-600/25";
  const isLocked = !version.canAccess;
  
  return (
    <button
      onClick={isLocked ? undefined : onSelect}
      className="no-drag group flex w-full items-center gap-4 rounded-[14px] border border-transparent bg-white/[0.03] px-4 py-3.5 text-left"
      style={selected
        ? { borderColor: "rgba(255,255,255,0.18)", backgroundColor: "rgba(255,255,255,0.06)", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.1)" }
        : undefined}
    >
      <div className="relative flex h-10 w-10 flex-shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-white/[0.06]">
        <img src={LOGO_PATH} alt="" className="h-8 w-8 object-contain"
          onError={e => { e.currentTarget.style.display = "none"; e.currentTarget.nextSibling.style.display = "flex"; }} />
        <span className="hidden h-full w-full items-center justify-center text-sm font-black text-white"
          style={{ backgroundImage: "linear-gradient(135deg,var(--accent-dark),var(--accent))" }}>H</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-semibold text-zinc-100">{version.name}</p>
        <p className="truncate text-[11px] text-zinc-500">{version.description || "Hynix клиент"}</p>
      </div>
      <span className={`flex-shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge}`}>
        {version.mcVersion || version.id}
      </span>
      {isLocked ? (
        <button
          onClick={(e) => { e.stopPropagation(); onBuy(version); }}
          className="no-drag flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-[8px] bg-amber-500/20 text-amber-400 hover:bg-amber-500/30"
          title="Купить доступ"
        >
          <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor">
            <path d="M4 4h8v2H4V4zm0 4h8v2H4V8zm0 4h8v2H4v-2z"/>
          </svg>
        </button>
      ) : (
        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-[8px] bg-white text-[#0e0e12]">
          <Play size={12} fill="#0e0e12" />
        </div>
      )}
    </button>
  );
}

function LibraryCard({ item, installable = false, onInstall, onRemove, installing = false, installed = false, canInstall = true }) {
  const Icon = item.icon || Puzzle;
  const details = Array.isArray(item.details) ? item.details : [];
  const downloadUrl = item.downloadUrl || `https://modrinth.com/mod/${item.projectId || item.id}`;
  return (
    <article className="library-card group flex min-h-[68px] items-center gap-3 rounded-[12px] border border-white/[0.06] bg-white/[0.025] px-3 py-2.5">
      <div className="library-icon flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[10px] border border-white/[0.07]"
             style={{ "--pack-color": item.color || "#8aa8ca", color: item.color || "#8aa8ca" }}>
        <Icon size={18} strokeWidth={1.8} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-[12px] font-bold text-zinc-100">{item.name}</p>
          <span className="hidden rounded-full border border-white/[0.06] bg-white/[0.035] px-2 py-0.5 text-[9px] font-medium text-zinc-500 sm:inline">{item.category || "Мод"}</span>
        </div>
        <p className="library-description mt-1 text-[10px] leading-4 text-zinc-500">{item.description}</p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {details.map((detail) => <span key={detail} className="rounded-full bg-white/[0.035] px-1.5 py-0.5 text-[8px] font-medium text-zinc-500">{detail}</span>)}
          {installable && installed && <span className="rounded-full bg-emerald-400/10 px-1.5 py-0.5 text-[8px] font-semibold text-emerald-300">Установлен</span>}
        </div>
      </div>
      {installable && (
        <button disabled={installing || (!installed && !canInstall)} onClick={() => installed ? onRemove?.(item.id) : onInstall?.(item.id)}
          className={`no-drag flex h-8 flex-shrink-0 items-center justify-center gap-1.5 rounded-[8px] border px-2.5 text-[9px] font-bold disabled:opacity-50 ${installed ? "border-rose-400/20 bg-rose-400/[0.05] text-rose-300 hover:bg-rose-400/[0.1]" : "border-[var(--accent)]/30 bg-[var(--accent-soft)] text-zinc-100 hover:bg-[var(--accent)]/20"}`}>
          {installing ? <Loader2 size={12} className="spin"/> : installed ? <Check size={12}/> : <Download size={12}/>}
          {installing ? "Установка" : installed ? "Удалить" : "Установить"}
        </button>
      )}
      <a className="library-link no-drag flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-[8px] border border-white/[0.08] bg-white/[0.04] text-zinc-400 hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-white"
        href={downloadUrl} target="_blank" rel="noreferrer" title={`Открыть ${item.name} на Modrinth`} aria-label={`Открыть ${item.name} на Modrinth`}>
        <ExternalLink size={14}/>
      </a>
    </article>
  );
}

function LibraryTab({ items, kind, installable = false, installedMods = {}, installingSlug = "", onInstall, onRemove, canInstall = true }) {
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("Все");
  const categories = ["Все", ...new Set(items.map((item) => item.category))];
  const normalizedQuery = query.trim().toLocaleLowerCase("ru");
  const filteredItems = items.filter((item) => {
    const matchesCategory = activeCategory === "Все" || item.category === activeCategory;
    const searchableText = `${item.name} ${item.description || ""} ${item.category || ""} ${(item.details || []).join(" ")}`.toLocaleLowerCase("ru");
    return matchesCategory && searchableText.includes(normalizedQuery);
  });

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3">
        <div>
          <p className="text-[13px] font-bold text-zinc-100">Библиотека {kind}</p>
          <p className="mt-1 text-[10px] text-zinc-500">{items.length} проектов · {installable ? "автоматическая установка через Modrinth" : "страницы проектов на Modrinth"}</p>
          <label className="library-search mt-3 flex h-9 w-full items-center gap-2 rounded-[9px] border border-white/[0.07] bg-white/[0.025] px-3 text-zinc-500 focus-within:border-[var(--accent)]">
            <Search size={14} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={`Найти ${kind.toLocaleLowerCase("ru")}...`}
              aria-label={`Поиск: ${kind.toLocaleLowerCase("ru")}`}
              className="min-w-0 flex-1 bg-transparent text-[11px] text-zinc-200 outline-none placeholder:text-zinc-600"
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {categories.map((category) => (
            <button
              key={category}
              onClick={() => setActiveCategory(category)}
              className={`library-filter rounded-full border px-3 py-1.5 text-[10px] font-semibold ${
                activeCategory === category
                  ? "border-white/[0.16] bg-white/[0.1] text-white"
                  : "border-white/[0.05] bg-white/[0.025] text-zinc-500 hover:bg-white/[0.07] hover:text-zinc-300"
              }`}
            >
              {category}
            </button>
          ))}
        </div>
      </div>
      {filteredItems.length
        ? <div className="flex flex-col gap-2">
            {filteredItems.map((item) => <LibraryCard key={item.id} item={item} installable={installable}
              installed={Boolean(installedMods[item.id])} installing={installingSlug === item.id}
              onInstall={onInstall} onRemove={onRemove} canInstall={canInstall} />)}
          </div>
        : <div className="rounded-[14px] border border-white/[0.05] bg-white/[0.02] px-4 py-10 text-center">
            <Search size={20} className="mx-auto mb-2 text-zinc-600" />
            <p className="text-[12px] font-semibold text-zinc-400">Ничего не найдено</p>
            <p className="mt-1 text-[10px] text-zinc-600">Попробуй изменить запрос или категорию.</p>
          </div>}
      <p className="mt-4 text-[10px] leading-relaxed text-zinc-600">
        {installable ? "Моды автоматически подбираются под выбранную версию Minecraft и Fabric. Обязательные зависимости скачиваются вместе с модом; файлы проверяются по SHA-1." : "Перед установкой проверь совместимость ресурспака с версией Minecraft."}
      </p>
    </div>
  );
}

function InfoTab({ version, onOpenConsole, consoleError }) {
  const requiredPlanName = version
    ? (PLAN_NAMES[version.requiredPlan] || version.requiredPlan || "—")
    : "—";

  return (
    <div className="space-y-3">
      <section className="info-panel rounded-[13px] border border-white/[0.06] bg-white/[0.025] p-4">
        <div className="mb-3 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[var(--accent-soft)] text-[var(--accent)]"><Info size={15} /></span>
          <div>
            <h3 className="text-[12px] font-bold text-zinc-100">Информация о версии</h3>
            <p className="mt-0.5 text-[10px] text-zinc-500">Параметры выбранного клиента</p>
          </div>
        </div>
        {version ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              {[
                ["Клиент", version.name],
                ["Minecraft", version.mcVersion || version.id],
                ["Подписка", requiredPlanName],
                ["Статус", version.status === "online" ? "Доступна" : version.status || "—"],
              ].map(([label, value]) => (
                <div key={label} className="rounded-[9px] border border-white/[0.045] bg-black/15 px-3 py-2">
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-zinc-600">{label}</p>
                  <p className="mt-1 truncate text-[11px] font-medium text-zinc-200">{value}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-zinc-400">{version.description || "Описание для этой версии пока не добавлено."}</p>
            <div className={`mt-3 flex items-center gap-2 rounded-[9px] px-3 py-2 text-[10px] font-medium ${
              version.canAccess ? "bg-emerald-400/[0.08] text-emerald-300" : "bg-amber-400/[0.08] text-amber-300"
            }`}>
              {version.canAccess ? <Check size={13} /> : <CircleAlert size={13} />}
              {version.canAccess ? "Эта версия доступна вашему аккаунту" : `Для запуска нужна подписка ${requiredPlanName}`}
            </div>
          </>
        ) : (
          <p className="rounded-[9px] bg-black/15 px-3 py-4 text-center text-[11px] text-zinc-500">
            Выберите версию во вкладке «Версии», чтобы увидеть её параметры.
          </p>
        )}
      </section>

      <section className="info-panel rounded-[13px] border border-white/[0.06] bg-white/[0.025] p-4">
        <div className="mb-3 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-white/[0.05] text-zinc-300"><ShieldCheck size={15} /></span>
          <div>
            <h3 className="text-[12px] font-bold text-zinc-100">Полезные ссылки</h3>
            <p className="mt-0.5 text-[10px] text-zinc-500">Покупка, поддержка и диагностика</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <a href="https://funpay.com/users/16958892/" target="_blank" rel="noreferrer"
            className="info-action no-drag flex min-h-10 items-center justify-center gap-2 rounded-[9px] border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-[10px] font-semibold text-zinc-300 hover:border-[var(--accent)] hover:text-white">
            <ShoppingBag size={13} /> Подписка на FunPay <ArrowUpRight size={11} />
          </a>
          <a href="https://t.me/HynixDlc" target="_blank" rel="noreferrer"
            className="info-action no-drag flex min-h-10 items-center justify-center gap-2 rounded-[9px] border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-[10px] font-semibold text-zinc-300 hover:border-[var(--accent)] hover:text-white">
            <MessageCircle size={13} /> Поддержка в Telegram <ArrowUpRight size={11} />
          </a>
          <button onClick={onOpenConsole}
            className="info-action no-drag col-span-2 flex min-h-10 items-center justify-center gap-2 rounded-[9px] border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-[10px] font-semibold text-zinc-300 hover:border-[var(--accent)] hover:text-white">
            <Terminal size={14} /> Открыть консоль разработчика
          </button>
        </div>
        {consoleError && <p role="alert" className="mt-2 text-[10px] text-rose-300">{consoleError}</p>}
        <p className="mt-2 text-[9px] leading-relaxed text-zinc-600">
          Если лаунчер работает некорректно, отправьте поддержке скриншот ошибки и сообщения из консоли.
        </p>
      </section>
    </div>
  );
}

function SubscriptionInfo({ authData }) {
  const [timeLeft, setTimeLeft] = useState("");
  const [subscriptionStatus, setSubscriptionStatus] = useState("");

  useEffect(() => {
    if (!authData?.expiresAt || authData?.plan === "free") {
      setTimeLeft("");
      setSubscriptionStatus("Бесплатный план");
      return;
    }

    const updateTimeLeft = () => {
      const now = new Date();
      const expiresAt = new Date(authData.expiresAt);
      const diff = expiresAt - now;

      if (diff <= 0) {
        setTimeLeft("Истекла");
        setSubscriptionStatus("Подписка истекла");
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

      setSubscriptionStatus("Подписка активна");
    };

    updateTimeLeft();
    const interval = setInterval(updateTimeLeft, 60000); // Обновляем каждую минуту

    return () => clearInterval(interval);
  }, [authData?.expiresAt, authData?.plan]);

  const freePlan = authData?.plan === "free" || !authData?.plan;
  const expired = Boolean(authData?.expiresAt && new Date(authData.expiresAt).getTime() <= Date.now());
  const needsUpgrade = freePlan || expired;

  return (
    <section className={`info-panel rounded-[13px] border p-4 ${needsUpgrade ? "border-amber-400/15 bg-amber-400/[0.035]" : "border-white/[0.06] bg-white/[0.025]"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className={`flex h-8 w-8 items-center justify-center rounded-[9px] ${needsUpgrade ? "bg-amber-400/10 text-amber-300" : "bg-emerald-400/10 text-emerald-300"}`}>
            <Clock size={15} />
          </span>
          <div>
            <h3 className="text-[12px] font-bold text-zinc-100">Подписка</h3>
            <p className={`mt-0.5 text-[10px] ${needsUpgrade ? "text-amber-300" : "text-emerald-300"}`}>
              {expired ? "Срок подписки истёк" : freePlan ? "Активен бесплатный план" : subscriptionStatus || "Подписка активна"}
            </p>
          </div>
        </div>
        <span className="rounded-full border border-white/[0.07] bg-black/15 px-2.5 py-1 text-[10px] font-bold capitalize text-zinc-300">
          {authData?.plan || "free"}
        </span>
      </div>
      <p className="mt-3 text-[10px] leading-relaxed text-zinc-400">
        {needsUpgrade
          ? "Чтобы открыть Premium- и Beta-версии клиента, выберите подходящий план на нашей странице FunPay."
          : `Текущий доступ: ${PLAN_NAMES[authData?.plan] || authData?.plan}. ${timeLeft ? `До окончания: ${timeLeft}.` : "Подписка активна."}`}
      </p>
      {needsUpgrade && (
        <a href="https://funpay.com/users/16958892/" target="_blank" rel="noreferrer"
          className="info-buy no-drag mt-3 flex h-9 items-center justify-center gap-2 rounded-[9px] bg-[var(--accent)] px-3 text-[11px] font-bold text-[#111114] hover:brightness-110">
          <ShoppingBag size={13} /> Перейти на FunPay <ArrowUpRight size={12} />
        </a>
      )}
    </section>
  );
}

// ── Liquid-glass tab bar (как у Zenith) ───────────────────────────────────────
function TabBar({ tabs, active, onChange }) {
  return (
    <div className="no-drag flex w-full items-center gap-1 rounded-[10px] border border-white/[0.07] bg-black/20 p-1"
         style={{ backdropFilter: "blur(12px)" }}>
      {tabs.map(({ label, icon: Icon }) => (
        <button
          key={label}
          onClick={() => onChange(label)}
          className={`tab-button relative flex flex-1 items-center justify-center gap-2 rounded-[8px] px-2 py-2 text-[11px] font-semibold transition-colors duration-150 ${active === label ? "tab-button-active" : ""}`}
          style={active === label
            ? { backgroundColor: "#ececef", color: "#101014", boxShadow: "0 2px 12px rgba(0,0,0,0.35)" }
            : { color: "#71717a" }}
        >
          <Icon size={13} />
          {label}
        </button>
      ))}
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function DashboardPage({
  versions, versionsLoading,
  selectedVersionId, onSelectVersion, selectedVersion,
  isInstalled, actionLoading, actionError, installProgress, onInstallOrPlay,
  authData, onOpenConsole, mods = [], modsCatalogLoaded = false, installedMods = {}, modInstallSlug = "", onInstallMod, onRemoveMod,
  onRepair, repairLoading = false,
}) {
  const [activeTab, setActiveTab]       = useState("Версии");
  const [consoleError, setConsoleError] = useState("");

  const progressStages = {
    java: "Java",
    client: "Minecraft",
    libraries: "Библиотеки",
    assets: "Ресурсы",
    fabric: "Fabric",
    mod: "Мод",
    package: "Клиент",
    done: "Готово",
  };
  const buttonLabel = actionLoading
    ? `Установка · ${progressStages[installProgress.phase] || "Подготовка"}`
    : (isInstalled ? "Запустить игру" : "Установить");

  const handleBuyVersion = (version) => {
    window.open("https://funpay.com/users/16958892/", "_blank");
  };

  const handleOpenConsole = async () => {
    setConsoleError("");
    try {
      await onOpenConsole();
    } catch (error) {
      console.error("Failed to open developer console:", error);
      setConsoleError(error?.message || "Не удалось открыть консоль разработчика.");
    }
  };

  const dlMb    = (installProgress.downloadedBytes / (1024 * 1024)).toFixed(1);
  const totalMb = installProgress.totalKnown && installProgress.totalBytes > 0
    ? (installProgress.totalBytes / (1024 * 1024)).toFixed(1) : null;

  return (
    <div className="page-transition flex h-full w-full overflow-hidden">

      {/* ── LEFT ─────────────────────────────────────────────────────────── */}
      <div className="launcher-sidebar relative z-10 flex w-[300px] flex-shrink-0 flex-col border-r border-white/[0.06]"
           style={{ background: "rgba(14,14,18,0.32)", backdropFilter: "blur(4px) saturate(130%)" }}>

        {/* Logo / preview */}
        <div className="launcher-preview relative flex h-[200px] flex-shrink-0 items-center justify-center overflow-hidden"
             style={{ background: "linear-gradient(180deg,rgba(20,20,28,0.45) 0%,rgba(14,14,18,0.22) 100%)" }}>
          <div className="pointer-events-none absolute h-36 w-36 rounded-full opacity-20 blur-3xl"
               style={{ background: "radial-gradient(circle,rgba(255,255,255,0.6),transparent)" }} />
          <img src={LOGO_PATH} alt="Hynix"
               className="relative z-10 h-24 w-24 object-contain"
               style={{ filter: "drop-shadow(0 0 24px rgba(255,255,255,0.25))", transition: "none" }}
               onError={e => { e.currentTarget.style.display = "none"; e.currentTarget.nextSibling.style.display = "flex"; }} />
          <div className="relative z-10 hidden h-20 w-20 items-center justify-center rounded-[20px] text-3xl font-black text-white"
               style={{ backgroundImage: "linear-gradient(135deg,var(--accent-dark),var(--accent))" }}>H</div>
          {selectedVersion && (
            <div className="absolute bottom-3 left-4 right-4 z-10">
              <p className="text-[11px] font-semibold text-zinc-400">{selectedVersion.mcVersion}</p>
              <p className="text-[15px] font-black text-white">{selectedVersion.name}</p>
            </div>
          )}
        </div>

        {/* Launch */}
        <div className="flex-shrink-0 border-t border-white/[0.06] p-4">
          <button
            onClick={onInstallOrPlay}
            disabled={actionLoading || repairLoading || !selectedVersion}
            className="no-drag flex h-[46px] w-full items-center justify-center gap-2.5 rounded-[12px] text-[13px] font-bold disabled:cursor-not-allowed disabled:opacity-50"
            style={{ backgroundColor: "#fff", color: "#0e0e12", boxShadow: "0 4px 20px rgba(255,255,255,0.12)" }}
          >
            {actionLoading
              ? <div className="h-4 w-4 rounded-full border-2 border-zinc-400 border-t-transparent spin" />
              : <Play size={13} fill="#0e0e12" />}
            {buttonLabel}
          </button>
          <button onClick={onRepair} disabled={actionLoading || repairLoading || !selectedVersion}
            className="no-drag mt-2 flex h-8 w-full items-center justify-center gap-2 rounded-[9px] border border-white/[0.07] bg-white/[0.025] text-[10px] font-semibold text-zinc-500 hover:border-[var(--accent)]/30 hover:text-zinc-200 disabled:opacity-40">
            {repairLoading ? <Loader2 size={12} className="spin"/> : <Wrench size={12}/>}Проверить и восстановить файлы
          </button>

          {(actionLoading || repairLoading) && installProgress.phase && (
            <div className="mt-3">
              <div className="mb-1.5 flex justify-between text-[11px] text-zinc-500">
                <span className="truncate pr-2">{installProgress.label || progressStages[installProgress.phase] || "Подготовка"}</span>
                <span style={{ color: "var(--accent)" }}>
                  {Math.round(installProgress.percent)}%{installProgress.downloadedBytes > 0 ? ` · ${dlMb}${totalMb ? `/${totalMb}` : ""} MB` : ""}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                <div className="h-full rounded-full"
                     style={{ width: `${Math.min(100, installProgress.percent)}%`,
                              background: "linear-gradient(90deg,rgba(255,255,255,0.5),rgba(255,255,255,0.9))",
                              transition: "width 200ms ease" }} />
              </div>
            </div>
          )}
          {actionError && <p className="mt-2 text-[11px] text-rose-400">{actionError}</p>}
        </div>

        <div className="sidebar-links mt-auto flex-shrink-0 space-y-2 border-t border-white/[0.06] p-4">
          <p className="px-1 text-[9px] font-semibold uppercase tracking-[0.16em] text-zinc-600">Сообщество и покупки</p>
          <a href="https://funpay.com/users/16958892/" target="_blank" rel="noreferrer"
            className="community-link no-drag flex h-10 items-center justify-between rounded-[9px] border border-white/[0.07] bg-white/[0.035] px-3 text-[11px] font-semibold text-zinc-300 hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-white">
            <span className="flex items-center gap-2"><ShoppingBag size={14} className="text-[var(--accent)]" /> Купить подписку · FunPay</span>
            <ExternalLink size={12} className="text-zinc-600" />
          </a>
          <a href="https://t.me/HynixDlc" target="_blank" rel="noreferrer"
            className="community-link no-drag flex h-10 items-center justify-between rounded-[9px] border border-white/[0.07] bg-white/[0.035] px-3 text-[11px] font-semibold text-zinc-300 hover:border-sky-400/40 hover:bg-sky-400/[0.06] hover:text-white">
            <span className="flex items-center gap-2"><Send size={14} className="text-sky-300" /> Telegram · Hynix DLC</span>
            <ExternalLink size={12} className="text-zinc-600" />
          </a>
        </div>
      </div>

      {/* ── RIGHT ────────────────────────────────────────────────────────── */}
      <div className="launcher-content relative z-10 flex flex-1 flex-col overflow-hidden"
           style={{ background: "rgba(14,14,18,0.22)", backdropFilter: "blur(3px) saturate(120%)" }}>

        {/* Stats bar */}
        <StatsBar />

        {/* Liquid-glass tabs */}
        <div className="flex flex-shrink-0 items-center border-b border-white/[0.06] px-5 py-3">
          <TabBar tabs={TABS} active={activeTab} onChange={setActiveTab} />
        </div>

        {/* Content */}
        <div key={activeTab} className="no-drag tab-content flex-1 overflow-y-auto custom-scroll p-5">

          {activeTab === "Версии" && (
            <div className="space-y-2">
              {versionsLoading && (
                <div className="flex justify-center py-12">
                  <div className="h-6 w-6 rounded-full border-2 border-transparent spin" style={{ borderTopColor: "#fff" }} />
                </div>
              )}
              {!versionsLoading && versions.length === 0 && (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <p className="text-sm text-zinc-500">Версии не найдены</p>
                  <p className="mt-1 text-xs text-zinc-700">Проверь updates.json</p>
                </div>
              )}
              {versions.map(v => (
                <VersionRow key={v.id} version={v}
                  selected={v.id === selectedVersionId}
                  onSelect={() => onSelectVersion(v.id)}
                  onBuy={handleBuyVersion} />
              ))}
            </div>
          )}

          {activeTab === "Ресурспаки" && (
            <LibraryTab items={RESOURCE_PACKS} kind="ресурспаков" />
          )}

          {activeTab === "Моды" && (
            <LibraryTab items={modsCatalogLoaded ? mods : MODS} kind="модов" installable installedMods={installedMods}
              installingSlug={modInstallSlug} onInstall={onInstallMod} onRemove={onRemoveMod} canInstall={Boolean(selectedVersion?.canAccess)} />
          )}

          {activeTab === "Информация" && (
            <div className="space-y-3">
              <SubscriptionInfo authData={authData} />
              <InfoTab version={selectedVersion} onOpenConsole={handleOpenConsole} consoleError={consoleError} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
