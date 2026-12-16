/**
 * Cockpit Starship — logique de simulation (vanilla JS).
 * Modèle simplifié pour démo LCARS : navigation, survie, dialogue IA simulé.
 */

// ——— État global ———
const missionStart = Date.now();
let elapsedSeconds = 0;
let demoAnomalyFired = false;

/** @type {{ x: number, y: number, vx: number, vy: number, fuel: number, dvRemaining: number, transferPhase: number, maneuverPending: object|null }} */
const navState = {
  x: 1.0,
  y: 0.02,
  vx: 0,
  vy: 29.8,
  fuel: 100,
  dvRemaining: 12.4,
  transferPhase: 0,
  maneuverPending: null,
};

/** Plages nominales pour détection d'anomalies */
const NOMINAL = {
  o2: { min: 19.5, max: 23.5 },
  co2: { min: 0.02, max: 0.08 },
  temp: { min: 18, max: 26 },
  water: { min: 15, max: 100 },
  energy: { min: 20, max: 100 },
};

/** @type {{ o2: number, co2: number, temp: number, water: number, energy: number, faults: Set<string> }} */
const lifeSupport = {
  o2: 21.0,
  co2: 0.04,
  temp: 22.0,
  water: 98,
  energy: 94,
  faults: new Set(),
};

const subsystems = [
  { id: "eclss", name: "ECLSS (air/eau)", status: "NOMINAL" },
  { id: "power", name: "Réacteur fusion", status: "NOMINAL" },
  { id: "thermal", name: "Contrôle thermique", status: "NOMINAL" },
  { id: "prop", name: "Propulsion ionique", status: "NOMINAL" },
];

const FAULT_TYPES = ["fuite O2", "panne propulseur", "surchauffe"];

const MIC_TRANSCRIPT =
  "Ordinateur, quel est l'état de nos réserves d'oxygène et la trajectoire vers Mars ?";

// ——— Utilitaires ———

/** Bruit gaussien simplifié pour le modèle du monde */
function gaussianNoise(scale = 1) {
  const u = Math.random();
  const v = Math.random();
  return scale * Math.sqrt(-2 * Math.log(u + 1e-9)) * Math.cos(2 * Math.PI * v);
}

/**
 * Prédit l'état futur à partir de l'état courant et d'une action optionnelle.
 * @param {typeof navState} state
 * @param {{ dv?: number, burn?: boolean } | null} action
 * @returns {typeof navState}
 */
function predictState(state, action = null) {
  const next = {
    ...state,
    x: state.x + state.vx * 0.001 + gaussianNoise(0.0002),
    y: state.y + state.vy * 0.001 + gaussianNoise(0.0002),
    vx: state.vx + gaussianNoise(0.002),
    vy: state.vy + gaussianNoise(0.05),
    fuel: state.fuel,
    dvRemaining: state.dvRemaining,
    transferPhase: state.transferPhase,
    maneuverPending: state.maneuverPending,
  };
  if (action?.burn && action.dv) {
    next.vx += action.dv * 0.0001;
    next.fuel = Math.max(0, next.fuel - action.dv * 0.08);
    next.dvRemaining = Math.max(0, next.dvRemaining - action.dv / 1000);
  }
  return next;
}

/**
 * Planifie un transfert Hohmann simplifié Terre → Mars.
 */
function planTransfer() {
  const dvNeeded = 3.6 + gaussianNoise(0.1);
  navState.maneuverPending = { type: "transfer-earth-mars", dv: dvNeeded, etaHours: 260 };
  addEvent(`Transfert Terre-Mars planifié : ΔV ${dvNeeded.toFixed(2)} km/s`, "amber");
  appendChat(
    "[CONTRÔLEUR]",
    `Manœuvre en file : insertion transfert, ΔV=${dvNeeded.toFixed(2)} km/s, fenêtre nominale validée.`,
    "controller"
  );
  updateWorldModelDisplay();
}

/**
 * Met à jour la survie sur un pas dt (secondes).
 * @param {number} dt
 */
function updateLifeSupport(dt) {
  const leak = lifeSupport.faults.has("fuite O2") ? 0.02 * dt : 0;
  const heat = lifeSupport.faults.has("surchauffe") ? 0.15 * dt : 0;
  const powerDrain = lifeSupport.faults.has("panne propulseur") ? 0.05 * dt : 0;

  lifeSupport.o2 = Math.max(0, lifeSupport.o2 - leak + gaussianNoise(0.001));
  lifeSupport.co2 = Math.min(2, lifeSupport.co2 + leak * 0.3 + gaussianNoise(0.0005));
  lifeSupport.temp = lifeSupport.temp + heat + gaussianNoise(0.02);
  lifeSupport.water = Math.max(0, lifeSupport.water - 0.002 * dt);
  lifeSupport.energy = Math.max(
    0,
    lifeSupport.energy - 0.01 * dt - powerDrain + (lifeSupport.faults.has("panne propulseur") ? 0 : 0.005 * dt)
  );

  if (lifeSupport.faults.has("fuite O2")) {
    setSubsystemStatus("eclss", "CRITIQUE");
  }
  if (lifeSupport.faults.has("surchauffe")) {
    setSubsystemStatus("thermal", "DÉGRADÉ");
    if (lifeSupport.temp > 32) setSubsystemStatus("thermal", "CRITIQUE");
  }
  if (lifeSupport.faults.has("panne propulseur")) {
    setSubsystemStatus("prop", "CRITIQUE");
  }
}

/**
 * Prévisions jumeau numérique sur 6 heures (pas d'1 h).
 * @returns {{ hour: number, o2: number, co2: number, temp: number, energy: number }[]}
 */
function predictLifeSupport() {
  const snapshot = {
    o2: lifeSupport.o2,
    co2: lifeSupport.co2,
    temp: lifeSupport.temp,
    water: lifeSupport.water,
    energy: lifeSupport.energy,
    faults: new Set(lifeSupport.faults),
  };
  const predictions = [];
  let s = { ...snapshot, faults: new Set(snapshot.faults) };
  for (let h = 1; h <= 6; h++) {
    for (let sec = 0; sec < 3600; sec++) {
      const leak = s.faults.has("fuite O2") ? 0.02 : 0;
      const heat = s.faults.has("surchauffe") ? 0.15 : 0;
      s.o2 = Math.max(0, s.o2 - leak);
      s.co2 = Math.min(2, s.co2 + leak * 0.3);
      s.temp = s.temp + heat;
      s.energy = Math.max(0, s.energy - 0.01 - (s.faults.has("panne propulseur") ? 0.05 : 0));
    }
    predictions.push({
      hour: h,
      o2: s.o2,
      co2: s.co2,
      temp: s.temp,
      energy: s.energy,
    });
  }
  return predictions;
}

/**
 * Vérifie les valeurs hors plages nominales.
 * @returns {string[]}
 */
function checkAnomalies() {
  const alerts = [];
  if (lifeSupport.o2 < NOMINAL.o2.min || lifeSupport.o2 > NOMINAL.o2.max) {
    alerts.push(`O₂ hors plage : ${lifeSupport.o2.toFixed(2)} %`);
  }
  if (lifeSupport.co2 < NOMINAL.co2.min || lifeSupport.co2 > NOMINAL.co2.max) {
    alerts.push(`CO₂ hors plage : ${lifeSupport.co2.toFixed(3)} %`);
  }
  if (lifeSupport.temp < NOMINAL.temp.min || lifeSupport.temp > NOMINAL.temp.max) {
    alerts.push(`Température hors plage : ${lifeSupport.temp.toFixed(1)} °C`);
  }
  if (lifeSupport.water < NOMINAL.water.min) {
    alerts.push(`Réserve eau basse : ${lifeSupport.water.toFixed(0)} %`);
  }
  if (lifeSupport.energy < NOMINAL.energy.min) {
    alerts.push(`Énergie basse : ${lifeSupport.energy.toFixed(0)} %`);
  }
  if (navState.fuel < 15) {
    alerts.push(`Carburant critique : ${navState.fuel.toFixed(0)} %`);
  }
  return alerts;
}

/**
 * Route les commandes textuelles vers des réponses taguées.
 * @param {string} text
 */
function handleCommand(text) {
  const t = text.trim().toLowerCase();
  if (!t) return;

  appendChat("Vous", text, "user");

  if (t.includes("état") || t.includes("etat") || t.includes("vaisseau")) {
    appendChat(
      "[LLM]",
      `Résumé : O₂ ${lifeSupport.o2.toFixed(1)} %, énergie ${lifeSupport.energy.toFixed(0)} %, position (${navState.x.toFixed(3)}, ${navState.y.toFixed(3)}) UA.`,
      "llm"
    );
    appendChat(
      "[WORLD MODEL]",
      `Projection 1 h : vitesse ${(Math.hypot(navState.vx, navState.vy) + gaussianNoise(0.2)).toFixed(1)} km/s, confiance 87 %.`,
      "world"
    );
    return;
  }
  if (t.includes("diagnostic")) {
    const anomalies = checkAnomalies();
    appendChat(
      "[CONTRÔLEUR]",
      anomalies.length
        ? `Anomalies : ${anomalies.join(" ; ")}`
        : "Tous les paramètres dans les plages nominales.",
      "controller"
    );
    return;
  }
  if (t.includes("planifier") || t.includes("manœuvre") || t.includes("manoeuvre") || t.includes("transfert")) {
    planTransfer();
    appendChat("[LLM]", "J'ai demandé au contrôleur de préparer l'insertion Mars.", "llm");
    return;
  }
  if (t.includes("anomalie") || t.includes("panne") || t.includes("signaler")) {
    const anomalies = checkAnomalies();
    appendChat(
      "[CONTRÔLEUR]",
      anomalies.length
        ? `Signalement enregistré : ${anomalies[0]}`
        : "Aucune anomalie instrumentée pour le moment ; surveillance continue.",
      "controller"
    );
    addEvent("Signalement anomalie par l'équipage", anomalies.length ? "red" : "amber");
    return;
  }
  if (t.includes("oxygène") || t.includes("oxygene") || t.includes("trajectoire") || t.includes("mars")) {
    appendChat(
      "[LLM]",
      "Analyse de votre requête vocale : priorités survie et navigation interplanétaire.",
      "llm"
    );
    handleCommand("état du vaisseau");
    handleCommand("diagnostic système");
    return;
  }

  appendChat(
    "[LLM]",
    "Commande non reconnue. Essayez : état, diagnostic, planifier, anomalie.",
    "llm"
  );
}

/**
 * Injecte une panne aléatoire ou typée.
 * @param {string} [type]
 */
function injectFault(type) {
  const picked = type || FAULT_TYPES[Math.floor(Math.random() * FAULT_TYPES.length)];
  lifeSupport.faults.add(picked);
  addEvent(`PANNE SIMULÉE : ${picked}`, "red");
  appendChat("[CONTRÔLEUR]", `Procédure urgence déclenchée — ${picked}.`, "controller");
  if (picked === "panne propulseur") {
    navState.vy *= 0.98;
    setSubsystemStatus("prop", "CRITIQUE");
  }
  renderTwinPredictions();
}

function setSubsystemStatus(id, status) {
  const sub = subsystems.find((s) => s.id === id);
  if (sub) sub.status = status;
}

// ——— Affichage ———

function formatMissionTime(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `T+${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function addEvent(message, level = "info") {
  const log = document.getElementById("event-log");
  if (!log) return;
  const line = document.createElement("div");
  line.className = "event-line";
  if (level === "red") line.classList.add("alert-red");
  if (level === "amber") line.classList.add("alert-amber");
  const ts = new Date().toLocaleTimeString("fr-FR", { hour12: false });
  line.innerHTML = `<span class="ts">${ts}</span>${message}`;
  log.prepend(line);
  while (log.children.length > 80) log.removeChild(log.lastChild);
}

function appendChat(speaker, message, kind) {
  const chat = document.getElementById("chat-log");
  if (!chat) return;
  const line = document.createElement("div");
  line.className = `line ${kind === "user" ? "user" : "system"}`;
  let tagHtml = "";
  if (kind === "world") tagHtml = '<span class="tag tag-world">WORLD MODEL</span>';
  if (kind === "llm") tagHtml = '<span class="tag tag-llm">LLM</span>';
  if (kind === "controller") tagHtml = '<span class="tag tag-controller">CONTRÔLEUR</span>';
  if (speaker.startsWith("[")) {
    line.innerHTML = `${tagHtml}${message}`;
  } else {
    line.innerHTML = `<strong>${speaker}:</strong> ${message}`;
  }
  chat.appendChild(line);
  chat.scrollTop = chat.scrollHeight;
}

function updateNavIndicators() {
  const speed = Math.hypot(navState.vx, navState.vy);
  setText("nav-x", `${navState.x.toFixed(3)} UA`);
  setText("nav-y", `${navState.y.toFixed(3)} UA`);
  setText("nav-speed", `${speed.toFixed(1)} km/s`);
  setText("nav-fuel", `${navState.fuel.toFixed(0)} %`);
  setText("nav-dv", `${navState.dvRemaining.toFixed(1)} km/s`);
}

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function updateWorldModelDisplay() {
  const predicted = predictState(navState, navState.maneuverPending ? { burn: true, dv: navState.maneuverPending.dv * 1000 } : null);
  const confidence = Math.max(60, Math.min(99, 92 - Math.abs(gaussianNoise(3))));
  const proposedDv = navState.maneuverPending
    ? (navState.maneuverPending.dv * 1000).toFixed(0)
    : (120 + gaussianNoise(20)).toFixed(0);
  setText("wm-state", `x=${predicted.x.toFixed(3)} UA, y=${predicted.y.toFixed(3)} UA`);
  setText("wm-confidence", confidence.toFixed(0));
  setText("wm-dv", proposedDv);
}

function updateGauges() {
  setGauge("o2", lifeSupport.o2, 0, 25, "%", 1);
  setGauge("co2", lifeSupport.co2, 0, 0.15, "%", 3);
  setGauge("temp", lifeSupport.temp, 10, 40, "°C", 1);
  setGauge("water", lifeSupport.water, 0, 100, "%", 0);
  setGauge("energy", lifeSupport.energy, 0, 100, "%", 0);
}

function setGauge(key, value, min, max, unit, decimals) {
  const pct = ((value - min) / (max - min)) * 100;
  const bar = document.getElementById(`gauge-${key}`);
  const val = document.getElementById(`val-${key}`);
  const wrap = document.querySelector(`.gauge[data-key="${key}"]`);
  if (bar) bar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  if (val) val.textContent = `${value.toFixed(decimals)}${unit}`;

  if (wrap) {
    wrap.classList.remove("critical", "degraded");
    const range = NOMINAL[key];
    if (range && (value < range.min || value > range.max)) {
      wrap.classList.add(value < range.min * 0.9 || value > range.max * 1.1 ? "critical" : "degraded");
    }
  }
}

function renderSubsystems() {
  const body = document.getElementById("subsystem-body");
  if (!body) return;
  body.innerHTML = subsystems
    .map((s) => {
      const cls =
        s.status === "NOMINAL"
          ? "status-nominal"
          : s.status === "DÉGRADÉ"
            ? "status-degraded"
            : "status-critical";
      return `<tr><td>${s.name}</td><td class="${cls}">${s.status}</td></tr>`;
    })
    .join("");
}

function renderTwinPredictions() {
  const list = document.getElementById("twin-predictions");
  if (!list) return;
  const preds = predictLifeSupport();
  list.innerHTML = preds
    .map(
      (p) =>
        `<li>t+${p.hour}h — O₂ ${p.o2.toFixed(1)} %, CO₂ ${p.co2.toFixed(3)} %, ${p.temp.toFixed(1)} °C, énergie ${p.energy.toFixed(0)} %</li>`
    )
    .join("");
}

/** Dessine la carte orbitale 2D et la position du vaisseau */
function drawOrbitMap() {
  const canvas = document.getElementById("orbit-map");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  const cx = w * 0.28;
  const cy = h * 0.5;
  const scale = 42;

  ctx.fillStyle = "#060810";
  ctx.fillRect(0, 0, w, h);

  // Terre au centre
  ctx.beginPath();
  ctx.arc(cx, cy, 14, 0, Math.PI * 2);
  ctx.fillStyle = "#3a7ad9";
  ctx.fill();
  ctx.strokeStyle = "#5ec8e8";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#5ec8e8";
  ctx.font = "10px sans-serif";
  ctx.fillText("TERRE", cx - 18, cy + 28);

  // Orbite Terre (cercle)
  ctx.beginPath();
  ctx.ellipse(cx, cy, scale, scale * 0.95, 0, 0, Math.PI * 2);
  ctx.strokeStyle = "#2a4050";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Mars (cible)
  const marsX = cx + scale * 1.55;
  const marsY = cy - scale * 0.2;
  ctx.beginPath();
  ctx.arc(marsX, marsY, 10, 0, Math.PI * 2);
  ctx.fillStyle = "#c45a3a";
  ctx.fill();
  ctx.fillStyle = "#f4a83a";
  ctx.fillText("MARS", marsX - 14, marsY + 22);

  // Ellipse de transfert (Hohmann stylisée)
  ctx.beginPath();
  ctx.ellipse((cx + marsX) / 2, cy - 8, (marsX - cx) / 2, scale * 0.55, -0.15, 0, Math.PI * 2);
  ctx.strokeStyle = "#f4a83a";
  ctx.setLineDash([4, 6]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Position vaisseau sur l'ellipse
  const phase = navState.transferPhase;
  const shipX = cx + Math.cos(phase) * ((marsX - cx) / 2) * 0.9 + (marsX - cx) / 2;
  const shipY = cy - 8 + Math.sin(phase) * scale * 0.45;
  ctx.beginPath();
  ctx.moveTo(shipX, shipY - 6);
  ctx.lineTo(shipX + 8, shipY + 4);
  ctx.lineTo(shipX - 2, shipY + 4);
  ctx.closePath();
  ctx.fillStyle = "#5ec8e8";
  ctx.fill();
}

function tickNavigation() {
  navState.transferPhase += 0.008;
  if (navState.transferPhase > Math.PI * 2) navState.transferPhase -= Math.PI * 2;
  navState.x += navState.vx * 0.0003;
  navState.y += navState.vy * 0.0003;
  if (navState.maneuverPending && elapsedSeconds % 5 === 0) {
    navState.fuel = Math.max(0, navState.fuel - 0.05);
    navState.dvRemaining = Math.max(0, navState.dvRemaining - 0.002);
  }
}

function wireUI() {
  document.getElementById("btn-plan-transfer")?.addEventListener("click", () => {
    planTransfer();
  });
  document.getElementById("btn-correct-traj")?.addEventListener("click", () => {
    const dv = 45 + gaussianNoise(5);
    navState.vx += dv * 0.00001;
    addEvent(`Correction trajectoire : ΔV ${dv.toFixed(0)} m/s`, "amber");
    appendChat("[CONTRÔLEUR]", `Correction appliquée, ΔV=${dv.toFixed(0)} m/s.`, "controller");
    updateWorldModelDisplay();
  });
  document.getElementById("btn-cancel-maneuver")?.addEventListener("click", () => {
    if (navState.maneuverPending) {
      navState.maneuverPending = null;
      addEvent("Manœuvre annulée par l'équipage", "amber");
      appendChat("[CONTRÔLEUR]", "Manœuvre en attente annulée.", "controller");
    } else {
      appendChat("[CONTRÔLEUR]", "Aucune manœuvre en attente.", "controller");
    }
    updateWorldModelDisplay();
  });

  document.querySelectorAll(".lcars-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      const cmd = btn.getAttribute("data-cmd");
      if (cmd) handleCommand(cmd);
    });
  });

  const input = document.getElementById("chat-input");
  document.getElementById("btn-send")?.addEventListener("click", () => {
    if (input?.value) {
      handleCommand(input.value);
      input.value = "";
    }
  });
  input?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && input.value) {
      handleCommand(input.value);
      input.value = "";
    }
  });

  const micBtn = document.getElementById("btn-mic");
  const micStatus = document.getElementById("mic-status");
  micBtn?.addEventListener("click", () => {
    if (micBtn.classList.contains("listening")) return;
    micBtn.classList.add("listening");
    micBtn.setAttribute("aria-pressed", "true");
    if (micStatus) {
      micStatus.hidden = false;
      micStatus.textContent = "Écoute…";
    }
    setTimeout(() => {
      micBtn.classList.remove("listening");
      micBtn.setAttribute("aria-pressed", "false");
      if (micStatus) {
        micStatus.textContent = `Transcription : « ${MIC_TRANSCRIPT} »`;
      }
      appendChat("Vous (voix)", MIC_TRANSCRIPT, "user");
      handleCommand(MIC_TRANSCRIPT);
    }, 2000);
  });

  document.getElementById("btn-fault")?.addEventListener("click", () => injectFault());
}

function mainLoop() {
  elapsedSeconds = Math.floor((Date.now() - missionStart) / 1000);
  setText("mission-clock", formatMissionTime(elapsedSeconds));

  updateLifeSupport(1);
  tickNavigation();
  updateNavIndicators();
  updateGauges();
  renderSubsystems();
  drawOrbitMap();
  updateWorldModelDisplay();

  const anomalies = checkAnomalies();
  if (anomalies.length && elapsedSeconds % 7 === 0) {
    addEvent(anomalies[0], "amber");
  }

  // Mode démo : anomalie auto à 30 s
  if (!demoAnomalyFired && elapsedSeconds >= 30) {
    demoAnomalyFired = true;
    injectFault("fuite O2");
    addEvent("Mode démo : anomalie automatique injectée", "red");
  }
}

// ——— Démarrage ———
wireUI();
renderSubsystems();
renderTwinPredictions();
addEvent("Systèmes cockpit initialisés — liaison LCARS établie", "info");
appendChat(
  "[CONTRÔLEUR]",
  "Bienvenue à bord de l'USS Proxima. Dialogue, navigation et survie en ligne.",
  "controller"
);
setInterval(mainLoop, 1000);
mainLoop();