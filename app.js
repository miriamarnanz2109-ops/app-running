// ============================================================================
// RunPlan PWA · Lógica principal
// Lee entrenamientos.json + aplica reglas de plan.md (Zonas reales dic 2026)
// ============================================================================

const STORAGE_NEXT_IDX = "runplan_next_idx_v1";
const STORAGE_LOGS = "runplan_logs_v1";
const WEEKLY_GOAL_KM = 22;
const WEEKLY_GOAL_RUNS = 4;

// Cola de próximos entrenamientos hacia la San Silvestre (31 dic) según plan.md
const UPCOMING_PLAN = [
  {
    id: "R1",
    category: "easy",
    badge: "Rodaje Z2 · Pulso",
    title: "Rodaje Suave Z2 por Pulso",
    desc: "Cierra tu 4ª salida semanal sin fatiga. Ideal en zona de arena llana para cuidar tibial y gemelo.",
    dist: "35–40 min",
    pace: "7:50–8:30 /km",
    hr: "136–150 bpm",
    steps: [
      "5 min calentamiento muy suave (< 138 bpm).",
      "25–30 min mirando SOLO el pulso (136–150 bpm). Si sube en cuesta, camina 20 s.",
      "5 min caminando + movilidad de tobillo y tibial anterior."
    ],
    tip: "Manda el pulso, no el ritmo. Respetar la Z2 hoy es lo que hará bajar tus pulsaciones en enero."
  },
  {
    id: "C1",
    category: "quality",
    badge: "Series 5K · Calidad",
    title: "Series Específicas 5×600 m",
    desc: "Acostumbra piernas y cabeza a correr ligeramente más rápido que tu objetivo de 5:35 /km.",
    dist: "~5,5 km",
    pace: "5:20–5:30 /km",
    hr: "172–186 bpm",
    steps: [
      "10–12 min trote muy suave (Z1–Z2) + 3 rectas de 60 m.",
      "5 × 600 m a 5:20–5:30 /km (3:12–3:18 c/u). Rec: 2 min caminando.",
      "8–10 min trote suave o caminar para enfriar."
    ],
    tip: "Evita hacer tu día de pierna de gimnasio justo el día antes de estas series."
  },
  {
    id: "R2",
    category: "easy",
    badge: "Rodaje Z2 + Rectas",
    title: "Rodaje Z2 + 4 Rectas de 80 m",
    desc: "Recuperación activa en Z2 rematando con 4 rectas alegres para mantener cadencia viva.",
    dist: "30–35 min",
    pace: "7:50–8:30 /km",
    hr: "136–148 bpm",
    steps: [
      "28–30 min muy suaves en 136–148 bpm (mejor en arena llana).",
      "4 × 80 m progresivos (~5:10 /km, rec 1 min caminando)."
    ],
    tip: "Las 4 rectas finales despiertan la zancada sin sumar fatiga cardiovascular."
  },
  {
    id: "C2",
    category: "quality",
    badge: "Progresivo · Z2 → Z4",
    title: "Progresivo Controlado (5,5 km)",
    desc: "Escalera exacta a tu curva de diciembre: empieza suave y termina en ritmo umbral.",
    dist: "5,5 km",
    pace: "8:00 → 6:15 /km",
    hr: "142 → 175 bpm",
    steps: [
      "Km 1–2: Z2 suave (138–148 bpm, ~8:00 /km).",
      "Km 3: Z3 medio (152–162 bpm, ~7:10 /km).",
      "Km 4–5: Z4 controlado (166–176 bpm, ~6:15–6:35 /km) + 500 m suave."
    ],
    tip: "Te dará confianza mental para sostener el esfuerzo en los km 3 y 4 de la San Silvestre."
  },
  {
    id: "C3",
    category: "quality",
    badge: "Test Ritmo 5K",
    title: "Activación 3×1000 m ritmo 5K",
    desc: "Última sesión de calidad antes del 31 dic (ideal 26–27 dic). Interioriza 5:35 /km.",
    dist: "~5,5 km",
    pace: "5:30–5:40 /km",
    hr: "168–182 bpm",
    steps: [
      "12 min suaves + 3 rectas cortas.",
      "3 × 1000 m exactos a 5:30–5:40 /km (rec 2'30 caminando).",
      "10 min trote muy suave."
    ],
    tip: "No vayas más rápido de 5:25 /km: buscamos control y confianza, no vaciarte."
  },
  {
    id: "R4",
    category: "easy",
    badge: "Activación · Pre-Carrera",
    title: "Trote Suave 20' + 4 Rectas",
    desc: "Ideal el 29 dic para activar piernas antes del descanso total del día 30.",
    dist: "~20 min",
    pace: "Suave + rectas",
    hr: "< 144 bpm",
    steps: [
      "15 min trote ultra suave (< 144 bpm).",
      "4 × 60 m progresivos alegres (rec 1 min) + 3 min caminando."
    ],
    tip: "A partir del 27 dic evita carga pesada de pierna en el gimnasio."
  },
  {
    id: "RACE",
    category: "race",
    badge: "🏁 31 Diciembre · Día D",
    title: "San Silvestre 5K",
    desc: "Objetivo 5:30–5:40 /km (27:30–28:20). Salida controlada y remate en el km 5.",
    dist: "5,00 km",
    pace: "5:30–5:40 /km",
    hr: "172–188 bpm",
    steps: [
      "Calentamiento (20 min antes): 8 min suave + 3 rectas de 50 m.",
      "Km 1: 5:42–5:48 (frena la euforia) · Km 2–4: 5:33–5:40 constantes.",
      "Km 5: vacía todo lo que quede (5:20–5:30)."
    ],
    tip: "En carrera es normal ver 180+ bpm. Corre por ritmo y respiración."
  }
];

let allActivities = [];
let showAll = false;
let nextIndex = Number(localStorage.getItem(STORAGE_NEXT_IDX) || 0) % UPCOMING_PLAN.length;

function getLogs() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_LOGS) || "{}");
  } catch {
    return {};
  }
}

function saveLog(id, data) {
  const logs = getLogs();
  logs[id] = { ...(logs[id] || {}), ...data };
  try {
    localStorage.setItem(STORAGE_LOGS, JSON.stringify(logs));
  } catch {}
}

// Clasificación de zona según plan.md (FC máx 191, Reposo 52)
function getHrZone(hr) {
  if (!hr) return { label: "Sin dato", color: "#8b97ad" };
  if (hr <= 135) return { label: "Z1 · Recuperación", color: "#38bdf8" };
  if (hr <= 150) return { label: "Z2 · Base Aeróbica", color: "#22c55e" };
  if (hr <= 164) return { label: "Z3 · Tempo", color: "#eab308" };
  if (hr <= 177) return { label: "Z4 · Umbral", color: "#f59e0b" };
  return { label: "Z5 · VO2max / 5K", color: "#f43f5e" };
}

// Análisis del entrenador en 2 frases comparando cada entreno con plan.md
function getCoachAnalysis(a) {
  const tipo = (a.tipo_entreno || "").toLowerCase();
  const hr = Number(a.pulso_medio || 0);
  const maxHr = Number(a.pulso_max || 0);
  const pace = a.ritmo_medio || "--";

  // 1. Test / Ritmo fuerte (ej. 4K a 5:37 /km)
  if (tipo.includes("fuerte") || tipo.includes("test") && hr >= 170) {
    return {
      tone: "high",
      verdict: "Ritmo cumplido · Pulso límite",
      text: `Has clavado el ritmo objetivo de tu San Silvestre (${pace} frente a 5:30–5:40 /km), aunque llevando el pulso al límite (${hr} bpm med / ${maxHr} máx, Z5). Demuestra que tienes el ritmo en las piernas, pero evita repetir esfuerzos máximos así en entrenamiento para no cargar tibial ni gemelo.`
    };
  }

  // 2. Series / Repeticiones de ritmo
  if (tipo.includes("series") || tipo.includes("ritmo objetivo")) {
    if (maxHr >= 182) {
      return {
        tone: "ok",
        verdict: "Calidad cumplida ✓",
        text: `Has cumplido el estímulo de velocidad de tu plan.md llegando a ${maxHr} bpm de máxima (Z5) con ${pace} de media global. Es el trabajo exacto para afinar el 5:30–5:40 /km; respeta ahora 48 h suaves y no metas pierna de gimnasio justo antes.`
      };
    }
    return {
      tone: "ok",
      verdict: "Objetivo cumplido ✓",
      text: `Buena sesión de cambios de ritmo (${pace} global, ${hr} bpm med / ${maxHr} máx), cumpliendo la intensidad sin pasarte de fatiga. Encaja muy bien para construir ritmo hacia tu 10K sub-60' de marzo.`
    };
  }

  // 3. Progresivo
  if (tipo.includes("progresivo")) {
    return {
      tone: "ok",
      verdict: "Cumplido ✓",
      text: `Has ejecutado muy bien la progresión con ${hr} bpm de media y pico controlado en Z4 (${maxHr} bpm) a ${pace}. Cumple el objetivo de tu plan.md de sostener ritmos alegres sin pasarte desde el primer kilómetro.`
    };
  }

  // 4. Técnica / Zancada / Benchmark
  if (tipo.includes("zancada") || tipo.includes("benchmark")) {
    return {
      tone: "ok",
      verdict: "Técnica cumplida ✓",
      text: `Sesión técnica cumplida (${pace} con ${hr} bpm de media y picos de ${maxHr} bpm) sin añadir fatiga innecesaria. Ayuda a mejorar cadencia y economía de carrera protegiendo tus gemelos y tibiales.`
    };
  }

  // 5. Rodajes suaves / Cinta
  if (tipo.includes("suave") || tipo.includes("cinta")) {
    if (hr <= 150) {
      return {
        tone: "ok",
        verdict: "Z2 cumplida ✓",
        text: `Has cumplido a la perfección tu Zona 2 real de plan.md (136–150 bpm) con ${hr} bpm de media a ${pace}. Este es exactamente el trabajo aeróbico que hará bajar tus pulsaciones sin sobrecargar tibiales ni gemelos.`
      };
    }
    if (hr <= 158) {
      return {
        tone: "warn",
        verdict: "Un poco pasado de pulso",
        text: `Te has pasado ligeramente de tu Zona 2 (136–150 bpm): a ${pace} el pulso se subió a ${hr} bpm (Z3 baja). En el próximo rodaje suave baja un punto el ritmo o corre en arena llana para mantenerte bajo 150 bpm.`
      };
    }
    return {
      tone: "warn",
      verdict: "Pasado de intensidad",
      text: `Para un rodaje suave te has pasado de pulso (${hr} bpm de media a ${pace}, entrando en Z3–Z4). Recuerda la regla de tu plan.md: en días suaves manda el pulso (136–150 bpm) aunque hoy salga a 7:50–8:30 /km.`
    };
  }

  // 6. Rodajes exigentes o aeróbicos generales
  if (hr >= 165) {
    return {
      tone: "warn",
      verdict: "Pasado si era rodaje",
      text: `Has rodado en Zona 4 (${hr} bpm de media a ${pace}), un esfuerzo propio de ritmo controlado de 10K y muy por encima de tu Z2 (136–150 bpm). Si buscabas un rodaje cómodo te has pasado de intensidad; compensa la siguiente salida rodando suave por pulso.`
    };
  }
  if (hr >= 151) {
    return {
      tone: "warn",
      verdict: "En Z3 (algo alto)",
      text: `Sesión en Zona 3 (${hr} bpm a ${pace}), justo por encima de tu Z2 real (136–150 bpm) pero por debajo de tu umbral. Para sumar volumen sin fatiga hacia el 10K y la Media, intenta mantener tus rodajes base debajo de 150 bpm.`
    };
  }

  return {
    tone: "ok",
    verdict: "Z2 cumplida ✓",
    text: `Buen control de pulso en Zona 2 (${hr} bpm a ${pace}), cumpliendo los parámetros de base aeróbica de tu plan.md. Mantener esta disciplina en rodajes suaves te permitirá rendir más en los días de series.`
  };
}

function formatTotalTime(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function formatDateEs(isoDate) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const months = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  return `${d} ${months[m - 1]}`;
}

// Calcula el lunes de la semana actual (o de la actividad más reciente si se abre en otra fecha)
function getCurrentWeekBounds() {
  const now = new Date();
  const day = now.getDay(); // 0 dom, 1 lun...
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon);
  const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
  const toIso = (dt) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  return { monIso: toIso(mon), sunIso: toIso(sun) };
}

function renderWeeklySummary(activities) {
  const { monIso, sunIso } = getCurrentWeekBounds();
  const weekRuns = activities.filter((a) => a.fecha >= monIso && a.fecha <= sunIso);

  const totalKm = weekRuns.reduce((sum, a) => sum + Number(a.distancia_km || 0), 0);
  const totalSec = weekRuns.reduce((sum, a) => sum + Number(a.tiempo_s || 0), 0);
  const avgHr = weekRuns.length
    ? Math.round(weekRuns.reduce((sum, a) => sum + Number(a.pulso_medio || 0), 0) / weekRuns.length)
    : null;

  const pct = Math.min(100, Math.round((totalKm / WEEKLY_GOAL_KM) * 100));

  document.getElementById("week-km").innerHTML = `${totalKm.toFixed(2).replace(".", ",")}<span>km</span>`;
  document.getElementById("week-goal").textContent = `Objetivo: ${WEEKLY_GOAL_KM} km · ${WEEKLY_GOAL_RUNS} días`;
  document.getElementById("week-bar").style.width = `${pct}%`;
  document.getElementById("week-runs").textContent = `${weekRuns.length} / ${WEEKLY_GOAL_RUNS}`;
  document.getElementById("week-time").textContent = totalSec ? formatTotalTime(totalSec) : "0m";
  document.getElementById("week-hr").textContent = avgHr ? `${avgHr} bpm` : "--";

  // Cuenta atrás San Silvestre (31 dic 2026)
  const raceDate = new Date(2026, 11, 31);
  const today = new Date();
  const todayClean = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const daysLeft = Math.max(0, Math.round((raceDate - todayClean) / 86400000));
  document.getElementById("countdown-pill").textContent =
    daysLeft === 0 ? "🏁 ¡Hoy es la San Silvestre!" : `${daysLeft} días · San Silvestre`;
}

function renderNextWorkout() {
  const w = UPCOMING_PLAN[nextIndex];
  const badge = document.getElementById("next-badge");
  badge.textContent = w.badge;
  badge.className = `badge ${w.category === "quality" ? "quality" : w.category === "race" ? "race" : ""}`;

  document.getElementById("next-title").textContent = w.title;
  document.getElementById("next-desc").textContent = w.desc;
  document.getElementById("next-dist").textContent = w.dist;
  document.getElementById("next-pace").textContent = w.pace;
  document.getElementById("next-hr").textContent = w.hr;
}

function renderWorkoutList() {
  const listEl = document.getElementById("workout-list");
  const btnMore = document.getElementById("btn-show-all");
  document.getElementById("total-count").textContent = `${allActivities.length} sesiones`;

  if (!allActivities.length) {
    listEl.innerHTML = `<div class="empty-msg">No se encontraron actividades en entrenamientos.json.</div>`;
    btnMore.hidden = true;
    return;
  }

  const visible = showAll ? allActivities : allActivities.slice(0, 8);
  listEl.innerHTML = visible
    .map((a) => {
      const zone = getHrZone(a.pulso_medio);
      return `
        <article class="workout-item">
          <div class="workout-left">
            <span class="type-dot" style="background:${zone.color}" title="${zone.label}"></span>
            <div class="workout-info">
              <div class="workout-top-row">
                <span class="workout-type">${a.tipo_entreno}</span>
                ${a.es_record ? `<span class="pr-tag">PR</span>` : ""}
              </div>
              <div class="workout-meta">
                ${a.dia_semana.slice(0, 3)} ${formatDateEs(a.fecha)} · ${a.distancia_km.toFixed(2).replace(".", ",")} km · ${a.ritmo_medio} · ${a.pulso_medio} bpm
              </div>
            </div>
          </div>
          <button class="btn-detail" type="button" data-id="${a.id}">Detalle</button>
        </article>
      `;
    })
    .join("");

  btnMore.hidden = allActivities.length <= 8;
  btnMore.textContent = showAll ? "Ver menos" : `Ver todos (${allActivities.length})`;

  listEl.querySelectorAll(".btn-detail").forEach((btn) => {
    btn.addEventListener("click", () => {
      const act = allActivities.find((x) => String(x.id) === btn.dataset.id);
      if (act) openActivitySheet(act);
    });
  });
}

// ============================================================================
// BOTTOM SHEET (Detalle de entreno pasado o próximo)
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

function openNextWorkoutSheet() {
  const w = UPCOMING_PLAN[nextIndex];
  const html = `
    <div class="detail-grid">
      <div class="detail-box"><div class="detail-k">Volumen</div><div class="detail-v">${w.dist}</div></div>
      <div class="detail-box"><div class="detail-k">Ritmo objetivo</div><div class="detail-v" style="color:var(--accent)">${w.pace}</div></div>
      <div class="detail-box"><div class="detail-k">Pulso objetivo</div><div class="detail-v">${w.hr}</div></div>
      <div class="detail-box"><div class="detail-k">Terreno ideal</div><div class="detail-v">${w.category === "easy" ? "Arena llana" : "Llano / Asfalto"}</div></div>
    </div>
    <p class="section-label">Estructura paso a paso</p>
    <ul class="steps-list">
      ${w.steps.map((s) => `<li>${s}</li>`).join("")}
    </ul>
    <div class="coach-note"><strong>Consejo:</strong> ${w.tip}</div>
  `;
  openSheet(w.title, w.badge, html);
}

function openActivitySheet(a) {
  const zone = getHrZone(a.pulso_medio);
  const analysis = getCoachAnalysis(a);
  const saved = getLogs()[a.id] || {};
  const rpeLabels = ["1 Muy mal", "2 Regular", "3 Bien", "4 Fuerte", "5 Top"];

  const html = `
    <div class="coach-analysis ${analysis.tone}">
      <div class="coach-analysis-head">
        <span class="coach-analysis-title">Análisis del entrenador</span>
        <span class="verdict-pill ${analysis.tone}">${analysis.verdict}</span>
      </div>
      <p class="coach-analysis-text">${analysis.text}</p>
    </div>

    <div class="detail-grid">
      <div class="detail-box"><div class="detail-k">Distancia</div><div class="detail-v">${a.distancia_km.toFixed(2).replace(".", ",")} km</div></div>
      <div class="detail-box"><div class="detail-k">Tiempo</div><div class="detail-v">${a.tiempo}</div></div>
      <div class="detail-box"><div class="detail-k">Ritmo medio</div><div class="detail-v" style="color:var(--accent)">${a.ritmo_medio}</div></div>
      <div class="detail-box"><div class="detail-k">Pulso med / máx</div><div class="detail-v">${a.pulso_medio} / ${a.pulso_max || "--"} bpm</div></div>
      <div class="detail-box"><div class="detail-k">Zona real (dic)</div><div class="detail-v" style="color:${zone.color};font-size:13px">${zone.label}</div></div>
      <div class="detail-box"><div class="detail-k">Cadencia / Zancada</div><div class="detail-v">${a.cadencia_ppm || "--"} ppm · ${a.zancada_cm || "--"} cm</div></div>
      <div class="detail-box"><div class="detail-k">Desnivel / Cal</div><div class="detail-v">+${a.desnivel_m || 0} m · ${a.calorias || "--"} kcal</div></div>
      <div class="detail-box"><div class="detail-k">VO2max Garmin</div><div class="detail-v">${a.vo2max || "--"}</div></div>
    </div>

    <div class="log-box">
      <p class="section-label" style="margin:0">Sensaciones y notas (tibial / gemelo)</p>
      <div class="rpe-row">
        ${rpeLabels
          .map(
            (lbl, idx) => `
          <button type="button" class="rpe-btn ${saved.rpe === idx + 1 ? "active" : ""}" data-rpe="${idx + 1}">
            ${idx + 1}
          </button>`
          )
          .join("")}
      </div>
      <textarea id="sheet-note" class="note-input" placeholder="¿Cómo te sentiste? ¿Notaste el tibial o gemelo cargado?">${saved.note || ""}</textarea>
      <button type="button" id="btn-save-log" class="btn btn-primary">Guardar sensaciones</button>
    </div>
  `;

  openSheet(a.tipo_entreno, `${a.dia_semana} ${formatDateEs(a.fecha)} · ${a.nombre}`, html);

  let selectedRpe = saved.rpe || null;
  document.querySelectorAll(".rpe-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedRpe = Number(btn.dataset.rpe);
      document.querySelectorAll(".rpe-btn").forEach((b) => b.classList.toggle("active", b === btn));
    });
  });

  document.getElementById("btn-save-log").addEventListener("click", () => {
    const note = document.getElementById("sheet-note").value.trim();
    saveLog(a.id, { rpe: selectedRpe, note });
    const saveBtn = document.getElementById("btn-save-log");
    saveBtn.textContent = "Guardado ✓";
    setTimeout(() => closeSheet(), 450);
  });
}

// ============================================================================
// EVENTOS E INICIO
// ============================================================================
document.getElementById("sheet-close").addEventListener("click", closeSheet);
backdrop.addEventListener("click", (e) => {
  if (e.target === backdrop) closeSheet();
});

document.getElementById("btn-next-detail").addEventListener("click", openNextWorkoutSheet);

document.getElementById("btn-swap-next").addEventListener("click", () => {
  nextIndex = (nextIndex + 1) % UPCOMING_PLAN.length;
  localStorage.setItem(STORAGE_NEXT_IDX, String(nextIndex));
  renderNextWorkout();
});

document.getElementById("btn-next-done").addEventListener("click", () => {
  nextIndex = (nextIndex + 1) % UPCOMING_PLAN.length;
  localStorage.setItem(STORAGE_NEXT_IDX, String(nextIndex));
  renderNextWorkout();
});

document.getElementById("btn-show-all").addEventListener("click", () => {
  showAll = !showAll;
  renderWorkoutList();
});

async function init() {
  renderNextWorkout();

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

    renderWeeklySummary(allActivities);
    renderWorkoutList();
  } catch (err) {
    document.getElementById("workout-list").innerHTML = `
      <div class="empty-msg">
        No se pudo leer <code>entrenamientos.json</code>.<br/>
        Abre la app desde un servidor local (por ejemplo <code>npx serve</code> o Live Server) para que cargue el JSON y funcione como PWA.
      </div>
    `;
  }

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}

init();
