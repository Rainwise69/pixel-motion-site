(() => {
  const film = document.querySelector('.club-film video');
  const button = document.querySelector('.club-film button');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function sync() {
    button.textContent = film.paused ? 'Reproduzir vídeo' : 'Pausar vídeo';
  }
  film.addEventListener('play', sync);
  film.addEventListener('pause', sync);
  button.addEventListener('click', () => film.paused ? film.play().catch(sync) : film.pause());
  button.hidden = false;
  if (reduced.matches) {
    film.autoplay = false;
    film.pause();
  }
  sync();

  const weekday = new Intl.DateTimeFormat('en-US', {weekday:'short', timeZone:'Europe/Lisbon'});
  function highlight() {
    const day = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(weekday.format(new Date()));
    document.querySelectorAll('.timetable dl').forEach(list => {
      [...list.children].forEach((row, i) => row.classList.toggle('today', day === i));
    });
  }
  highlight();
  window.addEventListener('pageshow', highlight);
  document.addEventListener('visibilitychange', highlight);
})();
