"use strict";
const proposalDialog = document.getElementById("proposal-dialog");
function setMessage(form, message, error = false) {
  const output = form.querySelector(".form-message");
  output.classList.toggle("error", error);
  output.textContent = message;
  output.setAttribute("tabindex", "-1");
}
function connectForm(id, collection) {
  const form = document.getElementById(id);
  form.addEventListener("input", event => {
    event.target.setCustomValidity?.("");
    setMessage(form, "");
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    for (const field of form.querySelectorAll("[required]:not([type=file])")) {
      const minimum = field.minLength > 0 ? field.minLength : 1;
      field.setCustomValidity(field.value.trim().length >= minimum ? "" : `Enter at least ${minimum} non-blank characters.`);
    }
    if (!form.reportValidity()) return;
    const button = form.querySelector('[type="submit"]');
    const label = button.textContent;
    form.setAttribute("aria-busy", "true");
    setMessage(form, "Submitting. Please wait for confirmation.");
    button.disabled = true;
    button.textContent = "Saving...";
    try {
      if (window.location.protocol === "file:") {
        throw new Error("Open http://localhost:8000 to submit. Start the site with Start Conference.cmd. Your entries are still here.");
      }
      const data = new FormData(form);
      const pdf = data.get("pdf");
      if (pdf && pdf.size > 10 * 1024 * 1024) throw new Error("Choose a PDF of 10 MB or smaller.");
      const isPoster = collection === "proposals";
      const response = isPoster
        ? await submitPoster(data)
        : await fetch("/api/rsvps", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(data)) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.saved || !result.reference) {
        throw new Error(result.error || "The server could not confirm your submission. Your entries are still here.");
      }
      form.reset();
      setMessage(form, `${isPoster ? "Poster submission" : "RSVP"} received. Your reference number is ${result.reference}.`);
      form.querySelector(".form-message").focus();
    } catch (error) {
      setMessage(form, error instanceof TypeError
        ? "Cannot reach the submission server. Try again in a moment. Your entries are still here."
        : error.message, true);
    } finally {
      form.removeAttribute("aria-busy");
      button.disabled = false;
      button.textContent = label;
    }
  });
}
document.querySelector('[data-dialog="proposal"]').addEventListener("click", () => proposalDialog.showModal());
proposalDialog.querySelectorAll(".close-button").forEach(button =>
  button.addEventListener("click", () => proposalDialog.close()));
proposalDialog.addEventListener("close", () => { document.body.style.overflow = ""; });
proposalDialog.addEventListener("toggle", () => { document.body.style.overflow = proposalDialog.open ? "hidden" : ""; });

connectForm("registration-form", "rsvps");
connectForm("proposal-form", "proposals");

const proposalForm = document.getElementById("proposal-form");
function updateProposalProgress() {
  const fields = [...proposalForm.querySelectorAll("[required]")];
  const completed = fields.filter(field => field.value.trim() && field.checkValidity()).length;
  document.getElementById("proposal-progress").value = completed;
  document.getElementById("proposal-progress-label").textContent = `${completed} of ${fields.length}`;
}
proposalForm.addEventListener("input", updateProposalProgress);
proposalForm.addEventListener("reset", () => setTimeout(updateProposalProgress, 0));

const mapLocations = {
  venue: {query:"Watt Family Innovation Center, 405 South Palmetto Boulevard, Clemson, SC 29631", label:"Venue Location", title:"Map of Watt Family Innovation Center at Clemson University"},
  parking: {query:"West Library Parking Lot Clemson University", label:"West Library Parking Lot · Metered Option", title:"Map search for West Library Parking Lot at Clemson University"}
};
document.querySelectorAll("[data-map-location]").forEach(button => {
  button.addEventListener("click", () => {
    const location = mapLocations[button.dataset.mapLocation];
    const frame = document.getElementById("venue-map-frame");
    frame.src = `https://www.google.com/maps?q=${encodeURIComponent(location.query)}&t=m&z=17&output=embed`;
    frame.title = location.title;
    document.getElementById("map-view-label").textContent = location.label;
    document.querySelectorAll("[data-map-location]").forEach(item => item.setAttribute("aria-pressed", String(item === button)));
  });
});



function submitPoster(data) {
  const progress = document.getElementById("poster-upload");
  progress.hidden = false;
  progress.removeAttribute("value");
  const request = new XMLHttpRequest();
  return new Promise((resolve, reject) => {
    request.open("POST", "/api/proposals");
    request.timeout = 60000;
    request.upload.onprogress = event => {
      if (!event.lengthComputable) return;
      progress.max = event.total;
      progress.value = event.loaded;
    };
    request.onload = () => resolve(new Response(request.responseText, { status: request.status }));
    request.onerror = request.ontimeout = () => reject(new TypeError("Upload unavailable"));
    request.send(data);
  }).finally(() => { progress.hidden = true; });
}

const header = document.querySelector(".site-header");
const immersiveScenes = document.querySelector(".immersive-scenes");
const menu = document.querySelector(".menu-toggle");
const navigation = header.querySelector("nav");
navigation.id = "main-navigation";
menu.setAttribute("aria-controls", navigation.id);
menu.hidden = false;
function closeMenu() {
  menu.setAttribute("aria-expanded", "false");
  navigation.querySelector("details").open = false;
}
menu.addEventListener("click", () => {
  if (menu.getAttribute("aria-expanded") === "true") closeMenu();
  else menu.setAttribute("aria-expanded", "true");
});
navigation.addEventListener("click", event => {
  if (event.target.closest("a")) closeMenu();
});
header.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  const mobileOpen = menu.getAttribute("aria-expanded") === "true";
  const dropdown = navigation.querySelector("details[open]");
  closeMenu();
  if (mobileOpen) menu.focus();
  else dropdown?.querySelector("summary").focus();
});
const sectionLinks = [...navigation.querySelectorAll('a[href^="#"]')];
const navSections = sectionLinks.map(link => document.getElementById(link.hash.slice(1))).filter(Boolean);
navSections.sort((a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
function updateActiveSection() {
  let active = navSections[0];
  for (const section of navSections) {
    if (section.getBoundingClientRect().top <= 119) active = section;
  }
  for (const link of sectionLinks) {
    if (link.hash === "#" + active.id) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}
if ("IntersectionObserver" in window) {
  const sections = new IntersectionObserver(updateActiveSection, { rootMargin: "-118px 0px 0px" });
  navSections.forEach(section => sections.observe(section));
}
function updateHeader() {
  const immersiveEnd = immersiveScenes.getBoundingClientRect().bottom;
  const headerBottom = header.getBoundingClientRect().bottom;
  const lightSection = immersiveEnd <= headerBottom;
  header.classList.toggle("scrolled", lightSection);
  header.classList.toggle("in-immersive", !lightSection && scrollY >= headerBottom);
  const distance = document.documentElement.scrollHeight - window.innerHeight;
  header.style.setProperty("--reading", String(distance > 0 ? Math.min(1, scrollY / distance) : 0));
  if (!("IntersectionObserver" in window)) updateActiveSection();
}
let headerFrame;
window.addEventListener("scroll", () => {
  if (headerFrame !== undefined) return;
  headerFrame = requestAnimationFrame(() => { headerFrame = undefined; updateHeader(); });
}, { passive: true });
window.addEventListener("resize", updateHeader);
if ("ResizeObserver" in window) {
  const headerLayout = new ResizeObserver(updateHeader);
  headerLayout.observe(immersiveScenes);
  headerLayout.observe(header);
}
updateHeader();
updateActiveSection();
for (const link of document.querySelectorAll('a[href^="#"]')) {
  link.addEventListener("click", () => {
    const section = document.querySelector(link.hash);
    if (section instanceof HTMLDetailsElement) section.open = true;
  });
}

async function refreshAvailability() {
  const response = await fetch("/api/availability", { cache: "no-store" });
  if (!response.ok) return;
  const availability = await response.json();
  const format = value => new Intl.DateTimeFormat("en-US", {
    dateStyle: "long", timeZone: "UTC"
  }).format(new Date(value + "T00:00:00Z"));
  for (const time of document.querySelectorAll("[data-date]")) {
    const value = availability[time.dataset.date];
    if (!value) continue;
    time.dateTime = value;
    time.textContent = format(value);
  }
  if (availability.posterDeadline) {
    document.querySelector("[data-deadline]").textContent = format(availability.posterDeadline);
  }
  document.getElementById("registration-form").hidden = !availability.registration;
  document.querySelector('[data-dialog="proposal"]').hidden = !availability.posters;
  document.getElementById("registration-availability").textContent = availability.registration
    ? "Complete the form to send your RSVP to the organizing team."
    : "Registration is closed. The planned opening date is " + format(availability.registrationOpen) + ".";
  document.getElementById("poster-availability").textContent = availability.posters
    ? "Poster submissions are open." : "Poster submissions are closed.";
}
if (!document.body.hasAttribute("data-static-preview") && new URL("./", document.baseURI).pathname === "/") {
  refreshAvailability().catch(() => {});
}

const mesh = document.getElementById("hero-mesh");
if (mesh && "IntersectionObserver" in window && "ResizeObserver" in window) {
  const observer = new IntersectionObserver(entries => {
    if (!entries[0].isIntersecting) return;
    observer.disconnect();
    import("./hero-mesh.mjs")
      .then(module => module.mount(mesh))
      .catch(error => console.error("Could not initialize the SIITS hero animation:", error));
  });
  observer.observe(mesh.closest(".immersive-scenes"));
}

for (const panel of document.querySelectorAll("[data-choices]")) {
  const options = [...panel.querySelectorAll("[data-choice]")];
  const figures = panel.querySelectorAll("[data-figure]");
  const orbits = panel.querySelectorAll("[data-orbit]");
  const network = panel.querySelector(".network-map");
  const figure = panel.querySelector(".focus-figure");
  const controls = panel.querySelector(".focus-controls");
  const buttons = panel.querySelectorAll("[data-focus-step]");
  const media = network || figure;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const notes = panel.querySelector(".choice-notes");
  const cycleDuration = 5000;
  let cycleTimer, cycleDeadline, remaining = cycleDuration;
  let pointerOver = false;
  let activeIndex = 0;
  let hovered = null;
  let visible = false;
  let paused = false;
  try { paused = localStorage.getItem("siits.hero.playback") === "pause"; } catch { /* Keep browser motion settings. */ }

  function highlightOrbit() {
    orbits.forEach(path => path.classList.toggle("is-active",
      path.dataset.orbit === (hovered || options[activeIndex].dataset.choice)));
  }
  function select(index, automatic = false) {
    if (network) notes.setAttribute("aria-live", automatic ? "off" : "polite");
    activeIndex = Math.min(options.length - 1, Math.max(0, index));
    const id = options[activeIndex].dataset.choice;
    for (const option of options) {
      const active = option.dataset.choice === id;
      const note = document.getElementById(option.dataset.choice);
      option.setAttribute("aria-pressed", String(active));
      note.setAttribute("aria-hidden", String(!active));
      note.classList.toggle("is-current", active);
    }
    figures.forEach(shape => shape.classList.toggle("is-current", shape.dataset.figure === id));
    if (controls) {
      controls.querySelector(".focus-index").textContent =
        String(activeIndex + 1).padStart(2, "0") + " / " + String(options.length).padStart(2, "0");
      buttons[0].disabled = activeIndex === 0;
      buttons[1].disabled = activeIndex === options.length - 1;
    }
    highlightOrbit();
    if (network) {
      clearTimeout(cycleTimer);
      cycleTimer = undefined;
      remaining = cycleDuration;
      syncCycle();
    }
  }
  options.forEach((option, index) => {
    option.setAttribute("aria-controls", option.dataset.choice);
    option.addEventListener("click", () => select(index));
    if (network) {
      for (const [event, value] of [["pointerenter", option.dataset.choice], ["pointerleave", null],
        ["focus", option.dataset.choice], ["blur", null]]) {
        option.addEventListener(event, () => { hovered = value; highlightOrbit(); });
      }
    }
  });
  panel.addEventListener("keydown", event => {
    if (!event.target.closest("button") || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    select(event.key === "Home" ? 0 : event.key === "End" ? options.length - 1
      : activeIndex + (event.key === "ArrowLeft" ? -1 : 1));
    options[activeIndex].focus();
  });
  buttons.forEach(button => button.addEventListener("click", () => {
    select(activeIndex + Number(button.dataset.focusStep));
    if (button.disabled) options[activeIndex].focus();
  }));
  if (figure) {
    let touch;
    figure.addEventListener("touchstart", event => {
      touch = event.touches.length === 1 ? event.touches[0] : null;
    }, {passive:true});
    figure.addEventListener("touchend", event => {
      if (!touch) return;
      const dx = event.changedTouches[0].clientX - touch.clientX;
      const dy = event.changedTouches[0].clientY - touch.clientY;
      touch = null;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.5) select(activeIndex + (dx < 0 ? 1 : -1));
    }, {passive:true});
    figure.addEventListener("touchcancel", () => { touch = null; });
    controls.hidden = false;
  }
  const svg = network?.querySelector("svg");
  if (svg) {
    const ring = svg.querySelector("#orbit-ring");
    const x = ring.cx.baseVal.value, y = ring.cy.baseVal.value, radius = ring.r.baseVal.value;
    for (const path of orbits) {
      const [, , bendX, bendY, nodeX, nodeY] = path.getAttribute("d").match(/-?\d+(?:\.\d+)?/g).map(Number);
      const dx = bendX - x, dy = bendY - y;
      const scale = radius / Math.hypot(dx, dy);
      path.setAttribute("d", `M${x + dx * scale} ${y + dy * scale} Q${bendX} ${bendY} ${nodeX} ${nodeY}`);
    }
  }
  const scene = panel.closest(".immersive-scenes");
  const transferring = () => scene?.classList.contains("is-transferring");
  function clearParallax() {
    media.style.removeProperty("--media-x");
    media.style.removeProperty("--media-y");
  }
  function syncCycle() {
    if (!network) return;
    const canCycle = visible && !document.hidden && !motion.matches && !paused
      && !pointerOver && !panel.querySelector(":focus-visible");
    if (canCycle && cycleTimer === undefined) {
      cycleDeadline = performance.now() + remaining;
      cycleTimer = setTimeout(() => {
        cycleTimer = undefined;
        select((activeIndex + 1) % options.length, true);
      }, remaining);
    } else if (!canCycle && cycleTimer !== undefined) {
      clearTimeout(cycleTimer);
      cycleTimer = undefined;
      remaining = Math.max(0, cycleDeadline - performance.now());
    }
  }
  function syncMotion() {
    const active = visible && !document.hidden && !motion.matches && !paused;
    if (active && !transferring()) svg?.unpauseAnimations?.();
    else { svg?.pauseAnimations?.(); clearParallax(); }
    panel.classList.toggle("choice-motion-paused", !active);
  }
  function syncVisibilityAndPlayback() {
    syncMotion();
    syncCycle();
  }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio > 0;
      syncVisibilityAndPlayback();
    }, { threshold: Number.EPSILON }).observe(media);
  }
  media.addEventListener("pointermove", event => {
    if (!visible || motion.matches || paused || transferring() || event.pointerType !== "mouse") return;
    const box = media.getBoundingClientRect();
    media.style.setProperty("--media-x", ((event.clientX - box.left) / box.width - .5) * 13 + "px");
    media.style.setProperty("--media-y", ((event.clientY - box.top) / box.height - .5) * 11 + "px");
  }, {passive:true});
  media.addEventListener("pointerleave", clearParallax);
  if (network) {
    panel.addEventListener("pointerenter", event => {
      if (event.pointerType === "touch") return;
      pointerOver = true;
      syncCycle();
    });
    panel.addEventListener("pointerleave", () => { pointerOver = false; syncCycle(); });
    panel.addEventListener("focusin", syncCycle);
    panel.addEventListener("focusout", () => queueMicrotask(syncCycle));
    panel.addEventListener("keydown", syncCycle);
  }
  scene?.addEventListener("siits:handoff", syncMotion);
  motion.addEventListener("change", syncVisibilityAndPlayback);
  document.addEventListener("visibilitychange", syncVisibilityAndPlayback);
  document.addEventListener("siits:playback", event => { paused = event.detail === "pause"; syncVisibilityAndPlayback(); });
  select(0);
  panel.classList.add("choices-ready");
  syncMotion();
}

const posterFile = proposalForm.elements.pdf;
const postDrop = document.getElementById("poster-drop");
const postFileStatus = document.getElementById("poster-file-status");
function showPosterFile() {
  const file = posterFile.files[0];
  const error = !file ? "" : !/\.pdf$/i.test(file.name) || (file.type && file.type !== "application/pdf")
    ? "Choose a PDF file." : file.size > 10 * 1024 * 1024 ? "Choose a PDF of 10 MB or smaller." : "";
  posterFile.setCustomValidity(error);
  postFileStatus.textContent = error || (file ? file.name + " selected." : "");
  if (error) posterFile.setAttribute("aria-invalid", "true");
  else posterFile.removeAttribute("aria-invalid");
}
posterFile.addEventListener("change", showPosterFile);
proposalForm.addEventListener("reset", () => setTimeout(showPosterFile, 0));
if ("DataTransfer" in window) {
  postDrop.hidden = false;
  postDrop.addEventListener("dragover", event => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    postDrop.classList.add("is-over");
  });
  postDrop.addEventListener("dragleave", () => postDrop.classList.remove("is-over"));
  postDrop.addEventListener("drop", event => {
    event.preventDefault();
    postDrop.classList.remove("is-over");
    if (event.dataTransfer.files.length !== 1) {
      postFileStatus.textContent = "Drop one PDF at a time.";
      return;
    }
    posterFile.files = event.dataTransfer.files;
    setMessage(proposalForm, "");
    updateProposalProgress();
    showPosterFile();
  });
}

const rsvp = document.getElementById("registration-form");
const requiredRsvp = [...rsvp.querySelectorAll("[required]")];
const rsvpProgress = document.createElement("progress");
rsvpProgress.max = requiredRsvp.length;
rsvpProgress.setAttribute("aria-label", "Required registration fields completed");
rsvp.querySelector("h3").after(rsvpProgress);
function updateRsvpProgress() {
  rsvpProgress.value = requiredRsvp.filter(field => field.value.trim() && field.validity.valid).length;
}
rsvp.addEventListener("input", updateRsvpProgress);
rsvp.addEventListener("reset", () => setTimeout(updateRsvpProgress, 0));
updateRsvpProgress();

function enableFooterField(canvas) {
  const context = canvas.getContext("2d");
  if (!context || !("IntersectionObserver" in window)) return;
  const footer = canvas.parentElement;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let playback = null;
  try { playback = localStorage.getItem("siits.hero.playback"); } catch { /* Use browser motion preferences. */ }
  const motionAllowed = () => !motion.matches && playback !== "pause";
  const palette = getComputedStyle(footer);
  const blue = palette.getPropertyValue("--wire-mid").trim();
  const cyan = palette.getPropertyValue("--wire-highlight").trim();
  const particles = Array.from({length:18}, (_, i) => ({
    u: ((i + 1) * .618034) % 1, v: ((i + 1) * .754878) % 1, x:0, y:0
  }));
  let width = 0, height = 0, visible = false, frame, previous, time = 0;
  let targetX = 0, targetY = 0, x = 0, y = 0, strength = 0, inside = false;
  function draw(now) {
    const delta = previous === undefined ? 0 : Math.min((now - previous) / 1000, .05);
    previous = now;
    time += delta;
    const ease = 1 - Math.exp(-delta * 6);
    x += (targetX - x) * ease;
    y += (targetY - y) * ease;
    strength += ((inside ? 1 : 0) - strength) * ease;
    context.clearRect(0, 0, width, height);
    if (strength > .01) {
      const glow = context.createRadialGradient(x,y,0,x,y,160);
      glow.addColorStop(0, cyan + "25");
      glow.addColorStop(1, "transparent");
      context.globalAlpha = strength;
      context.fillStyle = glow;
      context.fillRect(x-160,y-160,320,320);
    }
    const count = width < 650 ? 9 : particles.length;
    for (let i = 0; i < count; i++) {
      const point = particles[i];
      point.x = (point.u + Math.sin(time * .18 + i) * .019) * width;
      point.y = (point.v + Math.cos(time * .21 + i) * .037) * height;
      context.globalAlpha = .19;
      context.fillStyle = blue;
      context.fillRect(point.x, point.y, 1.5, 1.5);
      for (let j = 0; j < i; j++) {
        const other = particles[j];
        const distance = Math.hypot(point.x-other.x, point.y-other.y);
        if (distance >= 97) continue;
        context.globalAlpha = (1 - distance / 97) * .16;
        context.strokeStyle = blue;
        context.beginPath();
        context.moveTo(point.x, point.y);
        context.lineTo(other.x, other.y);
        context.stroke();
      }
    }
    context.globalAlpha = 1;
    frame = requestAnimationFrame(draw);
  }
  function sync() {
    if (visible && !document.hidden && motionAllowed() && width && height) {
      if (frame === undefined) frame = requestAnimationFrame(draw);
    } else {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = previous = undefined;
      if (!motionAllowed()) context.clearRect(0,0,width,height);
    }
  }
  new ResizeObserver(() => {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const scale = Math.min(devicePixelRatio, 1.25);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.setTransform(scale,0,0,scale,0,0);
    sync();
  }).observe(footer);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(footer);
  footer.addEventListener("pointermove", event => {
    if (event.pointerType === "touch" || !motionAllowed()) return;
    const bounds = canvas.getBoundingClientRect();
    targetX = event.clientX - bounds.left;
    targetY = event.clientY - bounds.top;
    if (!inside && strength < .02) { x = targetX; y = targetY; }
    inside = true;
  }, {passive:true});
  footer.addEventListener("pointerleave", () => { inside = false; });
  document.addEventListener("visibilitychange", sync);
  motion.addEventListener("change", sync);
  document.addEventListener("siits:playback", event => { playback = event.detail; sync(); });
}
if ("IntersectionObserver" in window && "ResizeObserver" in window) {
  const footerCanvas = document.querySelector(".footer-field");
  const footerObserver = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    footerObserver.disconnect();
    enableFooterField(footerCanvas);
  });
  footerObserver.observe(footerCanvas);
}

function enablePortraitGallery(gallery) {
  const track = gallery.querySelector(".portrait-track");
  const profiles = Array.from(track.children);
  const controls = gallery.querySelector(".portrait-controls");
  const playback = controls.querySelector("[data-portrait-playback]");
  const progress = gallery.querySelector(".portrait-progress");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const speed = 30;
  let sitePaused = false;
  let paused = false, visible = false;
  let count = 0, step = 0, width = 0, cardWidth = 0;
  let first = 0, offset = 0;
  let frame, previousTime, slide, drag;
  try { sitePaused = localStorage.getItem("siits.hero.playback") === "pause"; }
  catch { /* Follow the browser motion setting when storage is blocked. */ }

  const wrapIndex = index => (index + profiles.length) % profiles.length;
  const canMove = () => profiles.length > count && step > 0;
  const motionAllowed = () => !motion.matches && !sitePaused;
  const canAutoplay = () => !paused && !gallery.contains(document.activeElement);

  function move(distance) {
    const focused = document.activeElement;
    offset += distance;
    // The list always has a spare real card. Move a card to the opposite
    // end once it clears the viewport and carry over the exact remainder.
    while (offset >= step) {
      track.append(track.firstElementChild);
      first = wrapIndex(first + 1);
      offset -= step;
    }
    while (offset < 0) {
      track.prepend(track.lastElementChild);
      first = wrapIndex(first - 1);
      offset += step;
    }
    track.style.setProperty("--portrait-offset", -offset + "px");
    const position = first + 1;
    if (progress.value !== position) progress.value = position;

    for (const [index, profile] of profiles.entries()) {
      const left = wrapIndex(index - first) * step - offset;
      const hidden = left + cardWidth <= 0 || left >= width;
      if (profile.inert !== hidden) profile.inert = hidden;
    }
    if (focused !== track && track.contains(focused)) {
      if (focused.closest("[inert]")) track.focus({ preventScroll: true });
      else if (document.activeElement !== focused) focused.focus({ preventScroll: true });
    }
  }

  function syncFrame() {
    const active = canMove() && visible && !document.hidden && motionAllowed() && !drag && (slide || canAutoplay());
    if (!active) {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = previousTime = undefined;
    } else if (frame === undefined) {
      frame = requestAnimationFrame(tick);
    }
  }

  function tick(now) {
    frame = undefined;
    const elapsed = previousTime === undefined ? 0 : Math.max(0, Math.min(50, now - previousTime));
    previousTime = now;
    if (slide) {
      slide.time = Math.min(420, slide.time + elapsed);
      const distance = slide.distance * (1 - (1 - slide.time / 420) ** 3);
      move(distance - slide.moved);
      slide.moved = distance;
      if (slide.time === 420) slide = undefined;
    } else {
      move(speed * elapsed / 1000);
    }
    syncFrame();
  }

  function advance(direction) {
    if (!canMove() || drag || slide) return;
    if (motionAllowed()) slide = { time: 0, moved: 0, distance: direction * step };
    else move(direction * step);
    syncFrame();
  }

  function syncPlayback() {
    playback.disabled = motion.matches || sitePaused;
    const label = paused ? "Play Carousel" : "Pause Carousel";
    playback.setAttribute("aria-label", label);
    playback.title = label;
    playback.firstElementChild.textContent = paused ? "▶" : "Ⅱ";
    gallery.classList.toggle("motion-paused", !motionAllowed());
    if (!motionAllowed()) slide = undefined;
    syncFrame();
  }

  function layout() {
    const slots = Number(getComputedStyle(track).getPropertyValue("--portrait-count"));
    const viewport = track.getBoundingClientRect().width;
    const card = track.firstElementChild?.getBoundingClientRect();
    const adjacent = track.children[1]?.getBoundingClientRect();
    const stride = adjacent ? adjacent.left - card.left : 0;
    if (slots === count && viewport === width && stride === step) return;
    slide = undefined;
    offset = step ? offset * stride / step : 0;
    count = slots;
    width = viewport;
    step = stride;
    cardWidth = card?.width || 0;
    const looping = canMove();
    gallery.classList.toggle("is-looping", looping);
    controls.hidden = progress.hidden = !looping;
    if (looping) move(0);
    else {
      track.append(...profiles);
      profiles.forEach(profile => { profile.inert = false; });
      track.style.removeProperty("--portrait-offset");
      first = offset = 0;
    }
    syncFrame();
  }

  controls.querySelector("[data-prev]").addEventListener("click", () => advance(-1));
  controls.querySelector("[data-next]").addEventListener("click", () => advance(1));
  playback.addEventListener("click", () => { paused = !paused; syncPlayback(); });
  track.addEventListener("keydown", event => {
    if (event.target !== track || !canMove() || drag) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      advance(event.key === "ArrowLeft" ? -1 : 1);
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      slide = undefined;
      first = event.key === "Home" ? 0 : profiles.length - 1;
      track.append(...profiles.slice(first), ...profiles.slice(0, first));
      offset = 0;
      move(0);
      syncFrame();
    }
  });

  track.addEventListener("pointerdown", event => {
    if (!canMove() || drag || !event.isPrimary || event.button !== 0
      || event.target.closest("a, button, summary, input, select, textarea")) return;
    if (event.pointerType === "mouse") event.preventDefault();
    slide = undefined;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, active: false };
    track.setPointerCapture(event.pointerId);
    syncFrame();
  });
  track.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    const distance = drag.x - event.clientX;
    if (!drag.active && (Math.abs(distance) < 8 || Math.abs(distance) < Math.abs(drag.y - event.clientY))) return;
    drag.active = true;
    drag.x = event.clientX;
    track.classList.add("is-dragging");
    move(distance);
  });
  function endDrag(event) {
    if (drag?.id !== event.pointerId) return;
    drag = undefined;
    track.classList.remove("is-dragging");
    syncFrame();
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) track.addEventListener(type, endDrag);
  gallery.addEventListener("focusin", syncFrame);
  gallery.addEventListener("focusout", () => queueMicrotask(syncFrame));
  motion.addEventListener("change", syncPlayback);
  document.addEventListener("visibilitychange", syncFrame);
  document.addEventListener("siits:playback", event => {
    sitePaused = event.detail === "pause";
    syncPlayback();
  });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncFrame();
    }).observe(track);
  }
  if ("ResizeObserver" in window) new ResizeObserver(layout).observe(track);
  else window.addEventListener("resize", layout);
  progress.max = Math.max(1, profiles.length);
  layout();
  syncPlayback();
}
document.querySelectorAll("[data-portrait-gallery]").forEach(enablePortraitGallery);
