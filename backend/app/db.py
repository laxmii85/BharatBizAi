from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from app.core import settings

engine = create_engine(
    settings.DATABASE_URL,
    connect_args={"check_same_thread": False} if settings.DATABASE_URL.startswith("sqlite") else {},
    pool_pre_ping=True,
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def run_safe_migrations():
    """Idempotently add new columns/indexes to existing tables without dropping data."""
    inspector = inspect(engine)
    if "users" not in inspector.get_table_names():
        return

    existing_cols = {col["name"] for col in inspector.get_columns("users")}
    statements = []
    if "mobile_number" not in existing_cols:
        statements.append("ALTER TABLE users ADD COLUMN mobile_number VARCHAR(20)")
    if "mobile_verified" not in existing_cols:
        statements.append("ALTER TABLE users ADD COLUMN mobile_verified BOOLEAN DEFAULT 0")
    if "created_at" not in existing_cols:
        statements.append("ALTER TABLE users ADD COLUMN created_at DATETIME")
    if "updated_at" not in existing_cols:
        statements.append("ALTER TABLE users ADD COLUMN updated_at DATETIME")

    if statements:
        with engine.begin() as conn:
            for stmt in statements:
                conn.execute(text(stmt))
            conn.execute(
                text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_mobile_number ON users (mobile_number)")
            )
            # Backfill mobile_number for existing phone-based accounts
            rows = conn.execute(
                text("SELECT id, email FROM users WHERE mobile_number IS NULL AND email LIKE '%@phone.bharatbiz.local'")
            ).fetchall()
            for uid, email in rows:
                digits = email.split("@", 1)[0]
                if len(digits) >= 10:
                    normalized = f"+91{digits[-10:]}"
                    conn.execute(
                        text("UPDATE users SET mobile_number = :mob, mobile_verified = 1 WHERE id = :uid"),
                        {"mob": normalized, "uid": uid},
                    )
