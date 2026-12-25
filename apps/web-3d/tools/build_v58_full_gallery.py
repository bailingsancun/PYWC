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
import build_v57_full_gallery as v57


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v57-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v58-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v58-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"
DEBUG_LOG_PATH = SHOT_DIR / "v58-build-debug.log"
V58_ASSET_DIR = ROOT / "public" / "assets" / "textures" / "gallery" / "v58"
TEXTURE_ROOT = V58_ASSET_DIR / "polyhaven"
V58_ASSET_RECORD = V58_ASSET_DIR / "EXTERNAL_ASSETS.md"

PROTECTED_PREFIXES = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")
ZONE_SPECS = v57.ZONE_SPECS

POLYHAVEN_TEXTURE_DOWNLOADS = {
    "sandstone_blocks_04": {
        "diff": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/sandstone_blocks_04/sandstone_blocks_04_diff_1k.jpg",
        "nor_gl": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/sandstone_blocks_04/sandstone_blocks_04_nor_gl_1k.jpg",
        "rough": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/sandstone_blocks_04/sandstone_blocks_04_rough_1k.jpg",
    },
    "rosewood_veneer1": {
        "diff": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rosewood_veneer1/rosewood_veneer1_diff_1k.jpg",
        "nor_gl": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rosewood_veneer1/rosewood_veneer1_nor_gl_1k.jpg",
        "rough": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rosewood_veneer1/rosewood_veneer1_rough_1k.jpg",
    },
    "wood_table_001": {
        "diff": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/wood_table_001/wood_table_001_diff_1k.jpg",
        "nor_gl": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/wood_table_001/wood_table_001_nor_gl_1k.jpg",
        "rough": "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/wood_table_001/wood_table_001_rough_1k.jpg",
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


def ensure_v58_asset_archive():
    V58_ASSET_DIR.mkdir(parents=True, exist_ok=True)
    source_polyhaven = ROOT / "public" / "assets" / "textures" / "gallery" / "v57" / "polyhaven"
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
                debug_log(f"V58 download Poly Haven {asset_id} {suffix}")
                with urllib.request.urlopen(url, timeout=60) as response:
                    target.write_bytes(response.read())
            except Exception as exc:
                debug_log(f"V58 warning: could not download {url}: {exc}")


def create_v58_polyhaven_material(name, asset_id, color, **kwargs):
    old_root = v55.TEXTURE_ROOT
    v55.TEXTURE_ROOT = TEXTURE_ROOT
    try:
        material = v55.create_polyhaven_material(name, asset_id, color, **kwargs)
    finally:
        v55.TEXTURE_ROOT = old_root
    material["assetSource"] = "Poly Haven"
    material["assetId"] = asset_id
    material["assetLicense"] = "CC0"
    material["assetUse"] = "V58 architectural wall ceiling route furniture material upgrade; no runtime exhibit content baked"
    return material


def build_v58_mats():
    ensure_v58_asset_archive()
    inherited = v57.build_v57_mats()
    return {
        "wall": inherited["wall"],
        "ceiling": create_v58_polyhaven_material(
            "V58 PolyHaven ceiling_interior single flush acoustic ceiling - CC0 PBR",
            "ceiling_interior",
            (0.34, 0.315, 0.27, 1),
            normal_strength=0.08,
            roughness=0.92,
        ),
        "sandstone": create_v58_polyhaven_material(
            "V58 PolyHaven sandstone_blocks_04 refined stone wall datum - CC0 PBR",
            "sandstone_blocks_04",
            (0.61, 0.56, 0.48, 1),
            normal_strength=0.10,
            roughness=0.86,
        ),
        "rosewood": create_v58_polyhaven_material(
            "V58 PolyHaven rosewood_veneer1 deep wood wall and ceiling trim - CC0 PBR",
            "rosewood_veneer1",
            (0.25, 0.10, 0.055, 1),
            normal_strength=0.13,
            roughness=0.62,
        ),
        "furniture_wood": create_v58_polyhaven_material(
            "V58 PolyHaven wood_table_001 refined furniture and showcase wood - CC0 PBR",
            "wood_table_001",
            (0.42, 0.26, 0.14, 1),
            normal_strength=0.12,
            roughness=0.66,
        ),
        "granite": inherited["granite"],
        "metal": inherited["metal"],
        "black": inherited["black"],
        "brass": inherited["brass"],
        "glass": inherited["glass"],
        "screen": inherited["screen"],
        "warm_lens": mat_once(
            "V58 warm architectural linear diffuser lens",
            (1.0, 0.82, 0.50, 0.40),
            roughness=0.46,
            alpha=0.40,
            emission=(1.0, 0.58, 0.30, 1),
            emission_strength=0.62,
        ),
        "lantern": mat_once(
            "V58 square lantern soft frosted museum lens",
            (0.98, 0.84, 0.56, 0.42),
            roughness=0.55,
            alpha=0.42,
            emission=(0.95, 0.56, 0.28, 1),
            emission_strength=0.72,
        ),
        "cyan": inherited["cyan"],
        "paper": inherited["paper"],
        "ink": inherited["ink"],
        "linen": inherited["linen"],
        "transparent_proxy": mat_once("V58 transparent runtime proxy material", (0.0, 0.0, 0.0, 0.0), roughness=1.0, alpha=0.0),
    }


def cleanup_v58_inherited_architectural_clutter():
    removed = 0
    remove_tokens = (
        "ceiling",
        "roof",
        "lantern",
        "track_light",
        "track_",
        "light_bar",
        "pinspot",
        "short_muted_linear_slot",
        "life_safety_floor_recessed_uplight",
        "overhead",
        "coffer",
        "cable_tray",
        "long_fine_wood_ceiling_slat",
        "single_recessed_center_dark_shadow_tray",
        "route_floor_label",
        "route_map",
        "main_spine_numbered_branch",
        "floor_ordered_decision",
        "branch_decision_floor",
        "branch_soft_arrival_pool",
        "brass_floor_decision_bar",
        "route_branch",
        "route_primary",
        "route_branch_to_",
        "clear_axis_warm_line",
        "visitor_pause_floor_rule",
        "frosted_shadow_direction_blade",
        "short_vertical_label",
        "wayfinding_",
        "threshold_",
        "entry_ordered_vertical_wood_screen_fin",
        "entry_deep_fine_wood_lintel",
        "entry_forecourt",
        "entry_small_brass_museum_identity",
        "entry_floor_main_gallery_wordmark",
        "entry_buffer_west_low_direction_island",
        "entry_buffer_east_low_direction_island",
        "entry_buffer_west_honed_stone_direction_island",
        "entry_buffer_east_honed_stone_direction_island",
        "entry_buffer_west_thin_brass_direction_edge",
        "entry_buffer_east_thin_brass_direction_edge",
        "entry_mid_spine_room_west_side_frosted_case",
        "entry_mid_spine_room_east_side_frosted_case",
        "entry_mid_spine_room_west_side_plinth",
        "entry_mid_spine_room_east_side_plinth",
        "entry_west_translucent_shadow_side_screen",
        "entry_east_translucent_shadow_side_screen",
        "controlled_vertical_panel_joint",
        "fine_grained_wood_curatorial_band",
    )
    keep_tokens = ("wallcase", "showcase", "runtime", "artifact", "specimen", "screen_abstract_puppet")
    for obj in list(bpy.data.objects):
        if is_protocol_object(obj):
            continue
        lower = obj.name.lower()
        if obj.type == "LIGHT":
            if safe_remove_object(obj):
                removed += 1
            continue
        if any(token in lower for token in remove_tokens) and not any(token in lower for token in keep_tokens):
            if safe_remove_object(obj):
                removed += 1
    debug_log(f"V58 removed inherited ceiling route portal light clutter objects: {removed}")


def route_segment(name, start, end, mats, collection, *, width=0.12, material=None, y=0.514):
    sx, sz = start
    ex, ez = end
    dx = ex - sx
    dz = ez - sz
    length = math.hypot(dx, dz)
    if length <= 0.001:
        return
    cx = (sx + ex) * 0.5
    cz = (sz + ez) * 0.5
    yaw = -math.atan2(dz, dx)
    material = material or mats["brass"]
    add_box(f"{name}_black_recess_clean_inlay_bed", [cx, y - 0.018, cz], [length + 0.18, 0.014, width + 0.12], mats["black"], collection, bevel=0.002, yaw=yaw, shadow=False)
    add_box(f"{name}_single_readable_inlaid_route_line", [cx, y, cz], [length, 0.016, width], material, collection, bevel=0.002, yaw=yaw, shadow=False)


def add_v58_clean_floor_and_route_system(mats, architecture, route):
    add_box("V58_spine_full_length_honed_stone_main_walkway", [0, 0.444, 0], [14.8, 0.054, 118.0], mats["sandstone"], architecture, bevel=0.014, shadow=False)
    add_box("V58_spine_center_quiet_ivory_route_field_no_obstructions", [0, 0.482, 0], [8.8, 0.020, 114.0], mats["wall"], architecture, bevel=0.010, shadow=False)
    route_segment("V58_route_primary_spine_entry_forum_south_axis", [0, 57.0], [0, -57.0], mats, route, width=0.115, material=mats["brass"])

    for idx, z in enumerate([50, 38, 26, 14, 2, -10, -22, -34, -46], start=1):
        add_box(f"V58_spine_decision_node_{idx:02d}_square_lantern_floor_marker", [0, 0.526, z], [0.78, 0.014, 0.78], mats["warm_lens"], route, bevel=0.002, shadow=False)
        add_box(f"V58_spine_decision_node_{idx:02d}_west_small_brass_tick", [-2.58, 0.528, z], [1.05, 0.012, 0.035], mats["brass"], route, bevel=0.001, shadow=False)
        add_box(f"V58_spine_decision_node_{idx:02d}_east_small_brass_tick", [2.58, 0.528, z], [1.05, 0.012, 0.035], mats["brass"], route, bevel=0.001, shadow=False)

    add_label("V58_entry_floor_primary_route_label_main_spine", "MAIN ROUTE", [-1.85, 0.548, 51.5], 0.115, mats["brass"], route, yaw=0, align="LEFT")

    for idx, (key, label, side, end, start, center, size) in enumerate(ZONE_SPECS, start=1):
        sx, sz = start
        ex, ez = end
        cx = (sx + ex) * 0.5
        length = abs(ex - sx)
        accent = mats["cyan"] if key in {"regions", "ai"} else mats["brass"]
        add_box(f"V58_branch_{key}_wide_stone_side_route_field_clear", [cx, 0.456, sz], [length + 1.25, 0.044, 4.55], mats["sandstone"], architecture, bevel=0.012, shadow=False)
        add_box(f"V58_branch_{key}_inner_ivory_branch_walkway_field", [cx, 0.492, sz], [length + 0.55, 0.020, 2.68], mats["wall"], architecture, bevel=0.008, shadow=False)
        route_segment(f"V58_route_branch_{key}_from_main_axis_to_gallery", start, end, mats, route, width=0.105, material=accent)
        add_box(f"V58_route_branch_{key}_arrival_cross_stop_bar", [ex + (-1.0 if side == "west" else 1.0), 0.536, ez], [0.060, 0.014, 3.86], accent, route, bevel=0.001, shadow=False)
        add_label(f"V58_route_branch_{key}_floor_number_and_short_name", f"{idx:02d} {key.upper()}", [ex + (-2.2 if side == "west" else 2.2), 0.552, ez + 1.55], 0.095, accent, route, yaw=0)


def add_v58_entry_sequence(mats, architecture, lights):
    add_box("V58_entry_black_steel_deep_outer_portal_header", [0, 5.18, 60.8], [13.2, 0.36, 0.44], mats["black"], architecture, bevel=0.012)
    add_box("V58_entry_black_steel_deep_outer_portal_west_jamb", [-6.62, 3.05, 60.8], [0.34, 4.55, 0.44], mats["black"], architecture, bevel=0.012)
    add_box("V58_entry_black_steel_deep_outer_portal_east_jamb", [6.62, 3.05, 60.8], [0.34, 4.55, 0.44], mats["black"], architecture, bevel=0.012)
    add_box("V58_entry_rosewood_refined_lintel_below_ceiling", [0, 5.62, 56.8], [11.6, 0.22, 0.86], mats["rosewood"], architecture, bevel=0.010)
    for idx, x in enumerate([-5.55, -4.65, -3.75, 3.75, 4.65, 5.55], start=1):
        add_box(f"V58_entry_side_rosewood_screen_fin_{idx:02d}", [x, 2.95, 55.05], [0.115, 4.18, 0.22], mats["rosewood"], architecture, bevel=0.006)
    add_box("V58_entry_west_frosted_shadow_screen_flush_panel", [-4.20, 2.82, 54.24], [2.18, 2.52, 0.038], mats["screen"], architecture, bevel=0.006, shadow=False)
    add_box("V58_entry_east_frosted_shadow_screen_flush_panel", [4.20, 2.82, 54.24], [2.18, 2.52, 0.038], mats["screen"], architecture, bevel=0.006, shadow=False)
    add_box("V58_entry_brass_threshold_line_only_no_furniture", [0, 0.548, 54.24], [3.20, 0.014, 0.070], mats["brass"], architecture, bevel=0.001, shadow=False)
    add_label("V58_entry_brass_identity_cloud_shadow", "CLOUD SHADOW", [0, 4.35, 54.03], 0.225, mats["brass"], architecture, yaw=0)
    add_area_light("V58_render_entry_soft_balanced_key_not_overbright", [0, 5.75, 56.0], [0, 1.05, 47.8], 116, 7.2, lights)


def add_v58_wall_finish_and_branch_portals(mats, architecture, lights):
    for side, face_x, sign in [("west", -6.98, -1), ("east", 6.98, 1)]:
        add_box(f"V58_spine_{side}_continuous_sandstone_wall_datum_base", [face_x, 0.86, 0], [0.135, 0.78, 114.0], mats["sandstone"], architecture, bevel=0.005)
        add_box(f"V58_spine_{side}_thin_black_shadow_reveal_above_stone_datum", [face_x - sign * 0.030, 1.28, 0], [0.045, 0.070, 112.0], mats["black"], architecture, bevel=0.001)
        add_box(f"V58_spine_{side}_continuous_rosewood_upper_wall_cap", [face_x - sign * 0.040, 4.64, 0], [0.070, 0.22, 112.0], mats["rosewood"], architecture, bevel=0.004)
        add_box(f"V58_spine_{side}_integrated_low_warm_wallwash_slot", [face_x - sign * 0.052, 1.42, 0], [0.030, 0.048, 108.0], mats["warm_lens"], architecture, bevel=0.001, shadow=False)
        for idx, z in enumerate([-48, -36, -24, -12, 0, 12, 24, 36, 48], start=1):
            add_box(f"V58_spine_{side}_calm_wall_bay_side_reveal_{idx:02d}_north", [face_x - sign * 0.060, 2.90, z - 2.85], [0.045, 3.16, 0.040], mats["black"], architecture, bevel=0.001)
            add_box(f"V58_spine_{side}_calm_wall_bay_side_reveal_{idx:02d}_south", [face_x - sign * 0.060, 2.90, z + 2.85], [0.045, 3.16, 0.040], mats["black"], architecture, bevel=0.001)

    for idx, (key, label, side, end, start, center, size) in enumerate(ZONE_SPECS, start=1):
        sx, sz = start
        ex, ez = end
        sign = -1 if side == "west" else 1
        yaw = math.pi / 2 if side == "west" else -math.pi / 2
        accent = mats["cyan"] if key in {"regions", "ai"} else mats["brass"]
        add_box(f"V58_threshold_{key}_unified_black_steel_jamb_north", [sx, 3.18, sz - 2.55], [0.30, 4.62, 0.20], mats["black"], architecture, bevel=0.008)
        add_box(f"V58_threshold_{key}_unified_black_steel_jamb_south", [sx, 3.18, sz + 2.55], [0.30, 4.62, 0.20], mats["black"], architecture, bevel=0.008)
        add_box(f"V58_threshold_{key}_rosewood_header_clean_branch_portal", [sx, 5.38, sz], [0.34, 0.28, 5.72], mats["rosewood"], architecture, bevel=0.008)
        add_box(f"V58_threshold_{key}_frosted_side_sign_panel_integrated", [sx - sign * 0.14, 3.16, sz], [0.040, 0.88, 2.28], mats["screen"], architecture, bevel=0.004, shadow=False)
        add_label(f"V58_threshold_{key}_readable_branch_label", label, [sx - sign * 0.18, 3.22, sz], 0.112, accent, architecture, yaw=yaw)
        add_area_light(f"V58_render_threshold_{key}_warm_portal_readability", [sx - sign * 1.25, 4.80, sz], [sx - sign * 0.25, 1.2, sz], 42, 4.2, lights)


def add_v58_unified_ceiling_system(mats, architecture, lights):
    add_box("V58_global_sealed_high_roof_plane_complete_indoor_cap", [0, 7.34, 0], [130.0, 0.22, 140.0], mats["ceiling"], architecture, bevel=0.004)
    add_box("V58_spine_single_flush_acoustic_ceiling_field", [0, 6.76, 0], [13.4, 0.18, 118.0], mats["ceiling"], architecture, bevel=0.006)
    add_box("V58_spine_clean_center_shadow_tray_not_layered", [0, 6.58, 0], [4.80, 0.080, 116.0], mats["black"], architecture, bevel=0.003)
    for side, x in [("west", -5.10), ("east", 5.10)]:
        add_box(f"V58_spine_{side}_continuous_integrated_linear_light_slot", [x, 6.50, 0], [0.090, 0.050, 110.0], mats["warm_lens"], architecture, bevel=0.001, shadow=False)
        add_box(f"V58_spine_{side}_rosewood_ceiling_edge_trim", [x * 0.88, 6.62, 0], [0.095, 0.130, 112.0], mats["rosewood"], architecture, bevel=0.004)
    for idx, z in enumerate(range(-52, 57, 12), start=1):
        add_box(f"V58_spine_regular_transverse_black_steel_ceiling_rib_{idx:02d}", [0, 6.52, z], [13.05, 0.112, 0.090], mats["black"], architecture, bevel=0.002)
        if idx % 2 == 1:
            add_box(f"V58_spine_square_lantern_integrated_soft_diffuser_{idx:02d}", [0, 6.39, z], [0.86, 0.065, 0.86], mats["lantern"], architecture, bevel=0.010, shadow=False)
            add_area_light(f"V58_render_spine_square_lantern_soft_pool_{idx:02d}", [0, 6.20, z], [0, 0.9, z], 58, 4.6, lights)

    for key, label, side, end, start, center, size in ZONE_SPECS:
        cx, cz = center
        sx, sz = size
        add_box(f"V58_zone_{key}_single_flush_acoustic_ceiling_cloud", [cx, 6.82, cz], [sx + 2.0, 0.18, sz + 2.0], mats["ceiling"], architecture, bevel=0.006)
        add_box(f"V58_zone_{key}_north_black_ceiling_perimeter_reveal", [cx, 6.58, cz + sz * 0.5], [sx + 1.2, 0.12, 0.14], mats["black"], architecture, bevel=0.002)
        add_box(f"V58_zone_{key}_south_black_ceiling_perimeter_reveal", [cx, 6.58, cz - sz * 0.5], [sx + 1.2, 0.12, 0.14], mats["black"], architecture, bevel=0.002)
        add_box(f"V58_zone_{key}_integrated_track_light_slot_front", [cx, 6.42, cz - sz * 0.35], [sx - 2.4, 0.070, 0.090], mats["warm_lens"], architecture, bevel=0.001, shadow=False)
        add_area_light(f"V58_render_zone_{key}_soft_even_gallery_light", [cx, 6.08, cz], [cx, 1.2, cz], 92 if key not in {"regions", "ai"} else 82, 7.6, lights)


def add_v58_zone_wall_liners_and_case_furniture(mats, architecture):
    for key, label, side, end, start, center, size in ZONE_SPECS:
        cx, cz = center
        sx, sz = size
        # Upper liners and stone datum bands clean the gallery rooms without covering the inherited wallcases.
        add_box(f"V58_zone_{key}_north_sandstone_low_wall_datum", [cx, 0.88, cz + sz * 0.5 - 0.22], [sx - 2.0, 0.62, 0.120], mats["sandstone"], architecture, bevel=0.004)
        add_box(f"V58_zone_{key}_south_sandstone_low_wall_datum", [cx, 0.88, cz - sz * 0.5 + 0.22], [sx - 2.0, 0.62, 0.120], mats["sandstone"], architecture, bevel=0.004)
        add_box(f"V58_zone_{key}_north_rosewood_upper_trim", [cx, 4.72, cz + sz * 0.5 - 0.24], [sx - 1.8, 0.20, 0.100], mats["rosewood"], architecture, bevel=0.004)
        add_box(f"V58_zone_{key}_south_rosewood_upper_trim", [cx, 4.72, cz - sz * 0.5 + 0.24], [sx - 1.8, 0.20, 0.100], mats["rosewood"], architecture, bevel=0.004)
        add_box(f"V58_zone_{key}_back_wall_top_warm_graze_lens", [cx, 3.96, cz + sz * 0.5 - 0.26], [sx - 3.0, 0.045, 0.050], mats["warm_lens"], architecture, bevel=0.001, shadow=False)

    case_specs = [
        ("origin", "west", -35.82, 32.0, 4),
        ("craft", "east", 35.82, 41.0, 4),
        ("regions", "east", 35.82, 8.0, 3),
        ("characters", "west", -35.82, -38.0, 4),
        ("heritage", "west", -28.82, -52.0, 3),
        ("ai", "east", 35.82, -42.5, 3),
    ]
    for key, side, x, z, count in case_specs:
        sign = -1 if side == "west" else 1
        for idx in range(count):
            zz = z + (idx - (count - 1) * 0.5) * 3.10
            prefix = f"V58_{key}_wallcase_{idx+1:02d}"
            add_box(f"{prefix}_rosewood_furniture_top_cap", [x - sign * 0.230, 3.62, zz], [0.055, 0.12, 2.34], mats["furniture_wood"], architecture, bevel=0.004)
            add_box(f"{prefix}_rosewood_furniture_bottom_drawer_rail", [x - sign * 0.235, 1.04, zz], [0.070, 0.16, 2.26], mats["furniture_wood"], architecture, bevel=0.004)
            add_box(f"{prefix}_black_steel_side_return_north", [x - sign * 0.240, 2.30, zz - 1.16], [0.055, 2.30, 0.050], mats["black"], architecture, bevel=0.002)
            add_box(f"{prefix}_black_steel_side_return_south", [x - sign * 0.240, 2.30, zz + 1.16], [0.055, 2.30, 0.050], mats["black"], architecture, bevel=0.002)
            add_box(f"{prefix}_sandstone_recessed_kick_base", [x - sign * 0.190, 0.63, zz], [0.18, 0.26, 2.20], mats["sandstone"], architecture, bevel=0.004)


def add_v58_forum_transition_and_finish(mats, architecture, lights):
    add_box("V58_forum_entry_buffer_stone_transition_floor_clear", [0, 0.468, 14.6], [13.6, 0.036, 6.8], mats["sandstone"], architecture, bevel=0.014, shadow=False)
    add_box("V58_forum_entry_buffer_center_ivory_pause_field", [0, 0.498, 14.6], [9.6, 0.018, 4.7], mats["wall"], architecture, bevel=0.010, shadow=False)
    add_box("V58_forum_threshold_black_steel_overhead_frame", [0, 5.34, 14.1], [12.4, 0.24, 0.22], mats["black"], architecture, bevel=0.006)
    add_box("V58_forum_threshold_rosewood_side_return_west", [-6.22, 3.18, 14.1], [0.18, 4.44, 0.20], mats["rosewood"], architecture, bevel=0.006)
    add_box("V58_forum_threshold_rosewood_side_return_east", [6.22, 3.18, 14.1], [0.18, 4.44, 0.20], mats["rosewood"], architecture, bevel=0.006)
    add_label("V58_forum_threshold_small_label_shadow_theater", "SHADOW THEATER", [0, 4.82, 14.02], 0.120, mats["brass"], architecture, yaw=0)
    add_box("V58_forum_screen_rosewood_proscenium_top_cap", [0, 4.58, -0.84], [10.6, 0.22, 0.16], mats["rosewood"], architecture, bevel=0.005)
    add_box("V58_forum_screen_rosewood_proscenium_bottom_cap", [0, 0.78, -0.84], [10.6, 0.20, 0.16], mats["rosewood"], architecture, bevel=0.005)
    add_box("V58_forum_screen_hidden_warm_wash_integrated_under_top", [0, 4.36, -0.92], [9.4, 0.040, 0.048], mats["warm_lens"], architecture, bevel=0.001, shadow=False)
    add_area_light("V58_render_forum_buffer_even_no_seat_readability", [0, 5.65, 11.0], [0, 0.9, 8.2], 118, 8.4, lights)
    add_area_light("V58_render_forum_shadow_screen_soft_warm_scene", [0, 4.72, -1.8], [0, 2.35, 2.5], 146, 5.8, lights)


def add_v58_light_balance(lights):
    scene = bpy.context.scene
    scene.view_settings.exposure = 1.24
    scene.view_settings.gamma = 1.0
    if scene.world:
        scene.world.color = (0.30, 0.265, 0.215)
    add_area_light("V58_render_spine_broad_open_hours_fill_balanced", [0, 6.42, 10.0], [0, 1.0, 0], 190, 22.0, lights)
    add_area_light("V58_render_entry_to_forum_route_fill_clear_but_not_hot", [0, 6.20, 38.0], [0, 1.1, 30.0], 112, 13.5, lights)
    add_area_light("V58_render_south_spine_route_and_branches_fill", [0, 6.15, -34.0], [0, 1.1, -34.0], 120, 13.0, lights)


def write_external_asset_record():
    V58_ASSET_DIR.mkdir(parents=True, exist_ok=True)
    V58_ASSET_RECORD.write_text(
        """# Cloud Shadow Gallery V58 External Assets

Accessed: 2026-06-14

V58 is an architectural realism pass on V57. It keeps the V57 exhibit operation details, then rebuilds the visible ceiling, wall datum, branch portals, floor route hierarchy, forum threshold, and close-range showcase furniture trim. It does not import a complete museum/gallery model.

## License Evidence

Poly Haven license page: https://polyhaven.com/license

Poly Haven assets are CC0 and commercially usable.

## New V58 CC0 Assets

| Asset | Source | Local files | License | V58 use |
| --- | --- | --- | --- | --- |
| sandstone_blocks_04 | https://polyhaven.com/a/sandstone_blocks_04 | `polyhaven/sandstone_blocks_04` | CC0 | Refined stone wall datum, route floor fields, plinth bases, and forum transition floor. |
| rosewood_veneer1 | https://polyhaven.com/a/rosewood_veneer1 | `polyhaven/rosewood_veneer1` | CC0 | Deep wood trim, entry screen, portal headers, ceiling edge trim, and forum proscenium caps. |
| wood_table_001 | https://polyhaven.com/a/wood_table_001 | `polyhaven/wood_table_001` | CC0 | Showcase furniture caps, bottom rails, and close-range cabinet woodwork. |

## Reused CC0 Assets From V57/V56

| Asset | Source | Local files | License | V58 use |
| --- | --- | --- | --- | --- |
| ceiling_interior | https://polyhaven.com/a/ceiling_interior | `polyhaven/ceiling_interior` | CC0 | New single flush acoustic ceiling and sealed indoor roof cap. |
| beige_wall_001 | https://polyhaven.com/a/beige_wall_001 | `polyhaven/beige_wall_001` | CC0 | Quiet ivory route fields and neutral wall liners. |
| concrete_panels | https://polyhaven.com/a/concrete_panels | `polyhaven/concrete_panels` | CC0 | Inherited architectural wall slabs where present. |
| fine_grained_wood | https://polyhaven.com/a/fine_grained_wood | `polyhaven/fine_grained_wood` | CC0 | Inherited dark woodwork where present. |
| wooden_panels | https://polyhaven.com/a/wooden_panels | `polyhaven/wooden_panels` | CC0 | Inherited wall bay panel context. |
| oak_veneer_01 | https://polyhaven.com/a/oak_veneer_01 | `polyhaven/oak_veneer_01` | CC0 | Inherited wallcase shelves and veneer detail. |
| granite_tile | https://polyhaven.com/a/granite_tile | `polyhaven/granite_tile` | CC0 | Inherited stone surfaces and plinth context. |
| metal_plate | https://polyhaven.com/a/metal_plate | `polyhaven/metal_plate` | CC0 | Black steel portals, reveals, track slots, and hardware. |

## Dynamic Content Boundary

V58 bakes only architecture, abstract specimens, short wayfinding labels, generic display hardware, and material carriers. Backend-driven exhibit images, video, and long curatorial text remain attached through `ANCHOR_` nodes and runtime exhibit loading.
""",
        encoding="utf-8",
    )
    debug_log(f"V58 wrote external asset record: {V58_ASSET_RECORD}")


def enforce_hidden_runtime_protocol_proxies():
    mats = build_v58_mats()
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
        if obj.type != "LIGHT" and (y > 5.35 or "ceiling" in lower or "roof" in lower or "render_" in lower or "camera_" in lower):
            original.setdefault(obj.name, obj.hide_render)
            obj.hide_render = True
    return original


def restore_hide_render(original):
    for name, hide_render in original.items():
        obj = bpy.data.objects.get(name)
        if obj:
            obj.hide_render = hide_render


def add_v58_architectural_refinement_layer():
    mats = build_v58_mats()
    architecture = create_collection("V58 architectural realism wall ceiling route portals and furniture")
    route = create_collection("V58 single main route and disciplined branch route system")
    lights = create_collection("V58 render-only integrated museum lighting")

    cleanup_v58_inherited_architectural_clutter()
    add_v58_clean_floor_and_route_system(mats, architecture, route)
    add_v58_entry_sequence(mats, architecture, lights)
    add_v58_wall_finish_and_branch_portals(mats, architecture, lights)
    add_v58_unified_ceiling_system(mats, architecture, lights)
    add_v58_zone_wall_liners_and_case_furniture(mats, architecture)
    add_v58_forum_transition_and_finish(mats, architecture, lights)
    add_v58_light_balance(lights)
    write_external_asset_record()
    debug_log("V58 architectural refinement layer complete")


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    enforce_hidden_runtime_protocol_proxies()
    cameras = {
        "roofcut": v37.add_render_camera("V58_camera_roofcut_clear_main_and_branch_routes", [0, 122, 0], [0, 0, 0], ortho=154),
        "entry": v37.add_render_camera("V58_camera_entry_clean_portal_spine_ceiling", [0, 1.74, 63.6], [0, 3.16, 28.0], lens=24),
        "forum": v37.add_render_camera("V58_camera_forum_buffer_shadow_theater_no_seats", [-4.8, 1.86, 15.6], [0, 2.78, 1.0], lens=25),
        "section": v37.add_render_camera("V58_camera_origin_section_wall_ceiling_case_trim", [-24.2, 1.86, 27.8], [-37.6, 2.72, 32.1], lens=24),
        "route": v37.add_render_camera("V58_camera_route_single_axis_clean_ceiling_branch_order", [0.0, 1.86, 49.4], [0.0, 2.78, -36.0], lens=24),
        "detail": v37.add_render_camera("V58_camera_wallcase_furniture_material_detail", [-28.5, 1.36, 33.9], [-35.45, 2.12, 33.55], lens=48),
    }

    original = hide_overhead_for_roofcut()
    world = bpy.context.scene.world
    old_world_color = tuple(world.color) if world else None
    old_exposure = bpy.context.scene.view_settings.exposure
    old_camera = bpy.context.scene.camera
    roofcut_light = None
    try:
        if world:
            world.color = (0.66, 0.60, 0.50)
        bpy.context.scene.view_settings.exposure = 1.48
        roofcut_light = add_area_light("V58_temp_roofcut_overhead_plan_light", [0, 72, 0], [0, 0, 0], 1120, 96, bpy.context.scene.collection)
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v58-full-gallery-roofcut.png")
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
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v58-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    DEBUG_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    DEBUG_LOG_PATH.write_text("", encoding="utf-8")
    debug_log("V58 open V57 source blend")
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    debug_log("V58 rename scene")
    v28.rename_scene_version(previous="V57", current="V58")
    debug_log("V58 apply open-hours render baseline")
    v30.set_open_hours_render_settings()
    debug_log("V58 add architectural realism, route order, wall/ceiling/furniture PBR pass")
    add_v58_architectural_refinement_layer()
    enforce_hidden_runtime_protocol_proxies()
    if render:
        debug_log("V58 render shots")
        render_shots()
    debug_log("V58 build scene done")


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
    print("V58 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v58-full-gallery-entry.png'}")


if __name__ == "__main__":
    main()
