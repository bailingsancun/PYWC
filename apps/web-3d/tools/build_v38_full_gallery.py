import math
import sys
from pathlib import Path

import bpy

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

import build_v22_full_gallery as base
import build_v28_full_gallery as v28
import build_v30_full_gallery as v30
import build_v34_full_gallery as v34
import build_v37_full_gallery as v37


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v37-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v38-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v38-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"

PROTECTED_PREFIXES = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")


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


def set_protocol_transform(name, pos, yaw=None, size=None):
    obj = bpy.data.objects.get(name)
    if not obj:
        raise KeyError(f"Missing protocol object {name}")
    obj.location = base.three_loc(pos)
    if yaw is not None:
        obj.rotation_euler = (0, 0, yaw)
        obj["yaw"] = yaw
    if size is not None:
        obj.dimensions = base.three_dims(size)
    return obj


def safe_remove_object(obj):
    if obj.name.startswith(PROTECTED_PREFIXES):
        return False
    return v37.safe_remove_object(obj)


def add_box(name, pos, size, material, collection, bevel=0.0, yaw=0.0, shadow=True):
    return v37.add_box(name, pos, size, material, collection, bevel=bevel, yaw=yaw, shadow=shadow)


def add_cylinder(name, pos, radius, height, material, vertices=64, bevel=0.0, collection=None):
    return v37.add_cylinder(name, pos, radius, height, material, vertices=vertices, bevel=bevel, collection=collection)


def add_label(name, text, pos, size, material, yaw=0.0, collection=None, align="CENTER"):
    return v37.add_label(name, text, pos, size, material, yaw=yaw, collection=collection, align=align)


def add_area_light(name, pos, target, energy, size, collection):
    return v37.add_area_light(name, pos, target, energy, size, collection)


def build_v38_mats():
    return {
        "stone": material_by_tokens("polyhaven", "grey_tiles", required=False) or material_by_tokens("warm grey stone floor"),
        "plaster": material_by_tokens("polyhaven", "plastered_wall_04", required=False) or material_by_tokens("warm ivory plaster wall"),
        "wood": material_by_tokens("polyhaven", "wood_floor", required=False) or material_by_tokens("smoked walnut dark wood"),
        "marble": material_by_tokens("polyhaven", "marble_01", required=False) or material_by_tokens("honed readable dark stone"),
        "black": material_by_tokens("satin readable black steel"),
        "shadow": material_by_tokens("black recessed architectural reveal"),
        "brass": material_by_tokens("brushed brass"),
        "glass": material_by_tokens("low iron case glass", required=False) or material_by_tokens("frosted museum glass"),
        "screen": material_by_tokens("translucent shadow screen"),
        "paper": material_by_tokens("archive warm paper", required=False) or material_by_tokens("archive warm paper and linen"),
        "warm_light": material_by_tokens("warm integrated light strip"),
        "cyan": material_by_tokens("low cyan media glow"),
        "label": material_by_tokens("warm etched label", required=False)
        or mat_once("V38 warm etched label strip material", (0.78, 0.68, 0.50, 1), roughness=0.72),
        "ink": material_by_tokens("softened ink", required=False)
        or mat_once("V38 softened ink map silhouette material", (0.030, 0.026, 0.022, 1), roughness=0.84),
        "terrain": mat_once("V38 muted celadon terrain lacquer material", (0.37, 0.50, 0.47, 1), roughness=0.66),
        "map_glow": mat_once(
            "V38 restrained cyan map projection glow",
            (0.18, 0.78, 0.86, 0.62),
            roughness=0.32,
            alpha=0.62,
            emission=(0.12, 0.72, 0.82, 1),
            emission_strength=1.55,
        ),
        "bright_wash": material_by_tokens("warm high-CRI museum wash", required=False)
        or mat_once(
            "V38 warm high-CRI museum wash diffuser",
            (1.0, 0.87, 0.60, 0.84),
            roughness=0.30,
            alpha=0.84,
            emission=(1.0, 0.78, 0.44, 1),
            emission_strength=4.7,
        ),
        "soft_wash": material_by_tokens("soft ivory wall-wash glow", required=False)
        or mat_once(
            "V38 soft ivory wall-wash glow veil",
            (1.0, 0.92, 0.74, 0.48),
            roughness=0.40,
            alpha=0.48,
            emission=(1.0, 0.80, 0.50, 1),
            emission_strength=1.75,
        ),
        "proxy": material_by_tokens("transparent runtime proxy", required=False)
        or mat_once("V38 transparent runtime proxy material", (0.0, 0.0, 0.0, 0.0), roughness=1.0, alpha=0.0),
    }


def remove_legacy_regions_geometry():
    removed = []
    for obj in list(bpy.data.objects):
        if obj.name.startswith(PROTECTED_PREFIXES):
            continue
        lower = obj.name.lower()
        is_regions_geometry = (
            lower.startswith("v38_regions_")
            or lower.startswith("v38_carrier_regions_")
            or lower.startswith("v38_zone_regions_public_sign")
        )
        is_regions_light = obj.type == "LIGHT" and lower.startswith("v38_render_") and "regions" in lower
        if is_regions_geometry or is_regions_light:
            removed.append(obj.name)
            safe_remove_object(obj)
    print(f"V38 removed legacy regions visible geometry/lights: {len(removed)}", flush=True)


def add_collision_proxy(name, center, size, material, collection):
    existing = bpy.data.objects.get(name)
    if existing:
        v37.safe_remove_object(existing)
    obj = add_box(name, center, size, material, collection, bevel=0.0, shadow=False)
    obj["collisionType"] = "box"
    obj["V38Role"] = "runtimeCollisionProxyHiddenByFrontend"
    return obj


def reframe_regions_protocol(mats):
    map_anchor = set_protocol_transform("ANCHOR_regions_map_screen_001", [62.0, 3.05, -13.10], yaw=math.pi)
    map_anchor["zoneId"] = "regions"
    map_anchor["slotType"] = "map-layer"
    map_anchor["slotIndex"] = 1
    map_anchor["V38Role"] = "backendDynamicContentAnchor"

    branch_specs = [
        ("ANCHOR_regions_branch_001", [39.15, 2.58, -5.8], math.pi / 2),
        ("ANCHOR_regions_branch_002", [39.15, 2.58, 2.1], math.pi / 2),
        ("ANCHOR_regions_branch_003", [39.15, 2.58, 10.0], math.pi / 2),
        ("ANCHOR_regions_branch_004", [39.15, 2.58, 17.9], math.pi / 2),
        ("ANCHOR_regions_branch_005", [84.85, 2.58, -5.8], -math.pi / 2),
        ("ANCHOR_regions_branch_006", [84.85, 2.58, 2.1], -math.pi / 2),
        ("ANCHOR_regions_branch_007", [84.85, 2.58, 10.0], -math.pi / 2),
        ("ANCHOR_regions_branch_008", [84.85, 2.58, 17.9], -math.pi / 2),
    ]
    for index, (name, pos, yaw) in enumerate(branch_specs, start=1):
        anchor = set_protocol_transform(name, pos, yaw=yaw)
        anchor["zoneId"] = "regions"
        anchor["slotType"] = "image-panel"
        anchor["slotIndex"] = index
        anchor["V38Role"] = "backendDynamicContentAnchor"

    set_protocol_transform("NAV_regions_entry", [28.4, 1.62, 8.0], yaw=1.34)
    set_protocol_transform("NAV_regions_return", [42.8, 1.62, 15.5], yaw=-1.38)

    protocol = next((collection for collection in bpy.data.collections if "protocol" in collection.name.lower()), None)
    if not protocol:
        raise KeyError("Missing protocol collection")
    for name, center, size in [
        ("COLLISION_V38_regions_north_map_wall", [62.0, 1.72, -13.55], [45.2, 3.44, 1.20]),
        ("COLLISION_V38_regions_west_school_wallcases", [38.90, 1.62, 6.0], [1.30, 3.24, 31.5]),
        ("COLLISION_V38_regions_east_school_wallcases", [85.10, 1.62, 6.0], [1.30, 3.24, 31.5]),
        ("COLLISION_V38_regions_central_topographic_table", [62.0, 0.72, 6.6], [23.8, 1.44, 8.6]),
        ("COLLISION_V38_regions_entry_lacquer_gate", [27.2, 1.60, 8.0], [1.10, 3.20, 13.8]),
    ]:
        add_collision_proxy(name, center, size, mats["proxy"], protocol)


def add_floor_and_entry(mats, collection):
    add_box("V38_regions_floor_warm_grey_stone_field", [62.0, 0.034, 5.4], [52.4, 0.064, 39.2], mats["stone"], collection, bevel=0.012)
    add_box("V38_regions_entry_pale_stone_threshold_axis", [34.0, 0.102, 8.0], [15.4, 0.026, 9.4], mats["marble"], collection, bevel=0.004)
    add_box("V38_regions_main_gallery_pale_path_around_map_table", [62.0, 0.112, 6.6], [34.8, 0.022, 13.8], mats["marble"], collection, bevel=0.004)
    add_box("V38_regions_floor_brass_river_axis_line", [56.0, 0.142, 8.0], [41.5, 0.018, 0.045], mats["brass"], collection, bevel=0.001, shadow=False)
    for i, x in enumerate([38, 45, 52, 59, 66, 73, 80], start=1):
        add_box(f"V38_regions_floor_black_cross_joint_{i:02d}", [x, 0.132, 0.2 + (i % 2) * 12.6], [0.035, 0.018, 23.8], mats["shadow"], collection, bevel=0.001, shadow=False)
    for i, (x, z) in enumerate([(45.0, -2.5), (51.5, 14.4), (60.0, -1.0), (68.6, 15.0), (77.2, 5.2)], start=1):
        add_cylinder(f"V38_regions_brass_visitor_stop_disc_{i:02d}", [x, 0.168, z], 0.42, 0.024, mats["brass"], vertices=48, bevel=0.002, collection=collection)

    add_box("V38_regions_entry_lacquer_gate_black_steel_header", [27.2, 4.96, 8.0], [0.52, 0.32, 14.2], mats["black"], collection, bevel=0.012)
    add_box("V38_regions_entry_lacquer_gate_walnut_north_jamb", [27.2, 2.56, 0.9], [0.36, 4.72, 0.48], mats["wood"], collection, bevel=0.012)
    add_box("V38_regions_entry_lacquer_gate_walnut_south_jamb", [27.2, 2.56, 15.1], [0.36, 4.72, 0.48], mats["wood"], collection, bevel=0.012)
    add_box("V38_regions_entry_lacquer_gate_frosted_direction_panel", [27.05, 3.06, 8.0], [0.055, 1.52, 5.8], mats["screen"], collection, bevel=0.006, shadow=False)
    add_box("V38_regions_entry_lacquer_gate_warm_low_reveal", [27.04, 0.86, 8.0], [0.060, 0.060, 10.4], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    add_label("V38_regions_entry_zone_number_02", "02", [27.02, 3.76, 12.15], 0.58, mats["brass"], yaw=math.pi / 2, collection=collection)
    add_label("V38_regions_entry_zone_title_map_gallery", "REGIONAL MAP", [27.02, 2.74, 8.0], 0.25, mats["brass"], yaw=math.pi / 2, collection=collection)


def add_north_map_wall(mats, collection):
    add_box("V38_regions_north_map_plaster_wall_body", [62.0, 2.66, -13.65], [46.8, 5.32, 0.74], mats["plaster"], collection, bevel=0.018)
    add_box("V38_regions_north_map_black_shadow_plinth", [62.0, 0.32, -13.20], [45.6, 0.26, 0.12], mats["shadow"], collection, bevel=0.004)
    add_box("V38_regions_north_map_top_black_reveal", [62.0, 5.18, -13.18], [45.6, 0.12, 0.10], mats["shadow"], collection, bevel=0.003)
    add_box("V38_regions_north_map_low_warm_graze_lens", [62.0, 0.91, -13.16], [42.8, 0.052, 0.040], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    add_box("V38_regions_cartographic_shadow_screen_black_mitre_frame", [62.0, 3.08, -13.02], [19.2, 5.18, 0.20], mats["black"], collection, bevel=0.014)
    add_box("V38_regions_cartographic_shadow_screen_frosted_dynamic_plane", [62.0, 3.08, -12.88], [17.6, 4.58, 0.052], mats["screen"], collection, bevel=0.008, shadow=False)
    add_box("V38_regions_cartographic_shadow_screen_low_iron_glass_face", [62.0, 3.08, -12.78], [18.0, 4.80, 0.035], mats["glass"], collection, bevel=0.004, shadow=False)
    for i, x in enumerate([53.4, 56.8, 60.2, 63.6, 67.0, 70.4], start=1):
        add_box(f"V38_regions_map_screen_vertical_lamination_{i:02d}", [x, 3.08, -12.72], [0.030, 4.38, 0.030], mats["soft_wash"], collection, bevel=0.001, shadow=False)
    for i, (x, y, w) in enumerate([(56.5, 2.32, 5.2), (63.4, 2.72, 7.2), (67.6, 2.05, 4.6)], start=1):
        add_box(f"V38_regions_map_screen_ink_mountain_silhouette_{i:02d}", [x, y, -12.68], [w, 0.34 + i * 0.08, 0.028], mats["ink"], collection, bevel=0.002)
    for i, (x, y, w) in enumerate([(58.6, 3.58, 6.8), (64.2, 3.82, 8.0), (69.2, 3.30, 4.5)], start=1):
        add_box(f"V38_regions_restrained_cyan_route_trace_{i:02d}", [x, y, -12.62], [w, 0.038, 0.030], mats["map_glow"], collection, bevel=0.001, shadow=False)
    add_box("V38_regions_map_screen_upper_reading_slot", [62.0, 4.80, -12.60], [16.2, 0.046, 0.032], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    add_box("V38_regions_map_screen_bottom_caption_tray", [62.0, 0.96, -12.58], [14.8, 0.090, 0.13], mats["paper"], collection, bevel=0.004)


def add_side_school_wallcases(mats, collection):
    for side, x, yaw in (("west", 38.72, math.pi / 2), ("east", 85.28, -math.pi / 2)):
        add_box(f"V38_regions_{side}_school_plaster_wall_continuous_body", [x, 2.62, 6.0], [0.68, 5.24, 33.4], mats["plaster"], collection, bevel=0.018)
        add_box(f"V38_regions_{side}_school_wall_black_shadow_plinth", [x + (0.40 if side == "west" else -0.40), 0.32, 6.0], [0.12, 0.26, 32.2], mats["shadow"], collection, bevel=0.004)
        add_box(f"V38_regions_{side}_school_wall_low_warm_wash", [x + (0.44 if side == "west" else -0.44), 0.92, 6.0], [0.035, 0.052, 30.2], mats["bright_wash"], collection, bevel=0.001, shadow=False)
        for i, z in enumerate([-5.8, 2.1, 10.0, 17.9], start=1):
            number = i if side == "west" else i + 4
            face_x = x + (0.52 if side == "west" else -0.52)
            add_box(f"V38_regions_school_wallcase_{number:02d}_deep_walnut_outer_frame", [face_x, 2.58, z], [0.44, 3.72, 6.92], mats["wood"], collection, bevel=0.018, yaw=0)
            add_box(f"V38_regions_school_wallcase_{number:02d}_black_inner_mitre_frame", [face_x + (0.16 if side == "west" else -0.16), 2.58, z], [0.18, 3.34, 6.32], mats["black"], collection, bevel=0.010)
            add_box(f"V38_regions_school_wallcase_{number:02d}_frosted_backend_content_plane", [face_x + (0.27 if side == "west" else -0.27), 2.58, z], [0.050, 2.78, 5.72], mats["screen"], collection, bevel=0.006, shadow=False)
            add_box(f"V38_regions_school_wallcase_{number:02d}_low_iron_glass_face", [face_x + (0.36 if side == "west" else -0.36), 2.58, z], [0.034, 2.94, 5.94], mats["glass"], collection, bevel=0.004, shadow=False)
            add_box(f"V38_regions_school_wallcase_{number:02d}_top_reading_lens", [face_x + (0.39 if side == "west" else -0.39), 3.96, z], [0.030, 0.046, 5.34], mats["bright_wash"], collection, bevel=0.001, shadow=False)
            add_box(f"V38_regions_school_wallcase_{number:02d}_paper_caption_tray", [face_x + (0.40 if side == "west" else -0.40), 1.08, z + 1.82], [0.040, 0.09, 2.10], mats["paper"], collection, bevel=0.004)
            add_box(f"V38_regions_school_wallcase_{number:02d}_brass_school_tick", [face_x + (0.42 if side == "west" else -0.42), 1.28, z - 2.42], [0.026, 0.10, 0.24], mats["brass"], collection, bevel=0.001)
            add_label(f"V38_regions_school_wallcase_{number:02d}_small_index_label", f"{number:02d}", [face_x + (0.43 if side == "west" else -0.43), 4.24, z - 2.32], 0.18, mats["label"], yaw=yaw, collection=collection)


def add_central_topographic_table(mats, collection):
    add_box("V38_regions_topographic_table_black_recessed_toe", [62.0, 0.20, 6.6], [23.4, 0.26, 8.2], mats["shadow"], collection, bevel=0.012)
    add_box("V38_regions_topographic_table_deep_walnut_case_body", [62.0, 0.72, 6.6], [24.0, 0.96, 8.6], mats["wood"], collection, bevel=0.036)
    add_box("V38_regions_topographic_table_honed_stone_deck", [62.0, 1.24, 6.6], [23.1, 0.16, 7.8], mats["marble"], collection, bevel=0.018)
    add_box("V38_regions_topographic_table_frosted_glass_lid", [62.0, 1.82, 6.6], [22.6, 0.060, 7.4], mats["glass"], collection, bevel=0.012, shadow=False)
    for i, (x, z, sx, sz, y) in enumerate(
        [
            (55.6, 4.0, 5.8, 2.2, 1.42),
            (60.8, 6.3, 7.2, 2.6, 1.50),
            (66.7, 8.0, 5.9, 2.1, 1.58),
            (58.3, 9.6, 4.8, 1.6, 1.64),
            (70.2, 4.7, 4.4, 1.7, 1.46),
        ],
        start=1,
    ):
        add_box(f"V38_regions_topographic_layered_relief_plate_{i:02d}", [x, y, z], [sx, 0.075, sz], mats["terrain"], collection, bevel=0.012, yaw=0.08 * (i - 3))
        add_box(f"V38_regions_topographic_layered_warm_contour_light_{i:02d}", [x, y + 0.055, z + sz * 0.35], [sx * 0.82, 0.030, 0.030], mats["bright_wash"], collection, bevel=0.001, yaw=0.08 * (i - 3), shadow=False)
    for i, (x, z) in enumerate([(54.3, 8.0), (58.8, 3.6), (63.2, 9.7), (67.5, 5.7), (72.2, 8.8), (69.0, 2.9)], start=1):
        add_cylinder(f"V38_regions_topographic_brass_school_pin_{i:02d}", [x, 1.94, z], 0.09, 0.58, mats["brass"], vertices=24, bevel=0.002, collection=collection)
        add_box(f"V38_regions_topographic_warm_pin_label_{i:02d}", [x + 0.42, 2.20, z + 0.10], [0.74, 0.035, 0.028], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    for i, (x1, z1, w, yaw) in enumerate([(56.0, 5.0, 5.2, 0.22), (61.0, 8.4, 6.8, -0.10), (66.8, 6.2, 5.6, 0.18)], start=1):
        add_box(f"V38_regions_topographic_cyan_route_overlay_{i:02d}", [x1, 1.92, z1], [w, 0.026, 0.035], mats["map_glow"], collection, bevel=0.001, yaw=yaw, shadow=False)


def add_ceiling_and_lighting(mats, collection):
    add_box("V38_regions_ceiling_black_cartographic_coffer_panel", [62.0, 5.50, 5.8], [50.4, 0.18, 37.2], mats["black"], collection, bevel=0.012)
    add_box("V38_regions_ceiling_recessed_warm_service_field", [62.0, 5.38, 5.8], [43.0, 0.052, 31.6], mats["shadow"], collection, bevel=0.006)
    for i, x in enumerate([42.0, 48.5, 55.0, 61.5, 68.0, 74.5, 81.0], start=1):
        add_box(f"V38_regions_ceiling_walnut_longitude_baffle_{i:02d}", [x, 5.18, 5.8], [0.18, 0.16, 33.0], mats["wood"], collection, bevel=0.006)
    for i, z in enumerate([-8.5, -2.5, 3.5, 9.5, 15.5, 21.5], start=1):
        add_box(f"V38_regions_ceiling_warm_latitude_light_slot_{i:02d}", [62.0, 5.04, z], [38.0, 0.040, 0.040], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    for i, (x, z) in enumerate([(48.5, 15.0), (55.0, -5.0), (62.0, 15.2), (69.0, -5.2), (75.5, 15.0)], start=1):
        add_box(f"V38_regions_square_lantern_diffuser_{i:02d}", [x, 4.62, z], [0.72, 0.50, 0.72], mats["bright_wash"], collection, bevel=0.026, shadow=False)
        add_box(f"V38_regions_square_lantern_black_cap_{i:02d}", [x, 4.94, z], [0.82, 0.12, 0.82], mats["black"], collection, bevel=0.006)
    for i, x in enumerate([46.5, 55.5, 64.5, 73.5], start=1):
        add_box(f"V38_regions_track_black_rail_{i:02d}", [x, 4.98, -8.5], [5.6, 0.070, 0.110], mats["black"], collection, bevel=0.002)
        add_cylinder(f"V38_regions_track_spot_warm_lens_{i:02d}", [x - 1.2, 4.76, -8.5], 0.126, 0.038, mats["bright_wash"], vertices=28, bevel=0.002, collection=collection)

    lights = v34.get_named_collection("render-only lighting")
    add_area_light("V38_render_regions_map_wall_even_wash", [62.0, 5.2, -6.0], [62.0, 2.2, -13.0], 860, 18.0, lights)
    add_area_light("V38_render_regions_topographic_table_open_hours_fill", [61.0, 4.8, 7.0], [62.0, 1.2, 6.6], 620, 14.0, lights)
    add_area_light("V38_render_regions_school_wallcase_balance", [62.0, 5.0, 8.0], [40.0, 2.1, 8.0], 480, 18.0, lights)
    add_area_light("V38_render_regions_entry_soft_lift", [34.0, 4.7, 8.0], [28.0, 1.1, 8.0], 420, 10.0, lights)


def add_regions_open_hours_detail(mats, collection):
    for side, x in (("west", 39.28), ("east", 84.72)):
        add_box(f"V38_regions_{side}_upper_soft_wallwash_veil", [x, 3.82, 6.0], [0.034, 0.050, 29.0], mats["soft_wash"], collection, bevel=0.001, shadow=False)
        add_box(f"V38_regions_{side}_lower_continuous_reading_lens", [x, 1.04, 6.0], [0.034, 0.044, 29.6], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    for i, x in enumerate([42.6, 49.1, 55.6, 62.1, 68.6, 75.1, 81.6], start=1):
        add_box(f"V38_regions_backwall_brass_panel_registration_tick_{i:02d}", [x, 4.55, -12.58], [0.08, 0.18, 0.030], mats["brass"], collection, bevel=0.001)
    add_box("V38_regions_threshold_warm_floor_pause_rule", [36.0, 0.188, 8.0], [12.8, 0.018, 0.045], mats["bright_wash"], collection, bevel=0.001, shadow=False)


def add_v38_regions_layer():
    mats = build_v38_mats()
    collection = create_collection("V38 regions shanshui map gallery high-fidelity exhibition system")
    reframe_regions_protocol(mats)
    add_floor_and_entry(mats, collection)
    add_north_map_wall(mats, collection)
    add_side_school_wallcases(mats, collection)
    add_central_topographic_table(mats, collection)
    add_ceiling_and_lighting(mats, collection)
    add_regions_open_hours_detail(mats, collection)


def hide_for_roofcut(collection_fragments):
    original = {}
    lowered_fragments = [fragment.lower() for fragment in collection_fragments]
    for collection in bpy.data.collections:
        if not any(fragment in collection.name.lower() for fragment in lowered_fragments):
            continue
        for obj in collection.objects:
            original[obj.name] = obj.hide_render
            obj.hide_render = True
    return original


def hide_objects_for_roofcut(name_fragments):
    original = {}
    lowered_fragments = [fragment.lower() for fragment in name_fragments]
    for obj in bpy.data.objects:
        if not any(fragment in obj.name.lower() for fragment in lowered_fragments):
            continue
        original[obj.name] = obj.hide_render
        obj.hide_render = True
    return original


def restore_hide_render(original):
    for name, hide_render in original.items():
        obj = bpy.data.objects.get(name)
        if obj:
            obj.hide_render = hide_render


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    cameras = {
        "roofcut": v37.add_render_camera("V38_camera_roofcut_regions_map_gallery_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": v37.add_render_camera("V38_camera_entry_clear_spine_kept", [0, 1.72, 63.2], [0, 2.52, 22.5], lens=24),
        "forum": v37.add_render_camera("V38_camera_forum_clear_center_aisle_kept", [7.6, 1.95, 17.0], [0, 2.52, -7.4], lens=26),
        "regions": v37.add_render_camera("V38_camera_regions_shanshui_map_gallery", [43.8, 1.88, 12.8], [64.0, 2.55, -8.6], lens=21),
    }

    original = hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    original.update(
        hide_objects_for_roofcut(
            [
                "v38_entry_spine_sealed",
                "v38_entry_spine_recessed",
                "v38_entry_spine_narrow_black_center",
                "v38_entry_spine_walnut_ceiling",
                "v38_entry_spine_warm_linear",
                "v38_entry_spine_black_micro",
                "v38_entry_spine_warm_micro",
                "v38_entry_spine_continuous_black_ceiling",
                "v38_entry_spine_continuous_warm_ceiling",
                "v38_regions_ceiling",
                "v38_regions_track",
                "v38_regions_square_lantern",
                "v38_origin_ceiling",
                "v38_origin_track",
                "v38_origin_square_lantern",
                "v38_craft_ceiling",
                "v38_craft_track",
                "v38_craft_square_lantern",
            ]
        )
    )
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v38-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        restore_hide_render(original)

    for key in ("entry", "forum", "regions"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v38-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    print("V38 open V37 source blend", flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    print("V38 rename scene", flush=True)
    v28.rename_scene_version(previous="V37", current="V38")
    print("V38 keep open-hours render/readability baseline", flush=True)
    v30.set_open_hours_render_settings()
    print("V38 remove old regions gallery", flush=True)
    remove_legacy_regions_geometry()
    print("V38 build regions shanshui map gallery", flush=True)
    add_v38_regions_layer()
    if render:
        render_shots()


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
    print("V38 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v38-full-gallery-regions.png'}")


if __name__ == "__main__":
    main()
