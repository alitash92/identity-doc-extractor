"""Pipeline + API tests against the committed fixtures (mock-first)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from fastapi.testclient import TestClient

from idverify.api.main import app
from idverify.pipeline import Pipeline


class TestCleanScan:
    def test_overall_confidence_is_097(self):
        result = Pipeline().extract("specimen_julia_carter")
        assert result.confidence_overall == 0.97

    def test_mrz_valid_and_cross_checked(self):
        result = Pipeline().extract("specimen_julia_carter")
        assert result.mrz_checksum_valid
        assert result.cross_checks and all(c["match"] for c in result.cross_checks)

    def test_glare_expiry_rescued_by_vision_fallback(self):
        result = Pipeline().extract("specimen_julia_carter")
        expiry = next(f for f in result.fields if f.name == "expiry_date")
        assert expiry.engine == "claude-vision(mock)"
        assert expiry.confidence == 0.87
        assert result.low_confidence_fields == ["expiry_date"]

    def test_two_zone_confirmation_gets_merge_attribution(self):
        result = Pipeline().extract("specimen_julia_carter")
        by_name = {f.name: f for f in result.fields}
        assert by_name["document_number"].engine == "mrz+visual"
        assert by_name["date_of_birth"].engine == "mrz+visual"

    def test_gpu_reference_total_is_2412ms(self):
        result = Pipeline().extract("specimen_julia_carter")
        assert sum(result.timings_ms.values()) == 2412
        assert "GPU reference" in result.timing_note


class TestGlareScan:
    """The handled-failure fixture: a single-character MRZ misread."""

    def test_checksum_catches_the_misread(self):
        result = Pipeline().extract("specimen_glare_carter")
        assert not result.mrz_checksum_valid
        failed = {c["name"] for c in result.mrz_checks if not c["ok"]}
        assert "expiry_date" in failed

    def test_cross_check_confirms_against_visual_zone(self):
        result = Pipeline().extract("specimen_glare_carter")
        mismatches = [c for c in result.cross_checks if not c["match"]]
        assert any(c["field"] == "expiry_date" for c in mismatches)
        assert any("cross-check mismatch" in w for w in result.warnings)

    def test_vision_fallback_still_rescues_the_field(self):
        result = Pipeline().extract("specimen_glare_carter")
        expiry = next(f for f in result.fields if f.name == "expiry_date")
        assert expiry.engine == "claude-vision(mock)"
        assert expiry.value == "2027-07-22"  # correct value survives the glare


class TestAPI:
    client = TestClient(app)

    def test_health(self):
        r = self.client.get("/v1/health")
        assert r.status_code == 200
        body = r.json()
        assert body["mock_mode"] is True
        assert body["retention_policy"] == "purge_72h"

    def test_extract_clean(self):
        r = self.client.post("/v1/extract", params={"document": "specimen_julia_carter"})
        assert r.status_code == 200
        body = r.json()
        assert body["confidence_overall"] == 0.97
        assert body["mrz"]["checksum_valid"] is True
        assert body["mrz"]["cross_check"] == "visual_zone_match"
        assert body["engines"]["merge_strategy"] == "field_level_vote"
        assert body["pii_audit"]["retention_policy"] == "purge_72h"

    def test_extract_glare_flags_mismatch(self):
        r = self.client.post("/v1/extract", params={"document": "specimen_glare_carter"})
        assert r.status_code == 200
        body = r.json()
        assert body["mrz"]["checksum_valid"] is False
        assert body["mrz"]["cross_check"] == "mismatch_flagged"
        assert body["warnings"]

    def test_unknown_document_404(self):
        r = self.client.post("/v1/extract", params={"document": "nope"})
        assert r.status_code == 404
