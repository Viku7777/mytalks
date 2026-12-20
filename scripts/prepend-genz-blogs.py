#!/usr/bin/env python3
"""Prepend the 22 unique GenZ MyTalk posts to data/blogs.json without rewriting old posts."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BLOGS = ROOT / "data" / "blogs.json"
SERIES = ROOT / "data" / "blog-series-genz-22.json"


def main() -> None:
    posts = json.loads(SERIES.read_text(encoding="utf-8"))
    if not isinstance(posts, list) or len(posts) != 22:
        raise SystemExit("Expected 22 posts in %s, got %s" % (SERIES, type(posts)))
    titles = [p["title"] for p in posts]
    if len(set(titles)) != 22:
        raise SystemExit("Titles are not unique")
    slugs = [p["slug"] for p in posts]
    if len(set(slugs)) != 22:
        raise SystemExit("Slugs are not unique")
    inner = json.dumps(posts, indent=2, ensure_ascii=False).strip()
    if not inner.startswith("[") or not inner.endswith("]"):
        raise SystemExit("Series JSON must be an array")
    inner = inner[1:-1].rstrip()
    old = BLOGS.read_text(encoding="utf-8")
    stripped = old.lstrip()
    if not stripped.startswith("["):
        raise SystemExit("blogs.json must start with [")
    existing_slugs = {p.get("slug") for p in json.loads(old)}
    overlap = [s for s in slugs if s in existing_slugs]
    if overlap:
        raise SystemExit("Slug already exists: %s" % overlap)
    combined = "[" + inner + ",\n" + stripped[1:]
    json.loads(combined)  # validate
    BLOGS.write_text(combined, encoding="utf-8")
    print("Prepended 22 posts. Total now:", len(json.loads(combined)))


if __name__ == "__main__":
    main()
