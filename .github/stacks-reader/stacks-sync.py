"""Collect one bounded batch of official full entries in a disposable data checkout."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

ORIGIN = "https://stacks.math.columbia.edu/data/tag/"
TAG = re.compile(r"[0-9A-Z]{4}")
KINDS = set("definition lemma theorem proposition corollary example exercise remark remarks situation".split())
HEADINGS = {"chapter", "section", "subsection", "subsubsection"}
ARCHIVE = Path(__file__).resolve().parents[1] / "data/stacks-reader/manifest.json"


def fetch(tag, endpoint):
    if not TAG.fullmatch(tag) or endpoint not in {"structure", "content/full"}:
        raise ValueError("Invalid official endpoint")
    for attempt in range(4):
        try:
            request = Request(ORIGIN + tag + "/" + endpoint, headers={"User-Agent": "Lynlyn24-Stacks-reader/1"})
            with urlopen(request, timeout=30) as response:
                raw = response.read(16_000_001)
                if len(raw) > 16_000_000:
                    raise ValueError("Unexpected response size for " + tag)
                return raw.decode("utf8")
        except (HTTPError, URLError, TimeoutError) as error:
            if attempt == 3 or isinstance(error, HTTPError) and error.code not in {408, 429, 500, 502, 503, 504}:
                raise
            delay = error.headers.get("Retry-After", "") if isinstance(error, HTTPError) else ""
            if delay.isdigit() and int(delay) > 60:
                raise
            time.sleep(max(2 ** attempt, int(delay) if delay.isdigit() else 0))


def sources(repo):
    def git(*args):
        return subprocess.check_output(["git", "-C", str(repo), *args]).decode("utf8")
    revision = git("rev-parse", "HEAD").strip()
    def read(path):
        return git("show", revision + ":" + path)
    labels = {}
    for line in read("tags/tags").splitlines():
        if line and not line.startswith("#"):
            tag, label = line.split(",")
            if not TAG.fullmatch(tag) or tag in labels or not label:
                raise ValueError("Invalid upstream tag registry")
            labels[tag] = label
    parts = [tag for tag, label in labels.items() if label.startswith("book-part-")]
    if not parts:
        raise ValueError("No registered book parts")
    # Include adjacent proofs and unlabelled prose in the dirty unit. An edit
    # to a section can therefore enqueue more entries than actually changed.
    by_label = {label: tag for tag, label in labels.items()}
    signatures, dependencies = {}, {}
    preamble = sha256(read("preamble.tex").encode()).digest()
    for path in git("ls-tree", "--name-only", revision).splitlines():
        if not path.endswith(".tex"):
            continue
        chapter = path[:-4]
        if chapter + "-section-phantom" not in by_label:
            continue
        for section in re.split(r"(?m)(?=^\\(?:sub)*section(?:\[|\{))", read(path)):
            signature = sha256(preamble + chapter.encode() + section.encode()).hexdigest()[:24]
            refs = re.findall(r"\\(?:eqref|pageref|ref|autoref)\{([^{}\n]+)\}|\\hyperref\[([^\]\n]+)\]", section)
            dependencies[signature] = sorted({target for a, b in refs
                                              if (target := by_label.get(chapter + "-" + (a or b)) or by_label.get(a or b))})
            for label in re.findall(r"\\label\{([^{}\n]+)\}", section):
                tag = by_label.get(chapter + "-" + label)
                if tag:
                    signatures[tag] = signature
    return revision, labels, parts, signatures, dependencies


def read_structure(parts, getter):
    entries, seen = {}, {}
    def visit(node, trail):
        tag, kind, number = node["tag"], node["type"], node["reference"]
        if not TAG.fullmatch(tag) or tag in seen or not isinstance(number, str) or not number:
            raise ValueError("Invalid or duplicate structure node " + str(tag))
        seen[tag] = number
        if kind in KINDS:
            if not trail or not re.fullmatch(r"\d+(?:\.\d+)+", number):
                raise ValueError("Invalid formal entry " + tag)
            entries[tag] = [kind, number, trail]
        if kind in HEADINGS:
            trail = trail + [[tag, node.get("name") or number]]
        for child in node.get("children", []):
            visit(child, trail)
    for part in parts:
        root = json.loads(getter(part, "structure"))
        if root["tag"] != part or root["type"] != "part" or not root.get("children"):
            raise ValueError("Incomplete part " + part)
        visit(root, [])
    return entries, seen


def fingerprint(signature, meta):
    return sha256(json.dumps([signature, meta], ensure_ascii=False).encode()).hexdigest()[:32]


def select(entries, signatures, archive, state, limit, today, dirty=frozenset()):
    # Reserve part of multi-entry batches for oldest entries, including content-only
    # changes whose dependency lives outside the edited section.
    priority, rotation = [], []
    for tag, meta in entries.items():
        current = fingerprint(signatures.get(tag), meta)
        old_stamp, checked = state.get(tag, [None, "0001-01-01"])
        if tag in dirty or old_stamp != current or (today - date.fromisoformat(checked)).days >= 60:
            rank = 2
            if tag not in archive and tag not in state:
                rank = 0
            elif tag in dirty or (tag in state and old_stamp != current):
                rank = 1
            priority.append((rank, checked, tag, current))
            rotation.append((checked, tag, current))
    selected = {}
    rotation_slots = max(1, limit // 4) if limit > 1 else 0
    for _, _, tag, stamp in sorted(priority)[:limit - rotation_slots]:
        selected[tag] = stamp
    for _, tag, stamp in sorted(rotation):
        if len(selected) >= limit:
            break
        selected[tag] = stamp
    return selected


def collect(repo, data, stage, limit, archive_file=ARCHIVE):
    revision, labels, parts, signatures, dependencies = sources(repo)
    entries, seen = read_structure(parts, fetch)
    # A referenced item can move even when its citing section has no Git diff.
    sections = {key: fingerprint(key, [(tag, seen.get(tag)) for tag in refs]) for key, refs in dependencies.items()}
    signatures = {tag: sections[key] for tag, key in signatures.items()}
    base = json.loads(archive_file.read_bytes())
    archive = {tag for _, packed in base["groups"] for tag in re.findall(r".{4}", packed)}
    state_path = data / "state.json"
    prior = json.loads(state_path.read_bytes()) if state_path.exists() else {}
    previous = re.findall(r".{4}", json.loads((data/"catalog.json").read_bytes())["active"]) if prior else archive
    missing = (set(previous) & labels.keys()) - seen.keys()
    if missing or len(entries) < len(previous) * 0.95:
        raise ValueError("Incomplete official structure; retaining the previous edition: " + str(sorted(missing)[:8]))
    state = prior.copy()  # Retain the last verified edition of withdrawn formal entries.
    today = datetime.now(timezone.utc).date()
    observed_path = data / "observed.json"
    previous_scan = json.loads(observed_path.read_bytes()) if observed_path.exists() else {}
    observed = {tag: fingerprint(signatures.get(tag), meta) for tag, meta in entries.items()}
    old_observed = previous_scan.get("signatures", {})
    dirty = ({tag for tag in old_observed.keys() & observed.keys() if old_observed[tag] != observed[tag]}
             | set(previous_scan.get("pending", ()))) & entries.keys()
    selected = select(entries, signatures, archive, state, limit, today, dirty)
    if not prior:
        examples = {tag: observed[tag] for tag in ("015I", "003E") if tag in entries}
        selected = dict(list((examples | selected).items())[:limit])
    stage.mkdir()
    def read(tag):
        return [tag, *entries[tag], fetch(tag, "content/full"), today.isoformat()]
    with (stage/"input.jsonl").open("w", encoding="utf8", newline="\n") as stream:
        with ThreadPoolExecutor(max_workers=3) as pool:
            for row in pool.map(read, selected):
                stream.write(json.dumps(row) + "\n")
    for tag, stamp in selected.items():
        state[tag] = [stamp, today.isoformat()]
    catalog = {"version": 1, "checked": today.isoformat(), "sourceRevision": revision,
               "active": "".join(sorted(entries)), "ready": "".join(sorted(state.keys() & entries.keys())),
               "historical": "".join(sorted(state.keys() - entries.keys()))}
    scan = {"signatures": observed, "pending": sorted(dirty - selected.keys())}
    for filename, value in (("state.json", state), ("catalog.json", catalog), ("observed.json", scan)):
        (stage/filename).write_text(json.dumps(value, separators=(",",":"), sort_keys=True) + "\n", encoding="utf8", newline="\n")
    print(f"{len(entries)} official entries, {len(selected)} full responses, {len(state)} checked entries", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for arg in ("upstream", "data", "stage"):
        parser.add_argument(arg, type=Path)
    parser.add_argument("--limit", type=int, default=256, choices=range(1, 513), metavar="1..512")
    parser.add_argument("--archive", type=Path, default=ARCHIVE)
    args = parser.parse_args()
    collect(args.upstream, args.data, args.stage, args.limit, args.archive)
