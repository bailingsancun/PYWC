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
import build_v49_full_gallery as v49


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v49-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v50-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v50-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"
DEBUG_LOG_PATH = SHOT_DIR / "v50-build-debug.log"
V50_ASSET_DIR = ROOT / "public" / "assets" / "textures" / "gallery" / "v50"
V50_ASSET_RECORD = V50_ASSET_DIR / "EXTERNAL_ASSETS.md"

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


def build_v50_mats():
    def by(*tokens):
        return material_by_tokens(*tokens, required=False)

    mats = {
        "stone_pbr": by("polyhaven", "grey_tiles") or by("honed", "stone"),
        "plaster_pbr": by("polyhaven", "plastered_wall_04") or by("ivory", "plaster"),
        "wood_pbr": by("polyhaven", "wood_floor") or by("walnut"),
        "marble_pbr": by("polyhaven", "marble_01") or by("marble"),
        "black": by("satin", "black", "steel") or by("anodized", "case", "hardware"),
        "shadow": by("drawer", "reveal", "shadow") or by("black", "recessed"),
        "brass": by("aged", "brass") or by("brushed", "brass"),
        "label": by("warm", "etched", "label"),
        "glass": by("low", "iron", "glass") or by("frosted", "glass"),
        "frosted": by("frosted", "glass", "veil") or by("quiet", "frosted"),
        "vellum": by("vellum", "content") or by("translucent", "vellum"),
        "soft_wash": by("soft", "warm", "wall", "wash") or by("warm", "wash"),
    }

    fallback = v49.build_v49_mats()
    for key, value in list(mats.items()):
        if value is None:
            fallback_key = key.replace("_pbr", "")
            mats[key] = fallback.get(key) or fallback.get(fallback_key)

    mats.update(
        {
            "route_brass": mat_once("V50 honed brass decision-route inlay", (0.34, 0.255, 0.135, 1), roughness=0.86, metallic=0.24),
            "route_shadow": mat_once("V50 recessed black route inlay shadow", (0.018, 0.016, 0.014, 1), roughness=0.90),
            "route_cyan": mat_once(
                "V50 restrained blue green route edge",
                (0.035, 0.30, 0.33, 0.30),
                roughness=0.42,
                alpha=0.30,
                emission=(0.028, 0.19, 0.22, 1),
                emission_strength=0.30,
            ),
            "thin_glow": mat_once(
                "V50 warm thin wallwash line",
                (1.0, 0.83, 0.52, 0.38),
                roughness=0.44,
                alpha=0.38,
                emission=(0.90, 0.54, 0.26, 1),
                emission_strength=0.70,
            ),
            "transparent_proxy": mat_once("V50 transparent runtime proxy material", (0.0, 0.0, 0.0, 0.0), roughness=1.0, alpha=0.0),
            "acoustic_plaster": mat_once("V50 warm ivory microperforated acoustic plaster", (0.82, 0.79, 0.70, 1), roughness=0.92),
        }
    )
    return mats


def add_collision_box(name, pos, size, mats, collection):
    obj = add_box(name, pos, size, mats["transparent_proxy"], collection, bevel=0.0, shadow=False)
    obj.hide_render = True
    obj.hide_viewport = False
    obj["collisionType"] = "box"
    obj["runtimeRole"] = "protocolProxyHiddenByFrontend"
    obj["renderVisibility"] = "hiddenInBlenderPreviewAndRuntime"
    obj["V50Role"] = "runtimeCollisionProxyHiddenByFrontend"
    if hasattr(obj, "visible_camera"):
        obj.visible_camera = False
    if hasattr(obj, "visible_shadow"):
        obj.visible_shadow = False
    return obj


def add_nav_node(name, pos, yaw, pitch=-0.045):
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_type = "PLAIN_AXES"
    empty.empty_display_size = 0.35
    empty.location = base.three_loc(pos)
    empty.rotation_euler[2] = yaw
    empty["yaw"] = yaw
    empty["pitch"] = pitch
    empty["navType"] = "decisionPoint"
    empty["V50Role"] = "curatedRouteDecisionNavigationNode"
    bpy.context.scene.collection.objects.link(empty)
    return empty


def remove_heavy_forum_and_exit_mass():
    remove_tokens = (
        "forum_east_tall_acoustic_side_wall_completion",
        "forum_west_tall_acoustic_side_wall_completion",
        "forum_east_continuous_walnut_acoustic_side_wall",
        "forum_west_continuous_walnut_acoustic_side_wall",
        "forum_east_black_recess_shadow_behind_acoustic_wall",
        "forum_west_black_recess_shadow_behind_acoustic_wall",
        "forum_east_deep_side_acoustic_wood_return",
        "forum_west_deep_side_acoustic_wood_return",
        "forum_east_side_plaster_softening_leaf",
        "forum_west_side_plaster_softening_leaf",
        "forum_east_side_wall_warm_low_wash",
        "forum_west_side_wall_warm_low_wash",
        "forum_east_low_warm_wall_wash_lens",
        "forum_west_low_warm_wall_wash_lens",
        "forum_east_high_black_shadow_reveal",
        "forum_west_high_black_shadow_reveal",
        "forum_east_vertical_acoustic_shadow_slit",
        "forum_west_vertical_acoustic_shadow_slit",
        "forum_east_tiny_brass_panel_pin",
        "forum_west_tiny_brass_panel_pin",
        "entry_corridor_exit_east_soft_plaster_return_mask",
        "entry_corridor_exit_west_soft_plaster_return_mask",
        "entry_corridor_exit_east_black_shadow_reveal_line",
        "entry_corridor_exit_west_black_shadow_reveal_line",
    )
    removed = 0
    for obj in list(bpy.data.objects):
        if obj.name.startswith(PROTECTED_PREFIXES):
            continue
        lower = obj.name.lower()
        if any(token in lower for token in remove_tokens):
            if safe_remove_object(obj):
                removed += 1
    debug_log(f"V50 removed monolithic forum/exit wall mass: {removed}")


def add_slim_forum_side_wall_system(mats, collection):
    for side, sign, yaw in (("west", -1, math.pi / 2), ("east", 1, -math.pi / 2)):
        wall_x = sign * 15.82
        inner_x = sign * 14.92
        for idx, z in enumerate([-6.0, -2.1, 1.8, 5.7], start=1):
            add_box(
                f"V50_forum_{side}_separate_ivory_acoustic_panel_{idx:02d}",
                [wall_x, 2.72, z],
                [0.16, 2.72, 2.18],
                mats["acoustic_plaster"],
                collection,
                bevel=0.012,
            )
            add_box(
                f"V50_forum_{side}_panel_black_reveal_gap_{idx:02d}",
                [wall_x - sign * 0.06, 4.18, z],
                [0.044, 0.060, 1.96],
                mats["shadow"],
                collection,
                bevel=0.001,
            )
            add_box(
                f"V50_forum_{side}_low_warm_wash_under_panel_{idx:02d}",
                [wall_x - sign * 0.10, 1.02, z],
                [0.032, 0.045, 1.82],
                mats["thin_glow"],
                collection,
                bevel=0.001,
                shadow=False,
            )

        for idx, z in enumerate([-7.55, -3.95, -0.15, 3.65, 7.45], start=1):
            add_box(
                f"V50_forum_{side}_slender_walnut_acoustic_fin_{idx:02d}",
                [wall_x - sign * 0.18, 3.16, z],
                [0.14, 3.78, 0.13],
                mats["wood_pbr"],
                collection,
                bevel=0.004,
            )

        add_box(
            f"V50_forum_{side}_transparent_shadow_side_veil",
            [inner_x, 2.74, 5.2],
            [0.040, 1.72, 5.20],
            mats["frosted"],
            collection,
            bevel=0.004,
            shadow=False,
        )
        add_box(
            f"V50_forum_{side}_thin_brass_aisle_edge",
            [inner_x - sign * 0.06, 1.60, 5.2],
            [0.028, 0.040, 5.40],
            mats["route_brass"],
            collection,
            bevel=0.001,
            shadow=False,
        )
        add_label(
            f"V50_forum_{side}_quiet_aisle_label",
            "FORUM AISLE",
            [inner_x - sign * 0.10, 3.50, 7.25],
            0.115,
            mats["label"],
            yaw=yaw,
            collection=collection,
        )


def add_corridor_exit_wall_harmony(mats, collection):
    for side, sign, yaw in (("west", -1, math.pi / 2), ("east", 1, -math.pi / 2)):
        x = sign * 14.92
        add_box(
            f"V50_entry_corridor_exit_{side}_thin_plaster_return_ribbon",
            [x, 3.45, 17.0],
            [0.20, 4.75, 3.25],
            mats["plaster_pbr"],
            collection,
            bevel=0.014,
        )
        add_box(
            f"V50_entry_corridor_exit_{side}_hairline_black_shadow_reveal",
            [x - sign * 0.11, 5.62, 17.0],
            [0.035, 0.055, 2.86],
            mats["shadow"],
            collection,
            bevel=0.001,
        )
        add_box(
            f"V50_entry_corridor_exit_{side}_floating_route_glass_marker",
            [sign * 13.66, 3.00, 16.8],
            [0.040, 1.08, 2.32],
            mats["frosted"],
            collection,
            bevel=0.005,
            shadow=False,
        )
        add_label(
            f"V50_entry_corridor_exit_{side}_small_side_route_label",
            "PUBLIC ROUTE",
            [sign * 13.60, 3.52, 17.72],
            0.092,
            mats["label"],
            yaw=yaw,
            collection=collection,
        )


def add_route_bar(name, start, end, mats, collection, material_key="route_brass", width=0.055):
    x1, z1 = start
    x2, z2 = end
    dx = x2 - x1
    dz = z2 - z1
    length = math.hypot(dx, dz)
    if length <= 0.001:
        return None
    mid = [(x1 + x2) * 0.5, (z1 + z2) * 0.5]
    yaw = -math.atan2(dz, dx)
    add_box(
        f"{name}_black_recess_shadow",
        [mid[0], 0.292, mid[1]],
        [length + 0.18, 0.010, width + 0.060],
        mats["route_shadow"],
        collection,
        bevel=0.001,
        yaw=yaw,
        shadow=False,
    )
    return add_box(
        name,
        [mid[0], 0.312, mid[1]],
        [length, 0.014, width],
        mats[material_key],
        collection,
        bevel=0.001,
        yaw=yaw,
        shadow=False,
    )


def add_spine_route_guidance(mats, collection):
    route_specs = [
        ("V50_route_inlay_origin_left_decision_branch", (-0.85, 43.5), (-17.2, 43.5), "route_brass", 0.052),
        ("V50_route_inlay_craft_right_decision_branch", (0.85, 43.5), (21.1, 43.5), "route_brass", 0.052),
        ("V50_route_inlay_regions_east_diagonal_branch", (2.4, 15.0), (26.0, 8.0), "route_brass", 0.052),
        ("V50_route_inlay_characters_southwest_branch", (-1.0, -18.0), (-15.4, -25.4), "route_brass", 0.050),
        ("V50_route_inlay_heritage_south_branch", (0.0, -18.0), (0.4, -28.4), "route_brass", 0.050),
        ("V50_route_inlay_ai_lab_southeast_cyan_branch", (2.4, -18.4), (30.2, -28.4), "route_cyan", 0.050),
    ]
    for name, start, end, material_key, width in route_specs:
        add_route_bar(name, start, end, mats, collection, material_key=material_key, width=width)

    blade_specs = [
        ("north_threshold_split", [0, 6.18, 43.5], "ORIGIN  <        >  CRAFT", 0.0),
        ("regions_turn", [4.4, 5.90, 11.3], "REGIONS  >", -0.24),
        ("south_gallery_split", [0, 6.08, -21.0], "CHARACTERS    HERITAGE    AI LAB", 0.0),
    ]
    for suffix, pos, text, yaw in blade_specs:
        add_box(f"V50_overhead_route_blade_{suffix}_black_frame", pos, [8.35, 0.18, 0.13], mats["black"], collection, bevel=0.006, yaw=yaw)
        add_box(
            f"V50_overhead_route_blade_{suffix}_frosted_face",
            [pos[0], pos[1] - 0.28, pos[2] + 0.032],
            [7.45, 0.52, 0.046],
            mats["frosted"],
            collection,
            bevel=0.004,
            yaw=yaw,
            shadow=False,
        )
        add_label(
            f"V50_overhead_route_label_{suffix}",
            text,
            [pos[0], pos[1] - 0.30, pos[2] + 0.090],
            0.112,
            mats["label"],
            yaw=yaw,
            collection=collection,
        )

    add_nav_node("NAV_V50_forum_side_wall_relief_review", [5.6, 1.62, 9.2], -0.20)
    add_nav_node("NAV_V50_regions_branch_decision", [3.8, 1.62, 12.2], -math.pi / 2)
    add_nav_node("NAV_V50_south_gallery_split_decision", [0.0, 1.62, -18.6], 0.0)


def add_v50_light_balance(mats):
    lights = v42.v34.get_named_collection("render-only lighting")
    light_specs = [
        ("v50_forum_lightened_sidewall_soft_lift", [0, 7.20, 5.5], [0, 1.6, 0.0], 230, 14.0),
        ("v50_entry_exit_wall_harmony_fill", [0, 6.40, 17.0], [0, 2.2, 17.0], 135, 10.0),
        ("v50_route_inlay_readability_warm_fill", [0, 5.60, -6.0], [0, 0.8, -20.0], 95, 12.0),
    ]
    for suffix, pos, target, energy, size in light_specs:
        add_area_light(f"V50_render_{suffix}", pos, target, energy, size, lights)


def write_external_asset_record():
    V50_ASSET_DIR.mkdir(parents=True, exist_ok=True)
    source_polyhaven = ROOT / "public" / "assets" / "textures" / "gallery" / "v49" / "polyhaven"
    if not source_polyhaven.exists():
        source_polyhaven = ROOT / "public" / "assets" / "textures" / "gallery" / "v48" / "polyhaven"
    target_polyhaven = V50_ASSET_DIR / "polyhaven"
    if source_polyhaven.exists() and not target_polyhaven.exists():
        shutil.copytree(source_polyhaven, target_polyhaven)

    V50_ASSET_RECORD.write_text(
        """# Cloud Shadow Gallery V50 External Assets

Accessed: 2026-06-13

V50 is a spatial-harmony and route-guidance pass on V49. No complete external museum/gallery model is imported. New side-wall relief panels, route inlays, overhead direction blades, and exit-wall harmony masks are procedural Blender geometry.

## License Evidence

Poly Haven license page: https://polyhaven.com/license

V50 reuses the controlled Poly Haven CC0 PBR material archive already documented in V33/V47/V48/V49 records. These materials are CC0 and commercially usable.

## Assets

| Asset | Source | Local files | License | V50 use |
| --- | --- | --- | --- | --- |
| wood_floor | https://polyhaven.com/a/wood_floor | `polyhaven/wood_floor` | CC0 | Slim walnut acoustic fins, lintels, side-wall detailing. |
| grey_tiles | https://polyhaven.com/a/grey_tiles | `polyhaven/grey_tiles` | CC0 | Existing honed stone floor surfaces and route context. |
| plastered_wall_04 | https://polyhaven.com/a/plastered_wall_04 | `polyhaven/plastered_wall_04` | CC0 | Lighter forum side-wall panels and corridor exit return ribbons. |
| marble_01 | https://polyhaven.com/a/marble_01 | `polyhaven/marble_01` | CC0 | Existing threshold stones and directory island tops. |

## Dynamic Content Boundary

V50 still adds only physical carriers, routing marks, and content-ready planes. Images, video, and long text remain backend-driven through `ANCHOR_` nodes and runtime exhibit loading.
""",
        encoding="utf-8",
    )
    debug_log(f"V50 wrote external asset record: {V50_ASSET_RECORD}")


def add_v50_spatial_harmony_layer():
    mats = build_v50_mats()
    collection = create_collection("V50 forum wall relief and route guidance layer")
    remove_heavy_forum_and_exit_mass()
    add_slim_forum_side_wall_system(mats, collection)
    add_corridor_exit_wall_harmony(mats, collection)
    add_spine_route_guidance(mats, collection)
    add_v50_light_balance(mats)
    write_external_asset_record()


def enforce_hidden_runtime_protocol_proxies():
    mats = build_v50_mats()
    proxy_material = mats["transparent_proxy"]
    proxy_material.blend_method = "BLEND"
    proxy_material.show_transparent_back = False
    if hasattr(proxy_material, "use_screen_refraction"):
        proxy_material.use_screen_refraction = False
    for obj in bpy.data.objects:
        if not obj.name.startswith(PROTECTED_PREFIXES):
            continue
        obj.hide_render = True
        obj.hide_viewport = False
        if obj.type == "MESH" and hasattr(obj.data, "materials"):
            assign(obj, proxy_material)
        obj["runtimeRole"] = obj.get("runtimeRole", "protocolProxyHiddenByFrontend")
        obj["renderVisibility"] = "hiddenInBlenderPreviewAndRuntime"


def hide_overhead_for_roofcut():
    original = v49.hide_overhead_for_roofcut()
    for obj in bpy.data.objects:
        lower = obj.name.lower()
        if obj.type != "MESH":
            continue
        if "v50_render" in lower:
            original.setdefault(obj.name, obj.hide_render)
            obj.hide_render = True
    return original


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    enforce_hidden_runtime_protocol_proxies()
    cameras = {
        "roofcut": v37.add_render_camera("V50_camera_roofcut_wall_relief_route_guidance", [0, 118, 0], [0, 0, 0], ortho=154),
        "entry": v37.add_render_camera("V50_camera_entry_clear_axis_guided_routes", [0, 1.72, 63.0], [0, 3.36, 24.0], lens=24),
        "forum": v37.add_render_camera("V50_camera_forum_lightened_side_wall_relief", [-6.2, 1.90, 21.0], [0, 3.00, -9.5], lens=25),
        "section": v37.add_render_camera("V50_camera_origin_craft_guided_threshold", [-8.4, 1.88, 50.2], [20.0, 3.10, 39.5], lens=23),
        "route": v37.add_render_camera("V50_camera_route_inlays_and_south_split", [0.0, 1.88, 31.5], [5.0, 2.78, -30.0], lens=23),
        "detail": v37.add_render_camera("V50_camera_forum_side_wall_material_relief", [9.2, 1.86, 15.2], [15.2, 3.0, 2.5], lens=32),
    }

    original = v42.hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    original.update(v42.hide_objects_for_roofcut(["v50_render", "v50_camera"]))
    overhead_original = hide_overhead_for_roofcut()
    for name, hide_render in overhead_original.items():
        original.setdefault(name, hide_render)
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v50-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        v42.restore_hide_render(original)

    for key in ("entry", "forum", "section", "route", "detail"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v50-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    DEBUG_LOG_PATH.write_text("", encoding="utf-8")
    debug_log("V50 open V49 source blend")
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    debug_log("V50 rename scene")
    v28.rename_scene_version(previous="V49", current="V50")
    debug_log("V50 apply open-hours render baseline")
    v30.set_open_hours_render_settings()
    debug_log("V50 add forum wall relief, route guidance, and exit-wall harmony")
    add_v50_spatial_harmony_layer()
    enforce_hidden_runtime_protocol_proxies()
    if render:
        debug_log("V50 render shots")
        render_shots()
    debug_log("V50 build scene done")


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
    print("V50 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v50-full-gallery-entry.png'}")


if __name__ == "__main__":
    main()
