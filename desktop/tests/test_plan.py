import json
import unittest
from pathlib import Path

from astro_wizard.plan import count_study_days, is_routine_day, plan_track, routine_streak

CASES = json.loads((Path(__file__).parents[2] / "shared/test-cases/plan.json").read_text("utf-8"))


class Plan(unittest.TestCase):
    """The website runs the same cases, so both work out the same day."""

    def each(self, group):
        self.assertTrue(CASES[group])
        for case in CASES[group]:
            with self.subTest(group, name=case["name"]):
                yield case

    def test_count_study_days(self):
        for c in self.each("countStudyDays"):
            self.assertEqual(count_study_days(c["from"], c["to"], c["studyDays"]), c["expected"])

    def test_plan_track(self):
        for c in self.each("planTrack"):
            plan = plan_track(c["track"], c["today"])
            self.assertEqual({key: plan[key] for key in c["expected"]}, c["expected"])

    def test_is_routine_day(self):
        for c in self.each("isRoutineDay"):
            self.assertEqual(is_routine_day(c["days"], c["day"]), c["expected"])

    def test_routine_streak(self):
        for c in self.each("routineStreak"):
            self.assertEqual(routine_streak(c["days"], c["doneDays"], c["today"]), c["expected"])
