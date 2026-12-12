(() => {
  const hero = document.querySelector('.hero');
  const canvas = hero.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const controls = hero.querySelector('.switch');
  const motion = document.querySelector('#motion');
  const tilt = document.querySelector('#tilt');
  const orientation = window.DeviceOrientationEvent;
  const needsPermission = typeof orientation?.requestPermission === 'function';
  let tiltEnabled = !!orientation && !needsPermission && matchMedia('(pointer: coarse)').matches;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const tau = 2 * Math.PI;
  let playing = !reduced.matches;
  let visible = false;
  let knot = false;
  let frame, last, width, height, time = 0;
  let targetX = 0, targetY = 0, x = 0, y = 0;

  // Precompute a tube along a (2,3) torus knot, with rings perpendicular to its tangent.
  function center(t) {
    const radius = 1 + .52 * Math.cos(3 * t);
    return [radius * Math.cos(2 * t), radius * Math.sin(2 * t), .52 * Math.sin(3 * t)];
  }
  function unit(v) {
    const length = Math.hypot(...v);
    return v.map(component => component / length);
  }
  const rings = 144, sides = 24;
  const mesh = Array.from({ length: rings }, (_, i) => {
    const t = tau * i / rings;
    const point = center(t);
    const next = center(t + .001);
    const [a, b, c] = unit(next.map((n,j) => n - point[j]));
    const [u, v] = unit([b, -a]);
    const normal = [u, v, 0], binormal = [-c*v, c*u, a*v - b*u];
    return Array.from({ length: sides }, (_, j) => {
      const angle = tau * j / sides;
      return point.map((n, k) => n + .34 * (normal[k] * Math.cos(angle) + binormal[k] * Math.sin(angle)));
    });
  });

  function drawKnot(scale) {
    const pitch = .45 + y * .45 + time * .17, yaw = x * .6 + time * .24;
    const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
    const paths = Array.from({length: 6}, () => new Path2D());
    const screen = mesh.map(ring => ring.map(([a,b,c]) => {
      const z = b * sp + c * cp;
      const depth = z * cy - a * sy;
      const size = scale * .235 / (1 - depth * .1);
      return [(a * cy + z * sy) * size, (b * cp - c * sp) * size, Math.floor(3 + 1.5 * depth)];
    }));
    screen.forEach((ring, i) => ring.forEach(([px,py,depth], j) => {
      const path = paths[depth];
      path.moveTo(...ring[(j+1) % sides].slice(0,2));
      path.lineTo(px, py);
      path.lineTo(...screen[(i+1) % rings][j].slice(0,2));
    }));
    paths.forEach((path,i) => {
      ctx.strokeStyle = `rgba(${25 + i*18}, 255, 222, ${.11 + i*i*.031})`;
      ctx.lineWidth = .7 + .12 * i;
      ctx.stroke(path);
    });
  }

  function drawField(scale) {
    // A twisting band of contours sweeps behind the cutout portrait.
    for (let i = 0; i < 52; i++) {
      const f = i / 51;
      ctx.beginPath();
      for (let j = -110; j <= 110; j++) {
        const t = j / 100;
        const wave = .13 * Math.sin(6*t + 2*f + time*.39) + .16 * Math.cos(4*t - f - time*.3);
        const px = t * scale + x * 16;
        const py = scale * (wave + .24*(f-.5) - .22*t) + y * 22;
        ctx.lineTo(px, py);
      }
      ctx.strokeStyle = i % 8 === 0 ? '#69fff797' : '#34fce25e';
      ctx.lineWidth = i % 8 === 0 ? 1 : .72;
      ctx.stroke();
    }
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(width * .505, height * .5);
    const scale = Math.min(width, height) * .88;
    if (knot) drawKnot(scale);
    else drawField(scale);
    ctx.restore();
  }
  function animate(now) {
    frame = requestAnimationFrame(animate);
    if (last && now - last < 1000/30 - 1) return;
    time += last ? Math.min(.1, (now - last) / 1000) : 0;
    last = now;
    x += (targetX - x) * .09;
    y += (targetY - y) * .09;
    draw();
  }
  function update() {
    cancelAnimationFrame(frame);
    last = 0;
    const active = visible && playing && !document.hidden;
    if (active && tiltEnabled) window.addEventListener('deviceorientation', onTilt);
    else window.removeEventListener('deviceorientation', onTilt);
    hero.classList.toggle('animated', active);
    motion.setAttribute('aria-pressed', String(playing));
    if (active) frame = requestAnimationFrame(animate);
  }
  function resize() {
    width = canvas.offsetWidth;
    height = canvas.offsetHeight;
    const ratio = Math.min(devicePixelRatio, 1.5);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw();
  }
  hero.addEventListener('pointermove', e => {
    targetX = 2 * e.clientX / innerWidth - 1;
    targetY = 2 * e.clientY / innerHeight - 1;
  });
  hero.addEventListener('pointerleave', () => { targetX = targetY = 0; });
  function onTilt(e) {
    if (e.gamma == null || e.beta == null) return;
    targetX = Math.max(-1, Math.min(1, e.gamma / 45));
    targetY = Math.max(-1, Math.min(1, (e.beta - 45) / 45));
  }
  if (needsPermission) {
    tilt.hidden = false;
    tilt.addEventListener('click', async () => {
      try {
        tiltEnabled = !tiltEnabled && await orientation.requestPermission() === 'granted';
      } catch {
        tiltEnabled = false;
      }
      tilt.setAttribute('aria-pressed', String(tiltEnabled));
      targetX = targetY = 0;
      update();
    });
  }
  controls.addEventListener('click', e => {
    if (!e.target.closest('button')) return;
    knot = !knot;
    hero.classList.toggle('knot', knot);
    controls.querySelector('span').textContent = knot ? '02 / 02' : '01 / 02';
    draw();
  });
  motion.addEventListener('click', () => { playing = !playing; update(); });
  reduced.addEventListener('change', () => { playing = !reduced.matches; update(); });
  document.addEventListener('visibilitychange', update);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(hero);
  new ResizeObserver(resize).observe(canvas);
  controls.hidden = motion.hidden = false;
  resize();
  update();
})();
