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
import build_v42_full_gallery as v42
import build_v48_full_gallery as v48
import build_v49_full_gallery as v49
import build_v50_full_gallery as v50
import build_v51_full_gallery as v51


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v51-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v52-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v52-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"
DEBUG_LOG_PATH = SHOT_DIR / "v52-build-debug.log"
V52_ASSET_DIR = ROOT / "public" / "assets" / "textures" / "gallery" / "v52"
V52_ASSET_RECORD = V52_ASSET_DIR / "EXTERNAL_ASSETS.md"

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
    return v48.mat_once(name, color, roughness, metallic, alpha, emission, emission_strength)


def material_by_tokens(*tokens, required=True):
    return v48.material_by_tokens(*tokens, required=required)


def add_box(name, pos, size, material, collection, bevel=0.0, yaw=0.0, shadow=True):
    return v48.add_box(name, pos, size, material, collection, bevel=bevel, yaw=yaw, shadow=shadow)


def add_cylinder(name, pos, radius, height, material, vertices=48, bevel=0.0, collection=None):
    return v42.add_cylinder(name, pos, radius, height, material, vertices=vertices, bevel=bevel, collection=collection)


def add_label(name, text, pos, size, material, yaw=0.0, collection=None, align="CENTER"):
    return v48.add_label(name, text, pos, size, material, yaw=yaw, collection=collection, align=align)


def add_area_light(name, pos, target, energy, size, collection):
    return v48.add_area_light(name, pos, target, energy, size, collection)


def assign(obj, material):
    if hasattr(obj.data, "materials"):
        obj.data.materials.clear()
        obj.data.materials.append(material)
    return obj


def three_position(obj):
    return [obj.location.x, obj.location.z, -obj.location.y]


def set_three_position(obj, pos):
    obj.location = base.three_loc(pos)


def safe_remove_object(obj, allow_protocol=False):
    if obj.name.startswith(PROTECTED_PREFIXES) and not allow_protocol:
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


def build_v52_mats():
    mats = v51.build_v51_mats()
    mats.update(v49.build_v49_mats())

    def by(*tokens):
        return material_by_tokens(*tokens, required=False)

    mats.update(
        {
            "stone_pbr": by("polyhaven", "grey_tiles") or mats.get("stone_pbr") or mats.get("stone"),
            "plaster_pbr": by("polyhaven", "plastered_wall_04") or mats.get("plaster_pbr") or mats.get("plaster"),
            "wood_pbr": by("polyhaven", "wood_floor") or mats.get("wood_pbr") or mats.get("wood"),
            "marble_pbr": by("polyhaven", "marble_01") or mats.get("marble_pbr") or mats.get("marble"),
            "tall_ceiling": mat_once("V52 taller sealed warm graphite ceiling slab", (0.052, 0.049, 0.043, 1), roughness=0.90),
            "ceiling_shadow": mat_once("V52 deep recessed ceiling shadow field", (0.018, 0.017, 0.015, 1), roughness=0.92),
            "upper_plaster": mat_once("V52 warm ivory high wall extension plaster", (0.88, 0.852, 0.775, 1), roughness=0.90),
            "muted_stone": mat_once("V52 honed grey stone calmer large slab", (0.56, 0.55, 0.51, 1), roughness=0.86),
            "dark_wood": mat_once("V52 deep smoked walnut linear architectural wood", (0.20, 0.115, 0.062, 1), roughness=0.66),
            "black_steel": mat_once("V52 satin black steel architectural hardware", (0.014, 0.014, 0.013, 1), roughness=0.60, metallic=0.42),
            "brass_fine": mat_once("V52 brushed brass fine wayfinding inlay", (0.50, 0.39, 0.20, 1), roughness=0.75, metallic=0.34),
            "frosted_deep": mat_once("V52 thick frosted glass depth layer", (0.80, 0.91, 0.86, 0.25), roughness=0.26, alpha=0.25),
            "warm_screen": mat_once("V52 translucent warm shadow screen vellum", (0.94, 0.84, 0.62, 0.46), roughness=0.72, alpha=0.46, emission=(0.72, 0.47, 0.22, 1), emission_strength=0.20),
            "soft_wash_v52": mat_once("V52 moderated warm museum wall wash lens", (1.0, 0.86, 0.58, 0.34), roughness=0.44, alpha=0.34, emission=(0.84, 0.50, 0.24, 1), emission_strength=0.48),
            "low_cyan_v52": mat_once("V52 restrained blue green digital guide edge", (0.030, 0.24, 0.27, 0.30), roughness=0.42, alpha=0.30, emission=(0.020, 0.15, 0.18, 1), emission_strength=0.24),
            "linen_pad_v52": mat_once("V52 warm linen case pad refined weave", (0.72, 0.66, 0.55, 1), roughness=0.88),
            "drawer_shadow": mats.get("drawer_shadow") or mat_once("V52 deep drawer reveal black shadow", (0.020, 0.017, 0.014, 1), roughness=0.90),
            "transparent_proxy": mat_once("V52 transparent runtime proxy material", (0.0, 0.0, 0.0, 0.0), roughness=1.0, alpha=0.0),
        }
    )

    for key in ("stone_pbr", "plaster_pbr", "wood_pbr", "marble_pbr"):
        if mats[key]:
            continue
        fallback_key = key.replace("_pbr", "")
        mats[key] = mats.get(fallback_key)

    return mats


def add_collision_box(name, pos, size, mats, collection):
    obj = add_box(name, pos, size, mats["transparent_proxy"], collection, bevel=0.0, shadow=False)
    obj.hide_render = True
    obj.hide_viewport = False
    obj["collisionType"] = "box"
    obj["runtimeRole"] = "protocolProxyHiddenByFrontend"
    obj["renderVisibility"] = "hiddenInBlenderPreviewAndRuntime"
    obj["V52Role"] = "runtimeCollisionProxyHiddenByFrontend"
    if hasattr(obj, "visible_camera"):
        obj.visible_camera = False
    if hasattr(obj, "visible_shadow"):
        obj.visible_shadow = False
    return obj


def add_nav_node(name, pos, yaw, pitch=-0.045, nav_type="wayfindingPause"):
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_type = "PLAIN_AXES"
    empty.empty_display_size = 0.35
    empty.location = base.three_loc(pos)
    empty.rotation_euler[2] = yaw
    empty["yaw"] = yaw
    empty["pitch"] = pitch
    empty["navType"] = nav_type
    empty["V52Role"] = "curatedGalleryScaleAndWayfindingNode"
    bpy.context.scene.collection.objects.link(empty)
    return empty


def tune_v52_scene_exposure(mats):
    scene = bpy.context.scene
    scene.view_settings.exposure = 1.04
    scene.view_settings.gamma = 1.0
    if scene.world:
        scene.world.color = (0.176, 0.160, 0.132)

    v37.set_principled(mats["stone_pbr"], base_color=(0.64, 0.62, 0.56, 1), roughness=0.84)
    v37.set_principled(mats["plaster_pbr"], base_color=(0.91, 0.88, 0.80, 1), roughness=0.90)
    v37.set_principled(mats["wood_pbr"], base_color=(0.235, 0.132, 0.073, 1), roughness=0.62)
    v37.set_principled(mats["marble_pbr"], base_color=(0.74, 0.71, 0.64, 1), roughness=0.70)
    if mats.get("case_glass"):
        v37.set_principled(mats["case_glass"], base_color=(0.84, 0.96, 0.92, 0.20), alpha=0.20, roughness=0.12)


def soften_overbright_entry_and_old_low_lights():
    adjusted = 0
    for obj in bpy.data.objects:
        if obj.type != "LIGHT":
            continue
        lower = obj.name.lower()
        pos = three_position(obj)
        if "entry" in lower and pos[2] >= 20:
            obj.data.energy *= 0.70
            adjusted += 1
        elif "lantern" in lower and pos[2] >= 20:
            obj.data.energy *= 0.82
            adjusted += 1
    debug_log(f"V52 softened existing overbright entry/corridor lighting: {adjusted}")


def remove_forum_threshold_clutter():
    remove_exact = {
        "forum_entry_exit_left_tall_shadow_pylon",
        "forum_entry_exit_right_tall_shadow_pylon",
        "forum_entry_exit_walnut_upper_bridge",
        "forum_entry_overhead_shadow_theater_label",
        "forum_west_flush_shadow_theater_label",
        "forum_east_flush_shadow_theater_label",
    }
    removed = 0
    for obj in list(bpy.data.objects):
        if obj.name.startswith(PROTECTED_PREFIXES):
            continue
        normalized = obj.name.split(".")[0].lower()
        if any(token in normalized for token in remove_exact):
            if safe_remove_object(obj):
                removed += 1
    debug_log(f"V52 removed inherited crowded forum threshold pylons and duplicate labels: {removed}")


def lift_existing_overhead_language(delta=0.72):
    tokens = (
        "ceiling",
        "roof",
        "lid",
        "soffit",
        "baffle",
        "lantern",
        "track",
        "pinspot",
        "cove",
        "graze",
        "slot",
        "service",
        "overhead",
        "route_blade",
        "direction",
    )
    moved = 0
    for obj in bpy.data.objects:
        if obj.name.startswith(PROTECTED_PREFIXES) or obj.type not in {"MESH", "LIGHT"}:
            continue
        lower = obj.name.lower()
        if not any(token in lower for token in tokens):
            continue
        pos = three_position(obj)
        if pos[1] < 4.45:
            continue
        if "wall" in lower and not any(token in lower for token in ("cove", "wash", "slot", "top_shadow", "ceiling", "roof", "high_reveal")):
            continue
        lift = delta
        if pos[1] > 7.8:
            lift = delta + 0.30
        elif pos[1] < 5.5:
            lift = delta * 0.50
        pos[1] += lift
        set_three_position(obj, pos)
        moved += 1
    debug_log(f"V52 lifted existing ceiling/roof/light language for taller hall: {moved}")


def remove_or_relocate_crowded_forum_seating(mats, collection):
    remove_tokens = (
        "forum_setback_west_rear_bench_row",
        "forum_setback_east_rear_bench_row",
        "forum_west_setback_seat_back_shadow_gap",
        "forum_east_setback_seat_back_shadow_gap",
    )
    removed = 0
    for obj in list(bpy.data.objects):
        lower = obj.name.lower()
        if obj.name.startswith(PROTECTED_PREFIXES):
            continue
        if any(token in lower for token in remove_tokens):
            if safe_remove_object(obj):
                removed += 1

    removed_collision = 0
    for obj in list(bpy.data.objects):
        lower = obj.name.lower()
        if obj.name.startswith("COLLISION_") and "forum" in lower and "seating_proxy" in lower:
            if safe_remove_object(obj, allow_protocol=True):
                removed_collision += 1

    for side, x, yaw in [("west", -16.85, -0.34), ("east", 16.85, 0.34)]:
        sign = -1 if side == "west" else 1
        for row, z in enumerate([-8.4, -5.7], start=1):
            prefix = f"V52_forum_{side}_setback_perimeter_bench_row_{row:02d}"
            add_box(f"{prefix}_black_steel_shadow_plinth", [x, 0.35, z], [4.10, 0.24, 0.86], mats["black_steel"], collection, bevel=0.014, yaw=yaw)
            add_box(f"{prefix}_deep_walnut_seat_body", [x, 0.64, z], [4.18, 0.38, 1.02], mats["dark_wood"], collection, bevel=0.024, yaw=yaw)
            add_box(f"{prefix}_linen_leather_muted_pad", [x, 0.88, z + 0.03], [3.72, 0.068, 0.64], mats.get("leather") or mats["linen_pad_v52"], collection, bevel=0.014, yaw=yaw)
            add_box(f"{prefix}_slim_low_backrest", [x - sign * 0.08, 1.12, z - 0.38], [3.74, 0.42, 0.065], mats["dark_wood"], collection, bevel=0.012, yaw=yaw)
        add_collision_box(f"COLLISION_V52_forum_{side}_recessed_perimeter_bench_proxy", [x, 0.78, -7.05], [4.90, 1.56, 4.35], mats, collection)

    debug_log(f"V52 removed crowded old forum seating meshes: {removed}; retired collisions: {removed_collision}; rebuilt side benches set back")


def add_taller_sealed_roof_and_wall_order(mats, collection):
    add_box("V52_global_high_sealed_museum_roof_plane", [0, 10.35, 0], [214.0, 0.24, 166.0], mats["tall_ceiling"], collection, bevel=0.010)
    add_box("V52_global_high_recessed_acoustic_service_shadow_field", [0, 9.92, 0], [198.0, 0.070, 150.0], mats["ceiling_shadow"], collection, bevel=0.004)

    wall_specs = [
        ("west_spine", -15.72, 39.0, 56.0),
        ("east_spine", 15.72, 39.0, 56.0),
        ("west_mid", -16.18, 3.5, 38.0),
        ("east_mid", 16.18, 3.5, 38.0),
    ]
    for name, x, z, length in wall_specs:
        side = "west" if x < 0 else "east"
        sign = -1 if x < 0 else 1
        add_box(f"V52_{name}_high_ivory_wall_lift_above_cases", [x, 7.10, z], [0.44, 4.10, length], mats["upper_plaster"], collection, bevel=0.012)
        add_box(f"V52_{name}_upper_black_shadow_reveal", [x - sign * 0.235, 8.92, z], [0.035, 0.060, length - 2.2], mats["ceiling_shadow"], collection, bevel=0.001)
        for i, dz in enumerate([-(length * 0.34), 0, length * 0.34], start=1):
            add_box(f"V52_{name}_{side}_upper_walnut_vertical_register_{i:02d}", [x - sign * 0.16, 7.28, z + dz], [0.13, 3.36, 0.12], mats["dark_wood"], collection, bevel=0.004)

    for i, z in enumerate([58.0, 50.0, 42.0, 34.0, 26.0, 18.0, 10.0, -2.0, -16.0, -30.0], start=1):
        add_box(f"V52_spine_high_coffer_black_cross_beam_{i:02d}", [0, 9.38, z], [15.2, 0.18, 0.36], mats["black_steel"], collection, bevel=0.005)
        add_box(f"V52_spine_high_recessed_warm_service_slot_{i:02d}", [0, 9.12, z - 0.76], [12.7, 0.044, 0.052], mats["soft_wash_v52"], collection, bevel=0.001, shadow=False)
        if i % 2 == 0:
            add_box(f"V52_spine_high_square_lantern_secondary_diffuser_{i:02d}", [0, 8.75, z + 1.24], [0.82, 0.34, 0.82], mats.get("lantern") or mats["warm_screen"], collection, bevel=0.026, shadow=False)
            add_box(f"V52_spine_high_square_lantern_black_cap_{i:02d}", [0, 9.02, z + 1.24], [0.98, 0.070, 0.98], mats["black_steel"], collection, bevel=0.004)

    debug_log("V52 added taller sealed ceiling, high wall extensions, and higher coffer rhythm")


def add_entry_to_forum_buffer_layer(mats, collection):
    add_box("V52_entry_forum_buffer_wide_calm_stone_forecourt", [0, 0.318, 19.0], [18.8, 0.018, 9.8], mats["muted_stone"], collection, bevel=0.004, shadow=False)
    add_box("V52_entry_forum_buffer_transverse_brass_pause_line_north", [0, 0.340, 23.8], [14.2, 0.014, 0.045], mats["brass_fine"], collection, bevel=0.001, shadow=False)
    add_box("V52_entry_forum_buffer_transverse_shadow_joint_south", [0, 0.336, 14.2], [14.2, 0.012, 0.040], mats["drawer_shadow"], collection, bevel=0.001, shadow=False)

    for side, x, yaw in [("west", -8.70, math.pi / 2), ("east", 8.70, -math.pi / 2)]:
        sign = -1 if side == "west" else 1
        add_box(f"V52_entry_buffer_{side}_low_direction_island_black_base", [x, 0.48, 19.2], [2.85, 0.34, 1.10], mats["black_steel"], collection, bevel=0.012)
        add_box(f"V52_entry_buffer_{side}_honed_stone_direction_island_top", [x, 0.78, 19.2], [3.02, 0.16, 1.24], mats["marble_pbr"], collection, bevel=0.014)
        add_box(f"V52_entry_buffer_{side}_angled_frosted_route_face", [x - sign * 0.04, 1.06, 19.0], [0.060, 0.92, 2.26], mats["frosted_deep"], collection, bevel=0.006, shadow=False)
        add_box(f"V52_entry_buffer_{side}_thin_brass_direction_edge", [x - sign * 0.09, 1.34, 18.3], [0.032, 0.040, 1.42], mats["brass_fine"], collection, bevel=0.001, shadow=False)
        add_label(f"V52_entry_buffer_{side}_route_label", "GALLERIES", [x - sign * 0.13, 1.50, 19.58], 0.090, mats["label"], yaw=yaw, collection=collection)
        add_collision_box(f"COLLISION_V52_entry_buffer_{side}_low_direction_island_proxy", [x, 0.82, 19.2], [3.36, 1.64, 1.56], mats, collection)

    add_box("V52_entry_forum_buffer_high_black_threshold_frame", [0, 6.92, 14.3], [18.6, 0.24, 0.54], mats["black_steel"], collection, bevel=0.009)
    add_box("V52_entry_forum_buffer_walnut_inner_lintel", [0, 7.38, 14.0], [15.2, 0.22, 0.36], mats["dark_wood"], collection, bevel=0.008)
    add_box("V52_entry_forum_buffer_frosted_overhead_direction_blade", [0, 6.42, 14.12], [8.4, 0.52, 0.046], mats["frosted_deep"], collection, bevel=0.004, shadow=False)
    add_label("V52_entry_forum_buffer_overhead_label", "PUBLIC FORUM  /  GALLERY ROUTE", [0, 6.40, 14.18], 0.105, mats["label"], yaw=0, collection=collection)

    for side, x in [("west", -8.35), ("east", 8.35)]:
        sign = -1 if side == "west" else 1
        add_box(f"V52_entry_forum_buffer_{side}_thin_black_steel_side_jamb", [x, 3.78, 14.15], [0.16, 5.40, 0.36], mats["black_steel"], collection, bevel=0.010)
        add_box(f"V52_entry_forum_buffer_{side}_ivory_soft_inner_cheek", [x - sign * 0.13, 3.40, 14.05], [0.050, 3.95, 1.18], mats["upper_plaster"], collection, bevel=0.012)
        add_box(f"V52_entry_forum_buffer_{side}_warm_vertical_reveal", [x - sign * 0.17, 2.20, 14.25], [0.026, 1.70, 0.040], mats["soft_wash_v52"], collection, bevel=0.001, shadow=False)

    nav = bpy.data.objects.get("NAV_forum")
    if nav:
        set_three_position(nav, [0, 1.62, 12.2])
        nav["yaw"] = 0
        nav["V52Role"] = "forumNavigationMovedToClearBufferThreshold"
    add_nav_node("NAV_V52_entry_forum_buffer_decision_pause", [0, 1.62, 20.8], 0.0, nav_type="entryBufferDecision")
    debug_log("V52 added entry-to-forum buffer forecourt and moved forum nav pause deeper")


def add_route_bar(name, start, end, mats, collection, material_key="brass_fine", width=0.060):
    x1, z1 = start
    x2, z2 = end
    dx = x2 - x1
    dz = z2 - z1
    length = math.hypot(dx, dz)
    if length <= 0.001:
        return None
    mid_x = (x1 + x2) * 0.5
    mid_z = (z1 + z2) * 0.5
    yaw = -math.atan2(dz, dx)
    add_box(f"{name}_black_recess_shadow", [mid_x, 0.334, mid_z], [length + 0.20, 0.010, width + 0.070], mats["drawer_shadow"], collection, bevel=0.001, yaw=yaw, shadow=False)
    return add_box(name, [mid_x, 0.354, mid_z], [length, 0.014, width], mats[material_key], collection, bevel=0.001, yaw=yaw, shadow=False)


def add_six_zone_wayfinding_linkage(mats, collection):
    route_specs = [
        ("V52_route_primary_spine_entry_to_forum_clear_axis", (0.0, 57.2), (0.0, 15.0), "brass_fine", 0.070),
        ("V52_route_origin_threshold_wide_readable_branch", (-0.55, 43.5), (-17.7, 43.5), "brass_fine", 0.064),
        ("V52_route_craft_threshold_wide_readable_branch", (0.55, 43.5), (21.4, 43.5), "brass_fine", 0.064),
        ("V52_route_regions_diagonal_readable_branch", (1.2, 14.8), (25.5, 8.0), "brass_fine", 0.060),
        ("V52_route_characters_southwest_readable_branch", (-0.6, -17.8), (-15.8, -25.4), "brass_fine", 0.058),
        ("V52_route_heritage_south_readable_branch", (0.0, -17.8), (0.4, -28.0), "brass_fine", 0.058),
        ("V52_route_ai_lab_southeast_restrained_cyan_branch", (1.1, -18.4), (30.7, -28.4), "low_cyan_v52", 0.058),
    ]
    for name, start, end, material_key, width in route_specs:
        add_route_bar(name, start, end, mats, collection, material_key=material_key, width=width)

    decision_specs = [
        ("origin_craft", [0, 5.90, 43.5], "01 ORIGIN        03 CRAFT", 0.0),
        ("regions_forum", [0, 5.86, 15.0], "02 REGIONS    PUBLIC FORUM", -0.06),
        ("south_split", [0, 5.94, -18.6], "04 CHARACTERS     05 HERITAGE     06 AI LAB", 0.0),
    ]
    for suffix, pos, text, yaw in decision_specs:
        add_box(f"V52_overhead_direction_blade_{suffix}_black_steel_frame", pos, [9.2, 0.18, 0.14], mats["black_steel"], collection, bevel=0.006, yaw=yaw)
        add_box(f"V52_overhead_direction_blade_{suffix}_frosted_replaceable_face", [pos[0], pos[1] - 0.30, pos[2] + 0.040], [8.25, 0.54, 0.045], mats["frosted_deep"], collection, bevel=0.004, yaw=yaw, shadow=False)
        add_label(f"V52_overhead_direction_label_{suffix}", text, [pos[0], pos[1] - 0.32, pos[2] + 0.098], 0.104, mats["label"], yaw=yaw, collection=collection)

    add_nav_node("NAV_V52_north_origin_craft_readable_split", [0.0, 1.62, 43.5], 0.0, nav_type="routeSplit")
    add_nav_node("NAV_V52_mid_regions_forum_readable_split", [1.8, 1.62, 15.0], -0.28, nav_type="routeSplit")
    add_nav_node("NAV_V52_south_three_gallery_readable_split", [0.0, 1.62, -18.4], 0.0, nav_type="routeSplit")
    debug_log("V52 added clearer six-zone floor/overhead route linkage")


def add_wall_material_and_case_detail(mats, collection):
    for side, x, yaw, face_sign in [("west", -9.86, math.pi / 2, 1), ("east", 9.86, -math.pi / 2, -1)]:
        for i, z in enumerate([51.0, 45.0, 39.0, 33.0, 27.0, 21.0], start=1):
            add_box(f"V52_spine_{side}_wallcase_deep_glass_thickness_left_{i:02d}", [x + face_sign * 0.024, 2.58, z - 2.25], [0.024, 2.78, 0.032], mats["frosted_deep"], collection, bevel=0.001, shadow=False)
            add_box(f"V52_spine_{side}_wallcase_deep_glass_thickness_right_{i:02d}", [x + face_sign * 0.024, 2.58, z + 2.25], [0.024, 2.78, 0.032], mats["frosted_deep"], collection, bevel=0.001, shadow=False)
            add_box(f"V52_spine_{side}_wallcase_black_silicone_top_gasket_{i:02d}", [x + face_sign * 0.040, 3.98, z], [0.026, 0.036, 4.24], mats["drawer_shadow"], collection, bevel=0.001)
            add_box(f"V52_spine_{side}_wallcase_black_silicone_bottom_gasket_{i:02d}", [x + face_sign * 0.040, 1.16, z], [0.026, 0.036, 4.24], mats["drawer_shadow"], collection, bevel=0.001)
            for hinge_y in (1.56, 3.46):
                suffix = str(hinge_y).replace(".", "_")
                add_box(f"V52_spine_{side}_wallcase_brass_hinge_pin_{i:02d}_{suffix}", [x + face_sign * 0.058, hinge_y, z - 2.42], [0.022, 0.16, 0.070], mats["brass_fine"], collection, bevel=0.001)
            add_box(f"V52_spine_{side}_wallcase_flush_black_lock_{i:02d}", [x + face_sign * 0.062, 2.08, z + 2.28], [0.020, 0.18, 0.12], mats["black_steel"], collection, bevel=0.001)
            add_label(f"V52_spine_{side}_wallcase_replaceable_accession_tag_{i:02d}", f"{i:02d}", [x + face_sign * 0.074, 0.98, z - 1.40], 0.080, mats["label"], yaw=yaw, collection=collection)

    zone_detail_specs = [
        ("origin", -18.4, 43.5, math.pi / 2),
        ("craft", 21.4, 43.5, -math.pi / 2),
        ("regions", 24.8, 8.0, -math.pi / 2),
        ("characters", -15.8, -25.4, math.pi / 2),
        ("heritage", 0.4, -28.2, 0.0),
        ("ai_lab", 31.0, -28.4, -math.pi / 2),
    ]
    for zone, x, z, yaw in zone_detail_specs:
        for i, ox in enumerate([-0.52, 0.0, 0.52], start=1):
            add_box(f"V52_{zone}_threshold_artifact_linen_tray_{i:02d}", [x + ox * math.cos(yaw), 1.02, z - ox * math.sin(yaw)], [0.42, 0.030, 0.25], mats["linen_pad_v52"], collection, bevel=0.004, yaw=yaw, shadow=False)
            add_box(f"V52_{zone}_threshold_shadow_puppet_support_armature_{i:02d}", [x + ox * math.cos(yaw), 1.20, z - ox * math.sin(yaw)], [0.028, 0.34, 0.028], mats["brass_fine"], collection, bevel=0.001, yaw=yaw)
            add_box(f"V52_{zone}_threshold_matte_puppet_fragment_{i:02d}", [x + ox * math.cos(yaw), 1.36, z - ox * math.sin(yaw)], [0.16, 0.035, 0.24], mats["drawer_shadow"], collection, bevel=0.003, yaw=yaw, shadow=False)

    debug_log("V52 added wallcase hardware, gaskets, locks, accession tags, and artifact armatures")


def add_track_light_and_wall_wash_detail(mats, collection):
    lights = v42.v34.get_named_collection("render-only lighting")
    for i, z in enumerate([52.0, 46.0, 40.0, 34.0, 28.0, 22.0, 16.0, 8.0, -4.0, -16.0, -28.0], start=1):
        for side, x in [("west", -6.8), ("east", 6.8)]:
            add_box(f"V52_spine_{side}_raised_track_light_yoke_{i:02d}", [x, 6.10, z], [0.36, 0.050, 0.042], mats["black_steel"], collection, bevel=0.002)
            add_cylinder(f"V52_spine_{side}_raised_track_light_warm_lens_{i:02d}", [x, 5.92, z - 0.28], 0.088, 0.030, mats["soft_wash_v52"], vertices=28, bevel=0.002, collection=collection)

    fill_specs = [
        ("v52_entry_overall_soft_bright_but_not_hot", [0, 8.2, 43.0], [0, 1.2, 34.0], 245, 22.0),
        ("v52_forum_buffer_clearance_soft_fill", [0, 7.8, 18.0], [0, 1.2, 13.0], 210, 18.0),
        ("v52_forum_screen_warm_readability_lift", [0, 6.6, -4.5], [0, 1.4, -10.5], 180, 14.0),
        ("v52_six_zone_route_readability_fill", [0, 7.2, -12.0], [0, 1.1, -25.0], 145, 16.0),
    ]
    for suffix, pos, target, energy, size in fill_specs:
        add_area_light(f"V52_render_{suffix}", pos, target, energy, size, lights)

    debug_log("V52 added raised track lights and balanced high fill lights")


def smooth_protruding_wall_moments(mats, collection):
    masks = [
        ("west_forum_column_soft_ivory_face", -14.94, 11.0, 7.6),
        ("east_forum_column_soft_ivory_face", 14.94, 11.0, 7.6),
        ("west_entry_exit_soft_return_face", -14.70, 17.2, 4.2),
        ("east_entry_exit_soft_return_face", 14.70, 17.2, 4.2),
    ]
    for name, x, z, length in masks:
        sign = -1 if x < 0 else 1
        add_box(f"V52_{name}", [x, 3.62, z], [0.085, 4.28, length], mats["upper_plaster"], collection, bevel=0.018)
        add_box(f"V52_{name}_black_reveal_edge", [x - sign * 0.055, 5.65, z], [0.028, 0.050, length - 0.42], mats["ceiling_shadow"], collection, bevel=0.001)
        add_box(f"V52_{name}_low_warm_wall_wash", [x - sign * 0.065, 1.12, z], [0.026, 0.044, length - 0.60], mats["soft_wash_v52"], collection, bevel=0.001, shadow=False)

    debug_log("V52 added thin plaster masks and reveals to calm protruding wall/column moments")


def write_external_asset_record():
    V52_ASSET_DIR.mkdir(parents=True, exist_ok=True)
    source_polyhaven = ROOT / "public" / "assets" / "textures" / "gallery" / "v51" / "polyhaven"
    if not source_polyhaven.exists():
        source_polyhaven = ROOT / "public" / "assets" / "textures" / "gallery" / "v50" / "polyhaven"
    target_polyhaven = V52_ASSET_DIR / "polyhaven"
    if source_polyhaven.exists() and not target_polyhaven.exists():
        shutil.copytree(source_polyhaven, target_polyhaven)

    V52_ASSET_RECORD.write_text(
        """# Cloud Shadow Gallery V52 External Assets

Accessed: 2026-06-13

V52 is a gallery-scale, circulation, and material-carrier pass on V51. No complete external museum/gallery model is imported. The new roof lift, entry/forum buffer forecourt, set-back forum benches, route blades, wallcase hardware, artifact armatures, and wall masks are procedural Blender geometry.

## License Evidence

Poly Haven license page: https://polyhaven.com/license

V52 reuses the controlled Poly Haven CC0 PBR material archive already documented in V33/V47/V48/V49/V50/V51 records. Poly Haven assets are CC0 and commercially usable.

## Assets

| Asset | Source | Local files | License | V52 use |
| --- | --- | --- | --- | --- |
| wood_floor | https://polyhaven.com/a/wood_floor | `polyhaven/wood_floor` | CC0 | Deep walnut ceiling coffers, set-back benches, wall registers, and exhibit hardware. |
| grey_tiles | https://polyhaven.com/a/grey_tiles | `polyhaven/grey_tiles` | CC0 | Calmer public spine and buffer forecourt stone surfaces. |
| plastered_wall_04 | https://polyhaven.com/a/plastered_wall_04 | `polyhaven/plastered_wall_04` | CC0 | High wall extensions, softened protruding wall masks, and threshold return planes. |
| marble_01 | https://polyhaven.com/a/marble_01 | `polyhaven/marble_01` | CC0 | Low direction-island tops and honed threshold details. |

## Dynamic Content Boundary

V52 adds only physical carriers, wayfinding geometry, material detail, and placeholder artifact armatures. Images, video, and long text remain backend-driven through `ANCHOR_` nodes and runtime exhibit loading.
""",
        encoding="utf-8",
    )
    debug_log(f"V52 wrote external asset record: {V52_ASSET_RECORD}")


def add_v52_gallery_scale_and_material_layer():
    mats = build_v52_mats()
    tune_v52_scene_exposure(mats)
    soften_overbright_entry_and_old_low_lights()
    remove_forum_threshold_clutter()
    lift_existing_overhead_language()
    collection = create_collection("V52 gallery scale circulation and material fidelity layer")
    remove_or_relocate_crowded_forum_seating(mats, collection)
    add_taller_sealed_roof_and_wall_order(mats, collection)
    add_entry_to_forum_buffer_layer(mats, collection)
    add_six_zone_wayfinding_linkage(mats, collection)
    add_wall_material_and_case_detail(mats, collection)
    add_track_light_and_wall_wash_detail(mats, collection)
    smooth_protruding_wall_moments(mats, collection)
    write_external_asset_record()


def enforce_hidden_runtime_protocol_proxies():
    v50.enforce_hidden_runtime_protocol_proxies()
    mats = build_v52_mats()
    proxy_material = mats["transparent_proxy"]
    proxy_material.blend_method = "BLEND"
    proxy_material.show_transparent_back = False
    if hasattr(proxy_material, "use_screen_refraction"):
        proxy_material.use_screen_refraction = False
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
    original = v50.hide_overhead_for_roofcut()
    tokens = (
        "v52_global_high",
        "v52_spine_high",
        "v52_overhead",
        "v52_render",
        "v52_spine_west_raised_track",
        "v52_spine_east_raised_track",
        "v52_entry_forum_buffer_high",
        "v52_entry_forum_buffer_walnut_inner_lintel",
        "v52_entry_forum_buffer_frosted_overhead",
    )
    for obj in bpy.data.objects:
        lower = obj.name.lower()
        if obj.type != "MESH":
            continue
        if any(token in lower for token in tokens):
            original.setdefault(obj.name, obj.hide_render)
            obj.hide_render = True
    return original


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    enforce_hidden_runtime_protocol_proxies()
    cameras = {
        "roofcut": v37.add_render_camera("V52_camera_roofcut_scale_routes_and_thresholds", [0, 118, 0], [0, 0, 0], ortho=154),
        "entry": v37.add_render_camera("V52_camera_entry_taller_spine_clear_axis", [0, 1.72, 63.0], [0, 3.75, 22.0], lens=24),
        "forum": v37.add_render_camera("V52_camera_forum_buffer_and_setback_seating", [-6.6, 1.90, 23.0], [0, 3.20, -9.5], lens=25),
        "section": v37.add_render_camera("V52_camera_origin_craft_material_thresholds", [-8.4, 1.88, 50.2], [20.0, 3.25, 39.5], lens=23),
        "route": v37.add_render_camera("V52_camera_six_zone_route_guidance", [0.0, 1.88, 31.5], [5.0, 2.90, -30.0], lens=23),
        "detail": v37.add_render_camera("V52_camera_wallcase_hardware_and_material_detail", [-6.6, 1.72, 45.0], [-9.9, 2.38, 42.4], lens=34),
    }

    original = v42.hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    original.update(v42.hide_objects_for_roofcut(["v52_render", "v52_camera"]))
    overhead_original = hide_overhead_for_roofcut()
    for name, hide_render in overhead_original.items():
        original.setdefault(name, hide_render)
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v52-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        v42.restore_hide_render(original)

    for key in ("entry", "forum", "section", "route", "detail"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v52-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    DEBUG_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    DEBUG_LOG_PATH.write_text("", encoding="utf-8")
    debug_log("V52 open V51 source blend")
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    debug_log("V52 rename scene")
    v28.rename_scene_version(previous="V51", current="V52")
    debug_log("V52 apply open-hours render baseline")
    v30.set_open_hours_render_settings()
    debug_log("V52 add gallery scale, route, and material fidelity layer")
    add_v52_gallery_scale_and_material_layer()
    enforce_hidden_runtime_protocol_proxies()
    if render:
        debug_log("V52 render shots")
        render_shots()
    debug_log("V52 build scene done")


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
    print("V52 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v52-full-gallery-entry.png'}")


if __name__ == "__main__":
    main()
