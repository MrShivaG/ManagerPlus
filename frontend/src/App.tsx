import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Moon,
  Settings,
  Sun,
  Users,
  X,
} from "lucide-react";
import { api, setStoredToken, setUnauthorizedHandler } from "./api";
import type { ContentEntry, DashboardResponse, HealthResponse, PlatformKey, Profile } from "./types";
import { DashboardView } from "./components/DashboardView";
import { ContentView } from "./components/ContentView";
import { ProfilesView } from "./components/ProfilesView";
import { SettingsView } from "./components/SettingsView";
import { EntryEditorDrawer } from "./components/EntryEditorDrawer";
import { MetaTokenModal } from "./components/MetaTokenModal";
import { MetaPagePickerModal } from "./components/MetaPagePickerModal";
import { LoginView } from "./components/LoginView";

type NavTab = "dashboard" | "content" | "profiles" | "settings";

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved =
      localStorage.getItem("managerplus_theme") || localStorage.getItem("channelhub_theme");
    return saved ? saved === "dark" : false; // Default crisp Slice Light Mode
  });

  const [authChecking, setAuthChecking] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [authUser, setAuthUser] = useState<string | null>(null);

  const [nav, setNav] = useState<NavTab>("dashboard");
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string>("");
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);

  const [entries, setEntries] = useState<ContentEntry[]>([]);
  const [totalEntries, setTotalEntries] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [mediaFilter, setMediaFilter] = useState("all");
  const [loadingDash, setLoadingDash] = useState(false);
  const [loadingEntries, setLoadingEntries] = useState(false);

  const [editingEntry, setEditingEntry] = useState<ContentEntry | null>(null);
  const [metaModalProfile, setMetaModalProfile] = useState<Profile | null>(null);
  const [metaPickId, setMetaPickId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; isError: boolean } | null>(null);

  // Sync HTML .dark class cleanly
  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    localStorage.setItem("managerplus_theme", darkMode ? "dark" : "light");
  }, [darkMode]);

  // Debounce search text (300ms) so typing doesn't spam DB queries on 1 GB VPS
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const notify = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
  }, []);

  useEffect(() => {
    if (!toast || toast.isError) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  // Register global 401 handler
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAuthUser(null);
      notify("Session expired or signed out. Please sign in.", true);
    });
    return () => setUnauthorizedHandler(null);
  }, [notify]);

  const checkAuth = useCallback(async () => {
    setAuthChecking(true);
    try {
      const st = await api.getAuthStatus();
      setNeedsSetup(st.needsSetup);
      setAuthUser(st.authenticated ? st.username : null);
    } catch (err) {
      notify((err as Error).message, true);
    } finally {
      setAuthChecking(false);
    }
  }, [notify]);

  useEffect(() => {
    void checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get("connected");
    const oauthError = params.get("oauthError");
    const metaPick = params.get("metaPick");
    const pid = params.get("profileId");
    if (pid) setActiveProfileId(pid);
    if (metaPick) {
      setMetaPickId(metaPick);
      setNav("dashboard");
      window.history.replaceState({}, "", window.location.pathname);
    } else if (connected) {
      notify(`Connected ${connected.toUpperCase()} account successfully.`);
      setNav("dashboard");
      window.history.replaceState({}, "", window.location.pathname);
    } else if (oauthError) {
      notify(`OAuth error: ${oauthError}`, true);
      setNav("dashboard");
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [notify]);

  const loadProfilesAndHealth = useCallback(async () => {
    if (!authUser) return;
    try {
      const [h, p] = await Promise.all([api.getHealth(), api.getProfiles()]);
      setHealth(h);
      setProfiles(p.profiles);
      setActiveProfileId((prev) => {
        if (prev && p.profiles.some((x) => x._id === prev)) return prev;
        return p.profiles[0]?._id || "";
      });
    } catch (err) {
      notify((err as Error).message, true);
    }
  }, [authUser, notify]);

  const loadDashboard = useCallback(async () => {
    if (!authUser) return;
    setLoadingDash(true);
    try {
      const d = await api.getDashboard();
      setDashboard(d);
    } catch (err) {
      notify((err as Error).message, true);
    } finally {
      setLoadingDash(false);
    }
  }, [authUser, notify]);

  const loadEntries = useCallback(async () => {
    if (!authUser || !activeProfileId) {
      setEntries([]);
      setTotalEntries(0);
      setPages(1);
      return;
    }
    setLoadingEntries(true);
    try {
      const res = await api.getEntries({
        profileId: activeProfileId,
        page,
        limit: 25,
        search: debouncedSearch,
        status: statusFilter,
        media: mediaFilter,
      });
      setEntries(res.items);
      setTotalEntries(res.total);
      setPages(res.pages);
    } catch (err) {
      notify((err as Error).message, true);
    } finally {
      setLoadingEntries(false);
    }
  }, [authUser, activeProfileId, page, debouncedSearch, statusFilter, mediaFilter, notify]);

  useEffect(() => {
    void loadProfilesAndHealth();
  }, [loadProfilesAndHealth]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  function handleSignOut() {
    setStoredToken("");
    setAuthUser(null);
    setProfiles([]);
    setDashboard(null);
    setEntries([]);
    setEditingEntry(null);
  }

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center text-xs text-gh-muted font-mono">
        Checking ManagerPlus session...
      </div>
    );
  }

  if (!authUser) {
    return (
      <LoginView
        needsSetup={needsSetup}
        darkMode={darkMode}
        onToggleTheme={() => setDarkMode((d) => !d)}
        onAuthenticated={(uname) => {
          setNeedsSetup(false);
          setAuthUser(uname);
        }}
      />
    );
  }

  const activeProfile = profiles.find((p) => p._id === activeProfileId) || null;

  async function handleRunScheduler() {
    try {
      const res = await api.runSchedulerNow();
      notify(`Scheduler checked due queue: processed ${res.processed} upload(s).`);
      void loadDashboard();
      void loadEntries();
    } catch (err) {
      notify((err as Error).message, true);
    }
  }

  async function handlePublishJobNow(entryId: string, platform: PlatformKey) {
    try {
      const res = await api.publishEntry(entryId, {
        action: "publish_now",
        platforms: [platform],
      });
      const r = res.results[platform];
      notify(
        r?.ok ? `${platform.toUpperCase()} uploaded: ${r.postUrl}` : r?.error || "Upload failed",
        !r?.ok
      );
      void loadDashboard();
      void loadEntries();
    } catch (err) {
      notify((err as Error).message, true);
    }
  }

  async function handleOpenDashboardEntry(entryId: string, profileId: string) {
    setActiveProfileId(profileId);
    setNav("content");
    const existing = entries.find((e) => e._id === entryId);
    if (existing) {
      setEditingEntry(existing);
      return;
    }
    try {
      const res = await api.getEntryById(entryId);
      setEditingEntry(res.entry);
    } catch (err) {
      notify((err as Error).message, true);
    }
  }

  async function handleConnectYouTube(profileId: string) {
    try {
      const { authUrl } = await api.getYouTubeOAuthUrl(profileId);
      window.location.href = authUrl;
    } catch (err) {
      notify((err as Error).message, true);
    }
  }

  async function handleConnectMetaOAuth(profileId: string, force = false) {
    try {
      const res = await api.getMetaOAuthUrl(profileId, force);
      if (res.pickId) {
        setMetaPickId(res.pickId);
        return;
      }
      if (res.authUrl) {
        window.location.href = res.authUrl;
      }
    } catch (err) {
      notify((err as Error).message, true);
    }
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-64 shrink-0 glass-panel lg:min-h-screen border-b lg:border-b-0 lg:border-r border-gh-border p-4 flex flex-col gap-5">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl slice-gradient-btn flex items-center justify-center font-bold text-xs">
              M+
            </div>
            <div>
              <div className="text-sm font-bold text-gh-text tracking-tight">ManagerPlus</div>
              <div className="text-[10px] text-gh-muted font-mono">Multi-Account Studio</div>
            </div>
          </div>

          <button
            onClick={() => setDarkMode((d) => !d)}
            title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
            className="p-2 rounded-xl glass-well hover:border-gh-borderStrong text-gh-text transition"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5 text-gh-orange" /> : <Moon className="w-3.5 h-3.5 text-gh-blue" />}
          </button>
        </div>

        {/* Profile Selector */}
        <div>
          <label className="block text-[10px] font-mono uppercase tracking-wider text-gh-muted px-1 mb-1.5">
            Active Content Profile
          </label>
          <select
            value={activeProfileId}
            onChange={(e) => {
              setActiveProfileId(e.target.value);
              setPage(1);
            }}
            className="w-full px-2.5 py-2 text-xs gh-input"
          >
            {profiles.length === 0 ? (
              <option value="">No profiles yet</option>
            ) : (
              profiles.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name}
                </option>
              ))
            )}
          </select>
        </div>

        <nav className="flex lg:flex-col gap-1 overflow-x-auto">
          {(
            [
              { id: "dashboard", label: "Home Dashboard", icon: LayoutDashboard },
              { id: "content", label: "Content & Bulk", icon: FileSpreadsheet },
              { id: "profiles", label: "Profiles & Growth", icon: Users },
              { id: "settings", label: "System & Security", icon: Settings },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = nav === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setNav(item.id)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                  active
                    ? "bg-gh-blue/15 text-gh-blue border border-gh-blue/30"
                    : "text-gh-muted hover:text-gh-text hover:bg-gh-blue/[0.06] border border-transparent"
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? "text-gh-blue" : "text-gh-subtle"}`} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="hidden lg:block mt-auto pt-4 border-t border-gh-border text-[11px] space-y-2 text-gh-muted">
          <div className="flex items-center justify-between">
            <span>Owner</span>
            <span className="font-mono text-gh-text">{authUser}</span>
          </div>
          <div className="flex items-center justify-between">
            <span>MongoDB Atlas</span>
            <span className={health?.db.connected ? "text-gh-green font-mono" : "text-gh-red font-mono"}>
              {health?.db.connected ? "online" : "offline"}
            </span>
          </div>
          {activeProfile && (
            <div className="flex items-center justify-between">
              <span>Connected</span>
              <span className="font-mono text-gh-text">
                {[
                  activeProfile.accounts.youtube.connected ? "YT" : null,
                  activeProfile.accounts.instagram.connected ? "IG" : null,
                  activeProfile.accounts.facebook.connected ? "FB" : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || "none"}
              </span>
            </div>
          )}
          <button
            onClick={handleSignOut}
            className="w-full mt-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-xl glass-well hover:border-gh-red/40 hover:text-gh-red text-xs font-medium transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 md:p-6 max-w-[1440px] w-full mx-auto">
        {toast && (
          <div
            className={`mb-4 px-4 py-2.5 rounded-2xl border text-xs flex items-center justify-between gap-3 glass-panel ${
              toast.isError
                ? "border-gh-red/40 text-gh-red"
                : "border-gh-green/40 text-gh-green"
            }`}
          >
            <div className="flex items-center gap-2">
              {toast.isError ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span>{toast.msg}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Close notification"
              title="Dismiss"
              className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-current opacity-75 hover:opacity-100 shrink-0 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {nav === "dashboard" && (
          <DashboardView
            dashboard={dashboard}
            health={health}
            profiles={profiles}
            loading={loadingDash}
            onRefresh={() => {
              void loadProfilesAndHealth();
              void loadDashboard();
            }}
            onRunScheduler={() => void handleRunScheduler()}
            onOpenEntry={(eid, pid) => void handleOpenDashboardEntry(eid, pid)}
            onPublishJobNow={(eid, plat) => void handlePublishJobNow(eid, plat)}
            onOpenProfileContent={(pid) => {
              setActiveProfileId(pid);
              setPage(1);
              setNav("content");
            }}
            onOpenMetaTokens={setMetaModalProfile}
            onConnectYouTube={(pid) => void handleConnectYouTube(pid)}
            onConnectMetaOAuth={(pid) => void handleConnectMetaOAuth(pid)}
            onCreatedProfile={(pid) => {
              setActiveProfileId(pid);
              void loadProfilesAndHealth();
              void loadDashboard();
            }}
            onNotify={notify}
          />
        )}

        {nav === "content" && (
          <ContentView
            profile={activeProfile}
            entries={entries}
            total={totalEntries}
            page={page}
            pages={pages}
            search={searchInput}
            statusFilter={statusFilter}
            mediaFilter={mediaFilter}
            loading={loadingEntries}
            onSearchChange={setSearchInput}
            onStatusChange={(val) => {
              setStatusFilter(val);
              setPage(1);
            }}
            onMediaFilterChange={(val) => {
              setMediaFilter(val);
              setPage(1);
            }}
            onPageChange={setPage}
            onOpenEntry={setEditingEntry}
            onReload={() => {
              void loadEntries();
              void loadDashboard();
              void loadProfilesAndHealth();
            }}
            onNotify={notify}
          />
        )}

        {nav === "profiles" && (
          <ProfilesView
            profiles={profiles}
            health={health}
            onSelectProfile={(id) => {
              setActiveProfileId(id);
              setNav("content");
            }}
            onConnectMetaOAuth={(pid) => void handleConnectMetaOAuth(pid)}
            onRefreshProfiles={() => {
              void loadProfilesAndHealth();
              void loadDashboard();
            }}
            onNotify={notify}
          />
        )}

        {nav === "settings" && (
          <SettingsView health={health} username={authUser} onNotify={notify} />
        )}
      </main>

      <EntryEditorDrawer
        entry={editingEntry}
        onClose={() => setEditingEntry(null)}
        onUpdated={(updated) => {
          setEditingEntry(updated);
          setEntries((prev) => prev.map((e) => (e._id === updated._id ? updated : e)));
          void loadDashboard();
        }}
        onDeleted={(id) => {
          setEntries((prev) => prev.filter((e) => e._id !== id));
          void loadDashboard();
          void loadProfilesAndHealth();
        }}
        onNotify={notify}
      />

      <MetaTokenModal
        profileId={metaModalProfile?._id || null}
        profileName={metaModalProfile?.name}
        onClose={() => setMetaModalProfile(null)}
        onSaved={() => {
          void loadProfilesAndHealth();
          void loadDashboard();
        }}
        onNotify={notify}
      />

      <MetaPagePickerModal
        pickId={metaPickId}
        onClose={() => setMetaPickId(null)}
        onSelected={() => {
          void loadProfilesAndHealth();
          void loadDashboard();
        }}
        onNotify={notify}
      />
    </div>
  );
}
