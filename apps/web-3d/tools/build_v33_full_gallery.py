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
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v32-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v33-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v33-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"
TEXTURE_ROOT = ROOT / "public" / "assets" / "textures" / "gallery" / "v33" / "polyhaven"

PROTECTED_PREFIXES = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")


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


def load_texture(asset_id, suffix):
    path = TEXTURE_ROOT / asset_id / "textures" / f"{asset_id}_{suffix}_1k.jpg"
    if not path.exists():
        raise FileNotFoundError(path)
    image = bpy.data.images.load(str(path), check_existing=True)
    if suffix != "diff":
        image.colorspace_settings.name = "Non-Color"
    return image


def create_polyhaven_material(name, asset_id, color, *, use_diffuse=False, normal_strength=0.16, roughness=0.72, metallic=0.0):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing

    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.diffuse_color = color
    material["assetSource"] = "Poly Haven"
    material["assetId"] = asset_id
    material["assetLicense"] = "CC0"
    material["assetUse"] = "V33 controlled PBR material reference"

    nodes = material.node_tree.nodes
    links = material.node_tree.links
    principled = nodes.get("Principled BSDF")
    if principled:
        if "Base Color" in principled.inputs:
            principled.inputs["Base Color"].default_value = color
        if "Roughness" in principled.inputs:
            principled.inputs["Roughness"].default_value = roughness
        if "Metallic" in principled.inputs:
            principled.inputs["Metallic"].default_value = metallic

        if use_diffuse:
            diff = nodes.new("ShaderNodeTexImage")
            diff.name = f"{asset_id}_diff_1k"
            diff.image = load_texture(asset_id, "diff")
            diff.extension = "REPEAT"
            links.new(diff.outputs["Color"], principled.inputs["Base Color"])

        normal_tex = nodes.new("ShaderNodeTexImage")
        normal_tex.name = f"{asset_id}_nor_gl_1k"
        normal_tex.image = load_texture(asset_id, "nor_gl")
        normal_tex.extension = "REPEAT"
        normal = nodes.new("ShaderNodeNormalMap")
        normal.inputs["Strength"].default_value = normal_strength
        links.new(normal_tex.outputs["Color"], normal.inputs["Color"])
        links.new(normal.outputs["Normal"], principled.inputs["Normal"])

        arm = nodes.new("ShaderNodeTexImage")
        arm.name = f"{asset_id}_arm_1k"
        arm.image = load_texture(asset_id, "arm")
        arm.extension = "REPEAT"
        sep = nodes.new("ShaderNodeSeparateColor")
        links.new(arm.outputs["Color"], sep.inputs["Color"])
        if "Green" in sep.outputs and "Roughness" in principled.inputs:
            links.new(sep.outputs["Green"], principled.inputs["Roughness"])
        if "Blue" in sep.outputs and "Metallic" in principled.inputs:
            links.new(sep.outputs["Blue"], principled.inputs["Metallic"])

    return material


def build_v33_mats():
    return {
        "stone_pbr": create_polyhaven_material(
            "V33 PolyHaven grey_tiles honed gallery stone - CC0 PBR",
            "grey_tiles",
            (0.56, 0.55, 0.50, 1),
            use_diffuse=False,
            normal_strength=0.10,
            roughness=0.82,
        ),
        "plaster_pbr": create_polyhaven_material(
            "V33 PolyHaven plastered_wall_04 warm ivory plaster - CC0 PBR",
            "plastered_wall_04",
            (0.86, 0.82, 0.72, 1),
            use_diffuse=False,
            normal_strength=0.12,
            roughness=0.86,
        ),
        "wood_pbr": create_polyhaven_material(
            "V33 PolyHaven wood_floor smoked walnut grain detail - CC0 PBR",
            "wood_floor",
            (0.30, 0.17, 0.09, 1),
            use_diffuse=False,
            normal_strength=0.18,
            roughness=0.58,
        ),
        "marble_pbr": create_polyhaven_material(
            "V33 PolyHaven marble_01 honed stone accent - CC0 PBR",
            "marble_01",
            (0.62, 0.59, 0.53, 1),
            use_diffuse=True,
            normal_strength=0.08,
            roughness=0.64,
        ),
        "black": material_by_tokens("satin readable black steel"),
        "shadow": material_by_tokens("black recessed architectural reveal"),
        "brass": material_by_tokens("brushed brass"),
        "glass": material_by_tokens("low iron case glass", required=False) or material_by_tokens("frosted museum glass"),
        "screen": material_by_tokens("translucent shadow screen"),
        "vellum": material_by_tokens("warm vellum curatorial panel"),
        "warm_light": material_by_tokens("warm integrated light strip"),
        "cyan": material_by_tokens("low cyan media glow"),
        "paper": material_by_tokens("archive warm paper and linen"),
        "ink": mat_principled_once("V33 matte ink puppet silhouette detail", (0.026, 0.022, 0.019, 1), roughness=0.84),
        "rubber": mat_principled_once("V33 black conservation rubber gasket detail", (0.018, 0.017, 0.015, 1), roughness=0.70),
        "micro_shadow": mat_principled_once("V33 micro shadow joint dark reveal", (0.025, 0.023, 0.021, 1), roughness=0.76),
    }


def assign_materials_to_major_surfaces(mats):
    changed = 0
    for obj in bpy.data.objects:
        if not hasattr(obj, "data") or not hasattr(obj.data, "materials"):
            continue
        if obj.name.startswith(PROTECTED_PREFIXES):
            continue
        lower = obj.name.lower()
        material = None
        if any(token in lower for token in (
            "continuous_warm_grey_stone_floor",
            "honed_stone_circular_floor",
            "warm_stone_floor_insert",
            "threshold_dark_stone_sill",
            "dark_threshold_stone",
        )):
            material = mats["stone_pbr"]
        elif any(token in lower for token in (
            "ivory_boundary_wall",
            "ivory_return_wall",
            "ivory_backing",
            "long_ivory_cabinet_back",
            "honed_ivory_wall_core",
            "warm_ivory_plaster",
        )):
            material = mats["plaster_pbr"]
        elif any(token in lower for token in (
            "walnut_gate",
            "walnut_lattice",
            "walnut_base_rail",
            "wood_shadow_stage",
            "warm_wood_shadow_stage",
        )):
            material = mats["wood_pbr"]
        if material:
            obj.data.materials.clear()
            obj.data.materials.append(material)
            changed += 1
    print(f"V33 assigned CC0 PBR materials to major surfaces: {changed}", flush=True)


def remove_entry_axis_visual_clutter():
    remove_tokens = (
        "entry_translucent_shadow_lintel_screen",
        "entry_backlit_shadow_mountain_band",
        "entry_abstract_shadow_mountain_silhouette",
        "entry_small_cloud_shadow_sign",
        "entry_lintel_brass_cloud_shadow_identity",
        "entry_vellum_cloud_shadow_wordmark",
        "entry_layered_vellum_shadow_scrim",
        "entry_portal_layered_reveal_shadow_joint",
    )
    removed = []
    for obj in list(bpy.data.objects):
        if obj.name.startswith(PROTECTED_PREFIXES):
            continue
        lower = obj.name.lower()
        if any(token in lower for token in remove_tokens):
            name = obj.name
            if v28.safe_remove_object(obj):
                removed.append(name)
    print(f"V33 removed entry centerline visual clutter: {len(removed)}", flush=True)
    return removed


def add_entry_and_spine_clear_axis(mats, collection):
    add_box("V33_entry_spine_uninterrupted_honed_stone_clear_walkway", [0, 0.205, 36.6], [7.2, 0.032, 44.8], mats["stone_pbr"], collection, bevel=0.008)
    add_box("V33_entry_threshold_honed_marble_arrival_slab", [0, 0.232, 56.1], [9.6, 0.034, 8.8], mats["marble_pbr"], collection, bevel=0.010)
    add_box("V33_entry_spine_flush_brass_axis_line", [0, 0.258, 36.6], [0.070, 0.016, 42.4], mats["brass"], collection, bevel=0.001)
    for side, x in (("west", -3.62), ("east", 3.62)):
        add_box(f"V33_entry_spine_{side}_quiet_shadow_joint", [x, 0.262, 36.6], [0.030, 0.014, 41.8], mats["micro_shadow"], collection, bevel=0.001)
        add_box(f"V33_entry_spine_{side}_low_warm_walkway_graze", [x * 0.96, 0.272, 36.6], [0.030, 0.016, 39.5], mats["warm_light"], collection, bevel=0.001)
    for i, z in enumerate([51.5, 43.4, 35.3, 27.2, 19.1], start=1):
        add_box(f"V33_entry_spine_subtle_brass_pace_tick_{i:02d}", [0, 0.278, z], [0.58, 0.014, 0.045], mats["brass"], collection, bevel=0.001)


def add_entry_side_identity(mats, collection):
    for side, x, yaw in (("west", -10.05, -math.pi / 2), ("east", 10.05, math.pi / 2)):
        add_box(f"V33_entry_{side}_wall_integrated_shadow_identity_plaster_panel", [x, 2.82, 56.0], [0.070, 2.62, 7.25], mats["plaster_pbr"], collection, bevel=0.010)
        add_box(f"V33_entry_{side}_wall_frosted_identity_glass_skin", [x * 0.995, 2.82, 56.0], [0.044, 2.36, 6.68], mats["screen"], collection, bevel=0.008)
        add_box(f"V33_entry_{side}_identity_black_steel_left_reveal", [x * 0.992, 2.82, 52.62], [0.052, 2.46, 0.050], mats["black"], collection, bevel=0.001)
        add_box(f"V33_entry_{side}_identity_black_steel_right_reveal", [x * 0.992, 2.82, 59.38], [0.052, 2.46, 0.050], mats["black"], collection, bevel=0.001)
        add_box(f"V33_entry_{side}_identity_warm_caption_slot", [x * 0.990, 1.18, 56.0], [0.048, 0.045, 5.5], mats["warm_light"], collection, bevel=0.001)
        base.add_label(f"V33_entry_{side}_cloud_shadow_wall_title", "CLOUD SHADOW", [x * 0.985, 3.38, 56.0], 0.36, mats["brass"], yaw=yaw, collection=collection)
        base.add_label(f"V33_entry_{side}_museum_wall_subtitle", "DIGITAL SHADOW MUSEUM", [x * 0.985, 2.74, 56.0], 0.17, mats["paper"], yaw=yaw, collection=collection)

    add_box("V33_entry_high_black_steel_shadow_gate_thin_lintel", [0, 5.54, 57.4], [12.2, 0.13, 0.12], mats["black"], collection, bevel=0.004)
    add_box("V33_entry_high_warm_threshold_light_slot", [0, 5.34, 57.32], [9.8, 0.035, 0.035], mats["warm_light"], collection, bevel=0.001)


def add_spine_ceiling_and_light_detail(mats, collection):
    for i, z in enumerate([52, 46, 40, 34, 28, 22, 16], start=1):
        for side, x in (("west", -5.65), ("east", 5.65)):
            base.add_cylinder(f"V33_spine_{side}_black_adjustable_track_can_{i:02d}", [x, 5.03, z], 0.155, 0.34, mats["black"], vertices=28, bevel=0.006, collection=collection)
            base.add_cylinder(f"V33_spine_{side}_warm_lensed_spot_{i:02d}", [x, 4.82, z], 0.128, 0.040, mats["warm_light"], vertices=28, bevel=0.003, collection=collection)
            add_box(f"V33_spine_{side}_brass_focus_yoke_{i:02d}", [x, 4.93, z - 0.18], [0.34, 0.032, 0.035], mats["brass"], collection, bevel=0.001)


def add_origin_case_hardware(mats, collection):
    for i, z in enumerate([44, 38, 32, 26, 20], start=1):
        add_box(f"V33_origin_wall_case_black_rubber_left_gasket_{i:02d}", [-67.55, 2.45, z - 2.04], [0.045, 3.08, 0.040], mats["rubber"], collection, bevel=0.001)
        add_box(f"V33_origin_wall_case_black_rubber_right_gasket_{i:02d}", [-67.55, 2.45, z + 2.04], [0.045, 3.08, 0.040], mats["rubber"], collection, bevel=0.001)
        add_box(f"V33_origin_wall_case_brass_lock_escutcheon_{i:02d}", [-67.50, 1.62, z + 1.58], [0.040, 0.18, 0.12], mats["brass"], collection, bevel=0.003)
        add_box(f"V33_origin_wall_case_archival_number_rail_{i:02d}", [-67.49, 0.94, z], [0.040, 0.052, 2.55], mats["paper"], collection, bevel=0.001)

    for i, x in enumerate([-58, -49, -40], start=1):
        z = 36.8 - (i - 1) * 3.2
        add_box(f"V33_origin_table_case_black_laminated_gasket_front_{i:02d}", [x, 1.63, z + 1.05], [4.48, 0.055, 0.038], mats["rubber"], collection, bevel=0.001)
        add_box(f"V33_origin_table_case_black_laminated_gasket_back_{i:02d}", [x, 1.63, z - 1.05], [4.48, 0.055, 0.038], mats["rubber"], collection, bevel=0.001)
        add_box(f"V33_origin_table_case_tiny_brass_key_slot_{i:02d}", [x + 2.08, 1.42, z], [0.11, 0.10, 0.034], mats["brass"], collection, bevel=0.002)
        add_box(f"V33_origin_table_case_linen_artifact_tray_{i:02d}", [x - 0.38, 1.78, z], [2.75, 0.045, 1.10], mats["paper"], collection, bevel=0.006)


def add_character_lineage_detail(mats, collection):
    for i in range(12):
        x = -75.0 + i * 4.15
        add_box(f"V33_characters_north_case_fine_top_gasket_{i+1:02d}", [x, 3.98, -21.43], [3.05, 0.036, 0.030], mats["rubber"], collection, bevel=0.001)
        add_box(f"V33_characters_north_case_fine_bottom_gasket_{i+1:02d}", [x, 0.90, -21.43], [3.05, 0.036, 0.030], mats["rubber"], collection, bevel=0.001)
        add_box(f"V33_characters_north_case_brass_micro_lock_{i+1:02d}", [x + 1.45, 1.54, -21.39], [0.12, 0.16, 0.032], mats["brass"], collection, bevel=0.002)
    for i, z in enumerate([-55.5, -49.5, -43.5, -37.5, -31.5], start=1):
        add_box(f"V33_characters_east_relief_shadow_gap_upper_{i:02d}", [-25.49, 3.90, z], [0.035, 0.032, 3.25], mats["rubber"], collection, bevel=0.001)
        add_box(f"V33_characters_east_relief_shadow_gap_lower_{i:02d}", [-25.49, 1.20, z], [0.035, 0.032, 3.25], mats["rubber"], collection, bevel=0.001)


def add_forum_theatre_refinement(mats, collection):
    add_box("V33_forum_shadow_screen_pbr_plastered_backer", [0, 3.02, -7.66], [13.9, 3.72, 0.040], mats["plaster_pbr"], collection, bevel=0.006)
    add_box("V33_forum_shadow_screen_frosted_vellum_performance_skin", [0, 3.02, -7.60], [13.35, 3.32, 0.034], mats["screen"], collection, bevel=0.006)
    add_box("V33_forum_screen_top_black_tension_bar", [0, 4.82, -7.54], [13.80, 0.065, 0.060], mats["black"], collection, bevel=0.002)
    add_box("V33_forum_screen_bottom_black_tension_bar", [0, 1.20, -7.54], [13.80, 0.065, 0.060], mats["black"], collection, bevel=0.002)
    add_box("V33_forum_stage_warm_public_edge_light", [0, 0.62, 3.74], [8.7, 0.042, 0.040], mats["warm_light"], collection, bevel=0.001)
    add_box("V33_forum_black_puppet_rod_upper", [0, 3.72, -7.48], [11.3, 0.045, 0.040], mats["black"], collection, bevel=0.001)
    add_box("V33_forum_brass_puppet_rod_lower", [0, 2.12, -7.46], [10.6, 0.035, 0.032], mats["brass"], collection, bevel=0.001)
    for i, x in enumerate([-4.8, -2.4, 0.0, 2.4, 4.8], start=1):
        add_box(f"V33_forum_puppet_shadow_cutout_torso_{i:02d}", [x, 2.62 + 0.10 * (i % 2), -7.41], [0.30, 0.86, 0.026], mats["ink"], collection, bevel=0.003, yaw=0.08 * (i - 3))
        add_box(f"V33_forum_puppet_shadow_cutout_head_{i:02d}", [x, 3.15 + 0.10 * (i % 2), -7.40], [0.22, 0.22, 0.026], mats["ink"], collection, bevel=0.006)
        add_box(f"V33_forum_tiny_brass_joint_pin_{i:02d}", [x + 0.20, 2.66, -7.38], [0.045, 0.045, 0.018], mats["brass"], collection, bevel=0.001)
    for i, angle in enumerate([-58, -34, 34, 58], start=1):
        rad = math.radians(angle)
        x = math.sin(rad) * 8.8
        z = 6.1 + math.cos(rad) * 3.0
        add_box(f"V33_forum_audience_low_brass_row_marker_{i:02d}", [x, 0.54, z], [0.52, 0.035, 0.045], mats["brass"], collection, bevel=0.001, yaw=-rad)


def add_gallery_readability_lights():
    lights = get_named_collection("render-only lighting")
    specs = [
        ("entry_v33_clear_axis_softbox", [0, 6.2, 49], [0, 1.2, 36], 340, 12.5),
        ("spine_v33_floor_lift", [0, 5.2, 33], [0, 0.7, 31], 260, 13.0),
        ("forum_v33_screen_key", [0, 4.9, -1.0], [0, 2.5, -7.5], 260, 8.0),
        ("characters_v33_lineage_wall_fill", [-52, 4.8, -31], [-58, 1.6, -22], 300, 13.0),
        ("origin_v33_case_hardware_fill", [-51, 4.4, 39], [-62, 1.5, 33], 240, 10.0),
    ]
    for suffix, pos, target, energy, size in specs:
        add_area_light(f"V33_render_{suffix}", pos, target, energy, size, lights)


def add_v33_material_and_detail_layer():
    mats = build_v33_mats()
    assign_materials_to_major_surfaces(mats)
    remove_entry_axis_visual_clutter()
    collection = create_collection("V33 CC0 PBR material and near-field museum detail layer")
    add_entry_and_spine_clear_axis(mats, collection)
    add_entry_side_identity(mats, collection)
    add_spine_ceiling_and_light_detail(mats, collection)
    add_origin_case_hardware(mats, collection)
    add_character_lineage_detail(mats, collection)
    add_forum_theatre_refinement(mats, collection)
    add_gallery_readability_lights()


def build_scene(render=False):
    print("V33 open V32 source blend", flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    print("V33 rename scene", flush=True)
    v28.rename_scene_version(previous="V32", current="V33")
    print("V33 keep open-hours render settings", flush=True)
    v30.set_open_hours_render_settings()
    v30.tune_open_hours_material_readability()
    print("V33 add CC0 PBR material and museum detail layer", flush=True)
    add_v33_material_and_detail_layer()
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
        "roofcut": base.add_render_camera("V33_camera_roofcut_pbr_detail_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": base.add_render_camera("V33_camera_entry_clear_axis_materials", [0, 1.72, 63.2], [0, 2.6, 24], lens=24),
        "forum": base.add_render_camera("V33_camera_forum_refined_shadow_theatre", [7.6, 1.95, 17.0], [0, 2.60, -7.4], lens=26),
        "section": base.add_render_camera("V33_camera_origin_material_case_detail_section", [-24.5, 1.85, 44.0], [-60.0, 2.35, 31.5], lens=23),
        "characters": base.add_render_camera("V33_camera_characters_pbr_case_detail_clear_aisle", [-30, 1.82, -27.6], [-65, 2.35, -48.0], lens=24),
    }

    original = hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v33-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        restore_hide_render(original)

    for key in ("entry", "forum", "section", "characters"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v33-full-gallery-{key}.png")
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
    print("V33 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v33-full-gallery-entry.png'}")


if __name__ == "__main__":
    main()
