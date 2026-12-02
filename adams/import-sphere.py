"""Rebuild an Adams atlas from Lin–Wang–Xu v126.3.cw49, CC BY 4.0.

Download https://zenodo.org/records/14875701/files/kervaire_csv.rar then run
  python import-sphere.py kervaire_csv.rar sphere.json
  python import-sphere.py kervaire_csv.rar cofibers/Ceta.js --spectrum Ceta
Use Python 3.10+ and a RAR-capable bsdtar (tar.exe on current Windows).
"""
import argparse
import csv
import hashlib
import io
import json
import shutil
import subprocess
from collections import Counter, defaultdict
from pathlib import Path


ARCHIVE = "5c447901c2f12e0d404a5c60ac8915936d84e00dcf9686de26685a7748cef08a"
HASHES = {
    "basis": "6a337964ad3ac02b729a46fd839dced7cb6764d14d4cea413163987eba8de871",
    "generators": "3c4e45a1e28837e651e729bee14e7c62a99f797bc650d69e8a79aec13a762c72",
    "ss": "1bda3eb3509a1741ef9d87e6e90210c75b5b3be483c5c6f7d0e17c456f1fc062",
}
MAX_T = 261  # Table 1, S0. Table 11 guarantees complete d2 through t=176.
MAX_STEM = 126
LAST_PAGE = 13
COFIBERS = ("C2", "Ceta", "Cnu", "Csigma")
COFIBER_SOURCE_T = 200  # Table 1, all four two-cell modules.
COFIBER_STEM, COFIBER_T = 32, 48  # Display cuts, applied after replay.


def assert_hash(data, expected):
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError("Unexpected SHA-256. Use the pinned Zenodo files.")


def read_tables(archive, spectrum="S0"):
    assert_hash(archive.read_bytes(), ARCHIVE)
    tar = shutil.which("bsdtar") or shutil.which("tar")
    if not tar:
        raise SystemExit("Install bsdtar with RAR support.")
    def read(spec, name):
        member = f"kervaire_csv/{spec}_AdamsE2_{name}.csv"
        data = subprocess.check_output([tar, "-xOf", str(archive), member])
        if spec == "S0":
            assert_hash(data, HASHES[name])
        return list(csv.DictReader(io.StringIO(data.decode("utf-16"))))

    tables = {name: read(spectrum, name) for name in HASHES}
    if spectrum != "S0":
        tables["ring_generators"] = read("S0", "generators")
    return tables


def indices(value):
    if value == "[NULL]":
        return None
    return list(map(int, value.split(","))) if value else []


def bits(ids):
    result = 0
    for i in ids:
        result ^= 1 << i
    return result


def support(mask):
    while mask:
        bit = mask & -mask
        yield bit.bit_length() - 1
        mask ^= bit


def reduce_vector(vector, pivots):
    for pivot in sorted(pivots, reverse=True):
        if vector & (1 << pivot):
            vector ^= pivots[pivot]
    return vector


def span(vectors):
    pivots = {}
    for vector in vectors:
        vector = reduce_vector(vector, pivots)
        if vector:
            pivots[vector.bit_length() - 1] = vector
    return pivots


def inverse_basis(vectors):
    # Each pivot carries its preimage in the adapted (staircase) basis.
    pivots = {}
    for i, vector in enumerate(vectors):
        preimage = 1 << i
        while vector:
            pivot = vector.bit_length() - 1
            if pivot not in pivots:
                pivots[pivot] = vector, preimage
                break
            other, trace = pivots[pivot]
            vector ^= other
            preimage ^= trace
        else:
            raise ValueError("Dependent staircase basis")
    return pivots


def coordinates(vector, inverse):
    result = 0
    while vector:
        other, preimage = inverse[vector.bit_length() - 1]
        vector ^= other
        result ^= preimage
    return result


def apply_columns(vector, columns):
    result = 0
    for i in support(vector):
        if columns[i] is None:
            return None
        result ^= columns[i]
    return result


def map_evidence(domain, images, boundaries):
    """Use known columns in C(target)/B, carrying a source lift on every pivot."""
    pivots, cycles = {}, []
    for representative, image in zip(domain, images):
        if image is None:
            continue
        image = reduce_vector(image, boundaries)
        while image:
            pivot = image.bit_length() - 1
            if pivot not in pivots:
                pivots[pivot] = image, representative
                break
            other, trace = pivots[pivot]
            image ^= other
            representative ^= trace
        else:
            cycles.append(representative)
    return cycles, [(source, image) for image, source in pivots.values()]


def quotient_basis(cycles, boundaries):
    if cycles is None or boundaries is None:
        return None
    chosen = dict(boundaries)
    result = []
    for cycle in cycles:
        residual = reduce_vector(cycle, chosen)
        if residual:
            chosen[residual.bit_length() - 1] = residual
            result.append(reduce_vector(cycle, boundaries))
    return result


def offset(degree, r):
    n, s = degree
    return n - 1, s + r


def known_zero(degree, max_t=MAX_T):
    n, s = degree
    return n < 0 or s < 0 or n + s <= max_t


def get_space(spaces, degree, empty, max_t=MAX_T):
    # Missing in Table 1's range means a zero-dimensional E2 group.
    return spaces.get(degree, empty if known_zero(degree, max_t) else None)


def generator_labels(rows, symbol):
    generators = {}
    ordinal = Counter()
    for row in rows:
        n, s = int(row["stem"]), int(row["s"])
        ordinal[n, s] += 1
        index = ordinal[n, s]
        fallback = f"{symbol}_{{{n},{s}" + (f",{index}" if index > 1 else "") + "}"
        label = row["name"]
        generators[int(row["id"])] = label if label not in ("", "[NULL]") else fallback

    return generators


def load_basis(tables):
    ring = generator_labels(tables.get("ring_generators", tables["generators"]), "x")
    module = generator_labels(tables["generators"], "u") if "ring_generators" in tables else None
    labels, d2, ss = defaultdict(list), defaultdict(list), defaultdict(list)
    for row in tables["basis"]:
        degree = int(row["stem"]), int(row["s"])
        if len(labels[degree]) != int(row["index"]):
            raise ValueError("Unexpected local monomial index")
        factors = indices(row["mon"])
        # Module monomials have a trailing module-generator ID, after ring powers.
        module_name = module[factors.pop()] if module is not None else None
        names = []
        for gen, exponent in zip(factors[::2], factors[1::2], strict=True):
            base = ring[gen]
            names.append(base if exponent == 1 else f"({base})^{exponent}")
        if module_name is not None:
            names.append(module_name)
        labels[degree].append(" · ".join(names) or "1")
        d2[degree].append(indices(row["d2"]))
    for row in tables["ss"]:
        degree = int(row["stem"]), int(row["s"])
        ss[degree].append([indices(row["base"]), int(row["level"]), indices(row["diff"])])
    if set(labels) != set(ss) or any(len(v) != len(ss[d]) for d, v in labels.items()):
        raise ValueError("Mismatch between E2 and staircase dimensions")
    return labels, d2, ss


def replay(labels, d2, ss, max_t=MAX_T, max_stem=MAX_STEM, output_t=MAX_T):
    # All subspaces below use the local staircase coordinates (integers as bitsets).
    adapted = {d: [bits(row[0]) for row in rows] for d, rows in ss.items()}
    inverses = {d: inverse_basis(rows) for d, rows in adapted.items()}
    d2_on_staircase = {}
    for d, rows in ss.items():
        mono_columns = [None if x is None else bits(x) for x in d2[d]]
        columns = [apply_columns(bits(row[0]), mono_columns) for row in rows]
        target = inverses.get(offset(d, 2), {})
        d2_on_staircase[d] = [None if x is None else coordinates(x, target) for x in columns]
    coordinates_dr = {}
    for d, rows in ss.items():
        for i, (_, level, image) in enumerate(rows):
            if level > 9000 and image is not None:
                r = 10000 - level
                target = inverses.get(offset(d, r), {})
                coordinates_dr[d, i] = coordinates(bits(image), target)

    cycles = {d: [1 << j for j in range(len(rows))] for d, rows in ss.items()}
    boundaries = {d: {} for d in ss}
    recorded = {d: [] for d in ss if d[0] <= max_stem and sum(d) <= output_t}
    trace_changes = {d: [] for d in recorded}
    trace_pool, trace_ids = [], {}

    def monomial(d, vector):
        return tuple(support(apply_columns(vector, adapted[d])))

    def monomial_basis(d, vectors):
        return None if vectors is None else tuple(monomial(d, v) for v in vectors)

    for r in range(2, LAST_PAGE):
        images_by_degree, next_cycles = {}, {}
        map_details = {}
        for d, rows in ss.items():
            domain = cycles[d]
            target = offset(d, r)
            target_boundaries = get_space(boundaries, target, {}, max_t)
            old_boundaries = boundaries[d]
            if domain == [] or (domain is not None and old_boundaries is not None and len(domain) == len(old_boundaries)):
                images_by_degree[d], next_cycles[d] = [], domain
                map_details[d] = ((), 0)
                continue
            if target not in ss and known_zero(target, max_t):
                images_by_degree[d], next_cycles[d] = [], domain
                map_details[d] = ((), 0)
                continue
            if domain is None:
                images_by_degree[d], next_cycles[d] = None, None
                map_details[d] = ((), None)
                continue
            if r == 2:
                columns = d2_on_staircase[d]
            else:
                columns = []
                for i, (_, level, _) in enumerate(rows):
                    # Incoming boundaries and permanent cycles have zero outgoing map.
                    if level <= 9000 or 10000 - level > r:
                        columns.append(0)
                    elif 10000 - level == r:
                        columns.append(coordinates_dr.get((d, i)))
                    else:
                        columns.append(None)  # no lift on this page certified by this row
            images = [apply_columns(x, columns) for x in domain]
            complete = all(x is not None for x in images)
            if target_boundaries is None:
                known_kernel, pairs = [], []
                rank = 0 if complete and not any(images) else None
            else:
                known_kernel, pairs = map_evidence(domain, images, target_boundaries)
                rank = len(pairs) if complete else None
            map_details[d] = (tuple((monomial(d, x), monomial(target, y)) for x, y in pairs), rank)
            if not complete:
                images_by_degree[d], next_cycles[d] = None, None
            else:
                images_by_degree[d] = images
                if not any(images):
                    next_cycles[d] = domain
                elif target_boundaries is None:
                    next_cycles[d] = None
                else:
                    next_cycles[d] = known_kernel
        next_boundaries = {}
        for d, rows in ss.items():
            n, s = d
            before = boundaries[d]
            incoming = get_space(images_by_degree, (n + 1, s - r), [], max_t)
            if before is not None and cycles[d] is not None and len(before) == len(cycles[d]):
                after = before
            elif before is None or incoming is None:
                after = None
            else:
                after = span([*before.values(), *incoming])
            next_boundaries[d] = after
            z = next_cycles[d]
            dimension = None
            if after is not None and z is not None:
                zpivots = span(z)
                if any(reduce_vector(boundary, zpivots) for boundary in after.values()):
                    raise ValueError(f"Image outside cycles at {d} on E{r + 1}")
                dimension = len(z) - len(after)
            if d in recorded:
                if r == 2 and dimension is not None:
                    recorded[d].append([len(after), len(rows) - len(z), dimension])
                else:
                    recorded[d].append(dimension)
                outgoing_pairs, out_rank = map_details[d]
                inc_degree = n + 1, s - r
                incoming_pairs, in_rank = map_details.get(
                    inc_degree, ((), 0 if known_zero(inc_degree, max_t) else None))
                source_basis = quotient_basis(cycles[d], before)
                if source_basis == []:
                    incoming_pairs, in_rank = (), 0
                kernel_basis = quotient_basis(z, before)
                next_basis = quotient_basis(z, after)
                if source_basis is not None and kernel_basis is not None and out_rank is not None:
                    assert len(source_basis) == len(kernel_basis) + out_rank
                if kernel_basis is not None and next_basis is not None and in_rank is not None:
                    assert len(kernel_basis) == len(next_basis) + in_rank
                assert next_basis is None or len(next_basis) == dimension
                trace = (monomial_basis(d, source_basis), monomial_basis(d, kernel_basis),
                         outgoing_pairs, incoming_pairs, monomial_basis(d, next_basis), out_rank, in_rank)
                if trace not in trace_ids:
                    trace_ids[trace] = len(trace_pool)
                    trace_pool.append(trace)
                trace_id = trace_ids[trace]
                changes = trace_changes[d]
                if not changes or changes[-1][1] != trace_id:
                    changes.append([r, trace_id])
        boundaries, cycles = next_boundaries, next_cycles
    return recorded, trace_changes, trace_pool


def build(archive, spectrum="S0"):
    cofiber = spectrum != "S0"
    max_stem, output_t = (COFIBER_STEM, COFIBER_T) if cofiber else (MAX_STEM, MAX_T)
    source_t = COFIBER_SOURCE_T if cofiber else MAX_T
    labels, d2, ss = load_basis(read_tables(archive, spectrum))
    pages, changes, pool = replay(labels, d2, ss, source_t, max_stem, output_t)
    cells = [
        [n, s, labels[n, s], ss[n, s], ranks[0], ranks[1:], d2[n, s], changes[n, s]]
        for (n, s), ranks in sorted(pages.items())
    ]
    data = {
        "source": "https://doi.org/10.5281/zenodo.14875701",
        "version": "v126.3.cw49",
        "attribution": f"Weinan Lin, Guozhen Wang, Zhouli Xu (2025), CC BY 4.0; {spectrum} CSV tables transformed into JSON, finite-page dimensions recomputed.",
        "license": "https://creativecommons.org/licenses/by/4.0/",
        "sha256": ARCHIVE,
        "maxStem": max_stem,
        "maxT": output_t,
        "lastPage": LAST_PAGE,
        "fields": ["stem", "filtration", "monomials", "records[base,level,diff]", "E3[inRank,outRank,dim]", "E4throughE13", "d2Columns", "traceChanges[page,tracePoolIndex]"],
        "traceFields": ["pageBasis", "kernelBasis", "outgoingPairs", "incomingPairs", "nextPageBasis", "outgoingRank", "incomingRank"],
        "tracePool": pool,
        "cells": cells,
    }
    if cofiber:
        data.update(spectrum=spectrum, prime=2, sourceMaxT=source_t)
    return data


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--spectrum", choices=("S0", *COFIBERS), default="S0")
    args = parser.parse_args()
    body = json.dumps(build(args.archive, args.spectrum), separators=(",", ":"), ensure_ascii=False)
    if args.output.suffix == ".js":
        body = f"export default {body};"
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_bytes((body + "\n").encode("utf-8"))
