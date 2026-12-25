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


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v33-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v34-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v34-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"

PROTECTED_PREFIXES = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")


def create_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def get_named_collection(fragment):
    lowered = fragment.lower()
    for collection in bpy.data.collections:
        if lowered in collection.name.lower():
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


def mat_principled_once(name, color, roughness=0.72, metallic=0.0, alpha=1.0, emission=None, emission_strength=0.0):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    return base.mat_principled(name, color, roughness, metallic, alpha, emission, emission_strength)


def add_box(name, pos, size, material, collection, bevel=0.0, yaw=0.0, shadow=True):
    return base.add_box(name, pos, size, material, yaw=yaw, bevel=bevel, collection=collection, shadow=shadow)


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


def set_principled(material, *, base_color=None, alpha=None, roughness=None, metallic=None, emission=None, emission_strength=None):
    if not material:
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
    if roughness is not None and "Roughness" in principled.inputs:
        principled.inputs["Roughness"].default_value = roughness
    if metallic is not None and "Metallic" in principled.inputs:
        principled.inputs["Metallic"].default_value = metallic
    if emission is not None and "Emission Color" in principled.inputs:
        principled.inputs["Emission Color"].default_value = emission
    if emission_strength is not None and "Emission Strength" in principled.inputs:
        principled.inputs["Emission Strength"].default_value = emission_strength


def build_v34_mats():
    return {
        "stone": material_by_tokens("polyhaven", "grey_tiles", required=False) or material_by_tokens("warm grey stone floor"),
        "plaster": material_by_tokens("polyhaven", "plastered_wall_04", required=False) or material_by_tokens("warm ivory plaster wall"),
        "wood": material_by_tokens("polyhaven", "wood_floor", required=False) or material_by_tokens("smoked walnut dark wood"),
        "marble": material_by_tokens("polyhaven", "marble_01", required=False) or material_by_tokens("honed readable dark stone"),
        "black": material_by_tokens("satin readable black steel"),
        "shadow": material_by_tokens("black recessed architectural reveal"),
        "brass": material_by_tokens("brushed brass"),
        "glass": material_by_tokens("low iron case glass", required=False) or material_by_tokens("frosted museum glass"),
        "screen": material_by_tokens("translucent shadow screen"),
        "vellum": material_by_tokens("warm vellum curatorial panel"),
        "paper": material_by_tokens("archive warm paper and linen"),
        "warm_light": material_by_tokens("warm integrated light strip"),
        "cyan": material_by_tokens("low cyan media glow"),
        "plum": material_by_tokens("deep plum character gallery fabric", required=False),
        "bright_wash": mat_principled_once(
            "V34 warm high-CRI museum wash diffuser",
            (1.0, 0.86, 0.58, 0.78),
            roughness=0.32,
            alpha=0.78,
            emission=(1.0, 0.76, 0.42, 1),
            emission_strength=3.8,
        ),
        "soft_wash": mat_principled_once(
            "V34 soft ivory wall-wash glow veil",
            (1.0, 0.91, 0.72, 0.46),
            roughness=0.40,
            alpha=0.46,
            emission=(1.0, 0.79, 0.48, 1),
            emission_strength=1.55,
        ),
        "label": mat_principled_once("V34 warm etched label strip material", (0.78, 0.68, 0.50, 1), roughness=0.72),
        "ink": mat_principled_once("V34 softened ink exhibit silhouette", (0.030, 0.026, 0.022, 1), roughness=0.84),
        "rubber": material_by_tokens("black conservation rubber gasket detail", required=False) or material_by_tokens("black recessed architectural reveal"),
    }


def tune_v34_material_readability(mats):
    scene = bpy.context.scene
    scene.view_settings.exposure = 0.56
    if scene.world:
        scene.world.color = (0.090, 0.082, 0.068)

    set_principled(mats["stone"], base_color=(0.62, 0.60, 0.55, 1), roughness=0.78)
    set_principled(mats["plaster"], base_color=(0.90, 0.86, 0.76, 1), roughness=0.84)
    set_principled(mats["wood"], base_color=(0.34, 0.20, 0.105, 1), roughness=0.56)
    set_principled(mats["marble"], base_color=(0.70, 0.66, 0.58, 1), roughness=0.62)
    set_principled(mats["warm_light"], base_color=(1.0, 0.86, 0.58, 1), emission_strength=5.2, roughness=0.18)
    set_principled(mats["screen"], base_color=(1.0, 0.93, 0.76, 0.58), alpha=0.58, emission_strength=0.46, roughness=0.42)
    set_principled(mats["glass"], base_color=(0.86, 0.98, 0.96, 0.38), alpha=0.38, roughness=0.11)
    if mats["plum"]:
        set_principled(mats["plum"], base_color=(0.30, 0.105, 0.165, 1), roughness=0.72)


def add_entry_runtime_clearance_and_wash(mats, collection):
    # Keep the visitor's first sightline clear: all added light detail is flush, high, or side-mounted.
    add_box("V34_entry_clear_axis_satin_stone_readability_overlay", [0, 0.292, 35.7], [6.55, 0.018, 39.6], mats["stone"], collection, bevel=0.004, shadow=False)
    for side, x in (("west", -9.72), ("east", 9.72)):
        add_box(f"V34_entry_{side}_continuous_low_wall_wash_diffuser", [x, 1.02, 39.6], [0.040, 0.070, 33.8], mats["bright_wash"], collection, bevel=0.002, shadow=False)
        add_box(f"V34_entry_{side}_upper_plaster_graze_soft_veil", [x * 0.992, 3.78, 39.6], [0.036, 0.060, 31.0], mats["soft_wash"], collection, bevel=0.002, shadow=False)
    for i, z in enumerate([50.5, 43.0, 35.5, 28.0, 20.5], start=1):
        for x in (-5.75, 5.75):
            base.add_cylinder(f"V34_spine_gallery_grade_black_pinspot_{i:02d}_{'w' if x < 0 else 'e'}", [x, 5.18, z], 0.145, 0.24, mats["black"], vertices=28, bevel=0.005, collection=collection)
            base.add_cylinder(f"V34_spine_gallery_grade_warm_lens_{i:02d}_{'w' if x < 0 else 'e'}", [x, 4.98, z], 0.110, 0.032, mats["bright_wash"], vertices=28, bevel=0.002, collection=collection)


def add_origin_reading_light_and_case_precision(mats, collection):
    for i, z in enumerate([44, 38, 32, 26, 20], start=1):
        add_box(f"V34_origin_wallcase_even_warm_header_lens_{i:02d}", [-67.45, 4.22, z], [0.034, 0.052, 3.82], mats["bright_wash"], collection, bevel=0.001, shadow=False)
        add_box(f"V34_origin_wallcase_even_warm_foot_lens_{i:02d}", [-67.45, 1.02, z], [0.034, 0.042, 3.30], mats["bright_wash"], collection, bevel=0.001, shadow=False)
        for y in (1.62, 2.45, 3.28):
            add_box(f"V34_origin_wallcase_fine_shelf_line_{i:02d}_{int(y*100):03d}", [-67.42, y, z], [0.030, 0.024, 3.72], mats["brass"], collection, bevel=0.001)
        add_box(f"V34_origin_wallcase_object_silhouette_backer_{i:02d}", [-67.39, 2.52, z - 0.55], [0.026, 1.15, 0.52], mats["ink"], collection, bevel=0.002)
        add_box(f"V34_origin_wallcase_object_silhouette_pair_{i:02d}", [-67.38, 2.32, z + 0.62], [0.026, 0.82, 0.40], mats["ink"], collection, bevel=0.002)

    for i, x in enumerate([-58, -49, -40], start=1):
        z = 36.8 - (i - 1) * 3.2
        add_box(f"V34_origin_tablecase_bright_inner_linen_deck_{i:02d}", [x, 1.76, z], [3.55, 0.038, 1.25], mats["paper"], collection, bevel=0.006)
        add_box(f"V34_origin_tablecase_micro_accession_label_front_{i:02d}", [x - 1.10, 1.86, z + 1.10], [1.05, 0.030, 0.040], mats["label"], collection, bevel=0.001)
        add_box(f"V34_origin_tablecase_warm_internal_lens_{i:02d}", [x, 1.92, z - 1.02], [3.72, 0.030, 0.032], mats["bright_wash"], collection, bevel=0.001, shadow=False)
        for j, dx in enumerate([-0.88, 0.0, 0.88], start=1):
            add_box(f"V34_origin_tablecase_small_shadow_artifact_{i:02d}_{j:02d}", [x + dx, 1.88, z + 0.10 * (j - 2)], [0.34, 0.13, 0.28], mats["ink"], collection, bevel=0.004, yaw=0.10 * (j - 2))


def add_character_gallery_readability(mats, collection):
    add_box("V34_characters_north_lineage_continuous_high_reading_lens", [-52.0, 4.18, -21.36], [47.2, 0.046, 0.035], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    add_box("V34_characters_south_screen_continuous_low_reading_lens", [-52.0, 0.86, -58.42], [47.2, 0.045, 0.035], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    add_box("V34_characters_west_archive_wall_readable_edge_lens", [-79.42, 3.55, -42.5], [0.034, 0.042, 31.0], mats["bright_wash"], collection, bevel=0.001, shadow=False)

    for i in range(12):
        x = -75.0 + i * 4.15
        add_box(f"V34_characters_north_case_specimen_shadow_mount_{i+1:02d}", [x - 0.45, 2.42, -21.32], [0.36, 1.05, 0.026], mats["ink"], collection, bevel=0.002)
        add_box(f"V34_characters_north_case_tiny_accession_label_{i+1:02d}", [x + 0.58, 1.05, -21.30], [0.76, 0.034, 0.026], mats["label"], collection, bevel=0.001)

    for i, z in enumerate([-55.5, -49.5, -43.5, -37.5, -31.5], start=1):
        add_box(f"V34_characters_east_relief_warm_side_graze_{i:02d}", [-25.46, 2.45, z + 1.72], [0.028, 2.25, 0.028], mats["bright_wash"], collection, bevel=0.001, shadow=False)


def add_forum_open_hours_theatre_lift(mats, collection):
    add_box("V34_forum_screen_even_upper_warm_wash", [0, 4.58, -7.43], [12.4, 0.038, 0.032], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    add_box("V34_forum_screen_even_lower_warm_wash", [0, 1.42, -7.43], [12.4, 0.038, 0.032], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    for side, x in (("west", -8.72), ("east", 8.72)):
        add_box(f"V34_forum_{side}_proscenium_vertical_warm_reveal", [x, 3.08, -7.34], [0.040, 3.36, 0.030], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    for i, angle in enumerate([-62, -43, -24, 24, 43, 62], start=1):
        rad = math.radians(angle)
        x = math.sin(rad) * 11.0
        z = 6.2 + math.cos(rad) * 4.4
        add_box(f"V34_forum_audience_step_warm_nosing_{i:02d}", [x, 0.74, z], [0.72, 0.032, 0.038], mats["bright_wash"], collection, bevel=0.001, yaw=-rad, shadow=False)


def add_render_light_lift():
    lights = get_named_collection("render-only lighting")
    specs = [
        ("v34_entry_spine_open_hours_key", [0, 6.25, 43], [0, 1.05, 36], 720, 16.0),
        ("v34_entry_threshold_bright_floor", [0, 5.9, 56], [0, 0.9, 53], 430, 11.0),
        ("v34_forum_theatre_reading_fill", [0, 5.85, 2.5], [0, 1.8, -6.8], 560, 13.0),
        ("v34_origin_wallcase_high_key", [-54, 5.8, 36], [-66, 1.8, 33], 760, 18.0),
        ("v34_origin_tablecase_reading_fill", [-45, 4.8, 40], [-50, 1.4, 34], 420, 10.0),
        ("v34_characters_full_room_soft_lift", [-52, 5.8, -41], [-52, 1.2, -41], 760, 19.0),
        ("v34_characters_lineage_wall_key", [-56, 4.8, -27], [-70, 2.1, -21.5], 420, 11.0),
        ("v34_heritage_ai_rear_balance", [38, 5.8, -44], [38, 1.2, -45], 520, 20.0),
    ]
    for suffix, pos, target, energy, size in specs:
        add_area_light(f"V34_render_{suffix}", pos, target, energy, size, lights)


def add_v34_layer():
    mats = build_v34_mats()
    tune_v34_material_readability(mats)
    collection = create_collection("V34 open-hours readability and crafted exhibit detail layer")
    add_entry_runtime_clearance_and_wash(mats, collection)
    add_origin_reading_light_and_case_precision(mats, collection)
    add_character_gallery_readability(mats, collection)
    add_forum_open_hours_theatre_lift(mats, collection)
    add_render_light_lift()


def build_scene(render=False):
    print("V34 open V33 source blend", flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    print("V34 rename scene", flush=True)
    v28.rename_scene_version(previous="V33", current="V34")
    print("V34 keep V30 open-hours baseline", flush=True)
    v30.set_open_hours_render_settings()
    v30.tune_open_hours_material_readability()
    print("V34 add open-hours readability/detail layer", flush=True)
    add_v34_layer()
    if render:
        render_shots()


def hide_for_roofcut(collection_fragments):
    original = {}
    lowered_fragments = [fragment.lower() for fragment in collection_fragments]
    for collection in bpy.data.collections:
        if not any(fragment in collection.name.lower() for fragment in lowered_fragments):
            continue
        for obj in collection.objects:
            original[obj.name] = obj.hide_render
            obj.hide_render = True
    return original


def restore_hide_render(original):
    for name, hide_render in original.items():
        obj = bpy.data.objects.get(name)
        if obj:
            obj.hide_render = hide_render


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    cameras = {
        "roofcut": base.add_render_camera("V34_camera_roofcut_open_hours_detail_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": base.add_render_camera("V34_camera_entry_bright_clear_spine", [0, 1.72, 63.2], [0, 2.55, 24], lens=24),
        "forum": base.add_render_camera("V34_camera_forum_open_shadow_theatre", [7.6, 1.95, 17.0], [0, 2.62, -7.4], lens=26),
        "section": base.add_render_camera("V34_camera_origin_readable_case_detail_section", [-24.5, 1.85, 44.0], [-60.0, 2.35, 31.5], lens=23),
        "characters": base.add_render_camera("V34_camera_characters_lit_lineage_gallery", [-30, 1.82, -27.6], [-65, 2.35, -48.0], lens=24),
    }

    original = hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v34-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        restore_hide_render(original)

    for key in ("entry", "forum", "section", "characters"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v34-full-gallery-{key}.png")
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
    print("V34 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v34-full-gallery-entry.png'}")


if __name__ == "__main__":
    main()
