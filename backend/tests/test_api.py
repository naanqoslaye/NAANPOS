"""Automated end-to-end API tests for NAANPOS Backend."""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_naanpos.db"
    monkeypatch.setenv("NAANPOS_DB_PATH", str(db_file))
    from backend.main import app

    with TestClient(app) as tc:
        yield tc


def test_health_and_seed_data(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    cats = client.get("/api/categories").json()
    prods = client.get("/api/products").json()
    tables = client.get("/api/tables").json()
    assert len(cats) >= 6
    assert len(prods) >= 20
    assert len(tables) >= 12


def test_pos_full_order_lifecycle_stock_loyalty_and_refund(client: TestClient):
    products = client.get("/api/products").json()
    naan = next(p for p in products if p["sku"] == "NN-101")
    initial_stock = naan["stock"]

    customers = client.get("/api/customers").json()
    cust = customers[0]
    initial_points = cust["loyalty_points"]

    tables = client.get("/api/tables").json()
    avail_table = next(t for t in tables if t["status"] == "available")

    # 1. Create open dine-in order (parked & sent to kitchen)
    create_res = client.post(
        "/api/orders",
        json={
            "order_type": "dine_in",
            "table_id": avail_table["id"],
            "customer_id": cust["id"],
            "items": [{"product_id": naan["id"], "quantity": 3, "modifiers": ["Extra Garlic"], "notes": "Hot"}],
            "discount_type": "percent",
            "discount_value": 10,
            "complete_now": False,
        },
    )
    assert create_res.status_code == 201
    order = create_res.json()
    assert order["status"] == "open"
    assert order["kitchen_status"] == "pending"
    assert order["table_name"] == avail_table["name"]

    # Table is now occupied
    updated_table = next(t for t in client.get("/api/tables").json() if t["id"] == avail_table["id"])
    assert updated_table["status"] == "occupied"
    assert updated_table["current_order_id"] == order["id"]

    # 2. Bump kitchen status
    kds_res = client.put(f"/api/orders/{order['id']}/kitchen", json={"kitchen_status": "preparing"})
    assert kds_res.status_code == 200
    assert kds_res.json()["kitchen_status"] == "preparing"

    # 3. Pay order with Cash (verify change due, stock deduction, table release, loyalty earned)
    pay_res = client.post(
        f"/api/orders/{order['id']}/pay",
        json={"payment_method": "cash", "cash_received": 50.00},
    )
    assert pay_res.status_code == 200
    paid = pay_res.json()
    assert paid["status"] == "completed"
    assert paid["change_due"] == round(50.00 - paid["total"], 2)

    # Stock deducted by 3
    naan_after = client.get(f"/api/products/sku/NN-101").json()
    assert naan_after["stock"] == initial_stock - 3

    # Table released
    released_table = next(t for t in client.get("/api/tables").json() if t["id"] == avail_table["id"])
    assert released_table["status"] == "available"
    assert released_table["current_order_id"] is None

    # Customer earned loyalty points
    cust_after = next(c for c in client.get("/api/customers").json() if c["id"] == cust["id"])
    assert cust_after["loyalty_points"] > initial_points

    # 4. Refund order -> stock restored & loyalty points reverted
    ref_res = client.post(f"/api/orders/{order['id']}/refund")
    assert ref_res.status_code == 200
    assert ref_res.json()["status"] == "refunded"

    naan_restored = client.get(f"/api/products/sku/NN-101").json()
    assert naan_restored["stock"] == initial_stock


def test_catalog_crud_analytics_and_settings(client: TestClient):
    # Create category + product + adjust stock
    cat_res = client.post("/api/categories", json={"name": "Specials", "color": "#FF6B6B"})
    assert cat_res.status_code == 201
    cat_id = cat_res.json()["id"]

    prod_res = client.post(
        "/api/products",
        json={
            "category_id": cat_id,
            "name": "Saffron Honey Naan",
            "sku": "SP-999",
            "price": 7.25,
            "cost": 2.00,
            "stock": 12,
        },
    )
    assert prod_res.status_code == 201
    pid = prod_res.json()["id"]

    adj = client.post(f"/api/products/{pid}/stock", json={"delta": 8})
    assert adj.status_code == 200
    assert adj.json()["stock"] == 20

    # Analytics & CSV export
    summary = client.get("/api/analytics/summary")
    assert summary.status_code == 200
    assert summary.json()["completed_orders"] >= 3

    csv_res = client.get("/api/analytics/export.csv")
    assert csv_res.status_code == 200
    assert "Order Number" in csv_res.text

    # Update settings
    set_res = client.put("/api/settings", json={"settings": {"tax_rate": 10.0}})
    assert set_res.status_code == 200
    assert set_res.json()["tax_rate"] == 10.0
