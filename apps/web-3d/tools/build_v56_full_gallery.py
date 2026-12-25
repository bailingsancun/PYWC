import math
import shutil
import sys
import urllib.request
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


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v55-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v56-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v56-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"
DEBUG_LOG_PATH = SHOT_DIR / "v56-build-debug.log"
V56_ASSET_DIR = ROOT / "public" / "assets" / "textures" / "gallery" / "v56"
TEXTURE_ROOT = V56_ASSET_DIR / "polyhaven"
V56_ASSET_RECORD = V56_ASSET_DIR / "EXTERNAL_ASSETS.md"

PROTECTED_PREFIXES = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")

ZONE_SPECS = [
    ("origin", "01 ORIGIN", "west", [-34.0, 32.0], [-7.2, 32.0], [-33.0, 32.0], [26.0, 20.0]),
    ("craft", "02 CRAFT", "east", [34.0, 41.0], [7.2, 41.0], [33.0, 41.0], [26.0, 20.0]),
    ("regions", "03 REGIONS", "east", [34.0, 8.0], [7.2, 8.0], [33.0, 8.0], [24.0, 18.0]),
    ("characters", "04 CHARACTERS", "west", [-34.0, -38.0], [-7.2, -38.0], [-33.0, -38.0], [26.0, 20.0]),
    ("heritage", "05 HERITAGE", "west", [-27.0, -52.0], [-7.2, -52.0], [-27.0, -52.0], [24.0, 16.0]),
    ("ai", "06 AI LAB", "east", [34.0, -42.5], [7.2, -42.5], [33.0, -42.5], [24.0, 18.0]),
]

POLYHAVEN_TEXTURE_DOWNLOADS = {
    "wooden_panels": {
        "diff": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/wooden_panels/wooden_panels_diff_1k.jpg",
        "nor_gl": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/wooden_panels/wooden_panels_nor_gl_1k.jpg",
        "rough": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/wooden_panels/wooden_panels_rough_1k.jpg",
    },
    "oak_veneer_01": {
        "diff": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/oak_veneer_01/oak_veneer_01_diff_1k.jpg",
        "nor_gl": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/oak_veneer_01/oak_veneer_01_nor_gl_1k.jpg",
        "rough": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/oak_veneer_01/oak_veneer_01_rough_1k.jpg",
    },
}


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


def assign(obj, material):
    if obj.type == "MESH" and hasattr(obj.data, "materials"):
        obj.data.materials.clear()
        obj.data.materials.append(material)
    return obj


def add_box(name, pos, size, material, collection, bevel=0.0, yaw=0.0, shadow=True):
    return v55.add_box(name, pos, size, material, collection, bevel=bevel, yaw=yaw, shadow=shadow)


def add_label(name, text, pos, size, material, collection, yaw=0.0, align="CENTER"):
    return v55.add_label(name, text, pos, size, material, collection, yaw=yaw, align=align)


def add_area_light(name, pos, target, energy, size, collection):
    return v55.add_area_light(name, pos, target, energy, size, collection)


def is_protocol_object(obj):
    return obj.name.startswith(PROTECTED_PREFIXES)


def ensure_v56_asset_archive():
    source_polyhaven = ROOT / "public" / "assets" / "textures" / "gallery" / "v55" / "polyhaven"
    TEXTURE_ROOT.mkdir(parents=True, exist_ok=True)
    if source_polyhaven.exists():
        for child in source_polyhaven.iterdir():
            target = TEXTURE_ROOT / child.name
            if child.is_dir() and not target.exists():
                shutil.copytree(child, target)

    for asset_id, suffixes in POLYHAVEN_TEXTURE_DOWNLOADS.items():
        tex_dir = TEXTURE_ROOT / asset_id / "textures"
        tex_dir.mkdir(parents=True, exist_ok=True)
        for suffix, url in suffixes.items():
            target = tex_dir / f"{asset_id}_{suffix}_1k.jpg"
            if target.exists() and target.stat().st_size > 0:
                continue
            try:
                debug_log(f"V56 download Poly Haven {asset_id} {suffix}")
                with urllib.request.urlopen(url, timeout=45) as response:
                    target.write_bytes(response.read())
            except Exception as exc:
                debug_log(f"V56 warning: could not download {url}: {exc}")


def create_v56_polyhaven_material(name, asset_id, color, **kwargs):
    old_root = v55.TEXTURE_ROOT
    v55.TEXTURE_ROOT = TEXTURE_ROOT
    try:
        material = v55.create_polyhaven_material(name, asset_id, color, **kwargs)
    finally:
        v55.TEXTURE_ROOT = old_root
    material["assetSource"] = "Poly Haven"
    material["assetId"] = asset_id
    material["assetLicense"] = "CC0"
    material["assetUse"] = "V56 architectural material upgrade; no dynamic exhibit content baked"
    return material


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


def build_v56_mats():
    ensure_v56_asset_archive()
    return {
        "wall": material_by_tokens("beige_wall_001", required=False) or material_by_tokens("warm", "museum", "plaster", required=False),
        "concrete": material_by_tokens("concrete_panels", required=False) or material_by_tokens("controlled", "architectural", "wall", "slabs", required=False),
        "ceiling": material_by_tokens("ceiling_interior", required=False) or material_by_tokens("acoustic", "ceiling", required=False),
        "wood": material_by_tokens("fine_grained_wood", required=False) or material_by_tokens("dark", "oriental", "woodwork", required=False),
        "wood_panel": create_v56_polyhaven_material(
            "V56 PolyHaven wooden_panels architectural wall bay panels - CC0 PBR",
            "wooden_panels",
            (0.30, 0.18, 0.095, 1),
            normal_strength=0.14,
            roughness=0.68,
        ),
        "oak_veneer": create_v56_polyhaven_material(
            "V56 PolyHaven oak_veneer_01 refined showcase furniture veneer - CC0 PBR",
            "oak_veneer_01",
            (0.42, 0.28, 0.15, 1),
            normal_strength=0.10,
            roughness=0.62,
        ),
        "granite": material_by_tokens("granite_tile", required=False) or material_by_tokens("honed", "stone", required=False),
        "metal": material_by_tokens("metal_plate", required=False) or material_by_tokens("black", "steel", required=False),
        "black": material_by_tokens("disciplined", "matte", "black", "steel", required=False) or material_by_tokens("black", "reveal", required=False),
        "brass": material_by_tokens("muted", "brushed", "brass", required=False) or material_by_tokens("brass", required=False),
        "glass": material_by_tokens("low", "iron", "glass", required=False) or material_by_tokens("case", "glass", required=False),
        "screen": material_by_tokens("vellum", "shadow", "screen", required=False) or material_by_tokens("translucent", "shadow", required=False),
        "warm_lens": material_by_tokens("warm", "museum", "diffuser", "lens", required=False)
        or mat_once("V56 warm linear gallery diffuser lens", (1.0, 0.84, 0.55, 0.42), roughness=0.44, alpha=0.42, emission=(1.0, 0.62, 0.34, 1), emission_strength=0.70),
        "lantern": material_by_tokens("square", "lantern", "frosted", required=False)
        or mat_once("V56 quiet square lantern warm lens", (0.98, 0.84, 0.56, 0.46), roughness=0.55, alpha=0.46, emission=(0.95, 0.60, 0.32, 1), emission_strength=0.90),
        "paper": material_by_tokens("warm", "archive", "paper", required=False)
        or mat_once("V56 warm curatorial paper insert", (0.82, 0.75, 0.62, 1), roughness=0.88),
        "cyan": material_by_tokens("restrained", "cyan", required=False)
        or mat_once("V56 restrained cyan digital edge", (0.035, 0.26, 0.30, 0.28), roughness=0.42, alpha=0.28, emission=(0.018, 0.16, 0.19, 1), emission_strength=0.24),
        "transparent_proxy": mat_once("V56 transparent runtime proxy material", (0.0, 0.0, 0.0, 0.0), roughness=1.0, alpha=0.0),
    }


def cleanup_inherited_visual_clutter():
    removed = 0
    remove_tokens = (
        "spine_edge_low_glass_vitrine",
        "spine_low_vitrine",
        "low_vitrine_refined_case",
        "spine_long_fine_wood_ceiling_slat",
        "spine_square_lantern",
        "spine_ordered_black_track_light_bar",
        "controlled_vertical_panel_joint",
        "fine_grained_wood_curatorial_band",
        "frosted_shadow_direction_blade",
        "short_vertical_label",
        "route_floor_label",
    )
    for obj in list(bpy.data.objects):
        if is_protocol_object(obj):
            continue
        lower = obj.name.lower()
        if obj.type == "LIGHT" and ("render_" in lower or "temp_roofcut" in lower):
            if safe_remove_object(obj):
                removed += 1
            continue
        if any(token in lower for token in remove_tokens):
            if safe_remove_object(obj):
                removed += 1
                continue
        if obj.type == "MESH":
            x, _y, z = three_position(obj)
            if abs(x) < 3.9 and -58.0 < z < 58.0 and any(token in lower for token in ("vitrine", "cabinet", "plinth", "table", "pod")):
                if safe_remove_object(obj):
                    removed += 1
    debug_log(f"V56 removed inherited route/ceiling/wall visual clutter objects: {removed}")


def add_spine_wall_exhibition_bays(mats, collection, lights):
    # These shallow bays give the long spine a real museum rhythm without blocking the walkable axis.
    bay_zs = [-48, -36, -24, -12, 0, 12, 24, 36, 48]
    for side, face_x, sign in [("west", -6.78, -1), ("east", 6.78, 1)]:
        for idx, z in enumerate(bay_zs, start=1):
            bay_w = 5.35 if idx % 3 else 4.35
            add_box(f"V56_spine_{side}_recessed_wall_exhibit_bay_{idx:02d}_warm_plaster_field", [face_x, 2.90, z], [0.052, 2.70, bay_w], mats["wall"], collection, bevel=0.004)
            add_box(f"V56_spine_{side}_recessed_wall_exhibit_bay_{idx:02d}_wooden_panel_insert", [face_x - sign * 0.030, 2.78, z], [0.044, 2.18, bay_w - 0.72], mats["wood_panel"], collection, bevel=0.004)
            for rail_idx, rail_z in enumerate([z - bay_w * 0.24, z, z + bay_w * 0.24], start=1):
                add_box(f"V56_spine_{side}_exhibit_bay_{idx:02d}_thin_vertical_wood_panel_joint_{rail_idx:02d}", [face_x - sign * 0.060, 2.78, rail_z], [0.028, 2.02, 0.028], mats["black"], collection, bevel=0.001)
            add_box(f"V56_spine_{side}_exhibit_bay_{idx:02d}_black_steel_left_reveal", [face_x - sign * 0.020, 2.90, z - bay_w * 0.5], [0.060, 2.86, 0.045], mats["black"], collection, bevel=0.001)
            add_box(f"V56_spine_{side}_exhibit_bay_{idx:02d}_black_steel_right_reveal", [face_x - sign * 0.020, 2.90, z + bay_w * 0.5], [0.060, 2.86, 0.045], mats["black"], collection, bevel=0.001)
            add_box(f"V56_spine_{side}_exhibit_bay_{idx:02d}_oak_veneer_top_rail", [face_x - sign * 0.035, 4.35, z], [0.066, 0.105, bay_w + 0.18], mats["oak_veneer"], collection, bevel=0.003)
            add_box(f"V56_spine_{side}_exhibit_bay_{idx:02d}_oak_veneer_bottom_rail", [face_x - sign * 0.035, 1.46, z], [0.066, 0.105, bay_w + 0.18], mats["oak_veneer"], collection, bevel=0.003)
            add_box(f"V56_spine_{side}_exhibit_bay_{idx:02d}_honed_stone_kick_at_real_wall_base", [face_x - sign * 0.052, 0.82, z], [0.075, 0.36, bay_w + 0.26], mats["granite"], collection, bevel=0.003)
            add_box(f"V56_spine_{side}_exhibit_bay_{idx:02d}_thin_warm_light_slot", [face_x - sign * 0.052, 3.82, z], [0.030, 0.050, bay_w - 0.80], mats["warm_lens"], collection, bevel=0.001, shadow=False)
            if idx in {2, 5, 8}:
                add_box(f"V56_spine_{side}_exhibit_bay_{idx:02d}_small_frosted_runtime_media_carrier", [face_x - sign * 0.075, 2.72, z], [0.028, 1.18, 1.86], mats["glass"], collection, bevel=0.004, shadow=False)
                add_box(f"V56_spine_{side}_exhibit_bay_{idx:02d}_brass_caption_rail", [face_x - sign * 0.095, 1.88, z], [0.026, 0.085, 1.70], mats["brass"], collection, bevel=0.001)
        for z in [-42, -18, 6, 30, 54]:
            add_area_light(f"V56_render_spine_{side}_wall_bay_soft_wash_{z:+03.0f}", [face_x - sign * 1.25, 3.95, z], [face_x, 2.25, z], 32, 3.2, lights)


def add_ceiling_coffer_and_light_refinement(mats, collection, lights):
    # One disciplined ceiling logic: transverse coffers, side slots, and regular warm pools.
    add_box("V56_spine_unified_flat_acoustic_ceiling_insert_no_extra_layers", [0, 6.42, 0], [10.85, 0.090, 112.0], mats["ceiling"], collection, bevel=0.006)
    add_box("V56_spine_single_recessed_center_dark_shadow_tray", [0, 6.335, 0], [4.15, 0.040, 110.0], mats["black"], collection, bevel=0.003)
    for idx, z in enumerate(range(-52, 57, 8), start=1):
        add_box(f"V56_spine_transverse_black_steel_ceiling_coffer_rib_{idx:02d}", [0, 6.20, z], [11.72, 0.105, 0.095], mats["black"], collection, bevel=0.002)
        if idx % 2 == 0:
            add_box(f"V56_spine_center_square_lantern_brightened_diffuser_{idx:02d}", [0, 6.015, z], [0.92, 0.055, 0.92], mats["lantern"], collection, bevel=0.010, shadow=False)
            add_area_light(f"V56_render_spine_ceiling_square_lantern_fill_{idx:02d}", [0, 5.88, z], [0, 1.05, z], 72, 4.2, lights)
    for side, x in [("west", -4.35), ("east", 4.35)]:
        add_box(f"V56_spine_{side}_continuous_warm_side_ceiling_slot_lens", [x, 6.08, 0], [0.085, 0.050, 104.0], mats["warm_lens"], collection, bevel=0.001, shadow=False)
        add_box(f"V56_spine_{side}_black_track_light_recess_parallel_to_route", [x + (-0.32 if side == "west" else 0.32), 6.10, 0], [0.110, 0.085, 104.0], mats["black"], collection, bevel=0.002)


def add_wayfinding_and_branch_threshold_refinement(mats, collection, lights):
    add_box("V56_entry_public_spine_wall_mounted_route_map_black_steel_backbox", [-6.66, 2.52, 50.8], [0.060, 1.30, 2.40], mats["black"], collection, bevel=0.004)
    add_box("V56_entry_public_spine_wall_mounted_route_map_frosted_glass_surface", [-6.705, 2.52, 50.8], [0.028, 1.08, 2.08], mats["screen"], collection, bevel=0.004, shadow=False)
    add_box("V56_entry_public_spine_route_map_main_axis_brass_line", [-6.728, 2.54, 50.8], [0.020, 0.050, 1.58], mats["brass"], collection, bevel=0.001, shadow=False)
    for idx, branch_z in enumerate([-0.56, -0.28, 0.02, 0.34, 0.62, 0.82], start=1):
        add_box(f"V56_entry_public_spine_route_map_branch_tick_{idx:02d}", [-6.742, 2.54 + branch_z, 50.8], [0.020, 0.036, 0.54], mats["cyan" if idx in {3, 6} else "brass"], collection, bevel=0.001, shadow=False)
    add_label("V56_entry_public_spine_route_map_label", "MAIN ROUTE", [-6.760, 3.24, 50.8], 0.070, mats["brass"], collection, yaw=math.pi / 2)

    add_box("V56_main_spine_clear_axis_warm_line_continuity_overlay", [0, 0.430, 0], [0.060, 0.012, 112.0], mats["brass"], collection, bevel=0.001, shadow=False)
    for idx, z in enumerate([50, 32, 14, -4, -22, -40], start=1):
        add_box(f"V56_main_spine_numbered_branch_decision_floor_node_{idx:02d}", [0, 0.448, z], [0.82, 0.012, 0.82], mats["warm_lens"], collection, bevel=0.002, shadow=False)

    for key, label, side, end, start, center, size in ZONE_SPECS:
        x, z = end
        sign = -1 if side == "west" else 1
        yaw = math.pi / 2 if side == "west" else -math.pi / 2
        accent = mats["cyan"] if key in {"regions", "ai"} else mats["brass"]
        # Wall-mounted direction blades read as signage instead of floating clutter.
        add_box(f"V56_wayfinding_{key}_side_wall_black_steel_backplate", [x - sign * 0.42, 2.86, z], [0.050, 1.28, 2.15], mats["black"], collection, bevel=0.004)
        add_box(f"V56_wayfinding_{key}_side_wall_frosted_label_lens", [x - sign * 0.455, 2.86, z], [0.026, 1.02, 1.82], mats["screen"], collection, bevel=0.004, shadow=False)
        add_box(f"V56_wayfinding_{key}_brass_number_tick", [x - sign * 0.480, 3.38, z - 0.80], [0.020, 0.15, 0.26], accent, collection, bevel=0.001)
        add_label(f"V56_wayfinding_{key}_readable_branch_label", label, [x - sign * 0.505, 3.05, z], 0.095, accent, collection, yaw=yaw)
        add_box(f"V56_wayfinding_{key}_floor_branch_soft_arrival_pool", [(x + start[0]) * 0.5, 0.358, z], [abs(x - start[0]) + 0.22, 0.012, 1.18], mats["warm_lens"], collection, bevel=0.001, shadow=False)
        add_area_light(f"V56_render_wayfinding_{key}_threshold_human_scale_fill", [x - sign * 1.10, 3.95, z], [x - sign * 0.2, 1.3, z], 38, 3.0, lights)


def add_showcase_detail_pass(mats, collection):
    # Add believable hardware and plinth layering to the existing generic cases.
    case_specs = [
        ("origin", -35.82, 32.0, 4),
        ("craft", 35.82, 41.0, 4),
        ("regions", 35.82, 8.0, 3),
        ("characters", -35.82, -38.0, 4),
        ("heritage", -28.82, -52.0, 3),
        ("ai", 35.82, -42.5, 3),
    ]
    for key, x, z, count in case_specs:
        sign = -1 if x < 0 else 1
        for idx in range(count):
            zz = z + (idx - (count - 1) * 0.5) * 3.10
            add_box(f"V56_{key}_wallcase_{idx+1:02d}_double_glass_thickness_edge_top", [x - sign * 0.040, 3.48, zz], [0.030, 0.040, 2.02], mats["glass"], collection, bevel=0.002, shadow=False)
            add_box(f"V56_{key}_wallcase_{idx+1:02d}_double_glass_thickness_edge_bottom", [x - sign * 0.040, 1.18, zz], [0.030, 0.040, 2.02], mats["glass"], collection, bevel=0.002, shadow=False)
            add_box(f"V56_{key}_wallcase_{idx+1:02d}_black_rubber_gasket_left", [x - sign * 0.060, 2.32, zz - 1.03], [0.025, 2.12, 0.030], mats["black"], collection, bevel=0.001)
            add_box(f"V56_{key}_wallcase_{idx+1:02d}_black_rubber_gasket_right", [x - sign * 0.060, 2.32, zz + 1.03], [0.025, 2.12, 0.030], mats["black"], collection, bevel=0.001)
            add_box(f"V56_{key}_wallcase_{idx+1:02d}_tiny_brass_hinge_upper", [x - sign * 0.076, 3.02, zz - 0.95], [0.026, 0.18, 0.045], mats["brass"], collection, bevel=0.001)
            add_box(f"V56_{key}_wallcase_{idx+1:02d}_tiny_brass_hinge_lower", [x - sign * 0.076, 1.66, zz - 0.95], [0.026, 0.18, 0.045], mats["brass"], collection, bevel=0.001)


def add_forum_refinement(mats, collection, lights):
    for side, x in [("west", -5.92), ("east", 5.92)]:
        add_box(f"V56_forum_{side}_vertical_acoustic_batten_array_back_01", [x, 2.90, 1.2], [0.070, 3.40, 0.105], mats["wood"], collection, bevel=0.003)
        add_box(f"V56_forum_{side}_vertical_acoustic_batten_array_back_02", [x, 2.90, 3.0], [0.070, 3.40, 0.105], mats["wood"], collection, bevel=0.003)
        add_box(f"V56_forum_{side}_vertical_acoustic_batten_array_back_03", [x, 2.90, 4.8], [0.070, 3.40, 0.105], mats["wood"], collection, bevel=0.003)
        add_box(f"V56_forum_{side}_low_warm_side_aisle_footlight", [x, 0.96, 5.0], [0.036, 0.052, 8.6], mats["warm_lens"], collection, bevel=0.001, shadow=False)
    add_box("V56_forum_proscenium_black_upper_light_bridge", [0, 4.72, 0.10], [10.4, 0.115, 0.150], mats["black"], collection, bevel=0.004)
    add_box("V56_forum_proscenium_warm_graze_lens", [0, 4.57, 0.16], [8.9, 0.045, 0.055], mats["warm_lens"], collection, bevel=0.001, shadow=False)
    add_area_light("V56_render_forum_screen_warmer_audience_readability", [0, 4.35, 1.8], [0, 1.0, 6.0], 98, 6.0, lights)


def add_v56_light_balance(mats, lights):
    scene = bpy.context.scene
    scene.view_settings.exposure = 1.27
    scene.view_settings.gamma = 1.0
    if scene.world:
        scene.world.color = (0.25, 0.22, 0.18)
    add_area_light("V56_render_full_spine_even_open_hours_lift", [0, 6.18, 8.0], [0, 1.0, 0], 215, 20.0, lights)
    add_area_light("V56_render_entry_axis_brighter_but_soft", [0, 5.70, 45.0], [0, 1.15, 39.0], 138, 11.0, lights)
    add_area_light("V56_render_south_spine_wayfinding_readability", [0, 5.70, -35.0], [0, 1.15, -34.0], 145, 12.0, lights)


def add_runtime_collision_notes(mats, collection):
    # V56 keeps the public spine clear; added refinement geometry is wall-mounted and uses inherited wall collision.
    return


def write_external_asset_record():
    V56_ASSET_DIR.mkdir(parents=True, exist_ok=True)
    source_polyhaven = ROOT / "public" / "assets" / "textures" / "gallery" / "v55" / "polyhaven"
    target_polyhaven = V56_ASSET_DIR / "polyhaven"
    if source_polyhaven.exists() and not target_polyhaven.exists():
        shutil.copytree(source_polyhaven, target_polyhaven)
    V56_ASSET_RECORD.write_text(
        """# Cloud Shadow Gallery V56 External Assets

Accessed: 2026-06-13

V56 is a wall, ceiling, wayfinding, showcase hardware, and lighting refinement pass on V55. It does not import a complete museum/gallery model. New V56 geometry is procedural Blender modeling using the CC0 Poly Haven material set introduced in V55.

## License Evidence

Poly Haven license page: https://polyhaven.com/license

Poly Haven assets are CC0 and commercially usable.

## Reused CC0 Assets

| Asset | Source | Local files | License | V56 use |
| --- | --- | --- | --- | --- |
| ceiling_interior | https://polyhaven.com/a/ceiling_interior | `polyhaven/ceiling_interior` | CC0 | Refined ceiling coffers, acoustic tray fields, and brighter lantern context. |
| beige_wall_001 | https://polyhaven.com/a/beige_wall_001 | `polyhaven/beige_wall_001` | CC0 | Spine wall exhibit bays, plaster fields, and curatorial panels. |
| concrete_panels | https://polyhaven.com/a/concrete_panels | `polyhaven/concrete_panels` | CC0 | Forum acoustic walls and architectural slab context. |
| fine_grained_wood | https://polyhaven.com/a/fine_grained_wood | `polyhaven/fine_grained_wood` | CC0 | Wood rails, acoustic battens, ceiling rhythm, and entry/threshold trim. |
| wooden_panels | https://polyhaven.com/a/wooden_panels | `polyhaven/wooden_panels` | CC0 | More realistic architectural wood wall bay inserts and panel joints. |
| oak_veneer_01 | https://polyhaven.com/a/oak_veneer_01 | `polyhaven/oak_veneer_01` | CC0 | Refined showcase/furniture veneer, rails, and close-range wood detail. |
| granite_tile | https://polyhaven.com/a/granite_tile | `polyhaven/granite_tile` | CC0 | Stone plinth and floor context inherited from V55. |
| metal_plate | https://polyhaven.com/a/metal_plate | `polyhaven/metal_plate` | CC0 | Black steel reveals, track recesses, sign backplates, and showcase frames. |
| wood_floor | https://polyhaven.com/a/wood_floor | `polyhaven/wood_floor` | CC0 | Legacy inherited furniture context where present. |
| grey_tiles | https://polyhaven.com/a/grey_tiles | `polyhaven/grey_tiles` | CC0 | Legacy inherited stone context where present. |
| plastered_wall_04 | https://polyhaven.com/a/plastered_wall_04 | `polyhaven/plastered_wall_04` | CC0 | Legacy inherited neutral gallery planes where present. |
| marble_01 | https://polyhaven.com/a/marble_01 | `polyhaven/marble_01` | CC0 | Legacy inherited honed stone exhibit surfaces where present. |

## Dynamic Content Boundary

V56 removes the inherited low vitrines from the public spine so the route no longer reads as visually blocked. It adds only architectural carriers, wayfinding panels, wall bay frames, lighting, and generic showcase hardware. Images, video, and long exhibit text remain backend-driven through `ANCHOR_` nodes and runtime exhibit loading.
""",
        encoding="utf-8",
    )
    debug_log(f"V56 wrote external asset record: {V56_ASSET_RECORD}")


def enforce_hidden_runtime_protocol_proxies():
    mats = build_v56_mats()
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


def add_v56_refinement_layer():
    mats = build_v56_mats()
    collection = create_collection("V56 refined wall bays ceiling coffer wayfinding and showcase hardware")
    lights = create_collection("V56 render-only refined museum light balance")
    add_spine_wall_exhibition_bays(mats, collection, lights)
    add_ceiling_coffer_and_light_refinement(mats, collection, lights)
    add_wayfinding_and_branch_threshold_refinement(mats, collection, lights)
    add_showcase_detail_pass(mats, collection)
    add_forum_refinement(mats, collection, lights)
    add_runtime_collision_notes(mats, collection)
    add_v56_light_balance(mats, lights)
    write_external_asset_record()
    debug_log("V56 refinement layer complete")


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    enforce_hidden_runtime_protocol_proxies()
    cameras = {
        "roofcut": v37.add_render_camera("V56_camera_roofcut_refined_route_and_wall_bays", [0, 122, 0], [0, 0, 0], ortho=154),
        "entry": v37.add_render_camera("V56_camera_entry_brighter_clear_spine", [0, 1.74, 63.4], [0, 3.12, 28.0], lens=24),
        "forum": v37.add_render_camera("V56_camera_forum_refined_shadow_theater", [-4.8, 1.86, 14.8], [0, 2.72, 0.8], lens=25),
        "section": v37.add_render_camera("V56_camera_origin_wall_bays_and_showcase_detail", [-24.0, 1.86, 27.6], [-38.0, 2.62, 32.2], lens=24),
        "route": v37.add_render_camera("V56_camera_route_wayfinding_wall_rhythm", [0.0, 1.86, 49.0], [0.0, 2.65, -36.0], lens=24),
        "detail": v37.add_render_camera("V56_camera_wallcase_hardware_and_ceiling_detail", [-28.6, 1.58, 29.8], [-35.7, 2.28, 32.0], lens=34),
    }

    original = hide_overhead_for_roofcut()
    world = bpy.context.scene.world
    old_world_color = tuple(world.color) if world else None
    old_exposure = bpy.context.scene.view_settings.exposure
    old_camera = bpy.context.scene.camera
    roofcut_light = None
    try:
        if world:
            world.color = (0.62, 0.56, 0.45)
        bpy.context.scene.view_settings.exposure = 1.48
        roofcut_light = add_area_light("V56_temp_roofcut_overhead_plan_light", [0, 72, 0], [0, 0, 0], 1050, 94, bpy.context.scene.collection)
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v56-full-gallery-roofcut.png")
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
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v56-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    DEBUG_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    DEBUG_LOG_PATH.write_text("", encoding="utf-8")
    debug_log("V56 open V55 source blend")
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    debug_log("V56 rename scene")
    v28.rename_scene_version(previous="V55", current="V56")
    debug_log("V56 apply open-hours render baseline")
    v30.set_open_hours_render_settings()
    debug_log("V56 remove inherited route blockers and ceiling clutter")
    cleanup_inherited_visual_clutter()
    debug_log("V56 add wall, ceiling, wayfinding, and showcase refinement")
    add_v56_refinement_layer()
    enforce_hidden_runtime_protocol_proxies()
    if render:
        debug_log("V56 render shots")
        render_shots()
    debug_log("V56 build scene done")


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
    print("V56 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v56-full-gallery-entry.png'}")


if __name__ == "__main__":
    main()
