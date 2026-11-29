"""
End-to-end verification tests for:
- Dynamic context-aware follow-up questions (Part A)
- Mobile OTP auth, persistent chat history, logout retention, and user isolation (Part B)
"""
from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402


def _otp_login(client: TestClient, phone: str, full_name: str) -> dict:
    r1 = client.post("/api/auth/request-otp", json={"phone": phone, "full_name": full_name})
    assert r1.status_code == 200, r1.text
    otp = r1.json()["demo_otp"]
    r2 = client.post("/api/auth/verify-otp", json={"phone": phone, "otp": otp})
    assert r2.status_code == 200, r2.text
    return r2.json()


def test_dynamic_followups_multilingual():
    client = TestClient(app)

    scenarios = [
        ("hi", "1000 रुपये पर GST कितना देना होगा?"),
        ("hi", "आज मेरी कितनी बिक्री हुई?"),
        ("en", "What were my expenses this month?"),
        ("gu", "GST invoice કેવી રીતે બનાવવું?"),
    ]

    for lang, question in scenarios:
        res = client.post(
            "/api/ai/query",
            json={"question": question, "language": lang, "is_guest": True},
        )
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["success"] is True
        assert data["answer"], f"Empty answer for {question}"
        fups = data.get("follow_up_questions") or []
        print(f"[{lang}] Q: {question}")
        print(f"    Answer: {data['answer'][:100]}...")
        print(f"    Follow-ups ({len(fups)}): {fups}")
        if data["status"] == "ok":
            assert len(fups) == 3, f"Expected 3 follow-ups, got {fups}"


def test_persistent_chat_and_user_isolation():
    client = TestClient(app)

    # 1. User A logs in with mobile number 9876543210
    auth_a1 = _otp_login(client, "+919876543210", "Ramesh Trader")
    token_a1 = auth_a1["access_token"]
    user_a_id = auth_a1["user"]["id"]
    headers_a1 = {"Authorization": f"Bearer {token_a1}"}

    # 2. Create conversation
    conv_res = client.post(
        "/api/chat/conversations",
        json={"title": "", "language": "hi"},
        headers=headers_a1,
    )
    assert conv_res.status_code == 200, conv_res.text
    conv_id = conv_res.json()["id"]

    # 3. Send 5 messages in this conversation
    prompts = [
        "1000 रुपये पर GST कितना देना होगा?",
        "अगर GST 18% हो तो कुल कीमत कितनी होगी?",
        "रमेश से 2000 रुपये मिले।",
        "इस महीने मेरे खर्च कितने हुए?",
        "GST invoice कैसे बनाऊं?",
    ]
    for p in prompts:
        msg_res = client.post(
            f"/api/chat/conversations/{conv_id}/messages",
            json={"content": p, "language": "hi"},
            headers=headers_a1,
        )
        assert msg_res.status_code == 200, msg_res.text
        body = msg_res.json()
        assert body["user_message"]["message_content"] == p
        assert body["assistant_message"]["message_content"]
        assert isinstance(body["follow_up_questions"], list)

    # 4. Logout
    out_res = client.post("/api/auth/logout", headers=headers_a1)
    assert out_res.status_code == 200

    # 5. Re-login with same mobile number (different formatting) -> same user_id, no duplicate
    auth_a2 = _otp_login(client, "9876543210", "Ramesh Trader")
    assert auth_a2["user"]["id"] == user_a_id
    headers_a2 = {"Authorization": f"Bearer {auth_a2['access_token']}"}

    # 6. Verify conversation & all 10 messages (5 user + 5 assistant) persisted
    list_res = client.get("/api/chat/conversations", headers=headers_a2)
    assert list_res.status_code == 200
    conv_ids = [c["id"] for c in list_res.json()["conversations"]]
    assert conv_id in conv_ids

    hist_res = client.get(f"/api/chat/conversations/{conv_id}/messages", headers=headers_a2)
    assert hist_res.status_code == 200
    msgs = hist_res.json()["messages"]
    assert len(msgs) == 10, f"Expected 10 messages, got {len(msgs)}"
    assert msgs[0]["role"] == "user"
    assert msgs[1]["role"] == "assistant"
    assert isinstance(msgs[1]["follow_up_questions"], list)

    # 7. Continue conversation with a 6th message
    cont_res = client.post(
        f"/api/chat/conversations/{conv_id}/messages",
        json={"content": "बिल में GST अलग से कैसे दिखाएं?", "language": "hi"},
        headers=headers_a2,
    )
    assert cont_res.status_code == 200

    # 8. User B logs in and tries to access User A's conversation -> must be 404
    auth_b = _otp_login(client, "9123456789", "Suresh Store")
    assert auth_b["user"]["id"] != user_a_id
    headers_b = {"Authorization": f"Bearer {auth_b['access_token']}"}

    assert client.get(f"/api/chat/conversations/{conv_id}", headers=headers_b).status_code == 404
    assert client.get(f"/api/chat/conversations/{conv_id}/messages", headers=headers_b).status_code == 404
    assert client.post(
        f"/api/chat/conversations/{conv_id}/messages",
        json={"content": "hack"},
        headers=headers_b,
    ).status_code == 404
    assert client.delete(f"/api/chat/conversations/{conv_id}", headers=headers_b).status_code == 404

    # 9. Clean up test conversation as User A
    del_res = client.delete(f"/api/chat/conversations/{conv_id}", headers=headers_a2)
    assert del_res.status_code == 200
    print("ALL PERSISTENCE & ISOLATION TESTS PASSED!")


if __name__ == "__main__":
    test_dynamic_followups_multilingual()
    test_persistent_chat_and_user_isolation()
