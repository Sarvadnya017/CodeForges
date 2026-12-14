
"""Run with:  python -m unittest discover -s tests -v   (from the backend folder)"""
import os
import sys
import types
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from brief_logic import (  # noqa: E402
    NotAProjectRequest,
    apply_reply,
    build_analysis,
    check_request_text,
    find_exact,
)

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


REPLY = "Deadline is 30 March. We will send all the photos ourselves. The style can be something simple."


def _first_analysis():
    data = {
        "summary": "A website.",
        "items": [
            {"label": "confirmed", "category": "feature", "point": "Contact form", "quote": "a contact form"},
            {"label": "missing", "category": "date", "point": "No deadline given"},
            {"label": "missing", "category": "responsibility", "point": "Who supplies the photos?"},
            {"label": "unclear", "category": "constraint", "point": "Style is 'modern'", "quote": "modern"},
        ],
        "deliverables": [
            {"title": "Contact form", "status": "confirmed", "quote": "a contact form"},
            {"title": "Gallery", "status": "to_be_confirmed", "quote": ""},
        ],
        "questions": [{"question": "Deadline?", "priority": "high"}],
    }
    return build_analysis(data, REQUEST)


class ReplyLoopTests(unittest.TestCase):
    def _apply(self, ai, reply=REPLY, replies=None):
        first = _first_analysis()
        return first, apply_reply(
            ai, REQUEST, replies or [], reply, first["items"],
            first["deliverables"], first["vague_terms"], first["summary"],
        )

    def test_answered_points_move_to_confirmed_with_verified_quote(self):
        ai = {"item_updates": [
            {"id": 1, "resolved": True, "point": "Deadline: 30 March", "quote": "Deadline is 30 March"},
            {"id": 2, "resolved": True, "point": "Client supplies photos", "quote": "send all the photos ourselves"},
        ]}
        _, out = self._apply(ai)
        by_point = {i["point"]: i for i in out["items"]}
        self.assertEqual(by_point["Deadline: 30 March"]["label"], "confirmed")
        self.assertEqual(by_point["Deadline: 30 March"]["quote"], "Deadline is 30 March")
        self.assertEqual(by_point["Deadline: 30 March"]["source"], "reply")
        self.assertEqual(out["counts"], {"confirmed": 3, "unclear": 1, "missing": 0})
        self.assertEqual([c["kind"] for c in out["changes"]].count("resolved"), 2)
        self.assertIn('[client wrote in reply 1: "Deadline is 30 March"]', out["brief_text"])
        self.assertIn("CLIENT REPLY 1 (QUOTED)", out["brief_text"])

    def test_unverified_quote_keeps_point_open(self):
        ai = {"item_updates": [
            {"id": 1, "resolved": True, "point": "Deadline: 1 April", "quote": "deadline is 1 April"},  # not in reply
        ]}
        first, out = self._apply(ai)
        self.assertEqual(out["items"][1]["label"], "missing")
        self.assertEqual(out["counts"], first["counts"])
        self.assertFalse([c for c in out["changes"] if c["kind"] == "resolved"])

    def test_vague_answer_without_resolution_stays_open(self):
        ai = {"item_updates": [{"id": 3, "resolved": False, "quote": "something simple"}]}
        _, out = self._apply(ai)
        self.assertEqual(out["items"][3]["label"], "unclear")
        self.assertTrue([c for c in out["changes"] if c["kind"] == "still_open" and "modern" in c["point"]])

    def test_confirmed_points_and_bad_ids_are_ignored(self):
        ai = {"item_updates": [
            {"id": 0, "resolved": True, "point": "Changed!", "quote": "Deadline is 30 March"},
            {"id": 99, "resolved": True, "point": "x", "quote": "Deadline is 30 March"},
            {"id": "1", "resolved": True, "point": "x", "quote": "Deadline is 30 March"},
        ]}
        first, out = self._apply(ai)
        self.assertEqual(out["items"][0], first["items"][0])
        self.assertEqual(len(out["items"]), len(first["items"]))

    def test_new_items_need_quote_from_the_reply(self):
        ai = {"new_items": [
            {"label": "confirmed", "category": "date", "point": "Launch on 30 March", "quote": "Deadline is 30 March"},
            {"label": "confirmed", "category": "feature", "point": "Blog", "quote": "we want a blog"},  # invented
        ]}
        _, out = self._apply(ai)
        new = {c["point"]: c for c in out["changes"] if c["kind"] == "new"}
        self.assertEqual(new["Launch on 30 March"]["from_label"], "confirmed")
        self.assertEqual(new["Blog"]["from_label"], "unclear")  # downgraded, not confirmed

    def test_deliverable_confirmed_only_with_real_quote(self):
        ai = {"deliverables": [
            {"title": "Gallery", "status": "confirmed", "quote": "a gallery"},      # in the original request
            {"title": "Shop", "status": "confirmed", "quote": "an online shop"},     # invented
        ]}
        _, out = self._apply(ai)
        d = {x["title"]: x["status"] for x in out["deliverables"]}
        self.assertEqual(d["Gallery"], "confirmed")
        self.assertEqual(d["Shop"], "to_be_confirmed")
        self.assertEqual(d["Contact form"], "confirmed")  # existing one is kept

    def test_questions_cleared_when_nothing_is_open(self):
        first = build_analysis({"items": [{"label": "missing", "category": "date", "point": "No deadline"}]}, REQUEST)
        ai = {"item_updates": [{"id": 0, "resolved": True, "point": "30 March", "quote": "Deadline is 30 March"}],
              "questions": [{"question": "Anything else?", "priority": "low"}]}
        out = apply_reply(ai, REQUEST, [], REPLY, first["items"])
        self.assertEqual(out["questions"], [])
        self.assertEqual(out["counts"]["missing"], 0)

    def test_second_reply_keeps_first_reply_evidence(self):
        ai1 = {"item_updates": [{"id": 1, "resolved": True, "point": "Deadline: 30 March", "quote": "Deadline is 30 March"}]}
        _, out1 = self._apply(ai1)
        ai2 = {"item_updates": [{"id": 3, "resolved": True, "point": "Simple style", "quote": "keep it clean"}]}
        out2 = apply_reply(ai2, REQUEST, out1["replies"], "Please keep it clean and light.",
                           out1["items"], out1["deliverables"], out1["vague_terms"], out1["summary"])
        self.assertEqual(out2["items"][1]["quote"], "Deadline is 30 March")  # kept, still verified
        self.assertEqual(out2["items"][3]["label"], "confirmed")
        self.assertEqual(len(out2["replies"]), 2)
        self.assertIn("CLIENT REPLY 2 (QUOTED)", out2["brief_text"])

    def test_bad_ai_output_raises(self):
        first = _first_analysis()
        with self.assertRaises(ValueError):
            apply_reply("nope", REQUEST, [], REPLY, first["items"])
        with self.assertRaises(ValueError):
            apply_reply({}, REQUEST, [], REPLY, [])


class NotARequestTests(unittest.TestCase):
    def test_local_check_rejects_junk(self):
        for junk in ["hi", "hello there", "a a a a a", "12345 67890 1111", "!!!! ???? ####", "asdf"]:
            self.assertIsNotNone(check_request_text(junk), junk)

    def test_local_check_accepts_real_requests(self):
        for ok in ["Build a modern website quickly.", "I need a logo for my cafe", "5-page bakery site with contact form"]:
            self.assertIsNone(check_request_text(ok), ok)

    def test_ai_can_flag_not_a_request(self):
        with self.assertRaises(NotAProjectRequest):
            build_analysis({"is_project_request": False, "not_a_request_reason": "random text", "items": []}, "qwerty zxcv bnm")

    def test_normal_analysis_unaffected_by_flag(self):
        out = build_analysis({"is_project_request": True, "items": [{"label": "missing", "category": "date", "point": "No deadline"}]}, REQUEST)
        self.assertEqual(out["counts"]["missing"], 1)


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

    def test_generate_rejects_non_request_without_retry(self):
        fake = mock.Mock(return_value={"is_project_request": False, "not_a_request_reason": "random", "items": []})
        with mock.patch.object(self.app_module, "call_gemini", fake):
            res = self.client.post("/generate", json={"request": "my cat likes to sleep on the sofa all day"})
        self.assertEqual(res.status_code, 422)
        self.assertIn("doesn't look like a client project request", res.get_json()["error"])
        self.assertEqual(fake.call_count, 1)

    def test_generate_rejects_too_short_before_calling_ai(self):
        fake = mock.Mock()
        with mock.patch.object(self.app_module, "call_gemini", fake):
            res = self.client.post("/generate", json={"request": "hello"})
        self.assertEqual(res.status_code, 422)
        fake.assert_not_called()

    def _reply_body(self, **over):
        first = _first_analysis()
        body = {"request": REQUEST, "reply": REPLY, "replies": [], "items": first["items"],
                "deliverables": first["deliverables"], "vague_terms": first["vague_terms"], "summary": first["summary"]}
        body.update(over)
        return body

    def test_reply_endpoint_success(self):
        ai = {"item_updates": [{"id": 1, "resolved": True, "point": "Deadline: 30 March", "quote": "Deadline is 30 March"}]}
        with mock.patch.object(self.app_module, "call_gemini_reply", return_value=ai):
            res = self.client.post("/reply", json=self._reply_body())
        body = res.get_json()
        self.assertEqual(res.status_code, 200)
        self.assertEqual(body["counts"]["confirmed"], 2)
        self.assertEqual(len(body["replies"]), 1)

    def test_reply_endpoint_validation(self):
        self.assertEqual(self.client.post("/reply", json=self._reply_body(reply="  ")).status_code, 400)
        self.assertEqual(self.client.post("/reply", json=self._reply_body(items=[])).status_code, 400)
        self.assertEqual(self.client.post("/reply", json=self._reply_body(reply="x" * 10001)).status_code, 413)
        self.assertEqual(self.client.post("/reply", json=self._reply_body(replies=["a"] * 5)).status_code, 400)
        self.assertEqual(self.client.post("/reply", data="nope").status_code, 400)

    def test_reply_endpoint_gemini_failure_is_friendly(self):
        self.app_module.FALLBACK_MODEL = ""
        with mock.patch.object(self.app_module.time, "sleep"), \
             mock.patch.object(self.app_module, "call_gemini_reply", side_effect=ValueError("bad")):
            res = self.client.post("/reply", json=self._reply_body())
        self.assertEqual(res.status_code, 502)
        self.assertIn("try again", res.get_json()["error"].lower())


if __name__ == "__main__":
    unittest.main()
