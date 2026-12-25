import math
import shutil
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
import build_v42_full_gallery as v42
import build_v48_full_gallery as v48


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v48-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v49-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v49-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"
DEBUG_LOG_PATH = SHOT_DIR / "v49-build-debug.log"
V49_ASSET_DIR = ROOT / "public" / "assets" / "textures" / "gallery" / "v49"
V49_ASSET_RECORD = V49_ASSET_DIR / "EXTERNAL_ASSETS.md"

PROTECTED_PREFIXES = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")


def debug_log(message):
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    with DEBUG_LOG_PATH.open("a", encoding="utf-8") as handle:
        handle.write(message + "\n")
    print(message, flush=True)


def create_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def mat_once(name, color, roughness=0.72, metallic=0.0, alpha=1.0, emission=None, emission_strength=0.0):
    return v48.mat_once(name, color, roughness, metallic, alpha, emission, emission_strength)


def material_by_tokens(*tokens, required=True):
    return v48.material_by_tokens(*tokens, required=required)


def add_box(name, pos, size, material, collection, bevel=0.0, yaw=0.0, shadow=True):
    return v48.add_box(name, pos, size, material, collection, bevel=bevel, yaw=yaw, shadow=shadow)


def add_label(name, text, pos, size, material, yaw=0.0, collection=None, align="CENTER"):
    return v48.add_label(name, text, pos, size, material, yaw=yaw, collection=collection, align=align)


def add_area_light(name, pos, target, energy, size, collection):
    return v48.add_area_light(name, pos, target, energy, size, collection)


def assign(obj, material):
    if hasattr(obj.data, "materials"):
        obj.data.materials.clear()
        obj.data.materials.append(material)
    return obj


def safe_remove_object(obj, allow_protocol=False):
    if obj.name.startswith(PROTECTED_PREFIXES) and not allow_protocol:
        return False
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
    return True


def three_position(obj):
    return [obj.location.x, obj.location.z, -obj.location.y]


def set_three_position(obj, pos):
    obj.location = base.three_loc(pos)


def build_v49_mats():
    mats = v48.build_v48_mats()
    mats.update(
        {
            "museum_case_black": mat_once("V49 satin black anodized case hardware", (0.018, 0.017, 0.015, 1), roughness=0.62, metallic=0.45),
            "case_glass": mat_once("V49 low iron thick display glass", (0.82, 0.94, 0.90, 0.19), roughness=0.10, alpha=0.19),
            "linen_pad": mat_once("V49 warm linen artifact pad", (0.72, 0.65, 0.52, 1), roughness=0.86),
            "drawer_shadow": mat_once("V49 drawer reveal deep shadow", (0.030, 0.024, 0.018, 1), roughness=0.88),
            "micro_brass": mat_once("V49 aged brass micro hardware", (0.58, 0.45, 0.24, 1), roughness=0.72, metallic=0.36),
            "quiet_floor_mask": mat_once("V49 warm honed stone line reduction overlay", (0.68, 0.65, 0.56, 1), roughness=0.90),
            "vellum": mat_once("V49 soft vellum content-ready insert", (0.86, 0.77, 0.58, 0.48), roughness=0.74, alpha=0.48),
            "mini_ink": mat_once("V49 matte shadow puppet ink silhouettes", (0.030, 0.024, 0.018, 1), roughness=0.88),
            "cyan": mat_once(
                "V49 very restrained blue green media edge",
                (0.035, 0.28, 0.31, 0.26),
                roughness=0.44,
                alpha=0.26,
                emission=(0.030, 0.20, 0.24, 1),
                emission_strength=0.22,
            ),
        }
    )
    return mats


def add_collision_box(name, pos, size, mats, collection):
    return v48.add_collision_box(name, pos, size, mats, collection)


def add_nav_node(name, pos, yaw, pitch=-0.045):
    return v48.add_nav_node(name, pos, yaw, pitch=pitch)


def reduce_entry_visual_noise(mats, collection):
    removed = 0
    noisy_tokens = (
        "floor_edge_brass_locator_pair",
        "large_format_stone_slab_micro_joint",
        "entry_spine_flush_threshold_tick",
        "entry_intro_walnut_grain_line",
        "spine_cross_brass_inlay",
        "spine_stone_runner_brass_expansion_joint",
    )
    for obj in list(bpy.data.objects):
        if obj.name.startswith(PROTECTED_PREFIXES):
            continue
        lower = obj.name.lower()
        pos = three_position(obj) if obj.type == "MESH" else [999, 999, 999]
        if any(token in lower for token in noisy_tokens) and -2.0 <= pos[0] <= 2.0 and 20.0 <= pos[2] <= 58.5:
            if safe_remove_object(obj):
                removed += 1

    for i, z in enumerate([55.5, 47.5, 39.5, 31.5, 23.5], start=1):
        add_box(f"V49_entry_calm_floor_slab_joint_pair_{i:02d}", [-3.15, 0.312, z], [0.38, 0.010, 0.020], mats["micro_brass"], collection, bevel=0.001, shadow=False)
        add_box(f"V49_entry_calm_floor_slab_joint_pair_{i:02d}_east", [3.15, 0.312, z], [0.38, 0.010, 0.020], mats["micro_brass"], collection, bevel=0.001, shadow=False)
        add_box(f"V49_entry_calm_floor_transverse_shadow_hairline_{i:02d}", [0, 0.300, z], [5.6, 0.010, 0.014], mats["drawer_shadow"], collection, bevel=0.001, shadow=False)
    debug_log(f"V49 reduced entry/spine floor visual noise: {removed}")


def add_wallcase_segment(prefix, x, z, side, mats, collection, length=4.6):
    yaw = math.pi / 2 if x < 0 else -math.pi / 2
    face_x = x
    add_box(f"{prefix}_black_steel_outer_frame", [face_x, 2.30, z], [0.16, 3.28, length], mats["museum_case_black"], collection, bevel=0.010)
    add_box(f"{prefix}_warm_linen_recessed_back", [face_x * 0.996, 2.32, z], [0.060, 2.68, length - 0.42], mats["linen_pad"], collection, bevel=0.006, shadow=False)
    add_box(f"{prefix}_low_iron_glass_front_sheet", [face_x * 0.990, 2.34, z], [0.040, 2.74, length - 0.28], mats["case_glass"], collection, bevel=0.004, shadow=False)
    add_box(f"{prefix}_top_warm_case_light_slot", [face_x * 0.986, 3.82, z], [0.036, 0.045, length - 0.62], mats["soft_wash"], collection, bevel=0.001, shadow=False)
    add_box(f"{prefix}_bottom_caption_drawer_rail", [face_x * 0.986, 0.94, z], [0.18, 0.28, length - 0.54], mats["wood_pbr"], collection, bevel=0.010)
    add_box(f"{prefix}_drawer_shadow_reveal", [face_x * 0.980, 1.09, z], [0.025, 0.040, length - 0.76], mats["drawer_shadow"], collection, bevel=0.001)
    add_box(f"{prefix}_tiny_flush_lock", [face_x * 0.970, 1.12, z + length * 0.32], [0.032, 0.12, 0.12], mats["micro_brass"], collection, bevel=0.002)
    add_box(f"{prefix}_vertical_case_gasket_left", [face_x * 0.982, 2.34, z - length * 0.43], [0.030, 2.58, 0.050], mats["drawer_shadow"], collection, bevel=0.001)
    add_box(f"{prefix}_vertical_case_gasket_right", [face_x * 0.982, 2.34, z + length * 0.43], [0.030, 2.58, 0.050], mats["drawer_shadow"], collection, bevel=0.001)
    add_label(f"{prefix}_small_slot_label", side.upper(), [face_x * 0.968, 0.74, z], 0.082, mats["label"], yaw=yaw, collection=collection)
    add_collision_box(f"COLLISION_{prefix}_wallcase_proxy", [x, 1.58, z], [0.55, 3.16, length + 0.22], mats, collection)


def add_spine_continuous_wallcases(mats, collection):
    for side, x in [("west", -9.86), ("east", 9.86)]:
        zones = [48.4, 42.4, 36.4, 30.4, 24.4]
        for idx, z in enumerate(zones, start=1):
            add_wallcase_segment(f"V49_spine_{side}_real_wallcase_segment_{idx:02d}", x, z, side, mats, collection, length=4.9)

        add_box(f"V49_spine_{side}_continuous_black_case_plinth_shadow", [x, 0.46, 36.4], [0.26, 0.38, 30.8], mats["museum_case_black"], collection, bevel=0.010)
        add_box(f"V49_spine_{side}_continuous_warm_low_wash_below_cases", [x * 0.982, 0.82, 36.4], [0.038, 0.052, 29.6], mats["soft_wash"], collection, bevel=0.001, shadow=False)


def add_directory_island(prefix, pos, label, mats, collection, yaw=0.0):
    x, z = pos
    add_box(f"{prefix}_black_steel_underframe", [x, 0.46, z], [2.75, 0.34, 1.15], mats["museum_case_black"], collection, bevel=0.014, yaw=yaw)
    add_box(f"{prefix}_honed_stone_top", [x, 0.78, z], [2.92, 0.18, 1.28], mats["marble_pbr"], collection, bevel=0.016, yaw=yaw)
    add_box(f"{prefix}_angled_vellum_directory_face", [x, 1.08, z - 0.18], [2.45, 0.050, 0.92], mats["vellum"], collection, bevel=0.006, yaw=yaw + 0.08, shadow=False)
    add_box(f"{prefix}_thin_brass_map_edge", [x, 1.14, z + 0.42], [2.20, 0.032, 0.040], mats["micro_brass"], collection, bevel=0.001, yaw=yaw, shadow=False)
    add_label(f"{prefix}_etched_direction_label", label, [x, 1.23, z - 0.62], 0.085, mats["label"], yaw=yaw, collection=collection)
    add_collision_box(f"COLLISION_{prefix}_directory_island_proxy", [x, 0.78, z], [3.25, 1.56, 1.55], mats, collection)


def add_threshold_directory_islands(mats, collection):
    add_directory_island("V49_origin_craft_shared_directory_island", [-5.85, 43.5], "ORIGIN  /  CRAFT", mats, collection, yaw=0)
    add_directory_island("V49_regions_public_spine_directory_island", [5.85, 8.0], "REGIONS", mats, collection, yaw=math.pi / 2)
    add_directory_island("V49_south_gallery_directory_island", [-5.85, -25.4], "CHARACTERS  /  HERITAGE", mats, collection, yaw=-math.pi / 2)
    add_nav_node("NAV_V49_origin_craft_directory_pause", [-3.8, 1.62, 45.9], -math.pi / 2)
    add_nav_node("NAV_V49_south_directory_pause", [-2.8, 1.62, -25.4], -math.pi / 2)


def add_shadow_puppet_micro_artifacts(prefix, center, mats, collection, yaw=0.0):
    cx, cy, cz = center
    offsets = [(-0.42, 0.0), (0.0, 0.10), (0.44, -0.03)]
    for idx, (ox, oz) in enumerate(offsets, start=1):
        x = cx + ox * math.cos(yaw) + oz * math.sin(yaw)
        z = cz - ox * math.sin(yaw) + oz * math.cos(yaw)
        add_box(f"{prefix}_artifact_pad_{idx:02d}", [x, cy, z], [0.34, 0.025, 0.22], mats["linen_pad"], collection, bevel=0.004, yaw=yaw, shadow=False)
        add_box(f"{prefix}_mini_shadow_body_{idx:02d}", [x, cy + 0.055, z], [0.12, 0.030, 0.20], mats["mini_ink"], collection, bevel=0.003, yaw=yaw, shadow=False)
        add_box(f"{prefix}_mini_shadow_head_{idx:02d}", [x, cy + 0.105, z - 0.13], [0.075, 0.030, 0.075], mats["mini_ink"], collection, bevel=0.003, yaw=yaw, shadow=False)
        add_box(f"{prefix}_tiny_brass_pin_{idx:02d}", [x + 0.08, cy + 0.118, z - 0.02], [0.025, 0.022, 0.025], mats["micro_brass"], collection, bevel=0.001, yaw=yaw, shadow=False)


def add_vitrine_artifact_detail(mats, collection):
    vitrine_positions = [
        ("origin", (-15.65, 1.04, 47.15), math.pi / 2),
        ("craft", (18.55, 1.04, 47.15), -math.pi / 2),
        ("regions", (21.55, 1.04, 11.65), -math.pi / 2),
        ("characters", (-12.65, 1.04, -21.75), math.pi / 2),
        ("heritage", (4.05, 1.04, -22.85), 0),
        ("ai_lab", (27.95, 1.04, -24.75), -math.pi / 2),
    ]
    for name, center, yaw in vitrine_positions:
        add_shadow_puppet_micro_artifacts(f"V49_{name}_threshold_low_vitrine_micro_shadow", center, mats, collection, yaw=yaw)


def add_forum_theater_detail(mats, collection):
    for i, x in enumerate([-5.4, -3.6, -1.8, 0.0, 1.8, 3.6, 5.4], start=1):
        add_box(f"V49_forum_front_stage_modular_riser_joint_{i:02d}", [x, 0.55, -8.85], [0.035, 0.42, 2.80], mats["drawer_shadow"], collection, bevel=0.001)
    add_box("V49_forum_shadow_screen_lower_black_mask", [0, 1.14, -10.96], [14.8, 0.10, 0.052], mats["museum_case_black"], collection, bevel=0.004)
    add_box("V49_forum_shadow_screen_upper_soft_valance", [0, 3.88, -10.92], [14.6, 0.16, 0.070], mats["wood_pbr"], collection, bevel=0.008)
    for side, x in [("west", -8.35), ("east", 8.35)]:
        add_box(f"V49_forum_{side}_aisle_low_brass_guide_dot_01", [x, 0.306, -1.0], [0.18, 0.018, 0.18], mats["micro_brass"], collection, bevel=0.004, shadow=False)
        add_box(f"V49_forum_{side}_aisle_low_brass_guide_dot_02", [x, 0.306, 2.6], [0.18, 0.018, 0.18], mats["micro_brass"], collection, bevel=0.004, shadow=False)
        add_box(f"V49_forum_{side}_setback_seat_back_shadow_gap", [x * 1.42, 1.30, -4.0], [2.6, 0.060, 0.050], mats["drawer_shadow"], collection, bevel=0.001)


def add_entry_material_closeup_detail(mats, collection):
    for side, x, yaw in [("west", -12.72, math.pi / 2), ("east", 12.72, -math.pi / 2)]:
        for i, z in enumerate([57.5, 52.5, 47.5, 42.5, 37.5], start=1):
            add_box(f"V49_entry_{side}_shadow_screen_layered_spacer_{i:02d}", [x, 2.62, z], [0.050, 0.055, 1.72], mats["micro_brass"], collection, bevel=0.001, shadow=False)
            add_box(f"V49_entry_{side}_frosted_panel_subtle_back_shadow_{i:02d}", [x * 0.996, 2.62, z], [0.030, 1.35, 1.82], mats["vellum"], collection, bevel=0.004, shadow=False)
            add_label(f"V49_entry_{side}_tiny_archive_number_{i:02d}", f"{i:02d}", [x * 0.990, 1.30, z + 0.66], 0.060, mats["label"], yaw=yaw, collection=collection)


def add_v49_light_balance(mats):
    lights = v42.v34.get_named_collection("render-only lighting")
    specs = [
        ("v49_wallcase_glass_readability_west", [-7.8, 4.6, 36.0], [-9.9, 2.1, 36.0], 145, 9.0),
        ("v49_wallcase_glass_readability_east", [7.8, 4.6, 36.0], [9.9, 2.1, 36.0], 145, 9.0),
        ("v49_threshold_directory_soft_fill", [0, 5.6, 43.5], [0, 1.0, 43.5], 120, 8.0),
        ("v49_forum_stage_detail_warm_lift", [0, 4.8, -3.0], [0, 1.0, -9.0], 150, 10.0),
    ]
    for suffix, pos, target, energy, size in specs:
        add_area_light(f"V49_render_{suffix}", pos, target, energy, size, lights)


def write_external_asset_record():
    V49_ASSET_DIR.mkdir(parents=True, exist_ok=True)
    source_polyhaven = ROOT / "public" / "assets" / "textures" / "gallery" / "v48" / "polyhaven"
    if not source_polyhaven.exists():
        source_polyhaven = ROOT / "public" / "assets" / "textures" / "gallery" / "v33" / "polyhaven"
    target_polyhaven = V49_ASSET_DIR / "polyhaven"
    if source_polyhaven.exists() and not target_polyhaven.exists():
        shutil.copytree(source_polyhaven, target_polyhaven)

    V49_ASSET_RECORD.write_text(
        """# Cloud Shadow Gallery V49 External Assets

Accessed: 2026-06-13

V49 continues the V48 approach: no complete external gallery model is imported. New exhibition hardware, vitrines, directory islands, wallcase details, puppet micro-artifacts, and forum trims are procedural Blender geometry. V49 reuses the same controlled Poly Haven CC0 PBR texture archive for surface fidelity.

## License Evidence

Poly Haven license page: https://polyhaven.com/license

The local V33/V47/V48 records document the copied Poly Haven material maps as CC0 and commercially usable without attribution.

## Assets

| Asset | Source | Local files | License | V49 use |
| --- | --- | --- | --- | --- |
| wood_floor | https://polyhaven.com/a/wood_floor | `polyhaven/wood_floor` | CC0 | Walnut case rails, lintels, bench trim, and gallery furniture. |
| grey_tiles | https://polyhaven.com/a/grey_tiles | `polyhaven/grey_tiles` | CC0 | Main gallery stone surfaces and public spine floor. |
| plastered_wall_04 | https://polyhaven.com/a/plastered_wall_04 | `polyhaven/plastered_wall_04` | CC0 | Warm ivory wall systems and plaster returns. |
| marble_01 | https://polyhaven.com/a/marble_01 | `polyhaven/marble_01` | CC0 | Directory islands, threshold stones, and honed case tops. |

## Dynamic Content Boundary

V49 adds only physical carriers and content-ready planes. Images, video, and long text remain backend-driven through `ANCHOR_` nodes and runtime exhibit loading.
""",
        encoding="utf-8",
    )
    debug_log(f"V49 wrote external asset record: {V49_ASSET_RECORD}")


def add_v49_detail_layer():
    mats = build_v49_mats()
    collection = create_collection("V49 exhibition hardware wallcase and material detail layer")
    reduce_entry_visual_noise(mats, collection)
    add_spine_continuous_wallcases(mats, collection)
    add_threshold_directory_islands(mats, collection)
    add_vitrine_artifact_detail(mats, collection)
    add_forum_theater_detail(mats, collection)
    add_entry_material_closeup_detail(mats, collection)
    add_v49_light_balance(mats)
    write_external_asset_record()


def enforce_hidden_runtime_protocol_proxies():
    v48.enforce_hidden_runtime_protocol_proxies()


def hide_overhead_for_roofcut():
    original = v48.hide_overhead_for_roofcut()
    for obj in bpy.data.objects:
        lower = obj.name.lower()
        if obj.type != "MESH":
            continue
        if "v49_render" in lower:
            original.setdefault(obj.name, obj.hide_render)
            obj.hide_render = True
    return original


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    enforce_hidden_runtime_protocol_proxies()
    cameras = {
        "roofcut": v37.add_render_camera("V49_camera_roofcut_wallcases_directory_islands", [0, 118, 0], [0, 0, 0], ortho=154),
        "entry": v37.add_render_camera("V49_camera_entry_calm_axis_hardware_detail", [0, 1.72, 63.0], [0, 3.40, 24.0], lens=24),
        "forum": v37.add_render_camera("V49_camera_forum_stage_and_setback_detail", [-6.2, 1.90, 21.0], [0, 3.00, -9.5], lens=25),
        "section": v37.add_render_camera("V49_camera_origin_craft_wallcase_directory", [-8.4, 1.88, 50.2], [20.0, 3.10, 39.5], lens=23),
        "route": v37.add_render_camera("V49_camera_route_directory_islands_south", [0.0, 1.88, 31.5], [5.0, 2.78, -30.0], lens=23),
        "detail": v37.add_render_camera("V49_camera_wallcase_glass_hardware_detail", [-6.6, 1.70, 45.0], [-9.9, 2.35, 42.5], lens=34),
    }

    original = v42.hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    original.update(v42.hide_objects_for_roofcut(["v49_render", "v49_camera"]))
    overhead_original = hide_overhead_for_roofcut()
    for name, hide_render in overhead_original.items():
        original.setdefault(name, hide_render)
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v49-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        v42.restore_hide_render(original)

    for key in ("entry", "forum", "section", "route", "detail"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v49-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    DEBUG_LOG_PATH.write_text("", encoding="utf-8")
    debug_log("V49 open V48 source blend")
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    debug_log("V49 rename scene")
    v28.rename_scene_version(previous="V48", current="V49")
    debug_log("V49 apply open-hours render baseline")
    v30.set_open_hours_render_settings()
    debug_log("V49 add exhibition hardware, wallcase, directory, and material detail layer")
    add_v49_detail_layer()
    enforce_hidden_runtime_protocol_proxies()
    if render:
        debug_log("V49 render shots")
        render_shots()
    debug_log("V49 build scene done")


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
    print("V49 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v49-full-gallery-entry.png'}")


if __name__ == "__main__":
    main()
