import { useEffect, useRef, useState, type FC } from "hono/jsx/dom";
import { css, cx } from "hono/jsx/dom/css";
import { Search, X } from "lucide";
import { looksLikeLink, posterUrl } from "../format";
import { btnBase, btnPrimary, btnSecondary, numCls } from "../styles";
import type { ResolvedShow, SearchMatch } from "../types";
import { Icon } from "./Icon";

const wrapCls = css`
  position: relative;
  width: 100%;
  max-width: 560px;
`;

const inputBox = css`
  display: flex;
  align-items: center;
  gap: 10px;
  height: 40px;
  padding: 0 12px 0 14px;
  border-radius: 10px;
  background: var(--surface);
  border: 1px solid var(--border);
  transition: border-color 120ms ease, background 120ms ease;
  &:hover {
    border-color: var(--border-hi);
  }
  &:focus-within {
    border-color: var(--accent);
    background: var(--elevated);
  }
`;

const inputEl = css`
  flex: 1;
  min-width: 0;
  border: 0;
  background: transparent;
  color: var(--ink);
  font-size: 13.5px;
  outline: none;
  &::placeholder {
    color: var(--subtle);
  }
`;

const kbdHint = css`
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 7px;
  border-radius: 5px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--subtle);
  font-size: 11px;
  font-weight: 500;
  flex-shrink: 0;
  @media (max-width: 640px) {
    display: none;
  }
`;

const clearBtn = css`
  border: 0;
  background: transparent;
  color: var(--subtle);
  cursor: pointer;
  display: grid;
  place-items: center;
  padding: 3px;
  border-radius: 6px;
  &:hover {
    color: var(--ink);
    background: var(--hover);
  }
`;

const popoverCls = css`
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  width: min(560px, calc(100vw - 32px));
  background: var(--surface);
  border: 1px solid var(--border-hi);
  border-radius: 12px;
  padding: 16px;
  z-index: 45;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.72);
`;

const resolvedRow = css`
  display: flex;
  gap: 16px;
  align-items: flex-start;
`;

const posterImg = css`
  width: 64px;
  height: 96px;
  border-radius: 7px;
  object-fit: cover;
  background: var(--bg);
  border: 1px solid var(--border);
  flex-shrink: 0;
`;

const chipsRow = css`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 12px;
`;

const actionsRow = css`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
`;

const pickBtn = css`
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 7px 9px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--ink);
  text-align: left;
  cursor: pointer;
  transition: background 100ms ease;
  &:hover {
    background: var(--elevated);
  }
`;

const pickThumb = css`
  width: 32px;
  height: 48px;
  border-radius: 5px;
  object-fit: cover;
  background: var(--bg);
  border: 1px solid var(--border);
  flex-shrink: 0;
`;

interface QuickBarProps {
  onEnqueued: (message: string) => void;
  onToast: (message: string) => void;
}

export const QuickBar: FC<QuickBarProps> = ({ onEnqueued, onToast }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resolved, setResolved] = useState<ResolvedShow | null>(null);
  const [matches, setMatches] = useState<SearchMatch[]>([]);
  const [scope, setScope] = useState<number | "all">("all");
  const [submitting, setSubmitting] = useState(false);

  const resolveLink = async (text: string, hintType?: string): Promise<ResolvedShow | null> => {
    setOpen(true);
    setErrorMsg(null);
    setMatches([]);
    setStatusMsg("Identificando título...");
    try {
      const qs = new URLSearchParams({ input: text });
      if (hintType) qs.set("type", hintType);
      const res = await fetch(`/api/resolve?${qs}`);
      const data = (await res.json()) as { resolved?: ResolvedShow | null };
      if (data.resolved) {
        setResolved(data.resolved);
        setScope("all");
        setStatusMsg(null);
        return data.resolved;
      }
      setResolved(null);
      setStatusMsg(null);
      setErrorMsg("Link não reconhecido. Copie o endereço da página da série no Stremio.");
      return null;
    } catch (err) {
      setStatusMsg(null);
      setErrorMsg(`Não foi possível ler o link: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
  };

  const searchName = async (query: string) => {
    setOpen(true);
    setErrorMsg(null);
    setResolved(null);
    setStatusMsg("Buscando títulos...");
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
      const data = (await res.json()) as { matches?: SearchMatch[] };
      const list = data.matches ?? [];
      setMatches(list);
      setStatusMsg(list.length ? null : `Nenhum título encontrado para "${query}".`);
    } catch (err) {
      setStatusMsg(null);
      setErrorMsg(`Erro na busca: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const clear = () => {
    setValue("");
    setResolved(null);
    setMatches([]);
    setScope("all");
    setStatusMsg(null);
    setErrorMsg(null);
    setOpen(false);
  };

  const submitTranslate = async (overrideMeta?: ResolvedShow | null) => {
    const meta = overrideMeta !== undefined ? overrideMeta : resolved;
    const trimmed = value.trim();
    if (!meta && !trimmed) {
      inputRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const payload = meta
        ? {
            imdbId: meta.id,
            mediaType: meta.type === "movie" ? "movie" : "series",
            season: meta.type === "movie" ? "all" : scope,
          }
        : { query: trimmed, season: "all" };

      const res = await fetch("/api/translate/show", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        error?: string;
        showTitle?: string;
        enqueued?: number;
        alreadyCached?: number;
      };
      if (!res.ok || data.error) {
        onToast(data.error || "Não foi possível adicionar à fila");
      } else {
        const msg =
          (data.enqueued ?? 0) > 0
            ? `${data.showTitle}: ${data.enqueued} episódios na fila`
            : `${data.showTitle}: já traduzido (${data.alreadyCached ?? 0} prontos)`;
        clear();
        onEnqueued(msg);
      }
    } catch (err) {
      onToast(`Erro: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleInput = (nextVal: string) => {
    setValue(nextVal);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const trimmed = nextVal.trim();
    if (!trimmed) {
      clear();
      return;
    }
    if (looksLikeLink(trimmed)) {
      debounceRef.current = setTimeout(() => void resolveLink(trimmed), 80);
    } else if (trimmed.length >= 2) {
      debounceRef.current = setTimeout(() => void searchName(trimmed), 260);
    }
  };

  const handleKeyDown = async (e: KeyboardEvent) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const trimmed = value.trim();
    if (!trimmed) return;
    if (resolved) {
      await submitTranslate(resolved);
      return;
    }
    if (looksLikeLink(trimmed)) {
      const found = await resolveLink(trimmed);
      if (found) await submitTranslate(found);
    } else {
      await submitTranslate(null);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };

    const onPaste = (e: ClipboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      const text = (e.clipboardData?.getData("text") || "").trim();
      if (text && looksLikeLink(text)) {
        e.preventDefault();
        setValue(text);
        inputRef.current?.focus();
        void resolveLink(text);
      }
    };

    const onClickOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("paste", onPaste);
    document.addEventListener("mousedown", onClickOutside);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("paste", onPaste);
      document.removeEventListener("mousedown", onClickOutside);
    };
  }, []);

  const buttonLabel = !resolved
    ? "Traduzir"
    : resolved.type === "movie"
      ? "Traduzir filme"
      : scope === "all"
        ? `Traduzir tudo (${resolved.totalEpisodes})`
        : `Traduzir temporada ${scope}`;

  return (
    <div ref={wrapRef} class={wrapCls}>
      <div class={inputBox}>
        <span style={{ color: "var(--subtle)", display: "grid", placeItems: "center" }}>
          <Icon icon={Search} size={15} />
        </span>
        <input
          ref={inputRef}
          class={inputEl}
          value={value}
          placeholder="Buscar série, filme ou colar link do Stremio..."
          onInput={(e) => handleInput((e.target as HTMLInputElement).value)}
          onKeyDown={handleKeyDown}
          autocomplete="off"
        />
        {value ? (
          <button type="button" class={clearBtn} onClick={clear} title="Limpar">
            <Icon icon={X} size={14} />
          </button>
        ) : (
          <span class={kbdHint}>Ctrl K</span>
        )}
      </div>

      {open && (
        <div class={popoverCls}>
          {statusMsg && <div style={{ fontSize: "12.5px", color: "var(--muted)" }}>{statusMsg}</div>}
          {errorMsg && <div style={{ fontSize: "12.5px", color: "var(--err-text)" }}>{errorMsg}</div>}

          {resolved && (
            <div class={resolvedRow}>
              <img
                class={posterImg}
                src={posterUrl(resolved.id)}
                alt=""
                onError={(e: Event) => {
                  (e.currentTarget as HTMLImageElement).style.visibility = "hidden";
                }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: "15px",
                    fontWeight: 600,
                    letterSpacing: "-0.015em",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {resolved.name}
                </div>
                <div
                  class={numCls}
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "12px",
                    fontSize: "12.5px",
                    color: "var(--muted)",
                    marginTop: "3px",
                  }}
                >
                  <span>
                    {resolved.type === "movie"
                      ? "Filme"
                      : `${resolved.seasons.length} ${resolved.seasons.length === 1 ? "temporada" : "temporadas"}, ${resolved.totalEpisodes} episódios`}
                  </span>
                  <span style={{ color: "var(--subtle)" }}>Original {resolved.originalLang}</span>
                </div>

                {resolved.type !== "movie" && resolved.seasons.length > 0 && (
                  <div class={chipsRow}>
                    <button
                      type="button"
                      class={cx(btnBase, scope === "all" ? btnPrimary : btnSecondary)}
                      style={{ height: "28px", fontSize: "12px", padding: "0 10px" }}
                      onClick={() => setScope("all")}
                    >
                      Todas ({resolved.totalEpisodes})
                    </button>
                    {resolved.seasons.map((s) => (
                      <button
                        key={s.season}
                        type="button"
                        class={cx(btnBase, scope === s.season ? btnPrimary : btnSecondary)}
                        style={{ height: "28px", fontSize: "12px", padding: "0 10px" }}
                        onClick={() => setScope(s.season)}
                      >
                        T{s.season} ({s.episodeCount})
                      </button>
                    ))}
                  </div>
                )}

                <div class={actionsRow}>
                  <button
                    type="button"
                    class={cx(btnBase, btnPrimary)}
                    disabled={submitting}
                    onClick={() => void submitTranslate()}
                  >
                    {buttonLabel}
                  </button>
                  <button type="button" class={btnBase} onClick={clear}>
                    Cancelar
                  </button>
                </div>
              </div>
            </div>
          )}

          {!resolved && matches.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              {matches.slice(0, 6).map((m) => (
                <button
                  key={`${m.type}:${m.id}`}
                  type="button"
                  class={pickBtn}
                  onClick={() => void resolveLink(m.id, m.type)}
                >
                  <img
                    class={pickThumb}
                    src={posterUrl(m.id)}
                    alt=""
                    onError={(e: Event) => {
                      (e.currentTarget as HTMLImageElement).style.visibility = "hidden";
                    }}
                  />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontSize: "13.5px",
                        fontWeight: 500,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {m.name}
                    </div>
                    <div
                      class={numCls}
                      style={{ display: "flex", gap: "10px", fontSize: "12px", color: "var(--subtle)", marginTop: "1px" }}
                    >
                      <span>{m.type === "movie" ? "Filme" : "Série"}</span>
                      {m.year && <span>{m.year}</span>}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
