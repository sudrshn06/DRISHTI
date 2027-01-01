-- Apply once per cluster as security administrator after migrating each database.
\set ON_ERROR_STOP on
BEGIN;
CREATE ROLE drishti_audit_reader NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO drishti_audit_reader;
GRANT SELECT ON public.security_events TO drishti_audit_reader;
DO $$
BEGIN
    IF has_table_privilege('drishti_audit_reader', 'public.security_events', 'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER')
       OR has_table_privilege('drishti_audit_reader', 'public.users', 'SELECT')
       OR has_table_privilege('drishti_audit_reader', 'public.captures', 'SELECT')
       OR pg_has_role('drishti_runtime', 'drishti_audit_reader', 'MEMBER') THEN
        RAISE EXCEPTION 'Review inherited roles and PUBLIC privileges';
    END IF;
END $$;
COMMIT;
