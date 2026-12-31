#!/usr/bin/env python3
"""
Sincroniza las últimas actividades de carrera desde Garmin Connect
y actualiza entrenamientos.json con el formato exacto de RunPlan PWA.
"""

import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path
from garminconnect import Garmin

DIAS_ES = {
    0: "Lunes",
    1: "Martes",
    2: "Miércoles",
    3: "Jueves",
    4: "Viernes",
    5: "Sábado",
    6: "Domingo",
}


def format_duration(seconds: float) -> str:
    total = int(round(seconds or 0))
    h, rem = divmod(total, 3600)
    m, s = divmod(rem, 60)
    if h > 0:
        return f"{h}:{m:02d}:{s:02d}"
    return f"{m:02d}:{s:02d}"


def format_pace(avg_speed_mps: float) -> str:
    if not avg_speed_mps or avg_speed_mps <= 0:
        return "--"
    sec_per_km = int(round(1000.0 / avg_speed_mps))
    m, s = divmod(sec_per_km, 60)
    return f"{m}:{s:02d} /km"


def classify_workout(name: str, type_key: str, avg_hr: int) -> str:
    n = (name or "").lower()
    if any(k in n for k in ("4x800", "series", "interval", "5x600", "3x1000")):
        return "Series"
    if "ritmo objetivo" in n:
        return "Repeticiones ritmo objetivo"
    if "zancada" in n:
        return "Repeticiones de zancada"
    if "progresi" in n:
        return "Progresivo"
    if "benchmark" in n:
        return "Test / Benchmark"
    if type_key == "treadmill_running" or "cinta" in n:
        return "Rodaje en cinta"
    if "trote suave" in n:
        return "Rodaje suave"
    if avg_hr and avg_hr >= 172:
        return "Ritmo fuerte / Test"
    if avg_hr and avg_hr >= 160:
        return "Rodaje exigente (Z4)"
    if avg_hr and avg_hr <= 150:
        return "Rodaje suave (Z2)"
    return "Rodaje aeróbico"


def main() -> None:
    email = os.environ.get("GARMIN_EMAIL")
    password = os.environ.get("GARMIN_PASSWORD")
    if not email or not password:
        print("Error: faltan GARMIN_EMAIL o GARMIN_PASSWORD en las variables de entorno.", file=sys.stderr)
        sys.exit(1)

    client = Garmin(email, password)
    client.login()

    raw_activities = client.get_activities(0, 50)
    running_types = {"running", "treadmill_running", "trail_running", "track_running"}

    actividades = []
    for a in raw_activities:
        type_key = (a.get("activityType") or {}).get("typeKey", "")
        if type_key not in running_types:
            continue

        start_local = a.get("startTimeLocal", "")  # "YYYY-MM-DD HH:MM:SS"
        fecha = start_local[:10] if len(start_local) >= 10 else ""
        dia_semana = ""
        if fecha:
            try:
                dt = datetime.strptime(fecha, "%Y-%m-%d")
                dia_semana = DIAS_ES[dt.weekday()]
            except ValueError:
                dia_semana = ""

        start_gmt = a.get("startTimeGMT", "").replace(" ", "T")
        if start_gmt and not start_gmt.endswith("Z"):
            start_gmt += ".000Z"

        duration_s = float(a.get("duration") or 0)
        distance_m = float(a.get("distance") or 0)
        avg_hr = int(round(a["averageHR"])) if a.get("averageHR") else None
        max_hr = int(round(a["maxHR"])) if a.get("maxHR") else None
        cadence = int(round(a["averageRunningCadenceInStepsPerMinute"])) if a.get("averageRunningCadenceInStepsPerMinute") else None
        stride = int(round(a["avgStrideLength"])) if a.get("avgStrideLength") else None
        elev = int(round(a.get("elevationGain") or 0))
        calories = int(round(a["calories"])) if a.get("calories") else None
        vo2max = int(round(a["vO2MaxValue"])) if a.get("vO2MaxValue") else None
        name = a.get("activityName") or "Carrera"

        actividades.append({
            "id": str(a.get("activityId")),
            "fecha": fecha,
            "dia_semana": dia_semana,
            "hora_inicio_utc": start_gmt,
            "nombre": name,
            "tipo_garmin": type_key,
            "tipo_entreno": classify_workout(name, type_key, avg_hr or 0),
            "distancia_km": round(distance_m / 1000.0, 2),
            "tiempo_s": int(round(duration_s)),
            "tiempo": format_duration(duration_s),
            "ritmo_medio": format_pace(float(a.get("averageSpeed") or 0)),
            "pulso_medio": avg_hr,
            "pulso_max": max_hr,
            "cadencia_ppm": cadence,
            "zancada_cm": stride,
            "desnivel_m": elev,
            "calorias": calories,
            "vo2max": vo2max,
            "es_record": bool(a.get("pr", False)),
        })

    # Descargar parciales km a km de las 5 actividades más recientes
    for item in actividades[:5]:
        try:
            splits_raw = client.get_activity_splits(item["id"])
            laps = (splits_raw or {}).get("lapDTOs") or []
            parciales = []
            for idx, lap in enumerate(laps, 1):
                lap_dist = float(lap.get("distance") or 0)
                lap_dur = float(lap.get("duration") or 0)
                lap_spd = float(lap.get("averageSpeed") or (lap_dist / lap_dur if lap_dur > 0 else 0))
                parciales.append({
                    "km": idx,
                    "distancia_m": int(round(lap_dist)),
                    "tiempo": format_duration(lap_dur),
                    "tiempo_s": int(round(lap_dur)),
                    "ritmo": format_pace(lap_spd),
                    "pulso_medio": int(round(lap["averageHR"])) if lap.get("averageHR") else None,
                    "pulso_max": int(round(lap["maxHR"])) if lap.get("maxHR") else None,
                })
            if parciales:
                item["parciales"] = parciales
        except Exception:
            pass

    output = {
        "sincronizado_en": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
        "dispositivo": "Garmin Forerunner 55",
        "total_actividades": len(actividades),
        "actividades": actividades,
    }

    dest = Path(__file__).resolve().parent.parent / "entrenamientos.json"
    dest.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"OK: {len(actividades)} actividades guardadas en {dest}")


if __name__ == "__main__":
    main()
