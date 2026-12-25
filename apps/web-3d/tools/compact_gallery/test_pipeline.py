from __future__ import annotations

import json
import struct
import tempfile
import unittest
from pathlib import Path

from .contract import ANCHOR_FIELDS, OUTPUT_FILENAMES, ZONES, expected_anchor_metadata, expected_anchor_names
from .optimize_glb import (
    mark_transparent_base_color_textures,
    prepare_glb_for_optimization,
    restore_contract_empty_nodes,
)
from .validate_glb import read_glb_json, validate_file, validate_paths


def write_glb(path: Path, document: dict) -> None:
    payload = json.dumps(document, separators=(",", ":")).encode("utf-8")
    payload += b" " * ((4 - len(payload) % 4) % 4)
    length = 12 + 8 + len(payload)
    path.write_bytes(
        struct.pack("<4sII", b"glTF", 2, length)
        + struct.pack("<II", len(payload), 0x4E4F534A)
        + payload
    )


def valid_shell_document() -> dict:
    nodes = [
        {"name": "SPAWN_main_entry", "extras": {"yaw": 0}},
        {"name": "NAV_court"},
        *({"name": f"NAV_{zone.anchor_prefix}"} for zone in ZONES),
        *({"name": f"ZONE_{zone.id.replace('-', '_')}"} for zone in ZONES),
    ]
    metadata = expected_anchor_metadata()
    for name in expected_anchor_names():
        nodes.append(
            {
                "name": name,
                "extras": {
                    **metadata[name],
                    "interactionRadius": 2.4,
                },
            }
        )
    nodes.extend({"name": f"COLLISION_{index:02d}"} for index in range(1, 25))
    return {"asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": list(range(len(nodes)))}], "nodes": nodes}


class ContractTests(unittest.TestCase):
    def test_contract_counts_and_character_names(self):
        names = expected_anchor_names()
        self.assertEqual(len(ZONES), 6)
        self.assertEqual(len(names), 24)
        self.assertEqual(len(set(names)), 24)
        self.assertIn("ANCHOR_characters_hero_001", names)
        self.assertIn("ANCHOR_characters_hero_002", names)
        self.assertNotIn("ANCHOR_characters_hero_001_001", names)
        self.assertEqual(len(ANCHOR_FIELDS), 5)

    def test_runtime_outputs_are_five_unique_files(self):
        self.assertEqual(len(set(OUTPUT_FILENAMES.values())), 5)

    def test_valid_shell_contract_passes(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / OUTPUT_FILENAMES[("shell", "desktop")]
            write_glb(path, valid_shell_document())
            result = validate_file(path)
            self.assertTrue(result["ok"], result["messages"])
            self.assertEqual(result["stats"]["semanticCounts"]["ANCHOR_"], 24)
            self.assertEqual(result["stats"]["collisions"], 24)

    def test_missing_anchor_extra_fails(self):
        document = valid_shell_document()
        anchor = next(node for node in document["nodes"] if node["name"].startswith("ANCHOR_"))
        del anchor["extras"]["contentGroup"]
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / OUTPUT_FILENAMES[("shell", "desktop")]
            write_glb(path, document)
            result = validate_file(path)
            self.assertFalse(result["ok"])
            self.assertIn("anchor-extras-missing", {message["code"] for message in result["messages"]})

    def test_excessive_exported_light_intensity_fails(self):
        document = valid_shell_document()
        document["extensions"] = {
            "KHR_lights_punctual": {
                "lights": [
                    {"name": "bad_sun", "type": "directional", "intensity": 491.76},
                    {"name": "bad_spot", "type": "spot", "intensity": 62_504.12},
                ]
            }
        }
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / OUTPUT_FILENAMES[("shell", "desktop")]
            write_glb(path, document)
            result = validate_file(path)
            self.assertFalse(result["ok"])
            excessive = [
                message for message in result["messages"] if message["code"] == "light-intensity-excessive"
            ]
            self.assertEqual(len(excessive), 2)

    def test_cycles_only_bake_light_fails_if_exported(self):
        document = valid_shell_document()
        document["nodes"].append({"name": "CSG_L3_BAKE_spot_origin_1"})
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / OUTPUT_FILENAMES[("shell", "desktop")]
            write_glb(path, document)
            result = validate_file(path)
            self.assertFalse(result["ok"])
            self.assertIn("bake-light-runtime-leak", {message["code"] for message in result["messages"]})

    def test_incorrect_anchor_extra_fails(self):
        document = valid_shell_document()
        anchor = next(node for node in document["nodes"] if node["name"] == "ANCHOR_craft_material_001")
        anchor["extras"]["slotType"] = "text-plaque"
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / OUTPUT_FILENAMES[("shell", "desktop")]
            write_glb(path, document)
            result = validate_file(path)
            self.assertFalse(result["ok"])
            self.assertIn("anchor-extras-invalid", {message["code"] for message in result["messages"]})

    def test_mobile_draw_call_budget_is_aggregate(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for (asset, profile), filename in OUTPUT_FILENAMES.items():
                path = root / filename
                if path.exists():
                    continue
                document = valid_shell_document() if asset == "shell" else {
                    "asset": {"version": "2.0"},
                    "scene": 0,
                    "scenes": [{}],
                    "nodes": [],
                }
                document["meshes"] = [{"primitives": [{} for _ in range(40)]}]
                document["extensionsUsed"] = ["EXT_meshopt_compression"]
                write_glb(path, document)
            result = validate_paths([root], require_complete=True)
            self.assertFalse(result["ok"])
            self.assertEqual(result["totals"]["mobileDrawCalls"], 120)
            self.assertIn("mobile-draw-call-budget", {message["code"] for message in result["messages"]})

    def test_translucent_base_color_is_marked_for_uastc(self):
        document = {
            "asset": {"version": "2.0"},
            "images": [{"name": "paper", "uri": "paper.jpg"}, {"name": "wood", "uri": "wood.jpg"}],
            "textures": [{"source": 0}, {"source": 1}],
            "materials": [
                {
                    "alphaMode": "BLEND",
                    "pbrMetallicRoughness": {"baseColorTexture": {"index": 0}},
                },
                {
                    "pbrMetallicRoughness": {"baseColorTexture": {"index": 1}},
                },
            ],
        }
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "source.glb"
            marked = Path(directory) / "marked.glb"
            write_glb(source, document)
            names = mark_transparent_base_color_textures(source, marked)
            result = read_glb_json(marked)
            self.assertEqual(names, ["texture_0_UASTC_"])
            self.assertIn("_UASTC_", result["textures"][0]["name"])
            self.assertIn("_UASTC_", result["images"][0]["name"])
            self.assertNotIn("name", result["textures"][1])

    def test_shell_join_preparation_preserves_only_contract_mesh_names(self):
        document = {
            "asset": {"version": "2.0"},
            "nodes": [
                {"name": "COLLISION_wall", "mesh": 0},
                {"name": "ZONE_origin", "mesh": 1},
                {"name": "CSG_ARCH_wall_panel", "mesh": 2},
                {"name": "CSG_LIGHT_runtime_spot"},
            ],
            "meshes": [
                {"name": "collision_mesh", "primitives": []},
                {"name": "zone_mesh", "primitives": []},
                {"name": "architecture_mesh", "primitives": []},
            ],
        }
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "source.glb"
            prepared = Path(directory) / "prepared.glb"
            write_glb(source, document)
            result = prepare_glb_for_optimization(source, prepared, strip_non_contract_mesh_names=True)
            prepared_document = read_glb_json(prepared)
            self.assertEqual(prepared_document["nodes"][0]["name"], "COLLISION_wall")
            self.assertEqual(prepared_document["nodes"][1]["name"], "ZONE_origin")
            self.assertNotIn("name", prepared_document["nodes"][2])
            self.assertEqual(prepared_document["nodes"][3]["name"], "CSG_LIGHT_runtime_spot")
            self.assertEqual(prepared_document["meshes"][0]["name"], "collision_mesh")
            self.assertEqual(prepared_document["meshes"][1]["name"], "zone_mesh")
            self.assertNotIn("name", prepared_document["meshes"][2])
            self.assertEqual(result["strippedShellNodes"], ["CSG_ARCH_wall_panel"])

    def test_shell_join_restores_pruned_contract_empty_leaves(self):
        source_document = {
            "asset": {"version": "2.0"},
            "scene": 0,
            "scenes": [{"nodes": [0, 1]}],
            "nodes": [
                {"name": "SPAWN_main_entry", "translation": [0, 1.65, 10.5], "extras": {"yaw": 0}},
                {"name": "ANCHOR_origin_overview_001", "extras": {"zoneId": "origin"}},
            ],
        }
        joined_document = {"asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": []}], "nodes": []}
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "source.glb"
            joined = Path(directory) / "joined.glb"
            restored = Path(directory) / "restored.glb"
            write_glb(source, source_document)
            write_glb(joined, joined_document)
            names = restore_contract_empty_nodes(source, joined, restored)
            result = read_glb_json(restored)
            self.assertEqual(names, ["SPAWN_main_entry", "ANCHOR_origin_overview_001"])
            self.assertEqual(result["scenes"][0]["nodes"], [0, 1])
            self.assertEqual(result["nodes"][0]["translation"], [0, 1.65, 10.5])


if __name__ == "__main__":
    unittest.main()
