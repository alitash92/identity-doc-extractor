"""ICAO 9303 check-digit arithmetic and TD3 validation.

The check digit algorithm (ICAO Doc 9303 Part 3, §4.9):
  - characters map to values: '0'-'9' -> 0-9, 'A'-'Z' -> 10-35, '<' -> 0
  - values are multiplied by the repeating weights 7, 3, 1
  - the check digit is the sum modulo 10

A TD3 (passport-size) MRZ carries five check digits on line 2:
  position 10        document number CD   (over chars 1-9)
  position 20        date of birth CD     (over chars 14-19)
  position 28        expiry date CD       (over chars 22-27)
  position 43        personal number CD   (over chars 29-42)
  position 44        composite CD         (over chars 1-10, 14-20, 22-43)

All positions above are 1-indexed per the ICAO spec; the code below uses
0-indexed slices.
"""

from __future__ import annotations

from dataclasses import dataclass, field

WEIGHTS = (7, 3, 1)
TD3_LINE_LENGTH = 44


def char_value(ch: str) -> int:
    """Map a single MRZ character to its ICAO 9303 numeric value."""
    if ch == "<":
        return 0
    if ch.isdigit():
        return int(ch)
    if "A" <= ch <= "Z":
        return ord(ch) - ord("A") + 10
    raise ValueError(f"invalid MRZ character: {ch!r}")


def check_digit(data: str) -> int:
    """Compute the ICAO 9303 7-3-1 check digit for a field."""
    total = sum(char_value(ch) * WEIGHTS[i % 3] for i, ch in enumerate(data))
    return total % 10


@dataclass
class CheckResult:
    name: str
    data: str
    expected: int  # computed by us
    found: int     # digit present in the MRZ
    ok: bool


@dataclass
class TD3ValidationReport:
    checks: list[CheckResult] = field(default_factory=list)
    line_lengths_ok: bool = True
    errors: list[str] = field(default_factory=list)

    @property
    def valid(self) -> bool:
        return self.line_lengths_ok and not self.errors and all(c.ok for c in self.checks)


def validate_td3(line1: str, line2: str) -> TD3ValidationReport:
    """Validate every check digit of a TD3 MRZ. Returns a per-digit report."""
    report = TD3ValidationReport()

    for idx, line in enumerate((line1, line2), start=1):
        if len(line) != TD3_LINE_LENGTH:
            report.line_lengths_ok = False
            report.errors.append(
                f"line {idx} is {len(line)} chars; TD3 requires {TD3_LINE_LENGTH}"
            )
    if not report.line_lengths_ok:
        return report

    def add(name: str, data: str, found_ch: str) -> None:
        try:
            found = int(found_ch) if found_ch != "<" else 0
        except ValueError:
            report.errors.append(f"{name}: check digit position holds {found_ch!r}")
            return
        expected = check_digit(data)
        report.checks.append(
            CheckResult(name=name, data=data, expected=expected, found=found, ok=expected == found)
        )

    add("document_number", line2[0:9], line2[9])
    add("date_of_birth", line2[13:19], line2[19])
    add("expiry_date", line2[21:27], line2[27])
    add("personal_number", line2[28:42], line2[42])
    composite_data = line2[0:10] + line2[13:20] + line2[21:43]
    add("composite", composite_data, line2[43])
    return report
