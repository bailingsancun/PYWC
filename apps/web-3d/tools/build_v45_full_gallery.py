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
import build_v37_full_gallery as v37
import build_v42_full_gallery as v42
import build_v44_full_gallery as v44


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v44-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v45-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v45-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"
DEBUG_LOG_PATH = SHOT_DIR / "v45-build-debug.log"

PROTECTED_PREFIXES = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")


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
    return v44.mat_once(name, color, roughness, metallic, alpha, emission, emission_strength)


def material_by_tokens(*tokens, required=True):
    return v44.material_by_tokens(*tokens, required=required)


def add_box(name, pos, size, material, collection, bevel=0.0, yaw=0.0, shadow=True):
    return v44.add_box(name, pos, size, material, collection, bevel=bevel, yaw=yaw, shadow=shadow)


def add_cylinder(name, pos, radius, height, material, vertices=48, bevel=0.0, collection=None):
    return v44.add_cylinder(name, pos, radius, height, material, vertices=vertices, bevel=bevel, collection=collection)


def add_label(name, text, pos, size, material, yaw=0.0, collection=None, align="CENTER"):
    return v44.add_label(name, text, pos, size, material, yaw=yaw, collection=collection, align=align)


def add_area_light(name, pos, target, energy, size, collection):
    return v44.add_area_light(name, pos, target, energy, size, collection)


def safe_remove_object(obj):
    if obj.name.startswith(PROTECTED_PREFIXES):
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


def build_v45_mats():
    mats = v42.build_v42_mats()
    mats.update(
        {
            "stone": material_by_tokens("polyhaven", "grey_tiles", required=False)
            or material_by_tokens("gallery stone", required=False)
            or mats["stone"],
            "plaster": material_by_tokens("polyhaven", "plastered_wall_04", required=False)
            or material_by_tokens("warm ivory plaster", required=False)
            or mats["plaster"],
            "wood": material_by_tokens("polyhaven", "wood_floor", required=False)
            or material_by_tokens("smoked walnut", required=False)
            or mats["wood"],
            "marble": material_by_tokens("polyhaven", "marble_01", required=False)
            or material_by_tokens("honed stone", required=False)
            or mats["marble"],
            "black": material_by_tokens("satin readable black steel", required=False) or mats["black"],
            "shadow": material_by_tokens("black recessed architectural reveal", required=False) or mats["shadow"],
            "brass": material_by_tokens("brushed brass", required=False) or mats["brass"],
            "glass": material_by_tokens("low iron case glass", required=False)
            or material_by_tokens("frosted museum glass", required=False)
            or mats["glass"],
            "craft_glass": mat_once(
                "V45 warm low-iron segmented craft case glass",
                (0.96, 0.93, 0.84, 0.18),
                roughness=0.18,
                alpha=0.18,
            ),
            "screen": material_by_tokens("translucent shadow screen", required=False) or mats["screen"],
            "vellum": material_by_tokens("warm vellum curatorial panel", required=False)
            or mat_once("V45 warm vellum craft sample panel material", (0.86, 0.78, 0.61, 0.72), roughness=0.72, alpha=0.72),
            "paper": material_by_tokens("archive warm paper", required=False)
            or mat_once("V45 warm archive paper label material", (0.82, 0.76, 0.64, 1), roughness=0.86),
            "label": material_by_tokens("warm etched label", required=False)
            or mat_once("V45 warm etched brass label strip material", (0.78, 0.68, 0.50, 1), roughness=0.72),
            "ink": material_by_tokens("matte ink puppet", required=False)
            or material_by_tokens("softened ink", required=False)
            or mat_once("V45 softened black ink craft silhouette material", (0.020, 0.017, 0.014, 1), roughness=0.86),
            "ceiling": mat_once("V45 sealed graphite acoustic craft ceiling material", (0.034, 0.031, 0.027, 1), roughness=0.88),
            "ceiling_panel": mat_once("V45 warm graphite craft recessed service panel", (0.146, 0.132, 0.106, 1), roughness=0.82),
            "warm_linen": mat_once("V45 warm linen craft cabinet backing material", (0.78, 0.70, 0.56, 1), roughness=0.86),
            "tool_steel": mat_once("V45 satin honed craft tool steel", (0.52, 0.52, 0.49, 1), roughness=0.34, metallic=0.82),
            "leather": mat_once("V45 translucent warm shadow leather sample", (0.68, 0.36, 0.18, 0.64), roughness=0.58, alpha=0.64),
            "rubber": mat_once("V45 black conservation rubber gasket material", (0.010, 0.009, 0.008, 1), roughness=0.72),
            "pigment_red": mat_once("V45 quiet cinnabar pigment well material", (0.62, 0.08, 0.035, 1), roughness=0.44),
            "pigment_blue": mat_once("V45 mineral blue pigment well material", (0.06, 0.27, 0.54, 1), roughness=0.46),
            "pigment_ochre": mat_once("V45 warm ochre pigment well material", (0.76, 0.47, 0.13, 1), roughness=0.48),
            "pigment_black": mat_once("V45 ink black pigment well material", (0.014, 0.012, 0.010, 1), roughness=0.52),
            "bright_wash": mat_once(
                "V45 brighter warm high-CRI craft museum wash diffuser",
                (1.0, 0.88, 0.62, 0.90),
                roughness=0.30,
                alpha=0.90,
                emission=(1.0, 0.76, 0.42, 1),
                emission_strength=6.8,
            ),
            "soft_wash": mat_once(
                "V45 soft ivory craft wall-wash glow veil",
                (1.0, 0.92, 0.74, 0.50),
                roughness=0.40,
                alpha=0.50,
                emission=(1.0, 0.79, 0.48, 1),
                emission_strength=2.3,
            ),
            "brass_glow": mat_once(
                "V45 warm brass craft concealed glow line material",
                (1.0, 0.70, 0.34, 0.76),
                roughness=0.28,
                alpha=0.76,
                emission=(1.0, 0.58, 0.24, 1),
                emission_strength=2.9,
            ),
            "cyan_edge": mat_once(
                "V45 restrained cyan craft runtime media edge material",
                (0.08, 0.50, 0.58, 0.22),
                roughness=0.32,
                alpha=0.22,
                emission=(0.05, 0.40, 0.48, 1),
                emission_strength=0.42,
            ),
        }
    )
    return mats


def tune_v45_readability(mats):
    scene = bpy.context.scene
    scene.view_settings.exposure = 1.05
    scene.view_settings.gamma = 1.0
    if scene.world:
        scene.world.color = (0.190, 0.168, 0.130)

    v37.set_principled(mats["stone"], base_color=(0.74, 0.72, 0.66, 1), roughness=0.78)
    v37.set_principled(mats["plaster"], base_color=(0.970, 0.932, 0.845, 1), roughness=0.84)
    v37.set_principled(mats["wood"], base_color=(0.35, 0.215, 0.125, 1), roughness=0.58)
    v37.set_principled(mats["marble"], base_color=(0.82, 0.78, 0.69, 1), roughness=0.62)
    v37.set_principled(mats["glass"], base_color=(0.96, 0.93, 0.84, 0.20), alpha=0.20, roughness=0.14)
    v37.set_principled(mats["craft_glass"], base_color=(0.96, 0.93, 0.84, 0.18), alpha=0.18, roughness=0.18)
    v37.set_principled(mats["screen"], base_color=(1.0, 0.94, 0.78, 0.58), alpha=0.58, emission_strength=0.70)
    v37.set_principled(mats["bright_wash"], base_color=(1.0, 0.88, 0.62, 0.90), alpha=0.90, emission_strength=6.8)


def remove_old_craft_visual_system():
    removed = []
    for obj in list(bpy.data.objects):
        if obj.name.startswith(PROTECTED_PREFIXES):
            continue
        lower = obj.name.lower()
        is_craft_visual = "_craft_" in lower or lower.startswith("v45_craft") or "craft atelier" in lower
        is_craft_light = obj.type == "LIGHT" and "craft" in lower
        if is_craft_visual or is_craft_light:
            removed.append(obj.name)
            safe_remove_object(obj)
    debug_log(f"V45 removed old craft visible system: {len(removed)}")
    return removed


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


def reframe_v45_craft_protocol():
    step_specs = [
        ("select", [28.6, 2.58, 59.72]),
        ("prep", [35.0, 2.58, 59.72]),
        ("draft", [41.4, 2.58, 59.72]),
        ("transfer", [47.8, 2.58, 59.72]),
        ("carve", [54.2, 2.58, 59.72]),
        ("paint", [60.6, 2.58, 59.72]),
        ("finish", [67.0, 2.58, 59.72]),
        ("assemble", [73.4, 2.58, 59.72]),
    ]
    for index, (step, pos) in enumerate(step_specs, start=1):
        anchor = set_protocol_transform(f"ANCHOR_craft_step_{step}_001", pos, yaw=math.pi)
        anchor["slotIndex"] = index
        anchor["zoneId"] = "craft"
        anchor["slotType"] = "image-panel"
        anchor["V45Role"] = "backendDynamicContentAnchor"

    material_specs = [
        [36.4, 1.82, 34.2],
        [44.8, 1.82, 34.2],
        [53.2, 1.82, 34.2],
        [36.4, 1.82, 28.2],
        [44.8, 1.82, 28.2],
        [53.2, 1.82, 28.2],
    ]
    for index, pos in enumerate(material_specs, start=1):
        anchor = set_protocol_transform(f"ANCHOR_craft_material_{index:03d}", pos, yaw=math.pi * 0.92)
        anchor["slotIndex"] = index
        anchor["zoneId"] = "craft"
        anchor["slotType"] = "image-panel"
        anchor["V45Role"] = "backendDynamicContentAnchor"

    collision_specs = [
        ("COLLISION_V6_craft_table_01", [37.6, 0.70, 45.45], [4.8, 1.40, 2.35]),
        ("COLLISION_V6_craft_table_02", [47.8, 0.70, 45.45], [4.8, 1.40, 2.35]),
        ("COLLISION_V6_craft_table_03", [58.0, 0.70, 45.45], [4.8, 1.40, 2.35]),
        ("COLLISION_V6_craft_table_04", [68.2, 0.70, 45.45], [4.8, 1.40, 2.35]),
        ("COLLISION_V6_craft_table_05", [39.8, 0.66, 31.3], [7.2, 1.32, 2.05]),
        ("COLLISION_V6_craft_table_06", [50.8, 0.66, 31.3], [7.2, 1.32, 2.05]),
        ("COLLISION_V6_craft_table_07", [77.15, 1.15, 45.2], [1.65, 2.30, 27.4]),
        ("COLLISION_V6_craft_table_08", [51.0, 0.78, 58.25], [45.8, 1.56, 1.42]),
    ]
    for name, pos, size in collision_specs:
        collision = set_protocol_transform(name, pos, size=size)
        collision["collisionType"] = "box"
        collision["V45Role"] = "runtimeCollisionProxyHiddenByFrontend"

    set_protocol_transform("NAV_craft_entry", [23.8, 1.62, 43.4], yaw=1.05)
    set_protocol_transform("NAV_craft_return", [31.6, 1.62, 54.2], yaw=-1.25)
    debug_log("V45 reframed craft anchors, nav points, and collision proxies")


def add_craft_floor_entry_and_edges(mats, collection):
    add_box("V45_craft_atelier_single_honed_stone_floor_plate", [50.5, 0.038, 42.5], [58.4, 0.074, 38.6], mats["stone"], collection, bevel=0.014, shadow=False)
    add_box("V45_craft_entry_clear_pale_stone_visitor_runway", [31.4, 0.102, 43.4], [16.0, 0.026, 7.8], mats["marble"], collection, bevel=0.004, shadow=False)
    add_box("V45_craft_entry_center_brass_axis_rule", [31.4, 0.136, 43.4], [15.2, 0.018, 0.046], mats["brass"], collection, bevel=0.001, shadow=False)

    for side, z in (("south", 35.8), ("north", 51.0)):
        add_box(f"V45_craft_entry_{side}_black_steel_portal_jamb", [24.18, 2.70, z], [0.22, 4.86, 0.58], mats["black"], collection, bevel=0.012)
        add_box(f"V45_craft_entry_{side}_inner_brass_shadow_line", [24.04, 2.70, z], [0.045, 4.18, 0.050], mats["brass"], collection, bevel=0.001)
    add_box("V45_craft_entry_walnut_thick_overhead_lintel", [24.2, 5.14, 43.4], [0.62, 0.32, 15.8], mats["wood"], collection, bevel=0.014)
    add_box("V45_craft_entry_frosted_zone_marker_screen", [24.0, 3.12, 43.4], [0.055, 1.60, 6.2], mats["screen"], collection, bevel=0.006, shadow=False)
    add_box("V45_craft_entry_low_warm_welcome_graze", [23.96, 0.92, 43.4], [0.060, 0.064, 10.8], mats["brass_glow"], collection, bevel=0.001, shadow=False)
    add_label("V45_craft_entry_zone_number_03", "03", [24.02, 3.82, 47.8], 0.58, mats["brass"], yaw=math.pi / 2, collection=collection)
    add_label("V45_craft_entry_zone_title_atelier", "CRAFT ATELIER", [24.02, 2.76, 43.4], 0.28, mats["brass"], yaw=math.pi / 2, collection=collection)

    for i, x in enumerate([28, 34, 40, 46, 52, 58, 64, 70, 76], start=1):
        add_box(f"V45_craft_floor_precise_black_expansion_joint_{i:02d}", [x, 0.142, 39.0], [0.034, 0.018, 12.8], mats["shadow"], collection, bevel=0.001, shadow=False)
    for i, z in enumerate([35.2, 39.4, 43.6, 47.8, 52.0], start=1):
        add_box(f"V45_craft_floor_brass_process_cross_datum_{i:02d}", [51.0, 0.158, z], [44.0, 0.018, 0.032], mats["brass"], collection, bevel=0.001, shadow=False)
    for i, (x, z) in enumerate([(30.5, 43.4), (37.6, 42.0), (47.8, 42.0), (58.0, 42.0), (68.2, 42.0), (70.8, 52.8)], start=1):
        add_box(f"V45_craft_brass_visitor_stop_marker_{i:02d}", [x, 0.180, z], [0.84, 0.024, 0.84], mats["brass"], collection, bevel=0.002, shadow=False)

    for side, z in (("south", 26.05), ("north", 61.15)):
        add_box(f"V45_craft_{side}_continuous_low_black_shadow_base", [51.0, 0.36, z], [54.8, 0.30, 0.20], mats["shadow"], collection, bevel=0.004)
        add_box(f"V45_craft_{side}_low_warm_boundary_wall_wash", [51.0, 0.92, z], [48.0, 0.052, 0.042], mats["brass_glow"], collection, bevel=0.001, shadow=False)


def add_craft_process_wallcases(mats, collection):
    add_box("V45_craft_north_process_plaster_wall_single_clean_plane", [51.0, 2.78, 60.48], [55.0, 5.34, 0.66], mats["plaster"], collection, bevel=0.018)
    add_box("V45_craft_north_wall_black_recessed_plinth", [51.0, 0.34, 60.08], [54.2, 0.28, 0.14], mats["shadow"], collection, bevel=0.004)
    add_box("V45_craft_north_wall_top_black_service_reveal", [51.0, 5.34, 60.04], [54.2, 0.13, 0.11], mats["shadow"], collection, bevel=0.003)
    add_box("V45_craft_north_wall_continuous_warm_wallcase_graze", [51.0, 0.98, 60.00], [48.4, 0.056, 0.042], mats["bright_wash"], collection, bevel=0.001, shadow=False)

    labels = ["SELECT", "PREP", "DRAFT", "TRANSFER", "CARVE", "PAINT", "FINISH", "ASSEMBLE"]
    xs = [28.6, 35.0, 41.4, 47.8, 54.2, 60.6, 67.0, 73.4]
    for i, (x, label) in enumerate(zip(xs, labels), start=1):
        add_box(f"V45_craft_process_wallcase_black_steel_outer_frame_{i:02d}", [x, 2.70, 59.98], [5.42, 3.08, 0.20], mats["black"], collection, bevel=0.012)
        add_box(f"V45_craft_process_wallcase_warm_linen_backing_{i:02d}", [x, 2.70, 59.86], [4.96, 2.62, 0.054], mats["warm_linen"], collection, bevel=0.004)
        add_box(f"V45_craft_process_wallcase_frosted_dynamic_content_plane_{i:02d}", [x, 2.83, 59.78], [4.52, 2.20, 0.040], mats["screen"], collection, bevel=0.005, shadow=False)
        add_box(f"V45_craft_process_wallcase_top_warm_reading_slot_{i:02d}", [x, 4.13, 59.72], [4.28, 0.050, 0.038], mats["bright_wash"], collection, bevel=0.001, shadow=False)
        add_box(f"V45_craft_process_wallcase_bottom_caption_rail_{i:02d}", [x, 1.22, 59.72], [3.52, 0.100, 0.16], mats["paper"], collection, bevel=0.004)
        add_box(f"V45_craft_process_wallcase_brass_step_tick_{i:02d}", [x - 2.12, 1.22, 59.62], [0.18, 0.12, 0.045], mats["brass"], collection, bevel=0.001)
        add_label(f"V45_craft_process_wallcase_label_{i:02d}", label, [x, 1.02, 59.64], 0.142, mats["label"], yaw=math.pi, collection=collection)
        if i < len(xs):
            add_box(f"V45_craft_process_wallcase_precise_vertical_shadow_joint_{i:02d}", [x + 3.20, 2.70, 59.70], [0.035, 3.26, 0.045], mats["shadow"], collection, bevel=0.001)

    for i, x in enumerate([31.8, 44.6, 57.4, 70.2], start=1):
        add_box(f"V45_craft_process_wall_translucent_hide_shadow_sample_{i:02d}", [x, 2.68, 59.65], [0.70, 1.18, 0.036], mats["leather"], collection, bevel=0.003, shadow=False)
        add_box(f"V45_craft_process_wall_ink_registration_mark_{i:02d}", [x + 0.62, 2.78, 59.61], [0.22, 0.72, 0.026], mats["ink"], collection, bevel=0.002)
        add_box(f"V45_craft_process_wall_tiny_brass_hinge_pin_{i:02d}_a", [x - 0.46, 3.31, 59.59], [0.044, 0.044, 0.025], mats["brass"], collection, bevel=0.001)
        add_box(f"V45_craft_process_wall_tiny_brass_hinge_pin_{i:02d}_b", [x - 0.46, 2.04, 59.59], [0.044, 0.044, 0.025], mats["brass"], collection, bevel=0.001)


def add_craft_modular_work_islands(mats, collection):
    island_specs = [
        (1, 37.6, "SELECT"),
        (2, 47.8, "CARVE"),
        (3, 58.0, "PAINT"),
        (4, 68.2, "ASSEMBLE"),
    ]
    pigment_mats = [mats["pigment_red"], mats["pigment_blue"], mats["pigment_ochre"], mats["pigment_black"]]
    for index, x, label in island_specs:
        prefix = f"V45_craft_modular_work_island_{index:02d}"
        add_box(f"{prefix}_black_recessed_toe_shadow", [x, 0.24, 45.45], [4.70, 0.28, 2.60], mats["shadow"], collection, bevel=0.012)
        add_box(f"{prefix}_smoked_walnut_drawer_body", [x, 0.82, 45.45], [4.92, 1.12, 2.86], mats["wood"], collection, bevel=0.036)
        add_box(f"{prefix}_honed_stone_work_surface", [x, 1.44, 45.45], [4.78, 0.20, 2.70], mats["marble"], collection, bevel=0.020)
        for guard, z in (("north", 46.76), ("south", 44.14)):
            for segment, dx in (("left", -1.42), ("right", 1.42)):
                add_box(
                    f"{prefix}_low_segmented_warm_glass_guard_{guard}_{segment}",
                    [x + dx, 1.76, z],
                    [1.12, 0.34, 0.062],
                    mats["craft_glass"],
                    collection,
                    bevel=0.005,
                    shadow=False,
                )
        for guard, z in (("north", 46.76), ("south", 44.14)):
            add_box(f"{prefix}_thin_brass_case_edge_{guard}", [x, 1.57, z], [4.20, 0.034, 0.034], mats["brass"], collection, bevel=0.001, shadow=False)
        add_box(f"{prefix}_front_brass_lip", [x, 1.58, 44.02], [4.52, 0.058, 0.054], mats["brass"], collection, bevel=0.001)
        add_box(f"{prefix}_rear_warm_internal_case_light", [x, 1.68, 46.68], [4.26, 0.038, 0.040], mats["brass_glow"], collection, bevel=0.001, shadow=False)
        add_box(f"{prefix}_warm_paper_title_tag", [x, 1.61, 44.48], [1.22, 0.032, 0.048], mats["paper"], collection, bevel=0.001, shadow=False)
        add_label(f"{prefix}_etched_process_label", label, [x, 1.66, 44.40], 0.080, mats["label"], yaw=0.0, collection=collection)

        for drawer, dx in enumerate([-1.25, 0.0, 1.25], start=1):
            add_box(f"{prefix}_drawer_front_{drawer:02d}", [x + dx, 0.90, 43.95], [1.08, 0.40, 0.078], mats["wood"], collection, bevel=0.006)
            add_box(f"{prefix}_drawer_black_reveal_{drawer:02d}", [x + dx, 1.10, 43.90], [0.88, 0.026, 0.026], mats["shadow"], collection, bevel=0.001)
            add_box(f"{prefix}_brass_drawer_pull_{drawer:02d}", [x + dx, 1.07, 43.84], [0.46, 0.052, 0.034], mats["brass"], collection, bevel=0.001)

        add_box(f"{prefix}_vellum_cutting_mat", [x - 1.02, 1.58, 45.40], [1.20, 0.036, 0.78], mats["vellum"], collection, bevel=0.003, shadow=False)
        add_box(f"{prefix}_warm_hide_sheet_sample", [x + 0.72, 1.60, 45.65], [1.04, 0.034, 0.72], mats["leather"], collection, bevel=0.004, shadow=False)
        add_box(f"{prefix}_knife_walnut_handle", [x - 0.35, 1.64, 45.08], [0.42, 0.070, 0.105], mats["wood"], collection, bevel=0.006, yaw=0.12)
        add_box(f"{prefix}_knife_satin_steel_blade", [x + 0.02, 1.648, 45.12], [0.46, 0.030, 0.052], mats["tool_steel"], collection, bevel=0.003, yaw=0.12)
        add_box(f"{prefix}_black_pigment_palette_tray", [x + 1.32, 1.62, 46.20], [0.80, 0.044, 0.56], mats["shadow"], collection, bevel=0.014)
        for j, pigment in enumerate(pigment_mats, start=1):
            dx = (-0.22, 0.22, -0.22, 0.22)[j - 1]
            dz = (-0.14, -0.14, 0.14, 0.14)[j - 1]
            add_cylinder(f"{prefix}_round_pigment_well_{j:02d}", [x + 1.32 + dx, 1.66, 46.20 + dz], 0.085, 0.024, pigment, vertices=24, bevel=0.002, collection=collection)

        for pin, (dx, dz) in enumerate([(-1.92, -1.02), (1.92, -1.02), (-1.92, 1.02), (1.92, 1.02)], start=1):
            add_cylinder(f"{prefix}_tiny_brass_counter_pin_{pin:02d}", [x + dx, 1.565, 45.45 + dz], 0.035, 0.018, mats["brass"], vertices=16, bevel=0.001, collection=collection)


def add_craft_material_archive(mats, collection):
    add_box("V45_craft_material_archive_walnut_low_cabinet_body", [44.8, 0.78, 31.3], [22.8, 1.14, 3.34], mats["wood"], collection, bevel=0.038)
    add_box("V45_craft_material_archive_black_recessed_toe_shadow", [44.8, 0.22, 31.3], [21.8, 0.24, 2.76], mats["shadow"], collection, bevel=0.010)
    add_box("V45_craft_material_archive_warm_low_iron_sample_lid", [44.8, 1.43, 31.3], [21.6, 0.14, 2.70], mats["craft_glass"], collection, bevel=0.018, shadow=False)
    add_box("V45_craft_material_archive_warm_lid_reveal", [44.8, 1.54, 32.66], [20.4, 0.036, 0.040], mats["brass_glow"], collection, bevel=0.001, shadow=False)
    add_box("V45_craft_material_archive_recessed_brass_name_rail", [44.8, 1.42, 29.72], [20.6, 0.046, 0.048], mats["brass"], collection, bevel=0.001)
    add_label("V45_craft_material_archive_label", "MATERIAL ARCHIVE", [44.8, 1.52, 29.56], 0.115, mats["label"], collection=collection)

    panel_positions = [
        (36.4, 34.2),
        (44.8, 34.2),
        (53.2, 34.2),
        (36.4, 28.2),
        (44.8, 28.2),
        (53.2, 28.2),
    ]
    for i, (x, z) in enumerate(panel_positions, start=1):
        add_box(f"V45_craft_material_archive_dynamic_black_frame_{i:02d}", [x, 1.82, z], [3.52, 1.44, 0.13], mats["black"], collection, bevel=0.008, yaw=math.pi * 0.92)
        add_box(f"V45_craft_material_archive_frosted_backend_plane_{i:02d}", [x, 1.82, z - 0.04], [3.08, 1.08, 0.040], mats["screen"], collection, bevel=0.004, yaw=math.pi * 0.92, shadow=False)
        add_box(f"V45_craft_material_archive_brass_catalog_tick_{i:02d}", [x - 1.20, 1.18, z - 0.12], [0.18, 0.08, 0.050], mats["brass"], collection, bevel=0.001, yaw=math.pi * 0.92)

    for i, x in enumerate([34.0, 38.4, 42.8, 47.2, 51.6, 56.0], start=1):
        add_box(f"V45_craft_material_archive_front_drawer_panel_{i:02d}", [x, 0.82, 29.42], [3.28, 0.42, 0.082], mats["wood"], collection, bevel=0.006)
        add_box(f"V45_craft_material_archive_black_drawer_gap_{i:02d}", [x, 1.03, 29.36], [2.80, 0.028, 0.028], mats["shadow"], collection, bevel=0.001)
        add_box(f"V45_craft_material_archive_brass_pull_{i:02d}", [x, 0.94, 29.31], [0.80, 0.058, 0.038], mats["brass"], collection, bevel=0.001)

    sample_specs = [
        (36.2, 31.65, mats["leather"]),
        (39.8, 31.05, mats["vellum"]),
        (43.4, 31.58, mats["paper"]),
        (48.8, 31.10, mats["leather"]),
        (52.2, 31.68, mats["vellum"]),
    ]
    for i, (x, z, mat) in enumerate(sample_specs, start=1):
        add_box(f"V45_craft_material_archive_visible_flat_sample_{i:02d}", [x, 1.565, z], [1.18, 0.030, 0.72], mat, collection, bevel=0.003, yaw=0.08 * (-1) ** i, shadow=False)


def add_craft_tool_wall(mats, collection):
    add_box("V45_craft_east_tool_wall_walnut_backing_field", [78.35, 2.60, 45.0], [0.64, 4.92, 29.8], mats["wood"], collection, bevel=0.014)
    add_box("V45_craft_east_tool_wall_black_recessed_shadow_behind", [78.02, 2.60, 45.0], [0.090, 4.48, 28.8], mats["shadow"], collection, bevel=0.003)
    add_box("V45_craft_east_tool_wall_low_warm_wash_lens", [77.98, 0.92, 45.0], [0.045, 0.056, 27.8], mats["brass_glow"], collection, bevel=0.001, shadow=False)
    add_label("V45_craft_tool_wall_vertical_label", "TOOLS", [77.78, 4.35, 32.2], 0.16, mats["label"], yaw=-math.pi / 2, collection=collection)

    for i, z in enumerate([33.2, 38.0, 42.8, 47.6, 52.4, 57.2], start=1):
        add_box(f"V45_craft_tool_wall_black_steel_panel_frame_{i:02d}", [77.94, 2.64, z], [0.084, 3.80, 3.70], mats["black"], collection, bevel=0.005)
        add_box(f"V45_craft_tool_wall_warm_linen_shadow_backing_{i:02d}", [77.89, 2.64, z], [0.040, 3.28, 3.14], mats["warm_linen"], collection, bevel=0.004)
        add_box(f"V45_craft_tool_wall_upper_brass_pinrail_{i:02d}", [77.83, 3.58, z], [0.045, 0.055, 2.56], mats["brass"], collection, bevel=0.001)
        add_box(f"V45_craft_tool_wall_lower_brass_pinrail_{i:02d}", [77.83, 2.12, z], [0.045, 0.055, 2.56], mats["brass"], collection, bevel=0.001)
        for j, dz in enumerate([-1.05, -0.38, 0.34, 1.02], start=1):
            add_box(f"V45_craft_tool_wall_hanging_walnut_handle_{i:02d}_{j:02d}", [77.76, 2.55, z + dz], [0.060, 0.74, 0.105], mats["wood"], collection, bevel=0.004)
            add_box(f"V45_craft_tool_wall_hanging_steel_blade_{i:02d}_{j:02d}", [77.72, 2.96, z + dz], [0.034, 0.34, 0.070], mats["tool_steel"], collection, bevel=0.003)
            add_cylinder(f"V45_craft_tool_wall_tiny_brass_pin_{i:02d}_{j:02d}", [77.70, 3.22, z + dz], 0.030, 0.018, mats["brass"], vertices=14, bevel=0.001, collection=collection)

    add_box("V45_craft_tool_wall_subtle_projected_cyan_trace_glass", [77.70, 3.40, 47.6], [0.032, 1.10, 7.4], mats["cyan_edge"], collection, bevel=0.004, shadow=False)
    add_box("V45_craft_tool_wall_tiny_cyan_sync_line", [77.66, 3.42, 47.6], [0.030, 0.034, 6.4], mats["cyan_edge"], collection, bevel=0.001, shadow=False)


def add_craft_ceiling_and_lighting(mats, collection):
    lights = v42.v34.get_named_collection("render-only lighting")
    add_box("V45_craft_ceiling_sealed_graphite_full_lid", [51.0, 5.72, 43.8], [53.4, 0.22, 35.2], mats["ceiling"], collection, bevel=0.014)
    add_box("V45_craft_ceiling_recessed_warm_service_field", [51.0, 5.54, 43.8], [47.6, 0.060, 30.6], mats["ceiling_panel"], collection, bevel=0.006)

    for i, z in enumerate([31.2, 35.4, 39.6, 43.8, 48.0, 52.2, 56.4], start=1):
        add_box(f"V45_craft_ceiling_walnut_linear_baffle_{i:02d}", [51.0, 5.30, z], [49.4, 0.18, 0.22], mats["wood"], collection, bevel=0.006)
        add_box(f"V45_craft_ceiling_warm_slot_between_baffles_{i:02d}", [51.0, 5.12, z + 1.95], [37.0, 0.034, 0.036], mats["bright_wash"], collection, bevel=0.001, shadow=False)

    for i, x in enumerate([31.8, 41.6, 51.4, 61.2, 71.0], start=1):
        for row, z in (("north", 55.8), ("south", 37.8)):
            add_box(f"V45_craft_ceiling_black_track_rail_{row}_{i:02d}", [x, 5.04, z], [5.2, 0.072, 0.112], mats["black"], collection, bevel=0.002)
            add_box(f"V45_craft_track_spot_black_can_{row}_{i:02d}", [x - 1.28, 4.82, z], [0.34, 0.28, 0.34], mats["black"], collection, bevel=0.018)
            add_cylinder(f"V45_craft_track_spot_warm_lens_{row}_{i:02d}", [x - 1.28, 4.64, z], 0.132, 0.038, mats["bright_wash"], vertices=28, bevel=0.002, collection=collection)
            add_box(f"V45_craft_track_spot_tiny_brass_yoke_{row}_{i:02d}", [x - 1.28, 4.80, z], [0.40, 0.032, 0.032], mats["brass"], collection, bevel=0.001)

    for i, (x, z) in enumerate([(33.0, 51.6), (48.0, 51.6), (63.0, 51.6), (40.5, 36.2), (55.5, 36.2), (70.5, 36.2)], start=1):
        add_box(f"V45_craft_square_lantern_warm_diffuser_{i:02d}", [x, 4.66, z], [0.74, 0.52, 0.74], mats["bright_wash"], collection, bevel=0.026, shadow=False)
        add_box(f"V45_craft_square_lantern_black_steel_cap_{i:02d}", [x, 4.99, z], [0.84, 0.12, 0.84], mats["black"], collection, bevel=0.006)
        add_box(f"V45_craft_square_lantern_brass_suspension_pin_{i:02d}", [x, 5.22, z], [0.070, 0.38, 0.070], mats["brass"], collection, bevel=0.001)

    light_specs = [
        ("v45_craft_process_wall_even_bright_wash", [51.0, 5.35, 55.0], [51.0, 2.3, 59.7], 980, 18.0),
        ("v45_craft_modular_islands_open_hours_fill", [52.0, 5.10, 42.6], [52.0, 1.25, 45.4], 760, 15.0),
        ("v45_craft_material_archive_warm_fill", [44.8, 4.6, 34.0], [44.8, 1.1, 31.4], 520, 11.0),
        ("v45_craft_entry_clear_route_fill", [31.0, 4.7, 43.5], [24.0, 1.1, 43.5], 420, 10.0),
        ("v45_craft_tool_wall_legibility_wash", [73.0, 4.8, 45.0], [78.0, 2.4, 45.0], 520, 13.0),
    ]
    for suffix, pos, target, energy, size in light_specs:
        add_area_light(f"V45_render_{suffix}", pos, target, energy, size, lights)


def add_v45_craft_layer():
    debug_log("V45 build craft materials")
    mats = build_v45_mats()
    tune_v45_readability(mats)
    debug_log("V45 remove old craft system")
    remove_old_craft_visual_system()
    debug_log("V45 reframe craft protocol")
    reframe_v45_craft_protocol()

    collection = create_collection("V45 craft atelier high precision exhibition system")
    debug_log("V45 add craft floor entry and edges")
    add_craft_floor_entry_and_edges(mats, collection)
    debug_log("V45 add craft process wallcases")
    add_craft_process_wallcases(mats, collection)
    debug_log("V45 add modular work islands")
    add_craft_modular_work_islands(mats, collection)
    debug_log("V45 add material archive")
    add_craft_material_archive(mats, collection)
    debug_log("V45 add tool wall")
    add_craft_tool_wall(mats, collection)
    debug_log("V45 add sealed ceiling and brighter lighting")
    add_craft_ceiling_and_lighting(mats, collection)


def enforce_hidden_runtime_protocol_proxies():
    hidden_count = 0
    proxy_material = material_by_tokens("transparent runtime proxy", required=False)
    if proxy_material:
        v37.set_principled(proxy_material, base_color=(0.0, 0.0, 0.0, 0.0), alpha=0.0, roughness=1.0)
        proxy_material.blend_method = "BLEND"
        proxy_material.show_transparent_back = False
        if hasattr(proxy_material, "use_screen_refraction"):
            proxy_material.use_screen_refraction = False

    for obj in bpy.data.objects:
        if not obj.name.startswith(PROTECTED_PREFIXES):
            continue
        obj.hide_render = True
        obj.hide_viewport = False
        obj["runtimeRole"] = obj.get("runtimeRole", "protocolProxyHiddenByFrontend")
        obj["renderVisibility"] = "hiddenInBlenderPreviewAndRuntime"
        if hasattr(obj, "visible_camera"):
            obj.visible_camera = False
        if hasattr(obj, "visible_diffuse"):
            obj.visible_diffuse = False
        if hasattr(obj, "visible_glossy"):
            obj.visible_glossy = False
        if hasattr(obj, "visible_shadow"):
            obj.visible_shadow = False
        elif hasattr(obj, "cast_shadow"):
            obj.cast_shadow = False
        if proxy_material and hasattr(obj.data, "materials"):
            obj.data.materials.clear()
            obj.data.materials.append(proxy_material)
        hidden_count += 1
    debug_log(f"V45 hidden runtime protocol proxies for render: {hidden_count}")


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    enforce_hidden_runtime_protocol_proxies()
    cameras = {
        "roofcut": v37.add_render_camera("V45_camera_roofcut_craft_atelier_precision_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": v37.add_render_camera("V45_camera_entry_open_sightline_to_theater", [0, 1.72, 63.2], [0, 2.55, 22.5], lens=24),
        "forum": v37.add_render_camera("V45_camera_forum_contemporary_shadow_theater", [8.0, 1.95, 17.2], [0, 2.62, -8.4], lens=26),
        "section": v37.add_render_camera("V45_camera_craft_atelier_entry_and_wallcases", [27.0, 1.78, 42.4], [58.0, 2.46, 53.4], lens=22),
        "detail": v37.add_render_camera("V45_camera_craft_modular_island_detail", [40.8, 1.76, 39.8], [49.0, 1.88, 45.7], lens=32),
        "characters": v37.add_render_camera("V45_camera_characters_kept_open_sightline", [-30.0, 1.82, -27.6], [-65.0, 2.35, -48.0], lens=24),
    }

    original = v42.hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    original.update(
        v42.hide_objects_for_roofcut(
            [
                "v45_entry_arrival_sealed",
                "v45_entry_arrival_recessed",
                "v45_entry_arrival_walnut_threshold",
                "v45_entry_spine_sealed",
                "v45_entry_spine_recessed",
                "v45_entry_spine_roof",
                "v45_entry_spine_walnut_ceiling",
                "v45_spine_ceiling",
                "v45_forum_ceiling",
                "v45_forum_theater_sealed",
                "v45_forum_circular_sealed",
                "v45_forum_outer_black_shadow_ceiling",
                "v45_regions_ceiling",
                "v45_origin_ceiling",
                "v45_craft_ceiling",
                "v45_craft_track",
                "v45_craft_square_lantern",
                "v45_heritage_ceiling",
                "v45_ai_ceiling",
                "v45_characters_ceiling",
                "v45_characters_roof",
                "v45_track",
                "v45_square_lantern",
            ]
        )
    )
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v45-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        v42.restore_hide_render(original)

    for key in ("entry", "forum", "section", "detail", "characters"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v45-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    DEBUG_LOG_PATH.write_text("", encoding="utf-8")
    debug_log("V45 open V44 source blend")
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    debug_log("V45 rename scene")
    v28.rename_scene_version(previous="V44", current="V45")
    debug_log("V45 apply open-hours render baseline")
    v30.set_open_hours_render_settings()
    debug_log("V45 add craft atelier precision layer")
    add_v45_craft_layer()
    enforce_hidden_runtime_protocol_proxies()
    if render:
        debug_log("V45 render shots")
        render_shots()
    debug_log("V45 build scene done")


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
    print("V45 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v45-full-gallery-section.png'}")


if __name__ == "__main__":
    main()
