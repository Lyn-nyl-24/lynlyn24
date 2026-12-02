"""Extract the three homotopy columns of IWX 2023 Table 1 (pp. 113–114).

python import-stable-stems.py iwx2023.pdf stable-stems.json
Requires Python 3.10+ and pdftohtml (Poppler) on PATH.
"""
import argparse
import hashlib
import json
import re
import subprocess
import xml.etree.ElementTree as ET
from bisect import bisect_right
from pathlib import Path

PDF = "https://www.numdam.org/item/10.1007/s10240-023-00139-1.pdf"
DIGEST = "3cbfe2c9986fc8f80f0b2832be0b40b72145b830eb3190d0d0b5ff9d3afdf1c0"


def summands(cell):
    if cell == "·":
        return []
    factors = []
    for entry in cell.split("·"):
        match = re.fullmatch(r"(\d+)(?:\^(\d+))?", entry)
        if not match:
            raise ValueError(f"Unrecognized entry: {entry!r} in {cell!r}")
        n, multiplicity = match.groups()
        factors.extend([int(n)] * int(multiplicity or "1"))
    return factors


def table_columns(page, stem_x, columns, first, last):
    # The PDF's text layer separates superscripts (height 5 at zoom 1).
    # Page 114 wraps stem 85's 2-primary alternatives onto a second line.
    texts = page.findall("text")
    anchors = [(i, int(e.attrib["top"]), int(e.text))
               for i, e in enumerate(texts)
               if int(e.attrib["left"]) == stem_x and e.text and e.text.isdecimal()
               and first <= int(e.text) <= last]
    if [stem for _, _, stem in anchors] != list(range(first, last + 1)):
        raise ValueError("Table row anchors changed")
    for i, (begin, y, stem) in enumerate(anchors):
        end = anchors[i + 1][0] if i + 1 < len(anchors) else len(texts)
        parts = ["", "", ""]
        for e in texts[begin + 1:end]:
            top = int(e.attrib["top"])
            if top > y + (15 if stem == 85 else 5):
                continue
            x = int(e.attrib["left"])
            col = bisect_right(columns, x) - 1
            if col < 0 or col > 2:
                continue
            value = "".join(e.itertext()).strip().replace(" ", "")
            if e.attrib["height"] == "5" and value.isdecimal():
                value = "^" + value
            parts[col] += value
        yield [stem, [summands(field) for field in parts[0].split("or")],
               summands(parts[1]), summands(parts[2])]


def extract(pdf):
    if hashlib.sha256(pdf.read_bytes()).hexdigest() != DIGEST:
        raise ValueError("Unexpected PDF. Use the final published NUMDAM copy.")
    xml = subprocess.check_output(["pdftohtml", "-f", "7", "-l", "8", "-xml", "-i",
                                   "-zoom", "1", "-enc", "UTF-8", "-stdout", str(pdf)])
    a, b = ET.fromstring(xml).findall("page")
    return [*table_columns(a, 99, [133, 243, 351, 416], 1, 54),
            *table_columns(b, 85, [113, 216, 317, 402], 55, 90)]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    rows = extract(args.pdf)
    payload = {
        "source": "https://doi.org/10.1007/s10240-023-00139-1",
        "title": "Stable homotopy groups of spheres: from dimension 0 to 90",
        "authors": "Daniel C. Isaksen, Guozhen Wang, Zhouli Xu (2023)",
        "table": 1, "pages": [113,114], "pdf": PDF, "pdfSha256": DIGEST,
        "fields": ["stem","twoTorsionOptions","oddTorsion","periodic"], "rows": rows,
    }
    args.output.write_bytes((json.dumps(payload, separators=(",", ":")) + "\n").encode())
