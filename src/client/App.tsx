import { useCallback, useEffect, useRef, useState, type FC } from "hono/jsx/dom";
import { LibraryView } from "./components/LibraryView";
import { QueueView } from "./components/QueueView";
import { QuickBar } from "./components/QuickBar";
import { SettingsView } from "./components/SettingsView";
import { Sidebar } from "./components/Sidebar";
import type { QueueFilter, StatusResponse, TabId } from "./types";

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
  const [activeTab, setActiveTab] = useState<TabId>("queue");
  const [queueFilter, setQueueFilter] = useState<QueueFilter>("active");
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; visible: boolean }>({
    msg: "",
    visible: false,
  });

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoSelectedRef = useRef(false);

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
      setSelectedJobId((cur) => {
        const jobs = data.jobs ?? [];
        if (cur && jobs.some((j) => j.video_id === cur)) return cur;
        if (!autoSelectedRef.current && jobs.length > 0 && window.innerWidth > 960) {
          autoSelectedRef.current = true;
          return (jobs.find((j) => j.status === "running") ?? jobs[0]).video_id;
        }
        return cur && !jobs.some((j) => j.video_id === cur) ? null : cur;
      });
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
  const targetLang = state?.config?.targetLang || boot.targetLang;
  const concurrency = state?.config?.seasonConcurrency || boot.concurrency;
  const effectiveNow = now + clockOffsetMs;

  const copyManifest = () => {
    void navigator.clipboard?.writeText(boot.manifestUrl);
    showToast("Link do addon copiado");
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
    setSelectedJobId(null);
    await refresh();
  };

  const deleteSubtitle = async (videoId: string) => {
    await fetch(`/api/subtitles/${encodeURIComponent(videoId)}`, { method: "DELETE" });
    showToast("Legenda removida");
    await refresh();
  };

  return (
    <>
      <div class="shell">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          targetLang={targetLang}
          manifestUrl={boot.manifestUrl}
          jobs={jobs}
          subtitles={subtitles}
          now={effectiveNow}
          onCopyManifest={copyManifest}
        />

        <div class="workspace">
          <QuickBar
            onToast={showToast}
            onEnqueued={(msg) => {
              showToast(msg);
              setActiveTab("queue");
              setQueueFilter("active");
              void refresh();
            }}
          />

          <div class="views-area">
            <QueueView
              active={activeTab === "queue"}
              jobs={jobs}
              concurrency={concurrency}
              now={effectiveNow}
              filter={queueFilter}
              selectedJobId={selectedJobId}
              onChangeFilter={setQueueFilter}
              onSelectJob={(id) => {
                autoSelectedRef.current = true;
                setSelectedJobId(id);
              }}
              onCancelJob={(id) => void cancelJob(id)}
              onRetryJob={(id) => void retryJob(id)}
              onRetryAllErrors={() => void retryAllErrors()}
              onCancelAll={() => void cancelAll()}
              onClearInactive={() => void clearInactive()}
            />

            <LibraryView
              active={activeTab === "library"}
              subtitles={subtitles}
              onDeleteSubtitle={(id) => void deleteSubtitle(id)}
            />

            <SettingsView
              active={activeTab === "settings"}
              initialConcurrency={boot.concurrency}
              initialBatchSize={boot.batchSize}
              onSaved={() => void refresh()}
              onToast={showToast}
            />
          </div>
        </div>
      </div>

      <div class={`toast${toast.visible ? " show" : ""}`} role="status">
        {toast.msg}
      </div>
    </>
  );
};
