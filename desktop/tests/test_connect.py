import unittest
import urllib.error
import urllib.parse
import urllib.request

from astro_wizard.firebase import ConnectServer

SESSION = {"refreshToken": "a-long-refresh-token", "uid": "u1", "apiKey": "key", "projectId": "demo-astro"}


class Connect(unittest.TestCase):
    def setUp(self):
        self.received = []
        self.server = ConnectServer(self.received.append)
        self.server.start()
        self.addCleanup(self.server.join, 5)
        self.addCleanup(self.server.stop)

    def post(self, path="/connect", headers=None, **changes):
        form = {"state": self.server.state, **SESSION, **changes}
        request = urllib.request.Request(
            f"http://127.0.0.1:{self.server.port}{path}",
            urllib.parse.urlencode(form).encode(), headers or {})
        try:
            with urllib.request.urlopen(request, timeout=5) as answer:
                return answer.status
        except urllib.error.HTTPError as error:
            return error.code

    def test_takes_the_session_once(self):
        self.assertEqual(self.post(), 200)
        self.assertEqual(self.received, [SESSION])
        self.server.join(5)
        with self.assertRaises(OSError):
            self.post()
        self.assertEqual(len(self.received), 1)

    def test_refuses_anything_else_and_goes_on_waiting(self):
        for name, changes in {
            "wrong state": {"state": "guess"},
            "no state": {"state": ""},
            "state with accents": {"state": "é"},
            "no token": {"refreshToken": ""},
            "another host in the project": {"projectId": "evil.example/x"},
            "a path in the user": {"uid": "u1/../u2"},
            "another path": {"path": "/other"},
            "another host name": {"headers": {"Host": "evil.example"}},
        }.items():
            with self.subTest(name):
                self.assertEqual(self.post(**changes), 400)
        try:
            self.assertEqual(self.post(refreshToken="a" * 20_000), 400)
        except OSError:
            pass  # it isn't even read, so the connection can close first
        self.assertEqual(self.received, [])
        self.assertEqual(self.post(), 200)

    def test_stops_waiting(self):
        server = ConnectServer(self.received.append, seconds=0)
        server.start()
        server.join(3)
        self.assertFalse(server.is_alive())
