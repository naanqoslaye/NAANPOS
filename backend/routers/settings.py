"""Store configuration and POS settings router for NAANPOS."""

from __future__ import annotations

import json
from fastapi import APIRouter

from ..database import get_db
from ..schemas import SettingsUpdate

router = APIRouter(tags=["Settings"])


def get_settings_dict(conn) -> dict:
    rows = conn.execute("SELECT key, value FROM settings").fetchall()
    raw = {r["key"]: r["value"] for r in rows}
    # Parse numeric/json values cleanly for frontend consumption
    result = dict(raw)
    for num_key in ("tax_rate", "service_charge_rate", "loyalty_points_per_unit"):
        if num_key in result:
            try:
                result[num_key] = float(result[num_key])
            except ValueError:
                result[num_key] = 0.0
    if "staff_list" in result:
        try:
            result["staff_list"] = json.loads(result["staff_list"])
        except json.JSONDecodeError:
            result["staff_list"] = ["Admin"]
    return result


@router.get("/settings")
def read_settings() -> dict:
    with get_db() as conn:
        return get_settings_dict(conn)


@router.put("/settings")
def update_settings(payload: SettingsUpdate) -> dict:
    with get_db() as conn:
        for k, v in payload.settings.items():
            val_str = json.dumps(v) if isinstance(v, (list, dict)) else str(v)
            conn.execute(
                """
                INSERT INTO settings (key, value) VALUES (?, ?)
                ON CONFLICT(key) DO UPDATE SET value = excluded.value
                """,
                (k, val_str),
            )
        return get_settings_dict(conn)
