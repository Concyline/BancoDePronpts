import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { initMain } from "./main-legacy";

const markup = `<a class="skip-link" href="#conteudo">Pular para o conteúdo</a>

    <header class="site-header">
      <div class="container header-inner">
        <a class="brand" href="/" aria-label="Banco de Prompts — início">
          <span class="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" fill="none"><path d="M9 7.5h8.5a6.5 6.5 0 0 1 0 13H12" /><path d="M23 24.5h-8.5a6.5 6.5 0 0 1 0-13H20" /></svg>
          </span>
          <span class="brand-name">Banco <span>de prompts</span></span>
        </a>
        <nav class="nav-links" id="primary-navigation" aria-label="Navegação principal" data-open="false">
          <a href="#biblioteca">Biblioteca</a>
          <a href="#cadastrar">Cadastrar</a>
          <a href="#como-funciona">Como funciona</a>
        </nav>
        <div class="header-actions">
          <a class="admin-link" href="/admin">Painel admin</a>
          <button class="icon-button" id="theme-toggle" type="button" aria-label="Tema claro" aria-pressed="false">
            <svg class="theme-icon-sun" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.65 17.65l1.42 1.42M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42" /></svg>
            <svg class="theme-icon-moon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5 8.5 8.5 0 1 0 20.5 14.2Z" /></svg>
          </button>
          <button class="icon-button menu-button" id="menu-toggle" type="button" aria-label="Abrir menu" aria-expanded="false" aria-controls="primary-navigation">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          </button>
        </div>
      </div>
    </header>

    <main id="conteudo" tabindex="-1">
      <section class="hero" aria-labelledby="hero-title">
        <div class="container hero-grid">
          <div class="hero-copy" data-reveal>
            <p class="eyebrow"><span class="status-dot" aria-hidden="true"></span>Biblioteca aberta ao público</p>
            <h1 id="hero-title">Prompts bem guardados.<br /><span>Ideias sempre à mão.</span></h1>
            <p class="hero-description">Cadastre, encontre e reutilize prompts. Sem login, sem ruído e com uma lixeira para proteger o acervo de exclusões acidentais.</p>
            <div class="hero-actions">
              <a class="button button-primary" href="#biblioteca">Explorar biblioteca <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg></a>
              <a class="button button-secondary" href="#cadastrar">Cadastrar prompt</a>
            </div>
            <ul class="hero-notes" aria-label="Características">
              <li><span aria-hidden="true">✓</span>Acesso sem login</li>
              <li><span aria-hidden="true">✓</span>Exclusão reversível</li>
              <li><span aria-hidden="true">✓</span>Dados no Turso</li>
            </ul>
          </div>

          <aside class="preview-wrap" aria-label="Resumo da biblioteca" data-reveal>
            <div class="preview-glow" aria-hidden="true"></div>
            <div class="preview-window summary-window">
              <div class="preview-topbar"><div class="window-dots" aria-hidden="true"><span></span><span></span><span></span></div><span>banco-de-prompts</span><span class="preview-label">ao vivo</span></div>
              <div class="preview-content">
                <span class="preview-kicker">RESUMO DO ACERVO</span>
                <h2 class="summary-title">Conhecimento compartilhado</h2>
                <div class="summary-stats">
                  <div><strong id="total-prompts">—</strong><span>prompts ativos</span></div>
                  <div><strong id="total-categories">—</strong><span>categorias</span></div>
                </div>
                <div class="summary-status"><span class="status-dot" aria-hidden="true"></span><span id="library-status">Conectando à biblioteca…</span></div>
                <p class="preview-footnote">Exclusões públicas vão para a lixeira e podem ser restauradas pelo administrador.</p>
              </div>
            </div>
          </aside>
        </div>
      </section>

      <section class="stack-strip" aria-label="Tecnologias utilizadas">
        <h2 class="sr-only">Tecnologias utilizadas</h2>
        <div class="container stack-inner">
          <span class="stack-title">Uma base direta, do cadastro à persistência</span>
          <div class="stack-items"><span><strong>Bun</strong>runtime</span><span><strong>TypeScript</strong>tipagem</span><span><strong>Turso</strong>dados</span><span><strong>Vercel</strong>hospedagem</span></div>
        </div>
      </section>

      <section class="section library-section" id="biblioteca" aria-labelledby="library-title">
        <div class="container">
          <div class="section-heading library-heading" data-reveal>
            <div><p class="eyebrow">Biblioteca</p><h2 id="library-title" tabindex="-1">Encontre seu próximo prompt.</h2><p>Todo o acervo ativo, aberto para consulta e reutilização.</p></div>
            <a class="button button-secondary" href="#cadastrar">Novo prompt</a>
          </div>
          <div class="library-toolbar" data-reveal>
            <label class="search-field" for="search-input"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg><span class="sr-only">Pesquisar prompts</span><input id="search-input" type="search" placeholder="Ex.: preciso de um prompt para design" maxlength="120" /></label>
            <div class="library-filters" role="group" aria-label="Filtrar a biblioteca">
              <label class="filter-field" for="filter-category"><span>Categoria</span><select id="filter-category"><option value="">Todas</option></select></label>
              <label class="filter-field" for="filter-tag"><span>Tag</span><select id="filter-tag"><option value="">Todas</option></select></label>
              <button class="button button-quiet" id="clear-filters" type="button" hidden>Limpar filtros</button>
            </div>
          </div>
          <p class="library-feedback" id="library-feedback" role="status" aria-live="polite" tabindex="-1">Carregando prompts…</p>
          <div class="prompt-grid" id="prompt-list" aria-busy="true"></div>
          <div class="library-actions"><button class="button button-secondary" id="load-more" type="button" hidden>Carregar mais</button></div>
          <noscript><p class="notice-error">Ative o JavaScript para consultar e cadastrar prompts.</p></noscript>
        </div>
      </section>

      <section class="section create-section" id="cadastrar" aria-labelledby="create-title">
        <div class="container create-grid">
          <div class="create-copy" data-reveal>
            <p class="eyebrow">Compartilhe conhecimento</p>
            <h2 id="create-title">Cadastre um novo prompt.</h2>
            <p>Seja claro no contexto e no resultado esperado. Você poderá excluir o prompt depois; a exclusão será reversível pelo administrador.</p>
            <div class="notice-info"><strong>Dica:</strong> inclua objetivo, contexto, restrições e o formato de resposta desejado.</div>
          </div>
          <form class="prompt-form" id="prompt-form" novalidate data-reveal>
            <div class="form-row">
              <label for="prompt-title">Título <span class="sr-only">(obrigatório)</span><input id="prompt-title" name="title" type="text" minlength="3" maxlength="120" required aria-describedby="form-error" placeholder="Ex.: Revisão de código Java" /></label>
              <label for="prompt-category">Categoria <span class="sr-only">(obrigatório)</span><input id="prompt-category" name="category" type="text" minlength="2" maxlength="40" required aria-describedby="form-error" list="category-suggestions" placeholder="Ex.: Engenharia" /><datalist id="category-suggestions"><option value="Engenharia"></option><option value="Conteúdo"></option><option value="Marketing"></option><option value="Produtividade"></option><option value="Pesquisa"></option></datalist></label>
            </div>
            <label for="prompt-description">Descrição <span class="field-optional">opcional</span><input id="prompt-description" name="description" type="text" maxlength="280" placeholder="Uma linha explicando quando usar" /></label>
            <label for="prompt-content">Conteúdo do prompt <span class="sr-only">(obrigatório)</span><textarea id="prompt-content" name="content" minlength="1" maxlength="20000" rows="8" required aria-describedby="content-count-hint form-error" placeholder="Descreva o papel, o contexto, a tarefa e o formato esperado…"></textarea><span class="field-hint" id="content-count-hint"><span id="content-count">0</span>/20.000 caracteres</span></label>
            <div class="auto-tags-note"><span aria-hidden="true">✦</span><div><strong>Tags automáticas</strong><span>O DeepSeek vai relacionar as tags pelo conteúdo do prompt.</span></div></div>
            <p class="form-error" id="form-error" role="alert" tabindex="-1" hidden></p>
            <button class="button button-primary submit-button" id="submit-prompt" type="submit">Verificar e cadastrar <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></button>
          </form>
        </div>
      </section>

      <section class="how-section section" id="como-funciona" aria-labelledby="how-title">
        <div class="container">
          <div class="section-heading" data-reveal><p class="eyebrow">Como funciona</p><h2 id="how-title">Simples para usar.<br />Seguro para manter.</h2><p>O fluxo é aberto, mas toda exclusão passa por uma etapa de revisão.</p></div>
          <div class="steps-grid">
            <article class="step-card" data-reveal><div class="step-top"><span class="step-number">01</span><span class="planned-badge">Público</span></div><span class="step-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" /></svg></span><h3>Cadastre</h3><p>Informe título, conteúdo e categoria. As tags são geradas automaticamente e o prompt fica disponível.</p></article>
            <article class="step-card" data-reveal><div class="step-top"><span class="step-number">02</span><span class="planned-badge">Público</span></div><span class="step-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M4 7h16M7 12h10M10 17h4" /></svg></span><h3>Encontre e copie</h3><p>Busque no acervo, leia o contexto e copie o prompt para reutilizar.</p></article>
            <article class="step-card" data-reveal><div class="step-top"><span class="step-number">03</span><span class="planned-badge">Reversível</span></div><span class="step-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" /></svg></span><h3>Exclua com cuidado</h3><p>Exclusões públicas movem o prompt para a lixeira. O administrador decide se restaura ou apaga definitivamente.</p></article>
          </div>
        </div>
      </section>

      <section class="roadmap-section section" id="roadmap" aria-labelledby="roadmap-title">
        <div class="container roadmap-grid">
          <div class="roadmap-copy" data-reveal><p class="eyebrow">Próximos passos</p><h2 id="roadmap-title">Um acervo vivo.<br />Controles proporcionais.</h2><p>A base de cadastro e manutenção já está pronta para evoluir.</p><a class="text-link" href="/admin">Acessar painel administrativo <span aria-hidden="true">↗</span></a></div>
          <ol class="roadmap-list" data-reveal>
            <li class="roadmap-item is-current"><span class="roadmap-marker" aria-hidden="true"></span><div><span class="roadmap-status">Etapa atual</span><h3>Cadastro, biblioteca e lixeira</h3><p>Persistência no Turso, exclusão reversível e painel administrativo.</p></div></li>
            <li class="roadmap-item"><span class="roadmap-marker" aria-hidden="true"></span><div><span class="roadmap-status">Recomendado</span><h3>Proteção contra abuso</h3><p>Limites de requisição, moderação e alertas para exclusões em massa.</p></div></li>
            <li class="roadmap-item"><span class="roadmap-marker" aria-hidden="true"></span><div><span class="roadmap-status">Etapa futura</span><h3>Edição e versionamento</h3><p>Histórico de alterações e curadoria do conteúdo.</p></div></li>
          </ol>
        </div>
      </section>
    </main>

    <footer class="site-footer"><div class="container footer-inner"><a class="brand footer-brand" href="/" aria-label="Banco de Prompts — voltar ao início"><span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none"><path d="M9 7.5h8.5a6.5 6.5 0 0 1 0 13H12" /><path d="M23 24.5h-8.5a6.5 6.5 0 0 1 0-13H20" /></svg></span><span class="brand-name">Banco <span>de prompts</span></span></a><p>Acesso público <span aria-hidden="true">·</span> Exclusões reversíveis</p><div class="color-controls" role="group" aria-label="Personalizar cores"><label for="user-text-color">Cor do texto<input id="user-text-color" type="color" value="#f8fbff" /></label><label for="user-bg-color">Cor do fundo<input id="user-bg-color" type="color" value="#070b18" /></label><button class="button button-quiet" id="reset-colors" type="button">Restaurar cores</button><p class="color-contrast-warning" id="color-contrast-warning" role="status"></p></div><a class="footer-link" href="/admin">Painel admin</a><span class="copyright">© <span id="current-year">2026</span></span></div></footer>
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
    <dialog class="duplicate-dialog" id="duplicate-dialog" aria-labelledby="duplicate-dialog-title" aria-describedby="duplicate-dialog-message">
      <section class="duplicate-dialog-panel">
        <header class="duplicate-dialog-header">
          <div><p class="eyebrow">Verificação de duplicidade</p><h2 id="duplicate-dialog-title">Possíveis coincidências</h2></div>
          <button class="icon-button" id="close-duplicate-dialog" type="button" aria-label="Fechar"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg></button>
        </header>
        <p class="duplicate-dialog-message" id="duplicate-dialog-message"></p>
        <div class="duplicate-dialog-list" id="duplicate-dialog-list"></div>
        <div class="duplicate-actions" id="duplicate-dialog-actions"></div>
      </section>
    </dialog>
    <dialog class="duplicate-dialog edit-prompt-dialog" id="edit-prompt-dialog" aria-labelledby="edit-prompt-dialog-title" aria-describedby="edit-prompt-dialog-description">
      <section class="duplicate-dialog-panel">
        <header class="duplicate-dialog-header">
          <div><p class="eyebrow">Editar prompt</p><h2 id="edit-prompt-dialog-title">Atualize o prompt</h2></div>
          <button class="icon-button" id="close-edit-prompt" type="button" aria-label="Fechar edição"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg></button>
        </header>
        <p class="duplicate-dialog-message" id="edit-prompt-dialog-description">As alterações ficam públicas e entram na auditoria. As tags serão geradas novamente ao salvar.</p>
        <form class="prompt-form edit-prompt-form" id="edit-prompt-form" novalidate>
          <div class="form-row">
            <label for="edit-prompt-title">Título <span class="sr-only">(obrigatório)</span><input id="edit-prompt-title" name="title" type="text" minlength="3" maxlength="120" required aria-describedby="edit-form-error" /></label>
            <label for="edit-prompt-category">Categoria <span class="sr-only">(obrigatório)</span><input id="edit-prompt-category" name="category" type="text" minlength="2" maxlength="40" required list="category-suggestions" aria-describedby="edit-form-error" /></label>
          </div>
          <label for="edit-prompt-description">Descrição <span class="field-optional">opcional</span><input id="edit-prompt-description" name="description" type="text" maxlength="280" /></label>
          <label for="edit-prompt-content">Conteúdo do prompt <span class="sr-only">(obrigatório)</span><textarea id="edit-prompt-content" name="content" minlength="1" maxlength="20000" rows="8" required aria-describedby="edit-content-count-hint edit-form-error"></textarea><span class="field-hint" id="edit-content-count-hint"><span id="edit-content-count">0</span>/20.000 caracteres</span></label>
          <div class="auto-tags-note"><span aria-hidden="true">✦</span><div><strong>Tags automáticas</strong><span>As tags serão recalculadas com o conteúdo atualizado.</span></div></div>
          <p class="form-error" id="edit-form-error" role="alert" tabindex="-1" hidden></p>
          <div class="edit-prompt-actions">
            <button class="button button-quiet" id="cancel-edit-prompt" type="button">Cancelar</button>
            <button class="button button-primary" id="save-edit-prompt" type="submit">Verificar e salvar</button>
          </div>
        </form>
      </section>
    </dialog>
    <dialog class="duplicate-dialog history-dialog" id="history-dialog" aria-labelledby="history-dialog-title" aria-describedby="history-dialog-description">
      <section class="duplicate-dialog-panel">
        <header class="duplicate-dialog-header">
          <div><p class="eyebrow">Histórico</p><h2 id="history-dialog-title">Versões anteriores</h2></div>
          <button class="icon-button" id="close-history-dialog" type="button" aria-label="Fechar histórico"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg></button>
        </header>
        <p class="duplicate-dialog-message" id="history-dialog-description">Cada edição guarda a versão anterior do prompt. Restaurar uma versão também é uma edição pública e fica registrado na auditoria.</p>
        <p class="library-feedback" id="history-feedback" role="status" aria-live="polite"></p>
        <ol class="history-list" id="history-list" aria-label="Versões anteriores do prompt"></ol>
        <div class="history-preview" id="history-preview" hidden></div>
      </section>
    </dialog>
    <div class="toast" id="toast" role="status" aria-live="polite"></div>

    <button class="back-to-top" id="back-to-top" type="button" aria-label="Voltar ao topo" title="Voltar ao topo" hidden>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
    </button>

    <dialog class="view-modal" id="view-modal" aria-labelledby="view-modal-title" aria-describedby="view-modal-body">
      <section class="view-modal-panel">
        <header class="view-modal-header">
          <div><h2 id="view-modal-title">Visualizar prompt</h2></div>
          <div class="view-modal-header-actions">
            <button class="icon-button" id="maximize-view-modal" type="button" aria-label="Maximizar" aria-pressed="false">
              <svg class="icon-maximize" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3" /></svg>
              <svg class="icon-restore" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3" /></svg>
            </button>
            <button class="icon-button" id="close-view-modal" type="button" aria-label="Fechar visualização">
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
            </button>
          </div>
        </header>
        <div class="view-modal-body" id="view-modal-body">
          <div class="view-split">
            <div class="view-editor-wrap">
              <textarea class="view-modal-editor" id="view-editor" aria-label="Editar conteúdo do prompt" spellcheck="false"></textarea>
            </div>
            <div class="view-resizer" role="separator" aria-label="Ajustar largura das colunas" aria-valuenow="50" aria-valuemin="25" aria-valuemax="75" tabindex="0"></div>
            <div class="view-preview-wrap" id="view-preview-wrap"></div>
          </div>
        </div>
        <div class="view-modal-actions">
          <button class="button button-primary" id="view-save-button" type="button">Salvar alterações</button>
          <button class="button button-quiet" id="view-copy-button" type="button">Copiar conteúdo</button>
        </div>
      </section>
    </dialog>`;

function App() {
  useEffect(() => { initMain(); }, []);
  return <div dangerouslySetInnerHTML={{ __html: markup }} />;
}

const root = document.getElementById("root");
if (!root) throw new Error("Root não encontrado.");
createRoot(root).render(<StrictMode><App /></StrictMode>);
