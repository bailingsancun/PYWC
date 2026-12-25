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


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v35-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v36-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v36-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"

PROTECTED_PREFIXES = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")


def create_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def get_named_collection(fragment):
    lowered = fragment.lower()
    for collection in bpy.data.collections:
        if lowered in collection.name.lower():
            return collection
    raise KeyError(f"Missing collection containing {fragment!r}")


def material_by_tokens(*tokens, required=True):
    lowered = [token.lower() for token in tokens]
    for material in bpy.data.materials:
        name = material.name.lower()
        if all(token in name for token in lowered):
            return material
    if required:
        raise KeyError(f"Missing material for tokens: {tokens}")
    return None


def mat_once(name, color, roughness=0.72, metallic=0.0, alpha=1.0, emission=None, emission_strength=0.0):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    return base.mat_principled(name, color, roughness, metallic, alpha, emission, emission_strength)


def add_box(name, pos, size, material, collection, bevel=0.0, yaw=0.0, shadow=True):
    return base.add_box(name, pos, size, material, yaw=yaw, bevel=bevel, collection=collection, shadow=shadow)


def add_area_light(name, pos, target, energy, size, collection):
    bpy.ops.object.light_add(type="AREA", location=base.three_loc(pos))
    obj = bpy.context.object
    obj.name = name
    obj.data.energy = energy
    obj.data.size = size
    if hasattr(obj.data, "use_shadow"):
        obj.data.use_shadow = False
    base.point_at(obj, target)
    base.link_to(collection, obj)
    return obj


def safe_remove_object(obj):
    data = getattr(obj, "data", None)
    bpy.data.objects.remove(obj, do_unlink=True)
    if data and getattr(data, "users", 0) == 0:
        bucket = None
        if data.__class__.__name__ == "Mesh":
            bucket = bpy.data.meshes
        elif data.__class__.__name__ == "Curve":
            bucket = bpy.data.curves
        elif data.__class__.__name__ == "Light":
            bucket = bpy.data.lights
        if bucket:
            try:
                bucket.remove(data)
            except TypeError:
                pass


def build_v36_mats():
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
        "vellum": material_by_tokens("warm vellum curatorial panel"),
        "paper": material_by_tokens("archive warm paper"),
        "warm_light": material_by_tokens("warm integrated light strip"),
        "cyan": material_by_tokens("low cyan media glow"),
        "bright_wash": material_by_tokens("warm high-CRI museum wash", required=False)
        or mat_once(
            "V36 warm high-CRI museum wash diffuser",
            (1.0, 0.86, 0.58, 0.78),
            roughness=0.32,
            alpha=0.78,
            emission=(1.0, 0.76, 0.42, 1),
            emission_strength=3.8,
        ),
        "soft_wash": material_by_tokens("soft ivory wall-wash glow", required=False)
        or mat_once(
            "V36 soft ivory wall-wash glow veil",
            (1.0, 0.91, 0.72, 0.46),
            roughness=0.40,
            alpha=0.46,
            emission=(1.0, 0.79, 0.48, 1),
            emission_strength=1.55,
        ),
        "label": material_by_tokens("warm etched label", required=False)
        or mat_once("V36 warm etched label strip material", (0.78, 0.68, 0.50, 1), roughness=0.72),
        "ink": material_by_tokens("softened ink", required=False)
        or mat_once("V36 softened ink exhibit silhouette", (0.030, 0.026, 0.022, 1), roughness=0.84),
        "rubber": material_by_tokens("black conservation rubber gasket", required=False)
        or material_by_tokens("black recessed architectural reveal"),
        "hide": material_by_tokens("translucent warm hide sample", required=False)
        or mat_once("V36 translucent archival hide sample", (0.67, 0.36, 0.18, 0.58), roughness=0.58, alpha=0.58),
        "proxy": material_by_tokens("transparent runtime proxy", required=False)
        or mat_once("V36 transparent runtime proxy material", (0.0, 0.0, 0.0, 0.0), roughness=1.0, alpha=0.0),
    }


def remove_legacy_origin_geometry():
    removed = []
    for obj in list(bpy.data.objects):
        if obj.name.startswith(PROTECTED_PREFIXES):
            continue
        lower_name = obj.name.lower()
        is_origin_geometry = (
            lower_name.startswith("v36_origin_")
            or lower_name.startswith("v36_carrier_origin_")
            or lower_name.startswith("v36_zone_origin_public_sign")
        )
        is_origin_light = obj.type == "LIGHT" and lower_name.startswith("v36_render_") and "origin" in lower_name
        if is_origin_geometry or is_origin_light:
            removed.append(obj.name)
            safe_remove_object(obj)
    print(f"V36 removed legacy origin visible geometry/lights: {len(removed)}", flush=True)


def set_protocol_transform(name, pos, yaw=None, size=None):
    obj = bpy.data.objects.get(name)
    if not obj:
        raise KeyError(f"Missing protocol object {name}")
    obj.location = base.three_loc(pos)
    if yaw is not None:
        obj.rotation_euler = (0, 0, yaw)
        if "yaw" in obj:
            obj["yaw"] = yaw
    if size is not None:
        obj.dimensions = base.three_dims(size)
    return obj


def add_collision_proxy(name, center, size, material, collection):
    existing = bpy.data.objects.get(name)
    if existing:
        safe_remove_object(existing)
    obj = add_box(name, center, size, material, collection, bevel=0.0, shadow=False)
    obj["collisionType"] = "box"
    obj["V36Role"] = "runtimeCollisionProxyHiddenByFrontend"
    return obj


def reframe_origin_protocol(mats):
    wall_positions = [
        [-67.96, 2.56, 45.2],
        [-67.96, 2.56, 39.1],
        [-67.96, 2.56, 33.0],
        [-67.96, 2.56, 26.9],
        [-67.96, 2.56, 20.8],
    ]
    north_positions = [
        [-62.2, 2.62, 50.02],
        [-53.1, 2.62, 50.02],
        [-44.0, 2.62, 50.02],
        [-34.9, 2.62, 50.02],
    ]
    table_positions = [
        [-58.2, 2.18, 36.6],
        [-49.0, 2.18, 33.2],
        [-39.8, 2.18, 29.8],
    ]
    hero_position = [-24.1, 2.72, 44.4]

    positions = wall_positions + north_positions + table_positions + [hero_position]
    yaws = [math.pi / 2] * 5 + [math.pi] * 4 + [-0.10, 0.0, 0.10] + [-math.pi / 2]
    for index, (pos, yaw) in enumerate(zip(positions, yaws), start=1):
        anchor = set_protocol_transform(f"ANCHOR_origin_timeline_{index:03d}", pos, yaw=yaw)
        anchor["slotIndex"] = index
        anchor["zoneId"] = "origin"
        anchor["slotType"] = "image-panel"
        anchor["V36Role"] = "backendDynamicContentAnchor"

    set_protocol_transform("NAV_origin_entry", [-20.2, 1.62, 35.2], yaw=-1.18)
    set_protocol_transform("NAV_origin_return", [-25.4, 1.62, 45.6], yaw=1.02)

    protocol = get_named_collection("protocol")
    collision_specs = [
        ("COLLISION_V36_origin_west_archive_wallcase", [-68.20, 1.34, 33.0], [1.58, 2.68, 31.4]),
        ("COLLISION_V36_origin_north_shadow_screen_wall", [-48.7, 1.45, 50.18], [40.8, 2.90, 1.42]),
        ("COLLISION_V36_origin_central_archive_table_01", [-58.2, 0.76, 36.6], [6.4, 1.52, 2.52]),
        ("COLLISION_V36_origin_central_archive_table_02", [-49.0, 0.76, 33.2], [6.4, 1.52, 2.52]),
        ("COLLISION_V36_origin_central_archive_table_03", [-39.8, 0.76, 29.8], [6.4, 1.52, 2.52]),
        ("COLLISION_V36_origin_entry_shadow_gate", [-21.4, 1.60, 43.5], [1.45, 3.20, 8.8]),
        ("COLLISION_V36_origin_low_specimen_island", [-35.0, 0.56, 41.8], [7.6, 1.12, 2.0]),
    ]
    for name, center, size in collision_specs:
        add_collision_proxy(name, center, size, mats["proxy"], protocol)


def add_origin_floor_and_entry(mats, collection):
    add_box("V36_origin_floor_honed_stone_room_field", [-48.8, 0.034, 33.6], [52.6, 0.064, 37.8], mats["stone"], collection, bevel=0.012)
    add_box("V36_origin_entry_pale_stone_threshold_runner", [-23.3, 0.092, 38.6], [10.6, 0.026, 13.8], mats["marble"], collection, bevel=0.004)
    add_box("V36_origin_entry_black_steel_shadow_gate_spine_side", [-21.25, 2.60, 43.5], [0.30, 4.80, 8.8], mats["black"], collection, bevel=0.014)
    add_box("V36_origin_entry_walnut_outer_return_louver", [-20.95, 2.60, 34.2], [0.34, 4.62, 4.0], mats["wood"], collection, bevel=0.012)
    add_box("V36_origin_entry_frosted_intro_lantern_panel", [-21.02, 3.05, 43.7], [0.060, 1.70, 5.6], mats["screen"], collection, bevel=0.006)
    add_box("V36_origin_entry_low_warm_reveal_line", [-20.90, 0.86, 43.7], [0.050, 0.060, 7.2], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    base.add_label("V36_origin_entry_zone_number_01", "01", [-20.78, 3.82, 46.6], 0.62, mats["brass"], yaw=-math.pi / 2, collection=collection)
    base.add_label("V36_origin_entry_zone_title_archive", "ORIGIN ARCHIVE", [-20.78, 2.78, 42.4], 0.28, mats["brass"], yaw=-math.pi / 2, collection=collection)

    for i, z in enumerate([22, 27, 32, 37, 42, 47], start=1):
        add_box(f"V36_origin_floor_black_cross_joint_{i:02d}", [-48.5, 0.122, z], [40.5, 0.018, 0.035], mats["shadow"], collection, bevel=0.001)
    for i, x in enumerate([-65.5, -58.0, -50.5, -43.0, -35.5, -28.0], start=1):
        add_box(f"V36_origin_floor_brass_archive_axis_tick_{i:02d}", [x, 0.142, 35.6], [0.035, 0.018, 15.8], mats["brass"], collection, bevel=0.001)
    for i, (x, z) in enumerate([(-63.2, 42.2), (-55.0, 34.0), (-46.0, 31.0), (-36.0, 40.6), (-29.6, 45.4)], start=1):
        base.add_cylinder(f"V36_origin_brass_visitor_stop_disc_{i:02d}", [x, 0.168, z], 0.44, 0.024, mats["brass"], vertices=48, bevel=0.002, collection=collection)


def add_west_archive_wall(mats, collection):
    add_box("V36_origin_west_archive_plaster_wall_continuous_body", [-68.55, 2.66, 33.0], [0.70, 5.32, 34.6], mats["plaster"], collection, bevel=0.018)
    add_box("V36_origin_west_archive_black_shadow_plinth", [-68.08, 0.32, 33.0], [0.12, 0.26, 33.6], mats["shadow"], collection, bevel=0.004)
    add_box("V36_origin_west_archive_top_black_reveal", [-68.06, 5.18, 33.0], [0.10, 0.12, 33.6], mats["shadow"], collection, bevel=0.003)
    add_box("V36_origin_west_archive_low_warm_graze_lens", [-68.02, 0.91, 33.0], [0.040, 0.052, 31.4], mats["bright_wash"], collection, bevel=0.001, shadow=False)

    for i, z in enumerate([45.2, 39.1, 33.0, 26.9, 20.8], start=1):
        add_box(f"V36_origin_west_wallcase_deep_walnut_outer_frame_{i:02d}", [-67.96, 2.56, z], [0.46, 3.72, 5.02], mats["wood"], collection, bevel=0.018)
        add_box(f"V36_origin_west_wallcase_black_inner_frame_{i:02d}", [-67.72, 2.56, z], [0.18, 3.36, 4.52], mats["black"], collection, bevel=0.010)
        add_box(f"V36_origin_west_wallcase_frosted_dynamic_plane_{i:02d}", [-67.58, 2.56, z], [0.052, 2.78, 3.72], mats["screen"], collection, bevel=0.006)
        add_box(f"V36_origin_west_wallcase_low_iron_glass_face_{i:02d}", [-67.48, 2.56, z], [0.035, 2.94, 3.88], mats["glass"], collection, bevel=0.004)
        add_box(f"V36_origin_west_wallcase_top_reading_lens_{i:02d}", [-67.42, 3.96, z], [0.032, 0.046, 3.56], mats["bright_wash"], collection, bevel=0.001, shadow=False)
        add_box(f"V36_origin_west_wallcase_bottom_caption_tray_{i:02d}", [-67.40, 1.10, z + 0.92], [0.040, 0.09, 1.78], mats["paper"], collection, bevel=0.004)
        add_box(f"V36_origin_west_wallcase_black_gasket_left_{i:02d}", [-67.36, 2.56, z - 2.02], [0.035, 3.04, 0.045], mats["rubber"], collection, bevel=0.001)
        add_box(f"V36_origin_west_wallcase_black_gasket_right_{i:02d}", [-67.36, 2.56, z + 2.02], [0.035, 3.04, 0.045], mats["rubber"], collection, bevel=0.001)
        add_box(f"V36_origin_west_wallcase_archival_shadow_mount_{i:02d}", [-67.32, 2.52, z - 0.44], [0.028, 1.16, 0.58], mats["ink"], collection, bevel=0.002)
        add_box(f"V36_origin_west_wallcase_hide_sample_{i:02d}", [-67.31, 2.44, z + 0.72], [0.026, 0.88, 0.46], mats["hide"], collection, bevel=0.002)
        add_box(f"V36_origin_west_wallcase_brass_accession_tick_{i:02d}", [-67.29, 1.32, z - 1.54], [0.026, 0.10, 0.22], mats["brass"], collection, bevel=0.001)

    for i, z in enumerate([48.4, 42.3, 36.2, 30.1, 24.0, 17.9], start=1):
        add_box(f"V36_origin_west_wall_vertical_walnut_lattice_fin_{i:02d}", [-66.95, 2.92, z], [0.13, 4.28, 0.13], mats["wood"], collection, bevel=0.004)


def add_north_shadow_screen_wall(mats, collection):
    add_box("V36_origin_north_shadow_screen_plaster_wall_body", [-48.6, 2.66, 50.42], [42.6, 5.32, 0.68], mats["plaster"], collection, bevel=0.018)
    add_box("V36_origin_north_shadow_screen_black_plinth", [-48.6, 0.32, 50.04], [42.0, 0.26, 0.12], mats["shadow"], collection, bevel=0.004)
    add_box("V36_origin_north_shadow_screen_top_reveal", [-48.6, 5.18, 50.02], [42.0, 0.12, 0.10], mats["shadow"], collection, bevel=0.003)
    add_box("V36_origin_north_continuous_warm_wash_lens", [-48.6, 0.91, 50.00], [38.8, 0.052, 0.040], mats["bright_wash"], collection, bevel=0.001, shadow=False)

    for i, x in enumerate([-62.2, -53.1, -44.0, -34.9], start=1):
        add_box(f"V36_origin_north_timeline_black_mitre_frame_{i:02d}", [x, 2.62, 49.96], [7.48, 3.12, 0.18], mats["black"], collection, bevel=0.012)
        add_box(f"V36_origin_north_timeline_frosted_dynamic_plane_{i:02d}", [x, 2.62, 49.84], [6.86, 2.48, 0.050], mats["screen"], collection, bevel=0.006)
        add_box(f"V36_origin_north_timeline_top_reading_slot_{i:02d}", [x, 3.92, 49.78], [5.95, 0.050, 0.038], mats["bright_wash"], collection, bevel=0.001, shadow=False)
        add_box(f"V36_origin_north_timeline_bottom_caption_tray_{i:02d}", [x, 1.18, 49.74], [4.30, 0.095, 0.15], mats["paper"], collection, bevel=0.004)
        base.add_label(f"V36_origin_north_timeline_label_{i:02d}", f"ORIGIN {i:02d}", [x, 0.98, 49.68], 0.145, mats["label"], yaw=math.pi, collection=collection)

    add_box("V36_origin_north_shadow_theatre_translucent_landscape_screen", [-48.6, 3.05, 49.52], [19.4, 2.90, 0.038], mats["screen"], collection, bevel=0.008, shadow=False)
    add_box("V36_origin_north_shadow_theatre_black_mountain_silhouette_left", [-53.8, 2.32, 49.47], [5.2, 0.84, 0.030], mats["ink"], collection, bevel=0.002)
    add_box("V36_origin_north_shadow_theatre_black_mountain_silhouette_right", [-43.2, 2.16, 49.46], [6.4, 0.72, 0.030], mats["ink"], collection, bevel=0.002)
    add_box("V36_origin_north_shadow_theatre_cyan_projection_trace", [-48.6, 3.44, 49.42], [11.2, 0.040, 0.032], mats["cyan"], collection, bevel=0.001, shadow=False)


def add_central_archive_cases(mats, collection):
    case_specs = [
        (1, [-58.2, 0.0, 36.6], -0.10),
        (2, [-49.0, 0.0, 33.2], 0.0),
        (3, [-39.8, 0.0, 29.8], 0.10),
    ]
    for i, pos, yaw in case_specs:
        x, _, z = pos
        add_box(f"V36_origin_archive_island_{i:02d}_black_recessed_toe", [x, 0.20, z], [6.10, 0.26, 2.22], mats["shadow"], collection, bevel=0.010, yaw=yaw)
        add_box(f"V36_origin_archive_island_{i:02d}_walnut_case_body", [x, 0.74, z], [6.45, 1.05, 2.56], mats["wood"], collection, bevel=0.036, yaw=yaw)
        add_box(f"V36_origin_archive_island_{i:02d}_honed_stone_deck", [x, 1.34, z], [6.20, 0.18, 2.34], mats["marble"], collection, bevel=0.018, yaw=yaw)
        add_box(f"V36_origin_archive_island_{i:02d}_warm_linen_inner_deck", [x, 1.55, z], [5.58, 0.050, 1.58], mats["paper"], collection, bevel=0.006, yaw=yaw)
        add_box(f"V36_origin_archive_island_{i:02d}_low_iron_glass_lid", [x, 1.96, z], [5.78, 0.060, 1.92], mats["glass"], collection, bevel=0.012, yaw=yaw)
        add_box(f"V36_origin_archive_island_{i:02d}_front_glass_face", [x, 1.70, z - 1.06], [5.86, 0.72, 0.055], mats["glass"], collection, bevel=0.006, yaw=yaw)
        add_box(f"V36_origin_archive_island_{i:02d}_rear_glass_face", [x, 1.70, z + 1.06], [5.86, 0.72, 0.055], mats["glass"], collection, bevel=0.006, yaw=yaw)
        add_box(f"V36_origin_archive_island_{i:02d}_brass_case_lip", [x, 2.02, z], [5.95, 0.055, 2.06], mats["brass"], collection, bevel=0.002, yaw=yaw)
        add_box(f"V36_origin_archive_island_{i:02d}_warm_internal_light", [x, 1.76, z + 0.92], [5.36, 0.034, 0.038], mats["bright_wash"], collection, bevel=0.001, yaw=yaw, shadow=False)
        add_box(f"V36_origin_archive_island_{i:02d}_paper_caption_rail", [x - 1.20, 1.10, z - 1.22], [2.55, 0.075, 0.16], mats["label"], collection, bevel=0.002, yaw=yaw)
        add_box(f"V36_origin_archive_island_{i:02d}_rolled_shadow_artifact", [x - 0.55, 1.63, z + 0.12], [1.32, 0.070, 0.34], mats["ink"], collection, bevel=0.004, yaw=yaw)
        add_box(f"V36_origin_archive_island_{i:02d}_hide_sample_mount", [x + 1.08, 1.62, z - 0.18], [0.92, 0.038, 0.58], mats["hide"], collection, bevel=0.004, yaw=yaw)
        for j, dx in enumerate([-2.16, 2.16], start=1):
            add_box(f"V36_origin_archive_island_{i:02d}_brass_scroll_roller_{j:02d}", [x + dx, 1.71, z + 0.52], [0.10, 0.10, 0.64], mats["brass"], collection, bevel=0.012, yaw=yaw)

    add_box("V36_origin_low_specimen_island_shadow_toe", [-35.0, 0.18, 41.8], [7.6, 0.22, 1.80], mats["shadow"], collection, bevel=0.010)
    add_box("V36_origin_low_specimen_island_walnut_body", [-35.0, 0.58, 41.8], [7.9, 0.76, 2.05], mats["wood"], collection, bevel=0.030)
    add_box("V36_origin_low_specimen_island_frosted_top", [-35.0, 1.02, 41.8], [7.45, 0.12, 1.70], mats["glass"], collection, bevel=0.012)
    add_box("V36_origin_low_specimen_island_warm_label_line", [-35.0, 1.13, 40.90], [6.8, 0.035, 0.040], mats["bright_wash"], collection, bevel=0.001, shadow=False)


def add_origin_ceiling_and_lighting(mats, collection, lights):
    add_box("V36_origin_ceiling_black_archive_coffer_panel", [-48.5, 5.48, 34.8], [50.0, 0.18, 35.0], mats["black"], collection, bevel=0.012)
    for i, z in enumerate([19.0, 23.6, 28.2, 32.8, 37.4, 42.0, 46.6, 50.2], start=1):
        add_box(f"V36_origin_ceiling_walnut_linear_baffle_{i:02d}", [-48.5, 5.18, z], [47.2, 0.16, 0.20], mats["wood"], collection, bevel=0.006)
    for i, x in enumerate([-64.0, -55.0, -46.0, -37.0, -28.0], start=1):
        add_box(f"V36_origin_track_black_rail_{i:02d}", [x, 5.02, 45.9], [5.4, 0.070, 0.110], mats["black"], collection, bevel=0.002)
        add_box(f"V36_origin_track_spot_black_can_{i:02d}", [x - 1.25, 4.82, 45.9], [0.34, 0.28, 0.34], mats["black"], collection, bevel=0.018)
        base.add_cylinder(f"V36_origin_track_spot_warm_lens_{i:02d}", [x - 1.25, 4.64, 45.9], 0.132, 0.038, mats["bright_wash"], vertices=28, bevel=0.002, collection=collection)
    for i, (x, z) in enumerate([(-62.0, 26.0), (-53.0, 30.4), (-44.0, 34.8), (-35.0, 39.2), (-26.0, 43.6)], start=1):
        add_box(f"V36_origin_square_lantern_diffuser_{i:02d}", [x, 4.66, z], [0.70, 0.50, 0.70], mats["bright_wash"], collection, bevel=0.026, shadow=False)
        add_box(f"V36_origin_square_lantern_black_cap_{i:02d}", [x, 4.98, z], [0.80, 0.12, 0.80], mats["black"], collection, bevel=0.006)

    add_area_light("V36_render_origin_west_archive_wall_even_wash", [-61.0, 5.0, 34.0], [-67.8, 2.0, 33.0], 900, 17.0, lights)
    add_area_light("V36_render_origin_north_shadow_screen_fill", [-48.0, 4.9, 45.0], [-48.6, 2.2, 50.0], 760, 14.0, lights)
    add_area_light("V36_render_origin_archive_island_open_hours_fill", [-47.5, 4.6, 37.0], [-49.0, 1.2, 33.0], 680, 15.0, lights)
    add_area_light("V36_render_origin_entry_view_soft_lift", [-31.0, 4.7, 42.2], [-42.0, 1.35, 36.0], 520, 12.0, lights)


def add_origin_open_hours_light_lift(mats, collection):
    add_box("V36_origin_entry_sightline_floor_soft_reflective_overlay", [-43.0, 0.156, 38.8], [39.0, 0.018, 16.8], mats["marble"], collection, bevel=0.004, shadow=False)
    add_box("V36_origin_west_archive_full_length_upper_reading_lens", [-67.26, 4.18, 33.0], [0.030, 0.045, 30.8], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    add_box("V36_origin_west_archive_full_length_lower_reading_lens", [-67.25, 1.02, 33.0], [0.030, 0.040, 29.4], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    add_box("V36_origin_north_shadow_screen_upper_even_wash", [-48.6, 4.12, 49.40], [36.2, 0.045, 0.032], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    add_box("V36_origin_north_shadow_screen_lower_even_wash", [-48.6, 1.16, 49.38], [34.0, 0.045, 0.032], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    for i, (x, z, yaw) in enumerate([(-58.2, 36.6, -0.10), (-49.0, 33.2, 0.0), (-39.8, 29.8, 0.10)], start=1):
        add_box(f"V36_origin_archive_island_{i:02d}_front_open_hours_nosing_light", [x, 1.28, z - 1.32], [5.74, 0.038, 0.038], mats["bright_wash"], collection, bevel=0.001, yaw=yaw, shadow=False)
        add_box(f"V36_origin_archive_island_{i:02d}_rear_open_hours_nosing_light", [x, 1.28, z + 1.32], [5.74, 0.038, 0.038], mats["bright_wash"], collection, bevel=0.001, yaw=yaw, shadow=False)


def add_v36_origin_layer():
    mats = build_v36_mats()
    collection = create_collection("V36 origin archive high-fidelity exhibition system")
    lights = v34.get_named_collection("render-only lighting")
    reframe_origin_protocol(mats)
    add_origin_floor_and_entry(mats, collection)
    add_west_archive_wall(mats, collection)
    add_north_shadow_screen_wall(mats, collection)
    add_central_archive_cases(mats, collection)
    add_origin_ceiling_and_lighting(mats, collection, lights)
    add_origin_open_hours_light_lift(mats, collection)


def build_scene(render=False):
    print("V36 open V35 source blend", flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    print("V36 rename scene", flush=True)
    v28.rename_scene_version(previous="V35", current="V36")
    print("V36 keep open-hours render/readability settings", flush=True)
    v30.set_open_hours_render_settings()
    v30.tune_open_hours_material_readability()
    print("V36 remove old origin exhibit rows", flush=True)
    remove_legacy_origin_geometry()
    print("V36 build origin archive exhibition system", flush=True)
    add_v36_origin_layer()
    if render:
        render_shots()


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
        "roofcut": base.add_render_camera("V36_camera_roofcut_origin_archive_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": base.add_render_camera("V36_camera_entry_bright_clear_spine", [0, 1.72, 63.2], [0, 2.55, 24], lens=24),
        "forum": base.add_render_camera("V36_camera_forum_open_shadow_theatre", [7.6, 1.95, 17.0], [0, 2.62, -7.4], lens=26),
        "origin": base.add_render_camera("V36_camera_origin_archive_room_from_entry", [-24.0, 1.82, 43.2], [-58.0, 2.42, 35.0], lens=22),
    }

    original = hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    original.update(
        hide_objects_for_roofcut(
            [
                "v36_origin_ceiling",
                "v36_origin_track",
                "v36_origin_square_lantern",
                "v36_craft_ceiling",
                "v36_craft_track",
                "v36_craft_square_lantern",
            ]
        )
    )
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v36-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        restore_hide_render(original)

    for key in ("entry", "forum", "origin"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v36-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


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
    print("V36 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v36-full-gallery-origin.png'}")


if __name__ == "__main__":
    main()
