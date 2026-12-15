import { useEffect, useRef, useState, type FC } from "hono/jsx/dom";
import { Plus, Search, X } from "lucide";
import { looksLikeLink, posterUrl } from "../format";
import type { ResolvedShow, SearchMatch } from "../types";
import { Icon } from "./Icon";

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
    setStatusMsg("Identificando link...");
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
        ? `Traduzir (${resolved.totalEpisodes})`
        : `Traduzir T${scope}`;

  const countTxt = resolved
    ? resolved.type === "movie"
      ? "Filme"
      : `${resolved.seasons.length} ${resolved.seasons.length === 1 ? "temporada" : "temporadas"} · ${resolved.totalEpisodes} episódios`
    : "";

  return (
    <div class="relative flex items-center justify-end gap-2.5 flex-1 max-w-[490px]">
      <div class="flex items-center gap-2 flex-1 min-w-[210px] max-w-[350px] h-9 px-2.5 rounded-lg bg-[#101216] border border-[#262A36] focus-within:border-[#F5C451]/60 text-[#6B7280] transition-colors">
        <Icon icon={Search} size={14} />
        <input
          ref={inputRef}
          class="flex-1 min-w-0 bg-transparent text-[13.5px] text-[#F1F2F4] placeholder:text-[#6B7280] outline-none"
          value={value}
          placeholder="Colar link do Stremio ou buscar..."
          onInput={(e) => handleInput((e.target as HTMLInputElement).value)}
          onKeyDown={handleKeyDown}
          autocomplete="off"
        />
        <span class="hidden sm:inline-flex items-center gap-0.5 shrink-0">
          <kbd class="font-mono text-[10.5px] text-[#8A91A0] bg-[#1C1F27] border border-[#2A2F3D] rounded px-1 py-0.5 leading-none">
            Ctrl
          </kbd>
          <kbd class="font-mono text-[10.5px] text-[#8A91A0] bg-[#1C1F27] border border-[#2A2F3D] rounded px-1 py-0.5 leading-none">
            K
          </kbd>
        </span>
      </div>

      <button
        type="button"
        class="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#F5C451] hover:bg-[#F7CF6B] disabled:opacity-50 text-[#111318] text-[13px] font-semibold whitespace-nowrap transition-colors cursor-pointer"
        disabled={submitting}
        onClick={() => void submitTranslate()}
      >
        <Icon icon={Plus} size={14} strokeWidth={2.4} />
        {buttonLabel}
      </button>

      {open && (
        <div class="absolute top-[calc(100%+8px)] right-0 w-[min(560px,calc(100vw-32px))] bg-[#181A20] border border-[#343A4A] rounded-xl p-3.5 z-40 shadow-2xl shadow-black/60">
          {statusMsg && <div class="text-xs text-[#8A91A0]">{statusMsg}</div>}
          {errorMsg && <div class="text-xs text-rose-300">{errorMsg}</div>}

          {resolved && (
            <div class="grid grid-cols-[44px_minmax(0,1fr)_auto] gap-3.5 items-start">
              <img
                class="w-11 h-16 rounded-md object-cover bg-[#101216] border border-[#262A36]"
                src={posterUrl(resolved.id)}
                alt=""
                onError={(e: Event) => {
                  (e.currentTarget as HTMLImageElement).style.visibility = "hidden";
                }}
              />
              <div class="min-w-0">
                <div class="text-[15px] font-semibold text-[#F1F2F4] truncate">{resolved.name}</div>
                <div class="text-xs text-[#8A91A0] mt-0.5">
                  {countTxt} · original: {resolved.originalLang}
                </div>
                {resolved.type !== "movie" && resolved.seasons.length > 0 && (
                  <div class="flex flex-wrap gap-1.5 mt-2.5">
                    <button
                      type="button"
                      class={`h-6.5 px-2.5 rounded-md border text-xs cursor-pointer transition-colors ${
                        scope === "all"
                          ? "bg-[#F5C451]/18 border-[#F5C451] text-[#F5C451] font-medium"
                          : "bg-[#101216] border-[#262A36] text-[#8A91A0] hover:text-white"
                      }`}
                      onClick={() => setScope("all")}
                    >
                      Todas ({resolved.totalEpisodes})
                    </button>
                    {resolved.seasons.map((s) => (
                      <button
                        key={s.season}
                        type="button"
                        class={`h-6.5 px-2.5 rounded-md border text-xs cursor-pointer transition-colors ${
                          scope === s.season
                            ? "bg-[#F5C451]/18 border-[#F5C451] text-[#F5C451] font-medium"
                            : "bg-[#101216] border-[#262A36] text-[#8A91A0] hover:text-white"
                        }`}
                        onClick={() => setScope(s.season)}
                      >
                        T{s.season} ({s.episodeCount})
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                class="w-7 h-7 rounded-md grid place-items-center text-[#8A91A0] hover:text-white hover:bg-white/[0.06] cursor-pointer"
                onClick={clear}
                title="Limpar"
              >
                <Icon icon={X} size={14} />
              </button>
            </div>
          )}

          {!resolved && matches.length > 0 && (
            <div class="flex flex-col gap-1">
              {matches.slice(0, 6).map((m) => (
                <button
                  key={`${m.type}:${m.id}`}
                  type="button"
                  class="flex items-center gap-2.5 w-full px-2 py-1.5 rounded-lg hover:bg-[#222631] text-left cursor-pointer transition-colors"
                  onClick={() => void resolveLink(m.id, m.type)}
                >
                  <img
                    class="w-7 h-10 rounded object-cover bg-[#101216] shrink-0"
                    src={posterUrl(m.id)}
                    alt=""
                    onError={(e: Event) => {
                      (e.currentTarget as HTMLImageElement).style.visibility = "hidden";
                    }}
                  />
                  <div class="min-w-0">
                    <div class="text-[13.5px] font-medium text-[#F1F2F4] truncate">{m.name}</div>
                    <div class="text-xs text-[#8A91A0]">
                      {m.type === "movie" ? "Filme" : "Série"}
                      {m.year ? ` (${m.year})` : ""}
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
