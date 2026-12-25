import json
import math
import sys
from pathlib import Path

import bpy
import mathutils

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

import build_v22_full_gallery as base
import build_v28_full_gallery as v28
import build_v30_full_gallery as v30
import build_v37_full_gallery as v37
import build_v60_full_gallery as v60


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v61-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v62-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v62-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"
DEBUG_LOG_PATH = SHOT_DIR / "v62-build-debug.log"
ASSET_RECORD = ROOT / "public" / "assets" / "textures" / "gallery" / "v62" / "EXTERNAL_ASSETS.md"

PROTECTED_PREFIXES = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")
PLAYER_RADIUS = 0.92
MAIN_AXIS_CLEAR_HALF_WIDTH = 3.4
MAIN_AXIS_START_Z = 58.0
MAIN_AXIS_END_Z = -24.0
FORUM_OPENING_Z_MIN = 4.2
FORUM_OPENING_Z_MAX = 18.2


def debug_log(message):
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    with DEBUG_LOG_PATH.open("a", encoding="utf-8") as handle:
        handle.write(message + "\n")
    print(message, flush=True)


def create_collection(name):
    existing = bpy.data.collections.get(name)
    if existing:
        return existing
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def material_once(name, color, *, roughness=0.86, metallic=0.0, alpha=1.0, emission=None, emission_strength=0.0):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    material = base.mat_principled(
        name,
        color,
        roughness=roughness,
        metallic=metallic,
        alpha=alpha,
        emission=emission,
        emission_strength=emission_strength,
    )
    material.blend_method = "BLEND" if alpha < 1 else "OPAQUE"
    material.show_transparent_back = False
    return material


def make_materials():
    return {
        "stone": material_once("V62 warm gray honed stone - reused architectural base", (0.50, 0.47, 0.40, 1), roughness=0.92),
        "ivory": material_once("V62 warm ivory plaster wall - side forum insert", (0.72, 0.68, 0.58, 1), roughness=0.94),
        "wood": material_once("V62 deep rosewood trim - side shadow theater", (0.36, 0.14, 0.055, 1), roughness=0.70),
        "black": material_once("V62 satin black steel - side theater frame", (0.015, 0.014, 0.012, 1), roughness=0.62, metallic=0.35),
        "brass": material_once("V62 muted brass wayfinding and label strips", (0.92, 0.67, 0.32, 1), roughness=0.52, metallic=0.45),
        "screen": material_once("V62 frosted translucent shadow screen", (0.80, 0.85, 0.80, 0.52), roughness=0.78, alpha=0.52),
        "glass": material_once("V62 pale frosted glass route directory", (0.78, 0.88, 0.88, 0.34), roughness=0.42, alpha=0.34),
        "light": material_once("V62 warm integrated lens emission", (1.0, 0.83, 0.50, 1), roughness=0.32, emission=(1.0, 0.74, 0.34, 1), emission_strength=1.1),
        "cyan": material_once("V62 restrained cyan projection edge", (0.16, 0.75, 0.82, 0.68), roughness=0.45, alpha=0.68, emission=(0.05, 0.55, 0.70, 1), emission_strength=0.55),
        "shadow": material_once("V62 deep shadow reveal", (0.028, 0.023, 0.018, 1), roughness=0.9),
        "proxy": material_once("V62 transparent runtime collision proxy material", (0, 0, 0, 0), alpha=0.0),
    }


def assign(obj, material):
    if obj.type == "MESH" and hasattr(obj.data, "materials"):
        obj.data.materials.clear()
        obj.data.materials.append(material)
    return obj


def is_protocol_object(obj):
    return obj.name.startswith(PROTECTED_PREFIXES)


def safe_remove_object(obj):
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


def add_box(name, pos, size, material, collection, bevel=0.0, yaw=0.0, shadow=True):
    return v60.add_box(name, pos, size, material, collection, bevel=bevel, yaw=yaw, shadow=shadow)


def add_label(name, text, pos, size, material, collection, yaw=0.0, align="CENTER"):
    return v60.add_label(name, text, pos, size, material, collection, yaw=yaw, align=align)


def add_collision_box(name, pos, size, material, collection, yaw=0.0):
    obj = add_box(name, pos, size, material, collection, bevel=0.0, yaw=yaw, shadow=False)
    obj.hide_render = True
    obj.hide_viewport = False
    obj.display_type = "WIRE"
    obj["runtimeRole"] = "collisionProxy"
    obj["renderVisibility"] = "hiddenInBlenderPreviewAndRuntime"
    obj["v62Collision"] = "alignedToV62VisibleArchitecture"
    return obj


def set_three_position(obj, pos):
    obj.location = base.three_vec(pos)


def box_from_object(obj):
    corners = [obj.matrix_world @ mathutils.Vector(corner) for corner in obj.bound_box]
    return {
        "id": obj.name,
        "minX": min(c.x for c in corners),
        "maxX": max(c.x for c in corners),
        "minZ": min(-c.y for c in corners),
        "maxZ": max(-c.y for c in corners),
        "minY": min(c.z for c in corners),
        "maxY": max(c.z for c in corners),
    }


def overlaps_full_main_axis(box, radius=0.0):
    return (
        box["maxX"] + radius > -MAIN_AXIS_CLEAR_HALF_WIDTH
        and box["minX"] - radius < MAIN_AXIS_CLEAR_HALF_WIDTH
        and box["maxZ"] + radius > MAIN_AXIS_END_Z
        and box["minZ"] - radius < MAIN_AXIS_START_Z
    )


def remove_objects_by_tokens(tokens, *, skip_protocol=True):
    removed = []
    lowered_tokens = tuple(token.lower() for token in tokens)
    for obj in list(bpy.data.objects):
        if skip_protocol and is_protocol_object(obj):
            continue
        lower = obj.name.lower()
        if not any(token in lower for token in lowered_tokens):
            continue
        removed.append(obj.name)
        safe_remove_object(obj)
    return removed


def remove_inherited_collisions():
    removed = []
    for obj in list(bpy.data.objects):
        if not obj.name.startswith("COLLISION_"):
            continue
        removed.append(obj.name)
        safe_remove_object(obj)
    debug_log(f"V62 removed inherited collision proxies before rebuild: {len(removed)}")
    return removed


def remove_old_forum_from_main_axis():
    removed = remove_objects_by_tokens(
        (
            "forum_",
            "shadow_theater",
            "shadow theatre",
            "render_forum",
            "camera_forum",
        )
    )
    debug_log(f"V62 removed old end-of-axis forum visible/light/camera objects: {len(removed)}")
    return removed


def replace_west_spine_wall_with_forum_opening(mats):
    removed = remove_objects_by_tokens(
        (
            "spine_west_continuous_gray_stone_datum",
            "spine_west_tall_warm_ivory_upper_wall",
            "spine_west_black_reveal_above_stone",
            "spine_west_low_wallwash_fixture",
            "spine_west_high_rosewood_curatorial_band",
            "spine_west_thin_black_shadow_gap_below_ceiling",
        )
    )
    collection = create_collection("V62 west spine segmented wall with side forum opening")

    north_center = (FORUM_OPENING_Z_MAX + 59.0) * 0.5
    north_size = 59.0 - FORUM_OPENING_Z_MAX
    south_center = (-59.0 + FORUM_OPENING_Z_MIN) * 0.5
    south_size = FORUM_OPENING_Z_MIN - (-59.0)

    for suffix, center_z, size_z in (("north", north_center, north_size), ("south", south_center, south_size)):
        add_box(f"V62_spine_west_segmented_gray_stone_datum_{suffix}_forum_gap", [-7.28, 0.92, center_z], [0.18, 0.90, size_z], mats["stone"], collection, bevel=0.006)
        add_box(f"V62_spine_west_segmented_ivory_upper_wall_{suffix}_forum_gap", [-7.25, 3.52, center_z], [0.08, 4.30, size_z], mats["ivory"], collection, bevel=0.004)
        add_box(f"V62_spine_west_segmented_black_reveal_{suffix}_forum_gap", [-7.20, 1.42, center_z], [0.04, 0.07, size_z - 0.4], mats["shadow"], collection, bevel=0.001)
        add_box(f"V62_spine_west_segmented_low_wallwash_slot_{suffix}_forum_gap", [-7.19, 1.58, center_z], [0.03, 0.05, size_z - 0.8], mats["light"], collection, bevel=0.001, shadow=False)
        add_box(f"V62_spine_west_segmented_high_rosewood_band_{suffix}_forum_gap", [-7.18, 5.86, center_z], [0.06, 0.22, size_z - 0.8], mats["wood"], collection, bevel=0.004)
        add_box(f"V62_spine_west_segmented_ceiling_shadow_gap_{suffix}_forum_gap", [-7.18, 7.34, center_z], [0.04, 0.12, size_z - 0.8], mats["shadow"], collection, bevel=0.001)

    for suffix, z in (("north", FORUM_OPENING_Z_MAX), ("south", FORUM_OPENING_Z_MIN)):
        add_box(f"V62_forum_side_opening_black_steel_{suffix}_jamb_on_spine_wall", [-7.18, 3.82, z], [0.30, 6.05, 0.26], mats["black"], collection, bevel=0.010)
    add_box("V62_forum_side_opening_black_steel_high_lintel_off_axis", [-7.18, 6.92, 11.2], [0.34, 0.34, 14.4], mats["black"], collection, bevel=0.012)
    add_label("V62_forum_side_opening_brass_label_shadow_theater", "SHADOW THEATER", [-7.02, 5.70, 11.2], 0.120, mats["brass"], collection, yaw=-math.pi / 2)

    debug_log(f"V62 replaced west continuous spine wall with side forum opening; removed {len(removed)} wall strips")
    return removed


def add_side_shadow_theater(mats):
    collection = create_collection("V62 side open shadow theater forum")
    lights = create_collection("V62 side forum warm lighting")

    add_box("V62_center_hall_clear_decision_plaza_floor_not_obstacle", [0, 0.548, -2.0], [7.4, 0.014, 15.2], mats["stone"], collection, bevel=0.003, shadow=False)
    add_box("V62_center_hall_south_axis_continuation_brass_line", [0, 0.566, -11.0], [0.060, 0.016, 26.0], mats["brass"], collection, bevel=0.001, shadow=False)
    add_box("V62_center_hall_west_forum_branch_black_inlay_bed", [-12.0, 0.560, 11.2], [16.8, 0.012, 0.24], mats["shadow"], collection, bevel=0.001, shadow=False)
    add_box("V62_center_hall_west_forum_branch_brass_turn_line", [-12.0, 0.580, 11.2], [16.0, 0.016, 0.070], mats["brass"], collection, bevel=0.001, shadow=False)
    add_label("V62_center_hall_floor_label_south_galleries", "SOUTH GALLERIES", [1.05, 0.586, -18.6], 0.105, mats["brass"], collection, yaw=0, align="LEFT")
    add_label("V62_center_hall_floor_label_forum_left", "FORUM", [-5.45, 0.586, 10.35], 0.105, mats["brass"], collection, yaw=-math.pi / 2, align="LEFT")

    add_box("V62_side_forum_stone_floor_recess_west_of_main_axis", [-16.2, 0.458, 11.2], [17.4, 0.050, 15.0], mats["stone"], collection, bevel=0.006, shadow=False)
    add_box("V62_side_forum_warm_ivory_standing_field_clear", [-14.6, 0.502, 11.2], [10.8, 0.022, 10.6], mats["ivory"], collection, bevel=0.004, shadow=False)
    add_box("V62_side_forum_back_ivory_wall_behind_screen", [-24.4, 3.74, 11.2], [0.32, 6.10, 13.4], mats["ivory"], collection, bevel=0.010)
    add_box("V62_side_forum_north_ivory_acoustic_wall", [-16.0, 3.50, 18.72], [17.1, 5.80, 0.32], mats["ivory"], collection, bevel=0.010)
    add_box("V62_side_forum_south_ivory_acoustic_wall", [-16.0, 3.50, 3.68], [17.1, 5.80, 0.32], mats["ivory"], collection, bevel=0.010)
    add_box("V62_side_forum_single_flat_acoustic_ceiling_cloud", [-16.2, 8.06, 11.2], [17.6, 0.16, 15.2], mats["shadow"], collection, bevel=0.010)

    add_box("V62_side_forum_frosted_shadow_screen_facing_main_hall", [-23.95, 3.54, 11.2], [0.060, 4.86, 10.6], mats["screen"], collection, bevel=0.006, shadow=False)
    add_box("V62_side_forum_screen_black_steel_top_frame", [-23.82, 6.08, 11.2], [0.20, 0.22, 11.1], mats["black"], collection, bevel=0.006)
    add_box("V62_side_forum_screen_black_steel_bottom_frame", [-23.82, 0.98, 11.2], [0.20, 0.20, 11.1], mats["black"], collection, bevel=0.006)
    for suffix, z in (("north", 16.75), ("south", 5.65)):
        add_box(f"V62_side_forum_screen_black_steel_{suffix}_frame", [-23.82, 3.54, z], [0.20, 5.15, 0.20], mats["black"], collection, bevel=0.006)

    add_box("V62_side_forum_rosewood_stage_low_deck_inside_recess", [-21.25, 0.72, 11.2], [4.20, 0.34, 10.8], mats["wood"], collection, bevel=0.018)
    for idx, x in enumerate([-18.5, -17.0, -15.5], start=1):
        add_box(f"V62_side_forum_low_standing_step_{idx:02d}_inside_recess", [x, 0.56 + idx * 0.08, 11.2], [0.50, 0.22, 9.6 - idx * 0.8], mats["wood"], collection, bevel=0.012)

    for side, z, sign in (("north", 18.38, -1), ("south", 4.02, 1)):
        add_box(f"V62_side_forum_{side}_low_warm_wallwash_lens", [-16.4, 1.30, z], [14.2, 0.050, 0.034], mats["light"], collection, bevel=0.001, shadow=False)
        for idx, x in enumerate([-21.8, -20.0, -18.2, -16.4, -14.6, -12.8, -11.0], start=1):
            add_box(f"V62_side_forum_{side}_rosewood_acoustic_fin_{idx:02d}", [x, 3.62, z + sign * 0.12], [0.14, 4.55, 0.12], mats["wood"], collection, bevel=0.004)

    add_box("V62_side_forum_under_screen_warm_footlight_integrated", [-23.62, 1.18, 11.2], [0.052, 0.050, 9.4], mats["light"], collection, bevel=0.001, shadow=False)
    add_box("V62_side_forum_restrained_cyan_projection_edge", [-23.58, 5.20, 11.2], [0.045, 0.040, 8.8], mats["cyan"], collection, bevel=0.001, shadow=False)
    add_box("V62_side_forum_frosted_directory_panel_at_spine_opening", [-7.00, 3.45, 16.7], [0.052, 2.20, 1.6], mats["glass"], collection, bevel=0.004, shadow=False)

    v60.add_area_light("V62_side_forum_soft_warm_even_theater_key", [-14.6, 7.20, 11.2], [-21.5, 1.2, 11.2], 170, 9.0, lights)
    v60.add_area_light("V62_side_forum_screen_warm_projection_readability", [-18.6, 5.50, 11.2], [-23.9, 3.2, 11.2], 124, 7.2, lights)
    v60.add_area_light("V62_center_hall_open_route_warm_fill", [0, 7.35, -6.0], [0, 1.1, -12.0], 150, 17.0, lights)
    debug_log("V62 added side open shadow theater and center hall route cues")


def relocate_nav_nodes():
    nav = bpy.data.objects.get("NAV_forum")
    if nav:
        set_three_position(nav, [-6.35, 1.62, 11.2])
        nav.rotation_euler = (0, 0, -math.pi / 2)
        nav["yaw"] = -math.pi / 2
        nav["pitch"] = -0.045
        nav["navType"] = "forumSideEntry"
        nav["V62Role"] = "forumNavigationMovedOffMainAxis"

    for name, pos in (
        ("NAV_V62_center_hall_clear_axis_decision", [0, 1.62, -2.0]),
        ("NAV_V62_south_galleries_unblocked_axis_split", [0, 1.62, -18.4]),
        ("NAV_V62_side_forum_entry_pause", [-7.1, 1.62, 11.2]),
    ):
        if bpy.data.objects.get(name):
            continue
        yaw = -math.pi / 2 if "forum" in name else 0
        base.add_nav(name, pos, yaw, -0.045, "routeDecision", create_collection("V62 route navigation protocol nodes"))
        obj = bpy.data.objects.get(name)
        if obj:
            obj["runtimeRole"] = "protocolProxyHiddenByFrontend"
            obj["renderVisibility"] = "hiddenInBlenderPreviewAndRuntime"
            obj["V62Role"] = "mainAxisAndSideForumRoute"
    debug_log("V62 relocated forum nav and added center/south route nav nodes")


def add_v62_collision_layout(mats):
    collection = create_collection("V62 runtime collision proxies full main axis clear")
    material = mats["proxy"]

    add_collision_box("COLLISION_V62_spine_west_wall_north_of_side_forum_opening", [-7.34, 2.2, 39.6], [0.62, 4.4, 42.8], material, collection)
    add_collision_box("COLLISION_V62_spine_west_wall_south_of_side_forum_opening", [-7.34, 2.2, -27.4], [0.62, 4.4, 63.2], material, collection)
    add_collision_box("COLLISION_V62_spine_east_continuous_wall_full_axis_clear", [7.34, 2.2, 0], [0.62, 4.4, 122.0], material, collection)

    for side, x in (("west", -5.85), ("east", 5.85)):
        add_collision_box(f"COLLISION_V62_entry_{side}_side_screen_and_plinth_outside_main_route", [x, 1.72, 53.6], [2.70, 2.8, 0.56], material, collection)

    for key, x, z in [
        ("origin", -7.62, 34.0),
        ("craft", 7.62, 40.0),
        ("regions", 7.62, 8.0),
        ("characters", -7.62, -38.0),
        ("heritage", 7.62, -34.0),
        ("ai_lab", 7.62, -50.0),
    ]:
        add_collision_box(f"COLLISION_V62_portal_{key}_north_jamb_only", [x, 2.6, z - 3.14], [0.70, 4.6, 0.50], material, collection)
        add_collision_box(f"COLLISION_V62_portal_{key}_south_jamb_only", [x, 2.6, z + 3.14], [0.70, 4.6, 0.50], material, collection)

    add_collision_box("COLLISION_V62_side_forum_back_screen_and_wall", [-24.24, 2.8, 11.2], [0.68, 5.4, 13.4], material, collection)
    add_collision_box("COLLISION_V62_side_forum_north_acoustic_wall", [-16.0, 2.7, 18.72], [17.2, 5.4, 0.62], material, collection)
    add_collision_box("COLLISION_V62_side_forum_south_acoustic_wall", [-16.0, 2.7, 3.68], [17.2, 5.4, 0.62], material, collection)
    add_collision_box("COLLISION_V62_side_forum_stage_inside_recess", [-21.25, 0.72, 11.2], [4.35, 0.84, 10.9], material, collection)
    add_collision_box("COLLISION_V62_side_forum_low_steps_inside_recess", [-16.9, 0.68, 11.2], [3.4, 0.72, 10.2], material, collection)

    exhibit_boxes = [
        ("origin_archive_wallcase", -57.5, 31.5, 0.70, 3.2, 15.0),
        ("origin_shadow_screen_wall", -34.5, 45.0, 18.0, 3.2, 0.70),
        ("craft_process_table", 49.0, 40.0, 14.0, 1.2, 3.2),
        ("regions_topographic_table", 62.0, 7.0, 12.0, 1.2, 4.0),
        ("characters_figure_case_row", -50.0, -39.0, 18.0, 1.4, 4.2),
        ("heritage_archive_table", 19.0, -45.0, 13.0, 1.2, 4.0),
        ("ai_lab_workstations", 62.0, -42.0, 13.5, 1.2, 4.2),
    ]
    for name, x, z, sx, sy, sz in exhibit_boxes:
        add_collision_box(f"COLLISION_V62_{name}_visible_furniture", [x, sy * 0.5, z], [sx, sy, sz], material, collection)
    debug_log("V62 rebuilt collision layout with side forum and full-axis clearance")


def enforce_hidden_protocol_proxies(mats):
    for obj in bpy.data.objects:
        if not obj.name.startswith(PROTECTED_PREFIXES):
            continue
        obj.hide_render = True
        obj.hide_viewport = False
        obj["renderVisibility"] = "hiddenInBlenderPreviewAndRuntime"
        if obj.name.startswith("COLLISION_"):
            obj["runtimeRole"] = "collisionProxy"
        if obj.type == "MESH" and hasattr(obj.data, "materials"):
            assign(obj, mats["proxy"])


def write_external_asset_record():
    ASSET_RECORD.parent.mkdir(parents=True, exist_ok=True)
    ASSET_RECORD.write_text(
        """# Cloud Shadow Gallery V62 External Assets

Accessed: 2026-06-14

V62 is a route and collision correction pass on V61. It does not add new external downloads.

## Reused Assets

V62 reuses the V60 CC0 / Public Domain material set recorded in `public/assets/textures/gallery/v60/EXTERNAL_ASSETS.md`, including Poly Haven and ambientCG sources.

## V62 Changes

- Removed the end-of-axis forum screen, stage, steps, and inherited collision blockers from the main route.
- Added project-authored side-open shadow theater geometry, visible route cues, and `COLLISION_V62_*` proxies aligned to visible architecture.
- No dynamic images, videos, or long curatorial text are baked into the model. Runtime content remains driven by `ANCHOR_` nodes.
""",
        encoding="utf-8",
    )


def validate_full_axis_clearance():
    collision_blockers = []
    visible_blockers = []
    visible_tokens = ("forum", "screen", "stage", "step", "wall", "jamb", "return")

    for obj in bpy.data.objects:
        if obj.type != "MESH":
            continue
        box = box_from_object(obj)
        if obj.name.startswith("COLLISION_"):
            if overlaps_full_main_axis(box, radius=PLAYER_RADIUS):
                collision_blockers.append(box)
            continue
        lower = obj.name.lower()
        if any(token in lower for token in visible_tokens) and box["maxY"] > 0.82 and overlaps_full_main_axis(box, radius=0.0):
            visible_blockers.append(box)

    result = {
        "axis": {
            "minX": -MAIN_AXIS_CLEAR_HALF_WIDTH,
            "maxX": MAIN_AXIS_CLEAR_HALF_WIDTH,
            "startZ": MAIN_AXIS_START_Z,
            "endZ": MAIN_AXIS_END_Z,
            "playerRadius": PLAYER_RADIUS,
        },
        "collisionBlockerCount": len(collision_blockers),
        "visibleBlockerCount": len(visible_blockers),
        "collisionBlockers": collision_blockers,
        "visibleBlockers": visible_blockers,
    }
    debug_log("V62 full main-axis validation: " + json.dumps(result, ensure_ascii=False))
    if collision_blockers or visible_blockers:
        raise RuntimeError("V62 main axis still has blockers; see v62-build-debug.log")


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    cameras = {
        "roofcut": v37.add_render_camera("V62_camera_roofcut_main_axis_side_forum", [0, 122, 0], [0, 0, 0], ortho=154),
        "entry": v37.add_render_camera("V62_camera_entry_unblocked_forward_axis", [0, 1.76, 63.8], [0, 3.55, -12.0], lens=23),
        "forum": v37.add_render_camera("V62_camera_side_open_shadow_theater", [-7.0, 1.92, 13.4], [-22.2, 3.10, 11.2], lens=24),
        "section": v37.add_render_camera("V62_camera_center_hall_side_forum_section", [5.8, 1.92, 20.0], [-13.8, 2.72, 9.8], lens=25),
        "route": v37.add_render_camera("V62_camera_route_axis_continues_past_center", [0.0, 1.88, 49.4], [0.0, 3.45, -34.0], lens=23),
    }

    original = v60.hide_overhead_for_roofcut()
    world = bpy.context.scene.world
    old_world_color = tuple(world.color) if world else None
    old_exposure = bpy.context.scene.view_settings.exposure
    old_camera = bpy.context.scene.camera
    roofcut_light = None
    try:
        if world:
            world.color = (0.66, 0.60, 0.50)
        bpy.context.scene.view_settings.exposure = 1.48
        roofcut_light = v60.add_area_light("V62_temp_roofcut_overhead_plan_light", [0, 72, 0], [0, 0, 0], 1120, 96, bpy.context.scene.collection)
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v62-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        if roofcut_light:
            safe_remove_object(roofcut_light)
        if world and old_world_color is not None:
            world.color = old_world_color
        bpy.context.scene.view_settings.exposure = old_exposure
        bpy.context.scene.camera = old_camera
        v60.restore_hide_render(original)

    for key in ("entry", "forum", "section", "route"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v62-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    DEBUG_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    DEBUG_LOG_PATH.write_text("", encoding="utf-8")
    debug_log("V62 open V61 source blend")
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    debug_log("V62 rename visible/protocol objects from V61 to V62")
    v28.rename_scene_version(previous="V61", current="V62")
    debug_log("V62 apply open-hours render baseline")
    v30.set_open_hours_render_settings()
    mats = make_materials()
    removed_collisions = remove_inherited_collisions()
    remove_old_forum_from_main_axis()
    replace_west_spine_wall_with_forum_opening(mats)
    add_side_shadow_theater(mats)
    relocate_nav_nodes()
    add_v62_collision_layout(mats)
    enforce_hidden_protocol_proxies(mats)
    validate_full_axis_clearance()
    write_external_asset_record()
    if render:
        debug_log("V62 render QA shots")
        render_shots()
    debug_log(f"V62 build scene done; removed collision proxies: {len(removed_collisions)}")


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
    print("V62 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v62-full-gallery-entry.png'}")


if __name__ == "__main__":
    main()
