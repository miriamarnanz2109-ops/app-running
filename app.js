// ============================================================================
// RunPlan PWA · App de running a largo plazo (3 fases / bloques)
// Lee entrenamientos.json y plan_semanal.json · Sin chat ni APIs externas
// ============================================================================

const STORAGE_ACTIVE_PHASE = "runplan_active_phase_v3";
const STORAGE_SCHEDULES = "runplan_schedules_by_phase_v3";
const STORAGE_DONE = "runplan_done_by_phase_v3";
const STORAGE_NOTES = "runplan_notes_v3";
const STORAGE_LEGS = "runplan_legs_status_v1";

// Tus 2 sesiones fijas de gimnasio según plan.md (movibles en la agenda)
const GYM_SESSIONS = [
  {
    id: "gym_upper",
    isGym: true,
    defaultDay: "mar",
    color: "#8b5cf6",
    tag: "Gimnasio",
    title: "Gym · Tren Superior",
    short: "Pecho, espalda y hombro",
    purpose: "Tonificar tren superior y mejorar tu postura de braceo sin cargar piernas.",
    pace: "Controlado",
    hr: "Moderada",
    warmup: "5 min movilidad de hombros y escápulas.",
    main: "Pecho, espalda y hombro (3×10–12) + core suave.",
    cooldown: "Estiramientos suaves de espalda y pecho."
  },
  {
    id: "gym_legs",
    isGym: true,
    defaultDay: "jue",
    color: "#8b5cf6",
    tag: "Gimnasio",
    title: "Gym · Pierna y Glúteo",
    short: "Hip thrust, búlgaras, prensa, gemelos",
    purpose: "Fortalecer glúteo, cuádriceps y gemelos para correr más estable y prevenir molestias.",
    pace: "Sin llegar al fallo",
    hr: "Moderada",
    warmup: "5 min movilidad de cadera y activación de glúteo.",
    main: "Hip thrust, búlgaras, rulo de cuádriceps, prensa y gemelos (deja 2 reps en recámara antes de días clave).",
    cooldown: "Estiramiento suave de gemelo, sóleo y tibial anterior."
  }
];

const DAYS = [
  { key: "lun", short: "Lun", full: "Lunes" },
  { key: "mar", short: "Mar", full: "Martes" },
  { key: "mie", short: "Mié", full: "Miércoles" },
  { key: "jue", short: "Jue", full: "Jueves" },
  { key: "vie", short: "Vie", full: "Viernes" },
  { key: "sab", short: "Sáb", full: "Sábado" },
  { key: "dom", short: "Dom", full: "Domingo" }
];

let planData = null;
let allActivities = [];
let activePhaseId = localStorage.getItem(STORAGE_ACTIVE_PHASE) || "san_silvestre";
let activeMainTab = "agenda";
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth(); // 0-11
let showAll = false;
let draggingSessionId = null;

const MONTHS_ES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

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

let schedulesByPhase = loadJson(STORAGE_SCHEDULES, {});
let doneByPhase = loadJson(STORAGE_DONE, {});
let notesMap = loadJson(STORAGE_NOTES, {});

function getActivePhase() {
  if (!planData || !planData.bloques.length) return null;
  return planData.bloques.find((b) => b.id === activePhaseId) || planData.bloques[0];
}

function getPhaseAllSessions(phase) {
  if (!phase || phase.estado !== "activo") return [];
  return [...phase.sesiones, ...GYM_SESSIONS];
}

function getPhaseSchedule(phase) {
  if (!schedulesByPhase[phase.id]) {
    const def = {};
    getPhaseAllSessions(phase).forEach((s) => { def[s.id] = s.defaultDay; });
    schedulesByPhase[phase.id] = def;
  } else {
    // Asegurar que las 2 sesiones de gimnasio existan si el usuario ya tenía schedule guardado
    GYM_SESSIONS.forEach((g) => {
      if (!schedulesByPhase[phase.id][g.id]) schedulesByPhase[phase.id][g.id] = g.defaultDay;
    });
  }
  return schedulesByPhase[phase.id];
}

function getPhaseDone(phase) {
  if (!doneByPhase[phase.id]) doneByPhase[phase.id] = {};
  return doneByPhase[phase.id];
}

// ============================================================================
// ZONAS Y ANÁLISIS SEGÚN META ACTIVA + PLAN.MD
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

function getCompletedFeedback(a, phase) {
  const tipo = (a.tipo_entreno || "").toLowerCase();
  const hr = Number(a.pulso_medio || 0);
  const maxHr = Number(a.pulso_max || 0);
  const pace = a.ritmo_medio || "--";
  const dist = Number(a.distancia_km || 0);
  const cad = Number(a.cadencia_ppm || 0);
  const pId = phase.id;

  // 1. Test / Ritmo fuerte
  if (tipo.includes("fuerte") || (tipo.includes("test") && hr >= 170)) {
    if (pId === "san_silvestre") {
      return {
        purpose: "Comprobar que tienes el ritmo de la San Silvestre (5:30–5:40 /km) en las piernas.",
        good: `Clavaste el ritmo objetivo (${pace}) con una cadencia muy viva (${cad || 180} ppm).`,
        improve: `El pulso fue al límite (${hr} med / ${maxHr} máx, Z5): no repitas tests máximos para cuidar tibial y gemelo.`
      };
    }
    if (pId === "10k_marzo") {
      return {
        purpose: "Evaluar tu techo de velocidad como referencia para tu bloque 10K sub-60'.",
        good: `Ir a ${pace} demuestra margen sobrado de velocidad respecto a tu objetivo de 6:00 /km en 10K.`,
        improve: `Con ${hr} bpm de media (Z5) es insostenible 10 km: en este bloque busca bloques más largos en Z4 (165–177 bpm) a 5:45–5:55 /km.`
      };
    }
    return {
      purpose: "Estímulo anaeróbico puntual que aporta velocidad de reserva para tu Media Maratón.",
      good: `Excelente velocidad punta (${pace}) y mecánica de carrera (${cad || 180} ppm).`,
      improve: `Para 21K prioriza controlar el esfuerzo en Z2–Z3 y alargar distancia antes que vaciarte en Z5 (${maxHr} bpm).`
    };
  }

  // 2. Series / Ritmo objetivo
  if (tipo.includes("series") || tipo.includes("ritmo objetivo")) {
    return {
      purpose:
        pId === "san_silvestre"
          ? "Afinar la velocidad específica de 5K (5:30–5:40 /km) y tolerancia en Z4–Z5."
          : pId === "10k_marzo"
          ? "Subir tu umbral de lactato para sostener < 6:00 /km durante 10 kilómetros."
          : "Mantener eficiencia rápida mientras construyes volumen de Media Maratón.",
      good: `Buen estímulo de calidad llegando a ${maxHr} bpm de máxima con ${pace} global.`,
      improve:
        pId === "media_maraton"
          ? "En fase de Media Maratón conviene alargar las repeticiones (2000–3000 m a 5:50–6:00 /km) y controlar la recuperación."
          : "Deja 48 h suaves después y evita colocar tu día de pierna de gimnasio justo antes de las series."
    };
  }

  // 3. Progresivo
  if (tipo.includes("progresivo")) {
    return {
      purpose: `Enseñar al cuerpo a cambiar de ritmo con control pensando en tu meta ${phase.nombre} (${phase.ritmo_objetivo}).`,
      good: `Muy buen control del esfuerzo (${hr} bpm med / ${maxHr} máx a ${pace}) sin pasarte al inicio.`,
      improve: "Asegura los primeros 2 km claramente en Z2 (< 148 bpm) para llegar más entera al tramo final."
    };
  }

  // 4. Rodaje suave Z2 (<= 150 bpm)
  if (hr <= 150) {
    return {
      purpose:
        pId === "media_maraton"
          ? "Construir la base aeróbica de fondo necesaria para correr 21,1 km cómoda por debajo de 6:00 /km."
          : `Construir base aeróbica en Z2 (136–150 bpm) para bajar pulsaciones hacia tu ${phase.nombre}.`,
      good: `Cumpliste tu Zona 2 real de plan.md (${hr} bpm de media a ${pace}), sumando base sin fatiga.`,
      improve:
        pId === "media_maraton" && dist < 7
          ? `Buen pulso, pero para fase de Media Maratón intenta alargar progresivamente los rodajes base hacia 7–8 km.`
          : cad && cad < 165
          ? `Tu cadencia bajó a ${cad} ppm: da pasos algo más cortos y rápidos (y aprovecha arena llana si notas gemelos).`
          : "Mantén esta disciplina por pulso en días suaves: es lo que hará bajar tu ritmo en Z2 en pocas semanas."
    };
  }

  // 5. Zona 3 (151–164 bpm)
  if (hr <= 164) {
    return {
      purpose:
        pId === "media_maraton"
          ? "Ritmo aeróbico medio útil en tramos de tirada larga hacia 21K."
          : `Rodaje aeróbico; en fase de ${phase.nombre} conviene separar mejor Z2 suave y Z4 calidad.`,
      good: `Buen volumen (${dist.toFixed(2).replace(".", ",")} km) y constancia a ${pace}.`,
      improve: `El pulso subió a Z3 (${hr} bpm, por encima de tu Z2 de 136–150 bpm): si era rodaje suave, afloja un poco para recuperar mejor.`
    };
  }

  // 6. Zona 4 (>= 165 bpm)
  return {
    purpose:
      pId === "10k_marzo"
        ? "Trabajo de umbral (Z4) clave para acercarte al ritmo sub-6:00 /km en 10K."
        : `Esfuerzo de umbral (Z4); muy útil en días clave pero exigente si buscabas rodar suave.`,
    good: `Gran capacidad para sostener ${pace} durante ${dist.toFixed(2).replace(".", ",")} km (${hr} bpm med).`,
    improve: "Si la intención era rodaje suave te pasaste de pulso (Z4): compensa la siguiente salida en Z2 (< 150 bpm) en arena llana."
  };
}

// ============================================================================
// RENDERIZADO
// ============================================================================
function renderPhaseSelector() {
  const el = document.getElementById("phase-selector");
  el.innerHTML = planData.bloques
    .map(
      (b) => `
      <button type="button" class="phase-btn" role="tab"
        aria-selected="${b.id === activePhaseId ? "true" : "false"}"
        data-phase="${b.id}">
        ${b.etiqueta_corta}
      </button>`
    )
    .join("");

  el.querySelectorAll(".phase-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      activePhaseId = btn.dataset.phase;
      localStorage.setItem(STORAGE_ACTIVE_PHASE, activePhaseId);
      renderAll();
    });
  });
}

function renderGoalAndWeek() {
  const phase = getActivePhase();
  if (!phase) return;

  // Días restantes hasta la fecha de la meta activa
  const [y, m, d] = phase.fecha_objetivo.split("-").map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysLeft = Math.max(0, Math.round((target - today) / 86400000));

  document.getElementById("goal-pill").textContent =
    daysLeft === 0 ? `🏁 Hoy · ${phase.distancia}` : `${daysLeft} días · ${phase.distancia}`;
  document.getElementById("goal-title").textContent = `${phase.nombre} · ${phase.periodo}`;
  document.getElementById("goal-focus").textContent = phase.enfoque;
  document.getElementById("goal-pace").textContent = phase.ritmo_objetivo;
  document.getElementById("agenda-label").textContent = `Semana tipo · ${phase.nombre}`;

  const { monIso, sunIso } = getCurrentWeekBounds();
  const weekRuns = allActivities.filter((a) => a.fecha >= monIso && a.fecha <= sunIso);
  const totalKm = weekRuns.reduce((sum, a) => sum + Number(a.distancia_km || 0), 0);
  const goalKm = phase.km_semanales || 22;
  const pct = Math.min(100, Math.round((totalKm / goalKm) * 100));

  document.getElementById("week-km").innerHTML = `${totalKm.toFixed(2).replace(".", ",")}<span>km</span>`;
  document.getElementById("week-runs").textContent = `${weekRuns.length} / 4`;
  document.getElementById("week-goal-km").textContent =
    phase.estado === "activo" ? `Objetivo bloque: ${goalKm} km` : "Bloque aún no iniciado";
  document.getElementById("week-bar").style.width = `${pct}%`;
}

function renderAgenda() {
  const phase = getActivePhase();
  if (!phase) return;

  const grid = document.getElementById("week-grid");
  const resetBtn = document.getElementById("btn-reset-week");
  const hint = document.querySelector(".agenda-hint");

  // Si es una meta futura (10K o Media), no inventamos entrenos todavía
  if (phase.estado !== "activo" || !phase.sesiones.length) {
    resetBtn.hidden = true;
    if (hint) hint.hidden = true;
    grid.innerHTML = `
      <div class="card" style="text-align:center; padding: 22px 18px;">
        <div class="purpose-k" style="margin-bottom:6px">Próxima meta · Pendiente de calibrar</div>
        <p style="margin:0 0 14px; font-size:13px; color:var(--muted);">
          ${phase.mensaje_pendiente || "Se programará con tus datos reales de Garmin cuando empieces esta fase."}
        </p>
        <button type="button" id="btn-back-active" class="btn btn-soft" style="max-width:240px; margin:0 auto;">
          Volver a tu plan activo (5K)
        </button>
      </div>
    `;
    const backBtn = document.getElementById("btn-back-active");
    if (backBtn) {
      backBtn.addEventListener("click", () => {
        activePhaseId = planData.meta_por_defecto || "san_silvestre";
        localStorage.setItem(STORAGE_ACTIVE_PHASE, activePhaseId);
        renderAll();
      });
    }
    return;
  }

  resetBtn.hidden = false;
  if (hint) hint.hidden = false;

  const schedule = getPhaseSchedule(phase);
  const doneMap = getPhaseDone(phase);
  const allSessions = getPhaseAllSessions(phase);

  // Aviso inteligente: Gym Pierna justo el día antes de Series
  const warnEl = document.getElementById("gym-warning");
  const dayOrder = ["lun", "mar", "mie", "jue", "vie", "sab", "dom"];
  const legsIdx = dayOrder.indexOf(schedule["gym_legs"]);
  const seriesSession = phase.sesiones.find((s) => s.id.includes("s2"));
  const seriesIdx = seriesSession ? dayOrder.indexOf(schedule[seriesSession.id]) : -1;
  if (legsIdx !== -1 && seriesIdx !== -1 && ((legsIdx + 1) % 7 === seriesIdx || legsIdx === seriesIdx)) {
    warnEl.textContent = "💡 Consejo tibial/gemelo: has puesto Gym Pierna justo antes o el mismo día que las Series. Mejor separarlos 24–48 h.";
    warnEl.classList.remove("hidden");
  } else {
    warnEl.classList.add("hidden");
  }

  grid.innerHTML = DAYS.map((day) => {
    const sessions = allSessions.filter((s) => schedule[s.id] === day.key);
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
                  <button type="button" class="icon-btn" data-move="${s.id}" title="Mover a otro día">Mover</button>
                  <button type="button" class="icon-btn ${isDone ? "checked" : ""}" data-done="${s.id}" title="Marcar hecho">✓</button>
                </div>
              </div>
            `;
          })
          .join("")
      : `<div class="day-empty">Día libre · descanso</div>`;

    return `
      <div class="day-row" data-day="${day.key}">
        <div class="day-name">${day.short}</div>
        <div class="day-slot">${content}</div>
      </div>
    `;
  }).join("");

  grid.querySelectorAll("[data-open-plan]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const s = allSessions.find((x) => x.id === btn.dataset.openPlan);
      if (s) openPlannedSheet(s, phase);
    });
  });

  grid.querySelectorAll("[data-move]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const s = allSessions.find((x) => x.id === btn.dataset.move);
      if (s) openPlannedSheet(s, phase, true);
    });
  });

  grid.querySelectorAll("[data-done]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const id = btn.dataset.done;
      doneMap[id] = !doneMap[id];
      saveJson(STORAGE_DONE, doneByPhase);
      renderAgenda();
    });
  });

  grid.querySelectorAll("[data-session]").forEach((chip) => {
    chip.addEventListener("dragstart", () => { draggingSessionId = chip.dataset.session; });
    chip.addEventListener("dragend", () => { draggingSessionId = null; });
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
        saveJson(STORAGE_SCHEDULES, schedulesByPhase);
        renderAgenda();
      }
    });
  });
}

function renderWorkoutList() {
  const phase = getActivePhase();
  const listEl = document.getElementById("workout-list");
  const btnMore = document.getElementById("btn-show-all");
  document.getElementById("total-count").textContent = `${allActivities.length} sesiones`;

  if (!allActivities.length) {
    listEl.innerHTML = `<div class="empty-msg">No hay actividades en entrenamientos.json.</div>`;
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
      if (act && phase) openCompletedSheet(act, phase);
    });
  });
}

function renderAll() {
  renderPhaseSelector();
  renderGoalAndWeek();
  renderAgenda();
  renderWorkoutList();
  renderMonthlyCalendar();
}

// ============================================================================
// CALENDARIO MENSUAL PDF (Lunes a Domingo · Respeta localStorage + Garmin)
// ============================================================================
function renderMonthlyCalendar() {
  const phase = getActivePhase();
  if (!phase) return;

  const monthTitle = `${MONTHS_ES[calMonth]} ${calYear}`;
  document.getElementById("cal-month-label").textContent = monthTitle;
  document.getElementById("pdf-month-title").textContent = monthTitle;
  document.getElementById("pdf-meta-name").textContent = phase.nombre;
  document.getElementById("pdf-meta-pace").textContent = phase.ritmo_objetivo;

  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  document.getElementById("pdf-footer-left").textContent = `RunPlan · ${monthTitle}`;
  document.getElementById("pdf-footer-right").textContent = `Meta activa: ${phase.nombre} (${phase.ritmo_objetivo})`;

  const firstDay = new Date(calYear, calMonth, 1);
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  // Lunes = 0 ... Domingo = 6
  const startOffset = (firstDay.getDay() + 6) % 7;

  const activeBlock =
    planData.bloques.find((b) => b.estado === "activo") || phase;
  const schedule = getPhaseSchedule(activeBlock);
  const weekdayKeys = ["lun", "mar", "mie", "jue", "vie", "sab", "dom"];

  // Índice de actividades de Garmin por fecha YYYY-MM-DD
  const actsByDate = {};
  allActivities.forEach((a) => {
    if (!actsByDate[a.fecha]) actsByDate[a.fecha] = [];
    actsByDate[a.fecha].push(a);
  });

  let cellsHtml = "";
  for (let i = 0; i < startOffset; i++) {
    cellsHtml += `<div class="m-cell outside"></div>`;
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${calYear}-${String(calMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const dt = new Date(calYear, calMonth, d);
    const wdKey = weekdayKeys[(dt.getDay() + 6) % 7];

    const isToday = iso === todayIso;
    const isRaceDay = iso === phase.fecha_objetivo;
    const doneActs = actsByDate[iso] || [];
    const plannedSessions =
      activeBlock.estado === "activo"
        ? getPhaseAllSessions(activeBlock).filter((s) => schedule[s.id] === wdKey)
        : [];

    let tagsHtml = "";

    // 1. Día de carrera objetivo
    if (isRaceDay) {
      tagsHtml += `<div class="m-tag race">🏁 ${phase.nombre}</div>`;
    }

    // 2. Entrenos completados registrados en Garmin (entrenamientos.json)
    doneActs.forEach((a) => {
      tagsHtml += `<div class="m-tag done">✓ ${a.distancia_km.toFixed(1).replace(".", ",")}k · ${a.ritmo_medio.replace(" /km", "")}</div>`;
    });

    // 3. Entrenos planificados (para hoy o días futuros sin registro Garmin aún, hasta la fecha objetivo si es el bloque activo)
    if (!doneActs.length && !isRaceDay && iso >= todayIso && (!activeBlock.fecha_objetivo || iso <= activeBlock.fecha_objetivo)) {
      plannedSessions.forEach((s) => {
        tagsHtml += `<div class="m-tag ${s.isGym ? "gym" : "plan"}">${s.title}</div>`;
      });
    }

    cellsHtml += `
      <div class="m-cell ${isToday ? "today" : ""} ${isRaceDay ? "race-day" : ""}">
        <div class="m-day-num">${d}</div>
        ${tagsHtml}
      </div>
    `;
  }

  document.getElementById("month-grid").innerHTML = cellsHtml;
}

// ============================================================================
// BOTTOM SHEET (DETALLE PROPUESTO O COMPLETADO)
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

async function copySessionData(text, btnEl) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
  }
  btnEl.textContent = "¡Datos copiados! ✓";
  setTimeout(() => {
    btnEl.textContent = "Copiar datos de sesión";
  }, 2200);
}

function openPlannedSheet(s, phase, focusMove = false) {
  const schedule = getPhaseSchedule(phase);
  const currentDay = schedule[s.id] || s.defaultDay;
  const dayObj = DAYS.find((d) => d.key === currentDay);
  const note = notesMap[s.id] || "";

  const html = `
    <div class="purpose-box">
      <div class="purpose-k">¿Para qué sirve? · Meta: ${phase.nombre}</div>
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
      <p class="section-label">Tus notas o sensaciones</p>
      <textarea id="sheet-note" class="note-input" placeholder="Ej: hoy noto el gemelo cargado, ¿lo paso a arena llana?">${note}</textarea>
      <div class="action-stack">
        <button type="button" id="btn-copy" class="btn btn-primary">Copiar datos de sesión</button>
        <button type="button" id="btn-save-note" class="btn btn-soft">Guardar nota</button>
      </div>
    </div>
  `;

  openSheet(s.title, `${phase.nombre} · ${s.tag} · ${dayObj ? dayObj.full : ""}`, html);

  document.querySelectorAll("[data-pick-day]").forEach((btn) => {
    btn.addEventListener("click", () => {
      schedule[s.id] = btn.dataset.pickDay;
      saveJson(STORAGE_SCHEDULES, schedulesByPhase);
      renderAgenda();
      openPlannedSheet(s, phase);
    });
  });

  document.getElementById("btn-save-note").addEventListener("click", (e) => {
    notesMap[s.id] = document.getElementById("sheet-note").value.trim();
    saveJson(STORAGE_NOTES, notesMap);
    e.target.textContent = "Nota guardada ✓";
    setTimeout(() => (e.target.textContent = "Guardar nota"), 1200);
  });

  document.getElementById("btn-copy").addEventListener("click", (e) => {
    const userNote = document.getElementById("sheet-note").value.trim();
    notesMap[s.id] = userNote;
    saveJson(STORAGE_NOTES, notesMap);
    const summary = [
      `Sesión planificada · Meta activa: ${phase.nombre} (${phase.ritmo_objetivo})`,
      `- Entreno: ${s.title} (${s.short}) · Día: ${dayObj ? dayObj.full : currentDay}`,
      `- Para qué sirve: ${s.purpose}`,
      `- Estructura: ${s.main}`,
      `- Zonas plan.md: Z2 136–150 bpm · Z4 165–177 bpm · FC máx 191 / reposo 52`,
      `- Mis notas: ${userNote || "Sin notas"}`
    ].join("\n");
    copySessionData(summary, e.target);
  });

  if (focusMove) {
    const row = document.querySelector(".day-picker-row");
    if (row) row.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

function openCompletedSheet(a, phase) {
  const zone = getHrZone(a.pulso_medio);
  const fb = getCompletedFeedback(a, phase);
  const note = notesMap[a.id] || "";

  const html = `
    <div class="purpose-box">
      <div class="purpose-k">¿Para qué sirvió? · Enfoque ${phase.nombre}</div>
      <p class="purpose-v">${fb.purpose}</p>
    </div>

    <div class="feedback-grid">
      <div class="fb-card good">
        <div class="fb-title">✓ Lo bien hecho</div>
        <div>${fb.good}</div>
      </div>
      <div class="fb-card improve">
        <div class="fb-title">→ A mejorar (${phase.etiqueta_corta})</div>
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
      <textarea id="sheet-note" class="note-input" placeholder="Anota tus sensaciones o dudas sobre esta sesión...">${note}</textarea>
      <div class="action-stack">
        <button type="button" id="btn-copy" class="btn btn-primary">Copiar datos de sesión</button>
        <button type="button" id="btn-save-note" class="btn btn-soft">Guardar nota</button>
      </div>
    </div>
  `;

  openSheet(a.tipo_entreno, `${a.dia_semana} ${formatDateEs(a.fecha)} · ${phase.nombre}`, html);

  document.getElementById("btn-save-note").addEventListener("click", (e) => {
    notesMap[a.id] = document.getElementById("sheet-note").value.trim();
    saveJson(STORAGE_NOTES, notesMap);
    e.target.textContent = "Nota guardada ✓";
    setTimeout(() => (e.target.textContent = "Guardar nota"), 1200);
  });

  document.getElementById("btn-copy").addEventListener("click", (e) => {
    const userNote = document.getElementById("sheet-note").value.trim();
    notesMap[a.id] = userNote;
    saveJson(STORAGE_NOTES, notesMap);
    const summary = [
      `Entreno completado · Meta activa: ${phase.nombre} (${phase.ritmo_objetivo})`,
      `- Fecha: ${a.dia_semana} ${a.fecha} · ${a.tipo_entreno}`,
      `- Datos: ${a.distancia_km} km en ${a.tiempo} · Ritmo ${a.ritmo_medio} · Pulso ${a.pulso_medio}/${a.pulso_max || "--"} bpm (${zone.label}) · Cadencia ${a.cadencia_ppm || "--"} ppm`,
      `- Lo bien hecho: ${fb.good}`,
      `- A mejorar: ${fb.improve}`,
      `- Mis notas: ${userNote || "Sin notas"}`
    ].join("\n");
    copySessionData(summary, e.target);
  });
}

// ============================================================================
// EVENTOS E INICIALIZACIÓN
// ============================================================================
document.getElementById("sheet-close").addEventListener("click", closeSheet);
backdrop.addEventListener("click", (e) => {
  if (e.target === backdrop) closeSheet();
});

document.getElementById("btn-reset-week").addEventListener("click", () => {
  const phase = getActivePhase();
  if (!phase) return;
  const def = {};
  getPhaseAllSessions(phase).forEach((s) => { def[s.id] = s.defaultDay; });
  schedulesByPhase[phase.id] = def;
  doneByPhase[phase.id] = {};
  saveJson(STORAGE_SCHEDULES, schedulesByPhase);
  saveJson(STORAGE_DONE, doneByPhase);
  renderAgenda();
  renderMonthlyCalendar();
});

document.getElementById("btn-show-all").addEventListener("click", () => {
  showAll = !showAll;
  renderWorkoutList();
});

// Pestañas principales (Agenda / Calendario PDF / Zonas y 5K)
document.querySelectorAll("[data-main-tab]").forEach((btn) => {
  btn.addEventListener("click", () => {
    activeMainTab = btn.dataset.mainTab;
    document.querySelectorAll("[data-main-tab]").forEach((b) => {
      b.setAttribute("aria-selected", b === btn ? "true" : "false");
    });
    document.getElementById("view-agenda").classList.toggle("hidden", activeMainTab !== "agenda");
    document.getElementById("view-calendario").classList.toggle("hidden", activeMainTab !== "calendario");
    document.getElementById("view-zonas").classList.toggle("hidden", activeMainTab !== "zonas");
    if (activeMainTab === "calendario") renderMonthlyCalendar();
  });
});

// Semáforo rápido de piernas (tibial / gemelo)
const LEGS_TIPS = {
  ok: "Piernas frescas ✓ Puedes hacer tu sesión normal en asfalto o arena llana.",
  mid: "Algo cargadas: haz el rodaje en zona de arena llana, respeta Z2 (<150 bpm) y añade 3 min de estiramiento de gemelo.",
  warn: "Molestia en tibial/gemelo: hoy prioriza descanso, tren superior o caminata suave. Evita impacto en asfalto."
};

function renderLegsStatus() {
  const cur = localStorage.getItem(STORAGE_LEGS) || "";
  document.querySelectorAll(".leg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.leg === cur);
  });
  if (cur && LEGS_TIPS[cur]) {
    document.getElementById("legs-tip").textContent = LEGS_TIPS[cur];
  }
}

document.querySelectorAll(".leg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    localStorage.setItem(STORAGE_LEGS, btn.dataset.leg);
    renderLegsStatus();
  });
});

// Simulador 5K (Zonas y 5K)
function formatPaceSec(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

function renderSimulator() {
  const slider = document.getElementById("pace-slider");
  if (!slider) return;
  const p = Number(slider.value);
  const tot = p * 5;
  document.getElementById("sim-pace-label").textContent = `${formatPaceSec(p)} /km`;
  document.getElementById("sim-total").textContent = `${Math.floor(tot / 60)}:${tot % 60 < 10 ? "0" : ""}${tot % 60}`;

  const splits = [
    { k: "Km 1", off: 7, n: "Suave" },
    { k: "Km 2", off: 2, n: "Crucero" },
    { k: "Km 3", off: 0, n: "Constante" },
    { k: "Km 4", off: -2, n: "Foco" },
    { k: "Km 5", off: -7, n: "Remate" }
  ];
  document.getElementById("sim-splits").innerHTML = splits
    .map(
      (s) => `
      <div class="sim-split-card">
        <div class="sim-split-km">${s.k}</div>
        <div class="sim-split-val">${formatPaceSec(p + s.off)}</div>
        <div class="sim-split-note">${s.n}</div>
      </div>`
    )
    .join("");
}

const paceSlider = document.getElementById("pace-slider");
if (paceSlider) paceSlider.addEventListener("input", renderSimulator);

document.getElementById("btn-prev-month").addEventListener("click", () => {
  calMonth -= 1;
  if (calMonth < 0) { calMonth = 11; calYear -= 1; }
  renderMonthlyCalendar();
});

document.getElementById("btn-next-month").addEventListener("click", () => {
  calMonth += 1;
  if (calMonth > 11) { calMonth = 0; calYear += 1; }
  renderMonthlyCalendar();
});

document.getElementById("btn-download-pdf").addEventListener("click", () => {
  renderMonthlyCalendar();
  window.print();
});

async function init() {
  try {
    const [planRes, actRes] = await Promise.all([
      fetch("./plan_semanal.json", { cache: "no-store" }),
      fetch("./entrenamientos.json", { cache: "no-store" })
    ]);

    if (!planRes.ok) throw new Error("plan_semanal.json");
    planData = await planRes.json();

    if (!planData.bloques.some((b) => b.id === activePhaseId)) {
      activePhaseId = planData.meta_por_defecto || planData.bloques[0].id;
    }

    if (actRes.ok) {
      const actJson = await actRes.json();
      allActivities = actJson.actividades || [];
      if (actJson.sincronizado_en) {
        const syncDate = new Date(actJson.sincronizado_en);
        document.getElementById("sync-status").textContent =
          `${actJson.dispositivo || "Garmin"} · Sync ${syncDate.toLocaleDateString("es-ES", { day: "numeric", month: "short" })}`;
      }
    }

    renderAll();
  } catch {
    document.getElementById("workout-list").innerHTML =
      `<div class="empty-msg">No se pudieron cargar los datos del plan o entrenamientos.</div>`;
  }

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });
  }

  renderLegsStatus();
  renderSimulator();
}

init();
