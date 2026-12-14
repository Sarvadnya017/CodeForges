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
        source = "reply" if raw.get("source") == "reply" else "request"
        try:
            rnd = int(raw.get("round") or 0)
        except (TypeError, ValueError):
            rnd = 0
        items.append({
            "label": label,
            "point": point,
            "category": category,
            "quote": quote,
            "note": note,
            "source": source,
            "round": max(0, min(rnd, 20)) if source == "reply" else 0,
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


def _client_wrote(item: dict) -> str:
    if not item["quote"]:
        return ""
    where = f" in reply {item['round']}" if item.get("source") == "reply" and item.get("round") else ""
    return f' [client wrote{where}: "{item["quote"]}"]'


def build_brief_text(items: list[dict], request: str, replies: Optional[list[str]] = None) -> str:
    """Draft brief built ONLY from confirmed items. Unresolved fields = 'To be confirmed'."""
    lines = ["PROJECT BRIEF (DRAFT - for client confirmation)", ""]
    for key, heading in BRIEF_SECTIONS:
        lines.append(heading.upper())
        confirmed = [i for i in items if i["label"] == "confirmed" and i["category"] == key]
        unclear = [i for i in items if i["label"] == "unclear" and i["category"] == key]
        if confirmed:
            for item in confirmed:
                lines.append(f"- {item['point']}{_client_wrote(item)}")
        else:
            lines.append(f"- {TBC}")
        for item in unclear:
            lines.append(f"- {TBC} - client wording is unclear: {item['point']}")
        lines.append("")

    other = [i for i in items if i["label"] == "confirmed" and i["category"] == "other"]
    if other:
        lines.append("OTHER CONFIRMED DETAILS")
        for item in other:
            lines.append(f"- {item['point']}{_client_wrote(item)}")
        lines.append("")

    lines.append("ORIGINAL REQUEST (QUOTED)")
    for line in request.strip().splitlines():
        lines.append(f"> {line}" if line.strip() else ">")
    for n, reply in enumerate(replies or [], start=1):
        lines.append("")
        lines.append(f"CLIENT REPLY {n} (QUOTED)")
        for line in reply.strip().splitlines():
            lines.append(f"> {line}" if line.strip() else ">")
    return "\n".join(lines).strip()


class NotAProjectRequest(Exception):
    """The pasted text is not a client's request for work, so there is nothing to review."""


NOT_A_REQUEST_MESSAGE = (
    "This doesn't look like a client project request, so there is nothing to review. "
    "Paste a message where a client asks for work (for example a website, an app, a design "
    "or a report) and try again."
)
TOO_SHORT_MESSAGE = (
    "That is too short to review. Paste the client's full request, at least one or two sentences "
    "that say what they want built or done."
)


def check_request_text(text: str) -> Optional[str]:
    """Cheap offline check before calling the AI. Returns an error message, or None if the text is usable."""
    words = re.findall(r"\w+", text, flags=re.UNICODE)
    letters = sum(1 for ch in text if ch.isalpha())
    if len(words) < 3 or letters < 10 or len({w.lower() for w in words}) < 3:
        return TOO_SHORT_MESSAGE
    if letters < 0.4 * len(re.sub(r"\s", "", text)):  # mostly digits or symbols
        return NOT_A_REQUEST_MESSAGE
    return None


def build_analysis(data: Any, request: str) -> dict:
    """Turn the raw AI JSON into the validated API response body (without 'success')."""
    if not isinstance(data, dict):
        raise ValueError("The AI response must be a JSON object.")

    if data.get("is_project_request") is False:
        raise NotAProjectRequest(_clean_str(data.get("not_a_request_reason"), 300))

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


# --------------------------------------------------------------------------
# Improvement 2: client-reply loop
# --------------------------------------------------------------------------
MAX_REPLIES = 5
MAX_NEW_ITEMS = 8


def merge_deliverables(existing: list[dict], incoming: list[dict]) -> list[dict]:
    """Keep every existing deliverable; upgrade to confirmed only with a verified quote."""
    merged = [dict(d) for d in existing]
    index = {d["title"].lower(): d for d in merged}
    for d in incoming:
        key = d["title"].lower()
        if key in index:
            if index[key]["status"] != "confirmed" and d["status"] == "confirmed":
                index[key]["status"] = "confirmed"
                index[key]["quote"] = d["quote"]
        else:
            merged.append(dict(d))
            index[key] = merged[-1]
    return merged


def apply_reply(
    data: Any,
    request: str,
    replies: list[str],
    reply: str,
    items_in: Any,
    deliverables_in: Any = None,
    vague_terms_in: Any = None,
    summary: str = "",
) -> dict:
    """Merge the AI's review of a client reply into the existing analysis.

    Safety rules (same spirit as Round 2):
    - An open point (unclear/missing) moves to Confirmed ONLY if the AI gives a quote
      that really appears in the client's latest reply. Otherwise it stays open.
    - Confirmed points are never changed by a reply.
    - New points found in the reply are verified against the reply text too.
    """
    if not isinstance(data, dict):
        raise ValueError("The AI response must be a JSON object.")

    previous_corpus = "\n\n".join([request] + replies)
    corpus = previous_corpus + "\n\n" + reply
    round_no = len(replies) + 1

    items = normalise_items(items_in, previous_corpus)
    if not items:
        raise ValueError("There are no existing review items to update.")

    changes: list[dict] = []
    resolved_ids: set[int] = set()

    raw_updates = data.get("item_updates")
    if isinstance(raw_updates, list):
        for raw in raw_updates:
            if not isinstance(raw, dict):
                continue
            idx = raw.get("id")
            if isinstance(idx, bool) or not isinstance(idx, int) or not 0 <= idx < len(items):
                continue
            item = items[idx]
            if item["label"] == "confirmed" or idx in resolved_ids:
                continue
            if raw.get("resolved") is not True:
                continue
            quote = find_exact(raw.get("quote"), reply)
            if not quote:  # no real evidence in the reply -> stays open
                continue
            from_label = item["label"]
            item["label"] = "confirmed"
            item["point"] = _clean_str(raw.get("point")) or item["point"]
            item["quote"] = quote
            item["note"] = ""
            item["source"] = "reply"
            item["round"] = round_no
            resolved_ids.add(idx)
            changes.append({"kind": "resolved", "point": item["point"], "quote": quote, "from_label": from_label})

    for idx, item in enumerate(items):
        if item["label"] in ("unclear", "missing") and idx not in resolved_ids:
            changes.append({"kind": "still_open", "point": item["point"], "quote": "", "from_label": item["label"]})

    existing_points = {i["point"].lower() for i in items}
    new_items = normalise_items(data.get("new_items"), reply)[:MAX_NEW_ITEMS]
    for item in new_items:
        if item["point"].lower() in existing_points:
            continue
        existing_points.add(item["point"].lower())
        item["source"] = "reply"
        item["round"] = round_no
        items.append(item)
        changes.append({"kind": "new", "point": item["point"], "quote": item["quote"], "from_label": item["label"]})

    deliverables = merge_deliverables(
        normalise_deliverables(deliverables_in, previous_corpus),
        normalise_deliverables(data.get("deliverables"), corpus),
    )

    open_items = [i for i in items if i["label"] != "confirmed"]
    questions = normalise_questions(data.get("questions")) if open_items else []

    all_replies = replies + [reply]
    return {
        "original_request": request,
        "summary": _clean_str(summary, 800),
        "items": items,
        "vague_terms": normalise_vague_terms(vague_terms_in, previous_corpus),
        "deliverables": deliverables,
        "questions": questions,
        "brief_text": build_brief_text(items, request, all_replies),
        "counts": {label: sum(1 for i in items if i["label"] == label) for label in LABELS},
        "replies": all_replies,
        "changes": changes,
    }
