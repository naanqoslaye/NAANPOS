"""Real-time Analytics, Executive Summary, and CSV Export router for NAANPOS."""

from __future__ import annotations

import csv
import io
import json
from fastapi import APIRouter
from fastapi.responses import StreamingResponse

from ..database import get_db

router = APIRouter(tags=["Analytics & Reports"])


@router.get("/analytics/summary")
def get_analytics_summary() -> dict:
    with get_db() as conn:
        # Completed sales KPIs
        kpi = conn.execute(
            """
            SELECT
                COUNT(*) AS completed_orders,
                COALESCE(SUM(total), 0) AS total_revenue,
                COALESCE(SUM(tax_amount), 0) AS total_tax,
                COALESCE(SUM(discount_amount), 0) AS total_discounts,
                COALESCE(AVG(total), 0) AS avg_order_value
            FROM orders
            WHERE status = 'completed'
            """
        ).fetchone()

        open_kpi = conn.execute(
            """
            SELECT
                COUNT(*) AS open_orders,
                COALESCE(SUM(total), 0) AS open_orders_value
            FROM orders
            WHERE status = 'open'
            """
        ).fetchone()

        today_kpi = conn.execute(
            """
            SELECT
                COUNT(*) AS today_orders,
                COALESCE(SUM(total), 0) AS today_revenue
            FROM orders
            WHERE status = 'completed'
              AND date(created_at) = date('now')
            """
        ).fetchone()

        items_sold_row = conn.execute(
            """
            SELECT COALESCE(SUM(oi.quantity), 0) AS items_sold
            FROM order_items oi
            JOIN orders o ON o.id = oi.order_id
            WHERE o.status = 'completed'
            """
        ).fetchone()

        # Payment method breakdown
        payment_rows = conn.execute(
            """
            SELECT payment_method, COUNT(*) AS count, COALESCE(SUM(total), 0) AS total
            FROM orders
            WHERE status = 'completed'
            GROUP BY payment_method
            ORDER BY total DESC
            """
        ).fetchall()

        # Order type breakdown
        order_type_rows = conn.execute(
            """
            SELECT order_type, COUNT(*) AS count, COALESCE(SUM(total), 0) AS total
            FROM orders
            WHERE status = 'completed'
            GROUP BY order_type
            ORDER BY total DESC
            """
        ).fetchall()

        # Category sales breakdown
        category_rows = conn.execute(
            """
            SELECT
                COALESCE(c.name, 'Uncategorized') AS category_name,
                COALESCE(c.color, '#E85D04') AS color,
                SUM(oi.quantity) AS units_sold,
                ROUND(SUM(oi.line_total), 2) AS revenue
            FROM order_items oi
            JOIN orders o ON o.id = oi.order_id
            LEFT JOIN products p ON p.id = oi.product_id
            LEFT JOIN categories c ON c.id = p.category_id
            WHERE o.status = 'completed'
            GROUP BY c.id
            ORDER BY revenue DESC
            """
        ).fetchall()

        # Top selling items
        top_items = conn.execute(
            """
            SELECT
                oi.product_name,
                SUM(oi.quantity) AS quantity_sold,
                ROUND(SUM(oi.line_total), 2) AS revenue
            FROM order_items oi
            JOIN orders o ON o.id = oi.order_id
            WHERE o.status = 'completed'
            GROUP BY oi.product_name
            ORDER BY revenue DESC, quantity_sold DESC
            LIMIT 8
            """
        ).fetchall()

        # Low stock items
        low_stock = conn.execute(
            """
            SELECT p.id, p.name, p.sku, p.stock, p.low_stock_threshold, c.name AS category_name
            FROM products p
            JOIN categories c ON c.id = p.category_id
            WHERE p.is_active = 1 AND p.track_inventory = 1 AND p.stock <= p.low_stock_threshold
            ORDER BY p.stock ASC, p.name ASC
            """
        ).fetchall()

        return {
            "total_revenue": round(float(kpi["total_revenue"]), 2),
            "completed_orders": int(kpi["completed_orders"]),
            "avg_order_value": round(float(kpi["avg_order_value"]), 2),
            "total_tax": round(float(kpi["total_tax"]), 2),
            "total_discounts": round(float(kpi["total_discounts"]), 2),
            "today_revenue": round(float(today_kpi["today_revenue"]), 2),
            "today_orders": int(today_kpi["today_orders"]),
            "open_orders": int(open_kpi["open_orders"]),
            "open_orders_value": round(float(open_kpi["open_orders_value"]), 2),
            "items_sold": int(items_sold_row["items_sold"]),
            "payment_breakdown": [
                {
                    "method": r["payment_method"],
                    "count": int(r["count"]),
                    "total": round(float(r["total"]), 2),
                }
                for r in payment_rows
            ],
            "order_type_breakdown": [
                {
                    "order_type": r["order_type"],
                    "count": int(r["count"]),
                    "total": round(float(r["total"]), 2),
                }
                for r in order_type_rows
            ],
            "category_sales": [dict(r) for r in category_rows],
            "top_items": [dict(r) for r in top_items],
            "low_stock_items": [dict(r) for r in low_stock],
        }


@router.get("/analytics/export.csv")
def export_orders_csv():
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT
                order_number, created_at, completed_at, order_type, table_name,
                customer_name, cashier_name, status, payment_method,
                subtotal, discount_amount, tax_amount, service_charge_amount, total
            FROM orders
            ORDER BY created_at DESC
            """
        ).fetchall()

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(
        [
            "Order Number",
            "Created At",
            "Completed At",
            "Order Type",
            "Table",
            "Customer",
            "Cashier",
            "Status",
            "Payment Method",
            "Subtotal",
            "Discount",
            "Tax",
            "Service Charge",
            "Total",
        ]
    )
    for r in rows:
        writer.writerow([r[col] for col in r.keys()])

    buffer.seek(0)
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="naanpos-sales-report.csv"'},
    )
