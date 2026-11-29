import uuid
from datetime import datetime, date
from typing import Optional
from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Index, JSON, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from app.db import Base


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    mobile_number: Mapped[Optional[str]] = mapped_column(String(20), unique=True, index=True, nullable=True)
    mobile_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
class Business(Base):
 __tablename__="businesses"
 id:Mapped[int]=mapped_column(primary_key=True)
 owner_id:Mapped[int]=mapped_column(ForeignKey("users.id"),unique=True)
 name:Mapped[str]=mapped_column(String(180))
 state:Mapped[str]=mapped_column(String(80),default="Gujarat")
 language:Mapped[str]=mapped_column(String(8),default="hi")
class Party(Base):
 __tablename__="parties"
 id:Mapped[int]=mapped_column(primary_key=True)
 business_id:Mapped[int]=mapped_column(ForeignKey("businesses.id"),index=True)
 name:Mapped[str]=mapped_column(String(160))
 phone:Mapped[str|None]=mapped_column(String(30),nullable=True)
 party_type:Mapped[str]=mapped_column(String(20),default="customer")
 notes:Mapped[str|None]=mapped_column(Text,nullable=True)
class Transaction(Base):
 __tablename__="transactions"
 id:Mapped[int]=mapped_column(primary_key=True)
 business_id:Mapped[int]=mapped_column(ForeignKey("businesses.id"),index=True)
 party_id:Mapped[int|None]=mapped_column(ForeignKey("parties.id"),nullable=True)
 transaction_type:Mapped[str]=mapped_column(String(30))
 amount:Mapped[float]=mapped_column(Numeric(14,2))
 description:Mapped[str]=mapped_column(String(500),default="")
 transaction_date:Mapped[date]=mapped_column(Date,default=date.today)
 source:Mapped[str]=mapped_column(String(20),default="manual")
class Payment(Base):
 __tablename__="payments"
 id:Mapped[int]=mapped_column(primary_key=True)
 business_id:Mapped[int]=mapped_column(ForeignKey("businesses.id"),index=True)
 transaction_id:Mapped[int]=mapped_column(ForeignKey("transactions.id"))
 amount:Mapped[float]=mapped_column(Numeric(14,2))
 payment_date:Mapped[date]=mapped_column(Date,default=date.today)
 mode:Mapped[str]=mapped_column(String(20),default="cash")
class VoiceDraft(Base):
 __tablename__="voice_drafts"
 id:Mapped[int]=mapped_column(primary_key=True)
 business_id:Mapped[int]=mapped_column(ForeignKey("businesses.id"),index=True)
 transcript:Mapped[str]=mapped_column(Text)
 payload:Mapped[str]=mapped_column(Text)
 status:Mapped[str]=mapped_column(String(20),default="pending")
class ImportBatch(Base):
 __tablename__="import_batches"
 id:Mapped[int]=mapped_column(primary_key=True)
 business_id:Mapped[int]=mapped_column(ForeignKey("businesses.id"),index=True)
 filename:Mapped[str]=mapped_column(String(255))
 preview:Mapped[str]=mapped_column(Text)
 status:Mapped[str]=mapped_column(String(20),default="preview")


class Conversation(Base):
    __tablename__ = "conversations"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    business_id: Mapped[Optional[int]] = mapped_column(ForeignKey("businesses.id", ondelete="SET NULL"), index=True, nullable=True)
    title: Mapped[str] = mapped_column(String(200), default="")
    language: Mapped[str] = mapped_column(String(10), default="en")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    last_message_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)
    archived_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)

    __table_args__ = (
        Index("ix_conversations_user_last_msg", "user_id", "last_message_at"),
    )


class ChatMessage(Base):
    __tablename__ = "chat_messages"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    conversation_id: Mapped[str] = mapped_column(ForeignKey("conversations.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(20))
    message_content: Mapped[str] = mapped_column(Text)
    message_type: Mapped[str] = mapped_column(String(30), default="text")
    follow_up_questions: Mapped[Optional[list]] = mapped_column(JSON, nullable=True)
    metadata_json: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)

    __table_args__ = (
        Index("ix_chat_messages_conv_created", "conversation_id", "created_at"),
    )
