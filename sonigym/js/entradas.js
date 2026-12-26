(() => {
  const menu = document.getElementById('entry-menu');
  const more = document.querySelector('.more');
  function toggle(open) {
    more.setAttribute('aria-expanded', String(open));
    menu.classList.toggle('open', open);
  }
  more.addEventListener('click', () => toggle(!menu.classList.contains('open')));
  document.addEventListener('click', event => {
    if (!more.contains(event.target)) toggle(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.classList.contains('open')) {
      toggle(false);
      more.focus();
    }
  });

  window.addEventListener('pageshow', () => toggle(false));
  if (document.body.classList.contains('inicio')) {
    // Mantém as ligações antigas para as secções presenciais.
    function forwardGymSection() {
      const hash = location.hash.toLowerCase();
      if (['#gin%c3%a1sio', '#ginasio', '#horarios', '#precos', '#modalidades', '#sonia', '#regulamento'].includes(hash)) {
        const target = ['#ginasio', '#gin%c3%a1sio'].includes(hash) ? '#ginásio' : hash;
        location.replace('ginasio.html' + location.search + target);
      }
    }
    window.addEventListener('hashchange', forwardGymSection);
    forwardGymSection();
    return;
  }
  const links = [...document.querySelectorAll('[data-show]')];
  const entries = [...document.querySelectorAll('[data-entry]')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const show = () => {
    const name = new URLSearchParams(location.search).get('entrada');
    const variant = name === 'revelar' || name === 'foco';
    const active = entries.find(entry => entry.dataset.entry === (variant ? 'energia' : name)) || entries[0];
    active.dataset.style = variant ? name : active.dataset.entry;
    for (const link of links) {
      if (link.dataset.show === active.dataset.style) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    for (const entry of entries) {
      entry.hidden = entry !== active;
      for (const clip of entry.querySelectorAll('[data-clip]')) {
        if (entry.hidden || reduced.matches || document.hidden) {
          clip.pause();
        } else {
          if (!clip.hasAttribute('src')) clip.src = clip.dataset.clip;
          clip.play().catch(() => {});
        }
      }
    }
    for (const img of active.querySelectorAll('[data-photo]')) {
      img.setAttribute(img.tagName === 'IMG' ? 'src' : 'href', img.dataset.photo);
      img.removeAttribute('data-photo');
    }
  };
  links.forEach(link => link.addEventListener('click', event => {
    if (event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    if (link.hasAttribute('aria-current')) return;
    history.pushState(null, '', link.href);
    show();
    window.scrollTo({top: 0, behavior:'instant'});
  }));
  window.addEventListener('popstate', show);
  window.addEventListener('pageshow', show);
  document.addEventListener('visibilitychange', show);
  reduced.addEventListener('change', show);
  show();
})();
