-- Optional psql template for a fresh, dedicated PostgreSQL runtime group.
-- Apply after migrations as the database owner. No login credentials here.
-- Bootstrap, recovery and migrations use separate trusted operator identities.
\set ON_ERROR_STOP on
BEGIN;
CREATE ROLE drishti_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
GRANT EXECUTE ON FUNCTION public.reserve_request(text, integer, boolean) TO drishti_runtime;
GRANT USAGE ON SCHEMA public TO drishti_runtime;
GRANT SELECT, INSERT ON public.users, public.captures, public.report_snapshots,
    public.inspections TO drishti_runtime;
GRANT UPDATE (product_origin, regulatory_product_class, date_regulatory_regime,
    date_package_exemption, is_electronic, package_structure, alcohol_context,
    food_context, capture_status, evidence_sufficiency, lifecycle_status,
    dismissed_clarifications, package_information_review, officer_declaration_overrides,
    updated_at) ON public.inspections TO drishti_runtime;
GRANT SELECT, INSERT, DELETE ON public.revoked_tokens,
    public.regulatory_knowledge_chunks TO drishti_runtime;
GRANT INSERT (request_id, operation, actor_id, object_id, revision, outcome, http_status)
    ON public.security_events TO drishti_runtime;
DO $$
BEGIN
    IF has_table_privilege('drishti_runtime', 'public.security_events', 'SELECT,UPDATE,DELETE,TRUNCATE,TRIGGER')
       OR has_schema_privilege('drishti_runtime', 'public', 'CREATE')
       OR has_table_privilege('drishti_runtime', 'public.captures', 'UPDATE,DELETE,TRUNCATE')
       OR has_table_privilege('drishti_runtime', 'public.report_snapshots', 'UPDATE,DELETE,TRUNCATE')
       OR has_column_privilege('drishti_runtime', 'public.inspections', 'created_by_user_id', 'UPDATE')
       OR has_table_privilege('drishti_runtime', 'public.inspections', 'DELETE,TRUNCATE')
       OR has_table_privilege('drishti_runtime', 'public.users', 'UPDATE,DELETE,TRUNCATE') THEN
        RAISE EXCEPTION 'Unexpected inherited privileges. Review database and PUBLIC grants.';
    END IF;
END $$;
COMMIT;
