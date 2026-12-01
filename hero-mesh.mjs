const TAU = Math.PI * 2;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const signedPower = (n, power) => Math.sign(n) * Math.abs(n) ** power;

function model(detail) {
  const faces = [];
  const lines = [];
  const outline = (width, height, depth, curve = .14, offset = 0) =>
    Array.from({ length: detail }, (_, i) => {
      const angle = i * TAU / detail;
      const x = width * signedPower(Math.cos(angle), .43);
      const y = height * signedPower(Math.sin(angle), .64);
      const nose = y > 0 ? offset * Math.exp(-((x / .39) ** 2)) : 0;
      return [x, y - nose, depth - curve * (x / width) ** 2];
    });
  function loft(rings, color, opacity, edge = .52) {
    rings.forEach((ring, index) => {
      lines.push({ points: [...ring, ring[0]], color, opacity: edge * (index === 0 ? 1 : .72) });
      if (!index || !opacity) return;
      const prior = rings[index - 1];
      ring.forEach((point, i) => {
        const next = (i + 1) % ring.length;
        faces.push({ points: [prior[i], prior[next], ring[next], point], color, opacity });
      });
    });
  }
  function cap(ring, center, color, opacity) {
    ring.forEach((point, i) => faces.push({
      points: [center, point, ring[(i + 1) % ring.length]], color, opacity
    }));
  }

  // Curved visor and layered shell. Positive Z faces the viewer.
  const visor = outline(1.49, .64, .88, .31, .08);
  const glass = outline(1.40, .56, .925, .29, .08);
  cap(glass, [0, -.01, 1.03], 0, .22);
  loft([glass, visor, outline(1.58, .70, .70, .27, .09)], 0, .12, .82);
  loft([outline(1.58, .70, .70, .27, .09), outline(1.57, .69, .32, .14, .13),
    outline(1.38, .62, .03, .06, .24)], 1, .14);
  loft([outline(1.38, .62, .03, .06, .24), outline(1.31, .60, -.18, -.15, .27),
    outline(1.14, .48, -.25, -.13, .26)], 2, .13, .67);

  // Recessed optical barrels inside the visor.
  for (const side of [-1, 1]) {
    const lens = (radius, z) => Array.from({ length: detail }, (_, i) => {
      const angle = i * TAU / detail;
      return [side * .59 + radius * Math.cos(angle), radius * .9 * Math.sin(angle), z];
    });
    loft([lens(.40, .05), lens(.36, .27), lens(.31, .34)], 2, .11, .62);
    cap(lens(.31, .34), [side * .59, 0, .39], 1, .15);
    lines.push({ points: [...lens(.23, .37), lens(.23, .37)[0]], color: 0, opacity: .26 });
  }

  // The headband is a continuous swept ribbon with a rear adjustment pad.
  function ribbon(centers, width, thickness, color, opacity) {
    const rings = centers.map(([x, y, z], i) => {
      const before = centers[Math.max(0, i - 1)];
      const after = centers[Math.min(i + 1, centers.length - 1)];
      const dx = after[0] - before[0], dz = after[2] - before[2];
      const length = Math.hypot(dx, dz) || 1;
      return [[-1,-1], [1,-1], [1,1], [-1,1]].map(([a,b]) =>
        [x + a * dz / length * thickness, y + b * width, z - a * dx / length * thickness]);
    });
    rings.slice(1).forEach((ring, i) => ring.forEach((point, j) => {
      const k = (j + 1) % 4;
      faces.push({ points: [rings[i][j], rings[i][k], ring[k], point], color, opacity });
    }));
    for (const j of [0, 1, 2, 3]) lines.push({ points: rings.map(r => r[j]), color, opacity: .55 });
  }
  const band = Array.from({ length: detail }, (_, i) => {
    const t = i / (detail - 1) * Math.PI;
    return [1.48 * Math.cos(t), -.15 - .12 * Math.sin(t), .33 - 2.60 * Math.sin(t)];
  });
  ribbon(band, .115, .046, 2, .15);
  ribbon(band.slice(Math.floor(detail * .36), Math.ceil(detail * .64)).map(([x,y,z]) => [x,y,z-.035]),
    .20, .08, 1, .22);
  for (const side of [-1, 1]) {
    ribbon([[side * 1.53, -.14, .57], [side * 1.64, -.15, .29],
      [side * 1.54, -.17, -.17], [side * 1.45, -.19, -.64]], .18, .073, 1, .20);
    for (let i = 0; i < 4; i++) {
      const x = side * (.88 + i * .09);
      lines.push({ points: [[x, -.43, .88 - .14 * Math.abs(x)], [x + .045, -.43, .88 - .14 * Math.abs(x)]],
        color: 0, opacity: .43 });
    }
  }
  return { faces, lines, visor: glass };
}

function projector(width, height, yaw, pitch, drift = 0, offsetX = 0) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const scale = Math.min(width / 5.25, height / 3.3);
  return ([x, y, z]) => {
    const horizontal = x * cy + z * sy;
    const depth = z * cy - x * sy;
    const vertical = y * cp - depth * sp;
    const cameraDepth = y * sp + depth * cp;
    const perspective = 7 / (7 - cameraDepth);
    return [width * .55 + offsetX + horizontal * scale * perspective, height * .49 + vertical * scale * perspective + drift, cameraDepth];
  };
}

function paintHeadset(ctx, geometry, colors, project, age, lamp = null) {
  const progress = clamp(age / 1.75, 0, 1);
  const surface = clamp((progress - .27) * 1.6, 0, 1);
  const outline = clamp((progress - .1) * 1.35, 0, 1);
  const path = points => {
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  };
  const illumination = points => {
    if (!lamp) return 0;
    const point = points[Math.floor(points.length / 2)];
    return lamp.pulse + lamp.strength * Math.max(0, 1 - Math.hypot(point[0] - lamp.x, point[1] - lamp.y) / 170);
  };
  const projection = new Map();
  const vertex = point => {
    if (!projection.has(point)) projection.set(point, project(point));
    return projection.get(point);
  };
  const faces = geometry.faces.map(face => {
    const points = face.points.map(vertex);
    return { ...face, points, depth: points.reduce((sum, point) => sum + point[2], 0) / points.length };
  }).sort((a,b) => a.depth - b.depth);
  for (const face of faces) {
    path(face.points);
    ctx.closePath();
    ctx.fillStyle = colors[face.color];
    ctx.globalAlpha = face.opacity * surface * clamp(.77 + face.depth * .20 + illumination(face.points), .32, 1.2);
    ctx.fill();
  }
  for (const line of geometry.lines) {
    const points = line.points.map(vertex);
    path(points);
    ctx.strokeStyle = colors[line.color];
    ctx.lineWidth = line.opacity > .7 ? 1.3 : .72;
    const depth = points.reduce((sum, point) => sum + point[2], 0) / points.length;
    ctx.globalAlpha = line.opacity * outline * clamp(.78 + depth * .19 + illumination(points), .45, 1.4);
    ctx.stroke();
  }
  const scan = age < 1.8 ? clamp((age - .95) / .8, 0, 1) : (age - 1.8) % 9 / 1.25;
  if (scan > 0 && scan < 1) {
    ctx.save();
    const points = geometry.visor.map(vertex);
    path(points);
    ctx.closePath();
    ctx.clip();
    const left = Math.min(...points.map(point => point[0]));
    const right = Math.max(...points.map(point => point[0]));
    const x = left + (right - left) * scan;
    const gradient = ctx.createLinearGradient(x-19, 0, x+19, 0);
    gradient.addColorStop(0, 'transparent');
    gradient.addColorStop(.52, colors[0]);
    gradient.addColorStop(1, 'transparent');
    ctx.globalAlpha = .15 * Math.sin(scan * Math.PI);
    ctx.fillStyle = gradient;
    ctx.fillRect(x-19, 0, 38, Math.max(...points.map(point => point[1])));
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

export function mount(canvas) {
  const visual = canvas.parentElement;
  const hero = visual.closest(".hero");
  const handle = visual.querySelector(".headset-drag");
  const backdrop = hero.querySelector(".hero-atmosphere");
  const ctx = canvas.getContext("2d");
  const ambient = backdrop.getContext("2d");
  if (!ctx || !ambient) throw new Error("Hero canvas 2D context is unavailable.");
  const palette = getComputedStyle(visual);
  const colors = ["highlight", "mid", "shadow"].map(key => palette.getPropertyValue("--wire-" + key).trim());
  const toggle = hero.querySelector(".motion-toggle");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const lowPower = (navigator.hardwareConcurrency || 4) <= 4;
  const particles = Array.from({ length: 132 }, (_, i) => ({
    u: ((i + 1) * .618034) % 1, v: ((i + 1) * .754878) % 1,
    z: (i % 5 + 1) / 5, x: 0, y: 0, dx: 0, dy: 0
  }));
  const neighbors = new Int16Array(particles.length);
  const pointer = { x: 0, y: 0, goalX: 0, goalY: 0, strength: 0, inside: false };
  const pulse = { x: 0, y: 0, time: -10 };
  const lamp = { x: 0, y: 0, strength: 0, pulse: 0 };
  const drag = { id: null, x: 0, y: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, time: 0, release: -10 };
  let width, height, fieldWidth, fieldHeight, frame, previous, geometry, rect, canvasRect;
  let count, columns, rows, cells, cellSize, radius, small, scrollFade;
  let visible = false, age = 0, tiltX = 0, tiltY = 0;

  const playbackKey = "siits.hero.playback";
  let playback = null;
  try {
    const saved = localStorage.getItem(playbackKey);
    if (saved === "play" || saved === "pause") playback = saved;
  } catch {
    // The control still works for this page when storage is unavailable.
  }
  const motionEnabled = () => playback === null ? !reduced.matches : playback === "play";
  let failed = false;

  function reportFailure(error) {
    failed = true;
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = previous = undefined;
    visual.classList.remove("is-ready");
    canvas.style.removeProperty("opacity");
    backdrop.hidden = true;
    handle.hidden = toggle.hidden = true;
    finishDrag();
    console.error("SIITS hero renderer failed:", error);
  }

  function gridLine(x1, y1, x2, y2) {
    const steps = Math.max(5, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 25));
    ambient.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t;
      const dx = x - pointer.x, dy = y - pointer.y;
      const distance = Math.hypot(dx, dy);
      const near = Math.max(0, 1 - distance / radius);
      const bend = near * near * pointer.strength * Math.sin(distance * .032) * 17 / (distance || 1);
      if (i) ambient.lineTo(x + dx * bend, y + dy * bend);
      else ambient.moveTo(x + dx * bend, y + dy * bend);
    }
    ambient.stroke();
  }

  function atmosphere(time, still, dt) {
    ambient.clearRect(0, 0, fieldWidth, fieldHeight);
    const center = fieldWidth * (.64 + tiltX * .018);
    const horizon = fieldHeight * (.52 + tiltY * .018) - (1 - scrollFade) * 18;
    const light = ambient.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, radius * 1.7);
    light.addColorStop(0, colors[0] + "42");
    light.addColorStop(.43, colors[1] + "28");
    light.addColorStop(1, "transparent");
    if (pointer.strength > .005) {
      ambient.fillStyle = light;
      ambient.globalAlpha = pointer.strength * scrollFade;
      ambient.fillRect(pointer.x - radius * 1.7, pointer.y - radius * 1.7, radius * 3.4, radius * 3.4);
    }
    ambient.strokeStyle = colors[1];
    ambient.globalAlpha = .105 * scrollFade;
    ambient.lineWidth = .8;
    const grid = () => {
      for (let i = -8; i <= 8; i++) gridLine(center + i * 13, horizon, center + i * fieldWidth * .14, fieldHeight);
      for (let i = 1; i <= 8; i++) {
        const y = horizon + (fieldHeight - horizon) * (i / 8) ** 2;
        gridLine(0, y, fieldWidth, y);
      }
    };
    grid();
    if (pointer.strength > .02) {
      ambient.strokeStyle = light;
      ambient.globalAlpha = pointer.strength * scrollFade;
      ambient.lineWidth = 1.6;
      grid();
    }

    cells.fill(-1);
    const follow = still ? 1 : 1 - Math.exp(-dt * 8);
    const wave = time - pulse.time;
    for (let i = 0; i < count; i++) {
      const p = particles[i];
      let x = (p.u + Math.sin(time * .23 + i) * .021) * fieldWidth + tiltX * 24 * p.z;
      let y = (p.v + Math.cos(time * .18 + i) * .026) * fieldHeight + tiltY * 20 * p.z;
      const dx = x - pointer.x, dy = y - pointer.y;
      const distance = Math.hypot(dx, dy) || 1;
      const force = Math.max(0, 1 - distance / radius) ** 1.3 * pointer.strength * (28 + 31 * p.z);
      p.dx += (dx / distance * force - p.dx) * follow;
      p.dy += (dy / distance * force - p.dy) * follow;
      if (wave < .95) {
        const rx = x - pulse.x, ry = y - pulse.y;
        const d = Math.hypot(rx, ry) || 1;
        const ring = Math.max(0, 1 - Math.abs(d - wave * 290) / 40) * (1 - wave / .95) * 21;
        x += rx / d * ring;
        y += ry / d * ring;
      }
      const assemble = !still && time < 1.75 && i >= 7 ? Math.sin(time / 1.75 * Math.PI) ** 2 * .70 : 0;
      p.x = x + p.dx + (center - x) * assemble;
      p.y = y + p.dy + (fieldHeight * .44 - y) * assemble;
      const col = clamp(Math.floor(p.x / cellSize), 0, columns - 1);
      const row = clamp(Math.floor(p.y / cellSize), 0, rows - 1);
      p.col = col;
      p.row = row;
      const cell = row * columns + col;
      neighbors[i] = cells[cell];
      cells[cell] = i;
    }
    for (let i = 0; i < count; i++) {
      const p = particles[i];
      const near = Math.max(0, 1 - Math.hypot(p.x - pointer.x, p.y - pointer.y) / radius) * pointer.strength;
      const quiet = p.x < fieldWidth * .52 && p.y < fieldHeight * .67 ? .61 : 1;
      const alpha = scrollFade * quiet;
      ambient.fillStyle = colors[i % 3];
      ambient.globalAlpha = (.22 + p.z * .30 + near * .38) * alpha;
      ambient.beginPath();
      ambient.arc(p.x, p.y, .65 + p.z * 1.0 + near * .5, 0, TAU);
      ambient.fill();
      ambient.strokeStyle = colors[1];
      ambient.lineWidth = .7;
      for (let row = Math.max(0, p.row - 1); row <= Math.min(rows - 1, p.row + 1); row++) {
        for (let col = Math.max(0, p.col - 1); col <= Math.min(columns - 1, p.col + 1); col++) {
          for (let j = cells[row * columns + col]; j > i; j = neighbors[j]) {
            const q = particles[j];
            const distance = Math.hypot(q.x - p.x, q.y - p.y);
            if (distance >= cellSize) continue;
            ambient.globalAlpha = (1 - distance / cellSize) * (.23 + near * .31) * alpha;
            ambient.beginPath();
            ambient.moveTo(p.x, p.y);
            ambient.lineTo(q.x, q.y);
            ambient.stroke();
          }
        }
      }
    }
    ambient.globalAlpha = 1;
  }

  function draw(dt = 0) {
    if (!width || !height || !fieldWidth || !fieldHeight) return;
    const still = !motionEnabled() && (age === 0 || playback === null);
    const t = still ? 9 : age;
    const yaw = .63 + (still ? 0 : Math.sin(t * .53) * .13 + tiltX * .52 + drag.yaw);
    const pitch = -.25 + (still ? 0 : tiltY * .31 + drag.pitch + (1 - scrollFade) * .07);
    ctx.clearRect(0, 0, width, height);
    canvas.style.opacity = String(.64 + scrollFade * .36);
    const float = still ? 0 : Math.sin(t * 1.13) * 6 + tiltY * 13 - (1 - scrollFade) * 10;
    lamp.x = pointer.x + rect.left - canvasRect.left;
    lamp.y = pointer.y + rect.top - canvasRect.top;
    lamp.strength = still ? 0 : pointer.strength * .43;
    lamp.pulse = still ? 0 : Math.max(0, 1 - (age - pulse.time) / .58) * .19;
    paintHeadset(ctx, geometry, colors, projector(width, height, yaw, pitch, float, still ? 0 : tiltX * 19),
      t, still ? null : lamp);
    atmosphere(t, still, dt);
  }
  function tick(now) {
    const dt = previous === undefined ? 0 : Math.min((now - previous) / 1000, .045);
    previous = now;
    age += dt;
    const smooth = 1 - Math.exp(-dt * 10);
    pointer.x += (pointer.goalX - pointer.x) * smooth;
    pointer.y += (pointer.goalY - pointer.y) * smooth;
    pointer.strength += ((pointer.inside ? 1 : 0) - pointer.strength) * smooth;
    const hover = drag.id === null && age - drag.release > 1.2 ? pointer.strength : 0;
    tiltX += (((pointer.x / fieldWidth) * 2 - 1) * hover - tiltX) * smooth;
    tiltY += (((pointer.y / fieldHeight) * 2 - 1) * hover - tiltY) * smooth;
    if (drag.id === null) {
      const friction = Math.exp(-dt * 5);
      drag.yaw = clamp(drag.yaw + drag.vx * dt, -2.55, 2.55);
      drag.pitch = clamp(drag.pitch + drag.vy * dt, -.83, .83);
      drag.vx *= friction;
      drag.vy *= friction;
      if (age - drag.release > 1.2) {
        drag.yaw *= Math.exp(-dt * 2);
        drag.pitch *= Math.exp(-dt * 2);
      }
    }
    try {
      draw(dt);
      frame = requestAnimationFrame(tick);
    } catch (error) {
      reportFailure(error);
    }
  }
  function finishDrag() {
    if (drag.id === null) return;
    const id = drag.id;
    drag.id = null;
    drag.release = age;
    handle.classList.remove("is-dragging");
    if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id);
  }
  function sync() {
    if (failed) return;
    const enabled = motionEnabled();
    const moving = visible && !document.hidden && enabled;
    if (!moving) {
      finishDrag();
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = previous = undefined;
    }
    if (moving && frame === undefined) frame = requestAnimationFrame(tick);
    handle.hidden = !enabled;
    toggle.hidden = false;
    toggle.textContent = enabled ? "Pause animation" : "Play animation";
  }
  function trackHero() {
    rect = hero.getBoundingClientRect();
    canvasRect = canvas.getBoundingClientRect();
    scrollFade = motionEnabled() ? clamp(rect.bottom / (rect.height * .84), 0, 1) : 1;
  }
  function resize() {
    trackHero();
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    fieldWidth = backdrop.clientWidth;
    fieldHeight = backdrop.clientHeight;
    small = fieldWidth <= 650;
    const tablet = fieldWidth <= 1100;
    count = small ? 42 : tablet ? 80 : lowPower ? 104 : 132;
    radius = small ? 104 : tablet ? 136 : 164;
    cellSize = small ? 69 : 111;
    columns = Math.max(1, Math.ceil(fieldWidth / cellSize));
    rows = Math.max(1, Math.ceil(fieldHeight / cellSize));
    cells = new Int16Array(columns * rows);
    geometry = model(small || lowPower ? 24 : 40);
    const ratio = Math.min(devicePixelRatio, small ? 1.25 : lowPower ? 1.35 : 1.65);
    for (const [element, context, w, h] of [[canvas,ctx,width,height],[backdrop,ambient,fieldWidth,fieldHeight]]) {
      element.width = Math.round(w * ratio);
      element.height = Math.round(h * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    draw();
    if (width && height) visual.classList.add("is-ready");
  }
  new ResizeObserver(() => {
    if (failed) return;
    try {
      resize();
    } catch (error) {
      reportFailure(error);
    }
  }).observe(hero);
  new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    sync();
  }).observe(hero);
  function updatePointer(event) {
    if (!rect || !motionEnabled()) return;
    const x = clamp(event.clientX - rect.left, 0, rect.width);
    const y = clamp(event.clientY - rect.top, 0, rect.height);
    if (pointer.strength < .025) { pointer.x = x; pointer.y = y; }
    pointer.goalX = x;
    pointer.goalY = y;
    pointer.inside = true;
  }
  hero.addEventListener("pointermove", event => {
    if (event.pointerType !== "touch" || event.pointerId === drag.id) updatePointer(event);
  }, { passive: true });
  hero.addEventListener("pointerleave", () => { pointer.inside = false; });
  handle.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0 || drag.id !== null || !visible || !motionEnabled()) return;
    handle.setPointerCapture(event.pointerId);
    handle.classList.add("is-dragging");
    drag.id = event.pointerId;
    drag.x = event.clientX;
    drag.y = event.clientY;
    drag.time = event.timeStamp;
    drag.vx = drag.vy = 0;
    updatePointer(event);
    pulse.x = pointer.goalX;
    pulse.y = pointer.goalY;
    pulse.time = age;
  });
  handle.addEventListener("pointermove", event => {
    if (event.pointerId !== drag.id) return;
    const dx = (event.clientX - drag.x) * .010;
    const dy = (event.clientY - drag.y) * .008;
    const dt = Math.max(.012, (event.timeStamp - drag.time) / 1000);
    drag.yaw = clamp(drag.yaw + dx, -2.55, 2.55);
    drag.pitch = clamp(drag.pitch + dy, -.83, .83);
    drag.vx = clamp(dx / dt, -3.3, 3.3);
    drag.vy = clamp(dy / dt, -2, 2);
    drag.x = event.clientX;
    drag.y = event.clientY;
    drag.time = event.timeStamp;
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    handle.addEventListener(type, event => {
      if (event.pointerId !== drag.id) return;
      if (type !== "pointerup" || event.timeStamp - drag.time > 85) drag.vx = drag.vy = 0;
      if (event.pointerType === "touch") pointer.inside = false;
      finishDrag();
    });
  }
  window.addEventListener("scroll", trackHero, { passive: true });
  toggle.addEventListener("click", () => {
    playback = motionEnabled() ? "pause" : "play";
    try {
      localStorage.setItem(playbackKey, playback);
    } catch {
      // Keep the explicit choice in memory for this page.
    }
    document.dispatchEvent(new CustomEvent("siits:playback", { detail: playback }));
    trackHero();
    sync();
  });
  reduced.addEventListener("change", () => {
    if (failed || playback !== null) return;
    pointer.inside = false;
    pointer.strength = 0;
    tiltX = tiltY = 0;
    trackHero();
    try {
      draw();
      sync();
    } catch (error) {
      reportFailure(error);
    }
  });
  document.addEventListener("visibilitychange", sync);
}

// Used to render the static fallback from the same geometry.
export function paintStill(ctx, width, height, colors) {
  paintHeadset(ctx, model(40), colors, projector(width, height, .63, -.25), 9);
}
