"""Shared admission windows. Runtime may reserve but cannot reset budgets."""
from alembic import op

revision = "20270103_request_budget"
down_revision = "20270102_security_events"


def upgrade():
    op.execute("""
        CREATE TABLE public.request_budget (
            bucket text PRIMARY KEY, hits timestamptz[] NOT NULL, expires timestamptz NOT NULL
        );
        CREATE INDEX ix_budget_expiry ON public.request_budget(expires);
        REVOKE ALL ON public.request_budget FROM PUBLIC;
        CREATE FUNCTION public.reserve_request(k text, cap integer, daily boolean)
        RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
        DECLARE
            stamp timestamptz;
            cutoff timestamptz;
            period interval;
            recent timestamptz[];
        BEGIN
            IF k IS NULL OR length(k) <> 64 OR cap IS NULL OR cap < 1 OR daily IS NULL THEN
                RETURN false;
            END IF;
            DELETE FROM public.request_budget WHERE bucket IN (
                SELECT bucket FROM public.request_budget WHERE expires <= now()
                ORDER BY expires LIMIT 32 FOR UPDATE SKIP LOCKED
            );
            PERFORM pg_advisory_xact_lock(hashtextextended(k, 7));
            stamp := clock_timestamp();
            period := CASE WHEN daily THEN interval '24 hours' ELSE interval '60 seconds' END;
            cutoff := CASE WHEN daily THEN date_trunc('day', stamp, 'UTC') ELSE stamp - period END;
            SELECT ARRAY(SELECT t FROM unnest(hits) t WHERE
                (daily AND t >= cutoff) OR (NOT daily AND t > cutoff))
                INTO recent FROM public.request_budget WHERE bucket = k;
            IF cardinality(recent) >= cap THEN RETURN false; END IF;
            INSERT INTO public.request_budget VALUES
                (k, array_append(recent, stamp), (CASE WHEN daily THEN cutoff ELSE stamp END) + period)
            ON CONFLICT (bucket) DO UPDATE SET hits = excluded.hits, expires = excluded.expires;
            RETURN true;
        END $$;
        REVOKE ALL ON FUNCTION public.reserve_request(text, integer, boolean) FROM PUBLIC;
        DO $$ BEGIN
            IF EXISTS (SELECT FROM pg_roles WHERE rolname='drishti_runtime') THEN
                GRANT EXECUTE ON FUNCTION public.reserve_request(text, integer, boolean) TO drishti_runtime;
            END IF;
        END $$;
    """)


def downgrade():
    op.execute("DROP FUNCTION public.reserve_request(text, integer, boolean)")
    op.drop_table("request_budget")
