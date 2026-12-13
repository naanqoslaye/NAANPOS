# NAANPOS — Modern Point of Sale

**NAANPOS** is a full-stack hospitality and retail Point-of-Sale web application built with a **FastAPI + SQLite** backend and a modular **ES-Module** frontend.

## Architecture

- **Backend (`backend/`)** — FastAPI REST API + Pydantic v2 + SQLite (WAL mode) running on `http://localhost:8000` (Swagger docs at `http://localhost:8000/docs`).
- **Frontend (`frontend/`)** — Dedicated web server (`frontend/server.py`) running on `http://localhost:3000` with built-in `/api/*` proxying to the backend.

## Key Features

- **POS Register Terminal**: Instant search & barcode/SKU Enter-to-add, category filtering, item modifiers & kitchen notes, Dine-In / Takeaway / Delivery order types, discounts (`%` or fixed), Hold/Park tickets, Cash (with change calculator) / Card / QR / Split checkout, and printable 80mm thermal receipts.
- **Floor Plan & Tables**: Visual dining room zones (`Main Hall`, `Terrace`, `Counter`, `Private Room`), live occupancy totals, reservation toggles, and one-click order launch.
- **Kitchen Display System (KDS)**: Real-time kitchen queue (`Pending` → `Preparing` → `Ready` → `Served`) with elapsed timers and modifier callouts.
- **Orders & Refunds**: Searchable transaction ledger, receipt reprint, and atomic void/refund with automatic stock & loyalty point restoration.
- **Menu & Inventory**: Full product & category CRUD, profit margin visibility, low-stock alerts, and quick `-1` / `+10` restocking.
- **Customers & Loyalty**: Guest directory with automatic loyalty point accrual and visit tracking.
- **Analytics & Reports**: Real-time KPIs, category & payment method breakdowns, top-selling items, low-stock alerts, and one-click CSV export.
- **Store Settings**: Customize store profile, currency symbol, tax rate, dine-in service charge, receipt footer, staff list, and dark/light theme.

## Quick Start

1. Run both servers together:
   ```bat
   start-naanpos.bat
   ```
   Or individually in PowerShell:
   ```powershell
   .\start-backend.ps1
   .\start-frontend.ps1
   ```
2. Open **http://localhost:3000** in your browser.
3. Inspect API docs at **http://localhost:8000/docs**.

## Running Tests

```powershell
.\.venv\Scripts\pytest.exe backend\tests
```
