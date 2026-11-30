"""
Persistent user-scoped Chat & Conversation History router for BharatBiz AI.

All endpoints require an authenticated user and strictly enforce
conversation ownership (conversation.user_id == current_user.id).
"""
from __future__ import annotations

from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import ChatMessage, Conversation, User
from app.routers.advisor import generate_advisor_reply
from app.security import current_user, optional_business_id

router = APIRouter(prefix="/chat", tags=["Persistent Chat History"])


class ConversationCreateIn(BaseModel):
    title: Optional[str] = ""
    language: Optional[str] = "en"


class ConversationUpdateIn(BaseModel):
    title: Optional[str] = None
    language: Optional[str] = None
    archived: Optional[bool] = None


class ChatMessageCreateIn(BaseModel):
    content: Optional[str] = None
    message: Optional[str] = None
    query: Optional[str] = None
    language: Optional[str] = None
    message_type: Optional[str] = "text"
    pending_draft_id: Optional[int] = None
    module_context: Optional[str] = None


def _serialize_conversation(conv: Conversation) -> dict:
    return {
        "id": conv.id,
        "conversation_id": conv.id,
        "user_id": conv.user_id,
        "business_id": conv.business_id,
        "title": conv.title or "",
        "language": conv.language or "en",
        "created_at": conv.created_at.isoformat() if conv.created_at else None,
        "updated_at": conv.updated_at.isoformat() if conv.updated_at else None,
        "last_message_at": conv.last_message_at.isoformat() if conv.last_message_at else None,
        "archived_at": conv.archived_at.isoformat() if conv.archived_at else None,
    }


def _serialize_message(msg: ChatMessage) -> dict:
    meta = msg.metadata_json if isinstance(msg.metadata_json, dict) else {}
    follow_ups = msg.follow_up_questions if isinstance(msg.follow_up_questions, list) else []
    return {
        "id": msg.id,
        "message_id": msg.id,
        "conversation_id": msg.conversation_id,
        "user_id": msg.user_id,
        "role": msg.role,
        "sender": msg.role,
        "message_content": msg.message_content,
        "text": msg.message_content,
        "message_type": msg.message_type,
        "follow_up_questions": follow_ups,
        "follow_ups": follow_ups,
        "metadata": meta,
        "created_at": msg.created_at.isoformat() if msg.created_at else None,
    }


def _get_owned_conversation(
    db: Session,
    conversation_id: str,
    user_id: int,
) -> Conversation:
    conv = (
        db.query(Conversation)
        .filter(Conversation.id == conversation_id, Conversation.user_id == user_id)
        .first()
    )
    if not conv:
        raise HTTPException(404, "Conversation not found.")
    return conv


@router.post("/conversations")
def create_conversation(
    data: ConversationCreateIn,
    db: Session = Depends(get_db),
    u: User = Depends(current_user),
):
    bid = optional_business_id(u, db)
    now = datetime.utcnow()
    conv = Conversation(
        user_id=u.id,
        business_id=bid if bid > 0 else None,
        title=(data.title or "").strip()[:200],
        language=(data.language or "en").lower().split("-")[0],
        created_at=now,
        updated_at=now,
        last_message_at=now,
    )
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return _serialize_conversation(conv)


@router.get("/conversations")
def list_conversations(
    limit: int = Query(30, ge=1, le=100),
    offset: int = Query(0, ge=0),
    include_archived: bool = Query(False),
    db: Session = Depends(get_db),
    u: User = Depends(current_user),
):
    bid = optional_business_id(u, db)
    q = db.query(Conversation).filter(Conversation.user_id == u.id)
    if bid > 0:
        q = q.filter(
            (Conversation.business_id == bid) | (Conversation.business_id.is_(None))
        )
    if not include_archived:
        q = q.filter(Conversation.archived_at.is_(None))
    total = q.count()
    items = (
        q.order_by(Conversation.last_message_at.desc(), Conversation.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return {
        "conversations": [_serialize_conversation(c) for c in items],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/conversations/{conversation_id}")
def get_conversation(
    conversation_id: str,
    db: Session = Depends(get_db),
    u: User = Depends(current_user),
):
    conv = _get_owned_conversation(db, conversation_id, u.id)
    return _serialize_conversation(conv)


@router.get("/conversations/{conversation_id}/messages")
def list_messages(
    conversation_id: str,
    limit: int = Query(100, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    u: User = Depends(current_user),
):
    _get_owned_conversation(db, conversation_id, u.id)
    q = db.query(ChatMessage).filter(
        ChatMessage.conversation_id == conversation_id,
        ChatMessage.user_id == u.id,
    )
    total = q.count()
    items = (
        q.order_by(ChatMessage.created_at.asc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return {
        "conversation_id": conversation_id,
        "messages": [_serialize_message(m) for m in items],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.post("/conversations/{conversation_id}/messages")
async def send_message(
    conversation_id: str,
    data: ChatMessageCreateIn,
    db: Session = Depends(get_db),
    u: User = Depends(current_user),
):
    conv = _get_owned_conversation(db, conversation_id, u.id)
    text = (data.content or data.message or data.query or "").strip()
    if not text:
        raise HTTPException(422, "Message content cannot be empty.")

    lang = (data.language or conv.language or "en").lower().split("-")[0]

    # Fetch recent conversation history (last 8 messages) for Ollama context
    recent_rows = (
        db.query(ChatMessage)
        .filter(
            ChatMessage.conversation_id == conversation_id,
            ChatMessage.user_id == u.id,
        )
        .order_by(ChatMessage.created_at.desc())
        .limit(8)
        .all()
    )
    recent_rows.reverse()

    # Prevent accidental rapid duplicate user submission if no assistant reply yet
    if recent_rows:
        last_row = recent_rows[-1]
        if (
            last_row.role == "user"
            and last_row.message_content.strip() == text
            and last_row.created_at
            and (datetime.utcnow() - last_row.created_at).total_seconds() < 3.0
        ):
            raise HTTPException(409, "Duplicate message submission detected.")

    history = [
        {"role": m.role, "content": m.message_content}
        for m in recent_rows
    ]
    previous_suggestions: list[str] = []
    for m in recent_rows:
        if m.role == "assistant" and isinstance(m.follow_up_questions, list):
            previous_suggestions.extend(str(q) for q in m.follow_up_questions if q)

    now = datetime.utcnow()
    user_msg = ChatMessage(
        conversation_id=conv.id,
        user_id=u.id,
        role="user",
        message_content=text,
        message_type=data.message_type or "text",
        created_at=now,
    )
    db.add(user_msg)
    if not conv.title:
        conv.title = text[:48]
    conv.language = lang
    conv.last_message_at = now
    conv.updated_at = now
    db.commit()
    db.refresh(user_msg)

    bid = optional_business_id(u, db)
    ai_result = await generate_advisor_reply(
        question=text,
        lang=lang,
        db=db,
        bid=bid,
        history=history,
        previous_suggestions=previous_suggestions,
        pending_draft_id=data.pending_draft_id,
        module_context=data.module_context,
    )

    reply_now = datetime.utcnow()
    assistant_msg = ChatMessage(
        conversation_id=conv.id,
        user_id=u.id,
        role="assistant",
        message_content=ai_result["answer"],
        message_type="advisor",
        follow_up_questions=ai_result["follow_up_questions"],
        metadata_json={
            "status": ai_result["status"],
            "intent": ai_result.get("intent"),
            "evidence": ai_result.get("evidence"),
            "kpis": ai_result.get("kpis"),
            "table": ai_result.get("table"),
            "action_route": ai_result.get("action_route"),
            "action_label": ai_result.get("action_label"),
            "sources": ai_result.get("sources"),
            "invoice_preview": ai_result.get("invoice_preview"),
            "draft": ai_result.get("draft"),
            "navigation_action": ai_result.get("navigation_action"),
            "report_download_url": ai_result.get("report_download_url"),
            "pdf_download_url": ai_result.get("pdf_download_url"),
            "sections": ai_result.get("sections"),
            "language": ai_result["language"],
        },
        created_at=reply_now,
    )
    db.add(assistant_msg)
    conv.last_message_at = reply_now
    conv.updated_at = reply_now
    db.commit()
    db.refresh(assistant_msg)
    db.refresh(conv)

    return {
        "success": True,
        "conversation": _serialize_conversation(conv),
        "user_message": _serialize_message(user_msg),
        "assistant_message": _serialize_message(assistant_msg),
        "status": ai_result["status"],
        "intent": ai_result.get("intent"),
        "action_type": ai_result.get("action_type"),
        "module": ai_result.get("module"),
        "draft_id": ai_result.get("draft_id"),
        "missing_fields": ai_result.get("missing_fields"),
        "requires_confirmation": ai_result.get("requires_confirmation", False),
        "answer": ai_result["answer"],
        "reply": ai_result["answer"],
        "language": ai_result["language"],
        "kpis": ai_result.get("kpis"),
        "table": ai_result.get("table"),
        "evidence": ai_result.get("evidence"),
        "action_route": ai_result.get("action_route"),
        "action_label": ai_result.get("action_label"),
        "sources": ai_result.get("sources"),
        "invoice_preview": ai_result.get("invoice_preview"),
        "draft": ai_result.get("draft"),
        "navigation_action": ai_result.get("navigation_action"),
        "report_download_url": ai_result.get("report_download_url"),
        "pdf_download_url": ai_result.get("pdf_download_url"),
        "sections": ai_result.get("sections"),
        "follow_up_questions": ai_result["follow_up_questions"],
        "follow_ups": ai_result["follow_up_questions"],
    }


@router.patch("/conversations/{conversation_id}")
def update_conversation(
    conversation_id: str,
    data: ConversationUpdateIn,
    db: Session = Depends(get_db),
    u: User = Depends(current_user),
):
    conv = _get_owned_conversation(db, conversation_id, u.id)
    if data.title is not None:
        conv.title = data.title.strip()[:200]
    if data.language is not None:
        conv.language = data.language.lower().split("-")[0]
    if data.archived is not None:
        conv.archived_at = datetime.utcnow() if data.archived else None
    conv.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(conv)
    return _serialize_conversation(conv)


@router.delete("/conversations/{conversation_id}")
def delete_conversation(
    conversation_id: str,
    db: Session = Depends(get_db),
    u: User = Depends(current_user),
):
    conv = _get_owned_conversation(db, conversation_id, u.id)
    db.query(ChatMessage).filter(
        ChatMessage.conversation_id == conv.id,
        ChatMessage.user_id == u.id,
    ).delete(synchronize_session=False)
    db.delete(conv)
    db.commit()
    return {"status": "deleted", "conversation_id": conversation_id}
