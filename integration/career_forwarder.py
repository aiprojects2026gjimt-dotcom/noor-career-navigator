"""Reference helper for a Python callback. Only after Meta signature verification.
Needs integration with actual live webhook. Never deploy blindly.
"""
import json
import os
import re
from urllib.request import Request, build_opener, HTTPRedirectHandler

_STOP = re.compile(r"^(stop|unsubscribe|opt[\s-]?out|stop messages|stop marketing|stop sending messages)[.!\s]*$", re.I)
_ENTRY = re.compile(r"^(ug|career)[.!\s]*$", re.I)

class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def _forward(payload):
    origin = os.getenv("CAREER_BRIDGE_ORIGIN", "")
    secret = os.getenv("CAREER_BRIDGE_SECRET", "")
    if not re.fullmatch(r"https://[a-z0-9-]+\.vercel\.app", origin) or not re.fullmatch(r"[a-fA-F0-9]{64}", secret):
        raise RuntimeError("Configure UG production origin and bridge secret")
    req = Request(origin + "/api/career-bridge",
                  data=json.dumps(payload).encode("utf-8"),
                  headers={"Content-Type": "application/json", "X-Career-Bridge": secret},
                  method="POST")
    with build_opener(_NoRedirect()).open(req, timeout=20) as r:
        return json.load(r)

def forward_career_message(value, message):
    phone_id = str(value.get("metadata", {}).get("phone_number_id", ""))
    if phone_id != os.getenv("WA_PHONE_NUMBER_ID"):
        return False
    text = (message.get("text") or {}).get("body", "").strip()
    interactive = message.get("interactive") or {}
    button_id = ((message.get("button") or {}).get("payload") or
                 (interactive.get("button_reply") or {}).get("id") or
                 (interactive.get("list_reply") or {}).get("id") or "")
    stop = bool(_STOP.fullmatch(text))
    if not stop and not _ENTRY.fullmatch(text) and not str(button_id).startswith("career_"):
        return False
    contact = next((c for c in value.get("contacts", []) if c.get("wa_id") == message.get("from")), None)
    try:
        _forward({"action": "message", "phoneNumberId": phone_id, "message": message, "contact": contact})
    except Exception:
        # Do not log student details or token. Production router must reconcile failures.
        if not stop:
            raise
        print("UG opt-out forwarding failed; preserve global STOP handling")
    return not stop  # STOP must continue to global opt-out handler.

def forward_career_status(value, status):
    phone_id = str(value.get("metadata", {}).get("phone_number_id", ""))
    if phone_id != os.getenv("WA_PHONE_NUMBER_ID") or not str(status.get("biz_opaque_callback_data", "")).startswith("career:"):
        return False
    _forward({"action": "status", "phoneNumberId": phone_id, "status": status})
    return True
