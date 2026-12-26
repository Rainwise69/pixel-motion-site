(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  for (const video of document.querySelectorAll('main video')) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'film-toggle';
    const sync = () => {
      button.textContent = video.paused ? 'Reproduzir vídeo' : 'Pausar vídeo';
    };
    if (reduced.matches) {
      video.autoplay = false;
      video.pause();
    }
    button.addEventListener('click', () => video.paused ? video.play().catch(sync) : video.pause());
    video.addEventListener('play', sync);
    video.addEventListener('pause', sync);
    video.after(button);
    sync();
  }
})();
