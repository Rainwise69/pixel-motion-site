let pending;
export function vimeoSdk() {
  if (window.Vimeo?.Player) return Promise.resolve(window.Vimeo);
  if (!pending) pending = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://player.vimeo.com/api/player.js';
    script.onload = () => {
      if (window.Vimeo?.Player) resolve(window.Vimeo);
      else { script.remove(); pending = null; reject(new Error('Leitor indisponível')); }
    };
    script.onerror = () => { script.remove(); pending = null; reject(new Error('Sem ligação ao leitor')); };
    document.head.append(script);
  });
  return pending;
}
