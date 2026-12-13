// Applies the chosen look to an extension page and keeps "system" in step with the OS.
let themeListener = null;

function applyTheme(mode) {
  const mq = matchMedia('(prefers-color-scheme: light)');
  const apply = () => {
    const light = mode === 'light' || (mode === 'system' && mq.matches);
    document.documentElement.dataset.theme = light ? 'light' : 'dark';
  };
  if (themeListener) mq.removeEventListener('change', themeListener);
  themeListener = mode === 'system' ? apply : null;
  if (themeListener) mq.addEventListener('change', themeListener);
  apply();
  try { localStorage.setItem('giffgaffTheme', mode); } catch (e) { /* ignore */ }
}
