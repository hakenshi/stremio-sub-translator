import { useEffect, useRef, useState, type FC } from "hono/jsx/dom";
import { css, cx } from "hono/jsx/dom/css";
import { Search, X } from "lucide";
import { looksLikeLink, posterUrl } from "../format";
import { pillBtn, pillBtnActive, pillBtnSecondary } from "../styles";
import type { ResolvedShow, SearchMatch } from "../types";
import { Icon } from "./Icon";

const wrapCls = css`
  position: relative;
  width: 100%;
  max-width: 460px;
  margin: 0 auto;
`;

const pillInputBox = css`
  display: flex;
  align-items: center;
  gap: 10px;
  height: 40px;
  padding: 0 14px 0 16px;
  border-radius: 999px;
  background: var(--elevated);
  border: 1px solid var(--border);
  transition: border-color 120ms ease, background 120ms ease;
  &:focus-within {
    border-color: #52525b;
  }
`;

const pillInput = css`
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

const clearBtn = css`
  border: 0;
  background: transparent;
  color: var(--subtle);
  cursor: pointer;
  display: grid;
  place-items: center;
  padding: 2px;
  &:hover {
    color: var(--ink);
  }
`;

const popoverCls = css`
  position: absolute;
  top: calc(100% + 10px);
  left: 50%;
  transform: translateX(-50%);
  width: min(540px, calc(100vw - 32px));
  background: #121215;
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 16px;
  z-index: 40;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.8);
`;

const resolvedRow = css`
  display: flex;
  gap: 16px;
  align-items: flex-start;
`;

const posterImg = css`
  width: 56px;
  height: 84px;
  border-radius: 8px;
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
  padding: 8px 10px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--ink);
  text-align: left;
  cursor: pointer;
  &:hover {
    background: var(--hover);
  }
`;

const pickThumb = css`
  width: 32px;
  height: 48px;
  border-radius: 6px;
  object-fit: cover;
  background: var(--bg);
  flex-shrink: 0;
`;

interface QuickBarProps {
  onEnqueued: (message: string) => void;
  onToast: (message: string) => void;
}

export const QuickBar: FC<QuickBarProps> = ({ onEnqueued, onToast }) => {
  const inputRef = useRef<HTMLInputElement>(null);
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
    setStatusMsg("Identificando link do Stremio...");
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
      setErrorMsg("Link não reconhecido. Copie o link da página da série no Stremio.");
      return null;
    } catch (err) {
      setStatusMsg(null);
      setErrorMsg(`Erro ao ler link: ${err instanceof Error ? err.message : String(err)}`);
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
        onToast(data.error || "Falha ao enfileirar");
      } else {
        const msg =
          (data.enqueued ?? 0) > 0
            ? `${data.showTitle}: ${data.enqueued} na fila`
            : `${data.showTitle}: já traduzido (${data.alreadyCached ?? 0} em cache)`;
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
      debounceRef.current = setTimeout(() => void searchName(trimmed), 280);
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

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("paste", onPaste);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("paste", onPaste);
    };
  }, []);

  const buttonLabel = !resolved
    ? "Traduzir"
    : resolved.type === "movie"
      ? "Traduzir filme"
      : scope === "all"
        ? `Traduzir tudo (${resolved.totalEpisodes})`
        : `Traduzir T${scope}`;

  const countTxt = resolved
    ? resolved.type === "movie"
      ? "Filme"
      : `${resolved.seasons.length} ${resolved.seasons.length === 1 ? "temporada" : "temporadas"} · ${resolved.totalEpisodes} episódios`
    : "";

  return (
    <div class={wrapCls}>
      <div class={pillInputBox}>
        <input
          ref={inputRef}
          class={pillInput}
          value={value}
          placeholder="Buscar série ou colar link do Stremio (Ctrl+V)"
          onInput={(e) => handleInput((e.target as HTMLInputElement).value)}
          onKeyDown={handleKeyDown}
          autocomplete="off"
        />
        {value ? (
          <button type="button" class={clearBtn} onClick={clear} title="Limpar">
            <Icon icon={X} size={15} />
          </button>
        ) : (
          <span style={{ color: "var(--subtle)" }}>
            <Icon icon={Search} size={15} />
          </span>
        )}
      </div>

      {open && (
        <div class={popoverCls}>
          {statusMsg && <div style={{ fontSize: "12px", color: "var(--muted)" }}>{statusMsg}</div>}
          {errorMsg && <div style={{ fontSize: "12px", color: "var(--err-text)" }}>{errorMsg}</div>}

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
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {resolved.name}
                </div>
                <div style={{ fontSize: "12px", color: "var(--muted)", marginTop: "2px" }}>
                  {countTxt} · idioma original: {resolved.originalLang}
                </div>

                {resolved.type !== "movie" && resolved.seasons.length > 0 && (
                  <div class={chipsRow}>
                    <button
                      type="button"
                      class={cx(pillBtn, scope === "all" ? pillBtnActive : pillBtnSecondary)}
                      style={{ height: "28px", fontSize: "12px", padding: "0 12px" }}
                      onClick={() => setScope("all")}
                    >
                      Todas ({resolved.totalEpisodes})
                    </button>
                    {resolved.seasons.map((s) => (
                      <button
                        key={s.season}
                        type="button"
                        class={cx(pillBtn, scope === s.season ? pillBtnActive : pillBtnSecondary)}
                        style={{ height: "28px", fontSize: "12px", padding: "0 12px" }}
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
                    class={cx(pillBtn, pillBtnActive)}
                    style={{ height: "32px", fontSize: "12.5px", fontWeight: 600 }}
                    disabled={submitting}
                    onClick={() => void submitTranslate()}
                  >
                    {buttonLabel}
                  </button>
                  <button type="button" class={pillBtn} onClick={clear}>
                    Cancelar
                  </button>
                </div>
              </div>
            </div>
          )}

          {!resolved && matches.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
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
                  <div style={{ minWidth: 0 }}>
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
                    <div style={{ fontSize: "12px", color: "var(--subtle)" }}>
                      {m.type === "movie" ? "Filme" : "Série"}
                      {m.year ? ` · ${m.year}` : ""}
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
