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
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v30-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v31-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v31-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"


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


def build_roof_materials():
    return {
        "acoustic_ceiling": mat_principled_once(
            "V31 continuous warm black acoustic ceiling - procedural",
            (0.050, 0.048, 0.043, 1),
            roughness=0.78,
        ),
        "roof_cap": mat_principled_once(
            "V31 insulated charcoal roof cap - procedural",
            (0.075, 0.073, 0.066, 1),
            roughness=0.84,
        ),
        "service_panel": mat_principled_once(
            "V31 subtle graphite service access panel - procedural",
            (0.082, 0.080, 0.072, 1),
            roughness=0.70,
        ),
        "black": material_by_tokens("satin readable black steel"),
        "shadow_gap": material_by_tokens("black recessed architectural reveal"),
        "wood": material_by_tokens("smoked walnut dark wood"),
        "wood_edge": material_by_tokens("oiled warm wood edge"),
        "warm_light": material_by_tokens("warm integrated light strip"),
        "brass": material_by_tokens("brushed brass"),
        "ivory": material_by_tokens("warm ivory plaster wall"),
    }


def add_box(name, pos, size, material, collection, bevel=0.0, yaw=0.0, shadow=True):
    return base.add_box(name, pos, size, material, yaw=yaw, bevel=bevel, collection=collection, shadow=shadow)


def add_ceiling_frame(prefix, center, size, mats, collection, y=6.06):
    cx, _, cz = center
    width, _, depth = size
    half_w = width * 0.5
    half_d = depth * 0.5
    add_box(f"{prefix}_west_perimeter_black_shadow_cove", [cx - half_w, y, cz], [0.14, 0.10, depth + 0.18], mats["shadow_gap"], collection, bevel=0.006)
    add_box(f"{prefix}_east_perimeter_black_shadow_cove", [cx + half_w, y, cz], [0.14, 0.10, depth + 0.18], mats["shadow_gap"], collection, bevel=0.006)
    add_box(f"{prefix}_north_perimeter_black_shadow_cove", [cx, y, cz + half_d], [width + 0.18, 0.10, 0.14], mats["shadow_gap"], collection, bevel=0.006)
    add_box(f"{prefix}_south_perimeter_black_shadow_cove", [cx, y, cz - half_d], [width + 0.18, 0.10, 0.14], mats["shadow_gap"], collection, bevel=0.006)
    add_box(f"{prefix}_west_continuous_warm_ceiling_graze", [cx - half_w + 0.34, y - 0.09, cz], [0.052, 0.052, max(depth - 1.1, 1)], mats["warm_light"], collection, bevel=0.002)
    add_box(f"{prefix}_east_continuous_warm_ceiling_graze", [cx + half_w - 0.34, y - 0.09, cz], [0.052, 0.052, max(depth - 1.1, 1)], mats["warm_light"], collection, bevel=0.002)


def add_service_access_grid(prefix, center, width, depth, mats, collection, count_z=5, count_x=3, y=6.02):
    cx, _, cz = center
    for i in range(count_z):
        z = cz - depth * 0.5 + (i + 1) * depth / (count_z + 1)
        add_box(f"{prefix}_recessed_service_joint_z_{i+1:02d}", [cx, y, z], [width * 0.82, 0.035, 0.035], mats["shadow_gap"], collection, bevel=0.001)
    for i in range(count_x):
        x = cx - width * 0.5 + (i + 1) * width / (count_x + 1)
        add_box(f"{prefix}_recessed_service_joint_x_{i+1:02d}", [x, y, cz], [0.035, 0.035, depth * 0.78], mats["shadow_gap"], collection, bevel=0.001)


def add_baffle_rhythm(prefix, center, width, depth, mats, collection, count=5, y=5.92, direction="x"):
    cx, _, cz = center
    for i in range(count):
        t = -0.5 + (i + 0.5) / count
        if direction == "x":
            pos = [cx, y, cz + t * depth]
            size = [width * 0.92, 0.11, 0.16]
        else:
            pos = [cx + t * width, y, cz]
            size = [0.16, 0.11, depth * 0.92]
        add_box(f"{prefix}_suspended_walnut_service_baffle_{i+1:02d}", pos, size, mats["wood"], collection, bevel=0.012)


def add_roof_cap(prefix, center, size, mats, collection):
    cx, _, cz = center
    width, _, depth = size
    add_box(f"{prefix}_sealed_exterior_roof_cap", [cx, 7.24, cz], [width + 1.6, 0.30, depth + 1.6], mats["roof_cap"], collection, bevel=0.02)
    add_box(f"{prefix}_insulated_roof_shadow_reveal_underlip", [cx, 7.01, cz], [width + 0.9, 0.08, depth + 0.9], mats["shadow_gap"], collection, bevel=0.004)


def add_ceiling_zone(prefix, center, size, mats, collection, *, y=6.26, baffles="x", joints=(3, 5), frame_y=6.06):
    width, _, depth = size
    add_roof_cap(prefix, center, size, mats, collection)
    add_box(f"{prefix}_continuous_dark_acoustic_soffit", [center[0], y, center[2]], [width, 0.16, depth], mats["acoustic_ceiling"], collection, bevel=0.014)
    add_box(f"{prefix}_slightly_recessed_service_panel_field", [center[0], y - 0.05, center[2]], [width * 0.86, 0.035, depth * 0.82], mats["service_panel"], collection, bevel=0.006)
    add_ceiling_frame(prefix, center, size, mats, collection, y=frame_y)
    add_service_access_grid(prefix, center, width, depth, mats, collection, count_x=joints[0], count_z=joints[1], y=y - 0.13)
    add_baffle_rhythm(prefix, center, width, depth, mats, collection, count=max(3, joints[1]), y=y - 0.28, direction=baffles)


def add_main_spine_ceiling_system(mats, collection):
    add_ceiling_zone(
        "V31_entry_spine_roof_entry_threshold",
        [0, 6.80, 60.0],
        [33.0, 0.16, 15.2],
        mats,
        collection,
        y=6.82,
        baffles="x",
        joints=(3, 3),
        frame_y=6.56,
    )
    add_ceiling_zone(
        "V31_entry_spine_roof_public_axis",
        [0, 6.30, 28.5],
        [27.2, 0.16, 63.5],
        mats,
        collection,
        y=6.32,
        baffles="x",
        joints=(3, 8),
        frame_y=6.08,
    )

    # Forum gets a sealed circular acoustic cap so the theatre reads as an interior room.
    add_roof_cap("V31_forum_roof_theatre_enclosure", [0, 7.24, -4.0], [43.0, 0.30, 43.0], mats, collection)
    base.add_cylinder("V31_forum_circular_sealed_acoustic_ceiling_cloud", [0, 6.30, -3.0], 20.4, 0.18, mats["acoustic_ceiling"], vertices=160, bevel=0.018, collection=collection)
    base.add_torus("V31_forum_outer_black_shadow_ceiling_ring", [0, 6.12, -3.0], 20.6, 0.055, mats["shadow_gap"], collection=collection, major_segments=180, minor_segments=8)
    base.add_torus("V31_forum_inner_warm_cove_light_ring", [0, 6.02, -3.0], 17.1, 0.035, mats["warm_light"], collection=collection, major_segments=180, minor_segments=8)
    for i, radius in enumerate([6.2, 10.0, 13.8], start=1):
        base.add_torus(f"V31_forum_concentric_service_access_reveal_{i:02d}", [0, 6.17, -3.0], radius, 0.018, mats["shadow_gap"], collection=collection, major_segments=150, minor_segments=6)


def add_zone_ceiling_systems(mats, collection):
    zones = [
        ("V31_origin_roof_timeline_gallery", [-43.0, 6.24, 31.0], [66.0, 0.16, 44.0], "x", (3, 5)),
        ("V31_craft_roof_workshop_gallery", [47.0, 6.24, 42.0], [70.0, 0.16, 43.5], "x", (3, 5)),
        ("V31_regions_roof_map_gallery", [58.0, 6.24, 5.0], [64.0, 0.16, 39.0], "x", (3, 4)),
        ("V31_characters_roof_lineage_gallery", [-45.0, 6.24, -41.0], [74.0, 0.16, 47.0], "x", (3, 6)),
        ("V31_heritage_roof_archive_gallery", [12.0, 6.24, -44.0], [53.0, 0.16, 42.0], "x", (3, 4)),
        ("V31_ai_roof_digital_shadow_gallery", [57.0, 6.24, -42.0], [64.0, 0.16, 43.0], "x", (3, 4)),
    ]
    for prefix, center, size, baffles, joints in zones:
        add_ceiling_zone(prefix, center, size, mats, collection, y=6.24, baffles=baffles, joints=joints, frame_y=6.02)


def add_exterior_roof_closure(mats, collection):
    # Outer parapet and fascia make the GLB read as a closed building when viewed obliquely.
    add_box("V31_overall_roof_west_parapet_closure", [-85.2, 6.70, 0.5], [0.42, 1.06, 136.0], mats["roof_cap"], collection, bevel=0.018)
    add_box("V31_overall_roof_east_parapet_closure", [88.0, 6.70, 0.5], [0.42, 1.06, 136.0], mats["roof_cap"], collection, bevel=0.018)
    add_box("V31_overall_roof_north_parapet_closure", [1.4, 6.70, 69.0], [174.0, 1.06, 0.42], mats["roof_cap"], collection, bevel=0.018)
    add_box("V31_overall_roof_south_parapet_closure", [1.4, 6.70, -67.5], [174.0, 1.06, 0.42], mats["roof_cap"], collection, bevel=0.018)
    add_box("V31_overall_roof_continuous_black_lower_fascia_west", [-84.82, 6.08, 0.5], [0.18, 0.32, 135.0], mats["shadow_gap"], collection, bevel=0.006)
    add_box("V31_overall_roof_continuous_black_lower_fascia_east", [87.62, 6.08, 0.5], [0.18, 0.32, 135.0], mats["shadow_gap"], collection, bevel=0.006)
    add_box("V31_overall_roof_continuous_black_lower_fascia_north", [1.4, 6.08, 68.62], [173.0, 0.32, 0.18], mats["shadow_gap"], collection, bevel=0.006)
    add_box("V31_overall_roof_continuous_black_lower_fascia_south", [1.4, 6.08, -67.12], [173.0, 0.32, 0.18], mats["shadow_gap"], collection, bevel=0.006)


def add_roof_system():
    collection = create_collection("V31 sealed museum roof and continuous ceiling system")
    mats = build_roof_materials()
    add_exterior_roof_closure(mats, collection)
    add_main_spine_ceiling_system(mats, collection)
    add_zone_ceiling_systems(mats, collection)
    print("V31 sealed roof and ceiling system added", flush=True)


def build_scene(render=False):
    print("V31 open V30 source blend", flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    print("V31 rename scene", flush=True)
    v28.rename_scene_version(previous="V30", current="V31")
    print("V31 keep open-hours material/light balance", flush=True)
    v30.set_open_hours_render_settings()
    v30.tune_open_hours_material_readability()
    print("V31 add sealed museum roof system", flush=True)
    add_roof_system()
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
        "roofcut": base.add_render_camera("V31_camera_roofcut_sealed_roof_removed_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": base.add_render_camera("V31_camera_entry_closed_ceiling_spine", [0, 1.72, 63.2], [0, 2.85, 23], lens=24),
        "forum": base.add_render_camera("V31_camera_forum_closed_shadow_theatre", [7.6, 1.95, 17.0], [0, 2.35, -7.4], lens=26),
        "origin": base.add_render_camera("V31_camera_origin_closed_roof_section", [-24, 1.85, 42], [-59, 2.5, 30], lens=22),
        "craft": base.add_render_camera("V31_camera_craft_closed_roof_section", [26, 1.9, 53], [58, 2.4, 43], lens=22),
    }

    original = hide_for_roofcut(["ceiling baffles", "sealed museum roof", "ceiling system"])
    try:
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v31-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        restore_hide_render(original)

    for key in ("entry", "forum", "origin", "craft"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v31-full-gallery-{key}.png")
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
    print("V31 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v31-full-gallery-roofcut.png'}")


if __name__ == "__main__":
    main()
