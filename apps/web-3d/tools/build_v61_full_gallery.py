import json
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
import build_v60_full_gallery as v60


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v60-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v61-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v61-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"
DEBUG_LOG_PATH = SHOT_DIR / "v61-build-debug.log"
ASSET_RECORD = ROOT / "public" / "assets" / "textures" / "gallery" / "v61" / "EXTERNAL_ASSETS.md"

PROTECTED_PREFIXES = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")
PLAYER_RADIUS = 0.92
MAIN_AXIS_CLEAR_HALF_WIDTH = 3.15
MAIN_AXIS_START_Z = 51.0
MAIN_AXIS_CENTER_Z = 5.8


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


def link_to(collection, obj):
    for existing in list(obj.users_collection):
        existing.objects.unlink(obj)
    collection.objects.link(obj)
    return obj


def material_once(name, color, alpha=1.0):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    material = base.mat_principled(name, color, roughness=1.0, alpha=alpha)
    material.blend_method = "BLEND"
    material.show_transparent_back = False
    return material


def assign(obj, material):
    if obj.type == "MESH" and hasattr(obj.data, "materials"):
        obj.data.materials.clear()
        obj.data.materials.append(material)
    return obj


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


def add_collision_box(name, pos, size, material, collection, yaw=0.0):
    obj = v60.add_box(name, pos, size, material, collection, bevel=0.0, yaw=yaw, shadow=False)
    obj.hide_render = True
    obj.hide_viewport = False
    obj.display_type = "WIRE"
    obj["runtimeRole"] = "collisionProxy"
    obj["renderVisibility"] = "hiddenInBlenderPreviewAndRuntime"
    obj["v61Collision"] = "realignedToVisibleArchitecture"
    return obj


def set_three_position(obj, pos):
    obj.location = base.three_vec(pos)


def shift_three_z(obj, dz):
    pos = v60.three_position(obj)
    set_three_position(obj, [pos[0], pos[1], pos[2] + dz])


def box_from_object(obj):
    corners = [obj.matrix_world @ mathutils.Vector(corner) for corner in obj.bound_box]
    return {
        "id": obj.name,
        "minX": min(c.x for c in corners),
        "maxX": max(c.x for c in corners),
        "minZ": min(-c.y for c in corners),
        "maxZ": max(-c.y for c in corners),
    }


def intersects_main_axis(box, radius=PLAYER_RADIUS):
    return (
        box["maxX"] + radius > -MAIN_AXIS_CLEAR_HALF_WIDTH
        and box["minX"] - radius < MAIN_AXIS_CLEAR_HALF_WIDTH
        and box["maxZ"] + radius > MAIN_AXIS_CENTER_Z
        and box["minZ"] - radius < MAIN_AXIS_START_Z
    )


def move_forum_visible_objects_back():
    moved = []
    tokens = (
        "forum_shadow_screen",
        "forum_screen_black_steel_outer_frame",
        "forum_rosewood_stage",
        "forum_low_standing_step",
        "forum_under_screen",
        "forum_subtle_cyan_projection",
        "forum_west_tall_side_acoustic",
        "forum_east_tall_side_acoustic",
    )
    for obj in bpy.data.objects:
        lower = obj.name.lower()
        if not any(token in lower for token in tokens):
            continue
        if obj.name.startswith("COLLISION_"):
            continue
        shift_three_z(obj, -11.5)
        moved.append(obj.name)
    debug_log(f"V61 moved visible forum screen/stage deeper beyond center node: {len(moved)}")
    return moved


def remove_inherited_and_misaligned_collisions():
    removed = []
    for obj in list(bpy.data.objects):
        if not obj.name.startswith("COLLISION_"):
            continue
        removed.append(obj.name)
        safe_remove_object(obj)
    debug_log(f"V61 removed all inherited collision proxies before rebuilding aligned runtime collision: {len(removed)}")
    return removed


def add_v61_collision_layout():
    collection = create_collection("V61 realigned collision proxies clear entry-to-center route")
    material = material_once("V61 transparent runtime collision proxy material", (0, 0, 0, 0), alpha=0.0)

    # Public spine side walls: keep the 6.3m center route clear from spawn to forum.
    add_collision_box("COLLISION_V61_spine_west_continuous_wall_realigned_clear_axis", [-7.34, 2.2, 0], [0.62, 4.4, 122.0], material, collection)
    add_collision_box("COLLISION_V61_spine_east_continuous_wall_realigned_clear_axis", [7.34, 2.2, 0], [0.62, 4.4, 122.0], material, collection)

    # Entry side screens/plinths live outside the walking lane.
    for side, x in [("west", -5.85), ("east", 5.85)]:
        add_collision_box(f"COLLISION_V61_entry_{side}_side_screen_and_plinth_outside_main_route", [x, 1.72, 53.6], [2.70, 2.8, 0.56], material, collection)

    # Branch portals: jambs only, no invisible slabs across branch openings.
    for key, x, z in [
        ("origin", -7.62, 34.0),
        ("craft", 7.62, 40.0),
        ("regions", 7.62, 8.0),
        ("characters", -7.62, -38.0),
        ("heritage", 7.62, -34.0),
        ("ai_lab", 7.62, -50.0),
    ]:
        add_collision_box(f"COLLISION_V61_portal_{key}_north_jamb_only", [x, 2.6, z - 3.14], [0.70, 4.6, 0.50], material, collection)
        add_collision_box(f"COLLISION_V61_portal_{key}_south_jamb_only", [x, 2.6, z + 3.14], [0.70, 4.6, 0.50], material, collection)

    # Forum threshold side returns and screen/stage moved deeper, so the corridor exit opens to a center node.
    add_collision_box("COLLISION_V61_forum_west_threshold_return_not_center_block", [-7.42, 2.8, 10.8], [0.54, 5.6, 0.74], material, collection)
    add_collision_box("COLLISION_V61_forum_east_threshold_return_not_center_block", [7.42, 2.8, 10.8], [0.54, 5.6, 0.74], material, collection)
    add_collision_box("COLLISION_V61_forum_screen_visible_plane_realigned", [0, 2.8, -14.74], [12.9, 4.4, 0.44], material, collection)
    add_collision_box("COLLISION_V61_forum_low_stage_realigned_leave_forecourt_clear", [0, 0.72, -12.50], [12.9, 0.70, 3.05], material, collection)
    for idx, z in enumerate([-5.7, -7.6, -9.4], start=1):
        add_collision_box(f"COLLISION_V61_forum_low_step_{idx:02d}_visible_not_entry_exit_wall", [0, 0.58 + idx * 0.10, z], [12.5 - idx * 1.2, 0.40, 0.50], material, collection)

    # Representative exhibit furniture collisions, all outside the main corridor.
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
        add_collision_box(f"COLLISION_V61_{name}_visible_furniture", [x, sy * 0.5, z], [sx, sy, sz], material, collection)


def enforce_hidden_protocol_proxies():
    material = material_once("V61 transparent runtime collision proxy material", (0, 0, 0, 0), alpha=0.0)
    for obj in bpy.data.objects:
        if not obj.name.startswith(PROTECTED_PREFIXES):
            continue
        obj.hide_render = True
        obj.hide_viewport = False
        obj["renderVisibility"] = "hiddenInBlenderPreviewAndRuntime"
        if obj.type == "MESH" and hasattr(obj.data, "materials"):
            assign(obj, material)


def write_external_asset_record():
    ASSET_RECORD.parent.mkdir(parents=True, exist_ok=True)
    ASSET_RECORD.write_text(
        """# Cloud Shadow Gallery V61 External Assets

Accessed: 2026-06-14

V61 is a collision and circulation correction pass on V60. It does not add new external assets and does not replace the V60 visual asset set.

## Reused Assets

V61 reuses the V60 CC0 / Public Domain material set recorded in `public/assets/textures/gallery/v60/EXTERNAL_ASSETS.md`, including Poly Haven and ambientCG sources.

## V61 Changes

- Removed stale inherited `COLLISION_V6_*` and misaligned `COLLISION_V60_*` proxies that produced invisible walls on the entry-to-center axis.
- Added project-authored `COLLISION_V61_*` proxies aligned to visible walls, branch portal jambs, forum screen/stage, and representative exhibit furniture.
- No dynamic images, videos, or long curatorial text are baked into the model. Runtime content remains driven by `ANCHOR_` nodes.
""",
        encoding="utf-8",
    )


def validate_centerline_clearance():
    blockers = []
    for obj in bpy.data.objects:
        if not obj.name.startswith("COLLISION_") or obj.type != "MESH":
            continue
        box = box_from_object(obj)
        if intersects_main_axis(box):
            blockers.append(box)
    result = {
        "centerline_clear": not blockers,
        "blocker_count": len(blockers),
        "blockers": blockers,
    }
    debug_log("V61 centerline collision validation: " + json.dumps(result, ensure_ascii=False))
    if blockers:
        raise RuntimeError(f"V61 entry-to-center route still has collision blockers: {[item['id'] for item in blockers]}")


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    cameras = {
        "roofcut": v37.add_render_camera("V61_camera_roofcut_collision_clear_route", [0, 122, 0], [0, 0, 0], ortho=154),
        "entry": v37.add_render_camera("V61_camera_entry_clear_forward_axis", [0, 1.76, 63.8], [0, 4.20, 20.0], lens=23),
        "forum": v37.add_render_camera("V61_camera_forum_forecourt_not_blocked", [-5.0, 1.88, 15.8], [0, 3.65, 0.2], lens=24),
        "route": v37.add_render_camera("V61_camera_route_entry_to_center_clearance", [0.0, 1.88, 49.4], [0.0, 3.75, -36.0], lens=23),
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
        roofcut_light = v60.add_area_light("V61_temp_roofcut_overhead_plan_light", [0, 72, 0], [0, 0, 0], 1120, 96, bpy.context.scene.collection)
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v61-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        if roofcut_light:
            safe_remove_object(roofcut_light)
        if world and old_world_color is not None:
            world.color = old_world_color
        bpy.context.scene.view_settings.exposure = old_exposure
        bpy.context.scene.camera = old_camera
        v60.restore_hide_render(original)

    for key in ("entry", "forum", "route"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v61-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    DEBUG_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    DEBUG_LOG_PATH.write_text("", encoding="utf-8")
    debug_log("V61 open V60 source blend")
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    debug_log("V61 rename visible/protocol objects from V60 to V61")
    v28.rename_scene_version(previous="V60", current="V61")
    debug_log("V61 apply open-hours render baseline")
    v30.set_open_hours_render_settings()
    removed = remove_inherited_and_misaligned_collisions()
    move_forum_visible_objects_back()
    add_v61_collision_layout()
    enforce_hidden_protocol_proxies()
    validate_centerline_clearance()
    write_external_asset_record()
    if render:
        debug_log("V61 render route QA shots")
        render_shots()
    debug_log(f"V61 build scene done; removed collision proxies: {len(removed)}")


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
    print("V61 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v61-full-gallery-entry.png'}")


import mathutils


if __name__ == "__main__":
    main()
