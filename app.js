"use strict";
function setMessage(form, message, error = false) {
  const output = form.querySelector(".form-message");
  output.classList.toggle("error", error);
  output.textContent = message;
  output.setAttribute("tabindex", "-1");
}
function connectRegistration() {
  const form = document.getElementById("registration-form");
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
      const response = await fetch("/api/rsvps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(data))
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.saved || !result.reference) {
        throw new Error(result.error || "The server could not confirm your submission. Your entries are still here.");
      }
      form.reset();
      setMessage(form, `RSVP received. Your reference number is ${result.reference}.`);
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
connectRegistration();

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
function updateHeaderLayout() {
  document.documentElement.style.setProperty("--footer-anchor-offset", header.offsetHeight + 16 + "px");
  updateHeader();
}
window.addEventListener("resize", updateHeaderLayout);
if ("ResizeObserver" in window) {
  const headerLayout = new ResizeObserver(updateHeaderLayout);
  headerLayout.observe(immersiveScenes);
  headerLayout.observe(header);
}
updateHeaderLayout();
updateActiveSection();
function openLinkedDetails(hash) {
  const target = document.getElementById(hash.slice(1));
  if (target instanceof HTMLDetailsElement) target.open = true;
  return target;
}
let footerScrollFrame;
function cancelFooterScroll() {
  cancelAnimationFrame(footerScrollFrame);
  footerScrollFrame = undefined;
}

function followFooterLink(link, target) {
  cancelFooterScroll();
  const answer = target instanceof HTMLDetailsElement;
  const focusTarget = answer ? target.querySelector("summary") : target;
  const finish = () => {
    if (answer) target.open = true;
    if (location.hash !== link.hash) history.pushState(null, "", link.hash);
    target.scrollIntoView({ block: "start", behavior: "instant" });
    focusTarget?.focus({ preventScroll: true });
    footerScrollFrame = undefined;
  };
  const start = scrollY;
  const margin = parseFloat(getComputedStyle(target).scrollMarginTop);
  const end = Math.max(0, Math.min(start + target.getBoundingClientRect().top - margin,
    document.documentElement.scrollHeight - innerHeight));
  const distance = end - start;
  if (reducedMotion.matches || Math.abs(distance) < 2) {
    finish();
    return;
  }
  const duration = Math.min(740, 260 + 6 * Math.sqrt(Math.abs(distance)));
  let started;
  function move(now) {
    started ??= now;
    const progress = Math.min(1, (now - started) / duration);
    if (progress === 1 || reducedMotion.matches) {
      finish();
      return;
    }
    if (answer && progress >= .7) target.open = true;
    const eased = progress * progress * (3 - 2 * progress);
    window.scrollTo({ top: start + distance * eased, behavior: "instant" });
    footerScrollFrame = requestAnimationFrame(move);
  }
  footerScrollFrame = requestAnimationFrame(move);
}

for (const event of ["wheel", "touchstart", "pointerdown", "resize"]) {
  window.addEventListener(event, cancelFooterScroll, { passive: true });
}
window.addEventListener("keydown", event => {
  if (["Tab", "Escape", "ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(event.key)) {
    cancelFooterScroll();
  }
});
window.addEventListener("hashchange", () => {
  cancelFooterScroll();
  openLinkedDetails(location.hash);
});
openLinkedDetails(location.hash);
for (const link of document.querySelectorAll('a[href^="#"]')) {
  link.addEventListener("click", event => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = document.getElementById(link.hash.slice(1));
    if (target && link.closest(".site-footer nav")) {
      event.preventDefault();
      followFooterLink(link, target);
    } else {
      openLinkedDetails(link.hash);
    }
  });
}

const posterButton = document.getElementById("poster-submit");
let posterDestination;
posterButton.addEventListener("click", () => {
  if (posterDestination) window.location.assign(posterDestination);
});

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
  posterDestination = undefined;
  if (availability.posters === true && availability.posterFormUrl) {
    try {
      const url = new URL(availability.posterFormUrl);
      if (url.protocol === "https:" && !url.username && !url.password && !url.port &&
          ["forms.office.com", "forms.microsoft.com", "forms.cloud.microsoft"].includes(url.hostname)) {
        posterDestination = url.href;
      }
    } catch { /* Keep submissions closed when the destination is invalid. */ }
  }
  posterButton.disabled = !posterDestination;
  document.getElementById("registration-availability").textContent = availability.registration
    ? "Complete the form to send your RSVP to the organizing team."
    : "Registration is closed. The planned opening date is " + format(availability.registrationOpen) + ".";
  document.getElementById("poster-availability").textContent = posterDestination
    ? "Poster submissions are open." : "Poster submissions are closed.";
}
if (!document.body.hasAttribute("data-static-preview") && new URL("./", document.baseURI).pathname === "/") {
  refreshAvailability().catch(() => {});
}

const playbackKey = "siits.hero.playback";
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let playbackChoice;
try {
  playbackChoice = localStorage.getItem(playbackKey);
} catch {
  // The control still works for this page when storage is unavailable.
}
const motionEnabled = () => playbackChoice === "play" || (playbackChoice !== "pause" && !reducedMotion.matches);
const motionToggle = document.querySelector(".motion-toggle");
function updatePlayback() {
  motionToggle.textContent = motionEnabled() ? "Pause Animation" : "Play Animation";
  document.dispatchEvent(new Event("siits:playback"));
}
motionToggle.addEventListener("click", () => {
  playbackChoice = motionEnabled() ? "pause" : "play";
  try {
    localStorage.setItem(playbackKey, playbackChoice);
  } catch {
    // The in-memory choice still applies to all sections.
  }
  updatePlayback();
});
reducedMotion.addEventListener("change", updatePlayback);
window.addEventListener("storage", event => {
  if (event.key !== playbackKey && event.key !== null) return;
  if (event.storageArea !== localStorage) return;
  playbackChoice = event.newValue;
  updatePlayback();
});

const mesh = document.getElementById("hero-mesh");
if (mesh && "IntersectionObserver" in window && "ResizeObserver" in window) {
  motionToggle.hidden = false;
  updatePlayback();
  const revision = new URL(document.currentScript.src).search;
  import("./hero-mesh.mjs" + revision)
    .then(module => module.mount(mesh, motionEnabled))
    .catch(error => console.error("Could not initialize the SIITS hero animation:", error));
}

function enableResearchNetwork(panel) {
  const story = panel.closest(".network-story");
  const map = panel.querySelector(".network-map");
  const svg = map.querySelector("svg");
  const topics = [...map.querySelectorAll("[data-choice]")].map(button => {
    const note = document.getElementById(button.dataset.choice);
    const orbit = map.querySelector('[data-orbit="' + note.id + '"]');
    return { button, note, orbit, packet: orbit.nextElementSibling };
  });
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const ease = value => {
    const t = clamp(value, 0, 1);
    return t * t * (3 - 2 * t);
  };
  const ring = svg.querySelector("#orbit-ring");
  const x = ring.cx.baseVal.value, y = ring.cy.baseVal.value, radius = ring.r.baseVal.value;
  const stacked = matchMedia("(max-width: 760px)");
  let pinned, pinTop, runway, entrance, hubLift, lastAssembly, frame, visible = false;
  let packetReady = false, packetsRunning = false;

  function syncLayout() {
    const captionHeight = Math.max(...topics.map(({ note }) => note.offsetHeight)) + 8;
    const mapHeight = map.offsetHeight;
    const viewHeight = document.documentElement.clientHeight;
    const headerEdge = header.offsetHeight + 14;
    const room = viewHeight - headerEdge - 14;
    const captionGap = clamp(Math.round(viewHeight * .024), 12, 22);
    // Include the outer orbit, label hit areas, and pointer parallax when fitting the map.
    const labelHalf = Math.max(...topics.map(({ button }) => button.offsetWidth)) / 2;
    const mapHalf = Math.max(svg.clientWidth * .51, svg.clientWidth * 162 / 470 + labelHalf) + 8;
    const scale = Math.min(1.45, (document.documentElement.clientWidth / 2 - 10) / mapHalf,
      (room - captionGap - captionHeight) / mapHeight);
    // Leave the centered diagram and all captions in reading order on very short screens.
    pinned = scale >= .72;
    const stageHeight = mapHeight * scale + captionGap + captionHeight;
    pinTop = Math.max(headerEdge, Math.round((viewHeight + headerEdge - stageHeight) / 2));
    hubLift = viewHeight / 2 - pinTop - mapHeight * scale / 2;
    entrance = pinned ? clamp(Math.round(viewHeight * (stacked.matches ? .27 : .35)), 125, 300) : 0;
    runway = clamp(Math.round(viewHeight * (stacked.matches ? .57 : .65)), 200, 560);
    story.style.setProperty("--network-pin", pinTop + "px");
    story.style.setProperty("--network-runway", entrance + runway + "px");
    story.style.setProperty("--network-entry", entrance + "px");
    panel.style.setProperty("--network-scale", scale);
    panel.style.setProperty("--network-map-margin", mapHeight * (scale - 1) / 2 + "px");
    panel.style.setProperty("--network-caption-gap", captionGap + "px");
    story.classList.toggle("is-scroll-story", pinned);
    lastAssembly = undefined;
    schedule();
  }

  function paintAssembly(progress) {
    if (progress === lastAssembly) return;
    lastAssembly = progress;
    const reveal = (start, end) => ease((progress - start) / (end - start));
    const hub = reveal(0, .28);
    const orbits = reveal(.17, .56);
    map.style.setProperty("--assembly-lift", hubLift * (1 - orbits) + "px");
    map.style.setProperty("--hub-reveal", reveal(0, .14));
    map.style.setProperty("--hub-scale", .62 + .38 * hub);
    map.style.setProperty("--hub-charge", .23 * hub * (1 - orbits));
    map.style.setProperty("--orbital-glow-scale", .46 + .54 * orbits);
    map.style.setProperty("--orbit-reveal", orbits);
    map.style.setProperty("--orbit-depth", .58 + .42 * orbits);
    map.style.setProperty("--orbit-detail", reveal(.37, .63));
    map.style.setProperty("--connection-reveal", reveal(.40, .72));
    topics.forEach(({ button }, index) => {
      const stagger = index * .035;
      const label = reveal(.55 + stagger, .73 + stagger);
      button.style.setProperty("--label-reveal", label);
      button.style.setProperty("--label-pointer", label >= .35 ? "auto" : "none");
    });
    panel.style.setProperty("--caption-reveal", reveal(.88, 1));

    const ready = progress >= .82;
    if (packetReady !== ready) {
      packetReady = ready;
      if (!ready) svg.setCurrentTime?.(0);
      syncPackets();
    }
  }

  function paint() {
    frame = undefined;
    const animate = pinned && motionEnabled();
    let position = 0;
    let assembly = 1;
    if (pinned) {
      const travel = pinTop - story.getBoundingClientRect().top;
      position = clamp((travel - entrance) / runway, 0, 1) * (topics.length - 1);
      if (animate) assembly = clamp(travel / entrance, 0, 1);
    } else {
      const line = header.offsetHeight + 24;
      topics.forEach(({ note }, index) => {
        if (note.getBoundingClientRect().top <= line) position = index;
      });
    }
    paintAssembly(assembly);
    const power = ease((assembly - .82) / .12);
    const current = Math.round(position);
    const left = Math.min(topics.length - 2, Math.floor(position));
    const blend = ease((position - left - .32) / .36);
    topics.forEach((topic, index) => {
      const active = index === current;
      if (topic.active !== active) {
        topic.button.setAttribute("aria-pressed", String(active));
        topic.orbit.classList.toggle("is-active", active);
        topic.active = active;
      }
      const hidden = pinned ? String(!active || assembly <= .88) : null;
      if (topic.hidden !== hidden) {
        if (hidden === null) topic.note.removeAttribute("aria-hidden");
        else topic.note.setAttribute("aria-hidden", hidden);
        topic.hidden = hidden;
      }
      const weight = animate ? power * (index === left ? 1 - blend : index === left + 1 ? blend : 0) : Number(active);
      const light = weight.toFixed(3);
      if (topic.light !== light) {
        for (const element of [topic.button, topic.orbit, topic.packet]) {
          element.style.setProperty("--topic-weight", light);
        }
        topic.light = light;
      }
      if (!active) return;
      // Hand the text slot to the dominant topic without layering two paragraphs.
      const opacity = (animate ? .80 + .20 * weight : 1).toFixed(3);
      if (topic.opacity !== opacity) {
        topic.note.style.setProperty("--topic-opacity", opacity);
        topic.opacity = opacity;
      }
      const offset = animate ? (index === left ? -7 * blend : 7 * (1 - blend)) : 0;
      const shift = offset.toFixed(2) + "px";
      if (topic.shift !== shift) {
        topic.note.style.setProperty("--topic-shift", shift);
        topic.shift = shift;
      }
    });
  }
  function schedule() {
    if (frame === undefined) frame = requestAnimationFrame(paint);
  }

  function jump(index, focusButton = false) {
    const topic = topics[index];
    if (pinned) {
      if (focusButton) topic.button.focus({ preventScroll: true });
      const top = scrollY + story.getBoundingClientRect().top - pinTop + entrance + runway * index / (topics.length - 1);
      window.scrollTo({ top, behavior: "instant" });
    } else {
      const top = scrollY + topic.note.getBoundingClientRect().top - header.offsetHeight - 20;
      window.scrollTo({ top, behavior: "instant" });
      topic.note.focus({ preventScroll: true });
    }
    schedule();
  }

  for (const [index, { button, note, orbit }] of topics.entries()) {
    button.setAttribute("aria-controls", note.id);
    note.tabIndex = -1;
    button.addEventListener("click", () => jump(index));
    button.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const target = event.key === "Home" ? 0 : event.key === "End" ? topics.length - 1
        : clamp(index + (event.key === "ArrowLeft" ? -1 : 1), 0, topics.length - 1);
      jump(target, true);
    });
    const [, , bendX, bendY, nodeX, nodeY] = orbit.getAttribute("d").match(/-?\d+(?:\.\d+)?/g).map(Number);
    const dx = bendX - x, dy = bendY - y;
    const scale = radius / Math.hypot(dx, dy);
    orbit.setAttribute("d", `M${x + dx * scale} ${y + dy * scale} Q${bendX} ${bendY} ${nodeX} ${nodeY}`);
  }

  function clearParallax() {
    map.style.removeProperty("--media-x");
    map.style.removeProperty("--media-y");
  }
  function syncPackets() {
    const active = visible && !document.hidden && motionEnabled() && packetReady;
    if (active === packetsRunning) return;
    packetsRunning = active;
    if (active) svg.unpauseAnimations?.();
    else svg.pauseAnimations?.();
    panel.classList.toggle("choice-motion-paused", !active);
  }
  function syncMotion() {
    if (!visible || document.hidden || !motionEnabled()) clearParallax();
    syncPackets();
    schedule();
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= .015;
      syncMotion();
    }, { threshold: .015 }).observe(map);
  } else {
    visible = true;
  }
  if ("ResizeObserver" in window) {
    const layout = new ResizeObserver(syncLayout);
    for (const { note } of topics) layout.observe(note);
    layout.observe(map);
    layout.observe(header);
  }
  window.addEventListener("resize", syncLayout);
  window.addEventListener("scroll", schedule, { passive: true });
  map.addEventListener("pointermove", event => {
    if (!visible || !motionEnabled() || event.pointerType !== "mouse") return;
    const box = map.getBoundingClientRect();
    map.style.setProperty("--media-x", ((event.clientX - box.left) / box.width - .5) * 13 + "px");
    map.style.setProperty("--media-y", ((event.clientY - box.top) / box.height - .5) * 11 + "px");
  }, { passive: true });
  map.addEventListener("pointerleave", clearParallax);
  document.addEventListener("visibilitychange", syncMotion);
  document.addEventListener("siits:playback", syncMotion);
  svg.pauseAnimations?.();
  panel.classList.add("choices-ready", "choice-motion-paused");
  syncLayout();
}

enableResearchNetwork(document.querySelector(".network"));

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

function enablePortraitGallery(gallery) {
  const track = gallery.querySelector(".portrait-track");
  const profiles = Array.from(track.children);
  const controls = gallery.querySelector(".portrait-controls");
  const playback = controls.querySelector("[data-portrait-playback]");
  const progress = gallery.querySelector(".portrait-progress");
  const speed = 30;
  let paused = false, visible = false;
  let count = 0, step = 0, width = 0, cardWidth = 0;
  let first = 0, offset = 0;
  let frame, previousTime, slide, drag;

  const wrapIndex = index => (index + profiles.length) % profiles.length;
  const canMove = () => profiles.length > count && step > 0;
  const canAutoplay = () => !paused
    && (document.activeElement === playback || !gallery.contains(document.activeElement));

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
    const active = canMove() && visible && !document.hidden && motionEnabled() && !drag && (slide || canAutoplay());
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
    if (motionEnabled()) slide = { time: 0, moved: 0, distance: direction * step };
    else move(direction * step);
    syncFrame();
  }

  function syncPlayback() {
    playback.disabled = !motionEnabled();
    const label = paused ? "Play Carousel" : "Pause Carousel";
    playback.setAttribute("aria-label", label);
    playback.title = label;
    playback.firstElementChild.textContent = paused ? "▶" : "Ⅱ";
    gallery.classList.toggle("motion-paused", !motionEnabled());
    if (!motionEnabled()) slide = undefined;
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
  document.addEventListener("visibilitychange", syncFrame);
  document.addEventListener("siits:playback", syncPlayback);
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
