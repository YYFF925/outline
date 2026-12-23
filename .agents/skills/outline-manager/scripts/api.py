"""Outline HTTP client and same-parent chapter ordering for Fei Wiki."""

import argparse
from http.client import HTTPException, HTTPSConnection
import json
import os
import re
import sys
from urllib.parse import urlsplit


def post(method, body):
    """Send one authenticated request without following redirects or logging secrets."""
    origin = urlsplit(os.environ.get("OUTLINE_ORIGIN", ""))
    key = os.environ.get("OUTLINE_API_KEY")
    if (origin.scheme != "https" or not origin.hostname or origin.username is not None
            or origin.path not in ("", "/") or origin.query or origin.fragment or not key):
        raise ValueError("Set a trusted HTTPS OUTLINE_ORIGIN and inject OUTLINE_API_KEY.")
    if not key.isascii() or not key.isprintable():
        raise ValueError("Invalid API key format.")
    if not re.fullmatch(r"[a-zA-Z]+\.[a-zA-Z]+", method):
        raise ValueError("Expected a method such as documents.info.")
    connection = HTTPSConnection(origin.hostname, origin.port, timeout=60)
    try:
        connection.request("POST", "/api/" + method, json.dumps(body), {
            "Authorization": "Bearer " + key,
            "Content-Type": "application/json",
            "Accept": "application/json",
        })
        response = connection.getresponse()
        if not 200 <= response.status < 300:
            raise ValueError(f"{method} returned HTTP {response.status}.")
        limit = 16 * 1024 * 1024
        data = response.read(limit + 1)
        if len(data) > limit:
            raise ValueError("Outline response exceeds 16 MiB.")
        return json.loads(data)
    finally:
        connection.close()


def chapters(body, call=post):
    """List, place one, or reorder all direct children using saved document IDs."""
    parent = body.get("parentDocumentId")
    collection = body.get("collectionId")
    if not parent or not collection:
        raise ValueError("Specify collectionId and parentDocumentId.")

    def read():
        roots = call("collections.documents", {"id": collection})["data"]
        for category in roots:
            if category["title"].strip() == "默认":
                continue
            stack = list(category["children"])
            while stack:
                node = stack.pop()
                if node["id"] == parent:
                    return [{"id": c["id"], "title": c["title"]} for c in node["children"]]
                stack.extend(node.get("children", []))
        raise ValueError("Parent must be a published unit or chapter in a named category.")

    rows = read()
    current = [row["id"] for row in rows]
    options = set(body) - {"collectionId", "parentDocumentId"}
    if not options:
        return rows
    if options == {"id", "position"}:
        target = body["position"]
        if type(target) is not int or not 1 <= target <= len(current) or body["id"] not in current:
            raise ValueError("Expected a direct child ID and a one-based final position.")
        moves = [(target - 1, body["id"])]
    elif options == {"ids"}:
        ids = body["ids"]
        if (not isinstance(ids, list) or not all(isinstance(i, str) for i in ids)
                or sorted(ids) != sorted(current)):
            raise ValueError("Supply every direct child ID exactly once.")
        moves = enumerate(ids)
    else:
        raise ValueError("Use ids or both id and position.")

    for target, doc_id in moves:
        source = current.index(doc_id)
        if source == target:
            continue
        call("documents.move", {
            "id": doc_id, "collectionId": collection, "parentDocumentId": parent,
            "index": target + 1 if source < target else target,
        })
        current.insert(target, current.pop(source))
        rows = read()
        if [row["id"] for row in rows] != current:
            raise ValueError("Order changed during the operation. Read the tree again.")
    return rows


def main():
    """Accept a JSON object as a command argument or through UTF-8 stdin."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("method")
    parser.add_argument("body", nargs="?", default="{}")
    args = parser.parse_args()
    body = json.load(sys.stdin.buffer) if args.body == "-" else json.loads(args.body)
    if not isinstance(body, dict):
        raise ValueError("Expected a JSON object.")
    result = chapters(body) if args.method == "chapters.order" else post(args.method, body)
    sys.stdout.buffer.write((json.dumps(result, ensure_ascii=False) + "\n").encode("utf-8"))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, HTTPException, KeyError) as exc:
        sys.exit(f"Outline request failed: {exc}. Check the saved state before retrying.")
