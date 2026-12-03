const TAU = Math.PI * 2;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const signedPower = (n, power) => Math.sign(n) * Math.abs(n) ** power;

function model(detail) {
  const faces = [];
  const lines = [];
  const outline = (width, height, depth, curve = .14, offset = 0) =>
    Array.from({ length: detail }, (_, i) => {
      const angle = i * TAU / detail;
      const x = width * signedPower(Math.cos(angle), .80);
      const y = height * signedPower(Math.sin(angle), .74);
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

  // Bowed glass wraps into a thin alloy rim and a separate facial gasket.
  const glass = outline(1.55, .51, .80, .48, .16);
  const rim = outline(1.61, .55, .72, .46, .17);
  loft([glass, rim, outline(1.58, .53, .54, .39, .18)], 0, .29, .88);
  loft([outline(1.58, .53, .54, .39, .18), outline(1.47, .51, .28, .29, .23),
    outline(1.34, .47, .14, .20, .27)], 1, .22, .40);
  loft([outline(1.34, .47, .14, .20, .27), outline(1.30, .46, -.06, .12, .30),
    outline(1.19, .40, -.10, .08, .27)], 2, .24, .56);
  cap(glass, [0, -.035, .91], 1, .10);

  // Narrow tracking windows follow the lower edge of the glass.
  const sensors = [-1.08, -.70, .70, 1.08].map(x => {
    const z = .81 - .48 * (x / 1.55) ** 2;
    const y = .30 + .045 * Math.abs(x);
    return [[x - .05, y, z], [x + .034, y, z], [x + .06, y + .024, z],
      [x + .04, y + .049, z], [x - .05, y + .049, z], [x - .068, y + .026, z]];
  });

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
    return [1.46 * Math.cos(t), -.14 - .18 * Math.sin(t), .31 - 2.11 * Math.sin(t)];
  });
  ribbon(band, .105, .053, 2, .29);
  ribbon(band.slice(Math.floor(detail * .36), Math.ceil(detail * .64)).map(([x,y,z]) => [x,y,z-.035]),
    .20, .08, 1, .22);
  for (const side of [-1, 1]) {
    ribbon([[side * 1.53, -.14, .57], [side * 1.64, -.15, .29],
      [side * 1.54, -.17, -.17], [side * 1.45, -.19, -.64]], .18, .073, 1, .20);
  }
  return { faces, lines, visor: glass, sensors };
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
  if (front > 0) {
    const glass = geometry.visor.map(vertex);
    const top = Math.min(...glass.map(point => point[1]));
    const bottom = Math.max(...glass.map(point => point[1]));
    const sheen = ctx.createLinearGradient(0, top, 0, bottom || top + 1);
    sheen.addColorStop(0, colors[1]);
    sheen.addColorStop(.21, "#303455");
    sheen.addColorStop(.56, "#0a162d");
    sheen.addColorStop(.88, "#1c2649");
    sheen.addColorStop(1, colors[2]);
    path(glass);
    ctx.closePath();
    ctx.fillStyle = sheen;
    ctx.globalAlpha = surface * front * .91;
    ctx.fill();
    ctx.strokeStyle = colors[0];
    ctx.globalAlpha = outline * front * .78;
    ctx.lineWidth = 1.25;
    ctx.stroke();
    for (const sensor of geometry.sensors) {
      path(sensor.map(vertex));
      ctx.closePath();
      ctx.fillStyle = "#081426";
      ctx.globalAlpha = surface * front;
      ctx.fill();
      ctx.strokeStyle = colors[1];
      ctx.globalAlpha = surface * front * .66;
      ctx.lineWidth = .85;
      ctx.stroke();
    }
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
  const scenes = hero.closest(".immersive-scenes");
  const about = scenes.querySelector("#about");
  const focus = scenes.querySelector("#research");
  const navigation = document.querySelector(".site-header");
  const movingText = [...scenes.querySelectorAll(".hero-kicker, .hero-copy h1, .hero-intro, .editorial > div, .choice-notes, .focus-header h2")];
  const backdrop = scenes.querySelector(".hero-atmosphere");
  const ctx = canvas.getContext("2d");
  const ambient = backdrop.getContext("2d");
  if (!ctx || !ambient) throw new Error("Hero canvas 2D context is unavailable.");
  const palette = getComputedStyle(visual);
  const colors = ["highlight", "mid", "shadow"].map(key => palette.getPropertyValue("--wire-" + key).trim());
  const toggle = hero.querySelector(".motion-toggle");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const lowPower = (navigator.hardwareConcurrency || 4) <= 4;
  const pointer = { x: 0, y: 0, goalX: 0, goalY: 0, strength: 0, inside: false };
  const pulse = { time: -10 };
  const lamp = { x: 0, y: 0, strength: 0, pulse: 0 };
  const drag = { id: null, x: 0, y: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, time: 0, release: -10 };
  let width, height, fieldWidth, fieldHeight, frame, previous, geometry, rect, canvasRect;
  let small, scrollFrame, first = 0, second = 0;
  let field, handoff = false;
  const copyLayers = [
    ["heading", .00, .44, .55],
    ["description", .06, .49, .46],
    ["support", .12, .53, .36]
  ];
  let visible = false, age = 0, tiltX = 0, tiltY = 0;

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
    scenes.removeAttribute("style");
    scenes.classList.remove("is-transferring");
    scenes.dispatchEvent(new Event("siits:handoff", { bubbles: true }));
    movingText.forEach(layer => layer.style.removeProperty("--nav-cutoff"));
    handle.hidden = toggle.hidden = true;
    finishDrag();
    console.error("SIITS hero renderer failed:", error);
  }

  function makeField() {
    const surface = document.createElement("canvas");
    surface.width = backdrop.width;
    surface.height = backdrop.height;
    const ground = surface.getContext("2d");
    ground.scale(surface.width / fieldWidth, surface.height / fieldHeight);
    const horizon = fieldHeight * .48;
    const center = fieldWidth * .68;
    ground.strokeStyle = colors[1];
    ground.globalAlpha = .16;
    ground.beginPath();
    for (let i = -12; i <= 12; i++) {
      ground.moveTo(center + i * 8, horizon);
      ground.lineTo(center + i * fieldWidth * .13, fieldHeight);
    }
    for (let i = 1; i <= 11; i++) {
      const y = horizon + (fieldHeight - horizon) * (i / 11) ** 2;
      ground.moveTo(0, y);
      ground.lineTo(fieldWidth, y);
    }
    ground.stroke();
    for (let i = 1; i <= (small ? 62 : 145); i++) {
      ground.fillStyle = colors[i % colors.length];
      ground.globalAlpha = .18 + (i % 7) * .05;
      ground.beginPath();
      ground.arc(i * .618034 % 1 * fieldWidth, i * .754878 % 1 * fieldHeight, .6 + (i % 4) * .25, 0, TAU);
      ground.fill();
    }
    return surface;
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
  function projectHeadset(yaw, pitch, float = 0, offset = 0) {
    return projector(width, height, yaw, pitch, float - first * height * .11, offset - first * width * .13);
  }
  function paintStage() {
    scrollFrame = undefined;
    if (!field || failed) return;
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
    const navEdge = enabled ? navigation?.getBoundingClientRect().bottom || 0 : 0;
    const cutoffs = movingText.map(layer => navEdge ? Math.max(0, navEdge - layer.getBoundingClientRect().top) : 0);
    movingText.forEach((layer, i) => layer.style.setProperty("--nav-cutoff", cutoffs[i] ? cutoffs[i] + 2 + "px" : "0px"));
    canvasRect = canvas.getBoundingClientRect();
    ambient.clearRect(0, 0, fieldWidth, fieldHeight);
    ambient.drawImage(field, 0, 0, fieldWidth, fieldHeight);
    draw();
  }
  function scheduleStage() {
    if (!failed && scrollFrame === undefined) scrollFrame = requestAnimationFrame(paintStage);
  }

  function draw() {
    if (!width || !height || !fieldWidth || !fieldHeight) return;
    const still = !motionEnabled();
    const t = still || handoff ? 9 : age;
    const interactive = !still && !handoff;
    const yaw = .63 + first * 1.18 + (interactive ? Math.sin(t * .53) * .13 + tiltX * .52 + drag.yaw : 0);
    const pitch = -.25 + first * .44 + (interactive ? tiltY * .31 + drag.pitch : 0);
    ctx.clearRect(0, 0, width, height);
    canvas.style.opacity = String(1 - smoothstep(first * 1.17));
    const float = !interactive ? 0 : Math.sin(t * 1.13) * 6 + tiltY * 13;
    lamp.x = pointer.x + rect.left - canvasRect.left;
    lamp.y = pointer.y + rect.top - canvasRect.top;
    lamp.strength = still ? 0 : pointer.strength * .43;
    lamp.pulse = still ? 0 : Math.max(0, 1 - (age - pulse.time) / .58) * .19;
    paintHeadset(ctx, geometry, colors, projectHeadset(yaw, pitch, float, interactive ? tiltX * 19 : 0),
      t, interactive ? lamp : null, clamp(Math.cos(yaw) * 1.5, 0, 1));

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
    toggle.textContent = enabled ? "Pause animation" : "Play animation";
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
    geometry = model(small || lowPower ? 24 : 40);
    const ratio = Math.min(devicePixelRatio, small ? 1.25 : lowPower ? 1.35 : 1.65);
    for (const [element, context, w, h] of [[canvas,ctx,width,height],[backdrop,ambient,fieldWidth,fieldHeight]]) {
      element.width = Math.round(w * ratio);
      element.height = Math.round(h * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    if (fieldWidth && fieldHeight) field = makeField();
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
  paintHeadset(ctx, model(40), colors, projector(width, height, .63, -.25), 9);
}
