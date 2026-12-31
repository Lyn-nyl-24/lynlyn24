import importlib.util
import json
import unittest
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("sync", Path(__file__).with_name("stacks-sync.py"))
sync = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sync)


class SyncTests(unittest.TestCase):
    def test_structure_preserves_stable_identity_after_move_and_renumber(self):
        entry = {"tag":"015I","type":"lemma","reference":"13.21.2"}
        chapter = {"tag":"05QI","type":"chapter","reference":"13","name":"Derived Categories","children":[entry]}
        part = {"tag":"0ELQ","type":"part","reference":"1","children":[chapter]}
        def fetch(*_):
            return json.dumps(part)
        before, _ = sync.read_structure(["0ELQ"], fetch)
        entry["reference"] = "14.2.3"
        chapter["name"] = "Updated chapter"
        after, _ = sync.read_structure(["0ELQ"], fetch)
        self.assertEqual(set(before), set(after))
        self.assertEqual(after["015I"], ["lemma","14.2.3",[["05QI","Updated chapter"]]])
        chapter["children"].append(entry)
        with self.assertRaises(ValueError):
            sync.read_structure(["0ELQ"], fetch)

    def test_incomplete_or_wrong_part_fails(self):
        for root in ({"tag":"0ELQ","type":"part","reference":"1","children":[]},
                     {"tag":"0000","type":"part","reference":"1","children":[{}]}):
            with self.assertRaises(ValueError):
                sync.read_structure(["0ELQ"], lambda *_: json.dumps(root))

    def test_refresh_budget_changed_sources_and_rechecks(self):
        today = date(2026,12,1)
        tags = ["0001","0002","0003","0004","0005","0006"]
        entries = {t:["lemma","1.2.3",[]] for t in tags}
        archive = set(tags[:-1])
        signatures = {t:"original" for t in tags}
        stamps = sync.select(entries, signatures, archive, {}, 6, today)
        state = {t:[stamps[t],"2026-11-30"] for t in tags[:-1]}
        state["0001"][1] = "2026-08-30"
        signatures["0004"] = "proof edited"
        result = sync.select(entries, signatures, archive, state, 3, today)
        self.assertEqual(set(result), {"0001","0004","0006"})
        for tag in result:
            state[tag] = [result[tag], today.isoformat()]
        self.assertFalse(sync.select(entries, signatures, archive, state, 3, today))
        entries["0004"][1] = "1.2.4"
        self.assertEqual(set(sync.select(entries, signatures, archive, state, 3, today)), {"0004"})

    def test_unchecked_archival_entry_moves_ahead_when_its_source_changes(self):
        tags = ["0001","0002","0003","0004","0005"]
        entries = {tag:["lemma","1.1.1",[]] for tag in tags}
        chosen = sync.select(entries, {}, set(tags), {}, 2, date(2026,12,1), {"0005"})
        self.assertEqual(set(chosen), {"0005","0001"})

    def test_one_slot_prioritizes_new_then_changed_then_oldest(self):
        today = date(2026,12,1)
        entries = {tag:["lemma","1.1.1",[]] for tag in ("0001","0002","0003")}
        archive = {"0001","0002"}
        state = {}
        dirty = {"0002"}
        for expected in ("0003","0002","0001"):
            chosen = sync.select(entries, {}, archive, state, 1, today, dirty)
            self.assertEqual(set(chosen), {expected})
            dirty.discard(expected)
            state[expected] = [chosen[expected], today.isoformat()]

    def test_staged_metadata_uses_consistent_line_endings_and_tracks_pending(self):
        entries = {tag:["lemma","1.1.1",[]] for tag in ("0001","0002","0003")}
        source = ("a"*40, {}, [], {}, {})
        with TemporaryDirectory() as tmp, patch.object(sync, "sources", return_value=source), \
             patch.object(sync, "read_structure", return_value=(entries, {})), \
             patch.object(sync, "fetch", return_value="fixture"):
            data = Path(tmp)
            stage = data/"batch"
            archive = data/"archive.json"
            archive.write_bytes(b'{"groups":[["lemma","000100020003"]]}')
            (data/"catalog.json").write_bytes(b'{"active":"000100020003"}')
            (data/"observed.json").write_bytes(b'{"pending":["0002","0003"]}')
            (data/"state.json").write_bytes(b'{"0000":["historical","2020-01-01"]}')
            sync.collect(data, data, stage, 1, archive)
            self.assertEqual(json.loads((stage/"input.jsonl").read_bytes())[0], "0002")
            self.assertEqual(json.loads((stage/"observed.json").read_bytes())["pending"], ["0003"])
            self.assertEqual(json.loads((stage/"catalog.json").read_bytes())["ready"], "0002")
            for name in ("input.jsonl", "catalog.json", "observed.json", "state.json"):
                self.assertTrue((stage/name).read_bytes().endswith(b"\n"))
                self.assertNotIn(b"\r", (stage/name).read_bytes())


if __name__ == "__main__":
    unittest.main()
