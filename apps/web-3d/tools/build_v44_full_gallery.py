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
import build_v43_full_gallery as v43


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v43-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v44-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v44-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"
DEBUG_LOG_PATH = SHOT_DIR / "v44-build-debug.log"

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
    return v43.mat_once(name, color, roughness, metallic, alpha, emission, emission_strength)


def material_by_tokens(*tokens, required=True):
    return v43.material_by_tokens(*tokens, required=required)


def add_box(name, pos, size, material, collection, bevel=0.0, yaw=0.0, shadow=True):
    return v43.add_box(name, pos, size, material, collection, bevel=bevel, yaw=yaw, shadow=shadow)


def add_cylinder(name, pos, radius, height, material, vertices=48, bevel=0.0, collection=None):
    return v43.add_cylinder(name, pos, radius, height, material, vertices=vertices, bevel=bevel, collection=collection)


def add_label(name, text, pos, size, material, yaw=0.0, collection=None, align="CENTER"):
    return v43.add_label(name, text, pos, size, material, yaw=yaw, collection=collection, align=align)


def add_area_light(name, pos, target, energy, size, collection):
    return v43.add_area_light(name, pos, target, energy, size, collection)


def assign(obj, material):
    obj.data.materials.clear()
    obj.data.materials.append(material)
    return obj


def link_to(collection, obj):
    if collection:
        collection.objects.link(obj)
    else:
        bpy.context.scene.collection.objects.link(obj)
    return obj


def add_flat_polygon(name, points, z, material, collection, shadow=False):
    vertices = []
    for x, y in points:
        vec = base.three_vec([x, y, z])
        vertices.append((vec.x, vec.y, vec.z))
    mesh = bpy.data.meshes.new(f"{name}_mesh")
    mesh.from_pydata(vertices, [], [tuple(range(len(vertices)))])
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    assign(obj, material)
    if hasattr(obj, "visible_shadow"):
        obj.visible_shadow = shadow
    elif hasattr(obj, "cast_shadow"):
        obj.cast_shadow = shadow
    link_to(collection, obj)
    return obj


def three_position(obj):
    return obj.location.x, obj.location.z, -obj.location.y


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


def build_v44_mats():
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
            "screen": material_by_tokens("translucent shadow screen", required=False) or mats["screen"],
            "label": material_by_tokens("warm etched label", required=False)
            or mat_once("V44 warm etched theater label material", (0.78, 0.68, 0.50, 1), roughness=0.72),
            "ceiling": mat_once("V44 deep sealed graphite acoustic ceiling material", (0.030, 0.028, 0.024, 1), roughness=0.86),
            "ceiling_panel": mat_once("V44 warm graphite recessed ceiling service panel", (0.135, 0.124, 0.104, 1), roughness=0.80),
            "seat": mat_once("V44 warm saddle leather low theatre cushion material", (0.58, 0.40, 0.25, 1), roughness=0.74),
            "muted_fabric": mat_once("V44 muted plum acoustic fabric insert material", (0.28, 0.17, 0.20, 1), roughness=0.88),
            "paper": material_by_tokens("archive warm paper", required=False)
            or mat_once("V44 warm curatorial paper panel material", (0.82, 0.76, 0.64, 1), roughness=0.86),
            "ink": material_by_tokens("matte ink puppet", required=False)
            or mat_once("V44 matte black shadow puppet silhouette material", (0.018, 0.015, 0.012, 1), roughness=0.86),
            "bright_wash": material_by_tokens("warm high-CRI museum wash", required=False)
            or mat_once(
                "V44 warm high-CRI museum wash diffuser",
                (1.0, 0.88, 0.63, 0.88),
                roughness=0.30,
                alpha=0.88,
                emission=(1.0, 0.78, 0.44, 1),
                emission_strength=5.7,
            ),
            "soft_wash": material_by_tokens("soft ivory wall-wash glow", required=False)
            or mat_once(
                "V44 soft ivory wall-wash glow veil",
                (1.0, 0.92, 0.74, 0.46),
                roughness=0.40,
                alpha=0.46,
                emission=(1.0, 0.80, 0.50, 1),
                emission_strength=1.95,
            ),
            "screen_glow": mat_once(
                "V44 translucent warm shadow theatre screen glow",
                (1.0, 0.92, 0.76, 0.54),
                roughness=0.46,
                alpha=0.54,
                emission=(1.0, 0.72, 0.38, 1),
                emission_strength=0.82,
            ),
            "cyan_edge": mat_once(
                "V44 restrained cyan tiny runtime media edge",
                (0.08, 0.52, 0.60, 0.26),
                roughness=0.32,
                alpha=0.26,
                emission=(0.05, 0.42, 0.50, 1),
                emission_strength=0.62,
            ),
            "brass_glow": mat_once(
                "V44 warm brass concealed glow line material",
                (1.0, 0.70, 0.34, 0.72),
                roughness=0.28,
                alpha=0.72,
                emission=(1.0, 0.58, 0.24, 1),
                emission_strength=2.3,
            ),
        }
    )
    return mats


def tune_v44_readability(mats):
    scene = bpy.context.scene
    scene.view_settings.exposure = 0.92
    scene.view_settings.gamma = 1.0
    if scene.world:
        scene.world.color = (0.158, 0.140, 0.112)

    v37.set_principled(mats["stone"], base_color=(0.72, 0.70, 0.64, 1), roughness=0.78)
    v37.set_principled(mats["plaster"], base_color=(0.965, 0.925, 0.835, 1), roughness=0.84)
    v37.set_principled(mats["wood"], base_color=(0.34, 0.205, 0.115, 1), roughness=0.58)
    v37.set_principled(mats["marble"], base_color=(0.80, 0.76, 0.68, 1), roughness=0.62)
    v37.set_principled(mats["glass"], base_color=(0.88, 0.98, 0.94, 0.30), alpha=0.30, roughness=0.10)
    v37.set_principled(mats["screen"], base_color=(1.0, 0.94, 0.78, 0.58), alpha=0.58, emission_strength=0.70)
    v37.set_principled(mats["bright_wash"], base_color=(1.0, 0.88, 0.62, 0.88), alpha=0.88, emission_strength=5.9)


def remove_old_forum_visual_system():
    removed = []
    for obj in list(bpy.data.objects):
        if obj.name.startswith(PROTECTED_PREFIXES):
            continue
        lower = obj.name.lower()
        if "forum" not in lower:
            continue
        removed.append(obj.name)
        safe_remove_object(obj)
    debug_log(f"V44 removed old forum visual system: {len(removed)}")
    return removed


def remove_spawn_axis_visual_blockers():
    removed = []
    tokens = (
        "freestanding",
        "direction_totem",
        "dynamic_zone_index_plate",
        "floor_zone_index_plate",
        "entry_reception",
        "entry_low_reception",
        "intro_bench",
        "rest_bench",
        "spine_bench",
        "visit_guide",
        "entry_guide",
    )
    for obj in list(bpy.data.objects):
        if obj.name.startswith(PROTECTED_PREFIXES):
            continue
        lower = obj.name.lower()
        if not any(token in lower for token in tokens):
            continue
        x, y, z = three_position(obj)
        if abs(x) <= 7.2 and -64 <= z <= 22 and y < 2.2:
            removed.append(obj.name)
            safe_remove_object(obj)
    debug_log(f"V44 removed spawn-axis visual blockers: {len(removed)}")
    return removed


def add_spawn_axis_clarity_layer(mats, collection):
    add_box("V44_entry_spine_unbroken_satin_stone_clear_sightline", [0, 0.386, 34.5], [6.25, 0.018, 46.8], mats["marble"], collection, bevel=0.004, shadow=False)
    add_box("V44_entry_spine_center_brass_sightline_rule", [0, 0.414, 34.5], [0.050, 0.017, 45.5], mats["brass"], collection, bevel=0.001, shadow=False)
    for side, x in (("west", -3.42), ("east", 3.42)):
        add_box(f"V44_entry_spine_{side}_clear_route_black_floor_reveal", [x, 0.418, 34.5], [0.038, 0.016, 44.2], mats["shadow"], collection, bevel=0.001, shadow=False)
        add_box(f"V44_entry_spine_{side}_low_warm_sightline_graze", [x * 1.045, 0.444, 34.5], [0.030, 0.020, 41.5], mats["brass_glow"], collection, bevel=0.001, shadow=False)

    for i, z in enumerate([55.5, 49.5, 43.5, 37.5, 31.5, 25.5, 19.5, 13.5], start=1):
        add_box(f"V44_entry_spine_flush_threshold_tick_{i:02d}", [0, 0.438, z], [3.4, 0.014, 0.034], mats["brass"], collection, bevel=0.001, shadow=False)

    add_box("V44_entry_spine_sealed_roof_continuity_dark_lid", [0, 6.22, 35.0], [24.4, 0.10, 50.0], mats["ceiling"], collection, bevel=0.010)
    add_box("V44_entry_spine_recessed_roof_bright_service_lift", [0, 6.08, 35.0], [14.6, 0.040, 47.4], mats["ceiling_panel"], collection, bevel=0.006)
    for i, z in enumerate([53.2, 47.2, 41.2, 35.2, 29.2, 23.2, 17.2], start=1):
        add_box(f"V44_entry_spine_high_cri_roof_slot_{i:02d}", [0, 5.84, z], [10.8, 0.036, 0.036], mats["bright_wash"], collection, bevel=0.001, shadow=False)


def add_theater_floor_and_stage(mats, collection):
    add_box("V44_forum_theater_honed_stone_floor_field", [0, 0.372, 0.8], [36.8, 0.030, 28.4], mats["stone"], collection, bevel=0.006, shadow=False)
    add_box("V44_forum_theater_clear_center_aisle_stone_runway", [0, 0.412, 7.2], [5.25, 0.020, 13.8], mats["marble"], collection, bevel=0.004, shadow=False)
    for side, x in (("west", -2.82), ("east", 2.82)):
        add_box(f"V44_forum_{side}_center_aisle_brass_floor_edge", [x, 0.440, 7.2], [0.040, 0.017, 13.0], mats["brass"], collection, bevel=0.001, shadow=False)

    add_box("V44_forum_stage_rear_walnut_shadow_play_deck", [0, 0.565, -7.55], [22.8, 0.32, 5.0], mats["wood"], collection, bevel=0.030)
    for i, x in enumerate([-9.0, -7.2, -5.4, -3.6, -1.8, 0.0, 1.8, 3.6, 5.4, 7.2, 9.0], start=1):
        curve = 1.0 - abs(x) / 9.0
        z = -3.22 + 0.78 * max(0.0, curve) ** 0.68
        yaw = -0.028 * x
        add_box(f"V44_forum_stage_segmented_walnut_front_apron_{i:02d}", [x, 0.605, z], [1.96, 0.30, 0.42], mats["wood"], collection, bevel=0.030, yaw=yaw)
        add_box(f"V44_forum_stage_segmented_black_toe_shadow_{i:02d}", [x, 0.395, z - 0.04], [1.82, 0.12, 0.34], mats["shadow"], collection, bevel=0.010, yaw=yaw)
    add_box("V44_forum_stage_black_recessed_toe_shadow", [0, 0.392, -5.65], [20.8, 0.18, 4.2], mats["shadow"], collection, bevel=0.012)
    add_box("V44_forum_stage_front_warm_safety_footlight", [0, 0.805, -2.42], [11.8, 0.040, 0.048], mats["brass_glow"], collection, bevel=0.001, shadow=False)
    add_box("V44_forum_stage_rear_brass_tension_channel", [0, 1.00, -9.92], [22.4, 0.060, 0.065], mats["brass"], collection, bevel=0.002)


def add_shadow_screen_and_proscenium(mats, collection):
    add_box("V44_forum_back_wall_warm_plaster_theater_plane", [0, 3.05, -11.30], [31.0, 4.90, 0.22], mats["plaster"], collection, bevel=0.010)
    for side, x in (("west", -15.35), ("east", 15.35)):
        add_box(f"V44_forum_proscenium_{side}_black_steel_side_jamb", [x, 3.05, -10.92], [0.36, 4.48, 0.34], mats["black"], collection, bevel=0.012)
        add_box(f"V44_forum_proscenium_{side}_inner_brass_shadow_line", [x * 0.972, 3.05, -10.70], [0.045, 4.02, 0.060], mats["brass"], collection, bevel=0.001)
    add_box("V44_forum_proscenium_black_steel_top_lintel", [0, 5.34, -10.92], [31.0, 0.36, 0.34], mats["black"], collection, bevel=0.012)
    add_box("V44_forum_proscenium_black_steel_bottom_tension_sill", [0, 0.98, -10.88], [29.2, 0.18, 0.26], mats["black"], collection, bevel=0.006)

    add_box("V44_forum_translucent_shadow_screen_main_vellum", [0, 3.05, -10.62], [24.4, 3.28, 0.050], mats["screen_glow"], collection, bevel=0.008, shadow=False)
    add_box("V44_forum_screen_top_black_tension_bar", [0, 4.88, -10.50], [24.9, 0.065, 0.060], mats["black"], collection, bevel=0.002)
    add_box("V44_forum_screen_bottom_black_tension_bar", [0, 1.22, -10.50], [24.9, 0.065, 0.060], mats["black"], collection, bevel=0.002)
    add_box("V44_forum_screen_lower_warm_wash_hidden_lens", [0, 1.38, -10.43], [22.8, 0.040, 0.040], mats["brass_glow"], collection, bevel=0.001, shadow=False)

    mountain_points = [
        (-11.4, 1.78),
        (-9.4, 2.10),
        (-7.8, 1.88),
        (-6.1, 2.56),
        (-4.1, 2.08),
        (-2.1, 2.42),
        (-0.4, 1.92),
        (2.0, 2.38),
        (4.4, 2.02),
        (6.1, 2.58),
        (7.8, 2.10),
        (9.6, 2.34),
        (11.4, 1.86),
        (11.4, 1.56),
        (-11.4, 1.56),
    ]
    add_flat_polygon("V44_forum_shadow_screen_layered_mountain_silhouette", mountain_points, -10.36, mats["ink"], collection, shadow=False)
    for i, x in enumerate([-8.6, -6.2, -2.8, 2.6, 5.8, 8.4], start=1):
        add_box(f"V44_forum_screen_faint_vertical_weave_rib_{i:02d}", [x, 3.02, -10.32], [0.024, 2.86, 0.024], mats["paper"], collection, bevel=0.001, shadow=False)
    for i, y in enumerate([2.05, 2.72, 3.38, 4.04], start=1):
        add_box(f"V44_forum_screen_faint_horizontal_weave_rib_{i:02d}", [0, y, -10.31], [22.4, 0.022, 0.022], mats["paper"], collection, bevel=0.001, shadow=False)

    puppet_specs = [(-4.8, 2.78, 0.82), (-2.6, 2.48, 0.56), (4.1, 2.70, 0.72)]
    for i, (x, y, scale) in enumerate(puppet_specs, start=1):
        add_box(f"V44_forum_screen_shadow_puppet_body_{i:02d}", [x, y, -10.26], [0.34 * scale, 0.92 * scale, 0.024], mats["ink"], collection, bevel=0.003, yaw=0.05 * i)
        add_box(f"V44_forum_screen_shadow_puppet_head_{i:02d}", [x, y + 0.58 * scale, -10.24], [0.24 * scale, 0.24 * scale, 0.022], mats["ink"], collection, bevel=0.006, yaw=-0.04 * i)
        add_box(f"V44_forum_screen_shadow_puppet_control_rod_{i:02d}", [x + 0.42 * scale, y - 0.04 * scale, -10.23], [0.025 * scale, 1.10 * scale, 0.018], mats["ink"], collection, bevel=0.001, yaw=-0.28)
        add_box(f"V44_forum_screen_puppet_tiny_brass_pin_{i:02d}", [x + 0.16 * scale, y + 0.06 * scale, -10.22], [0.045 * scale, 0.045 * scale, 0.018], mats["brass"], collection, bevel=0.001)

    for side, x in (("west", -12.45), ("east", 12.45)):
        add_box(f"V44_forum_runtime_media_{side}_tiny_cyan_sync_edge", [x, 3.92, -10.25], [0.035, 0.030, 1.38], mats["cyan_edge"], collection, bevel=0.001, shadow=False)


def add_low_theater_seating(mats, collection):
    rows = [
        (1, 0.63, 5.0, [(-10.8, 5.25, -0.32), (-7.6, 4.75, -0.18), (7.6, 4.75, 0.18), (10.8, 5.25, 0.32)]),
        (2, 0.78, 7.75, [(-12.4, 7.6, -0.42), (-8.9, 7.05, -0.24), (8.9, 7.05, 0.24), (12.4, 7.6, 0.42)]),
        (3, 0.92, 10.35, [(-13.6, 10.2, -0.50), (-10.0, 9.65, -0.28), (10.0, 9.65, 0.28), (13.6, 10.2, 0.50)]),
    ]
    for row, y, _z, seats in rows:
        for index, (x, z, yaw) in enumerate(seats, start=1):
            prefix = f"V44_forum_row_{row:02d}_seat_{index:02d}"
            add_box(f"{prefix}_black_steel_low_shadow_base", [x, y - 0.30, z], [2.55, 0.22, 0.84], mats["shadow"], collection, bevel=0.010, yaw=yaw)
            add_box(f"{prefix}_warm_walnut_integrated_bench", [x, y, z], [2.70, 0.32, 0.94], mats["wood"], collection, bevel=0.030, yaw=yaw)
            add_box(f"{prefix}_saddle_leather_soft_top_pad", [x, y + 0.19, z - 0.03], [2.38, 0.080, 0.70], mats["seat"], collection, bevel=0.026, yaw=yaw)
            add_box(f"{prefix}_slim_backrest_muted_plum_insert", [x, y + 0.46, z - 0.43], [2.42, 0.56, 0.080], mats["muted_fabric"], collection, bevel=0.018, yaw=yaw)
            add_box(f"{prefix}_front_brass_nosing", [x, y + 0.19, z + 0.45], [2.10, 0.032, 0.036], mats["brass"], collection, bevel=0.001, yaw=yaw, shadow=False)
            add_box(f"{prefix}_warm_aisle_marker", [x, y - 0.05, z + 0.54], [1.44, 0.024, 0.030], mats["brass_glow"], collection, bevel=0.001, yaw=yaw, shadow=False)


def add_side_acoustic_and_ceiling_system(mats, collection):
    for side, x, yaw, sign in (("west", -16.6, math.pi / 2, -1), ("east", 16.6, -math.pi / 2, 1)):
        add_box(f"V44_forum_{side}_continuous_walnut_acoustic_side_wall", [x, 2.82, 0.6], [0.34, 3.78, 17.8], mats["wood"], collection, bevel=0.012)
        add_box(f"V44_forum_{side}_black_recess_shadow_behind_acoustic_wall", [x - sign * 0.055, 2.82, 0.6], [0.046, 3.42, 16.4], mats["shadow"], collection, bevel=0.002)
        add_box(f"V44_forum_{side}_low_warm_wall_wash_lens", [x + sign * 0.070, 1.04, 0.6], [0.032, 0.046, 15.4], mats["brass_glow"], collection, bevel=0.001, shadow=False)
        for i, z in enumerate([-6.8, -3.8, -0.8, 2.2, 5.2, 8.2], start=1):
            add_box(f"V44_forum_{side}_vertical_acoustic_shadow_slit_{i:02d}", [x + sign * 0.082, 2.82, z], [0.026, 2.64, 0.060], mats["shadow"], collection, bevel=0.001)
            add_box(f"V44_forum_{side}_tiny_brass_panel_pin_{i:02d}", [x + sign * 0.098, 4.18, z + 0.96], [0.024, 0.070, 0.070], mats["brass"], collection, bevel=0.001)
        add_label(f"V44_forum_{side}_flush_shadow_theater_label", "SHADOW THEATER", [x + sign * 0.110, 1.22, 6.8], 0.14, mats["label"], yaw=yaw, collection=collection)

    add_box("V44_forum_ceiling_sealed_rectangular_graphite_theater_lid", [0, 6.18, 0.8], [38.4, 0.18, 29.2], mats["ceiling"], collection, bevel=0.014)
    add_box("V44_forum_ceiling_recessed_warm_service_field", [0, 6.02, 0.8], [30.8, 0.050, 24.4], mats["ceiling_panel"], collection, bevel=0.006)
    add_box("V44_forum_ceiling_front_black_sightline_mask", [0, 5.82, 10.2], [30.2, 0.12, 0.30], mats["shadow"], collection, bevel=0.004)
    add_box("V44_forum_ceiling_stage_black_sightline_mask", [0, 5.82, -8.2], [30.2, 0.12, 0.30], mats["shadow"], collection, bevel=0.004)
    for i, z in enumerate([-8.2, -4.6, -1.0, 2.6, 6.2, 9.8], start=1):
        add_box(f"V44_forum_ceiling_walnut_cross_baffle_{i:02d}", [0, 5.72, z], [28.8, 0.13, 0.16], mats["wood"], collection, bevel=0.006)
        add_box(f"V44_forum_ceiling_warm_linear_theater_slot_{i:02d}", [0, 5.56, z + 1.55], [19.6, 0.036, 0.036], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    for i, x in enumerate([-11.5, -7.6, -3.8, 3.8, 7.6, 11.5], start=1):
        add_cylinder(f"V44_forum_track_spot_black_body_{i:02d}", [x, 5.34, 5.85], 0.112, 0.23, mats["black"], vertices=32, bevel=0.004, collection=collection)
        add_cylinder(f"V44_forum_track_spot_warm_lens_{i:02d}", [x, 5.16, 5.60], 0.086, 0.028, mats["bright_wash"], vertices=32, bevel=0.002, collection=collection)
        add_box(f"V44_forum_track_spot_brass_yoke_{i:02d}", [x, 5.30, 5.85], [0.30, 0.034, 0.034], mats["brass"], collection, bevel=0.001)


def add_forum_readability_lights():
    lights = v42.v34.get_named_collection("render-only lighting")
    specs = [
        ("v44_forum_even_theater_warm_key", [0, 6.2, 9.0], [0, 1.0, 5.2], 980, 16.5),
        ("v44_forum_shadow_screen_legibility_key", [0, 5.7, -2.6], [0, 2.6, -10.5], 760, 13.5),
        ("v44_forum_stage_apron_lift", [0, 4.7, -2.8], [0, 0.9, -5.2], 520, 10.0),
        ("v44_forum_west_acoustic_wall_wash", [-9.8, 4.8, 1.4], [-16.4, 2.3, 1.4], 360, 10.5),
        ("v44_forum_east_acoustic_wall_wash", [9.8, 4.8, 1.4], [16.4, 2.3, 1.4], 360, 10.5),
        ("v44_spawn_axis_public_spine_lift", [0, 6.4, 42.0], [0, 1.0, 34.0], 780, 19.0),
    ]
    for suffix, pos, target, energy, size in specs:
        add_area_light(f"V44_render_{suffix}", pos, target, energy, size, lights)


def add_v44_forum_and_readability_layer():
    debug_log("V44 build mats")
    mats = build_v44_mats()
    debug_log("V44 tune readability")
    tune_v44_readability(mats)
    debug_log("V44 remove old forum")
    remove_old_forum_visual_system()
    debug_log("V44 remove spawn axis blockers")
    remove_spawn_axis_visual_blockers()

    collection = create_collection("V44 central shadow theater and open sightline refinement")
    debug_log("V44 add spawn clarity")
    add_spawn_axis_clarity_layer(mats, collection)
    debug_log("V44 add forum floor stage")
    add_theater_floor_and_stage(mats, collection)
    debug_log("V44 add shadow screen")
    add_shadow_screen_and_proscenium(mats, collection)
    debug_log("V44 add seating")
    add_low_theater_seating(mats, collection)
    debug_log("V44 add side acoustics ceiling")
    add_side_acoustic_and_ceiling_system(mats, collection)
    debug_log("V44 add render lights")
    add_forum_readability_lights()


def hide_for_roofcut(collection_fragments):
    return v42.hide_for_roofcut(collection_fragments)


def hide_objects_for_roofcut(name_fragments):
    return v42.hide_objects_for_roofcut(name_fragments)


def restore_hide_render(original):
    v42.restore_hide_render(original)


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

    debug_log(f"V44 hidden runtime protocol proxies for render: {hidden_count}")


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    enforce_hidden_runtime_protocol_proxies()
    cameras = {
        "roofcut": v37.add_render_camera("V44_camera_roofcut_theater_and_open_axis_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": v37.add_render_camera("V44_camera_entry_open_sightline_to_theater", [0, 1.72, 63.2], [0, 2.55, 22.5], lens=24),
        "forum": v37.add_render_camera("V44_camera_forum_contemporary_shadow_theater", [8.0, 1.95, 17.2], [0, 2.62, -8.4], lens=26),
        "section": v37.add_render_camera("V44_camera_public_spine_roofed_section", [-9.2, 1.86, 52.0], [0.0, 2.66, 24.0], lens=24),
        "detail": v37.add_render_camera("V44_camera_forum_screen_stage_detail", [-5.6, 1.82, 4.4], [0, 2.72, -10.4], lens=31),
        "characters": v37.add_render_camera("V44_camera_characters_kept_open_sightline", [-30.0, 1.82, -27.6], [-65.0, 2.35, -48.0], lens=24),
    }

    original = hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    original.update(
        hide_objects_for_roofcut(
            [
                "v44_entry_arrival_sealed",
                "v44_entry_arrival_recessed",
                "v44_entry_arrival_walnut_threshold",
                "v44_entry_spine_sealed",
                "v44_entry_spine_recessed",
                "v44_entry_spine_roof",
                "v44_entry_spine_walnut_ceiling",
                "v44_spine_ceiling",
                "v44_forum_ceiling",
                "v44_forum_theater_sealed",
                "v44_forum_circular_sealed",
                "v44_forum_outer_black_shadow_ceiling",
                "v44_regions_ceiling",
                "v44_origin_ceiling",
                "v44_craft_ceiling",
                "v44_heritage_ceiling",
                "v44_ai_ceiling",
                "v44_characters_ceiling",
                "v44_characters_roof",
                "v44_track",
                "v44_square_lantern",
            ]
        )
    )
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v44-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        restore_hide_render(original)

    for key in ("entry", "forum", "section", "detail", "characters"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v44-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    DEBUG_LOG_PATH.write_text("", encoding="utf-8")
    debug_log("V44 open V43 source blend")
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    debug_log("V44 rename scene")
    v28.rename_scene_version(previous="V43", current="V44")
    debug_log("V44 apply open-hours render baseline")
    v30.set_open_hours_render_settings()
    debug_log("V44 add forum theater and readability layer")
    add_v44_forum_and_readability_layer()
    enforce_hidden_runtime_protocol_proxies()
    if render:
        debug_log("V44 render shots")
        render_shots()
    debug_log("V44 build scene done")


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
    print("V44 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v44-full-gallery-forum.png'}")


if __name__ == "__main__":
    main()
