import math
from pathlib import Path

import bpy

import build_v22_full_gallery as base


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v27-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v28-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v28-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"


PROTECTED_PREFIXES = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")


def rename_scene_version(previous="V27", current="V28"):
    for collection in bpy.data.collections:
        collection.name = collection.name.replace(previous, current)
    for obj in bpy.data.objects:
        obj.name = obj.name.replace(previous, current)
        for key in list(obj.keys()):
            if previous in key:
                obj[key.replace(previous, current)] = obj[key]
                del obj[key]
            elif isinstance(obj[key], str) and previous in obj[key]:
                obj[key] = obj[key].replace(previous, current)
    for mesh in bpy.data.meshes:
        mesh.name = mesh.name.replace(previous, current)
    for curve in bpy.data.curves:
        curve.name = curve.name.replace(previous, current)
    for material in bpy.data.materials:
        material.name = material.name.replace(previous, current)
    for camera in bpy.data.cameras:
        camera.name = camera.name.replace(previous, current)
    for light in bpy.data.lights:
        light.name = light.name.replace(previous, current)
    if bpy.context.scene:
        bpy.context.scene.name = bpy.context.scene.name.replace(previous, current)


def is_protocol_object(obj):
    return obj.name.startswith(PROTECTED_PREFIXES)


def safe_remove_object(obj):
    if is_protocol_object(obj):
        return False
    data = obj.data if hasattr(obj, "data") else None
    bpy.data.objects.remove(obj, do_unlink=True)
    if data and getattr(data, "users", 0) == 0:
        for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.lights):
            try:
                if data.name in datablocks:
                    datablocks.remove(data)
                    break
            except TypeError:
                pass
    return True


def to_three_loc(obj):
    return [obj.location.x, obj.location.z, -obj.location.y]


def set_three_loc(obj, pos):
    obj.location = base.three_vec(pos)


def translate_three(obj, dx=0.0, dy=0.0, dz=0.0):
    pos = to_three_loc(obj)
    set_three_loc(obj, [pos[0] + dx, pos[1] + dy, pos[2] + dz])


def material_by_tokens(*tokens):
    lowered = [token.lower() for token in tokens]
    for material in bpy.data.materials:
        name = material.name.lower()
        if all(token in name for token in lowered):
            return material
    raise KeyError(f"Missing material for tokens: {tokens}")


def create_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def get_named_collection(fragment):
    for collection in bpy.data.collections:
        if fragment in collection.name:
            return collection
    raise KeyError(f"Missing collection containing {fragment!r}")


def remove_centerline_floor_noise():
    noisy_floor_tokens = (
        "spine_floor_removable_stone_access_panel",
        "spine_access_panel_black_gasket",
        "spine_floor_precise_black_cross_joint",
        "spine_floor_route_stitch",
        "entry_pause_visitor_pause_floor_rule",
    )
    removed = []
    for obj in list(bpy.data.objects):
        if is_protocol_object(obj):
            continue
        lower_name = obj.name.lower()
        if any(token in lower_name for token in noisy_floor_tokens):
            removed_name = obj.name
            if safe_remove_object(obj):
                removed.append(removed_name)
    print(f"V28 removed centerline floor noise: {len(removed)}", flush=True)
    return removed


def move_entry_and_spine_furniture_out_of_clear_lane():
    moved = []
    left_entry_tokens = (
        "entry_low_reception",
        "entry_reception",
        "entry_service_black_steel",
        "entry_security_counter",
    )
    right_entry_tokens = (
        "entry_right_quiet_intro_bench",
        "entry_intro_bench",
        "entry_intro_walnut_grain_line",
        "entry_intro_black_end_cap",
        "entry_accessible_turning_circle",
    )
    west_spine_tokens = (
        "spine_bench_west",
        "spine_quiet_walnut_rest_bench_01",
        "spine_quiet_walnut_rest_bench_03",
        "spine_rest_bench_black_recessed_base_01",
        "spine_rest_bench_black_recessed_base_03",
        "spine_rest_bench_warm_underlight_01",
        "spine_rest_bench_warm_underlight_03",
    )
    east_spine_tokens = (
        "spine_bench_east",
        "spine_quiet_walnut_rest_bench_02",
        "spine_quiet_walnut_rest_bench_04",
        "spine_rest_bench_black_recessed_base_02",
        "spine_rest_bench_black_recessed_base_04",
        "spine_rest_bench_warm_underlight_02",
        "spine_rest_bench_warm_underlight_04",
    )

    for obj in bpy.data.objects:
        if is_protocol_object(obj):
            continue
        lower_name = obj.name.lower()
        pos = to_three_loc(obj)
        if any(token in lower_name for token in left_entry_tokens):
            translate_three(obj, dx=-3.25)
            moved.append(obj.name)
        elif any(token in lower_name for token in right_entry_tokens):
            translate_three(obj, dx=3.25)
            moved.append(obj.name)
        elif "spine_west_directory" in lower_name:
            translate_three(obj, dx=-2.55)
            moved.append(obj.name)
        elif "spine_east_directory" in lower_name:
            translate_three(obj, dx=2.55)
            moved.append(obj.name)
        elif any(token in lower_name for token in west_spine_tokens):
            translate_three(obj, dx=-2.85)
            moved.append(obj.name)
        elif any(token in lower_name for token in east_spine_tokens):
            translate_three(obj, dx=2.85)
            moved.append(obj.name)
        elif "spine_floor_zone_index_plate" in lower_name:
            sign = -1 if pos[0] < 0 else 1
            set_three_loc(obj, [sign * 5.75, pos[1], pos[2]])
            moved.append(obj.name)
    print(f"V28 moved side furniture/signage outside clear lane: {len(moved)}", flush=True)
    return moved


def remove_forum_center_aisle_seating():
    seating_tokens = (
        "forum_curved_walnut_bench",
        "forum_black_bench_shadow_base",
        "forum_curved_low_walnut_backrest",
        "forum_backrest_black_reveal",
        "forum_bench_black_steel_floor_anchor",
        "forum_bench_brass_row_number_tick",
        "forum_bench_walnut_endgrain_line",
        "forum_bench_brass_wear_line",
        "forum_backrest_warm_seat_marker",
        "forum_low_black_acoustic_plinth",
        "forum_plinth_brass_vertical_reference",
        "forum_seat_edge_warm_step_light",
        "forum_aisle_step_brass_nosing",
        "forum_row_",
    )
    removed = []
    for obj in list(bpy.data.objects):
        if is_protocol_object(obj):
            continue
        lower_name = obj.name.lower()
        if not any(token in lower_name for token in seating_tokens):
            continue
        x, _, z = to_three_loc(obj)
        if abs(x) <= 2.85 and 5.8 <= z <= 14.8:
            removed_name = obj.name
            if safe_remove_object(obj):
                removed.append(removed_name)
    print(f"V28 removed forum center aisle seating pieces: {len(removed)}", flush=True)
    return removed


def add_clear_lane_finish_layer():
    collection = create_collection("V28 entry spine clear lane finish layer")
    warm_light = material_by_tokens("warm integrated light strip")
    brass = material_by_tokens("brushed brass")
    dark_reveal = material_by_tokens("black recessed architectural reveal")

    # These are flush floor cues only: they frame the walking route without adding perceived obstacles.
    for side, x in (("west", -3.18), ("east", 3.18)):
        base.add_box(
            f"V28_spine_clear_lane_{side}_continuous_warm_floor_edge",
            [x, 0.165, 32.8],
            [0.045, 0.018, 42.8],
            warm_light,
            collection=collection,
            bevel=0.001,
        )
        base.add_box(
            f"V28_spine_clear_lane_{side}_hairline_shadow_gap",
            [x + (-0.12 if x < 0 else 0.12), 0.132, 32.8],
            [0.028, 0.012, 42.2],
            dark_reveal,
            collection=collection,
            bevel=0.001,
        )

    for i, z in enumerate([51.0, 39.0, 27.0, 15.0], start=1):
        base.add_box(
            f"V28_spine_clear_lane_low_brass_orientation_tick_{i:02d}",
            [0, 0.172, z],
            [0.34, 0.020, 0.055],
            brass,
            collection=collection,
            bevel=0.001,
        )

    for side, x in (("west", -2.88), ("east", 2.88)):
        base.add_box(
            f"V28_forum_center_aisle_{side}_low_warm_entry_line",
            [x, 0.185, 9.7],
            [0.045, 0.018, 7.2],
            warm_light,
            collection=collection,
            bevel=0.001,
        )


def cleanup_entry_axis():
    remove_centerline_floor_noise()
    move_entry_and_spine_furniture_out_of_clear_lane()
    remove_forum_center_aisle_seating()
    add_clear_lane_finish_layer()


def build_scene(render=False):
    print("V28 open V27 source blend", flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    print("V28 rename scene", flush=True)
    rename_scene_version()
    print("V28 cleanup entry axis visual blockers", flush=True)
    cleanup_entry_axis()
    print("V28 entry axis cleanup done", flush=True)
    if render:
        render_shots()


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    cameras = {
        "roofcut": base.add_render_camera("V28_camera_roofcut_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": base.add_render_camera("V28_camera_entry_clear_spine_axis", [0, 1.72, 63.2], [0, 2.85, 23], lens=24),
        "forum": base.add_render_camera("V28_camera_forum_clear_center_aisle", [7.6, 1.95, 17.0], [0, 2.35, -7.4], lens=26),
        "origin": base.add_render_camera("V28_camera_origin_precision_section", [-24, 1.85, 42], [-59, 2.5, 30], lens=22),
        "craft": base.add_render_camera("V28_camera_craft_precision_section", [26, 1.9, 53], [58, 2.4, 43], lens=22),
    }

    ceiling = get_named_collection("ceiling baffles")
    original_ceiling_render = {obj.name: obj.hide_render for obj in ceiling.objects}
    try:
        for obj in ceiling.objects:
            obj.hide_render = True
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v28-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        for obj in ceiling.objects:
            obj.hide_render = original_ceiling_render.get(obj.name, False)

    for key in ("entry", "forum", "origin", "craft"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v28-full-gallery-{key}.png")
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
    print("V28 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v28-full-gallery-roofcut.png'}")


if __name__ == "__main__":
    main()
