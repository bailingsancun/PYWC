import math
import sys
from pathlib import Path

import bpy

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

import build_v22_full_gallery as base
import build_v25_full_gallery as v25


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v25-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v26-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v26-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"


def rename_scene_version(previous="V25", current="V26"):
    for collection in bpy.data.collections:
        collection.name = collection.name.replace(previous, current)
    for obj in bpy.data.objects:
        obj.name = obj.name.replace(previous, current)
        for key in list(obj.keys()):
            if previous in key:
                obj[key.replace(previous, current)] = obj[key]
                del obj[key]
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


def material_by_tokens(*tokens):
    lowered = [token.lower() for token in tokens]
    for material in bpy.data.materials:
        name = material.name.lower()
        if all(token in name for token in lowered):
            return material
    raise KeyError(f"Missing material for tokens: {tokens}")


def build_material_map():
    return {
        "wood": material_by_tokens("smoked walnut"),
        "wood_light": material_by_tokens("oiled warm wood"),
        "black_steel": material_by_tokens("satin readable black steel"),
        "brass": material_by_tokens("brushed brass"),
        "screen": material_by_tokens("translucent shadow screen"),
        "warm_light": material_by_tokens("warm integrated light strip"),
        "dark_reveal": material_by_tokens("black recessed architectural reveal"),
        "wall_face": material_by_tokens("fine plaster removable wall face"),
        "warm_grazing": material_by_tokens("warm low wall grazing light"),
    }


def create_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def safe_remove_object(obj):
    data = obj.data if hasattr(obj, "data") else None
    bpy.data.objects.remove(obj, do_unlink=True)
    if data and getattr(data, "users", 0) == 0:
        for datablock_collection in (bpy.data.meshes, bpy.data.curves, bpy.data.lights):
            try:
                if data.name in datablock_collection:
                    datablock_collection.remove(data)
                    break
            except TypeError:
                pass


def remove_forum_vertical_ribs():
    removed = []
    patterns = [
        "forum_radial_acoustic_wall_rib",
        "forum_rib_warm_inner_edge",
    ]
    for obj in list(bpy.data.objects):
        lower_name = obj.name.lower()
        if any(pattern in lower_name for pattern in patterns):
            removed.append(obj.name)
            safe_remove_object(obj)
    print(f"V26 removed forum vertical ribs: {len(removed)}", flush=True)
    return removed


def add_area_light(name, pos, target, energy, size, collection):
    bpy.ops.object.light_add(type="AREA", location=base.three_loc(pos))
    obj = bpy.context.object
    obj.name = name
    obj.data.energy = energy
    obj.data.size = size
    base.point_at(obj, target)
    base.link_to(collection, obj)
    return obj


def add_forum_curved_backbench_layer(mats, collection, lights):
    # Low, continuous theatre construction: reads as built seating/backwall, not temporary vertical slabs.
    for row, (radius, z_origin, y, height) in enumerate([(8.4, 4.2, 0.92, 0.82), (10.4, 4.8, 1.06, 0.74), (12.4, 5.3, 1.18, 0.66)], start=1):
        for i, angle in enumerate(range(-60, 61, 12), start=1):
            rad = math.radians(angle)
            x = math.sin(rad) * radius
            z = z_origin + math.cos(rad) * 3.4
            yaw = -rad * 0.62
            base.add_box(f"V26_forum_curved_low_walnut_backrest_r{row}_{i:02d}", [x, y, z], [1.62, height, 0.26], mats["wood"], yaw=yaw, collection=collection, bevel=0.03)
            base.add_box(f"V26_forum_backrest_black_reveal_r{row}_{i:02d}", [x, y - height * 0.52, z + 0.12], [1.48, 0.055, 0.055], mats["dark_reveal"], yaw=yaw, collection=collection, bevel=0.001)
            if row == 1 and i % 2 == 1:
                base.add_box(f"V26_forum_backrest_warm_seat_marker_r{row}_{i:02d}", [x, y + height * 0.14, z - 0.11], [1.08, 0.035, 0.035], mats["warm_grazing"], yaw=yaw, collection=collection, bevel=0.001)

    for i, angle in enumerate(range(-54, 55, 18), start=1):
        rad = math.radians(angle)
        x = math.sin(rad) * 13.2
        z = 2.8 + math.cos(rad) * 4.2
        yaw = -rad * 0.48
        base.add_box(f"V26_forum_low_black_acoustic_plinth_{i:02d}", [x, 1.34, z], [1.92, 1.25, 0.20], mats["black_steel"], yaw=yaw, collection=collection, bevel=0.018)
        base.add_box(f"V26_forum_plinth_brass_vertical_reference_{i:02d}", [x, 1.52, z + 0.10], [0.06, 0.72, 0.035], mats["brass"], yaw=yaw, collection=collection, bevel=0.001)

    base.add_box("V26_forum_continuous_stage_front_black_shadow_gap", [0, 0.48, 3.75], [9.2, 0.12, 0.12], mats["dark_reveal"], collection=collection, bevel=0.004)
    base.add_box("V26_forum_continuous_stage_front_warm_edge", [0, 0.62, 3.64], [8.4, 0.04, 0.045], mats["warm_grazing"], collection=collection, bevel=0.001)
    add_area_light("V26_render_forum_curved_backbench_warm_fill", [0, 3.6, 5.8], [0, 0.9, -1.2], 68, 7.2, lights)


def get_named_collection(fragment):
    for collection in bpy.data.collections:
        if fragment in collection.name:
            return collection
    raise KeyError(f"Missing collection containing {fragment!r}")


def build_scene(render=False):
    print("V26 open V25 source blend", flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    print("V26 rename scene", flush=True)
    rename_scene_version()
    print("V26 remove forum vertical ribs", flush=True)
    remove_forum_vertical_ribs()
    mats = build_material_map()
    collection = create_collection("V26 forum theatre proportion correction layer")
    lights = get_named_collection("render-only lighting")
    print("V26 add low curved forum backbench layer", flush=True)
    add_forum_curved_backbench_layer(mats, collection, lights)
    print("V26 forum correction done", flush=True)
    if render:
        render_shots()


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    cameras = {
        "roofcut": base.add_render_camera("V26_camera_roofcut_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": base.add_render_camera("V26_camera_entry_ritual_axis", [0, 1.72, 63.2], [0, 2.95, 23], lens=24),
        "forum": base.add_render_camera("V26_camera_forum_shadow_theatre", [7.6, 1.95, 17.0], [0, 2.65, -7.4], lens=26),
        "origin": base.add_render_camera("V26_camera_origin_sample_section", [-24, 1.85, 42], [-59, 2.5, 30], lens=22),
        "craft": base.add_render_camera("V26_camera_craft_process_section", [26, 1.9, 53], [58, 2.4, 43], lens=22),
        "regions": base.add_render_camera("V26_camera_regions_map_section", [42, 1.9, 4.5], [64, 2.65, -10], lens=25),
        "characters": base.add_render_camera("V26_camera_characters_vitrine_section", [-78, 1.9, -31], [-40, 2.4, -40], lens=22),
        "heritage": base.add_render_camera("V26_camera_heritage_archive_section", [31, 1.9, -35], [8, 2.55, -56], lens=24),
        "ai": base.add_render_camera("V26_camera_ai_lab_section", [80, 1.95, -30], [58, 2.45, -54], lens=25),
    }

    ceiling = get_named_collection("ceiling baffles")
    original_ceiling_render = {obj.name: obj.hide_render for obj in ceiling.objects}
    try:
        for obj in ceiling.objects:
            obj.hide_render = True
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v26-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        for obj in ceiling.objects:
            obj.hide_render = original_ceiling_render.get(obj.name, False)

    for key in ("entry", "forum", "origin", "craft", "regions", "characters", "heritage", "ai"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v26-full-gallery-{key}.png")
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


if __name__ == "__main__":
    build_scene(render=True)
    export_files()
