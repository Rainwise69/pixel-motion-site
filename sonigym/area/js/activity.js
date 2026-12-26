// Only lesson activity is recorded. No page tracking, camera or microphone capture.
import { vimeoSdk } from './vimeo-sdk.mjs';

export function createActivity(kind, contentId, feedback) {
  const id = crypto.randomUUID();
  let sequence = 0, seconds = 0, duration = 0, ranges = [], lastSavedSeconds = -1;
  let stopped = false, ignored = false, started = false, token = '';
  let last = performance.now(), lastPosition = null;
  let queue = Promise.resolve();
  const say = message => { if (feedback) feedback.textContent = message; };
  async function send(body, keepalive = false) {
    token ||= await window.SoniAuth.memberToken();
    if (!token) throw new Error('Inicia sessão para guardar a atividade.');
    const response = await fetch('/sonigym/api/area/atividade', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ id, ...body }), keepalive });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'Não foi possível guardar a atividade.');
    ignored ||= Boolean(payload.ignored);
    if (ignored) say('Conta de gestão: esta visita não entra nas estatísticas dos alunos.');
    return payload;
  }
  function enqueue(action, keepalive = false) {
    const snapshot = { action, sequence: ++sequence, seconds: Math.floor(seconds), duration, ranges: ranges.map(r => [...r]) };
    const work = queue.catch(() => {}).then(async () => {
      if (ignored) return { ignored: true };
      if (!started) { await send({ action: 'start', kind, contentId }, keepalive); started = true; }
      if (ignored) return { ignored: true };
      const result = await send(snapshot, keepalive);
      lastSavedSeconds = snapshot.seconds;
      if (result.ended) stop();
      say(action === 'confirm' ? 'Treino confirmado por ti. Obrigado!' : 'Atividade guardada para o acompanhamento da Sónia.');
      return result;
    });
    queue = work;
    // Playback must continue even when telemetry fails.
    work.catch(() => say('A aula continua, mas não foi possível guardar a atividade. Tentaremos novamente.'));
    return work;
  }
  function tickLive() {
    const now = performance.now();
    seconds += Math.max(0, Math.min(35, (now - last) / 1000));
    last = now;
  }
  void enqueue('progress');
  const timer = setInterval(() => {
    if (stopped) return;
    if (kind === 'live') tickLive();
    if (kind === 'video' && Math.floor(seconds) === lastSavedSeconds) return;
    void enqueue('progress');
  }, 30000);
  function stop() {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    window.removeEventListener('pagehide', stop);
    if (kind === 'live') tickLive();
    void enqueue('end', true);
  }
  window.addEventListener('pagehide', stop);
  return {
    stop,
    confirm: () => enqueue('confirm'),
    resetPosition() { lastPosition = null; last = performance.now(); },
    sample(position, length) {
      if (stopped || kind !== 'video') return;
      const now = performance.now();
      const elapsed = (now - last) / 1000;
      if (Number.isFinite(length)) duration = Math.min(14400, length);
      const delta = lastPosition === null ? 0 : position - lastPosition;
      if (delta > 0 && delta <= elapsed * 2.5 + 0.5 && elapsed < 5) {
        seconds += Math.min(elapsed, delta);
        const tail = ranges.at(-1);
        if (tail && Math.abs(tail[1] - lastPosition) < 0.05) tail[1] = position;
        else if (ranges.length < 200) ranges.push([lastPosition, position]);
      }
      lastPosition = position;
      last = now;
    },
    flush: () => enqueue('progress'),
  };
}

export async function trackVideo(frame, contentId, feedback, confirmButton) {
  const Vimeo = await vimeoSdk();
  if (!frame.isConnected || frame.hidden || !frame.closest('dialog')?.open) return () => {};
  const player = new Vimeo.Player(frame);
  let activity, playing = false;
  const ensure = () => (activity ||= createActivity('video', contentId, feedback));
  const play = () => { playing = true; ensure().resetPosition(); };
  const time = event => { if (playing) ensure().sample(event.seconds, event.duration); };
  const pause = () => { playing = false; activity?.resetPosition(); if (activity) void activity.flush(); };
  const seek = () => activity?.resetPosition();
  player.on('play', play);
  player.on('timeupdate', time);
  player.on('pause', pause);
  player.on('ended', pause);
  player.on('seeking', seek);
  player.on('seeked', seek);
  void player.getPaused().then(paused => { if (!paused && frame.isConnected) play(); }).catch(() => {});
  confirmButton.disabled = false;
  confirmButton.onclick = async () => {
    confirmButton.disabled = true;
    try {
      const result = await ensure().confirm();
      confirmButton.textContent = result.ignored ? 'Visita de gestão — não contabilizada' : '✓ Treino confirmado por mim';
    } catch { confirmButton.disabled = false; }
  };
  return () => {
    activity?.stop();
    player.off('play', play); player.off('timeupdate', time); player.off('pause', pause);
    player.off('ended', pause); player.off('seeking', seek); player.off('seeked', seek);
    confirmButton.onclick = null;
  };
}
