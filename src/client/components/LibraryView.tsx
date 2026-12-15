import { useMemo, useState, type FC } from "hono/jsx/dom";
import { fmtHuman, fmtTok, parseEpCode, posterUrl } from "../format";
import type { SubtitleRecord } from "../types";
import { TokenBar } from "./TokenBar";

interface LibraryViewProps {
  active: boolean;
  subtitles: SubtitleRecord[];
  onDeleteSubtitle: (videoId: string) => void;
}

interface ShowGroup {
  imdbId: string;
  title: string;
  mediaType: "movie" | "series";
  items: SubtitleRecord[];
  avgMs: number | null;
  totalTok: number;
  seasons: Array<[string, SubtitleRecord[]]>;
}

export const LibraryView: FC<LibraryViewProps> = ({ active, subtitles, onDeleteSubtitle }) => {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return subtitles;
    return subtitles.filter(
      (s) =>
        (s.show_title || "").toLowerCase().includes(q) ||
        (s.video_id || "").toLowerCase().includes(q)
    );
  }, [subtitles, query]);

  const groups = useMemo<ShowGroup[]>(() => {
    const map = new Map<string, { imdbId: string; title: string; items: SubtitleRecord[] }>();
    for (const s of filtered) {
      const key = s.imdb_id || s.video_id;
      let g = map.get(key);
      if (!g) {
        g = { imdbId: key, title: s.show_title || key, items: [] };
        map.set(key, g);
      }
      g.items.push(s);
    }

    const out: ShowGroup[] = [];
    for (const g of map.values()) {
      g.items.sort((a, b) => (a.season ?? 0) - (b.season ?? 0) || (a.episode ?? 0) - (b.episode ?? 0));
      const timed = g.items.filter((x) => x.duration_ms != null && x.duration_ms > 0);
      const avgMs = timed.length
        ? timed.reduce((acc, x) => acc + (x.duration_ms ?? 0), 0) / timed.length
        : null;
      const totalTok = g.items.reduce(
        (acc, x) =>
          acc +
          Number(x.input_tokens || 0) +
          Number(x.output_tokens || 0) +
          Number(x.reasoning_tokens || 0),
        0
      );
      const bySeason = new Map<string, SubtitleRecord[]>();
      for (const s of g.items) {
        const label = s.season != null ? `Temporada ${s.season}` : "Filme";
        const arr = bySeason.get(label) ?? [];
        arr.push(s);
        bySeason.set(label, arr);
      }
      out.push({
        imdbId: g.imdbId,
        title: g.title,
        mediaType: g.items[0]?.media_type === "movie" ? "movie" : "series",
        items: g.items,
        avgMs,
        totalTok,
        seasons: Array.from(bySeason.entries()),
      });
    }
    return out;
  }, [filtered]);

  return (
    <section class={`view${active ? " active" : ""}`}>
      <div class="scroll-pane">
        <div class="lib-head">
          <div>
            <h2 class="page-title">Biblioteca traduzida</h2>
            <div class="page-sub">
              {filtered.length}{" "}
              {filtered.length === 1 ? "legenda pronta no SQLite" : "legendas prontas no SQLite"}
            </div>
          </div>
          <input
            class="lib-filter"
            value={query}
            placeholder="Filtrar série ou episódio..."
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
          />
        </div>

        {groups.length === 0 ? (
          <div class="empty">
            Nenhuma legenda salva ainda. Cole um link do Stremio na barra lá em cima para traduzir
            uma série ou filme.
          </div>
        ) : (
          groups.map((g) => {
            const showStremioUrl = `stremio:///detail/${g.mediaType}/${encodeURIComponent(g.imdbId)}`;
            return (
              <div class="show-dossier" key={g.imdbId}>
                <img
                  class="dossier-poster"
                  src={posterUrl(g.imdbId)}
                  alt=""
                  onError={(e: Event) => {
                    (e.currentTarget as HTMLImageElement).style.visibility = "hidden";
                  }}
                />
                <div>
                  <div class="dossier-top">
                    <div>
                      <h3 class="dossier-title">{g.title}</h3>
                      <div class="dossier-kpis">
                        <span>
                          <strong>{g.items.length}</strong>{" "}
                          {g.items.length === 1 ? "episódio" : "episódios"}
                        </span>
                        {g.avgMs != null && (
                          <span>
                            Média <strong>{fmtHuman(g.avgMs)}</strong>
                          </span>
                        )}
                        {g.totalTok > 0 && (
                          <span>
                            Total <strong>{fmtTok(g.totalTok)}</strong> tokens
                          </span>
                        )}
                      </div>
                    </div>
                    <a
                      class="btn btn-xs"
                      style={{
                        textDecoration: "none",
                        color: "var(--gold)",
                        borderColor: "rgba(242,201,76,0.38)",
                      }}
                      href={showStremioUrl}
                    >
                      Abrir no Stremio
                    </a>
                  </div>

                  {g.seasons.map(([seasonName, eps]) => (
                    <div key={seasonName}>
                      <div class="season-label">
                        {seasonName} ({eps.length})
                      </div>
                      <div class="ep-table-head">
                        <span>Ep</span>
                        <span>Fonte</span>
                        <span class="num">Falas</span>
                        <span>Tokens</span>
                        <span class="num">Tempo</span>
                        <span class="num">Ações</span>
                      </div>

                      {eps.map((s) => {
                        const ep = parseEpCode(s.video_id, s.season, s.episode);
                        const src =
                          s.source_kind === "embedded"
                            ? `${s.source_lang} embutida`
                            : `${s.source_lang} original`;
                        const inp = Number(s.input_tokens || 0);
                        const out = Number(s.output_tokens || 0);
                        const thk = Number(s.reasoning_tokens || 0);
                        const tot = inp + out + thk;
                        const mt = s.media_type === "movie" ? "movie" : "series";
                        const epStremioUrl =
                          mt === "movie"
                            ? `stremio:///detail/movie/${encodeURIComponent(s.imdb_id)}`
                            : `stremio:///detail/series/${encodeURIComponent(s.imdb_id)}/${encodeURIComponent(s.video_id)}`;

                        return (
                          <div class="ep-row" key={s.video_id}>
                            <span class="ep-tag gold">{ep}</span>
                            <span class="src-tag col-hide-sm">{src}</span>
                            <span class="mono-num col-hide-sm">{s.cue_count}</span>
                            <div class="q-tok-cell col-hide-sm">
                              {tot > 0 ? (
                                <>
                                  <TokenBar input={inp} output={out} reasoning={thk} />
                                  <div class="q-tok-num">
                                    <span>{fmtTok(tot)}</span>
                                    <span>{fmtTok(out)} out</span>
                                  </div>
                                </>
                              ) : (
                                <span class="mono-num" style={{ textAlign: "left" }}>
                                  —
                                </span>
                              )}
                            </div>
                            <span class="mono-num col-hide-sm">{fmtHuman(s.duration_ms)}</span>
                            <div class="ep-actions">
                              <a class="ep-watch" href={epStremioUrl}>
                                Assistir
                              </a>
                              <a
                                class="ep-srt"
                                href={`/srt/${encodeURIComponent(s.video_id)}.srt`}
                                target="_blank"
                              >
                                .srt
                              </a>
                              <button
                                type="button"
                                class="btn btn-danger"
                                onClick={() => onDeleteSubtitle(s.video_id)}
                              >
                                Remover
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
