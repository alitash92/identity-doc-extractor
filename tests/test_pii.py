"""PII masking + retention policy tests."""

import logging
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from idverify.pii import (
    RETENTION_POLICY,
    PIIMaskingFilter,
    build_audit_record,
    mask_date,
    mask_value,
)


def test_mask_value():
    assert mask_value("X4815162") == "X*****62"
    assert mask_value("AB") == "**"  # short values fully masked


def test_mask_date():
    assert mask_date("1991-03-14") == "****-**-14"


def test_logging_filter_scrubs_registered_values(caplog):
    log = logging.getLogger("pii-test")
    flt = PIIMaskingFilter()
    flt.register("X4815162", mask_value("X4815162"))
    log.addFilter(flt)
    with caplog.at_level(logging.INFO, logger="pii-test"):
        log.info("doc number X4815162 processed")
    assert "X4815162" not in caplog.text
    assert "X*****62" in caplog.text


def test_audit_record_purges_after_72h():
    from datetime import datetime, timezone

    now = datetime(2026, 1, 10, 12, 0, tzinfo=timezone.utc)
    audit = build_audit_record("req_test", now=now)
    assert audit.retention_policy == RETENTION_POLICY == "purge_72h"
    assert audit.purge_after.startswith("2026-01-13T12:00")
    assert audit.masked_in_logs is True
