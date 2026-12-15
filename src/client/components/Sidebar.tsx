import type { FC } from "hono/jsx/dom";
import { css, cx } from "hono/jsx/dom/css";
import { Captions, Copy, ExternalLink, Library, ListVideo, Settings } from "lucide";
import { numCls } from "../styles";
import type { JobRecord, TabId } from "../types";
import { Icon } from "./Icon";

const railCls = css`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 16px 0;
  background: var(--bg);
  border-right: 1px solid rgba(39, 39, 42, 0.8);
  user-select: none;
  flex-shrink: 0;
  @media (max-width: 768px) {
    flex-direction: row;
    justify-content: space-between;
    padding: 8px 12px;
    border-right: 0;
    border-bottom: 1px solid rgba(39, 39, 42, 0.8);
  }
`;

const logoBtn = css`
  width: 36px;
  height: 36px;
  border-radius: 10px;
  border: 0;
  background: var(--ink);
  color: var(--bg);
  display: grid;
  place-items: center;
  cursor: pointer;
  margin-bottom: 14px;
  transition: background 120ms ease;
  &:hover {
    background: #ffffff;
  }
  @media (max-width: 768px) {
    margin-bottom: 0;
  }
`;

const navGroup = css`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  @media (max-width: 768px) {
    flex-direction: row;
  }
`;

const navBtn = css`
  position: relative;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  border: 0;
  background: transparent;
  color: var(--subtle);
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease;
  &:hover {
    background: var(--elevated);
    color: var(--ink);
  }
`;

const navBtnActive = css`
  background: var(--hover);
  color: var(--ink);
`;

const badgeCls = css`
  position: absolute;
  top: -2px;
  right: -2px;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--ink);
  color: var(--bg);
  font-size: 10px;
  font-weight: 600;
  display: grid;
  place-items: center;
`;

const badgeErr = css`
  background: var(--err);
  color: #ffffff;
`;

const spacerCls = css`
  flex: 1;
  @media (max-width: 768px) {
    display: none;
  }
`;

interface SidebarProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  targetLang: string;
  manifestUrl: string;
  showCount: number;
  jobs: JobRecord[];
  onCopyManifest: () => void;
}

export const Sidebar: FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  targetLang,
  manifestUrl,
  jobs,
  onCopyManifest,
}) => {
  const running = jobs.filter((j) => j.status === "running").length;
  const queued = jobs.filter((j) => j.status === "queued").length;
  const errored = jobs.filter((j) => j.status === "error").length;
  const activeCount = running + queued;
  const stremioInstallUrl = manifestUrl.replace(/^https?:\/\//, "stremio://");

  return (
    <aside class={railCls}>
      <button
        type="button"
        class={logoBtn}
        title={`Cabine de Legendas (${targetLang})`}
        onClick={() => onSelectTab("shows")}
      >
        <Icon icon={Captions} size={18} strokeWidth={2.2} />
      </button>

      <nav class={navGroup} aria-label="Navegação principal">
        <button
          type="button"
          class={cx(navBtn, activeTab === "shows" && navBtnActive)}
          title="Biblioteca"
          onClick={() => onSelectTab("shows")}
        >
          <Icon icon={Library} size={19} />
        </button>

        <button
          type="button"
          class={cx(navBtn, activeTab === "queue" && navBtnActive)}
          title="Fila de tradução"
          onClick={() => onSelectTab("queue")}
        >
          <Icon icon={ListVideo} size={19} />
          {activeCount > 0 && <span class={cx(badgeCls, numCls)}>{activeCount}</span>}
          {activeCount === 0 && errored > 0 && (
            <span class={cx(badgeCls, badgeErr, numCls)}>{errored}</span>
          )}
        </button>

        <button
          type="button"
          class={cx(navBtn, activeTab === "settings" && navBtnActive)}
          title="Configurações"
          onClick={() => onSelectTab("settings")}
        >
          <Icon icon={Settings} size={19} />
        </button>
      </nav>

      <div class={spacerCls} />

      <div class={navGroup}>
        <a
          class={navBtn}
          href={stremioInstallUrl}
          title="Instalar addon no Stremio (1 clique)"
        >
          <Icon icon={ExternalLink} size={17} />
        </a>
        <button
          type="button"
          class={navBtn}
          onClick={onCopyManifest}
          title="Copiar link do manifest.json"
        >
          <Icon icon={Copy} size={16} />
        </button>
      </div>
    </aside>
  );
};
