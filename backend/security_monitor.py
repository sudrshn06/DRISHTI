"""Scheduled operator check. Requires a reader DSN and bucket probe credentials."""
import json
import os
import sys

from minio import Minio
from sqlalchemy import create_engine, text

COUNTS = text("""
    SELECT count(*) FILTER (WHERE operation = 'login' AND outcome <> 'success'),
           count(*) FILTER (WHERE operation IN ('download_inspection_report_pdf',
               'download_inspection_report_docx', 'export_evidence_package') AND outcome = 'success'),
           count(*) FILTER (WHERE http_status >= 500)
    FROM public.security_events
    WHERE occurred_at >= now() - interval '5 minutes'
""")


def check(engine, storage, bucket, *, failures, exports):
    if failures <= 0 or exports <= 0:
        raise ValueError("Positive alert thresholds required")
    signals = {}
    try:
        with engine.connect() as conn:
            if conn.scalar(text("SELECT has_any_column_privilege(current_user, "
                                "'public.security_events', 'INSERT,UPDATE') "
                                "OR has_table_privilege(current_user, 'public.security_events', "
                                "'DELETE,TRUNCATE')")):
                raise RuntimeError
            denied, released, errors = conn.execute(COUNTS).one()
        signals.update(database=True, failed_logins=denied, exports=released, errors=errors)
    except Exception:
        signals["database"] = False
    try:
        signals["bucket"] = bool(storage.bucket_exists(bucket))
    except Exception:
        signals["bucket"] = False
    alert = (not signals["database"] or not signals["bucket"] or denied >= failures
             or released >= exports or errors > 0)
    return signals, alert


def main():
    try:
        engine = create_engine(os.environ["AUDIT_READER_URL"], hide_parameters=True,
                               connect_args={"connect_timeout": 5, "options": "-c statement_timeout=5000"})
        storage = Minio(os.environ["MINIO_ENDPOINT"], access_key=os.environ["PROBE_ACCESS_KEY"],
                        secret_key=os.environ["PROBE_SECRET_KEY"],
                        secure=os.getenv("MINIO_SECURE", "true").lower() != "false")
        signals, alert = check(engine, storage, os.environ["MINIO_BUCKET_NAME"],
                               failures=int(os.environ["FAILED_LOGIN_THRESHOLD"]),
                               exports=int(os.environ["EXPORT_THRESHOLD"]))
    except Exception:
        print("monitor.configuration_error")
        return 2
    print(json.dumps(signals, sort_keys=True))
    return int(alert)


if __name__ == "__main__":
    sys.exit(main())
