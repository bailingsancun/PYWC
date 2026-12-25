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
import build_v34_full_gallery as v34


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v36-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v37-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v37-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"

PROTECTED_PREFIXES = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")


def create_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def material_by_tokens(*tokens, required=True):
    lowered = [token.lower() for token in tokens]
    for material in bpy.data.materials:
        name = material.name.lower()
        if all(token in name for token in lowered):
            return material
    if required:
        raise KeyError(f"Missing material for tokens: {tokens}")
    return None


def mat_once(name, color, roughness=0.72, metallic=0.0, alpha=1.0, emission=None, emission_strength=0.0):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    return base.mat_principled(name, color, roughness, metallic, alpha, emission, emission_strength)


def set_principled(material, *, base_color=None, alpha=None, emission_strength=None, roughness=None):
    if not material or not material.use_nodes:
        return
    bsdf = material.node_tree.nodes.get("Principled BSDF")
    if not bsdf:
        return
    if base_color is not None and "Base Color" in bsdf.inputs:
        bsdf.inputs["Base Color"].default_value = base_color
        material.diffuse_color = base_color
    if alpha is not None and "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
        material.diffuse_color = (
            material.diffuse_color[0],
            material.diffuse_color[1],
            material.diffuse_color[2],
            alpha,
        )
        material.blend_method = "BLEND" if alpha < 1 else "OPAQUE"
    if emission_strength is not None and "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if roughness is not None and "Roughness" in bsdf.inputs:
        bsdf.inputs["Roughness"].default_value = roughness


def active_object():
    obj = getattr(bpy.context, "object", None)
    if obj is None:
        obj = bpy.context.view_layer.objects.active
    if obj is None and getattr(bpy.context, "selected_objects", None):
        obj = bpy.context.selected_objects[-1]
    if obj is None:
        raise RuntimeError("Blender did not expose an active object after add operation")
    return obj


def assign(obj, material):
    obj.data.materials.clear()
    obj.data.materials.append(material)
    return obj


def link_to(collection, obj):
    for existing in list(obj.users_collection):
        existing.objects.unlink(obj)
    collection.objects.link(obj)
    return obj


def ensure_active(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def add_box(name, pos, size, material, collection, bevel=0.0, yaw=0.0, shadow=True):
    bpy.ops.mesh.primitive_cube_add(size=1, location=base.three_loc(pos), rotation=(0, 0, 0))
    obj = active_object()
    obj.name = name
    obj.data.name = f"{name}_mesh"
    obj.dimensions = base.three_dims(size)
    ensure_active(obj)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler[2] = yaw
    assign(obj, material)
    if hasattr(obj, "visible_shadow"):
        obj.visible_shadow = shadow
    elif hasattr(obj, "cast_shadow"):
        obj.cast_shadow = shadow
    if bevel > 0:
        mod = obj.modifiers.new("small real edge bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 3 if bevel > 0.06 else 2
        mod.affect = "EDGES"
        obj.modifiers.new("weighted museum normals", "WEIGHTED_NORMAL")
    if collection:
        link_to(collection, obj)
    return obj


def add_cylinder(name, pos, radius, height, material, vertices=96, bevel=0.0, collection=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=height, location=base.three_loc(pos))
    obj = active_object()
    obj.name = name
    obj.data.name = f"{name}_mesh"
    assign(obj, material)
    if bevel > 0:
        mod = obj.modifiers.new("soft cylinder rim", "BEVEL")
        mod.width = bevel
        mod.segments = 3
        mod.affect = "EDGES"
        obj.modifiers.new("weighted normals", "WEIGHTED_NORMAL")
    if collection:
        link_to(collection, obj)
    return obj


def add_label(name, text, pos, size, material, yaw=0.0, collection=None, align="CENTER"):
    bpy.ops.object.text_add(location=base.three_loc(pos), rotation=(math.radians(90), 0, yaw))
    obj = active_object()
    obj.name = name
    obj.data.name = f"{name}_curve"
    obj.data.body = text
    obj.data.align_x = align
    obj.data.align_y = "CENTER"
    obj.data.size = size
    obj.data.extrude = 0.01
    assign(obj, material)
    if collection:
        link_to(collection, obj)
    return obj


def add_render_camera(name, pos, target, lens=24, ortho=None):
    bpy.ops.object.camera_add(location=base.three_loc(pos))
    camera = active_object()
    camera.name = name
    base.point_at(camera, target)
    camera.data.lens = lens
    if ortho:
        camera.data.type = "ORTHO"
        camera.data.ortho_scale = ortho
    return camera


def add_area_light(name, pos, target, energy, size, collection):
    bpy.ops.object.light_add(type="AREA", location=base.three_loc(pos))
    obj = active_object()
    obj.name = name
    obj.data.energy = energy
    obj.data.size = size
    if hasattr(obj.data, "use_shadow"):
        obj.data.use_shadow = False
    base.point_at(obj, target)
    link_to(collection, obj)
    return obj


def safe_remove_object(obj):
    if obj.name.startswith(PROTECTED_PREFIXES):
        return False
    data = getattr(obj, "data", None)
    bpy.data.objects.remove(obj, do_unlink=True)
    if data and getattr(data, "users", 0) == 0:
        for bucket in (bpy.data.meshes, bpy.data.curves, bpy.data.lights):
            try:
                if data.name in bucket:
                    bucket.remove(data)
                    break
            except TypeError:
                pass
    return True


def three_position(obj):
    return obj.location.x, obj.location.z, -obj.location.y


def build_v37_mats():
    mats = {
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
        "paper": material_by_tokens("archive warm paper", required=False) or material_by_tokens("archive warm paper and linen"),
        "warm_light": material_by_tokens("warm integrated light strip"),
        "cyan": material_by_tokens("low cyan media glow"),
        "acoustic": material_by_tokens("continuous warm black acoustic ceiling", required=False)
        or mat_once("V37 warm graphite acoustic ceiling material", (0.120, 0.112, 0.096, 1), roughness=0.82),
        "service": material_by_tokens("subtle graphite service access panel", required=False)
        or mat_once("V37 warm grey sealed ceiling service panel", (0.185, 0.172, 0.145, 1), roughness=0.74),
        "bright_wash": material_by_tokens("warm high-CRI museum wash", required=False)
        or mat_once(
            "V37 warm high-CRI museum wash diffuser",
            (1.0, 0.87, 0.60, 0.82),
            roughness=0.30,
            alpha=0.82,
            emission=(1.0, 0.78, 0.44, 1),
            emission_strength=4.6,
        ),
        "soft_wash": material_by_tokens("soft ivory wall-wash glow", required=False)
        or mat_once(
            "V37 soft ivory wall-wash glow veil",
            (1.0, 0.92, 0.74, 0.50),
            roughness=0.40,
            alpha=0.50,
            emission=(1.0, 0.80, 0.50, 1),
            emission_strength=1.9,
        ),
        "label": material_by_tokens("warm etched label", required=False)
        or mat_once("V37 warm etched label strip material", (0.78, 0.68, 0.50, 1), roughness=0.72),
    }
    return mats


def tune_open_hours_readability(mats):
    scene = bpy.context.scene
    scene.view_settings.exposure = 0.72
    scene.view_settings.gamma = 1.0
    if scene.world:
        scene.world.color = (0.115, 0.103, 0.085)

    set_principled(mats["stone"], base_color=(0.68, 0.66, 0.60, 1), roughness=0.78)
    set_principled(mats["plaster"], base_color=(0.94, 0.90, 0.80, 1), roughness=0.84)
    set_principled(mats["marble"], base_color=(0.76, 0.71, 0.62, 1), roughness=0.60)
    set_principled(mats["warm_light"], base_color=(1.0, 0.87, 0.62, 1), emission_strength=6.1, roughness=0.16)
    set_principled(mats["bright_wash"], base_color=(1.0, 0.88, 0.62, 0.86), alpha=0.86, emission_strength=5.0)
    set_principled(mats["screen"], base_color=(1.0, 0.94, 0.78, 0.62), alpha=0.62, emission_strength=0.62)
    set_principled(mats["glass"], base_color=(0.90, 0.99, 0.96, 0.36), alpha=0.36, roughness=0.10)


def remove_entry_axis_visual_clutter():
    removed = []
    for obj in list(bpy.data.objects):
        if obj.name.startswith(PROTECTED_PREFIXES):
            continue
        lower = obj.name.lower()
        should_remove = False

        # The first-person view from spawn should read as a clear public spine.
        entry_or_directory = (
            lower.startswith("v37_entry_guide_")
            or lower.startswith("v37_entry_visit_")
            or "spine_west_directory" in lower
            or "spine_east_directory" in lower
            or "spine_quiet_walnut_rest_bench" in lower
            or "spine_rest_bench_black_recessed_base" in lower
            or "freestanding_direction_totem" in lower
            or "dynamic_zone_index_plate" in lower
        )
        if entry_or_directory:
            should_remove = True

        # Open a visible central aisle through the theatre so seats do not read as a wall.
        if obj.type == "MESH" and "v37_forum" in lower and any(token in lower for token in ("bench", "backrest")):
            x, _, z = three_position(obj)
            if abs(x) < 6.25 and 7.5 <= z <= 12.4:
                should_remove = True

        if should_remove:
            removed.append(obj.name)
            safe_remove_object(obj)

    print(f"V37 removed entry-axis visual clutter: {len(removed)}", flush=True)


def add_clear_entry_spine_layer(mats, collection):
    # Low, flush, and edge-mounted elements keep the walking axis optically open.
    add_box("V37_entry_spine_continuous_pale_axis_field", [0, 0.178, 35.2], [7.55, 0.016, 44.6], mats["marble"], collection, bevel=0.004, shadow=False)
    add_box("V37_entry_spine_center_brass_inlay_compass_line", [0, 0.205, 36.0], [0.052, 0.018, 41.8], mats["brass"], collection, bevel=0.001, shadow=False)
    for side, x in (("west", -4.05), ("east", 4.05)):
        add_box(f"V37_entry_spine_{side}_black_floor_shadow_edge", [x, 0.212, 35.2], [0.040, 0.018, 42.8], mats["shadow"], collection, bevel=0.001, shadow=False)
        add_box(f"V37_entry_spine_{side}_warm_floor_graze_line", [x * 1.055, 0.235, 35.2], [0.030, 0.020, 38.0], mats["bright_wash"], collection, bevel=0.001, shadow=False)

    for side, x, yaw in (("west", -10.55, math.pi / 2), ("east", 10.55, -math.pi / 2)):
        add_box(f"V37_entry_{side}_flush_wall_directory_black_reveal", [x, 2.22, 49.8], [0.14, 3.05, 4.8], mats["black"], collection, bevel=0.010)
        add_box(f"V37_entry_{side}_flush_wall_directory_frosted_runtime_panel", [x * 0.998, 2.24, 49.8], [0.045, 2.46, 3.72], mats["screen"], collection, bevel=0.006, shadow=False)
        add_box(f"V37_entry_{side}_flush_wall_directory_warm_header_lens", [x * 0.995, 3.74, 49.8], [0.038, 0.050, 3.34], mats["bright_wash"], collection, bevel=0.001, shadow=False)
        add_label(f"V37_entry_{side}_flush_directory_label", "GALLERY", [x * 0.992, 1.08, 51.15], 0.18, mats["label"], yaw=yaw, collection=collection)

    for i, z in enumerate([51.5, 44.0, 36.5, 29.0, 21.5, 14.0], start=1):
        add_box(f"V37_entry_spine_floor_subtle_cross_threshold_{i:02d}", [0, 0.222, z], [6.8, 0.014, 0.035], mats["brass"], collection, bevel=0.001, shadow=False)


def add_sealed_entry_ceiling_layer(mats, collection):
    add_box("V37_entry_spine_sealed_warm_graphite_acoustic_soffit", [0, 5.82, 31.8], [20.4, 0.11, 53.8], mats["acoustic"], collection, bevel=0.014)
    add_box("V37_entry_spine_recessed_warm_service_panel_field", [0, 5.74, 31.8], [16.8, 0.045, 48.8], mats["service"], collection, bevel=0.006)
    add_box("V37_entry_spine_narrow_black_center_service_reveal", [0, 5.70, 31.8], [3.9, 0.050, 48.0], mats["shadow"], collection, bevel=0.004)
    for side, x in (("west", -9.55), ("east", 9.55)):
        add_box(f"V37_entry_spine_{side}_continuous_black_ceiling_cove", [x, 5.64, 31.8], [0.16, 0.13, 51.5], mats["shadow"], collection, bevel=0.005)
        add_box(f"V37_entry_spine_{side}_continuous_warm_ceiling_wash_lens", [x * 0.982, 5.55, 31.8], [0.045, 0.045, 49.0], mats["bright_wash"], collection, bevel=0.001, shadow=False)

    for i, z in enumerate([54.0, 48.0, 42.0, 36.0, 30.0, 24.0, 18.0, 12.0], start=1):
        add_box(f"V37_entry_spine_walnut_ceiling_baffle_clear_axis_{i:02d}", [0, 5.42, z], [18.2, 0.14, 0.18], mats["wood"], collection, bevel=0.006)
        add_box(f"V37_entry_spine_warm_linear_light_between_baffles_{i:02d}", [0, 5.30, z - 2.45], [11.8, 0.040, 0.040], mats["bright_wash"], collection, bevel=0.001, shadow=False)

    for i, z in enumerate([56.5, 50.5, 44.5, 38.5, 32.5, 26.5, 20.5, 14.5], start=1):
        for x in (-7.25, 7.25):
            add_cylinder(f"V37_entry_spine_black_micro_pinspot_{i:02d}_{'w' if x < 0 else 'e'}", [x, 5.18, z], 0.115, 0.20, mats["black"], vertices=28, bevel=0.004, collection=collection)
            add_cylinder(f"V37_entry_spine_warm_micro_pinspot_lens_{i:02d}_{'w' if x < 0 else 'e'}", [x, 5.00, z], 0.088, 0.028, mats["bright_wash"], vertices=28, bevel=0.002, collection=collection)


def add_forum_clear_aisle_correction(mats, collection):
    add_box("V37_forum_clear_center_aisle_pale_stone_runway", [0, 0.184, 10.2], [5.4, 0.018, 8.8], mats["marble"], collection, bevel=0.004, shadow=False)
    for x, side in [(-3.05, "west"), (3.05, "east")]:
        add_box(f"V37_forum_{side}_aisle_brass_edge_line", [x, 0.214, 10.2], [0.040, 0.018, 8.2], mats["brass"], collection, bevel=0.001, shadow=False)
    for i, (x, z, yaw) in enumerate([(-9.2, 10.8, -0.42), (9.2, 10.8, 0.42), (-10.7, 8.8, -0.62), (10.7, 8.8, 0.62)], start=1):
        add_box(f"V37_forum_sidecrescent_relocated_low_walnut_seat_{i:02d}", [x, 0.70, z], [2.35, 0.38, 0.86], mats["wood"], collection, bevel=0.022, yaw=yaw)
        add_box(f"V37_forum_sidecrescent_relocated_black_shadow_base_{i:02d}", [x, 0.38, z], [2.18, 0.20, 0.70], mats["shadow"], collection, bevel=0.010, yaw=yaw)
        add_box(f"V37_forum_sidecrescent_low_warm_nosing_{i:02d}", [x, 0.94, z - 0.38], [1.86, 0.030, 0.034], mats["bright_wash"], collection, bevel=0.001, yaw=yaw, shadow=False)


def add_v37_open_hours_lighting(mats, collection):
    for side, x in (("west", -10.22), ("east", 10.22)):
        add_box(f"V37_entry_{side}_long_low_wall_wash_lens", [x, 0.96, 34.8], [0.040, 0.055, 41.0], mats["bright_wash"], collection, bevel=0.001, shadow=False)
        add_box(f"V37_entry_{side}_upper_soft_plaster_wash_veil", [x * 0.994, 3.84, 34.8], [0.034, 0.050, 38.0], mats["soft_wash"], collection, bevel=0.001, shadow=False)

    lights = v34.get_named_collection("render-only lighting")
    for suffix, pos, target, energy, size in [
        ("entry_axis_open_hours_even_key", [0, 6.2, 48], [0, 1.05, 39], 980, 19.0),
        ("entry_threshold_daylight_lift", [0, 5.9, 58], [0, 0.9, 53], 620, 12.0),
        ("public_spine_ceiling_cove_fill", [0, 6.0, 28], [0, 1.1, 28], 860, 22.0),
        ("forum_clear_aisle_soft_pool", [0, 5.6, 12], [0, 0.9, 9.5], 520, 11.0),
    ]:
        add_area_light(f"V37_render_{suffix}", pos, target, energy, size, lights)


def add_v37_layer():
    mats = build_v37_mats()
    tune_open_hours_readability(mats)
    remove_entry_axis_visual_clutter()
    collection = create_collection("V37 clear public spine sealed ceiling and open-hours lighting")
    add_clear_entry_spine_layer(mats, collection)
    add_sealed_entry_ceiling_layer(mats, collection)
    add_forum_clear_aisle_correction(mats, collection)
    add_v37_open_hours_lighting(mats, collection)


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


def hide_objects_for_roofcut(name_fragments):
    original = {}
    lowered_fragments = [fragment.lower() for fragment in name_fragments]
    for obj in bpy.data.objects:
        if not any(fragment in obj.name.lower() for fragment in lowered_fragments):
            continue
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
        "roofcut": add_render_camera("V37_camera_roofcut_clear_axis_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": add_render_camera("V37_camera_entry_clear_sealed_spine", [0, 1.72, 63.2], [0, 2.52, 22.5], lens=24),
        "forum": add_render_camera("V37_camera_forum_clear_center_aisle", [7.6, 1.95, 17.0], [0, 2.52, -7.4], lens=26),
        "spine": add_render_camera("V37_camera_spine_side_ceiling_and_clear_route", [-8.7, 1.82, 51.0], [0.0, 2.64, 22.0], lens=24),
    }

    original = hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    original.update(
        hide_objects_for_roofcut(
            [
                "v37_entry_spine_sealed",
                "v37_entry_spine_recessed",
                "v37_entry_spine_narrow_black_center",
                "v37_entry_spine_walnut_ceiling",
                "v37_entry_spine_warm_linear",
                "v37_entry_spine_black_micro",
                "v37_entry_spine_warm_micro",
                "v37_entry_spine_continuous_black_ceiling",
                "v37_entry_spine_continuous_warm_ceiling",
                "v37_origin_ceiling",
                "v37_origin_track",
                "v37_origin_square_lantern",
                "v37_craft_ceiling",
                "v37_craft_track",
                "v37_craft_square_lantern",
            ]
        )
    )
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v37-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        restore_hide_render(original)

    for key in ("entry", "forum", "spine"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v37-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    print("V37 open V36 source blend", flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    print("V37 rename scene", flush=True)
    v28.rename_scene_version(previous="V36", current="V37")
    print("V37 keep open-hours render/readability baseline", flush=True)
    v30.set_open_hours_render_settings()
    print("V37 add clear axis, sealed ceiling, and brighter open-hours layer", flush=True)
    add_v37_layer()
    if render:
        render_shots()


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
    print("V37 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v37-full-gallery-entry.png'}")


if __name__ == "__main__":
    main()
