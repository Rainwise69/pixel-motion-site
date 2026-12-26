(() => {
  const cfg = window.SONIGYM;
  const auth = window.SoniAuth;
  const root = document.querySelector("#area-root");
  const pageName = document.body.dataset.page || "dashboard";
  let protectedVideoIds = new Set();
  let serverEntitlements = new Set();
  let manualAccessLabels = [];
  let paymentGrace = [];
  let paymentGraceDays = 3;
  let liveRefreshTimer = 0;
  let liveRefreshInFlight = false;
  let liveRefreshEventsBound = false;
  let liveRoomEventsBound = false;
  let safetyAccepted = cfg.MODE === "DEMO";
  let pendingSafetyAction = null;
  const LEGAL_DOCUMENT_VERSION = "2026-08-31";
  const configuredLibrary = Array.isArray(cfg.LIBRARY) ? [...cfg.LIBRARY] : [];
  const activityModule = () => import('./activity.js?v=20260929-1');
  let stopVideoActivity = () => {};
  let stopLiveActivity = () => {};

  const escapeHtml = value => String(value ?? "").replace(/[&<>'"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));
  const initials = name => String(name || "S").split(/\s+/).slice(0,2).map(part => part[0]).join("").toUpperCase();
  const formatDate = value => value ? new Intl.DateTimeFormat("pt-PT", { day: "2-digit", month: "long", year: "numeric" }).format(new Date(value)) : "—";
  const formatDateTime = value => value ? new Intl.DateTimeFormat("pt-PT", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(value)) : "—";
  const planLabel = key => auth.getPlan(key)?.internalName || key;
  const principalPlans = () => cfg.PLANS.filter(plan => plan.type === "principal");

  function secureVideoUrl(video) {
    if (!video) return "";
    if (typeof video === "string") return video;
    if (video.provider === "file" && typeof video.src === "string" && video.src.trim()) return video.src.trim();
    return "";
  }

  const videoReady = item => Boolean(
    item
    && (protectedVideoIds.has(item.id)
      || (item.secureVideo && (!item.secureVideo.testOnly || cfg.MODE === "DEMO") && secureVideoUrl(item.secureVideo)))
  );

  async function loadProtectedVideoIds() {
    protectedVideoIds = new Set();
    if (cfg.MODE !== "MEMBERSTACK") return;
    try {
      const token = await auth.memberToken();
      if (!token) return;
      const response = await fetch("/sonigym/api/area/videos", {
        headers: { authorization: `Bearer ${token}` },
        cache: "no-store"
      });
      if (!response.ok) return;
      const payload = await response.json();
      protectedVideoIds = new Set(Array.isArray(payload.available) ? payload.available : []);
      serverEntitlements = new Set(Array.isArray(payload.entitlements) ? payload.entitlements : []);
      manualAccessLabels = Array.isArray(payload.manualAccessLabels) ? payload.manualAccessLabels : [];
      const managedVideos = Array.isArray(payload.videos) ? payload.videos.filter(item => item && typeof item.id === "string") : [];
      const managedIds = new Set(Array.isArray(payload.managedIds) ? payload.managedIds : managedVideos.map(item => item.id));
      cfg.LIBRARY = [...configuredLibrary.filter(item => !managedIds.has(item.id)), ...managedVideos];
    } catch (error) {
      console.error("Não foi possível preparar a biblioteca protegida.", error);
    }
  }

  async function loadAccessStatus() {
    serverEntitlements = new Set();
    manualAccessLabels = [];
    paymentGrace = [];
    paymentGraceDays = 3;
    if (cfg.MODE !== "MEMBERSTACK") return;
    try {
      const token = await auth.memberToken();
      if (!token) return;
      const response = await fetch("/sonigym/api/area/status", {
        headers: { authorization: `Bearer ${token}` },
        cache: "no-store"
      });
      if (!response.ok) return;
      const payload = await response.json();
      serverEntitlements = new Set(Array.isArray(payload.entitlements) ? payload.entitlements : []);
      manualAccessLabels = Array.isArray(payload.manualAccessLabels) ? payload.manualAccessLabels : [];
      paymentGrace = Array.isArray(payload.paymentGrace) ? payload.paymentGrace.filter(item => item?.planId && item?.endsAt) : [];
      paymentGraceDays = Number(payload.paymentGraceDays) || 3;
    } catch (error) {
      console.error("Não foi possível verificar o estado dos pagamentos.", error);
    }
  }

  function applyAccessStatus(member) {
    if (!member || !paymentGrace.length) return member;
    const graceKeys = paymentGrace
      .map(item => cfg.PLANS.find(plan => plan.memberstackPlanId === item.planId)?.key)
      .filter(Boolean);
    member.planKeys = [...new Set([...(member.planKeys || []), ...graceKeys])];
    member.paymentState = "grace";
    member.paymentGrace = paymentGrace;
    return member;
  }

  function canMember(member, entitlement) {
    return serverEntitlements.has(entitlement) || auth.can(member, entitlement);
  }

  async function protectedVideoUrl(item) {
    const token = await auth.memberToken();
    if (!token) throw new Error("É necessário iniciar sessão novamente.");
    const response = await fetch(`/sonigym/api/area/videos/${encodeURIComponent(item.id)}`, {
      headers: { authorization: `Bearer ${token}` },
      cache: "no-store"
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "Não foi possível abrir este vídeo.");
    if (typeof payload.url !== "string" || !payload.url.startsWith("https://player.vimeo.com/video/")) {
      throw new Error("O endereço protegido do vídeo é inválido.");
    }
    return payload.url;
  }

  async function loadLegalAcceptances() {
    safetyAccepted = cfg.MODE === "DEMO";
    if (cfg.MODE !== "MEMBERSTACK") return;
    try {
      const token = await auth.memberToken();
      if (!token) return;
      const response = await fetch("/sonigym/api/area/aceitacoes", {
        headers: { authorization: `Bearer ${token}` },
        cache: "no-store"
      });
      if (!response.ok) return;
      const payload = await response.json();
      safetyAccepted = Array.isArray(payload.acceptances) && payload.acceptances.some(item =>
        item.documentKey === "safety" && item.documentVersion === LEGAL_DOCUMENT_VERSION
      );
    } catch (error) {
      console.error("Não foi possível verificar a confirmação de segurança.", error);
    }
  }

  async function saveSafetyAcceptance() {
    const token = await auth.memberToken();
    if (!token) throw new Error("É necessário iniciar sessão novamente.");
    const response = await fetch("/sonigym/api/area/aceitacoes", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ context: "training", planKey: "", documentVersion: LEGAL_DOCUMENT_VERSION, documents: ["safety"] })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "Não foi possível guardar a confirmação.");
    safetyAccepted = true;
  }

  function safetyDialog() {
    return `<dialog class="safety-dialog" data-safety-dialog aria-labelledby="safety-dialog-title">
      <form class="safety-dialog-card" data-safety-form>
        <div class="safety-dialog-icon" aria-hidden="true">✓</div><p class="area-eyebrow">Antes do primeiro treino</p><h2 id="safety-dialog-title">Prepara o espaço. Respeita o teu corpo.</h2>
        <p>Confirma que leste as regras para treinar em casa, incluindo sinais de alarme, equipamento, menores e situações em que deves parar.</p>
        <label><input type="checkbox" required data-safety-check><span>Li e compreendi as <a href="../seguranca.html" target="_blank">regras de saúde e segurança</a>, incluindo que os serviços online não incluem seguro disponibilizado pelo SoniGym. Esta confirmação não substitui avaliação médica nem é uma renúncia a direitos.</span></label>
        <p class="safety-dialog-feedback" data-safety-feedback aria-live="polite"></p>
        <div class="safety-dialog-actions"><button class="button button-light" type="button" data-safety-cancel>Agora não</button><button class="button button-primary" type="submit" data-safety-continue disabled>Confirmar e continuar</button></div>
      </form>
    </dialog>`;
  }

  function requireSafety(action) {
    if (safetyAccepted) return void action();
    const dialog = document.querySelector("[data-safety-dialog]");
    if (!dialog) return;
    pendingSafetyAction = action;
    if (!dialog.open) dialog.showModal();
  }

  function videoDialog() {
    return `<dialog class="video-dialog" data-video-dialog aria-labelledby="video-dialog-title">
      <div class="video-dialog-top"><div><p class="area-eyebrow">Treino protegido</p><h2 id="video-dialog-title" data-video-title>Treino SoniGym</h2></div><div class="video-dialog-actions"><button class="video-fullscreen-button" type="button" data-video-fullscreen aria-label="Ver vídeo em ecrã inteiro"><span aria-hidden="true">⛶</span><span class="video-fullscreen-label">Ecrã inteiro</span></button><button class="video-close-button" type="button" data-video-close aria-label="Fechar vídeo">×</button></div></div>
      <div class="video-frame"><iframe data-video-frame title="Vídeo de treino SoniGym" allow="autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media" allowfullscreen hidden></iframe><video data-video-file controls playsinline preload="metadata" hidden></video><p class="video-status" data-video-status hidden></p></div>
      <div class="activity-video-footer"><button class="button button-primary button-small" type="button" data-confirm-workout disabled>Fiz este treino</button><p data-activity-feedback role="status">Vídeo de exemplo. Não guardamos a atividade. Confirmar o treino é uma indicação tua, independente do vídeo visto.</p></div>
    </dialog>`;
  }

  function navigation(page) {
    const items = [
      ["dashboard", "01", "Visão geral", "index.html"],
      ["library", "02", "Biblioteca", "biblioteca.html"],
      ["live", "03", "PT online", "aulas.html"],
      ["account", "04", "A minha conta", "conta.html"]
    ];
    return items.map(([key, number, label, href]) => `<a class="${page === key ? "active" : ""}" href="${href}"><span>${number}</span>${label}</a>`).join("");
  }

  function chrome(member, content) {
    const safeName = escapeHtml(member.name);
    const safeEmail = escapeHtml(member.email);
    return `
      <header class="area-topbar">
        <a class="area-brand" href="../index.html" aria-label="Voltar ao site SoniGym"><img src="../assets/sonigym-logo.png" alt="SoniGym"></a>
        <span class="area-topbar-label">Área de membro</span>
        <div class="area-account" data-account>
          <div class="area-account-copy"><strong>${safeName}</strong><span>${safeEmail}</span></div>
          <button class="area-avatar" type="button" data-account-toggle aria-expanded="false" aria-controls="area-account-menu" aria-label="Abrir menu da conta">${escapeHtml(initials(member.name))}</button>
          <div class="area-account-menu" id="area-account-menu" data-account-menu hidden>
            <div class="area-account-menu-identity"><strong>${safeName}</strong><span>${safeEmail}</span></div>
            <a href="conta.html"><span>A minha conta</span><span aria-hidden="true">→</span></a>
            <button type="button" data-logout><span>Terminar sessão</span><span aria-hidden="true">↗</span></button>
          </div>
        </div>
      </header>
      <div class="area-layout">
        <aside class="area-sidebar">
          <nav class="area-nav" aria-label="Área de membro">${navigation(pageName)}<a href="../index.html"><span>05</span>Voltar ao site</a></nav>
          <div class="area-sidebar-bottom">
            <div class="area-sidebar-note">Precisas de ajuda? Fala diretamente com a Sónia.<div class="area-legal-links"><a href="../termos.html">Termos</a><a href="../privacidade.html">Privacidade</a><a href="../seguranca.html">Segurança</a></div></div>
            <a class="button button-primary button-full button-small" href="https://wa.me/351916244705" target="_blank" rel="noopener">Abrir WhatsApp</a>
            <button class="button button-light button-full button-small" type="button" data-logout style="margin-top:8px">Terminar sessão</button>
          </div>
        </aside>
        <main class="area-main"><div class="area-container">${paymentGraceBanner()}${['library', 'live'].includes(pageName) ? '<aside class="activity-notice">Demonstração: os treinos usam o mesmo vídeo de exemplo. Não são registadas presenças. <a href="../privacidade.html#atividade-online">Como usamos estes dados</a>.</aside>' : ''}${content}</div></main>
      </div>${safetyDialog()}`;
  }

  function paymentGraceBanner() {
    if (!paymentGrace.length) return "";
    const endsAt = paymentGrace.map(item => item.endsAt).sort()[0];
    return `<aside class="payment-grace-banner" role="alert">
      <div><p class="area-eyebrow">Pagamento pendente · ${paymentGraceDays} dias de tolerância</p><strong>Atualiza o cartão até ${escapeHtml(formatDateTime(endsAt))}.</strong><span>Até essa data manténs o acesso. Se o pagamento continuar pendente, os conteúdos e aulas do plano serão suspensos automaticamente.</span></div>
      <button class="button button-light" type="button" data-portal>Atualizar cartão</button>
    </aside>`;
  }

  function statePill(member) {
    if (manualAccessLabels.length) return `<span class="status-pill">Acesso autorizado pela Sónia</span>`;
    if (member.paymentState === "grace") return `<span class="status-pill warning">Pagamento pendente · tolerância ativa</span>`;
    if (["failed", "attention"].includes(member.paymentState)) return `<span class="status-pill danger">Pagamento pendente</span>`;
    if (member.paymentState === "canceled") return `<span class="status-pill warning">Termina no fim do período</span>`;
    if (member.paymentState === "inactive") return `<span class="status-pill warning">Sem subscrição ativa</span>`;
    return `<span class="status-pill">Subscrição ativa</span>`;
  }

  function dashboard(member) {
    const hasTudo = canMember(member, "program:tudo-serve");
    const hasPower = canMember(member, "program:sonix-power");
    const available = cfg.LIBRARY.filter(item => canMember(member, item.entitlement));
    const playable = available.filter(videoReady);
    const next = playable[0] || available[0] || cfg.LIBRARY[0];
    const programsHref = hasTudo || hasPower ? "conta.html" : "../planos.html";
    const nextAction = videoReady(next)
      ? `<button class="button button-primary" type="button" data-video="${escapeHtml(next.id)}">Ver vídeo agora <span>▶</span></button>`
      : `<a class="button button-primary" href="biblioteca.html">Abrir biblioteca <span>→</span></a>`;
    const hasPt = canMember(member, "pt:online");
    const query = new URLSearchParams(location.search);
    const checkoutMessage = query.get("checkout") === "success" || query.get("fromCheckout") === "true"
      ? `<div class="admin-banner">${member.planKeys.includes(query.get("plan")) ? "O teu plano está ativo." : "Consulta o estado da subscrição na tua conta. A ativação pode demorar alguns instantes."}</div>` : "";
    return `${checkoutMessage}
      <div class="area-heading">
        <div><p class="area-eyebrow">Olá, ${escapeHtml(member.name.split(" ")[0])}</p><h1>Vamos dar energia<br><span class="accent">a esta semana.</span></h1></div>
        ${statePill(member)}
      </div>
      <div class="metric-grid" aria-label="Atalhos da área de membro">
        <a class="metric metric-link" href="biblioteca.html" aria-label="Abrir a biblioteca de treinos"><span>Treinos disponíveis</span><strong>${available.length}</strong><em>biblioteca atualizada regularmente</em></a>
        <a class="metric metric-link" href="${programsHref}" aria-label="Ver os programas e planos"><span>Programas ativos</span><strong>${Number(hasTudo) + Number(hasPower)}</strong><em>${hasTudo && hasPower ? "Tudo Serve + SoniX Power" : hasTudo ? "Tudo Serve" : hasPower ? "SoniX Power" : "Sem programa"}</em></a>
        <a class="metric metric-link" href="aulas.html" aria-label="Ver o PT online"><span>PT online</span><strong>${hasPt ? "Ultra" : "PT"}</strong><em>${hasPt ? "Abrir sala individual" : "Consultar horários"}</em></a>
        <a class="metric metric-link" href="conta.html" aria-label="Ver os detalhes da conta"><span>${manualAccessLabels.length ? "Acesso presencial" : paymentGrace.length ? "Regularizar até" : "Próxima renovação"}</span><strong style="font-size:1.35rem">${manualAccessLabels.length ? "Combinado" : paymentGrace.length ? formatDate(paymentGrace[0].endsAt) : formatDate(member.periodEnd)}</strong><em>${manualAccessLabels.length ? "gerido diretamente com a Sónia" : paymentGrace.length ? "atualiza o cartão para manter o acesso" : "gerida na tua conta"}</em></a>
      </div>
      <div class="dashboard-grid">
        <article class="next-workout">
          <img src="${escapeHtml(next.poster)}" alt="">
          <p class="area-eyebrow">${videoReady(next) ? "Treino disponível" : "Próximo treino sugerido"} · ${escapeHtml(next.duration)}</p>
          <h2>${escapeHtml(next.title)}</h2>
          ${nextAction}
        </article>
        <aside class="panel">
          <p class="area-eyebrow">Os teus acessos</p><h2>Planos ativos</h2>
          <div class="mini-list">${[...member.planKeys.map(key => planLabel(key)), ...manualAccessLabels].map(label => `<a href="conta.html"><strong>${escapeHtml(label)}</strong><span>Ver detalhes →</span></a>`).join("") || `<div><strong>Sem plano ativo</strong><span>Ver planos</span></div>`}</div>
          <a class="button button-outline button-full button-small" href="../planos.html" style="margin-top:18px">Comparar todos os packs</a>
        </aside>
      </div>${videoDialog()}`;
  }

  function library(member) {
    const featured = cfg.LIBRARY.find(item => canMember(member, item.entitlement) && videoReady(item));
    const featuredBanner = featured ? `<aside class="library-video-banner">
      <div><p class="area-eyebrow">Já disponível</p><strong>${escapeHtml(featured.title)}</strong><span>${escapeHtml(featured.duration)} · abre no leitor de vídeo</span></div>
      <button class="button button-primary button-small" type="button" data-video="${escapeHtml(featured.id)}">Ver vídeo agora <span>▶</span></button>
    </aside>` : "";
    return `
      <div class="area-heading">
        <div><p class="area-eyebrow">Treina à tua hora</p><h1>A tua biblioteca<br><span class="accent">cresce contigo.</span></h1></div>
        <p>Os treinos aparecem de acordo com o pack ativo. O conteúdo fechado explica exatamente o que falta.</p>
      </div>
      <aside class="area-safety-note"><strong>Treina com segurança.</strong><span>Prepara o espaço, adapta os movimentos e interrompe perante sinais de alarme. <a href="../seguranca.html" target="_blank">Ler regras completas</a>.</span></aside>
      ${featuredBanner}
      <div class="filter-row" data-filters><button class="active" type="button" data-filter="all">Todos</button><button type="button" data-filter="tudo-serve">Tudo Serve</button><button type="button" data-filter="sonix-power">SoniX Power</button></div>
      <div class="library-grid" data-library>${libraryCards(member, "all")}</div>
      ${videoDialog()}`;
  }

  function libraryCards(member, filter) {
    return cfg.LIBRARY
      .filter(item => filter === "all" || item.category === filter)
      .sort((a, b) => Number(canMember(member, b.entitlement) && videoReady(b)) - Number(canMember(member, a.entitlement) && videoReady(a)))
      .map(item => {
      const allowed = canMember(member, item.entitlement);
      const ready = videoReady(item);
      const action = allowed
        ? ready
          ? `<button class="button button-small" type="button" data-video="${escapeHtml(item.id)}">${item.secureVideo.testOnly && cfg.MODE === "DEMO" ? "Ver vídeo de teste" : "Começar treino"}</button>`
          : `<button class="button button-small" type="button" disabled>Vídeo em preparação</button>`
        : `<div class="lock-message">Não incluído nos teus acessos atuais. <a href="../planos.html">Comparar packs</a>.</div>`;
      const description = item.description ? `<p class="workout-description">${escapeHtml(item.description)}</p>` : "";
      return `<article class="workout-card ${allowed ? "" : "locked"}" data-category="${escapeHtml(item.category)}">
        <div class="workout-media"><img src="${escapeHtml(item.poster)}" alt=""><span class="duration">${escapeHtml(item.duration)}</span></div>
        <div class="workout-card-body"><p class="area-eyebrow">${escapeHtml(item.program)} · ${escapeHtml(item.published)}</p><h2>${escapeHtml(item.title)}</h2>${description}<p class="workout-meta">${escapeHtml(item.level)}</p>${action}</div>
      </article>`;
    }).join("");
  }

  async function loadLiveAvailability() {
    const roomById = new Map();
    const serverAccess = new Set();
    const token = await auth.memberToken();
    if (!token) throw new Error("É necessário iniciar sessão novamente.");
    const response = await fetch("/sonigym/api/area/aulas", {
      headers: { authorization: `Bearer ${token}` },
      cache: "no-store"
    });
    if (!response.ok) throw new Error("Não foi possível atualizar as salas em direto.");
    const payload = await response.json();
    (payload.access || []).forEach(id => serverAccess.add(id));
    (payload.rooms || []).forEach(room => {
      if (room?.id && room?.roomUrl) roomById.set(room.id, room);
    });
    return { roomById, serverAccess };
  }

  function liveAction(item, allowed, room) {
    if (allowed === null) return `<span>A tentar confirmar o acesso ao PT…</span>`;
    if (!allowed) return `<a class="button button-light button-small" href="https://wa.me/351916244705?text=Quero%20saber%20mais%20sobre%20o%20PT%20online" target="_blank" rel="noopener">Consultar horários de PT</a>`;
    if (!item.roomUrl && cfg.MODE === "DEMO") return `<a class="button button-primary button-small" href="#sala">Experimentar sala</a>`;
    if (!room) return `<button class="button button-small live-entry-button live-entry-unavailable" type="button" disabled title="A sala fica disponível quando a Sónia iniciar a aula"><span>Ainda não está aberta</span><span class="live-entry-arrow" aria-hidden="true">·</span></button>`;
    const buttonLabel = "Entrar no PT Ultra";
    return `<a class="button button-primary button-small live-entry-button live-entry-pt" href="#sala" data-live-room="${escapeHtml(item.id)}" data-live-room-url="${escapeHtml(room.roomUrl)}" data-live-room-name="${escapeHtml(item.name)}"><span>${escapeHtml(buttonLabel)}</span><span class="live-entry-arrow" aria-hidden="true">→</span></a>`;
  }

  async function live(member) {
    let roomById = new Map();
    let serverAccess = new Set();
    if (cfg.MODE === "MEMBERSTACK") {
      try {
        ({ roomById, serverAccess } = await loadLiveAvailability());
      } catch (error) {
        serverAccess = null;
        console.error("Não foi possível preparar a sala de PT.", error);
      }
    }
    const rows = cfg.LIVE_CLASSES.map(item => {
      const allowed = cfg.MODE === "MEMBERSTACK" ? (serverAccess?.has(item.id) ?? null) : auth.can(member, item.entitlement);
      const room = roomById.get(item.id);
      return `<article class="schedule-row" data-live-class="${escapeHtml(item.id)}"><span class="schedule-day">${escapeHtml(item.day)}</span><div class="schedule-name"><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(item.note)}</span></div><div class="schedule-time">${escapeHtml(item.time)}</div><div class="schedule-action">${liveAction(item, allowed, room)}</div></article>`;
    }).join("");
    const demoRoom = cfg.MODE === "DEMO" ? `<div class="demo-live-room" data-demo-room>
      <div class="demo-live-copy"><p class="area-eyebrow">Demonstração interativa</p><strong>Sala online SoniGym</strong><p>Esta demonstração mostra onde o membro verá a aula e permite experimentar a entrada. A câmara e o microfone ficam apenas neste dispositivo: nada é transmitido ou gravado.</p><button class="button button-primary" type="button" data-demo-room-join>Entrar na demonstração</button><small>Podes continuar mesmo que não autorizes a câmara.</small></div>
      <div class="demo-live-stage" data-demo-room-stage hidden>
        <div class="demo-live-grid">
          <div class="demo-live-tile demo-live-instructor"><video data-demo-instructor autoplay loop muted playsinline preload="metadata" poster="../assets/video/detail-step-poster.jpg"><source src="../assets/video/detail-step.mp4" type="video/mp4"></video><span>Sónia · Instrutora</span></div>
          <div class="demo-live-tile demo-live-participant"><video data-demo-camera autoplay muted playsinline></video><div class="demo-camera-fallback" data-demo-camera-fallback><strong>AP</strong><span>A tua câmara está desligada</span></div><span>Tu</span></div>
        </div>
        <div class="demo-live-meta"><span class="status-pill">Na sala</span><strong>PT Ultra Soni</strong><div class="demo-live-controls"><button class="button button-light button-small" type="button" data-demo-mic aria-pressed="true">Microfone ligado</button><button class="button button-light button-small" type="button" data-demo-camera-toggle aria-pressed="true">Câmara ligada</button><button class="button button-danger button-small" type="button" data-demo-room-leave>Sair</button></div></div>
        <p class="demo-live-notice" data-demo-device-status>Pré-visualização local — ninguém recebe a tua imagem ou som.</p>
      </div>
    </div>` : "";
    return `
      <div class="area-heading"><div><p class="area-eyebrow">Ultra Soni</p><h1>PT online.<br><span class="accent">A tua sessão.</span></h1></div><p>Combina o horário com a Sónia. Na hora marcada, a sala fica disponível aqui assim que ela iniciar a sessão.</p></div>
      <aside class="area-safety-note"><strong>Antes de entrares.</strong><span>Liberta o espaço, confirma o equipamento e mantém água e telefone acessíveis. <a href="../seguranca.html" target="_blank">Regras de segurança</a>.</span></aside>
      <div class="schedule-list">${rows}</div>
      ${demoRoom ? `<section class="live-room" id="sala">${demoRoom}</section>` : `<section class="live-room" id="sala" data-live-stage hidden aria-live="polite"></section>`}`;
  }

  function account(member) {
    const plans = member.plans.length ? member.plans.map(plan => {
      const grace = paymentGrace.find(item => item.planId === plan.memberstackPlanId);
      const detail = grace ? `Tolerância até ${formatDateTime(grace.endsAt)}` : plan.cancelAtPeriodEnd ? `Acesso até ${formatDate(plan.periodEnd)}` : "Renovação mensal";
      const state = grace ? `<span class="status-pill warning">Pendente</span>` : plan.active ? `<span class="status-pill">Ativo</span>` : `<span class="status-pill danger">${escapeHtml(plan.status)}</span>`;
      return `<div class="plan-row"><div><strong>${escapeHtml(plan.name)}</strong><br><span>${escapeHtml(detail)}</span></div>${state}</div>`;
    }).join("") : `<p>Não existe um plano ativo.</p>`;
    const portalAction = cfg.MODE === "DEMO" ? `<div class="portal-inline"><p class="area-eyebrow">Pré-visualização da gestão</p><div class="portal-demo-list"><div><strong>Hiper Soni</strong><span>29 € / mês · ativo</span></div><div><strong>Método de pagamento</strong><span>Cartão terminado em ••••</span></div><div><strong>Próxima renovação</strong><span>${formatDate(member.periodEnd)}</span></div></div><p>Na versão final, o membro abre daqui o portal seguro do Stripe para atualizar cartão ou cancelar a renovação.</p></div>` : `<button class="button button-full" type="button" data-portal>Gerir subscrição e cartão</button>`;
    return `
      <div class="area-heading"><div><p class="area-eyebrow">Conta pessoal</p><h1>Os teus dados.<br><span class="accent">Sem complicações.</span></h1></div><p>Consulta os acessos ativos e abre o portal seguro para gerir cartão, renovação ou cancelamento.</p></div>
      <div class="account-grid">
        <section class="panel"><p class="area-eyebrow">Perfil</p><h2>Dados da conta</h2><dl class="definition-list"><div><dt>Nome</dt><dd>${escapeHtml(member.name)}</dd></div><div><dt>Email</dt><dd>${escapeHtml(member.email)}</dd></div><div><dt>Estado</dt><dd>${statePill(member)}</dd></div><div><dt>Renovação</dt><dd>${formatDate(member.periodEnd)}</dd></div></dl></section>
        <section class="panel"><p class="area-eyebrow">Subscrições</p><h2>Planos e pagamentos</h2><div class="plan-stack">${plans}</div>${portalAction}<p style="font-size:.72rem;margin-top:13px">O pagamento é gerido no portal seguro associado ao Stripe. O SoniGym não vê nem guarda os dados completos do cartão.</p></section>
      </div>`;
  }

  function adminPanel() {
    return `
      <div class="admin-banner"><strong>Demonstração sem dados reais.</strong> Este painel representa o funcionamento aprovado; a base de dados só será ligada depois de escolhermos o alojamento e os consentimentos.</div>
      <div class="area-heading"><div><p class="area-eyebrow">Painel da Sónia</p><h1>O ginásio numa<br><span class="accent">vista simples.</span></h1></div><a class="button button-outline" href="../index.html">Voltar ao site</a></div>
      <div class="metric-grid"><article class="metric"><span>Membros ativos</span><strong>—</strong><em>a iniciar em 1 setembro</em></article><article class="metric"><span>Reservas Step</span><strong>12/15</strong><em>3 vagas de demonstração</em></article><article class="metric"><span>Aniversários</span><strong>3</strong><em>mensagem manual</em></article><article class="metric"><span>Pagamentos pendentes</span><strong>2</strong><em>exemplo visual</em></article></div>
      <div class="dashboard-grid">
        <section class="panel"><p class="area-eyebrow">Operação diária</p><h2>Membros e pagamentos</h2><div class="admin-table-wrap"><table><thead><tr><th>Membro</th><th>Serviço</th><th>Renovação</th><th>Pagamento</th></tr></thead><tbody><tr><td>Membro 001</td><td>Hiper Soni</td><td>08/09</td><td><span class="status-pill">Pago</span></td></tr><tr><td>Membro 002</td><td>Ginásio 2×</td><td>12/09</td><td><span class="status-pill warning">A confirmar</span></td></tr><tr><td>Membro 003</td><td>Ultra Soni</td><td>17/09</td><td><span class="status-pill">Pago</span></td></tr></tbody></table></div></section>
        <section class="panel panel-yellow"><p class="area-eyebrow">Aniversários do mês</p><h2>Enviar pela Sónia</h2><div class="mini-list"><div><strong>Membro 004 · dia 14</strong><a class="button button-small" href="https://wa.me/351916244705" target="_blank" rel="noopener">Abrir WhatsApp</a></div><div><strong>Membro 005 · dia 22</strong><a class="button button-small" href="https://wa.me/351916244705" target="_blank" rel="noopener">Abrir WhatsApp</a></div></div></section>
      </div>`;
  }

  function accessPage(member) {
    if (member) {
      location.replace("index.html");
      return "";
    }
    document.body.classList.add("area-auth-page");
    return `<div class="auth-shell"><section class="auth-brand-panel"><img class="auth-logo" src="../assets/sonigym-logo.png" alt="SoniGym"><div class="auth-copy"><p class="area-eyebrow">A tua área SoniGym</p><h1>Entra.<br><span class="accent">Mexe-te.</span><br>Continua.</h1><p>Os teus treinos, sessões de PT e subscrições reunidos num espaço simples.</p></div><a class="auth-back" href="../index.html">← Voltar ao site</a></section><section class="auth-action-panel"><div class="auth-card"><p class="area-eyebrow">Área privada</p><h2>Bem-vindo.</h2><p>Entra com a conta usada na tua subscrição ou cria uma conta para começar.</p><div class="auth-actions"><button class="button button-primary button-full" type="button" data-login>Entrar</button><button class="button button-outline button-full" type="button" data-signup>Criar conta</button></div><p class="auth-legal-copy">Ao criar uma conta, os teus dados são tratados de acordo com a <a href="../privacidade.html">Política de Privacidade</a>. A subscrição só avança depois de reveres e aceitares os <a href="../termos.html">Termos</a> e as <a href="../seguranca.html">regras de segurança</a>.</p>${cfg.MODE === "DEMO" ? `<div class="demo-plan-list"><p><strong>Experimentar a demonstração</strong><br><span>Não cria conta nem cobra dinheiro.</span></p><button type="button" data-demo-start="super-tudo"><strong>Super Soni</strong><span>Tudo Serve</span></button><button type="button" data-demo-start="super-power"><strong>Super Soni</strong><span>SoniX Power</span></button><button type="button" data-demo-start="hiper"><strong>Hiper Soni</strong><span>Os dois programas</span></button><button type="button" data-demo-start="ultra-1"><strong>Ultra Soni</strong><span>Programas + PT</span></button></div>` : ""}</div></section></div>`;
  }

  function demoBar(member) {
    if (cfg.MODE !== "DEMO" || pageName === "access" || pageName === "admin") return "";
    const currentPrincipal = member.planKeys.find(key => auth.getPlan(key)?.type === "principal") || "hiper";
    return `<aside class="demo-bar"><strong>Ambiente de demonstração</strong><p>Estes controlos testam permissões; não alteram contas ou pagamentos reais.</p><div class="demo-controls"><select data-demo-principal aria-label="Pack principal">${principalPlans().map(plan => `<option value="${plan.key}" ${plan.key === currentPrincipal ? "selected" : ""}>${escapeHtml(plan.internalName)}</option>`).join("")}</select><button type="button" data-demo-payment="${member.paymentState === "failed" ? "active" : "failed"}">${member.paymentState === "failed" ? "Repor pagamento" : "Simular falha"}</button><button type="button" data-demo-payment="canceled">Cancelar no fim</button></div></aside>`;
  }

  function bindSafetyDialog() {
    const dialog = document.querySelector("[data-safety-dialog]");
    const form = dialog?.querySelector("[data-safety-form]");
    const check = dialog?.querySelector("[data-safety-check]");
    const continueButton = dialog?.querySelector("[data-safety-continue]");
    const feedback = dialog?.querySelector("[data-safety-feedback]");
    const cancel = () => {
      pendingSafetyAction = null;
      if (check) check.checked = false;
      if (feedback) feedback.textContent = "";
      if (continueButton) continueButton.disabled = true;
      if (dialog?.open) dialog.close();
    };
    check?.addEventListener("change", () => { if (continueButton) continueButton.disabled = !check.checked; });
    dialog?.querySelector("[data-safety-cancel]")?.addEventListener("click", cancel);
    dialog?.addEventListener("click", event => { if (event.target === dialog) cancel(); });
    form?.addEventListener("submit", async event => {
      event.preventDefault();
      if (!check?.checked || !continueButton) return;
      continueButton.disabled = true;
      if (feedback) feedback.textContent = "A guardar a tua confirmação…";
      try {
        await saveSafetyAcceptance();
        const action = pendingSafetyAction;
        pendingSafetyAction = null;
        dialog.close();
        if (feedback) feedback.textContent = "";
        if (action) await action();
      } catch (error) {
        if (feedback) feedback.textContent = error.message || "Não foi possível guardar a confirmação.";
        continueButton.disabled = false;
      }
    });
  }

  function bind(member) {
    document.querySelectorAll("[data-logout]").forEach(button => button.addEventListener("click", auth.logout));
    document.querySelector("[data-login]")?.addEventListener("click", auth.login);
    document.querySelector("[data-signup]")?.addEventListener("click", auth.signup);
    document.querySelector("[data-portal]")?.addEventListener("click", async () => {
      try { await auth.openPortal(); } catch (error) { alert(error.message); }
    });
    bindSafetyDialog();
    bindDemoLiveRoom();
    bindLiveRooms();
    bindLiveRefresh();
    bindAccountMenu();
    document.querySelectorAll("[data-demo-start]").forEach(button => button.addEventListener("click", () => auth.beginDemo(button.dataset.demoStart)));
    document.querySelector("[data-demo-principal]")?.addEventListener("change", event => auth.setDemoPrincipal(event.target.value));
    document.querySelectorAll("[data-demo-extra]").forEach(button => button.addEventListener("click", () => auth.toggleDemoExtra(button.dataset.demoExtra)));
    document.querySelectorAll("[data-demo-payment]").forEach(button => button.addEventListener("click", () => auth.setDemoPayment(button.dataset.demoPayment)));
    document.querySelectorAll("[data-filter]").forEach(button => button.addEventListener("click", () => {
      document.querySelectorAll("[data-filter]").forEach(item => item.classList.toggle("active", item === button));
      document.querySelector("[data-library]").innerHTML = libraryCards(member, button.dataset.filter);
      bindVideoButtons(member);
    }));
    bindVideoButtons(member);
  }

  const currentFullscreenElement = () => document.fullscreenElement || document.webkitFullscreenElement;

  async function leaveLiveFullscreen() {
    if (!currentFullscreenElement()) return;
    try {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    } catch {
      // The fixed viewport layout still restores the page if fullscreen has already ended.
    }
  }

  function restoreLivePage(stage) {
    stage.classList.remove("live-room-open");
    stage.classList.remove("live-room-immersive");
    document.body.classList.remove("live-room-active");
    void leaveLiveFullscreen();
  }

  function liveRoomDetails(source) {
    return {
      id: source.dataset.liveRoom || source.dataset.liveRoomId || "",
      roomUrl: source.dataset.liveRoomUrl || "",
      roomName: source.dataset.liveRoomName || "Aula",
    };
  }

  function renderLiveRejoin(stage, details) {
    restoreLivePage(stage);
    stage.replaceChildren();
    const rejoin = document.createElement("div");
    rejoin.className = "live-placeholder live-room-rejoin";
    rejoin.innerHTML = `<strong>Saíste da sala.</strong><p>Podes voltar a entrar enquanto a aula continuar aberta.</p><button class="button button-primary" type="button" data-live-rejoin>Voltar a entrar</button>`;
    stage.append(rejoin);
    stage.hidden = false;
    rejoin.querySelector("[data-live-rejoin]")?.addEventListener("click", () => openLiveRoom(stage, details));
    stage.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function closeLiveRoom(stage) {
    stopLiveActivity();
    const embed = stage.querySelector("[data-live-embed]");
    if (embed) embed.dataset.liveClosing = "true";
    if (embed && typeof embed.leaveRoom === "function") embed.leaveRoom();
    restoreLivePage(stage);
    stage.replaceChildren();
    delete stage.dataset.liveRoomId;
    stage.hidden = true;
    document.querySelectorAll("[data-live-room]").forEach(item => {
      item.classList.remove("active");
      item.removeAttribute("aria-current");
    });
  }

  function setLiveImmersive(stage, active) {
    stage.classList.toggle("live-room-immersive", active);
    const button = stage.querySelector("[data-live-fullscreen]");
    const icon = button?.querySelector("[data-live-fullscreen-icon]");
    const label = button?.querySelector(".live-room-control-label");
    if (button) {
      button.setAttribute("aria-pressed", String(active));
      button.setAttribute("aria-label", active ? "Sair do ecrã inteiro" : "Ver instrutora em ecrã inteiro");
    }
    if (icon) icon.textContent = active ? "×" : "⛶";
    if (label) label.textContent = active ? "Sair do ecrã inteiro" : "Ecrã inteiro";
  }

  async function enterLiveFullscreen(stage) {
    const active = !stage.classList.contains("live-room-immersive");
    setLiveImmersive(stage, active);
    if (!active) {
      await leaveLiveFullscreen();
      return;
    }
    const requestFullscreen = stage.requestFullscreen || stage.webkitRequestFullscreen;
    if (!requestFullscreen || currentFullscreenElement()) return;
    try {
      await requestFullscreen.call(stage);
    } catch {
      // iPhone rejects element fullscreen; the fixed immersive layout remains active.
    }
  }

  function openLiveRoom(stage, details) {
    if (!details.roomUrl) return;
    stopLiveActivity();
    document.querySelectorAll("[data-live-room]").forEach(item => {
      const active = item.dataset.liveRoom === details.id;
      item.classList.toggle("active", active);
      item.toggleAttribute("aria-current", active);
    });

    const shell = document.createElement("div");
    shell.className = "live-room-shell";
    const controls = document.createElement("div");
    controls.className = "live-room-controls";
    controls.innerHTML = `<strong>${escapeHtml(details.roomName)}</strong><div><button type="button" data-live-fullscreen aria-label="Ver instrutora em ecrã inteiro" aria-pressed="false"><span data-live-fullscreen-icon aria-hidden="true">⛶</span><span class="live-room-control-label">Ecrã inteiro</span></button><button type="button" data-live-close aria-label="Fechar sala"><span aria-hidden="true">×</span><span class="live-room-control-label">Voltar às aulas</span></button></div>`;
    const embed = document.createElement("whereby-embed");
    embed.dataset.liveEmbed = "";
    embed.setAttribute("room", details.roomUrl);
    embed.setAttribute("title", `${details.roomName} — SoniGym`);
    embed.setAttribute("lang", "pt");
    embed.setAttribute("minimal", "on");
    embed.setAttribute("background", "off");
    embed.setAttribute("autoHideSelfView", "on");
    embed.setAttribute("floatSelf", "on");
    embed.setAttribute("logo", "off");
    embed.setAttribute("topToolbar", "off");
    embed.setAttribute("participantCount", "off");
    embed.setAttribute("subgridLabels", "off");
    const activityFeedback = document.createElement('p');
    activityFeedback.className = 'activity-live-feedback';
    activityFeedback.setAttribute('role', 'status');
    let joined = false;
    embed.addEventListener('join', () => {
      if (joined) return;
      joined = true;
      const ids = { 'pt-online': 'pt', 'dance-kids-fri': 'dance-kids', 'dance-fri': 'dance' };
      void activityModule().then(module => {
        if (!embed.isConnected || !joined) return;
        const activity = module.createActivity('live', ids[details.id] || details.id, activityFeedback);
        stopLiveActivity = () => { joined = false; activity.stop(); };
      }).catch(() => { activityFeedback.textContent = 'A presença não pôde ser registada; a aula pode continuar.'; });
    });
    embed.addEventListener("leave", () => {
      joined = false;
      stopLiveActivity();
      if (embed.dataset.liveClosing === "true") return;
      renderLiveRejoin(stage, details);
    }, { once: true });
    embed.addEventListener("meeting_end", () => {
      closeLiveRoom(stage);
      void refreshLiveAvailability();
    }, { once: true });
    shell.append(controls, embed, activityFeedback);
    stage.replaceChildren(shell);
    stage.dataset.liveRoomId = details.id;
    stage.hidden = false;
    stage.classList.add("live-room-open");
    document.body.classList.add("live-room-active");
    controls.querySelector("[data-live-fullscreen]")?.addEventListener("click", () => void enterLiveFullscreen(stage));
    controls.querySelector("[data-live-close]")?.addEventListener("click", () => closeLiveRoom(stage));
  }

  function bindLiveRooms() {
    const stage = document.querySelector("[data-live-stage]");
    if (!stage || liveRoomEventsBound) return;
    liveRoomEventsBound = true;
    document.addEventListener("click", event => {
      const button = event.target instanceof Element ? event.target.closest("[data-live-room]") : null;
      if (!button) return;
      event.preventDefault();
      requireSafety(() => openLiveRoom(stage, liveRoomDetails(button)));
    });
  }

  async function refreshLiveAvailability() {
    if (pageName !== "live" || cfg.MODE !== "MEMBERSTACK" || liveRefreshInFlight) return;
    liveRefreshInFlight = true;
    try {
      const { roomById, serverAccess } = await loadLiveAvailability();
      document.querySelectorAll("[data-live-class]").forEach(row => {
        const item = cfg.LIVE_CLASSES.find(entry => entry.id === row.dataset.liveClass);
        const action = row.querySelector(".schedule-action");
        if (!item || !action) return;
        action.innerHTML = liveAction(item, serverAccess.has(item.id), roomById.get(item.id));
      });
      bindLiveRooms();

      const stage = document.querySelector("[data-live-stage]");
      const activeRoomId = stage?.dataset.liveRoomId;
      if (stage && activeRoomId && !roomById.has(activeRoomId)) {
        stopLiveActivity();
        restoreLivePage(stage);
        stage.replaceChildren();
        const ended = document.createElement("div");
        ended.className = "live-placeholder live-room-ended";
        ended.innerHTML = "<strong>A aula terminou.</strong><p>A sala foi fechada pela instrutora. O acesso voltará a ficar disponível na próxima aula.</p>";
        stage.append(ended);
        delete stage.dataset.liveRoomId;
        stage.hidden = false;
      } else if (activeRoomId) {
        const activeButton = document.querySelector(`[data-live-room="${activeRoomId}"]`);
        activeButton?.classList.add("active");
        activeButton?.setAttribute("aria-current", "true");
      }
    } catch (error) {
      console.error("Não foi possível atualizar as salas em direto.", error);
    } finally {
      liveRefreshInFlight = false;
    }
  }

  function bindLiveRefresh() {
    if (pageName !== "live" || cfg.MODE !== "MEMBERSTACK") return;
    if (liveRefreshTimer) window.clearInterval(liveRefreshTimer);
    liveRefreshTimer = window.setInterval(() => void refreshLiveAvailability(), 10000);
    if (liveRefreshEventsBound) return;
    liveRefreshEventsBound = true;
    window.addEventListener("focus", () => void refreshLiveAvailability());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") void refreshLiveAvailability();
    });
    window.addEventListener("pagehide", () => {
      if (liveRefreshTimer) window.clearInterval(liveRefreshTimer);
      liveRefreshTimer = 0;
    });
  }

  function bindAccountMenu() {
    const account = document.querySelector("[data-account]");
    const toggle = account?.querySelector("[data-account-toggle]");
    const menu = account?.querySelector("[data-account-menu]");
    if (!account || !toggle || !menu) return;

    const setOpen = open => {
      menu.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
      account.classList.toggle("open", open);
    };

    toggle.addEventListener("click", event => {
      event.stopPropagation();
      setOpen(menu.hidden);
    });
    document.addEventListener("click", event => {
      if (!account.contains(event.target)) setOpen(false);
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        setOpen(false);
        toggle.focus();
      }
    });
  }

  function bindDemoLiveRoom() {
    const room = document.querySelector("[data-demo-room]");
    const join = room?.querySelector("[data-demo-room-join]");
    const leave = room?.querySelector("[data-demo-room-leave]");
    const stage = room?.querySelector("[data-demo-room-stage]");
    const copy = room?.querySelector(".demo-live-copy");
    const camera = room?.querySelector("[data-demo-camera]");
    const cameraFallback = room?.querySelector("[data-demo-camera-fallback]");
    const instructor = room?.querySelector("[data-demo-instructor]");
    const micButton = room?.querySelector("[data-demo-mic]");
    const cameraButton = room?.querySelector("[data-demo-camera-toggle]");
    const deviceStatus = room?.querySelector("[data-demo-device-status]");
    let stream = null;

    if (!room || !join || !leave || !stage || !copy || !camera) return;

    const updateDeviceControls = () => {
      const audioTrack = stream?.getAudioTracks()[0];
      const videoTrack = stream?.getVideoTracks()[0];
      const micOn = Boolean(audioTrack?.enabled);
      const cameraOn = Boolean(videoTrack?.enabled);
      if (micButton) {
        micButton.textContent = audioTrack ? (micOn ? "Microfone ligado" : "Microfone desligado") : "Sem microfone";
        micButton.setAttribute("aria-pressed", String(micOn));
        micButton.disabled = !audioTrack;
      }
      if (cameraButton) {
        cameraButton.textContent = videoTrack ? (cameraOn ? "Câmara ligada" : "Câmara desligada") : "Sem câmara";
        cameraButton.setAttribute("aria-pressed", String(cameraOn));
        cameraButton.disabled = !videoTrack;
      }
      camera.hidden = !cameraOn;
      cameraFallback?.toggleAttribute("hidden", cameraOn);
    };

    const stopPreview = () => {
      stream?.getTracks().forEach(track => track.stop());
      stream = null;
      camera.srcObject = null;
      instructor?.pause();
      stage.hidden = true;
      copy.hidden = false;
      updateDeviceControls();
    };

    join.addEventListener("click", async () => {
      join.disabled = true;
      join.textContent = "A preparar a sala…";
      if (deviceStatus) deviceStatus.textContent = "A pedir autorização para usar a câmara e o microfone…";
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("media-unavailable");
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        camera.srcObject = stream;
        if (deviceStatus) deviceStatus.textContent = "Câmara e microfone ativos apenas nesta pré-visualização local.";
      } catch {
        stream = null;
        if (deviceStatus) deviceStatus.textContent = "Entraste sem câmara nem microfone. Numa aula real podes voltar a autorizá-los no navegador.";
      }
      copy.hidden = true;
      stage.hidden = false;
      updateDeviceControls();
      instructor?.play().catch(() => {});
      join.disabled = false;
      join.textContent = "Entrar na demonstração";
    });

    micButton?.addEventListener("click", () => {
      const track = stream?.getAudioTracks()[0];
      if (!track) return;
      track.enabled = !track.enabled;
      updateDeviceControls();
    });

    cameraButton?.addEventListener("click", () => {
      const track = stream?.getVideoTracks()[0];
      if (!track) return;
      track.enabled = !track.enabled;
      updateDeviceControls();
    });

    leave.addEventListener("click", stopPreview);
    window.addEventListener("pagehide", stopPreview, { once: true });
  }

  function bindVideoButtons(member) {
    let videoSession = 0;
    let stopWakeLock = () => {};
    const stopPlaybackHelpers = () => {
      videoSession++;
      stopWakeLock(); stopWakeLock = () => {};
      stopVideoActivity(); stopVideoActivity = () => {};
    };
    const startWakeLock = (element, localFile, session) => {
      void import('./video-wake-lock.mjs?v=20260929-1')
        .then(module => session === videoSession ? module.keepVideoScreenAwake(element, localFile) : () => {})
        .then(stop => { if (session === videoSession) stopWakeLock = stop; else stop(); })
        .catch(() => { /* Screen protection must not block the video. */ });
    };
    const dialog = document.querySelector("[data-video-dialog]");
    let frame = dialog?.querySelector("[data-video-frame]");
    const fileVideo = dialog?.querySelector("[data-video-file]");
    const title = dialog?.querySelector("[data-video-title]");
    const status = dialog?.querySelector("[data-video-status]");
    const videoContainer = dialog?.querySelector(".video-frame");
    const fullscreenButton = dialog?.querySelector("[data-video-fullscreen]");
    const fullscreenLabel = fullscreenButton?.querySelector(".video-fullscreen-label");
    const fullscreenElement = () => document.fullscreenElement || document.webkitFullscreenElement;
    const updateFullscreenButton = () => {
      const active = Boolean(fullscreenElement());
      if (fullscreenLabel) fullscreenLabel.textContent = active ? "Sair do ecrã inteiro" : "Ecrã inteiro";
      if (fullscreenButton) fullscreenButton.setAttribute("aria-label", active ? "Sair do ecrã inteiro" : "Ver vídeo em ecrã inteiro");
    };
    const requestFullscreen = async () => {
      if (fullscreenElement()) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        return;
      }
      if (!videoContainer) return;
      try {
        if (!fileVideo?.hidden && typeof fileVideo.webkitEnterFullscreen === "function") {
          fileVideo.webkitEnterFullscreen();
          return;
        }
        if (videoContainer.requestFullscreen) await videoContainer.requestFullscreen();
        else if (videoContainer.webkitRequestFullscreen) videoContainer.webkitRequestFullscreen();
        else if (frame?.requestFullscreen) await frame.requestFullscreen();
        else if (frame?.webkitRequestFullscreen) frame.webkitRequestFullscreen();
      } catch (error) {
        console.error("Não foi possível ativar o ecrã inteiro.", error);
      }
    };
    const close = () => {
      stopPlaybackHelpers();
      if (frame) frame.src = "about:blank";
      if (fileVideo) {
        fileVideo.pause();
        fileVideo.removeAttribute("src");
        fileVideo.load();
      }
      if (status) {
        status.hidden = true;
        status.textContent = "";
      }
      if (dialog?.open) dialog.close();
    };
    const closeButton = dialog?.querySelector("[data-video-close]");
    dialog?.addEventListener('close', () => { stopPlaybackHelpers(); if (frame) frame.src = 'about:blank'; fileVideo?.pause(); });
    if (closeButton) closeButton.onclick = close;
    if (fullscreenButton) fullscreenButton.onclick = requestFullscreen;
    document.addEventListener("fullscreenchange", updateFullscreenButton);
    document.addEventListener("webkitfullscreenchange", updateFullscreenButton);
    if (dialog) dialog.onclick = event => { if (event.target === dialog) close(); };
    document.querySelectorAll("[data-video]").forEach(button => button.addEventListener("click", () => requireSafety(async () => {
      const item = cfg.LIBRARY.find(entry => entry.id === button.dataset.video);
      if (!item || !canMember(member, item.entitlement) || !videoReady(item) || !dialog || !frame || !fileVideo || !status) return;
      title.textContent = item.title;
      stopPlaybackHelpers();
      const session = videoSession;
      const confirmButton = dialog.querySelector('[data-confirm-workout]');
      const activityFeedback = dialog.querySelector('[data-activity-feedback]');
      confirmButton.disabled = true;
      confirmButton.textContent = 'Fiz este treino';
      activityFeedback.textContent = 'Vídeo de exemplo. Não guardamos a atividade. Confirmar o treino é uma indicação tua.';
      const localFile = item.secureVideo?.provider === "file";
      status.hidden = false;
      status.textContent = "A validar o teu acesso…";
      frame.hidden = true;
      fileVideo.hidden = true;
      dialog.showModal();
      button.disabled = true;
      try {
        const src = localFile ? secureVideoUrl(item.secureVideo) : await protectedVideoUrl(item);
        if (session !== videoSession || !dialog.open) return;
        if (!src) throw new Error("Este vídeo ainda não está disponível.");
        status.hidden = true;
        if (localFile) {
          frame.src = "about:blank";
          fileVideo.poster = item.poster || "";
          fileVideo.src = src;
          fileVideo.hidden = false;
          startWakeLock(fileVideo, true, session);
        } else {
          fileVideo.removeAttribute("src");
          const freshFrame = frame.cloneNode(false);
          frame.replaceWith(freshFrame);
          frame = freshFrame;
          frame.src = src;
          frame.hidden = false;
          startWakeLock(frame, false, session);
          if (cfg.MODE === 'MEMBERSTACK') {
            const trackedFrame = frame;
            void activityModule().then(module => session === videoSession ? module.trackVideo(trackedFrame, item.id, activityFeedback, confirmButton) : () => {}).then(stop => { if (session === videoSession) stopVideoActivity = stop; else stop(); }).catch(() => { if (session === videoSession) activityFeedback.textContent = 'O vídeo está disponível, mas o registo de atividade não pôde iniciar.'; });
          }
        }
      } catch (error) {
        status.hidden = false;
        status.textContent = error.message || "Não foi possível abrir este vídeo.";
      } finally {
        button.disabled = false;
      }
    })));
  }

  async function render() {
    if (!root) return;
    try {
      if (pageName === "admin") {
        root.innerHTML = `<main class="area-main"><div class="area-container">${adminPanel()}</div></main>`;
        return;
      }
      const member = await auth.currentMember();
      if (pageName === "access") {
        root.innerHTML = accessPage(member);
        bind(member);
        return;
      }
      if (!member) {
        const returnTo = encodeURIComponent(location.pathname.split("/").pop() || "index.html");
        location.replace(`acesso.html?return=${returnTo}`);
        return;
      }
      await loadAccessStatus();
      applyAccessStatus(member);
      await loadLegalAcceptances();
      if (pageName === "library" || pageName === "dashboard") await loadProtectedVideoIds();
      const content = pageName === "library" ? library(member) : pageName === "live" ? await live(member) : pageName === "account" ? account(member) : dashboard(member);
      root.innerHTML = chrome(member, content) + demoBar(member);
      bind(member);
    } catch (error) {
      console.error(error);
      root.innerHTML = `<div class="area-loading"><div><strong>Não foi possível abrir a área.</strong><p>${escapeHtml(error.message)}</p><a href="acesso.html">Voltar a tentar</a></div></div>`;
    }
  }

  document.addEventListener("sonigym:member-change", render);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", render);
  else render();
})();
