"""Floor plan and dining table management router for NAANPOS."""

from __future__ import annotations

import sqlite3
from fastapi import APIRouter, HTTPException

from ..database import get_db
from ..schemas import TableCreate, TableStatusUpdate

router = APIRouter(tags=["Floor & Tables"])


@router.get("/tables")
def list_tables() -> list[dict]:
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT
                t.*,
                o.order_number AS active_order_number,
                o.total AS active_order_total,
                o.kitchen_status AS active_kitchen_status,
                o.created_at AS active_order_created_at,
                o.customer_name AS active_customer_name,
                (SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi WHERE oi.order_id = o.id) AS active_item_count
            FROM dining_tables t
            LEFT JOIN orders o ON o.id = t.current_order_id AND o.status = 'open'
            ORDER BY t.zone ASC, t.name ASC
            """
        ).fetchall()
        result = []
        for r in rows:
            d = dict(r)
            # Self-heal stale pointer if order is no longer open
            if d["status"] == "occupied" and d["current_order_id"] and not d["active_order_number"]:
                conn.execute(
                    "UPDATE dining_tables SET status = 'available', current_order_id = NULL, guest_count = 0 WHERE id = ?",
                    (d["id"],),
                )
                d["status"] = "available"
                d["current_order_id"] = None
                d["guest_count"] = 0
            result.append(d)
        return result


@router.post("/tables", status_code=201)
def create_table(payload: TableCreate) -> dict:
    with get_db() as conn:
        try:
            cur = conn.execute(
                """
                INSERT INTO dining_tables (name, zone, capacity, status)
                VALUES (?, ?, ?, 'available')
                """,
                (payload.name.strip().upper(), payload.zone.strip(), payload.capacity),
            )
        except sqlite3.IntegrityError:
            raise HTTPException(status_code=409, detail="Table with this name already exists")
        row = conn.execute("SELECT * FROM dining_tables WHERE id = ?", (cur.lastrowid,)).fetchone()
        return dict(row)


@router.put("/tables/{table_id}/status")
def update_table_status(table_id: int, payload: TableStatusUpdate) -> dict:
    with get_db() as conn:
        existing = conn.execute("SELECT * FROM dining_tables WHERE id = ?", (table_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Table not found")

        if payload.status == "available" and existing["current_order_id"]:
            # Only free if no open order or detach table cleanly
            open_ord = conn.execute(
                "SELECT id FROM orders WHERE id = ? AND status = 'open'",
                (existing["current_order_id"],),
            ).fetchone()
            if open_ord:
                raise HTTPException(
                    status_code=400,
                    detail="Table has an active open order. Settle or void the order first.",
                )

        guest_count = (
            payload.guest_count
            if payload.guest_count is not None
            else (0 if payload.status == "available" else existing["guest_count"])
        )
        current_order_id = None if payload.status == "available" else existing["current_order_id"]
        conn.execute(
            "UPDATE dining_tables SET status = ?, guest_count = ?, current_order_id = ? WHERE id = ?",
            (payload.status, guest_count, current_order_id, table_id),
        )
        row = conn.execute("SELECT * FROM dining_tables WHERE id = ?", (table_id,)).fetchone()
        return dict(row)


@router.delete("/tables/{table_id}")
def delete_table(table_id: int) -> dict:
    with get_db() as conn:
        existing = conn.execute("SELECT * FROM dining_tables WHERE id = ?", (table_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Table not found")
        if existing["status"] == "occupied":
            raise HTTPException(status_code=400, detail="Cannot delete an occupied table")
        conn.execute("DELETE FROM dining_tables WHERE id = ?", (table_id,))
        return {"deleted": True, "id": table_id}
