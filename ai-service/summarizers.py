import os
import re
import time
from typing import Dict, List, Optional, Tuple


DEFAULT_BASELINE_MODEL = "legalhub-baseline-v1"
DEFAULT_HF_MODEL = "Falconsai/text_summarization"
SUPPORTED_HF_MODELS = (
    "Falconsai/text_summarization",
    "facebook/bart-large-cnn",
)

MIN_MEANINGFUL_CHARS = 30
MIN_MEANINGFUL_WORDS = 5

# Keywords specific to Pakistani court orders & petition progress
ORDER_KEYWORDS = (
    "adjourned",
    "dismissed",
    "granted",
    "reserved",
    "stay",
    "status quo",
    "bail",
    "evidence",
    "arguments",
    "ordered",
    "order",
    "directed",
    "decree",
    "allowed",
    "rejected",
    "disposed",
    "quashed",
    "notice",
    "issued",
    "recorded",
    "cross-examination",
    "plaint",
    "written statement",
)

NEXT_STEP_KEYWORDS = (
    "next date",
    "fixed for",
    "listed for",
    "adjourned to",
    "adjourned for",
    "come up",
    "put up",
    "scheduled",
    "next hearing",
    "for arguments",
    "for evidence",
    "for framing of issues",
    "for reply",
    "until",
)

DATE_REGEX = re.compile(
    r"\b(?:\d{1,2}[-/.](?:\d{1,2}|[A-Za-z]{3,9})[-/.]\d{2,4}|\d{4}-\d{2}-\d{2})\b"
)
ENTRY_HEADER_PREFIX = re.compile(r"^\[[^\]]+\]\s*")
DIGIT_TOKEN_REGEX = re.compile(r"\d+")


def is_meaningful_input(text: Optional[str]) -> bool:
    if not text or not isinstance(text, str):
        return False
    stripped = text.strip()
    if len(stripped) < MIN_MEANINGFUL_CHARS:
        return False
    words = [w for w in stripped.split() if w]
    return len(words) >= MIN_MEANINGFUL_WORDS


def extract_digit_tokens(text: str) -> set:
    return set(DIGIT_TOKEN_REGEX.findall(text or ""))


def clean_sentence_text(raw: str) -> str:
    cleaned = ENTRY_HEADER_PREFIX.sub("", (raw or "").strip())
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if cleaned and cleaned[-1] not in ".!?":
        cleaned += "."
    return cleaned


def split_entries_into_sentences(text: str) -> List[Tuple[int, int, str]]:
    """
    Splits diary entries into (entry_index, sentence_index, sentence_text).
    Higher entry_index indicates a more recent entry when input is chronological.
    """
    blocks = [b.strip() for b in re.split(r"\n\s*\n+", text.strip()) if b.strip()]
    if not blocks:
        blocks = [text.strip()]

    results: List[Tuple[int, int, str]] = []
    sent_counter = 0

    for entry_idx, block in enumerate(blocks):
        body = ENTRY_HEADER_PREFIX.sub("", block).strip()
        raw_sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+|\n+", body) if len(s.strip()) > 10]
        if len(raw_sents) == 1 and ";" in raw_sents[0]:
            parts = [p.strip() for p in raw_sents[0].split(";") if len(p.strip()) > 10]
            if len(parts) >= 2:
                raw_sents = parts

        for s in raw_sents:
            cleaned = clean_sentence_text(s)
            if len(cleaned) > 10:
                results.append((entry_idx, sent_counter, cleaned))
                sent_counter += 1

    return results


def clamp_to_sentences(text: str, min_sentences: int = 2, max_sentences: int = 3) -> str:
    raw_sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", (text or "").strip()) if s.strip()]
    if not raw_sents:
        return ""
    capped = raw_sents[:max_sentences]
    out = []
    for s in capped:
        out.append(s if s[-1] in ".!?" else f"{s}.")
    return " ".join(out)


def verify_no_invented_digits(summary: str, source_text: str) -> bool:
    """
    Checks that every numeric token appearing in the generated summary
    exists somewhere in the source entries.
    """
    source_digits = extract_digit_tokens(source_text)
    summary_digits = extract_digit_tokens(summary)
    return summary_digits.issubset(source_digits)


class BaselineSummarizer:
    """
    Extractive rule-based summarizer tuned for Pakistani court petition entries.
    Extracts sentences verbatim from the case's entries so zero facts are invented.
    """

    method = "baseline"
    model = DEFAULT_BASELINE_MODEL

    def summarize(self, text: str, max_sentences: int = 3) -> Dict[str, object]:
        start = time.perf_counter()

        if not is_meaningful_input(text):
            return {
                "summary": "no summary",
                "has_summary": False,
                "method": "none",
                "model": "none",
                "latency_ms": round((time.perf_counter() - start) * 1000, 2),
            }

        target_cap = max(2, min(3, max_sentences))
        sentences = split_entries_into_sentences(text)

        if not sentences:
            return {
                "summary": "no summary",
                "has_summary": False,
                "method": "none",
                "model": "none",
                "latency_ms": round((time.perf_counter() - start) * 1000, 2),
            }

        max_entry_idx = max(item[0] for item in sentences)
        scored: List[Tuple[float, int, int, str, bool]] = []

        for entry_idx, sent_idx, sent in sentences:
            lower = sent.lower()
            score = 0.0

            # Strongly prioritize the most recent entry (what the court did last)
            if entry_idx == max_entry_idx:
                score += 4.5
            elif entry_idx == max_entry_idx - 1:
                score += 2.0

            # Score court action / order keywords
            order_hits = sum(1 for kw in ORDER_KEYWORDS if kw in lower)
            score += min(order_hits * 1.5, 4.5)

            # Score next date / procedural step cues
            is_next_step = any(kw in lower for kw in NEXT_STEP_KEYWORDS)
            if is_next_step:
                score += 3.0

            # Bonus for concrete dates
            if DATE_REGEX.search(sent):
                score += 1.5

            scored.append((score, entry_idx, sent_idx, sent, is_next_step))

        # Sort highest score first, breaking ties by later sentence index
        ranked = sorted(scored, key=lambda x: (x[0], x[2]), reverse=True)

        chosen: List[Tuple[int, str]] = []
        seen_normalized = set()

        def try_add(sent_idx: int, sent: str) -> bool:
            norm = re.sub(r"\W+", "", sent.lower())
            if norm in seen_normalized:
                return False
            seen_normalized.add(norm)
            chosen.append((sent_idx, sent))
            return True

        # Ensure the top next-step sentence (if any) is represented
        next_step_candidates = [item for item in ranked if item[4]]
        if next_step_candidates:
            top_next = next_step_candidates[0]
            try_add(top_next[2], top_next[3])

        # Fill up to target_cap (2-3 sentences) from highest-scoring sentences
        for item in ranked:
            if len(chosen) >= target_cap:
                break
            try_add(item[2], item[3])

        # Restore chronological order so summary reads naturally
        chosen.sort(key=lambda x: x[0])
        summary_text = " ".join(s for _, s in chosen)

        # If input had only 1 long sentence but > 0 meaningful text, keep it clean
        if not summary_text:
            summary_text = clean_sentence_text(text[:300])

        latency_ms = round((time.perf_counter() - start) * 1000, 2)
        return {
            "summary": summary_text,
            "has_summary": True,
            "method": self.method,
            "model": self.model,
            "latency_ms": latency_ms,
        }


class HuggingFaceSummarizer:
    """
    Optional pre-trained transformer summarizer (Falconsai/text_summarization or
    facebook/bart-large-cnn). Designed for local/offline evaluation because
    torch + transformers exceed Render free tier's 512 MB RAM limit.
    """

    method = "model"

    def __init__(self, model_id: Optional[str] = None):
        self.model = (model_id or os.getenv("HF_MODEL_ID") or DEFAULT_HF_MODEL).strip()
        self._pipeline = None

    def _load_pipeline(self):
        if self._pipeline is not None:
            return self._pipeline
        try:
            from transformers import pipeline  # type: ignore
        except ImportError as exc:
            raise RuntimeError(
                "Hugging Face transformers/torch is not installed in this environment. "
                "Use SUMMARIZER_MODE=baseline in constrained hosting or install CPU torch + transformers locally for evaluation."
            ) from exc

        self._pipeline = pipeline("summarization", model=self.model, device=-1)
        return self._pipeline

    def summarize(self, text: str, max_sentences: int = 3) -> Dict[str, object]:
        start = time.perf_counter()

        if not is_meaningful_input(text):
            return {
                "summary": "no summary",
                "has_summary": False,
                "method": "none",
                "model": "none",
                "latency_ms": round((time.perf_counter() - start) * 1000, 2),
            }

        pipe = self._load_pipeline()
        cleaned_input = re.sub(r"\[[^\]]+\]\s*", "", text).strip()
        input_words = len(cleaned_input.split())
        max_len = max(35, min(90, int(input_words * 0.75)))
        min_len = min(20, max_len - 10)

        output = pipe(
            cleaned_input[:3500],
            max_length=max_len,
            min_length=max(10, min_len),
            do_sample=False,
        )
        raw_summary = (output[0].get("summary_text") or "").strip()
        bounded = clamp_to_sentences(raw_summary, min_sentences=2, max_sentences=max_sentences)

        # Hallucination safety guard: reject invented numbers/dates
        if not verify_no_invented_digits(bounded, text):
            raw_sents = [
                s.strip()
                for s in re.split(r"(?<=[.!?])\s+", bounded)
                if s.strip() and verify_no_invented_digits(s, text)
            ]
            bounded = " ".join(raw_sents[:max_sentences]) if raw_sents else ""

        if not bounded:
            raise RuntimeError("Model output failed numeric factuality check against input entries.")

        latency_ms = round((time.perf_counter() - start) * 1000, 2)
        return {
            "summary": bounded,
            "has_summary": True,
            "method": self.method,
            "model": self.model,
            "latency_ms": latency_ms,
        }


_CACHED_HF_SUMMARIZERS: Dict[str, HuggingFaceSummarizer] = {}


def get_summarizer(mode: Optional[str] = None, model_id: Optional[str] = None):
    selected_mode = (mode or os.getenv("SUMMARIZER_MODE") or "baseline").strip().lower()
    if selected_mode == "model":
        resolved_model = (model_id or os.getenv("HF_MODEL_ID") or DEFAULT_HF_MODEL).strip()
        if resolved_model not in _CACHED_HF_SUMMARIZERS:
            _CACHED_HF_SUMMARIZERS[resolved_model] = HuggingFaceSummarizer(resolved_model)
        return _CACHED_HF_SUMMARIZERS[resolved_model]
    return BaselineSummarizer()
