import json
import os
import re
import time
from typing import Any

from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from google import genai

from brief_logic import (
    MAX_REPLIES,
    NOT_A_REQUEST_MESSAGE,
    NotAProjectRequest,
    apply_reply,
    build_analysis,
    check_request_text,
    normalise_items,
)

load_dotenv()

app = Flask(__name__)

# Set ALLOWED_ORIGINS (comma separated) on Render to restrict CORS to your frontend,
# e.g. ALLOWED_ORIGINS=https://briefready.onrender.com . Default allows all origins.
_origins = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "*").split(",") if o.strip()]
CORS(app, origins=_origins or "*")

MODEL_NAME = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
# Optional: a second model to try if the main model keeps failing. Empty = disabled.
FALLBACK_MODEL = os.getenv("GEMINI_FALLBACK_MODEL", "")
RETRY_DELAY_SECONDS = 2
TRANSIENT_STATUS = (429, 500, 502, 503, 504)
API_KEY = os.getenv("GEMINI_API_KEY")
MAX_REQUEST_CHARS = 10000

SYSTEM_INSTRUCTIONS = """
You are BriefReady. You review ONE project request that a client sent to a
freelancer or small team, and you separate what the client really said from what
is vague or missing. You do NOT guess what the client meant.

Classify every point with exactly one label:
- "confirmed": a detail the client stated clearly and specifically.
- "unclear": the client mentioned it, but the wording is vague or open to more
  than one meaning (e.g. "modern", "simple", "fast", "ASAP", "a few pages").
- "missing": an important decision the request does not settle at all
  (e.g. deadline, number of pages, who supplies content, budget, definition of done).

FIRST decide whether the text is really a client's request for work (something to be
built, designed, written or done). Greetings, random or meaningless text, a question
about something else, a story, code, or a product review are NOT project requests.
If it is not a project request, set "is_project_request" to false, give a short
"not_a_request_reason", and return empty lists. Otherwise set it to true.

Rules:
- Use only what is explicitly written in the request. Never invent prices, dates,
  technologies, platforms, quantities, features or responsibilities.
- For "confirmed" and "unclear" items you MUST give "quote": a short phrase
  (about 3-15 words) copied EXACTLY, word for word, from the request. Do not
  paraphrase inside "quote". For "missing" items use an empty string for "quote".
- "category" must be one of: deliverable, feature, constraint, date,
  responsibility, acceptance, other.
  (constraint = budget, technology, style, platform; date = deadline or dates;
  responsibility = who provides or does what; acceptance = what "done" means)
- "vague_terms": list vague words/phrases that appear in the request, copied exactly,
  with a short reason why they need clarification.
- "deliverables": things the client asked to be produced. Use status "confirmed"
  only when clearly stated (and give the exact quote); otherwise "to_be_confirmed".
  Do not add generic deliverables the client never mentioned.
- "questions": short, concrete questions for the client about the unclear and
  missing points. "priority" is high, medium or low (high = blocks starting work).
  Give at most 8 questions.
- If the request is very short or vague, most items should be "unclear" or "missing".
- Write in the same language as the request where practical.
- Return only valid JSON, no markdown.
"""

OUTPUT_SHAPE = {
    "is_project_request": True,
    "not_a_request_reason": "only when is_project_request is false",
    "summary": "1-2 sentences describing only what the client explicitly asked for.",
    "items": [
        {
            "label": "confirmed | unclear | missing",
            "category": "deliverable | feature | constraint | date | responsibility | acceptance | other",
            "point": "The requirement, vague wording, or missing decision, in plain words.",
            "quote": "Exact phrase copied from the request (empty string for missing).",
            "note": "Optional: why it is unclear or why it matters.",
        }
    ],
    "vague_terms": [{"term": "exact vague word from the request", "reason": "why it needs clarification"}],
    "deliverables": [{"title": "Deliverable", "status": "confirmed | to_be_confirmed", "quote": "exact phrase or empty"}],
    "questions": [{"question": "Question for the client", "priority": "high | medium | low"}],
}


REPLY_INSTRUCTIONS = """
You are BriefReady. A freelancer sent questions to a client about a project request.
Now the client has REPLIED. Review the reply against the open points. You do NOT guess.

You get: the ORIGINAL REQUEST, earlier client replies (if any), a numbered list of
CURRENT POINTS (each with id, label and text) and the NEW CLIENT REPLY.

Rules:
- Only points labelled "unclear" or "missing" can be updated. Never change "confirmed" points.
- A point is "resolved" ONLY if the NEW CLIENT REPLY clearly settles it. Then give
  "quote": a short phrase (about 3-15 words) copied EXACTLY, word for word, from the
  NEW CLIENT REPLY, and "point": the settled requirement in plain words.
- If the reply does not answer a point, or answers it vaguely ("soon", "something simple"),
  do NOT include it as resolved. Leave it out of item_updates.
- "new_items": genuinely new requirements or open issues raised by the reply. Use the same
  fields as items (label confirmed | unclear | missing, category, point, quote, note);
  "quote" must be copied exactly from the NEW CLIENT REPLY (empty string for missing).
- "deliverables": only deliverables that are new or newly settled by the reply
  (status "confirmed" needs an exact "quote" from any client text, otherwise "to_be_confirmed").
- "questions": short follow-up questions ONLY about points that are still open after this
  reply (at most 8, priority high | medium | low). Empty list if nothing is open.
- Use only what is written. Never invent prices, dates, technologies or features.
- Return only valid JSON, no markdown.
"""

REPLY_OUTPUT_SHAPE = {
    "item_updates": [{"id": 0, "resolved": True, "point": "settled requirement in plain words", "quote": "exact phrase from the NEW CLIENT REPLY"}],
    "new_items": [{"label": "confirmed | unclear | missing", "category": "deliverable | feature | constraint | date | responsibility | acceptance | other", "point": "text", "quote": "exact phrase from the reply or empty", "note": "optional"}],
    "deliverables": [{"title": "Deliverable", "status": "confirmed | to_be_confirmed", "quote": "exact phrase or empty"}],
    "questions": [{"question": "Follow-up question", "priority": "high | medium | low"}],
}


def _parse_json(text: str) -> Any:
    """Parse JSON, tolerating accidental Markdown code fences."""
    cleaned = text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        start, end = cleaned.find("{"), cleaned.rfind("}")
        if start < 0 or end <= start:
            raise ValueError("Gemini did not return a JSON object.")
        try:
            return json.loads(cleaned[start:end + 1])
        except json.JSONDecodeError as exc:
            raise ValueError("Gemini returned malformed JSON.") from exc


def call_gemini(client_request: str, model: str | None = None) -> Any:
    """Call Gemini once and return parsed JSON. Raises ValueError on a bad response."""
    client = genai.Client(api_key=API_KEY)
    prompt = (
        f"{SYSTEM_INSTRUCTIONS}\n\n"
        f"Return a JSON object with exactly these top-level fields:\n"
        f"{json.dumps(OUTPUT_SHAPE, ensure_ascii=False)}\n\n"
        f"CLIENT REQUEST:\n{client_request}"
    )
    response = client.models.generate_content(
        model=model or MODEL_NAME,
        contents=prompt,
        config={"response_mime_type": "application/json", "temperature": 0.2},
    )
    raw_text = getattr(response, "text", None)
    if not raw_text:
        raise ValueError("Gemini returned an empty response.")
    return _parse_json(raw_text)


def call_gemini_reply(request_text: str, replies: list[str], items: list[dict], reply: str, model: str | None = None) -> Any:
    """Ask Gemini to review one client reply against the open points. Raises ValueError on a bad response."""
    client = genai.Client(api_key=API_KEY)
    numbered = [
        {"id": i, "label": it["label"], "point": it["point"]}
        for i, it in enumerate(items)
    ]
    earlier = "\n\n".join(f"REPLY {n}:\n{r}" for n, r in enumerate(replies, start=1)) or "(none)"
    prompt = (
        f"{REPLY_INSTRUCTIONS}\n\n"
        f"Return a JSON object with exactly these top-level fields:\n"
        f"{json.dumps(REPLY_OUTPUT_SHAPE, ensure_ascii=False)}\n\n"
        f"ORIGINAL REQUEST:\n{request_text}\n\n"
        f"EARLIER CLIENT REPLIES:\n{earlier}\n\n"
        f"CURRENT POINTS:\n{json.dumps(numbered, ensure_ascii=False)}\n\n"
        f"NEW CLIENT REPLY:\n{reply}"
    )
    response = client.models.generate_content(
        model=model or MODEL_NAME,
        contents=prompt,
        config={"response_mime_type": "application/json", "temperature": 0.2},
    )
    raw_text = getattr(response, "text", None)
    if not raw_text:
        raise ValueError("Gemini returned an empty response.")
    return _parse_json(raw_text)


@app.get("/health")
def health():
    return jsonify({"status": "ok"}), 200


@app.post("/generate")
def generate():
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify({"success": False, "error": "Request body must be valid JSON."}), 400

    client_request = body.get("request")
    if not isinstance(client_request, str) or not client_request.strip():
        return jsonify({"success": False, "error": "Please provide a non-empty project request."}), 400
    client_request = client_request.strip()
    if len(client_request) > MAX_REQUEST_CHARS:
        return jsonify({"success": False, "error": f"Request is too long (maximum {MAX_REQUEST_CHARS:,} characters)."}), 413
    problem = check_request_text(client_request)
    if problem:
        return jsonify({"success": False, "error": problem}), 422
    if not API_KEY:
        app.logger.error("GEMINI_API_KEY is not configured.")
        return jsonify({"success": False, "error": "Server configuration error: Gemini API key is missing."}), 500

    return _run_with_retries(
        lambda model: build_analysis(call_gemini(client_request, model), client_request)
    )


def _run_with_retries(work):
    """Run work(model) with one retry and an optional fallback model; return a Flask response."""
    # Attempt order: main model, main model again, then the fallback model.
    models = [MODEL_NAME, MODEL_NAME]
    if FALLBACK_MODEL and FALLBACK_MODEL != MODEL_NAME:
        models.append(FALLBACK_MODEL)

    last_error: Exception | None = None
    last_status = None
    for attempt, model in enumerate(models, start=1):
        try:
            result = work(model)
            return jsonify({"success": True, **result}), 200
        except NotAProjectRequest:
            # The AI says this is not a project request: tell the user, do not retry.
            return jsonify({"success": False, "error": NOT_A_REQUEST_MESSAGE}), 422
        except ValueError as exc:  # unusable AI answer -> try again
            app.logger.warning("Attempt %d (%s): invalid Gemini response: %s", attempt, model, exc)
            last_error, last_status = exc, None
        except Exception as exc:  # network errors, quota, overload, API errors
            last_status = getattr(exc, "code", None) or getattr(exc, "status_code", None)
            app.logger.warning("Attempt %d (%s) failed: %s", attempt, model, exc)
            last_error = exc
            if last_status not in TRANSIENT_STATUS:
                return jsonify({"success": False, "error": "Brief generation failed. Please try again."}), 502
        if attempt < len(models):
            time.sleep(RETRY_DELAY_SECONDS * attempt)

    if last_status in (429, 503):
        return jsonify({"success": False, "error": "The AI service is very busy right now. Please wait a minute and try again."}), 503
    app.logger.warning("Giving up after %d attempts: %s", len(models), last_error)
    return jsonify({"success": False, "error": "The AI returned an invalid response. Please try again."}), 502


@app.post("/reply")
def reply_review():
    """Improvement 2: review the client's reply and update the analysis."""
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify({"success": False, "error": "Request body must be valid JSON."}), 400

    original = body.get("request")
    reply = body.get("reply")
    items = body.get("items")
    prev = body.get("replies", [])
    if not isinstance(original, str) or not original.strip():
        return jsonify({"success": False, "error": "The original request is missing."}), 400
    if not isinstance(reply, str) or not reply.strip():
        return jsonify({"success": False, "error": "Please paste the client's reply first."}), 400
    if not isinstance(items, list) or not items:
        return jsonify({"success": False, "error": "Analyse the request first, then add the client's reply."}), 400
    if not isinstance(prev, list) or not all(isinstance(r, str) for r in prev):
        return jsonify({"success": False, "error": "Earlier replies must be a list of text."}), 400
    original, reply = original.strip(), reply.strip()
    prev = [r.strip() for r in prev if r.strip()]
    if len(original) > MAX_REQUEST_CHARS or len(reply) > MAX_REQUEST_CHARS or any(len(r) > MAX_REQUEST_CHARS for r in prev):
        return jsonify({"success": False, "error": f"Text is too long (maximum {MAX_REQUEST_CHARS:,} characters each)."}), 413
    if len(prev) >= MAX_REPLIES:
        return jsonify({"success": False, "error": f"You can add up to {MAX_REPLIES} client replies per brief. Start a new brief to continue."}), 400
    if not API_KEY:
        app.logger.error("GEMINI_API_KEY is not configured.")
        return jsonify({"success": False, "error": "Server configuration error: Gemini API key is missing."}), 500

    clean_items = normalise_items(items, "\n\n".join([original] + prev))
    if not clean_items:
        return jsonify({"success": False, "error": "Analyse the request first, then add the client's reply."}), 400

    return _run_with_retries(
        lambda model: apply_reply(
            call_gemini_reply(original, prev, clean_items, reply, model),
            original, prev, reply, items,
            body.get("deliverables"), body.get("vague_terms"),
            body.get("summary") if isinstance(body.get("summary"), str) else "",
        )
    )


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "5000")), debug=False)
