import { useCallback, useEffect, useMemo, useRef, useState, type FC } from "hono/jsx/dom";
import { ProjectsView } from "./components/ProjectsView";
import { QueueView } from "./components/QueueView";
import { SettingsView } from "./components/SettingsView";
import { ShowDrawer } from "./components/ShowDrawer";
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

  const [drawerShowId, setDrawerShowId] = useState<string | null>(null);
  const [drawerVideoId, setDrawerVideoId] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>("episodes");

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
  const drawerShow = drawerShowId ? shows.find((s) => s.imdbId === drawerShowId) ?? null : null;

  const targetLang = state?.config?.targetLang || boot.targetLang;
  const concurrency = state?.config?.seasonConcurrency || boot.concurrency;
  const effectiveNow = now + clockOffsetMs;

  const openDrawer = useCallback((imdbId: string, videoId?: string, tab: DrawerTab = "episodes") => {
    setDrawerShowId(imdbId);
    setDrawerVideoId(videoId ?? null);
    setDrawerTab(tab);
  }, []);

  const closeDrawer = useCallback(() => {
    setDrawerShowId(null);
    setDrawerVideoId(null);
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

  const retryAllErrors = async () => {
    const errs = jobs.filter((j) => j.status === "error");
    await Promise.all(
      errs.map((j) => fetch(`/api/jobs/${encodeURIComponent(j.video_id)}/retry`, { method: "POST" }))
    );
    showToast(`${errs.length} episódios reenfileirados`);
    setQueueFilter("active");
    await refresh();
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
      <div class="grid grid-cols-1 md:grid-cols-[224px_minmax(0,1fr)] min-h-screen md:h-screen md:overflow-hidden bg-[#0F0E15]">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          targetLang={targetLang}
          manifestUrl={boot.manifestUrl}
          showCount={shows.length}
          jobs={jobs}
          now={effectiveNow}
          onCopyManifest={copyManifest}
        />

        <div class="md:p-2.5 md:pl-0 md:h-screen md:overflow-hidden flex">
          <main class="flex-1 min-w-0 bg-[#14121D] md:border md:border-[#262335] md:rounded-xl flex flex-col overflow-hidden relative">
            {activeTab === "shows" && (
              <ProjectsView
                shows={shows}
                onOpenDrawer={openDrawer}
                onEnqueued={(msg) => {
                  showToast(msg);
                  void refresh();
                }}
                onToast={showToast}
              />
            )}

            {activeTab === "queue" && (
              <QueueView
                jobs={jobs}
                concurrency={concurrency}
                now={effectiveNow}
                filter={queueFilter}
                onChangeFilter={setQueueFilter}
                onInspectJob={openDrawer}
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
          </main>
        </div>
      </div>

      <ShowDrawer
        show={drawerShow}
        selectedVideoId={drawerVideoId}
        activeTab={drawerTab}
        now={effectiveNow}
        onChangeTab={setDrawerTab}
        onSelectEpisode={setDrawerVideoId}
        onClose={closeDrawer}
        onCancelJob={(id) => void cancelJob(id)}
        onRetryJob={(id) => void retryJob(id)}
        onDeleteSubtitle={(id) => void deleteSubtitle(id)}
      />

      <div
        class={`fixed right-5 bottom-5 z-[70] bg-[#1F1C2C] border border-[#38334D] text-[#F2F1F7] px-4 py-2.5 rounded-lg text-[13px] font-medium shadow-2xl shadow-black/50 transition-all duration-150 pointer-events-none ${
          toast.visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-1.5"
        }`}
        role="status"
      >
        {toast.msg}
      </div>
    </>
  );
};
