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
    // Sem recolha automática: só enviamos a visita e os cliques de contacto.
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
      page_path: `${location.pathname}${location.search}`,
      ...parameters,
    });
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
  }

  function showConsent() {
    document.querySelector('.pm-consent')?.remove();
    const banner = document.createElement('section');
    banner.className = 'pm-consent';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', 'Preferências de privacidade');
    banner.innerHTML = `
      <div class="pm-consent-copy">
        <strong>Podemos medir o que funciona?</strong>
        <p>Com a sua autorização, usamos o Google Analytics e a medição da Meta (Facebook e Instagram) para perceber visitas, pedidos de contacto e quais dos nossos anúncios resultam. <a href="${privacyUrl}">Política de privacidade</a></p>
      </div>
      <div class="pm-consent-actions">
        <button type="button" class="pm-consent-reject">Recusar</button>
        <button type="button" class="btn btn-primary pm-consent-accept">Aceitar medição</button>
      </div>`;
    document.body.appendChild(banner);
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
    const link = event.target.closest('a[href]');
    if (!link) return;
    const href = link.getAttribute('href') || '';
    let contactMethod = '';
    if (href.includes('wa.me/')) contactMethod = 'whatsapp';
    else if (href.startsWith('mailto:')) contactMethod = 'email';
    else if (href.startsWith('tel:')) contactMethod = 'telefone';
    if (!contactMethod) return;

    window.pmTrackEvent('contact_click', {
      contact_method: contactMethod,
      link_text: (link.textContent || '').trim().slice(0, 100),
    });
    if (META_PIXEL_ID && currentConsent === 'granted') {
      loadMeta();
      window.fbq('track', 'Contact', { contact_method: contactMethod });
    }
  }

  if (currentConsent === 'granted') loadMeasurement();

  document.addEventListener('DOMContentLoaded', () => {
    addPrivacyControl();
    document.addEventListener('click', trackContactClicks, { capture: true });
    if (!currentConsent) showConsent();
  });
})();
