import os
import sys
import tempfile
import uuid
from pathlib import Path

# Configure isolated temporary database before importing app modules
_tmp_dir = tempfile.TemporaryDirectory()
_tmp_db_path = Path(_tmp_dir.name) / "test_identity.db"
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp_db_path.as_posix()}"

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402
from app.db import SessionLocal  # noqa: E402
from app.models import Business, BusinessMember, User  # noqa: E402

client = TestClient(app)


def _otp_login(phone: str, full_name: str = ""):
    req = client.post("/api/auth/request-otp", json={"phone": phone, "full_name": full_name})
    assert req.status_code == 200, req.text
    req_data = req.json()
    otp = req_data["demo_otp"]
    ver = client.post("/api/auth/verify-otp", json={"phone": phone, "otp": otp})
    assert ver.status_code == 200, ver.text
    return req_data, ver.json()


def test_identity_and_multi_business_persistence():
    # --- Test A: First-time registration ---
    req1, auth1 = _otp_login("9811122233", "Kiran Shah")
    assert req1["is_existing_user"] is False
    assert auth1["is_new_user"] is True
    token1 = auth1["access_token"]
    user_id_1 = auth1["user"]["user_id"]
    assert uuid.UUID(user_id_1)
    assert auth1["user"]["fullName"] == "Kiran Shah"

    headers1 = {"Authorization": f"Bearer {token1}"}
    prof1 = client.get("/api/business-profile", headers=headers1)
    assert prof1.status_code == 200
    biz1_data = prof1.json()
    biz_id_1 = biz1_data["business_id"]
    assert uuid.UUID(biz_id_1)
    assert biz1_data["owner_user_id"] == user_id_1

    # Update business profile and verify business_id never changes
    upd = client.put(
        "/api/business-profile",
        headers=headers1,
        json={
            "businessName": "Kiran Provision Store",
            "businessType": "retail",
            "city": "Vadodara",
            "state": "Gujarat",
            "gstin": "24AABCK1234F1Z5",
        },
    )
    assert upd.status_code == 200
    assert upd.json()["business_id"] == biz_id_1
    assert upd.json()["businessName"] == "Kiran Provision Store"

    # --- Test B: Existing account login (no name re-entry required) ---
    logout_res = client.post("/api/auth/logout", headers=headers1)
    assert logout_res.status_code == 200

    req2, auth2 = _otp_login("+91 98111 22233", "")
    assert req2["is_existing_user"] is True
    assert auth2["is_new_user"] is False
    assert auth2["user"]["user_id"] == user_id_1
    assert auth2["user"]["fullName"] == "Kiran Shah"

    headers2 = {"Authorization": f"Bearer {auth2['access_token']}"}
    prof2 = client.get("/api/business-profile", headers=headers2)
    assert prof2.status_code == 200
    assert prof2.json()["business_id"] == biz_id_1
    assert prof2.json()["businessName"] == "Kiran Provision Store"
    assert prof2.json()["city"] == "Vadodara"

    # Verify no duplicate user or business created
    with SessionLocal() as db:
        assert db.query(User).filter(User.mobile_number == "+919811122233").count() == 1
        u = db.query(User).filter(User.mobile_number == "+919811122233").first()
        assert db.query(Business).filter(Business.owner_id == u.id).count() == 1
        assert db.query(BusinessMember).filter(BusinessMember.user_id == u.id).count() == 1

    # --- Test C: Business data persistence ---
    cust = client.post(
        "/api/parties",
        headers=headers2,
        json={"name": "Meera Patel", "phone": "9822001122", "party_type": "customer"},
    )
    assert cust.status_code == 200, cust.text
    cust_id = cust.json()["id"]

    supp = client.post(
        "/api/parties",
        headers=headers2,
        json={"name": "Gujarat Wholesale", "phone": "9822009988", "party_type": "supplier"},
    )
    assert supp.status_code == 200, supp.text

    prod = client.post(
        "/api/products",
        headers=headers2,
        json={"name": "Toor Dal 1kg", "selling_price": 150, "stock_qty": 20},
    )
    assert prod.status_code == 200, prod.text

    tx = client.post(
        "/api/transactions",
        headers=headers2,
        json={
            "party_id": cust_id,
            "transaction_type": "credit_sale",
            "amount": 500,
            "description": "Grocery udhar",
        },
    )
    assert tx.status_code == 200, tx.text
    tx_id = tx.json()["id"]

    pay = client.post(
        f"/api/transactions/{tx_id}/payments",
        headers=headers2,
        json={"amount": 200, "payment_mode": "upi"},
    )
    assert pay.status_code == 200, pay.text

    inv = client.post(
        "/api/invoices",
        headers=headers2,
        json={
            "party_id": cust_id,
            "customer_name": "Meera Patel",
            "items": [{"name": "Toor Dal 1kg", "quantity": 2, "unit_price": 150, "tax_rate": 5}],
        },
    )
    assert inv.status_code == 200, inv.text

    # Re-login and verify all records persist
    _, auth3 = _otp_login("9811122233", "")
    headers3 = {"Authorization": f"Bearer {auth3['access_token']}"}
    assert len(client.get("/api/parties", headers=headers3).json()) == 2
    assert len(client.get("/api/products", headers=headers3).json()) == 1
    assert len(client.get("/api/transactions", headers=headers3).json()) == 1
    assert len(client.get("/api/invoices", headers=headers3).json()) == 1

    # --- Test D: Chat persistence ---
    conv = client.post(
        "/api/chat/conversations",
        headers=headers3,
        json={"title": "Daily Sales Check", "language": "en"},
    )
    assert conv.status_code == 200, conv.text
    conv_id = conv.json()["id"]

    msg_res = client.post(
        f"/api/chat/conversations/{conv_id}/messages",
        headers=headers3,
        json={"message": "What is my total sales today?", "language": "en"},
    )
    assert msg_res.status_code == 200, msg_res.text

    _, auth4 = _otp_login("9811122233", "")
    headers4 = {"Authorization": f"Bearer {auth4['access_token']}"}
    convs = client.get("/api/chat/conversations", headers=headers4).json()["conversations"]
    assert any(c["id"] == conv_id for c in convs)
    msgs = client.get(f"/api/chat/conversations/{conv_id}/messages", headers=headers4).json()["messages"]
    assert len(msgs) >= 2

    # --- Test E: Multiple businesses per user ---
    biz2 = client.post(
        "/api/businesses",
        headers=headers4,
        json={"businessName": "Kiran Electronics", "businessType": "retail", "city": "Surat", "state": "Gujarat"},
    )
    assert biz2.status_code == 200, biz2.text
    biz_id_2 = biz2.json()["business_id"]
    assert biz_id_2 != biz_id_1

    biz_list = client.get("/api/businesses", headers=headers4).json()["businesses"]
    assert len(biz_list) == 2

    # Scope requests to second business via X-Business-Id
    headers_biz2 = {**headers4, "X-Business-Id": biz_id_2}
    assert len(client.get("/api/parties", headers=headers_biz2).json()) == 0
    assert len(client.get("/api/products", headers=headers_biz2).json()) == 0
    assert len(client.get("/api/transactions", headers=headers_biz2).json()) == 0
    assert len(client.get("/api/invoices", headers=headers_biz2).json()) == 0

    # Switch back to first business — records are intact
    headers_biz1 = {**headers4, "X-Business-Id": biz_id_1}
    assert len(client.get("/api/parties", headers=headers_biz1).json()) == 2
    assert len(client.get("/api/transactions", headers=headers_biz1).json()) == 1

    # --- Test F: User isolation ---
    _, other_auth = _otp_login("9899988877", "Other Owner")
    other_headers = {"Authorization": f"Bearer {other_auth['access_token']}"}
    assert other_auth["user"]["user_id"] != user_id_1

    # Attempt to access User 1's business_id must be rejected with 403
    unauth_headers = {**other_headers, "X-Business-Id": biz_id_1}
    r1 = client.get("/api/parties", headers=unauth_headers)
    assert r1.status_code == 403
    r2 = client.get("/api/business-profile", headers=unauth_headers)
    assert r2.status_code == 403
    r3 = client.get("/api/transactions", headers=unauth_headers)
    assert r3.status_code == 403
    r4 = client.get(f"/api/chat/conversations/{conv_id}/messages", headers=other_headers)
    assert r4.status_code == 404
