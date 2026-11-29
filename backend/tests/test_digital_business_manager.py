"""
Comprehensive verification tests for all 8 Digital Business Manager capabilities,
deterministic financial calculations, safety rules, and cross-business isolation.
"""
from __future__ import annotations

import os
import sys
from decimal import Decimal

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402
from app.services import business_tools, intent_router  # noqa: E402


def _otp_login(client: TestClient, phone: str, full_name: str) -> dict:
    r1 = client.post("/api/auth/request-otp", json={"phone": phone, "full_name": full_name})
    assert r1.status_code == 200, r1.text
    r2 = client.post("/api/auth/verify-otp", json={"phone": phone, "otp": r1.json()["demo_otp"]})
    assert r2.status_code == 200, r2.text
    return r2.json()


def test_gst_deterministic_math():
    res = business_tools.calculate_gst_tool(amount=10000, gst_rate=18, supply_type="intrastate")
    assert res["status"] == "ok"
    assert res["taxable_amount"] == "10000.00"
    assert res["gst_amount"] == "1800.00"
    assert res["grand_total"] == "11800.00"
    assert res["cgst"] == "900.00"
    assert res["sgst"] == "900.00"
    assert len(res["sources"]) >= 1


def test_all_eight_capabilities_and_isolation():
    client = TestClient(app)

    # User A
    auth_a = _otp_login(client, "9988776655", "Laxmi Kirana")
    h_a = {"Authorization": f"Bearer {auth_a['access_token']}"}

    # 1. Create Customer & Supplier
    c_res = client.post("/api/parties", json={"name": "Ramesh Kumar", "party_type": "customer"}, headers=h_a)
    assert c_res.status_code == 200, c_res.text
    ramesh_id = c_res.json()["id"]

    s_res = client.post("/api/parties", json={"name": "Patel Wholesale", "party_type": "supplier"}, headers=h_a)
    assert s_res.status_code == 200, s_res.text

    # 2. Record Sales & Expenses
    assert client.post("/api/transactions", json={"transaction_type": "cash_sale", "amount": 5000, "description": "Counter sale"}, headers=h_a).status_code == 200
    assert client.post("/api/transactions", json={"party_id": ramesh_id, "transaction_type": "credit_sale", "amount": 2000, "description": "Udhaar maal"}, headers=h_a).status_code == 200
    assert client.post("/api/transactions", json={"transaction_type": "expense", "amount": 800, "description": "Transport"}, headers=h_a).status_code == 200

    # 3. Products & Inventory (including low stock)
    p1 = client.post("/api/products", json={"name": "Cooking Oil 1L", "selling_price": 150, "cost_price": 120, "gst_rate": 5, "stock_qty": 3, "low_stock_threshold": 5}, headers=h_a)
    assert p1.status_code == 200, p1.text
    assert p1.json()["is_low_stock"] is True

    # 4. Invoices (deterministic totals)
    inv = client.post(
        "/api/invoices",
        json={
            "customer_name": "Ramesh Kumar",
            "party_id": ramesh_id,
            "items": [{"name": "Cooking Oil 1L", "quantity": 2, "unit_price": 150, "tax_rate": 5}],
        },
        headers=h_a,
    )
    assert inv.status_code == 200, inv.text
    assert Decimal(str(inv.json()["subtotal"])) == Decimal("300")
    assert Decimal(str(inv.json()["tax_amount"])) == Decimal("15")
    assert Decimal(str(inv.json()["total"])) == Decimal("315")

    # 5. Insights & Schemes & Reports endpoints
    ins = client.get("/api/insights", headers=h_a)
    assert ins.status_code == 200 and len(ins.json()["items"]) >= 1

    sch = client.get("/api/schemes?q=mudra", headers=h_a)
    assert sch.status_code == 200 and len(sch.json()["items"]) >= 1

    rep = client.get("/api/reports/summary?period=month", headers=h_a)
    assert rep.status_code == 200 and rep.json()["status"] == "ok"

    csv_res = client.get("/api/reports/export?period=month", headers=h_a)
    assert csv_res.status_code == 200 and "text/csv" in csv_res.headers["content-type"]

    pdf_res = client.get("/api/reports/export?period=month&format=pdf", headers=h_a)
    assert pdf_res.status_code == 200 and "application/pdf" in pdf_res.headers["content-type"]
    assert pdf_res.content[:4] == b"%PDF"

    inv_pdf = client.get(f"/api/invoices/{inv.json()['id']}/pdf", headers=h_a)
    assert inv_pdf.status_code == 200 and "application/pdf" in inv_pdf.headers["content-type"]
    assert inv_pdf.content[:4] == b"%PDF"

    # 6. Voice / AI Draft Safety (never saves before explicit confirmation)
    parse_res = client.post("/api/voice/parse", json={"transcript": "Ramesh ko 1200 rupaye udhaar diya"}, headers=h_a)
    assert parse_res.status_code == 200
    assert parse_res.json()["status"] in ("pending_confirmation", "needs_clarification")

    # 7. Multi-intent, briefing, navigation & fallback intent detection
    multi = intent_router._fallback_multi_intent_detect(
        "आज की बिक्री बताओ, रमेश का बकाया चेक करो और low stock products की list दिखाओ"
    )
    multi_intents = {t["intent"] for t in multi}
    assert {"sales_analytics", "customer_balance", "low_stock_analysis"}.issubset(multi_intents)
    assert intent_router._fallback_single_intent("आज का business briefing दो")["intent"] == "daily_briefing"
    assert intent_router._fallback_single_intent("Khata दिखाओ")["intent"] == "navigate_module"
    assert intent_router._fallback_single_intent("उसने 500 रुपये पहले ही दे दिए थे", has_pending_draft=True)["intent"] == "draft_correction"
    assert intent_router._fallback_single_intent("हाँ", has_pending_draft=True)["intent"] == "confirm_pending_draft"
    assert intent_router._fallback_single_intent("₹10,000 पर 18% GST कितना होगा?")["intent"] == "gst_calculation"

    # 8. Cross-user isolation: User B cannot see User A's products, invoices, or transactions
    auth_b = _otp_login(client, "9112233445", "Other Shop")
    h_b = {"Authorization": f"Bearer {auth_b['access_token']}"}
    assert client.get("/api/products", headers=h_b).json()["items"] == []
    assert client.get("/api/invoices", headers=h_b).json()["items"] == []
    assert client.get("/api/transactions", headers=h_b).json() == []

    print("ALL 8 BUSINESS CAPABILITIES & ISOLATION TESTS PASSED!")


if __name__ == "__main__":
    test_gst_deterministic_math()
    test_all_eight_capabilities_and_isolation()
