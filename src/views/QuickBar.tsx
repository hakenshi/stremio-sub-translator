import type { FC } from "hono/jsx";

export const QuickBar: FC = () => (
  <div class="quickbar-wrap">
    <div class="quickbar">
      <input
        id="quickInput"
        placeholder="Cole o link do Stremio (Ctrl+V em qualquer lugar) ou digite o nome..."
        oninput="onQuickInput()"
        onkeydown="onQuickKey(event)"
        autocomplete="off"
      />
      <span class="kbd">Ctrl+V</span>
      <button class="btn btn-primary" id="quickGoBtn" onclick="triggerQuickTranslate()">
        Traduzir tudo
      </button>
    </div>
    <div class="preview-drawer" id="previewDrawer" />
  </div>
);
