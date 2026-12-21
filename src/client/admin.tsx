import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { initAdmin } from "./admin-legacy";

const markup = `<a class="skip-link" href="#admin-conteudo">Pular para o conteúdo</a>
    <header class="site-header">
      <div class="container header-inner">
        <a class="brand" href="/" aria-label="Banco de Prompts — início"><span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none"><path d="M9 7.5h8.5a6.5 6.5 0 0 1 0 13H12" /><path d="M23 24.5h-8.5a6.5 6.5 0 0 1 0-13H20" /></svg></span><span class="brand-name">Banco <span>de prompts</span></span></a>
        <div class="header-actions"><a class="admin-link" href="/">Ver biblioteca</a><button class="icon-button" id="admin-theme-toggle" type="button" aria-label="Tema claro" aria-pressed="false"><svg class="theme-icon-sun" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.65 17.65l1.42 1.42M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42" /></svg><svg class="theme-icon-moon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5 8.5 8.5 0 1 0 20.5 14.2Z" /></svg></button></div>
      </div>
    </header>

    <main class="admin-main" id="admin-conteudo" tabindex="-1">
      <section class="container admin-gate" id="admin-gate" aria-labelledby="gate-title">
        <div class="gate-card" data-reveal>
          <span class="gate-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></svg></span>
          <p class="eyebrow">Área restrita</p>
          <h1 id="gate-title" tabindex="-1">Painel administrativo</h1>
          <p>Use sua chave administrativa para revisar a lixeira, restaurar prompts ou excluí-los definitivamente.</p>
          <form id="admin-login-form"><label for="admin-key">Chave administrativa<input id="admin-key" name="key" type="password" autocomplete="current-password" required minlength="1" aria-describedby="admin-login-error" placeholder="Digite sua ADMIN_KEY" /></label><p class="form-error" id="admin-login-error" role="alert" tabindex="-1" hidden></p><button class="button button-primary" id="admin-login-button" type="submit">Acessar painel</button></form>
          <p class="gate-note">A chave fica apenas nesta sessão do navegador. O acesso público não exige login.</p>
        </div>
      </section>

      <section class="container admin-content" id="admin-content" aria-labelledby="admin-title" hidden>
        <div class="admin-heading"><div><p class="eyebrow">Administração</p><h1 id="admin-title" tabindex="-1">Revise o acervo.</h1><p>Prompts na lixeira podem ser restaurados por 30 dias. Cada item mostra a previsão da rotina diária de exclusão automática.</p></div><button class="button button-quiet" id="admin-logout" type="button">Sair</button></div>
        <section class="admin-alert" id="mass-deletion-alert" role="alert" aria-labelledby="mass-deletion-title" aria-describedby="mass-deletion-message" hidden><div><h2 id="mass-deletion-title">Muitas exclusões em pouco tempo</h2><p id="mass-deletion-message"></p></div><button class="button button-secondary" id="mass-deletion-restore" type="button">Restaurar exclusões recentes</button></section>
        <h2 class="sr-only" id="admin-summary-heading">Resumo administrativo</h2><div class="admin-stats" aria-labelledby="admin-summary-heading"><div class="admin-stat"><span>Na lixeira</span><strong id="trash-count">—</strong></div><div class="admin-stat"><span>Prompts ativos</span><strong id="active-count">—</strong></div><div class="admin-stat"><span>Última ação</span><strong id="last-action">—</strong></div></div>
        <div class="admin-toolbar"><div class="admin-tabs" role="group" aria-label="Filtrar prompts"><button class="admin-tab is-active" id="tab-trashed" type="button" aria-pressed="true" data-status="trashed">Lixeira</button><button class="admin-tab" id="tab-active" type="button" aria-pressed="false" data-status="active">Ativos</button></div><label class="search-field" for="admin-search"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg><span class="sr-only">Pesquisar prompts no painel</span><input id="admin-search" type="search" maxlength="120" placeholder="Buscar no painel" /></label></div>
        <h2 class="sr-only" id="admin-list-heading">Lista de prompts</h2>
        <p class="library-feedback" id="admin-feedback" role="status" aria-live="polite" tabindex="-1">Carregando…</p>
        <div class="admin-list" id="admin-list" aria-labelledby="admin-list-heading" aria-busy="true"></div>
        <div class="library-actions"><button class="button button-secondary" id="admin-load-more" type="button" hidden>Carregar mais</button></div>

        <section class="audit-section portability-section" aria-labelledby="portability-title"><div class="audit-heading"><div><p class="eyebrow">Backup</p><h2 id="portability-title">Importar e exportar</h2></div></div>
          <div class="portability-grid">
            <div class="portability-card"><h3>Exportar acervo</h3><p>Baixe os prompts para guardar uma cópia ou levar para outro ambiente.</p><label for="export-status">Incluir<select id="export-status"><option value="active">Somente ativos</option><option value="all">Ativos e lixeira</option></select></label><div class="portability-actions"><button class="button button-secondary" id="export-json" type="button">Baixar JSON</button><button class="button button-quiet" id="export-markdown" type="button">Baixar Markdown</button></div></div>
            <div class="portability-card"><h3>Importar prompts</h3><p id="import-help">Envie um arquivo JSON exportado por este painel, com até 200 prompts. Conteúdos que já existem são ignorados.</p><label for="import-file">Arquivo JSON<input id="import-file" type="file" accept="application/json,.json" aria-describedby="import-help import-result" /></label><p class="library-feedback" id="import-result" role="status" aria-live="polite"></p><div class="portability-actions"><button class="button button-primary" id="import-submit" type="button" disabled>Importar prompts</button></div></div>
          </div>
        </section>

        <section class="audit-section" aria-labelledby="audit-title"><div class="audit-heading"><div><p class="eyebrow">Transparência</p><h2 id="audit-title">Atividade recente</h2></div><button class="button button-quiet" id="refresh-audit" type="button">Atualizar</button></div><div class="audit-list" id="audit-list"></div></section>
      </section>
    </main>
    <footer class="site-footer admin-footer">
      <div class="container footer-inner">
        <div class="color-controls" role="group" aria-label="Personalizar cores">
          <label for="user-text-color">Cor do texto<input id="user-text-color" type="color" value="#f8fbff" /></label>
          <label for="user-bg-color">Cor do fundo<input id="user-bg-color" type="color" value="#070b18" /></label>
          <button class="button button-quiet" id="reset-colors" type="button">Restaurar cores</button>
          <p class="color-contrast-warning" id="color-contrast-warning" role="status"></p>
        </div>
      </div>
    </footer>
    <dialog class="confirm-dialog" id="app-confirm-dialog" aria-labelledby="app-confirm-title" aria-describedby="app-confirm-message">
      <section class="confirm-dialog-panel">
        <header class="confirm-dialog-header">
          <span class="confirm-dialog-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M12 8v5M12 17h.01" /><path d="M10.3 3.8 2.6 17a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 3.8a2 2 0 0 0-3.4 0Z" /></svg></span>
          <div><h2 id="app-confirm-title">Confirmar ação</h2><p id="app-confirm-message"></p></div>
          <button class="icon-button" id="app-confirm-close" type="button" aria-label="Fechar"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg></button>
        </header>
        <div class="confirm-dialog-text" id="app-confirm-text-wrapper" hidden>
          <label for="app-confirm-input">Digite <strong id="app-confirm-phrase"></strong> para continuar<input id="app-confirm-input" type="text" autocomplete="off" /></label>
          <p id="app-confirm-input-error" role="alert" hidden>O texto não confere.</p>
        </div>
        <div class="confirm-dialog-actions">
          <button class="button button-quiet" id="app-confirm-cancel" type="button">Cancelar</button>
          <button class="button button-danger" id="app-confirm-submit" type="button">Confirmar</button>
        </div>
      </section>
    </dialog>
    <div class="toast" id="admin-toast" role="status" aria-live="polite"></div>`;

function App() {
  useEffect(() => { initAdmin(); }, []);
  return <div dangerouslySetInnerHTML={{ __html: markup }} />;
}

const root = document.getElementById("root");
if (!root) throw new Error("Root não encontrado.");
createRoot(root).render(<StrictMode><App /></StrictMode>);
