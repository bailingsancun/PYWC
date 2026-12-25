import sys
from pathlib import Path

import bpy

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

import build_v22_full_gallery as base
import build_v28_full_gallery as v28


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v29-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v30-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v30-full-gallery.blend"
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


def material_by_tokens(*tokens, required=True):
    lowered = [token.lower() for token in tokens]
    for material in bpy.data.materials:
        name = material.name.lower()
        if all(token in name for token in lowered):
            return material
    if required:
        raise KeyError(f"Missing material for tokens: {tokens}")
    return None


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


def set_principled(material, *, base_color=None, emission_strength=None, alpha=None, roughness=None):
    if material is None:
        return
    if base_color is not None:
        material.diffuse_color = base_color
    if alpha is not None:
        material.diffuse_color = (
            material.diffuse_color[0],
            material.diffuse_color[1],
            material.diffuse_color[2],
            alpha,
        )
        material.blend_method = "BLEND" if alpha < 1 else "OPAQUE"
        material.show_transparent_back = True
    if not material.use_nodes:
        return
    principled = material.node_tree.nodes.get("Principled BSDF")
    if not principled:
        return
    if base_color is not None and "Base Color" in principled.inputs:
        principled.inputs["Base Color"].default_value = base_color
    if alpha is not None and "Alpha" in principled.inputs:
        principled.inputs["Alpha"].default_value = alpha
    if emission_strength is not None and "Emission Strength" in principled.inputs:
        principled.inputs["Emission Strength"].default_value = emission_strength
    if roughness is not None and "Roughness" in principled.inputs:
        principled.inputs["Roughness"].default_value = roughness


def tune_open_hours_material_readability():
    material_tuning = [
        (("warm grey stone floor",), dict(base_color=(0.54, 0.525, 0.475, 1), roughness=0.84)),
        (("honed readable dark stone",), dict(base_color=(0.225, 0.210, 0.185, 1), roughness=0.76)),
        (("warm ivory plaster wall",), dict(base_color=(0.86, 0.81, 0.70, 1), roughness=0.82)),
        (("honed ivory wall core",), dict(base_color=(0.88, 0.84, 0.74, 1), roughness=0.80)),
        (("fine plaster removable wall face",), dict(base_color=(0.82, 0.78, 0.68, 1), roughness=0.82)),
        (("softened ivory replacement wall face",), dict(base_color=(0.84, 0.80, 0.70, 1), roughness=0.82)),
        (("smoked walnut dark wood",), dict(base_color=(0.31, 0.175, 0.090, 1), roughness=0.60)),
        (("oiled warm wood edge",), dict(base_color=(0.56, 0.31, 0.145, 1), roughness=0.54)),
        (("satin readable black steel",), dict(base_color=(0.055, 0.052, 0.047, 1), roughness=0.44)),
        (("black recessed architectural reveal",), dict(base_color=(0.035, 0.033, 0.030, 1), roughness=0.60)),
        (("matte shadow ink inlay",), dict(base_color=(0.045, 0.038, 0.032, 1), roughness=0.74)),
        (("matte black conservation felt",), dict(base_color=(0.052, 0.043, 0.039, 1), roughness=0.82)),
        (("quiet black glass AI station",), dict(base_color=(0.072, 0.105, 0.102, 1), roughness=0.36)),
        (("deep plum character gallery fabric",), dict(base_color=(0.235, 0.075, 0.130, 1), roughness=0.76)),
        (("archive warm paper and linen",), dict(base_color=(0.74, 0.64, 0.48, 1), roughness=0.82)),
        (("craft clay leather warm exhibit backing",), dict(base_color=(0.60, 0.32, 0.16, 1), roughness=0.68)),
        (("muted regional teal lacquer",), dict(base_color=(0.075, 0.30, 0.30, 1), roughness=0.60)),
        (("warm linen case deck",), dict(base_color=(0.78, 0.69, 0.53, 1), roughness=0.78)),
        (("pale frosted graphic glass",), dict(base_color=(0.72, 0.86, 0.84, 0.48), alpha=0.48, roughness=0.26)),
        (("frosted museum glass",), dict(base_color=(0.82, 0.96, 0.94, 0.44), alpha=0.44, roughness=0.16)),
        (("low iron case glass",), dict(base_color=(0.78, 0.94, 0.94, 0.34), alpha=0.34, roughness=0.12)),
        (("translucent shadow screen",), dict(base_color=(1.0, 0.91, 0.72, 0.48), alpha=0.48, emission_strength=0.32, roughness=0.44)),
        (("warm vellum curatorial panel",), dict(base_color=(0.92, 0.82, 0.62, 0.68), alpha=0.68, emission_strength=0.28, roughness=0.58)),
        (("restrained cyan projection glass",), dict(base_color=(0.10, 0.82, 0.90, 0.20), alpha=0.20, emission_strength=0.36)),
        (("muted teal translucent media glass",), dict(base_color=(0.13, 0.48, 0.47, 0.44), alpha=0.44, emission_strength=0.16)),
        (("warm integrated light strip",), dict(base_color=(1.0, 0.83, 0.52, 1), emission_strength=4.2, roughness=0.20)),
        (("warm low wall grazing light",), dict(base_color=(1.0, 0.78, 0.46, 1), emission_strength=3.6, roughness=0.22)),
        (("warm square lantern diffuser",), dict(base_color=(1.0, 0.86, 0.58, 0.82), alpha=0.82, emission_strength=2.85, roughness=0.28)),
        (("low cyan media glow",), dict(base_color=(0.055, 0.78, 0.91, 1), emission_strength=1.24, roughness=0.24)),
    ]
    for tokens, kwargs in material_tuning:
        set_principled(material_by_tokens(*tokens, required=False), **kwargs)


def set_open_hours_render_settings():
    scene = bpy.context.scene
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 900
    scene.view_settings.view_transform = "Filmic"
    scene.view_settings.look = "Medium High Contrast"
    scene.view_settings.exposure = 0.42
    scene.view_settings.gamma = 1
    if scene.world:
        scene.world.color = (0.065, 0.058, 0.046)


def add_open_hours_lighting_layer():
    lights = create_collection("V30 whole gallery open-hours high key museum lighting layer")

    top_fills = [
        ("entry_threshold", [0, 6.3, 57], [0, 1.0, 53], 470, 12.5),
        ("entry_welcome_floor", [0, 5.8, 50], [0, 0.7, 47], 420, 12.0),
        ("spine_01", [0, 6.0, 43], [0, 0.8, 40], 390, 13.0),
        ("spine_02", [0, 6.0, 32], [0, 0.8, 30], 390, 13.0),
        ("spine_03", [0, 5.9, 20], [0, 0.8, 18], 350, 12.0),
        ("forum_audience", [0, 5.9, 9], [0, 0.9, 6], 330, 13.5),
        ("forum_shadow_screen", [0, 5.8, -5], [0, 1.5, -8.0], 380, 11.0),
        ("origin_open_room", [-52, 5.9, 35], [-55, 0.9, 32], 820, 20.0),
        ("craft_open_room", [52, 6.0, 45], [52, 0.9, 44], 720, 19.0),
        ("regions_open_room", [62, 5.9, 6], [62, 1.0, 4], 620, 18.0),
        ("characters_open_room", [-52, 5.9, -35], [-52, 1.0, -36], 700, 19.0),
        ("heritage_open_room", [14, 5.8, -43], [14, 1.0, -43], 600, 18.0),
        ("ai_lab_warm_balance", [62, 5.8, -43], [62, 1.0, -44], 540, 17.5),
    ]
    for suffix, pos, target, energy, size in top_fills:
        add_area_light(f"V30_render_open_hours_{suffix}_softbox", pos, target, energy, size, lights)

    spine_wall_washes = [
        ("west_entry", [-10.0, 3.1, 53], [-9.25, 1.35, 49], 165, 4.7),
        ("east_entry", [10.0, 3.1, 53], [9.25, 1.35, 49], 165, 4.7),
        ("west_upper_entry", [-8.4, 4.3, 47], [-8.9, 2.0, 43], 130, 5.2),
        ("east_upper_entry", [8.4, 4.3, 47], [8.9, 2.0, 43], 130, 5.2),
        ("west_mid_01", [-10.0, 3.0, 38], [-9.25, 1.2, 36], 155, 4.8),
        ("east_mid_01", [10.0, 3.0, 38], [9.25, 1.2, 36], 155, 4.8),
        ("west_mid_02", [-10.0, 3.0, 26], [-9.25, 1.2, 25], 145, 4.8),
        ("east_mid_02", [10.0, 3.0, 26], [9.25, 1.2, 25], 145, 4.8),
        ("west_forum", [-9.6, 3.0, 14], [-8.8, 1.1, 13], 135, 4.6),
        ("east_forum", [9.6, 3.0, 14], [8.8, 1.1, 13], 135, 4.6),
    ]
    for suffix, pos, target, energy, size in spine_wall_washes:
        add_area_light(f"V30_render_open_hours_{suffix}_wall_wash", pos, target, energy, size, lights)

    zone_wall_washes = [
        ("origin_wallcase", [-63, 3.4, 32], [-68, 1.8, 32], 260, 11.0),
        ("origin_foreground", [-31, 3.5, 38], [-39, 1.2, 34], 230, 10.0),
        ("craft_wallcase", [64, 3.6, 43], [69, 1.7, 43], 240, 10.5),
        ("craft_tablecases", [38, 3.4, 48], [48, 1.2, 44], 220, 10.0),
        ("regions_map", [72, 3.6, -2], [75, 1.8, -8], 220, 10.0),
        ("characters_vitrine_wall", [-66, 3.6, -37], [-72, 1.7, -36], 250, 11.5),
        ("characters_center_aisle", [-42, 3.4, -36], [-50, 1.1, -38], 210, 10.5),
        ("heritage_archive_wall", [8, 3.6, -58], [6, 1.7, -63], 220, 10.0),
        ("ai_lab_screen_wall", [60, 3.5, -58], [59, 1.9, -63], 200, 9.5),
    ]
    for suffix, pos, target, energy, size in zone_wall_washes:
        add_area_light(f"V30_render_open_hours_{suffix}_exhibit_readability_wash", pos, target, energy, size, lights)


def build_scene(render=False):
    print("V30 open V29 source blend", flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    print("V30 rename scene", flush=True)
    v28.rename_scene_version(previous="V29", current="V30")
    print("V30 set open-hours render settings", flush=True)
    set_open_hours_render_settings()
    print("V30 tune material readability", flush=True)
    tune_open_hours_material_readability()
    print("V30 add high-key museum lighting layer", flush=True)
    add_open_hours_lighting_layer()
    print("V30 overall lighting balance done", flush=True)
    if render:
        render_shots()


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    cameras = {
        "roofcut": base.add_render_camera("V30_camera_roofcut_open_hours_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": base.add_render_camera("V30_camera_entry_open_hours_spine", [0, 1.72, 63.2], [0, 2.85, 23], lens=24),
        "forum": base.add_render_camera("V30_camera_forum_open_hours_shadow_theatre", [7.6, 1.95, 17.0], [0, 2.35, -7.4], lens=26),
        "origin": base.add_render_camera("V30_camera_origin_open_hours_section", [-24, 1.85, 42], [-59, 2.5, 30], lens=22),
        "craft": base.add_render_camera("V30_camera_craft_open_hours_section", [26, 1.9, 53], [58, 2.4, 43], lens=22),
    }

    ceiling = get_named_collection("ceiling baffles")
    original_ceiling_render = {obj.name: obj.hide_render for obj in ceiling.objects}
    try:
        for obj in ceiling.objects:
            obj.hide_render = True
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v30-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        for obj in ceiling.objects:
            obj.hide_render = original_ceiling_render.get(obj.name, False)

    for key in ("entry", "forum", "origin", "craft"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v30-full-gallery-{key}.png")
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
    print("V30 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v30-full-gallery-roofcut.png'}")


if __name__ == "__main__":
    main()
