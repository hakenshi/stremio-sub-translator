import type { FC } from "hono/jsx";

export const SettingsView: FC = () => (
  <section class="view" id="view-settings">
    <div class="scroll-pane">
      <div class="lib-head">
        <div>
          <h2 class="page-title">Configurações</h2>
          <div class="page-sub">Salvas no SQLite e aplicadas na hora sem reiniciar.</div>
        </div>
      </div>

      <div class="settings-grid">
        <div class="setting-row">
          <div>
            <div class="setting-label">Traduções simultâneas</div>
            <div class="setting-help">Quantos episódios traduzir em paralelo na fila.</div>
          </div>
          <div class="chip-group" id="concurrencyPicker" />
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-label">Falas por lote (request)</div>
            <div class="setting-help">
              Quantas falas enviar por chamada ao modelo (160 evita estourar o limite de saída).
            </div>
          </div>
          <div class="chip-group" id="batchSizePicker" />
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-label">Modelo do OpenCode</div>
            <div class="setting-help">Modelo usado nas traduções em texto integral.</div>
          </div>
          <div style="display:flex; flex-direction:column; gap:8px;">
            <select class="field" id="cfgModelSelect" onchange="onModelSelect()" />
            <input class="field" id="cfgModelCustom" placeholder="provider/model" />
          </div>
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-label">Idioma das legendas</div>
            <div class="setting-help">Idioma final gerado para o Stremio.</div>
          </div>
          <select class="field" id="cfgLang">
            <option value="pt-BR">Português (Brasil)</option>
            <option value="pt-PT">Português (Portugal)</option>
            <option value="es">Espanhol</option>
            <option value="en">Inglês</option>
            <option value="fr">Francês</option>
          </select>
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-label">Comportamento</div>
            <div class="setting-help">Regras de adaptação e disparo.</div>
          </div>
          <div style="display:flex; flex-direction:column; gap:10px;">
            <label class="toggle-row">
              <input type="checkbox" id="cfgHonorifics" />
              Remover honoríficos japoneses (-san, -chan, -kun, -senpai)
            </label>
            <label class="toggle-row">
              <input type="checkbox" id="cfgAutoOnPlay" />
              Traduzir automaticamente ao dar play no Stremio (desligado = só o que você colar aqui)
            </label>
            <label class="toggle-row">
              <input type="checkbox" id="cfgPrefetch" />
              Quando automático estiver ligado, pré-traduzir o resto da temporada
            </label>
          </div>
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-label">Servidor local do Stremio</div>
            <div class="setting-help">
              Usado para extrair legendas embutidas via Torrentio quando o OpenSubtitles falha.
            </div>
          </div>
          <input class="field" id="cfgStremioUrl" placeholder="http://127.0.0.1:11470" />
        </div>

        <div style="display:flex; align-items:center; gap:12px;">
          <button class="btn btn-primary" onclick="saveSettings()">
            Salvar configurações
          </button>
          <span class="page-sub" id="settingsSavedHint" />
        </div>
      </div>
    </div>
  </section>
);
