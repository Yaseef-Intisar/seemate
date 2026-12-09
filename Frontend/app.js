const app = document.querySelector("#app");
const toast = document.querySelector("#toast");
const STORAGE_KEY = "seemate.frontend.prototype.v1";
const API_BASE = location.protocol === "file:" || location.port === "5500" || location.port === "5501" ? "http://localhost:8080" : "";
const READ_ALOUD_KEY = "seemate.readAloud";
const mediaByRequest = new Map();


async function api(path, data = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });
  } catch (error) {
    throw new Error("Can't reach the SeeMate server. Please check that it is running.");
  }
  const result = await response.json();
  if (!result.success) throw new Error(result.error);
  return result;
}

async function shrinkPhoto(file) {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return blob || file;
  } catch (error) {
    return file;
  }
}

async function uploadMedia(media) {
  const body = media.kind === "photo" ? await shrinkPhoto(media.file) : media.file;
  let response;
  try {
    response = await fetch(`${API_BASE}/api/upload?kind=${media.kind}`, {
      method: "POST",
      headers: { "Content-Type": body.type || (media.kind === "photo" ? "image/jpeg" : "video/mp4") },
      body
    });
  } catch (error) {
    throw new Error("Can't reach the SeeMate server. Please check that it is running.");
  }
  const result = await response.json();
  if (!result.success) throw new Error(result.error);
  return result.file;
}

function fromServer(serverRequest) {
  const kind = serverRequest.type;
  mediaByRequest.set(serverRequest.id, serverRequest.media.map(name => ({
    name,
    kind,
    url: `${API_BASE}/media/${encodeURIComponent(name)}`
  })));
  const description = serverRequest.description;
  return {
    id: serverRequest.id,
    type: kind,
    title: description.length > 58 ? `${description.slice(0, 55)}...` : description,
    description,
    user: serverRequest.userName,
    userId: serverRequest.userId,
    initials: serverRequest.userName.split(" ").map(part => part[0]).join("").slice(0, 2).toUpperCase(),
    date: new Date(serverRequest.createdAt).toLocaleDateString(),
    createdAt: serverRequest.createdAt,
    status: serverRequest.status === "OPEN" ? "waiting" : "ended",
    aiDescription: serverRequest.aiDescription || "",
    replies: serverRequest.answers.map(answer => ({
      author: answer.volunteerName.split(" ")[0],
      volunteerId: answer.volunteerId,
      message: answer.text,
      date: new Date(answer.createdAt).toLocaleDateString()
    })),
    mediaNames: serverRequest.media
  };
}

function replaceRequest(updated) {
  state.requests = state.requests.map(request => request.id === updated.id ? updated : request);
}

let requestsLoaded = false;
async function refreshRequests() {
  if (!state.role || !state.profiles[state.role] || ["welcome", "roles", "auth"].includes(state.page)) return;
  let result;
  try {
    result = await api("/api/requests/list");
  } catch (error) {
    return;
  }
  const fresh = result.requests.map(fromServer);
  const myId = profileFor().userId;
  if (requestsLoaded) {
    fresh.forEach(request => {
      const old = requestById(request.id);
      if (!old && state.role === "volunteer" && request.status === "waiting") {
        addNotification("volunteer", `${request.user} sent a ${request.type} request.`, request.id);
      }
      if (old && state.role === "vi" && request.userId === myId && request.replies.length > old.replies.length) {
        const latest = request.replies[request.replies.length - 1];
        addNotification("vi", `${latest.author} answered your ${request.type} request.`, request.id);
        autoSpeak(`${latest.author} answered your ${request.type} request. ${latest.author} says: ${latest.message}`);
      }
    });
  }
  requestsLoaded = true;
  const oldServerRequests = state.requests.filter(request => request.type !== "video-call");
  const changed = JSON.stringify(fresh) !== JSON.stringify(oldServerRequests);
  state.requests = [...fresh, ...state.requests.filter(request => request.type === "video-call")];
  persist();
  if (changed && ["v-home", "v-history", "vi-history", "vi-answers", "profile"].includes(state.page)) render();
  else renderNotificationBar();
}

const demoRequests = [
  {
    id: "demo-photo-1",
    type: "photo",
    title: "Help me identify what's in this photo",
    description: "Could someone describe the objects in this photo?",
    user: "Ari Rivers",
    initials: "AR",
    date: "3 Dec 2026",
    status: "waiting",
    replies: [
      { author: "Ari", volunteerId: "ari.rivers", message: "There are two objects on the table, including a book.", date: "Today" },
      { author: "Morgan", message: "The larger object is beside the window.", date: "Today" }
    ]
  },
  {
    id: "demo-video-1",
    type: "video",
    title: "Can you describe the room around me?",
    description: "I would like a quick description of what is in front of me.",
    user: "Morgan Lee",
    initials: "ML",
    date: "Today",
    status: "waiting",
    replies: []
  },
  {
    id: "demo-call-1",
    type: "video-call",
    title: "Video call request",
    description: "The user is waiting for a volunteer to join.",
    user: "Ari R.",
    userId: "ari.rivers",
    initials: "AR",
    date: "3 Dec 2026",
    status: "waiting",
    replies: []
  }
];

function readStoredData() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return {
      requests: Array.isArray(saved.requests) && saved.requests.length ? saved.requests : demoRequests,
      profiles: saved.profiles && typeof saved.profiles === "object" ? saved.profiles : {},
      notifications: Array.isArray(saved.notifications) ? saved.notifications : []
    };
  } catch (error) {
    console.warn("SeeMate saved data could not be read.", error);
    return { requests: demoRequests, profiles: {}, notifications: [] };
  }
}

const stored = readStoredData();
const state = {
  page: "welcome",
  role: "",
  authMode: "register",
  authName: "",
  authId: "",
  authEmail: "",
  authPasswordMismatch: false,
  authPasswordRequirementError: false,
  historyType: "media",
  historyReturnPage: "",
  requests: stored.requests,
  profiles: stored.profiles,
  notifications: stored.notifications,
  activeRequestId: "",
  captureKind: "photo",
  draftMedia: [],
  callName: "",
  callConnected: false,
  callMuted: false,
  callSpeaker: true,
  callCamera: false,
  guidelineRequired: false,
  guidelineReturn: "v-home"
};

let toastTimer;
let recognition;
let recognitionTarget;
const soundedNotifications = new Set();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      requests: state.requests,
      profiles: state.profiles,
      notifications: state.notifications
    }));
  } catch (error) {
    console.warn("SeeMate changes could not be saved in this browser.", error);
    showToast("Changes are available for this visit but could not be saved.");
  }
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;"
  })[character]);
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3000);
}

function readAloudOn() {
  return localStorage.getItem(READ_ALOUD_KEY) !== "off";
}

function speak(text, interrupt = true) {
  if (!("speechSynthesis" in window)) {
    showToast("Reading aloud is not supported in this browser.");
    return;
  }
  if (interrupt) window.speechSynthesis.cancel();
  const words = new SpeechSynthesisUtterance(text);
  words.lang = navigator.language || "en-US";
  words.rate = 0.95;
  window.speechSynthesis.speak(words);
}

function autoSpeak(text) {
  if (state.role === "vi" && readAloudOn() && "speechSynthesis" in window) speak(text, false);
}

function unlockSpeech() {
  if ("speechSynthesis" in window) window.speechSynthesis.speak(new SpeechSynthesisUtterance(""));
}

function readAloudButton(text, label) {
  return `<button class="btn small read-aloud" type="button" data-action="read-aloud" data-text="${escapeHtml(text)}" aria-label="${escapeHtml(label)}"><span aria-hidden="true">🔊</span> Read aloud</button>`;
}

function requestSpeech(request) {
  const ending = /[.!?]$/.test(request.description) ? " " : ". ";
  let text = `Your ${request.type} request: ${request.description}${ending}`;
  if (request.aiDescription) text += `SeeMate AI says: ${request.aiDescription} `;
  if (!request.replies.length) return `${text}No volunteer answers yet.`;
  text += request.replies.length === 1 ? "1 volunteer answer. " : `${request.replies.length} volunteer answers. `;
  return text + request.replies.map(reply => `${reply.author} says: ${reply.message}`).join(" ");
}

function validPassword(password) {
  return password.length >= 6 && /[a-z]/i.test(password) && /\d/.test(password);
}

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function createPasswordSalt() {
  const salt = new Uint8Array(16);
  window.crypto.getRandomValues(salt);
  return Array.from(salt, byte => byte.toString(16).padStart(2, "0")).join("");
}

async function passwordDigest(password, salt) {
  const key = await window.crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const saltBytes = Uint8Array.from(salt.match(/.{2}/g), byte => parseInt(byte, 16));
  const digest = await window.crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt: saltBytes,
    iterations: 100000,
    hash: "SHA-256"
  }, key, 256);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function legacyPasswordDigest(password) {
  const digest = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(password));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function verifyStoredPassword(password, profile) {
  const digest = profile.passwordSalt
    ? await passwordDigest(password, profile.passwordSalt)
    : await legacyPasswordDigest(password);
  return digest === profile.passwordHash;
}

function playNotificationSound() {
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) {
    console.warn("SeeMate notification sounds are not supported in this browser.");
    return;
  }
  try {
    const context = new AudioContextConstructor();
    const oscillator = context.createOscillator();
    const volume = context.createGain();
    const now = context.currentTime;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(880, now);
    oscillator.frequency.exponentialRampToValueAtTime(660, now + 0.16);
    volume.gain.setValueAtTime(0.0001, now);
    volume.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    oscillator.connect(volume);
    volume.connect(context.destination);
    oscillator.addEventListener("ended", () => context.close(), { once: true });
    oscillator.start(now);
    oscillator.stop(now + 0.25);
  } catch (error) {
    console.warn("SeeMate notification sound could not be played.", error);
  }
}

function addNotification(role, message, requestId) {
  state.notifications.unshift({
    id: `notification-${Date.now()}-${state.notifications.length}`,
    role,
    message,
    requestId,
    read: false
  });
  state.notifications.length = Math.min(state.notifications.length, 50);
}

function renderNotificationBar() {
  app.querySelector(".notification-bar")?.remove();
  const latest = state.notifications.find(notification => notification.role === state.role && !notification.read);
  if (!latest) return;
  if (!soundedNotifications.has(latest.id)) {
    soundedNotifications.add(latest.id);
    playNotificationSound();
  }
  const count = state.notifications.filter(notification => notification.role === state.role && !notification.read).length;
  app.insertAdjacentHTML("beforeend", `<button class="notification-bar" type="button" data-action="open-notification" data-id="${escapeHtml(latest.id)}">
    <span class="notification-mark" aria-hidden="true">!</span>
    <span class="notification-copy"><strong>${count === 1 ? "New notification" : `${count} new notifications`}</strong><span>${escapeHtml(latest.message)}</span></span>
    <span class="notification-arrow" aria-hidden="true">${navIcon("chevron-right")}</span>
  </button>`);
}

function profileFor(role = state.role) {
  return state.profiles[role] || {
    name: role === "volunteer" ? "Ari Rivers" : "Morgan Lee",
    userId: role === "volunteer" ? "ari.rivers" : "morgan.lee",
    email: role === "volunteer" ? "ari.rivers@example.com" : "morgan.lee@example.com"
  };
}

function eyeMark() {
  return `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z"></path>
    <path class="logo-heart" d="M12 15.1 9.4 12.7a1.7 1.7 0 0 1 2.6-2.2 1.7 1.7 0 0 1 2.6 2.2L12 15.1Z"></path>
  </svg>`;
}

function brand() {
  return `<div class="brand"><span>SeeMate</span></div>`;
}

function navIcon(name) {
  const paths = {
    photo: `<rect x="3" y="4" width="18" height="16" rx="2"></rect><circle cx="8.5" cy="9" r="1.5"></circle><path d="m21 15-5-5L5 20"></path>`,
    video: `<rect x="3" y="6" width="13" height="12" rx="2"></rect><path d="m16 10 5-3v10l-5-3"></path>`,
    profile: `<circle cx="12" cy="8" r="3.3"></circle><path d="M5 21v-1.4a7 7 0 0 1 14 0V21"></path>`,
    home: `<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"></path>`,
    history: `<circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3.5 2"></path>`,
    microphone: `<rect x="9" y="3" width="6" height="12" rx="3"></rect><path d="M5 11a7 7 0 0 0 14 0M12 18v3m-4 0h8"></path>`,
    edit: `<path d="m4 16.5-.8 4.3 4.3-.8L19 8.5 15.5 5 4 16.5Z"></path><path d="m13.8 6.7 3.5 3.5"></path>`,
    speaker: `<path d="M4 10v4h4l5 4V6l-5 4H4Z"></path><path d="M17 9a5 5 0 0 1 0 6m2-8a8 8 0 0 1 0 10"></path>`,
    "speaker-off": `<path d="M4 10v4h4l5 4V6l-5 4H4Z"></path><path d="m17 9 5 6m0-6-5 6"></path>`,
    switch: `<path d="M4 8h4l2-2h4l2 2h4a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z"></path><circle cx="12" cy="13" r="3"></circle><path d="m7 3-2 2 2 2m10 10 2 2-2 2"></path>`,
    phone: `<path d="M5 4 8 3l3 5-2 2a14 14 0 0 0 5 5l2-2 5 3-1 3c-.3 1-1.3 1.5-2.3 1.3A19 19 0 0 1 3.7 6.3C3.5 5.3 4 4.3 5 4Z"></path>`,
    mute: `<rect x="9" y="3" width="6" height="12" rx="3"></rect><path d="M5 11a7 7 0 0 0 12 4.9M12 18v3m-4 0h8M4 4l16 16"></path>`,
    "chevron-left": `<path d="m15 18-6-6 6-6"></path>`,
    "chevron-right": `<path d="m9 18 6-6-6-6"></path>`
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`;
}

function topbar(title, backAction = "back") {
  if (title === "Home") {
    return `<header class="topbar"><button class="back-link" type="button" data-action="navigate" data-page="${backAction}"><span class="back-icon" aria-hidden="true">${navIcon("chevron-left")}</span><span>Home</span></button></header>`;
  }
  const action = backAction === "back"
    ? `data-action="back"`
    : `data-action="navigate" data-page="${backAction}"`;
  return `<header class="breadcrumb">
    <button type="button" class="breadcrumb-brand" ${action}>SeeMate</button>
    <span aria-hidden="true" class="breadcrumb-separator">${navIcon("chevron-right")}</span>
    <strong>${escapeHtml(title)}</strong>
  </header>`;
}

function voiceAssistant(label = "Hold for voice assistant") {
  return `<button class="voice-assistant" type="button" data-action="voice-assistant" aria-label="${escapeHtml(label)}">${escapeHtml(label)}</button>`;
}

function viVoiceAssistant() {
  return state.role === "vi" ? `<div class="vi-assistant-dock">${voiceAssistant()}</div>` : "";
}

function passwordToggle(inputId) {
  return `<button class="password-toggle" type="button" data-action="toggle-password" data-target="${inputId}" aria-label="Show password" aria-pressed="false">${passwordIcon(false)}</button>`;
}

function passwordIcon(visible) {
  const slash = visible ? `<path d="m3 3 18 18"></path>` : "";
  return `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z"></path>
    <circle cx="12" cy="12" r="2.5"></circle>${slash}
  </svg>`;
}

function bottomNav(active, role) {
  const items = role === "volunteer"
    ? [
      ["v-home", "photo", "Picture requests"],
      ["v-calls", "video", "Video calls"],
      ["profile", "profile", "Profile"]
    ]
    : [
      ["vi-home", "home", "Home"],
      ["vi-history", "history", "My requests"],
      ["profile", "profile", "Profile"]
    ];
  return `<nav class="bottom-nav" aria-label="Main navigation">
    ${items.map(([page, icon, label]) => `<button type="button" data-action="navigate" data-page="${page}" class="${active === page ? "active" : ""}" aria-label="${label}" aria-current="${active === page ? "page" : "false"}">
      <span class="nav-icon">${navIcon(icon)}</span><span class="nav-label">${label}</span>
    </button>`).join("")}
  </nav>`;
}

function mediaArt(kind = "photo", extra = "") {
  const label = kind === "video" ? "Video preview" : "Photo preview";
  return `<div class="media-art ${kind === "video" ? "video-art" : "photo-art"} ${extra}" role="img" aria-label="${label}">
    <span class="media-art-icon">${navIcon(kind === "video" ? "video" : "photo")}</span><span class="media-art-label">${label}</span>
  </div>`;
}

function aiDescriptionCard(request, title) {
  if (!request.aiDescription) return "";
  return `<h2 class="section-title">${escapeHtml(title)}</h2>
    ${commentCard({ author: "SeeMate AI", message: request.aiDescription, date: request.date })}`;
}

function commentCard(reply) {
  const author = reply.author || "SeeMate user";
  const initials = author.split(/\s+/).map(part => part[0]).join("").slice(0, 2).toUpperCase();
  const label = `${escapeHtml(author)}${reply.kind === "voice" ? " · Voice message" : ""}`;
  return `<article class="comment">
    <div class="comment-header"><div class="avatar comment-avatar" aria-hidden="true">${escapeHtml(initials)}</div><div class="comment-author"><strong>${label}</strong><small class="muted">${escapeHtml(reply.date || "Today")}</small></div></div>
    <p>${escapeHtml(reply.message)}</p>
    ${state.role === "vi" && !reply.quiet ? readAloudButton(`${author} says: ${reply.message}`, `Read aloud the message from ${author}`) : ""}
  </article>`;
}

function requestPreview(request, detailed = false) {
  const media = mediaByRequest.get(request.id) || [];
  if (!media.length) return mediaArt(request.type, detailed ? "detail-media" : "");
  const items = media.map((item, index) => {
    const preview = item.url
      ? item.kind === "video"
        ? `<video class="${detailed ? "" : "request-preview-video"}" src="${escapeHtml(item.url)}" ${detailed ? "controls" : "muted"} playsinline aria-label="Request video ${index + 1}"></video>`
        : `<img class="${detailed ? "" : "request-preview-image"}" src="${escapeHtml(item.url)}" alt="Photo attached to request ${index + 1}">`
      : mediaArt(item.kind);
    return detailed ? `<div class="media-item">${preview}</div>` : preview;
  }).join("");
  return detailed ? `<div class="media-list">${items}</div>` : items;
}

function requestById(id) {
  return state.requests.find(request => request.id === id);
}

function requestCard(request, compact = false) {
  return `<article class="request-card" role="button" tabindex="0" data-action="open-request" data-id="${escapeHtml(request.id)}" aria-label="Open request: ${escapeHtml(request.title)}">
    ${requestPreview(request)}
    <div class="request-card-content">
      <div class="row"><span class="tag">${request.type === "video" ? "VIDEO REQUEST" : "PICTURE REQUEST"}</span><span class="muted">${escapeHtml(request.date || "Today")}</span></div>
      <h3>${escapeHtml(request.title)}</h3>
      ${compact ? "" : `<p>${escapeHtml(request.description)}</p>`}
      <div class="request-meta"><span>${escapeHtml(request.user || "SeeMate user")}</span><span>${request.replies.length} helped</span></div>
    </div>
  </article>`;
}

function historyPeriod(request) {
  const dateLabel = String(request.date || "").toLowerCase();
  if (dateLabel === "today") return "Today";
  if (dateLabel === "yesterday") return "Yesterday";

  const date = request.createdAt ? new Date(request.createdAt) : new Date(request.date);
  if (Number.isNaN(date.getTime())) return "Older";
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const requestDay = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const daysAgo = Math.floor((today - requestDay) / 86400000);
  if (daysAgo <= 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  if (daysAgo <= 7) return "Previous 7 days";
  if (daysAgo <= 30) return "Previous 30 days";
  return "Older";
}

function historyEntry(request) {
  if (request.type !== "video-call") return requestCard(request, true);
  return `<article class="call-card stack history-call-card">
    <div class="row"><div class="row"><div class="avatar">${escapeHtml(request.initials || "SM")}</div><strong>${escapeHtml(request.user || "SeeMate user")}</strong></div><span class="tag">ENDED</span></div>
    <h3>${escapeHtml(request.title || "Video call request")}</h3>
    <div class="row muted"><span>${escapeHtml(request.date || "Today")}</span><span>Call ended</span></div>
  </article>`;
}

function historyBackBar() {
  const previousPage = state.historyReturnPage || (state.role === "volunteer" ? "v-home" : "vi-home");
  const label = previousPage === "profile" ? "Profile" : "Home";
  return `<header class="topbar"><button class="back-link" type="button" data-action="navigate" data-page="${previousPage}"><span class="back-icon" aria-hidden="true">${navIcon("chevron-left")}</span><span>${label}</span></button></header>`;
}

function renderHistory(role) {
  const isVolunteer = role === "volunteer";
  const showCalls = state.historyType === "calls";
  const profile = profileFor(isVolunteer ? "volunteer" : "vi");
  const requests = state.requests.filter(request => {
    const matchesType = showCalls
      ? request.type === "video-call"
      : request.type === "photo" || request.type === "video";
    return matchesType && (isVolunteer || request.userId === profile.userId);
  });
  const periods = ["Today", "Yesterday", "Previous 7 days", "Previous 30 days", "Older"];
  const grouped = periods.map(period => {
    const entries = requests.filter(request => historyPeriod(request) === period);
    return entries.length
      ? `<section class="history-group"><h2 class="eyebrow">${period}</h2><div class="stack">${entries.map(historyEntry).join("")}</div></section>`
      : "";
  }).join("");
  app.className = isVolunteer ? "app-shell" : "app-shell vi-nav-shell";
  app.innerHTML = `<section class="screen">
    ${historyBackBar()}
    <h1>${showCalls ? "Video call requests" : "Picture requests"}</h1>
    <div class="history-tabs" role="group" aria-label="Request history type">
      <button class="${showCalls ? "" : "active"}" type="button" data-action="history-type" data-type="media" aria-pressed="${!showCalls}">Picture requests</button>
      <button class="${showCalls ? "active" : ""}" type="button" data-action="history-type" data-type="calls" aria-pressed="${showCalls}">Video call requests</button>
    </div>
    <div class="history-list">${grouped || `<div class="empty-state">There is no ${showCalls ? "video call" : "picture"} request history yet.</div>`}</div>
  </section>${isVolunteer ? bottomNav("profile", "volunteer") : `${viVoiceAssistant()}${bottomNav("profile", "vi")}`}`;
}

function renderWelcome() {
  app.className = "app-shell auth-shell";
  app.innerHTML = `<section class="screen welcome-screen">
    <div class="welcome-logo" aria-hidden="true">${eyeMark()}</div>
    <div class="brand">SeeMate</div>
    <p class="muted">Yours eyes, Our helping hands.</p>
    <button class="btn full" type="button" data-action="get-started">Get started</button>
  </section>`;
}

function renderRoleSelect() {
  app.className = "app-shell auth-shell";
  app.innerHTML = `<section class="screen stack role-select-screen">
    <div class="role-intro"><h1>Choose your role</h1><p class="muted">Select how you would like to use SeeMate.</p></div>
    <button class="role-card role-choice volunteer" type="button" data-action="choose-role" data-role="volunteer">Volunteer</button>
    <button class="role-card role-choice vi" type="button" data-action="choose-role" data-role="vi">Visually impaired user</button>
    ${voiceAssistant("Voice assistant")}
  </section>`;
}

function renderAuth() {
  app.className = state.role === "vi" ? "app-shell auth-shell vi-auth-shell" : "app-shell auth-shell";
  const isRegister = state.authMode === "register";
  app.innerHTML = `<section class="screen">
    <button class="auth-change-role" type="button" data-action="roles"><span class="auth-back-icon" aria-hidden="true">${navIcon("chevron-left")}</span><span>Change role</span></button>
    <div class="auth-card">
      <div class="auth-intro">${isRegister ? "" : `<div class="auth-logo"><span class="brand-mark">${eyeMark()}</span><span>SeeMate</span></div>`}<h1>${isRegister ? "Create an account" : "Welcome back!"}</h1>
      <p class="muted">${isRegister ? "Join our community and get connected." : "Log in to continue."}</p></div>
      <form class="stack" data-form="auth">
        ${isRegister ? `<div class="field"><label for="auth-userid">User ID</label><input id="auth-userid" name="userId" autocomplete="username" placeholder="Create a user ID" required value="${escapeHtml(state.authId)}"></div>
          <div class="field"><label for="auth-name">Full name</label><input id="auth-name" name="name" autocomplete="name" placeholder="Enter your full name" required value="${escapeHtml(state.authName)}"></div>` : ""}
        <div class="field"><label for="auth-email">${isRegister ? "Email address" : "Email or username"}</label><input id="auth-email" name="email" autocomplete="username" type="${isRegister ? "email" : "text"}" placeholder="${isRegister ? "name@example.com" : "Enter your email or username"}" required value="${escapeHtml(state.authEmail)}"></div>
        <div class="field"><label for="auth-password">Password</label><div class="password-input-wrap"><input id="auth-password" name="password" type="password" autocomplete="${isRegister ? "new-password" : "current-password"}" placeholder="${isRegister ? "Create a password" : "Enter your password"}" required ${isRegister ? `aria-describedby="auth-password-requirements-error"` : ""}>${passwordToggle("auth-password")}</div>${isRegister ? `<span class="field-error" id="auth-password-requirements-error" role="alert" ${state.authPasswordRequirementError ? "" : "hidden"}>Password must be at least 6 characters and contain both letters and numbers.</span>` : ""}</div>
        ${isRegister ? `<div class="field"><label for="auth-confirm">Confirm password</label><div class="password-input-wrap"><input id="auth-confirm" name="confirm" type="password" autocomplete="new-password" placeholder="Confirm your password" required aria-describedby="auth-password-error">${passwordToggle("auth-confirm")}</div><span class="field-error" id="auth-password-error" role="alert" ${state.authPasswordMismatch ? "" : "hidden"}>Make sure enter same password</span></div>` : ""}
        <button class="btn full" type="submit">${isRegister ? "Register" : "Log in"}</button>
      </form>
      <p class="muted" style="margin:20px 0 4px;text-align:center">${isRegister ? "Already have an account?" : "Don't have an account?"}</p>
      <div style="text-align:center"><button class="inline-link" type="button" data-action="switch-auth">${isRegister ? "Log in" : "Create an account"}</button></div>
    </div>
  </section>${viVoiceAssistant()}`;
}

function renderVolunteerHome() {
  const allRequests = state.requests.filter(request => request.type === "photo" || request.type === "video");
  const requests = allRequests.filter(request => request.status !== "ended");
  const volunteerId = profileFor("volunteer").userId;
  const helped = allRequests.reduce((sum, request) => sum + request.replies.filter(reply => reply.volunteerId === volunteerId).length, 0);
  app.className = "app-shell";
  app.innerHTML = `<section class="screen">
    ${topbar("Picture Request", "v-home")}
    <div class="stats-grid">
      <div class="stat-card"><span>You helped</span><strong>${helped}</strong></div>
      <button class="stat-card gold history-action" type="button" data-action="open-history" data-type="media"><span>View your</span><strong>History</strong></button>
    </div>
    <h2 class="section-title">Requests waiting for help</h2>
    <div class="stack request-feed">${requests.length ? requests.map(request => requestCard(request)).join("") : `<div class="empty-state">There are no requests right now. Check back soon.</div>`}</div>
  </section>${bottomNav("v-home", "volunteer")}`;
}

function renderVolunteerHistory() {
  renderHistory("volunteer");
}

function renderVolunteerRequest() {
  const request = requestById(state.activeRequestId);
  if (!request) {
    state.page = "v-home";
    return render();
  }
  app.className = "app-shell";
  app.innerHTML = `<section class="screen">
    ${topbar("Home", "v-home")}
    ${requestPreview(request, true)}
    <div class="row" style="margin:16px 0 5px"><span class="tag">${request.type === "video" ? "VIDEO REQUEST" : "PICTURE REQUEST"}</span><span class="muted">${escapeHtml(request.date || "Today")}</span></div>
    <p class="muted request-description">${escapeHtml(request.description)}</p>
    <div class="row muted" style="margin:16px 0"><span>${escapeHtml(request.user || "SeeMate user")}</span><span>${request.replies.length} helped</span></div>
    ${aiDescriptionCard(request, "AI's first look (please check it)")}
    <h2 class="section-title">Volunteer comments</h2>
    <div class="stack" id="comments">${request.replies.length ? request.replies.map(commentCard).join("") : `<div class="empty-state">No replies yet. You can be the first to help.</div>`}</div>
    ${request.status === "ended"
      ? `<div class="empty-state">This request has been marked as solved.</div>`
      : `<form class="reply-box" data-form="reply"><input name="message" aria-label="Write a reply" placeholder="Help him/her" required maxlength="500"><button class="icon-button" type="button" data-action="dictate" data-target="reply" aria-label="Record a voice message">${navIcon("microphone")}</button><button class="btn small teal" type="submit">Send</button></form>`}
  </section>${bottomNav("v-home", "volunteer")}`;
}

function renderVolunteerCalls() {
  const calls = state.requests.filter(request => request.type === "video-call" && request.status !== "ended");
  app.className = "app-shell";
  app.innerHTML = `<section class="screen">
    ${topbar("Video Call Request", "v-home")}
    <div class="stack call-request-list">${calls.length ? calls.map(request => `<article class="call-card stack">
      <div class="row"><div class="row"><div class="avatar">${escapeHtml(request.initials || "SM")}</div><strong>${escapeHtml(request.user || "SeeMate user")}</strong></div><span class="tag">WAITING</span></div>
      <div class="row muted"><span>${escapeHtml(request.date || "Today")}</span><span>Response: Waiting</span></div>
      <button class="btn teal full" type="button" data-action="join-call" data-id="${escapeHtml(request.id)}">${navIcon("video")} Join video call</button>
    </article>`).join("") : `<div class="empty-state">No video call requests are waiting right now.</div>`}</div>
  </section>${bottomNav("v-calls", "volunteer")}`;
}

function renderCall() {
  const viCall = state.role === "vi";
  const name = state.callName || (viCall ? "Volunteer joining" : "Ari R.");
  app.className = "app-shell call-shell";
  app.innerHTML = `<section class="screen call-screen ${viCall ? "visually-impaired-call" : "volunteer-call"}">
    <div class="call-stage">
      <div class="row"><span class="tag">${state.callConnected ? "CONNECTED" : "WAITING"}</span><span>${state.callConnected ? "00:02" : "Volunteer requested"}</span></div>
      <div class="avatar">${escapeHtml(name.split(" ").map(part => part[0]).join("").slice(0, 2).toUpperCase())}</div>
      <h2>${escapeHtml(name)}</h2>
      <p>${state.callConnected ? "Video call in progress" : "Waiting for a volunteer to join"}</p>
    </div>
    <div class="call-footer">
      ${viCall ? "" : `<button type="button" data-action="toggle-speaker" aria-pressed="${state.callSpeaker}"><span class="call-icon">${navIcon(state.callSpeaker ? "speaker" : "speaker-off")}</span><span>Speaker</span></button>`}
      <button type="button" data-action="toggle-mute" aria-pressed="${state.callMuted}"><span class="call-icon">${navIcon(state.callMuted ? "mute" : "microphone")}</span><span>${state.callMuted ? "Unmute" : "Mute"}</span></button>
      <button type="button" data-action="toggle-camera" aria-pressed="${state.callCamera}"><span class="call-icon">${navIcon("switch")}</span><span>Switch camera</span></button>
      <button class="end-call" type="button" data-action="end-call"><span class="call-icon">${navIcon("phone")}</span><span>End call</span></button>
    </div>
    ${viCall ? voiceAssistant() : ""}
  </section>`;
}

function renderVideoRequestWaiting() {
  app.className = "app-shell";
  app.innerHTML = `<section class="screen vi-call-waiting-screen">
    ${topbar("Video call", "vi-home")}
    <div class="call-stage waiting-call-stage">
      <span class="tag">REQUEST SENT</span><div class="avatar">SM</div>
      <h2>Waiting for a volunteer</h2><p>Your video call request has been sent.</p>
    </div>
    ${voiceAssistant()}
  </section>`;
}

function renderProfile() {
  const profile = profileFor();
  const isVolunteer = state.role === "volunteer";
  app.className = state.role === "vi" ? "app-shell vi-nav-shell" : "app-shell";
  app.innerHTML = `<section class="screen">
    ${topbar("Profile", state.role === "volunteer" ? "v-home" : "vi-home")}
    <div class="profile-card">
      <button class="icon-button" style="float:right" type="button" data-action="edit-profile" aria-label="Edit profile">${navIcon("edit")}</button>
      <div class="avatar">${escapeHtml(profile.name.split(" ").map(part => part[0]).join("").slice(0, 2).toUpperCase())}</div>
      <h1 style="font-size:1.9rem">${escapeHtml(profile.name)}</h1>
      <p class="muted">@${escapeHtml(profile.userId)}<br>${escapeHtml(profile.email)}</p>
    </div>
    <h2 class="section-title">History</h2>
    <div class="stats-grid">
      <button class="stat-card history-link" type="button" data-action="open-history" data-type="media"><span>Picture requests</span><strong>${isVolunteer ? state.requests.filter(request => request.type === "photo" || request.type === "video").length : state.requests.filter(request => request.userId === profile.userId && request.type !== "video-call").length}</strong></button>
      <button class="stat-card gold history-link" type="button" data-action="open-history" data-type="calls"><span>Video call requests</span><strong>${state.requests.filter(request => request.type === "video-call" && (isVolunteer || request.userId === profile.userId)).length}</strong></button>
    </div>
    ${isVolunteer ? `<h2 class="section-title">Account &amp; support</h2><div class="menu-list">
      <button class="menu-item" type="button" data-action="navigate" data-page="guidelines">Volunteer guidelines <span class="menu-arrow" aria-hidden="true">${navIcon("chevron-right")}</span></button>
      <button class="menu-item" type="button" data-action="change-password">Change password <span class="menu-arrow" aria-hidden="true">${navIcon("chevron-right")}</span></button>
    </div>` : `<h2 class="section-title">Account</h2><div class="menu-list"><button class="menu-item" type="button" data-action="toggle-read-aloud" aria-pressed="${readAloudOn()}">Read aloud automatically: ${readAloudOn() ? "On" : "Off"} <span class="menu-arrow" aria-hidden="true">${navIcon("chevron-right")}</span></button><button class="menu-item" type="button" data-action="change-password">Change password <span class="menu-arrow" aria-hidden="true">${navIcon("chevron-right")}</span></button></div>`}
    <div class="spacer"></div><button class="btn coral full" type="button" data-action="sign-out">Log out</button>
  </section>${viVoiceAssistant()}${bottomNav("profile", state.role)}`;
}

function renderEditProfile() {
  const profile = profileFor();
  app.className = state.role === "vi" ? "app-shell vi-nav-shell" : "app-shell";
  app.innerHTML = `<section class="screen">${topbar("Edit profile", "profile")}
    <form class="stack" data-form="profile">
      <div class="field"><label for="profile-name">Full name</label><input id="profile-name" name="name" required value="${escapeHtml(profile.name)}"></div>
      <div class="field"><label for="profile-id">User ID</label><input id="profile-id" name="userId" required value="${escapeHtml(profile.userId)}"></div>
      <div class="field"><label for="profile-email">Email</label><input id="profile-email" name="email" type="email" required value="${escapeHtml(profile.email)}"></div>
      <button class="btn full" type="submit">Save changes</button>
    </form>
  </section>${viVoiceAssistant()}${bottomNav("profile", state.role)}`;
}

function renderChangePassword() {
  const hasPassword = Boolean(profileFor().passwordHash);
  app.className = state.role === "vi" ? "app-shell vi-nav-shell" : "app-shell";
  app.innerHTML = `<section class="screen">${topbar("Change password", "profile")}
    <form class="stack" data-form="password">
      ${hasPassword ? `<div class="field"><label for="old-password">Current password</label><div class="password-input-wrap"><input id="old-password" name="old" type="password" required>${passwordToggle("old-password")}</div></div>` : `<p class="subtle-note">No password is set for this profile yet. Create one below to enable password login.</p>`}
      <div class="field"><label for="new-password">New password</label><div class="password-input-wrap"><input id="new-password" name="password" type="password" required aria-describedby="new-password-error">${passwordToggle("new-password")}</div><span class="field-error" id="new-password-error" role="alert" hidden>Password must be at least 6 characters and contain both letters and numbers.</span></div>
      <div class="field"><label for="confirm-password">Confirm new password</label><div class="password-input-wrap"><input id="confirm-password" name="confirm" type="password" required>${passwordToggle("confirm-password")}</div></div>
      <button class="btn full" type="submit">Save password</button>
    </form><p class="subtle-note">Your password is saved locally as a salted digest for this prototype.</p>
  </section>${viVoiceAssistant()}${bottomNav("profile", state.role)}`;
}

function renderGuidelines() {
  app.className = "app-shell";
  app.innerHTML = `<section class="screen guidelines-screen">
    ${state.guidelineRequired ? "" : topbar("Volunteer Guidelines", "profile")}
    <h1 class="guide-title">Volunteer Guidelines</h1>
    <p class="guide-subtitle">Helping with Care, Respect and Responsibility</p>
    <p>Welcome to our volunteer community! Your willingness to help can make a meaningful difference in the lives of people who are blind or visually impaired.</p>
    <p>Before starting, please read and understand the following guidelines to ensure a safe, respectful and positive experience for everyone.</p>
    <section class="guide-section"><h2>1. Communicate Clearly and Patiently</h2><ul>
      <li>Speak clearly and use simple, understandable language.</li>
      <li>Be patient and allow users enough time to explain their needs.</li>
      <li>Introduce yourself when a video call begins.</li>
      <li>Ask questions if you do not understand the user's request.</li>
      <li>Do not interrupt or rush the user.</li>
    </ul></section>
    <section class="guide-section"><h2>2. Describe Things Accurately</h2><ul>
      <li>Provide clear and detailed descriptions of objects, surroundings, signs and other visual information.</li>
      <li>Describe colours, shapes, sizes, positions and relevant details when necessary.</li>
      <li>Never guess or provide information that you are unsure about.</li>
      <li>If you cannot identify something clearly, honestly tell the user.</li>
      <li>Double-check important visual details whenever possible.</li>
    </ul></section>
    <section class="guide-section"><h2>3. Respect Privacy and Confidentiality</h2><ul>
      <li>Do not record, screenshot or share video calls without permission.</li>
      <li>Never disclose users' personal information to others.</li>
      <li>Do not share private conversations, images or details outside the platform.</li>
      <li>Respect the user's privacy throughout every interaction.</li>
    </ul></section>
    <section class="guide-section"><h2>4. Respect Users' Independence</h2><ul>
      <li>Treat every user with dignity and respect.</li>
      <li>Do not assume that users need help with everything.</li>
      <li>Always ask before giving instructions or suggesting actions.</li>
      <li>Allow users to make their own decisions.</li>
      <li>Never touch, move or operate anything on behalf of the user without their permission.</li>
    </ul></section>
    <section class="guide-section"><h2>5. Prioritise Safety</h2><ul>
      <li>Do not provide uncertain instructions that could put users at risk.</li>
      <li>Be especially careful when describing traffic signals, medication, electrical equipment or potentially dangerous objects.</li>
      <li>Do not replace professional medical, emergency or other expert advice.</li>
      <li>If a situation appears dangerous or beyond your ability, be honest about your limitations and encourage the user to seek appropriate assistance.</li>
    </ul></section>
    <section class="guide-section"><h2>6. Maintain Professional Behaviour</h2><ul>
      <li>Be respectful, friendly and non-judgmental.</li>
      <li>Do not make inappropriate comments, jokes or assumptions about visual impairment.</li>
      <li>Do not request unnecessary personal information.</li>
      <li>Do not use the platform for advertising, harassment or personal purposes.</li>
      <li>End the call politely when assistance is complete.</li>
    </ul></section>
    <section class="guide-section important-reminder">
      <h2>Important Reminder</h2>
      <p><strong>Your responsibility is to assist, not to make decisions for the user.</strong></p>
      <p>Always remember:</p>
      <ul><li>Be honest.</li><li>Be patient.</li><li>Respect privacy.</li><li>Never guess.</li><li>Put safety first.</li></ul>
      <p>Thank you for volunteering your time and making a difference!</p>
    </section>
    <form class="agreement-card" data-form="guidelines-agreement">
      <h2>Volunteer Agreement</h2>
      <p>By continuing, you acknowledge that you have read, understood and agreed to follow these Volunteer Guidelines.</p>
      <label class="agreement-check"><input id="guidelines-agree" name="agreement" type="checkbox" required><span>I have read and agree to follow the Volunteer Guidelines.</span></label>
      <button class="btn full" type="submit" disabled>Agree and Continue</button>
    </form>
  </section>${state.guidelineRequired ? "" : bottomNav("profile", "volunteer")}`;
}

function renderViHome() {
  app.className = "app-shell vi-home-shell";
  app.innerHTML = `<section class="screen vi-home-screen">
    ${brand()}
    <h1>How can we help?</h1>
    <div class="vi-home-actions">
      <button class="role-card vi-action-photo" type="button" data-action="capture" data-kind="photo">Take photo</button>
      <button class="role-card vi-action-video" type="button" data-action="capture" data-kind="video">Take video</button>
    </div>
    <button class="role-card vi-video-call" type="button" data-action="start-video-call">Video call</button>
    <div class="subtle-note">Hold the button below and speak a command. Say "help" to hear what you can do.</div>
    ${voiceAssistant("Hold to speak to SeeMate")}
  </section>${bottomNav("vi-home", "vi")}`;
}

function renderCapture() {
  const photo = state.captureKind === "photo";
  app.className = "app-shell";
  app.innerHTML = `<section class="screen stack vi-scroll-screen">
    ${topbar(photo ? "Take a photo" : "Take a video", "vi-home")}
    <div class="capture-stage"><div class="capture-frame" aria-hidden="true"></div><p>${photo ? "Line up the item you want help with." : "Frame the scene you want to share."}</p></div>
    <p class="muted">${photo ? "You can add up to 3 photos." : "Videos must be 10 seconds or shorter."}</p>
    <input id="media-picker" type="file" accept="${photo ? "image/*" : "video/*"}" capture="environment" ${photo ? "multiple" : ""} hidden>
    <button class="btn coral full" type="button" data-action="pick-media">${photo ? "Take photo" : "Take video"}</button>
    ${voiceAssistant()}
  </section>`;
}

function renderMediaReview() {
  app.className = "app-shell";
  const mediaList = state.draftMedia.map((media, index) => {
    const preview = media.url
      ? media.kind === "video"
        ? `<video src="${escapeHtml(media.url)}" controls aria-label="Video preview ${index + 1}"></video>`
        : `<img src="${escapeHtml(media.url)}" alt="Selected photo ${index + 1}">`
      : mediaArt(media.kind);
    return `<article class="media-item">${preview}<button class="btn small coral remove-media" type="button" data-action="remove-media" data-index="${index}">Delete</button><div class="request-card-content">${escapeHtml(media.name)}</div></article>`;
  }).join("");
  app.innerHTML = `<section class="screen stack vi-scroll-screen">
    ${topbar("Review your media")}
    <h1>${state.draftMedia.length} ${state.draftMedia.length === 1 ? "item" : "items"} added</h1>
    <div class="media-list">${mediaList || `<div class="empty-state">Add a photo or video to continue.</div>`}</div>
    <button class="btn full" type="button" data-action="add-media">Add ${state.captureKind}</button>
    <button class="btn teal full" type="button" data-action="describe-request" ${state.draftMedia.length ? "" : "disabled"}>Continue</button>
    ${voiceAssistant()}
  </section>`;
}

function renderDescribeRequest() {
  app.className = "app-shell";
  app.innerHTML = `<section class="screen stack vi-scroll-screen">
    ${topbar("Describe your request", "review")}
    <h1>What would you like help with?</h1>
    <div class="media-list" style="max-height:30vh">${state.draftMedia.map(media => `<div class="media-item">${media.url ? (media.kind === "video" ? `<video src="${escapeHtml(media.url)}" controls></video>` : `<img src="${escapeHtml(media.url)}" alt="Selected item">`) : mediaArt(media.kind)}</div>`).join("")}</div>
    <form class="stack" data-form="send-request">
      <div class="field"><label for="request-description">Description</label><textarea id="request-description" name="description" placeholder="For example: Please help me read the label on this item." required maxlength="1000"></textarea></div>
      <button class="btn gold full" type="button" data-action="dictate" data-target="request-description">Speak your description</button>
      <button class="btn full" type="submit">Send request</button>
    </form>
    ${voiceAssistant()}
  </section>`;
}

function renderViHistory() {
  renderHistory("vi");
}

function renderViAnswers() {
  const request = requestById(state.activeRequestId);
  if (!request) {
    state.page = "vi-history";
    return render();
  }
  app.className = "app-shell";
  app.innerHTML = `<section class="screen stack vi-scroll-screen">
    ${topbar("Request answers", "vi-history")}
    <h1>${request.replies.length} ${request.replies.length === 1 ? "answer" : "answers"} from volunteers</h1>
    <button class="btn teal full" type="button" data-action="read-aloud" data-text="${escapeHtml(requestSpeech(request))}"><span aria-hidden="true">🔊</span> Read everything aloud</button>
    ${requestPreview(request, true)}
    ${aiDescriptionCard(request, "AI description (a volunteer can confirm it)")}
    <div class="request-answers">${request.replies.length ? request.replies.map(commentCard).join("") : `<div class="empty-state">Your request has been sent. Volunteer replies will appear here.</div>`}</div>
    ${request.status === "ended"
      ? `<div class="subtle-note">You marked this request as solved.</div>`
      : `<button class="btn teal full" type="button" data-action="close-request" data-id="${escapeHtml(request.id)}">Mark as solved</button>`}
    <button class="btn full" type="button" data-action="vi-history">Back to my requests</button>
    ${voiceAssistant()}
  </section>`;
}

function renderAssistant() {
  const loggedIn = state.role === "vi" && Boolean(state.profiles.vi);
  app.className = "app-shell";
  app.innerHTML = `<section class="screen stack vi-scroll-screen">
    ${topbar("SeeMate Assistant", "vi-home")}
    ${commentCard({ author: "You said", message: state.assistantInstruction || "Hold the button below and say a command.", quiet: true })}
    ${commentCard({ author: "SeeMate Assistant", message: state.assistantReply || voiceHelpText(loggedIn) })}
    <button class="btn full" type="button" data-action="vi-home">Back to home</button>
    ${voiceAssistant()}
  </section>`;
}

function render() {
  let renderPage;
  switch (state.page) {
    case "welcome": renderPage = renderWelcome; break;
    case "roles": renderPage = renderRoleSelect; break;
    case "auth": renderPage = renderAuth; break;
    case "v-home": renderPage = renderVolunteerHome; break;
    case "v-history": renderPage = renderVolunteerHistory; break;
    case "v-request": renderPage = renderVolunteerRequest; break;
    case "v-calls": renderPage = renderVolunteerCalls; break;
    case "call": renderPage = renderCall; break;
    case "vi-call-waiting": renderPage = renderVideoRequestWaiting; break;
    case "profile": renderPage = renderProfile; break;
    case "edit-profile": renderPage = renderEditProfile; break;
    case "change-password": renderPage = renderChangePassword; break;
    case "guidelines": renderPage = renderGuidelines; break;
    case "vi-home": renderPage = renderViHome; break;
    case "capture": renderPage = renderCapture; break;
    case "review": renderPage = renderMediaReview; break;
    case "describe": renderPage = renderDescribeRequest; break;
    case "vi-history": renderPage = renderViHistory; break;
    case "vi-answers": renderPage = renderViAnswers; break;
    case "assistant": renderPage = renderAssistant; break;
    default:
      state.page = "welcome";
      renderPage = renderWelcome;
  }
  renderPage();
  renderNotificationBar();
}

function navigate(page) {
  if (page === "v-home" && state.role !== "volunteer") page = "roles";
  if (page === "v-calls" && state.role !== "volunteer") page = "roles";
  if (page === "vi-home" && state.role !== "vi") page = "roles";
  if ((page === "v-history" || page === "vi-history")
    && ["v-home", "vi-home", "profile"].includes(state.page)) {
    state.historyReturnPage = state.page;
  }
  state.page = page;
  render();
  if (["v-home", "v-history", "vi-history", "vi-answers", "profile"].includes(page)) refreshRequests();
}

function back() {
  const backMap = {
    auth: "roles",
    "v-request": "v-home",
    "v-history": state.historyReturnPage || "v-home",
    "v-calls": "v-home",
    "vi-home": "roles",
    capture: "vi-home",
    review: "capture",
    describe: "review",
    "vi-history": state.historyReturnPage || "vi-home",
    "vi-answers": "vi-history",
    "vi-call-waiting": "vi-home",
    profile: state.role === "volunteer" ? "v-home" : "vi-home",
    "edit-profile": "profile",
    "change-password": "profile",
    guidelines: "profile",
    assistant: "vi-home"
  };
  navigate(backMap[state.page] || "roles");
}

function getVideoDuration(file) {
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    const cleanup = () => {
      URL.revokeObjectURL(url);
      video.removeAttribute("src");
    };
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const duration = video.duration;
      cleanup();
      if (Number.isFinite(duration)) resolve(duration);
      else reject(new Error("Video duration is unavailable."));
    };
    video.onerror = () => {
      cleanup();
      reject(new Error("Video metadata could not be read."));
    };
    video.src = url;
  });
}

async function handleFiles(files) {
  const chosen = Array.from(files || []);
  if (!chosen.length) return;
  const maximum = state.captureKind === "photo" ? 3 : 1;
  const available = Math.max(0, maximum - state.draftMedia.length);
  if (available === 0) {
    showToast(state.captureKind === "photo" ? "You can add up to three photos." : "Only one video can be added.");
    return;
  }
  if (chosen.length > available) showToast(`You can add up to ${maximum} ${state.captureKind === "photo" ? "photos" : "video"}.`);
  let addedMedia = false;
  for (const file of chosen.slice(0, available)) {
    if (state.captureKind === "photo" && !file.type.startsWith("image/")) {
      showToast("Please choose an image file.");
      continue;
    }
    if (state.captureKind === "video" && !file.type.startsWith("video/")) {
      showToast("Please choose a video file.");
      continue;
    }
    if (state.captureKind === "video") {
      let duration;
      try {
        duration = await getVideoDuration(file);
      } catch (error) {
        console.warn("SeeMate could not check the selected video's duration.", error);
        showToast("The video length could not be checked. Please choose another video.");
        continue;
      }
      if (duration > 10) {
        showToast("Videos must be 10 seconds or shorter.");
        continue;
      }
    }
    state.draftMedia.push({ name: file.name, kind: state.captureKind, url: URL.createObjectURL(file), file });
    addedMedia = true;
  }
  if (addedMedia) {
    state.page = "review";
    render();
  }
}

function startVoiceInput(target) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    showToast("Voice input is not supported in this browser. You can type instead.");
    return;
  }
  if (recognition) recognition.abort();
  recognitionTarget = target;
  recognition = new Recognition();
  recognition.lang = navigator.language || "en-US";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.onresult = event => {
    const transcript = event.results[0][0].transcript.trim();
    const targetElement = recognitionTarget === "assistant"
      ? null
      : document.getElementById(recognitionTarget) || document.querySelector(`[name="${CSS.escape(recognitionTarget)}"]`);
    if (targetElement) {
      targetElement.value = `${targetElement.value ? `${targetElement.value} ` : ""}${transcript}`.trim();
      targetElement.dispatchEvent(new Event("input", { bubbles: true }));
      showToast("Voice message captured.");
    } else {
      voiceCommand(transcript);
    }
  };
  recognition.onerror = event => {
    if (event.error !== "aborted" && event.error !== "no-speech") showToast("Voice input could not start. Please try again.");
  };
  recognition.onend = () => {
    document.querySelectorAll(".voice-assistant.listening").forEach(button => button.classList.remove("listening"));
  };
  recognition.start();
}

async function closeRequest(requestId) {
  try {
    const result = await api("/api/requests/close", { requestId, userId: profileFor("vi").userId });
    replaceRequest(fromServer(result.request));
  } catch (error) {
    showToast(error.message);
    return;
  }
  persist();
  render();
  showToast("Request marked as solved.");
}

function stopVoiceInput() {
  if (recognition) recognition.stop();
}

function voiceHelpText(loggedIn) {
  return loggedIn
    ? "You can say: take a photo, take a video, video call, my requests, read my answers, mark as solved, go home, or profile."
    : "You can say: visually impaired user, or volunteer.";
}

function myRequests() {
  const myId = profileFor("vi").userId;
  return state.requests.filter(request => request.userId === myId && request.type !== "video-call");
}

function answerVoice(heard, reply, showAssistant) {
  state.assistantInstruction = heard;
  state.assistantReply = reply;
  if (showAssistant) navigate("assistant");
  if (readAloudOn()) speak(reply);
  else showToast(reply);
}

function voiceCommand(heard) {
  const said = heard.toLowerCase();
  const loggedIn = state.role === "vi" && !["welcome", "roles", "auth"].includes(state.page);

  if (said.includes("help")) {
    answerVoice(heard, voiceHelpText(loggedIn), true);
    return;
  }

  if (!loggedIn) {
    if (said.includes("visual") || said.includes("impaired") || said.includes("blind")) {
      state.role = "vi";
      state.authMode = "register";
      navigate("auth");
      answerVoice(heard, "Visually impaired user selected. Create an account, or choose log in if you already have one.", false);
    } else if (said.includes("volunteer")) {
      state.role = "volunteer";
      state.authMode = "register";
      navigate("auth");
      answerVoice(heard, "Volunteer selected. Create an account, or choose log in if you already have one.", false);
    } else {
      answerVoice(heard, `Sorry, I didn't catch that. ${voiceHelpText(false)}`, true);
    }
    return;
  }

  if (said.includes("call")) {
    navigate("vi-home");
    app.querySelector('[data-action="start-video-call"]')?.click();
    answerVoice(heard, "Starting a video call. Please wait for a volunteer to join.", false);
  } else if (said.includes("photo") || said.includes("picture")) {
    state.captureKind = "photo";
    state.draftMedia = [];
    navigate("capture");
    answerVoice(heard, "Camera ready. Tap the big Take photo button near the bottom of the screen.", false);
    document.querySelector("#media-picker")?.click();
  } else if (said.includes("video")) {
    state.captureKind = "video";
    state.draftMedia = [];
    navigate("capture");
    answerVoice(heard, "Video camera ready. Tap the big Take video button near the bottom of the screen.", false);
    document.querySelector("#media-picker")?.click();
  } else if (said.includes("read") || said.includes("answer")) {
    const request = state.page === "vi-answers" ? requestById(state.activeRequestId) : myRequests()[0];
    if (!request) {
      answerVoice(heard, "You have no requests yet. Say take a photo to ask for help.", false);
      return;
    }
    state.activeRequestId = request.id;
    navigate("vi-answers");
    answerVoice(heard, requestSpeech(request), false);
  } else if (said.includes("solved") || said.includes("close") || said.includes("finish")) {
    const request = state.page === "vi-answers" ? requestById(state.activeRequestId) : null;
    if (!request) {
      answerVoice(heard, "Open a request first, then say mark as solved.", false);
    } else if (request.status === "ended") {
      answerVoice(heard, "This request is already marked as solved.", false);
    } else {
      closeRequest(request.id);
      answerVoice(heard, "Marking this request as solved.", false);
    }
  } else if (said.includes("request") || said.includes("history")) {
    const mine = myRequests();
    const waiting = mine.filter(request => request.status === "waiting").length;
    navigate("vi-history");
    answerVoice(heard, mine.length
      ? `You have ${mine.length} ${mine.length === 1 ? "request" : "requests"}. ${waiting} still open. Say read my answers to hear the newest one.`
      : "You have no requests yet. Say take a photo to ask for help.", false);
  } else if (said.includes("home")) {
    navigate("vi-home");
    answerVoice(heard, "Home. You can say take a photo, take a video, or video call.", false);
  } else if (said.includes("profile") || said.includes("setting")) {
    navigate("profile");
    answerVoice(heard, "Profile. Here you can turn read aloud on or off, or log out.", false);
  } else {
    answerVoice(heard, `Sorry, I didn't catch that. ${voiceHelpText(true)}`, true);
  }
}

app.addEventListener("click", event => {
  const target = event.target.closest("[data-action]");
  if (!target) return;
  const action = target.dataset.action;

  switch (action) {
    case "get-started":
    case "roles":
    case "switch-role":
      navigate("roles");
      break;
    case "choose-role":
      state.role = target.dataset.role;
      state.authMode = "register";
      state.authPasswordMismatch = false;
      state.authPasswordRequirementError = false;
      state.page = "auth";
      render();
      break;
    case "switch-auth":
      state.authMode = state.authMode === "register" ? "login" : "register";
      state.authPasswordMismatch = false;
      state.authPasswordRequirementError = false;
      render();
      break;
    case "navigate":
      if (target.dataset.page === "guidelines") {
        state.guidelineRequired = false;
        state.guidelineReturn = "profile";
      }
      navigate(target.dataset.page);
      break;
    case "open-history":
      state.historyType = target.dataset.type === "calls" ? "calls" : "media";
      navigate(state.role === "volunteer" ? "v-history" : "vi-history");
      break;
    case "history-type":
      state.historyType = target.dataset.type === "calls" ? "calls" : "media";
      render();
      break;
    case "back":
      back();
      break;
    case "open-request":
      state.activeRequestId = target.dataset.id;
      state.page = state.role === "volunteer" ? "v-request" : "vi-answers";
      render();
      break;
    case "open-notification": {
      const notification = state.notifications.find(item =>
        item.id === target.dataset.id && item.role === state.role && !item.read
      );
      if (!notification) {
        showToast("This notification is no longer available.");
        render();
        break;
      }
      const request = requestById(notification.requestId);
      if (!request) {
        notification.read = true;
        persist();
        showToast("The request for this notification is no longer available.");
        render();
        break;
      }
      notification.read = true;
      state.activeRequestId = request.id;
      persist();
      const destination = state.role === "volunteer"
        ? (request.type === "video-call" ? "v-calls" : "v-request")
        : "vi-answers";
      navigate(destination);
      break;
    }
    case "vi-history":
      navigate("vi-history");
      break;
    case "capture":
      state.captureKind = target.dataset.kind;
      state.draftMedia = [];
      navigate("capture");
      break;
    case "pick-media":
      document.querySelector("#media-picker")?.click();
      break;
    case "add-media":
      navigate("capture");
      break;
    case "remove-media": {
      const index = Number(target.dataset.index);
      const media = state.draftMedia[index];
      if (media?.url) URL.revokeObjectURL(media.url);
      state.draftMedia.splice(index, 1);
      render();
      break;
    }
    case "describe-request":
      navigate("describe");
      break;
    case "start-video-call": {
      const profile = profileFor("vi");
      const request = {
        id: `call-${Date.now()}`,
        type: "video-call",
        title: "Video call request",
        description: "The user is waiting for a volunteer to join.",
        user: profile.name,
        userId: profile.userId,
        initials: profile.name.split(" ").map(part => part[0]).join("").slice(0, 2).toUpperCase(),
        date: new Date().toLocaleDateString(),
        createdAt: Date.now(),
        status: "waiting",
        replies: []
      };
      state.requests.unshift(request);
      addNotification("volunteer", `${profile.name} requested a video call.`, request.id);
      playNotificationSound();
      persist();
      state.activeRequestId = request.id;
      state.callName = "Volunteer";
      state.callConnected = false;
      state.page = "vi-call-waiting";
      render();
      break;
    }
    case "join-call": {
      const request = requestById(target.dataset.id);
      state.activeRequestId = target.dataset.id;
      state.callName = request?.user || "SeeMate user";
      state.callConnected = true;
      state.callMuted = false;
      state.callCamera = false;
      playNotificationSound();
      state.page = "call";
      render();
      break;
    }
    case "simulate-connect":
      state.callConnected = true;
      state.callName = state.role === "vi" ? "Ari R." : (requestById(state.activeRequestId)?.user || "SeeMate user");
      playNotificationSound();
      state.page = "call";
      render();
      break;
    case "toggle-speaker":
      state.callSpeaker = !state.callSpeaker;
      render();
      break;
    case "toggle-mute":
      state.callMuted = !state.callMuted;
      render();
      break;
    case "toggle-camera":
      state.callCamera = !state.callCamera;
      render();
      break;
    case "end-call": {
      const request = requestById(state.activeRequestId);
      if (request?.type === "video-call") {
        request.status = "ended";
        persist();
      }
      navigate(state.role === "volunteer" ? "v-calls" : "vi-home");
      break;
    }
    case "edit-profile":
      navigate("edit-profile");
      break;
    case "change-password":
      navigate("change-password");
      break;
    case "close-request":
      closeRequest(target.dataset.id);
      break;
    case "read-aloud":
      speak(target.dataset.text);
      break;
    case "toggle-read-aloud":
      localStorage.setItem(READ_ALOUD_KEY, readAloudOn() ? "off" : "on");
      if (readAloudOn()) speak("Read aloud is on.");
      else if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      showToast(readAloudOn() ? "Read aloud is on." : "Read aloud is off.");
      render();
      break;
    case "sign-out":
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      requestsLoaded = false;
      state.role = "";
      state.page = "roles";
      render();
      break;
    case "dictate":
      startVoiceInput(target.dataset.target);
      break;
    case "toggle-password": {
      const input = document.getElementById(target.dataset.target);
      if (!input) {
        showToast("Password field is unavailable.");
        break;
      }
      const visible = input.type === "password";
      input.type = visible ? "text" : "password";
      target.innerHTML = passwordIcon(visible);
      target.setAttribute("aria-label", visible ? "Hide password" : "Show password");
      target.setAttribute("aria-pressed", String(visible));
      break;
    }
    case "voice-assistant":
      if (event.detail === 0) {
        target.classList.add("listening");
        startVoiceInput("assistant");
      }
      break;
  }
});

app.addEventListener("keydown", event => {
  const target = event.target.closest('[data-action="open-request"]');
  if (target && (event.key === "Enter" || event.key === " ")) {
    event.preventDefault();
    target.click();
  }
});

app.addEventListener("pointerdown", event => {
  const target = event.target.closest('[data-action="voice-assistant"]');
  if (target) {
    target.classList.add("listening");
    startVoiceInput("assistant");
  }
});

app.addEventListener("pointerup", stopVoiceInput);

app.addEventListener("pointercancel", stopVoiceInput);
app.addEventListener("keyup", event => {
  if ((event.key === "Enter" || event.key === " ") && event.target.closest('[data-action="voice-assistant"]')) stopVoiceInput();
});

app.addEventListener("invalid", event => {
  const input = event.target;
  if (input.form?.dataset.form === "auth" && input.name === "email" && input.type === "email") {
    event.preventDefault();
    showToast("Please enter a complete, valid email address.");
  }
}, true);

app.addEventListener("change", event => {
  if (event.target.id === "media-picker") handleFiles(event.target.files);
  if (event.target.id === "guidelines-agree") {
    const submitButton = event.target.form?.querySelector('button[type="submit"]');
    if (submitButton) submitButton.disabled = !event.target.checked;
  }
});

app.addEventListener("input", event => {
  const form = event.target.form;
  if (form?.dataset.form === "auth") {
    if (event.target.name === "userId") state.authId = event.target.value;
    if (event.target.name === "name") state.authName = event.target.value;
    if (event.target.name === "email") state.authEmail = event.target.value;
    if (event.target.name === "password" && state.authMode === "register") {
      if (state.authPasswordRequirementError && validPassword(event.target.value)) {
        state.authPasswordRequirementError = false;
      }
      const requirementsError = form.querySelector("#auth-password-requirements-error");
      if (requirementsError) requirementsError.hidden = !state.authPasswordRequirementError;
    }
    if (event.target.name === "password" || event.target.name === "confirm") {
      const password = form.elements.password.value;
      const confirm = form.elements.confirm?.value;
      if (state.authPasswordMismatch && password === confirm) state.authPasswordMismatch = false;
      const mismatchError = form.querySelector("#auth-password-error");
      if (mismatchError) mismatchError.hidden = !state.authPasswordMismatch;
    }
    return;
  }
  if (form?.dataset.form === "password" && event.target.name === "password") {
    const error = form.querySelector("#new-password-error");
    if (error && !error.hidden && validPassword(event.target.value)) error.hidden = true;
  }
});

app.addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.target;
  const values = new FormData(form);

  if (form.dataset.form === "auth") {
    const identity = String(values.get("email") || state.authEmail).trim();
    const password = String(values.get("password") || "");
    if (state.authMode === "register" && !validEmail(identity)) {
      showToast("Please enter a complete, valid email address.");
      return;
    }
    if (state.authMode === "register" && !validPassword(password)) {
      state.authPasswordRequirementError = true;
      form.querySelector("#auth-password-requirements-error").hidden = false;
      return;
    }
    state.authPasswordRequirementError = false;
    if (state.authMode === "register" && password !== values.get("confirm")) {
      state.authPasswordMismatch = true;
      form.querySelector("#auth-password-error").hidden = false;
      return;
    }
    const isRegister = state.authMode === "register";
    let result;
    try {
      const response = await fetch(`${API_BASE}/api/${isRegister ? "register" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isRegister
          ? {
              role: state.role,
              userId: String(values.get("userId") || "").trim(),
              fullName: String(values.get("name") || "").trim(),
              email: identity,
              password,
              confirmPassword: String(values.get("confirm") || "")
            }
          : { idOrEmail: identity, password })
      });
      result = await response.json();
    } catch (error) {
      console.error("SeeMate could not reach the server.", error);
      showToast("Can't reach the SeeMate server. Please check that it is running.");
      return;
    }
    if (!result.success) {
      showToast(result.error);
      return;
    }
    const user = result.user;
    state.role = user.role;
    state.profiles[state.role] = {
      ...(state.profiles[state.role] || {}),
      name: user.fullName,
      userId: user.userId,
      email: user.email
    };
    state.authName = user.fullName;
    state.authId = user.userId;
    state.authEmail = user.email;
    persist();
    requestsLoaded = false;
    if (state.authMode === "register") {
      state.authMode = "login";
      state.authPasswordMismatch = false;
      render();
      showToast("Registration complete. Please log in.");
    } else if (state.role === "volunteer" && user.agreedToGuidelines) {
      navigate("v-home");
    } else if (state.role === "volunteer") {
      state.guidelineRequired = true;
      state.guidelineReturn = "v-home";
      navigate("guidelines");
    } else {
      navigate("vi-home");
    }
    return;
  }

  if (form.dataset.form === "guidelines-agreement") {
    const agreement = form.querySelector("#guidelines-agree");
    if (!agreement?.checked) return;
    try {
      await api("/api/volunteer/agree", { userId: profileFor("volunteer").userId });
    } catch (error) {
      showToast(error.message);
      return;
    }
    state.profiles.volunteer = { ...profileFor("volunteer"), guidelinesAccepted: true };
    state.guidelineRequired = false;
    persist();
    navigate(state.guidelineReturn);
    return;
  }

  if (form.dataset.form === "reply") {
    const request = requestById(state.activeRequestId);
    const message = String(values.get("message") || "").trim();
    if (!request || !message) return;
    const profile = profileFor("volunteer");
    try {
      const result = await api("/api/requests/answer", { requestId: request.id, volunteerId: profile.userId, text: message });
      replaceRequest(fromServer(result.request));
    } catch (error) {
      showToast(error.message);
      return;
    }
    persist();
    showToast("Your response was added to the request.");
    render();
    return;
  }

  if (form.dataset.form === "send-request") {
    const profile = profileFor("vi");
    const description = String(values.get("description") || "").trim();
    const sendButton = form.querySelector('button[type="submit"]');
    sendButton.disabled = true;
    sendButton.textContent = state.captureKind === "photo" ? "Sending... AI is looking" : "Sending...";
    unlockSpeech();
    let request;
    try {
      const fileNames = [];
      for (const media of state.draftMedia) {
        fileNames.push(await uploadMedia(media));
      }
      const result = await api("/api/requests/create", {
        userId: profile.userId,
        type: state.captureKind,
        description,
        media: fileNames.join(",")
      });
      request = fromServer(result.request);
    } catch (error) {
      showToast(error.message);
      sendButton.disabled = false;
      sendButton.textContent = "Send request";
      return;
    }
    state.draftMedia.forEach(media => media.url && URL.revokeObjectURL(media.url));
    state.requests.unshift(request);
    persist();
    state.activeRequestId = request.id;
    state.draftMedia = [];
    state.page = "vi-answers";
    render();
    showToast("Your request has been sent to volunteers.");
    autoSpeak(request.aiDescription
      ? `Your request has been sent. SeeMate AI says: ${request.aiDescription}`
      : "Your request has been sent to volunteers.");
    return;
  }

  if (form.dataset.form === "profile") {
    state.profiles[state.role] = {
      ...profileFor(),
      name: String(values.get("name") || "").trim(),
      userId: String(values.get("userId") || "").trim(),
      email: String(values.get("email") || "").trim()
    };
    persist();
    navigate("profile");
    showToast("Profile updated.");
    return;
  }

  if (form.dataset.form === "password") {
    const password = String(values.get("password") || "");
    const profile = profileFor();
    if (!validPassword(password)) {
      form.querySelector("#new-password-error").hidden = false;
      return;
    }
    if (values.get("password") !== values.get("confirm")) {
      showToast("The new passwords do not match.");
      return;
    }
    try {
      if (profile.passwordHash && !await verifyStoredPassword(String(values.get("old") || ""), profile)) {
        showToast("Current password is incorrect.");
        return;
      }
      const passwordSalt = createPasswordSalt();
      const passwordHash = await passwordDigest(password, passwordSalt);
      state.profiles[state.role] = { ...profile, passwordSalt, passwordHash };
    } catch (error) {
      console.error("SeeMate could not update the password in this browser.", error);
      showToast("Secure password updates are unavailable in this browser.");
      return;
    }
    persist();
    navigate("profile");
    showToast("Password updated successfully.");
    return;
  }
});

render();
setInterval(refreshRequests, 8000);
