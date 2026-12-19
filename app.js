// ============================================================================
// RunPlan PWA · Agenda minimalista conectada a entrenamientos.json y plan.md
// ============================================================================

const STORAGE_SCHEDULE = "runplan_week_schedule_v2";
const STORAGE_DONE = "runplan_week_done_v2";
const STORAGE_NOTES = "runplan_notes_v2";

// Hueco preparado para conectar una API de entrenador IA más adelante
const COACH_API_CONFIG = {
  endpoint: "", // p. ej. "https://tu-api.vercel.app/api/coach"
  apiKey: ""
};

async function askCoachApi(promptText) {
  if (!COACH_API_CONFIG.endpoint) return null;
  const res = await fetch(COACH_API_CONFIG.endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(COACH_API_CONFIG.apiKey ? { Authorization: `Bearer ${COACH_API_CONFIG.apiKey}` } : {})
    },
    body: JSON.stringify({ prompt: promptText })
  });
  if (!res.ok) throw new Error(`API ${res.status}`);
  return res.json();
}

const DAYS = [
  { key: "lun", short: "Lun", full: "Lunes" },
  { key: "mar", short: "Mar", full: "Martes" },
  { key: "mie", short: "Mié", full: "Miércoles" },
  { key: "jue", short: "Jue", full: "Jueves" },
  { key: "vie", short: "Vie", full: "Viernes" },
  { key: "sab", short: "Sáb", full: "Sábado" },
  { key: "dom", short: "Dom", full: "Domingo" }
];

// Plantilla semanal de 4 sesiones según plan.md (Z2 real dic: 136-150 bpm @ 7:50-8:30/km)
const WEEKLY_TEMPLATE = [
  {
    id: "S1",
    defaultDay: "lun",
    color: "#22a06b",
    tag: "Base Z2",
    title: "Rodaje Suave Z2",
    short: "35–40 min · 136–150 bpm",
    purpose: "Construir base aeróbica y bajar tu pulso a ritmos suaves sin cargar tibiales ni gemelos.",
    pace: "7:50–8:30 /km (libre)",
    hr: "136–150 bpm (Z2)",
    warmup: "5 min trote ultra suave (< 138 bpm) + movilidad de tobillo.",
    main: "25–30 min mirando SOLO el pulso (136–150 bpm). Preferible en arena llana; si sube en cuesta, camina 20 s.",
    cooldown: "5 min caminando + estiramiento suave de gemelo y tibial anterior."
  },
  {
    id: "S2",
    defaultDay: "mie",
    color: "#c2185b",
    tag: "Calidad 5K",
    title: "Series 5×600 m",
    short: "5:20–5:30 /km · rec 2'",
    purpose: "Acostumbrar piernas, respiración y cabeza a sostener el ritmo objetivo de 5:30–5:40 /km en tu San Silvestre.",
    pace: "5:20–5:30 /km",
    hr: "172–186 bpm (Z4–Z5)",
    warmup: "10–12 min trote suave Z1–Z2 + 3 rectas cortas de 60 m.",
    main: "5 × 600 m a 5:20–5:30 /km (3:12–3:18 c/u), recuperando 2 min caminando entre repeticiones.",
    cooldown: "8–10 min trote muy suave o caminar para bajar pulsaciones."
  },
  {
    id: "S3",
    defaultDay: "vie",
    color: "#22a06b",
    tag: "Z2 + Técnica",
    title: "Rodaje Z2 + 4 Rectas",
    short: "30–35 min · 136–148 bpm",
    purpose: "Sumar volumen aeróbico cómodo y despertar la cadencia rápida (178+ ppm) sin fatiga cardiovascular.",
    pace: "7:50–8:30 /km + rectas",
    hr: "136–148 bpm (Z2)",
    warmup: "5 min muy suaves soltando piernas.",
    main: "25–28 min constantes en 136–148 bpm + 4 × 80 m progresivos alegres (~5:10 /km, rec 1 min caminando).",
    cooldown: "5 min caminando y descarga ligera de gemelos."
  },
  {
    id: "S4",
    defaultDay: "dom",
    color: "#d97706",
    tag: "Progresivo",
    title: "Progresivo Z2 → Z4",
    short: "5,5 km · 8:00 → 6:15 /km",
    purpose: "Enseñar al cuerpo a cambiar de ritmo con control y construir la base umbral para tu 10K sub-60' de marzo.",
    pace: "8:00 → 6:15 /km",
    hr: "142 → 175 bpm",
    warmup: "Km 1 y 2 suaves en Z2 real (138–148 bpm, ~8:00 /km).",
    main: "Km 3 en Z3 (152–162 bpm, ~7:10 /km) + Km 4 y 5 en Z4 controlada (166–176 bpm, ~6:15–6:35 /km).",
    cooldown: "500 m caminando o trote muy suave."
  }
];

const WEEKLY_GOAL_KM = 22;
const WEEKLY_GOAL_RUNS = 4;

let allActivities = [];
let showAll = false;
let draggingSessionId = null;

// ============================================================================
// PERSISTENCIA LOCALSTORAGE
// ============================================================================
function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

function getDefaultSchedule() {
  const map = {};
  WEEKLY_TEMPLATE.forEach((s) => { map[s.id] = s.defaultDay; });
  return map;
}

let schedule = loadJson(STORAGE_SCHEDULE, getDefaultSchedule());
let doneMap = loadJson(STORAGE_DONE, {});
let notesMap = loadJson(STORAGE_NOTES, {});

// ============================================================================
// UTILIDADES Y ANÁLISIS CONTRA PLAN.MD
// ============================================================================
function getHrZone(hr) {
  if (!hr) return { label: "Sin dato", color: "#9d8992" };
  if (hr <= 135) return { label: "Z1 · Recuperación", color: "#64748b" };
  if (hr <= 150) return { label: "Z2 · Base Aeróbica", color: "#22a06b" };
  if (hr <= 164) return { label: "Z3 · Tempo", color: "#d97706" };
  if (hr <= 177) return { label: "Z4 · Umbral", color: "#db2777" };
  return { label: "Z5 · VO2max / 5K", color: "#c2185b" };
}

function formatDateEs(isoDate) {
  const [, m, d] = isoDate.split("-").map(Number);
  const months = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  return `${d} ${months[m - 1]}`;
}

function getCurrentWeekBounds() {
  const now = new Date();
  const day = now.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon);
  const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
  const toIso = (dt) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  return { monIso: toIso(mon), sunIso: toIso(sun) };
}

// Bloque "Lo bien hecho / A mejorar" + objetivo fisiológico para entrenos completados
function getCompletedFeedback(a) {
  const tipo = (a.tipo_entreno || "").toLowerCase();
  const hr = Number(a.pulso_medio || 0);
  const maxHr = Number(a.pulso_max || 0);
  const pace = a.ritmo_medio || "--";
  const cad = Number(a.cadencia_ppm || 0);

  if (tipo.includes("fuerte") || (tipo.includes("test") && hr >= 170)) {
    return {
      purpose: "Simular el esfuerzo de competición 5K y comprobar que tienes el ritmo objetivo en las piernas.",
      good: `Clavaste el ritmo objetivo de tu San Silvestre (${pace} frente a 5:30–5:40 /km) con una cadencia excelente (${cad || 180} ppm).`,
      improve: `El pulso fue al límite (${hr} med / ${maxHr} máx, Z5): no repitas tests máximos así en entrenamiento para cuidar tibial y gemelo.`
    };
  }

  if (tipo.includes("series") || tipo.includes("ritmo objetivo")) {
    return {
      purpose: "Mejorar la velocidad específica de 5K y la tolerancia a esfuerzos altos en Z4–Z5.",
      good: `Buen estímulo de calidad alcanzando ${maxHr} bpm de máxima con ${pace} global, ideal para afinar tu ritmo de carrera.`,
      improve: "Asegura 48 h suaves después y evita colocar tu día de pierna de gimnasio justo antes de las series."
    };
  }

  if (tipo.includes("progresivo")) {
    return {
      purpose: "Entrenar el cambio de ritmo progresivo de Z2 a Z4 sin quemarte en los primeros kilómetros.",
      good: `Muy buen control del esfuerzo (${hr} bpm med / ${maxHr} máx a ${pace}), terminando fuerte sin descontrolar el pulso.`,
      improve: "Empieza los dos primeros kilómetros aún más suaves (138–148 bpm) para llegar más fresca al bloque final."
    };
  }

  if (tipo.includes("zancada") || tipo.includes("benchmark")) {
    return {
      purpose: "Activar la técnica de carrera, la cadencia y la reactividad sin sumar fatiga excesiva.",
      good: `Sesión técnica bien ejecutada (${pace}, ${hr} bpm med / ${maxHr} máx) que aporta chispa a tu zancada.`,
      improve: "Mantén recuperaciones completas caminando entre rectas para que la técnica salga siempre limpia."
    };
  }

  if (hr <= 150) {
    return {
      purpose: "Construir base aeróbica real (Z2: 136–150 bpm) para bajar pulsaciones y proteger articulaciones.",
      good: `Cumpliste a la perfección tu Zona 2 real de plan.md (${hr} bpm de media a ${pace}), sumando base sin fatiga.`,
      improve: cad && cad < 165
        ? `Tu cadencia bajó a ${cad} ppm: intenta dar pasos algo más cortos y rápidos (y prioriza arena llana si notas gemelos).`
        : "Sigue siendo fiel a este rango de pulso en tus días suaves; en pocas semanas bajará el ritmo por sí solo."
    };
  }

  if (hr <= 164) {
    return {
      purpose: "Sumar volumen aeróbico sostenido; en días base conviene mantenerse por debajo de 150 bpm.",
      good: `Ritmo constante y buen volumen (${a.distancia_km.toFixed(2).replace(".", ",")} km a ${pace}) que aporta resistencia.`,
      improve: `El pulso subió a Zona 3 (${hr} bpm, por encima de tu Z2 de 136–150 bpm): frena un poco en rodajes suaves para recuperar mejor.`
    };
  }

  return {
    purpose: "Trabajo de umbral/Z4 cercano a ritmo de 10K; muy útil puntual pero exigente si buscabas rodar suave.",
    good: `Gran capacidad para sostener ${pace} durante ${a.distancia_km.toFixed(2).replace(".", ",")} km (${hr} bpm de media).`,
    improve: "Si la intención era rodaje suave, te pasaste de pulso (Z4): compensa la siguiente salida rodando en Z2 por debajo de 150 bpm."
  };
}

// ============================================================================
// RENDERIZADO
// ============================================================================
function renderWeeklySummary() {
  const { monIso, sunIso } = getCurrentWeekBounds();
  const weekRuns = allActivities.filter((a) => a.fecha >= monIso && a.fecha <= sunIso);
  const totalKm = weekRuns.reduce((sum, a) => sum + Number(a.distancia_km || 0), 0);
  const pct = Math.min(100, Math.round((totalKm / WEEKLY_GOAL_KM) * 100));

  document.getElementById("week-km").innerHTML = `${totalKm.toFixed(2).replace(".", ",")}<span>km</span>`;
  document.getElementById("week-runs").textContent = `${weekRuns.length} / ${WEEKLY_GOAL_RUNS}`;
  document.getElementById("week-bar").style.width = `${pct}%`;

  const raceDate = new Date(2026, 11, 31);
  const today = new Date();
  const todayClean = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const daysLeft = Math.max(0, Math.round((raceDate - todayClean) / 86400000));
  document.getElementById("countdown-pill").textContent =
    daysLeft === 0 ? "🏁 Hoy · 5K" : `${daysLeft} días · 5K`;
}

function renderAgenda() {
  const grid = document.getElementById("week-grid");
  grid.innerHTML = DAYS.map((day) => {
    const sessions = WEEKLY_TEMPLATE.filter((s) => schedule[s.id] === day.key);
    const content = sessions.length
      ? sessions
          .map((s) => {
            const isDone = !!doneMap[s.id];
            return `
              <div class="plan-chip ${isDone ? "done" : ""}" draggable="true" data-session="${s.id}">
                <button type="button" class="plan-chip-main" data-open-plan="${s.id}">
                  <div class="plan-chip-title">
                    <span class="dot" style="background:${s.color}"></span>
                    <span>${s.title}</span>
                  </div>
                  <div class="plan-chip-sub">${s.short}</div>
                </button>
                <div class="chip-actions">
                  <button type="button" class="icon-btn" data-move="${s.id}" title="Cambiar día">Mover</button>
                  <button type="button" class="icon-btn ${isDone ? "checked" : ""}" data-done="${s.id}" title="Marcar hecho">✓</button>
                </div>
              </div>
            `;
          })
          .join("")
      : `<div class="day-empty">Libre · descanso o gimnasio</div>`;

    return `
      <div class="day-row" data-day="${day.key}">
        <div class="day-name">${day.short}</div>
        <div class="day-slot">${content}</div>
      </div>
    `;
  }).join("");

  // Eventos de la agenda
  grid.querySelectorAll("[data-open-plan]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const s = WEEKLY_TEMPLATE.find((x) => x.id === btn.dataset.openPlan);
      if (s) openPlannedSheet(s);
    });
  });

  grid.querySelectorAll("[data-move]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const s = WEEKLY_TEMPLATE.find((x) => x.id === btn.dataset.move);
      if (s) openPlannedSheet(s, true);
    });
  });

  grid.querySelectorAll("[data-done]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const id = btn.dataset.done;
      doneMap[id] = !doneMap[id];
      saveJson(STORAGE_DONE, doneMap);
      renderAgenda();
    });
  });

  // Drag & drop entre días
  grid.querySelectorAll("[data-session]").forEach((chip) => {
    chip.addEventListener("dragstart", () => {
      draggingSessionId = chip.dataset.session;
    });
    chip.addEventListener("dragend", () => {
      draggingSessionId = null;
    });
  });

  grid.querySelectorAll(".day-row").forEach((row) => {
    row.addEventListener("dragover", (e) => {
      e.preventDefault();
      row.classList.add("drop-over");
    });
    row.addEventListener("dragleave", () => row.classList.remove("drop-over"));
    row.addEventListener("drop", (e) => {
      e.preventDefault();
      row.classList.remove("drop-over");
      if (draggingSessionId) {
        schedule[draggingSessionId] = row.dataset.day;
        saveJson(STORAGE_SCHEDULE, schedule);
        renderAgenda();
      }
    });
  });
}

function renderWorkoutList() {
  const listEl = document.getElementById("workout-list");
  const btnMore = document.getElementById("btn-show-all");
  document.getElementById("total-count").textContent = `${allActivities.length} sesiones`;

  if (!allActivities.length) {
    listEl.innerHTML = `<div class="empty-msg">No hay actividades cargadas en entrenamientos.json.</div>`;
    btnMore.hidden = true;
    return;
  }

  const visible = showAll ? allActivities : allActivities.slice(0, 6);
  listEl.innerHTML = visible
    .map((a) => {
      const zone = getHrZone(a.pulso_medio);
      return `
        <article class="workout-item" data-act-id="${a.id}">
          <div class="workout-left">
            <span class="dot" style="background:${zone.color}"></span>
            <div class="workout-info">
              <div class="workout-top">
                <span class="workout-type">${a.tipo_entreno}</span>
                ${a.es_record ? `<span class="pr-tag">PR</span>` : ""}
              </div>
              <div class="workout-meta">
                ${a.dia_semana.slice(0, 3)} ${formatDateEs(a.fecha)} · ${a.distancia_km.toFixed(2).replace(".", ",")} km · ${a.ritmo_medio} · ${a.pulso_medio} bpm
              </div>
            </div>
          </div>
          <button class="btn-detail" type="button">Detalle</button>
        </article>
      `;
    })
    .join("");

  btnMore.hidden = allActivities.length <= 6;
  btnMore.textContent = showAll ? "Ver menos" : `Ver todos (${allActivities.length})`;

  listEl.querySelectorAll(".workout-item").forEach((item) => {
    item.addEventListener("click", () => {
      const act = allActivities.find((x) => String(x.id) === item.dataset.actId);
      if (act) openCompletedSheet(act);
    });
  });
}

// ============================================================================
// BOTTOM SHEET (DETALLE DE SESIÓN PROPUESTA O COMPLETADA)
// ============================================================================
const backdrop = document.getElementById("sheet-backdrop");

function openSheet(title, subtitle, html) {
  document.getElementById("sheet-title").textContent = title;
  document.getElementById("sheet-sub").textContent = subtitle;
  document.getElementById("sheet-content").innerHTML = html;
  backdrop.classList.add("open");
  backdrop.setAttribute("aria-hidden", "false");
}

function closeSheet() {
  backdrop.classList.remove("open");
  backdrop.setAttribute("aria-hidden", "true");
}

async function copyCoachSummary(text, btnEl) {
  try {
    if (COACH_API_CONFIG.endpoint) {
      btnEl.textContent = "Consultando al entrenador...";
      await askCoachApi(text);
    }
    await navigator.clipboard.writeText(text);
    btnEl.textContent = "¡Resumen copiado! Pégalo en el chat ✓";
  } catch {
    // Fallback si el navegador bloquea clipboard sin HTTPS
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    btnEl.textContent = "¡Resumen copiado! Pégalo en el chat ✓";
  }
  setTimeout(() => {
    btnEl.textContent = "Consultar con el entrenador";
  }, 2400);
}

function openPlannedSheet(s, focusMove = false) {
  const currentDay = schedule[s.id] || s.defaultDay;
  const dayObj = DAYS.find((d) => d.key === currentDay);
  const note = notesMap[s.id] || "";

  const html = `
    <div class="purpose-box">
      <div class="purpose-k">¿Para qué sirve?</div>
      <p class="purpose-v">${s.purpose}</p>
    </div>

    <div class="detail-grid">
      <div class="detail-box"><div class="detail-k">Ritmo orientativo</div><div class="detail-v accent">${s.pace}</div></div>
      <div class="detail-box"><div class="detail-k">Pulso orientativo</div><div class="detail-v">${s.hr}</div></div>
    </div>

    <p class="section-label" style="margin-bottom:8px">Estructura de la sesión</p>
    <div class="steps-box">
      <div class="step-row"><strong>Calentamiento:</strong> ${s.warmup}</div>
      <div class="step-row"><strong>Parte principal:</strong> ${s.main}</div>
      <div class="step-row"><strong>Enfriamiento:</strong> ${s.cooldown}</div>
    </div>

    <p class="section-label" style="margin-bottom:8px">Mover a otro día de la semana</p>
    <div class="day-picker-row">
      ${DAYS.map(
        (d) => `<button type="button" class="day-pill-btn ${d.key === currentDay ? "active" : ""}" data-pick-day="${d.key}">${d.short}</button>`
      ).join("")}
    </div>

    <div class="notes-block">
      <p class="section-label">Tus notas o dudas</p>
      <textarea id="sheet-note" class="note-input" placeholder="Ej: hoy noto el gemelo algo cargado, ¿lo cambio por arena llana?">${note}</textarea>
      <div class="action-stack">
        <button type="button" id="btn-consult" class="btn btn-primary">Consultar con el entrenador</button>
        <button type="button" id="btn-save-note" class="btn btn-soft">Guardar nota</button>
      </div>
    </div>
  `;

  openSheet(s.title, `${s.tag} · Programado para el ${dayObj ? dayObj.full : ""}`, html);

  document.querySelectorAll("[data-pick-day]").forEach((btn) => {
    btn.addEventListener("click", () => {
      schedule[s.id] = btn.dataset.pickDay;
      saveJson(STORAGE_SCHEDULE, schedule);
      renderAgenda();
      openPlannedSheet(s);
    });
  });

  document.getElementById("btn-save-note").addEventListener("click", (e) => {
    notesMap[s.id] = document.getElementById("sheet-note").value.trim();
    saveJson(STORAGE_NOTES, notesMap);
    e.target.textContent = "Nota guardada ✓";
    setTimeout(() => (e.target.textContent = "Guardar nota"), 1200);
  });

  document.getElementById("btn-consult").addEventListener("click", (e) => {
    const userNote = document.getElementById("sheet-note").value.trim();
    notesMap[s.id] = userNote;
    saveJson(STORAGE_NOTES, notesMap);
    const summary = [
      "Consulta de entrenamiento (RunPlan · plan.md):",
      `- Objetivos: San Silvestre 5K (5:30-5:40/km), 10K marzo (<6:00/km), Media octubre (<6:00/km).`,
      `- Zonas reales: Z2 136-150 bpm (7:50-8:30/km), Z4 165-177 bpm, FC máx 191 / reposo 52.`,
      `- Sesión planificada: ${s.title} (${s.short}) el ${dayObj ? dayObj.full : currentDay}.`,
      `- Estructura: ${s.main}`,
      `- Mis notas / dudas: ${userNote || "Sin dudas escritas, ¿algún consejo para hoy?"}`
    ].join("\n");
    copyCoachSummary(summary, e.target);
  });

  if (focusMove) {
    const row = document.querySelector(".day-picker-row");
    if (row) row.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

function openCompletedSheet(a) {
  const zone = getHrZone(a.pulso_medio);
  const fb = getCompletedFeedback(a);
  const note = notesMap[a.id] || "";

  const html = `
    <div class="purpose-box">
      <div class="purpose-k">Objetivo fisiológico · ¿Para qué sirvió?</div>
      <p class="purpose-v">${fb.purpose}</p>
    </div>

    <div class="feedback-grid">
      <div class="fb-card good">
        <div class="fb-title">✓ Lo bien hecho</div>
        <div>${fb.good}</div>
      </div>
      <div class="fb-card improve">
        <div class="fb-title">→ A mejorar</div>
        <div>${fb.improve}</div>
      </div>
    </div>

    <div class="detail-grid">
      <div class="detail-box"><div class="detail-k">Distancia / Tiempo</div><div class="detail-v">${a.distancia_km.toFixed(2).replace(".", ",")} km · ${a.tiempo}</div></div>
      <div class="detail-box"><div class="detail-k">Ritmo medio</div><div class="detail-v accent">${a.ritmo_medio}</div></div>
      <div class="detail-box"><div class="detail-k">Pulso med / máx</div><div class="detail-v">${a.pulso_medio} / ${a.pulso_max || "--"} bpm</div></div>
      <div class="detail-box"><div class="detail-k">Zona real (plan.md)</div><div class="detail-v" style="color:${zone.color};font-size:13px">${zone.label}</div></div>
      <div class="detail-box"><div class="detail-k">Cadencia / Zancada</div><div class="detail-v">${a.cadencia_ppm || "--"} ppm · ${a.zancada_cm || "--"} cm</div></div>
      <div class="detail-box"><div class="detail-k">Desnivel / VO2max</div><div class="detail-v">+${a.desnivel_m || 0} m · ${a.vo2max || "--"}</div></div>
    </div>

    <div class="notes-block">
      <p class="section-label">Sensaciones y notas (tibial / gemelo)</p>
      <textarea id="sheet-note" class="note-input" placeholder="Anota cómo te sentiste o cualquier duda para comentar con el entrenador...">${note}</textarea>
      <div class="action-stack">
        <button type="button" id="btn-consult" class="btn btn-primary">Consultar con el entrenador</button>
        <button type="button" id="btn-save-note" class="btn btn-soft">Guardar nota</button>
      </div>
    </div>
  `;

  openSheet(a.tipo_entreno, `${a.dia_semana} ${formatDateEs(a.fecha)} · ${a.nombre}`, html);

  document.getElementById("btn-save-note").addEventListener("click", (e) => {
    notesMap[a.id] = document.getElementById("sheet-note").value.trim();
    saveJson(STORAGE_NOTES, notesMap);
    e.target.textContent = "Nota guardada ✓";
    setTimeout(() => (e.target.textContent = "Guardar nota"), 1200);
  });

  document.getElementById("btn-consult").addEventListener("click", (e) => {
    const userNote = document.getElementById("sheet-note").value.trim();
    notesMap[a.id] = userNote;
    saveJson(STORAGE_NOTES, notesMap);
    const summary = [
      "Consulta sobre entreno completado (RunPlan · plan.md):",
      `- Plan: San Silvestre 5K (5:30-5:40/km) · 10K marzo (<6:00/km) · Z2 real 136-150 bpm.`,
      `- Entreno (${a.dia_semana} ${a.fecha}): ${a.tipo_entreno} · ${a.distancia_km} km en ${a.tiempo} · Ritmo ${a.ritmo_medio} · Pulso ${a.pulso_medio}/${a.pulso_max || "--"} bpm (${zone.label}) · Cadencia ${a.cadencia_ppm || "--"} ppm.`,
      `- Mis sensaciones / dudas: ${userNote || "¿Cómo ves este entreno respecto a mi plan y qué ajusto en el siguiente?"}`
    ].join("\n");
    copyCoachSummary(summary, e.target);
  });
}

// ============================================================================
// INICIALIZACIÓN
// ============================================================================
document.getElementById("sheet-close").addEventListener("click", closeSheet);
backdrop.addEventListener("click", (e) => {
  if (e.target === backdrop) closeSheet();
});

document.getElementById("btn-reset-week").addEventListener("click", () => {
  schedule = getDefaultSchedule();
  doneMap = {};
  saveJson(STORAGE_SCHEDULE, schedule);
  saveJson(STORAGE_DONE, doneMap);
  renderAgenda();
});

document.getElementById("btn-show-all").addEventListener("click", () => {
  showAll = !showAll;
  renderWorkoutList();
});

async function init() {
  renderAgenda();

  try {
    const res = await fetch("./entrenamientos.json", { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    allActivities = data.actividades || [];

    if (data.sincronizado_en) {
      const syncDate = new Date(data.sincronizado_en);
      document.getElementById("sync-status").textContent =
        `${data.dispositivo || "Garmin"} · Sync ${syncDate.toLocaleDateString("es-ES", { day: "numeric", month: "short" })}`;
    }

    renderWeeklySummary();
    renderWorkoutList();
  } catch {
    document.getElementById("workout-list").innerHTML =
      `<div class="empty-msg">No se pudo cargar entrenamientos.json.</div>`;
  }

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}

init();
