const TAU = Math.PI * 2;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const signedPower = (n, power) => Math.sign(n) * Math.abs(n) ** power;

function model(detail) {
  const faces = [];
  const lines = [];
  const outline = (width, height, depth, curve = .14, offset = 0) =>
    Array.from({ length: detail }, (_, i) => {
      const angle = i * TAU / detail;
      const x = width * signedPower(Math.cos(angle), .83);
      const sine = Math.sin(angle);
      const taper = sine > 0 ? 1 - .25 * Math.abs(Math.cos(angle)) : 1;
      const y = height * signedPower(sine, .82) * taper;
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
  // The lower corners taper towards the bridge. Separate rings give the
  // wraparound glass, chassis, and facial gasket visibly different depths.
  const glass = outline(1.32, .56, .89, .46, .13);
  const rim = outline(1.39, .61, .78, .43, .15);
  const shell = outline(1.38, .58, .55, .36, .19);
  const gasket = outline(1.18, .51, .12, .16, .27);
  loft([glass, rim, shell], 0, .26, .93);
  loft([shell, outline(1.29, .56, .31, .25, .23), gasket], 1, .24, .62);
  loft([gasket, outline(1.15, .50, -.07, .10, .28),
    outline(1.06, .42, -.13, .06, .25)], 2, .26, .57);

  // Two pairs of outward-facing cameras and a small central optical array.
  const sensors = [];
  for (const side of [-1, 1]) {
    sensors.push(camera(side * 1.03, .055, .129, .097, 2));
    sensors.push(camera(side * .76, .33, .088, .065, 1));
    sensors.push(camera(side * .24, .32, .032, .026, 0));
  }
  sensors.push(camera(0, .30, .043, .028, 0));
  function camera(x, y, rx, ry, kind) {
    const z = .935 - .46 * (x / 1.32) ** 2;
    const lean = -.64 * x;
    const ring = (scale, depth) => Array.from({ length: 16 }, (_, i) => {
      const angle = i * TAU / 16;
      const u = rx * signedPower(Math.cos(angle), .8) * scale;
      return [x + u, y + ry * Math.sin(angle) * scale, z + u * lean + depth];
    });
    return { housing: ring(1, 0), bevel: ring(.71, .024), lens: ring(.43, .031),
      glint: ring(.13, .038).map(([u,v,w]) => [u - rx * .13, v - ry * .19, w]), kind };
  }

  // The headband is a continuous swept ribbon.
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
    return [1.25 * Math.cos(t), -.17 - .27 * Math.sin(t), .30 - 2.07 * Math.sin(t)];
  });
  ribbon(band, .105, .053, 2, .29);
  for (const side of [-1, 1]) {
    ribbon([[side * 1.33, -.14, .51], [side * 1.41, -.15, .27],
      [side * 1.35, -.17, -.17], [side * 1.22, -.19, -.60]], .18, .073, 1, .25);
    for (let i = 0; i < 4; i++) {
      const z = .08 - .055 * i;
      lines.push({ points: [[side * 1.421, -.11, z], [side * 1.416, -.037, z - .014]],
        color: 0, opacity: .52 });
    }
  }
  return { faces, lines, visor: glass, sensors };
}

export function projector(width, height, yaw, pitch, scale, centerX = width / 2, centerY = height / 2) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  return ([x, y, z]) => {
    const horizontal = x * cy + z * sy;
    const depth = z * cy - x * sy;
    const vertical = y * cp - depth * sp;
    const cameraDepth = y * sp + depth * cp;
    const perspective = 7 / (7 - cameraDepth);
    return [centerX + horizontal * scale * perspective, centerY + vertical * scale * perspective, cameraDepth];
  };
}

function headsetProjector(width, height, yaw, pitch, drift = 0, offset = 0, zoom = 1) {
  return projector(width, height, yaw, pitch, Math.min(width / 3.8, height / 2.54) * zoom,
    width * .51 + offset, height * .49 + drift);
}

function paintHeadset(ctx, geometry, colors, project, age, lamp = null, front = 1) {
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
    ctx.lineWidth = line.opacity > .7 ? 1.3 : .78;
    const depth = points.reduce((sum, point) => sum + point[2], 0) / points.length;
    ctx.globalAlpha = line.opacity * outline * clamp(.78 + depth * .19 + illumination(points), .45, 1.4);
    ctx.stroke();
  }
  if (front > 0) {
    const glass = geometry.visor.map(vertex);
    const top = Math.min(...glass.map(point => point[1]));
    const bottom = Math.max(...glass.map(point => point[1]));
    const sheen = ctx.createLinearGradient(0, top, 0, bottom || top + 1);
    sheen.addColorStop(0, colors[1]);
    sheen.addColorStop(.12, "#354b72");
    sheen.addColorStop(.42, "#13233f");
    sheen.addColorStop(.78, "#09192f");
    sheen.addColorStop(.94, "#25385a");
    sheen.addColorStop(1, colors[2]);
    path(glass);
    ctx.closePath();
    ctx.fillStyle = sheen;
    ctx.globalAlpha = surface * front * .98;
    ctx.fill();
    ctx.strokeStyle = colors[0];
    ctx.globalAlpha = outline * front * .78;
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.save();
    ctx.clip();
    const count = glass.length;
    path(glass.slice(Math.floor(count * .59), Math.ceil(count * .95))
      .map(([x, y]) => [x, y + Math.min(9, (bottom - top) * .045)]));
    ctx.globalAlpha = outline * front * .37;
    ctx.strokeStyle = colors[0];
    ctx.lineWidth = .85;
    ctx.stroke();
    for (const { housing, bevel, lens, glint, kind } of geometry.sensors) {
      for (const [ring, fill, stroke] of [
        [housing, "#0a172b", colors[1]], [bevel, "#192b49", colors[2]],
        [lens, kind ? "#0b1d37" : "#3c7699", colors[0]], [glint, colors[0], null]
      ]) {
        path(ring.map(vertex));
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.globalAlpha = surface * front;
        ctx.fill();
        if (stroke) {
          ctx.strokeStyle = stroke;
          ctx.globalAlpha *= .64;
          ctx.lineWidth = .83;
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }
  const scan = age < 1.8 ? clamp((age - .95) / .8, 0, 1) : (age - 1.8) % 9 / 1.25;
  if (scan > 0 && scan < 1 && front > 0) {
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
    ctx.globalAlpha = front * .15 * Math.sin(scan * Math.PI);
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
  const scenes = hero.closest(".immersive-scenes");
  const about = scenes.querySelector("#about");
  const focus = scenes.querySelector("#research");
  const navigation = document.querySelector(".site-header");
  const movingText = [...scenes.querySelectorAll(".hero-kicker, .hero-copy h1, .hero-intro, .editorial > div, .choice-notes, .focus-header h2")];
  const backdrop = scenes.querySelector(".hero-atmosphere");
  const stage = backdrop.parentElement;
  const ctx = canvas.getContext("2d");
  const ambient = backdrop.getContext("2d");
  if (!ctx || !ambient) throw new Error("Hero canvas 2D context is unavailable.");
  const palette = getComputedStyle(visual);
  const colors = ["highlight", "mid", "shadow"].map(key => palette.getPropertyValue("--wire-" + key).trim());
  const toggle = hero.querySelector(".motion-toggle");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const lowPower = (navigator.hardwareConcurrency || 4) <= 4;
  const hoverPointer = matchMedia("(hover: hover) and (pointer: fine)");
  const pointer = { x: 0, y: 0, goalX: 0, goalY: 0, strength: 0, inside: false };
  const pulse = { time: -10 };
  const lamp = { x: 0, y: 0, strength: 0, pulse: 0 };
  const drag = { id: null, x: 0, y: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, time: 0, release: -10 };
  let width, height, fieldWidth, fieldHeight, frame, previous, geometry, rect, canvasRect;
  let small, scrollFrame, first = 0, second = 0;
  const overscan = 28;
  let grid, particles, lastParallax, depth = 0, handoff = false;
  const copyLayers = [
    ["heading", .00, .44, .55],
    ["description", .06, .49, .46],
    ["support", .12, .53, .36]
  ];
  let visible = false, age = 1.45, tiltX = 0, tiltY = 0;

  const playbackKey = "siits.hero.playback";
  let playback = null;
  try {
    const saved = localStorage.getItem(playbackKey);
    if (saved === "play" || saved === "pause") playback = saved;
  } catch {
    // The control still works for this page when storage is unavailable.
  }
  const motionEnabled = () => !reduced.matches && playback !== "pause";
  let failed = false;

  function reportFailure(error) {
    failed = true;
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = previous = undefined;
    visual.classList.remove("is-ready");
    canvas.style.removeProperty("opacity");
    backdrop.hidden = true;
    stage.style.removeProperty("--light-x");
    stage.style.removeProperty("--light-y");
    scenes.removeAttribute("style");
    scenes.classList.remove("is-transferring");
    scenes.dispatchEvent(new Event("siits:handoff", { bubbles: true }));
    movingText.forEach(layer => layer.style.removeProperty("--nav-cutoff"));
    handle.hidden = toggle.hidden = true;
    finishDrag();
    console.error("SIITS hero renderer failed:", error);
  }

  function fieldLayer() {
    const layer = document.createElement("canvas");
    layer.width = Math.ceil(fieldWidth + overscan * 2);
    layer.height = Math.ceil(fieldHeight + overscan * 2);
    const context = layer.getContext("2d");
    context.translate(overscan, overscan);
    return [layer, context];
  }
  function makeField() {
    const [groundSurface, ground] = fieldLayer();
    const [particleSurface, dust] = fieldLayer();
    const horizon = fieldHeight * .48;
    const center = fieldWidth * .68;
    ground.strokeStyle = colors[1];
    ground.globalAlpha = .18;
    ground.beginPath();
    for (let i = -12; i <= 12; i++) {
      ground.moveTo(center + i * 8, horizon);
      ground.lineTo(center + i * fieldWidth * .13, fieldHeight + overscan);
    }
    for (let i = 1; i <= 11; i++) {
      const y = horizon + (fieldHeight - horizon) * (i / 11) ** 2;
      ground.moveTo(-overscan, y);
      ground.lineTo(fieldWidth + overscan, y);
    }
    ground.stroke();
    for (let i = 1; i <= (small ? 62 : 145); i++) {
      dust.fillStyle = colors[i % colors.length];
      dust.globalAlpha = .16 + (i % 7) * .045;
      dust.beginPath();
      dust.arc(i * .618034 % 1 * fieldWidth, i * .754878 % 1 * fieldHeight, .55 + (i % 4) * .24, 0, TAU);
      dust.fill();
    }
    return [groundSurface, particleSurface];
  }

  function paintField() {
    if (!grid) return;
    const x = motionEnabled() ? tiltX : 0;
    const y = motionEnabled() ? tiltY : 0;
    const position = [x * 5, y * 4 - depth * 5, x * 17, y * 12 - depth * 16, x * 28, y * 21 - depth * 12];
    if (lastParallax && position.every((value, i) => Math.abs(value - lastParallax[i]) < .2)) return;
    lastParallax = position;
    const [gridX, gridY, dustX, dustY, lightX, lightY] = position;
    ambient.clearRect(0, 0, fieldWidth, fieldHeight);
    ambient.drawImage(grid, gridX - overscan, gridY - overscan);
    ambient.drawImage(particles, dustX - overscan, dustY - overscan);
    stage.style.setProperty("--light-x", lightX.toFixed(2) + "px");
    stage.style.setProperty("--light-y", lightY.toFixed(2) + "px");
  }

  const smoothstep = value => {
    const t = clamp(value, 0, 1);
    return t * t * (3 - 2 * t);
  };
  function stageProgress(section) {
    const top = section.getBoundingClientRect().top;
    const start = Math.min(fieldHeight * .94, top + scrollY);
    return clamp((start - top) / (fieldHeight * .72), 0, 1);
  }
  function paintStage() {
    scrollFrame = undefined;
    if (!grid || failed) return;
    try {
      updateStage();
    } catch (error) {
      reportFailure(error);
    }
  }
  // The same handoff progress drives the holograms and three layers of copy.
  function foreground(prefix, enter, exit) {
    const distance = fieldHeight * (small ? .79 : 1);
    for (const [layer, delay, arrival, departure] of copyLayers) {
      const incoming = (1 - clamp((enter - delay) / (1 - delay), 0, 1)) ** 1.5;
      const outgoing = clamp((exit - delay) / (1 - delay), 0, 1) ** 1.75;
      const offset = (incoming * arrival - outgoing * departure) * distance;
      const key = "--" + prefix + "-" + layer;
      scenes.style.setProperty(key + "-y", offset.toFixed(2) + "px");
      scenes.style.setProperty(key + "-opacity", (1 - .08 * incoming - .12 * outgoing).toFixed(3));
      scenes.style.setProperty(key + "-scale", (1 - .018 * incoming - .014 * outgoing).toFixed(4));
    }
  }

  function updateStage() {
    trackHero();
    if (rect.top > fieldHeight || focus.getBoundingClientRect().bottom <= 0) return;
    const enabled = motionEnabled();
    const fromHero = enabled ? stageProgress(about) : 0;
    const fromAbout = enabled ? stageProgress(focus) : 0;
    first = smoothstep(fromHero);
    second = smoothstep(fromAbout);
    depth = enabled ? clamp(-rect.top / fieldHeight, 0, 1) : 0;
    const transferring = (fromHero > 0 && fromHero < 1) || (fromAbout > 0 && fromAbout < 1);
    if (transferring !== handoff) {
      handoff = transferring;
      scenes.classList.toggle("is-transferring", handoff);
      scenes.dispatchEvent(new Event("siits:handoff", { bubbles: true }));
    }
    foreground("hero", 1, fromHero);
    foreground("about", enabled ? fromHero : 1, fromAbout);
    foreground("focus", enabled ? fromAbout : 1, 0);
    updateDrag();
    for (const [name, value] of Object.entries({
      "headset-shift": Math.min(Math.max(0, -rect.top) * .62, fieldHeight * .27) * smoothstep(first * 7) + "px",
      "network-shift": ((1 - first) * 25 - second * fieldHeight * (small ? .26 : .12)) * Number(enabled) + "px",
      "figure-shift": (1 - second) * (small ? 13 : 28) * Number(enabled) + "px",
      "orbit-alpha": 1 - Math.sin(first * Math.PI) * .34 - second * .62,
      "focus-alpha": 1 - Math.sin(second * Math.PI) * .32
    })) scenes.style.setProperty("--" + name, value);
    // Keep moving copy out of the translucent sticky navigation during a handoff.
    const navEdge = enabled || reduced.matches ? navigation?.getBoundingClientRect().bottom || 0 : 0;
    const cutoffs = movingText.map(layer => navEdge ? Math.max(0, navEdge - layer.getBoundingClientRect().top) : 0);
    movingText.forEach((layer, i) => layer.style.setProperty("--nav-cutoff", cutoffs[i] ? cutoffs[i] + 2 + "px" : "0px"));
    canvasRect = canvas.getBoundingClientRect();
    canvas.style.opacity = String(1 - smoothstep(first * 1.17));
    paintField();
    draw();
  }
  function scheduleStage() {
    if (!failed && scrollFrame === undefined) scrollFrame = requestAnimationFrame(paintStage);
  }

  function draw() {
    if (!width || !height || !fieldWidth || !fieldHeight) return;
    const still = !motionEnabled();
    const t = still ? 1.8 : age;
    const influence = still ? 0 : 1 - smoothstep(first * 4);
    const yaw = .47 + first * .94 + (Math.sin(t * .53) * .085 + tiltX * .31 + drag.yaw) * influence;
    const pitch = -.34 + first * .31 + (tiltY * .20 + drag.pitch) * influence;
    ctx.clearRect(0, 0, width, height);
    if (first >= 1) return;
    const float = (Math.sin(t * 1.13) * 4 + tiltY * 21) * influence;
    lamp.x = pointer.x + rect.left - canvasRect.left;
    lamp.y = pointer.y + rect.top - canvasRect.top;
    lamp.strength = pointer.strength * influence * .43;
    lamp.pulse = Math.max(0, 1 - (age - pulse.time) / .58) * influence * .19;
    const project = headsetProjector(width, height, yaw, pitch, float - first * height * .095 - depth * 18,
      tiltX * 34 * influence - first * width * .11, 1 - depth * .10 - first * .12);
    paintHeadset(ctx, geometry, colors, project,
      t, influence ? lamp : null, clamp(Math.cos(yaw) * 1.5, 0, 1));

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
    const unitY = clamp(((pointer.y + rect.top) / fieldHeight) * 2 - 1, -1, 1);
    tiltY += (unitY * hover - tiltY) * smooth;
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
      paintField();
      if (!handoff && first < 1) draw();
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
  function updateDrag() {
    const available = motionEnabled() && first === 0;
    if (!available) finishDrag();
    handle.hidden = !available;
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
    updateDrag();
    toggle.hidden = reduced.matches;
    toggle.textContent = enabled ? "Pause Animation" : "Play Animation";
  }
  function trackHero() {
    rect = hero.getBoundingClientRect();
    canvasRect = canvas.getBoundingClientRect();
  }
  function resize() {
    trackHero();
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    fieldWidth = backdrop.clientWidth;
    fieldHeight = backdrop.clientHeight;
    small = fieldWidth <= 650;
    geometry = model(small || lowPower ? 24 : 36);
    const ratio = Math.min(devicePixelRatio, small ? 1.25 : lowPower ? 1.35 : 1.65);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    backdrop.width = fieldWidth;
    backdrop.height = fieldHeight;
    lastParallax = undefined;
    if (fieldWidth && fieldHeight) [grid, particles] = makeField();
    paintStage();
    if (width && height) visual.classList.add("is-ready");
  }
  const sizeObserver = new ResizeObserver(() => {
    if (failed) return;
    try {
      resize();
    } catch (error) {
      reportFailure(error);
    }
  });
  sizeObserver.observe(visual);
  sizeObserver.observe(backdrop);
  new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    sync();
  }).observe(hero);
  function updatePointer(event) {
    if (!rect || !motionEnabled() || event.pointerType === "touch" || !hoverPointer.matches) return;
    const x = clamp(event.clientX - rect.left, 0, rect.width);
    const y = clamp(event.clientY - rect.top, 0, rect.height);
    if (pointer.strength < .025) { pointer.x = x; pointer.y = y; }
    pointer.goalX = x;
    pointer.goalY = y;
    pointer.inside = true;
  }
  hero.addEventListener("pointermove", event => {
    updatePointer(event);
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
  window.addEventListener("scroll", scheduleStage, { passive: true });
  toggle.addEventListener("click", () => {
    playback = motionEnabled() ? "pause" : "play";
    try {
      localStorage.setItem(playbackKey, playback);
    } catch {
      // Keep the explicit choice in memory for this page.
    }
    document.dispatchEvent(new CustomEvent("siits:playback", { detail: playback }));
    scheduleStage();
    sync();
  });
  reduced.addEventListener("change", () => {
    if (failed) return;
    pointer.inside = false;
    pointer.strength = 0;
    tiltX = tiltY = 0;
    scheduleStage();
    try {
      sync();
    } catch (error) {
      reportFailure(error);
    }
  });
  document.addEventListener("visibilitychange", sync);
}

// Used to render the static fallback from the same geometry.
export function paintStill(ctx, width, height, colors) {
  paintHeadset(ctx, model(36), colors, headsetProjector(width, height, .47, -.34), 1.8);
}
