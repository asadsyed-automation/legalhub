"""
Scores a filled eval/ratings_sheet.csv and prints accuracy %, invented fact count,
baseline vs model comparison, and pass/fail status against the SRS 75% (23/30) target.
"""

import argparse
import csv
from collections import defaultdict
from pathlib import Path

CURRENT_DIR = Path(__file__).resolve().parent
TARGET_ACCURACY_PCT = 75.0
TARGET_CORRECT_OF_30 = 23


def normalize_yn(value: str) -> str:
    v = (value or "").strip().upper()
    if v in ("Y", "YES"):
        return "Y"
    if v in ("N", "NO"):
        return "N"
    return ""


def score_ratings(csv_path: Path):
    if not csv_path.exists():
        raise FileNotFoundError(f"Ratings CSV not found: {csv_path}")

    by_method = defaultdict(lambda: {"total": 0, "rated": 0, "correct": 0, "invented": 0})

    with csv_path.open("r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            method = (row.get("method") or "unknown").strip()
            stats = by_method[method]
            stats["total"] += 1

            facts = normalize_yn(row.get("Facts(Y/N)", ""))
            comp = normalize_yn(row.get("Completeness(Y/N)", ""))
            clarity = normalize_yn(row.get("Clarity(Y/N)", ""))
            invented = normalize_yn(row.get("invented_fact(Y/N)", ""))

            if facts and comp and clarity:
                stats["rated"] += 1
                if facts == "Y" and comp == "Y" and clarity == "Y":
                    stats["correct"] += 1
            if invented == "Y":
                stats["invented"] += 1

    print("=" * 68)
    print("LegalHub Petition History Tracker — Evaluation Scorecard (SRS AI-02)")
    print(f"Target: >= {TARGET_ACCURACY_PCT:.1f}% ({TARGET_CORRECT_OF_30}/30) | Invented Facts Goal: 0")
    print("=" * 68)

    if not by_method:
        print("No rows found in CSV.")
        return by_method

    for method, stats in by_method.items():
        rated = stats["rated"]
        correct = stats["correct"]
        invented = stats["invented"]
        acc = (correct / rated * 100.0) if rated > 0 else 0.0
        target_status = "PASS (>= 75%)" if rated > 0 and acc >= TARGET_ACCURACY_PCT else "NOT MET / UNRATED"
        fact_status = "PASS (0 invented)" if invented == 0 else f"FAIL ({invented} invented)"

        print(f"\nMethod: {method}")
        print(f"  Total Rows       : {stats['total']}")
        print(f"  Rated Rows       : {rated}")
        print(f"  Correct (All 3 Y): {correct}/{rated} ({acc:.1f}%) -> {target_status}")
        print(f"  Invented Facts   : {invented} -> {fact_status}")

    # Baseline vs Model comparison if both exist
    methods = list(by_method.keys())
    if len(methods) >= 2:
        print("\n--- Baseline vs Model Comparison ---")
        for m in methods:
            st = by_method[m]
            acc = (st["correct"] / st["rated"] * 100.0) if st["rated"] > 0 else 0.0
            print(f"  {m:35s} | Accuracy: {acc:5.1f}% | Invented Facts: {st['invented']}")

    print("=" * 68)
    return by_method


def main():
    parser = argparse.ArgumentParser(description="Score filled Petition History Tracker ratings_sheet.csv")
    parser.add_argument(
        "--input",
        type=Path,
        default=CURRENT_DIR / "ratings_sheet.csv",
        help="Path to filled ratings_sheet.csv",
    )
    args = parser.parse_args()
    score_ratings(args.input)


if __name__ == "__main__":
    main()
