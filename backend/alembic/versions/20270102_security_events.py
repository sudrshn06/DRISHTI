"""Independent event retention, append-only even for ordinary owner DML."""
from alembic import op
import sqlalchemy as sa

revision = "20270102_security_events"
down_revision = "20261230_session_lifecycle"


def upgrade():
    op.create_table(
        "security_events",
        sa.Column("request_id", sa.String(36), primary_key=True),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("principal", sa.String(128), nullable=False, server_default=sa.text("CURRENT_USER")),
        sa.Column("operation", sa.String(64), nullable=False),
        sa.Column("actor_id", sa.String(36)),
        sa.Column("object_id", sa.String(36)),
        sa.Column("revision", sa.String(48)),
        sa.Column("outcome", sa.String(12), nullable=False),
        sa.Column("http_status", sa.Integer()),
    )
    op.create_index("ix_security_events_time", "security_events", ["occurred_at"])
    op.create_index("ix_security_events_object", "security_events", ["object_id", "occurred_at"])
    op.execute("""
        REVOKE ALL ON public.security_events FROM PUBLIC;
        CREATE FUNCTION drishti_event_guard() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            RAISE EXCEPTION 'Security events are append only';
        END $$;
        CREATE TRIGGER security_events_immutable BEFORE UPDATE OR DELETE OR TRUNCATE
            ON security_events FOR EACH STATEMENT EXECUTE FUNCTION drishti_event_guard();
        DO $$
        BEGIN
            IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'drishti_runtime') THEN
                GRANT INSERT (request_id, operation, actor_id, object_id, revision, outcome, http_status)
                    ON public.security_events TO drishti_runtime;
            END IF;
        END $$;
    """)


def downgrade():
    # Never silently destroy an installation's audit history.
    op.execute("""
        LOCK TABLE security_events IN ACCESS EXCLUSIVE MODE;
        DO $$ BEGIN
            IF EXISTS (SELECT FROM security_events) THEN
                RAISE EXCEPTION 'Cannot downgrade with retained security events';
            END IF;
        END $$;
    """)
    op.drop_table("security_events")
    op.execute("DROP FUNCTION drishti_event_guard()")
