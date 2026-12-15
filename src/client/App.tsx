import { useCallback, useEffect, useMemo, useRef, useState, type FC } from "hono/jsx/dom";
import { css, cx } from "hono/jsx/dom/css";
import { ProjectsView } from "./components/ProjectsView";
import { QueueView } from "./components/QueueView";
import { QuickBar } from "./components/QuickBar";
import { SettingsView } from "./components/SettingsView";
import { ShowView, type EpisodeTab } from "./components/ShowView";
import { Sidebar } from "./components/Sidebar";
import { buildShowGroups } from "./groupShows";
import { globalStyles } from "./styles";
import type { DrawerTab, QueueFilter, StatusResponse, TabId } from "./types";

const shellCls = css`
  display: grid;
  grid-template-columns: 212px minmax(0, 1fr);
  height: 100vh;
  overflow: hidden;
  @media (max-width: 1120px) and (min-width: 769px) {
    grid-template-columns: 64px minmax(0, 1fr);
  }
  @media (max-width: 768px) {
    grid-template-columns: 1fr;
    height: auto;
    min-height: 100vh;
    overflow: visible;
  }
`;

const mainCol = css`
  min-width: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--bg);
`;

const topHeader = css`
  padding: 16px 40px 14px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
  @media (max-width: 768px) {
    padding: 12px 18px;
  }
`;

const topHeaderInner = css`
  max-width: 1360px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
`;

const toastCls = css`
  position: fixed;
  right: 22px;
  bottom: 22px;
  z-index: 70;
  background: var(--elevated);
  border: 1px solid var(--border-hi);
  color: var(--ink);
  padding: 10px 16px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 500;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.72);
  transition: opacity 150ms ease, transform 150ms ease;
  pointer-events: none;
  opacity: 0;
  transform: translateY(6px);
`;

const toastShow = css`
  opacity: 1;
  transform: translateY(0);
`;

interface BootData {
  targetLang: string;
  manifestUrl: string;
  concurrency: number;
  batchSize: number;
}

export const App: FC<{ boot: BootData }> = ({ boot }) => {
  const [state, setState] = useState<StatusResponse | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [activeTab, setActiveTab] = useState<TabId>("shows");
  const [queueFilter, setQueueFilter] = useState<QueueFilter>("active");

  const [selectedShowId, setSelectedShowId] = useState<string | null>(null);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [epSubTab, setEpSubTab] = useState<EpisodeTab>("subtitle");

  const [toast, setToast] = useState<{ msg: string; visible: boolean }>({
    msg: "",
    visible: false,
  });

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast({ msg, visible: true });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast((prev) => ({ ...prev, visible: false }));
    }, 2600);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/status");
      if (!res.ok) return;
      const data = (await res.json()) as StatusResponse;
      setState(data);
      if (data.serverNow) setClockOffsetMs(data.serverNow - Date.now());
    } catch {
      // keep last known state on transient network glitch
    }
  }, []);

  useEffect(() => {
    void refresh();
    const poll = setInterval(() => void refresh(), 2000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [refresh]);

  const jobs = state?.jobs ?? [];
  const subtitles = state?.subtitles ?? [];
  const shows = useMemo(() => buildShowGroups(jobs, subtitles), [jobs, subtitles]);
  const selectedShow = selectedShowId ? shows.find((s) => s.imdbId === selectedShowId) ?? null : null;

  const targetLang = state?.config?.targetLang || boot.targetLang;
  const concurrency = state?.config?.seasonConcurrency || boot.concurrency;
  const effectiveNow = now + clockOffsetMs;

  const openShow = useCallback((imdbId: string, videoId?: string, tab?: DrawerTab) => {
    setActiveTab("shows");
    setSelectedShowId(imdbId);
    setSelectedVideoId(videoId ?? null);
    setEpSubTab(tab === "console" ? "console" : tab === "metrics" ? "metrics" : "subtitle");
  }, []);

  const handleSelectTab = useCallback((tab: TabId) => {
    setActiveTab(tab);
    if (tab === "shows") {
      setSelectedShowId(null);
      setSelectedVideoId(null);
    }
  }, []);

  const copyManifest = () => {
    void navigator.clipboard?.writeText(boot.manifestUrl);
    showToast("Link copiado");
  };

  const cancelJob = async (videoId: string) => {
    await fetch(`/api/jobs/${encodeURIComponent(videoId)}/cancel`, { method: "POST" });
    showToast("Tradução cancelada");
    await refresh();
  };

  const cancelMany = async (videoIds: string[]) => {
    await Promise.all(
      videoIds.map((id) => fetch(`/api/jobs/${encodeURIComponent(id)}/cancel`, { method: "POST" }))
    );
    showToast(`${videoIds.length} traduções canceladas`);
    await refresh();
  };

  const cancelAll = async () => {
    const res = await fetch("/api/jobs/cancel-all", { method: "POST" });
    const data = (await res.json()) as { cancelledActive?: number; cancelledQueued?: number };
    showToast(`Cancelados: ${(data.cancelledActive ?? 0) + (data.cancelledQueued ?? 0)}`);
    await refresh();
  };

  const retryJob = async (videoId: string) => {
    await fetch(`/api/jobs/${encodeURIComponent(videoId)}/retry`, { method: "POST" });
    showToast("Adicionado à fila");
    await refresh();
  };

  const retryMany = async (videoIds: string[]) => {
    await Promise.all(
      videoIds.map((id) => fetch(`/api/jobs/${encodeURIComponent(id)}/retry`, { method: "POST" }))
    );
    showToast(`${videoIds.length} episódios na fila`);
    await refresh();
  };

  const retryAllErrors = async () => {
    const errs = jobs.filter((j) => j.status === "error").map((j) => j.video_id);
    await retryMany(errs);
    setQueueFilter("active");
  };

  const clearInactive = async () => {
    await fetch("/api/jobs", { method: "DELETE" });
    showToast("Histórico limpo");
    await refresh();
  };

  const deleteSubtitle = async (videoId: string) => {
    await fetch(`/api/subtitles/${encodeURIComponent(videoId)}`, { method: "DELETE" });
    showToast("Legenda removida");
    await refresh();
  };

  const retranslateEpisode = async (videoId: string, mediaType: string) => {
    await fetch(`/api/subtitles/${encodeURIComponent(videoId)}`, { method: "DELETE" });
    await fetch("/api/translate/episode", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ videoId, mediaType }),
    });
    showToast("Re-tradução iniciada");
    setEpSubTab("console");
    await refresh();
  };

  return (
    <div class={globalStyles}>
      <div class={shellCls}>
        <Sidebar
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          targetLang={targetLang}
          manifestUrl={boot.manifestUrl}
          showCount={shows.length}
          jobs={jobs}
          onCopyManifest={copyManifest}
        />

        <div class={mainCol}>
          {!(activeTab === "shows" && selectedShow) && (
            <header class={topHeader}>
              <div class={topHeaderInner}>
                <QuickBar
                  onToast={showToast}
                  onEnqueued={(msg) => {
                    showToast(msg);
                    void refresh();
                  }}
                />
              </div>
            </header>
          )}

          {activeTab === "shows" && selectedShow && (
            <ShowView
              show={selectedShow}
              selectedVideoId={selectedVideoId}
              activeSubTab={epSubTab}
              now={effectiveNow}
              onBack={() => {
                setSelectedShowId(null);
                setSelectedVideoId(null);
              }}
              onSelectEpisode={setSelectedVideoId}
              onChangeSubTab={setEpSubTab}
              onCancelJob={(id) => void cancelJob(id)}
              onRetryJob={(id) => void retryJob(id)}
              onRetranslateEpisode={(id, mt) => void retranslateEpisode(id, mt)}
              onRetryShowErrors={(ids) => void retryMany(ids)}
              onCancelShowActive={(ids) => void cancelMany(ids)}
              onDeleteSubtitle={(id) => void deleteSubtitle(id)}
              onToast={showToast}
            />
          )}

          {activeTab === "shows" && !selectedShow && (
            <ProjectsView
              shows={shows}
              jobs={jobs}
              onOpenDrawer={openShow}
              onOpenQueue={() => setActiveTab("queue")}
            />
          )}

          {activeTab === "queue" && (
            <QueueView
              jobs={jobs}
              concurrency={concurrency}
              now={effectiveNow}
              filter={queueFilter}
              onChangeFilter={setQueueFilter}
              onInspectJob={openShow}
              onCancelJob={(id) => void cancelJob(id)}
              onRetryJob={(id) => void retryJob(id)}
              onRetryAllErrors={() => void retryAllErrors()}
              onCancelAll={() => void cancelAll()}
              onClearInactive={() => void clearInactive()}
            />
          )}

          {activeTab === "settings" && (
            <SettingsView
              initialConcurrency={boot.concurrency}
              initialBatchSize={boot.batchSize}
              onSaved={() => void refresh()}
              onToast={showToast}
            />
          )}
        </div>
      </div>

      <div class={cx(toastCls, toast.visible && toastShow)}>{toast.msg}</div>
    </div>
  );
};
