import math
import sys
from pathlib import Path

import bpy

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

import build_v22_full_gallery as base


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v24-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v25-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v25-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"


def rename_scene_version(previous="V24", current="V25"):
    for collection in bpy.data.collections:
        collection.name = collection.name.replace(previous, current)
    for obj in bpy.data.objects:
        obj.name = obj.name.replace(previous, current)
        for key in list(obj.keys()):
            if previous in key:
                obj[key.replace(previous, current)] = obj[key]
                del obj[key]
    for mesh in bpy.data.meshes:
        mesh.name = mesh.name.replace(previous, current)
    for curve in bpy.data.curves:
        curve.name = curve.name.replace(previous, current)
    for material in bpy.data.materials:
        material.name = material.name.replace(previous, current)
    for camera in bpy.data.cameras:
        camera.name = camera.name.replace(previous, current)
    for light in bpy.data.lights:
        light.name = light.name.replace(previous, current)


def material_by_tokens(*tokens):
    lowered = [token.lower() for token in tokens]
    for material in bpy.data.materials:
        name = material.name.lower()
        if all(token in name for token in lowered):
            return material
    raise KeyError(f"Missing material for tokens: {tokens}")


def build_material_map():
    mats = {
        "stone_floor": material_by_tokens("warm grey stone"),
        "dark_stone": material_by_tokens("honed readable dark stone"),
        "cream_wall": material_by_tokens("warm ivory plaster"),
        "shadow_wall": material_by_tokens("deep umber shadow"),
        "wood": material_by_tokens("smoked walnut"),
        "wood_light": material_by_tokens("oiled warm wood"),
        "black_steel": material_by_tokens("satin readable black steel"),
        "brass": material_by_tokens("brushed brass"),
        "glass": material_by_tokens("frosted museum glass"),
        "screen": material_by_tokens("translucent shadow screen"),
        "lantern": material_by_tokens("warm square lantern"),
        "cyan": material_by_tokens("restrained cyan projection"),
        "warm_light": material_by_tokens("warm integrated light strip"),
        "cyan_light": material_by_tokens("low cyan media glow"),
        "craft_clay": material_by_tokens("craft clay"),
        "regions_teal": material_by_tokens("muted regional teal lacquer"),
        "characters_plum": material_by_tokens("deep plum character"),
        "archive_paper": material_by_tokens("archive warm paper"),
        "ai_dark": material_by_tokens("quiet black glass"),
        "vellum_panel": material_by_tokens("warm vellum"),
        "paper_label": material_by_tokens("archive paper label"),
        "shadow_ink": material_by_tokens("matte shadow ink"),
    }
    mats["wall_core"] = base.mat_principled("V25 honed ivory wall core - procedural", (0.73, 0.70, 0.63, 1), 0.84)
    mats["wall_face"] = base.mat_principled("V25 fine plaster removable wall face - procedural", (0.82, 0.78, 0.69, 1), 0.80)
    mats["warm_grazing"] = base.mat_principled(
        "V25 warm low wall grazing light - procedural",
        (1.0, 0.76, 0.43, 1),
        0.28,
        0,
        1,
        (1.0, 0.55, 0.22, 1),
        2.05,
    )
    mats["dark_reveal"] = base.mat_principled("V25 black recessed architectural reveal - procedural", (0.018, 0.018, 0.017, 1), 0.72, 0.48)
    mats["muted_glass"] = base.mat_principled("V25 pale frosted graphic glass - procedural", (0.72, 0.84, 0.82, 0.34), 0.30, 0, 0.34)
    return mats


def create_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def get_named_collection(fragment):
    for collection in bpy.data.collections:
        if fragment in collection.name:
            return collection
    raise KeyError(f"Missing collection containing {fragment!r}")


def safe_remove_object(obj):
    mesh = obj.data if hasattr(obj, "data") else None
    bpy.data.objects.remove(obj, do_unlink=True)
    if mesh and getattr(mesh, "users", 0) == 0:
        try:
            bpy.data.meshes.remove(mesh)
        except TypeError:
            pass


def remove_low_precision_wall_blocks():
    # These large slab-like pieces caused unconvincing wall placement in V24.
    patterns = [
        "entry_layered_vellum_shadow_gateway",
        "entry_gateway_warm_bottom_edge",
        "entry_gateway_black_suspension_pin",
        "entry_outer_shadow_screen_left_layer",
        "entry_outer_shadow_screen_right_layer",
        "entry_deep_walnut_side_louver",
        "spine_west_ivory_boundary_wall",
        "spine_east_ivory_boundary_wall",
        "spine_west_dark_shadow_reveal",
        "spine_east_dark_shadow_reveal",
        "wall_return_thickness_dark_edge",
        "origin_west_wall_long_ivory_cabinet_back",
        "origin_north_wall_shadow_limeline_band",
        "origin_entry_folded_walnut_threshold",
        "craft_north_ivory_process_wall",
        "craft_east_walnut_tool_wall",
        "craft_entry_black_steel_threshold",
        "regions_curved_map_black_backwall",
        "regions_side_walnut_lattice_screen",
        "regions_west_vertical_lattice_fin",
        "regions_east_vertical_lattice_fin",
        "characters_north_shadow_wall",
        "characters_west_ivory_archive_wall",
        "heritage_archive_case_wall",
        "heritage_deep_shadow_performance_wall",
        "heritage_performance_side_curtain",
        "ai_ivory_context_wall",
        "ai_back_wall_black_media_band",
        "forum_black_acoustic_side_fin",
        "forum_west_folded_black_stage_wing_front",
        "forum_east_folded_black_stage_wing_front",
        "forum_west_warm_wing_reveal_line",
        "forum_east_warm_wing_reveal_line",
    ]
    protected_prefixes = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")
    removed = []
    for obj in list(bpy.data.objects):
        if obj.name.startswith(protected_prefixes):
            continue
        lower_name = obj.name.lower()
        if any(pattern in lower_name for pattern in patterns):
            removed.append(obj.name)
            safe_remove_object(obj)
    print(f"V25 removed low precision wall blocks: {len(removed)}", flush=True)
    return removed


def add_area_light(name, pos, target, energy, size, collection):
    bpy.ops.object.light_add(type="AREA", location=base.three_loc(pos))
    obj = bpy.context.object
    obj.name = name
    obj.data.energy = energy
    obj.data.size = size
    base.point_at(obj, target)
    base.link_to(collection, obj)
    return obj


def add_label(name, text, pos, size, material, yaw=0.0, collection=None, align="CENTER"):
    return base.add_label(name, text, pos, size, material, yaw=yaw, collection=collection, align=align)


def add_wall_module_z(prefix, x, z0, z1, mats, collection, side="west", modules=8, height=4.72, y=2.5, color_key="wall_face"):
    length = abs(z1 - z0)
    segment = length / modules
    direction = 1 if z1 >= z0 else -1
    thickness = 0.52
    face_offset = -0.035 if side == "east" else 0.035
    for i in range(modules):
        center_z = z0 + direction * (i + 0.5) * segment
        width_z = max(segment - 0.075, 0.4)
        mat = mats[color_key] if i % 2 == 0 else mats["wall_core"]
        base.add_box(f"{prefix}_plaster_wall_panel_{i+1:02d}", [x, y, center_z], [thickness, height, width_z], mat, collection=collection, bevel=0.018)
        base.add_box(f"{prefix}_panel_front_fine_reveal_{i+1:02d}", [x + face_offset, y, center_z], [0.035, height - 0.42, width_z - 0.42], mats["wall_core"], collection=collection, bevel=0.006)
        base.add_box(f"{prefix}_vertical_black_shadow_joint_{i+1:02d}", [x + face_offset * 1.2, y, center_z - direction * segment * 0.5], [0.045, height - 0.36, 0.045], mats["dark_reveal"], collection=collection, bevel=0.001)
        base.add_box(f"{prefix}_low_warm_grazing_slot_{i+1:02d}", [x + face_offset * 1.4, 0.82, center_z], [0.04, 0.052, width_z * 0.62], mats["warm_grazing"], collection=collection, bevel=0.001)
        if i % 2 == 1:
            base.add_box(f"{prefix}_brass_removable_panel_pin_pair_{i+1:02d}_upper", [x + face_offset * 1.6, 3.72, center_z - width_z * 0.30], [0.045, 0.08, 0.08], mats["brass"], collection=collection, bevel=0.002)
            base.add_box(f"{prefix}_brass_removable_panel_pin_pair_{i+1:02d}_lower", [x + face_offset * 1.6, 1.28, center_z + width_z * 0.30], [0.045, 0.08, 0.08], mats["brass"], collection=collection, bevel=0.002)
    center = (z0 + z1) * 0.5
    base.add_box(f"{prefix}_continuous_black_shadow_plinth", [x + face_offset * 1.15, 0.30, center], [0.08, 0.22, length], mats["dark_reveal"], collection=collection, bevel=0.003)
    base.add_box(f"{prefix}_continuous_top_shadow_gap", [x + face_offset * 1.12, y + height * 0.5 + 0.18, center], [0.06, 0.08, length], mats["dark_reveal"], collection=collection, bevel=0.002)


def add_wall_module_x(prefix, z, x0, x1, mats, collection, side="north", modules=8, height=4.72, y=2.5, color_key="wall_face"):
    length = abs(x1 - x0)
    segment = length / modules
    direction = 1 if x1 >= x0 else -1
    thickness = 0.52
    face_offset = -0.035 if side == "north" else 0.035
    for i in range(modules):
        center_x = x0 + direction * (i + 0.5) * segment
        width_x = max(segment - 0.075, 0.4)
        mat = mats[color_key] if i % 2 == 0 else mats["wall_core"]
        base.add_box(f"{prefix}_plaster_wall_panel_{i+1:02d}", [center_x, y, z], [width_x, height, thickness], mat, collection=collection, bevel=0.018)
        base.add_box(f"{prefix}_panel_front_fine_reveal_{i+1:02d}", [center_x, y, z + face_offset], [width_x - 0.42, height - 0.42, 0.035], mats["wall_core"], collection=collection, bevel=0.006)
        base.add_box(f"{prefix}_vertical_black_shadow_joint_{i+1:02d}", [center_x - direction * segment * 0.5, y, z + face_offset * 1.2], [0.045, height - 0.36, 0.045], mats["dark_reveal"], collection=collection, bevel=0.001)
        base.add_box(f"{prefix}_low_warm_grazing_slot_{i+1:02d}", [center_x, 0.82, z + face_offset * 1.4], [width_x * 0.62, 0.052, 0.04], mats["warm_grazing"], collection=collection, bevel=0.001)
        if i % 2 == 1:
            base.add_box(f"{prefix}_brass_removable_panel_pin_pair_{i+1:02d}_upper", [center_x - width_x * 0.30, 3.72, z + face_offset * 1.6], [0.08, 0.08, 0.045], mats["brass"], collection=collection, bevel=0.002)
            base.add_box(f"{prefix}_brass_removable_panel_pin_pair_{i+1:02d}_lower", [center_x + width_x * 0.30, 1.28, z + face_offset * 1.6], [0.08, 0.08, 0.045], mats["brass"], collection=collection, bevel=0.002)
    center = (x0 + x1) * 0.5
    base.add_box(f"{prefix}_continuous_black_shadow_plinth", [center, 0.30, z + face_offset * 1.15], [length, 0.22, 0.08], mats["dark_reveal"], collection=collection, bevel=0.003)
    base.add_box(f"{prefix}_continuous_top_shadow_gap", [center, y + height * 0.5 + 0.18, z + face_offset * 1.12], [length, 0.08, 0.06], mats["dark_reveal"], collection=collection, bevel=0.002)


def add_corner_pillar(name, pos, size, mats, collection):
    base.add_box(f"{name}_black_steel_shadow_return", pos, size, mats["dark_reveal"], collection=collection, bevel=0.018)
    base.add_box(f"{name}_brass_vertical_alignment_line", [pos[0], pos[1], pos[2] + size[2] * 0.48], [size[0] * 0.42, size[1] * 0.78, 0.035], mats["brass"], collection=collection, bevel=0.001)


def add_refined_shadow_screen(prefix, pos, size, mats, collection, yaw=0.0, accent="warm", index=1):
    x, y, z = pos
    width, height = size
    light = mats["cyan_light"] if accent == "cyan" else mats["warm_grazing"]
    base.add_box(f"{prefix}_black_steel_mitre_frame_{index:02d}", [x, y, z], [width + 0.48, height + 0.34, 0.16], mats["black_steel"], yaw=yaw, collection=collection, bevel=0.014)
    base.add_box(f"{prefix}_frosted_dynamic_content_plane_{index:02d}", [x, y, z - 0.055], [width, height, 0.045], mats["muted_glass"], yaw=yaw, collection=collection, bevel=0.008)
    base.add_box(f"{prefix}_inner_top_reading_slot_{index:02d}", [x, y + height * 0.42, z + 0.02], [width * 0.78, 0.038, 0.04], light, yaw=yaw, collection=collection, bevel=0.001)
    base.add_box(f"{prefix}_bottom_caption_tray_{index:02d}", [x, y - height * 0.46, z + 0.04], [width * 0.62, 0.075, 0.12], mats["paper_label"], yaw=yaw, collection=collection, bevel=0.004)


def add_theatre_ribs(mats, collection):
    for i, angle in enumerate(range(-58, 59, 14), start=1):
        rad = math.radians(angle)
        x = math.sin(rad) * 10.8
        z = -3.5 + math.cos(rad) * 4.9
        height = 3.2 + 0.28 * math.cos(rad)
        base.add_box(f"V25_forum_radial_acoustic_wall_rib_{i:02d}", [x, 2.62, z], [0.14, height, 1.65], mats["wood"], yaw=-rad * 0.52, collection=collection, bevel=0.012)
        base.add_box(f"V25_forum_rib_warm_inner_edge_{i:02d}", [x, 1.85, z + 0.62], [0.036, height * 0.52, 0.035], mats["warm_grazing"], yaw=-rad * 0.52, collection=collection, bevel=0.001)


def build_V25_architectural_order_layer(mats, collections):
    arch = create_collection("V25 high precision architectural wall and exhibition order layer")
    lights = collections["Lights"]

    # Spine and entry: replace blocky side walls with coherent wall modules and readable arrival framing.
    add_wall_module_z("V25_spine_west_museum_wall_system", -10.28, 8.2, 55.8, mats, arch, side="west", modules=10)
    add_wall_module_z("V25_spine_east_museum_wall_system", 10.28, 8.2, 55.8, mats, arch, side="east", modules=10)
    add_wall_module_z("V25_entry_west_return_wall_system", -13.2, 48.0, 64.0, mats, arch, side="west", modules=4)
    add_wall_module_z("V25_entry_east_return_wall_system", 13.2, 48.0, 64.0, mats, arch, side="east", modules=4)
    for x in [-13.2, 13.2]:
        add_corner_pillar(f"V25_entry_{'west' if x < 0 else 'east'}_portal_corner_pillar", [x, 2.58, 64.05], [0.86, 5.16, 0.72], mats, arch)
        add_corner_pillar(f"V25_entry_{'west' if x < 0 else 'east'}_inner_corner_pillar", [x, 2.58, 48.0], [0.74, 5.16, 0.62], mats, arch)
    base.add_box("V25_entry_floating_precise_shadow_lintel", [0, 5.62, 58.4], [17.8, 0.38, 0.54], mats["dark_reveal"], collection=arch, bevel=0.018)
    base.add_box("V25_entry_lintel_warm_under_cut", [0, 5.34, 58.18], [14.6, 0.045, 0.055], mats["warm_grazing"], collection=arch, bevel=0.001)
    add_label("V25_entry_lintel_brass_cloud_shadow_identity", "CLOUD SHADOW", [0, 4.46, 57.92], 0.52, mats["brass"], collection=arch)
    add_area_light("V25_render_entry_corrected_architecture_soft_wash", [0, 4.6, 58], [0, 1.3, 51], 95, 8.2, lights)

    # Replace zone back walls with consistent panelized systems.
    add_wall_module_z("V25_origin_west_archive_wall_system", -68.65, 17.0, 50.2, mats, arch, side="west", modules=7)
    add_wall_module_x("V25_origin_north_timeline_wall_system", 50.65, -66.5, -27.0, mats, arch, side="north", modules=8, color_key="wall_core")
    add_wall_module_x("V25_craft_north_process_wall_system", 60.45, 24.0, 77.0, mats, arch, side="north", modules=9)
    add_wall_module_z("V25_craft_east_tool_wall_system", 78.45, 31.0, 59.5, mats, arch, side="east", modules=6, color_key="wall_core")
    add_wall_module_x("V25_regions_map_backwall_system", -10.85, 43.5, 80.5, mats, arch, side="north", modules=7, color_key="wall_core")
    add_wall_module_z("V25_regions_west_side_wall_system", 40.15, -8.5, 19.0, mats, arch, side="west", modules=5)
    add_wall_module_z("V25_regions_east_side_wall_system", 83.85, -8.5, 19.0, mats, arch, side="east", modules=5)
    add_wall_module_x("V25_characters_north_gallery_wall_system", -20.65, -79.0, -25.0, mats, arch, side="south", modules=10, color_key="wall_core")
    add_wall_module_z("V25_characters_west_archive_wall_system", -81.0, -61.5, -21.0, mats, arch, side="west", modules=8)
    add_wall_module_x("V25_heritage_archive_wall_system", -27.55, -8.0, 32.0, mats, arch, side="south", modules=7)
    add_wall_module_x("V25_heritage_performance_wall_system", -61.0, -4.0, 29.0, mats, arch, side="north", modules=6, color_key="wall_core")
    add_wall_module_x("V25_ai_context_wall_system", -27.85, 43.0, 81.0, mats, arch, side="south", modules=7)
    add_wall_module_x("V25_ai_back_media_wall_system", -58.5, 45.0, 79.0, mats, arch, side="north", modules=6, color_key="wall_core")

    # Re-seat key displays into the new wall systems so anchors still have clear physical carriers.
    for i, z in enumerate([44, 38, 32, 26, 20], start=1):
        add_refined_shadow_screen("V25_origin_archive_wall_case", [-67.98, 2.45, z], [2.45, 2.72], mats, arch, yaw=math.pi / 2, index=i)
    for i, (x, z) in enumerate([(48, 17), (57, 17), (66, 17), (75, 17), (48, 9), (57, 9), (66, 9), (75, 9)], start=1):
        add_refined_shadow_screen("V25_regions_school_wall_case", [x, 2.45, z], [3.45, 2.25], mats, arch, yaw=math.pi, accent="cyan" if i % 3 == 0 else "warm", index=i)
    add_refined_shadow_screen("V25_regions_central_cartographic_screen", [62, 2.9, -10.25], [21.5, 3.65], mats, arch, yaw=0, accent="cyan", index=1)
    add_refined_shadow_screen("V25_ai_main_shadow_generation_screen", [62, 2.95, -57.96], [15.8, 3.35], mats, arch, yaw=0, accent="cyan", index=1)
    add_refined_shadow_screen("V25_heritage_performance_shadow_screen", [12, 3.0, -60.35], [15.8, 3.75], mats, arch, yaw=0, accent="warm", index=1)

    # Forum cleanup: replace awkward slab wings with radial ribs and a precise proscenium return.
    base.add_box("V25_forum_precise_black_proscenium_shadow_return", [0, 3.0, -8.15], [17.4, 4.7, 0.22], mats["dark_reveal"], collection=arch, bevel=0.018)
    base.add_box("V25_forum_translucent_screen_reset_plane", [0, 3.0, -7.94], [15.6, 4.0, 0.055], mats["screen"], collection=arch, bevel=0.012)
    base.add_box("V25_forum_low_screen_tension_light", [0, 1.02, -7.82], [13.8, 0.05, 0.045], mats["warm_grazing"], collection=arch, bevel=0.001)
    add_theatre_ribs(mats, arch)
    add_area_light("V25_render_forum_corrected_wall_system_fill", [0, 4.6, 0.5], [0, 1.6, -7.5], 82, 7.8, lights)

    # Light touch floor datum to bring wall order into the circulation system.
    for i, z in enumerate([52, 46, 40, 34, 28, 22, 16, 10], start=1):
        base.add_box(f"V25_spine_floor_precise_black_cross_joint_{i:02d}", [0, 0.168, z - 0.6], [11.2, 0.018, 0.045], mats["dark_reveal"], collection=arch, bevel=0.001)
        base.add_box(f"V25_spine_floor_warm_axis_pin_{i:02d}", [0, 0.19, z - 0.6], [0.22, 0.018, 0.42], mats["brass"], collection=arch, bevel=0.001)


def build_scene(render=False):
    print("V25 open V24 source blend", flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    print("V25 rename scene", flush=True)
    rename_scene_version()
    print("V25 remove low precision walls", flush=True)
    remove_low_precision_wall_blocks()
    print("V25 collect materials", flush=True)
    mats = build_material_map()
    collections = {
        "Lights": get_named_collection("render-only lighting"),
    }
    print("V25 build corrected wall system", flush=True)
    build_V25_architectural_order_layer(mats, collections)
    print("V25 corrected wall system done", flush=True)
    if render:
        render_shots()


def add_render_camera(name, pos, target, lens=24, ortho=None):
    return base.add_render_camera(name, pos, target, lens=lens, ortho=ortho)


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    cameras = {
        "roofcut": add_render_camera("V25_camera_roofcut_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": add_render_camera("V25_camera_entry_ritual_axis", [0, 1.72, 63.2], [0, 2.95, 23], lens=24),
        "forum": add_render_camera("V25_camera_forum_shadow_theatre", [7.6, 1.95, 17.0], [0, 2.65, -7.4], lens=26),
        "origin": add_render_camera("V25_camera_origin_sample_section", [-24, 1.85, 42], [-59, 2.5, 30], lens=22),
        "craft": add_render_camera("V25_camera_craft_process_section", [26, 1.9, 53], [58, 2.4, 43], lens=22),
        "regions": add_render_camera("V25_camera_regions_map_section", [42, 1.9, 4.5], [64, 2.65, -10], lens=25),
        "characters": add_render_camera("V25_camera_characters_vitrine_section", [-78, 1.9, -31], [-40, 2.4, -40], lens=22),
        "heritage": add_render_camera("V25_camera_heritage_archive_section", [31, 1.9, -35], [8, 2.55, -56], lens=24),
        "ai": add_render_camera("V25_camera_ai_lab_section", [80, 1.95, -30], [58, 2.45, -54], lens=25),
    }

    ceiling = get_named_collection("ceiling baffles")
    original_ceiling_render = {obj.name: obj.hide_render for obj in ceiling.objects}
    try:
        for obj in ceiling.objects:
            obj.hide_render = True
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v25-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        for obj in ceiling.objects:
            obj.hide_render = original_ceiling_render.get(obj.name, False)

    for key in ("entry", "forum", "origin", "craft", "regions", "characters", "heritage", "ai"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v25-full-gallery-{key}.png")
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
    print("V25 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v25-full-gallery-roofcut.png'}")


if __name__ == "__main__":
    main()
