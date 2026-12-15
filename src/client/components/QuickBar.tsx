import { useEffect, useRef, useState, type FC } from "hono/jsx/dom";
import { looksLikeLink, posterUrl } from "../format";
import type { ResolvedShow, SearchMatch } from "../types";

interface QuickBarProps {
  onEnqueued: (message: string) => void;
  onToast: (message: string) => void;
}

export const QuickBar: FC<QuickBarProps> = ({ onEnqueued, onToast }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [value, setValue] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resolved, setResolved] = useState<ResolvedShow | null>(null);
  const [matches, setMatches] = useState<SearchMatch[]>([]);
  const [scope, setScope] = useState<number | "all">("all");
  const [submitting, setSubmitting] = useState(false);

  const resolveLink = async (text: string, hintType?: string): Promise<ResolvedShow | null> => {
    setDrawerOpen(true);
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
      setErrorMsg("Não consegui identificar esse link. Copie o link da página da série no Stremio.");
      return null;
    } catch (err) {
      setStatusMsg(null);
      setErrorMsg(`Erro ao ler link: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
  };

  const searchName = async (query: string) => {
    setDrawerOpen(true);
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
    setDrawerOpen(false);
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
            mediaType: meta.type,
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
      } else if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "SELECT"
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      } else if (e.key === "Escape") {
        setDrawerOpen(false);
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
    ? "Traduzir tudo"
    : resolved.type === "movie"
      ? "Traduzir filme"
      : scope === "all"
        ? `Traduzir tudo (${resolved.totalEpisodes} eps)`
        : `Traduzir T${scope}`;

  const countTxt = resolved
    ? resolved.type === "movie"
      ? "Filme"
      : `${resolved.seasons.length} ${resolved.seasons.length === 1 ? "temporada" : "temporadas"}, ${resolved.totalEpisodes} episódios`
    : "";

  return (
    <div class="quickbar-wrap">
      <div class="quickbar">
        <input
          ref={inputRef}
          value={value}
          placeholder="Cole o link do Stremio (Ctrl+V em qualquer lugar) ou digite o nome..."
          onInput={(e) => handleInput((e.target as HTMLInputElement).value)}
          onKeyDown={handleKeyDown}
          autocomplete="off"
        />
        <span class="kbd">Ctrl+V</span>
        <button
          type="button"
          class="btn btn-primary"
          disabled={submitting}
          onClick={() => void submitTranslate()}
        >
          {buttonLabel}
        </button>
      </div>

      <div class={`preview-drawer${drawerOpen ? " open" : ""}`}>
        {statusMsg && <div class="preview-meta">{statusMsg}</div>}
        {errorMsg && <div class="q-step err">{errorMsg}</div>}

        {resolved && (
          <div class="preview-resolved">
            <img
              class="preview-poster"
              src={posterUrl(resolved.id)}
              alt=""
              onError={(e: Event) => {
                (e.currentTarget as HTMLImageElement).style.visibility = "hidden";
              }}
            />
            <div class="preview-info">
              <div class="preview-name">{resolved.name}</div>
              <div class="preview-meta">
                {countTxt} (idioma original: {resolved.originalLang})
              </div>
              {resolved.type !== "movie" && resolved.seasons.length > 0 && (
                <div class="scope-chips">
                  <button
                    type="button"
                    class={`scope-chip${scope === "all" ? " selected" : ""}`}
                    onClick={() => setScope("all")}
                  >
                    Todas ({resolved.totalEpisodes} eps)
                  </button>
                  {resolved.seasons.map((s) => (
                    <button
                      key={s.season}
                      type="button"
                      class={`scope-chip${scope === s.season ? " selected" : ""}`}
                      onClick={() => setScope(s.season)}
                    >
                      T{s.season} ({s.episodeCount})
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button type="button" class="btn btn-ghost" onClick={clear}>
              Limpar
            </button>
          </div>
        )}

        {!resolved && matches.length > 0 && (
          <div class="search-picks">
            {matches.slice(0, 6).map((m) => (
              <button
                key={`${m.type}:${m.id}`}
                type="button"
                class="pick-btn"
                onClick={() => void resolveLink(m.id, m.type)}
              >
                <img
                  class="pick-thumb"
                  src={posterUrl(m.id)}
                  alt=""
                  onError={(e: Event) => {
                    (e.currentTarget as HTMLImageElement).style.visibility = "hidden";
                  }}
                />
                <div style={{ minWidth: "0" }}>
                  <div
                    style={{
                      fontWeight: 600,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {m.name}
                  </div>
                  <div class="pick-sub">
                    {m.type === "movie" ? "Filme" : "Série"}
                    {m.year ? ` (${m.year})` : ""}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
