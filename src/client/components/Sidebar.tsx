import type { FC } from "hono/jsx/dom";
import { css, cx } from "hono/jsx/dom/css";
import { Captions, Copy, ExternalLink, Library, ListVideo, Settings } from "lucide";
import { dotCls, dotErr, dotRunning, numCls } from "../styles";
import type { JobRecord, TabId } from "../types";
import { Icon } from "./Icon";

const railCls = css`
  display: flex;
  flex-direction: column;
  padding: 18px 14px 16px;
  background: var(--bg-deep);
  border-right: 1px solid var(--border);
  user-select: none;
  flex-shrink: 0;
  @media (max-width: 1120px) and (min-width: 769px) {
    align-items: center;
    padding: 16px 8px;
  }
  @media (max-width: 768px) {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    padding: 10px 16px;
    border-right: 0;
    border-bottom: 1px solid var(--border);
  }
`;

const brandBtn = css`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 8px;
  margin-bottom: 20px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--ink);
  cursor: pointer;
  text-align: left;
  transition: background 120ms ease;
  &:hover {
    background: var(--surface);
  }
  @media (max-width: 1120px) and (min-width: 769px) {
    padding: 4px;
    margin-bottom: 18px;
  }
  @media (max-width: 768px) {
    margin-bottom: 0;
    padding: 4px 6px;
  }
`;

const brandMark = css`
  width: 30px;
  height: 30px;
  border-radius: 8px;
  background: var(--ink);
  color: var(--bg);
  display: grid;
  place-items: center;
  flex-shrink: 0;
`;

const hideCompact = css`
  @media (max-width: 1120px) and (min-width: 769px) {
    display: none;
  }
`;

const hideMobile = css`
  @media (max-width: 768px) {
    display: none;
  }
`;

const navList = css`
  display: flex;
  flex-direction: column;
  gap: 3px;
  @media (max-width: 768px) {
    flex-direction: row;
    gap: 4px;
  }
`;

const navBtn = css`
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 36px;
  padding: 0 10px;
  border-radius: 8px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: 13.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background 110ms ease, color 110ms ease;
  &:hover {
    background: var(--surface);
    color: var(--ink);
  }
  @media (max-width: 1120px) and (min-width: 769px) {
    width: 40px;
    height: 40px;
    padding: 0;
    justify-content: center;
  }
  @media (max-width: 768px) {
    width: auto;
    height: 34px;
    padding: 0 10px;
  }
`;

const navBtnActive = css`
  background: var(--elevated);
  color: var(--ink);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
`;

const countChip = css`
  margin-left: auto;
  font-size: 12px;
  font-weight: 500;
  color: var(--subtle);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  @media (max-width: 1120px) and (min-width: 769px) {
    display: none;
  }
`;

const compactDot = css`
  display: none;
  @media (max-width: 1120px) and (min-width: 769px) {
    display: block;
    position: absolute;
    top: 7px;
    right: 7px;
  }
`;

const spacerCls = css`
  flex: 1;
  @media (max-width: 768px) {
    display: none;
  }
`;

const footerBox = css`
  padding-top: 14px;
  border-top: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 4px;
  @media (max-width: 1120px) and (min-width: 769px) {
    align-items: center;
  }
  @media (max-width: 768px) {
    display: none;
  }
`;

const footerAction = css`
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  height: 32px;
  padding: 0 10px;
  border-radius: 7px;
  border: 0;
  background: transparent;
  color: var(--subtle);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background 110ms ease, color 110ms ease;
  &:hover {
    background: var(--surface);
    color: var(--ink-soft);
  }
  @media (max-width: 1120px) and (min-width: 769px) {
    width: 36px;
    height: 36px;
    padding: 0;
    justify-content: center;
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
  showCount,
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
        class={brandBtn}
        title={`Cabine de Legendas (${targetLang})`}
        onClick={() => onSelectTab("shows")}
      >
        <span class={brandMark}>
          <Icon icon={Captions} size={16} strokeWidth={2.3} />
        </span>
        <span class={hideCompact} style={{ minWidth: 0 }}>
          <div style={{ fontSize: "14px", fontWeight: 600, letterSpacing: "-0.02em", lineHeight: 1.2 }}>
            Cabine
          </div>
          <div style={{ fontSize: "11.5px", color: "var(--subtle)", lineHeight: 1.25 }}>
            Legendas {targetLang}
          </div>
        </span>
      </button>

      <nav class={navList} aria-label="Navegação principal">
        <button
          type="button"
          class={cx(navBtn, activeTab === "shows" && navBtnActive)}
          title="Biblioteca"
          onClick={() => onSelectTab("shows")}
        >
          <Icon icon={Library} size={17} />
          <span class={hideCompact}>Biblioteca</span>
          {showCount > 0 && (
            <span class={cx(countChip, hideMobile, numCls)}>{showCount}</span>
          )}
        </button>

        <button
          type="button"
          class={cx(navBtn, activeTab === "queue" && navBtnActive)}
          title="Fila de tradução"
          onClick={() => onSelectTab("queue")}
        >
          <Icon icon={ListVideo} size={17} />
          <span class={hideCompact}>Fila</span>
          {activeCount > 0 ? (
            <>
              <span class={cx(countChip, numCls)} style={{ color: "var(--ink)" }}>
                <span class={cx(dotCls, dotRunning)} />
                {activeCount}
              </span>
              <span class={cx(compactDot, dotCls, dotRunning)} />
            </>
          ) : errored > 0 ? (
            <>
              <span class={cx(countChip, numCls)} style={{ color: "var(--err-text)" }}>
                <span class={cx(dotCls, dotErr)} />
                {errored}
              </span>
              <span class={cx(compactDot, dotCls, dotErr)} />
            </>
          ) : null}
        </button>

        <button
          type="button"
          class={cx(navBtn, activeTab === "settings" && navBtnActive)}
          title="Configurações"
          onClick={() => onSelectTab("settings")}
        >
          <Icon icon={Settings} size={17} />
          <span class={hideCompact}>Configurações</span>
        </button>
      </nav>

      <div class={spacerCls} />

      <div class={footerBox}>
        <div
          class={hideCompact}
          style={{
            fontSize: "11.5px",
            color: "var(--subtle)",
            padding: "0 10px 4px",
            fontWeight: 500,
          }}
        >
          Addon Stremio
        </div>
        <a
          class={footerAction}
          href={stremioInstallUrl}
          title="Instalar addon no Stremio"
        >
          <Icon icon={ExternalLink} size={15} />
          <span class={hideCompact}>Instalar no Stremio</span>
        </a>
        <button
          type="button"
          class={footerAction}
          onClick={onCopyManifest}
          title="Copiar endereço do manifest"
        >
          <Icon icon={Copy} size={15} />
          <span class={hideCompact}>Copiar link</span>
        </button>
      </div>
    </aside>
  );
};
