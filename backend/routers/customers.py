"""Customer CRM and Loyalty Points router for NAANPOS."""

from __future__ import annotations

import sqlite3
from typing import Optional

from fastapi import APIRouter, HTTPException

from ..database import get_db
from ..schemas import CustomerCreate, CustomerUpdate

router = APIRouter(tags=["Customers & Loyalty"])


@router.get("/customers")
def list_customers(search: Optional[str] = None) -> list[dict]:
    with get_db() as conn:
        if search:
            q = f"%{search.strip()}%"
            rows = conn.execute(
                """
                SELECT * FROM customers
                WHERE name LIKE ? OR phone LIKE ? OR email LIKE ?
                ORDER BY total_spent DESC, name ASC
                """,
                (q, q, q),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM customers ORDER BY total_spent DESC, name ASC"
            ).fetchall()
        return [dict(r) for r in rows]


@router.post("/customers", status_code=201)
def create_customer(payload: CustomerCreate) -> dict:
    phone = payload.phone.strip() if payload.phone and payload.phone.strip() else None
    with get_db() as conn:
        try:
            cur = conn.execute(
                """
                INSERT INTO customers (name, phone, email, notes)
                VALUES (?, ?, ?, ?)
                """,
                (payload.name.strip(), phone, payload.email.strip(), payload.notes.strip()),
            )
        except sqlite3.IntegrityError:
            raise HTTPException(status_code=409, detail="Customer with this phone number already exists")
        row = conn.execute("SELECT * FROM customers WHERE id = ?", (cur.lastrowid,)).fetchone()
        return dict(row)


@router.put("/customers/{customer_id}")
def update_customer(customer_id: int, payload: CustomerUpdate) -> dict:
    with get_db() as conn:
        existing = conn.execute("SELECT * FROM customers WHERE id = ?", (customer_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Customer not found")

        updates = payload.model_dump(exclude_unset=True)
        if "phone" in updates:
            updates["phone"] = updates["phone"].strip() if updates["phone"] and updates["phone"].strip() else None
        if "name" in updates and updates["name"]:
            updates["name"] = updates["name"].strip()

        if updates:
            cols = ", ".join(f"{k} = ?" for k in updates)
            vals = list(updates.values()) + [customer_id]
            try:
                conn.execute(f"UPDATE customers SET {cols} WHERE id = ?", vals)
            except sqlite3.IntegrityError:
                raise HTTPException(status_code=409, detail="Customer phone number already exists")

        row = conn.execute("SELECT * FROM customers WHERE id = ?", (customer_id,)).fetchone()
        return dict(row)


@router.delete("/customers/{customer_id}")
def delete_customer(customer_id: int) -> dict:
    with get_db() as conn:
        existing = conn.execute("SELECT * FROM customers WHERE id = ?", (customer_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Customer not found")
        conn.execute("DELETE FROM customers WHERE id = ?", (customer_id,))
        return {"deleted": True, "id": customer_id}
