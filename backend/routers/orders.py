"""Orders, Checkout, Kitchen Display System (KDS), and Refunds router for NAANPOS."""

from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, HTTPException

from ..database import get_db
from ..schemas import (
    KitchenStatusUpdate,
    OrderCreate,
    OrderItemInput,
    OrderPaymentRequest,
    OrderUpdate,
)
from .settings import get_settings_dict

router = APIRouter(tags=["Orders & KDS"])


def _now_str() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


def _next_order_number(conn: sqlite3.Connection) -> str:
    row = conn.execute("SELECT MAX(id) AS max_id FROM orders").fetchone()
    next_num = 1001 + (row["max_id"] or 0)
    while conn.execute(
        "SELECT 1 FROM orders WHERE order_number = ?", (f"NP-{next_num}",)
    ).fetchone():
        next_num += 1
    return f"NP-{next_num}"


def _resolve_items_and_totals(
    conn: sqlite3.Connection,
    items_input: list[OrderItemInput],
    order_type: str,
    discount_type: str,
    discount_value: float,
    tax_rate: float,
    service_charge_rate: float,
) -> tuple[list[dict], dict]:
    resolved = []
    subtotal = 0.0
    for item in items_input:
        prod = conn.execute(
            "SELECT * FROM products WHERE id = ?", (item.product_id,)
        ).fetchone()
        if not prod:
            raise HTTPException(
                status_code=400, detail=f"Product ID {item.product_id} not found"
            )
        unit_price = round(float(prod["price"]), 2)
        line_total = round(unit_price * item.quantity, 2)
        subtotal = round(subtotal + line_total, 2)
        resolved.append(
            {
                "product_id": prod["id"],
                "product_name": prod["name"],
                "unit_price": unit_price,
                "quantity": item.quantity,
                "modifiers": item.modifiers,
                "notes": item.notes.strip(),
                "line_total": line_total,
            }
        )

    if discount_type == "percent":
        pct = min(100.0, max(0.0, discount_value))
        discount_amount = round(subtotal * (pct / 100.0), 2)
    elif discount_type == "fixed":
        discount_amount = round(min(subtotal, max(0.0, discount_value)), 2)
    else:
        discount_amount = 0.0
        discount_value = 0.0

    taxable_base = max(0.0, round(subtotal - discount_amount, 2))
    tax_amount = round(taxable_base * (tax_rate / 100.0), 2)
    effective_svc_rate = service_charge_rate if order_type == "dine_in" else 0.0
    service_charge_amount = round(taxable_base * (effective_svc_rate / 100.0), 2)
    total = round(taxable_base + tax_amount + service_charge_amount, 2)

    totals = {
        "subtotal": subtotal,
        "discount_type": discount_type,
        "discount_value": round(discount_value, 2),
        "discount_amount": discount_amount,
        "tax_rate": tax_rate,
        "tax_amount": tax_amount,
        "service_charge_rate": effective_svc_rate,
        "service_charge_amount": service_charge_amount,
        "total": total,
    }
    return resolved, totals


def _deduct_inventory(conn: sqlite3.Connection, order_id: int) -> None:
    order = conn.execute("SELECT inventory_deducted FROM orders WHERE id = ?", (order_id,)).fetchone()
    if not order or order["inventory_deducted"]:
        return
    items = conn.execute(
        "SELECT product_id, quantity FROM order_items WHERE order_id = ?", (order_id,)
    ).fetchall()
    for it in items:
        if it["product_id"] is not None:
            conn.execute(
                """
                UPDATE products
                SET stock = MAX(0, stock - ?)
                WHERE id = ? AND track_inventory = 1
                """,
                (it["quantity"], it["product_id"]),
            )
    conn.execute("UPDATE orders SET inventory_deducted = 1 WHERE id = ?", (order_id,))


def _restore_inventory(conn: sqlite3.Connection, order_id: int) -> None:
    order = conn.execute("SELECT inventory_deducted FROM orders WHERE id = ?", (order_id,)).fetchone()
    if not order or not order["inventory_deducted"]:
        return
    items = conn.execute(
        "SELECT product_id, quantity FROM order_items WHERE order_id = ?", (order_id,)
    ).fetchall()
    for it in items:
        if it["product_id"] is not None:
            conn.execute(
                """
                UPDATE products
                SET stock = stock + ?
                WHERE id = ? AND track_inventory = 1
                """,
                (it["quantity"], it["product_id"]),
            )
    conn.execute("UPDATE orders SET inventory_deducted = 0 WHERE id = ?", (order_id,))


def _apply_customer_loyalty(
    conn: sqlite3.Connection, customer_id: Optional[int], total: float, multiplier: float, revert: bool = False
) -> None:
    if not customer_id:
        return
    points = int(round(total * multiplier))
    if revert:
        conn.execute(
            """
            UPDATE customers
            SET loyalty_points = MAX(0, loyalty_points - ?),
                total_spent = MAX(0, ROUND(total_spent - ?, 2)),
                visit_count = MAX(0, visit_count - 1)
            WHERE id = ?
            """,
            (points, total, customer_id),
        )
    else:
        conn.execute(
            """
            UPDATE customers
            SET loyalty_points = loyalty_points + ?,
                total_spent = ROUND(total_spent + ?, 2),
                visit_count = visit_count + 1
            WHERE id = ?
            """,
            (points, total, customer_id),
        )


def _fetch_order_full(conn: sqlite3.Connection, order_id: int) -> dict:
    row = conn.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Order not found")
    order = dict(row)
    try:
        order["payment_breakdown"] = json.loads(order.pop("payment_breakdown_json", "{}") or "{}")
    except json.JSONDecodeError:
        order["payment_breakdown"] = {}
    order["inventory_deducted"] = bool(order["inventory_deducted"])

    item_rows = conn.execute(
        "SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC", (order_id,)
    ).fetchall()
    items = []
    for ir in item_rows:
        d = dict(ir)
        try:
            d["modifiers"] = json.loads(d.pop("modifiers_json", "[]") or "[]")
        except json.JSONDecodeError:
            d["modifiers"] = []
        items.append(d)
    order["items"] = items
    return order


@router.get("/orders")
def list_orders(
    status: Optional[str] = None,
    kitchen_status: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 100,
) -> list[dict]:
    with get_db() as conn:
        clauses = []
        params: list = []
        if status and status != "all":
            clauses.append("status = ?")
            params.append(status)
        if kitchen_status and kitchen_status != "all":
            clauses.append("kitchen_status = ?")
            params.append(kitchen_status)
        if search:
            q = f"%{search.strip()}%"
            clauses.append("(order_number LIKE ? OR customer_name LIKE ? OR table_name LIKE ?)")
            params.extend([q, q, q])
        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        params.append(min(max(limit, 1), 500))
        rows = conn.execute(
            f"SELECT id FROM orders {where_sql} ORDER BY created_at DESC, id DESC LIMIT ?",
            params,
        ).fetchall()
        return [_fetch_order_full(conn, r["id"]) for r in rows]


@router.get("/orders/kds")
def list_kds_tickets() -> list[dict]:
    """Return active kitchen tickets (all open orders + recently completed unserved tickets)."""
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT id FROM orders
            WHERE status IN ('open', 'completed')
              AND kitchen_status IN ('pending', 'preparing', 'ready')
            ORDER BY
              CASE kitchen_status WHEN 'pending' THEN 1 WHEN 'preparing' THEN 2 ELSE 3 END,
              created_at ASC
            """
        ).fetchall()
        return [_fetch_order_full(conn, r["id"]) for r in rows]


@router.get("/orders/{order_id}")
def get_order(order_id: int) -> dict:
    with get_db() as conn:
        return _fetch_order_full(conn, order_id)


@router.post("/orders", status_code=201)
def create_order(payload: OrderCreate) -> dict:
    with get_db() as conn:
        settings = get_settings_dict(conn)
        tax_rate = float(settings.get("tax_rate", 8.5))
        svc_rate = float(settings.get("service_charge_rate", 5.0))
        cashier = (payload.cashier_name or settings.get("active_cashier") or "Admin Cashier").strip()

        # Resolve Table
        table_name = ""
        if payload.table_id is not None:
            tbl = conn.execute(
                "SELECT * FROM dining_tables WHERE id = ?", (payload.table_id,)
            ).fetchone()
            if not tbl:
                raise HTTPException(status_code=400, detail="Selected table does not exist")
            if tbl["status"] == "occupied" and tbl["current_order_id"]:
                raise HTTPException(
                    status_code=409,
                    detail=f"Table {tbl['name']} already has an active open order.",
                )
            table_name = tbl["name"]

        # Resolve Customer
        customer_name = "Walk-in Guest"
        if payload.customer_id is not None:
            cust = conn.execute(
                "SELECT * FROM customers WHERE id = ?", (payload.customer_id,)
            ).fetchone()
            if not cust:
                raise HTTPException(status_code=400, detail="Selected customer does not exist")
            customer_name = cust["name"]

        resolved_items, totals = _resolve_items_and_totals(
            conn,
            payload.items,
            payload.order_type,
            payload.discount_type,
            payload.discount_value,
            tax_rate,
            svc_rate,
        )

        # Settlement validation
        status = "open"
        payment_method = "unpaid"
        cash_received = 0.0
        change_due = 0.0
        payment_breakdown: dict[str, float] = {}
        completed_at = None

        if payload.complete_now:
            if payload.payment_method == "unpaid":
                raise HTTPException(
                    status_code=400, detail="Specify a payment method to complete the order"
                )
            status = "completed"
            payment_method = payload.payment_method
            completed_at = _now_str()
            if payment_method == "cash":
                cash_received = round(
                    payload.cash_received if payload.cash_received > 0 else totals["total"], 2
                )
                if cash_received + 0.009 < totals["total"]:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Cash received ({cash_received:.2f}) is less than total ({totals['total']:.2f})",
                    )
                change_due = round(max(0.0, cash_received - totals["total"]), 2)
                payment_breakdown = {"cash": totals["total"]}
            elif payment_method == "split":
                breakdown_sum = round(sum(payload.payment_breakdown.values()), 2)
                if breakdown_sum + 0.01 < totals["total"]:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Split payment sum ({breakdown_sum:.2f}) is less than total ({totals['total']:.2f})",
                    )
                payment_breakdown = payload.payment_breakdown
                cash_received = breakdown_sum
                change_due = round(max(0.0, breakdown_sum - totals["total"]), 2)
            else:
                cash_received = totals["total"]
                payment_breakdown = {payment_method: totals["total"]}

        order_number = _next_order_number(conn)
        now_ts = _now_str()

        cur = conn.execute(
            """
            INSERT INTO orders (
                order_number, order_type, table_id, table_name,
                customer_id, customer_name, cashier_name,
                status, kitchen_status, subtotal,
                discount_type, discount_value, discount_amount,
                tax_rate, tax_amount, service_charge_rate, service_charge_amount,
                total, payment_method, cash_received, change_due,
                payment_breakdown_json, inventory_deducted, notes,
                created_at, updated_at, completed_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
            """,
            (
                order_number,
                payload.order_type,
                payload.table_id,
                table_name,
                payload.customer_id,
                customer_name,
                cashier,
                status,
                totals["subtotal"],
                totals["discount_type"],
                totals["discount_value"],
                totals["discount_amount"],
                totals["tax_rate"],
                totals["tax_amount"],
                totals["service_charge_rate"],
                totals["service_charge_amount"],
                totals["total"],
                payment_method,
                cash_received,
                change_due,
                json.dumps(payment_breakdown),
                payload.notes.strip(),
                now_ts,
                now_ts,
                completed_at,
            ),
        )
        order_id = cur.lastrowid

        for it in resolved_items:
            conn.execute(
                """
                INSERT INTO order_items (
                    order_id, product_id, product_name, unit_price,
                    quantity, modifiers_json, notes, line_total
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    order_id,
                    it["product_id"],
                    it["product_name"],
                    it["unit_price"],
                    it["quantity"],
                    json.dumps(it["modifiers"]),
                    it["notes"],
                    it["line_total"],
                ),
            )

        if status == "completed":
            _deduct_inventory(conn, order_id)
            _apply_customer_loyalty(
                conn,
                payload.customer_id,
                totals["total"],
                float(settings.get("loyalty_points_per_unit", 1.0)),
            )
        elif payload.table_id is not None:
            conn.execute(
                "UPDATE dining_tables SET status = 'occupied', current_order_id = ?, guest_count = ? WHERE id = ?",
                (order_id, payload.guest_count, payload.table_id),
            )

        return _fetch_order_full(conn, order_id)


@router.put("/orders/{order_id}")
def update_open_order(order_id: int, payload: OrderUpdate) -> dict:
    with get_db() as conn:
        existing = conn.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Order not found")
        if existing["status"] != "open":
            raise HTTPException(status_code=400, detail="Only open orders can be modified")

        settings = get_settings_dict(conn)
        order_type = payload.order_type or existing["order_type"]
        discount_type = payload.discount_type or existing["discount_type"]
        discount_value = (
            payload.discount_value
            if payload.discount_value is not None
            else existing["discount_value"]
        )
        notes = payload.notes.strip() if payload.notes is not None else existing["notes"]

        # Handle table reassignment cleanly
        table_id = existing["table_id"]
        table_name = existing["table_name"]
        if payload.table_id is not None and payload.table_id != existing["table_id"]:
            tbl = conn.execute(
                "SELECT * FROM dining_tables WHERE id = ?", (payload.table_id,)
            ).fetchone()
            if not tbl:
                raise HTTPException(status_code=400, detail="Target table not found")
            if tbl["status"] == "occupied" and tbl["current_order_id"] != order_id:
                raise HTTPException(status_code=409, detail=f"Table {tbl['name']} is occupied")
            if existing["table_id"]:
                conn.execute(
                    "UPDATE dining_tables SET status = 'available', current_order_id = NULL, guest_count = 0 WHERE id = ?",
                    (existing["table_id"],),
                )
            conn.execute(
                "UPDATE dining_tables SET status = 'occupied', current_order_id = ? WHERE id = ?",
                (order_id, payload.table_id),
            )
            table_id = tbl["id"]
            table_name = tbl["name"]

        # Handle customer update
        customer_id = existing["customer_id"]
        customer_name = existing["customer_name"]
        if payload.customer_id is not None:
            cust = conn.execute(
                "SELECT * FROM customers WHERE id = ?", (payload.customer_id,)
            ).fetchone()
            if not cust:
                raise HTTPException(status_code=400, detail="Selected customer not found")
            customer_id = cust["id"]
            customer_name = cust["name"]

        # Rebuild items if supplied
        if payload.items is not None:
            resolved_items, totals = _resolve_items_and_totals(
                conn,
                payload.items,
                order_type,
                discount_type,
                discount_value,
                float(settings.get("tax_rate", 8.5)),
                float(settings.get("service_charge_rate", 5.0)),
            )
            conn.execute("DELETE FROM order_items WHERE order_id = ?", (order_id,))
            for it in resolved_items:
                conn.execute(
                    """
                    INSERT INTO order_items (
                        order_id, product_id, product_name, unit_price,
                        quantity, modifiers_json, notes, line_total
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        order_id,
                        it["product_id"],
                        it["product_name"],
                        it["unit_price"],
                        it["quantity"],
                        json.dumps(it["modifiers"]),
                        it["notes"],
                        it["line_total"],
                    ),
                )
        else:
            # Recalculate totals using current items
            existing_items = conn.execute(
                "SELECT * FROM order_items WHERE order_id = ?", (order_id,)
            ).fetchall()
            subtotal = round(sum(float(i["line_total"]) for i in existing_items), 2)
            if discount_type == "percent":
                discount_amount = round(subtotal * (min(100.0, max(0.0, discount_value)) / 100.0), 2)
            elif discount_type == "fixed":
                discount_amount = round(min(subtotal, max(0.0, discount_value)), 2)
            else:
                discount_amount = 0.0
                discount_value = 0.0
            taxable = max(0.0, round(subtotal - discount_amount, 2))
            tax_rate = float(settings.get("tax_rate", 8.5))
            tax_amount = round(taxable * (tax_rate / 100.0), 2)
            svc_rate = float(settings.get("service_charge_rate", 5.0)) if order_type == "dine_in" else 0.0
            svc_amount = round(taxable * (svc_rate / 100.0), 2)
            totals = {
                "subtotal": subtotal,
                "discount_type": discount_type,
                "discount_value": round(discount_value, 2),
                "discount_amount": discount_amount,
                "tax_rate": tax_rate,
                "tax_amount": tax_amount,
                "service_charge_rate": svc_rate,
                "service_charge_amount": svc_amount,
                "total": round(taxable + tax_amount + svc_amount, 2),
            }

        conn.execute(
            """
            UPDATE orders
            SET order_type = ?, table_id = ?, table_name = ?,
                customer_id = ?, customer_name = ?, notes = ?,
                subtotal = ?, discount_type = ?, discount_value = ?, discount_amount = ?,
                tax_rate = ?, tax_amount = ?, service_charge_rate = ?, service_charge_amount = ?,
                total = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                order_type,
                table_id,
                table_name,
                customer_id,
                customer_name,
                notes,
                totals["subtotal"],
                totals["discount_type"],
                totals["discount_value"],
                totals["discount_amount"],
                totals["tax_rate"],
                totals["tax_amount"],
                totals["service_charge_rate"],
                totals["service_charge_amount"],
                totals["total"],
                _now_str(),
                order_id,
            ),
        )
        return _fetch_order_full(conn, order_id)


@router.post("/orders/{order_id}/pay")
def pay_order(order_id: int, payload: OrderPaymentRequest) -> dict:
    with get_db() as conn:
        existing = conn.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Order not found")
        if existing["status"] != "open":
            raise HTTPException(status_code=400, detail=f"Order is already {existing['status']}")

        settings = get_settings_dict(conn)
        subtotal = float(existing["subtotal"])
        discount_type = payload.discount_type or existing["discount_type"]
        discount_value = (
            payload.discount_value
            if payload.discount_value is not None
            else float(existing["discount_value"])
        )
        if discount_type == "percent":
            discount_amount = round(subtotal * (min(100.0, max(0.0, discount_value)) / 100.0), 2)
        elif discount_type == "fixed":
            discount_amount = round(min(subtotal, max(0.0, discount_value)), 2)
        else:
            discount_amount = 0.0
            discount_value = 0.0

        taxable = max(0.0, round(subtotal - discount_amount, 2))
        tax_rate = float(existing["tax_rate"])
        tax_amount = round(taxable * (tax_rate / 100.0), 2)
        svc_rate = float(existing["service_charge_rate"])
        svc_amount = round(taxable * (svc_rate / 100.0), 2)
        total = round(taxable + tax_amount + svc_amount, 2)

        cash_received = total
        change_due = 0.0
        breakdown = {payload.payment_method: total}

        if payload.payment_method == "cash":
            cash_received = round(payload.cash_received if payload.cash_received > 0 else total, 2)
            if cash_received + 0.009 < total:
                raise HTTPException(
                    status_code=400,
                    detail=f"Cash received ({cash_received:.2f}) is less than total ({total:.2f})",
                )
            change_due = round(max(0.0, cash_received - total), 2)
            breakdown = {"cash": total}
        elif payload.payment_method == "split":
            breakdown_sum = round(sum(payload.payment_breakdown.values()), 2)
            if breakdown_sum + 0.01 < total:
                raise HTTPException(
                    status_code=400,
                    detail=f"Split payment sum ({breakdown_sum:.2f}) is less than total ({total:.2f})",
                )
            breakdown = payload.payment_breakdown
            cash_received = breakdown_sum
            change_due = round(max(0.0, breakdown_sum - total), 2)

        now_ts = _now_str()
        conn.execute(
            """
            UPDATE orders
            SET status = 'completed',
                discount_type = ?, discount_value = ?, discount_amount = ?,
                tax_amount = ?, service_charge_amount = ?, total = ?,
                payment_method = ?, cash_received = ?, change_due = ?,
                payment_breakdown_json = ?, updated_at = ?, completed_at = ?
            WHERE id = ?
            """,
            (
                discount_type,
                discount_value,
                discount_amount,
                tax_amount,
                svc_amount,
                total,
                payload.payment_method,
                cash_received,
                change_due,
                json.dumps(breakdown),
                now_ts,
                now_ts,
                order_id,
            ),
        )

        _deduct_inventory(conn, order_id)
        _apply_customer_loyalty(
            conn,
            existing["customer_id"],
            total,
            float(settings.get("loyalty_points_per_unit", 1.0)),
        )

        # Release table if occupied by this order
        if existing["table_id"]:
            conn.execute(
                """
                UPDATE dining_tables
                SET status = 'available', current_order_id = NULL, guest_count = 0
                WHERE id = ? AND current_order_id = ?
                """,
                (existing["table_id"], order_id),
            )

        return _fetch_order_full(conn, order_id)


@router.put("/orders/{order_id}/kitchen")
def update_kitchen_status(order_id: int, payload: KitchenStatusUpdate) -> dict:
    with get_db() as conn:
        existing = conn.execute("SELECT id FROM orders WHERE id = ?", (order_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Order not found")
        conn.execute(
            "UPDATE orders SET kitchen_status = ?, updated_at = ? WHERE id = ?",
            (payload.kitchen_status, _now_str(), order_id),
        )
        return _fetch_order_full(conn, order_id)


@router.post("/orders/{order_id}/refund")
def refund_or_void_order(order_id: int) -> dict:
    with get_db() as conn:
        existing = conn.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Order not found")
        if existing["status"] in ("voided", "refunded"):
            raise HTTPException(status_code=400, detail=f"Order is already {existing['status']}")

        settings = get_settings_dict(conn)
        new_status = "refunded" if existing["status"] == "completed" else "voided"

        if existing["status"] == "completed":
            _restore_inventory(conn, order_id)
            _apply_customer_loyalty(
                conn,
                existing["customer_id"],
                float(existing["total"]),
                float(settings.get("loyalty_points_per_unit", 1.0)),
                revert=True,
            )

        if existing["table_id"]:
            conn.execute(
                """
                UPDATE dining_tables
                SET status = 'available', current_order_id = NULL, guest_count = 0
                WHERE id = ? AND current_order_id = ?
                """,
                (existing["table_id"], order_id),
            )

        conn.execute(
            "UPDATE orders SET status = ?, kitchen_status = 'served', updated_at = ? WHERE id = ?",
            (new_status, _now_str(), order_id),
        )
        return _fetch_order_full(conn, order_id)
