"""Re-run the classical, C-motivic and R-motivic MassProg sample in Python 2.7.

Usage: pypy2 replay-massprog.py PATH_TO_PINNED_MASSPROG OUTPUT_JSON [BOUND]
The upstream algebra bases, dual resolution and relation caches live in memory.
"""
from __future__ import print_function
import json
import logging
import os
import subprocess
import sys

COMMIT = "6c7ae9bf0dcf17606963f6146ff2cced3ef6f929"


def main():
    repo, target = map(os.path.abspath, sys.argv[1:3])
    bound = int(sys.argv[3]) if len(sys.argv) > 3 else 12
    if bound < 10 or bound % 2:
        raise ValueError("Choose an even bound of at least 10")
    sha = subprocess.check_output(["git", "-C", repo, "rev-parse", "HEAD"]).strip()
    if sha != COMMIT:
        raise ValueError("Unexpected source commit " + sha)
    sys.path.insert(0, repo)
    from E2_page import E2Page
    from mem_storage import MemStorage
    from module_map import Resolution, make_initial_map
    from free_A_module import a_star
    from options import Options
    records = []
    logging.getLogger().addHandler(logging.NullHandler())
    for case in ("Classical", "Complex", "Real"):
        options = Options.default(case)
        options.degree_bounds = (bound, 0 if case == "Classical" else bound // 2)
        options.numpcs = 1
        options.commutativity_database = MemStorage()
        options.adem_database = MemStorage()
        options.a_star_bounds = options.degree_bounds
        options.a_star = a_star(options.degree_bounds[0], options.degree_bounds[1], options)
        options.a_star_loaded = True
        options.a_star_pickled = True  # get_a_star checks both cache flags
        maps = [make_initial_map(options)]
        # F4 -> F3 supplies both neighbors of the dual differential for s <= 3.
        for n in range(2, 5):
            maps.append(maps[-1].get_next_resolvant("h" + str(n), options))
        page = E2Page(Resolution(maps, options), options)
        page.compute_dual_resolution(options)
        page.dual_resolution_loaded_flag = True
        page.compute_cohomology(options)
        weights = [0] if case == "Classical" else [-1, 0, 1, 2]
        for s in range(4):
            for t in range(5):
                for w in weights:
                    cohomology = page.get_cohomology(options)[s][(t, w)]
                    if not cohomology.im_in_ker():
                        raise ArithmeticError("Consecutive dual maps have nonzero composite")
                    dim = page.get_cohomology_dimension(s, (t, w), options)
                    records.append([case, s, t, w, dim])
    result = {"repository": "https://github.com/glenwilson/MassProg", "commit": COMMIT,
                   "prime": 2, "page": 2, "sphere": True, "internalDegreeBound": bound,
                   "weightBounds": {"Classical": 0, "Complex": bound // 2, "Real": bound // 2},
                   "fields": ["case", "s", "t", "w", "dimension"], "rows": records}
    serialized = json.dumps(result, separators=(",", ":"))
    if sys.argv[2] == "-":
        print(serialized)
    else:
        with open(target, "wb") as out:
            out.write(serialized + "\n")


if __name__ == "__main__":
    main()
