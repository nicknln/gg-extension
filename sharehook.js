// Share notice, page side. Runs in the page's own world on the call sites listed in Settings, so it can
// see when the page starts a screen share. It only reads which kind of surface was picked (screen,
// window or tab) and when the share ends, and tells the notice script. It never changes, records or copies the stream.
(() => {
  const GUARD = Symbol.for('gg.h2');
  if (window[GUARD]) return;
  Object.defineProperty(window, GUARD, { value: true });
  const proto = window.MediaDevices && window.MediaDevices.prototype;
  if (!proto || typeof proto.getDisplayMedia !== 'function') return;
  const orig = proto.getDisplayMedia;
  proto.getDisplayMedia = function () {
    const result = orig.apply(this, arguments);
    try {
      Promise.resolve(result).then((stream) => {
        try {
          const track = stream && stream.getVideoTracks && stream.getVideoTracks()[0];
          const surface = track && track.getSettings ? track.getSettings().displaySurface : '';
          window.postMessage({ source: 'giffgaff-share', surface: String(surface || 'unknown') }, window.location.origin);
          if (track && track.addEventListener) track.addEventListener('ended', () => window.postMessage({ source: 'giffgaff-share', ended: true }, window.location.origin));
        } catch (e) { /* ignore */ }
      }, () => { /* the user cancelled: nothing to say */ });
    } catch (e) { /* ignore */ }
    return result;
  };
})();
