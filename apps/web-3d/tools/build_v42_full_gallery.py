import math
import sys
from pathlib import Path

import bpy

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

import build_v28_full_gallery as v28
import build_v30_full_gallery as v30
import build_v34_full_gallery as v34
import build_v37_full_gallery as v37
import build_v41_full_gallery as v41


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v41-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v42-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v42-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"

PROTECTED_PREFIXES = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")


def create_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def mat_once(name, color, roughness=0.72, metallic=0.0, alpha=1.0, emission=None, emission_strength=0.0):
    return v41.mat_once(name, color, roughness, metallic, alpha, emission, emission_strength)


def material_by_tokens(*tokens, required=True):
    return v41.material_by_tokens(*tokens, required=required)


def add_box(name, pos, size, material, collection, bevel=0.0, yaw=0.0, shadow=True):
    return v41.add_box(name, pos, size, material, collection, bevel=bevel, yaw=yaw, shadow=shadow)


def add_cylinder(name, pos, radius, height, material, vertices=48, bevel=0.0, collection=None):
    return v41.add_cylinder(name, pos, radius, height, material, vertices=vertices, bevel=bevel, collection=collection)


def add_label(name, text, pos, size, material, yaw=0.0, collection=None, align="CENTER"):
    return v41.add_label(name, text, pos, size, material, yaw=yaw, collection=collection, align=align)


def add_area_light(name, pos, target, energy, size, collection):
    return v41.add_area_light(name, pos, target, energy, size, collection)


def build_v42_mats():
    return {
        "stone": material_by_tokens("polyhaven", "grey_tiles", required=False) or material_by_tokens("gallery stone"),
        "plaster": material_by_tokens("polyhaven", "plastered_wall_04", required=False) or material_by_tokens("warm ivory plaster"),
        "wood": material_by_tokens("polyhaven", "wood_floor", required=False) or material_by_tokens("smoked walnut"),
        "marble": material_by_tokens("polyhaven", "marble_01", required=False) or material_by_tokens("honed stone"),
        "black": material_by_tokens("satin readable black steel"),
        "shadow": material_by_tokens("black recessed architectural reveal"),
        "brass": material_by_tokens("brushed brass"),
        "glass": material_by_tokens("low iron case glass", required=False) or material_by_tokens("frosted museum glass"),
        "screen": material_by_tokens("translucent shadow screen"),
        "paper": material_by_tokens("archive warm paper", required=False) or material_by_tokens("archive warm paper and linen"),
        "label": material_by_tokens("warm etched label", required=False)
        or mat_once("V42 warm etched small hardware label material", (0.78, 0.68, 0.50, 1), roughness=0.72),
        "bright_wash": material_by_tokens("warm high-CRI museum wash", required=False)
        or mat_once(
            "V42 warm high-CRI museum wash diffuser",
            (1.0, 0.87, 0.60, 0.86),
            roughness=0.30,
            alpha=0.86,
            emission=(1.0, 0.78, 0.44, 1),
            emission_strength=5.1,
        ),
        "soft_wash": material_by_tokens("soft ivory wall-wash glow", required=False)
        or mat_once(
            "V42 soft ivory wall-wash glow veil",
            (1.0, 0.92, 0.74, 0.42),
            roughness=0.40,
            alpha=0.42,
            emission=(1.0, 0.80, 0.50, 1),
            emission_strength=1.7,
        ),
        "rubber": mat_once("V42 matte black silicone exhibit gasket", (0.012, 0.012, 0.011, 1), roughness=0.74),
        "dark_pin": mat_once("V42 dark countersunk screw and shadow pin material", (0.018, 0.017, 0.015, 1), roughness=0.66, metallic=0.24),
        "glass_edge": mat_once(
            "V42 low iron glass polished green edge",
            (0.62, 0.92, 0.84, 0.46),
            roughness=0.16,
            alpha=0.46,
            emission=(0.26, 0.55, 0.48, 1),
            emission_strength=0.36,
        ),
        "cyan_veil": mat_once(
            "V42 restrained cyan media hardware status edge",
            (0.10, 0.58, 0.66, 0.34),
            roughness=0.32,
            alpha=0.34,
            emission=(0.08, 0.48, 0.58, 1),
            emission_strength=0.9,
        ),
    }


def tune_v42_surface_readability(mats):
    scene = bpy.context.scene
    scene.view_settings.exposure = 0.78
    scene.view_settings.gamma = 1.0
    if scene.world:
        scene.world.color = (0.13, 0.118, 0.098)

    v37.set_principled(mats["stone"], base_color=(0.68, 0.66, 0.60, 1), roughness=0.80)
    v37.set_principled(mats["plaster"], base_color=(0.94, 0.91, 0.82, 1), roughness=0.86)
    v37.set_principled(mats["wood"], base_color=(0.32, 0.19, 0.10, 1), roughness=0.58)
    v37.set_principled(mats["marble"], base_color=(0.76, 0.72, 0.64, 1), roughness=0.62)
    v37.set_principled(mats["glass"], base_color=(0.86, 0.98, 0.94, 0.30), alpha=0.30, roughness=0.10)


def add_floor_material_scale_detail(mats, collection):
    for i, z in enumerate([57.2, 51.6, 46.0, 40.4, 34.8, 29.2, 23.6, 18.0, 12.4], start=1):
        add_box(f"V42_spine_stone_slab_hairline_joint_{i:02d}", [0, 0.356, z], [9.10, 0.012, 0.018], mats["shadow"], collection, bevel=0.0005, shadow=False)
        add_box(f"V42_spine_stone_slab_brass_setout_tick_{i:02d}_west", [-4.62, 0.370, z], [0.28, 0.014, 0.030], mats["brass"], collection, bevel=0.001, shadow=False)
        add_box(f"V42_spine_stone_slab_brass_setout_tick_{i:02d}_east", [4.62, 0.370, z], [0.28, 0.014, 0.030], mats["brass"], collection, bevel=0.001, shadow=False)

    for side, x in (("west", -10.78), ("east", 10.78)):
        for i, z in enumerate([55.0, 47.0, 39.0, 31.0, 23.0, 15.0], start=1):
            add_box(f"V42_spine_{side}_plaster_removable_panel_micro_joint_{i:02d}", [x, 2.74, z], [0.024, 2.92, 0.032], mats["shadow"], collection, bevel=0.0005)
            add_box(f"V42_spine_{side}_plaster_panel_brass_locator_pin_{i:02d}_upper", [x, 4.04, z - 1.92], [0.026, 0.080, 0.080], mats["brass"], collection, bevel=0.001)
            add_box(f"V42_spine_{side}_plaster_panel_brass_locator_pin_{i:02d}_lower", [x, 1.42, z + 1.92], [0.026, 0.080, 0.080], mats["brass"], collection, bevel=0.001)


def add_spine_lighting_hardware(mats, collection):
    for i, z in enumerate([54.0, 48.0, 42.0, 36.0, 30.0, 24.0, 18.0, 12.0], start=1):
        for side, x in (("west", -6.72), ("east", 6.72)):
            add_box(f"V42_spine_{side}_track_light_yoke_{i:02d}", [x, 5.22, z], [0.36, 0.050, 0.040], mats["black"], collection, bevel=0.002)
            add_cylinder(f"V42_spine_{side}_track_light_warm_lens_{i:02d}", [x, 5.08, z - 0.28], 0.088, 0.030, mats["bright_wash"], vertices=28, bevel=0.002, collection=collection)
            add_box(f"V42_spine_{side}_track_light_tiny_service_screw_{i:02d}", [x + (0.18 if side == "west" else -0.18), 5.24, z], [0.050, 0.018, 0.030], mats["dark_pin"], collection, bevel=0.001)

    for i, z in enumerate([53.0, 47.0, 41.0, 35.0, 29.0, 23.0, 17.0, 11.0], start=1):
        add_box(f"V42_spine_square_lantern_frosted_laminate_line_{i:02d}_h", [0, 4.98, z], [0.62, 0.018, 0.020], mats["glass_edge"], collection, bevel=0.001, shadow=False)
        add_box(f"V42_spine_square_lantern_frosted_laminate_line_{i:02d}_v", [0.26, 4.98, z], [0.020, 0.018, 0.58], mats["glass_edge"], collection, bevel=0.001, shadow=False)


def add_wallcase_hardware_row(mats, collection, prefix, face_x, z_values, yaw, face_sign, label_prefix):
    for index, z in enumerate(z_values, start=1):
        label = f"{label_prefix}{index:02d}"
        add_box(f"{prefix}_{label}_polished_glass_left_edge", [face_x, 2.58, z - 2.24], [0.024, 2.76, 0.026], mats["glass_edge"], collection, bevel=0.001, shadow=False)
        add_box(f"{prefix}_{label}_polished_glass_right_edge", [face_x, 2.58, z + 2.24], [0.024, 2.76, 0.026], mats["glass_edge"], collection, bevel=0.001, shadow=False)
        add_box(f"{prefix}_{label}_black_silicone_gasket_top", [face_x + face_sign * 0.010, 4.02, z], [0.026, 0.038, 4.34], mats["rubber"], collection, bevel=0.0005)
        add_box(f"{prefix}_{label}_black_silicone_gasket_bottom", [face_x + face_sign * 0.010, 1.14, z], [0.026, 0.038, 4.34], mats["rubber"], collection, bevel=0.0005)
        for y in (1.54, 3.52):
            add_box(f"{prefix}_{label}_brass_hinge_pin_{str(y).replace('.', '_')}", [face_x + face_sign * 0.028, y, z - 2.42], [0.022, 0.16, 0.070], mats["brass"], collection, bevel=0.001)
        add_box(f"{prefix}_{label}_flush_black_case_lock", [face_x + face_sign * 0.030, 2.06, z + 2.28], [0.020, 0.18, 0.12], mats["dark_pin"], collection, bevel=0.001)
        add_label(f"{prefix}_{label}_tiny_accession_label", label, [face_x + face_sign * 0.040, 1.00, z - 1.38], 0.11, mats["label"], yaw=yaw, collection=collection)


def add_exhibit_case_precision(mats, collection):
    add_wallcase_hardware_row(mats, collection, "V42_origin_west_archive_wallcase_detail", -67.30, [20.8, 27.2, 33.6, 40.0, 46.4], math.pi / 2, 1, "O")
    add_wallcase_hardware_row(mats, collection, "V42_regions_west_school_wallcase_detail", 39.32, [-5.8, 2.1, 10.0, 17.9], math.pi / 2, 1, "R")
    add_wallcase_hardware_row(mats, collection, "V42_regions_east_school_wallcase_detail", 84.68, [-5.8, 2.1, 10.0, 17.9], -math.pi / 2, -1, "R")
    add_wallcase_hardware_row(mats, collection, "V42_heritage_west_oral_wallcase_detail", -8.55, [-36.8, -44.4, -52.0, -59.6], math.pi / 2, 1, "H")
    add_wallcase_hardware_row(mats, collection, "V42_heritage_east_oral_wallcase_detail", 32.55, [-36.8, -44.4, -52.0, -59.6], -math.pi / 2, -1, "H")
    add_wallcase_hardware_row(mats, collection, "V42_ai_west_restoration_wallpod_detail", 41.42, [-34.4, -42.0, -49.6], math.pi / 2, 1, "A")
    add_wallcase_hardware_row(mats, collection, "V42_ai_east_restoration_wallpod_detail", 82.58, [-34.4, -42.0, -49.6], -math.pi / 2, -1, "A")


def add_table_and_forum_hardware(mats, collection):
    table_specs = [
        ("craft", [50.0, 1.62, 43.82], [30.2, 0.050, 0.044], 6),
        ("regions", [62.0, 1.46, 2.68], [22.8, 0.050, 0.044], 5),
        ("heritage", [12.0, 1.44, -46.02], [17.4, 0.050, 0.044], 4),
        ("ai", [62.0, 1.42, -47.76], [19.6, 0.050, 0.044], 5),
    ]
    for prefix, pos, size, count in table_specs:
        add_box(f"V42_{prefix}_central_table_brass_front_machined_lip", pos, size, mats["brass"], collection, bevel=0.0015)
        for i in range(count):
            x = pos[0] - size[0] * 0.42 + i * (size[0] * 0.84 / max(1, count - 1))
            add_box(f"V42_{prefix}_central_table_countersunk_fastener_{i + 1:02d}", [x, pos[1] + 0.045, pos[2]], [0.090, 0.018, 0.030], mats["dark_pin"], collection, bevel=0.001)

    for i, x in enumerate([-9.6, -6.4, 6.4, 9.6], start=1):
        add_cylinder(f"V42_forum_track_spot_black_body_{i:02d}", [x, 5.35, 6.8], 0.116, 0.24, mats["black"], vertices=32, bevel=0.004, collection=collection)
        add_cylinder(f"V42_forum_track_spot_warm_lens_{i:02d}", [x, 5.16, 6.62], 0.090, 0.028, mats["bright_wash"], vertices=32, bevel=0.002, collection=collection)
    add_box("V42_forum_screen_lower_black_shadow_gasket", [0, 1.42, -10.44], [24.2, 0.045, 0.040], mats["rubber"], collection, bevel=0.001)
    add_box("V42_forum_screen_polished_glass_bottom_edge", [0, 1.56, -10.40], [23.4, 0.030, 0.028], mats["glass_edge"], collection, bevel=0.001, shadow=False)


def add_v42_detail_layer():
    mats = build_v42_mats()
    tune_v42_surface_readability(mats)
    collection = create_collection("V42 controlled CC0 PBR close-range exhibit hardware detail")
    add_floor_material_scale_detail(mats, collection)
    add_spine_lighting_hardware(mats, collection)
    add_exhibit_case_precision(mats, collection)
    add_table_and_forum_hardware(mats, collection)
    add_render_light_balance()


def add_render_light_balance():
    lights = v34.get_named_collection("render-only lighting")
    for suffix, pos, target, energy, size in [
        ("v42_entry_floor_material_detail_fill", [0, 5.8, 54.0], [0, 1.0, 50.0], 540, 12.0),
        ("v42_spine_case_hardware_readability", [0, 6.0, 32.0], [-10.0, 2.3, 32.0], 420, 18.0),
        ("v42_origin_wallcase_glass_edge_lift", [-58.0, 4.8, 34.0], [-67.5, 2.3, 34.0], 460, 12.0),
        ("v42_craft_workbench_hardware_lift", [51.0, 4.8, 42.0], [50.0, 1.4, 45.6], 420, 10.0),
        ("v42_forum_glass_edge_lift", [0, 5.2, 5.0], [0, 2.0, -10.0], 420, 11.0),
    ]:
        add_area_light(f"V42_render_{suffix}", pos, target, energy, size, lights)


def hide_for_roofcut(collection_fragments):
    return v41.hide_for_roofcut(collection_fragments)


def hide_objects_for_roofcut(name_fragments):
    return v41.hide_objects_for_roofcut(name_fragments)


def restore_hide_render(original):
    v41.restore_hide_render(original)


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    cameras = {
        "roofcut": v37.add_render_camera("V42_camera_roofcut_close_range_detail_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": v37.add_render_camera("V42_camera_entry_material_detail_clear_axis", [0, 1.72, 63.2], [0, 2.55, 22.5], lens=24),
        "forum": v37.add_render_camera("V42_camera_forum_screen_hardware_detail", [7.6, 1.95, 17.0], [0, 2.52, -7.4], lens=26),
        "section": v37.add_render_camera("V42_camera_spine_case_lighting_hardware_section", [-9.2, 1.86, 52.0], [0.0, 2.66, 24.0], lens=24),
        "detail": v37.add_render_camera("V42_camera_origin_wallcase_glass_hardware_detail", [-61.4, 1.90, 24.0], [-67.7, 2.55, 34.0], lens=35),
    }

    original = hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    original.update(
        hide_objects_for_roofcut(
            [
                "v42_entry_arrival_sealed",
                "v42_entry_arrival_recessed",
                "v42_entry_arrival_walnut_threshold",
                "v42_spine_ceiling",
                "v42_forum_ceiling",
                "v42_regions_ceiling",
                "v42_origin_ceiling",
                "v42_craft_ceiling",
                "v42_heritage_ceiling",
                "v42_ai_ceiling",
                "v42_track",
                "v42_square_lantern",
            ]
        )
    )
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v42-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        restore_hide_render(original)

    for key in ("entry", "forum", "section", "detail"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v42-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    print("V42 open V41 source blend", flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    print("V42 rename scene", flush=True)
    v28.rename_scene_version(previous="V41", current="V42")
    print("V42 keep open-hours render/readability baseline", flush=True)
    v30.set_open_hours_render_settings()
    print("V42 add controlled close-range PBR and exhibit hardware detail", flush=True)
    add_v42_detail_layer()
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
    print("V42 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v42-full-gallery-detail.png'}")


if __name__ == "__main__":
    main()
