"""Invalidate sessions across workers on logout, disablement or password change."""
from alembic import op
import sqlalchemy as sa

revision = "20261230_session_lifecycle"
down_revision = "20261224_food_context"


def upgrade():
    op.add_column("users", sa.Column("session_version", sa.Integer(), nullable=False, server_default="0"))
    op.create_table("revoked_tokens", sa.Column("jti", sa.String(36), primary_key=True),
                    sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False))
    op.create_index("ix_revoked_tokens_expires_at", "revoked_tokens", ["expires_at"])
    op.execute("""
        CREATE FUNCTION drishti_invalidate_sessions() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            IF NEW.password_hash IS DISTINCT FROM OLD.password_hash
               OR (OLD.is_active AND NOT NEW.is_active) THEN
                NEW.session_version := OLD.session_version + 1;
            END IF;
            RETURN NEW;
        END $$;
    """)
    op.execute("""CREATE TRIGGER invalidate_sessions BEFORE UPDATE OF is_active, password_hash
                  ON users FOR EACH ROW EXECUTE FUNCTION drishti_invalidate_sessions()""")


def downgrade():
    op.execute("DROP TRIGGER invalidate_sessions ON users")
    op.execute("DROP FUNCTION drishti_invalidate_sessions()")
    op.drop_table("revoked_tokens")
    op.drop_column("users", "session_version")
