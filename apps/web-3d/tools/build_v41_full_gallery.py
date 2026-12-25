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
import build_v37_full_gallery as v37
import build_v40_full_gallery as v40


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v40-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v41-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v41-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"

PROTECTED_PREFIXES = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")


def create_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def mat_once(name, color, roughness=0.72, metallic=0.0, alpha=1.0, emission=None, emission_strength=0.0):
    return v40.mat_once(name, color, roughness, metallic, alpha, emission, emission_strength)


def material_by_tokens(*tokens, required=True):
    return v40.material_by_tokens(*tokens, required=required)


def add_box(name, pos, size, material, collection, bevel=0.0, yaw=0.0, shadow=True):
    return v40.add_box(name, pos, size, material, collection, bevel=bevel, yaw=yaw, shadow=shadow)


def add_cylinder(name, pos, radius, height, material, vertices=64, bevel=0.0, collection=None):
    return v40.add_cylinder(name, pos, radius, height, material, vertices=vertices, bevel=bevel, collection=collection)


def add_label(name, text, pos, size, material, yaw=0.0, collection=None, align="CENTER"):
    return v40.add_label(name, text, pos, size, material, yaw=yaw, collection=collection, align=align)


def add_area_light(name, pos, target, energy, size, collection):
    return v40.add_area_light(name, pos, target, energy, size, collection)


def build_v41_mats():
    return {
        "stone": material_by_tokens("polyhaven", "grey_tiles", required=False)
        or material_by_tokens("warm grey stone", required=False)
        or material_by_tokens("gallery stone"),
        "plaster": material_by_tokens("polyhaven", "plastered_wall_04", required=False)
        or material_by_tokens("warm ivory plaster"),
        "wood": material_by_tokens("polyhaven", "wood_floor", required=False)
        or material_by_tokens("smoked walnut"),
        "marble": material_by_tokens("polyhaven", "marble_01", required=False)
        or material_by_tokens("honed stone"),
        "black": material_by_tokens("satin readable black steel"),
        "shadow": material_by_tokens("black recessed architectural reveal"),
        "brass": material_by_tokens("brushed brass"),
        "glass": material_by_tokens("low iron case glass", required=False) or material_by_tokens("frosted museum glass"),
        "screen": material_by_tokens("translucent shadow screen"),
        "vellum": material_by_tokens("warm vellum curatorial panel", required=False)
        or material_by_tokens("translucent shadow screen"),
        "paper": material_by_tokens("archive warm paper", required=False)
        or material_by_tokens("archive warm paper and linen"),
        "cyan": material_by_tokens("low cyan media glow"),
        "label": material_by_tokens("warm etched label", required=False)
        or mat_once("V41 warm etched architectural label material", (0.78, 0.68, 0.50, 1), roughness=0.72),
        "ceiling": mat_once("V41 deep warm black acoustic ceiling material", (0.026, 0.025, 0.022, 1), roughness=0.84),
        "ceiling_panel": mat_once("V41 warm graphite sealed ceiling service panel", (0.115, 0.108, 0.095, 1), roughness=0.78),
        "stone_side": mat_once("V41 honed side aisle grey stone band material", (0.42, 0.41, 0.38, 1), roughness=0.80),
        "soft_shadow": mat_once("V41 soft layered plaster shadow reveal material", (0.18, 0.17, 0.15, 1), roughness=0.88),
        "bright_wash": material_by_tokens("warm high-CRI museum wash", required=False)
        or mat_once(
            "V41 warm high-CRI museum wash diffuser",
            (1.0, 0.87, 0.60, 0.86),
            roughness=0.30,
            alpha=0.86,
            emission=(1.0, 0.78, 0.44, 1),
            emission_strength=5.1,
        ),
        "soft_wash": material_by_tokens("soft ivory wall-wash glow", required=False)
        or mat_once(
            "V41 soft ivory wall-wash glow veil",
            (1.0, 0.92, 0.74, 0.46),
            roughness=0.40,
            alpha=0.46,
            emission=(1.0, 0.80, 0.50, 1),
            emission_strength=1.9,
        ),
        "cyan_veil": mat_once(
            "V41 restrained cyan wayfinding data edge material",
            (0.12, 0.62, 0.70, 0.38),
            roughness=0.32,
            alpha=0.38,
            emission=(0.08, 0.52, 0.62, 1),
            emission_strength=1.05,
        ),
    }


def tune_v41_readability(mats):
    scene = bpy.context.scene
    scene.view_settings.exposure = 0.80
    scene.view_settings.gamma = 1.0
    if scene.world:
        scene.world.color = (0.13, 0.118, 0.096)

    v37.set_principled(mats["stone"], base_color=(0.70, 0.68, 0.62, 1), roughness=0.78)
    v37.set_principled(mats["plaster"], base_color=(0.95, 0.91, 0.82, 1), roughness=0.84)
    v37.set_principled(mats["marble"], base_color=(0.78, 0.73, 0.64, 1), roughness=0.62)
    v37.set_principled(mats["screen"], base_color=(1.0, 0.94, 0.78, 0.64), alpha=0.64, emission_strength=0.72)
    v37.set_principled(mats["glass"], base_color=(0.90, 0.98, 0.94, 0.32), alpha=0.32, roughness=0.12)
    v37.set_principled(mats["bright_wash"], base_color=(1.0, 0.88, 0.62, 0.88), alpha=0.88, emission_strength=5.4)


def remove_main_axis_visual_noise():
    removed = []
    remove_tokens = (
        "entry_low_reception",
        "entry_reception_",
        "entry_service_black_steel_kick",
        "entry_right_quiet_intro_bench",
        "entry_intro_bench",
        "spine_rest_bench",
        "spine_bench_",
        "direction_totem",
        "floor_zone_index_plate",
        "freestanding_direction",
        "dynamic_zone_index_plate",
    )
    for obj in list(bpy.data.objects):
        if obj.name.startswith(PROTECTED_PREFIXES):
            continue
        lower = obj.name.lower()
        if not any(token in lower for token in remove_tokens):
            continue
        removed.append(obj.name)
        v40.safe_remove_object(obj)
    print(f"V41 removed main-axis visual noise: {len(removed)}", flush=True)


def add_entry_vestibule_precision(mats, collection):
    add_box("V41_entry_arrival_dark_stone_calm_mat", [0, 0.284, 55.2], [8.9, 0.020, 12.6], mats["stone_side"], collection, bevel=0.006, shadow=False)
    add_box("V41_entry_arrival_center_brass_axis_inlay", [0, 0.318, 55.2], [0.052, 0.018, 11.8], mats["brass"], collection, bevel=0.001, shadow=False)
    for side, x in (("west", -4.72), ("east", 4.72)):
        add_box(f"V41_entry_arrival_{side}_black_floor_reveal_edge", [x, 0.326, 55.2], [0.040, 0.018, 11.8], mats["shadow"], collection, bevel=0.001, shadow=False)
        add_box(f"V41_entry_arrival_{side}_low_warm_threshold_line", [x * 1.02, 0.344, 55.2], [0.030, 0.020, 10.6], mats["bright_wash"], collection, bevel=0.001, shadow=False)

    add_box("V41_entry_arrival_sealed_black_anteroom_soffit", [0, 5.98, 55.2], [22.4, 0.16, 15.8], mats["ceiling"], collection, bevel=0.012)
    add_box("V41_entry_arrival_recessed_graphite_service_field", [0, 5.84, 55.2], [17.2, 0.052, 12.8], mats["ceiling_panel"], collection, bevel=0.006)
    for i, z in enumerate([60.8, 56.0, 51.2], start=1):
        add_box(f"V41_entry_arrival_walnut_threshold_cross_beam_{i:02d}", [0, 5.58, z], [20.6, 0.18, 0.22], mats["wood"], collection, bevel=0.006)
        add_box(f"V41_entry_arrival_warm_linear_slot_between_beams_{i:02d}", [0, 5.44, z - 2.0], [11.8, 0.040, 0.040], mats["bright_wash"], collection, bevel=0.001, shadow=False)

    for side, x, yaw in (("west", -10.78, math.pi / 2), ("east", 10.78, -math.pi / 2)):
        add_box(f"V41_entry_{side}_thickened_flush_portal_plaster_cheek", [x, 2.64, 55.4], [0.16, 4.46, 12.8], mats["plaster"], collection, bevel=0.012)
        add_box(f"V41_entry_{side}_continuous_black_portal_shadow_slot", [x * 0.997, 2.64, 55.4], [0.045, 4.26, 10.9], mats["shadow"], collection, bevel=0.004)
        add_box(f"V41_entry_{side}_frosted_shadow_arrival_veil", [x * 0.992, 2.72, 55.4], [0.034, 2.72, 5.2], mats["screen"], collection, bevel=0.006, shadow=False)
        add_box(f"V41_entry_{side}_warm_underlit_threshold_plinth", [x * 0.986, 0.96, 55.4], [0.032, 0.055, 10.6], mats["bright_wash"], collection, bevel=0.001, shadow=False)
        add_label(f"V41_entry_{side}_flush_arrival_label", "MAIN GALLERY", [x * 0.982, 1.30, 58.0], 0.17, mats["label"], yaw=yaw, collection=collection)

    for side, x in (("west", -9.92), ("east", 9.92)):
        for i, z in enumerate([59.2, 55.2, 51.2], start=1):
            add_box(f"V41_entry_{side}_portal_depth_vertical_shadow_joint_{i:02d}", [x, 2.72, z], [0.045, 3.92, 0.060], mats["black"], collection, bevel=0.001)
            add_box(f"V41_entry_{side}_portal_brass_alignment_pin_{i:02d}", [x * 0.995, 3.82, z - 1.08], [0.034, 0.18, 0.034], mats["brass"], collection, bevel=0.001)


def add_public_spine_wall_and_ceiling_order(mats, collection):
    add_box("V41_spine_side_aisle_west_honed_grey_stone_band", [-7.55, 0.260, 34.2], [3.1, 0.018, 39.0], mats["stone_side"], collection, bevel=0.004, shadow=False)
    add_box("V41_spine_side_aisle_east_honed_grey_stone_band", [7.55, 0.260, 34.2], [3.1, 0.018, 39.0], mats["stone_side"], collection, bevel=0.004, shadow=False)
    for side, x in (("west", -5.95), ("east", 5.95)):
        add_box(f"V41_spine_{side}_clear_route_black_shadow_seam", [x, 0.322, 34.2], [0.040, 0.018, 38.6], mats["shadow"], collection, bevel=0.001, shadow=False)
    for i, z in enumerate([51.5, 44.0, 36.5, 29.0, 21.5, 14.0], start=1):
        add_box(f"V41_spine_floor_precise_brass_expansion_joint_{i:02d}", [0, 0.336, z], [7.4, 0.014, 0.035], mats["brass"], collection, bevel=0.001, shadow=False)

    for side, x, yaw, sign in (("west", -10.82, math.pi / 2, -1), ("east", 10.82, -math.pi / 2, 1)):
        add_box(f"V41_spine_{side}_continuous_black_shadow_plinth", [x, 0.58, 34.0], [0.12, 0.34, 43.4], mats["shadow"], collection, bevel=0.004)
        add_box(f"V41_spine_{side}_continuous_upper_shadow_gap", [x, 4.62, 34.0], [0.065, 0.13, 42.8], mats["shadow"], collection, bevel=0.002)
        add_box(f"V41_spine_{side}_low_warm_wall_graze_continuous_lens", [x + sign * 0.055, 1.00, 34.0], [0.034, 0.052, 41.8], mats["bright_wash"], collection, bevel=0.001, shadow=False)
        add_box(f"V41_spine_{side}_upper_soft_plaster_wash_veil", [x + sign * 0.048, 3.84, 34.0], [0.030, 0.048, 39.4], mats["soft_wash"], collection, bevel=0.001, shadow=False)

        for i, z in enumerate([48.0, 40.0, 32.0, 24.0, 16.0], start=1):
            face_x = x + sign * 0.072
            add_box(f"V41_spine_{side}_architectural_wall_bay_{i:02d}_ivory_panel", [face_x, 2.70, z], [0.042, 3.28, 5.70], mats["plaster"], collection, bevel=0.006)
            add_box(f"V41_spine_{side}_architectural_wall_bay_{i:02d}_black_recessed_frame", [face_x + sign * 0.030, 2.70, z], [0.034, 2.72, 4.88], mats["black"], collection, bevel=0.003)
            add_box(f"V41_spine_{side}_architectural_wall_bay_{i:02d}_frosted_runtime_notice_plane", [face_x + sign * 0.052, 2.70, z], [0.026, 2.28, 3.42], mats["vellum"], collection, bevel=0.004, shadow=False)
            add_box(f"V41_spine_{side}_architectural_wall_bay_{i:02d}_brass_pinstripe_header", [face_x + sign * 0.060, 4.10, z], [0.024, 0.040, 3.60], mats["brass"], collection, bevel=0.001)
            if i in (1, 3, 5):
                add_box(f"V41_spine_{side}_architectural_wall_bay_{i:02d}_restrained_cyan_sync_edge", [face_x + sign * 0.068, 3.30, z + 1.82], [0.022, 0.032, 1.62], mats["cyan_veil"], collection, bevel=0.001, shadow=False)
            add_label(f"V41_spine_{side}_flush_zone_label_{i:02d}", f"{i:02d}", [face_x + sign * 0.073, 1.28, z - 1.98], 0.14, mats["label"], yaw=yaw, collection=collection)

    add_box("V41_spine_ceiling_full_width_black_acoustic_lid", [0, 6.06, 33.2], [23.8, 0.14, 47.0], mats["ceiling"], collection, bevel=0.012)
    add_box("V41_spine_ceiling_recessed_center_graphite_service_ribbon", [0, 5.91, 33.2], [16.4, 0.050, 43.8], mats["ceiling_panel"], collection, bevel=0.006)
    for side, x in (("west", -9.35), ("east", 9.35)):
        add_box(f"V41_spine_ceiling_{side}_continuous_black_cove_shadow", [x, 5.76, 33.2], [0.18, 0.14, 45.0], mats["shadow"], collection, bevel=0.004)
        add_box(f"V41_spine_ceiling_{side}_continuous_warm_cove_lens", [x * 0.983, 5.62, 33.2], [0.050, 0.046, 42.8], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    for i, z in enumerate([53.0, 47.0, 41.0, 35.0, 29.0, 23.0, 17.0, 11.0], start=1):
        add_box(f"V41_spine_ceiling_walnut_cross_baffle_disciplined_axis_{i:02d}", [0, 5.50, z], [19.6, 0.13, 0.16], mats["wood"], collection, bevel=0.006)
        add_box(f"V41_spine_ceiling_high_cri_linear_slot_{i:02d}", [0, 5.36, z - 2.30], [12.8, 0.038, 0.038], mats["bright_wash"], collection, bevel=0.001, shadow=False)


def add_flush_direction_system(mats, collection):
    labels = [
        ("ORIGIN", 48.0, -10.52, math.pi / 2),
        ("CRAFT", 48.0, 10.52, -math.pi / 2),
        ("REGIONS", 32.0, 10.52, -math.pi / 2),
        ("CHARACTERS", 24.0, -10.52, math.pi / 2),
        ("HERITAGE", 16.0, -10.52, math.pi / 2),
        ("RESTORE", 16.0, 10.52, -math.pi / 2),
    ]
    for i, (text, z, x, yaw) in enumerate(labels, start=1):
        sign = -1 if x < 0 else 1
        add_box(f"V41_spine_flush_direction_{i:02d}_black_inset_nameplate", [x, 1.72, z], [0.044, 0.64, 3.20], mats["black"], collection, bevel=0.004)
        add_box(f"V41_spine_flush_direction_{i:02d}_warm_lit_edge", [x + sign * 0.040, 2.10, z], [0.024, 0.034, 2.92], mats["bright_wash"], collection, bevel=0.001, shadow=False)
        add_label(f"V41_spine_flush_direction_{i:02d}_label", text, [x + sign * 0.050, 1.70, z], 0.13, mats["label"], yaw=yaw, collection=collection)


def add_forum_theater_refinement(mats, collection):
    add_box("V41_forum_stage_proscenium_black_steel_architrave", [0, 3.06, -10.95], [31.4, 4.16, 0.38], mats["black"], collection, bevel=0.018)
    add_box("V41_forum_stage_translucent_shadow_screen_clean_plane", [0, 3.06, -10.68], [27.2, 3.30, 0.062], mats["screen"], collection, bevel=0.010, shadow=False)
    add_box("V41_forum_stage_warm_footlight_line", [0, 0.90, -10.34], [24.0, 0.064, 0.060], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    for side, x, yaw in (("west", -16.2, math.pi / 2), ("east", 16.2, -math.pi / 2)):
        add_box(f"V41_forum_{side}_side_acoustic_wall_walnut_panel", [x, 2.75, 0.0], [0.30, 3.60, 16.4], mats["wood"], collection, bevel=0.012)
        add_box(f"V41_forum_{side}_side_shadow_gap_behind_acoustic_wall", [x * 0.997, 2.75, 0.0], [0.035, 3.30, 14.9], mats["shadow"], collection, bevel=0.002)
        for i, z in enumerate([-6.0, -2.2, 1.6, 5.4], start=1):
            add_box(f"V41_forum_{side}_vertical_acoustic_slit_{i:02d}", [x * 0.986, 2.72, z], [0.032, 2.52, 0.055], mats["bright_wash"], collection, bevel=0.001, shadow=False)
        add_label(f"V41_forum_{side}_quiet_theater_label", "SHADOW THEATER", [x * 0.984, 1.02, 6.2], 0.14, mats["label"], yaw=yaw, collection=collection)

    add_box("V41_forum_ceiling_black_acoustic_cloud", [0, 5.94, 0.8], [34.0, 0.16, 25.0], mats["ceiling"], collection, bevel=0.014)
    add_box("V41_forum_ceiling_warm_recessed_oval_proxy_north", [0, 5.72, 7.4], [24.0, 0.052, 0.052], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    add_box("V41_forum_ceiling_warm_recessed_oval_proxy_south", [0, 5.72, -5.8], [24.0, 0.052, 0.052], mats["bright_wash"], collection, bevel=0.001, shadow=False)
    for x in [-11.4, -7.6, 7.6, 11.4]:
        add_cylinder(f"V41_forum_pinspot_black_track_head_{str(x).replace('-', 'm').replace('.', '_')}", [x, 5.44, 7.0], 0.115, 0.20, mats["black"], vertices=28, bevel=0.004, collection=collection)


def add_render_light_balance(collection):
    lights = v34.get_named_collection("render-only lighting")
    for suffix, pos, target, energy, size in [
        ("v41_entry_vestibule_even_open_hours_wash", [0, 6.4, 57], [0, 1.05, 55], 980, 16.0),
        ("v41_public_spine_wall_system_readability", [0, 6.6, 38], [0, 1.2, 34], 1150, 24.0),
        ("v41_forum_theater_screen_lift", [0, 6.0, 7], [0, 2.2, -10], 720, 14.0),
        ("v41_spine_side_wall_low_detail_fill", [-8.5, 4.8, 33], [-10.8, 2.4, 33], 420, 18.0),
        ("v41_spine_opposite_side_wall_low_detail_fill", [8.5, 4.8, 33], [10.8, 2.4, 33], 420, 18.0),
    ]:
        add_area_light(f"V41_render_{suffix}", pos, target, energy, size, lights)


def add_v41_architecture_layer():
    mats = build_v41_mats()
    tune_v41_readability(mats)
    remove_main_axis_visual_noise()
    collection = create_collection("V41 refined entry spine sealed museum architecture")
    add_entry_vestibule_precision(mats, collection)
    add_public_spine_wall_and_ceiling_order(mats, collection)
    add_flush_direction_system(mats, collection)
    add_forum_theater_refinement(mats, collection)
    add_render_light_balance(collection)


def hide_for_roofcut(collection_fragments):
    return v40.hide_for_roofcut(collection_fragments)


def hide_objects_for_roofcut(name_fragments):
    return v40.hide_objects_for_roofcut(name_fragments)


def restore_hide_render(original):
    v40.restore_hide_render(original)


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    cameras = {
        "roofcut": v37.add_render_camera("V41_camera_roofcut_architecture_refinement_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": v37.add_render_camera("V41_camera_entry_vestibule_clear_axis", [0, 1.72, 63.2], [0, 2.55, 22.5], lens=24),
        "forum": v37.add_render_camera("V41_camera_forum_theater_refined_proscenium", [7.6, 1.95, 17.0], [0, 2.52, -7.4], lens=26),
        "section": v37.add_render_camera("V41_camera_public_spine_wall_ceiling_section", [-9.2, 1.86, 52.0], [0.0, 2.66, 24.0], lens=24),
    }

    original = hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    original.update(
        hide_objects_for_roofcut(
            [
                "v41_entry_arrival_sealed",
                "v41_entry_arrival_recessed",
                "v41_entry_arrival_walnut_threshold",
                "v41_spine_ceiling",
                "v41_forum_ceiling",
                "v41_entry_spine_sealed",
                "v41_entry_spine_recessed",
                "v41_entry_spine_narrow_black_center",
                "v41_entry_spine_walnut_ceiling",
                "v41_entry_spine_warm_linear",
                "v41_entry_spine_black_micro",
                "v41_entry_spine_warm_micro",
                "v41_entry_spine_continuous_black_ceiling",
                "v41_entry_spine_continuous_warm_ceiling",
                "v41_regions_ceiling",
                "v41_origin_ceiling",
                "v41_craft_ceiling",
                "v41_heritage_ceiling",
                "v41_ai_ceiling",
                "v41_track",
                "v41_square_lantern",
            ]
        )
    )
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v41-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        restore_hide_render(original)

    for key in ("entry", "forum", "section"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v41-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    print("V41 open V40 source blend", flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    print("V41 rename scene", flush=True)
    v28.rename_scene_version(previous="V40", current="V41")
    print("V41 keep open-hours render/readability baseline", flush=True)
    v30.set_open_hours_render_settings()
    print("V41 add refined entry spine sealed museum architecture", flush=True)
    add_v41_architecture_layer()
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
    print("V41 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v41-full-gallery-entry.png'}")


if __name__ == "__main__":
    main()
