"""MRZ hero-artifact tests: check digits correct by construction."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

import pytest

from idverify.mrz import (
    SPECIMEN_JULIA_CARTER,
    check_digit,
    cross_check,
    generate_td3,
    parse_td3,
    validate_td3,
)

# Known-correct TD3 line 2 for the specimen (verified by hand, 7-3-1 weights):
#   doc number X4815162< -> CD 2 ; DOB 910314 -> CD 4 ; expiry 270722 -> CD 2
#   personal (14x'<')    -> CD 0 ; composite  -> CD 4
EXPECTED_LINE2 = "X4815162<2UTO9103144F2707222<<<<<<<<<<<<<<04"
EXPECTED_LINE1 = "P<UTOCARTER<<JULIA<MAE" + "<" * 22


class TestCheckDigit:
    def test_icao_doc9303_worked_example(self):
        # ICAO Doc 9303 Part 3 worked example: data "520727" -> check digit 3
        assert check_digit("520727") == 3

    def test_specimen_component_digits(self):
        assert check_digit("X4815162<") == 2
        assert check_digit("910314") == 4
        assert check_digit("270722") == 2
        assert check_digit("<" * 14) == 0

    def test_filler_counts_as_zero(self):
        assert check_digit("<<<<<<") == 0

    def test_rejects_invalid_chars(self):
        with pytest.raises(ValueError):
            check_digit("abc")  # lowercase is not MRZ charset


class TestGenerator:
    def test_specimen_lines_match_hand_verified_values(self):
        mrz = generate_td3(SPECIMEN_JULIA_CARTER)
        assert mrz.line1 == EXPECTED_LINE1
        assert mrz.line2 == EXPECTED_LINE2

    def test_lines_are_44_chars(self):
        mrz = generate_td3(SPECIMEN_JULIA_CARTER)
        assert len(mrz.line1) == 44
        assert len(mrz.line2) == 44

    def test_all_five_check_digits_valid_by_construction(self):
        mrz = generate_td3(SPECIMEN_JULIA_CARTER)
        report = validate_td3(mrz.line1, mrz.line2)
        assert report.valid
        assert len(report.checks) == 5
        assert all(c.ok for c in report.checks)


class TestValidator:
    def test_rejects_the_original_mockup_mrz(self):
        # The pre-fix mockup line 2 was 42 chars with wrong DOB/expiry CDs.
        bad = "X4815162<2UTO9103148F2707225<<<<<<<<<<<<04"
        report = validate_td3(EXPECTED_LINE1, bad)
        assert not report.valid
        assert not report.line_lengths_ok  # 42 chars, TD3 requires 44

    def test_single_character_flip_breaks_a_check_digit(self):
        mrz = generate_td3(SPECIMEN_JULIA_CARTER)
        # flip one expiry digit: '7' -> '1' at position 24 (the glare fixture)
        corrupted = mrz.line2[:24] + "1" + mrz.line2[25:]
        report = validate_td3(mrz.line1, corrupted)
        assert not report.valid
        failed = {c.name for c in report.checks if not c.ok}
        assert "expiry_date" in failed
        assert "composite" in failed

    def test_doc_number_flip_caught(self):
        mrz = generate_td3(SPECIMEN_JULIA_CARTER)
        corrupted = "X4815762<" + mrz.line2[9:]  # 1 -> 7 in the number
        report = validate_td3(mrz.line1, corrupted)
        failed = {c.name for c in report.checks if not c.ok}
        assert "document_number" in failed


class TestCrossCheck:
    def test_parse_roundtrip(self):
        mrz = generate_td3(SPECIMEN_JULIA_CARTER)
        fields = parse_td3(mrz.line1, mrz.line2)
        assert fields.surname == "CARTER"
        assert fields.given_names == "JULIA MAE"
        assert fields.document_number == "X4815162"
        assert fields.birth_date == "910314"
        assert fields.expiry_date == "270722"
        assert fields.sex == "F"
        assert fields.nationality == "UTO"

    def test_matching_visual_zone_passes(self):
        mrz = generate_td3(SPECIMEN_JULIA_CARTER)
        fields = parse_td3(mrz.line1, mrz.line2)
        checks = cross_check(fields, {
            "surname": "CARTER",
            "given_names": "JULIA MAE",
            "document_number": "X4815162",
            "date_of_birth": "1991-03-14",
            "expiry_date": "2027-07-22",
            "sex": "F",
        })
        assert checks and all(c.match for c in checks)

    def test_disagreement_is_flagged(self):
        mrz = generate_td3(SPECIMEN_JULIA_CARTER)
        fields = parse_td3(mrz.line1, mrz.line2)
        checks = cross_check(fields, {"expiry_date": "2027-01-22"})
        assert len(checks) == 1
        assert not checks[0].match
