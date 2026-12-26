(() => {
  const header = document.querySelector('[data-header]');
  const menuButton = document.querySelector('[data-menu-button]');
  const menu = document.querySelector('[data-menu]');

  const setHeader = () => {
    if (!header || header.classList.contains('site-header-solid')) return;
    header.classList.toggle('is-stuck', window.scrollY > 40);
  };
  setHeader();
  window.addEventListener('scroll', setHeader, { passive: true });

  if (menuButton && menu) {
    const menuLabel = menuButton.querySelector('.sr-only');
    const setMenuState = open => {
      menuButton.setAttribute('aria-expanded', String(open));
      menu.classList.toggle('open', open);
      header?.classList.toggle('menu-visible', open);
      document.documentElement.classList.toggle('menu-open', open);
      document.body.classList.toggle('menu-open', open);
      if (menuLabel) menuLabel.textContent = open ? 'Fechar menu' : 'Abrir menu';
    };
    const closeMenu = () => setMenuState(false);
    menuButton.addEventListener('click', () => {
      const willOpen = menuButton.getAttribute('aria-expanded') !== 'true';
      setMenuState(willOpen);
    });
    menu.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));
    document.addEventListener('click', event => {
      if (menuButton.getAttribute('aria-expanded') === 'true' && !header?.contains(event.target)) closeMenu();
    });
    document.addEventListener('keydown', event => { if (event.key === 'Escape') closeMenu(); });
    window.addEventListener('pageshow', closeMenu);
    const desktop = window.matchMedia('(min-width: 821px)');
    desktop.addEventListener?.('change', event => { if (event.matches) closeMenu(); });
  }

  const homePage = /(?:\/|\/index\.html)$/.test(window.location.pathname);
  const sectionNavLinks = [...document.querySelectorAll('.main-nav a:not(.nav-cta)')]
    .filter(link => link.getAttribute('href') === 'index.html' || link.getAttribute('href')?.startsWith('#'));

  if (homePage && sectionNavLinks.length) {
    const homeLink = sectionNavLinks.find(link => link.getAttribute('href') === 'index.html');
    const sectionLinks = sectionNavLinks.map(link => {
      const href = link.getAttribute('href') || '';
      return href.startsWith('#') ? { link, section: document.getElementById(decodeURIComponent(href.slice(1))) } : null;
    }).filter(item => item?.section)
      .sort((a, b) => a.section.offsetTop - b.section.offsetTop);

    const setActiveNavLink = activeLink => {
      sectionNavLinks.forEach(link => {
        const active = link === activeLink;
        link.classList.toggle('active', active);
        if (active) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    };

    const syncActiveNavLink = () => {
      const marker = window.scrollY + Math.min(window.innerHeight * .32, 220);
      let activeLink = homeLink;
      sectionLinks.forEach(({ link, section }) => {
        if (section.offsetTop <= marker) activeLink = link;
      });
      setActiveNavLink(activeLink);
    };

    sectionNavLinks.forEach(link => link.addEventListener('click', () => setActiveNavLink(link)));
    window.addEventListener('scroll', syncActiveNavLink, { passive: true });
    window.addEventListener('resize', syncActiveNavLink, { passive: true });
    window.addEventListener('hashchange', syncActiveNavLink);
    window.requestAnimationFrame(syncActiveNavLink);
  }

  document.querySelectorAll('[data-year]').forEach(node => { node.textContent = String(new Date().getFullYear()); });

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.querySelectorAll('video[autoplay]').forEach(video => {
      video.removeAttribute('autoplay');
      video.pause();
    });
  }

  const reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: .12 });
    reveals.forEach(node => observer.observe(node));
  } else {
    reveals.forEach(node => node.classList.add('is-visible'));
  }

  document.querySelectorAll('[data-accordion]').forEach(accordion => {
    accordion.querySelectorAll('button').forEach(button => {
      button.addEventListener('click', () => {
        const answer = button.nextElementSibling;
        const open = button.getAttribute('aria-expanded') === 'true';
        button.setAttribute('aria-expanded', String(!open));
        button.querySelector('span').textContent = open ? '+' : '−';
        answer.hidden = open;
      });
    });
  });

  const tabs = document.querySelector('[data-plan-tabs]');
  if (tabs) {
    const buttons = [...tabs.querySelectorAll('[data-plan-tab]')];
    const panels = [...document.querySelectorAll('[data-plan-panel]')];
    buttons.forEach(button => button.addEventListener('click', () => {
      buttons.forEach(item => {
        const active = item === button;
        item.classList.toggle('active', active);
        item.setAttribute('aria-selected', String(active));
      });
      panels.forEach(panel => {
        const active = panel.dataset.planPanel === button.dataset.planTab;
        panel.classList.toggle('active', active);
        panel.hidden = !active;
      });
    }));
  }

})();
