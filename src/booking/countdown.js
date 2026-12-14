const activeCountdowns = new WeakMap();

function renderTime(element, expiresAt) {
  const remaining = Math.max(0, Date.parse(expiresAt) - Date.now());
  const totalSeconds = Math.ceil(remaining / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  element.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  element.dataset.warning = String(totalSeconds > 0 && totalSeconds < 60);
  return { expired: totalSeconds === 0, totalSeconds };
}

export function startCountdown(element, expiresAt, onExpire, onTick = () => {}) {
  if (!element || !Number.isFinite(Date.parse(expiresAt))) {
    throw new TypeError('A valid expiry timestamp and countdown element are required.');
  }

  let interval = 0;
  let expired = false;
  const stop = () => {
    if (interval) window.clearInterval(interval);
    interval = 0;
    document.removeEventListener('visibilitychange', update);
    if (activeCountdowns.get(element) === stop) activeCountdowns.delete(element);
  };
  const update = () => {
    const time = renderTime(element, expiresAt);
    onTick(time.totalSeconds);
    if (time.expired && !expired) {
      expired = true;
      stop();
      onExpire();
    }
  };

  activeCountdowns.get(element)?.();
  update();
  if (!expired) {
    interval = window.setInterval(update, 1000);
    document.addEventListener('visibilitychange', update);
    activeCountdowns.set(element, stop);
  }
  return stop;
}
