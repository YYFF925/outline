"""Offline checks for the outline-manager chapter commands."""

import unittest

from api import chapters


class ChapterOrderTest(unittest.TestCase):
    def setUp(self):
        self.body = {"collectionId": "domain", "parentDocumentId": "unit"}
        self.nodes = [
            {"id": "a", "title": "Welcome", "children": [{"id": "nested"}]},
            {"id": "b", "title": "2. Original", "children": []},
            {"id": "c", "title": "Welcome", "children": []},
        ]
        self.moves = []

    def call(self, method, body):
        if method == "collections.documents":
            self.assertEqual(body, {"id": "domain"})
            unit = {"id": "unit", "children": self.nodes}
            return {"data": [{"title": "Guides", "children": [unit]}]}
        self.assertEqual(method, "documents.move")
        self.assertEqual(body, {**self.body, "id": body["id"], "index": body["index"]})
        self.moves.append((body["id"], body["index"]))
        source = next(i for i, n in enumerate(self.nodes) if n["id"] == body["id"])
        target = body["index"] - int(source < body["index"])
        self.nodes.insert(target, self.nodes.pop(source))

    def test_move_to_last_and_back(self):
        chapters({**self.body, "id": "a", "position": 3}, self.call)
        self.assertEqual(self.nodes[-1]["children"], [{"id": "nested"}])
        chapters({**self.body, "id": "a", "position": 1}, self.call)
        self.assertEqual(self.moves, [("a", 3), ("a", 0)])

    def test_reverse_without_renumbering_and_repeat(self):
        order = {**self.body, "ids": ["c", "b", "a"]}
        before = chapters(self.body, self.call)
        self.assertEqual(chapters(order, self.call), before[::-1])
        self.assertEqual(chapters(order, self.call), before[::-1])
        self.assertEqual(self.moves, [("c", 0), ("b", 1)])

    def test_reject_invalid_targets_before_writing(self):
        for options in ({"ids": ["a", "b"]}, {"ids": ["a", "b", "b"]},
                        {"ids": ["a", "b", "nested"]}, {"id": "a", "position": 0},
                        {"parentDocumentId": "missing"}):
            with self.assertRaises(ValueError):
                chapters({**self.body, **options}, self.call)
        self.assertFalse(self.moves)

    def test_stop_if_tree_differs_after_first_move(self):
        def stale(method, body):
            if method == "documents.move":
                self.moves.append(body)
                return {}
            return self.call(method, body)

        with self.assertRaisesRegex(ValueError, "Order changed"):
            chapters({**self.body, "ids": ["c", "b", "a"]}, stale)
        self.assertEqual(len(self.moves), 1)
