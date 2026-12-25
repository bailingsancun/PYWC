import math
import shutil
import sys
from pathlib import Path

import bpy

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

import build_v22_full_gallery as base
import build_v28_full_gallery as v28
import build_v30_full_gallery as v30
import build_v37_full_gallery as v37
import build_v55_full_gallery as v55
import build_v56_full_gallery as v56


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v56-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v57-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v57-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"
DEBUG_LOG_PATH = SHOT_DIR / "v57-build-debug.log"
V57_ASSET_DIR = ROOT / "public" / "assets" / "textures" / "gallery" / "v57"
V57_ASSET_RECORD = V57_ASSET_DIR / "EXTERNAL_ASSETS.md"

PROTECTED_PREFIXES = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")

ZONE_SPECS = [
    ("origin", "01 ORIGIN", "west", [-34.0, 32.0], [-7.2, 32.0], [-33.0, 32.0], [26.0, 20.0]),
    ("craft", "02 CRAFT", "east", [34.0, 41.0], [7.2, 41.0], [33.0, 41.0], [26.0, 20.0]),
    ("regions", "03 REGIONS", "east", [34.0, 8.0], [7.2, 8.0], [33.0, 8.0], [24.0, 18.0]),
    ("characters", "04 CHARACTERS", "west", [-34.0, -38.0], [-7.2, -38.0], [-33.0, -38.0], [26.0, 20.0]),
    ("heritage", "05 HERITAGE", "west", [-27.0, -52.0], [-7.2, -52.0], [-27.0, -52.0], [24.0, 16.0]),
    ("ai", "06 AI LAB", "east", [34.0, -42.5], [7.2, -42.5], [33.0, -42.5], [24.0, 18.0]),
]


def debug_log(message):
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    with DEBUG_LOG_PATH.open("a", encoding="utf-8") as handle:
        handle.write(message + "\n")
    print(message, flush=True)


def create_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def mat_once(name, color, roughness=0.72, metallic=0.0, alpha=1.0, emission=None, emission_strength=0.0):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    return base.mat_principled(name, color, roughness, metallic, alpha, emission, emission_strength)


def material_by_tokens(*tokens, required=True):
    lowered = [token.lower() for token in tokens]
    for material in bpy.data.materials:
        name = material.name.lower()
        if all(token in name for token in lowered):
            return material
    if required:
        raise KeyError(f"Missing material for tokens: {tokens}")
    return None


def add_box(name, pos, size, material, collection, bevel=0.0, yaw=0.0, shadow=True):
    return v55.add_box(name, pos, size, material, collection, bevel=bevel, yaw=yaw, shadow=shadow)


def add_label(name, text, pos, size, material, collection, yaw=0.0, align="CENTER"):
    return v55.add_label(name, text, pos, size, material, collection, yaw=yaw, align=align)


def add_area_light(name, pos, target, energy, size, collection):
    return v55.add_area_light(name, pos, target, energy, size, collection)


def assign(obj, material):
    if obj.type == "MESH" and hasattr(obj.data, "materials"):
        obj.data.materials.clear()
        obj.data.materials.append(material)
    return obj


def is_protocol_object(obj):
    return obj.name.startswith(PROTECTED_PREFIXES)


def safe_remove_object(obj):
    if is_protocol_object(obj):
        return False
    data = getattr(obj, "data", None)
    bpy.data.objects.remove(obj, do_unlink=True)
    if data and getattr(data, "users", 0) == 0:
        for bucket in (bpy.data.meshes, bpy.data.curves, bpy.data.lights, bpy.data.cameras):
            try:
                if data.name in bucket:
                    bucket.remove(data)
                    break
            except TypeError:
                pass
    return True


def three_position(obj):
    return [obj.location.x, obj.location.z, -obj.location.y]


def build_v57_mats():
    return {
        "wall": material_by_tokens("beige_wall_001", required=False) or material_by_tokens("warm", "museum", "plaster", required=False),
        "concrete": material_by_tokens("concrete_panels", required=False) or material_by_tokens("controlled", "architectural", "wall", "slabs", required=False),
        "ceiling": material_by_tokens("ceiling_interior", required=False) or material_by_tokens("acoustic", "ceiling", required=False),
        "wood": material_by_tokens("fine_grained_wood", required=False) or material_by_tokens("dark", "oriental", "woodwork", required=False),
        "wood_panel": material_by_tokens("wooden_panels", required=False) or material_by_tokens("wall", "bay", "panels", required=False),
        "oak_veneer": material_by_tokens("oak_veneer_01", required=False) or material_by_tokens("showcase", "furniture", "veneer", required=False),
        "granite": material_by_tokens("granite_tile", required=False) or material_by_tokens("honed", "stone", required=False),
        "metal": material_by_tokens("metal_plate", required=False) or material_by_tokens("black", "steel", required=False),
        "black": material_by_tokens("disciplined", "matte", "black", "steel", required=False) or material_by_tokens("black", "reveal", required=False),
        "brass": material_by_tokens("muted", "brushed", "brass", required=False) or material_by_tokens("brass", required=False),
        "glass": material_by_tokens("low", "iron", "glass", required=False) or material_by_tokens("case", "glass", required=False),
        "screen": material_by_tokens("vellum", "shadow", "screen", required=False) or material_by_tokens("translucent", "shadow", required=False),
        "warm_lens": material_by_tokens("warm", "museum", "diffuser", "lens", required=False)
        or mat_once("V57 warm museum diffuser lens", (1.0, 0.84, 0.55, 0.44), roughness=0.42, alpha=0.44, emission=(1.0, 0.64, 0.34, 1), emission_strength=0.86),
        "lantern": material_by_tokens("square", "lantern", "frosted", required=False)
        or mat_once("V57 square lantern warm frosted lens", (0.98, 0.84, 0.56, 0.48), roughness=0.52, alpha=0.48, emission=(0.95, 0.61, 0.32, 1), emission_strength=1.0),
        "paper": material_by_tokens("warm", "curatorial", "paper", required=False)
        or mat_once("V57 warm curatorial paper panels", (0.84, 0.77, 0.64, 1), roughness=0.90),
        "cyan": material_by_tokens("restrained", "cyan", required=False)
        or mat_once("V57 restrained cyan digital edge", (0.035, 0.26, 0.30, 0.30), roughness=0.42, alpha=0.30, emission=(0.018, 0.16, 0.19, 1), emission_strength=0.32),
        "ink": mat_once("V57 deep translucent shadow puppet ink", (0.018, 0.014, 0.010, 0.88), roughness=0.60, alpha=0.88),
        "linen": mat_once("V57 warm linen artifact mount cloth", (0.62, 0.56, 0.45, 1), roughness=0.94),
        "transparent_proxy": mat_once("V57 transparent runtime proxy material", (0.0, 0.0, 0.0, 0.0), roughness=1.0, alpha=0.0),
    }


def add_flat_puppet_study(prefix, x, y, z, side, mats, collection, scale=1.0):
    sign = -1 if side == "west" else 1
    face_x = x - sign * 0.095
    yaw = 0.0
    add_box(f"{prefix}_abstract_shadow_puppet_body", [face_x, y, z], [0.018, 0.64 * scale, 0.19 * scale], mats["ink"], collection, bevel=0.004, yaw=yaw, shadow=False)
    add_box(f"{prefix}_abstract_shadow_puppet_head", [face_x - sign * 0.002, y + 0.43 * scale, z], [0.020, 0.16 * scale, 0.16 * scale], mats["ink"], collection, bevel=0.012, yaw=yaw, shadow=False)
    add_box(f"{prefix}_abstract_shadow_puppet_left_arm", [face_x, y + 0.10 * scale, z - 0.22 * scale], [0.016, 0.36 * scale, 0.050 * scale], mats["ink"], collection, bevel=0.003, yaw=0.28, shadow=False)
    add_box(f"{prefix}_abstract_shadow_puppet_right_arm", [face_x, y + 0.10 * scale, z + 0.22 * scale], [0.016, 0.36 * scale, 0.050 * scale], mats["ink"], collection, bevel=0.003, yaw=-0.28, shadow=False)
    add_box(f"{prefix}_fine_brass_operating_rod", [face_x - sign * 0.010, y - 0.02 * scale, z + 0.30 * scale], [0.014, 0.88 * scale, 0.018], mats["brass"], collection, bevel=0.001, shadow=False)


def add_wallcase_operational_detail(mats, collection, lights):
    case_specs = [
        ("origin", "west", -35.82, 32.0, 4, "ORIGIN STUDY"),
        ("craft", "east", 35.82, 41.0, 4, "CRAFT PROCESS"),
        ("regions", "east", 35.82, 8.0, 3, "REGIONAL ATLAS"),
        ("characters", "west", -35.82, -38.0, 4, "ROLES"),
        ("heritage", "west", -28.82, -52.0, 3, "FIELD ARCHIVE"),
        ("ai", "east", 35.82, -42.5, 3, "DIGITAL RESTORE"),
    ]
    for key, side, x, z, count, title in case_specs:
        sign = -1 if side == "west" else 1
        yaw = math.pi / 2 if side == "west" else -math.pi / 2
        for idx in range(count):
            zz = z + (idx - (count - 1) * 0.5) * 3.10
            prefix = f"V57_{key}_wallcase_{idx+1:02d}"
            add_box(f"{prefix}_warm_internal_top_light_lens", [x - sign * 0.105, 3.34, zz], [0.020, 0.035, 1.72], mats["warm_lens"], collection, bevel=0.001, shadow=False)
            add_box(f"{prefix}_oak_veneer_back_shelf_mid", [x - sign * 0.115, 2.42, zz], [0.032, 0.060, 1.62], mats["oak_veneer"], collection, bevel=0.002)
            add_box(f"{prefix}_oak_veneer_back_shelf_low", [x - sign * 0.115, 1.70, zz], [0.032, 0.055, 1.42], mats["oak_veneer"], collection, bevel=0.002)
            add_box(f"{prefix}_linen_artifact_mount_panel", [x - sign * 0.130, 2.36, zz], [0.020, 0.62, 0.94], mats["linen"], collection, bevel=0.004, shadow=False)
            add_box(f"{prefix}_tiny_brass_upper_pin_left", [x - sign * 0.152, 2.64, zz - 0.38], [0.018, 0.050, 0.040], mats["brass"], collection, bevel=0.001)
            add_box(f"{prefix}_tiny_brass_upper_pin_right", [x - sign * 0.152, 2.64, zz + 0.38], [0.018, 0.050, 0.040], mats["brass"], collection, bevel=0.001)
            if idx % 2 == 0:
                add_flat_puppet_study(f"{prefix}_runtime_shadow_specimen", x, 2.35, zz, side, mats, collection, scale=0.75)
            else:
                add_box(f"{prefix}_rolled_archive_strip_shadow_sample", [x - sign * 0.150, 2.24, zz], [0.016, 0.18, 0.86], mats["ink"], collection, bevel=0.006, shadow=False)
                add_box(f"{prefix}_brass_sample_rule", [x - sign * 0.160, 1.93, zz], [0.016, 0.040, 0.92], mats["brass"], collection, bevel=0.001, shadow=False)
            add_label(f"{prefix}_short_runtime_slot_label", f"{idx+1:02d}", [x - sign * 0.170, 1.36, zz - 0.78], 0.055, mats["brass"], collection, yaw=yaw)
        add_label(f"V57_{key}_zone_wallcase_header_short_label", title, [x - sign * 0.190, 3.92, z], 0.090, mats["brass"], collection, yaw=yaw)
        add_area_light(f"V57_render_{key}_wallcase_open_hours_readability_fill", [x - sign * 1.10, 4.30, z], [x, 2.2, z], 74, 5.0, lights)


def add_wallcase_front_visible_display_layer(mats, collection):
    # Put readable exhibit detail on the viewer-facing glass plane so the cases do not read as blank placeholders.
    case_specs = [
        ("origin", "west", -35.82, 32.0, 4, ("SRC", "RIT", "SKN", "CUT")),
        ("craft", "east", 35.82, 41.0, 4, ("DYE", "CUT", "PIN", "ROD")),
        ("regions", "east", 35.82, 8.0, 3, ("MAP", "TONE", "PATH")),
        ("characters", "west", -35.82, -38.0, 4, ("ROLE", "FACE", "MASK", "MOVE")),
        ("heritage", "west", -28.82, -52.0, 3, ("FIELD", "VOICE", "FILE")),
        ("ai", "east", 35.82, -42.5, 3, ("SCAN", "MASK", "REST")),
    ]
    for key, side, x, z, count, labels in case_specs:
        sign = -1 if side == "west" else 1
        yaw = math.pi / 2 if side == "west" else -math.pi / 2
        front_x = x - sign * 0.54
        for idx in range(count):
            zz = z + (idx - (count - 1) * 0.5) * 3.10
            label = labels[idx % len(labels)]
            prefix = f"V57_{key}_wallcase_{idx+1:02d}_front"
            add_box(f"{prefix}_frosted_exhibit_depth_layer", [front_x, 2.42, zz], [0.018, 0.82, 1.20], mats["screen"], collection, bevel=0.004, shadow=False)
            add_box(f"{prefix}_warm_backlit_artifact_label_panel", [front_x - sign * 0.012, 1.72, zz - 0.42], [0.014, 0.20, 0.48], mats["paper"], collection, bevel=0.002, shadow=False)
            add_label(f"{prefix}_short_visible_artifact_code", label, [front_x - sign * 0.026, 1.72, zz - 0.42], 0.050, mats["brass"], collection, yaw=yaw)
            specimen_x = front_x - sign * 0.020
            add_box(f"{prefix}_shadow_specimen_body_on_front_plane", [specimen_x, 2.42, zz + 0.14], [0.012, 0.56, 0.16], mats["ink"], collection, bevel=0.004, shadow=False)
            add_box(f"{prefix}_shadow_specimen_head_on_front_plane", [specimen_x, 2.79, zz + 0.14], [0.012, 0.13, 0.13], mats["ink"], collection, bevel=0.010, shadow=False)
            add_box(f"{prefix}_shadow_specimen_left_arm_on_front_plane", [specimen_x, 2.48, zz - 0.08], [0.010, 0.28, 0.040], mats["ink"], collection, bevel=0.003, yaw=0.25, shadow=False)
            add_box(f"{prefix}_shadow_specimen_right_arm_on_front_plane", [specimen_x, 2.48, zz + 0.36], [0.010, 0.28, 0.040], mats["ink"], collection, bevel=0.003, yaw=-0.25, shadow=False)
            add_box(f"{prefix}_brass_pin_pair_left", [front_x - sign * 0.030, 2.84, zz - 0.48], [0.012, 0.048, 0.036], mats["brass"], collection, bevel=0.001, shadow=False)
            add_box(f"{prefix}_brass_pin_pair_right", [front_x - sign * 0.030, 2.84, zz + 0.48], [0.012, 0.048, 0.036], mats["brass"], collection, bevel=0.001, shadow=False)


def add_spine_bay_micro_content(mats, collection, lights):
    bay_zs = [-48, -36, -24, -12, 0, 12, 24, 36, 48]
    for side, face_x, sign in [("west", -6.88, -1), ("east", 6.88, 1)]:
        yaw = math.pi / 2 if side == "west" else -math.pi / 2
        for idx, z in enumerate(bay_zs, start=1):
            add_box(f"V57_spine_{side}_bay_{idx:02d}_paper_caption_panel_not_runtime_text", [face_x - sign * 0.018, 2.34, z - 1.62], [0.020, 0.52, 0.72], mats["paper"], collection, bevel=0.003, shadow=False)
            add_box(f"V57_spine_{side}_bay_{idx:02d}_paper_caption_rule_01", [face_x - sign * 0.030, 2.44, z - 1.62], [0.012, 0.018, 0.50], mats["brass"], collection, bevel=0.001, shadow=False)
            add_box(f"V57_spine_{side}_bay_{idx:02d}_paper_caption_rule_02", [face_x - sign * 0.030, 2.31, z - 1.62], [0.012, 0.014, 0.42], mats["black"], collection, bevel=0.001, shadow=False)
            if idx in {1, 4, 7}:
                add_flat_puppet_study(f"V57_spine_{side}_bay_{idx:02d}_shadow_screen_specimen", face_x, 2.62, z + 0.70, side, mats, collection, scale=0.62)
            else:
                add_box(f"V57_spine_{side}_bay_{idx:02d}_frosted_runtime_thumbnail_layer", [face_x - sign * 0.030, 2.68, z + 0.58], [0.018, 0.56, 0.86], mats["screen"], collection, bevel=0.003, shadow=False)
                add_box(f"V57_spine_{side}_bay_{idx:02d}_restrained_cyan_runtime_status_tick", [face_x - sign * 0.044, 2.98, z + 0.16], [0.014, 0.036, 0.30], mats["cyan"], collection, bevel=0.001, shadow=False)
            add_label(f"V57_spine_{side}_bay_{idx:02d}_short_index_label", f"{idx:02d}", [face_x - sign * 0.050, 1.76, z + 1.86], 0.052, mats["brass"], collection, yaw=yaw)
    for z in [-42, -18, 6, 30, 54]:
        add_area_light(f"V57_render_spine_wall_content_soft_readability_{z:+03.0f}", [0, 4.65, z], [0, 1.4, z], 46, 8.0, lights)


def add_zone_stay_points_and_branch_clarity(mats, collection, lights):
    for idx, (key, label, side, end, start, center, size) in enumerate(ZONE_SPECS, start=1):
        sign = -1 if side == "west" else 1
        x, z = end
        sx, sz = start
        cx = (x + sx) * 0.5
        add_box(f"V57_route_branch_{key}_thin_black_edge_west", [cx, 0.462, z - 0.78], [abs(x - sx) + 0.18, 0.010, 0.026], mats["black"], collection, bevel=0.001, shadow=False)
        add_box(f"V57_route_branch_{key}_thin_black_edge_east", [cx, 0.462, z + 0.78], [abs(x - sx) + 0.18, 0.010, 0.026], mats["black"], collection, bevel=0.001, shadow=False)
        add_box(f"V57_route_branch_{key}_brass_arrival_stop_line", [x - sign * 1.20, 0.472, z], [0.060, 0.014, 2.16], mats["brass"], collection, bevel=0.001, shadow=False)
        add_label(f"V57_route_branch_{key}_small_floor_number", f"{idx:02d}", [x - sign * 2.08, 0.485, z + 1.28], 0.070, mats["brass"], collection, yaw=0)
        add_area_light(f"V57_render_branch_{key}_not_dark_threshold_fill", [x - sign * 1.8, 4.75, z], [x - sign * 0.4, 1.0, z], 54, 3.8, lights)


def add_forum_theater_finish_pass(mats, collection, lights):
    add_box("V57_forum_shadow_screen_subtle_bottom_diffuser_slot", [0, 1.03, -0.68], [8.80, 0.036, 0.034], mats["warm_lens"], collection, bevel=0.001, shadow=False)
    add_box("V57_forum_shadow_screen_subtle_top_diffuser_slot", [0, 4.18, -0.68], [8.80, 0.034, 0.034], mats["warm_lens"], collection, bevel=0.001, shadow=False)
    for idx, x in enumerate([-3.6, -2.2, -0.8, 0.8, 2.2, 3.6], start=1):
        add_box(f"V57_forum_screen_abstract_puppet_scene_silhouette_{idx:02d}", [x, 2.45 + (idx % 2) * 0.22, -0.735], [0.12, 0.92, 0.020], mats["ink"], collection, bevel=0.012, shadow=False)
    add_label("V57_forum_small_shadow_theater_runtime_caption", "SHADOW THEATER", [0, 1.18, -0.82], 0.075, mats["brass"], collection, yaw=0)
    add_area_light("V57_render_forum_open_theater_even_more_readable", [0, 4.80, 5.6], [0, 1.0, 3.2], 88, 7.5, lights)


def add_v57_light_balance(mats, lights):
    scene = bpy.context.scene
    scene.view_settings.exposure = 1.34
    scene.view_settings.gamma = 1.0
    if scene.world:
        scene.world.color = (0.28, 0.24, 0.19)
    add_area_light("V57_render_spine_open_hours_broad_soft_lift", [0, 6.38, 6.0], [0, 1.1, 0], 168, 19.0, lights)
    add_area_light("V57_render_origin_and_craft_exhibit_readability_lift", [0, 5.45, 36.0], [0, 1.35, 36.0], 118, 16.0, lights)


def write_external_asset_record():
    V57_ASSET_DIR.mkdir(parents=True, exist_ok=True)
    source_polyhaven = ROOT / "public" / "assets" / "textures" / "gallery" / "v56" / "polyhaven"
    target_polyhaven = V57_ASSET_DIR / "polyhaven"
    if source_polyhaven.exists() and not target_polyhaven.exists():
        shutil.copytree(source_polyhaven, target_polyhaven)
    V57_ASSET_RECORD.write_text(
        """# Cloud Shadow Gallery V57 External Assets

Accessed: 2026-06-14

V57 is an exhibit-operation detail pass on V56. It reuses the controlled CC0 Poly Haven PBR material archive and does not import a complete museum/gallery model. New geometry is procedural: wallcase shelves, internal case lights, brass pins, linen mounts, abstract puppet specimens, short labels, route stop lines, and theater finish details.

## License Evidence

Poly Haven license page: https://polyhaven.com/license

Poly Haven assets are CC0 and commercially usable.

## Reused CC0 Assets

| Asset | Source | Local files | License | V57 use |
| --- | --- | --- | --- | --- |
| ceiling_interior | https://polyhaven.com/a/ceiling_interior | `polyhaven/ceiling_interior` | CC0 | Existing sealed ceiling and coffer context. |
| beige_wall_001 | https://polyhaven.com/a/beige_wall_001 | `polyhaven/beige_wall_001` | CC0 | Wall carriers, caption panels, neutral exhibit fields. |
| concrete_panels | https://polyhaven.com/a/concrete_panels | `polyhaven/concrete_panels` | CC0 | Forum side walls and architectural slabs. |
| fine_grained_wood | https://polyhaven.com/a/fine_grained_wood | `polyhaven/fine_grained_wood` | CC0 | Acoustic battens and dark trim. |
| wooden_panels | https://polyhaven.com/a/wooden_panels | `polyhaven/wooden_panels` | CC0 | Wall bay wood inserts and exhibit back panels. |
| oak_veneer_01 | https://polyhaven.com/a/oak_veneer_01 | `polyhaven/oak_veneer_01` | CC0 | Wallcase shelves, rails, and furniture veneer detail. |
| granite_tile | https://polyhaven.com/a/granite_tile | `polyhaven/granite_tile` | CC0 | Stone plinths, bases, and route floor context. |
| metal_plate | https://polyhaven.com/a/metal_plate | `polyhaven/metal_plate` | CC0 | Black steel frames, gaskets, track parts, and hardware. |
| wood_floor | https://polyhaven.com/a/wood_floor | `polyhaven/wood_floor` | CC0 | Legacy inherited wood surfaces where present. |
| grey_tiles | https://polyhaven.com/a/grey_tiles | `polyhaven/grey_tiles` | CC0 | Legacy inherited stone floor context where present. |
| plastered_wall_04 | https://polyhaven.com/a/plastered_wall_04 | `polyhaven/plastered_wall_04` | CC0 | Legacy inherited neutral planes where present. |
| marble_01 | https://polyhaven.com/a/marble_01 | `polyhaven/marble_01` | CC0 | Legacy inherited honed stone case surfaces where present. |

## Dynamic Content Boundary

V57 adds abstract display specimens and short operational labels only. It does not bake backend-driven exhibit images, video, or long curatorial text into the GLB. Runtime content remains attached through `ANCHOR_` nodes and frontend exhibit loading.
""",
        encoding="utf-8",
    )
    debug_log(f"V57 wrote external asset record: {V57_ASSET_RECORD}")


def enforce_hidden_runtime_protocol_proxies():
    mats = build_v57_mats()
    proxy_material = mats["transparent_proxy"]
    proxy_material.blend_method = "BLEND"
    proxy_material.show_transparent_back = False
    for obj in bpy.data.objects:
        if not obj.name.startswith(PROTECTED_PREFIXES):
            continue
        obj.hide_render = True
        obj.hide_viewport = False
        if obj.type == "MESH" and hasattr(obj.data, "materials"):
            assign(obj, proxy_material)
        obj["runtimeRole"] = obj.get("runtimeRole", "protocolProxyHiddenByFrontend")
        obj["renderVisibility"] = "hiddenInBlenderPreviewAndRuntime"


def hide_overhead_for_roofcut():
    original = {}
    for obj in bpy.data.objects:
        lower = obj.name.lower()
        y = three_position(obj)[1] if obj.type == "MESH" else 0.0
        if obj.type != "LIGHT" and (y > 5.25 or "ceiling" in lower or "roof" in lower or "render_" in lower or "camera_" in lower):
            original.setdefault(obj.name, obj.hide_render)
            obj.hide_render = True
    return original


def restore_hide_render(original):
    for name, hide_render in original.items():
        obj = bpy.data.objects.get(name)
        if obj:
            obj.hide_render = hide_render


def add_v57_refinement_layer():
    mats = build_v57_mats()
    collection = create_collection("V57 exhibit operation wallcase content and readable route details")
    lights = create_collection("V57 render-only exhibit readability lights")
    add_wallcase_operational_detail(mats, collection, lights)
    add_wallcase_front_visible_display_layer(mats, collection)
    add_spine_bay_micro_content(mats, collection, lights)
    add_zone_stay_points_and_branch_clarity(mats, collection, lights)
    add_forum_theater_finish_pass(mats, collection, lights)
    add_v57_light_balance(mats, lights)
    write_external_asset_record()
    debug_log("V57 refinement layer complete")


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    enforce_hidden_runtime_protocol_proxies()
    cameras = {
        "roofcut": v37.add_render_camera("V57_camera_roofcut_route_and_exhibit_operation", [0, 122, 0], [0, 0, 0], ortho=154),
        "entry": v37.add_render_camera("V57_camera_entry_clear_spine_exhibit_bays", [0, 1.74, 63.4], [0, 3.12, 28.0], lens=24),
        "forum": v37.add_render_camera("V57_camera_forum_shadow_theater_finish", [-4.8, 1.86, 14.8], [0, 2.72, 0.8], lens=25),
        "section": v37.add_render_camera("V57_camera_origin_section_operational_wallcases", [-24.0, 1.86, 27.6], [-38.0, 2.62, 32.2], lens=24),
        "route": v37.add_render_camera("V57_camera_route_clear_axis_wall_content", [0.0, 1.86, 49.0], [0.0, 2.65, -36.0], lens=24),
        "detail": v37.add_render_camera("V57_camera_wallcase_mounts_puppet_and_hardware", [-28.5, 1.32, 33.9], [-35.35, 2.10, 33.55], lens=48),
    }

    original = hide_overhead_for_roofcut()
    world = bpy.context.scene.world
    old_world_color = tuple(world.color) if world else None
    old_exposure = bpy.context.scene.view_settings.exposure
    old_camera = bpy.context.scene.camera
    roofcut_light = None
    try:
        if world:
            world.color = (0.64, 0.58, 0.48)
        bpy.context.scene.view_settings.exposure = 1.52
        roofcut_light = add_area_light("V57_temp_roofcut_overhead_plan_light", [0, 72, 0], [0, 0, 0], 1080, 94, bpy.context.scene.collection)
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v57-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        if roofcut_light:
            safe_remove_object(roofcut_light)
        if world and old_world_color is not None:
            world.color = old_world_color
        bpy.context.scene.view_settings.exposure = old_exposure
        bpy.context.scene.camera = old_camera
        restore_hide_render(original)

    for key in ("entry", "forum", "section", "route", "detail"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v57-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    DEBUG_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    DEBUG_LOG_PATH.write_text("", encoding="utf-8")
    debug_log("V57 open V56 source blend")
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    debug_log("V57 rename scene")
    v28.rename_scene_version(previous="V56", current="V57")
    debug_log("V57 apply open-hours render baseline")
    v30.set_open_hours_render_settings()
    debug_log("V57 add exhibit operation, wallcase, route, and forum finish layer")
    add_v57_refinement_layer()
    enforce_hidden_runtime_protocol_proxies()
    if render:
        debug_log("V57 render shots")
        render_shots()
    debug_log("V57 build scene done")


def export_files():
    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    BLEND_PATH.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_PATH))
    bpy.ops.export_scene.gltf(
        filepath=str(MODEL_PATH),
        export_format="GLB",
        export_extras=True,
        export_apply=False,
        export_lights=True,
    )


def main():
    build_scene(render=True)
    export_files()
    print("V57 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v57-full-gallery-entry.png'}")


if __name__ == "__main__":
    main()
