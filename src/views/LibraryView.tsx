import type { FC } from "hono/jsx";

export const LibraryView: FC = () => (
  <section class="view" id="view-library">
    <div class="scroll-pane">
      <div class="lib-head">
        <div>
          <h2 class="page-title">Biblioteca traduzida</h2>
          <div class="page-sub" id="libSummary">
            Legendas salvas no SQLite e servidas no Stremio.
          </div>
        </div>
        <input
          class="lib-filter"
          id="libFilter"
          placeholder="Filtrar série ou episódio..."
          oninput="renderLibrary()"
        />
      </div>
      <div id="libraryWrap" />
    </div>
  </section>
);
