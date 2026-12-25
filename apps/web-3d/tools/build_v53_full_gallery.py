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
import build_v52_full_gallery as v52


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v52-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v53-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v53-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"
DEBUG_LOG_PATH = SHOT_DIR / "v53-build-debug.log"
V53_ASSET_DIR = ROOT / "public" / "assets" / "textures" / "gallery" / "v53"
V53_ASSET_RECORD = V53_ASSET_DIR / "EXTERNAL_ASSETS.md"

PROTECTED_PREFIXES = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")
FORUM_SEATING_VISIBLE_TOKENS = (
    "forum_setback_perimeter_bench_row",
    "forum_setback_west_rear_bench_row",
    "forum_setback_east_rear_bench_row",
    "forum_west_setback_seat_back_shadow_gap",
    "forum_east_setback_seat_back_shadow_gap",
    "forum_setback_west_crescent_seat",
    "forum_setback_east_crescent_seat",
    "forum_sidecrescent",
    "forum_curved_walnut_bench",
    "forum_black_bench_shadow_base",
    "forum_curved_low_walnut_backrest",
    "forum_backrest_black_reveal",
    "forum_bench_black_steel_floor_anchor",
    "forum_bench_brass_row_number_tick",
    "forum_bench_walnut_endgrain_line",
    "forum_bench_brass_wear_line",
    "forum_backrest_warm_seat_marker",
    "forum_low_black_acoustic_plinth",
    "forum_plinth_brass_vertical_reference",
    "forum_seat_edge_warm_step_light",
    "forum_row_",
)
FORUM_SEATING_COLLISION_TOKENS = (
    "forum_west_recessed_perimeter_bench_proxy",
    "forum_east_recessed_perimeter_bench_proxy",
    "forum_west_rear_setback_seating_proxy",
    "forum_east_rear_setback_seating_proxy",
    "forum_setback_west_seating_proxy",
    "forum_setback_east_seating_proxy",
)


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


def add_cylinder(name, pos, radius, height, material, vertices=48, bevel=0.0, collection=None):
    return v42.add_cylinder(name, pos, radius, height, material, vertices=vertices, bevel=bevel, collection=collection)


def add_label(name, text, pos, size, material, yaw=0.0, collection=None, align="CENTER"):
    return v48.add_label(name, text, pos, size, material, yaw=yaw, collection=collection, align=align)


def add_area_light(name, pos, target, energy, size, collection):
    return v48.add_area_light(name, pos, target, energy, size, collection)


def assign(obj, material):
    if hasattr(obj.data, "materials"):
        obj.data.materials.clear()
        obj.data.materials.append(material)
    return obj


def remove_object_and_orphan_data(obj):
    data = obj.data if hasattr(obj, "data") else None
    bpy.data.objects.remove(obj, do_unlink=True)
    if data and getattr(data, "users", 0) == 0:
        for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.lights):
            try:
                if data.name in datablocks:
                    datablocks.remove(data)
                    break
            except TypeError:
                pass
    return True


def remove_forum_seating_and_collision_proxies():
    removed_visible = []
    removed_collision = []
    for obj in list(bpy.data.objects):
        lower = obj.name.lower()
        if obj.name.startswith(PROTECTED_PREFIXES):
            continue
        if "forum" not in lower:
            continue
        if any(token in lower for token in FORUM_SEATING_VISIBLE_TOKENS) or (
            "setback" in lower and any(token in lower for token in ("bench", "seat", "backrest"))
        ):
            removed_visible.append(obj.name)
            remove_object_and_orphan_data(obj)

    for obj in list(bpy.data.objects):
        lower = obj.name.lower()
        if not obj.name.startswith("COLLISION_") or "forum" not in lower:
            continue
        if any(token in lower for token in FORUM_SEATING_COLLISION_TOKENS) or (
            any(token in lower for token in ("bench", "seat", "seating", "setback"))
            and "proxy" in lower
        ):
            removed_collision.append(obj.name)
            remove_object_and_orphan_data(obj)

    debug_log(
        "V53 removed central forum seating after user review: "
        f"{len(removed_visible)} visible pieces; {len(removed_collision)} collision proxies"
    )
    if removed_visible:
        debug_log("V53 removed forum seating visible names: " + ", ".join(sorted(removed_visible)))
    if removed_collision:
        debug_log("V53 removed forum seating collision names: " + ", ".join(sorted(removed_collision)))
    return removed_visible, removed_collision


def build_v53_mats():
    def by(*tokens):
        return material_by_tokens(*tokens, required=False)

    return {
        "stone": by("polyhaven", "grey_tiles") or by("honed", "stone") or mat_once("V53 fallback honed grey stone", (0.58, 0.57, 0.53, 1), roughness=0.86),
        "plaster": by("polyhaven", "plastered_wall_04") or by("warm", "ivory", "plaster") or mat_once("V53 fallback warm plaster", (0.88, 0.84, 0.76, 1), roughness=0.90),
        "wood": by("polyhaven", "wood_floor") or by("walnut") or mat_once("V53 fallback deep walnut", (0.21, 0.12, 0.065, 1), roughness=0.64),
        "marble": by("polyhaven", "marble_01") or by("marble") or mat_once("V53 fallback honed marble", (0.72, 0.69, 0.62, 1), roughness=0.72),
        "black": by("satin", "black", "steel") or by("black_steel") or mat_once("V53 satin black steel", (0.014, 0.014, 0.013, 1), roughness=0.58, metallic=0.42),
        "shadow": by("drawer", "reveal", "shadow") or by("black", "recessed") or mat_once("V53 deep exhibit reveal shadow", (0.018, 0.016, 0.014, 1), roughness=0.90),
        "brass": by("brushed", "brass") or by("brass", "fine") or mat_once("V53 softly brushed brass exhibit hardware", (0.50, 0.39, 0.20, 1), roughness=0.74, metallic=0.34),
        "glass": by("low", "iron", "glass") or by("case_glass") or mat_once("V53 low iron case glass", (0.82, 0.95, 0.90, 0.20), roughness=0.12, alpha=0.20),
        "frosted": by("frosted", "glass") or mat_once("V53 frosted replaceable exhibit carrier glass", (0.80, 0.91, 0.86, 0.27), roughness=0.30, alpha=0.27),
        "screen": by("translucent", "shadow", "screen") or mat_once("V53 translucent shadow screen warm vellum", (0.93, 0.82, 0.60, 0.45), roughness=0.72, alpha=0.45, emission=(0.55, 0.34, 0.15, 1), emission_strength=0.18),
        "paper": by("archive", "warm", "paper") or mat_once("V53 warm archive paper insert", (0.80, 0.72, 0.58, 1), roughness=0.88),
        "linen": by("linen", "case", "pad") or mat_once("V53 warm linen exhibit pad", (0.70, 0.64, 0.53, 1), roughness=0.88),
        "warm_light": by("moderated", "warm", "museum", "wall", "wash") or mat_once("V53 warm exhibit task light lens", (1.0, 0.84, 0.56, 0.36), roughness=0.44, alpha=0.36, emission=(0.86, 0.52, 0.25, 1), emission_strength=0.52),
        "cyan": by("restrained", "blue", "green") or mat_once("V53 restrained cyan restoration status edge", (0.030, 0.23, 0.27, 0.30), roughness=0.42, alpha=0.30, emission=(0.020, 0.15, 0.18, 1), emission_strength=0.26),
        "ink": mat_once("V53 matte black shadow puppet exhibit fragments", (0.026, 0.021, 0.018, 1), roughness=0.88),
        "transparent_proxy": mat_once("V53 transparent runtime proxy material", (0.0, 0.0, 0.0, 0.0), roughness=1.0, alpha=0.0),
    }


def add_collision_box(name, pos, size, mats, collection):
    obj = add_box(name, pos, size, mats["transparent_proxy"], collection, bevel=0.0, shadow=False)
    obj.hide_render = True
    obj.hide_viewport = False
    obj["collisionType"] = "box"
    obj["runtimeRole"] = "protocolProxyHiddenByFrontend"
    obj["renderVisibility"] = "hiddenInBlenderPreviewAndRuntime"
    obj["V53Role"] = "runtimeCollisionProxyHiddenByFrontend"
    if hasattr(obj, "visible_camera"):
        obj.visible_camera = False
    if hasattr(obj, "visible_shadow"):
        obj.visible_shadow = False
    return obj


def add_nav_node(name, pos, yaw, pitch=-0.045, nav_type="zoneExhibitPause"):
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_type = "PLAIN_AXES"
    empty.empty_display_size = 0.35
    empty.location = base.three_loc(pos)
    empty.rotation_euler[2] = yaw
    empty["yaw"] = yaw
    empty["pitch"] = pitch
    empty["navType"] = nav_type
    empty["V53Role"] = "sixZoneInteriorExhibitPause"
    bpy.context.scene.collection.objects.link(empty)
    return empty


def add_low_vitrine(prefix, x, z, yaw, label, mats, collection, size=(4.2, 1.15, 1.55)):
    sx, sy, sz = size
    add_box(f"{prefix}_black_steel_shadow_plinth", [x, 0.42, z], [sx, 0.34, sz], mats["black"], collection, bevel=0.014, yaw=yaw)
    add_box(f"{prefix}_honed_stone_case_deck", [x, 0.72, z], [sx + 0.18, 0.16, sz + 0.18], mats["marble"], collection, bevel=0.014, yaw=yaw)
    add_box(f"{prefix}_warm_linen_artifact_pad", [x, 0.91, z], [sx - 0.44, 0.035, sz - 0.34], mats["linen"], collection, bevel=0.006, yaw=yaw, shadow=False)
    add_box(f"{prefix}_low_iron_glass_hood", [x, 1.24, z], [sx - 0.24, 0.68, sz - 0.24], mats["glass"], collection, bevel=0.010, yaw=yaw, shadow=False)
    add_box(f"{prefix}_front_black_silicone_gasket", [x, 1.01, z - sz * 0.47], [sx - 0.36, 0.045, 0.038], mats["shadow"], collection, bevel=0.001, yaw=yaw)
    add_box(f"{prefix}_rear_black_silicone_gasket", [x, 1.01, z + sz * 0.47], [sx - 0.36, 0.045, 0.038], mats["shadow"], collection, bevel=0.001, yaw=yaw)
    add_box(f"{prefix}_tiny_brass_case_lock", [x + sx * 0.38, 0.92, z - sz * 0.50], [0.15, 0.10, 0.028], mats["brass"], collection, bevel=0.001, yaw=yaw)
    add_label(f"{prefix}_replaceable_short_label", label, [x, 0.83, z - sz * 0.60], 0.075, mats["brass"], yaw=yaw, collection=collection)
    add_collision_box(f"COLLISION_{prefix}_proxy", [x, 0.86, z], [sx + 0.44, 1.72, sz + 0.44], mats, collection)


def add_artifact_fragments(prefix, x, z, yaw, mats, collection, count=4):
    for idx in range(count):
        offset = (idx - (count - 1) * 0.5) * 0.54
        px = x + math.cos(yaw) * offset
        pz = z - math.sin(yaw) * offset
        add_box(f"{prefix}_linen_micro_mount_{idx + 1:02d}", [px, 1.03, pz], [0.34, 0.025, 0.20], mats["paper"], collection, bevel=0.003, yaw=yaw, shadow=False)
        add_box(f"{prefix}_matte_shadow_fragment_body_{idx + 1:02d}", [px, 1.10, pz], [0.13, 0.032, 0.21], mats["ink"], collection, bevel=0.002, yaw=yaw, shadow=False)
        add_box(f"{prefix}_brass_support_pin_{idx + 1:02d}", [px + 0.095, 1.17, pz - 0.035], [0.020, 0.14, 0.020], mats["brass"], collection, bevel=0.001, yaw=yaw)


def add_wall_carrier(prefix, x, z, side, label, mats, collection, length=6.4, height=2.5):
    sign = -1 if side == "west" else 1
    yaw = math.pi / 2 if side == "west" else -math.pi / 2
    add_box(f"{prefix}_black_steel_wallcase_frame", [x, 2.56, z], [0.16, height + 0.46, length], mats["black"], collection, bevel=0.010)
    add_box(f"{prefix}_warm_plaster_recess_back", [x - sign * 0.038, 2.54, z], [0.050, height, length - 0.42], mats["plaster"], collection, bevel=0.006, shadow=False)
    add_box(f"{prefix}_replaceable_frosted_content_plane", [x - sign * 0.076, 2.58, z], [0.040, height - 0.22, length - 0.70], mats["frosted"], collection, bevel=0.004, shadow=False)
    add_box(f"{prefix}_top_warm_task_light_slot", [x - sign * 0.100, 3.98, z], [0.030, 0.045, length - 0.86], mats["warm_light"], collection, bevel=0.001, shadow=False)
    add_box(f"{prefix}_bottom_walnut_label_rail", [x - sign * 0.085, 1.18, z], [0.12, 0.20, length - 0.76], mats["wood"], collection, bevel=0.006)
    for idx, oz in enumerate([-length * 0.32, 0, length * 0.32], start=1):
        add_box(f"{prefix}_brass_locator_pin_{idx:02d}", [x - sign * 0.118, 3.35, z + oz], [0.025, 0.075, 0.075], mats["brass"], collection, bevel=0.001)
    add_label(f"{prefix}_short_zone_carrier_label", label, [x - sign * 0.130, 1.42, z], 0.088, mats["brass"], yaw=yaw, collection=collection)


def add_table_task_light(prefix, x, z, yaw, mats, collection):
    add_box(f"{prefix}_black_track_bridge", [x, 3.55, z], [3.2, 0.045, 0.055], mats["black"], collection, bevel=0.002, yaw=yaw)
    for idx, offset in enumerate([-1.1, 1.1], start=1):
        px = x + math.cos(yaw) * offset
        pz = z - math.sin(yaw) * offset
        add_cylinder(f"{prefix}_warm_pinspot_lens_{idx:02d}", [px, 3.36, pz - 0.28], 0.080, 0.032, mats["warm_light"], vertices=28, bevel=0.002, collection=collection)
        add_box(f"{prefix}_black_pinspot_yoke_{idx:02d}", [px, 3.45, pz - 0.20], [0.22, 0.040, 0.040], mats["black"], collection, bevel=0.002, yaw=yaw)


def add_origin_archive_zone(mats, collection):
    add_wall_carrier("V53_origin_west_archive_timeline_wall", -78.0, 30.5, "west", "ORIGIN ARCHIVE", mats, collection, length=9.2)
    add_low_vitrine("V53_origin_center_genealogy_vitrine", -55.8, 31.8, 0.0, "PUPPET SOURCE", mats, collection, size=(5.2, 1.15, 1.7))
    add_artifact_fragments("V53_origin_center_genealogy_vitrine", -55.8, 31.8, 0.0, mats, collection, count=5)
    for idx, z in enumerate([22.8, 25.0, 27.2], start=1):
        add_box(f"V53_origin_archive_drawer_bank_{idx:02d}_walnut_body", [-64.5, 0.82, z], [3.6, 0.42, 0.78], mats["wood"], collection, bevel=0.012)
        add_box(f"V53_origin_archive_drawer_bank_{idx:02d}_brass_pull", [-64.5, 1.06, z - 0.36], [2.7, 0.030, 0.040], mats["brass"], collection, bevel=0.001)
    add_nav_node("NAV_V53_origin_archive_table_pause", [-56.0, 1.62, 35.0], -0.56)


def add_craft_atelier_zone(mats, collection):
    add_wall_carrier("V53_craft_east_tool_wall_carrier", 79.5, 43.2, "east", "CRAFT TOOLS", mats, collection, length=8.6)
    add_low_vitrine("V53_craft_material_process_table", 52.0, 42.4, 0.0, "CUT / DYE / JOIN", mats, collection, size=(5.6, 1.15, 1.8))
    add_artifact_fragments("V53_craft_material_process_table", 52.0, 42.4, 0.0, mats, collection, count=5)
    add_table_task_light("V53_craft_process_table", 52.0, 42.4, 0.0, mats, collection)
    for idx, x in enumerate([47.7, 49.0, 50.3, 53.7, 55.0, 56.3], start=1):
        add_box(f"V53_craft_hanging_tool_shadow_silhouette_{idx:02d}", [x, 2.15, 52.4], [0.11, 0.90, 0.040], mats["ink"], collection, bevel=0.002)
        add_box(f"V53_craft_hanging_tool_brass_hook_{idx:02d}", [x, 2.70, 52.38], [0.060, 0.080, 0.030], mats["brass"], collection, bevel=0.001)
    add_nav_node("NAV_V53_craft_atelier_process_pause", [52.0, 1.62, 38.5], 0.18)


def add_regions_map_zone(mats, collection):
    add_wall_carrier("V53_regions_east_school_wallcase", 82.0, 6.0, "east", "REGIONAL SCHOOLS", mats, collection, length=8.8)
    add_low_vitrine("V53_regions_topographic_shadow_map_table", 62.5, 7.2, math.pi / 2, "ROUTE MAP", mats, collection, size=(5.8, 1.15, 2.0))
    for idx, (sx, sz, ex, ez) in enumerate([(60.2, 7.2, 64.8, 7.2), (62.5, 5.8, 66.0, 8.8), (59.4, 8.8, 63.0, 5.9)], start=1):
        dx = ex - sx
        dz = ez - sz
        length = math.hypot(dx, dz)
        yaw = -math.atan2(dz, dx)
        add_box(f"V53_regions_map_brass_route_trace_{idx:02d}", [(sx + ex) * 0.5, 1.10, (sz + ez) * 0.5], [length, 0.018, 0.040], mats["brass"], collection, bevel=0.001, yaw=yaw, shadow=False)
    for idx, z in enumerate([0.5, 3.2, 11.0, 13.7], start=1):
        add_box(f"V53_regions_school_sample_lightbox_{idx:02d}", [70.4, 2.48, z], [0.08, 1.30, 1.18], mats["screen"], collection, bevel=0.006, shadow=False)
        add_box(f"V53_regions_school_sample_black_frame_{idx:02d}", [70.36, 2.48, z], [0.12, 1.50, 1.38], mats["black"], collection, bevel=0.004)
    add_nav_node("NAV_V53_regions_map_table_pause", [61.2, 1.62, 12.0], -0.34)


def add_characters_lineage_zone(mats, collection):
    add_wall_carrier("V53_characters_west_lineage_wall_carrier", -78.0, -39.0, "west", "CHARACTER LINEAGE", mats, collection, length=10.0)
    for idx, x in enumerate([-60.5, -56.5, -52.5, -48.5, -44.5], start=1):
        add_box(f"V53_characters_shadow_puppet_figure_case_{idx:02d}_black_plinth", [x, 0.54, -40.2], [1.25, 0.42, 0.92], mats["black"], collection, bevel=0.010)
        add_box(f"V53_characters_shadow_puppet_figure_case_{idx:02d}_frosted_back", [x, 1.85, -40.46], [1.04, 2.20, 0.050], mats["frosted"], collection, bevel=0.004, shadow=False)
        add_box(f"V53_characters_shadow_puppet_figure_case_{idx:02d}_ink_body", [x, 1.78, -40.52], [0.22, 1.15, 0.040], mats["ink"], collection, bevel=0.004, shadow=False)
        add_box(f"V53_characters_shadow_puppet_figure_case_{idx:02d}_ink_head", [x, 2.50, -40.52], [0.18, 0.18, 0.040], mats["ink"], collection, bevel=0.004, shadow=False)
        add_box(f"V53_characters_shadow_puppet_figure_case_{idx:02d}_brass_rod", [x + 0.32, 1.82, -40.50], [0.026, 1.65, 0.026], mats["brass"], collection, bevel=0.001)
        add_collision_box(f"COLLISION_V53_characters_figure_case_{idx:02d}_proxy", [x, 1.05, -40.2], [1.55, 2.10, 1.20], mats, collection)
    add_nav_node("NAV_V53_characters_lineage_wall_pause", [-55.0, 1.62, -34.8], -0.10)


def add_heritage_archive_zone(mats, collection):
    add_wall_carrier("V53_heritage_oral_history_archive_wall", 34.0, -45.0, "east", "HERITAGE ARCHIVE", mats, collection, length=9.4)
    add_low_vitrine("V53_heritage_intangible_archive_table", 14.4, -45.8, 0.0, "FIELD RECORDS", mats, collection, size=(5.4, 1.15, 1.75))
    add_artifact_fragments("V53_heritage_intangible_archive_table", 14.4, -45.8, 0.0, mats, collection, count=4)
    for idx, x in enumerate([7.5, 10.0, 18.8, 21.3], start=1):
        add_box(f"V53_heritage_listening_pod_{idx:02d}_black_base", [x, 0.46, -52.6], [1.20, 0.32, 0.86], mats["black"], collection, bevel=0.010)
        add_box(f"V53_heritage_listening_pod_{idx:02d}_frosted_memory_screen", [x, 1.72, -52.82], [0.90, 1.82, 0.050], mats["screen"], collection, bevel=0.006, shadow=False)
        add_box(f"V53_heritage_listening_pod_{idx:02d}_warm_caption_rail", [x, 0.96, -52.88], [0.72, 0.060, 0.034], mats["warm_light"], collection, bevel=0.001, shadow=False)
        add_collision_box(f"COLLISION_V53_heritage_listening_pod_{idx:02d}_proxy", [x, 1.02, -52.6], [1.45, 2.04, 1.12], mats, collection)
    add_nav_node("NAV_V53_heritage_oral_archive_pause", [14.5, 1.62, -41.4], -0.16)


def add_ai_restoration_zone(mats, collection):
    add_wall_carrier("V53_ai_lab_restoration_ethics_wall", 86.0, -43.0, "east", "AI RESTORATION", mats, collection, length=8.8)
    for idx, (x, z) in enumerate([(58.5, -41.8), (66.0, -44.6), (73.5, -41.8)], start=1):
        prefix = f"V53_ai_lab_restoration_workstation_{idx:02d}"
        add_box(f"{prefix}_black_steel_underframe", [x, 0.54, z], [3.1, 0.38, 1.40], mats["black"], collection, bevel=0.012)
        add_box(f"{prefix}_honed_stone_scanner_bed", [x, 0.86, z], [3.32, 0.18, 1.54], mats["marble"], collection, bevel=0.014)
        add_box(f"{prefix}_frosted_scanner_glass", [x, 1.06, z], [2.62, 0.042, 0.98], mats["frosted"], collection, bevel=0.004, shadow=False)
        add_box(f"{prefix}_restrained_cyan_status_edge", [x, 1.10, z - 0.58], [2.28, 0.032, 0.035], mats["cyan"], collection, bevel=0.001, shadow=False)
        add_box(f"{prefix}_upright_review_screen", [x + 1.24, 1.95, z + 0.62], [0.070, 1.42, 0.92], mats["screen"], collection, bevel=0.006, shadow=False)
        add_collision_box(f"COLLISION_{prefix}_proxy", [x, 0.92, z], [3.60, 1.84, 1.88], mats, collection)
    add_nav_node("NAV_V53_ai_lab_restoration_workbench_pause", [65.8, 1.62, -38.2], 0.22)


def add_v53_zone_light_balance(mats):
    lights = v42.v34.get_named_collection("render-only lighting")
    specs = [
        ("v53_origin_archive_even_case_fill", [-58, 5.8, 32.0], [-58, 1.1, 32.0], 110, 9.0),
        ("v53_craft_atelier_task_fill", [52, 5.8, 42.0], [52, 1.0, 42.0], 115, 8.0),
        ("v53_regions_map_readability_fill", [62, 5.6, 8.0], [62, 1.0, 8.0], 108, 8.0),
        ("v53_characters_lineage_case_fill", [-55, 5.4, -39.0], [-55, 1.4, -39.0], 118, 8.0),
        ("v53_heritage_archive_warm_fill", [14, 5.6, -46.0], [14, 1.0, -46.0], 112, 8.0),
        ("v53_ai_lab_restrained_cool_fill", [66, 5.6, -43.0], [66, 1.0, -43.0], 88, 8.0),
    ]
    for suffix, pos, target, energy, size in specs:
        add_area_light(f"V53_render_{suffix}", pos, target, energy, size, lights)


def add_v53_six_zone_exhibit_layer():
    mats = build_v53_mats()
    collection = create_collection("V53 six zone interior exhibit systems and pause points layer")
    add_origin_archive_zone(mats, collection)
    add_craft_atelier_zone(mats, collection)
    add_regions_map_zone(mats, collection)
    add_characters_lineage_zone(mats, collection)
    add_heritage_archive_zone(mats, collection)
    add_ai_restoration_zone(mats, collection)
    add_v53_zone_light_balance(mats)
    write_external_asset_record()
    debug_log("V53 added six-zone interior exhibit systems and pause points")


def write_external_asset_record():
    V53_ASSET_DIR.mkdir(parents=True, exist_ok=True)
    source_polyhaven = ROOT / "public" / "assets" / "textures" / "gallery" / "v52" / "polyhaven"
    target_polyhaven = V53_ASSET_DIR / "polyhaven"
    if source_polyhaven.exists() and not target_polyhaven.exists():
        shutil.copytree(source_polyhaven, target_polyhaven)

    V53_ASSET_RECORD.write_text(
        """# Cloud Shadow Gallery V53 External Assets

Accessed: 2026-06-13

V53 is a six-zone interior exhibit-system pass on V52. It also removes the central forum/theater seating and related collision proxies after user review, leaving the forum as a cleaner standing/pausing shadow-theater space. No complete external museum/gallery model is imported. The new archive desks, craft workbench, regional map table, lineage figure cases, heritage listening pods, AI restoration workstations, wall carriers, labels, and task lights are procedural Blender geometry.

## License Evidence

Poly Haven license page: https://polyhaven.com/license

V53 reuses the controlled Poly Haven CC0 PBR material archive already documented in V33/V47/V48/V49/V50/V51/V52 records. Poly Haven assets are CC0 and commercially usable.

## Assets

| Asset | Source | Local files | License | V53 use |
| --- | --- | --- | --- | --- |
| wood_floor | https://polyhaven.com/a/wood_floor | `polyhaven/wood_floor` | CC0 | Exhibit tables, drawer banks, case rails, workbench accents, and zone furniture. |
| grey_tiles | https://polyhaven.com/a/grey_tiles | `polyhaven/grey_tiles` | CC0 | Existing gallery floor and stone context around new exhibit islands. |
| plastered_wall_04 | https://polyhaven.com/a/plastered_wall_04 | `polyhaven/plastered_wall_04` | CC0 | Wall carriers, recessed exhibit backs, and neutral gallery planes. |
| marble_01 | https://polyhaven.com/a/marble_01 | `polyhaven/marble_01` | CC0 | Vitrine tops, map table decks, scanner beds, and archive table surfaces. |

## Dynamic Content Boundary

V53 adds only physical exhibit carriers, labels, placeholder artifacts, route pause nodes, and collision proxies. Images, video, and long text remain backend-driven through `ANCHOR_` nodes and runtime exhibit loading.
""",
        encoding="utf-8",
    )
    debug_log(f"V53 wrote external asset record: {V53_ASSET_RECORD}")


def enforce_hidden_runtime_protocol_proxies():
    v52.enforce_hidden_runtime_protocol_proxies()
    mats = build_v53_mats()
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
    original = v52.hide_overhead_for_roofcut()
    for obj in bpy.data.objects:
        lower = obj.name.lower()
        if obj.type == "LIGHT":
            original.setdefault(obj.name, obj.hide_render)
            obj.hide_render = True
            continue
        if obj.type != "MESH":
            continue
        if any(token in lower for token in ("v53_render", "v53_camera", "v53_craft_process_table_black_track_bridge")):
            original.setdefault(obj.name, obj.hide_render)
            obj.hide_render = True
    return original


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    enforce_hidden_runtime_protocol_proxies()
    cameras = {
        "roofcut": v37.add_render_camera("V53_camera_roofcut_six_zone_exhibit_systems", [0, 118, 0], [0, 0, 0], ortho=154),
        "entry": v37.add_render_camera("V53_camera_entry_axis_with_exhibit_depth", [0, 1.72, 63.0], [0, 3.75, 22.0], lens=24),
        "forum": v37.add_render_camera("V53_camera_forum_with_side_exhibit_context", [-6.6, 1.90, 23.0], [0, 3.20, -9.5], lens=25),
        "section": v37.add_render_camera("V53_camera_craft_regions_exhibit_systems", [37.0, 1.88, 50.0], [68.0, 2.75, 15.0], lens=23),
        "route": v37.add_render_camera("V53_camera_six_zone_route_and_pause_points", [0.0, 1.88, 31.5], [5.0, 2.90, -30.0], lens=23),
        "detail": v37.add_render_camera("V53_camera_craft_workbench_hardware_detail", [48.6, 1.58, 45.0], [52.0, 1.22, 42.2], lens=35),
    }

    original = v42.hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    original.update(v42.hide_objects_for_roofcut(["v53_render", "v53_camera"]))
    overhead_original = hide_overhead_for_roofcut()
    for name, hide_render in overhead_original.items():
        original.setdefault(name, hide_render)
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v53-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        v42.restore_hide_render(original)

    for key in ("entry", "forum", "section", "route", "detail"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v53-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    DEBUG_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    DEBUG_LOG_PATH.write_text("", encoding="utf-8")
    debug_log("V53 open V52 source blend")
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    debug_log("V53 rename scene")
    v28.rename_scene_version(previous="V52", current="V53")
    debug_log("V53 remove forum seating and related collision proxies")
    remove_forum_seating_and_collision_proxies()
    debug_log("V53 apply open-hours render baseline")
    v30.set_open_hours_render_settings()
    debug_log("V53 add six-zone interior exhibit systems")
    add_v53_six_zone_exhibit_layer()
    enforce_hidden_runtime_protocol_proxies()
    if render:
        debug_log("V53 render shots")
        render_shots()
    debug_log("V53 build scene done")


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
    print("V53 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v53-full-gallery-entry.png'}")


if __name__ == "__main__":
    main()
