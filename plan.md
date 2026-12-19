# Plan de Entrenamiento · App Running (PWA)

> Documento base con objetivos, zonas de pulso reales (Garmin Forerunner 55), rutina de gimnasio, prevención y especificaciones de la app móvil.

---

## 1. Perfil y Datos Base (Garmin)
- **Dispositivo:** Garmin Forerunner 55
- **FC Máxima observada:** 191 bpm *(pendiente de actualizar en Garmin: actualmente 189)*
- **FC Reposo real (media 7 días):** 52 bpm *(pendiente de activar en modo automático en Garmin: actualmente fija en 69)*
- **VO2max actual:** 47 (46,7)
- **Referencia histórica:** 10K a 6:20 /km (marzo año anterior)
- **Referencias recientes (nov–dic 2026):**
  - 4,02 km a 5:37 /km (FC med 178 / máx 191) — 09 dic
  - 8,04 km a 6:15 /km (FC med 168 / máx 187) — 26 nov
  - 8,02 km a 6:51 /km (FC med 164 / máx 180) — 07 dic
  - 5,00 km a 8:17 /km (FC med 141 / máx 154) — 17 dic

---

## 2. Objetivos
1. **Corto plazo — 31 de diciembre de 2026:** San Silvestre **5 km**
   - **Meta:** **5:30–5:40 /km** (`27:30–28:20`)
2. **Medio plazo — Marzo de 2027:** Carrera **10 km**
   - **Meta:** **Sub-60 min** (< **6:00 /km**, tope 6:00 /km)
3. **Largo plazo — Octubre de 2027:** **Media Maratón (21,1 km)**
   - **Meta:** **Sub-2:06:30** (< **6:00 /km**, tope 6:00 /km)

---

## 3. Zonas de Pulso y Ritmos Reales (Diciembre 2026)
Calculadas por **Reserva de FC** (`FC máx 191`, `FC reposo 52`, reserva `139 bpm`) y calibradas a tus salidas reales de diciembre:

| Zona | Nombre | Pulso real | Ritmo actual (dic) | Uso principal |
| :--- | :--- | :--- | :--- | :--- |
| **Z1** | Recuperación | 122–135 bpm | > 8:30 /km | Calentamiento, vuelta a la calma |
| **Z2** | Base Aeróbica | **136–150 bpm** | **7:50–8:30 /km** | Rodajes suaves *(manda el pulso)* |
| **Z3** | Tempo / Aeróbico | 151–164 bpm | 6:55–7:40 /km | Ritmo medio, progresivos |
| **Z4** | Umbral / 10K | 165–177 bpm | 6:05–6:50 /km | Controlados y ritmo 10K |
| **Z5** | VO2max / 5K | 178–191 bpm | 5:15–5:50 /km | Series cortas y 5K a tope |

---

## 4. Disponibilidad, Terreno y Gimnasio
- **Frecuencia semanal objetivo:** 4 días de carrera + 2 días de gimnasio.
- **Organización:** sin días fijos (la semana cambia según compromisos). **Planificación cada domingo** colocando las sesiones de la semana siguiente en el calendario.
- **Terreno habitual:** carretera (asfalto) y zona de arena en llano.
- **Rutina de gimnasio (2 días/semana):**
  - **Día A — Tren superior (tonificación):** pecho, espalda, hombro.
  - **Día B — Pierna:** glúteo (hip thrust), búlgaras, extensión/rulo de cuádriceps, gemelos, prensa.
- **Regla de convivencia carrera + pierna:** evitar colocar el día de pierna pesada justo el día antes de series o tirada larga (ideal: separarlo 24–48 h o hacerlo tras un rodaje suave Z2).

---

## 5. Historial Físico y Prevención
- **Lesiones previas:** ninguna.
- **Puntos a vigilar:** ocasionalmente ligera molestia en **tibial** y **sobrecarga en gemelo**.
- **Medidas preventivas en el plan:**
  - Progresión gradual de volumen semanal (no superar +10–15% de km de una semana a otra).
  - Priorizar la **zona de arena llana** en rodajes suaves cuando notes los gemelos o tibiales cargados (menor impacto que el asfalto).
  - Incluir 2–3 min de movilidad de tobillo y elevaciones de tibial anterior en el calentamiento o al final del día de gimnasio.

---

## 6. Requisitos de la App Móvil (PWA)
- **Formato:** Web App instalable en pantalla de inicio del móvil (PWA con `manifest.json` + Service Worker, diseño limpio tipo agenda/calendario).
- **Funciones imprescindibles:**
  1. **Agenda / Calendario semanal flexible:** flujo pensado para sentarse cada domingo y colocar los entrenamientos de la semana en los días disponibles.
  2. **Programación de sesiones:** entrenamientos detallados por el entrenador (calentamiento, bloque principal, enfriamiento, ritmos y zonas de FC).
  3. **Check de completado + Diario de sensaciones y notas:** registrar cómo te has sentido (1–5 / RPE), molestias (tibial/gemelo) y comentarios por sesión.
  4. **Recordatorios y notificaciones:** avisos de entrenamiento programado y recordatorio de planificación dominical.
  5. **Sincronización automática con Garmin:** importación de actividades, ritmos, pulsos y métricas (requiere backend ligero o conector automático, ya que Garmin bloquea peticiones directas desde el navegador).
