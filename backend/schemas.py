"""Pydantic v2 request and response schemas for NAANPOS."""

from __future__ import annotations

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


# ---------- Categories ----------
class CategoryBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    color: str = Field(default="#E85D04", max_length=20)
    icon: str = Field(default="utensils", max_length=40)
    sort_order: int = 0
    is_active: bool = True


class CategoryCreate(CategoryBase):
    pass


class CategoryUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    color: Optional[str] = Field(default=None, max_length=20)
    icon: Optional[str] = Field(default=None, max_length=40)
    sort_order: Optional[int] = None
    is_active: Optional[bool] = None


# ---------- Products ----------
class ProductCreate(BaseModel):
    category_id: int
    name: str = Field(..., min_length=1, max_length=120)
    sku: str = Field(..., min_length=1, max_length=40)
    description: str = Field(default="", max_length=300)
    price: float = Field(..., ge=0)
    cost: float = Field(default=0.0, ge=0)
    stock: int = Field(default=50, ge=0)
    low_stock_threshold: int = Field(default=10, ge=0)
    track_inventory: bool = True
    icon: str = Field(default="naan", max_length=40)
    color: str = Field(default="#E85D04", max_length=20)
    modifiers: list[str] = Field(default_factory=list)
    is_active: bool = True


class ProductUpdate(BaseModel):
    category_id: Optional[int] = None
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    sku: Optional[str] = Field(default=None, min_length=1, max_length=40)
    description: Optional[str] = Field(default=None, max_length=300)
    price: Optional[float] = Field(default=None, ge=0)
    cost: Optional[float] = Field(default=None, ge=0)
    stock: Optional[int] = Field(default=None, ge=0)
    low_stock_threshold: Optional[int] = Field(default=None, ge=0)
    track_inventory: Optional[bool] = None
    icon: Optional[str] = Field(default=None, max_length=40)
    color: Optional[str] = Field(default=None, max_length=20)
    modifiers: Optional[list[str]] = None
    is_active: Optional[bool] = None


class StockAdjustRequest(BaseModel):
    delta: int
    reason: str = Field(default="Manual adjustment", max_length=120)


# ---------- Tables ----------
class TableCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=40)
    zone: str = Field(default="Main Hall", max_length=40)
    capacity: int = Field(default=4, ge=1, le=30)


class TableStatusUpdate(BaseModel):
    status: Literal["available", "occupied", "reserved"]
    guest_count: Optional[int] = Field(default=None, ge=0, le=30)


# ---------- Customers ----------
class CustomerCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=30)
    email: str = Field(default="", max_length=120)
    notes: str = Field(default="", max_length=300)


class CustomerUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=30)
    email: Optional[str] = Field(default=None, max_length=120)
    notes: Optional[str] = Field(default=None, max_length=300)
    loyalty_points: Optional[int] = Field(default=None, ge=0)


# ---------- Orders ----------
class OrderItemInput(BaseModel):
    product_id: int
    quantity: int = Field(..., ge=1, le=999)
    modifiers: list[str] = Field(default_factory=list)
    notes: str = Field(default="", max_length=200)


class OrderCreate(BaseModel):
    order_type: Literal["dine_in", "takeaway", "delivery"] = "dine_in"
    table_id: Optional[int] = None
    customer_id: Optional[int] = None
    cashier_name: Optional[str] = Field(default=None, max_length=80)
    items: list[OrderItemInput] = Field(..., min_length=1)
    discount_type: Literal["none", "percent", "fixed"] = "none"
    discount_value: float = Field(default=0.0, ge=0)
    notes: str = Field(default="", max_length=400)
    guest_count: int = Field(default=2, ge=1, le=30)
    # Optional immediate settlement
    complete_now: bool = False
    payment_method: Literal["unpaid", "cash", "card", "qr", "split"] = "unpaid"
    cash_received: float = Field(default=0.0, ge=0)
    payment_breakdown: dict[str, float] = Field(default_factory=dict)


class OrderUpdate(BaseModel):
    order_type: Optional[Literal["dine_in", "takeaway", "delivery"]] = None
    table_id: Optional[int] = None
    customer_id: Optional[int] = None
    items: Optional[list[OrderItemInput]] = Field(default=None, min_length=1)
    discount_type: Optional[Literal["none", "percent", "fixed"]] = None
    discount_value: Optional[float] = Field(default=None, ge=0)
    notes: Optional[str] = Field(default=None, max_length=400)


class OrderPaymentRequest(BaseModel):
    payment_method: Literal["cash", "card", "qr", "split"]
    cash_received: float = Field(default=0.0, ge=0)
    payment_breakdown: dict[str, float] = Field(default_factory=dict)
    discount_type: Optional[Literal["none", "percent", "fixed"]] = None
    discount_value: Optional[float] = Field(default=None, ge=0)


class KitchenStatusUpdate(BaseModel):
    kitchen_status: Literal["pending", "preparing", "ready", "served"]


class SettingsUpdate(BaseModel):
    settings: dict[str, Any]
