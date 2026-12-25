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
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v58-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v59-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v59-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"
DEBUG_LOG_PATH = SHOT_DIR / "v59-build-debug.log"
V59_ASSET_DIR = ROOT / "public" / "assets" / "textures" / "gallery" / "v59"
TEXTURE_ROOT = V59_ASSET_DIR / "polyhaven"
V59_ASSET_RECORD = V59_ASSET_DIR / "EXTERNAL_ASSETS.md"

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


def ensure_V59_asset_archive():
    V59_ASSET_DIR.mkdir(parents=True, exist_ok=True)
    source_polyhaven = ROOT / "public" / "assets" / "textures" / "gallery" / "v58" / "polyhaven"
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
                debug_log(f"V59 download Poly Haven {asset_id} {suffix}")
                with urllib.request.urlopen(url, timeout=60) as response:
                    target.write_bytes(response.read())
            except Exception as exc:
                debug_log(f"V59 warning: could not download {url}: {exc}")


def create_V59_polyhaven_material(name, asset_id, color, **kwargs):
    old_root = v55.TEXTURE_ROOT
    v55.TEXTURE_ROOT = TEXTURE_ROOT
    try:
        material = v55.create_polyhaven_material(name, asset_id, color, **kwargs)
    finally:
        v55.TEXTURE_ROOT = old_root
    material["assetSource"] = "Poly Haven"
    material["assetId"] = asset_id
    material["assetLicense"] = "CC0"
    material["assetUse"] = "V59 architectural wall ceiling route furniture material upgrade; no runtime exhibit content baked"
    return material


def build_V59_mats():
    ensure_V59_asset_archive()
    inherited = v57.build_v57_mats()
    return {
        "wall": inherited["wall"],
        "ceiling": create_V59_polyhaven_material(
            "V59 PolyHaven ceiling_interior single flush acoustic ceiling - CC0 PBR",
            "ceiling_interior",
            (0.34, 0.315, 0.27, 1),
            normal_strength=0.08,
            roughness=0.92,
        ),
        "sandstone": create_V59_polyhaven_material(
            "V59 PolyHaven sandstone_blocks_04 refined stone wall datum - CC0 PBR",
            "sandstone_blocks_04",
            (0.61, 0.56, 0.48, 1),
            normal_strength=0.10,
            roughness=0.86,
        ),
        "rosewood": create_V59_polyhaven_material(
            "V59 PolyHaven rosewood_veneer1 deep wood wall and ceiling trim - CC0 PBR",
            "rosewood_veneer1",
            (0.25, 0.10, 0.055, 1),
            normal_strength=0.13,
            roughness=0.62,
        ),
        "furniture_wood": create_V59_polyhaven_material(
            "V59 PolyHaven wood_table_001 refined furniture and showcase wood - CC0 PBR",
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
            "V59 warm architectural linear diffuser lens",
            (1.0, 0.82, 0.50, 0.40),
            roughness=0.46,
            alpha=0.40,
            emission=(1.0, 0.58, 0.30, 1),
            emission_strength=0.62,
        ),
        "lantern": mat_once(
            "V59 square lantern soft frosted museum lens",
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
        "transparent_proxy": mat_once("V59 transparent runtime proxy material", (0.0, 0.0, 0.0, 0.0), roughness=1.0, alpha=0.0),
        "ivory": mat_once("V59 warm ivory museum plaster clean wall field", (0.76, 0.70, 0.60, 1), roughness=0.86),
        "dark_void": mat_once("V59 matte black steel continuous service void", (0.015, 0.014, 0.013, 1), roughness=0.78, metallic=0.15),
        "frosted": mat_once("V59 frosted glass translucent shadow surface", (0.72, 0.80, 0.78, 0.38), roughness=0.42, alpha=0.38),
        "soft_blue": mat_once(
            "V59 restrained cyan projection edge only",
            (0.35, 0.82, 0.90, 0.34),
            roughness=0.40,
            alpha=0.34,
            emission=(0.18, 0.55, 0.62, 1),
            emission_strength=0.34,
        ),
    }


def cleanup_V59_inherited_architectural_clutter():
    removed = 0
    remove_tokens = (
        "architectural realism",
        "single main route",
        "render-only integrated museum lighting",
        "chair",
        "seat",
        "bench",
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
        "entry_black_steel_deep_outer_portal",
        "entry_rosewood_refined_lintel",
        "entry_side_rosewood_screen_fin",
        "entry_west_frosted_shadow_screen_flush_panel",
        "entry_east_frosted_shadow_screen_flush_panel",
        "entry_brass_threshold_line_only_no_furniture",
        "entry_brass_identity_cloud_shadow",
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
        "forum_entry_buffer",
        "forum_threshold",
        "forum_stage",
        "forum_screen_rosewood_proscenium",
        "forum_screen_hidden_warm_wash",
        "standing_theater",
        "shadow_theater",
        "side_route_field",
        "branch_walkway_field",
        "floor_number_and_short_name",
        "arrival_cross_stop_bar",
        "square_lantern_floor_marker",
        "small_brass_tick",
        "integrated_linear_light_slot",
        "transverse_black_steel_ceiling_rib",
        "single_flush_acoustic_ceiling_cloud",
        "ceiling_perimeter_reveal",
        "integrated_track_light_slot",
        "low_wall_datum",
        "upper_trim",
        "top_warm_graze_lens",
        "calm_wall_bay_side_reveal",
    )
    keep_tokens = (
        "wallcase",
        "showcase",
        "vitrine",
        "runtime",
        "artifact",
        "specimen",
        "archive",
        "dynamic_plane",
        "frosted_dynamic",
        "low_iron_glass",
        "caption_tray",
        "screen_abstract_puppet",
    )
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
    debug_log(f"V59 removed inherited ceiling route portal light clutter objects: {removed}")


def add_parallel_bars(prefix, positions, pos_fn, size_fn, material, collection, bevel=0.0, shadow=True):
    for idx, value in enumerate(positions, start=1):
        add_box(f"{prefix}_{idx:02d}", pos_fn(value), size_fn(value), material, collection, bevel=bevel, shadow=shadow)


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


def add_V59_clean_floor_and_route_system(mats, architecture, route):
    add_box("V59_spine_full_length_honed_stone_main_walkway", [0, 0.444, 0], [14.8, 0.054, 118.0], mats["sandstone"], architecture, bevel=0.014, shadow=False)
    add_box("V59_spine_center_quiet_ivory_route_field_no_obstructions", [0, 0.482, 0], [8.8, 0.020, 114.0], mats["wall"], architecture, bevel=0.010, shadow=False)
    route_segment("V59_route_primary_spine_entry_forum_south_axis", [0, 57.0], [0, -57.0], mats, route, width=0.115, material=mats["brass"])

    for idx, z in enumerate([50, 38, 26, 14, 2, -10, -22, -34, -46], start=1):
        add_box(f"V59_spine_decision_node_{idx:02d}_square_lantern_floor_marker", [0, 0.526, z], [0.78, 0.014, 0.78], mats["warm_lens"], route, bevel=0.002, shadow=False)
        add_box(f"V59_spine_decision_node_{idx:02d}_west_small_brass_tick", [-2.58, 0.528, z], [1.05, 0.012, 0.035], mats["brass"], route, bevel=0.001, shadow=False)
        add_box(f"V59_spine_decision_node_{idx:02d}_east_small_brass_tick", [2.58, 0.528, z], [1.05, 0.012, 0.035], mats["brass"], route, bevel=0.001, shadow=False)

    add_label("V59_entry_floor_primary_route_label_main_spine", "MAIN ROUTE", [-1.85, 0.548, 51.5], 0.115, mats["brass"], route, yaw=0, align="LEFT")

    for idx, (key, label, side, end, start, center, size) in enumerate(ZONE_SPECS, start=1):
        sx, sz = start
        ex, ez = end
        cx = (sx + ex) * 0.5
        length = abs(ex - sx)
        accent = mats["cyan"] if key in {"regions", "ai"} else mats["brass"]
        add_box(f"V59_branch_{key}_wide_stone_side_route_field_clear", [cx, 0.456, sz], [length + 1.25, 0.044, 4.55], mats["sandstone"], architecture, bevel=0.012, shadow=False)
        add_box(f"V59_branch_{key}_inner_ivory_branch_walkway_field", [cx, 0.492, sz], [length + 0.55, 0.020, 2.68], mats["wall"], architecture, bevel=0.008, shadow=False)
        route_segment(f"V59_route_branch_{key}_from_main_axis_to_gallery", start, end, mats, route, width=0.105, material=accent)
        add_box(f"V59_route_branch_{key}_arrival_cross_stop_bar", [ex + (-1.0 if side == "west" else 1.0), 0.536, ez], [0.060, 0.014, 3.86], accent, route, bevel=0.001, shadow=False)
        add_label(f"V59_route_branch_{key}_floor_number_and_short_name", f"{idx:02d} {key.upper()}", [ex + (-2.2 if side == "west" else 2.2), 0.552, ez + 1.55], 0.095, accent, route, yaw=0)


def add_V59_entry_sequence(mats, architecture, lights):
    add_box("V59_entry_black_steel_deep_outer_portal_header", [0, 5.18, 60.8], [13.2, 0.36, 0.44], mats["black"], architecture, bevel=0.012)
    add_box("V59_entry_black_steel_deep_outer_portal_west_jamb", [-6.62, 3.05, 60.8], [0.34, 4.55, 0.44], mats["black"], architecture, bevel=0.012)
    add_box("V59_entry_black_steel_deep_outer_portal_east_jamb", [6.62, 3.05, 60.8], [0.34, 4.55, 0.44], mats["black"], architecture, bevel=0.012)
    add_box("V59_entry_rosewood_refined_lintel_below_ceiling", [0, 5.62, 56.8], [11.6, 0.22, 0.86], mats["rosewood"], architecture, bevel=0.010)
    for idx, x in enumerate([-5.55, -4.65, -3.75, 3.75, 4.65, 5.55], start=1):
        add_box(f"V59_entry_side_rosewood_screen_fin_{idx:02d}", [x, 2.95, 55.05], [0.115, 4.18, 0.22], mats["rosewood"], architecture, bevel=0.006)
    add_box("V59_entry_west_frosted_shadow_screen_flush_panel", [-4.20, 2.82, 54.24], [2.18, 2.52, 0.038], mats["screen"], architecture, bevel=0.006, shadow=False)
    add_box("V59_entry_east_frosted_shadow_screen_flush_panel", [4.20, 2.82, 54.24], [2.18, 2.52, 0.038], mats["screen"], architecture, bevel=0.006, shadow=False)
    add_box("V59_entry_brass_threshold_line_only_no_furniture", [0, 0.548, 54.24], [3.20, 0.014, 0.070], mats["brass"], architecture, bevel=0.001, shadow=False)
    add_label("V59_entry_brass_identity_cloud_shadow", "CLOUD SHADOW", [0, 4.35, 54.03], 0.225, mats["brass"], architecture, yaw=0)
    add_area_light("V59_render_entry_soft_balanced_key_not_overbright", [0, 5.75, 56.0], [0, 1.05, 47.8], 116, 7.2, lights)


def add_V59_wall_finish_and_branch_portals(mats, architecture, lights):
    for side, face_x, sign in [("west", -6.98, -1), ("east", 6.98, 1)]:
        add_box(f"V59_spine_{side}_continuous_sandstone_wall_datum_base", [face_x, 0.86, 0], [0.135, 0.78, 114.0], mats["sandstone"], architecture, bevel=0.005)
        add_box(f"V59_spine_{side}_thin_black_shadow_reveal_above_stone_datum", [face_x - sign * 0.030, 1.28, 0], [0.045, 0.070, 112.0], mats["black"], architecture, bevel=0.001)
        add_box(f"V59_spine_{side}_continuous_rosewood_upper_wall_cap", [face_x - sign * 0.040, 4.64, 0], [0.070, 0.22, 112.0], mats["rosewood"], architecture, bevel=0.004)
        add_box(f"V59_spine_{side}_integrated_low_warm_wallwash_slot", [face_x - sign * 0.052, 1.42, 0], [0.030, 0.048, 108.0], mats["warm_lens"], architecture, bevel=0.001, shadow=False)
        for idx, z in enumerate([-48, -36, -24, -12, 0, 12, 24, 36, 48], start=1):
            add_box(f"V59_spine_{side}_calm_wall_bay_side_reveal_{idx:02d}_north", [face_x - sign * 0.060, 2.90, z - 2.85], [0.045, 3.16, 0.040], mats["black"], architecture, bevel=0.001)
            add_box(f"V59_spine_{side}_calm_wall_bay_side_reveal_{idx:02d}_south", [face_x - sign * 0.060, 2.90, z + 2.85], [0.045, 3.16, 0.040], mats["black"], architecture, bevel=0.001)

    for idx, (key, label, side, end, start, center, size) in enumerate(ZONE_SPECS, start=1):
        sx, sz = start
        ex, ez = end
        sign = -1 if side == "west" else 1
        yaw = math.pi / 2 if side == "west" else -math.pi / 2
        accent = mats["cyan"] if key in {"regions", "ai"} else mats["brass"]
        add_box(f"V59_threshold_{key}_unified_black_steel_jamb_north", [sx, 3.18, sz - 2.55], [0.30, 4.62, 0.20], mats["black"], architecture, bevel=0.008)
        add_box(f"V59_threshold_{key}_unified_black_steel_jamb_south", [sx, 3.18, sz + 2.55], [0.30, 4.62, 0.20], mats["black"], architecture, bevel=0.008)
        add_box(f"V59_threshold_{key}_rosewood_header_clean_branch_portal", [sx, 5.38, sz], [0.34, 0.28, 5.72], mats["rosewood"], architecture, bevel=0.008)
        add_box(f"V59_threshold_{key}_frosted_side_sign_panel_integrated", [sx - sign * 0.14, 3.16, sz], [0.040, 0.88, 2.28], mats["screen"], architecture, bevel=0.004, shadow=False)
        add_label(f"V59_threshold_{key}_readable_branch_label", label, [sx - sign * 0.18, 3.22, sz], 0.112, accent, architecture, yaw=yaw)
        add_area_light(f"V59_render_threshold_{key}_warm_portal_readability", [sx - sign * 1.25, 4.80, sz], [sx - sign * 0.25, 1.2, sz], 42, 4.2, lights)


def add_V59_unified_ceiling_system(mats, architecture, lights):
    add_box("V59_global_sealed_high_roof_plane_complete_indoor_cap", [0, 7.34, 0], [130.0, 0.22, 140.0], mats["ceiling"], architecture, bevel=0.004)
    add_box("V59_spine_single_flush_acoustic_ceiling_field", [0, 6.76, 0], [13.4, 0.18, 118.0], mats["ceiling"], architecture, bevel=0.006)
    add_box("V59_spine_clean_center_shadow_tray_not_layered", [0, 6.58, 0], [4.80, 0.080, 116.0], mats["black"], architecture, bevel=0.003)
    for side, x in [("west", -5.10), ("east", 5.10)]:
        add_box(f"V59_spine_{side}_continuous_integrated_linear_light_slot", [x, 6.50, 0], [0.090, 0.050, 110.0], mats["warm_lens"], architecture, bevel=0.001, shadow=False)
        add_box(f"V59_spine_{side}_rosewood_ceiling_edge_trim", [x * 0.88, 6.62, 0], [0.095, 0.130, 112.0], mats["rosewood"], architecture, bevel=0.004)
    for idx, z in enumerate(range(-52, 57, 12), start=1):
        add_box(f"V59_spine_regular_transverse_black_steel_ceiling_rib_{idx:02d}", [0, 6.52, z], [13.05, 0.112, 0.090], mats["black"], architecture, bevel=0.002)
        if idx % 2 == 1:
            add_box(f"V59_spine_square_lantern_integrated_soft_diffuser_{idx:02d}", [0, 6.39, z], [0.86, 0.065, 0.86], mats["lantern"], architecture, bevel=0.010, shadow=False)
            add_area_light(f"V59_render_spine_square_lantern_soft_pool_{idx:02d}", [0, 6.20, z], [0, 0.9, z], 58, 4.6, lights)

    for key, label, side, end, start, center, size in ZONE_SPECS:
        cx, cz = center
        sx, sz = size
        add_box(f"V59_zone_{key}_single_flush_acoustic_ceiling_cloud", [cx, 6.82, cz], [sx + 2.0, 0.18, sz + 2.0], mats["ceiling"], architecture, bevel=0.006)
        add_box(f"V59_zone_{key}_north_black_ceiling_perimeter_reveal", [cx, 6.58, cz + sz * 0.5], [sx + 1.2, 0.12, 0.14], mats["black"], architecture, bevel=0.002)
        add_box(f"V59_zone_{key}_south_black_ceiling_perimeter_reveal", [cx, 6.58, cz - sz * 0.5], [sx + 1.2, 0.12, 0.14], mats["black"], architecture, bevel=0.002)
        add_box(f"V59_zone_{key}_integrated_track_light_slot_front", [cx, 6.42, cz - sz * 0.35], [sx - 2.4, 0.070, 0.090], mats["warm_lens"], architecture, bevel=0.001, shadow=False)
        add_area_light(f"V59_render_zone_{key}_soft_even_gallery_light", [cx, 6.08, cz], [cx, 1.2, cz], 92 if key not in {"regions", "ai"} else 82, 7.6, lights)


def add_V59_zone_wall_liners_and_case_furniture(mats, architecture):
    for key, label, side, end, start, center, size in ZONE_SPECS:
        cx, cz = center
        sx, sz = size
        # Upper liners and stone datum bands clean the gallery rooms without covering the inherited wallcases.
        add_box(f"V59_zone_{key}_north_sandstone_low_wall_datum", [cx, 0.88, cz + sz * 0.5 - 0.22], [sx - 2.0, 0.62, 0.120], mats["sandstone"], architecture, bevel=0.004)
        add_box(f"V59_zone_{key}_south_sandstone_low_wall_datum", [cx, 0.88, cz - sz * 0.5 + 0.22], [sx - 2.0, 0.62, 0.120], mats["sandstone"], architecture, bevel=0.004)
        add_box(f"V59_zone_{key}_north_rosewood_upper_trim", [cx, 4.72, cz + sz * 0.5 - 0.24], [sx - 1.8, 0.20, 0.100], mats["rosewood"], architecture, bevel=0.004)
        add_box(f"V59_zone_{key}_south_rosewood_upper_trim", [cx, 4.72, cz - sz * 0.5 + 0.24], [sx - 1.8, 0.20, 0.100], mats["rosewood"], architecture, bevel=0.004)
        add_box(f"V59_zone_{key}_back_wall_top_warm_graze_lens", [cx, 3.96, cz + sz * 0.5 - 0.26], [sx - 3.0, 0.045, 0.050], mats["warm_lens"], architecture, bevel=0.001, shadow=False)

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
            prefix = f"V59_{key}_wallcase_{idx+1:02d}"
            add_box(f"{prefix}_rosewood_furniture_top_cap", [x - sign * 0.230, 3.62, zz], [0.055, 0.12, 2.34], mats["furniture_wood"], architecture, bevel=0.004)
            add_box(f"{prefix}_rosewood_furniture_bottom_drawer_rail", [x - sign * 0.235, 1.04, zz], [0.070, 0.16, 2.26], mats["furniture_wood"], architecture, bevel=0.004)
            add_box(f"{prefix}_black_steel_side_return_north", [x - sign * 0.240, 2.30, zz - 1.16], [0.055, 2.30, 0.050], mats["black"], architecture, bevel=0.002)
            add_box(f"{prefix}_black_steel_side_return_south", [x - sign * 0.240, 2.30, zz + 1.16], [0.055, 2.30, 0.050], mats["black"], architecture, bevel=0.002)
            add_box(f"{prefix}_sandstone_recessed_kick_base", [x - sign * 0.190, 0.63, zz], [0.18, 0.26, 2.20], mats["sandstone"], architecture, bevel=0.004)


def add_V59_forum_transition_and_finish(mats, architecture, lights):
    add_box("V59_forum_entry_buffer_stone_transition_floor_clear", [0, 0.468, 14.6], [13.6, 0.036, 6.8], mats["sandstone"], architecture, bevel=0.014, shadow=False)
    add_box("V59_forum_entry_buffer_center_ivory_pause_field", [0, 0.498, 14.6], [9.6, 0.018, 4.7], mats["wall"], architecture, bevel=0.010, shadow=False)
    add_box("V59_forum_threshold_black_steel_overhead_frame", [0, 5.34, 14.1], [12.4, 0.24, 0.22], mats["black"], architecture, bevel=0.006)
    add_box("V59_forum_threshold_rosewood_side_return_west", [-6.22, 3.18, 14.1], [0.18, 4.44, 0.20], mats["rosewood"], architecture, bevel=0.006)
    add_box("V59_forum_threshold_rosewood_side_return_east", [6.22, 3.18, 14.1], [0.18, 4.44, 0.20], mats["rosewood"], architecture, bevel=0.006)
    add_label("V59_forum_threshold_small_label_shadow_theater", "SHADOW THEATER", [0, 4.82, 14.02], 0.120, mats["brass"], architecture, yaw=0)
    add_box("V59_forum_screen_rosewood_proscenium_top_cap", [0, 4.58, -0.84], [10.6, 0.22, 0.16], mats["rosewood"], architecture, bevel=0.005)
    add_box("V59_forum_screen_rosewood_proscenium_bottom_cap", [0, 0.78, -0.84], [10.6, 0.20, 0.16], mats["rosewood"], architecture, bevel=0.005)
    add_box("V59_forum_screen_hidden_warm_wash_integrated_under_top", [0, 4.36, -0.92], [9.4, 0.040, 0.048], mats["warm_lens"], architecture, bevel=0.001, shadow=False)
    add_area_light("V59_render_forum_buffer_even_no_seat_readability", [0, 5.65, 11.0], [0, 0.9, 8.2], 118, 8.4, lights)
    add_area_light("V59_render_forum_shadow_screen_soft_warm_scene", [0, 4.72, -1.8], [0, 2.35, 2.5], 146, 5.8, lights)


def add_V59_light_balance(lights):
    scene = bpy.context.scene
    scene.view_settings.exposure = 1.24
    scene.view_settings.gamma = 1.0
    if scene.world:
        scene.world.color = (0.30, 0.265, 0.215)
    add_area_light("V59_render_spine_broad_open_hours_fill_balanced", [0, 6.42, 10.0], [0, 1.0, 0], 190, 22.0, lights)
    add_area_light("V59_render_entry_to_forum_route_fill_clear_but_not_hot", [0, 6.20, 38.0], [0, 1.1, 30.0], 112, 13.5, lights)
    add_area_light("V59_render_south_spine_route_and_branches_fill", [0, 6.15, -34.0], [0, 1.1, -34.0], 120, 13.0, lights)


def write_external_asset_record():
    V59_ASSET_DIR.mkdir(parents=True, exist_ok=True)
    V59_ASSET_RECORD.write_text(
        """# Cloud Shadow Gallery V59 External Assets

Accessed: 2026-06-14

V59 is an architectural order reconstruction pass on V58. It keeps the runtime exhibit anchors and reusable exhibit hardware, then removes inherited ceiling/route/forum/entry clutter and rebuilds the visible ceiling, branch portals, primary spine, forum forecourt, wall datum, and modular showcase trim. It does not import a complete museum/gallery model.

## License Evidence

Poly Haven license page: https://polyhaven.com/license

Poly Haven assets are CC0 and commercially usable.

## New V59 CC0 Assets

| Asset | Source | Local files | License | V59 use |
| --- | --- | --- | --- | --- |
| sandstone_blocks_04 | https://polyhaven.com/a/sandstone_blocks_04 | `polyhaven/sandstone_blocks_04` | CC0 | Refined stone wall datum, route floor fields, plinth bases, and forum transition floor. |
| rosewood_veneer1 | https://polyhaven.com/a/rosewood_veneer1 | `polyhaven/rosewood_veneer1` | CC0 | Deep wood trim, entry screen, portal headers, ceiling edge trim, and forum proscenium caps. |
| wood_table_001 | https://polyhaven.com/a/wood_table_001 | `polyhaven/wood_table_001` | CC0 | Showcase furniture caps, bottom rails, and close-range cabinet woodwork. |

## Reused CC0 Assets From V57/V56

| Asset | Source | Local files | License | V59 use |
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

V59 bakes only architecture, abstract specimens, short wayfinding labels, generic display hardware, and material carriers. Backend-driven exhibit images, video, and long curatorial text remain attached through `ANCHOR_` nodes and runtime exhibit loading.
""",
        encoding="utf-8",
    )
    debug_log(f"V59 wrote external asset record: {V59_ASSET_RECORD}")


def enforce_hidden_runtime_protocol_proxies():
    mats = build_V59_mats()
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


def add_V59_architectural_refinement_layer():
    mats = build_V59_mats()
    architecture = create_collection("V59 architectural realism wall ceiling route portals and furniture")
    route = create_collection("V59 single main route and disciplined branch route system")
    lights = create_collection("V59 render-only integrated museum lighting")

    add_V59_clean_floor_and_route_system(mats, architecture, route)
    add_V59_entry_sequence(mats, architecture, lights)
    add_V59_wall_finish_and_branch_portals(mats, architecture, lights)
    add_V59_unified_ceiling_system(mats, architecture, lights)
    add_V59_zone_wall_liners_and_case_furniture(mats, architecture)
    add_V59_forum_transition_and_finish(mats, architecture, lights)
    add_V59_light_balance(lights)
    write_external_asset_record()
    debug_log("V59 architectural refinement layer complete")


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    enforce_hidden_runtime_protocol_proxies()
    cameras = {
        "roofcut": v37.add_render_camera("V59_camera_roofcut_clear_main_and_branch_routes", [0, 122, 0], [0, 0, 0], ortho=154),
        "entry": v37.add_render_camera("V59_camera_entry_clean_portal_spine_ceiling", [0, 1.74, 63.6], [0, 3.16, 28.0], lens=24),
        "forum": v37.add_render_camera("V59_camera_forum_buffer_shadow_theater_no_seats", [-4.8, 1.86, 15.6], [0, 2.78, 1.0], lens=25),
        "section": v37.add_render_camera("V59_camera_origin_section_wall_ceiling_case_trim", [-24.2, 1.86, 27.8], [-37.6, 2.72, 32.1], lens=24),
        "route": v37.add_render_camera("V59_camera_route_single_axis_clean_ceiling_branch_order", [0.0, 1.86, 49.4], [0.0, 2.78, -36.0], lens=24),
        "detail": v37.add_render_camera("V59_camera_wallcase_furniture_material_detail", [-28.5, 1.36, 33.9], [-35.45, 2.12, 33.55], lens=48),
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
        roofcut_light = add_area_light("V59_temp_roofcut_overhead_plan_light", [0, 72, 0], [0, 0, 0], 1120, 96, bpy.context.scene.collection)
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v59-full-gallery-roofcut.png")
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
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v59-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    DEBUG_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    DEBUG_LOG_PATH.write_text("", encoding="utf-8")
    debug_log("V59 open V58 source blend")
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    debug_log("V59 aggressive cleanup before scene rename")
    cleanup_V59_inherited_architectural_clutter()
    debug_log("V59 rename scene")
    v28.rename_scene_version(previous="V58", current="V59")
    debug_log("V59 apply open-hours render baseline")
    v30.set_open_hours_render_settings()
    debug_log("V59 add architectural realism, route order, wall/ceiling/furniture PBR pass")
    add_V59_architectural_refinement_layer()
    enforce_hidden_runtime_protocol_proxies()
    if render:
        debug_log("V59 render shots")
        render_shots()
    debug_log("V59 build scene done")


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
    print("V59 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v59-full-gallery-entry.png'}")


def add_V59_clean_floor_and_route_system(mats, architecture, route):
    # Primary circulation is intentionally wide and empty from spawn to forum.
    add_box("V59_main_spine_one_piece_gray_stone_public_floor_clear_5m_lane", [0, 0.438, 0], [16.8, 0.060, 122.0], mats["sandstone"], architecture, bevel=0.018, shadow=False)
    add_box("V59_main_spine_warm_ivory_center_runner_unobstructed", [0, 0.486, 0], [9.6, 0.024, 118.0], mats["ivory"], architecture, bevel=0.012, shadow=False)
    add_box("V59_main_spine_black_recess_axis_slot_silent_guidance", [0, 0.518, 0], [0.20, 0.018, 116.0], mats["dark_void"], route, bevel=0.002, shadow=False)
    add_box("V59_main_spine_thin_brass_axis_line_secondary_not_only_wayfinding", [0, 0.535, 0], [0.055, 0.014, 114.0], mats["brass"], route, bevel=0.001, shadow=False)
    add_label("V59_entry_floor_small_main_spine_label_secondary", "MAIN SPINE", [-2.45, 0.552, 49.5], 0.105, mats["brass"], route, yaw=0, align="LEFT")

    for idx, z in enumerate([50, 38, 26, 14, 2, -10, -22, -34, -46], start=1):
        add_box(f"V59_spine_floor_subtle_square_pause_node_{idx:02d}", [0, 0.542, z], [0.64, 0.012, 0.64], mats["warm_lens"], route, bevel=0.002, shadow=False)
        add_box(f"V59_spine_floor_west_low_brass_tick_{idx:02d}", [-3.25, 0.544, z], [0.96, 0.010, 0.030], mats["brass"], route, bevel=0.001, shadow=False)
        add_box(f"V59_spine_floor_east_low_brass_tick_{idx:02d}", [3.25, 0.544, z], [0.96, 0.010, 0.030], mats["brass"], route, bevel=0.001, shadow=False)

    for idx, (key, label, side, end, start, center, size) in enumerate(ZONE_SPECS, start=1):
        sx, sz = start
        ex, ez = end
        cx = (sx + ex) * 0.5
        length = abs(ex - sx)
        sign = -1 if side == "west" else 1
        accent = mats["soft_blue"] if key in {"regions", "ai"} else mats["brass"]
        add_box(f"V59_branch_{key}_stone_threshold_floor_plaza", [cx, 0.452, sz], [length + 2.2, 0.050, 6.1], mats["sandstone"], architecture, bevel=0.014, shadow=False)
        add_box(f"V59_branch_{key}_ivory_walkway_turning_band", [cx, 0.495, sz], [length + 1.2, 0.024, 3.28], mats["ivory"], architecture, bevel=0.010, shadow=False)
        route_segment(f"V59_route_branch_{key}_architectural_turn_from_spine", start, end, mats, route, width=0.085, material=accent, y=0.540)
        add_box(f"V59_branch_{key}_portal_floor_stop_threshold", [sx + sign * 1.0, 0.548, sz], [0.050, 0.012, 4.75], accent, route, bevel=0.001, shadow=False)
        add_label(f"V59_branch_{key}_small_floor_number", f"{idx:02d}", [sx + sign * 2.25, 0.558, sz - 1.72], 0.145, accent, route, yaw=0)


def add_V59_entry_sequence(mats, architecture, lights):
    add_box("V59_entry_outer_black_steel_gate_header_architectural", [0, 5.55, 60.8], [14.2, 0.34, 0.52], mats["dark_void"], architecture, bevel=0.012)
    add_box("V59_entry_outer_black_steel_gate_west_jamb", [-7.05, 3.15, 60.8], [0.34, 4.86, 0.52], mats["dark_void"], architecture, bevel=0.012)
    add_box("V59_entry_outer_black_steel_gate_east_jamb", [7.05, 3.15, 60.8], [0.34, 4.86, 0.52], mats["dark_void"], architecture, bevel=0.012)
    add_box("V59_entry_rosewood_inner_lintel_single_clean_line", [0, 5.24, 56.7], [12.2, 0.20, 0.76], mats["rosewood"], architecture, bevel=0.008)
    add_label("V59_entry_cloud_shadow_brass_identity_on_clear_axis", "CLOUD SHADOW", [0, 4.42, 54.2], 0.218, mats["brass"], architecture, yaw=0)
    for idx, x in enumerate([-6.0, -5.2, -4.4, 4.4, 5.2, 6.0], start=1):
        add_box(f"V59_entry_side_wood_fin_outside_clear_lane_{idx:02d}", [x, 2.88, 55.0], [0.12, 4.05, 0.22], mats["rosewood"], architecture, bevel=0.005)
    for side, x in [("west", -4.80), ("east", 4.80)]:
        add_box(f"V59_entry_{side}_frosted_shadow_screen_set_back_from_path", [x, 2.80, 53.6], [2.08, 2.42, 0.040], mats["frosted"], architecture, bevel=0.006, shadow=False)
        add_box(f"V59_entry_{side}_low_stone_side_plinth_not_obstructing_axis", [x, 0.78, 53.6], [2.36, 0.42, 0.30], mats["sandstone"], architecture, bevel=0.006)
    add_box("V59_entry_floor_brass_threshold_crossing_line", [0, 0.552, 54.2], [4.20, 0.012, 0.060], mats["brass"], architecture, bevel=0.001, shadow=False)
    add_area_light("V59_entry_soft_lintel_light_lower_intensity", [0, 5.95, 56.6], [0, 1.1, 49.0], 72, 8.6, lights)


def add_V59_wall_finish_and_branch_portals(mats, architecture, lights):
    for side, face_x, sign in [("west", -7.18, -1), ("east", 7.18, 1)]:
        add_box(f"V59_spine_{side}_continuous_gray_stone_datum_straightened", [face_x, 0.90, 0], [0.16, 0.86, 116.0], mats["sandstone"], architecture, bevel=0.004)
        add_box(f"V59_spine_{side}_warm_ivory_wall_field_unified", [face_x - sign * 0.030, 2.82, 0], [0.070, 3.02, 116.0], mats["ivory"], architecture, bevel=0.002)
        add_box(f"V59_spine_{side}_black_shadow_reveal_between_datum_and_wall", [face_x - sign * 0.075, 1.38, 0], [0.036, 0.065, 114.0], mats["dark_void"], architecture, bevel=0.001)
        add_box(f"V59_spine_{side}_continuous_low_wallwash_slot_architectural", [face_x - sign * 0.088, 1.52, 0], [0.024, 0.042, 110.0], mats["warm_lens"], architecture, bevel=0.001, shadow=False)
        add_box(f"V59_spine_{side}_rosewood_curatorial_band_single_height", [face_x - sign * 0.090, 4.74, 0], [0.055, 0.18, 112.0], mats["rosewood"], architecture, bevel=0.003)

    for idx, (key, label, side, end, start, center, size) in enumerate(ZONE_SPECS, start=1):
        sx, sz = start
        sign = -1 if side == "west" else 1
        yaw = math.pi / 2 if side == "west" else -math.pi / 2
        accent = mats["soft_blue"] if key in {"regions", "ai"} else mats["brass"]
        add_box(f"V59_portal_{key}_black_steel_front_jamb_north", [sx, 3.18, sz - 3.05], [0.34, 4.88, 0.22], mats["dark_void"], architecture, bevel=0.008)
        add_box(f"V59_portal_{key}_black_steel_front_jamb_south", [sx, 3.18, sz + 3.05], [0.34, 4.88, 0.22], mats["dark_void"], architecture, bevel=0.008)
        add_box(f"V59_portal_{key}_deep_rosewood_header_one_piece", [sx, 5.58, sz], [0.36, 0.30, 6.45], mats["rosewood"], architecture, bevel=0.008)
        add_box(f"V59_portal_{key}_overhead_turning_light_slot", [sx - sign * 0.88, 5.42, sz], [0.060, 0.045, 5.40], mats["warm_lens"], architecture, bevel=0.001, shadow=False)
        add_box(f"V59_portal_{key}_frosted_vertical_directory_panel", [sx - sign * 0.18, 3.10, sz], [0.050, 1.18, 2.52], mats["frosted"], architecture, bevel=0.004, shadow=False)
        add_label(f"V59_portal_{key}_brass_number_and_label", label, [sx - sign * 0.23, 3.18, sz], 0.115, accent, architecture, yaw=yaw)
        add_area_light(f"V59_portal_{key}_soft_integrated_threshold_light", [sx - sign * 1.35, 4.78, sz], [sx - sign * 0.25, 1.2, sz], 34, 4.8, lights)


def add_V59_unified_ceiling_system(mats, architecture, lights):
    add_box("V59_global_complete_sealed_roof_cap_plain_not_open_sky", [0, 7.62, 0], [134.0, 0.24, 144.0], mats["ceiling"], architecture, bevel=0.003)
    add_box("V59_spine_single_ivory_flat_ceiling_plane_west", [-4.90, 6.88, 0], [4.75, 0.16, 120.0], mats["ceiling"], architecture, bevel=0.004)
    add_box("V59_spine_single_ivory_flat_ceiling_plane_east", [4.90, 6.88, 0], [4.75, 0.16, 120.0], mats["ceiling"], architecture, bevel=0.004)
    add_box("V59_spine_one_continuous_black_service_band_no_patch_layers", [0, 6.76, 0], [4.55, 0.12, 120.0], mats["dark_void"], architecture, bevel=0.004)
    for side, x in [("west", -2.62), ("east", 2.62)]:
        add_box(f"V59_spine_{side}_embedded_warm_linear_light_inside_service_band", [x, 6.66, 0], [0.070, 0.044, 113.5], mats["warm_lens"], architecture, bevel=0.001, shadow=False)
        add_box(f"V59_spine_{side}_rosewood_trim_between_band_and_flat_ceiling", [x * 1.74, 6.80, 0], [0.080, 0.120, 117.0], mats["rosewood"], architecture, bevel=0.003)
    for idx, z in enumerate([-48, -24, 0, 24, 48], start=1):
        add_box(f"V59_spine_square_lantern_pair_centered_in_service_band_{idx:02d}", [0, 6.57, z], [0.82, 0.060, 0.82], mats["lantern"], architecture, bevel=0.010, shadow=False)
        add_area_light(f"V59_spine_lantern_soft_pool_architectural_{idx:02d}", [0, 6.28, z], [0, 0.9, z], 46, 5.0, lights)

    for key, label, side, end, start, center, size in ZONE_SPECS:
        cx, cz = center
        sx, sz = size
        add_box(f"V59_zone_{key}_one_piece_flat_acoustic_ceiling", [cx, 6.92, cz], [sx + 1.5, 0.16, sz + 1.5], mats["ceiling"], architecture, bevel=0.004)
        add_box(f"V59_zone_{key}_black_perimeter_shadow_gap_north", [cx, 6.72, cz + sz * 0.5], [sx + 0.7, 0.080, 0.080], mats["dark_void"], architecture, bevel=0.001)
        add_box(f"V59_zone_{key}_black_perimeter_shadow_gap_south", [cx, 6.72, cz - sz * 0.5], [sx + 0.7, 0.080, 0.080], mats["dark_void"], architecture, bevel=0.001)
        add_box(f"V59_zone_{key}_track_light_aligned_with_showcase_wall", [cx, 6.60, cz - sz * 0.34], [sx - 3.2, 0.050, 0.080], mats["warm_lens"], architecture, bevel=0.001, shadow=False)
        add_area_light(f"V59_zone_{key}_even_exhibit_light_from_visible_track", [cx, 6.18, cz - sz * 0.12], [cx, 1.2, cz], 104 if key not in {"regions", "ai"} else 82, 8.6, lights)


def add_V59_zone_wall_liners_and_case_furniture(mats, architecture):
    for key, label, side, end, start, center, size in ZONE_SPECS:
        cx, cz = center
        sx, sz = size
        add_box(f"V59_zone_{key}_north_ivory_clean_wall_liner", [cx, 2.82, cz + sz * 0.5 - 0.24], [sx - 1.0, 3.04, 0.090], mats["ivory"], architecture, bevel=0.002)
        add_box(f"V59_zone_{key}_south_ivory_clean_wall_liner", [cx, 2.82, cz - sz * 0.5 + 0.24], [sx - 1.0, 3.04, 0.090], mats["ivory"], architecture, bevel=0.002)
        add_box(f"V59_zone_{key}_north_stone_datum_base_unified", [cx, 0.88, cz + sz * 0.5 - 0.18], [sx - 1.0, 0.66, 0.120], mats["sandstone"], architecture, bevel=0.004)
        add_box(f"V59_zone_{key}_south_stone_datum_base_unified", [cx, 0.88, cz - sz * 0.5 + 0.18], [sx - 1.0, 0.66, 0.120], mats["sandstone"], architecture, bevel=0.004)
        add_box(f"V59_zone_{key}_north_deepwood_exhibit_band", [cx, 4.58, cz + sz * 0.5 - 0.25], [sx - 1.6, 0.20, 0.100], mats["rosewood"], architecture, bevel=0.004)
        add_box(f"V59_zone_{key}_south_deepwood_exhibit_band", [cx, 4.58, cz - sz * 0.5 + 0.25], [sx - 1.6, 0.20, 0.100], mats["rosewood"], architecture, bevel=0.004)

    case_specs = [
        ("origin", "west", -35.80, 32.0, 4),
        ("craft", "east", 35.80, 41.0, 4),
        ("regions", "east", 35.80, 8.0, 3),
        ("characters", "west", -35.80, -38.0, 4),
        ("heritage", "west", -28.80, -52.0, 3),
        ("ai", "east", 35.80, -42.5, 3),
    ]
    for key, side, x, z, count in case_specs:
        sign = -1 if side == "west" else 1
        for idx in range(count):
            zz = z + (idx - (count - 1) * 0.5) * 3.15
            prefix = f"V59_{key}_modular_showcase_{idx+1:02d}"
            add_box(f"{prefix}_black_steel_outer_case_frame", [x - sign * 0.255, 2.28, zz], [0.070, 2.55, 2.54], mats["dark_void"], architecture, bevel=0.003)
            add_box(f"{prefix}_frosted_runtime_content_plane", [x - sign * 0.300, 2.34, zz], [0.030, 1.88, 1.78], mats["frosted"], architecture, bevel=0.004, shadow=False)
            add_box(f"{prefix}_low_iron_glass_front_thickness", [x - sign * 0.332, 2.34, zz], [0.018, 2.06, 2.12], mats["glass"], architecture, bevel=0.003, shadow=False)
            add_box(f"{prefix}_rosewood_top_cap", [x - sign * 0.250, 3.67, zz], [0.090, 0.12, 2.64], mats["furniture_wood"], architecture, bevel=0.004)
            add_box(f"{prefix}_rosewood_bottom_drawer_and_caption_rail", [x - sign * 0.255, 1.05, zz], [0.120, 0.18, 2.54], mats["furniture_wood"], architecture, bevel=0.004)
            add_box(f"{prefix}_brass_small_label_strip", [x - sign * 0.342, 1.27, zz], [0.022, 0.060, 1.42], mats["brass"], architecture, bevel=0.001, shadow=False)
            add_box(f"{prefix}_integrated_warm_case_light", [x - sign * 0.345, 3.44, zz], [0.018, 0.040, 1.92], mats["warm_lens"], architecture, bevel=0.001, shadow=False)


def add_V59_forum_transition_and_finish(mats, architecture, lights):
    add_box("V59_forum_forecourt_long_clear_stone_buffer_between_corridor_and_screen", [0, 0.462, 16.8], [15.2, 0.044, 9.8], mats["sandstone"], architecture, bevel=0.016, shadow=False)
    add_box("V59_forum_forecourt_ivory_pause_carpet_without_chairs", [0, 0.502, 16.8], [10.8, 0.020, 6.4], mats["ivory"], architecture, bevel=0.010, shadow=False)
    add_box("V59_forum_front_black_steel_threshold_frame_header", [0, 5.52, 10.8], [13.8, 0.26, 0.26], mats["dark_void"], architecture, bevel=0.006)
    add_box("V59_forum_front_black_steel_threshold_west_return", [-6.9, 3.12, 10.8], [0.22, 4.72, 0.24], mats["dark_void"], architecture, bevel=0.006)
    add_box("V59_forum_front_black_steel_threshold_east_return", [6.9, 3.12, 10.8], [0.22, 4.72, 0.24], mats["dark_void"], architecture, bevel=0.006)
    add_label("V59_forum_threshold_brass_label_shadow_theater", "SHADOW THEATER", [0, 4.92, 10.62], 0.124, mats["brass"], architecture, yaw=0)

    add_box("V59_forum_shadow_screen_large_frosted_puppet_curtain", [0, 2.92, -3.2], [11.4, 3.62, 0.050], mats["frosted"], architecture, bevel=0.008, shadow=False)
    add_box("V59_forum_screen_black_steel_outer_frame_top", [0, 4.82, -3.24], [12.0, 0.18, 0.16], mats["dark_void"], architecture, bevel=0.004)
    add_box("V59_forum_screen_black_steel_outer_frame_bottom", [0, 0.96, -3.24], [12.0, 0.18, 0.16], mats["dark_void"], architecture, bevel=0.004)
    add_box("V59_forum_screen_black_steel_outer_frame_west", [-6.0, 2.90, -3.24], [0.18, 3.92, 0.16], mats["dark_void"], architecture, bevel=0.004)
    add_box("V59_forum_screen_black_steel_outer_frame_east", [6.0, 2.90, -3.24], [0.18, 3.92, 0.16], mats["dark_void"], architecture, bevel=0.004)
    add_box("V59_forum_rosewood_stage_low_deck_no_seats", [0, 0.72, -1.0], [12.4, 0.34, 3.0], mats["rosewood"], architecture, bevel=0.012)
    for idx, z in enumerate([5.8, 3.9, 2.1], start=1):
        add_box(f"V59_forum_low_standing_step_clean_arc_replacement_{idx:02d}", [0, 0.58 + idx * 0.10, z], [12.0 - idx * 1.2, 0.16, 0.42], mats["sandstone"], architecture, bevel=0.006)
    for side, x in [("west", -6.55), ("east", 6.55)]:
        for idx, z in enumerate([-1.2, 0.6, 2.4, 4.2], start=1):
            add_box(f"V59_forum_{side}_side_acoustic_rosewood_fin_{idx:02d}", [x, 2.72, z], [0.12, 3.50, 0.20], mats["rosewood"], architecture, bevel=0.004)
    add_box("V59_forum_under_screen_warm_footlight_integrated", [0, 1.18, -2.92], [9.8, 0.040, 0.060], mats["warm_lens"], architecture, bevel=0.001, shadow=False)
    add_box("V59_forum_subtle_cyan_projection_edge_not_cyber", [0, 3.95, -3.30], [9.2, 0.035, 0.040], mats["soft_blue"], architecture, bevel=0.001, shadow=False)
    add_area_light("V59_forum_forecourt_soft_even_light_no_hotspot", [0, 6.10, 15.8], [0, 1.0, 11.8], 96, 9.5, lights)
    add_area_light("V59_forum_shadow_screen_warm_projection_light", [0, 4.62, -0.9], [0, 2.7, -3.2], 126, 5.8, lights)


def add_V59_light_balance(lights):
    scene = bpy.context.scene
    scene.view_settings.exposure = 1.34
    scene.view_settings.gamma = 1.0
    if scene.world:
        scene.world.color = (0.38, 0.335, 0.275)
    add_area_light("V59_spine_broad_museum_fill_bright_but_warm", [0, 6.72, 10.0], [0, 1.0, 0], 246, 24.0, lights)
    add_area_light("V59_entry_route_fill_reduced_from_overbright_corridor", [0, 6.35, 39.0], [0, 1.1, 33.0], 86, 15.0, lights)
    add_area_light("V59_south_branch_fill_for_wayfinding", [0, 6.30, -34.0], [0, 1.1, -34.0], 142, 15.0, lights)


if __name__ == "__main__":
    main()
