import uuid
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
    """Idempotently add new columns/indexes/tables and backfill permanent IDs without dropping data."""
    inspector = inspect(engine)
    table_names = set(inspector.get_table_names())
    if "users" not in table_names:
        return

    existing_cols = {col["name"] for col in inspector.get_columns("users")}
    user_statements = []
    if "user_id" not in existing_cols:
        user_statements.append("ALTER TABLE users ADD COLUMN user_id VARCHAR(36)")
    if "mobile_number" not in existing_cols:
        user_statements.append("ALTER TABLE users ADD COLUMN mobile_number VARCHAR(20)")
    if "mobile_verified" not in existing_cols:
        user_statements.append("ALTER TABLE users ADD COLUMN mobile_verified BOOLEAN DEFAULT 0")
    if "created_at" not in existing_cols:
        user_statements.append("ALTER TABLE users ADD COLUMN created_at DATETIME")
    if "updated_at" not in existing_cols:
        user_statements.append("ALTER TABLE users ADD COLUMN updated_at DATETIME")

    with engine.begin() as conn:
        for stmt in user_statements:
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

        # Backfill permanent user_id UUIDs without regenerating existing ones
        missing_uid_rows = conn.execute(
            text("SELECT id FROM users WHERE user_id IS NULL OR user_id = ''")
        ).fetchall()
        for (uid,) in missing_uid_rows:
            conn.execute(
                text("UPDATE users SET user_id = :uuid_val WHERE id = :uid"),
                {"uuid_val": str(uuid.uuid4()), "uid": uid},
            )
        conn.execute(
            text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_user_id ON users (user_id)")
        )

    # Migrate businesses table (add permanent business_id + profile fields + allow multiple businesses per owner)
    inspector = inspect(engine)
    table_names = set(inspector.get_table_names())
    if "businesses" in table_names:
        biz_cols = {col["name"] for col in inspector.get_columns("businesses")}
        biz_alter = [
            ("business_id", "ALTER TABLE businesses ADD COLUMN business_id VARCHAR(36)"),
            ("business_type", "ALTER TABLE businesses ADD COLUMN business_type VARCHAR(80)"),
            ("category", "ALTER TABLE businesses ADD COLUMN category VARCHAR(120)"),
            ("business_size", "ALTER TABLE businesses ADD COLUMN business_size VARCHAR(60)"),
            ("address", "ALTER TABLE businesses ADD COLUMN address VARCHAR(300)"),
            ("city", "ALTER TABLE businesses ADD COLUMN city VARCHAR(100)"),
            ("pin_code", "ALTER TABLE businesses ADD COLUMN pin_code VARCHAR(20)"),
            ("gstin", "ALTER TABLE businesses ADD COLUMN gstin VARCHAR(30)"),
            ("business_contact", "ALTER TABLE businesses ADD COLUMN business_contact VARCHAR(30)"),
            ("same_as_registered_mobile", "ALTER TABLE businesses ADD COLUMN same_as_registered_mobile BOOLEAN DEFAULT 0"),
            ("preferred_language", "ALTER TABLE businesses ADD COLUMN preferred_language VARCHAR(10)"),
            ("years_in_business", "ALTER TABLE businesses ADD COLUMN years_in_business VARCHAR(20)"),
            ("description", "ALTER TABLE businesses ADD COLUMN description TEXT"),
            ("created_at", "ALTER TABLE businesses ADD COLUMN created_at DATETIME"),
            ("updated_at", "ALTER TABLE businesses ADD COLUMN updated_at DATETIME"),
        ]
        with engine.begin() as conn:
            for col_name, stmt in biz_alter:
                if col_name not in biz_cols:
                    conn.execute(text(stmt))

            # Backfill permanent business_id UUIDs and timestamps
            missing_bid_rows = conn.execute(
                text("SELECT id FROM businesses WHERE business_id IS NULL OR business_id = ''")
            ).fetchall()
            for (bid,) in missing_bid_rows:
                conn.execute(
                    text("UPDATE businesses SET business_id = :uuid_val WHERE id = :bid"),
                    {"uuid_val": str(uuid.uuid4()), "bid": bid},
                )

            conn.execute(
                text("UPDATE businesses SET created_at = COALESCE(created_at, CURRENT_TIMESTAMP), updated_at = COALESCE(updated_at, CURRENT_TIMESTAMP)")
            )

            # On SQLite, remove legacy UNIQUE constraint on businesses.owner_id if present
            if engine.dialect.name == "sqlite":
                idx_list = conn.execute(text("PRAGMA index_list('businesses')")).fetchall()
                has_unique_owner = False
                for idx in idx_list:
                    idx_name = idx[1]
                    is_unique = idx[2]
                    if is_unique:
                        idx_cols = [c[2] for c in conn.execute(text(f"PRAGMA index_info('{idx_name}')")).fetchall()]
                        if idx_cols == ["owner_id"]:
                            has_unique_owner = True
                            break
                if has_unique_owner:
                    conn.execute(text("PRAGMA foreign_keys=OFF"))
                    conn.execute(text("""
                        CREATE TABLE businesses_new (
                            id INTEGER NOT NULL PRIMARY KEY,
                            business_id VARCHAR(36),
                            owner_id INTEGER NOT NULL REFERENCES users(id),
                            name VARCHAR(180) NOT NULL,
                            business_type VARCHAR(80),
                            category VARCHAR(120),
                            business_size VARCHAR(60),
                            address VARCHAR(300),
                            city VARCHAR(100),
                            state VARCHAR(80) NOT NULL DEFAULT 'Gujarat',
                            pin_code VARCHAR(20),
                            gstin VARCHAR(30),
                            business_contact VARCHAR(30),
                            same_as_registered_mobile BOOLEAN DEFAULT 0,
                            preferred_language VARCHAR(10),
                            language VARCHAR(8) NOT NULL DEFAULT 'hi',
                            years_in_business VARCHAR(20),
                            description TEXT,
                            created_at DATETIME,
                            updated_at DATETIME
                        )
                    """))
                    conn.execute(text("""
                        INSERT INTO businesses_new (
                            id, business_id, owner_id, name, business_type, category, business_size,
                            address, city, state, pin_code, gstin, business_contact,
                            same_as_registered_mobile, preferred_language, language,
                            years_in_business, description, created_at, updated_at
                        )
                        SELECT
                            id, business_id, owner_id, name, business_type, category, business_size,
                            address, city, state, pin_code, gstin, business_contact,
                            same_as_registered_mobile, preferred_language, language,
                            years_in_business, description, created_at, updated_at
                        FROM businesses
                    """))
                    conn.execute(text("DROP TABLE businesses"))
                    conn.execute(text("ALTER TABLE businesses_new RENAME TO businesses"))
                    conn.execute(text("PRAGMA foreign_keys=ON"))

            conn.execute(
                text("CREATE UNIQUE INDEX IF NOT EXISTS ix_businesses_business_id ON businesses (business_id)")
            )
            conn.execute(
                text("CREATE INDEX IF NOT EXISTS ix_businesses_owner_id ON businesses (owner_id)")
            )

    # Backfill business_members for all existing businesses
    inspector = inspect(engine)
    if "business_members" in set(inspector.get_table_names()) and "businesses" in set(inspector.get_table_names()):
        with engine.begin() as conn:
            conn.execute(text("""
                INSERT INTO business_members (user_id, business_id, role, created_at)
                SELECT b.owner_id, b.id, 'owner', CURRENT_TIMESTAMP
                FROM businesses b
                WHERE NOT EXISTS (
                    SELECT 1 FROM business_members bm
                    WHERE bm.user_id = b.owner_id AND bm.business_id = b.id
                )
            """))
