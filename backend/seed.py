"""Initial seed data for NAANPOS so the system launches ready for live operation."""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone

from .database import get_db

DEFAULT_SETTINGS = {
    "store_name": "NAANPOS",
    "tagline": "Artisan Tandoor Kitchen & Bakery",
    "address": "42 Saffron Avenue, Culinary District",
    "phone": "+1 (555) 234-8910",
    "currency_symbol": "$",
    "tax_rate": "8.5",
    "service_charge_rate": "5.0",
    "receipt_footer": "Thank you for dining with NAANPOS! Fresh from our tandoor.",
    "loyalty_points_per_unit": "1",
    "active_cashier": "Amina R.",
    "staff_list": json.dumps(["Amina R.", "Tariq K.", "Zara M.", "Manager"]),
}

SEED_CATEGORIES = [
    ("Artisan Naans", "artisan-naans", "#E85D04", "naan", 1),
    ("Tandoor Grill", "tandoor-grill", "#D62828", "flame", 2),
    ("Signature Curries", "signature-curries", "#F48C06", "bowl", 3),
    ("Rice & Biryani", "rice-biryani", "#CA6702", "rice", 4),
    ("Beverages & Lassi", "beverages-lassi", "#0A9396", "drink", 5),
    ("Desserts & Sides", "desserts-sides", "#9B5DE5", "dessert", 6),
]

SEED_PRODUCTS = [
    # Artisan Naans
    ("artisan-naans", "Garlic Butter Naan", "NN-101", "Clay-oven blistered flatbread brushed with roasted garlic & herb ghee", 4.50, 1.10, 85, 15, "naan", "#E85D04", ["Extra Garlic", "Butter Brush", "No Cilantro", "Crispy"]),
    ("artisan-naans", "Classic Tandoori Naan", "NN-102", "Soft pillowy leavened bread baked fresh on tandoor walls", 3.50, 0.85, 95, 15, "naan", "#F48C06", ["Butter Brush", "Plain Dry", "Cut in 4"]),
    ("artisan-naans", "Truffle Cheese Naan", "NN-103", "Stuffed with aged cheddar, mozzarella & black truffle oil", 6.50, 2.10, 42, 10, "naan", "#E09F3E", ["Extra Cheese", "Chili Flakes", "Garlic Top"]),
    ("artisan-naans", "Peshawari Sweet Naan", "NN-104", "Filled with toasted coconut, pistachio, almond & golden raisins", 5.95, 1.80, 30, 8, "naan", "#D4A373", ["Extra Nuts", "Honey Drizzle"]),
    ("artisan-naans", "Chili Coriander Naan", "NN-105", "Topped with charred green chilies, sea salt & fresh cilantro", 4.95, 1.15, 55, 10, "naan", "#52B788", ["Extra Spicy", "Mild", "Butter Brush"]),
    ("artisan-naans", "Keema Stuffed Naan", "NN-106", "Spiced minced lamb stuffed artisan naan served hot", 7.50, 2.85, 24, 8, "naan", "#BC4749", ["Raita Side", "Extra Spicy", "Butter Brush"]),

    # Tandoor Grill
    ("tandoor-grill", "Charred Chicken Tikka", "TG-201", "24-hour yogurt & Kashmiri chili marinated chicken skewers", 14.50, 4.90, 38, 8, "flame", "#D62828", ["Mint Chutney", "Extra Char", "Spicy", "Lemon Wedge"]),
    ("tandoor-grill", "Lamb Seekh Kebab", "TG-202", "Hand-minced spiced lamb skewers grilled over glowing charcoal", 15.95, 5.60, 28, 8, "flame", "#9D0208", ["Extra Mint Sauce", "Onion Salad", "Medium"]),
    ("tandoor-grill", "Smoked Paneer Tikka", "TG-203", "Cottage cheese cubes & bell peppers roasted with ajwain spice", 13.25, 4.10, 34, 8, "flame", "#F77F00", ["Extra Paneer", "Mild", "Charred"]),
    ("tandoor-grill", "Tandoori Half Chicken", "TG-204", "Bone-in smoky roasted chicken with pickled red onions", 16.50, 5.80, 22, 6, "flame", "#E85D04", ["All Dark Meat", "Spicy", "Mint Chutney"]),

    # Signature Curries
    ("signature-curries", "Butter Chicken Makhani", "SC-301", "Velvety tomato-fenugreek cream sauce with tandoor chicken", 16.95, 5.40, 40, 10, "bowl", "#E85D04", ["Mild", "Medium", "Spicy", "Extra Cream"]),
    ("signature-curries", "Slow-Simmered Dal Makhani", "SC-302", "18-hour black lentils finished with cultured butter & ginger", 13.50, 3.20, 45, 10, "bowl", "#BB3E03", ["Extra Butter", "Vegan Prep", "Ginger Julienne"]),
    ("signature-curries", "Lamb Rogan Josh", "SC-303", "Braised lamb shoulder in caramelized shallot & saffron gravy", 18.95, 6.90, 18, 6, "bowl", "#AE2012", ["Medium", "Spicy", "Boneless"]),
    ("signature-curries", "Palak Paneer", "SC-304", "Silky spiced spinach purée with seared artisanal paneer", 14.75, 4.30, 32, 8, "bowl", "#2D6A4F", ["Garlic Tadka", "Mild", "Extra Paneer"]),

    # Rice & Biryani
    ("rice-biryani", "Hyderabadi Chicken Biryani", "RB-401", "Saffron basmati sealed under dough crust with raita", 16.50, 5.10, 30, 8, "rice", "#CA6702", ["Extra Raita", "Spicy", "Boiled Egg"]),
    ("rice-biryani", "Royal Lamb Dum Biryani", "RB-402", "Aromatic aged basmati layered with tender spiced lamb", 19.25, 6.80, 16, 6, "rice", "#9B2226", ["Extra Raita", "Saffron Boost", "Medium"]),
    ("rice-biryani", "Jeera Saffron Basmati", "RB-403", "Fluffy long-grain basmati tempered with toasted cumin seeds", 5.50, 1.20, 70, 12, "rice", "#EE9B00", ["Extra Portion", "Ghee Drizzle"]),

    # Beverages & Lassi
    ("beverages-lassi", "Alphonso Mango Lassi", "BL-501", "Chilled yogurt smoothie blended with ripe Alphonso mango", 5.75, 1.50, 52, 10, "drink", "#F4A261", ["Less Sweet", "Cardamom Top", "No Ice"]),
    ("beverages-lassi", "Masala Kararak Chai", "BL-502", "Strong Assam black tea brewed with crushed cardamom & ginger", 4.25, 0.75, 90, 15, "drink", "#B07D62", ["Extra Ginger", "Less Sugar", "Oat Milk"]),
    ("beverages-lassi", "Rose Pistachio Lassi", "BL-503", "Fragrant Damascus rose yogurt shake topped with crushed pistachio", 5.95, 1.65, 36, 8, "drink", "#E56B6F", ["No Nuts", "Less Sweet"]),
    ("beverages-lassi", "Mint Lime Soda", "BL-504", "Sparkling fresh limeade with crushed garden mint & black salt", 4.50, 0.80, 64, 12, "drink", "#0A9396", ["Sweet & Salty", "Sweet Only", "Extra Mint"]),

    # Desserts & Sides
    ("desserts-sides", "Warm Gulab Jamun (2pc)", "DS-601", "Golden milk dumplings steeped in warm cardamom rose syrup", 6.25, 1.70, 28, 8, "dessert", "#9B5DE5", ["Vanilla Ice Cream", "Warm", "Pistachio"]),
    ("desserts-sides", "Saffron Pistachio Kulfi", "DS-602", "Traditional slow-reduced condensed milk ice cream on stick", 5.95, 1.80, 9, 10, "dessert", "#F15BB5", ["Rose Drizzle", "Extra Nuts"]),
    ("desserts-sides", "Crispy Samosa Trio", "DS-603", "Flaky spiced potato & green pea pastry with tamarind chutney", 6.95, 1.90, 7, 10, "dessert", "#E09F3E", ["Extra Tamarind", "Mint Chutney"]),
]

SEED_TABLES = [
    ("T-01", "Main Hall", 2),
    ("T-02", "Main Hall", 2),
    ("T-03", "Main Hall", 4),
    ("T-04", "Main Hall", 4),
    ("T-05", "Main Hall", 6),
    ("T-06", "Main Hall", 6),
    ("T-07", "Terrace", 4),
    ("T-08", "Terrace", 4),
    ("T-09", "Terrace", 6),
    ("T-10", "Counter", 2),
    ("T-11", "Counter", 2),
    ("T-12", "Private Room", 8),
]

SEED_CUSTOMERS = [
    ("Maya Patel", "+1 555-310-4412", "maya.patel@example.com", "Prefers extra garlic naan & mild spice", 145, 218.50, 6),
    ("Omar Al-Mansoor", "+1 555-829-1190", "omar.m@example.com", "Regular lunch diner, loves Hyderabadi Biryani", 290, 412.00, 11),
    ("Elena Rostova", "+1 555-641-7782", "elena.r@example.com", "Vegetarian preference", 95, 134.25, 4),
    ("Liam O'Connor", "+1 555-492-3301", "liam.oc@example.com", "Takeaway Friday family orders", 180, 276.80, 7),
]


def seed_database() -> None:
    """Populate initial NAANPOS catalog, floor tables, customers, and sample orders if empty."""
    with get_db() as conn:
        # 1. Settings
        for k, v in DEFAULT_SETTINGS.items():
            conn.execute(
                "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)",
                (k, v),
            )

        # Check if already seeded
        cat_count = conn.execute("SELECT COUNT(*) FROM categories").fetchone()[0]
        if cat_count > 0:
            return

        # 2. Categories
        slug_to_id: dict[str, int] = {}
        for name, slug, color, icon, sort_order in SEED_CATEGORIES:
            cur = conn.execute(
                """
                INSERT INTO categories (name, slug, color, icon, sort_order)
                VALUES (?, ?, ?, ?, ?)
                """,
                (name, slug, color, icon, sort_order),
            )
            slug_to_id[slug] = cur.lastrowid

        # 3. Products
        sku_to_product: dict[str, tuple[int, str, float]] = {}
        for (
            cat_slug,
            name,
            sku,
            desc,
            price,
            cost,
            stock,
            low_thresh,
            icon,
            color,
            modifiers,
        ) in SEED_PRODUCTS:
            cur = conn.execute(
                """
                INSERT INTO products (
                    category_id, name, sku, description, price, cost,
                    stock, low_stock_threshold, track_inventory, icon, color, modifiers_json
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
                """,
                (
                    slug_to_id[cat_slug],
                    name,
                    sku,
                    desc,
                    price,
                    cost,
                    stock,
                    low_thresh,
                    icon,
                    color,
                    json.dumps(modifiers),
                ),
            )
            sku_to_product[sku] = (cur.lastrowid, name, price)

        # 4. Dining tables
        table_name_to_id: dict[str, int] = {}
        for name, zone, capacity in SEED_TABLES:
            cur = conn.execute(
                """
                INSERT INTO dining_tables (name, zone, capacity, status)
                VALUES (?, ?, ?, 'available')
                """,
                (name, zone, capacity),
            )
            table_name_to_id[name] = cur.lastrowid

        # 5. Customers
        customer_ids: list[tuple[int, str]] = []
        for name, phone, email, notes, pts, spent, visits in SEED_CUSTOMERS:
            cur = conn.execute(
                """
                INSERT INTO customers (name, phone, email, notes, loyalty_points, total_spent, visit_count)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (name, phone, email, notes, pts, spent, visits),
            )
            customer_ids.append((cur.lastrowid, name))

        # 6. Seed realistic today's orders (3 completed + 2 active open dine-in/kitchen tickets)
        now = datetime.now(timezone.utc)
        tax_rate = 8.5
        service_rate = 5.0

        sample_completed = [
            {
                "order_number": "NP-1001",
                "order_type": "dine_in",
                "table_name": "T-03",
                "customer": customer_ids[0],
                "payment_method": "card",
                "minutes_ago": 145,
                "items": [
                    ("NN-101", 2, ["Extra Garlic"]),
                    ("SC-301", 1, ["Medium"]),
                    ("BL-501", 2, []),
                ],
            },
            {
                "order_number": "NP-1002",
                "order_type": "takeaway",
                "table_name": "",
                "customer": customer_ids[1],
                "payment_method": "cash",
                "minutes_ago": 95,
                "items": [
                    ("RB-401", 1, ["Extra Raita"]),
                    ("NN-103", 1, ["Extra Cheese"]),
                    ("BL-502", 2, ["Extra Ginger"]),
                ],
            },
            {
                "order_number": "NP-1003",
                "order_type": "delivery",
                "table_name": "",
                "customer": customer_ids[3],
                "payment_method": "qr",
                "minutes_ago": 42,
                "items": [
                    ("TG-201", 1, ["Mint Chutney"]),
                    ("SC-302", 1, ["Extra Butter"]),
                    ("NN-101", 3, ["Butter Brush"]),
                    ("DS-601", 1, ["Warm"]),
                ],
            },
        ]

        for entry in sample_completed:
            ts = (now - timedelta(minutes=entry["minutes_ago"])).strftime("%Y-%m-%d %H:%M:%S")
            subtotal = 0.0
            resolved_items = []
            for sku, qty, mods in entry["items"]:
                pid, pname, uprice = sku_to_product[sku]
                line = round(uprice * qty, 2)
                subtotal = round(subtotal + line, 2)
                resolved_items.append((pid, pname, uprice, qty, json.dumps(mods), "", line))

            tax_amt = round(subtotal * (tax_rate / 100.0), 2)
            svc_rate = service_rate if entry["order_type"] == "dine_in" else 0.0
            svc_amt = round(subtotal * (svc_rate / 100.0), 2)
            total = round(subtotal + tax_amt + svc_amt, 2)
            cash_rec = round(total + 5.0, 2) if entry["payment_method"] == "cash" else total
            change_due = round(cash_rec - total, 2) if entry["payment_method"] == "cash" else 0.0
            cust_id, cust_name = entry["customer"]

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
                VALUES (?, ?, NULL, ?, ?, ?, 'Amina R.', 'completed', 'served', ?, 'none', 0, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, '', ?, ?, ?)
                """,
                (
                    entry["order_number"],
                    entry["order_type"],
                    entry["table_name"],
                    cust_id,
                    cust_name,
                    subtotal,
                    tax_rate,
                    tax_amt,
                    svc_rate,
                    svc_amt,
                    total,
                    entry["payment_method"],
                    cash_rec,
                    change_due,
                    json.dumps({entry["payment_method"]: total}),
                    ts,
                    ts,
                    ts,
                ),
            )
            order_id = cur.lastrowid
            for row_item in resolved_items:
                conn.execute(
                    """
                    INSERT INTO order_items (order_id, product_id, product_name, unit_price, quantity, modifiers_json, notes, line_total)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (order_id, *row_item),
                )

        # Active Open Order on Table T-04 (Kitchen Preparing) & T-07 (Pending)
        open_orders = [
            {
                "order_number": "NP-1004",
                "table_name": "T-04",
                "guests": 4,
                "kitchen_status": "preparing",
                "minutes_ago": 11,
                "customer_name": "Walk-in Guest",
                "notes": "Serve naans hot with curries",
                "items": [
                    ("NN-101", 2, ["Extra Garlic"]),
                    ("SC-301", 1, ["Medium"]),
                    ("TG-202", 1, ["Extra Mint Sauce"]),
                    ("BL-501", 2, []),
                ],
            },
            {
                "order_number": "NP-1005",
                "table_name": "T-07",
                "guests": 2,
                "kitchen_status": "pending",
                "minutes_ago": 4,
                "customer_name": "Elena Rostova",
                "notes": "Vegetarian table - no cross-contact",
                "items": [
                    ("TG-203", 1, ["Charred"]),
                    ("SC-304", 1, ["Garlic Tadka"]),
                    ("NN-103", 1, ["Chili Flakes"]),
                    ("BL-504", 2, ["Extra Mint"]),
                ],
            },
        ]

        for entry in open_orders:
            ts = (now - timedelta(minutes=entry["minutes_ago"])).strftime("%Y-%m-%d %H:%M:%S")
            subtotal = 0.0
            resolved_items = []
            for sku, qty, mods in entry["items"]:
                pid, pname, uprice = sku_to_product[sku]
                line = round(uprice * qty, 2)
                subtotal = round(subtotal + line, 2)
                resolved_items.append((pid, pname, uprice, qty, json.dumps(mods), "", line))

            tax_amt = round(subtotal * (tax_rate / 100.0), 2)
            svc_amt = round(subtotal * (service_rate / 100.0), 2)
            total = round(subtotal + tax_amt + svc_amt, 2)
            t_id = table_name_to_id[entry["table_name"]]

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
                    created_at, updated_at
                )
                VALUES (?, 'dine_in', ?, ?, NULL, ?, 'Amina R.', 'open', ?, ?, 'none', 0, 0, ?, ?, ?, ?, ?, 'unpaid', 0, 0, '{}', 0, ?, ?, ?)
                """,
                (
                    entry["order_number"],
                    t_id,
                    entry["table_name"],
                    entry["customer_name"],
                    entry["kitchen_status"],
                    subtotal,
                    tax_rate,
                    tax_amt,
                    service_rate,
                    svc_amt,
                    total,
                    entry["notes"],
                    ts,
                    ts,
                ),
            )
            order_id = cur.lastrowid
            for row_item in resolved_items:
                conn.execute(
                    """
                    INSERT INTO order_items (order_id, product_id, product_name, unit_price, quantity, modifiers_json, notes, line_total)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (order_id, *row_item),
                )
            conn.execute(
                "UPDATE dining_tables SET status = 'occupied', current_order_id = ?, guest_count = ? WHERE id = ?",
                (order_id, entry["guests"], t_id),
            )

        # Mark T-09 as reserved for realistic floor plan variety
        conn.execute(
            "UPDATE dining_tables SET status = 'reserved', guest_count = 5 WHERE name = 'T-09'"
        )
