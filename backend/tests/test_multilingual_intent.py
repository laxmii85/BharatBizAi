import asyncio
import os
import sys
import tempfile
from decimal import Decimal
from pathlib import Path

_tmp_dir = tempfile.TemporaryDirectory()
_tmp_db_path = Path(_tmp_dir.name) / "test_nlu.db"
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp_db_path.as_posix()}"

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402
from app.db import SessionLocal  # noqa: E402
from app.models import Party, Product, StockMovement, Transaction, User, Business, BusinessMember  # noqa: E402
from app.security import make_token  # noqa: E402
from app.services.intent_router import detect_intents, execute_business_tools_plan  # noqa: E402
from app.services.nlu_helpers import normalize_multilingual_numbers, resolve_party_entity, resolve_product_entity  # noqa: E402

client = TestClient(app)


def _setup_test_business():
    with SessionLocal() as db:
        u = User(
            name="Amit Patel",
            email="919900112299@phone.bharatbiz.local",
            password_hash="x",
            mobile_number="+919900112299",
            mobile_verified=True,
        )
        db.add(u)
        db.flush()
        b = Business(owner_id=u.id, name="Shreeji Store", state="Gujarat", language="gu")
        db.add(b)
        db.flush()
        db.add(BusinessMember(user_id=u.id, business_id=b.id, role="owner"))

        p_ramesh = Party(business_id=b.id, name="Ramesh Shah", phone="9876500001", party_type="customer")
        p_patel = Party(business_id=b.id, name="Patel Supplier", phone="9876500002", party_type="supplier")
        db.add_all([p_ramesh, p_patel])

        prod_potato = Product(
            business_id=b.id,
            name="Potato",
            unit="kg",
            selling_price=Decimal("30.00"),
            cost_price=Decimal("20.00"),
            stock_qty=Decimal("50.00"),
        )
        prod_rice = Product(
            business_id=b.id,
            name="Basmati Rice",
            unit="kg",
            selling_price=Decimal("90.00"),
            cost_price=Decimal("70.00"),
            stock_qty=Decimal("100.00"),
        )
        prod_onion = Product(
            business_id=b.id,
            name="Onion",
            unit="kg",
            selling_price=Decimal("0.00"),  # Missing selling price for multi-turn test
            cost_price=Decimal("25.00"),
            stock_qty=Decimal("30.00"),
        )
        db.add_all([prod_potato, prod_rice, prod_onion])
        db.commit()
        return u.id, b.id, p_ramesh.id, prod_potato.id, prod_onion.id


def test_multilingual_intent_and_entity_routing():
    uid, bid, ramesh_id, potato_id, onion_id = _setup_test_business()
    token = make_token(uid)
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Multilingual number normalization
    assert "2" in normalize_multilingual_numbers("બે કિલો બટાકા")
    assert "2" in normalize_multilingual_numbers("दो किलो आलू")
    assert "20" in normalize_multilingual_numbers("बीस किलो चावल")

    # 2. Database entity resolution (Gujarati / Hindi -> English DB entities)
    with SessionLocal() as db:
        r1 = resolve_party_entity(db, bid, "રમેશભાઈ", expected_type="customer")
        assert r1["status"] == "resolved" and r1["party"].name == "Ramesh Shah"
        r2 = resolve_party_entity(db, bid, "पटेल सप्लायर", expected_type="supplier")
        assert r2["status"] == "resolved" and r2["party"].name == "Patel Supplier"
        pr1 = resolve_product_entity(db, bid, "બટાકા")
        assert pr1["status"] == "resolved" and pr1["product"].name == "Potato"
        pr2 = resolve_product_entity(db, bid, "आलू")
        assert pr2["status"] == "resolved" and pr2["product"].name == "Potato"

    # 3. Gujarati Credit Sale: "મેં રમેશભાઈને ઉધારમાં બે કિલો બટાકા વેચી."
    gu_tasks = asyncio.run(detect_intents("મેં રમેશભાઈને ઉધારમાં બે કિલો બટાકા વેચી."))
    assert gu_tasks[0]["intent"] in ("credit_sale", "record_credit_sale")
    with SessionLocal() as db:
        gu_res = execute_business_tools_plan(gu_tasks, "મેં રમેશભાઈને ઉધારમાં બે કિલો બટાકા વેચી.", db, bid)
    assert gu_res["status"] == "pending_confirmation"
    draft = gu_res["draft"]
    assert draft["party_name"] == "Ramesh Shah"
    assert draft["transaction_type"] == "credit_sale"
    assert float(draft["amount"]) == 60.0  # 2 kg * 30/kg from DB!
    assert draft["items"][0]["product_name"] == "Potato"

    # Confirm draft via API -> updates Transaction + Inventory + StockMovement
    conf = client.post(f"/api/voice/drafts/{draft['draft_id']}/confirm", headers=headers)
    assert conf.status_code == 200, conf.text
    # Double-confirm must be rejected (idempotency 409)
    conf_dup = client.post(f"/api/voice/drafts/{draft['draft_id']}/confirm", headers=headers)
    assert conf_dup.status_code == 409

    with SessionLocal() as db:
        prod = db.get(Product, potato_id)
        assert float(prod.stock_qty) == 48.0  # 50 - 2
        assert db.query(StockMovement).filter_by(business_id=bid, product_id=potato_id, movement_type="out").count() == 1
        assert db.query(Transaction).filter_by(business_id=bid, party_id=ramesh_id, transaction_type="credit_sale").count() == 1

    # 4. Hindi Credit Sale
    hi_tasks = asyncio.run(detect_intents("मैंने रमेश को उधार में दो किलो आलू बेचे।"))
    assert hi_tasks[0]["intent"] in ("credit_sale", "record_credit_sale")

    # 5. Customer Payment: "रमेश से 500 रुपये प्राप्त हुए।"
    pay_tasks = asyncio.run(detect_intents("रमेश से 500 रुपये प्राप्त हुए।"))
    assert pay_tasks[0]["intent"] in ("customer_payment", "record_customer_payment")
    with SessionLocal() as db:
        pay_res = execute_business_tools_plan(pay_tasks, "रमेश से 500 रुपये प्राप्त हुए।", db, bid)
    assert pay_res["status"] == "pending_confirmation"
    assert pay_res["draft"]["party_name"] == "Ramesh Shah"
    assert float(pay_res["draft"]["amount"]) == 500.0

    # 6. Supplier Purchase: "पटेल सप्लायर से 20 किलो चावल खरीदे।"
    pur_tasks = asyncio.run(detect_intents("पटेल सप्लायर से 20 किलो चावल खरीदे।"))
    assert pur_tasks[0]["intent"] in ("cash_purchase", "credit_purchase")
    with SessionLocal() as db:
        pur_res = execute_business_tools_plan(pur_tasks, "पटेल सप्लायर से 20 किलो चावल खरीदे।", db, bid)
    assert pur_res["status"] == "pending_confirmation"
    assert pur_res["draft"]["party_name"] == "Patel Supplier"
    assert float(pur_res["draft"]["amount"]) == 1400.0  # 20 * 70 cost_price

    # 7. Expense: "आज 300 रुपये ट्रांसपोर्ट में खर्च हुए।"
    exp_tasks = asyncio.run(detect_intents("आज 300 रुपये ट्रांसपोर्ट में खर्च हुए।"))
    assert exp_tasks[0]["intent"] in ("expense", "record_expense")

    # 8. Inventory read-only: "आलू का stock कितना बचा है?"
    inv_tasks = asyncio.run(detect_intents("आलू का stock कितना बचा है?"))
    assert inv_tasks[0]["intent"] in ("inventory_report", "inventory_lookup")
    with SessionLocal() as db:
        inv_res = execute_business_tools_plan(inv_tasks, "आलू का stock कितना बचा है?", db, bid)
    assert inv_res["status"] == "ok"
    assert inv_res["table"]["rows"][0][0] == "Potato"
    assert "48" in inv_res["table"]["rows"][0][1]

    # 9. Sales analytics read-only: "आज की कुल बिक्री कितनी है?"
    sal_tasks = asyncio.run(detect_intents("आज की कुल बिक्री कितनी है?"))
    assert sal_tasks[0]["intent"] == "sales_analytics"

    # 10. Ambiguous direction: "रमेश को 500 रुपये दिए।"
    amb_tasks = asyncio.run(detect_intents("रमेश को 500 रुपये दिए।"))
    assert amb_tasks[0]["intent"] == "clarify_direction"
    with SessionLocal() as db:
        amb_res = execute_business_tools_plan(amb_tasks, "रमेश को 500 रुपये दिए।", db, bid)
    assert amb_res["status"] == "needs_clarification"

    # 11. Multi-turn missing unit_price clarification: Onion has price=0
    onion_tasks = asyncio.run(detect_intents("Ramesh ko 2 kg pyaz udhaar diye."))
    with SessionLocal() as db:
        onion_res = execute_business_tools_plan(onion_tasks, "Ramesh ko 2 kg pyaz udhaar diye.", db, bid)
    assert onion_res["status"] == "needs_clarification"
    pending_id = onion_res["draft"]["draft_id"]
    assert "unit_price" in onion_res["draft"]["missing_fields"]

    # Turn 2: User replies "40 रुपये"
    price_tasks = asyncio.run(detect_intents("40 रुपये", has_pending_draft=True))
    assert price_tasks[0]["intent"] == "draft_correction"
    with SessionLocal() as db:
        fixed_res = execute_business_tools_plan(price_tasks, "40 रुपये", db, bid, pending_draft_id=pending_id)
    assert fixed_res["status"] == "pending_confirmation"
    assert float(fixed_res["draft"]["amount"]) == 80.0  # 2 * 40!
