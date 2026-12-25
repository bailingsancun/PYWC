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
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v34-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v35-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v35-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"

PROTECTED_PREFIXES = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")


def create_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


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


def link_existing_to_collection(obj, collection):
    if obj.name not in collection.objects:
        try:
            collection.objects.link(obj)
        except RuntimeError:
            pass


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


def build_v35_mats():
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
            "V35 warm high-CRI museum wash diffuser",
            (1.0, 0.86, 0.58, 0.78),
            roughness=0.32,
            alpha=0.78,
            emission=(1.0, 0.76, 0.42, 1),
            emission_strength=3.8,
        ),
        "soft_wash": material_by_tokens("soft ivory wall-wash glow", required=False)
        or mat_once(
            "V35 soft ivory wall-wash glow veil",
            (1.0, 0.91, 0.72, 0.46),
            roughness=0.40,
            alpha=0.46,
            emission=(1.0, 0.79, 0.48, 1),
            emission_strength=1.55,
        ),
        "label": material_by_tokens("warm etched label", required=False)
        or mat_once("V35 warm etched label strip material", (0.78, 0.68, 0.50, 1), roughness=0.72),
        "ink": material_by_tokens("softened ink", required=False)
        or mat_once("V35 softened ink exhibit silhouette", (0.030, 0.026, 0.022, 1), roughness=0.84),
        "rubber": material_by_tokens("black conservation rubber gasket", required=False)
        or material_by_tokens("black recessed architectural reveal"),
        "tool_steel": mat_once("V35 satin honed tool steel", (0.49, 0.50, 0.48, 1), roughness=0.34, metallic=0.82),
        "leather": mat_once("V35 translucent warm hide sample", (0.67, 0.36, 0.18, 0.62), roughness=0.58, alpha=0.62),
        "pigment_red": mat_once("V35 quiet cinnabar pigment well", (0.62, 0.08, 0.035, 1), roughness=0.44),
        "pigment_blue": mat_once("V35 mineral blue pigment well", (0.06, 0.28, 0.58, 1), roughness=0.46),
        "pigment_ochre": mat_once("V35 warm ochre pigment well", (0.77, 0.47, 0.12, 1), roughness=0.48),
        "pigment_black": mat_once("V35 ink black pigment well", (0.015, 0.014, 0.012, 1), roughness=0.52),
    }


def remove_legacy_craft_geometry():
    removed = []
    for obj in list(bpy.data.objects):
        if obj.name.startswith(PROTECTED_PREFIXES):
            continue
        lower_name = obj.name.lower()
        is_legacy_craft = lower_name.startswith("v35_craft_") or lower_name.startswith("v35_carrier_craft_")
        is_old_craft_light = obj.type == "LIGHT" and lower_name.startswith("v35_render_") and "craft" in lower_name
        if is_legacy_craft or is_old_craft_light:
            removed.append(obj.name)
            safe_remove_object(obj)
    print(f"V35 removed legacy craft visible geometry/lights: {len(removed)}", flush=True)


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


def reframe_craft_protocol():
    step_positions = [
        ("select", [28.6, 2.58, 59.72]),
        ("prep", [35.0, 2.58, 59.72]),
        ("draft", [41.4, 2.58, 59.72]),
        ("transfer", [47.8, 2.58, 59.72]),
        ("carve", [54.2, 2.58, 59.72]),
        ("paint", [60.6, 2.58, 59.72]),
        ("finish", [67.0, 2.58, 59.72]),
        ("assemble", [73.4, 2.58, 59.72]),
    ]
    for index, (step, pos) in enumerate(step_positions, start=1):
        anchor = set_protocol_transform(f"ANCHOR_craft_step_{step}_001", pos, yaw=math.pi)
        anchor["slotIndex"] = index
        anchor["zoneId"] = "craft"
        anchor["slotType"] = "image-panel"
        anchor["V35Role"] = "backendDynamicContentAnchor"

    material_positions = [
        [36.4, 1.82, 34.2],
        [44.8, 1.82, 34.2],
        [53.2, 1.82, 34.2],
        [36.4, 1.82, 28.2],
        [44.8, 1.82, 28.2],
        [53.2, 1.82, 28.2],
    ]
    for index, pos in enumerate(material_positions, start=1):
        anchor = set_protocol_transform(f"ANCHOR_craft_material_{index:03d}", pos, yaw=math.pi * 0.92)
        anchor["slotIndex"] = index
        anchor["zoneId"] = "craft"
        anchor["slotType"] = "image-panel"
        anchor["V35Role"] = "backendDynamicContentAnchor"

    collision_specs = [
        ("COLLISION_V6_craft_table_01", [38.0, 0.72, 45.6], [5.8, 1.45, 2.65]),
        ("COLLISION_V6_craft_table_02", [46.0, 0.72, 45.6], [5.8, 1.45, 2.65]),
        ("COLLISION_V6_craft_table_03", [54.0, 0.72, 45.6], [5.8, 1.45, 2.65]),
        ("COLLISION_V6_craft_table_04", [62.0, 0.72, 45.6], [5.8, 1.45, 2.65]),
        ("COLLISION_V6_craft_table_05", [40.6, 0.66, 31.3], [8.0, 1.32, 2.15]),
        ("COLLISION_V6_craft_table_06", [50.8, 0.66, 31.3], [8.0, 1.32, 2.15]),
        ("COLLISION_V6_craft_table_07", [77.15, 1.15, 45.2], [1.65, 2.3, 27.4]),
        ("COLLISION_V6_craft_table_08", [51.0, 0.78, 58.25], [45.8, 1.56, 1.42]),
    ]
    for name, pos, size in collision_specs:
        collision = set_protocol_transform(name, pos, size=size)
        collision["collisionType"] = "box"
        collision["V35Role"] = "runtimeCollisionProxyHiddenByFrontend"

    set_protocol_transform("NAV_craft_entry", [23.8, 1.62, 43.4], yaw=1.05)
    set_protocol_transform("NAV_craft_return", [31.6, 1.62, 54.2], yaw=-1.25)


def add_floor_and_entry(mats, collection):
    add_box("V35_craft_atelier_stone_floor_unified_slab", [50.5, 0.034, 42.5], [58.0, 0.064, 38.2], mats["stone"], collection, bevel=0.012)
    add_box("V35_craft_entry_clear_axis_pale_stone_runner", [29.8, 0.092, 43.4], [13.2, 0.025, 7.2], mats["marble"], collection, bevel=0.004)
    add_box("V35_craft_entry_black_steel_side_threshold_west", [24.2, 2.55, 36.2], [0.22, 4.65, 0.52], mats["black"], collection, bevel=0.012)
    add_box("V35_craft_entry_black_steel_side_threshold_east", [24.2, 2.55, 50.6], [0.22, 4.65, 0.52], mats["black"], collection, bevel=0.012)
    add_box("V35_craft_entry_walnut_overhead_lintel", [24.2, 4.96, 43.4], [0.52, 0.28, 14.8], mats["wood"], collection, bevel=0.012)
    add_box("V35_craft_entry_frosted_direction_screen_flush", [24.0, 3.05, 43.4], [0.055, 1.48, 5.9], mats["screen"], collection, bevel=0.006)
    add_box("V35_craft_entry_low_warm_welcome_reveal", [24.0, 0.86, 43.4], [0.060, 0.060, 9.8], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    base.add_label("V35_craft_entry_zone_number_03", "03", [24.02, 3.72, 47.4], 0.58, mats["brass"], yaw=math.pi / 2, collection=collection)
    base.add_label("V35_craft_entry_zone_title_atelier", "CRAFT ATELIER", [24.02, 2.76, 43.4], 0.28, mats["brass"], yaw=math.pi / 2, collection=collection)

    for i, x in enumerate([28, 32, 36, 44, 52, 60, 68, 74], start=1):
        add_box(f"V35_craft_floor_black_expansion_joint_{i:02d}", [x, 0.125, 39.0], [0.035, 0.018, 12.6], mats["shadow"], collection, bevel=0.001)
    for i, z in enumerate([35.2, 39.4, 43.6, 47.8, 52.0], start=1):
        add_box(f"V35_craft_floor_brass_process_cross_datum_{i:02d}", [51.0, 0.142, z], [44.0, 0.018, 0.032], mats["brass"], collection, bevel=0.001)
    for i, (x, z) in enumerate([(30, 43.4), (36.4, 40.7), (44.8, 40.7), (53.2, 40.7), (61.6, 40.7), (69.6, 52.6)], start=1):
        add_box(f"V35_craft_brass_visitor_stop_marker_{i:02d}", [x, 0.168, z], [0.82, 0.024, 0.82], mats["brass"], collection, bevel=0.002)


def add_process_wall(mats, collection):
    add_box("V35_craft_north_workshop_plaster_wall_continuous_body", [51.0, 2.66, 60.42], [54.8, 5.32, 0.64], mats["plaster"], collection, bevel=0.018)
    add_box("V35_craft_north_wall_black_shadow_plinth", [51.0, 0.32, 60.05], [54.2, 0.26, 0.12], mats["shadow"], collection, bevel=0.004)
    add_box("V35_craft_north_wall_top_black_reveal", [51.0, 5.18, 60.02], [54.2, 0.12, 0.10], mats["shadow"], collection, bevel=0.003)
    add_box("V35_craft_north_wall_continuous_warm_graze_lens", [51.0, 0.91, 60.00], [48.0, 0.052, 0.040], mats["bright_wash"], collection, bevel=0.001, shadow=False)

    step_labels = ["SELECT", "PREP", "DRAFT", "TRANSFER", "CARVE", "PAINT", "FINISH", "ASSEMBLE"]
    for i, (x, label) in enumerate(zip([28.6, 35.0, 41.4, 47.8, 54.2, 60.6, 67.0, 73.4], step_labels), start=1):
        add_box(f"V35_craft_process_wall_black_case_frame_{i:02d}", [x, 2.62, 59.98], [5.35, 2.86, 0.18], mats["black"], collection, bevel=0.012)
        add_box(f"V35_craft_process_wall_frosted_dynamic_plane_{i:02d}", [x, 2.62, 59.86], [4.78, 2.38, 0.050], mats["screen"], collection, bevel=0.006)
        add_box(f"V35_craft_process_wall_top_warm_reading_slot_{i:02d}", [x, 3.91, 59.80], [4.25, 0.050, 0.038], mats["bright_wash"], collection, bevel=0.001, shadow=False)
        add_box(f"V35_craft_process_wall_bottom_caption_tray_{i:02d}", [x, 1.22, 59.76], [3.36, 0.095, 0.15], mats["paper"], collection, bevel=0.004)
        add_box(f"V35_craft_process_wall_brass_step_tick_{i:02d}", [x - 2.18, 1.22, 59.66], [0.18, 0.12, 0.045], mats["brass"], collection, bevel=0.001)
        base.add_label(f"V35_craft_process_wall_label_{i:02d}", label, [x, 1.02, 59.68], 0.145, mats["label"], yaw=math.pi, collection=collection)
        if i < 8:
            add_box(f"V35_craft_process_wall_black_vertical_joint_{i:02d}", [x + 3.20, 2.62, 59.74], [0.035, 3.08, 0.045], mats["shadow"], collection, bevel=0.001)

    for i, x in enumerate([31.8, 44.6, 57.4, 70.2], start=1):
        add_box(f"V35_craft_process_wall_translucent_hide_sample_shadow_{i:02d}", [x, 2.62, 59.68], [0.72, 1.20, 0.036], mats["leather"], collection, bevel=0.003)
        add_box(f"V35_craft_process_wall_black_puppet_registration_marks_{i:02d}", [x + 0.62, 2.70, 59.64], [0.24, 0.74, 0.028], mats["ink"], collection, bevel=0.002)


def add_workbench_island(mats, collection):
    add_box("V35_craft_central_workbench_long_walnut_mass", [50.0, 0.80, 45.6], [31.0, 1.18, 3.75], mats["wood"], collection, bevel=0.042)
    add_box("V35_craft_central_workbench_black_recessed_toe_shadow", [50.0, 0.22, 45.6], [30.2, 0.28, 3.26], mats["shadow"], collection, bevel=0.012)
    add_box("V35_craft_central_workbench_honed_stone_work_surface", [50.0, 1.43, 45.6], [30.2, 0.20, 3.38], mats["marble"], collection, bevel=0.022)
    add_box("V35_craft_central_workbench_low_glass_guard_north", [50.0, 1.93, 47.25], [29.0, 0.72, 0.085], mats["glass"], collection, bevel=0.008)
    add_box("V35_craft_central_workbench_low_glass_guard_south", [50.0, 1.93, 43.95], [29.0, 0.72, 0.085], mats["glass"], collection, bevel=0.008)
    add_box("V35_craft_central_workbench_brass_front_lip", [50.0, 1.58, 43.82], [30.4, 0.060, 0.060], mats["brass"], collection, bevel=0.002)
    add_box("V35_craft_central_workbench_warm_internal_light_line", [50.0, 1.68, 47.08], [28.6, 0.040, 0.042], mats["bright_wash"], collection, bevel=0.001, shadow=False)

    segment_x = [38.0, 46.0, 54.0, 62.0]
    for i, x in enumerate(segment_x, start=1):
        add_box(f"V35_craft_workbench_recessed_drawer_front_{i:02d}", [x, 0.88, 43.62], [6.2, 0.42, 0.085], mats["wood"], collection, bevel=0.006)
        add_box(f"V35_craft_workbench_black_drawer_shadow_gap_{i:02d}", [x, 1.10, 43.56], [5.6, 0.030, 0.030], mats["shadow"], collection, bevel=0.001)
        add_box(f"V35_craft_workbench_brass_drawer_pull_{i:02d}", [x, 1.08, 43.50], [1.05, 0.060, 0.040], mats["brass"], collection, bevel=0.002)
        add_box(f"V35_craft_workbench_cutting_mat_vellum_{i:02d}", [x - 1.05, 1.56, 45.82], [1.62, 0.036, 0.92], mats["vellum"], collection, bevel=0.003)
        add_box(f"V35_craft_workbench_hide_sheet_sample_{i:02d}", [x + 0.75, 1.59, 45.66], [1.16, 0.035, 0.72], mats["leather"], collection, bevel=0.004)
        add_box(f"V35_craft_workbench_accession_label_{i:02d}", [x + 2.05, 1.60, 44.62], [0.82, 0.035, 0.050], mats["label"], collection, bevel=0.001)
        add_box(f"V35_craft_workbench_knife_handle_{i:02d}", [x - 0.44, 1.63, 45.14], [0.46, 0.070, 0.105], mats["wood"], collection, bevel=0.008, yaw=0.10)
        add_box(f"V35_craft_workbench_knife_blade_{i:02d}", [x - 0.06, 1.635, 45.18], [0.48, 0.032, 0.056], mats["tool_steel"], collection, bevel=0.004, yaw=0.10)

    pigment_mats = [mats["pigment_red"], mats["pigment_blue"], mats["pigment_ochre"], mats["pigment_black"]]
    for i, x in enumerate([42.0, 50.0, 58.0], start=1):
        add_box(f"V35_craft_round_pigment_palette_black_tray_{i:02d}", [x, 1.615, 46.55], [0.96, 0.045, 0.62], mats["shadow"], collection, bevel=0.018)
        for j, pigment in enumerate(pigment_mats, start=1):
            dx = (-0.27, 0.27, -0.27, 0.27)[j - 1]
            dz = (-0.16, -0.16, 0.16, 0.16)[j - 1]
            base.add_cylinder(f"V35_craft_pigment_well_{i:02d}_{j:02d}", [x + dx, 1.655, 46.55 + dz], 0.105, 0.025, pigment, vertices=24, bevel=0.002, collection=collection)


def add_material_drawer_system(mats, collection):
    add_box("V35_craft_material_drawer_island_walnut_body", [44.8, 0.76, 31.3], [22.2, 1.12, 3.25], mats["wood"], collection, bevel=0.036)
    add_box("V35_craft_material_drawer_island_black_toe_shadow", [44.8, 0.20, 31.3], [21.4, 0.22, 2.72], mats["shadow"], collection, bevel=0.009)
    add_box("V35_craft_material_drawer_island_frosted_sample_lid", [44.8, 1.40, 31.3], [21.4, 0.14, 2.66], mats["glass"], collection, bevel=0.018)
    add_box("V35_craft_material_drawer_island_warm_lid_reveal", [44.8, 1.50, 32.64], [20.2, 0.035, 0.040], mats["bright_wash"], collection, bevel=0.001, shadow=False)

    positions = [
        (36.4, 34.2),
        (44.8, 34.2),
        (53.2, 34.2),
        (36.4, 28.2),
        (44.8, 28.2),
        (53.2, 28.2),
    ]
    for i, (x, z) in enumerate(positions, start=1):
        add_box(f"V35_craft_material_drawer_dynamic_carrier_frame_{i:02d}", [x, 1.82, z], [3.52, 1.44, 0.13], mats["black"], collection, bevel=0.008, yaw=math.pi * 0.92)
        add_box(f"V35_craft_material_drawer_frosted_content_plane_{i:02d}", [x, 1.82, z - 0.04], [3.08, 1.08, 0.040], mats["screen"], collection, bevel=0.004, yaw=math.pi * 0.92)
        add_box(f"V35_craft_material_drawer_brass_catalog_tick_{i:02d}", [x - 1.20, 1.18, z - 0.12], [0.18, 0.08, 0.050], mats["brass"], collection, bevel=0.001, yaw=math.pi * 0.92)

    for i, x in enumerate([34.2, 38.6, 43.0, 47.4, 51.8, 56.2], start=1):
        add_box(f"V35_craft_material_drawer_front_panel_{i:02d}", [x, 0.80, 29.42], [3.35, 0.42, 0.085], mats["wood"], collection, bevel=0.006)
        add_box(f"V35_craft_material_drawer_brass_pull_{i:02d}", [x, 0.91, 29.34], [0.82, 0.060, 0.040], mats["brass"], collection, bevel=0.002)


def add_tool_wall(mats, collection):
    add_box("V35_craft_east_tool_wall_walnut_backing_field", [78.35, 2.52, 45.0], [0.62, 4.78, 29.8], mats["wood"], collection, bevel=0.014)
    add_box("V35_craft_east_tool_wall_black_top_reveal", [78.02, 4.94, 45.0], [0.080, 0.080, 28.6], mats["shadow"], collection, bevel=0.002)
    add_box("V35_craft_east_tool_wall_low_warm_wash", [78.00, 0.88, 45.0], [0.045, 0.054, 27.6], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    for i, z in enumerate([33.2, 38.0, 42.8, 47.6, 52.4, 57.2], start=1):
        add_box(f"V35_craft_tool_wall_black_steel_vertical_panel_frame_{i:02d}", [77.96, 2.58, z], [0.082, 3.72, 3.68], mats["black"], collection, bevel=0.005)
        add_box(f"V35_craft_tool_wall_frosted_shadow_backing_{i:02d}", [77.91, 2.58, z], [0.038, 3.26, 3.12], mats["screen"], collection, bevel=0.004)
        add_box(f"V35_craft_tool_wall_brass_pinrail_upper_{i:02d}", [77.84, 3.50, z], [0.045, 0.055, 2.54], mats["brass"], collection, bevel=0.001)
        add_box(f"V35_craft_tool_wall_brass_pinrail_lower_{i:02d}", [77.84, 2.08, z], [0.045, 0.055, 2.54], mats["brass"], collection, bevel=0.001)
        for j, dz in enumerate([-0.92, -0.30, 0.32, 0.92], start=1):
            add_box(f"V35_craft_tool_wall_hanging_tool_handle_{i:02d}_{j:02d}", [77.78, 2.52, z + dz], [0.060, 0.74, 0.105], mats["wood"], collection, bevel=0.004)
            add_box(f"V35_craft_tool_wall_hanging_tool_blade_{i:02d}_{j:02d}", [77.74, 2.94, z + dz], [0.035, 0.34, 0.070], mats["tool_steel"], collection, bevel=0.003)
    add_box("V35_craft_east_tool_wall_projected_cyan_trace_glass", [77.72, 3.34, 47.6], [0.032, 1.18, 7.8], mats["cyan"], collection, bevel=0.004, shadow=False)
    add_box("V35_craft_east_tool_wall_cyan_scan_line_subtle", [77.68, 3.38, 47.6], [0.030, 0.035, 6.9], mats["cyan"], collection, bevel=0.001, shadow=False)


def add_ceiling_and_lighting(mats, collection, lights):
    add_box("V35_craft_ceiling_black_coffer_panel", [51.0, 5.48, 43.8], [52.0, 0.18, 34.0], mats["black"], collection, bevel=0.012)
    for i, z in enumerate([31.6, 36.0, 40.4, 44.8, 49.2, 53.6, 58.0], start=1):
        add_box(f"V35_craft_ceiling_walnut_linear_baffle_{i:02d}", [51.0, 5.18, z], [49.0, 0.18, 0.22], mats["wood"], collection, bevel=0.006)
    for i, x in enumerate([32.0, 42.0, 52.0, 62.0, 72.0], start=1):
        add_box(f"V35_craft_ceiling_black_track_rail_north_{i:02d}", [x, 5.02, 55.8], [5.2, 0.070, 0.110], mats["black"], collection, bevel=0.002)
        add_box(f"V35_craft_ceiling_black_track_rail_south_{i:02d}", [x, 5.02, 37.8], [5.2, 0.070, 0.110], mats["black"], collection, bevel=0.002)
        for j, z in enumerate([55.8, 37.8], start=1):
            add_box(f"V35_craft_track_spot_black_can_{i:02d}_{j:02d}", [x - 1.35, 4.82, z], [0.34, 0.28, 0.34], mats["black"], collection, bevel=0.018)
            base.add_cylinder(f"V35_craft_track_spot_warm_lens_{i:02d}_{j:02d}", [x - 1.35, 4.64, z], 0.132, 0.038, mats["bright_wash"], vertices=28, bevel=0.002, collection=collection)
    for i, (x, z) in enumerate([(33.0, 51.6), (48.0, 51.6), (63.0, 51.6), (40.5, 36.2), (55.5, 36.2)], start=1):
        add_box(f"V35_craft_square_lantern_diffuser_{i:02d}", [x, 4.66, z], [0.72, 0.52, 0.72], mats["bright_wash"], collection, bevel=0.026, shadow=False)
        add_box(f"V35_craft_square_lantern_black_cap_{i:02d}", [x, 4.98, z], [0.82, 0.12, 0.82], mats["black"], collection, bevel=0.006)

    add_area_light("V35_render_craft_wall_process_even_wash", [50.5, 5.2, 54.8], [51.0, 2.0, 59.6], 540, 17.0, lights)
    add_area_light("V35_render_craft_workbench_open_hours_fill", [50.0, 4.8, 42.4], [50.0, 1.2, 45.5], 420, 13.0, lights)
    add_area_light("V35_render_craft_entry_clear_route_fill", [31.0, 4.6, 43.5], [24.0, 1.1, 43.5], 260, 9.0, lights)


def add_v35_craft_layer():
    mats = build_v35_mats()
    collection = create_collection("V35 craft atelier high-fidelity exhibition system")
    lights = v34.get_named_collection("render-only lighting")
    add_floor_and_entry(mats, collection)
    add_process_wall(mats, collection)
    add_workbench_island(mats, collection)
    add_material_drawer_system(mats, collection)
    add_tool_wall(mats, collection)
    add_ceiling_and_lighting(mats, collection, lights)


def build_scene(render=False):
    print("V35 open V34 source blend", flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    print("V35 rename scene", flush=True)
    v28.rename_scene_version(previous="V34", current="V35")
    print("V35 keep open-hours render/readability settings", flush=True)
    v30.set_open_hours_render_settings()
    v30.tune_open_hours_material_readability()
    print("V35 remove old craft exhibit rows", flush=True)
    remove_legacy_craft_geometry()
    print("V35 reframe craft protocol anchors/collisions", flush=True)
    reframe_craft_protocol()
    print("V35 build craft atelier system", flush=True)
    add_v35_craft_layer()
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
        "roofcut": base.add_render_camera("V35_camera_roofcut_craft_atelier_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": base.add_render_camera("V35_camera_entry_bright_clear_spine", [0, 1.72, 63.2], [0, 2.55, 24], lens=24),
        "forum": base.add_render_camera("V35_camera_forum_open_shadow_theatre", [7.6, 1.95, 17.0], [0, 2.62, -7.4], lens=26),
        "craft": base.add_render_camera("V35_camera_craft_atelier_clear_entry_and_wall", [27.0, 1.78, 42.4], [58.0, 2.45, 53.4], lens=22),
    }

    original = hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    original.update(
        hide_objects_for_roofcut(
            [
                "v35_craft_ceiling",
                "v35_craft_track",
                "v35_craft_square_lantern",
            ]
        )
    )
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v35-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        restore_hide_render(original)

    for key in ("entry", "forum", "craft"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v35-full-gallery-{key}.png")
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
    print("V35 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v35-full-gallery-craft.png'}")


if __name__ == "__main__":
    main()
