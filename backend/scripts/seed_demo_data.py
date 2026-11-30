"""
Idempotent & Reversible Hackathon Round 2 Demo Seed Script for BharatBiz AI.

Dedicated Demo Account:
- Proprietor: Amit Patel
- Mobile: +919900112233 (Login digits: 9900112233)
- Business: Shreeji General Store (Ahmedabad, Gujarat)

Usage:
  python backend/scripts/seed_demo_data.py            # Idempotent seed
  python backend/scripts/seed_demo_data.py --reset    # Clean demo business & re-seed
  python backend/scripts/seed_demo_data.py --cleanup  # Remove only demo business data
"""
from __future__ import annotations

import argparse
from datetime import date, datetime, timedelta
from decimal import Decimal, ROUND_HALF_UP
import os
import secrets
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.db import Base, SessionLocal, engine, run_safe_migrations  # noqa: E402
from app.models import (  # noqa: E402
    Business,
    ChatMessage,
    Conversation,
    ImportBatch,
    Invoice,
    InvoiceItem,
    Party,
    Payment,
    Product,
    StockMovement,
    Transaction,
    User,
    VoiceDraft,
)
from app.security import hashpw  # noqa: E402

DEMO_PHONE = "+919900112233"
DEMO_EMAIL = "919900112233@phone.bharatbiz.local"
DEMO_USER_NAME = "Amit Patel"
DEMO_BUSINESS_NAME = "Shreeji General Store [DEMO]"
TWO_PLACES = Decimal("0.01")

CUSTOMERS_SPEC = [
    ("Ramesh Shah", "+919800000101", "Navrangpura, Ahmedabad"),
    ("Mohan Patel", "+919800000102", "Satellite, Ahmedabad"),
    ("Suresh Mehta", "+919800000103", "Maninagar, Ahmedabad"),
    ("Rajesh Desai", "+919800000104", "Bopal, Ahmedabad"),
    ("Kiran Shah", "+919800000105", "Paldi, Ahmedabad"),
    ("Hitesh Patel", "+919800000106", "Vastrapur, Ahmedabad"),
    ("Nitin Joshi", "+919800000107", "Naranpura, Ahmedabad"),
    ("Deepak Parmar", "+919800000108", "Gota, Ahmedabad"),
    ("Pooja Shah", "+919800000109", "Prahlad Nagar, Ahmedabad"),
    ("Neha Patel", "+919800000110", "Thaltej, Ahmedabad"),
    ("Amit Shah", "+919800000111", "Ambawadi, Ahmedabad"),
    ("Rahul Mehta", "+919800000112", "Memnagar, Ahmedabad"),
    ("Vijay Desai", "+919800000113", "Chandkheda, Ahmedabad"),
    ("Manish Patel", "+919800000114", "Nikol, Ahmedabad"),
    ("Bhavesh Shah", "+919800000115", "Ghatlodia, Ahmedabad"),
    ("Jayesh Parmar", "+919800000116", "Sabarmati, Ahmedabad"),
    ("Harish Joshi", "+919800000117", "Ellisbridge, Ahmedabad"),
    ("Ankit Mehta", "+919800000118", "Bodakdev, Ahmedabad"),
    ("Priya Desai", "+919800000119", "Jodhpur, Ahmedabad"),
    ("Rohit Shah", "+919800000120", "Ranip, Ahmedabad"),
    ("Dhruv Patel", "+919800000121", "Vasna, Ahmedabad"),
    ("Krunal Shah", "+919800000122", "Naroda, Ahmedabad"),
    ("Jignesh Mehta", "+919800000123", "Vastral, Ahmedabad"),
    ("Mehul Desai", "+919800000124", "Isanpur, Ahmedabad"),
    ("Tushar Patel", "+919800000125", "Bapunagar, Ahmedabad"),
]

SUPPLIERS_SPEC = [
    ("Gujarat Wholesale Mart", "+919700000201", "Kalupur Grain Market, Ahmedabad", "Grocery & Staples"),
    ("Shree Trading Company", "+919700000202", "Madhupura, Ahmedabad", "Cooking Oil & Pulses"),
    ("Patel Grocery Distributors", "+919700000203", "Narol, Ahmedabad", "Packaged Foods"),
    ("Ahmedabad Food Suppliers", "+919700000204", "Sarkhej, Ahmedabad", "Dairy & Beverages"),
    ("Fresh Daily Distributors", "+919700000205", "Aslali, Ahmedabad", "Dairy & Bakery"),
    ("National FMCG Wholesale", "+919700000206", "Changodar, Ahmedabad", "Personal Care"),
    ("Om Packaging Solutions", "+919700000207", "Odhav GIDC, Ahmedabad", "Packaging & Supplies"),
    ("Krishna General Suppliers", "+919700000208", "Rakhial, Ahmedabad", "Household Essentials"),
    ("City Wholesale Traders", "+919700000209", "Jamalpur, Ahmedabad", "Snacks & Biscuits"),
    ("Western India Distributors", "+919700000210", "Sanand Road, Ahmedabad", "Beverages & FMCG"),
]

# (name, sku, category, unit, selling, cost, gst, opening_qty, low_thresh, sold_30d_qty, purchased_qty)
PRODUCTS_SPEC = [
    ("Fortune Sunflower Oil 1L", "SGS-001", "Cooking Oil", "L", 155, 134, 5, 30, 10, 26, 20),  # fast-moving
    ("Amul Milk 1L", "SGS-002", "Dairy", "L", 66, 60, 0, 40, 15, 35, 30),  # fast-moving
    ("Tata Salt 1kg", "SGS-003", "Grocery", "kg", 28, 22, 0, 60, 15, 30, 20),
    ("Aashirvaad Atta 5kg", "SGS-004", "Grocery", "bag", 245, 210, 0, 20, 8, 17, 0),  # low stock (3)
    ("India Gate Rice 5kg", "SGS-005", "Grocery", "bag", 540, 465, 5, 15, 6, 12, 0),  # low stock (3)
    ("Toor Dal 1kg", "SGS-006", "Grocery", "kg", 165, 142, 0, 35, 10, 20, 15),
    ("Moong Dal 1kg", "SGS-007", "Grocery", "kg", 130, 110, 0, 30, 10, 12, 10),
    ("Sugar 1kg", "SGS-008", "Grocery", "kg", 46, 40, 5, 50, 15, 32, 20),
    ("Parle-G Biscuits", "SGS-009", "Snacks", "pcs", 10, 8, 18, 120, 30, 95, 60),  # fast-moving
    ("Britannia Bread", "SGS-010", "Packaged Foods", "pcs", 45, 38, 0, 25, 10, 25, 0),  # out of stock (0)
    ("Maggi Noodles", "SGS-011", "Packaged Foods", "pcs", 14, 11, 18, 80, 20, 55, 30),
    ("Tata Tea 500g", "SGS-012", "Beverages", "pcs", 265, 228, 5, 22, 8, 18, 0),  # low stock (4)
    ("Bru Coffee 100g", "SGS-013", "Beverages", "pcs", 210, 175, 18, 14, 5, 0, 0),  # slow-moving
    ("Amul Butter 500g", "SGS-014", "Dairy", "pcs", 285, 255, 12, 18, 6, 15, 0),  # low stock (3)
    ("Amul Cheese 200g", "SGS-015", "Dairy", "pcs", 135, 115, 12, 20, 6, 8, 5),
    ("Surf Excel 1kg", "SGS-016", "Household Essentials", "kg", 142, 118, 18, 28, 8, 16, 10),
    ("Vim Dishwash Bar", "SGS-017", "Household Essentials", "pcs", 20, 15, 18, 45, 12, 20, 15),
    ("Dettol Soap", "SGS-018", "Personal Care", "pcs", 42, 34, 18, 50, 15, 22, 10),
    ("Colgate Toothpaste", "SGS-019", "Personal Care", "pcs", 95, 76, 18, 30, 10, 18, 10),
    ("Dove Shampoo", "SGS-020", "Personal Care", "pcs", 185, 150, 18, 12, 5, 0, 0),  # slow-moving
    ("Good Day Biscuits", "SGS-021", "Snacks", "pcs", 30, 24, 18, 60, 15, 35, 20),
    ("Haldiram Namkeen", "SGS-022", "Snacks", "pcs", 55, 44, 12, 40, 10, 22, 10),
    ("Coca-Cola 750ml", "SGS-023", "Beverages", "pcs", 45, 36, 28, 36, 12, 28, 12),
    ("Sprite 750ml", "SGS-024", "Beverages", "pcs", 45, 36, 28, 24, 10, 24, 0),  # out of stock (0)
    ("Thums Up 750ml", "SGS-025", "Beverages", "pcs", 45, 36, 28, 36, 12, 20, 12),
    ("Real Juice 1L", "SGS-026", "Beverages", "L", 125, 102, 12, 16, 6, 4, 0),
    ("Chana Dal 1kg", "SGS-027", "Grocery", "kg", 98, 82, 0, 28, 8, 10, 5),
    ("Masoor Dal 1kg", "SGS-028", "Grocery", "kg", 112, 95, 0, 25, 8, 6, 5),
    ("Besan 1kg", "SGS-029", "Grocery", "kg", 95, 78, 0, 30, 10, 14, 10),
    ("Poha 1kg", "SGS-030", "Grocery", "kg", 62, 50, 0, 35, 10, 18, 10),
    ("Sooji 1kg", "SGS-031", "Grocery", "kg", 54, 44, 0, 22, 8, 0, 0),  # slow-moving
    ("Groundnut Oil 1L", "SGS-032", "Cooking Oil", "L", 195, 170, 5, 24, 8, 14, 10),
    ("Mustard Oil 1L", "SGS-033", "Cooking Oil", "L", 175, 152, 5, 15, 5, 0, 0),  # slow-moving
    ("Ketchup 500g", "SGS-034", "Packaged Foods", "pcs", 115, 92, 12, 18, 6, 5, 0),
    ("Pickle 500g", "SGS-035", "Packaged Foods", "pcs", 140, 110, 12, 12, 5, 0, 0),  # slow-moving
    ("Corn Flakes 500g", "SGS-036", "Packaged Foods", "pcs", 190, 155, 18, 14, 5, 2, 0),
    ("Toothbrush", "SGS-037", "Personal Care", "pcs", 35, 24, 18, 40, 10, 12, 10),
    ("Handwash 250ml", "SGS-038", "Personal Care", "pcs", 99, 78, 18, 20, 6, 8, 5),
    ("Floor Cleaner 1L", "SGS-039", "Household Essentials", "L", 145, 115, 18, 18, 6, 15, 0),  # low stock (3)
    ("Tissue Paper Pack", "SGS-040", "Household Essentials", "pcs", 65, 48, 12, 25, 8, 0, 0),  # slow-moving
]

EXPENSES_SPEC = [
    (80, Decimal("18000.00"), "Shop Rent - September [DEMO]"),
    (74, Decimal("2450.00"), "Electricity Bill - Torrent Power [DEMO]"),
    (68, Decimal("1150.00"), "Transportation - Tempo delivery from Kalupur [DEMO]"),
    (62, Decimal("650.00"), "Packaging carry bags & tape [DEMO]"),
    (55, Decimal("799.00"), "Internet & Wi-Fi Recharge [DEMO]"),
    (49, Decimal("11000.00"), "Staff Salary - Helper Rajesh [DEMO]"),
    (44, Decimal("18000.00"), "Shop Rent - October [DEMO]"),
    (38, Decimal("2680.00"), "Electricity Bill - October [DEMO]"),
    (33, Decimal("950.00"), "Maintenance & Weighing Scale Service [DEMO]"),
    (28, Decimal("600.00"), "Cleaning & Sanitization Supplies [DEMO]"),
    (22, Decimal("1200.00"), "Transportation - Wholesale stock pickup [DEMO]"),
    (16, Decimal("799.00"), "Internet & Wi-Fi Recharge [DEMO]"),
    (12, Decimal("18000.00"), "Shop Rent - November [DEMO]"),
    (8, Decimal("11000.00"), "Staff Salary - November [DEMO]"),
    (4, Decimal("1450.00"), "Transportation - Oil & Dal freight [DEMO]"),
    (2, Decimal("550.00"), "Local Delivery Auto Charges [DEMO]"),
]


def cleanup_demo(db) -> bool:
    """Safely remove ONLY the dedicated demo user & Shreeji General Store records."""
    user = (
        db.query(User)
        .filter((User.mobile_number == DEMO_PHONE) | (User.email == DEMO_EMAIL))
        .first()
    )
    if not user:
        print("No existing demo account found to clean up.")
        return False

    biz = db.query(Business).filter(Business.owner_id == user.id).first()
    if biz:
        inv_ids = [i.id for i in db.query(Invoice).filter(Invoice.business_id == biz.id).all()]
        if inv_ids:
            db.query(InvoiceItem).filter(InvoiceItem.invoice_id.in_(inv_ids)).delete(synchronize_session=False)
        db.query(Invoice).filter(Invoice.business_id == biz.id).delete(synchronize_session=False)
        db.query(StockMovement).filter(StockMovement.business_id == biz.id).delete(synchronize_session=False)
        db.query(Product).filter(Product.business_id == biz.id).delete(synchronize_session=False)
        db.query(Payment).filter(Payment.business_id == biz.id).delete(synchronize_session=False)
        db.query(Transaction).filter(Transaction.business_id == biz.id).delete(synchronize_session=False)
        db.query(Party).filter(Party.business_id == biz.id).delete(synchronize_session=False)
        db.query(VoiceDraft).filter(VoiceDraft.business_id == biz.id).delete(synchronize_session=False)
        db.query(ImportBatch).filter(ImportBatch.business_id == biz.id).delete(synchronize_session=False)
        db.query(ChatMessage).filter(ChatMessage.user_id == user.id).delete(synchronize_session=False)
        db.query(Conversation).filter(Conversation.user_id == user.id).delete(synchronize_session=False)
        db.delete(biz)

    db.delete(user)
    db.commit()
    print("Demo business 'Shreeji General Store' cleaned up successfully.")
    return True


def seed_demo(reset: bool = False) -> None:
    Base.metadata.create_all(bind=engine)
    run_safe_migrations()
    db = SessionLocal()
    try:
        if reset:
            cleanup_demo(db)

        existing_user = (
            db.query(User)
            .filter((User.mobile_number == DEMO_PHONE) | (User.email == DEMO_EMAIL))
            .first()
        )
        if existing_user:
            existing_biz = db.query(Business).filter(Business.owner_id == existing_user.id).first()
            if existing_biz and db.query(Party).filter(Party.business_id == existing_biz.id).count() >= 25:
                print("Demo business 'Shreeji General Store' is already seeded. Skipping (idempotent).")
                return

        # 1. Create Demo User & Business
        user = existing_user or User(
            name=DEMO_USER_NAME,
            email=DEMO_EMAIL,
            password_hash=hashpw(secrets.token_urlsafe(24)),
            mobile_number=DEMO_PHONE,
            mobile_verified=True,
        )
        if not existing_user:
            db.add(user)
            db.flush()

        biz = db.query(Business).filter(Business.owner_id == user.id).first()
        if not biz:
            biz = Business(
                owner_id=user.id,
                name=DEMO_BUSINESS_NAME,
                state="Gujarat",
                language="hi",
            )
            db.add(biz)
            db.flush()

        # 2. Seed 25 Customers
        customers: dict[str, Party] = {}
        for name, phone, area in CUSTOMERS_SPEC:
            p = Party(
                business_id=biz.id,
                name=name,
                phone=phone,
                party_type="customer",
                notes=f"[DEMO] {area}",
            )
            db.add(p)
            customers[name] = p

        # 3. Seed 10 Suppliers
        suppliers: dict[str, Party] = {}
        for name, phone, area, cat in SUPPLIERS_SPEC:
            p = Party(
                business_id=biz.id,
                name=name,
                phone=phone,
                party_type="supplier",
                notes=f"[DEMO] {cat} | {area}",
            )
            db.add(p)
            suppliers[name] = p
        db.flush()

        # 4. Seed 40 Products + StockMovements (opening + purchases - sales = current stock)
        products: list[Product] = []
        today = date.today()
        now = datetime.utcnow()
        for idx, (name, sku, cat, unit, sell, cost, gst, open_qty, low_t, sold_30d, purch_qty) in enumerate(PRODUCTS_SPEC):
            current_qty = max(0, open_qty + purch_qty - sold_30d)
            prod = Product(
                business_id=biz.id,
                name=name,
                sku=sku,
                category=cat,
                unit=unit,
                selling_price=Decimal(str(sell)),
                cost_price=Decimal(str(cost)),
                gst_rate=Decimal(str(gst)),
                stock_qty=Decimal(str(current_qty)),
                low_stock_threshold=Decimal(str(low_t)),
            )
            db.add(prod)
            db.flush()
            products.append(prod)

            if open_qty > 0:
                db.add(StockMovement(
                    business_id=biz.id, product_id=prod.id, movement_type="in",
                    quantity=Decimal(str(open_qty)), unit_cost=Decimal(str(cost)),
                    notes="[DEMO] Opening stock", created_at=now - timedelta(days=85),
                ))
            if purch_qty > 0:
                db.add(StockMovement(
                    business_id=biz.id, product_id=prod.id, movement_type="in",
                    quantity=Decimal(str(purch_qty)), unit_cost=Decimal(str(cost)),
                    notes="[DEMO] Supplier restock", created_at=now - timedelta(days=25 - (idx % 10)),
                ))
            if sold_30d > 0:
                db.add(StockMovement(
                    business_id=biz.id, product_id=prod.id, movement_type="out",
                    quantity=Decimal(str(sold_30d)), unit_cost=Decimal(str(cost)),
                    notes="[DEMO] 30d retail sales", created_at=now - timedelta(days=1 + (idx % 14)),
                ))

        # 5. Seed Transactions (115+ records over last 90 days)
        def add_tx(days_ago: int, typ: str, amt: Decimal, desc: str, party: Party | None = None, src: str = "demo_seed"):
            t = Transaction(
                business_id=biz.id,
                party_id=party.id if party else None,
                transaction_type=typ,
                amount=amt,
                description=desc,
                transaction_date=today - timedelta(days=days_ago),
                source=src,
            )
            db.add(t)
            return t

        # Exact target Khata examples from spec:
        # Ramesh Shah: Credit sale 2000, Payment 500 -> Remaining 1500
        add_tx(18, "credit_sale", Decimal("2000.00"), "Grocery & Cooking Oil on credit [DEMO]", customers["Ramesh Shah"])
        add_tx(9, "customer_payment", Decimal("500.00"), "Partial cash payment from Ramesh Shah [DEMO]", customers["Ramesh Shah"])

        # Mohan Patel: Credit sale 3500, Payments 1000 + 500 -> Remaining 2000
        add_tx(24, "credit_sale", Decimal("3500.00"), "Monthly ration & staples on credit [DEMO]", customers["Mohan Patel"])
        add_tx(14, "customer_payment", Decimal("1000.00"), "UPI payment from Mohan Patel [DEMO]", customers["Mohan Patel"])
        add_tx(4, "customer_payment", Decimal("500.00"), "Cash payment from Mohan Patel [DEMO]", customers["Mohan Patel"])

        # Suresh Mehta: Credit sale 1200 + fresh 650, Payment 1200 -> Remaining 650
        add_tx(15, "credit_sale", Decimal("1200.00"), "Snacks & beverages on credit [DEMO]", customers["Suresh Mehta"])
        add_tx(5, "customer_payment", Decimal("1200.00"), "Full settlement from Suresh Mehta [DEMO]", customers["Suresh Mehta"])
        add_tx(2, "credit_sale", Decimal("650.00"), "5 kg Aashirvaad Atta & 2 kg Sugar on credit [DEMO]", customers["Suresh Mehta"])

        # Additional real-world grocery udhaar entries across customers
        add_tx(3, "credit_sale", Decimal("480.00"), "2 kg Potato, 3 kg Onion & 1 kg Toor Dal on credit [DEMO]", customers["Hitesh Patel"])
        add_tx(1, "credit_sale", Decimal("720.00"), "Daily Amul Milk, Butter & Bread weekly khata [DEMO]", customers["Rahul Mehta"])
        add_tx(4, "credit_sale", Decimal("1150.00"), "5 Ltr Groundnut Oil & Tea Powder on credit [DEMO]", customers["Jayesh Parmar"])
        add_tx(2, "customer_payment", Decimal("400.00"), "Partial GPay UPI received from Jayesh Parmar [DEMO]", customers["Jayesh Parmar"])
        add_tx(2, "credit_sale", Decimal("940.00"), "Monthly Pulses, Rice & Masala kit on credit [DEMO]", customers["Priya Desai"])
        add_tx(3, "credit_sale", Decimal("1380.00"), "Festival Sweets, Biscuits & Cold Drinks bulk udhaar [DEMO]", customers["Krunal Shah"])
        add_tx(1, "customer_payment", Decimal("500.00"), "Cash advance from Krunal Shah [DEMO]", customers["Krunal Shah"])
        add_tx(2, "credit_sale", Decimal("560.00"), "Detergent, Bath Soap & Household items on credit [DEMO]", customers["Tushar Patel"])

        # Additional customer credit sales & payments (mix of overdue, partial, zero)
        cust_list = list(customers.values())
        credit_scenarios = [
            (3, 45, Decimal("1850.00"), Decimal("0.00")),    # overdue
            (4, 38, Decimal("2400.00"), Decimal("900.00")),  # partial
            (5, 22, Decimal("950.00"), Decimal("950.00")),   # paid
            (6, 52, Decimal("4100.00"), Decimal("1500.00")), # overdue partial
            (7, 19, Decimal("1600.00"), Decimal("0.00")),    # open
            (8, 12, Decimal("780.00"), Decimal("780.00")),   # paid
            (9, 29, Decimal("3200.00"), Decimal("1200.00")), # partial
            (10, 8, Decimal("1450.00"), Decimal("0.00")),    # recent credit
            (11, 41, Decimal("2150.00"), Decimal("2150.00")),# paid
            (12, 34, Decimal("2800.00"), Decimal("800.00")), # overdue partial
            (13, 6, Decimal("640.00"), Decimal("0.00")),
            (14, 27, Decimal("1900.00"), Decimal("1000.00")),
            (15, 60, Decimal("2600.00"), Decimal("2600.00")),
            (16, 16, Decimal("1350.00"), Decimal("350.00")),
            (17, 11, Decimal("890.00"), Decimal("0.00")),
            (18, 25, Decimal("1750.00"), Decimal("1750.00")),  # settled
            (19, 13, Decimal("2200.00"), Decimal("1200.00")),  # partial (1000 due)
            (20, 32, Decimal("1500.00"), Decimal("500.00")),   # overdue partial (1000 due)
            (21, 7, Decimal("980.00"), Decimal("980.00")),     # settled
            (22, 21, Decimal("3100.00"), Decimal("1600.00")),  # partial (1500 due)
            (23, 5, Decimal("1120.00"), Decimal("0.00")),      # open
            (24, 10, Decimal("1400.00"), Decimal("1400.00")),  # settled
        ]
        for c_idx, days_a, c_amt, p_amt in credit_scenarios:
            cust = cust_list[c_idx]
            add_tx(days_a, "credit_sale", c_amt, f"Credit bill for {cust.name} [DEMO]", cust)
            if p_amt > 0:
                add_tx(max(1, days_a - 7), "customer_payment", p_amt, f"Payment received from {cust.name} [DEMO]", cust)

        # Daily cash sales across last 90 days (including today!)
        cash_sale_amounts = [
            1250, 1840, 2310, 1690, 2950, 3420, 2180, 1560, 2490, 3100,
            1920, 2750, 3680, 2140, 1880, 2630, 3290, 2450, 1790, 2810,
            3540, 2260, 1940, 2670, 3150, 2380, 1850, 2990, 3410, 2520,
            1980, 2740, 3190, 2410, 1760, 2850, 3360, 2290, 2120, 2940,
            3620, 2480, 2050, 2890, 3180, 2610, 2240, 3080, 3490, 2730,
        ]
        for i, amt in enumerate(cash_sale_amounts):
            days_ago = 0 if i == 0 else (i * 2 - 1 if i < 45 else 88)
            add_tx(days_ago, "cash_sale", Decimal(f"{amt}.00"), f"Counter retail cash sales [DEMO]")

        # Additional today's sales so today's total is meaningful
        add_tx(0, "cash_sale", Decimal("1480.00"), "Morning milk, bread & staples counter sales [DEMO]")
        add_tx(0, "credit_sale", Decimal("850.00"), "Credit groceries to Pooja Shah [DEMO]", customers["Pooja Shah"])

        # Supplier purchases & supplier payments (creating realistic payables)
        supp_list = list(suppliers.values())
        supplier_scenarios = [
            (0, 75, Decimal("24000.00"), Decimal("18000.00")),
            (1, 63, Decimal("19500.00"), Decimal("14500.00")),
            (2, 50, Decimal("14200.00"), Decimal("14200.00")),
            (3, 42, Decimal("16800.00"), Decimal("11000.00")),
            (4, 31, Decimal("9600.00"), Decimal("7000.00")),
            (5, 25, Decimal("12400.00"), Decimal("8400.00")),
            (6, 20, Decimal("5200.00"), Decimal("5200.00")),
            (7, 14, Decimal("11800.00"), Decimal("6800.00")),
            (8, 9, Decimal("8900.00"), Decimal("4900.00")),
            (9, 3, Decimal("13500.00"), Decimal("5000.00")),
        ]
        for s_idx, days_a, pur_amt, pay_amt in supplier_scenarios:
            sup = supp_list[s_idx]
            add_tx(days_a, "credit_purchase", pur_amt, f"Wholesale stock purchase from {sup.name} [DEMO]", sup)
            if pay_amt > 0:
                add_tx(max(1, days_a - 5), "supplier_payment", pay_amt, f"Bank/NEFT payment to {sup.name} [DEMO]", sup)

        # Cash purchases & returns
        add_tx(46, "cash_purchase", Decimal("3200.00"), "Fresh dairy & bakery cash purchase [DEMO]", suppliers["Fresh Daily Distributors"])
        add_tx(19, "cash_purchase", Decimal("2450.00"), "Beverages cash purchase [DEMO]", suppliers["Western India Distributors"])
        add_tx(21, "sales_return", Decimal("320.00"), "Customer return - damaged biscuits pack [DEMO]", customers["Kiran Shah"])
        add_tx(17, "purchase_return", Decimal("650.00"), "Returned expired juice cartons to supplier [DEMO]", suppliers["Western India Distributors"])

        # 16 Categorized Expenses
        for days_a, exp_amt, desc in EXPENSES_SPEC:
            add_tx(days_a, "expense", exp_amt, desc)

        # 6. Seed 20 Demo Invoices (paid, issued/unpaid, draft)
        for idx in range(20):
            cust = cust_list[idx % len(cust_list)]
            p1 = products[idx % len(products)]
            p2 = products[(idx + 5) % len(products)]
            q1 = Decimal("2")
            q2 = Decimal("1")
            lines = [
                (p1, q1, Decimal(str(p1.selling_price)), Decimal(str(p1.gst_rate))),
                (p2, q2, Decimal(str(p2.selling_price)), Decimal(str(p2.gst_rate))),
            ]
            sub = Decimal("0.00")
            tax = Decimal("0.00")
            built_items = []
            for prod, qty, price, rate in lines:
                l_sub = (qty * price).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
                l_tax = (l_sub * rate / Decimal("100")).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
                l_tot = (l_sub + l_tax).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
                sub += l_sub
                tax += l_tax
                built_items.append(InvoiceItem(
                    product_id=prod.id, name=prod.name, quantity=qty,
                    unit_price=price, tax_rate=rate,
                    line_subtotal=l_sub, line_tax=l_tax, line_total=l_tot,
                ))
            tot = (sub + tax).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
            status = "paid" if idx < 11 else ("issued" if idx < 18 else "draft")
            inv = Invoice(
                business_id=biz.id,
                party_id=cust.id,
                invoice_number=f"DEMO-INV-2026-{idx + 1:03d}",
                customer_name=cust.name,
                customer_phone=cust.phone,
                invoice_date=today - timedelta(days=idx * 2),
                status=status,
                subtotal=sub,
                tax_amount=tax,
                total=tot,
                notes="[DEMO] Sample retail invoice (demo GST rates; verify before real billing).",
            )
            db.add(inv)
            db.flush()
            for it in built_items:
                it.invoice_id = inv.id
                db.add(it)

        db.commit()
        print("Seeded Hackathon Demo Data for 'Shreeji General Store [DEMO]' successfully!")
        print(f"  Demo Login Phone: {DEMO_PHONE} (OTP login digits: 9900112233)")
        print("  Customers: 25 | Suppliers: 10 | Products: 40 | Invoices: 20 | Transactions: 117+")
    finally:
        db.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed or cleanup BharatBiz AI Hackathon Demo Data.")
    parser.add_argument("--reset", action="store_true", help="Remove existing demo business and re-seed fresh.")
    parser.add_argument("--cleanup", action="store_true", help="Remove only the demo business records.")
    args = parser.parse_args()

    if args.cleanup:
        Base.metadata.create_all(bind=engine)
        db_sess = SessionLocal()
        try:
            cleanup_demo(db_sess)
        finally:
            db_sess.close()
    else:
        seed_demo(reset=args.reset)
