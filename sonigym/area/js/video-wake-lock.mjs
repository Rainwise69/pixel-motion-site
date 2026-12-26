import { vimeoSdk } from './vimeo-sdk.mjs';

// This runs in the top-level page, not in Vimeo's cross-origin iframe.
export function createScreenWakeLock({ doc = document, win = window, nav = navigator, active = () => true } = {}) {
  let playing = false, disposed = false, pending = false, pageHidden = false, lock = null;
  const eligible = () => !disposed && playing && !pageHidden && doc.visibilityState === 'visible' && active();
  const release = async sentinel => { try { await sentinel?.release(); } catch { /* Best effort on page exit. */ } };
  const unlock = () => { const old = lock; lock = null; void release(old); };
  async function request() {
    if (!eligible() || pending || lock || !nav?.wakeLock?.request) return;
    pending = true;
    try {
      const next = await nav.wakeLock.request('screen');
      // A request may finish after pause, close, navigation or a video switch.
      if (!eligible() || next.released) { await release(next); return; }
      lock = next;
      next.addEventListener('release', () => { if (lock === next) lock = null; }, { once: true });
    } catch { /* Unsupported, low battery or denied: never interrupt playback. */ }
    finally { pending = false; }
  }
  const sync = () => { if (eligible()) void request(); else unlock(); };
  const hide = () => { pageHidden = true; unlock(); };
  const show = () => { pageHidden = false; sync(); };
  doc.addEventListener('visibilitychange', sync);
  win.addEventListener('pagehide', hide);
  win.addEventListener('pageshow', show);
  return {
    setPlaying(value) { playing = Boolean(value); sync(); },
    dispose() {
      disposed = true; playing = false; unlock();
      doc.removeEventListener('visibilitychange', sync);
      win.removeEventListener('pagehide', hide);
      win.removeEventListener('pageshow', show);
    },
  };
}

export async function keepVideoScreenAwake(element, nativeVideo = false) {
  const active = () => element.isConnected && !element.hidden && Boolean(element.closest('dialog')?.open);
  if (!active()) return () => {};
  const player = nativeVideo ? element : new (await vimeoSdk()).Player(element);
  if (!active()) return () => {};
  const wake = createScreenWakeLock({ active });
  let disposed = false, revision = 0;
  const play = () => { revision++; wake.setPlaying(true); };
  const pause = () => { revision++; wake.setPlaying(false); };
  const events = [['play', play], ['playing', play], ['pause', pause], ['ended', pause], ['error', pause]];
  for (const [name, handler] of events) {
    if (nativeVideo) player.addEventListener(name, handler);
    else if (name !== 'playing') player.on(name, handler);
  }
  // Do not let a delayed SDK response overwrite a more recent pause/close.
  const initialRevision = revision;
  const paused = nativeVideo ? Promise.resolve(player.paused || player.ended) : player.getPaused();
  void paused.then(value => {
    if (!disposed && revision === initialRevision) wake.setPlaying(!value);
  }).catch(() => {});
  return () => {
    disposed = true; wake.dispose();
    for (const [name, handler] of events) {
      if (nativeVideo) player.removeEventListener(name, handler);
      else if (name !== 'playing') player.off(name, handler);
    }
  };
}
