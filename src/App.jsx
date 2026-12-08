import { useEffect, useMemo, useState } from "react";
import TopBar from "./components/TopBar";
import AuthPage from "./pages/AuthPage";
import DashboardPage from "./pages/DashboardPage";
import SettingsPage from "./pages/SettingsPage";
import AdminPage from "./pages/AdminPage";
import WavesBg from "./components/WavesBg";
import ClickWave from "./components/ClickWave";

const themes = {
  white:   { id: "white",   label: "Белоснежная", accent: "#e7dfdf", accentDark: "#d3cdcd" },
  sky:     { id: "sky",     label: "Небесная",    accent: "#8aa8ca", accentDark: "#76b6ff" },
  mint:    { id: "mint",    label: "Мята",         accent: "#34D399", accentDark: "#10B981" },
  banana:  { id: "banana",  label: "Банановая",   accent: "#FACC15", accentDark: "#EAB308" },
  grape:   { id: "grape",   label: "Виноград",    accent: "#8B5CF6", accentDark: "#7C3AED" },
  melon:   { id: "melon",   label: "Арбуз",       accent: "#fc6969", accentDark: "#cc5c5c" },
  lavanda: { id: "lavanda", label: "Лаванда",     accent: "#b57edc", accentDark: "#986bb8" },
  nefrit:  { id: "nefrit",  label: "Нефрит",      accent: "#00a86b", accentDark: "#048f5c" },
  biruza:  { id: "biruza",  label: "Бирюза",      accent: "#30d5c8", accentDark: "#29bbaf" },
};

const fallbackSettings = {
  ramGb: 6,
  gamePath: "C:\\HynixLoader",
  themeId: "sky",
  closeAfterLaunch: false,
  apiBaseUrl: "",
};

export default function App() {
  // ── auth ────────────────────────────────────────────────────────────────────
  const [authData, setAuthData]         = useState(null);
  const [pendingUser, setPendingUser]   = useState(null);
  const [authLoading, setAuthLoading]   = useState(true);

  // ── settings ────────────────────────────────────────────────────────────────
  const [settings, setSettings]               = useState(fallbackSettings);
  const [settingsLoading, setSettingsLoading] = useState(true);

  // ── nav ─────────────────────────────────────────────────────────────────────
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);

  // ── versions ────────────────────────────────────────────────────────────────
  const [versions, setVersions]                   = useState([]);
  const [versionsLoading, setVersionsLoading]     = useState(false);
  const [selectedVersionId, setSelectedVersionId] = useState("");

  // ── action ──────────────────────────────────────────────────────────────────
  const [actionLoading, setActionLoading]   = useState(false);
  const [actionError, setActionError]       = useState("");
  const [isInstalled, setIsInstalled]       = useState(false);
  const [installProgress, setInstallProgress] = useState({
    phase: "", label: "", percent: 0, downloadedBytes: 0, totalBytes: 0, totalKnown: false,
  });
  const [repairLoading, setRepairLoading] = useState(false);
  const [mods, setMods] = useState([]);
  const [modsCatalogLoaded, setModsCatalogLoaded] = useState(false);
  const [installedMods, setInstalledMods] = useState({});
  const [modInstallSlug, setModInstallSlug] = useState("");
  const [updateInfo, setUpdateInfo] = useState(null);
  const [updateInstalling, setUpdateInstalling] = useState(false);

  const theme           = themes[settings.themeId] || themes.sky;
  const selectedVersion = versions.find((v) => v.id === selectedVersionId) || null;

  const themeVars = useMemo(() => ({
    "--accent":      theme.accent,
    "--accent-dark": theme.accentDark,
    "--accent-soft": `${theme.accent}33`,
    "--accent-glow": `${theme.accent}88`,
  }), [theme]);

  // load saved auth
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const result = await window.hynixApi?.checkAuth?.();
        if (!alive) return;
        if (result?.ok && result.user?.plan) {
          setAuthData(result.user);
        } else if (result?.ok && result.needsKey) {
          setPendingUser(result.user);
        }
      } catch (error) {
        console.error("Failed to restore saved auth:", error);
      } finally {
        if (alive) setAuthLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  // load settings
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const loaded = await window.hynixApi?.getSettings?.();
        if (alive && loaded) setSettings((p) => ({ ...p, ...loaded }));
      } finally {
        if (alive) setSettingsLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  // load versions after auth
  useEffect(() => {
    if (!authData) return;
    let alive = true;
    (async () => {
      setVersionsLoading(true);
      try {
        const data = await window.hynixApi?.getVersions?.();
        if (!alive) return;
        const list = data?.versions || [];
        setVersions(list);
        if (list.length && !list.some((v) => v.id === selectedVersionId))
          setSelectedVersionId(list[0].id);
      } finally {
        if (alive) setVersionsLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [authData]);

  useEffect(() => {
    if (!authData) return undefined;
    let alive = true;
    const refreshVersions = async () => {
      try {
        const data = await window.hynixApi?.getVersions?.();
        if (alive && data?.versions) setVersions(data.versions);
      } catch (error) {
        console.error("Failed to refresh version access:", error);
      }
    };
    const interval = setInterval(refreshVersions, 60000);
    return () => {
      alive = false;
      clearInterval(interval);
    };
  }, [authData]);

  // Load the server-managed mod catalog; Electron falls back to the bundled catalog offline.
  useEffect(() => {
    if (!authData) return undefined;
    let alive = true;
    (async () => {
      try {
        const result = await window.hynixApi?.getModCatalog?.();
        if (alive && Array.isArray(result?.mods)) {
          setMods(result.mods);
          setModsCatalogLoaded(true);
        }
      } catch (error) {
        console.error("Failed to load mod catalog:", error);
      }
    })();
    return () => { alive = false; };
  }, [authData, settings.apiBaseUrl]);

  // Refresh installed-mod metadata whenever the selected game version changes.
  useEffect(() => {
    if (!selectedVersion) { setInstalledMods({}); return undefined; }
    let alive = true;
    (async () => {
      try {
        const result = await window.hynixApi?.getInstalledMods?.(selectedVersion.id);
        if (alive) setInstalledMods(result || {});
      } catch { if (alive) setInstalledMods({}); }
    })();
    return () => { alive = false; };
  }, [selectedVersion?.id, settings.gamePath]);

  // Check for a launcher release after login and periodically while the app is open.
  useEffect(() => {
    if (!authData) { setUpdateInfo(null); return undefined; }
    let alive = true;
    const check = async () => {
      try {
        const result = await window.hynixApi?.checkLauncherUpdate?.();
        if (alive) setUpdateInfo(result?.available ? result : null);
      } catch (error) {
        console.warn("Launcher update check failed:", error);
      }
    };
    check();
    const interval = setInterval(check, 15 * 60 * 1000);
    return () => { alive = false; clearInterval(interval); };
  }, [authData, settings.apiBaseUrl]);

  // Mod download progress uses a separate channel from Minecraft installation.
  useEffect(() => {
    if (!window.hynixApi?.onModInstallProgress) return undefined;
    return window.hynixApi.onModInstallProgress((payload) => {
      if (payload?.phase === "done") setModInstallSlug("");
    });
  }, []);

  // check installed
  useEffect(() => {
    if (!selectedVersion) { setIsInstalled(false); return; }
    let alive = true;
    (async () => {
      try {
        const ok = await window.hynixApi?.isClientInstalled?.(selectedVersion);
        if (alive) setIsInstalled(Boolean(ok));
      } catch {
        if (alive) setIsInstalled(false);
      }
    })();
    return () => { alive = false; };
  }, [selectedVersion?.id, settings.gamePath]);

  // install progress listener
  useEffect(() => {
    if (!window.hynixApi?.onInstallProgress) return;
    return window.hynixApi.onInstallProgress((p) => {
      setInstallProgress({
        phase:           p?.phase          || "",
        label:           p?.label          || "",
        percent:         Number(p?.percent || 0),
        downloadedBytes: Number(p?.downloadedBytes || 0),
        totalBytes:      Number(p?.totalBytes || 0),
        totalKnown:      Boolean(p?.totalKnown),
      });
    });
  }, []);

  useEffect(() => {
    if (!settingsOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setSettingsOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [settingsOpen]);

  // ── handlers ────────────────────────────────────────────────────────────────
  const handleAuth = (user) => {
    setAuthData(user);
    setPendingUser(null);
  };

  const handleLogout = async () => {
    await window.hynixApi?.logout?.();
    setAuthData(null);
    setPendingUser(null);
    setVersions([]);
    setSelectedVersionId("");
    setMods([]);
    setModsCatalogLoaded(false);
    setInstalledMods({});
    setSettingsOpen(false);
    setAdminOpen(false);
  };

  // Persist settings after a short pause so sliders and text fields do not
  // trigger dozens of overlapping writes while the user is editing.
  useEffect(() => {
    if (settingsLoading) return undefined;
    const timer = setTimeout(() => {
      window.hynixApi?.saveSettings?.(settings)?.catch((error) => {
        console.error("Failed to save settings:", error);
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [settings, settingsLoading]);

  const saveSettings = (partial) => {
    setSettings((current) => ({ ...current, ...partial }));
  };

  const saveApiBaseUrl = async (apiBaseUrl) => {
    const next = { ...settings, apiBaseUrl };
    setSettings(next);
    await window.hynixApi?.saveSettings?.(next);
  };

  const handlePickFolder = async () => {
    const path = await window.hynixApi?.pickFolder?.();
    if (path) saveSettings({ gamePath: path });
  };

  const handleInstallOrPlay = async () => {
    if (!selectedVersion) return;
    
    // Check if user has access to this version
    if (!selectedVersion.canAccess) {
      setActionError(`Эта версия требует ${selectedVersion.requiredPlan === "premium" ? "Premium" : "Beta"} подписку. Нажмите на иконку покупки.`);
      return;
    }
    
    setActionError("");
    setActionLoading(true);
    setInstallProgress({ phase: "", label: "", percent: 0, downloadedBytes: 0, totalBytes: 0, totalKnown: false });
    
    try {
      if (!isInstalled) {
        console.log("Installing client...");
        await window.hynixApi?.installClient?.(selectedVersion);
        // Проверяем статус после установки
        const installed = await window.hynixApi?.isClientInstalled?.(selectedVersion);
        setIsInstalled(installed);
      }
      
      console.log("Launching client...");
      await window.hynixApi?.launchClient?.(selectedVersion);
      setIsInstalled(true);
    } catch (err) {
      console.error("Error:", err);
      setActionError(err?.message ? String(err.message) : "Ошибка");
    } finally {
      setActionLoading(false);
      setInstallProgress({ phase: "", label: "", percent: 0, downloadedBytes: 0, totalBytes: 0, totalKnown: false });
    }
  };

  const handleRepair = async () => {
    if (!selectedVersion || repairLoading || actionLoading) return;
    setActionError(""); setRepairLoading(true);
    setInstallProgress({ phase: "", label: "Проверка файлов…", percent: 0, downloadedBytes: 0, totalBytes: 0, totalKnown: false });
    try {
      await window.hynixApi?.repairClient?.(selectedVersion);
      const installed = await window.hynixApi?.isClientInstalled?.(selectedVersion);
      setIsInstalled(Boolean(installed));
    } catch (error) {
      setActionError(error?.message || "Не удалось восстановить файлы.");
    } finally {
      setRepairLoading(false);
      setInstallProgress({ phase: "", label: "", percent: 0, downloadedBytes: 0, totalBytes: 0, totalKnown: false });
    }
  };

  const handleInstallMod = async (slug) => {
    if (!selectedVersion || !selectedVersion.canAccess || modInstallSlug) return;
    setModInstallSlug(slug);
    try {
      await window.hynixApi?.installMod?.(slug, selectedVersion.id);
      const next = await window.hynixApi?.getInstalledMods?.(selectedVersion.id);
      setInstalledMods(next || {});
    } catch (error) {
      setActionError(error?.message || "Не удалось установить мод.");
      setModInstallSlug("");
    }
  };

  const handleRemoveMod = async (slug) => {
    if (!selectedVersion) return;
    try {
      await window.hynixApi?.removeMod?.(slug, selectedVersion.id);
      const next = await window.hynixApi?.getInstalledMods?.(selectedVersion.id);
      setInstalledMods(next || {});
    } catch (error) {
      setActionError(error?.message || "Не удалось удалить мод.");
    }
  };

  const handleInstallUpdate = async () => {
    if (!updateInfo || updateInstalling) return;
    setUpdateInstalling(true);
    try {
      const result = await window.hynixApi?.installLauncherUpdate?.(updateInfo);
      if (result?.manual) setUpdateInstalling(false);
    } catch (error) {
      setActionError(error?.message || "Не удалось установить обновление.");
      setUpdateInstalling(false);
    }
  };

  const handleClose    = () => window.hynixWindow?.close?.()    || window.close();
  const handleMinimize = () => window.hynixWindow?.minimize?.();

  // ── splash ──────────────────────────────────────────────────────────────────
  if (authLoading || settingsLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#111114]" style={themeVars}>
        <div className="h-7 w-7 rounded-full border-2 border-transparent spin"
             style={{ borderTopColor: "var(--accent)" }} />
      </div>
    );
  }

  // ── auth gate ───────────────────────────────────────────────────────────────
  if (!authData) {
    return (
      <div style={themeVars}>
        <AuthPage onAuth={handleAuth} onExit={handleClose} initialUser={pendingUser} />
      </div>
    );
  }

  // ── main ────────────────────────────────────────────────────────────────────
  return (
    <div className="h-screen w-screen overflow-hidden bg-transparent p-0" style={themeVars}>
      <div className="relative flex h-full flex-col overflow-hidden rounded-[14px] border border-white/[0.07] bg-[#0e0e12]/80">

        {/* Волны на всём лоадере — самый нижний слой */}
        <WavesBg opacity={0.55} layers={7} color={theme.accent} />

        <TopBar
          authData={authData}
          onLogout={handleLogout}
          onSettings={() => setSettingsOpen((open) => !open)}
          onMinimize={handleMinimize}
          onClose={handleClose}
          settingsActive={settingsOpen}
          onAdmin={() => { if (!authData?.isAdmin) return; setSettingsOpen(false); setAdminOpen((open) => !open); }}
          adminActive={adminOpen}
          updateInfo={updateInfo}
          updateInstalling={updateInstalling}
          onInstallUpdate={handleInstallUpdate}
        />

        <div className="flex flex-1 overflow-hidden">
          <DashboardPage
            versions={versions}
            versionsLoading={versionsLoading}
            selectedVersionId={selectedVersionId}
            onSelectVersion={setSelectedVersionId}
            selectedVersion={selectedVersion}
            isInstalled={isInstalled}
            actionLoading={actionLoading}
            actionError={actionError}
            installProgress={installProgress}
            onInstallOrPlay={handleInstallOrPlay}
            authData={authData}
            onOpenConsole={() => window.hynixApi.openDevTools()}
            mods={mods}
            modsCatalogLoaded={modsCatalogLoaded}
            installedMods={installedMods}
            modInstallSlug={modInstallSlug}
            onInstallMod={handleInstallMod}
            onRemoveMod={handleRemoveMod}
            onRepair={handleRepair}
            repairLoading={repairLoading}
          />
        </div>

        {adminOpen && authData?.isAdmin && (
          <div className="settings-overlay no-drag absolute inset-0 z-40 flex items-center justify-center p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setAdminOpen(false); }}>
            <div className="page-transition h-[min(88vh,590px)] w-[min(900px,calc(100vw-32px))] overflow-hidden rounded-[16px] border border-white/[0.1] bg-[#111114]/[.98] shadow-2xl">
              <AdminPage apiBaseUrl={settings.apiBaseUrl} adminToken={settings.adminToken} onSaveApiBaseUrl={saveApiBaseUrl} onSaveAdminToken={(adminToken) => saveSettings({ adminToken })} onClose={() => setAdminOpen(false)} />
            </div>
          </div>
        )}

        {settingsOpen && (
          <div className="settings-overlay no-drag absolute inset-0 z-30 flex items-center justify-center p-4"
               onMouseDown={(event) => {
                 if (event.target === event.currentTarget) setSettingsOpen(false);
               }}>
            <div className="settings-modal page-transition h-[min(82vh,540px)] w-[min(500px,calc(100vw-32px))] overflow-hidden rounded-[16px] border border-white/[0.1] bg-[#111114]/95 shadow-2xl">
              <SettingsPage
                settings={settings}
                themes={Object.values(themes)}
                onSettingsChange={saveSettings}
                onPickFolder={handlePickFolder}
                authData={authData}
                onAuthUpdate={setAuthData}
                onLogout={handleLogout}
                onClose={() => setSettingsOpen(false)}
              />
            </div>
          </div>
        )}

        <ClickWave color={theme.accent} />
      </div>
    </div>
  );
}
