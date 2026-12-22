(() => {
  'use strict';
  const CUES = {
    wide: [
      [0, 'Fórum Romano · Ansião', 'projetos/forum-romano-ansiao.html'],
      [6.01, 'Prédio Icónico · Coimbra', 'projetos/predio-iconico.html'],
      [11.26, 'FICA · Alvaiázere', 'projetos/fica-alvaiazere.html'],
      [16.06, 'Bodo das Castanhas · Vermoil', 'projetos/bodo-castanhas-vermoil.html'],
      [19.02, 'Drone · Automóvel · Produto', '#trabalhos'],
    ],
    tall: [
      [0, 'Fórum Romano · Ansião', 'projetos/forum-romano-ansiao.html'],
      [3.04, 'Prédio Icónico · Coimbra', 'projetos/predio-iconico.html'],
      [8.3, 'FICA · Alvaiázere', 'projetos/fica-alvaiazere.html'],
      [11.43, 'Bodo das Castanhas · Vermoil', 'projetos/bodo-castanhas-vermoil.html'],
      [15.89, 'Drone · Automóvel · Produto', '#trabalhos'],
    ],
  };
  const $ = (q) => document.querySelector(q),
    $$ = (q) => Array.from(document.querySelectorAll(q));
  const root = document.documentElement;

  const observer = new ResizeObserver(() => requestAnimationFrame(size));
  let panel = null;
  function size() {
    const banner = $('.pm-consent');
    if (panel !== banner) {
      if (panel) observer.unobserve(panel);
      if (banner) observer.observe(banner);
      panel = banner;
    }
    const space = panel
      ? Math.ceil(panel.getBoundingClientRect().height + parseFloat(getComputedStyle(panel).bottom))
      : 0;
    root.style.setProperty('--cb', space + 'px');
    const copy = Math.ceil($('.hero-copy').getBoundingClientRect().height);
    root.style.setProperty(
      '--available',
      'max(164px, calc(100svh - ' + (copy + space + (space ? 39 : 28)) + 'px))',
    );
  }
  const frame = $('.frame');
  new ResizeObserver(() =>
    requestAnimationFrame(() =>
      frame.classList.toggle('compact', frame.clientHeight < frame.clientWidth * 1.1),
    ),
  ).observe(frame);
  observer.observe($('.hero-copy'));
  size();
  new MutationObserver(size).observe(document.body, { childList: true });
  window.addEventListener('resize', size);
  $('.toggle').hidden = false;
  $('#pp').hidden = false;
  const toggle = $('.toggle'),
    nav = $('#nav');
  function expand(on) {
    toggle.setAttribute('aria-expanded', on);
    nav.classList.toggle('open', on);
  }
  toggle.onclick = () => expand(!nav.classList.contains('open'));
  document.addEventListener('click', (e) => {
    if (!toggle.contains(e.target)) expand(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('open')) {
      expand(false);
      toggle.focus();
    }
  });
  document.addEventListener('focusin', (e) => {
    if (!e.target.closest('.top')) expand(false);
  });
  const reel = $('#reel'),
    pp = $('#pp'),
    now = $('#now'),
    mq = matchMedia('(max-width:759px),(max-aspect-ratio:4/5)');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let kind,
    seen = true,
    stopped = motion.matches || !!navigator.connection?.saveData;
  function showBadge() {
    pp.classList.toggle('off', reel.paused);
    pp.setAttribute('aria-label', reel.paused ? 'Reproduzir o vídeo' : 'Pausar o vídeo');
  }
  function sync() {
    if (stopped || !seen || document.hidden) {
      reel.pause();
      showBadge();
      return;
    }
    if (!reel.hasAttribute('src'))
      reel.src = 'assets/inicio/abertura' + (kind === 'tall' ? '-movel' : '') + '.mp4';
    reel.muted = true;
    reel.play().catch(showBadge);
  }
  function cue() {
    const scenes = CUES[kind];
    let n = 0;
    for (let i = 1; i < scenes.length; i++) if (reel.currentTime >= scenes[i][0]) n = i;
    $('#now-name').textContent = scenes[n][1];
    now.href = scenes[n][2];
    $$('.dots i').forEach((el, i) => el.classList.toggle('on', i === n || n > 3));
  }
  function pick() {
    kind = mq.matches ? 'tall' : 'wide';
    reel.removeAttribute('src');
    reel.poster = 'assets/inicio/reel-' + (mq.matches ? 'tall-v3' : 'wide-v2') + '.webp';
    reel.load();
    cue();
    sync();
  }
  pick();
  mq.addEventListener('change', pick);
  motion.addEventListener('change', () => {
    stopped = motion.matches;
    sync();
  });
  reel.onplay = reel.onpause = reel.onerror = showBadge;
  showBadge();
  reel.ontimeupdate = cue;
  pp.onclick = () => {
    stopped = !reel.paused;
    sync();
  };
  document.addEventListener('visibilitychange', sync);
  new IntersectionObserver(
    (es) => {
      seen = es[0].isIntersecting;
      sync();
    },
    { threshold: 0.1 },
  ).observe(reel);

  const buttons = $$('[data-id]'),
    cards = $$('[data-case]');
  function choose(id) {
    if (!buttons.some((b) => b.dataset.id === id)) return;
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
    cards.forEach((card) => {
      card.hidden = card.dataset.case !== id;
      if (card.hidden) card.querySelector('video')?.pause();
    });
  }
  function route() {
    const id = location.hash.slice(1);
    if (id === 'extra' || id === 'chat') {
      choose('ia');
      $('#servicos').scrollIntoView({ behavior: 'instant' });
      return;
    }
    if (buttons.some((b) => b.dataset.id === id)) {
      choose(id);
      $('#servicos').scrollIntoView({ behavior: 'instant' });
    }
  }
  buttons.forEach(
    (b) =>
      (b.onclick = () => {
        choose(b.dataset.id);
        history.replaceState(null, '', '#' + b.dataset.id);
      }),
  );
  $$('[data-scene]').forEach(
    (b) =>
      (b.onclick = () => {
        const id = b.dataset.scene;
        const img = $('#screen img');
        const real = id === 'sala-real';
        img.src = 'assets/works/predio-iconico/' + id + '.webp';
        img.alt = real
          ? 'Sala do Prédio Icónico com o consultor junto ao vitral'
          : 'A mesma sala como ' + b.innerText.toLowerCase() + ', visualização com IA';
        $('#screen .label').textContent = real ? 'Filmagem original' : 'Visualização com IA';
        $$('[data-scene]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      }),
  );
  choose('video');
  route();
  addEventListener('hashchange', route);
  $('.choices').hidden = false;
  $('.versions').hidden = false;
  root.classList.add('ready');
  function navTone() {
    $('.top').classList.toggle('scrolled', reel.getBoundingClientRect().bottom < 90);
  }
  addEventListener('scroll', navTone, { passive: true });
  navTone();
})();
