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
import build_v50_full_gallery as v50


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v50-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v51-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v51-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"
DEBUG_LOG_PATH = SHOT_DIR / "v51-build-debug.log"
V51_ASSET_DIR = ROOT / "public" / "assets" / "textures" / "gallery" / "v51"
V51_ASSET_RECORD = V51_ASSET_DIR / "EXTERNAL_ASSETS.md"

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


def build_v51_mats():
    mats = v50.build_v50_mats()
    mats.update(
        {
            "threshold_shadow": mat_once("V51 deep shadow inside zone threshold reveal", (0.020, 0.018, 0.016, 1), roughness=0.92),
            "etched_brass": mat_once("V51 satin etched brass zone numerals", (0.52, 0.405, 0.20, 1), roughness=0.72, metallic=0.32),
            "ivory_card": mat_once("V51 warm ivory replaceable curatorial card", (0.86, 0.815, 0.70, 0.76), roughness=0.78, alpha=0.76),
            "dark_lacquer": mat_once("V51 black lacquered threshold reveal frame", (0.018, 0.016, 0.014, 1), roughness=0.58, metallic=0.10),
            "cool_edge": mat_once(
                "V51 restrained cyan digital zone edge",
                (0.030, 0.23, 0.26, 0.34),
                roughness=0.42,
                alpha=0.34,
                emission=(0.022, 0.15, 0.18, 1),
                emission_strength=0.34,
            ),
            "warm_edge": mat_once(
                "V51 warm concealed threshold edge glow",
                (1.0, 0.78, 0.42, 0.35),
                roughness=0.46,
                alpha=0.35,
                emission=(0.90, 0.49, 0.20, 1),
                emission_strength=0.58,
            ),
        }
    )
    return mats


def add_nav_node(name, pos, yaw, pitch=-0.045):
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_type = "PLAIN_AXES"
    empty.empty_display_size = 0.35
    empty.location = base.three_loc(pos)
    empty.rotation_euler[2] = yaw
    empty["yaw"] = yaw
    empty["pitch"] = pitch
    empty["navType"] = "zoneThresholdDetailPause"
    empty["V51Role"] = "curatedZoneThresholdPauseNavigationNode"
    bpy.context.scene.collection.objects.link(empty)
    return empty


def add_floor_route(name, start, end, mats, collection, material_key="etched_brass", width=0.060):
    x1, z1 = start
    x2, z2 = end
    dx = x2 - x1
    dz = z2 - z1
    length = math.hypot(dx, dz)
    if length <= 0.001:
        return
    mid_x = (x1 + x2) * 0.5
    mid_z = (z1 + z2) * 0.5
    yaw = -math.atan2(dz, dx)
    add_box(f"{name}_shadow_recess", [mid_x, 0.306, mid_z], [length + 0.20, 0.010, width + 0.070], mats["threshold_shadow"], collection, bevel=0.001, yaw=yaw, shadow=False)
    add_box(name, [mid_x, 0.326, mid_z], [length, 0.014, width], mats[material_key], collection, bevel=0.001, yaw=yaw, shadow=False)


def add_zone_threshold_module(prefix, label, number, nav_pos, target_pos, side, mats, collection, accent="warm"):
    x, _, z = nav_pos
    tx, _, tz = target_pos
    yaw = math.atan2(tx - x, tz - z)
    if side == "west":
        wall_x = x - 1.95
        label_yaw = math.pi / 2
        panel_size = [0.075, 1.82, 2.72]
        fin_size = [0.16, 3.20, 0.12]
        fin_offsets = [-1.42, 1.42]
        card_pos = [wall_x, 2.84, z]
        label_pos = [wall_x + 0.050, 3.98, z]
        number_pos = [wall_x + 0.060, 2.98, z - 1.06]
        edge_pos = [wall_x + 0.085, 1.12, z]
        edge_size = [0.030, 0.050, 2.46]
        route_start = (x + 0.65, z)
        route_end = (x - 4.2, z)
    elif side == "east":
        wall_x = x + 1.95
        label_yaw = -math.pi / 2
        panel_size = [0.075, 1.82, 2.72]
        fin_size = [0.16, 3.20, 0.12]
        fin_offsets = [-1.42, 1.42]
        card_pos = [wall_x, 2.84, z]
        label_pos = [wall_x - 0.050, 3.98, z]
        number_pos = [wall_x - 0.060, 2.98, z - 1.06]
        edge_pos = [wall_x - 0.085, 1.12, z]
        edge_size = [0.030, 0.050, 2.46]
        route_start = (x - 0.65, z)
        route_end = (x + 4.2, z)
    else:
        wall_x = x
        label_yaw = 0
        panel_size = [3.22, 1.82, 0.075]
        fin_size = [0.12, 3.20, 0.16]
        fin_offsets = [-1.62, 1.62]
        card_pos = [wall_x, 2.84, z - 1.96]
        label_pos = [wall_x, 3.98, z - 2.010]
        number_pos = [wall_x - 1.28, 2.98, z - 2.020]
        edge_pos = [wall_x, 1.12, z - 2.045]
        edge_size = [2.90, 0.050, 0.030]
        route_start = (x, z + 0.55)
        route_end = (x, z - 4.5)

    glow_key = "cool_edge" if accent == "cool" else "warm_edge"
    add_box(f"{prefix}_threshold_black_lacquer_backplate", card_pos, panel_size, mats["dark_lacquer"], collection, bevel=0.012, shadow=True)
    add_box(f"{prefix}_threshold_replaceable_vellum_card", [card_pos[0], card_pos[1], card_pos[2]], [panel_size[0] * 0.72 if side == "south" else panel_size[0], 1.42, panel_size[2] * 0.72 if side != "south" else panel_size[2]], mats["ivory_card"], collection, bevel=0.006, shadow=False)
    add_box(f"{prefix}_threshold_low_concealed_glow_edge", edge_pos, edge_size, mats[glow_key], collection, bevel=0.001, shadow=False)

    for idx, offset in enumerate(fin_offsets, start=1):
        if side == "south":
            fin_pos = [wall_x + offset, 3.08, z - 2.08]
        else:
            fin_pos = [wall_x, 3.08, z + offset]
        add_box(f"{prefix}_threshold_walnut_rhythm_fin_{idx:02d}", fin_pos, fin_size, mats["wood_pbr"], collection, bevel=0.004)

    add_label(f"{prefix}_threshold_zone_number", f"{number:02d}", number_pos, 0.32, mats["etched_brass"], yaw=label_yaw, collection=collection)
    add_label(f"{prefix}_threshold_zone_label", label, label_pos, 0.150, mats["label"], yaw=label_yaw, collection=collection)
    add_label(f"{prefix}_threshold_small_hint", "CONTENT READY", [label_pos[0], label_pos[1] - 0.42, label_pos[2]], 0.068, mats["label"], yaw=label_yaw, collection=collection)
    add_floor_route(f"{prefix}_threshold_floor_decision_line", route_start, route_end, mats, collection, material_key="cool_edge" if accent == "cool" else "etched_brass")
    add_nav_node(f"NAV_{prefix}_threshold_reading_pause", [x, 1.62, z], yaw)


def add_six_zone_threshold_readability(mats, collection):
    zones = [
        ("V51_origin", "ORIGIN", 1, [-15.15, 1.62, 43.5], [-49.0, 1.62, 31.0], "west", "warm"),
        ("V51_craft", "CRAFT", 3, [18.05, 1.62, 43.5], [50.0, 1.62, 42.0], "east", "warm"),
        ("V51_regions", "REGIONS", 2, [21.10, 1.62, 8.0], [62.0, 1.62, 6.0], "east", "warm"),
        ("V51_characters", "CHARACTERS", 4, [-12.20, 1.62, -25.4], [-52.0, 1.62, -40.0], "west", "warm"),
        ("V51_heritage", "HERITAGE", 5, [0.40, 1.62, -22.3], [12.0, 1.62, -45.5], "south", "warm"),
        ("V51_ai_lab", "AI LAB", 6, [27.50, 1.62, -28.4], [62.0, 1.62, -43.6], "east", "cool"),
    ]
    for spec in zones:
        prefix, label, number, nav_pos, target_pos, side, accent = spec
        add_zone_threshold_module(prefix, label, number, nav_pos, target_pos, side, mats, collection, accent=accent)


def remove_inherited_threshold_labels():
    label_tokens = (
        "front_room_zone_label",
        "front_room_zone_number",
    )
    removed = 0
    for obj in list(bpy.data.objects):
        if obj.name.startswith(PROTECTED_PREFIXES):
            continue
        lower = obj.name.lower()
        if any(token in lower for token in label_tokens):
            v50.safe_remove_object(obj)
            removed += 1
    debug_log(f"V51 removed inherited threshold labels to avoid duplicate text: {removed}")


def add_threshold_material_samples(mats, collection):
    samples = [
        ("origin", -17.95, 43.5, "west"),
        ("craft", 20.88, 43.5, "east"),
        ("regions", 24.10, 8.0, "east"),
        ("characters", -15.05, -25.4, "west"),
        ("heritage", 0.4, -25.25, "south"),
        ("ai_lab", 30.65, -28.4, "east"),
    ]
    sample_mats = [mats["wood_pbr"], mats["plaster_pbr"], mats["etched_brass"], mats["glass"]]
    for name, x, z, side in samples:
        for idx, mat in enumerate(sample_mats, start=1):
            if side == "south":
                pos = [x - 1.5 + idx * 0.55, 1.04, z - 1.95]
                size = [0.36, 0.036, 0.24]
                yaw = 0
            else:
                sign = -1 if side == "west" else 1
                pos = [x, 1.04, z - 1.12 + idx * 0.48]
                size = [0.24, 0.036, 0.34]
                yaw = 0
            add_box(f"V51_{name}_threshold_material_sample_{idx:02d}", pos, size, mat, collection, bevel=0.004, yaw=yaw, shadow=False)


def add_v51_light_balance():
    lights = v42.v34.get_named_collection("render-only lighting")
    specs = [
        ("v51_north_threshold_readability_fill", [0, 6.6, 43.5], [0, 1.2, 43.5], 150, 10.0),
        ("v51_regions_threshold_readability_fill", [18, 6.2, 8.0], [24, 1.2, 8.0], 95, 8.0),
        ("v51_south_threshold_readability_fill", [2, 6.4, -25.0], [0, 1.2, -25.0], 135, 10.0),
    ]
    for suffix, pos, target, energy, size in specs:
        add_area_light(f"V51_render_{suffix}", pos, target, energy, size, lights)


def write_external_asset_record():
    V51_ASSET_DIR.mkdir(parents=True, exist_ok=True)
    source_polyhaven = ROOT / "public" / "assets" / "textures" / "gallery" / "v50" / "polyhaven"
    if not source_polyhaven.exists():
        source_polyhaven = ROOT / "public" / "assets" / "textures" / "gallery" / "v49" / "polyhaven"
    target_polyhaven = V51_ASSET_DIR / "polyhaven"
    if source_polyhaven.exists() and not target_polyhaven.exists():
        shutil.copytree(source_polyhaven, target_polyhaven)

    V51_ASSET_RECORD.write_text(
        """# Cloud Shadow Gallery V51 External Assets

Accessed: 2026-06-13

V51 is a six-zone threshold readability and material-detail pass on V50. No complete external museum/gallery model is imported. New threshold cards, wall-mounted zone numerals, material sample strips, and floor decision lines are procedural Blender geometry.

## License Evidence

Poly Haven license page: https://polyhaven.com/license

V51 reuses the controlled Poly Haven CC0 PBR material archive already documented in V33/V47/V48/V49/V50 records. These materials are CC0 and commercially usable.

## Assets

| Asset | Source | Local files | License | V51 use |
| --- | --- | --- | --- | --- |
| wood_floor | https://polyhaven.com/a/wood_floor | `polyhaven/wood_floor` | CC0 | Threshold fins, sample strips, and refined wood accents. |
| grey_tiles | https://polyhaven.com/a/grey_tiles | `polyhaven/grey_tiles` | CC0 | Existing honed stone floor context and route fields. |
| plastered_wall_04 | https://polyhaven.com/a/plastered_wall_04 | `polyhaven/plastered_wall_04` | CC0 | Threshold backplates and wall-mounted readability planes. |
| marble_01 | https://polyhaven.com/a/marble_01 | `polyhaven/marble_01` | CC0 | Existing threshold stones and directory island tops. |

## Dynamic Content Boundary

V51 adds only physical wayfinding, route marks, and material-detail carriers. Images, video, and long text remain backend-driven through `ANCHOR_` nodes and runtime exhibit loading.
""",
        encoding="utf-8",
    )
    debug_log(f"V51 wrote external asset record: {V51_ASSET_RECORD}")


def add_v51_threshold_layer():
    mats = build_v51_mats()
    collection = create_collection("V51 six zone threshold readability and material detail layer")
    remove_inherited_threshold_labels()
    add_six_zone_threshold_readability(mats, collection)
    add_threshold_material_samples(mats, collection)
    add_v51_light_balance()
    write_external_asset_record()


def enforce_hidden_runtime_protocol_proxies():
    v50.enforce_hidden_runtime_protocol_proxies()


def hide_overhead_for_roofcut():
    original = v50.hide_overhead_for_roofcut()
    for obj in bpy.data.objects:
        lower = obj.name.lower()
        if obj.type != "MESH":
            continue
        if "v51_render" in lower:
            original.setdefault(obj.name, obj.hide_render)
            obj.hide_render = True
    return original


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    enforce_hidden_runtime_protocol_proxies()
    cameras = {
        "roofcut": v37.add_render_camera("V51_camera_roofcut_six_zone_thresholds", [0, 118, 0], [0, 0, 0], ortho=154),
        "entry": v37.add_render_camera("V51_camera_entry_spine_threshold_readability", [0, 1.72, 63.0], [0, 3.40, 24.0], lens=24),
        "forum": v37.add_render_camera("V51_camera_forum_and_route_thresholds", [-6.2, 1.90, 21.0], [0, 3.00, -9.5], lens=25),
        "section": v37.add_render_camera("V51_camera_origin_craft_threshold_detail", [-8.4, 1.88, 50.2], [20.0, 3.10, 39.5], lens=23),
        "route": v37.add_render_camera("V51_camera_six_zone_route_decisions", [0.0, 1.88, 31.5], [5.0, 2.78, -30.0], lens=23),
        "detail": v37.add_render_camera("V51_camera_threshold_material_sample_detail", [18.5, 1.78, 46.2], [22.4, 2.85, 43.5], lens=34),
    }

    original = v42.hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    original.update(v42.hide_objects_for_roofcut(["v51_render", "v51_camera"]))
    overhead_original = hide_overhead_for_roofcut()
    for name, hide_render in overhead_original.items():
        original.setdefault(name, hide_render)
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v51-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        v42.restore_hide_render(original)

    for key in ("entry", "forum", "section", "route", "detail"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v51-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    DEBUG_LOG_PATH.write_text("", encoding="utf-8")
    debug_log("V51 open V50 source blend")
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    debug_log("V51 rename scene")
    v28.rename_scene_version(previous="V50", current="V51")
    debug_log("V51 apply open-hours render baseline")
    v30.set_open_hours_render_settings()
    debug_log("V51 add six-zone threshold readability and material-detail layer")
    add_v51_threshold_layer()
    enforce_hidden_runtime_protocol_proxies()
    if render:
        debug_log("V51 render shots")
        render_shots()
    debug_log("V51 build scene done")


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
    print("V51 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v51-full-gallery-entry.png'}")


if __name__ == "__main__":
    main()
