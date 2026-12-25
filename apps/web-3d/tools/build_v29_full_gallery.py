import sys
from pathlib import Path

import bpy

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

import build_v22_full_gallery as base
import build_v28_full_gallery as v28


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v28-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v29-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v29-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"


def create_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def get_named_collection(fragment):
    for collection in bpy.data.collections:
        if fragment in collection.name:
            return collection
    raise KeyError(f"Missing collection containing {fragment!r}")


def material_by_tokens(*tokens):
    lowered = [token.lower() for token in tokens]
    for material in bpy.data.materials:
        name = material.name.lower()
        if all(token in name for token in lowered):
            return material
    raise KeyError(f"Missing material for tokens: {tokens}")


def add_area_light(name, pos, target, energy, size, collection):
    bpy.ops.object.light_add(type="AREA", location=base.three_loc(pos))
    obj = bpy.context.object
    obj.name = name
    obj.data.energy = energy
    obj.data.size = size
    base.point_at(obj, target)
    base.link_to(collection, obj)
    return obj


def set_principled(material, *, base_color=None, emission_strength=None):
    if base_color is not None:
        material.diffuse_color = base_color
    if not material.use_nodes:
        return
    principled = material.node_tree.nodes.get("Principled BSDF")
    if not principled:
        return
    if base_color is not None and "Base Color" in principled.inputs:
        principled.inputs["Base Color"].default_value = base_color
    if emission_strength is not None and "Emission Strength" in principled.inputs:
        principled.inputs["Emission Strength"].default_value = emission_strength


def tune_emissive_and_surface_readability():
    warm_light = material_by_tokens("warm integrated light strip")
    cyan_light = material_by_tokens("low cyan media glow")
    screen = material_by_tokens("translucent shadow screen")
    stone = material_by_tokens("warm grey stone")
    dark_stone = material_by_tokens("honed readable dark stone")
    black_steel = material_by_tokens("satin readable black steel")

    set_principled(warm_light, emission_strength=3.35)
    set_principled(cyan_light, emission_strength=1.12)
    set_principled(screen, emission_strength=0.18)
    set_principled(stone, base_color=(0.46, 0.45, 0.40, 1))
    set_principled(dark_stone, base_color=(0.17, 0.16, 0.14, 1))
    set_principled(black_steel, base_color=(0.028, 0.027, 0.025, 1))


def add_balanced_museum_lighting_layer():
    lights = get_named_collection("render-only lighting")
    create_collection("V29 whole gallery balanced museum lighting layer")

    top_fills = [
        ("entry_threshold", [0, 5.4, 57], [0, 0.6, 53], 210, 9.4),
        ("spine_01", [0, 5.7, 45], [0, 0.7, 42], 190, 11.0),
        ("spine_02", [0, 5.7, 31], [0, 0.7, 30], 190, 11.5),
        ("spine_03", [0, 5.5, 17], [0, 0.7, 16], 165, 10.0),
        ("forum_audience", [0, 5.2, 8], [0, 0.8, 5], 150, 12.0),
        ("forum_screen", [0, 5.4, -4], [0, 1.2, -7.6], 185, 10.0),
        ("origin_readable_room", [-52, 5.5, 35], [-55, 0.9, 32], 520, 19.0),
        ("craft_readable_room", [52, 5.6, 45], [52, 0.9, 44], 380, 18.0),
        ("regions_map_room", [62, 5.4, 6], [62, 1.0, 4], 300, 17.0),
        ("characters_room", [-52, 5.4, -35], [-52, 1.0, -36], 320, 18.0),
        ("heritage_room", [14, 5.3, -43], [14, 1.0, -43], 300, 17.0),
        ("ai_lab_warm_counterbalance", [62, 5.2, -43], [62, 1.0, -44], 260, 16.0),
    ]
    for suffix, pos, target, energy, size in top_fills:
        add_area_light(f"V29_render_balanced_open_hours_{suffix}_softbox", pos, target, energy, size, lights)

    wall_washes = [
        ("west_entry", [-9.6, 2.6, 51], [-9.2, 1.0, 47], 88, 4.0),
        ("east_entry", [9.6, 2.6, 51], [9.2, 1.0, 47], 88, 4.0),
        ("west_mid", [-9.6, 2.6, 34], [-9.2, 1.0, 34], 82, 4.2),
        ("east_mid", [9.6, 2.6, 34], [9.2, 1.0, 34], 82, 4.2),
        ("west_forum", [-9.2, 2.5, 14], [-8.8, 1.0, 13], 76, 4.0),
        ("east_forum", [9.2, 2.5, 14], [8.8, 1.0, 13], 76, 4.0),
    ]
    for suffix, pos, target, energy, size in wall_washes:
        add_area_light(f"V29_render_balanced_{suffix}_wall_readability_wash", pos, target, energy, size, lights)

    origin_floor_bounces = [
        ("origin_foreground_floor_bounce", [-27, 3.2, 38], [-37, 0.7, 35], 185, 9.0),
        ("origin_wallcase_even_readability", [-61, 3.8, 34], [-67, 1.5, 33], 210, 10.5),
        ("origin_tablecase_soft_bounce", [-47, 3.2, 33], [-49, 1.0, 32], 145, 8.5),
        ("origin_right_wall_soft_lift", [-18, 3.4, 31], [-21, 1.0, 33], 120, 7.5),
    ]
    for suffix, pos, target, energy, size in origin_floor_bounces:
        add_area_light(f"V29_render_balanced_{suffix}", pos, target, energy, size, lights)


def build_scene(render=False):
    print("V29 open V28 source blend", flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    print("V29 rename scene", flush=True)
    v28.rename_scene_version(previous="V28", current="V29")
    print("V29 tune material readability", flush=True)
    tune_emissive_and_surface_readability()
    print("V29 add balanced museum lighting", flush=True)
    add_balanced_museum_lighting_layer()
    print("V29 lighting balance done", flush=True)
    if render:
        render_shots()


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    cameras = {
        "roofcut": base.add_render_camera("V29_camera_roofcut_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": base.add_render_camera("V29_camera_entry_balanced_open_hours", [0, 1.72, 63.2], [0, 2.85, 23], lens=24),
        "forum": base.add_render_camera("V29_camera_forum_balanced_shadow_theatre", [7.6, 1.95, 17.0], [0, 2.35, -7.4], lens=26),
        "origin": base.add_render_camera("V29_camera_origin_balanced_section", [-24, 1.85, 42], [-59, 2.5, 30], lens=22),
        "craft": base.add_render_camera("V29_camera_craft_balanced_section", [26, 1.9, 53], [58, 2.4, 43], lens=22),
    }

    ceiling = get_named_collection("ceiling baffles")
    original_ceiling_render = {obj.name: obj.hide_render for obj in ceiling.objects}
    try:
        for obj in ceiling.objects:
            obj.hide_render = True
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v29-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        for obj in ceiling.objects:
            obj.hide_render = original_ceiling_render.get(obj.name, False)

    for key in ("entry", "forum", "origin", "craft"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v29-full-gallery-{key}.png")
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
    print("V29 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v29-full-gallery-roofcut.png'}")


if __name__ == "__main__":
    main()
