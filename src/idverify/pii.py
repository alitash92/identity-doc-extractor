"""PII handling: masking in logs, audit records, 72-hour purge policy.

Identity documents are PII end to end, so the rules are designed in rather
than bolted on:

* values never reach a log line unmasked — :class:`PIIMaskingFilter` scrubs
  any registered value from every record;
* every request produces an audit record with an explicit purge deadline;
* retention is a constant, not a config someone forgets to set.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

RETENTION_POLICY = "purge_72h"
RETENTION_HOURS = 72


def mask_value(value: str, keep_start: int = 1, keep_end: int = 2) -> str:
    """``X4815162`` -> ``X*****62``; short values are fully masked."""
    if len(value) <= keep_start + keep_end:
        return "*" * len(value)
    return value[:keep_start] + "*" * (len(value) - keep_start - keep_end) + value[-keep_end:]


def mask_date(iso_date: str) -> str:
    """``1991-03-14`` -> ``****-**-14`` (day kept for support triage)."""
    parts = iso_date.split("-")
    if len(parts) != 3:
        return "*" * len(iso_date)
    return "****-**-" + parts[2]


class PIIMaskingFilter(logging.Filter):
    """Logging filter that replaces registered PII values in every record."""

    def __init__(self) -> None:
        super().__init__()
        self._replacements: dict[str, str] = {}

    def register(self, value: str, masked: str) -> None:
        if value:
            self._replacements[value] = masked

    def filter(self, record: logging.LogRecord) -> bool:
        msg = record.getMessage()
        for value, masked in self._replacements.items():
            if value in msg:
                msg = msg.replace(value, masked)
        record.msg = msg
        record.args = ()
        return True


@dataclass(frozen=True)
class PIIAudit:
    request_id: str
    masked_in_logs: bool
    retention_policy: str
    received_at: str
    purge_after: str


def build_audit_record(request_id: str, now: datetime | None = None) -> PIIAudit:
    now = now or datetime.now(timezone.utc)
    return PIIAudit(
        request_id=request_id,
        masked_in_logs=True,
        retention_policy=RETENTION_POLICY,
        received_at=now.isoformat(timespec="seconds"),
        purge_after=(now + timedelta(hours=RETENTION_HOURS)).isoformat(timespec="seconds"),
    )
