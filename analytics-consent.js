(() => {
  'use strict';

  const MEASUREMENT_ID = 'G-4Z5W00MF5G';
  // Medição da Meta (Facebook e Instagram). Vazio = desligada.
  const META_PIXEL_ID = '1860911471757287';
  // A autorização antiga só falava do Google Analytics. Quem a tinha aceitado
  // volta a ser perguntado; quem tinha recusado continua recusado.
  const CONSENT_KEY = 'pm_medicao_consent_2';
  const OLD_CONSENT_KEY = 'pm_analytics_consent';
  const isProjectPage = location.pathname.includes('/projetos/');
  const privacyUrl = `${isProjectPage ? '../' : ''}privacidade.html`;
  let analyticsLoaded = false;
  let metaLoaded = false;
  let currentConsent = getConsent();
  let restoreFocus = null;

  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function gtag() {
    window.dataLayer.push(arguments);
  };

  window.gtag('consent', 'default', {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    wait_for_update: 500,
  });

  function getConsent() {
    try {
      const saved = localStorage.getItem(CONSENT_KEY);
      if (saved) return saved;
      return localStorage.getItem(OLD_CONSENT_KEY) === 'denied' ? 'denied' : null;
    } catch {
      return null;
    }
  }

  function saveConsent(value) {
    try {
      localStorage.setItem(CONSENT_KEY, value);
    } catch {
      // O site continua funcional quando o armazenamento local está bloqueado.
    }
  }

  function loadAnalytics() {
    window[`ga-disable-${MEASUREMENT_ID}`] = false;
    window.gtag('consent', 'update', { analytics_storage: 'granted' });
    if (analyticsLoaded) return;
    analyticsLoaded = true;
    window.gtag('js', new Date());
    window.gtag('config', MEASUREMENT_ID, {
      anonymize_ip: true,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
    document.head.appendChild(script);
  }

  function loadMeta() {
    if (!META_PIXEL_ID) return;
    if (!window.fbq) {
      const fbq = function fbq() {
        if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments);
        else fbq.queue.push(arguments);
      };
      fbq.push = fbq;
      fbq.loaded = true;
      fbq.version = '2.0';
      fbq.queue = [];
      window.fbq = fbq;
      window._fbq = fbq;
    }
    window.fbq('consent', 'grant');
    if (metaLoaded) return;
    metaLoaded = true;
    // Eventos definidos pelo site, sem recolha automática dos dados dos formulários.
    window.fbq('set', 'autoConfig', false, META_PIXEL_ID);
    window.fbq('init', META_PIXEL_ID);
    window.fbq('track', 'PageView');

    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(script);
  }

  function loadMeasurement() {
    loadAnalytics();
    loadMeta();
  }

  window.pmTrackEvent = (name, parameters = {}) => {
    if (currentConsent !== 'granted') return;
    loadAnalytics();
    window.gtag('event', name, {
      page_path: location.pathname,
      ...parameters,
    });
    if (!META_PIXEL_ID) return;
    if (name === 'demo_click') window.fbq('trackCustom', 'DemoClick', parameters);
    if (name === 'contact_click') window.fbq('track', 'Contact', parameters);
    if (name === 'generate_lead') window.fbq('track', 'Lead', parameters);
  };

  function setConsent(value) {
    currentConsent = value;
    saveConsent(value);
    if (value === 'granted') loadMeasurement();
    else {
      window[`ga-disable-${MEASUREMENT_ID}`] = true;
      window.gtag('consent', 'update', { analytics_storage: 'denied' });
      if (window.fbq) window.fbq('consent', 'revoke');
    }
    document.querySelector('.pm-consent')?.remove();
    restoreFocus?.focus({ preventScroll: true });
    restoreFocus = null;
  }

  function showConsent(event) {
    restoreFocus = event?.currentTarget || null;
    document.querySelector('.pm-consent')?.remove();
    const banner = document.createElement('section');
    banner.className = 'pm-consent';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', 'Preferências de privacidade');
    banner.innerHTML = `
      <div class="pm-consent-copy">
        <p>Podemos usar o Google Analytics e a Meta para medir visitas, contactos e resultados dos anúncios? <a href="${privacyUrl}">Privacidade</a></p>
      </div>
      <div class="pm-consent-actions">
        <button type="button" class="pm-consent-reject">Recusar</button>
        <button type="button" class="btn btn-primary pm-consent-accept">Aceitar medição</button>
      </div>`;
    document.body.appendChild(banner);
    if (restoreFocus) banner.querySelector('.pm-consent-reject').focus({ preventScroll: true });
    banner.querySelector('.pm-consent-reject').addEventListener('click', () => setConsent('denied'));
    banner.querySelector('.pm-consent-accept').addEventListener('click', () => setConsent('granted'));
  }

  function addPrivacyControl() {
    const footerTarget = document.querySelector('.site-footer .copyright') || document.querySelector('.site-footer');
    if (!footerTarget || footerTarget.querySelector('.pm-privacy-settings')) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pm-privacy-settings';
    button.textContent = 'Preferências de privacidade';
    button.addEventListener('click', showConsent);
    footerTarget.appendChild(button);
  }

  function trackContactClicks(event) {
    if (currentConsent !== 'granted' || /\/(?:privacidade|eliminar-dados)\.html$/.test(location.pathname)) return;
    const link = event.target.closest('a[href]');
    if (!link) return;
    const href = link.getAttribute('href') || '';
    let contactMethod = '';
    if (href.includes('wa.me/')) contactMethod = 'whatsapp';
    else if (href.startsWith('mailto:')) contactMethod = 'email';
    else if (href.startsWith('tel:')) contactMethod = 'telefone';
    if (!contactMethod) return;

    // Só identificadores editoriais. Não enviar o texto, o endereço do botão ou a mensagem.
    const { intent, service, position, project } = link.dataset || {};
    const details = { contact_method: contactMethod };
    if (service) details.service = service;
    if (project) details.project = project;
    if (position) details.position = position;
    if (intent) details.intent = intent;
    window.pmTrackEvent(intent === 'demo' ? 'demo_click' : 'contact_click', details);
  }

  if (currentConsent === 'granted') loadMeasurement();

  document.addEventListener('DOMContentLoaded', () => {
    addPrivacyControl();
    document.addEventListener('click', trackContactClicks, { capture: true });
    if (!currentConsent) showConsent();
  });
})();
