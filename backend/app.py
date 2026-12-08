import json
import os
import re
import time
from typing import Any

from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from google import genai

from brief_logic import build_analysis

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
    if not API_KEY:
        app.logger.error("GEMINI_API_KEY is not configured.")
        return jsonify({"success": False, "error": "Server configuration error: Gemini API key is missing."}), 500

    # Attempt order: main model, main model again, then the fallback model.
    models = [MODEL_NAME, MODEL_NAME]
    if FALLBACK_MODEL and FALLBACK_MODEL != MODEL_NAME:
        models.append(FALLBACK_MODEL)

    last_error: Exception | None = None
    last_status = None
    for attempt, model in enumerate(models, start=1):
        try:
            data = call_gemini(client_request, model)
            result = build_analysis(data, client_request)
            return jsonify({"success": True, **result}), 200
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


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "5000")), debug=False)
