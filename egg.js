// Easter egg: press the giffgaff Assistant flag at the top of the popup. It runs the speed test while stars rush
// past, as fast as the download is going, then says Congratulations with the results. The results are the same
// as the popup's Speed row, so the test isn't wasted.
(() => {
  const flag = document.getElementById('brand-flag');
  if (!flag) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const PHASES = { ping: 'Checking ping…', down: 'Download', up: 'Upload' };

  function open() {
    if (typeof testsRunning !== 'undefined' && testsRunning) return; // a test is already running
    const box = el('div', 'egg');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', 'Secret speed test');
    const cv = el('canvas');
    cv.setAttribute('aria-hidden', 'true');
    const step = el('div', 'egg-step');
    const live = el('div', 'egg-live');
    step.setAttribute('aria-live', 'polite');
    const msg = el('div', 'egg-msg');
    box.append(cv, step, live, msg);
    document.getElementById('popup').append(box);
    const back = el('button', 'egg-back', 'Back to work');
    back.type = 'button';

    // Stars
    const ctx = cv.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const W = box.clientWidth;
    const H = box.clientHeight;
    cv.width = W * dpr;
    cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const stars = Array.from({ length: 360 }, () => ({ x: (Math.random() - 0.5) * W * 2, y: (Math.random() - 0.5) * H * 2, z: Math.random() * W, c: Math.random() < 0.18 }));
    let speed = 2; // how fast the stars move now
    let target = 2; // how fast they should move
    let running = true;
    let raf = 0;
    const draw = () => {
      speed += (target - speed) * 0.08;
      const v = reduce ? 0 : speed;
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(0, 0, W, H);
      const cx = W / 2;
      const cy = H / 2;
      for (const s of stars) {
        const pz = s.z;
        s.z -= v;
        if (s.z < 1) { s.z = W; s.x = (Math.random() - 0.5) * W * 2; s.y = (Math.random() - 0.5) * H * 2; continue; }
        const k = 0.6;
        const sx = cx + (s.x / s.z) * cx * k;
        const sy = cy + (s.y / s.z) * cy * k;
        const px = cx + (s.x / pz) * cx * k;
        const py = cy + (s.y / pz) * cy * k;
        const a = Math.min(1, (1 - s.z / W) * 1.4);
        ctx.strokeStyle = s.c ? `rgba(152,231,116,${a})` : `rgba(255,255,255,${a})`;
        ctx.lineWidth = Math.max(0.6, (1 - s.z / W) * 2.4);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(sx + (v < 1 ? 0.6 : 0), sy);
        ctx.stroke();
      }
      if (v > 40) {
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, W * 0.45);
        g.addColorStop(0, `rgba(152,231,116,${(v - 40) / 400})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }
      if (running) raf = requestAnimationFrame(draw);
    };
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    raf = requestAnimationFrame(draw);

    const close = () => {
      running = false;
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey, true);
      box.remove();
      flag.focus();
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'Tab' && msg.contains(back)) { e.preventDefault(); back.focus(); } // one button: keep focus on it
    };
    document.addEventListener('keydown', onKey, true);
    back.addEventListener('click', close);
    cv.addEventListener('click', () => { if (msg.classList.contains('on')) close(); });

    // Count a number up over about a second
    const countUp = (node, to, decimals) => {
      const start = Date.now();
      const tick = () => {
        const k = Math.min(1, (Date.now() - start) / 900);
        node.textContent = (to * (1 - Math.pow(1 - k, 3))).toFixed(decimals);
        if (k < 1 && running) setTimeout(tick, 16);
      };
      tick();
    };
    const result = (value, unit) => {
      const d = el('div', 'egg-r');
      const b = el('b', '', value == null ? '–' : '0');
      d.append(b, el('span', '', unit));
      if (value != null) countUp(b, Number(value), 0);
      return d;
    };
    const finish = (got, failed) => {
      target = 4;
      step.textContent = '';
      live.textContent = '';
      msg.append(el('span', 'egg-flag', 'giffgaff Assistant'), el('h2', '', 'Congratulations!'));
      if (failed) msg.append(el('p', '', failed));
      else {
        msg.append(el('p', '', 'You found the secret speed test.'));
        const row = el('div', 'egg-res');
        row.append(result(got.down, 'Mbps down'), result(got.up, 'Mbps up'), result(got.latency, 'ms ping'));
        msg.append(row);
        const d = Number(got.down);
        msg.append(el('p', 'egg-verdict', got.down == null ? 'The download test didn’t finish. Try again later.' : d >= 100 ? 'Fast enough for HD video calls and big downloads.' : d >= 25 ? 'Fine for video calls.' : 'Slow: video calls may struggle.'));
      }
      msg.append(back);
      msg.classList.add('on');
      back.focus();
    };

    if (!navigator.onLine) { finish(null, 'You’re offline, so there’s no speed to test. Reconnect and try again.'); return; }
    const top = Math.log10(1001); // 1,000 Mbps is top speed for the stars
    runTests({
      phase: (p) => {
        step.textContent = PHASES[p] || '';
        live.textContent = '';
        target = p === 'ping' ? 6 : p === 'up' ? 30 : 10;
      },
      live: (mbps) => {
        live.textContent = `${Math.round(mbps)} Mbps`;
        target = 6 + Math.min(1, Math.log10(1 + mbps) / top) * 91;
      },
    }).then((got) => { if (running) finish(got); }, () => { if (running) finish(null, 'The speed test couldn’t run. Try again later.'); });
  }

  flag.addEventListener('click', open);
})();
