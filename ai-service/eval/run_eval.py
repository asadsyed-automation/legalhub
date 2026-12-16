"""
Runs synthetic case histories from cases_template.json through both the
rule-based baseline summarizer and (if locally installed) the Hugging Face model,
writing eval/ratings_sheet.csv for lawyer evaluation (SRS AI-02, AIR-03, AIR-04).
"""

import argparse
import csv
import json
import os
import sys
from pathlib import Path

CURRENT_DIR = Path(__file__).resolve().parent
AI_SERVICE_DIR = CURRENT_DIR.parent
if str(AI_SERVICE_DIR) not in sys.path:
    sys.path.insert(0, str(AI_SERVICE_DIR))

from summarizers import BaselineSummarizer, HuggingFaceSummarizer, DEFAULT_HF_MODEL  # noqa: E402


CSV_COLUMNS = [
    "case_id",
    "entries_text",
    "summary",
    "method",
    "Facts(Y/N)",
    "Completeness(Y/N)",
    "Clarity(Y/N)",
    "invented_fact(Y/N)",
    "comments",
]


def format_case_entries(entries):
    blocks = []
    for e in entries:
        date_str = e.get("entry_date", "Undated")
        etype = str(e.get("entry_type", "note")).upper()
        title = (e.get("title") or "").strip()
        body = (e.get("body") or "").strip()
        blocks.append(f"[{date_str} | {etype}] {title}. {body}".strip())
    return "\n\n".join(blocks)


def run_evaluation(input_path: Path, output_path: Path, model_id: str, skip_model: bool = False):
    with input_path.open("r", encoding="utf-8") as f:
        dataset = json.load(f)

    cases = dataset.get("cases", [])
    if not cases:
        print("No cases found in input file.")
        return

    baseline = BaselineSummarizer()
    hf_summarizer = None if skip_model else HuggingFaceSummarizer(model_id=model_id)
    hf_available = not skip_model

    if hf_summarizer is not None:
        try:
            hf_summarizer._load_pipeline()
            print(f"[INFO] Loaded Hugging Face model: {model_id}")
        except RuntimeError as exc:
            print(f"[INFO] Model '{model_id}' unavailable locally: {exc}")
            print("[INFO] Generating CSV with baseline rows only (no fake model claims).")
            hf_available = False

    rows = []
    for case in cases:
        case_id = case.get("case_id", "UNKNOWN")
        entries_text = format_case_entries(case.get("entries", []))

        # 1. Baseline method
        base_res = baseline.summarize(entries_text, max_sentences=3)
        rows.append(
            {
                "case_id": case_id,
                "entries_text": entries_text,
                "summary": base_res["summary"],
                "method": f"baseline ({base_res['model']})",
                "Facts(Y/N)": "",
                "Completeness(Y/N)": "",
                "Clarity(Y/N)": "",
                "invented_fact(Y/N)": "",
                "comments": f"latency_ms={base_res['latency_ms']}",
            }
        )

        # 2. Hugging Face pre-trained model (only if really available and executed)
        if hf_available and hf_summarizer is not None:
            try:
                model_res = hf_summarizer.summarize(entries_text, max_sentences=3)
                rows.append(
                    {
                        "case_id": case_id,
                        "entries_text": entries_text,
                        "summary": model_res["summary"],
                        "method": f"model ({model_res['model']})",
                        "Facts(Y/N)": "",
                        "Completeness(Y/N)": "",
                        "Clarity(Y/N)": "",
                        "invented_fact(Y/N)": "",
                        "comments": f"latency_ms={model_res['latency_ms']}",
                    }
                )
            except Exception as exc:
                rows.append(
                    {
                        "case_id": case_id,
                        "entries_text": entries_text,
                        "summary": f"ERROR: {exc}",
                        "method": f"model ({model_id})",
                        "Facts(Y/N)": "N",
                        "Completeness(Y/N)": "N",
                        "Clarity(Y/N)": "N",
                        "invented_fact(Y/N)": "N",
                        "comments": "Model execution error",
                    }
                )

    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=CSV_COLUMNS)
        writer.writeheader()
        writer.writerows(rows)

    print(f"[DONE] Wrote {len(rows)} row(s) across {len(cases)} case(s) to {output_path}")


def main():
    parser = argparse.ArgumentParser(description="Run LegalHub Petition History Tracker evaluation kit.")
    parser.add_argument(
        "--input",
        type=Path,
        default=CURRENT_DIR / "cases_template.json",
        help="Path to synthetic cases JSON file",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=CURRENT_DIR / "ratings_sheet.csv",
        help="Output CSV path for lawyer ratings",
    )
    parser.add_argument(
        "--model-id",
        default=os.getenv("HF_MODEL_ID", DEFAULT_HF_MODEL),
        help="Hugging Face summarization model ID",
    )
    parser.add_argument(
        "--skip-model",
        action="store_true",
        help="Run baseline only without loading Hugging Face model",
    )
    args = parser.parse_args()
    run_evaluation(args.input, args.output, args.model_id, skip_model=args.skip_model)


if __name__ == "__main__":
    main()
