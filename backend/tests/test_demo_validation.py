"""
Full Hackathon Round 2 Demo Data Validation & AI Integration Test Suite.
"""
from __future__ import annotations

from decimal import Decimal
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402
from app.db import SessionLocal  # noqa: E402
from app.models import Business, User  # noqa: E402
from app.services import business_tools  # noqa: E402


def _otp_login(client: TestClient, phone: str, full_name: str) -> dict:
    r1 = client.post("/api/auth/request-otp", json={"phone": phone, "full_name": full_name})
    assert r1.status_code == 200, r1.text
    r2 = client.post("/api/auth/verify-otp", json={"phone": phone, "otp": r1.json()["demo_otp"]})
    assert r2.status_code == 200, r2.text
    return r2.json()


def run_validation():
    client = TestClient(app)

    # 1. Login to Shreeji General Store [DEMO]
    auth_demo = _otp_login(client, "9900112233", "Amit Patel")
    h_demo = {"Authorization": f"Bearer {auth_demo['access_token']}"}

    # 2. Verify Parties (25 customers + 10 suppliers = 35)
    parties = client.get("/api/parties", headers=h_demo).json()
    customers = [p for p in parties if p["party_type"] == "customer"]
    suppliers = [p for p in parties if p["party_type"] == "supplier"]
    assert len(customers) == 25, f"Expected 25 customers, got {len(customers)}"
    assert len(suppliers) == 10, f"Expected 10 suppliers, got {len(suppliers)}"

    # 3. Verify Products (40 products)
    products = client.get("/api/products", headers=h_demo).json()["items"]
    assert len(products) == 40, f"Expected 40 products, got {len(products)}"

    # 4. Verify Invoices (20 invoices, line math consistent)
    invoices = client.get("/api/invoices", headers=h_demo).json()["items"]
    assert len(invoices) == 20, f"Expected 20 invoices, got {len(invoices)}"
    for inv in invoices:
        assert Decimal(str(inv["subtotal"])) + Decimal(str(inv["tax_amount"])) == Decimal(str(inv["total"]))

    # 5. Verify Transactions & Dashboard Summary
    txs = client.get("/api/transactions", headers=h_demo).json()
    assert len(txs) >= 100, f"Expected 100+ transactions, got {len(txs)}"

    dash = client.get("/api/dashboard/summary", headers=h_demo).json()
    assert Decimal(dash["total_sales"]) > 0
    assert Decimal(dash["total_expenses"]) > 0
    assert Decimal(dash["total_purchases"]) > 0

    # 6. Verify Exact Khata Balances via business_tools
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.mobile_number == "+919900112233").first()
        biz = db.query(Business).filter(Business.owner_id == user.id).first()
        bid = biz.id

        ramesh = business_tools.get_customer_balance(db, bid, "Ramesh Shah")
        mohan = business_tools.get_customer_balance(db, bid, "Mohan Patel")
        suresh = business_tools.get_customer_balance(db, bid, "Suresh Mehta")
        assert Decimal(ramesh["receivable"]) == Decimal("1500.00"), ramesh
        assert Decimal(mohan["receivable"]) == Decimal("2000.00"), mohan
        assert Decimal(suresh["receivable"]) == Decimal("0.00"), sures

        today_sales = business_tools.get_sales_summary(db, bid, "today")
        month_sales = business_tools.get_sales_summary(db, bid, "month")
        low_stock = business_tools.get_low_stock_products(db, bid)
        inv_sum = business_tools.get_inventory_summary(db, bid)
        supp_bal = business_tools.get_supplier_balance(db, bid)
        all_cust = business_tools.get_customer_balance(db, bid)
    finally:
        db.close()

    # 7. Verify Government Schemes (9 real verified schemes)
    schemes = client.get("/api/schemes", headers=h_demo).json()["items"]
    assert len(schemes) >= 8, f"Expected 8+ schemes, got {len(schemes)}"
    for s in schemes:
        assert s["official_url"].startswith("https://")
        assert s["last_verified_at"] == "2026-11-30"

    # 8. Verify Real AI Assistant Queries against Demo DB
    for q, lang in [
        ("आज मेरी कुल बिक्री कितनी हुई?", "hi"),
        ("रमेश शाह का कितना बकाया है?", "hi"),
        ("कौन-से products का stock कम है?", "hi"),
        ("मेरे grocery business के लिए कौन-सी government schemes relevant हैं?", "hi"),
    ]:
        res = client.post("/api/ai/query", json={"question": q, "language": lang}, headers=h_demo)
        assert res.status_code == 200, res.text
        assert res.json()["answer"]

    # 9. Cross-user isolation
    auth_other = _otp_login(client, "9000990099", "Unrelated User")
    h_other = {"Authorization": f"Bearer {auth_other['access_token']}"}
    assert client.get("/api/parties", headers=h_other).json() == []
    assert client.get("/api/products", headers=h_other).json()["items"] == []
    assert client.get("/api/invoices", headers=h_other).json()["items"] == []

    print("=== HACKATHON DEMO VALIDATION REPORT ===")
    print(f"Business: {biz.name} | Customers: {len(customers)} | Suppliers: {len(suppliers)} | Products: {len(products)} | Invoices: {len(invoices)} | Transactions: {len(txs)}")
    print(f"Dashboard Totals -> Sales: INR {dash['total_sales']} | Purchases: INR {dash['total_purchases']} | Expenses: INR {dash['total_expenses']}")
    print(f"Today's Sales: INR {today_sales['total_sales']} | This Month Sales: INR {month_sales['total_sales']}")
    print(f"Total Customer Receivables: INR {all_cust['total_receivables']} | Total Supplier Payables: INR {supp_bal['total_payables']}")
    print(f"Khata Check -> Ramesh Shah: INR {ramesh['receivable']} | Mohan Patel: INR {mohan['receivable']} | Suresh Mehta: INR {suresh['receivable']}")
    print(f"Inventory -> Cost Value: INR {inv_sum['inventory_cost_value']} | Low/Out-of-Stock Count: {low_stock['low_stock_count']}")
    print(f"Verified Govt Schemes: {len(schemes)} | Cross-User Isolation: PASSED")


if __name__ == "__main__":
    run_validation()
