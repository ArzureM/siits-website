"use strict";
const proposalDialog = document.getElementById("proposal-dialog");
const adminDialog = document.getElementById("admin-dialog");

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]));
}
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
let organizerEntries = null;
let adminSession = 0;
const adminFilter = document.getElementById("admin-filter");
const adminMessage = document.getElementById("admin-message");
const reviewStatuses = ["Submitted", "Under Review", "Accepted", "Declined"];

function activeCollection() {
  return document.querySelector('[data-admin-tab][aria-selected="true"]').dataset.adminTab;
}

function updateFilters() {
  const options = activeCollection() === "proposals" ? reviewStatuses : ["Checked in", "Awaiting check-in"];
  adminFilter.replaceChildren(new Option("All statuses", ""), ...options.map(value => new Option(value)));
}

function recordStatus(record, collection) {
  return collection === "proposals" ? record.status : record.checkedIn ? "Checked in" : "Awaiting check-in";
}

function detail(label, value) {
  return value ? `<p><strong>${label}</strong><br>${escapeHTML(value)}</p>` : "";
}

function renderRecords() {
  if (!organizerEntries) return;
  const collection = activeCollection();
  const query = document.getElementById("admin-search").value.trim().toLowerCase();
  const records = organizerEntries[collection].filter(record =>
    (!adminFilter.value || recordStatus(record, collection) === adminFilter.value)
    && Object.values(record).some(value => String(value).toLowerCase().includes(query)));
  const checkedIn = organizerEntries.rsvps.filter(record => record.checkedIn).length;
  const failed = Object.values(organizerEntries).flat().filter(record =>
    [record.confirmationEmail, record.organizerEmail].some(status => status?.startsWith("Failed"))).length;
  document.getElementById("admin-count").textContent =
    `${organizerEntries.rsvps.length} RSVPs, ${checkedIn} checked in · ${organizerEntries.proposals.length} posters · ${failed} records with email failures · ${records.length} shown`;
  const poster = collection === "proposals";
  document.getElementById(`${collection}-panel`).innerHTML = records.length
    ? `<div class="records-wrapper"><table class="records-table"><thead><tr><th scope="col">${poster ? "Title / presenters" : "Attendee"}</th><th scope="col">Contact</th><th scope="col">Status</th><th scope="col">Details</th></tr></thead>
       <tbody>${records.map(record => `<tr><td><strong>${escapeHTML(record.title || record.name)}</strong>${record.presenter ? `<br>${escapeHTML(record.presenter)}` : ""}</td>
       <td>${escapeHTML(record.email)}<br>${escapeHTML(record.organization)}</td><td>${poster
         ? `<select data-review="${record.id}" aria-label="Review status for ${escapeHTML(record.title)}">${reviewStatuses.map(status => `<option${status === record.status ? " selected" : ""}>${status}</option>`).join("")}</select>`
         : `<button type="button" class="button button-secondary" data-checkin="${record.id}">${record.checkedIn ? "Undo check-in" : "Check in"}</button>`}</td>
       <td><details><summary>View details</summary>
       ${detail("Reference", record.reference)}${detail("Received", new Date(record.createdAt).toLocaleString())}
       ${detail("Attendee type", record.attendeeType)}${detail("Topic", record.topic)}${detail("Abstract", record.abstract)}
       ${detail("Access / equipment needs", record.needs)}
       ${detail("Confirmation email", record.confirmationEmail)}${detail("Organizer notification", record.organizerEmail)}
       ${poster ? record.hasPdf ? `<button type="button" class="button button-secondary" data-pdf="${record.id}">Download PDF</button>` : "<p>No PDF on file.</p>" : ""}
       </details></td></tr>`).join("")}</tbody></table></div>`
    : '<p class="empty-message">No matching submissions.</p>';
}

async function renderAdmin() {
  const message = document.getElementById("admin-message");
  const session = ++adminSession;
  message.textContent = "Loading submissions…";
  try {
    if (location.protocol === "file:") {
      throw new Error("Open http://localhost:8000 to use Organizer access.");
    }
    const response = await fetch("/api/entries", { headers: adminHeaders() }).catch(() => {
      throw new Error("Cannot reach the submission server. Open http://localhost:8000.");
    });
    if (response.status === 401 || response.status === 429) {
      const failure = await response.json().catch(() => ({}));
      throw new Error(failure.error || "The server rejected the organizer key.");
    }
    const data = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(data?.rsvps) || !Array.isArray(data?.proposals)) {
      throw new Error("This page cannot reach the organizer API. Open http://localhost:8000.");
    }
    if (!adminDialog.open || session !== adminSession) return;
    organizerEntries = data;
    document.getElementById("export-workbook").disabled = false;
    document.getElementById("admin-tools").hidden = false;
    renderRecords();
    message.textContent = "Submissions loaded.";
  } catch (error) {
    if (!adminDialog.open || session !== adminSession) return;
    document.getElementById("export-workbook").disabled = true;
    organizerEntries = null;
    document.getElementById("admin-tools").hidden = true;
    message.textContent = error.message;
    for (const collection of ["proposals", "rsvps"]) document.getElementById(`${collection}-panel`).textContent = "";
  }
}
document.getElementById("admin-search").addEventListener("input", renderRecords);
adminFilter.addEventListener("change", renderRecords);
updateFilters();

document.querySelectorAll("[data-dialog]").forEach(button => button.addEventListener("click", () => {
  const dialog = button.dataset.dialog === "admin" ? adminDialog : proposalDialog;

  dialog.showModal();
}));
document.querySelectorAll("dialog").forEach(dialog => {
  dialog.querySelectorAll(".close-button").forEach(button => button.addEventListener("click", () => dialog.close()));
  dialog.addEventListener("close", () => { document.body.style.overflow = ""; });
  dialog.addEventListener("toggle", () => { document.body.style.overflow = dialog.open ? "hidden" : ""; });
});
const tabs = [...document.querySelectorAll("[data-admin-tab]")];
function selectTab(selected) {
  tabs.forEach(tab => {
    const active = tab === selected;
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
    document.getElementById(`${tab.dataset.adminTab}-panel`).hidden = !active;
  });
  updateFilters();
  renderRecords();
}
tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", event => {
    let next;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") next = tabs[(index + 1) % tabs.length];
    if (event.key === "Home") next = tabs[0];
    if (event.key === "End") next = tabs[tabs.length - 1];
    if (next) { event.preventDefault(); selectTab(next); next.focus(); }
  });
});
connectForm("registration-form", "rsvps");
connectForm("proposal-form", "proposals");

function adminHeaders() {
  return { Authorization: `Bearer ${document.getElementById("admin-key").value.trim()}` };
}
document.getElementById("admin-login").addEventListener("submit", event => {
  event.preventDefault(); renderAdmin();
});
async function download(path, filename) {
  const session = adminSession;
  try {
    const response = await fetch(path, { headers: adminHeaders() });
    if (!response.ok) throw new Error("Download failed");
    const blob = await response.blob();
    if (!adminDialog.open || session !== adminSession) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    adminMessage.textContent = "Download ready.";
  } catch {
    if (adminDialog.open && session === adminSession) adminMessage.textContent = "Could not download the file.";
  }
}

async function updateRecord(collection, id, change, control) {
  const session = adminSession;
  control.disabled = true;
  try {
    const response = await fetch(`/api/entries/${collection}/${id}`, {
      method: "PATCH",
      headers: { ...adminHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(change)
    });
    if (!response.ok) throw new Error("Update failed");
    const record = await response.json();
    if (!adminDialog.open || session !== adminSession) return;
    const index = organizerEntries[collection].findIndex(item => item.id === id);
    organizerEntries[collection][index] = record;
    adminMessage.textContent = `${record.reference} updated.`;
  } catch {
    if (adminDialog.open && session === adminSession) adminMessage.textContent = "Could not update the submission.";
  } finally {
    if (adminDialog.open && session === adminSession) renderRecords();
  }
}

document.getElementById("export-workbook").addEventListener("click", () =>
  download("/api/export.xlsx", "SIITS-submissions.xlsx"));
document.getElementById("export-csv").addEventListener("click", () => {
  const collection = activeCollection();
  download(`/api/export/${collection}.csv`, `SIITS-${collection}.csv`);
});
adminDialog.addEventListener("change", event => {
  const id = Number(event.target.dataset.review);
  if (id) updateRecord("proposals", id, { status: event.target.value }, event.target);
});
adminDialog.addEventListener("click", event => {
  const { pdf, checkin } = event.target.dataset;
  if (pdf) download(`/api/posters/${pdf}/pdf`, `SIITS-poster-${pdf}.pdf`);
  if (checkin) {
    const record = organizerEntries.rsvps.find(item => item.id === Number(checkin));
    updateRecord("rsvps", record.id, { checkedIn: !record.checkedIn }, event.target);
  }
});
adminDialog.addEventListener("close", () => {
  adminSession++;
  adminFilter.value = "";
  organizerEntries = null;
  document.getElementById("export-workbook").disabled = true;
  document.getElementById("admin-tools").hidden = true;
  document.getElementById("admin-search").value = "";
  document.getElementById("admin-key").value = "";
  document.getElementById("admin-message").textContent = "";
  for (const name of ["proposals", "rsvps"]) document.getElementById(`${name}-panel`).textContent = "";
});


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
  venue: {query:"Watt Family Innovation Center, 405 South Palmetto Boulevard, Clemson, SC 29631", label:"Venue location", title:"Map of Watt Family Innovation Center at Clemson University"},
  parking: {query:"West Library Parking Lot Clemson University", label:"West Library Parking Lot · metered option", title:"Map search for West Library Parking Lot at Clemson University"}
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
  header.classList.toggle("scrolled", immersiveEnd <= headerBottom);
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
if (!document.body.hasAttribute("data-static-preview")) {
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
      if (network) note.setAttribute("aria-hidden", String(!active));
      else note.hidden = !active;
      note.classList.toggle("is-current", active);
    }
    figures.forEach(shape => {
      const active = shape.dataset.figure === id;
      shape.style.display = active ? "" : "none";
      shape.classList.toggle("is-current", active);
    });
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
    figure.hidden = false;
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
  const controls = gallery.querySelector(".portrait-controls");
  const previous = controls.querySelector("[data-prev]");
  const next = controls.querySelector("[data-next]");
  const progress = gallery.querySelector(".portrait-progress");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = false;
  try { paused = localStorage.getItem("siits.hero.playback") === "pause"; }
  catch { /* Follow the browser motion setting when storage is blocked. */ }
  gallery.classList.toggle("motion-paused", paused);
  document.addEventListener("siits:playback", event => {
    paused = event.detail === "pause";
    gallery.classList.toggle("motion-paused", paused);
  });

  const limit = () => Math.max(0, track.scrollWidth - track.clientWidth);
  function update() {
    const max = limit();
    previous.disabled = track.scrollLeft <= 2;
    next.disabled = track.scrollLeft >= max - 2;
    controls.hidden = progress.hidden = max <= 2;
    progress.value = max ? Math.max(0, Math.min(1, track.scrollLeft / max)) : 0;
  }
  function stops() {
    const first = track.firstElementChild?.offsetLeft || 0;
    const max = limit();
    return [...new Set([0, ...Array.from(track.children, item => Math.min(max, item.offsetLeft - first)), max])];
  }
  function scrollTo(left) {
    track.scrollTo({ left, behavior: motion.matches || paused ? "instant" : "smooth" });
  }
  function advance(direction) {
    const position = track.scrollLeft;
    const points = stops();
    if (direction < 0) points.reverse();
    const target = points.find(point => (point - position) * direction > 2);
    if (target !== undefined) scrollTo(target);
  }
  previous.addEventListener("click", () => advance(-1));
  next.addEventListener("click", () => advance(1));
  track.addEventListener("keydown", event => {
    if (event.target !== track) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      advance(event.key === "ArrowLeft" ? -1 : 1);
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      scrollTo(event.key === "Home" ? 0 : limit());
    }
  });

  let drag;
  track.addEventListener("pointerdown", event => {
    if (event.pointerType !== "mouse" || event.button !== 0 || !limit()
      || event.target.closest("a, button, summary, input")) return;
    drag = { id: event.pointerId, x: event.clientX, left: track.scrollLeft, active: false };
  });
  track.addEventListener("pointermove", event => {
    if (!drag || drag.id !== event.pointerId) return;
    if (!(event.buttons & 1)) { drag = undefined; return; }
    const distance = event.clientX - drag.x;
    if (!drag.active && Math.abs(distance) < 7) return;
    if (!drag.active) {
      drag.active = true;
      track.setPointerCapture(event.pointerId);
      track.classList.add("is-dragging");
    }
    track.scrollLeft = drag.left - distance;
  });
  function endDrag(event) {
    if (!drag || drag.id !== event.pointerId) return;
    const active = drag.active;
    drag = undefined;
    if (!active) return;
    const position = track.scrollLeft;
    const destination = stops().reduce((best, point) =>
      Math.abs(point - position) < Math.abs(best - position) ? point : best, 0);
    track.classList.remove("is-dragging");
    scrollTo(destination);
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) track.addEventListener(type, endDrag);
  track.addEventListener("pointerleave", () => { if (drag && !drag.active) drag = undefined; });
  track.addEventListener("scroll", update, { passive: true });
  if ("ResizeObserver" in window) new ResizeObserver(update).observe(track);
  else window.addEventListener("resize", update);
  gallery.classList.add("is-ready");
  update();
}
document.querySelectorAll("[data-portrait-gallery]").forEach(enablePortraitGallery);
