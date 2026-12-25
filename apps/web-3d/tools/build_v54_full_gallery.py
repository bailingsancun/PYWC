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
import build_v53_full_gallery as v53


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v53-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v54-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v54-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"
DEBUG_LOG_PATH = SHOT_DIR / "v54-build-debug.log"
V54_ASSET_DIR = ROOT / "public" / "assets" / "textures" / "gallery" / "v54"
V54_ASSET_RECORD = V54_ASSET_DIR / "EXTERNAL_ASSETS.md"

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
    return v53.mat_once(name, color, roughness, metallic, alpha, emission, emission_strength)


def material_by_tokens(*tokens, required=True):
    return v53.material_by_tokens(*tokens, required=required)


def add_box(name, pos, size, material, collection, bevel=0.0, yaw=0.0, shadow=True):
    return v53.add_box(name, pos, size, material, collection, bevel=bevel, yaw=yaw, shadow=shadow)


def add_cylinder(name, pos, radius, height, material, vertices=48, bevel=0.0, collection=None):
    return v53.add_cylinder(name, pos, radius, height, material, vertices=vertices, bevel=bevel, collection=collection)


def add_label(name, text, pos, size, material, yaw=0.0, collection=None, align="CENTER"):
    return v53.add_label(name, text, pos, size, material, yaw=yaw, collection=collection, align=align)


def add_area_light(name, pos, target, energy, size, collection):
    return v53.add_area_light(name, pos, target, energy, size, collection)


def build_v54_mats():
    mats = v53.build_v53_mats()
    mats.update(
        {
            "route_brass": material_by_tokens("restrained", "honed", "brass", "route", required=False)
            or material_by_tokens("brushed", "brass", required=False)
            or mats["brass"],
            "route_shadow": material_by_tokens("black", "recessed", "architectural", "reveal", required=False)
            or mats["shadow"],
            "route_cyan": mat_once(
                "V54 restrained blue green route decision glow",
                (0.035, 0.32, 0.36, 0.24),
                roughness=0.42,
                alpha=0.24,
                emission=(0.020, 0.18, 0.20, 1),
                emission_strength=0.30,
            ),
            "floor_wash": mat_once(
                "V54 warm low floor wash diffuser",
                (1.0, 0.77, 0.42, 0.34),
                roughness=0.50,
                alpha=0.34,
                emission=(0.92, 0.48, 0.18, 1),
                emission_strength=0.44,
            ),
            "vellum": mat_once(
                "V54 translucent forum shadow vellum marker",
                (0.96, 0.84, 0.58, 0.34),
                roughness=0.72,
                alpha=0.34,
                emission=(0.64, 0.38, 0.14, 1),
                emission_strength=0.18,
            ),
            "graphite": mat_once("V54 matte graphite route ceiling frame", (0.032, 0.030, 0.027, 1), roughness=0.86),
        }
    )
    return mats


def add_nav_node(name, pos, yaw, pitch=-0.045, nav_type="routeDecisionPause"):
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_type = "PLAIN_AXES"
    empty.empty_display_size = 0.34
    empty.location = base.three_loc(pos)
    empty.rotation_euler[2] = yaw
    empty["yaw"] = yaw
    empty["pitch"] = pitch
    empty["navType"] = nav_type
    empty["V54Role"] = "routeDecisionAndForumPause"
    bpy.context.scene.collection.objects.link(empty)
    return empty


def route_segment(name, start, end, mats, collection, width=0.070, glow=False):
    sx, sz = start
    ex, ez = end
    cx = (sx + ex) * 0.5
    cz = (sz + ez) * 0.5
    dx = ex - sx
    dz = ez - sz
    length = math.hypot(dx, dz)
    yaw = -math.atan2(dz, dx)
    material = mats["route_cyan"] if glow else mats["route_brass"]
    add_box(f"{name}_recess_shadow_chase", [cx, 0.236, cz], [length + 0.28, 0.012, width + 0.060], mats["route_shadow"], collection, bevel=0.001, yaw=yaw, shadow=False)
    add_box(f"{name}_inlaid_guidance_line", [cx, 0.252, cz], [length, 0.016, width], material, collection, bevel=0.001, yaw=yaw, shadow=False)


def add_threshold_portal(name, x, z, side, label, mats, collection, accent="brass"):
    yaw = math.pi / 2 if side == "west" else -math.pi / 2
    sign = -1 if side == "west" else 1
    mat_accent = mats["route_cyan"] if accent == "cyan" else mats["route_brass"]
    add_box(f"{name}_black_steel_thin_entry_goalpost_a", [x, 2.92, z - 2.35], [0.14, 3.35, 0.12], mats["black"], collection, bevel=0.005)
    add_box(f"{name}_black_steel_thin_entry_goalpost_b", [x, 2.92, z + 2.35], [0.14, 3.35, 0.12], mats["black"], collection, bevel=0.005)
    add_box(f"{name}_floating_walnut_threshold_lintel", [x, 4.68, z], [0.18, 0.20, 5.10], mats["wood"], collection, bevel=0.008)
    add_box(f"{name}_warm_vellum_direction_blade", [x - sign * 0.085, 2.74, z], [0.035, 1.02, 3.62], mats["vellum"], collection, bevel=0.004, shadow=False)
    add_box(f"{name}_brass_floor_decision_tick", [x - sign * 0.18, 0.266, z], [0.045, 0.020, 4.30], mat_accent, collection, bevel=0.001, shadow=False)
    add_label(f"{name}_short_route_label", label, [x - sign * 0.135, 3.38, z], 0.108, mats["brass"], yaw=yaw, collection=collection)


def add_forum_standing_theater_order(mats, collection):
    # Floor-scale viewing cues replace the removed seating without adding furniture clutter.
    add_box("V54_forum_standing_shadow_play_clear_viewing_mat", [0, 0.262, 6.4], [11.6, 0.018, 8.2], mats["plaster"], collection, bevel=0.010, shadow=False)
    add_box("V54_forum_viewing_mat_inner_black_shadow_gap", [0, 0.276, 6.4], [10.7, 0.012, 7.35], mats["route_shadow"], collection, bevel=0.001, shadow=False)
    add_box("V54_forum_centerline_to_shadow_screen_brass_axis", [0, 0.295, 4.0], [0.070, 0.016, 12.2], mats["route_brass"], collection, bevel=0.001, shadow=False)
    for idx, z in enumerate([10.2, 8.6, 7.0, 5.4, 3.8, 2.2], start=1):
        add_box(f"V54_forum_floor_standing_pause_tick_{idx:02d}", [-2.05, 0.306, z], [1.12, 0.014, 0.035], mats["route_brass"], collection, bevel=0.001, shadow=False)
        add_box(f"V54_forum_floor_standing_pause_tick_mirror_{idx:02d}", [2.05, 0.306, z], [1.12, 0.014, 0.035], mats["route_brass"], collection, bevel=0.001, shadow=False)
    for side, x in [("west", -6.3), ("east", 6.3)]:
        add_box(f"V54_forum_{side}_low_clear_wallwash_base", [x, 0.48, 3.9], [0.16, 0.30, 8.60], mats["black"], collection, bevel=0.006)
        add_box(f"V54_forum_{side}_continuous_floor_warm_footlight_lens", [x * 0.996, 0.69, 3.9], [0.035, 0.055, 7.80], mats["floor_wash"], collection, bevel=0.001, shadow=False)
        add_box(f"V54_forum_{side}_thin_translucent_side_shadow_marker", [x * 0.985, 1.58, 3.9], [0.050, 1.45, 4.70], mats["vellum"], collection, bevel=0.004, shadow=False)
    add_box("V54_forum_overhead_standing_theater_black_frame_front", [0, 5.98, 10.8], [12.6, 0.12, 0.16], mats["graphite"], collection, bevel=0.004)
    add_box("V54_forum_overhead_standing_theater_black_frame_rear", [0, 5.98, 1.4], [12.6, 0.12, 0.16], mats["graphite"], collection, bevel=0.004)
    add_box("V54_forum_overhead_standing_theater_warm_center_slot", [0, 5.82, 5.9], [8.2, 0.045, 0.052], mats["floor_wash"], collection, bevel=0.001, shadow=False)
    add_label("V54_forum_floor_discreet_standing_theater_label", "STANDING SHADOW THEATER", [0, 0.326, 11.6], 0.105, mats["brass"], yaw=0, collection=collection)
    add_nav_node("NAV_V54_forum_standing_theater_pause", [0, 1.62, 8.4], 0.0, pitch=-0.035, nav_type="forumStandingPause")


def add_six_zone_route_guidance(mats, collection):
    route_specs = [
        ("origin", "west", -15.3, 32.0, [-3.0, 28.2], [-15.0, 32.0], "01 ORIGIN", "brass", -0.92),
        ("craft", "east", 15.3, 41.0, [3.0, 34.0], [15.0, 41.0], "02 CRAFT", "brass", 0.92),
        ("regions", "east", 15.7, 8.0, [3.2, 14.0], [15.5, 8.0], "03 REGIONS", "cyan", 0.72),
        ("characters", "west", -15.7, -38.0, [-3.0, -21.0], [-15.5, -38.0], "04 CHARACTERS", "brass", -0.58),
        ("heritage", "west", -9.8, -52.0, [-1.6, -28.0], [-9.6, -52.0], "05 HERITAGE", "brass", -0.42),
        ("ai", "east", 15.8, -42.5, [3.0, -22.0], [15.6, -42.5], "06 AI LAB", "cyan", 0.52),
    ]
    for key, side, x, z, start, end, label, accent, yaw in route_specs:
        route_segment(f"V54_route_from_spine_to_{key}", start, end, mats, collection, glow=accent == "cyan")
        add_threshold_portal(f"V54_{key}_zone_threshold_wayfinding_portal", x, z, side, label, mats, collection, accent=accent)
        add_nav_node(f"NAV_V54_{key}_threshold_decision_pause", [(start[0] + end[0]) * 0.5, 1.62, (start[1] + end[1]) * 0.5], yaw)

    for idx, z in enumerate([42.0, 30.0, 18.0, 6.0, -8.0, -22.0, -36.0], start=1):
        add_box(f"V54_main_spine_interval_decision_brass_tick_{idx:02d}", [-3.15, 0.286, z], [1.35, 0.014, 0.038], mats["route_brass"], collection, bevel=0.001, shadow=False)
        add_box(f"V54_main_spine_interval_decision_brass_tick_mirror_{idx:02d}", [3.15, 0.286, z], [1.35, 0.014, 0.038], mats["route_brass"], collection, bevel=0.001, shadow=False)


def add_v54_light_balance(collection):
    specs = [
        ("v54_forum_standing_zone_even_warm_lift", [0, 5.4, 7.2], [0, 0.9, 5.2], 96, 8.5),
        ("v54_route_origin_threshold_readability", [-12, 5.0, 31.0], [-13, 1.0, 31.0], 70, 6.5),
        ("v54_route_craft_threshold_readability", [12, 5.2, 40.0], [13, 1.0, 40.0], 70, 6.5),
        ("v54_route_south_threshold_readability", [0, 5.2, -35.0], [0, 1.0, -35.0], 82, 9.0),
    ]
    lights = v42.v34.get_named_collection("render-only lighting")
    for suffix, pos, target, energy, size in specs:
        add_area_light(f"V54_render_{suffix}", pos, target, energy, size, lights)


def add_v54_forum_and_route_layer():
    mats = build_v54_mats()
    collection = create_collection("V54 standing forum and six zone route guidance layer")
    add_forum_standing_theater_order(mats, collection)
    add_six_zone_route_guidance(mats, collection)
    add_v54_light_balance(collection)
    write_external_asset_record()
    debug_log("V54 added standing forum order and six-zone route guidance")


def write_external_asset_record():
    V54_ASSET_DIR.mkdir(parents=True, exist_ok=True)
    source_polyhaven = ROOT / "public" / "assets" / "textures" / "gallery" / "v53" / "polyhaven"
    target_polyhaven = V54_ASSET_DIR / "polyhaven"
    if source_polyhaven.exists() and not target_polyhaven.exists():
        shutil.copytree(source_polyhaven, target_polyhaven)
    V54_ASSET_RECORD.write_text(
        """# Cloud Shadow Gallery V54 External Assets

Accessed: 2026-06-13

V54 is a standing-forum and route-guidance pass on V53. It does not import a complete museum/gallery model and does not add seating back into the forum. New forum floor cues, low footlights, translucent side shadow markers, threshold portals, branch route inlays, and route pause nodes are procedural Blender geometry.

## License Evidence

Poly Haven license page: https://polyhaven.com/license

V54 reuses the controlled Poly Haven CC0 PBR material archive already documented in V33/V47/V48/V49/V50/V51/V52/V53 records. Poly Haven assets are CC0 and commercially usable.

## Assets

| Asset | Source | Local files | License | V54 use |
| --- | --- | --- | --- | --- |
| wood_floor | https://polyhaven.com/a/wood_floor | `polyhaven/wood_floor` | CC0 | Threshold lintels, route portal accents, and existing exhibit furniture context. |
| grey_tiles | https://polyhaven.com/a/grey_tiles | `polyhaven/grey_tiles` | CC0 | Existing continuous stone floor and new inlaid route context. |
| plastered_wall_04 | https://polyhaven.com/a/plastered_wall_04 | `polyhaven/plastered_wall_04` | CC0 | Standing forum floor mat and neutral gallery planes. |
| marble_01 | https://polyhaven.com/a/marble_01 | `polyhaven/marble_01` | CC0 | Existing vitrines and stone decks inherited from V53. |

## Dynamic Content Boundary

V54 adds only architectural route carriers, labels, pause nodes, low lights, and forum floor cues. Images, video, and long text remain backend-driven through `ANCHOR_` nodes and runtime exhibit loading.
""",
        encoding="utf-8",
    )
    debug_log(f"V54 wrote external asset record: {V54_ASSET_RECORD}")


def enforce_hidden_runtime_protocol_proxies():
    v53.enforce_hidden_runtime_protocol_proxies()
    mats = build_v54_mats()
    proxy_material = mats["transparent_proxy"]
    proxy_material.blend_method = "BLEND"
    proxy_material.show_transparent_back = False
    for obj in bpy.data.objects:
        if not obj.name.startswith(PROTECTED_PREFIXES):
            continue
        obj.hide_render = True
        obj.hide_viewport = False
        if obj.type == "MESH" and hasattr(obj.data, "materials"):
            v53.assign(obj, proxy_material)
        obj["runtimeRole"] = obj.get("runtimeRole", "protocolProxyHiddenByFrontend")
        obj["renderVisibility"] = "hiddenInBlenderPreviewAndRuntime"


def hide_overhead_for_roofcut():
    original = v53.hide_overhead_for_roofcut()
    for obj in bpy.data.objects:
        lower = obj.name.lower()
        if obj.type == "LIGHT":
            original.setdefault(obj.name, obj.hide_render)
            obj.hide_render = True
            continue
        if obj.type != "MESH":
            continue
        if any(token in lower for token in ("v54_render", "v54_camera", "v54_forum_overhead")):
            original.setdefault(obj.name, obj.hide_render)
            obj.hide_render = True
    return original


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    enforce_hidden_runtime_protocol_proxies()
    cameras = {
        "roofcut": v37.add_render_camera("V54_camera_roofcut_route_guidance_and_standing_forum", [0, 118, 0], [0, 0, 0], ortho=154),
        "entry": v37.add_render_camera("V54_camera_entry_axis_clear_route_to_forum", [0, 1.72, 63.0], [0, 3.65, 20.0], lens=24),
        "forum": v37.add_render_camera("V54_camera_standing_forum_no_seating_order", [-5.4, 1.82, 18.0], [0, 2.65, 2.8], lens=25),
        "section": v37.add_render_camera("V54_camera_zone_threshold_and_exhibit_route", [35.0, 1.88, 50.0], [69.0, 2.78, 12.0], lens=23),
        "route": v37.add_render_camera("V54_camera_main_spine_branch_guidance", [0.0, 1.88, 34.5], [2.0, 2.90, -33.0], lens=23),
        "detail": v37.add_render_camera("V54_camera_floor_inlay_and_threshold_detail", [4.6, 1.35, 16.0], [13.6, 1.24, 8.0], lens=35),
    }
    original = v42.hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    original.update(v42.hide_objects_for_roofcut(["v54_render", "v54_camera"]))
    overhead_original = hide_overhead_for_roofcut()
    for name, hide_render in overhead_original.items():
        original.setdefault(name, hide_render)
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v54-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        v42.restore_hide_render(original)

    for key in ("entry", "forum", "section", "route", "detail"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v54-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    DEBUG_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    DEBUG_LOG_PATH.write_text("", encoding="utf-8")
    debug_log("V54 open V53 source blend")
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    debug_log("V54 rename scene")
    v28.rename_scene_version(previous="V53", current="V54")
    debug_log("V54 apply open-hours render baseline")
    v30.set_open_hours_render_settings()
    debug_log("V54 add standing forum and route guidance layer")
    add_v54_forum_and_route_layer()
    enforce_hidden_runtime_protocol_proxies()
    if render:
        debug_log("V54 render shots")
        render_shots()
    debug_log("V54 build scene done")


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
    print("V54 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v54-full-gallery-entry.png'}")


if __name__ == "__main__":
    main()
