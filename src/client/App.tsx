import { useCallback, useEffect, useMemo, useRef, useState, type FC } from "hono/jsx/dom";
import { ProjectsView } from "./components/ProjectsView";
import { QueueView } from "./components/QueueView";
import { QuickBar } from "./components/QuickBar";
import { SettingsView } from "./components/SettingsView";
import { ShowView, type EpisodeTab } from "./components/ShowView";
import { Sidebar } from "./components/Sidebar";
import { buildShowGroups } from "./groupShows";
import type { DrawerTab, QueueFilter, StatusResponse, TabId } from "./types";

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
    setEpSubTab(tab === "console" ? "console" : "subtitle");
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
    showToast("Link do manifest copiado");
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
    showToast("Reenfileirado");
    await refresh();
  };

  const retryMany = async (videoIds: string[]) => {
    await Promise.all(
      videoIds.map((id) => fetch(`/api/jobs/${encodeURIComponent(id)}/retry`, { method: "POST" }))
    );
    showToast(`${videoIds.length} episódios reenfileirados`);
    await refresh();
  };

  const retryAllErrors = async () => {
    const errs = jobs.filter((j) => j.status === "error").map((j) => j.video_id);
    await retryMany(errs);
    setQueueFilter("active");
  };

  const clearInactive = async () => {
    await fetch("/api/jobs", { method: "DELETE" });
    await refresh();
  };

  const deleteSubtitle = async (videoId: string) => {
    await fetch(`/api/subtitles/${encodeURIComponent(videoId)}`, { method: "DELETE" });
    showToast("Legenda removida");
    await refresh();
  };

  return (
    <>
      <div class="grid grid-cols-1 md:grid-cols-[68px_minmax(0,1fr)] min-h-screen md:h-screen md:overflow-hidden">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          targetLang={targetLang}
          manifestUrl={boot.manifestUrl}
          showCount={shows.length}
          jobs={jobs}
          onCopyManifest={copyManifest}
        />

        <div class="min-w-0 flex flex-col overflow-hidden">
          {!(activeTab === "shows" && selectedShow) && (
            <header class="px-5 md:px-10 py-4 shrink-0">
              <QuickBar
                onToast={showToast}
                onEnqueued={(msg) => {
                  showToast(msg);
                  void refresh();
                }}
              />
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
              onRetryShowErrors={(ids) => void retryMany(ids)}
              onCancelShowActive={(ids) => void cancelMany(ids)}
              onDeleteSubtitle={(id) => void deleteSubtitle(id)}
            />
          )}

          {activeTab === "shows" && !selectedShow && (
            <ProjectsView shows={shows} onOpenDrawer={openShow} />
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

      <div
        class={`fixed right-5 bottom-5 z-[70] bg-zinc-900 border border-zinc-700 text-zinc-100 px-4 py-2.5 rounded-xl text-[13px] font-medium shadow-2xl shadow-black/70 transition-all duration-150 pointer-events-none ${
          toast.visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-1.5"
        }`}
        role="status"
      >
        {toast.msg}
      </div>
    </>
  );
};
