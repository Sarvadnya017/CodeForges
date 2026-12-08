"""Run with:  python -m unittest discover -s tests -v   (from the backend folder)"""
import os
import sys
import types
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from brief_logic import build_analysis, find_exact  # noqa: E402

REQUEST = "Build a modern website quickly.\nIt needs a contact form and a gallery."


class BriefLogicTests(unittest.TestCase):
    def test_find_exact_ignores_case_and_whitespace(self):
        self.assertEqual(find_exact("MODERN   website", REQUEST), "modern website")
        self.assertIsNone(find_exact("online shop", REQUEST))
        self.assertIsNone(find_exact("", REQUEST))

    def test_unverified_confirmed_item_is_moved_to_unclear(self):
        data = {"items": [
            {"label": "confirmed", "category": "feature", "point": "Online payments", "quote": "accept card payments"},
            {"label": "confirmed", "category": "feature", "point": "Contact form", "quote": "a contact form"},
        ]}
        result = build_analysis(data, REQUEST)
        labels = {i["point"]: i["label"] for i in result["items"]}
        self.assertEqual(labels["Online payments"], "unclear")
        self.assertEqual(labels["Contact form"], "confirmed")
        self.assertNotIn("Online payments", result["brief_text"].split("ORIGINAL REQUEST")[0].split("Features".upper())[1].split("CONSTRAINTS")[0].replace("client wording is unclear: Online payments", ""))

    def test_brief_uses_only_confirmed_and_marks_rest_tbc(self):
        data = {"items": [
            {"label": "confirmed", "category": "feature", "point": "Contact form", "quote": "a contact form"},
            {"label": "unclear", "category": "constraint", "point": "Style is 'modern'", "quote": "modern"},
            {"label": "missing", "category": "date", "point": "No deadline", "quote": ""},
        ]}
        brief = build_analysis(data, REQUEST)["brief_text"]
        self.assertIn("- Contact form", brief)
        self.assertIn("DEADLINE AND DATES\n- To be confirmed", brief)
        self.assertIn("DEFINITION OF DONE\n- To be confirmed", brief)
        self.assertIn("> Build a modern website quickly.", brief)  # original request quoted

    def test_deliverable_without_real_quote_is_not_confirmed(self):
        data = {
            "items": [{"label": "missing", "category": "date", "point": "No deadline"}],
            "deliverables": [
                {"title": "Gallery", "status": "confirmed", "quote": "a gallery"},
                {"title": "Admin panel", "status": "confirmed", "quote": "an admin panel"},
            ],
        }
        d = {x["title"]: x["status"] for x in build_analysis(data, REQUEST)["deliverables"]}
        self.assertEqual(d["Gallery"], "confirmed")
        self.assertEqual(d["Admin panel"], "to_be_confirmed")

    def test_vague_terms_must_appear_in_request(self):
        data = {
            "items": [{"label": "missing", "category": "date", "point": "No deadline"}],
            "vague_terms": [{"term": "quickly", "reason": "no date"}, {"term": "ASAP", "reason": "x"}],
        }
        terms = [t["term"] for t in build_analysis(data, REQUEST)["vague_terms"]]
        self.assertEqual(terms, ["quickly"])

    def test_questions_sorted_by_priority(self):
        data = {
            "items": [{"label": "missing", "category": "date", "point": "No deadline"}],
            "questions": [
                {"question": "Colour?", "priority": "low"},
                {"question": "Deadline?", "priority": "high"},
                "Pages?",
            ],
        }
        qs = [q["question"] for q in build_analysis(data, REQUEST)["questions"]]
        self.assertEqual(qs, ["Deadline?", "Pages?", "Colour?"])

    def test_empty_or_bad_ai_output_raises(self):
        with self.assertRaises(ValueError):
            build_analysis({"items": []}, REQUEST)
        with self.assertRaises(ValueError):
            build_analysis("not a dict", REQUEST)


class ApiTests(unittest.TestCase):
    def setUp(self):
        # Stub the Gemini SDK so the API can be tested without a key or network.
        google = types.ModuleType("google")
        genai = types.ModuleType("google.genai")
        genai.Client = mock.MagicMock()
        google.genai = genai
        self._patch = mock.patch.dict(sys.modules, {"google": google, "google.genai": genai})
        self._patch.start()
        os.environ["GEMINI_API_KEY"] = "test-key"
        sys.modules.pop("app", None)
        import app as app_module  # noqa: E402
        self.app_module = app_module
        self.client = app_module.app.test_client()

    def tearDown(self):
        self._patch.stop()
        sys.modules.pop("app", None)

    def test_health(self):
        self.assertEqual(self.client.get("/health").get_json(), {"status": "ok"})

    def test_rejects_empty_and_invalid_input(self):
        self.assertEqual(self.client.post("/generate", json={"request": "   "}).status_code, 400)
        self.assertEqual(self.client.post("/generate", data="nope").status_code, 400)
        self.assertEqual(self.client.post("/generate", json={"request": "x" * 10001}).status_code, 413)

    def test_success_flow(self):
        good = {"summary": "s", "items": [
            {"label": "confirmed", "category": "feature", "point": "Contact form", "quote": "a contact form"}]}
        with mock.patch.object(self.app_module, "call_gemini", return_value=good):
            res = self.client.post("/generate", json={"request": REQUEST})
        body = res.get_json()
        self.assertEqual(res.status_code, 200)
        self.assertTrue(body["success"])
        self.assertEqual(body["counts"]["confirmed"], 1)

    def test_invalid_answers_are_retried_then_fail_cleanly(self):
        self.app_module.FALLBACK_MODEL = ""
        with mock.patch.object(self.app_module.time, "sleep"), \
             mock.patch.object(self.app_module, "call_gemini", side_effect=ValueError("bad")) as m:
            res = self.client.post("/generate", json={"request": REQUEST})
        self.assertEqual(res.status_code, 502)
        self.assertEqual(m.call_count, 2)

    def test_overloaded_model_falls_back_to_second_model(self):
        class Overloaded(Exception):
            code = 503
        good = {"items": [{"label": "missing", "category": "date", "point": "No deadline"}]}
        calls = []

        def fake(request_text, model=None):
            calls.append(model)
            if model != "backup-model":
                raise Overloaded("503 UNAVAILABLE")
            return good

        self.app_module.FALLBACK_MODEL = "backup-model"
        with mock.patch.object(self.app_module.time, "sleep"), \
             mock.patch.object(self.app_module, "call_gemini", side_effect=fake):
            res = self.client.post("/generate", json={"request": REQUEST})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(calls[-1], "backup-model")
        self.assertEqual(len(calls), 3)

    def test_persistent_overload_returns_friendly_503(self):
        class Overloaded(Exception):
            code = 503
        self.app_module.FALLBACK_MODEL = ""
        with mock.patch.object(self.app_module.time, "sleep"), \
             mock.patch.object(self.app_module, "call_gemini", side_effect=Overloaded("x")):
            res = self.client.post("/generate", json={"request": REQUEST})
        self.assertEqual(res.status_code, 503)
        self.assertIn("busy", res.get_json()["error"])


if __name__ == "__main__":
    unittest.main()
