"""Categories, Products, and Inventory API router for NAANPOS."""

from __future__ import annotations

import json
import re
import sqlite3
from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from ..database import get_db
from ..schemas import (
    CategoryCreate,
    CategoryUpdate,
    ProductCreate,
    ProductUpdate,
    StockAdjustRequest,
)

router = APIRouter(tags=["Catalog & Inventory"])


def _slugify(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.strip().lower()).strip("-")
    return slug or "category"


def _serialize_product(row: sqlite3.Row) -> dict:
    item = dict(row)
    try:
        item["modifiers"] = json.loads(item.pop("modifiers_json", "[]") or "[]")
    except json.JSONDecodeError:
        item["modifiers"] = []
    item["track_inventory"] = bool(item["track_inventory"])
    item["is_active"] = bool(item["is_active"])
    item["is_low_stock"] = bool(
        item["track_inventory"] and item["stock"] <= item["low_stock_threshold"]
    )
    return item


# ---------- Categories ----------
@router.get("/categories")
def list_categories(include_inactive: bool = False) -> list[dict]:
    with get_db() as conn:
        sql = """
            SELECT c.*, COUNT(p.id) AS product_count
            FROM categories c
            LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
        """
        if not include_inactive:
            sql += " WHERE c.is_active = 1"
        sql += " GROUP BY c.id ORDER BY c.sort_order ASC, c.name ASC"
        rows = conn.execute(sql).fetchall()
        result = []
        for r in rows:
            d = dict(r)
            d["is_active"] = bool(d["is_active"])
            result.append(d)
        return result


@router.post("/categories", status_code=201)
def create_category(payload: CategoryCreate) -> dict:
    slug = _slugify(payload.name)
    with get_db() as conn:
        try:
            cur = conn.execute(
                """
                INSERT INTO categories (name, slug, color, icon, sort_order, is_active)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    payload.name.strip(),
                    slug,
                    payload.color,
                    payload.icon,
                    payload.sort_order,
                    int(payload.is_active),
                ),
            )
        except sqlite3.IntegrityError:
            raise HTTPException(status_code=409, detail="Category with this name already exists")
        row = conn.execute("SELECT * FROM categories WHERE id = ?", (cur.lastrowid,)).fetchone()
        d = dict(row)
        d["is_active"] = bool(d["is_active"])
        d["product_count"] = 0
        return d


@router.put("/categories/{category_id}")
def update_category(category_id: int, payload: CategoryUpdate) -> dict:
    with get_db() as conn:
        existing = conn.execute("SELECT * FROM categories WHERE id = ?", (category_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Category not found")

        updates = payload.model_dump(exclude_unset=True)
        if "name" in updates:
            updates["name"] = updates["name"].strip()
            updates["slug"] = _slugify(updates["name"])
        if "is_active" in updates:
            updates["is_active"] = int(updates["is_active"])

        if updates:
            cols = ", ".join(f"{k} = ?" for k in updates)
            vals = list(updates.values()) + [category_id]
            try:
                conn.execute(f"UPDATE categories SET {cols} WHERE id = ?", vals)
            except sqlite3.IntegrityError:
                raise HTTPException(status_code=409, detail="Category name already exists")

        row = conn.execute("SELECT * FROM categories WHERE id = ?", (category_id,)).fetchone()
        d = dict(row)
        d["is_active"] = bool(d["is_active"])
        return d


@router.delete("/categories/{category_id}")
def delete_category(category_id: int) -> dict:
    with get_db() as conn:
        existing = conn.execute("SELECT * FROM categories WHERE id = ?", (category_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Category not found")
        count = conn.execute(
            "SELECT COUNT(*) FROM products WHERE category_id = ?", (category_id,)
        ).fetchone()[0]
        if count > 0:
            raise HTTPException(
                status_code=400,
                detail="Cannot delete category that still contains products. Reassign or remove its products first.",
            )
        conn.execute("DELETE FROM categories WHERE id = ?", (category_id,))
        return {"deleted": True, "id": category_id}


# ---------- Products ----------
@router.get("/products")
def list_products(
    category_id: Optional[int] = None,
    search: Optional[str] = None,
    low_stock_only: bool = False,
    include_inactive: bool = False,
) -> list[dict]:
    with get_db() as conn:
        clauses = []
        params: list = []
        if not include_inactive:
            clauses.append("p.is_active = 1")
        if category_id is not None:
            clauses.append("p.category_id = ?")
            params.append(category_id)
        if search:
            q = f"%{search.strip()}%"
            clauses.append("(p.name LIKE ? OR p.sku LIKE ? OR p.description LIKE ?)")
            params.extend([q, q, q])
        if low_stock_only:
            clauses.append("p.track_inventory = 1 AND p.stock <= p.low_stock_threshold")

        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        rows = conn.execute(
            f"""
            SELECT p.*, c.name AS category_name, c.color AS category_color
            FROM products p
            JOIN categories c ON c.id = p.category_id
            {where_sql}
            ORDER BY c.sort_order ASC, p.name ASC
            """,
            params,
        ).fetchall()
        return [_serialize_product(r) for r in rows]


@router.get("/products/sku/{sku}")
def lookup_product_by_sku(sku: str) -> dict:
    with get_db() as conn:
        row = conn.execute(
            """
            SELECT p.*, c.name AS category_name, c.color AS category_color
            FROM products p
            JOIN categories c ON c.id = p.category_id
            WHERE LOWER(p.sku) = LOWER(?) AND p.is_active = 1
            """,
            (sku.strip(),),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="No active product with that SKU")
        return _serialize_product(row)


@router.post("/products", status_code=201)
def create_product(payload: ProductCreate) -> dict:
    with get_db() as conn:
        cat = conn.execute(
            "SELECT id FROM categories WHERE id = ?", (payload.category_id,)
        ).fetchone()
        if not cat:
            raise HTTPException(status_code=400, detail="Selected category does not exist")
        try:
            cur = conn.execute(
                """
                INSERT INTO products (
                    category_id, name, sku, description, price, cost,
                    stock, low_stock_threshold, track_inventory, icon, color, modifiers_json, is_active
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    payload.category_id,
                    payload.name.strip(),
                    payload.sku.strip().upper(),
                    payload.description.strip(),
                    round(payload.price, 2),
                    round(payload.cost, 2),
                    payload.stock,
                    payload.low_stock_threshold,
                    int(payload.track_inventory),
                    payload.icon,
                    payload.color,
                    json.dumps(payload.modifiers),
                    int(payload.is_active),
                ),
            )
        except sqlite3.IntegrityError:
            raise HTTPException(status_code=409, detail="A product with this SKU already exists")

        row = conn.execute(
            """
            SELECT p.*, c.name AS category_name, c.color AS category_color
            FROM products p JOIN categories c ON c.id = p.category_id
            WHERE p.id = ?
            """,
            (cur.lastrowid,),
        ).fetchone()
        return _serialize_product(row)


@router.put("/products/{product_id}")
def update_product(product_id: int, payload: ProductUpdate) -> dict:
    with get_db() as conn:
        existing = conn.execute("SELECT * FROM products WHERE id = ?", (product_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Product not found")

        updates = payload.model_dump(exclude_unset=True)
        if "modifiers" in updates:
            updates["modifiers_json"] = json.dumps(updates.pop("modifiers"))
        if "sku" in updates and updates["sku"]:
            updates["sku"] = updates["sku"].strip().upper()
        if "name" in updates and updates["name"]:
            updates["name"] = updates["name"].strip()
        if "price" in updates and updates["price"] is not None:
            updates["price"] = round(updates["price"], 2)
        if "cost" in updates and updates["cost"] is not None:
            updates["cost"] = round(updates["cost"], 2)
        if "track_inventory" in updates:
            updates["track_inventory"] = int(updates["track_inventory"])
        if "is_active" in updates:
            updates["is_active"] = int(updates["is_active"])

        if updates:
            cols = ", ".join(f"{k} = ?" for k in updates)
            vals = list(updates.values()) + [product_id]
            try:
                conn.execute(f"UPDATE products SET {cols} WHERE id = ?", vals)
            except sqlite3.IntegrityError:
                raise HTTPException(status_code=409, detail="Product SKU already exists")

        row = conn.execute(
            """
            SELECT p.*, c.name AS category_name, c.color AS category_color
            FROM products p JOIN categories c ON c.id = p.category_id
            WHERE p.id = ?
            """,
            (product_id,),
        ).fetchone()
        return _serialize_product(row)


@router.post("/products/{product_id}/stock")
def adjust_stock(product_id: int, payload: StockAdjustRequest) -> dict:
    with get_db() as conn:
        existing = conn.execute("SELECT * FROM products WHERE id = ?", (product_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Product not found")
        new_stock = max(0, int(existing["stock"]) + int(payload.delta))
        conn.execute("UPDATE products SET stock = ? WHERE id = ?", (new_stock, product_id))
        row = conn.execute(
            """
            SELECT p.*, c.name AS category_name, c.color AS category_color
            FROM products p JOIN categories c ON c.id = p.category_id
            WHERE p.id = ?
            """,
            (product_id,),
        ).fetchone()
        return _serialize_product(row)


@router.delete("/products/{product_id}")
def delete_product(product_id: int) -> dict:
    with get_db() as conn:
        existing = conn.execute("SELECT * FROM products WHERE id = ?", (product_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Product not found")
        conn.execute("DELETE FROM products WHERE id = ?", (product_id,))
        return {"deleted": True, "id": product_id}
