"""Pure helper logic for BriefReady (no Flask / Gemini imports, so it is easy to test).

Responsibilities
- Validate and clean the structured JSON returned by the AI.
- Verify every quoted phrase really exists in the client's original request.
  A "Confirmed" item whose quote cannot be found is moved to "Unclear" so the
  tool never presents an unsupported assumption as a confirmed requirement.
- Build the draft brief from CONFIRMED items only. Anything unresolved is
  written as "To be confirmed".
"""
import re
from typing import Any, Optional

LABELS = ("confirmed", "unclear", "missing")
CATEGORIES = ("deliverable", "feature", "constraint", "date", "responsibility", "acceptance", "other")
PRIORITIES = ("high", "medium", "low")

# Brief sections: (category key, heading shown in the brief)
BRIEF_SECTIONS = (
    ("deliverable", "Deliverables / scope"),
    ("feature", "Features"),
    ("constraint", "Constraints (budget, technology, style, etc.)"),
    ("date", "Deadline and dates"),
    ("responsibility", "Responsibilities (who provides what)"),
    ("acceptance", "Definition of done"),
)

TBC = "To be confirmed"

# 1:1 character replacements so positions in the translated text match the original.
_TYPO = str.maketrans({
    "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"',
    "\u2013": "-", "\u2014": "-", "\u00a0": " ",
})


def find_exact(phrase: Any, request: str) -> Optional[str]:
    """Return the exact text from `request` that matches `phrase` (ignoring case,
    whitespace differences and typographic quotes), or None if it is not present."""
    if not isinstance(phrase, str):
        return None
    tokens = phrase.translate(_TYPO).split()
    if not tokens:
        return None
    pattern = r"\s+".join(re.escape(t) for t in tokens)
    match = re.search(pattern, request.translate(_TYPO), flags=re.IGNORECASE)
    if not match:
        return None
    return request[match.start():match.end()]


def _clean_str(value: Any, limit: int = 600) -> str:
    return value.strip()[:limit] if isinstance(value, str) else ""


def normalise_items(raw_items: Any, request: str) -> list[dict]:
    items: list[dict] = []
    if not isinstance(raw_items, list):
        return items
    for raw in raw_items:
        if not isinstance(raw, dict):
            continue
        label = _clean_str(raw.get("label"), 30).lower()
        point = _clean_str(raw.get("point"))
        if label not in LABELS or not point:
            continue
        category = _clean_str(raw.get("category"), 30).lower()
        if category not in CATEGORIES:
            category = "other"
        note = _clean_str(raw.get("note"), 400)
        quote = ""

        if label in ("confirmed", "unclear"):
            exact = find_exact(raw.get("quote"), request)
            if exact:
                quote = exact
            elif label == "confirmed":
                # Evidence could not be verified -> never present it as confirmed.
                label = "unclear"
                note = (note + " " if note else "") + (
                    "Moved to Unclear: no matching phrase was found in the original request."
                )
        items.append({
            "label": label,
            "point": point,
            "category": category,
            "quote": quote,
            "note": note,
        })
    return items


def normalise_vague_terms(raw_terms: Any, request: str) -> list[dict]:
    terms: list[dict] = []
    seen: set[str] = set()
    if not isinstance(raw_terms, list):
        return terms
    for raw in raw_terms:
        if not isinstance(raw, dict):
            continue
        exact = find_exact(raw.get("term"), request)
        if not exact or exact.lower() in seen:
            continue
        seen.add(exact.lower())
        terms.append({"term": exact, "reason": _clean_str(raw.get("reason"), 300)})
    return terms


def normalise_deliverables(raw_items: Any, request: str) -> list[dict]:
    out: list[dict] = []
    if not isinstance(raw_items, list):
        return out
    for raw in raw_items:
        if not isinstance(raw, dict):
            continue
        title = _clean_str(raw.get("title"), 200)
        if not title:
            continue
        status = _clean_str(raw.get("status"), 30).lower()
        quote = find_exact(raw.get("quote"), request) or ""
        # A deliverable is only "confirmed" when it is backed by a real quote.
        if status != "confirmed" or not quote:
            status = "to_be_confirmed"
        out.append({"title": title, "status": status, "quote": quote})
    return out


def normalise_questions(raw_items: Any) -> list[dict]:
    out: list[dict] = []
    if not isinstance(raw_items, list):
        return out
    for raw in raw_items:
        if isinstance(raw, str):
            raw = {"question": raw}
        if not isinstance(raw, dict):
            continue
        question = _clean_str(raw.get("question"), 400)
        if not question:
            continue
        priority = _clean_str(raw.get("priority"), 20).lower()
        if priority not in PRIORITIES:
            priority = "medium"
        out.append({"question": question, "priority": priority})
    order = {p: i for i, p in enumerate(PRIORITIES)}
    out.sort(key=lambda q: order[q["priority"]])  # stable: keeps AI order inside a priority
    return out[:10]


def build_brief_text(items: list[dict], request: str) -> str:
    """Draft brief built ONLY from confirmed items. Unresolved fields = 'To be confirmed'."""
    lines = ["PROJECT BRIEF (DRAFT - for client confirmation)", ""]
    for key, heading in BRIEF_SECTIONS:
        lines.append(heading.upper())
        confirmed = [i for i in items if i["label"] == "confirmed" and i["category"] == key]
        unclear = [i for i in items if i["label"] == "unclear" and i["category"] == key]
        if confirmed:
            for item in confirmed:
                suffix = f' [client wrote: "{item["quote"]}"]' if item["quote"] else ""
                lines.append(f"- {item['point']}{suffix}")
        else:
            lines.append(f"- {TBC}")
        for item in unclear:
            lines.append(f"- {TBC} - client wording is unclear: {item['point']}")
        lines.append("")

    other = [i for i in items if i["label"] == "confirmed" and i["category"] == "other"]
    if other:
        lines.append("OTHER CONFIRMED DETAILS")
        for item in other:
            suffix = f' [client wrote: "{item["quote"]}"]' if item["quote"] else ""
            lines.append(f"- {item['point']}{suffix}")
        lines.append("")

    lines.append("ORIGINAL REQUEST (QUOTED)")
    for line in request.strip().splitlines():
        lines.append(f"> {line}" if line.strip() else ">")
    return "\n".join(lines).strip()


def build_analysis(data: Any, request: str) -> dict:
    """Turn the raw AI JSON into the validated API response body (without 'success')."""
    if not isinstance(data, dict):
        raise ValueError("The AI response must be a JSON object.")

    items = normalise_items(data.get("items"), request)
    if not items:
        raise ValueError("The AI response did not contain any review items.")

    return {
        "original_request": request,
        "summary": _clean_str(data.get("summary"), 800),
        "items": items,
        "vague_terms": normalise_vague_terms(data.get("vague_terms"), request),
        "deliverables": normalise_deliverables(data.get("deliverables"), request),
        "questions": normalise_questions(data.get("questions")),
        "brief_text": build_brief_text(items, request),
        "counts": {label: sum(1 for i in items if i["label"] == label) for label in LABELS},
    }
