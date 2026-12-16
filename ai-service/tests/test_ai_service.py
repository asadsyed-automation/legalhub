import re
import pytest
from fastapi.testclient import TestClient

from main import app
from summarizers import (
    BaselineSummarizer,
    HuggingFaceSummarizer,
    extract_digit_tokens,
    verify_no_invented_digits,
)

client = TestClient(app)


def count_sentences(text: str) -> int:
    parts = [s.strip() for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s.strip()]
    return len(parts)


def test_health_check():
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["service"] == "legalhub-ai"
    assert "summarizer_mode" in data
    assert "active_model" in data
    assert "capabilities" in data


def test_petition_summary_baseline_2_to_3_sentences_and_no_invented_digits(monkeypatch):
    monkeypatch.setenv("AI_SERVICE_SHARED_SECRET", "unit_secret_123")
    monkeypatch.setenv("SUMMARIZER_MODE", "baseline")

    entries_text = (
        "[2026-10-05 | PETITION] Plaint filed under Section 9 CPC. "
        "Plaintiff Abdul Rehman filed suit for possession of Plot No. 14-B against Malik Tariq. "
        "Court issued notice to defendant for 18-10-2026.\n\n"
        "[2026-10-18 | ORDER] Interim Stay Hearing and Written Statement. "
        "Defendant sought time to file written statement. "
        "Court granted status quo stay order until the next date. "
        "Case adjourned to 04-11-2026 for arguments on stay application under Order 39 Rule 1 CPC."
    )

    res = client.post(
        "/api/v1/ai/petition-summary",
        headers={"X-AI-Service-Secret": "unit_secret_123"},
        json={"text": entries_text, "max_sentences": 3},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["has_summary"] is True
    assert data["method"] == "baseline"
    assert data["model"] == "legalhub-baseline-v1"
    assert isinstance(data["latency_ms"], float)

    sent_count = count_sentences(data["summary"])
    assert 2 <= sent_count <= 3, f"Expected 2-3 sentences, got {sent_count}: {data['summary']}"

    # Every digit token in summary MUST exist in the input
    assert verify_no_invented_digits(data["summary"], entries_text)
    assert extract_digit_tokens(data["summary"]).issubset(extract_digit_tokens(entries_text))
    assert "04-11-2026" in data["summary"] or "stay" in data["summary"].lower()


def test_petition_summary_empty_and_short_input(monkeypatch):
    monkeypatch.setenv("AI_SERVICE_SHARED_SECRET", "unit_secret_123")

    for bad_text in ["", "   ", "Adjourned.", "Short entry"]:
        res = client.post(
            "/api/v1/ai/petition-summary",
            headers={"X-AI-Service-Secret": "unit_secret_123"},
            json={"text": bad_text},
        )
        assert res.status_code == 200
        data = res.json()
        assert data["has_summary"] is False
        assert data["summary"] == "no summary"
        assert data["method"] == "none"


def test_shared_secret_blocks_unauthorized_callers(monkeypatch):
    monkeypatch.setenv("AI_SERVICE_SHARED_SECRET", "strict_secret_xyz")

    r_missing = client.post("/api/v1/ai/petition-summary", json={"text": "Court heard arguments and reserved order for 12-11-2026."})
    assert r_missing.status_code == 403

    r_wrong = client.post(
        "/api/v1/ai/petition-summary",
        headers={"X-AI-Service-Secret": "wrong_secret"},
        json={"text": "Court heard arguments and reserved order for 12-11-2026."},
    )
    assert r_wrong.status_code == 403

    r_ok = client.post(
        "/api/v1/ai/petition-summary",
        headers={"X-AI-Service-Secret": "strict_secret_xyz"},
        json={"text": "Arguments heard on bail petition under Section 497 CrPC. Court adjourned case to 12-11-2026 for order."},
    )
    assert r_ok.status_code == 200


def test_petition_summary_huggingface_model_path_and_hallucination_guard(monkeypatch):
    monkeypatch.setenv("AI_SERVICE_SHARED_SECRET", "unit_secret_123")
    monkeypatch.setenv("SUMMARIZER_MODE", "model")
    monkeypatch.setenv("HF_MODEL_ID", "Falconsai/text_summarization")

    entries_text = (
        "[2026-10-12 | PETITION] Bail application filed in FIR 204/24 under Section 302 PPC. "
        "Notice issued to State.\n\n"
        "[2026-10-20 | ORDER] Prosecutor argued against bail. "
        "Court reserved order on bail petition until 28-10-2026."
    )

    def fake_pipeline(text_arg, **kwargs):
        return [{
            "summary_text": (
                "Bail petition under Section 302 PPC in FIR 204/24 was argued by the prosecutor. "
                "The court reserved order until 28-10-2026."
            )
        }]

    monkeypatch.setattr(HuggingFaceSummarizer, "_load_pipeline", lambda self: fake_pipeline)

    res = client.post(
        "/api/v1/ai/petition-summary",
        headers={"X-AI-Service-Secret": "unit_secret_123"},
        json={"text": entries_text, "method": "model", "model_id": "Falconsai/text_summarization"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["has_summary"] is True
    assert data["method"] == "model"
    assert data["model"] == "Falconsai/text_summarization"
    assert 2 <= count_sentences(data["summary"]) <= 3
    assert verify_no_invented_digits(data["summary"], entries_text)

    # Now test hallucination guard: if fake model invents "9999", it strips or blocks the invented sentence
    def hallucinating_pipeline(text_arg, **kwargs):
        return [{
            "summary_text": (
                "Court reserved order until 28-10-2026. "
                "Fine of Rs. 99999 was imposed under Section 777."
            )
        }]

    monkeypatch.setattr(HuggingFaceSummarizer, "_load_pipeline", lambda self: hallucinating_pipeline)
    res_safe = client.post(
        "/api/v1/ai/petition-summary",
        headers={"X-AI-Service-Secret": "unit_secret_123"},
        json={"text": entries_text, "method": "model", "model_id": "Falconsai/text_summarization"},
    )
    assert res_safe.status_code == 200
    assert "99999" not in res_safe.json()["summary"]
    assert verify_no_invented_digits(res_safe.json()["summary"], entries_text)


def test_summarize_english_legal_document(monkeypatch):
    monkeypatch.delenv("AI_SERVICE_SHARED_SECRET", raising=False)
    sample_text = (
        "In the Lahore High Court, Multan Bench. "
        "Criminal Miscellaneous Petition No. 1294-B of 2026. "
        "Tariq Mehmood, Petitioner versus The State and another, Respondents. "
        "Petition under Section 497 CrPC for grant of post-arrest bail in case FIR No. 204/24 "
        "registered under Section 302/34 PPC at Police Station Cantt, Multan. "
        "The learned counsel for the petitioner contends that there is an unexplained delay of 48 hours "
        "in lodging the FIR. Furthermore, the role attributed to the accused is only of simple lalkara. "
        "The learned prosecutor opposed the petition citing heinousness of the offence. "
        "Having heard both sides and perused the police record, it is held that vicarious liability under "
        "Section 34 PPC requires further inquiry. Consequently, the bail petition is admitted and the petitioner "
        "is directed to be released on bail subject to furnishing bail bonds in the sum of PKR 200,000."
    )

    response = client.post("/api/v1/ai/summarize", json={"text": sample_text, "language": "auto"})
    assert response.status_code == 200
    data = response.json()
    assert data["language"] == "en"
    assert len(data["summary"]) > 20
    assert any("Lahore High Court" in c for c in data["entities"]["courts"])
    assert any("302" in s for s in data["entities"]["statutes"])
    assert data["word_count"] > 50


def test_bilingual_search(monkeypatch):
    monkeypatch.delenv("AI_SERVICE_SHARED_SECRET", raising=False)
    docs = [
        {
            "id": "doc-1",
            "title": "Bail Order in Murder Trial",
            "text": "The petitioner applied for bail under Section 497 CrPC in FIR 402 for offence under Section 302 PPC.",
        },
        {
            "id": "doc-2",
            "title": "Civil Partition Suit Plaint",
            "text": "Suit for partition of ancestral property under Code of Civil Procedure CPC Order 7 Rule 1.",
        },
    ]

    res_en = client.post("/api/v1/ai/search", json={"query": "bail Section 497", "documents": docs})
    assert res_en.status_code == 200
    assert res_en.json()["results"][0]["id"] == "doc-1"


def test_eval_scripts_generate_and_score_csv(tmp_path):
    from eval.run_eval import CSV_COLUMNS, run_evaluation
    from eval.score_eval import score_ratings
    from pathlib import Path
    import csv

    template_path = Path(__file__).resolve().parent.parent / "eval" / "cases_template.json"
    out_csv = tmp_path / "ratings_sheet.csv"

    run_evaluation(template_path, out_csv, model_id="Falconsai/text_summarization", skip_model=True)
    assert out_csv.exists()

    with out_csv.open("r", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == 2
    assert list(rows[0].keys()) == CSV_COLUMNS
    assert rows[0]["case_id"] == "SYNTH-CIVIL-001"
    assert len(rows[0]["summary"]) > 20

    # Simulate teammate filling ratings in a copy and score it
    filled_csv = tmp_path / "filled.csv"
    rows[0]["Facts(Y/N)"] = "Y"
    rows[0]["Completeness(Y/N)"] = "Y"
    rows[0]["Clarity(Y/N)"] = "Y"
    rows[0]["invented_fact(Y/N)"] = "N"
    rows[1]["Facts(Y/N)"] = "Y"
    rows[1]["Completeness(Y/N)"] = "N"
    rows[1]["Clarity(Y/N)"] = "Y"
    rows[1]["invented_fact(Y/N)"] = "N"

    with filled_csv.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=CSV_COLUMNS)
        writer.writeheader()
        writer.writerows(rows)

    summary_stats = score_ratings(filled_csv)
    baseline_stats = list(summary_stats.values())[0]
    assert baseline_stats["rated"] == 2
    assert baseline_stats["correct"] == 1
    assert baseline_stats["invented"] == 0
