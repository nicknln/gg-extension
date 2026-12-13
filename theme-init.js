// Runs before the popup paints so a light-theme user doesn't see a dark flash.
(function () {
  try {
    var mode = localStorage.getItem('giffgaffTheme') || 'system';
    var light = mode === 'light' || (mode === 'system' && matchMedia('(prefers-color-scheme: light)').matches);
    document.documentElement.dataset.theme = light ? 'light' : 'dark';
  } catch (e) {}
})();
