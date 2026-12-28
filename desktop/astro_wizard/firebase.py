"""Firebase over plain HTTP, so that PySide6 is the only package to install."""
import hmac
import json
import re
import secrets
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer

TIMEOUT = 15


class SignedOut(Exception):
    """The sign-in is gone: a new password, a deleted account..."""


# ---------- Firestore values ----------
def to_value(value) -> dict:
    if value is None:
        return {"nullValue": None}
    if isinstance(value, bool):  # before int: True is an int in Python
        return {"booleanValue": value}
    if isinstance(value, int):
        return {"integerValue": str(value)}
    if isinstance(value, str):
        return {"stringValue": value}
    if isinstance(value, datetime):
        return {"timestampValue": value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")}
    if isinstance(value, list):
        return {"arrayValue": {"values": [to_value(item) for item in value]}}
    if isinstance(value, dict):
        return {"mapValue": {"fields": to_fields(value)}}
    raise TypeError(f"No Firestore value for {type(value).__name__}")


def from_value(value: dict):
    kind, content = next(iter(value.items()))
    if kind == "integerValue":
        return int(content)
    if kind == "arrayValue":
        return [from_value(item) for item in content.get("values", [])]
    if kind == "mapValue":
        return from_fields(content.get("fields", {}))
    return content


def read_time(value: str) -> datetime:
    """Without the fraction, which can have more digits than Python 3.10 reads."""
    return datetime.fromisoformat(value[:19] + "+00:00")


def to_fields(data: dict) -> dict:
    return {key: to_value(value) for key, value in data.items()}


def from_fields(fields: dict) -> dict:
    return {key: from_value(value) for key, value in fields.items()}


def _document(raw: dict) -> dict:
    return {"id": raw["name"].rsplit("/", 1)[1], **from_fields(raw.get("fields", {}))}


# ---------- client ----------
class Firebase:
    """`session` is what the website sent: refreshToken, uid, apiKey and projectId."""

    def __init__(self, session: dict, emulators: bool = False):
        self.session = session
        self.id_token = None
        self.expires = 0.0
        auth = "http://127.0.0.1:9099/securetoken.googleapis.com" if emulators \
            else "https://securetoken.googleapis.com"
        store = "http://127.0.0.1:8080" if emulators else "https://firestore.googleapis.com"
        self.token_url = f"{auth}/v1/token?key={session['apiKey']}"
        self.database = f"projects/{session['projectId']}/databases/(default)/documents"
        self.root = f"{store}/v1/{self.database}"
        self.user = f"users/{session['uid']}"

    def token(self) -> str:
        if not self.id_token or time.time() > self.expires - 120:
            body = urllib.parse.urlencode({
                "grant_type": "refresh_token",
                "refresh_token": self.session["refreshToken"],
            }).encode()
            try:
                with urllib.request.urlopen(self.token_url, body, TIMEOUT) as answer:
                    result = json.load(answer)
            except urllib.error.HTTPError as error:
                if error.code in (400, 403):
                    raise SignedOut from None
                raise
            self.id_token = result["id_token"]
            self.expires = time.time() + int(result["expires_in"])
        return self.id_token

    def _request(self, method: str, url: str, body: dict | None = None):
        request = urllib.request.Request(
            url, json.dumps(body).encode() if body is not None else None, method=method,
            headers={"Authorization": f"Bearer {self.token()}", "Content-Type": "application/json"})
        with urllib.request.urlopen(request, timeout=TIMEOUT) as answer:
            return json.load(answer)

    def read_all(self, collection: str) -> list[dict]:
        documents, page = [], ""
        while True:
            url = f"{self.root}/{self.user}/{collection}?pageSize=300&pageToken={urllib.parse.quote(page)}"
            result = self._request("GET", url)
            documents += [_document(raw) for raw in result.get("documents", [])]
            page = result.get("nextPageToken", "")
            if not page:
                return documents

    def find(self, collection: str, field: str, value) -> list[dict]:
        result = self._request("POST", f"{self.root}/{self.user}:runQuery", {"structuredQuery": {
            "from": [{"collectionId": collection}],
            "where": {"fieldFilter": {"field": {"fieldPath": field}, "op": "EQUAL",
                                      "value": to_value(value)}}}})
        return [_document(row["document"]) for row in result if "document" in row]

    def read(self, path: str) -> tuple[dict, str, datetime] | None:
        """The document, when it changed (for `unchanged`) and the time on the server, because
        this computer's clock can be wrong. None when the document doesn't exist."""
        [answer] = self._request("POST", f"{self.root}:batchGet",
                                 {"documents": [f"{self.database}/{self.user}/{path}"]})
        if "found" not in answer:
            return None
        return _document(answer["found"]), answer["found"]["updateTime"], read_time(answer["readTime"])

    def replace(self, path: str, data: dict) -> None:
        self._request("PATCH", f"{self.root}/{self.user}/{path}", {"fields": to_fields(data)})

    # These two fail when the document changed since `unchanged`. They use `commit` because the
    # emulator doesn't understand that condition in a web address.
    def update_unchanged(self, path: str, data: dict, unchanged: str) -> str:
        """Returns when it changed now."""
        result = self.commit([self.changing(path, data, unchanged)])
        return result["writeResults"][0]["updateTime"]

    def delete_unchanged(self, path: str, unchanged: str) -> None:
        self.commit([self.deleting(path, unchanged)])

    # Writes for `commit`, which saves all of them or none
    def changing(self, path: str, data: dict, unchanged: str) -> dict:
        return {"update": {"name": f"{self.database}/{self.user}/{path}", "fields": to_fields(data)},
                "updateMask": {"fieldPaths": list(data)},
                "currentDocument": {"updateTime": unchanged}}

    def creating(self, path: str, data: dict) -> dict:
        return {"update": {"name": f"{self.database}/{self.user}/{path}", "fields": to_fields(data)},
                "currentDocument": {"exists": False}}

    def deleting(self, path: str, unchanged: str) -> dict:
        return {"delete": f"{self.database}/{self.user}/{path}",
                "currentDocument": {"updateTime": unchanged}}

    def commit(self, writes: list[dict]) -> dict:
        return self._request("POST", f"{self.root}:commit", {"writes": writes})

    def create(self, collection: str, data: dict) -> None:
        self._request("POST", f"{self.root}/{self.user}/{collection}", {"fields": to_fields(data)})

    def update_profile(self, data: dict) -> None:
        self._update(f"{self.root}/{self.user}", data)

    def update(self, path: str, data: dict) -> None:
        self._update(f"{self.root}/{self.user}/{path}", data)

    def _update(self, url: str, data: dict) -> None:
        """Fails when the document doesn't exist, instead of creating half of it."""
        query = [("updateMask.fieldPaths", field) for field in data]
        query.append(("currentDocument.exists", "true"))
        self._request("PATCH", f"{url}?{urllib.parse.urlencode(query)}", {"fields": to_fields(data)})

    def change_list(self, path: str, field: str, value, add: bool) -> None:
        """Adds or removes one value, without overwriting what other devices did."""
        operation = "appendMissingElements" if add else "removeAllFromArray"
        self._request("POST", f"{self.root}:commit", {"writes": [{
            "transform": {"document": f"{self.database}/{self.user}/{path}",
                          "fieldTransforms": [{"fieldPath": field,
                                               operation: {"values": [to_value(value)]}}]},
            "currentDocument": {"exists": True}}]})


# ---------- connecting ----------
SESSION = {
    "refreshToken": r"[\w.~+/=-]{10,4000}",
    "uid": r"[\w-]{1,128}",
    "apiKey": r"[\w-]{1,100}",
    "projectId": r"[a-z0-9-]{1,60}",
}
DONE = "The wizard is connected. You can close this tab."
REFUSED = "This link doesn't work any more. Choose Connect in the wizard's menu again."


def read_session(form: dict, state: str) -> dict | None:
    if not hmac.compare_digest(form.get("state", "").encode(), state.encode()):
        return None
    session = {key: form.get(key, "") for key in SESSION}
    valid = all(re.fullmatch(SESSION[key], value) for key, value in session.items())
    return session if valid else None


class ConnectServer(threading.Thread):
    """Waits on this computer for the website to send the sign-in. Takes it only once."""

    def __init__(self, on_session, seconds: float = 600):
        super().__init__(daemon=True)
        self.state = secrets.token_urlsafe(24)
        self.finished = False
        self.deadline = time.monotonic() + seconds
        outer = self

        class Handler(BaseHTTPRequestHandler):
            timeout = 5

            def log_message(self, *_):  # the default writes requests to a log
                pass

            def do_POST(self):
                length = self.headers.get("Content-Length", "")
                size = int(length) if length.isdigit() else 0
                # Read even when it is refused, or Windows cuts the answer off
                body = self.rfile.read(size).decode(errors="replace") if size <= 10_000 else ""
                session = None
                if self.path == "/connect" and not outer.finished \
                        and self.headers.get("Host") == f"127.0.0.1:{outer.port}":
                    session = read_session(dict(urllib.parse.parse_qsl(body)), outer.state)
                if session:
                    outer.finished = True
                    on_session(session)
                page = (f"<!doctype html><title>Astro</title><body style='background:#f1e6d4;"
                        f"color:#242435;font:20px Georgia,serif;text-align:center;padding:20vh 16px'>"
                        f"{DONE if session else REFUSED}").encode()
                self.send_response(200 if session else 400)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(page)))
                self.end_headers()
                self.wfile.write(page)

        self.server = HTTPServer(("127.0.0.1", 0), Handler)
        self.server.timeout = 0.5
        self.port = self.server.server_address[1]

    def run(self):
        while not self.finished and time.monotonic() < self.deadline:
            self.server.handle_request()
        self.server.server_close()

    def stop(self):
        self.finished = True
