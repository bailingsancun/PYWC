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
import build_v47_full_gallery as v47


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v47-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v48-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v48-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"
DEBUG_LOG_PATH = SHOT_DIR / "v48-build-debug.log"
V48_ASSET_DIR = ROOT / "public" / "assets" / "textures" / "gallery" / "v48"
V48_ASSET_RECORD = V48_ASSET_DIR / "EXTERNAL_ASSETS.md"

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
    return v47.mat_once(name, color, roughness, metallic, alpha, emission, emission_strength)


def material_by_tokens(*tokens, required=True):
    return v47.material_by_tokens(*tokens, required=required)


def add_box(name, pos, size, material, collection, bevel=0.0, yaw=0.0, shadow=True):
    return v47.add_box(name, pos, size, material, collection, bevel=bevel, yaw=yaw, shadow=shadow)


def add_cylinder(name, pos, radius, height, material, vertices=48, bevel=0.0, collection=None):
    return v47.add_cylinder(name, pos, radius, height, material, vertices=vertices, bevel=bevel, collection=collection)


def add_label(name, text, pos, size, material, yaw=0.0, collection=None, align="CENTER"):
    return v47.add_label(name, text, pos, size, material, yaw=yaw, collection=collection, align=align)


def add_area_light(name, pos, target, energy, size, collection):
    return v47.add_area_light(name, pos, target, energy, size, collection)


def assign(obj, material):
    if hasattr(obj.data, "materials"):
        obj.data.materials.clear()
        obj.data.materials.append(material)
    return obj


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


def three_position(obj):
    return [obj.location.x, obj.location.z, -obj.location.y]


def set_three_position(obj, pos):
    obj.location = base.three_loc(pos)


def build_v48_mats():
    mats = {
        "stone_pbr": material_by_tokens("polyhaven", "grey_tiles", required=False),
        "plaster_pbr": material_by_tokens("polyhaven", "plastered_wall_04", required=False),
        "wood_pbr": material_by_tokens("polyhaven", "wood_floor", required=False),
        "marble_pbr": material_by_tokens("polyhaven", "marble_01", required=False),
        "black": material_by_tokens("satin readable black steel", required=False),
        "shadow": material_by_tokens("black recessed architectural reveal", required=False),
        "brass": material_by_tokens("brushed brass", required=False),
        "glass": material_by_tokens("low iron case glass", required=False)
        or material_by_tokens("frosted museum glass", required=False),
        "screen": material_by_tokens("translucent shadow screen", required=False),
        "paper": material_by_tokens("archive warm paper", required=False),
        "label": material_by_tokens("warm etched label", required=False),
    }

    fallback = v47.build_v47_mats()
    for key, value in list(mats.items()):
        if value is None:
            fallback_key = key.replace("_pbr", "")
            mats[key] = fallback.get(key) or fallback.get(fallback_key)

    mats.update(
        {
            "ceiling_high": mat_once("V48 lifted sealed warm graphite acoustic roof plane", (0.047, 0.043, 0.037, 1), roughness=0.91),
            "ceiling_recess": mat_once("V48 lifted graphite service coffer panels", (0.145, 0.132, 0.110, 1), roughness=0.86),
            "route_brass": mat_once("V48 restrained honed brass route inlay", (0.30, 0.225, 0.12, 1), roughness=0.88, metallic=0.18),
            "route_cyan": mat_once(
                "V48 quiet blue green digital threshold edge",
                (0.035, 0.34, 0.38, 0.24),
                roughness=0.42,
                alpha=0.24,
                emission=(0.035, 0.26, 0.30, 1),
                emission_strength=0.28,
            ),
            "soft_wash": mat_once(
                "V48 soft warm wall wash lens",
                (1.0, 0.86, 0.58, 0.36),
                roughness=0.48,
                alpha=0.36,
                emission=(0.92, 0.58, 0.30, 1),
                emission_strength=0.80,
            ),
            "lantern": mat_once(
                "V48 dimmed square lantern warm frosted diffuser",
                (0.92, 0.80, 0.58, 0.36),
                roughness=0.62,
                alpha=0.36,
                emission=(0.82, 0.50, 0.25, 1),
                emission_strength=0.42,
            ),
            "frosted": mat_once("V48 layered frosted glass veil", (0.84, 0.93, 0.88, 0.24), roughness=0.24, alpha=0.24),
            "vellum": mat_once("V48 warm translucent vellum shadow layer", (0.88, 0.78, 0.58, 0.54), roughness=0.70, alpha=0.54),
            "leather": mat_once("V48 muted saddle leather theater pad", (0.29, 0.16, 0.095, 1), roughness=0.70),
            "transparent_proxy": mat_once("V48 transparent runtime proxy material", (0.0, 0.0, 0.0, 0.0), roughness=1.0, alpha=0.0),
        }
    )
    return mats


def tune_v48_materials_and_light(mats):
    scene = bpy.context.scene
    scene.view_settings.exposure = 0.98
    scene.view_settings.gamma = 1.0
    if scene.world:
        scene.world.color = (0.158, 0.142, 0.118)

    v37.set_principled(mats["stone_pbr"], base_color=(0.60, 0.59, 0.54, 1), roughness=0.86)
    v37.set_principled(mats["plaster_pbr"], base_color=(0.91, 0.875, 0.785, 1), roughness=0.89)
    v37.set_principled(mats["wood_pbr"], base_color=(0.255, 0.145, 0.082, 1), roughness=0.64)
    v37.set_principled(mats["marble_pbr"], base_color=(0.74, 0.70, 0.62, 1), roughness=0.70)
    v37.set_principled(mats["glass"], base_color=(0.88, 0.96, 0.90, 0.22), alpha=0.22, roughness=0.19)
    v37.set_principled(mats["screen"], base_color=(0.98, 0.92, 0.74, 0.48), alpha=0.48, emission_strength=0.42)

    lowered = 0
    for obj in bpy.data.objects:
        if obj.type != "LIGHT":
            continue
        lower = obj.name.lower()
        if "entry" in lower and any(token in lower for token in ("threshold", "spine", "corridor", "bright", "daylight")):
            obj.data.energy *= 0.46
            lowered += 1
        elif "lantern" in lower and "entry" in lower:
            obj.data.energy *= 0.58
            lowered += 1
    debug_log(f"V48 softened direct entry corridor light sources: {lowered}")


def lift_ceiling_and_overhead_language():
    moved = 0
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
        "light",
        "direction_blade",
    )
    for obj in bpy.data.objects:
        if obj.name.startswith(PROTECTED_PREFIXES) or obj.type not in {"MESH", "LIGHT"}:
            continue
        lower = obj.name.lower()
        if not any(token in lower for token in tokens):
            continue
        pos = three_position(obj)
        y = pos[1]
        if y < 4.45:
            continue
        if "wall" in lower and not any(token in lower for token in ("cove", "wash", "slot", "top_shadow", "ceiling", "roof")):
            continue
        if y < 5.35:
            delta = 0.42
        elif y < 6.55:
            delta = 0.62
        elif y < 7.75:
            delta = 0.78
        else:
            delta = 0.88
        pos[1] += delta
        set_three_position(obj, pos)
        moved += 1
    debug_log(f"V48 lifted ceiling, lantern, rail, and light language: {moved}")


def remove_entry_and_forum_visual_clutter():
    visual_tokens = (
        "entry_right_quiet_intro_bench",
        "entry_intro_bench",
        "entry_left_quiet_intro_bench",
        "entry_loose",
        "entry_corridor_chair",
        "entry_corridor_seat",
        "entry_center_model",
        "entry_center_plinth",
        "entry_central_plinth",
    )
    forum_tokens = (
        "forum_setback_west_crescent_seat",
        "forum_setback_east_crescent_seat",
        "forum_sidecrescent",
        "forum_row_",
    )
    removed = 0
    for obj in list(bpy.data.objects):
        lower = obj.name.lower()
        if any(token in lower for token in visual_tokens) or any(token in lower for token in forum_tokens):
            if safe_remove_object(obj, allow_protocol=False):
                removed += 1

    removed_collision = 0
    for obj in list(bpy.data.objects):
        lower = obj.name.lower()
        if obj.name.startswith("COLLISION_") and "forum_setback" in lower:
            if safe_remove_object(obj, allow_protocol=True):
                removed_collision += 1

    debug_log(f"V48 removed entry/forum visible clutter: {removed}; retired forum collision proxies: {removed_collision}")


def add_collision_box(name, pos, size, mats, collection):
    obj = add_box(name, pos, size, mats["transparent_proxy"], collection, bevel=0.0, shadow=False)
    obj.hide_render = True
    obj.hide_viewport = False
    obj["collisionType"] = "box"
    obj["runtimeRole"] = "protocolProxyHiddenByFrontend"
    obj["renderVisibility"] = "hiddenInBlenderPreviewAndRuntime"
    obj["V48Role"] = "runtimeCollisionProxyHiddenByFrontend"
    if hasattr(obj, "visible_camera"):
        obj.visible_camera = False
    if hasattr(obj, "visible_shadow"):
        obj.visible_shadow = False
    return obj


def add_nav_node(name, pos, yaw, pitch=-0.045):
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_type = "PLAIN_AXES"
    empty.empty_display_size = 0.35
    empty.location = base.three_loc(pos)
    empty.rotation_euler[2] = yaw
    empty["yaw"] = yaw
    empty["pitch"] = pitch
    empty["navType"] = "threshold"
    empty["V48Role"] = "curatedPauseNavigationNode"
    bpy.context.scene.collection.objects.link(empty)
    return empty


def add_shadow_lantern(name, x, z, mats, collection, scale=1.0):
    add_box(f"{name}_black_steel_cap", [x, 8.10, z], [1.10 * scale, 0.105, 1.10 * scale], mats["black"], collection, bevel=0.005)
    add_box(f"{name}_warm_frosted_square_diffuser", [x, 7.76, z], [0.92 * scale, 0.44, 0.92 * scale], mats["lantern"], collection, bevel=0.030, shadow=False)
    add_box(f"{name}_brass_drop_pin", [x, 8.36, z], [0.045, 0.42, 0.045], mats["route_brass"], collection, bevel=0.001)


def add_lifted_architectural_canopy(mats, collection):
    add_box("V48_global_lifted_continuous_sealed_museum_roof_plane", [0, 8.92, 0], [214.0, 0.20, 166.0], mats["ceiling_high"], collection, bevel=0.010)
    add_box("V48_global_lifted_recessed_shadow_service_field", [0, 8.56, 0], [196.0, 0.050, 148.0], mats["ceiling_recess"], collection, bevel=0.004)

    for x, side in [(-15.25, "west"), (15.25, "east")]:
        add_box(f"V48_entry_{side}_tall_plaster_volume_above_wallcase_completion", [x, 6.42, 41.0], [0.58, 3.25, 52.0], mats["plaster_pbr"], collection, bevel=0.012)
        add_box(f"V48_entry_{side}_high_warm_wall_wash_slot", [x * 0.992, 6.42, 41.0], [0.040, 0.060, 48.5], mats["soft_wash"], collection, bevel=0.001, shadow=False)

    for x, side in [(-12.55, "west"), (12.55, "east")]:
        for i, z in enumerate([57.2, 50.4, 43.6, 36.8, 30.0, 23.2], start=1):
            add_box(f"V48_entry_{side}_full_height_walnut_lattice_fin_{i:02d}", [x, 5.90, z], [0.18, 3.62, 0.16], mats["wood_pbr"], collection, bevel=0.004)

    for i, z in enumerate([58.0, 50.0, 42.0, 34.0, 26.0, 18.0, 10.0, -8.0, -24.0], start=1):
        scale = 1.22 if i in (1, 3, 6) else 0.92
        add_shadow_lantern(f"V48_lifted_spine_square_lantern_{i:02d}", 0, z, mats, collection, scale=scale)

    for z in [52.0, 36.0, 20.0, 4.0, -20.0]:
        add_box(f"V48_spine_high_black_acoustic_cross_beam_{int(z):02d}", [0, 8.26, z], [14.5, 0.16, 0.34], mats["black"], collection, bevel=0.005)
        add_box(f"V48_spine_high_walnut_secondary_cross_beam_{int(z):02d}", [0, 8.00, z - 0.72], [13.0, 0.12, 0.16], mats["wood_pbr"], collection, bevel=0.004)


def add_entry_vestibule_and_clear_axis(mats, collection):
    add_box("V48_entry_clear_axis_single_quiet_honed_stone_runner", [0, 0.236, 43.4], [6.10, 0.020, 36.8], mats["marble_pbr"], collection, bevel=0.004, shadow=False)
    add_box("V48_entry_clear_axis_muted_centerline_brass_thread", [0, 0.272, 43.4], [0.038, 0.014, 35.2], mats["route_brass"], collection, bevel=0.001, shadow=False)
    add_box("V48_entry_first_spatial_pause_transverse_shadow_joint", [0, 0.276, 51.5], [6.3, 0.014, 0.040], mats["shadow"], collection, bevel=0.001, shadow=False)
    add_box("V48_entry_second_spatial_pause_transverse_shadow_joint", [0, 0.276, 35.5], [6.3, 0.014, 0.040], mats["shadow"], collection, bevel=0.001, shadow=False)

    pockets = [
        ("west_outer", -11.35, 50.8, math.pi / 2, "PUBLIC MAP"),
        ("east_outer", 11.35, 50.8, -math.pi / 2, "TODAY"),
        ("west_inner", -11.35, 35.7, math.pi / 2, "ORIGIN"),
        ("east_inner", 11.35, 35.7, -math.pi / 2, "CRAFT"),
    ]
    for suffix, x, z, yaw, label in pockets:
        side = "west" if x < 0 else "east"
        add_box(f"V48_entry_{suffix}_side_alcove_floor_stone_field", [x, 0.245, z], [3.20, 0.018, 6.40], mats["stone_pbr"], collection, bevel=0.004, yaw=0, shadow=False)
        add_box(f"V48_entry_{suffix}_recessed_black_shadow_backplate", [x, 2.78, z], [0.20, 3.85, 5.65], mats["shadow"], collection, bevel=0.010)
        add_box(f"V48_entry_{suffix}_warm_vellum_dynamic_directory_plane", [x * 0.992, 2.86, z], [0.045, 2.45, 4.35], mats["vellum"], collection, bevel=0.006, shadow=False)
        add_box(f"V48_entry_{suffix}_walnut_lower_directory_ledge", [x * 0.990, 1.08, z], [0.30, 0.30, 4.75], mats["wood_pbr"], collection, bevel=0.012)
        add_box(f"V48_entry_{suffix}_brass_ledge_fine_line", [x * 0.986, 1.31, z], [0.036, 0.032, 4.15], mats["route_brass"], collection, bevel=0.001, shadow=False)
        add_label(f"V48_entry_{suffix}_small_wayfinding_label", label, [x * 0.984, 3.58, z], 0.135, mats["label"], yaw=yaw, collection=collection)
        add_collision_box(f"COLLISION_V48_entry_{suffix}_directory_wall_ledge_proxy", [x, 1.45, z], [0.86, 2.90, 5.85], mats, collection)

    for x, side in [(-8.45, "west"), (8.45, "east")]:
        for i, z in enumerate([47.0, 42.6, 38.2], start=1):
            add_box(f"V48_entry_{side}_floating_shadow_memory_panel_{i:02d}", [x, 2.72, z], [0.055, 1.70, 1.95], mats["frosted"], collection, bevel=0.006, shadow=False)
            add_box(f"V48_entry_{side}_floating_panel_black_pin_rail_{i:02d}", [x, 3.66, z], [0.070, 0.055, 1.65], mats["black"], collection, bevel=0.001)

    add_box("V48_entry_mid_spine_room_west_shadow_pilaster_clear_axis", [-7.35, 3.92, 29.2], [0.34, 6.25, 0.58], mats["black"], collection, bevel=0.012)
    add_box("V48_entry_mid_spine_room_east_shadow_pilaster_clear_axis", [7.35, 3.92, 29.2], [0.34, 6.25, 0.58], mats["black"], collection, bevel=0.012)
    add_box("V48_entry_mid_spine_room_walnut_lintel_view_break", [0, 7.12, 29.2], [15.2, 0.30, 0.62], mats["wood_pbr"], collection, bevel=0.014)
    add_box("V48_entry_mid_spine_room_high_frosted_spine_marker", [0, 5.74, 29.28], [7.2, 0.72, 0.045], mats["frosted"], collection, bevel=0.004, shadow=False)
    add_label("V48_entry_mid_spine_room_public_spine_label", "PUBLIC SPINE", [0, 5.71, 29.36], 0.145, mats["label"], yaw=0, collection=collection)
    add_box("V48_entry_mid_spine_room_west_side_plinth_off_axis", [-9.65, 0.56, 29.2], [2.40, 0.48, 1.05], mats["shadow"], collection, bevel=0.012)
    add_box("V48_entry_mid_spine_room_west_side_frosted_case_off_axis", [-9.65, 1.16, 29.2], [2.20, 0.74, 0.88], mats["glass"], collection, bevel=0.010, shadow=False)
    add_box("V48_entry_mid_spine_room_east_side_plinth_off_axis", [9.65, 0.56, 29.2], [2.40, 0.48, 1.05], mats["shadow"], collection, bevel=0.012)
    add_box("V48_entry_mid_spine_room_east_side_frosted_case_off_axis", [9.65, 1.16, 29.2], [2.20, 0.74, 0.88], mats["glass"], collection, bevel=0.010, shadow=False)
    add_collision_box("COLLISION_V48_entry_mid_spine_room_west_pilaster_proxy", [-7.35, 1.80, 29.2], [0.82, 3.60, 1.08], mats, collection)
    add_collision_box("COLLISION_V48_entry_mid_spine_room_east_pilaster_proxy", [7.35, 1.80, 29.2], [0.82, 3.60, 1.08], mats, collection)
    add_collision_box("COLLISION_V48_entry_mid_spine_room_west_side_case_proxy", [-9.65, 0.86, 29.2], [2.80, 1.72, 1.36], mats, collection)
    add_collision_box("COLLISION_V48_entry_mid_spine_room_east_side_case_proxy", [9.65, 0.86, 29.2], [2.80, 1.72, 1.36], mats, collection)

    add_nav_node("NAV_V48_entry_vestibule_public_map_pause", [-6.1, 1.62, 50.8], math.pi * 0.50)
    add_nav_node("NAV_V48_entry_spine_clear_axis_pause", [0, 1.62, 35.5], 0)
    add_nav_node("NAV_V48_entry_mid_spine_room_pause", [0, 1.62, 29.2], 0)


def add_forum_setback_and_front_room(mats, collection):
    nav = bpy.data.objects.get("NAV_forum")
    if nav:
        set_three_position(nav, [0, 1.62, 18.4])
        nav["yaw"] = 0
        nav["V48Role"] = "runtimeNavigationPointExpandedForumForecourt"

    add_box("V48_forum_expanded_public_forecourt_clear_floor", [0, 0.232, 13.2], [17.8, 0.020, 18.8], mats["marble_pbr"], collection, bevel=0.006, shadow=False)
    add_box("V48_forum_forecourt_entry_shadow_buffer_line", [0, 0.270, 20.8], [15.4, 0.014, 0.045], mats["shadow"], collection, bevel=0.001, shadow=False)
    add_box("V48_forum_forecourt_theater_threshold_brass_line", [0, 0.276, 3.6], [13.2, 0.014, 0.045], mats["route_brass"], collection, bevel=0.001, shadow=False)

    for x, side, yaw in [(-13.4, "west", -0.40), (13.4, "east", 0.40)]:
        wall_x = -16.25 if x < 0 else 16.25
        add_box(f"V48_forum_{side}_deep_side_acoustic_wood_return", [wall_x, 2.72, 5.2], [0.46, 4.70, 10.2], mats["wood_pbr"], collection, bevel=0.014)
        add_box(f"V48_forum_{side}_side_plaster_softening_leaf", [wall_x * 0.992, 2.95, 6.8], [0.035, 3.25, 6.6], mats["plaster_pbr"], collection, bevel=0.010)
        add_box(f"V48_forum_{side}_side_wall_warm_low_wash", [wall_x * 0.988, 1.55, 6.0], [0.040, 0.060, 8.8], mats["soft_wash"], collection, bevel=0.001, shadow=False)
        for row, z in enumerate([-6.3, -4.0, -1.7], start=1):
            prefix = f"V48_forum_setback_{side}_rear_bench_row_{row:02d}"
            add_box(f"{prefix}_black_steel_recessed_base", [x, 0.34, z], [3.35, 0.22, 0.90], mats["shadow"], collection, bevel=0.012, yaw=yaw)
            add_box(f"{prefix}_deep_walnut_body", [x, 0.63, z], [3.48, 0.38, 1.05], mats["wood_pbr"], collection, bevel=0.026, yaw=yaw)
            add_box(f"{prefix}_muted_leather_pad", [x, 0.86, z + 0.02], [3.08, 0.070, 0.67], mats["leather"], collection, bevel=0.014, yaw=yaw)
            add_box(f"{prefix}_slim_backrest", [x, 1.11, z - 0.40], [3.12, 0.46, 0.070], mats["wood_pbr"], collection, bevel=0.014, yaw=yaw)

    add_collision_box("COLLISION_V48_forum_west_rear_setback_seating_proxy", [-13.4, 0.78, -4.0], [4.6, 1.56, 7.0], mats, collection)
    add_collision_box("COLLISION_V48_forum_east_rear_setback_seating_proxy", [13.4, 0.78, -4.0], [4.6, 1.56, 7.0], mats, collection)

    add_box("V48_forum_entry_wide_shadow_theater_outer_threshold", [0, 4.30, 18.8], [18.7, 0.30, 0.62], mats["black"], collection, bevel=0.012)
    add_box("V48_forum_entry_high_walnut_shadow_theater_lintel", [0, 7.02, 18.8], [18.8, 0.34, 0.70], mats["wood_pbr"], collection, bevel=0.016)
    add_label("V48_forum_entry_overhead_shadow_theater_label", "SHADOW THEATER", [0, 6.18, 18.96], 0.215, mats["label"], yaw=0, collection=collection)
    add_nav_node("NAV_V48_forum_forecourt_buffer_pause", [0, 1.62, 10.2], 0)


def add_branch_floor_line(name, start, end, material, mats, collection, width=0.052):
    sx, sz = start
    ex, ez = end
    cx = (sx + ex) * 0.5
    cz = (sz + ez) * 0.5
    dx = ex - sx
    dz = ez - sz
    length = math.sqrt(dx * dx + dz * dz)
    yaw = math.atan2(dx, dz)
    add_box(name, [cx, 0.284, cz], [width, 0.014, length], material, collection, bevel=0.001, yaw=yaw, shadow=False)
    add_box(f"{name}_black_recess_shadow", [cx, 0.268, cz], [width + 0.050, 0.010, length + 0.16], mats["shadow"], collection, bevel=0.001, yaw=yaw, shadow=False)


def add_threshold_front_room(prefix, label, number, pos, orientation, mats, collection, accent="brass"):
    x, z = pos
    accent_mat = mats["route_cyan"] if accent == "cyan" else mats["route_brass"]
    if orientation == "east":
        yaw = -math.pi / 2
        sign = 1
        front_x = x - 3.8
        add_box(f"{prefix}_front_room_honed_stone_threshold_field", [front_x, 0.238, z], [7.2, 0.018, 8.8], mats["marble_pbr"], collection, bevel=0.004, shadow=False)
        add_box(f"{prefix}_front_room_black_shadow_side_cheek_north", [front_x + 0.4, 2.86, z - 4.85], [6.8, 4.85, 0.30], mats["shadow"], collection, bevel=0.010)
        add_box(f"{prefix}_front_room_walnut_side_cheek_south", [front_x + 0.4, 2.86, z + 4.85], [6.8, 4.85, 0.30], mats["wood_pbr"], collection, bevel=0.010)
        label_pos = [x - 1.28, 3.50, z]
        nav_pos = [x - 6.1, 1.62, z]
        route_start = [0.8, z]
        route_end = [x - 6.6, z]
        panel_pos = [x - 5.6, z + 3.65]
    elif orientation == "west":
        yaw = math.pi / 2
        sign = -1
        front_x = x + 3.8
        add_box(f"{prefix}_front_room_honed_stone_threshold_field", [front_x, 0.238, z], [7.2, 0.018, 8.8], mats["marble_pbr"], collection, bevel=0.004, shadow=False)
        add_box(f"{prefix}_front_room_walnut_side_cheek_north", [front_x - 0.4, 2.86, z - 4.85], [6.8, 4.85, 0.30], mats["wood_pbr"], collection, bevel=0.010)
        add_box(f"{prefix}_front_room_black_shadow_side_cheek_south", [front_x - 0.4, 2.86, z + 4.85], [6.8, 4.85, 0.30], mats["shadow"], collection, bevel=0.010)
        label_pos = [x + 1.28, 3.50, z]
        nav_pos = [x + 6.1, 1.62, z]
        route_start = [-0.8, z]
        route_end = [x + 6.6, z]
        panel_pos = [x + 5.6, z + 3.65]
    else:
        yaw = 0
        sign = 0
        front_z = z + 3.8
        add_box(f"{prefix}_front_room_honed_stone_threshold_field", [x, 0.238, front_z], [9.0, 0.018, 7.2], mats["marble_pbr"], collection, bevel=0.004, shadow=False)
        add_box(f"{prefix}_front_room_walnut_side_cheek_west", [x - 4.95, 2.86, front_z - 0.4], [0.30, 4.85, 6.8], mats["wood_pbr"], collection, bevel=0.010)
        add_box(f"{prefix}_front_room_black_shadow_side_cheek_east", [x + 4.95, 2.86, front_z - 0.4], [0.30, 4.85, 6.8], mats["shadow"], collection, bevel=0.010)
        label_pos = [x, 3.50, z + 1.28]
        nav_pos = [x, 1.62, z + 6.1]
        route_start = [x, -20.0]
        route_end = [x, z + 6.6]
        panel_pos = [x + 3.65, z + 5.6]

    if orientation in {"east", "west"}:
        add_box(f"{prefix}_front_room_high_walnut_lintel", [x, 6.88, z], [0.46, 0.34, 9.4], mats["wood_pbr"], collection, bevel=0.014)
        add_box(f"{prefix}_front_room_frosted_runtime_zone_veil", [x + sign * -0.06, 3.72, z], [0.048, 1.58, 5.35], mats["frosted"], collection, bevel=0.006, shadow=False)
        add_box(f"{prefix}_front_room_floor_threshold_accent_bar", [x + sign * -1.4, 0.286, z], [0.045, 0.014, 8.0], accent_mat, collection, bevel=0.001, shadow=False)
    else:
        add_box(f"{prefix}_front_room_high_walnut_lintel", [x, 6.88, z], [9.4, 0.34, 0.46], mats["wood_pbr"], collection, bevel=0.014)
        add_box(f"{prefix}_front_room_frosted_runtime_zone_veil", [x, 3.72, z], [5.35, 1.58, 0.048], mats["frosted"], collection, bevel=0.006, shadow=False)
        add_box(f"{prefix}_front_room_floor_threshold_accent_bar", [x, 0.286, z + 1.4], [8.0, 0.014, 0.045], accent_mat, collection, bevel=0.001, shadow=False)

    add_label(f"{prefix}_front_room_zone_number_{number:02d}", f"{number:02d}", label_pos, 0.31, accent_mat, yaw=yaw, collection=collection)
    add_label(f"{prefix}_front_room_zone_label", label, [label_pos[0], 2.93, label_pos[2]], 0.165, mats["label"], yaw=yaw, collection=collection)
    add_branch_floor_line(f"{prefix}_curated_branch_route_line", route_start, route_end, accent_mat, mats, collection, width=0.052)

    px, pz = panel_pos
    if orientation in {"east", "west"}:
        add_box(f"{prefix}_side_front_room_low_vitrine_black_base", [px, 0.56, pz], [3.20, 0.44, 0.86], mats["shadow"], collection, bevel=0.012)
        add_box(f"{prefix}_side_front_room_low_vitrine_glass_bonnet", [px, 1.12, pz], [3.06, 0.72, 0.78], mats["glass"], collection, bevel=0.010, shadow=False)
        add_box(f"{prefix}_side_front_room_low_vitrine_internal_warm_pad", [px, 1.00, pz], [2.66, 0.045, 0.50], mats["paper"], collection, bevel=0.004, shadow=False)
        add_collision_box(f"COLLISION_{prefix}_side_front_room_low_vitrine_proxy", [px, 0.80, pz], [3.50, 1.60, 1.20], mats, collection)
    else:
        add_box(f"{prefix}_side_front_room_low_vitrine_black_base", [px, 0.56, pz], [0.86, 0.44, 3.20], mats["shadow"], collection, bevel=0.012)
        add_box(f"{prefix}_side_front_room_low_vitrine_glass_bonnet", [px, 1.12, pz], [0.78, 0.72, 3.06], mats["glass"], collection, bevel=0.010, shadow=False)
        add_box(f"{prefix}_side_front_room_low_vitrine_internal_warm_pad", [px, 1.00, pz], [0.50, 0.045, 2.66], mats["paper"], collection, bevel=0.004, shadow=False)
        add_collision_box(f"COLLISION_{prefix}_side_front_room_low_vitrine_proxy", [px, 0.80, pz], [1.20, 1.60, 3.50], mats, collection)

    add_nav_node(f"NAV_{prefix}_front_room_pause", nav_pos, yaw)


def add_zone_transition_system(mats, collection):
    specs = [
        ("V48_origin_threshold", "ORIGIN", 1, (-21.25, 43.5), "west", "brass"),
        ("V48_craft_threshold", "CRAFT", 3, (24.15, 43.5), "east", "brass"),
        ("V48_regions_threshold", "REGIONS", 2, (27.20, 8.0), "east", "brass"),
        ("V48_characters_threshold", "CHARACTERS", 4, (-18.30, -25.4), "west", "brass"),
        ("V48_heritage_threshold", "HERITAGE", 5, (0.4, -28.4), "south", "brass"),
        ("V48_ai_lab_threshold", "AI LAB", 6, (33.6, -28.4), "east", "cyan"),
    ]
    for spec in specs:
        prefix, label, number, pos, orientation, accent = spec
        add_threshold_front_room(prefix, label, number, pos, orientation, mats, collection, accent=accent)

    overhead_nodes = [
        ("north_pair", 44.0, "01 ORIGIN   |   03 CRAFT"),
        ("public_forum", 18.2, "PUBLIC FORUM"),
        ("regions", 8.0, "02 REGIONS"),
        ("south_pair", -25.6, "04 CHARACTERS   |   05 HERITAGE   |   06 AI LAB"),
    ]
    for suffix, z, text in overhead_nodes:
        add_box(f"V48_spine_overhead_front_room_direction_blade_{suffix}_black_frame", [0, 6.02, z], [8.8, 0.20, 0.13], mats["black"], collection, bevel=0.006)
        add_box(f"V48_spine_overhead_front_room_direction_blade_{suffix}_frosted_face", [0, 5.72, z + 0.025], [7.85, 0.58, 0.046], mats["frosted"], collection, bevel=0.004, shadow=False)
        add_label(f"V48_spine_overhead_front_room_direction_label_{suffix}", text, [0, 5.70, z + 0.085], 0.132, mats["label"], yaw=0, collection=collection)


def add_wall_harmony_and_material_detail(mats, collection):
    detail_masks = [
        ("origin_spine_outer_corner", -17.95, 3.45, 38.0, 0.42, 5.8, 10.5),
        ("craft_spine_outer_corner", 20.85, 3.45, 38.0, 0.42, 5.8, 10.5),
        ("regions_spine_outer_corner", 24.15, 3.45, 8.0, 0.42, 5.8, 10.0),
        ("characters_spine_outer_corner", -15.15, 3.45, -25.4, 0.42, 5.8, 9.8),
        ("ai_lab_spine_outer_corner", 30.60, 3.45, -28.4, 0.42, 5.8, 9.8),
        ("heritage_cross_gallery_clean_return", 0.4, 3.45, -24.80, 9.8, 5.8, 0.42),
    ]
    for name, x, y, z, sx, sy, sz in detail_masks:
        add_box(f"V48_wall_harmony_{name}_plaster_return_plane", [x, y, z], [sx, sy, sz], mats["plaster_pbr"], collection, bevel=0.016)
        if sx < sz:
            add_box(f"V48_wall_harmony_{name}_vertical_black_shadow_reveal", [x, y + sy * 0.48, z], [0.050, 0.060, max(0.4, sz - 0.55)], mats["shadow"], collection, bevel=0.001)
        else:
            add_box(f"V48_wall_harmony_{name}_horizontal_black_shadow_reveal", [x, y + sy * 0.48, z], [max(0.4, sx - 0.55), 0.060, 0.050], mats["shadow"], collection, bevel=0.001)

    for i, z in enumerate([58.0, 50.0, 42.0, 34.0, 26.0, 18.0, 10.0, 2.0, -10.0, -22.0], start=1):
        add_box(f"V48_spine_large_format_stone_slab_micro_joint_{i:02d}", [0, 0.292, z], [8.3, 0.010, 0.016], mats["shadow"], collection, bevel=0.001, shadow=False)
        add_box(f"V48_spine_floor_edge_brass_locator_pair_{i:02d}_west", [-4.22, 0.306, z], [0.26, 0.012, 0.026], mats["route_brass"], collection, bevel=0.001, shadow=False)
        add_box(f"V48_spine_floor_edge_brass_locator_pair_{i:02d}_east", [4.22, 0.306, z], [0.26, 0.012, 0.026], mats["route_brass"], collection, bevel=0.001, shadow=False)


def add_v48_light_balance(mats):
    lights = v42.v34.get_named_collection("render-only lighting")
    light_specs = [
        ("v48_lifted_entry_spine_soft_high_fill", [0, 8.20, 45.0], [0, 1.2, 36.0], 430, 25.0),
        ("v48_entry_side_alcove_warm_wall_lift", [-9.5, 4.65, 44.0], [-12.0, 2.1, 44.0], 135, 8.0),
        ("v48_entry_side_alcove_warm_wall_lift_east", [9.5, 4.65, 44.0], [12.0, 2.1, 44.0], 135, 8.0),
        ("v48_expanded_forum_forecourt_soft_fill", [0, 7.70, 12.0], [0, 1.0, 9.0], 390, 18.0),
        ("v48_threshold_front_rooms_guidance_fill", [0, 7.80, 39.0], [2.0, 1.2, 39.0], 330, 18.0),
        ("v48_south_threshold_front_rooms_guidance_fill", [8.0, 7.80, -25.0], [2.0, 1.2, -27.0], 300, 18.0),
    ]
    for suffix, pos, target, energy, size in light_specs:
        add_area_light(f"V48_render_{suffix}", pos, target, energy, size, lights)


def write_external_asset_record():
    V48_ASSET_DIR.mkdir(parents=True, exist_ok=True)
    source_polyhaven = ROOT / "public" / "assets" / "textures" / "gallery" / "v47" / "polyhaven"
    if not source_polyhaven.exists():
        source_polyhaven = ROOT / "public" / "assets" / "textures" / "gallery" / "v33" / "polyhaven"
    target_polyhaven = V48_ASSET_DIR / "polyhaven"
    if source_polyhaven.exists() and not target_polyhaven.exists():
        shutil.copytree(source_polyhaven, target_polyhaven)

    V48_ASSET_RECORD.write_text(
        """# Cloud Shadow Gallery V48 External Assets

Accessed: 2026-06-13

V48 reuses controlled Poly Haven CC0 PBR material maps already present in the Cloud Shadow gallery asset library. No complete museum/gallery model was imported. Exhibition fixtures, thresholds, lighting, ceilings, vitrines, and wayfinding modules are procedurally generated in Blender so the main gallery keeps a consistent contemporary oriental shadow-puppet museum language.

## License Evidence

Poly Haven license page: https://polyhaven.com/license

The existing project asset records for V33 and V47 document these Poly Haven assets as CC0 and usable for commercial work without attribution. V48 copies the same local CC0 material archive for standalone version tracking.

## Assets

| Asset | Source | Local files | License | V48 use |
| --- | --- | --- | --- | --- |
| wood_floor | https://polyhaven.com/a/wood_floor | `polyhaven/wood_floor` | CC0 | Deep walnut baffles, lattice fins, theater seating, lintels, and side front-room furniture. |
| grey_tiles | https://polyhaven.com/a/grey_tiles | `polyhaven/grey_tiles` | CC0 | Large-format gallery stone floor and public spine paving. |
| plastered_wall_04 | https://polyhaven.com/a/plastered_wall_04 | `polyhaven/plastered_wall_04` | CC0 | Warm ivory high wall completions, returns, and wall harmony masks. |
| marble_01 | https://polyhaven.com/a/marble_01 | `polyhaven/marble_01` | CC0 | Honed entry runner, forum forecourt, and zone threshold front rooms. |

## Dynamic Content Boundary

The GLB still contains only anchor placeholders, frosted runtime planes, and generated architectural fixtures. Images, video, and long text remain backend-driven through the existing `ANCHOR_` protocol and are not baked into this model.
""",
        encoding="utf-8",
    )
    debug_log(f"V48 wrote external asset record: {V48_ASSET_RECORD}")


def add_v48_spatial_upgrade_layer():
    mats = build_v48_mats()
    tune_v48_materials_and_light(mats)
    lift_ceiling_and_overhead_language()
    remove_entry_and_forum_visual_clutter()

    collection = create_collection("V48 entry vestibules lifted hall threshold front rooms")
    add_lifted_architectural_canopy(mats, collection)
    add_entry_vestibule_and_clear_axis(mats, collection)
    add_forum_setback_and_front_room(mats, collection)
    add_zone_transition_system(mats, collection)
    add_wall_harmony_and_material_detail(mats, collection)
    add_v48_light_balance(mats)
    write_external_asset_record()


def enforce_hidden_runtime_protocol_proxies():
    mats = build_v48_mats()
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
    original = {}
    tokens = (
        "ceiling",
        "roof",
        "lid",
        "baffle",
        "lantern",
        "track",
        "cove",
        "graze",
        "slot",
        "overhead",
        "service",
        "high_square_lantern",
        "lifted_spine_square_lantern",
        "acoustic_cross_beam",
    )
    for obj in bpy.data.objects:
        lower = obj.name.lower()
        if obj.type == "LIGHT":
            original[obj.name] = obj.hide_render
            obj.hide_render = True
            continue
        if obj.type != "MESH":
            continue
        pos = three_position(obj)
        is_high = pos[1] > 4.70
        is_named_overhead = any(token in lower for token in tokens)
        if not (is_high or is_named_overhead):
            continue
        if "wall" in lower and not any(token in lower for token in ("ceiling", "roof", "lid", "cove", "graze", "slot", "top_shadow", "high_reveal")):
            continue
        original[obj.name] = obj.hide_render
        obj.hide_render = True
    return original


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    enforce_hidden_runtime_protocol_proxies()
    cameras = {
        "roofcut": v37.add_render_camera("V48_camera_roofcut_front_rooms_and_clear_routes", [0, 118, 0], [0, 0, 0], ortho=154),
        "entry": v37.add_render_camera("V48_camera_entry_vestibule_clear_axis_lifted_hall", [0, 1.72, 63.0], [0, 3.45, 24.0], lens=24),
        "forum": v37.add_render_camera("V48_camera_forum_expanded_forecourt_setback_seating", [-6.2, 1.90, 21.0], [0, 3.00, -9.5], lens=25),
        "section": v37.add_render_camera("V48_camera_origin_craft_threshold_front_rooms", [-8.4, 1.88, 50.2], [20.0, 3.15, 39.5], lens=23),
        "route": v37.add_render_camera("V48_camera_south_routes_threshold_front_rooms", [0.0, 1.88, 31.5], [5.0, 2.80, -30.0], lens=23),
        "detail": v37.add_render_camera("V48_camera_entry_alcove_material_detail", [-7.0, 1.76, 52.5], [-12.1, 2.95, 49.8], lens=31),
    }

    original = v42.hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    original.update(v42.hide_objects_for_roofcut(["v48_global_lifted", "v48_lifted_spine", "v48_spine_high", "v48_render"]))
    overhead_original = hide_overhead_for_roofcut()
    for name, hide_render in overhead_original.items():
        original.setdefault(name, hide_render)
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v48-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        v42.restore_hide_render(original)

    for key in ("entry", "forum", "section", "route", "detail"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v48-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    DEBUG_LOG_PATH.write_text("", encoding="utf-8")
    debug_log("V48 open V47 source blend")
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    debug_log("V48 rename scene")
    v28.rename_scene_version(previous="V47", current="V48")
    debug_log("V48 apply open-hours render baseline")
    v30.set_open_hours_render_settings()
    debug_log("V48 add lifted hall, clear entry axis, forum setback, front-room thresholds")
    add_v48_spatial_upgrade_layer()
    enforce_hidden_runtime_protocol_proxies()
    if render:
        debug_log("V48 render shots")
        render_shots()
    debug_log("V48 build scene done")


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
    print("V48 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v48-full-gallery-entry.png'}")


if __name__ == "__main__":
    main()
