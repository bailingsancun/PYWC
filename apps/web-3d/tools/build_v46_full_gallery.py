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
import build_v37_full_gallery as v37
import build_v42_full_gallery as v42
import build_v45_full_gallery as v45


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v45-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v46-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v46-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"
DEBUG_LOG_PATH = SHOT_DIR / "v46-build-debug.log"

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
    return v45.mat_once(name, color, roughness, metallic, alpha, emission, emission_strength)


def material_by_tokens(*tokens, required=True):
    return v45.material_by_tokens(*tokens, required=required)


def add_box(name, pos, size, material, collection, bevel=0.0, yaw=0.0, shadow=True):
    return v45.add_box(name, pos, size, material, collection, bevel=bevel, yaw=yaw, shadow=shadow)


def add_cylinder(name, pos, radius, height, material, vertices=48, bevel=0.0, collection=None):
    return v45.add_cylinder(name, pos, radius, height, material, vertices=vertices, bevel=bevel, collection=collection)


def add_area_light(name, pos, target, energy, size, collection):
    return v45.add_area_light(name, pos, target, energy, size, collection)


def assign(obj, material):
    if hasattr(obj.data, "materials"):
        obj.data.materials.clear()
        obj.data.materials.append(material)
    return obj


def safe_remove_object(obj):
    if obj.name.startswith(PROTECTED_PREFIXES):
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
    return obj.location.x, obj.location.z, -obj.location.y


def in_entry_corridor(obj, z_min=9.5, z_max=66.0, x_abs=13.0, y_min=-0.2, y_max=6.8):
    x, y, z = three_position(obj)
    return abs(x) <= x_abs and y_min <= y <= y_max and z_min <= z <= z_max


def build_v46_mats():
    mats = {
        "ceiling": mat_once("V46 continuous sealed warm graphite interior ceiling", (0.038, 0.035, 0.030, 1), roughness=0.90),
        "ceiling_panel": mat_once("V46 muted graphite recessed ceiling service field", (0.112, 0.104, 0.086, 1), roughness=0.84),
        "shadow": material_by_tokens("black recessed architectural reveal", required=False)
        or mat_once("V46 soft black architectural reveal", (0.012, 0.011, 0.010, 1), roughness=0.86),
        "wood": material_by_tokens("polyhaven", "wood_floor", required=False)
        or material_by_tokens("smoked walnut", required=False)
        or mat_once("V46 muted dark walnut trim", (0.26, 0.15, 0.085, 1), roughness=0.64),
        "brass": material_by_tokens("brushed brass", required=False)
        or mat_once("V46 muted brushed brass", (0.70, 0.55, 0.30, 1), roughness=0.45, metallic=0.65),
        "dim_axis_brass": mat_once(
            "V46 non luminous muted brass floor axis",
            (0.46, 0.32, 0.16, 1),
            roughness=0.78,
            metallic=0.34,
        ),
        "muted_wash": mat_once(
            "V46 muted warm corridor diffuser",
            (0.66, 0.54, 0.40, 0.30),
            roughness=0.48,
            alpha=0.30,
            emission=(0.82, 0.46, 0.22, 1),
            emission_strength=0.20,
        ),
        "lantern_diffuser": mat_once(
            "V46 muted square lantern diffuser",
            (0.72, 0.62, 0.48, 0.34),
            roughness=0.56,
            alpha=0.34,
            emission=(0.78, 0.46, 0.24, 1),
            emission_strength=0.24,
        ),
        "floor_dim": mat_once(
            "V46 low warm floor guide glow",
            (0.64, 0.40, 0.22, 0.28),
            roughness=0.40,
            alpha=0.28,
            emission=(0.70, 0.34, 0.14, 1),
            emission_strength=0.14,
        ),
    }
    return mats


def tune_v46_readability():
    scene = bpy.context.scene
    scene.view_settings.exposure = 0.86
    scene.view_settings.gamma = 1.0
    if scene.world:
        scene.world.color = (0.128, 0.114, 0.092)


def remove_entry_corridor_seating_and_counters():
    removed = []
    tokens = (
        "bench",
        "seat",
        "chair",
        "stool",
        "sofa",
        "lounge",
        "reception",
        "security_counter",
        "ticket_slot",
        "visit_guide",
        "guide_counter",
        "intro_bench",
        "rest_bench",
        "spine_bench",
    )
    for obj in list(bpy.data.objects):
        if obj.name.startswith(PROTECTED_PREFIXES) or obj.type != "MESH":
            continue
        if not in_entry_corridor(obj, z_min=11.5, z_max=66.0, x_abs=13.2, y_min=-0.1, y_max=2.35):
            continue
        lower = obj.name.lower()
        if any(token in lower for token in tokens):
            removed.append(obj.name)
            safe_remove_object(obj)
    for obj in list(bpy.data.objects):
        if obj.name.startswith(PROTECTED_PREFIXES) or obj.type != "MESH":
            continue
        if not in_entry_corridor(obj, z_min=16.0, z_max=66.0, x_abs=7.4, y_min=-0.1, y_max=1.45):
            continue
        lower = obj.name.lower()
        if "low_walnut_seat" in lower or "integrated_bench" in lower or "rest_bench" in lower:
            removed.append(obj.name)
            safe_remove_object(obj)
    debug_log(f"V46 removed entry corridor seating/counter objects: {len(removed)}")
    if removed:
        debug_log("V46 removed entry objects: " + ", ".join(removed[:40]))


def dim_entry_corridor_light_geometry(mats):
    reassigned = 0
    removed = 0
    light_tokens = ("warm", "light", "wash", "glow", "slot", "diffuser", "underlight", "high_cri", "cove", "graze")
    keep_tokens = ("brass_axis", "brass_tick", "brass_inlay", "brass_pull", "label")
    for obj in list(bpy.data.objects):
        if obj.name.startswith(PROTECTED_PREFIXES) or obj.type != "MESH":
            continue
        if not in_entry_corridor(obj, z_min=9.5, z_max=66.0, x_abs=14.2, y_min=0.0, y_max=6.3):
            continue
        lower = obj.name.lower()
        if not any(token in lower for token in light_tokens) or any(token in lower for token in keep_tokens):
            continue

        if "square_lantern" in lower or "lantern" in lower or "underlight" in lower:
            assign(obj, mats["lantern_diffuser"])
        elif obj.location.z < 1.15:
            assign(obj, mats["floor_dim"])
        else:
            assign(obj, mats["muted_wash"])
        reassigned += 1

        if ("warm_linear" in lower or "high_cri" in lower or "slot_readability" in lower) and obj.location.z > 5.0:
            try:
                index = int(lower.rsplit("_", 1)[-1])
            except ValueError:
                index = 0
            if index and index % 2 == 0:
                safe_remove_object(obj)
                removed += 1

    debug_log(f"V46 dimmed entry corridor emissive geometry: {reassigned}, removed excess slots: {removed}")


def dim_entry_corridor_light_objects():
    dimmed = 0
    for obj in bpy.data.objects:
        if obj.type != "LIGHT":
            continue
        if not in_entry_corridor(obj, z_min=5.0, z_max=68.0, x_abs=18.0, y_min=0.0, y_max=8.0):
            continue
        lower = obj.name.lower()
        if not any(token in lower for token in ("entry", "spine", "public", "axis")):
            continue
        if hasattr(obj.data, "energy"):
            obj.data.energy *= 0.14
        if hasattr(obj.data, "size"):
            obj.data.size *= 0.82
        if hasattr(obj.data, "use_shadow"):
            obj.data.use_shadow = False
        dimmed += 1
    debug_log(f"V46 dimmed entry corridor real light objects: {dimmed}")


def mute_entry_floor_axis_and_guides(mats):
    reassigned = 0
    axis_tokens = (
        "main_axis_brass_floor_line",
        "entry_arrival_center_brass_axis_inlay",
        "entry_brass_arrival_axis_double_rule",
        "entry_brass_arrival_axis_double_rule_shadow_reveal",
        "entry_visitor_threshold_brass_axis_tick",
        "spine_cross_brass_inlay",
        "spine_floor_warm_axis_pin",
        "spine_stone_runner_brass_expansion_joint",
    )
    guide_tokens = (
        "entry_visitor_threshold_warm_floor_wash",
        "entry_arrival_west_low_warm_threshold_line",
        "entry_arrival_east_low_warm_threshold_line",
        "life_safety_floor_recessed_uplight",
    )
    for obj in bpy.data.objects:
        if obj.name.startswith(PROTECTED_PREFIXES) or obj.type != "MESH":
            continue
        if not in_entry_corridor(obj, z_min=9.5, z_max=66.0, x_abs=14.5, y_min=-0.2, y_max=1.2):
            continue
        lower = obj.name.lower()
        if any(token in lower for token in axis_tokens):
            assign(obj, mats["dim_axis_brass"])
            reassigned += 1
        elif any(token in lower for token in guide_tokens):
            assign(obj, mats["floor_dim"])
            reassigned += 1
    debug_log(f"V46 muted luminous entry floor axis/guides: {reassigned}")


def add_continuous_sealed_ceiling(mats, collection):
    add_box(
        "V46_global_continuous_interior_acoustic_roof_plane",
        [0, 6.46, 0],
        [214.0, 0.20, 166.0],
        mats["ceiling"],
        collection,
        bevel=0.010,
    )
    add_box(
        "V46_global_warm_graphite_service_lid_underlay",
        [0, 6.28, 0],
        [194.0, 0.050, 146.0],
        mats["ceiling_panel"],
        collection,
        bevel=0.004,
    )
    for side, x in (("west", -104.8), ("east", 104.8)):
        add_box(f"V46_global_{side}_continuous_black_roof_edge_shadow_fascia", [x, 5.96, 0], [0.26, 0.70, 158.0], mats["shadow"], collection, bevel=0.006)
    for side, z in (("north", -80.8), ("south", 80.8)):
        add_box(f"V46_global_{side}_continuous_black_roof_edge_shadow_fascia", [0, 5.96, z], [208.0, 0.70, 0.26], mats["shadow"], collection, bevel=0.006)


def add_entry_corridor_closed_lid(mats, collection):
    add_box("V46_entry_corridor_continuous_closed_acoustic_lid", [0, 6.18, 36.0], [25.2, 0.15, 62.0], mats["ceiling"], collection, bevel=0.012)
    add_box("V46_entry_corridor_recessed_dim_service_panel", [0, 6.02, 36.0], [17.4, 0.045, 58.0], mats["ceiling_panel"], collection, bevel=0.006)
    add_box("V46_entry_corridor_center_black_service_shadow_ribbon", [0, 5.94, 36.0], [3.4, 0.050, 56.0], mats["shadow"], collection, bevel=0.003)
    for side, x in (("west", -10.85), ("east", 10.85)):
        add_box(f"V46_entry_corridor_{side}_perimeter_quiet_shadow_cove", [x, 5.82, 36.0], [0.16, 0.18, 59.0], mats["shadow"], collection, bevel=0.004)
        add_box(f"V46_entry_corridor_{side}_muted_warm_ceiling_graze", [x * 0.982, 5.68, 36.0], [0.038, 0.036, 52.0], mats["muted_wash"], collection, bevel=0.001, shadow=False)
    for i, z in enumerate([60.0, 52.5, 45.0, 37.5, 30.0, 22.5, 15.0], start=1):
        add_box(f"V46_entry_corridor_walnut_cross_baffle_quiet_{i:02d}", [0, 5.52, z], [18.8, 0.12, 0.15], mats["wood"], collection, bevel=0.005)
        if i % 2 == 0:
            add_box(f"V46_entry_corridor_short_muted_linear_slot_{i:02d}", [0, 5.40, z - 2.0], [7.8, 0.030, 0.030], mats["muted_wash"], collection, bevel=0.001, shadow=False)


def add_v46_entry_roof_and_light_fix():
    mats = build_v46_mats()
    tune_v46_readability()
    remove_entry_corridor_seating_and_counters()
    dim_entry_corridor_light_geometry(mats)
    dim_entry_corridor_light_objects()
    mute_entry_floor_axis_and_guides(mats)
    collection = create_collection("V46 sealed roof corrected entry brightness and clear corridor")
    add_continuous_sealed_ceiling(mats, collection)
    add_entry_corridor_closed_lid(mats, collection)


def enforce_hidden_runtime_protocol_proxies():
    v45.enforce_hidden_runtime_protocol_proxies()


def hide_overhead_for_roofcut():
    original = {}
    name_tokens = (
        "ceiling",
        "roof",
        "lid",
        "baffle",
        "lantern",
        "track",
        "cove",
        "graze",
        "slot",
        "overhead",
        "service",
    )
    for obj in bpy.data.objects:
        lower = obj.name.lower()
        if obj.type == "LIGHT":
            if obj.name not in original:
                original[obj.name] = obj.hide_render
            obj.hide_render = True
            continue
        if obj.type != "MESH":
            continue
        is_high = obj.location.z > 4.45
        is_named_overhead = any(token in lower for token in name_tokens)
        if not (is_high or is_named_overhead):
            continue
        if "wall" in lower and not any(token in lower for token in ("ceiling", "roof", "lid", "cove", "graze", "slot")):
            continue
        if obj.name not in original:
            original[obj.name] = obj.hide_render
        obj.hide_render = True
    return original


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    enforce_hidden_runtime_protocol_proxies()
    cameras = {
        "roofcut": v37.add_render_camera("V46_camera_roofcut_sealed_roof_and_clear_entry_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": v37.add_render_camera("V46_camera_entry_corridor_closed_lid_lower_brightness", [0, 1.72, 63.2], [0, 2.45, 22.5], lens=24),
        "forum": v37.add_render_camera("V46_camera_forum_contemporary_shadow_theater", [8.0, 1.95, 17.2], [0, 2.62, -8.4], lens=26),
        "section": v37.add_render_camera("V46_camera_public_spine_sealed_ceiling_section", [-9.2, 1.86, 52.0], [0.0, 2.66, 24.0], lens=24),
        "detail": v37.add_render_camera("V46_camera_entry_ceiling_detail_no_seating", [-6.8, 1.82, 54.0], [0, 3.15, 34.0], lens=28),
    }
    original = v42.hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    original.update(
        v42.hide_objects_for_roofcut(
            [
                "v46_global_continuous",
                "v46_global_warm_graphite",
                "v46_global_west_continuous",
                "v46_global_east_continuous",
                "v46_global_north_continuous",
                "v46_global_south_continuous",
                "v46_entry_corridor_continuous",
                "v46_entry_corridor_recessed",
                "v46_entry_corridor_center",
                "v46_entry_corridor_west_perimeter",
                "v46_entry_corridor_east_perimeter",
                "v46_entry_corridor_walnut",
                "v46_entry_corridor_short",
                "v46_entry_spine_sealed",
                "v46_entry_spine_recessed",
                "v46_entry_spine_roof",
                "v46_spine_ceiling",
                "v46_forum_ceiling",
                "v46_origin_ceiling",
                "v46_craft_ceiling",
                "v46_heritage_ceiling",
                "v46_ai_ceiling",
                "v46_characters_ceiling",
                "v46_characters_roof",
                "v46_square_lantern",
                "v46_track",
            ]
        )
    )
    overhead_original = hide_overhead_for_roofcut()
    for name, hide_render in overhead_original.items():
        original.setdefault(name, hide_render)
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v46-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        v42.restore_hide_render(original)

    for key in ("entry", "forum", "section", "detail"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v46-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    DEBUG_LOG_PATH.write_text("", encoding="utf-8")
    debug_log("V46 open V45 source blend")
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    debug_log("V46 rename scene")
    v28.rename_scene_version(previous="V45", current="V46")
    debug_log("V46 apply open-hours render baseline")
    v30.set_open_hours_render_settings()
    debug_log("V46 add sealed roof, clear corridor, and reduced entry brightness")
    add_v46_entry_roof_and_light_fix()
    enforce_hidden_runtime_protocol_proxies()
    if render:
        debug_log("V46 render shots")
        render_shots()
    debug_log("V46 build scene done")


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
    print("V46 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v46-full-gallery-entry.png'}")


if __name__ == "__main__":
    main()
