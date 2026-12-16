const cube = document.getElementById('cube');
const buttons = [...document.querySelectorAll('.btn')];
const faces = [...document.querySelectorAll('.cube-face')];
const order = buttons.map((b) => b.dataset.side);
const names = buttons.map((b) => b.textContent.trim().toLowerCase());
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// Camera angle for the background network, matched to each cube side
const angles = { front: [0, 0], right: [-90, 0], back: [-180, 0], left: [90, 0], top: [0, -90], bottom: [0, 90] };
let target = angles.front;
let turnedAt = 0;

function clickOnSide(side) {
  const activeSide = cube.dataset.side;
  if (side !== activeSide) {
    // Restore the 3D cube without animating, then turn it
    if (cube.classList.contains('is-settled')) {
      cube.style.transition = 'none';
      cube.classList.remove('is-settled');
      void cube.offsetWidth;
      cube.style.transition = '';
    }
    cube.classList.replace(`show-${activeSide}`, `show-${side}`);
    cube.dataset.side = side;
    turnedAt = performance.now();
  }
  buttons.forEach((b) => {
    const on = b.dataset.side === side;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-current', on ? 'true' : 'false');
  });
  // Hidden faces are removed from tab order and screen readers
  faces.forEach((f) => { f.inert = !f.classList.contains(`cube-face-${side}`); });
  const name = names[order.indexOf(side)];
  document.getElementById('path').textContent = `~/${name}`;
  target = angles[side];
  history.replaceState(null, '', side === 'front' ? location.pathname : `#${name}`);
  if (calm.matches) { cube.classList.add('is-settled'); draw(0); }
}

cube.addEventListener('transitionend', (e) => {
  if (e.target === cube && e.propertyName === 'transform') cube.classList.add('is-settled');
});

const step = (dir) => {
  const next = order[order.indexOf(cube.dataset.side) + dir];
  if (next) clickOnSide(next);
};

buttons.forEach((btn) => btn.addEventListener('click', () => clickOnSide(btn.dataset.side)));
document.querySelectorAll('[data-go]').forEach((el) => el.addEventListener('click', () => clickOnSide(el.dataset.go)));

// Keyboard
addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'ArrowRight') step(1);
  if (e.key === 'ArrowLeft') step(-1);
});

// Wheel: scroll inside a face first, rotate once it reaches the edge
let lastWheel = 0;
let gestureUsed = false;
let pull = 0;
addEventListener('wheel', (e) => {
  if (e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
  const now = performance.now();
  if (now - lastWheel > 220) { gestureUsed = false; pull = 0; }
  lastWheel = now;
  const body = document.querySelector(`.cube-face-${cube.dataset.side} .body`);
  const room = e.deltaY > 0 ? body.scrollHeight - body.clientHeight - body.scrollTop : body.scrollTop;
  if (room > 2) {
    gestureUsed = true; // this gesture is reading, so it must not also rotate
    if (!body.contains(e.target)) body.scrollTop += e.deltaY;
    return;
  }
  if (gestureUsed || now - turnedAt < 900) return;
  pull += e.deltaMode ? e.deltaY * 40 : e.deltaY;
  if (Math.abs(pull) >= 60) { step(Math.sign(pull)); gestureUsed = true; }
}, { passive: false }); // not passive: measure the scroll position before the browser moves it

// Swipe
let start = null;
addEventListener('touchstart', (e) => { start = e.touches.length === 1 ? e.touches[0] : null; }, { passive: true });
addEventListener('touchend', (e) => {
  if (!start) return;
  const dx = e.changedTouches[0].clientX - start.clientX;
  const dy = e.changedTouches[0].clientY - start.clientY;
  if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.6) step(dx < 0 ? 1 : -1);
  start = null;
}, { passive: true });

// Copy email
document.querySelectorAll('[data-copy]').forEach((el) => el.addEventListener('click', async () => {
  const label = el.textContent;
  try { await navigator.clipboard.writeText(el.dataset.copy); el.textContent = 'Copied'; }
  catch { el.textContent = 'Copy failed, select the address above'; }
  setTimeout(() => { el.textContent = label; }, 2200);
}));

// ---------- Background: a 3D neural network that turns with the cube ----------
const canvas = document.getElementById('net');
const ctx = canvas.getContext('2d');
let W = 0, H = 0, yaw = 0, pitch = 0;

let seed = 11;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const count = innerWidth < 700 ? 70 : 130;
const nodes = Array.from({ length: count }, () => {
  const u = rand() * 2 - 1, t = rand() * Math.PI * 2, r = 0.55 + rand() * 0.6;
  const s = Math.sqrt(1 - u * u);
  return [r * s * Math.cos(t), r * u, r * s * Math.sin(t)];
});
const edges = [];
nodes.forEach((a, i) => {
  nodes
    .map((b, j) => [Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), j])
    .sort((x, y) => x[0] - y[0])
    .slice(1, 4)
    .forEach(([, j]) => { if (!edges.some(([p, q]) => p === j && q === i)) edges.push([i, j]); });
});

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 1.5);
  W = innerWidth; H = innerHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function draw(time) {
  const still = calm.matches;
  const ease = still ? 1 : 0.045;
  yaw += (target[0] - yaw) * ease;
  pitch += (target[1] - pitch) * ease;
  const ry = (yaw + (still ? 0 : time * 0.0025)) * Math.PI / 180;
  const rx = pitch * Math.PI / 180 * 0.6;
  const R = Math.max(W, H) * 0.56;

  const pts = nodes.map(([x, y, z]) => {
    const x1 = x * Math.cos(ry) + z * Math.sin(ry);
    const z1 = z * Math.cos(ry) - x * Math.sin(ry);
    const y1 = y * Math.cos(rx) - z1 * Math.sin(rx);
    const z2 = y * Math.sin(rx) + z1 * Math.cos(rx);
    const k = 2.6 / (2.6 - z2);
    return [W / 2 + x1 * R * k, H / 2 + y1 * R * k, (z2 + 1.2) / 2.4];
  });

  ctx.clearRect(0, 0, W, H);
  ctx.lineWidth = 1;
  edges.forEach(([i, j], n) => {
    const a = pts[i], b = pts[j], d = (a[2] + b[2]) / 2;
    ctx.strokeStyle = `rgba(150,110,210,${0.06 + d * 0.22})`;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    if (!still && n % 9 === 0) { // signal travelling along the edge
      const p = (time * 0.00035 + n * 0.137) % 1;
      ctx.fillStyle = n % 2 ? '#39FF88' : '#FF2E92';
      ctx.fillRect(a[0] + (b[0] - a[0]) * p - 1.5, a[1] + (b[1] - a[1]) * p - 1.5, 3, 3);
    }
  });
  pts.forEach(([x, y, d], i) => {
    ctx.fillStyle = i % 3 ? `rgba(255,46,146,${0.2 + d * 0.6})` : `rgba(57,255,136,${0.2 + d * 0.6})`;
    ctx.beginPath(); ctx.arc(x, y, 0.8 + d * 2, 0, Math.PI * 2); ctx.fill();
  });
}

function loop(time) {
  if (!calm.matches) draw(time);
  requestAnimationFrame(loop);
}

addEventListener('resize', () => { resize(); draw(performance.now()); });

const fromHash = () => order[names.indexOf(location.hash.slice(1).toLowerCase())] || 'front';
addEventListener('hashchange', () => clickOnSide(fromHash()));

resize();
// Open on the linked section without an opening spin
cube.style.transition = 'none';
clickOnSide(fromHash());
cube.classList.add('is-settled');
void cube.offsetWidth;
cube.style.transition = '';
draw(0);
requestAnimationFrame(loop);
