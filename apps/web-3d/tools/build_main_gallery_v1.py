import math
from pathlib import Path

import bpy
import mathutils
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[1]
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-main-gallery-v1.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-main-gallery-v1.blend"
TMP_MODEL_PATH = ROOT / "_tmp-main-gallery-v1.glb"
TEXTURE_ROOT = ROOT / "public" / "assets" / "textures" / "gallery" / "main-v1"
POLYHAVEN = TEXTURE_ROOT / "polyhaven"
PAPER = TEXTURE_ROOT / "ambientcg" / "Paper001"


def to_blender_location(value):
    x, y, z = value
    return (x, -z, y)


def to_blender_dimensions(value):
    x, y, z = value
    return (x, z, y)


def create_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def link_to(collection, obj):
    for existing in list(obj.users_collection):
        existing.objects.unlink(obj)
    collection.objects.link(obj)
    return obj


def set_input(node, key, value):
    if key in node.inputs:
        node.inputs[key].default_value = value


def load_image(path):
    path = Path(path)
    if not path.exists():
        return None
    return bpy.data.images.load(str(path), check_existing=True)


def add_texture(nodes, links, image_path, color_space="sRGB"):
    image = load_image(image_path)
    if image is None:
        return None
    image.colorspace_settings.name = color_space
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = image
    tex.extension = "REPEAT"
    return tex


def mat_principled(
    name,
    color,
    roughness=0.72,
    metallic=0.0,
    alpha=1.0,
    emission=None,
    emission_strength=0.0,
    base_color_path=None,
    normal_path=None,
    roughness_path=None,
    arm_path=None,
):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.diffuse_color = color
    material.blend_method = "BLEND" if alpha < 1 else "OPAQUE"
    material.use_screen_refraction = alpha < 1
    material.show_transparent_back = True

    nodes = material.node_tree.nodes
    links = material.node_tree.links
    principled = nodes.get("Principled BSDF")
    if not principled:
        return material

    set_input(principled, "Base Color", color)
    set_input(principled, "Alpha", alpha)
    set_input(principled, "Roughness", roughness)
    set_input(principled, "Metallic", metallic)
    if emission:
        set_input(principled, "Emission Color", emission)
        set_input(principled, "Emission Strength", emission_strength)

    base = add_texture(nodes, links, base_color_path) if base_color_path else None
    if base:
        links.new(base.outputs["Color"], principled.inputs["Base Color"])

    normal = add_texture(nodes, links, normal_path, color_space="Non-Color") if normal_path else None
    if normal:
        normal_map = nodes.new("ShaderNodeNormalMap")
        normal_map.inputs["Strength"].default_value = 0.55
        links.new(normal.outputs["Color"], normal_map.inputs["Color"])
        links.new(normal_map.outputs["Normal"], principled.inputs["Normal"])

    rough = add_texture(nodes, links, roughness_path, color_space="Non-Color") if roughness_path else None
    if rough:
        links.new(rough.outputs["Color"], principled.inputs["Roughness"])

    arm = add_texture(nodes, links, arm_path, color_space="Non-Color") if arm_path else None
    if arm:
        separate = nodes.new("ShaderNodeSeparateColor")
        links.new(arm.outputs["Color"], separate.inputs["Color"])
        if "Roughness" in principled.inputs:
            links.new(separate.outputs["Green"], principled.inputs["Roughness"])

    return material


def assign(obj, material):
    obj.data.materials.clear()
    obj.data.materials.append(material)
    return obj


def ensure_uv(obj):
    if not getattr(obj.data, "polygons", None):
        return obj
    if not obj.data.uv_layers:
        obj.data.uv_layers.new(name="V1_uv")
    return obj


def add_bevel(obj, width=0.03, segments=2):
    if width <= 0:
        return obj
    bevel = obj.modifiers.new("V1_soft_real_edges", "BEVEL")
    bevel.width = width
    bevel.segments = segments
    bevel.affect = "EDGES"
    obj.modifiers.new("V1_weighted_normals", "WEIGHTED_NORMAL")
    return obj


def add_box(name, pos, size, material, collection, yaw=0.0, bevel=0.0, shadow=True, textured=False):
    bpy.ops.mesh.primitive_cube_add(size=1, location=to_blender_location(pos))
    obj = bpy.context.object
    obj.name = name
    obj.data.name = f"{name}_mesh"
    obj.dimensions = to_blender_dimensions(size)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler[2] = yaw
    assign(obj, material)
    if textured:
        ensure_uv(obj)
        add_uv_cube_projection(obj, scale=1.8)
    if hasattr(obj, "visible_shadow"):
        obj.visible_shadow = shadow
    add_bevel(obj, bevel, 3 if bevel >= 0.04 else 2)
    return link_to(collection, obj)


def add_cylinder(name, pos, radius, height, material, collection, vertices=96, bevel=0.0, shadow=True, yaw=0.0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=height, location=to_blender_location(pos), rotation=(0, 0, yaw))
    obj = bpy.context.object
    obj.name = name
    obj.data.name = f"{name}_mesh"
    assign(obj, material)
    if hasattr(obj, "visible_shadow"):
        obj.visible_shadow = shadow
    add_bevel(obj, bevel, 3)
    return link_to(collection, obj)


def add_disc(name, pos, radius_x, radius_z, material, collection, vertices=128, thickness=0.08, bevel=0.0):
    obj = add_cylinder(name, pos, 1.0, thickness, material, collection, vertices=vertices, bevel=bevel)
    obj.scale.x = radius_x
    obj.scale.y = radius_z
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return obj


def add_empty(name, pos, collection, yaw=0.0, extras=None, empty_type="PLAIN_AXES", size=0.65):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = empty_type
    obj.empty_display_size = size
    obj.location = to_blender_location(pos)
    obj.rotation_euler = (0, 0, yaw)
    if extras:
        for key, value in extras.items():
            obj[key] = value
    bpy.context.collection.objects.link(obj)
    return link_to(collection, obj)


def add_label(name, text, pos, size, material, collection, yaw=0.0, align="CENTER"):
    bpy.ops.object.text_add(location=to_blender_location(pos), rotation=(math.radians(90), 0, yaw))
    obj = bpy.context.object
    obj.name = name
    obj.data.name = f"{name}_curve"
    obj.data.body = text
    obj.data.align_x = align
    obj.data.align_y = "CENTER"
    obj.data.size = size
    obj.data.extrude = 0.008
    assign(obj, material)
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.object
    obj.name = name
    obj.data.name = f"{name}_mesh"
    return link_to(collection, obj)


def yaw_to_face(pos, target):
    px, _, pz = pos
    tx, _, tz = target
    return math.atan2(tx - px, tz - pz)


def add_uv_cube_projection(obj, scale=1.0):
    ensure_uv(obj)
    uv_layer = obj.data.uv_layers.active.data
    for poly in obj.data.polygons:
        normal = poly.normal
        for loop_index in poly.loop_indices:
            vertex = obj.data.vertices[obj.data.loops[loop_index].vertex_index].co
            if abs(normal.z) > abs(normal.x) and abs(normal.z) > abs(normal.y):
                uv = (vertex.x / scale, vertex.y / scale)
            elif abs(normal.y) > abs(normal.x):
                uv = (vertex.x / scale, vertex.z / scale)
            else:
                uv = (vertex.y / scale, vertex.z / scale)
            uv_layer[loop_index].uv = uv


def build_materials():
    return {
        "floor": mat_principled(
            "V1 external PolyHaven brushed concrete smoked stone",
            (0.11, 0.115, 0.11, 1),
            roughness=0.86,
            base_color_path=POLYHAVEN / "brushed_concrete_diff_2k.jpg",
            normal_path=POLYHAVEN / "brushed_concrete_nor_gl_2k.jpg",
        ),
        "wood": mat_principled(
            "V1 external PolyHaven black painted planks deep wood",
            (0.095, 0.075, 0.055, 1),
            roughness=0.76,
            base_color_path=POLYHAVEN / "black_painted_planks_diff_2k.jpg",
            normal_path=POLYHAVEN / "black_painted_planks_nor_gl_2k.jpg",
            arm_path=POLYHAVEN / "black_painted_planks_arm_2k.jpg",
        ),
        "leather": mat_principled(
            "V1 external PolyHaven brown leather puppet hide",
            (0.28, 0.13, 0.07, 1),
            roughness=0.74,
            base_color_path=POLYHAVEN / "brown_leather_albedo_2k.jpg",
            normal_path=POLYHAVEN / "brown_leather_nor_gl_2k.jpg",
            roughness_path=POLYHAVEN / "brown_leather_rough_2k.jpg",
        ),
        "paper": mat_principled(
            "V1 external ambientCG Paper001 translucent membrane",
            (0.70, 0.66, 0.56, 0.46),
            roughness=0.92,
            alpha=0.46,
            base_color_path=PAPER / "Paper001_1K-JPG_Color.jpg",
            normal_path=PAPER / "Paper001_1K-JPG_NormalGL.jpg",
            roughness_path=PAPER / "Paper001_1K-JPG_Roughness.jpg",
        ),
        "paper_lit": mat_principled(
            "V1 lit rice paper warm projection membrane",
            (0.82, 0.76, 0.62, 0.58),
            roughness=0.82,
            alpha=0.58,
            emission=(0.96, 0.74, 0.46, 1),
            emission_strength=0.30,
            base_color_path=PAPER / "Paper001_1K-JPG_Color.jpg",
            normal_path=PAPER / "Paper001_1K-JPG_NormalGL.jpg",
        ),
        "paper_cool": mat_principled(
            "V1 cool digital mist paper",
            (0.52, 0.74, 0.70, 0.34),
            roughness=0.76,
            alpha=0.34,
            emission=(0.12, 0.55, 0.50, 1),
            emission_strength=0.18,
            base_color_path=PAPER / "Paper001_1K-JPG_Color.jpg",
            normal_path=PAPER / "Paper001_1K-JPG_NormalGL.jpg",
        ),
        "paper_cloud": mat_principled(
            "V1 cloud court thin translucent paper veil",
            (0.76, 0.70, 0.58, 0.30),
            roughness=0.94,
            alpha=0.30,
            emission=(0.72, 0.50, 0.30, 1),
            emission_strength=0.08,
            base_color_path=PAPER / "Paper001_1K-JPG_Color.jpg",
            normal_path=PAPER / "Paper001_1K-JPG_NormalGL.jpg",
        ),
        "shadow": mat_principled("V1 matte ink cut shadow", (0.018, 0.015, 0.012, 1), roughness=0.9),
        "lacquer": mat_principled("V1 deep lacquer black", (0.028, 0.024, 0.020, 1), roughness=0.62),
        "walnut": mat_principled("V1 warm oiled walnut subhall joinery", (0.23, 0.145, 0.075, 1), roughness=0.78),
        "pale_wood": mat_principled("V1 pale birch paper frame", (0.46, 0.34, 0.20, 1), roughness=0.82),
        "paper_amber": mat_principled(
            "V1 amber backlit archive paper",
            (0.94, 0.78, 0.50, 0.72),
            roughness=0.84,
            alpha=0.72,
            emission=(1.0, 0.68, 0.34, 1),
            emission_strength=0.52,
            base_color_path=PAPER / "Paper001_1K-JPG_Color.jpg",
            normal_path=PAPER / "Paper001_1K-JPG_NormalGL.jpg",
        ),
        "paper_milk": mat_principled(
            "V1 milk rice paper matte body",
            (0.78, 0.72, 0.60, 0.64),
            roughness=0.92,
            alpha=0.64,
            emission=(0.74, 0.55, 0.34, 1),
            emission_strength=0.16,
            base_color_path=PAPER / "Paper001_1K-JPG_Color.jpg",
            normal_path=PAPER / "Paper001_1K-JPG_NormalGL.jpg",
        ),
        "stone_dark": mat_principled(
            "V1 dark honed stone block",
            (0.075, 0.078, 0.073, 1),
            roughness=0.83,
            base_color_path=POLYHAVEN / "brushed_concrete_diff_2k.jpg",
            normal_path=POLYHAVEN / "brushed_concrete_nor_gl_2k.jpg",
        ),
        "stone_warm": mat_principled(
            "V1 warm carved basalt edge",
            (0.16, 0.15, 0.125, 1),
            roughness=0.86,
            base_color_path=POLYHAVEN / "brushed_concrete_diff_2k.jpg",
            normal_path=POLYHAVEN / "brushed_concrete_nor_gl_2k.jpg",
        ),
        "copper": mat_principled("V1 aged copper hairline", (0.34, 0.20, 0.10, 1), roughness=0.64, metallic=0.10),
        "cinnabar": mat_principled("V1 restrained cinnabar lacquer", (0.45, 0.055, 0.035, 1), roughness=0.68),
        "ink_wash": mat_principled("V1 translucent ink wash veil", (0.045, 0.052, 0.047, 0.42), roughness=0.94, alpha=0.42),
        "sage": mat_principled("V1 muted jade mineral pigment", (0.18, 0.34, 0.28, 1), roughness=0.78),
        "teal": mat_principled(
            "V1 restrained teal data light",
            (0.06, 0.48, 0.45, 1),
            roughness=0.42,
            emission=(0.08, 0.76, 0.70, 1),
            emission_strength=0.8,
        ),
        "glass": mat_principled("V1 low iron mist glass", (0.55, 0.72, 0.68, 0.28), roughness=0.36, alpha=0.28),
        "invisible": mat_principled("V1 runtime invisible proxy", (0, 0, 0, 0.02), roughness=1, alpha=0.02),
    }


def add_contract_nodes(collections, mats):
    nodes = collections["Contract"]
    add_empty("SPAWN_main_entry", [0, 1.62, 42], nodes, yaw=0.0, extras={"yaw": 0.0, "pitch": -0.035, "navType": "spawn"})
    navs = {
        "NAV_cloud_court": [0, 1.62, 8],
        "NAV_origin": [-34, 1.62, 22],
        "NAV_regions": [32, 1.62, 23],
        "NAV_craft": [42, 1.62, -10],
        "NAV_characters": [-38, 1.62, -11],
        "NAV_heritage": [-13, 1.62, -31],
        "NAV_ai_lab": [25, 1.62, -31],
    }
    for name, pos in navs.items():
        add_empty(name, pos, nodes, yaw=yaw_to_face(pos, [0, 1.62, 8]), extras={"navType": "nav"})

    zone_specs = {
        "origin": ([-34, 3, 22], [30, 6, 22], 24, 11, 38),
        "regions": ([32, 3, 23], [32, 6, 22], 24, 11, 38),
        "craft": ([42, 3, -10], [28, 6, 24], 24, 11, 38),
        "characters": ([-38, 3, -11], [30, 6, 26], 24, 11, 38),
        "heritage": ([-13, 3, -31], [30, 6, 20], 24, 11, 38),
        "ai-lab": ([25, 3, -31], [28, 6, 20], 24, 11, 38),
    }
    for zone_id, (center, size, preload, active, release) in zone_specs.items():
        obj = add_box(f"ZONE_{zone_id}", center, size, mats["invisible"], nodes, shadow=False)
        obj["zoneId"] = zone_id
        obj["preloadRadius"] = preload
        obj["activeRadius"] = active
        obj["releaseRadius"] = release

    collision = collections["Collision"]
    add_box("COLLISION_cloud_court_water_mirror", [0, 0.55, 8], [14.2, 1.1, 9.2], mats["invisible"], collision, shadow=False)
    add_box("COLLISION_regions_low_topographic_table", [32, 0.58, 23], [12.5, 1.16, 7.4], mats["invisible"], collision, shadow=False)
    add_box("COLLISION_craft_curved_process_workbench", [42, 0.6, -10], [15.0, 1.2, 7.8], mats["invisible"], collision, shadow=False)
    add_box("COLLISION_ai_lab_central_screen", [25, 0.72, -31], [8.6, 1.44, 5.0], mats["invisible"], collision, shadow=False)


def add_floor_and_ceiling(collections, mats):
    arch = collections["Architecture"]
    route = collections["Projection"]
    floor = add_box("V1_museum_floor_single_dark_honed_stone_plane", [0, -0.055, 0], [124, 0.11, 100], mats["floor"], arch, bevel=0.02, shadow=False, textured=True)
    add_uv_cube_projection(floor, scale=10)

    add_disc("V1_cloud_court_sunken_inkstone_oval", [0, 0.07, 8], 7.0, 4.6, mats["lacquer"], arch, vertices=160, thickness=0.105, bevel=0.025)
    add_disc("V1_cloud_court_inner_water_sheen", [0, 0.13, 8], 5.8, 3.5, mats["glass"], arch, vertices=160, thickness=0.025, bevel=0.01)

    for angle in range(0, 360, 18):
        radius = 22 + 4 * math.sin(math.radians(angle * 2))
        x = math.sin(math.radians(angle)) * radius
        z = 8 + math.cos(math.radians(angle)) * radius * 0.72
        yaw = math.radians(angle) + math.pi / 2
        add_box(f"V1_floor_inlaid_hairline_arc_{angle:03d}", [x, 0.025, z], [3.2, 0.012, 0.026], mats["copper"], route, yaw=yaw, bevel=0.001, shadow=False)

    for i, (x, z, length, yaw) in enumerate([
        (-16, 18, 30, -0.42),
        (17, 18, 30, 0.42),
        (-19, -3, 31, 0.70),
        (23, -3, 31, -0.74),
        (-8, -15, 28, 0.2),
        (13, -15, 28, -0.2),
    ], start=1):
        add_box(f"V1_floor_route_aged_copper_thread_{i:02d}", [x, 0.035, z], [length, 0.014, 0.035], mats["copper"], route, yaw=yaw, bevel=0.001, shadow=False)

    add_box("V1_high_dark_timber_entry_compression_beam", [0, 3.6, 45.2], [22.0, 1.05, 8.8], mats["wood"], arch, bevel=0.05, textured=True)
    add_box("V1_entry_left_deep_timber_cheek", [-11.4, 2.05, 44.6], [0.82, 4.1, 11.8], mats["wood"], arch, bevel=0.04, textured=True)
    add_box("V1_entry_right_deep_timber_cheek", [11.4, 2.05, 44.6], [0.82, 4.1, 11.8], mats["wood"], arch, bevel=0.04, textured=True)
    add_box("V1_entry_left_vertical_rice_paper_slit", [-7.6, 2.38, 37.4], [0.18, 2.7, 0.045], mats["paper_lit"], route, bevel=0.01, shadow=False, textured=True)
    add_box("V1_entry_right_vertical_rice_paper_slit", [7.6, 2.38, 37.4], [0.18, 2.7, 0.045], mats["paper_lit"], route, bevel=0.01, shadow=False, textured=True)
    add_label("V1_entry_floor_identity_engraved_copper", "CLOUD SHADOW", [0, 0.17, 36.2], 0.33, mats["copper"], route, yaw=0)


def add_curved_membrane(name, center, radius, width, height, start_deg, end_deg, material, collection, segments=28, y=2.6, top_variation=0.0, shadow=False):
    vertices = []
    faces = []
    for i in range(segments + 1):
        t = i / segments
        angle = math.radians(start_deg + (end_deg - start_deg) * t)
        ripple = math.sin(t * math.pi * 4.0) * 0.10
        x = center[0] + math.sin(angle) * (radius + ripple)
        z = center[2] + math.cos(angle) * (radius + ripple) * 0.76
        bottom = y - height / 2 + math.sin(t * math.pi * 2) * top_variation
        top = y + height / 2 + math.cos(t * math.pi * 3) * top_variation
        vertices.append(to_blender_location([x, bottom, z]))
        vertices.append(to_blender_location([x, top, z]))
    for i in range(segments):
        faces.append((i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2))
    mesh = bpy.data.meshes.new(f"{name}_mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    assign(obj, material)
    obj.data.uv_layers.new(name="V1_membrane_uv")
    uv = obj.data.uv_layers.active.data
    for poly in obj.data.polygons:
        for loop_index in poly.loop_indices:
            vi = mesh.loops[loop_index].vertex_index
            u = (vi // 2) / segments * width
            v = vi % 2
            uv[loop_index].uv = (u, v)
    if hasattr(obj, "visible_shadow"):
        obj.visible_shadow = shadow
    collection.objects.link(obj)
    return obj


def add_shadow_puppet(name, pos, scale, material, collection, yaw=0.0, style=0, alpha_panel=False):
    group = bpy.data.objects.new(name, None)
    group.empty_display_size = 0.4
    group.empty_display_type = "PLAIN_AXES"
    group.location = to_blender_location(pos)
    group.rotation_euler = (0, 0, yaw)
    collection.objects.link(group)

    def part(part_name, local, size, mat=material, rot=0.0, bevel=0.01):
        world = [pos[0] + local[0] * scale, pos[1] + local[1] * scale, pos[2] + local[2] * scale]
        obj = add_box(f"{name}_{part_name}", world, [size[0] * scale, size[1] * scale, size[2] * scale], mat, collection, yaw=yaw + rot, bevel=bevel, shadow=False)
        obj.parent = group
        return obj

    head_radius = 0.18 * scale
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=head_radius, location=to_blender_location([pos[0], pos[1] + 0.95 * scale, pos[2]]))
    head = bpy.context.object
    head.name = f"{name}_pierced_round_head"
    assign(head, material)
    head.scale.z = 0.20
    head.rotation_euler[2] = yaw
    link_to(collection, head)
    head.parent = group

    part("slender_torso", [0, 0.55, 0], [0.28, 0.70, 0.032], rot=0.05 * style)
    part("left_sleeve_arc", [-0.25, 0.55, 0], [0.14, 0.64, 0.028], rot=0.42)
    part("right_sleeve_arc", [0.25, 0.55, 0], [0.14, 0.64, 0.028], rot=-0.36)
    part("left_leg", [-0.10, 0.08, 0], [0.11, 0.48, 0.024], rot=-0.18)
    part("right_leg", [0.12, 0.08, 0], [0.11, 0.46, 0.024], rot=0.22)
    part("cinnabar_belt", [0, 0.43, -0.003], [0.38, 0.055, 0.038], mat=bpy.data.materials.get("V1 restrained cinnabar lacquer") or material)

    for j in range(4):
        x = (-0.16 + j * 0.105) * scale
        part(f"openwork_cut_{j+1}", [x / scale, 0.70 + (j % 2) * 0.11, -0.004], [0.045, 0.045, 0.04], mat=bpy.data.materials.get("V1 lit rice paper warm projection membrane") or material, rot=0.4 * j, bevel=0.004)

    if alpha_panel:
        part("faint_paper_shadow_backing", [0, 0.55, -0.035], [0.82, 1.50, 0.018], mat=bpy.data.materials.get("V1 external ambientCG Paper001 translucent membrane") or material, bevel=0.004)

    return group


def add_wavy_panel(name, pos, width, height, material, collection, yaw=0.0, segments=16, top_variation=0.08, bottom_variation=0.0, depth_variation=0.0, skew=0.0, shadow=False):
    vertices = []
    faces = []
    for i in range(segments + 1):
        t = i / segments
        x = -width / 2 + width * t + (t - 0.5) * skew
        depth = math.sin(t * math.pi * 2.0) * depth_variation
        bottom = math.sin(t * math.pi * 2.0 + 1.1) * bottom_variation
        top = height + math.sin(t * math.pi * 2.0) * top_variation + math.cos(t * math.pi * 5.0) * top_variation * 0.35
        vertices.append((x, depth, bottom))
        vertices.append((x, depth, top))
    for i in range(segments):
        faces.append((i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2))

    mesh = bpy.data.meshes.new(f"{name}_mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = to_blender_location(pos)
    obj.rotation_euler = (0, 0, yaw)
    assign(obj, material)
    obj.data.uv_layers.new(name="V1_wavy_panel_uv")
    uv = obj.data.uv_layers.active.data
    for poly in obj.data.polygons:
        for loop_index in poly.loop_indices:
            vi = mesh.loops[loop_index].vertex_index
            uv[loop_index].uv = ((vi // 2) / segments, vi % 2)
    if hasattr(obj, "visible_shadow"):
        obj.visible_shadow = shadow
    collection.objects.link(obj)
    return obj


def add_horizontal_rod(name, pos, length, radius, material, collection, yaw=0.0, vertices=40, shadow=True):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices,
        radius=radius,
        depth=length,
        location=to_blender_location(pos),
        rotation=(0, math.radians(90), yaw),
    )
    obj = bpy.context.object
    obj.name = name
    obj.data.name = f"{name}_mesh"
    assign(obj, material)
    if hasattr(obj, "visible_shadow"):
        obj.visible_shadow = shadow
    return link_to(collection, obj)


def add_curve_line(name, points, material, collection, bevel=0.018, resolution=3):
    curve = bpy.data.curves.new(f"{name}_curve", "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = resolution
    curve.bevel_depth = bevel
    curve.bevel_resolution = 3
    spline = curve.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for point, value in zip(spline.points, points):
        point.co = (*to_blender_location(value), 1)
    obj = bpy.data.objects.new(name, curve)
    assign(obj, material)
    collection.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.object
    obj.name = name
    obj.data.name = f"{name}_mesh"
    return link_to(collection, obj)


def add_panel_ribs(prefix, center, width, height, count, material, collection, yaw=0.0, radius=0.035):
    for i in range(count):
        t = 0 if count == 1 else i / (count - 1)
        x = center[0] + (t - 0.5) * width
        z = center[2] + math.sin((t - 0.5) * math.pi) * 0.18
        add_box(f"{prefix}_vertical_rib_{i+1:02d}", [x, center[1] + height / 2, z], [radius, height, radius], material, collection, yaw=yaw, bevel=radius * 0.5, shadow=False)


def add_floor_brush(name, start, end, material, collection, width=0.026, pieces=16, wobble=0.18):
    points = []
    for i in range(pieces):
        t = i / (pieces - 1)
        x = start[0] + (end[0] - start[0]) * t + math.sin(t * math.pi * 3.0) * wobble
        z = start[2] + (end[2] - start[2]) * t + math.cos(t * math.pi * 2.0) * wobble * 0.35
        y = start[1] + (end[1] - start[1]) * t
        points.append([x, y, z])
    return add_curve_line(name, points, material, collection, bevel=width)


def add_cloud_court(collections, mats):
    arch = collections["Architecture"]
    route = collections["Projection"]
    center = [0, 2.8, 8]
    screen_specs = [
        ("front_left_thin_veil", 8.4, -62, -22, 2.45, 2.45),
        ("front_right_thin_veil", 8.8, 22, 62, 2.48, 2.38),
        ("rear_high_thin_veil", 12.2, 150, 210, 3.05, 1.95),
        ("low_cross_thin_veil", 6.2, 242, 296, 2.18, 1.90),
    ]
    for key, radius, start, end, y, height in screen_specs:
        add_curved_membrane(f"V1_cloud_court_curved_rice_paper_membrane_{key}", [0, 0, 8], radius, 1.0, height, start, end, mats["paper_cloud"], route, segments=30, y=y, top_variation=0.08)

    for i, (angle, scale, style) in enumerate([(-42, 1.05, 0), (-18, 0.86, 1), (14, 1.15, 2), (38, 0.92, 1), (172, 1.05, 2)], start=1):
        radius = 8.3 if angle < 90 else 10.5
        x = math.sin(math.radians(angle)) * radius
        z = 8 + math.cos(math.radians(angle)) * radius * 0.76
        yaw = yaw_to_face([x, 2.0, z], [0, 2.0, 8])
        add_shadow_puppet(f"V1_cloud_court_shadow_puppet_guardian_{i:02d}", [x, 1.35, z], scale, mats["shadow"], arch, yaw=yaw, style=style)

    for i in range(10):
        angle = math.radians(i * 36)
        x = math.sin(angle) * 6.8
        z = 8 + math.cos(angle) * 4.5
        yaw = angle + math.pi / 2
        add_box(f"V1_cloud_court_low_lacquer_ledger_{i:02d}", [x, 0.34, z], [1.6, 0.32, 0.22], mats["lacquer"], arch, yaw=yaw, bevel=0.035, textured=True)


def add_subgallery_landmarks(collections, mats):
    arch = collections["Architecture"]
    route = collections["Projection"]
    center = [0, 1.7, 8]

    # The landmarks sit close to the court so the six sub-gallery directions read before the user walks into them.
    origin = [-12.4, 1.75, 18.0]
    origin_yaw = yaw_to_face(origin, center)
    add_floor_brush("V1_landmark_origin_court_to_scroll_brush", [-2.4, 0.062, 11.9], [-11.2, 0.062, 16.2], mats["copper"], route, width=0.016, pieces=16, wobble=0.16)
    add_wavy_panel("V1_landmark_origin_tall_unfurled_scroll_a", [-12.6, 0.58, 17.6], 4.2, 4.7, mats["paper_amber"], arch, yaw=origin_yaw, segments=18, top_variation=0.20, bottom_variation=0.05, depth_variation=0.04, skew=0.22, shadow=False)
    add_wavy_panel("V1_landmark_origin_tall_unfurled_scroll_b", [-10.8, 0.72, 17.15], 2.6, 4.25, mats["paper_milk"], arch, yaw=origin_yaw - 0.06, segments=14, top_variation=0.18, depth_variation=0.03, shadow=False)
    add_horizontal_rod("V1_landmark_origin_scroll_top_bamboo", [-12.45, 5.36, 17.55], 4.9, 0.075, mats["pale_wood"], arch, yaw=origin_yaw, shadow=False)
    for i in range(5):
        add_box(f"V1_landmark_origin_low_archive_volume_{i+1:02d}", [-14.3 + i * 0.62, 0.66, 15.95 + math.sin(i) * 0.12], [0.36, 0.95 + (i % 2) * 0.18, 0.22], mats["walnut" if i % 2 else "cinnabar"], arch, yaw=origin_yaw, bevel=0.018, shadow=False)

    regions = [12.4, 1.75, 18.0]
    regions_yaw = yaw_to_face(regions, center)
    add_floor_brush("V1_landmark_regions_court_to_map_brush", [2.4, 0.063, 11.9], [11.3, 0.063, 16.2], mats["teal"], route, width=0.016, pieces=16, wobble=0.16)
    for i, (rx, rz, y) in enumerate([(3.7, 1.7, 0.18), (2.9, 1.25, 0.36), (2.0, 0.82, 0.54)], start=1):
        add_disc(f"V1_landmark_regions_near_court_topographic_slab_{i:02d}", [12.2, y, 17.35], rx, rz, mats["stone_warm" if i == 1 else "stone_dark"], arch, vertices=88, thickness=0.13, bevel=0.038)
    add_wavy_panel("V1_landmark_regions_tall_cool_map_sail", [12.4, 1.00, 16.95], 4.2, 4.05, mats["paper_cool"], arch, yaw=regions_yaw, segments=18, top_variation=0.20, bottom_variation=0.04, depth_variation=0.06, skew=-0.18, shadow=False)
    for i, scale in enumerate([1.0, 0.68, 0.42], start=1):
        pts = []
        for j in range(36):
            a = j / 35 * math.pi * 2
            pts.append([12.2 + math.sin(a) * 2.8 * scale, 0.72 + i * 0.018, 17.35 + math.cos(a) * 1.12 * scale])
        add_curve_line(f"V1_landmark_regions_visible_contour_{i:02d}", pts, mats["teal" if i == 2 else "copper"], route, bevel=0.010)

    characters = [-13.7, 1.75, 6.1]
    characters_yaw = yaw_to_face(characters, center)
    add_floor_brush("V1_landmark_characters_court_to_forest_brush", [-3.0, 0.062, 8.0], [-11.8, 0.062, 6.25], mats["copper"], route, width=0.014, pieces=14, wobble=0.17)
    add_horizontal_rod("V1_landmark_characters_hanging_shadow_rail", [-13.8, 4.9, 5.85], 7.0, 0.052, mats["pale_wood"], arch, yaw=characters_yaw, shadow=False)
    for i, offset in enumerate([-3.0, -2.05, -1.1, -0.15, 0.8, 1.75, 2.7], start=1):
        z = 5.72 - (i % 2) * 0.34
        add_wavy_panel(f"V1_landmark_characters_near_hide_leaf_{i:02d}", [-13.7 + offset, 0.78, z], 0.86, 3.45 + (i % 3) * 0.18, mats["paper_milk" if i % 3 else "leather"], arch, yaw=characters_yaw + (i - 4) * 0.015, segments=8, top_variation=0.13, bottom_variation=0.04, depth_variation=0.02, shadow=False)
        add_shadow_puppet(f"V1_landmark_character_shadow_large_{i:02d}", [-13.7 + offset, 1.14, z - 0.035], 0.83 + (i % 2) * 0.06, mats["shadow"], arch, yaw=characters_yaw, style=i % 3)

    craft = [13.7, 1.75, 6.1]
    craft_yaw = yaw_to_face(craft, center)
    add_floor_brush("V1_landmark_craft_court_to_workbench_brush", [3.0, 0.062, 8.0], [11.8, 0.062, 6.25], mats["copper"], route, width=0.014, pieces=14, wobble=0.17)
    add_box("V1_landmark_craft_near_leather_worktable", [13.7, 0.60, 5.9], [6.8, 0.40, 1.85], mats["leather"], arch, yaw=craft_yaw, bevel=0.07, textured=True)
    add_box("V1_landmark_craft_near_stone_table_base", [13.7, 0.36, 5.9], [7.25, 0.20, 2.15], mats["stone_warm"], arch, yaw=craft_yaw, bevel=0.07, textured=True)
    for i in range(8):
        x = 10.85 + i * 0.82
        add_wavy_panel(f"V1_landmark_craft_process_page_{i+1:02d}", [x, 1.0, 4.88 + math.sin(i) * 0.13], 0.52, 2.72 + (i % 3) * 0.16, mats["paper_amber" if i in (1, 5) else "paper_milk"], arch, yaw=craft_yaw + (i - 3.5) * 0.015, segments=7, top_variation=0.11, depth_variation=0.02, shadow=False)
        add_box(f"V1_landmark_craft_carving_tool_line_{i+1:02d}", [11.1 + i * 0.76, 0.98, 6.82 + math.sin(i) * 0.08], [0.56, 0.040, 0.09], mats["pale_wood" if i % 2 else "copper"], arch, yaw=craft_yaw + 0.34, bevel=0.004, shadow=False)

    heritage = [-7.8, 1.75, -3.9]
    heritage_yaw = yaw_to_face(heritage, center)
    add_floor_brush("V1_landmark_heritage_court_to_memory_wall_brush", [-1.7, 0.062, 4.1], [-7.1, 0.062, -1.7], mats["copper"], route, width=0.014, pieces=14, wobble=0.14)
    add_wavy_panel("V1_landmark_heritage_near_oral_memory_wall", [-7.8, 0.76, -3.85], 5.4, 3.65, mats["paper_milk"], arch, yaw=heritage_yaw, segments=18, top_variation=0.18, bottom_variation=0.05, depth_variation=0.05, skew=0.12, shadow=False)
    for i in range(5):
        x = -10.0 + i * 1.08
        add_box(f"V1_landmark_heritage_warm_portrait_lantern_{i+1:02d}", [x, 2.12, -3.0 - (i % 2) * 0.18], [0.68, 1.64, 0.052], mats["paper_amber"], arch, yaw=heritage_yaw, bevel=0.008, shadow=False, textured=True)
        add_shadow_puppet(f"V1_landmark_heritage_person_shadow_{i+1:02d}", [x, 1.20, -3.04], 0.40, mats["shadow"], arch, yaw=heritage_yaw, style=i)

    ai = [7.8, 1.75, -3.9]
    ai_yaw = yaw_to_face(ai, center)
    add_floor_brush("V1_landmark_ai_court_to_mist_screen_brush", [1.7, 0.062, 4.1], [7.1, 0.062, -1.7], mats["teal"], route, width=0.014, pieces=14, wobble=0.14)
    add_wavy_panel("V1_landmark_ai_near_mist_generation_screen", [7.8, 0.82, -3.85], 5.2, 3.75, mats["paper_cool"], arch, yaw=ai_yaw, segments=18, top_variation=0.18, bottom_variation=0.04, depth_variation=0.07, skew=-0.12, shadow=False)
    add_wavy_panel("V1_landmark_ai_ink_veil_inside_screen", [7.8, 0.72, -4.16], 4.3, 3.05, mats["ink_wash"], arch, yaw=ai_yaw, segments=14, top_variation=0.12, depth_variation=0.04, shadow=False)
    add_box("V1_landmark_ai_soft_hide_console", [7.8, 0.54, -2.55], [4.4, 0.30, 1.34], mats["leather"], arch, yaw=ai_yaw, bevel=0.06, textured=True)
    for i in range(9):
        angle = math.radians(210 - i * 22)
        x = 7.8 + math.sin(angle) * 2.05
        z = -2.46 + math.cos(angle) * 0.92
        add_disc(f"V1_landmark_ai_near_co_creation_pad_{i+1:02d}", [x, 0.32, z], 0.30, 0.16, mats["glass"], arch, vertices=40, thickness=0.035, bevel=0.004)
        add_box(f"V1_landmark_ai_near_teal_status_line_{i+1:02d}", [x, 0.48, z], [0.42, 0.03, 0.03], mats["teal"], arch, yaw=ai_yaw + angle, bevel=0.002, shadow=False)


def add_subgallery_gateways(collections, mats):
    arch = collections["Architecture"]
    route = collections["Projection"]
    center = [0, 1.8, 8]

    # Origin: a readable archive-scroll vestibule, not a dark pier.
    origin_gate = [-17.2, 1.8, 21.2]
    origin_yaw = yaw_to_face(origin_gate, center)
    add_floor_brush("V1_gateway_origin_floor_brush_from_court", [0, 0.055, 11.4], [-16.9, 0.055, 18.8], mats["copper"], route, width=0.012, pieces=18, wobble=0.22)
    for i, shift in enumerate([-0.42, -0.18, 0.12]):
        add_wavy_panel(
            f"V1_gateway_origin_layered_unrolled_archive_sheet_{i+1:02d}",
            [-17.2 + shift * 1.8, 0.58, 20.8 + i * 0.24],
            7.4 - i * 0.55,
            3.65 + i * 0.14,
            mats["paper_amber" if i == 0 else "paper_milk"],
            arch,
            yaw=origin_yaw + shift * 0.05,
            segments=22,
            top_variation=0.16,
            bottom_variation=0.035,
            depth_variation=0.055,
            skew=0.28,
            shadow=False,
        )
    add_horizontal_rod("V1_gateway_origin_top_bamboo_scroll_rod", [-17.25, 4.34, 20.88], 8.2, 0.09, mats["pale_wood"], arch, yaw=origin_yaw, shadow=False)
    add_horizontal_rod("V1_gateway_origin_low_bamboo_scroll_rod", [-17.25, 0.64, 20.88], 8.0, 0.07, mats["pale_wood"], arch, yaw=origin_yaw, shadow=False)
    for i in range(9):
        x = -21.0 + i * 0.92
        h = 0.82 + math.sin(i * 0.8) * 0.18
        add_box(f"V1_gateway_origin_warm_archive_spine_{i+1:02d}", [x, 0.63 + h / 2, 18.7 + math.sin(i) * 0.18], [0.24, h, 0.20], mats["walnut" if i % 3 else "cinnabar"], arch, yaw=origin_yaw, bevel=0.022, shadow=False)
    for i, (x, z) in enumerate([(-19.8, 20.62), (-16.1, 20.5), (-18.0, 21.0)], start=1):
        add_box(f"V1_gateway_origin_cinnabar_archive_seal_{i:02d}", [x, 2.45 + i * 0.14, z], [0.44, 0.44, 0.026], mats["cinnabar"], arch, yaw=origin_yaw + 0.04 * i, bevel=0.012, shadow=False)
    add_label("V1_gateway_origin_title_floor", "ORIGIN ARCHIVE", [-17.2, 0.07, 16.9], 0.28, mats["copper"], route, yaw=origin_yaw)

    # Regions: a carved terrain island with a suspended map sail.
    regions_gate = [17.9, 1.8, 21.4]
    regions_yaw = yaw_to_face(regions_gate, center)
    add_floor_brush("V1_gateway_regions_floor_brush_from_court", [0, 0.056, 11.2], [17.2, 0.056, 18.7], mats["teal"], route, width=0.012, pieces=18, wobble=0.20)
    for i, (rx, rz, y) in enumerate([(4.9, 2.55, 0.20), (4.15, 2.04, 0.36), (3.15, 1.48, 0.52)], start=1):
        add_disc(f"V1_gateway_regions_stacked_terrain_island_{i:02d}", [17.9 + math.sin(i) * 0.12, y, 20.9 + math.cos(i) * 0.08], rx, rz, mats["stone_warm" if i == 1 else "stone_dark"], arch, vertices=96, thickness=0.16, bevel=0.045)
    for i, scale in enumerate([1.0, 0.78, 0.55, 0.35], start=1):
        pts = []
        for j in range(44):
            a = j / 43 * math.pi * 2
            pts.append([17.9 + math.sin(a) * 4.0 * scale + math.sin(a * 3) * 0.12, 0.68 + i * 0.015, 20.9 + math.cos(a) * 1.82 * scale + math.cos(a * 2) * 0.08])
        add_curve_line(f"V1_gateway_regions_copper_topography_contour_{i:02d}", pts, mats["teal" if i == 2 else "copper"], route, bevel=0.009)
    add_wavy_panel(
        "V1_gateway_regions_suspended_shanshui_map_sail",
        [17.9, 1.10, 20.1],
        7.2,
        3.55,
        mats["paper_cool"],
        arch,
        yaw=regions_yaw,
        segments=24,
        top_variation=0.18,
        bottom_variation=0.04,
        depth_variation=0.08,
        skew=-0.34,
        shadow=False,
    )
    for i in range(7):
        x = 15.0 + i * 0.92
        z = 19.65 + math.sin(i * 0.9) * 0.22
        add_box(f"V1_gateway_regions_jade_coordinate_pin_{i+1:02d}", [x, 1.38 + (i % 2) * 0.18, z], [0.10, 0.82, 0.035], mats["teal"], arch, yaw=regions_yaw, bevel=0.006, shadow=False)
    add_label("V1_gateway_regions_title_floor", "REGIONS MAP", [17.7, 0.07, 16.8], 0.28, mats["teal"], route, yaw=regions_yaw)

    # Craft: a workbench with process leaves rising behind it.
    craft_gate = [23.0, 1.8, -2.5]
    craft_yaw = yaw_to_face(craft_gate, center)
    add_floor_brush("V1_gateway_craft_floor_thread_from_court", [5.1, 0.054, 6.3], [20.0, 0.054, -1.4], mats["copper"], route, width=0.012, pieces=18, wobble=0.25)
    add_box("V1_gateway_craft_burnished_leather_cutting_table", [23.0, 0.58, -2.5], [7.8, 0.42, 2.2], mats["leather"], arch, yaw=craft_yaw, bevel=0.075, textured=True)
    add_box("V1_gateway_craft_warm_stone_table_shadow", [23.0, 0.36, -2.5], [8.4, 0.20, 2.55], mats["stone_warm"], arch, yaw=craft_yaw, bevel=0.08, textured=True)
    for i in range(8):
        x = 19.7 + i * 0.95
        z = -4.0 + math.sin(i / 7 * math.pi) * 0.85
        add_wavy_panel(
            f"V1_gateway_craft_backlit_process_leaf_{i+1:02d}",
            [x, 1.0, z],
            0.72,
            2.15 + (i % 3) * 0.16,
            mats["paper_amber" if i in (2, 5) else "paper_milk"],
            arch,
            yaw=craft_yaw + (i - 3.5) * 0.025,
            segments=8,
            top_variation=0.10,
            depth_variation=0.02,
            shadow=False,
        )
        add_box(f"V1_gateway_craft_low_bone_tool_shadow_{i+1:02d}", [20.0 + i * 0.82, 0.91, -1.7 + math.sin(i) * 0.22], [0.62, 0.045, 0.10], mats["pale_wood" if i % 2 else "copper"], arch, yaw=craft_yaw + 0.34, bevel=0.006, shadow=False)
    add_wavy_panel("V1_gateway_craft_dark_hide_pattern_offcut", [23.8, 0.86, -2.58], 2.4, 0.78, mats["ink_wash"], arch, yaw=craft_yaw + 0.12, segments=12, top_variation=0.08, bottom_variation=0.04, shadow=False)
    add_label("V1_gateway_craft_title_floor", "CRAFT PROCESS", [21.7, 0.07, 0.1], 0.28, mats["copper"], route, yaw=craft_yaw)

    # Characters: a dense puppet forest, scaled to read from the court.
    characters_gate = [-22.5, 1.8, -2.2]
    characters_yaw = yaw_to_face(characters_gate, center)
    add_floor_brush("V1_gateway_characters_floor_thread_from_court", [-5.4, 0.054, 6.0], [-20.1, 0.054, -1.0], mats["copper"], route, width=0.012, pieces=18, wobble=0.28)
    for i, offset in enumerate([-4.0, -3.0, -1.8, -0.75, 0.35, 1.42, 2.55, 3.55, 4.4], start=1):
        leaf_z = -2.7 - (i % 3) * 0.48
        add_wavy_panel(
            f"V1_gateway_characters_translucent_hide_leaf_{i:02d}",
            [-22.5 + offset, 0.72, leaf_z],
            0.92 + (i % 2) * 0.16,
            3.10 + (i % 4) * 0.22,
            mats["paper_milk" if i % 3 else "leather"],
            arch,
            yaw=characters_yaw + (i - 5) * 0.018,
            segments=8,
            top_variation=0.12,
            bottom_variation=0.035,
            depth_variation=0.025,
            shadow=False,
        )
        add_shadow_puppet(f"V1_gateway_character_large_shadow_figure_{i:02d}", [-22.5 + offset, 1.02, leaf_z - 0.035], 0.78 + (i % 4) * 0.06, mats["shadow"], arch, yaw=characters_yaw, style=i % 3)
    add_horizontal_rod("V1_gateway_characters_overhead_puppet_rail", [-22.4, 4.18, -3.25], 9.9, 0.045, mats["pale_wood"], arch, yaw=characters_yaw, shadow=False)
    add_label("V1_gateway_characters_title_floor", "CHARACTER FOREST", [-22.7, 0.07, 0.4], 0.27, mats["copper"], route, yaw=characters_yaw)

    # Heritage: oral-memory paper wall with portrait lanterns.
    heritage_gate = [-7.6, 1.8, -15.7]
    heritage_yaw = yaw_to_face(heritage_gate, center)
    add_floor_brush("V1_gateway_heritage_floor_thread_from_court", [-1.2, 0.054, 2.1], [-7.4, 0.054, -12.5], mats["copper"], route, width=0.012, pieces=18, wobble=0.18)
    add_wavy_panel(
        "V1_gateway_heritage_broad_oral_memory_wall",
        [-7.6, 0.72, -16.0],
        8.0,
        3.35,
        mats["paper_milk"],
        arch,
        yaw=heritage_yaw,
        segments=24,
        top_variation=0.20,
        bottom_variation=0.05,
        depth_variation=0.06,
        skew=0.22,
        shadow=False,
    )
    for i in range(6):
        x = -10.7 + i * 1.28
        z = -15.45 - (i % 2) * 0.22
        add_box(f"V1_gateway_heritage_portrait_lantern_frame_{i+1:02d}", [x, 2.05, z], [0.82, 1.72, 0.055], mats["paper_amber"], arch, yaw=heritage_yaw, bevel=0.008, shadow=False, textured=True)
        add_shadow_puppet(f"V1_gateway_heritage_portrait_silhouette_{i+1:02d}", [x, 1.20, z - 0.035], 0.45, mats["shadow"], arch, yaw=heritage_yaw, style=i)
    for i in range(5):
        add_box(f"V1_gateway_heritage_low_memory_weight_{i+1:02d}", [-10.2 + i * 1.52, 0.70, -13.65], [0.72, 0.14, 0.32], mats["walnut" if i % 2 else "cinnabar"], arch, yaw=heritage_yaw, bevel=0.018, shadow=False)
    add_label("V1_gateway_heritage_title_floor", "LIVING HERITAGE", [-7.6, 0.07, -12.2], 0.27, mats["copper"], route, yaw=heritage_yaw)

    # AI Lab: paper-mist co-creation screen, deliberately not metal-heavy.
    ai_gate = [11.8, 1.8, -15.7]
    ai_yaw = yaw_to_face(ai_gate, center)
    add_floor_brush("V1_gateway_ai_floor_thread_from_court", [2.0, 0.054, 1.9], [11.3, 0.054, -12.4], mats["teal"], route, width=0.012, pieces=18, wobble=0.22)
    add_wavy_panel(
        "V1_gateway_ai_luminous_mist_paper_screen",
        [11.8, 0.88, -15.95],
        7.1,
        3.35,
        mats["paper_cool"],
        arch,
        yaw=ai_yaw,
        segments=24,
        top_variation=0.18,
        bottom_variation=0.04,
        depth_variation=0.09,
        skew=-0.18,
        shadow=False,
    )
    add_wavy_panel("V1_gateway_ai_ink_shadow_behind_mist_screen", [11.8, 0.76, -16.28], 6.2, 2.85, mats["ink_wash"], arch, yaw=ai_yaw, segments=18, top_variation=0.12, depth_variation=0.05, shadow=False)
    add_box("V1_gateway_ai_soft_hide_interface_table", [11.8, 0.56, -13.9], [5.9, 0.34, 1.85], mats["leather"], arch, yaw=ai_yaw, bevel=0.065, textured=True)
    for i in range(9):
        angle = math.radians(210 - i * 22)
        x = 11.8 + math.sin(angle) * 3.05
        z = -13.75 + math.cos(angle) * 1.35
        add_disc(f"V1_gateway_ai_low_paper_co_creation_pad_{i+1:02d}", [x, 0.33, z], 0.42, 0.22, mats["glass"], arch, vertices=48, thickness=0.045, bevel=0.006)
        add_box(f"V1_gateway_ai_teal_algorithm_edge_{i+1:02d}", [x, 0.50, z], [0.54, 0.035, 0.035], mats["teal"], arch, yaw=ai_yaw + angle, bevel=0.002, shadow=False)
    add_label("V1_gateway_ai_title_floor", "AI CO-CREATION", [11.8, 0.07, -12.1], 0.27, mats["teal"], route, yaw=ai_yaw)


def add_origin(collections, mats):
    arch = collections["Architecture"]
    anchors = collections["Anchors"]
    center = [-34, 1.8, 22]
    add_curved_membrane("V1_origin_deep_archive_ricepaper_backdrop", [-34, 0, 22], 11.8, 1.0, 3.6, 198, 342, mats["paper"], arch, segments=40, y=2.5, top_variation=0.08)
    add_curved_membrane("V1_origin_dark_timber_archive_spine", [-34, 0, 22], 13.0, 1.0, 2.8, 206, 334, mats["wood"], arch, segments=28, y=2.05, top_variation=0.04)

    for i in range(13):
        angle = math.radians(210 - i * 10.0)
        x = center[0] + math.sin(angle) * 10.3
        z = center[2] + math.cos(angle) * 7.6
        pos = [x, 2.20 + (i % 4) * 0.09, z]
        yaw = yaw_to_face(pos, center)
        add_box(f"V1_origin_floating_archive_leaf_{i+1:02d}", pos, [2.7, 2.0 + (i % 3) * 0.18, 0.035], mats["paper"], arch, yaw=yaw, bevel=0.006, shadow=False, textured=True)
        add_box(f"V1_origin_archive_ink_edge_{i+1:02d}", [x, 0.86, z], [0.38, 0.18, 0.05], mats["cinnabar" if i in (2, 7, 10) else "copper"], arch, yaw=yaw, bevel=0.01, shadow=False)
        add_empty(f"ANCHOR_origin_timeline_{i+1:03d}", pos, anchors, yaw=yaw, extras={"zoneId": "origin", "slotType": "image-panel", "slotIndex": i + 1}, size=0.45)

    add_label("V1_origin_floor_label_shadow_source", "ORIGIN", [-34, 0.06, 10.8], 0.38, mats["copper"], arch, yaw=0)


def add_regions(collections, mats):
    arch = collections["Architecture"]
    anchors = collections["Anchors"]
    center = [32, 1.8, 23]
    add_box("V1_regions_honed_stone_island_table", [32, 0.42, 23], [12.4, 0.72, 7.2], mats["stone_dark"], arch, bevel=0.11, textured=True)
    for i, offset in enumerate([-4.7, -3.1, -1.5, 0.4, 2.3, 4.0], start=1):
        add_box(f"V1_regions_carved_terrain_contour_{i:02d}", [32 + offset, 0.84 + i * 0.015, 23 + math.sin(i * 0.8) * 1.35], [2.2 + i * 0.22, 0.065, 0.18], mats["teal" if i % 3 == 0 else "copper"], arch, yaw=0.26 * math.sin(i), bevel=0.012, shadow=False)

    map_pos = [32, 2.9, 12.2]
    map_yaw = yaw_to_face(map_pos, center)
    add_curved_membrane("V1_regions_suspended_shanshui_data_paper", [32, 0, 23], 11.7, 1.0, 4.1, 151, 211, mats["paper_cool"], arch, segments=24, y=2.85, top_variation=0.06)
    add_empty("ANCHOR_regions_map_screen_001", map_pos, anchors, yaw=map_yaw, extras={"zoneId": "regions", "slotType": "map-layer", "slotIndex": 1}, size=0.55)

    for i in range(8):
        angle = math.radians(35 + i * 18)
        x = center[0] + math.sin(angle) * 12.4
        z = center[2] + math.cos(angle) * 8.2
        pos = [x, 2.12 + (i % 2) * 0.12, z]
        yaw = yaw_to_face(pos, center)
        add_box(f"V1_regions_vertical_county_light_tag_{i+1:02d}", pos, [2.15, 2.0, 0.038], mats["glass"], arch, yaw=yaw, bevel=0.006, shadow=False)
        add_box(f"V1_regions_teal_edge_pin_{i+1:02d}", [x, 0.9, z], [0.72, 0.05, 0.05], mats["teal"], arch, yaw=yaw, bevel=0.003, shadow=False)
        add_empty(f"ANCHOR_regions_branch_{i+1:03d}", pos, anchors, yaw=yaw, extras={"zoneId": "regions", "slotType": "image-panel", "slotIndex": i + 1}, size=0.44)

    add_label("V1_regions_floor_label_earth_pulse", "REGIONS", [32, 0.06, 34.7], 0.36, mats["teal"], arch, yaw=math.pi)


def add_craft(collections, mats):
    arch = collections["Architecture"]
    anchors = collections["Anchors"]
    center = [42, 1.8, -10]
    add_box("V1_craft_dark_stone_workbench_body", [42, 0.52, -10], [15.0, 0.54, 6.6], mats["stone_dark"], arch, yaw=-0.16, bevel=0.11, textured=True)
    add_box("V1_craft_leather_cutting_surface", [42, 0.86, -10], [13.8, 0.12, 5.6], mats["leather"], arch, yaw=-0.16, bevel=0.05, textured=True)

    steps = ["select", "prep", "draft", "transfer", "carve", "paint", "finish", "assemble"]
    for i, step in enumerate(steps):
        x = 35.2 + i * 1.95
        z = -15.2 + math.sin(i / 7 * math.pi) * 3.05
        pos = [x, 2.05, z]
        yaw = yaw_to_face(pos, [42, 1.8, -7.8])
        add_box(f"V1_craft_backlit_process_paper_{step}", pos, [2.25, 1.58, 0.035], mats["paper_lit"], arch, yaw=yaw, bevel=0.006, shadow=False, textured=True)
        add_box(f"V1_craft_small_carving_tool_{step}", [x - 0.25, 1.04, z + 0.82], [1.05, 0.055, 0.13], mats["copper"], arch, yaw=yaw + 0.34, bevel=0.004, shadow=False)
        add_box(f"V1_craft_lacquer_handle_{step}", [x + 0.38, 1.06, z + 0.55], [0.38, 0.08, 0.16], mats["cinnabar" if i % 3 == 0 else "lacquer"], arch, yaw=yaw - 0.28, bevel=0.01, shadow=False)
        add_empty(f"ANCHOR_craft_step_{step}_001", pos, anchors, yaw=yaw, extras={"zoneId": "craft", "slotType": "image-panel", "slotIndex": i + 1}, size=0.44)

    add_curved_membrane("V1_craft_soft_wall_of_cut_marks", [42, 0, -10], 11.0, 1.0, 2.6, 258, 338, mats["paper"], arch, segments=24, y=2.45, top_variation=0.08)
    add_label("V1_craft_floor_label_hand_process", "CRAFT", [42, 0.06, 2.0], 0.36, mats["copper"], arch, yaw=math.pi)


def add_characters(collections, mats):
    arch = collections["Architecture"]
    anchors = collections["Anchors"]
    center = [-38, 1.8, -11]
    index = 1
    for row, z in enumerate([-21.0, -15.5, -9.8, -4.1], start=1):
        count = 9
        start_x = -50.8 + (row % 2) * 1.25
        for col in range(count):
            x = start_x + col * 3.1
            pos = [x, 1.12, z]
            yaw = yaw_to_face([x, 2.2, z], center)
            panel_mat = mats["paper"] if index % 4 else mats["leather"]
            add_box(f"V1_characters_hanging_hide_leaf_{index:02d}", [x, 2.25 + ((row + col) % 3) * 0.10, z], [1.25, 2.7, 0.032], panel_mat, arch, yaw=yaw, bevel=0.006, shadow=False, textured=True)
            add_shadow_puppet(f"V1_character_shadow_figure_{index:02d}", [x, 1.08, z - 0.025], 0.78 + (index % 5) * 0.04, mats["shadow"], arch, yaw=yaw, style=index % 3)
            add_empty(f"ANCHOR_characters_vitrine_{index:03d}", [x, 2.35, z], anchors, yaw=yaw, extras={"zoneId": "characters", "slotType": "vitrine-item", "slotIndex": index}, size=0.36)
            index += 1

    add_curved_membrane("V1_characters_back_layer_paper_forest", [-38, 0, -11], 16.4, 1.0, 3.1, 32, 144, mats["paper"], arch, segments=36, y=2.35, top_variation=0.14)
    add_label("V1_characters_floor_label_lineage_forest", "CHARACTERS", [-38, 0.06, 2.2], 0.33, mats["copper"], arch, yaw=math.pi)


def add_heritage(collections, mats):
    arch = collections["Architecture"]
    anchors = collections["Anchors"]
    center = [-13, 1.8, -31]
    add_curved_membrane("V1_heritage_quiet_oral_history_scroll_wall", [-13, 0, -31], 14.2, 1.0, 3.3, 210, 330, mats["paper"], arch, segments=34, y=2.45, top_variation=0.07)

    for i in range(6):
        x = -25.0 + i * 4.7
        pos = [x, 2.34, -22.8]
        yaw = yaw_to_face(pos, center)
        add_box(f"V1_heritage_archive_text_leaf_{i+1:02d}", pos, [2.85, 2.0, 0.035], mats["paper"], arch, yaw=yaw, bevel=0.006, shadow=False, textured=True)
        add_box(f"V1_heritage_archive_low_lacquer_weight_{i+1:02d}", [x, 0.76, -22.8], [1.1, 0.16, 0.30], mats["lacquer"], arch, yaw=yaw, bevel=0.025, shadow=False, textured=True)
        add_empty(f"ANCHOR_heritage_archive_{i+1:03d}", pos, anchors, yaw=yaw, extras={"zoneId": "heritage", "slotType": "text-plaque", "slotIndex": i + 1}, size=0.42)

    for i in range(10):
        x = -26.0 + (i % 5) * 6.4
        z = -36.0 - (i // 5) * 4.8
        pos = [x, 2.25, z]
        yaw = yaw_to_face(pos, center)
        add_box(f"V1_heritage_person_lit_portrait_membrane_{i+1:02d}", pos, [2.05, 2.6, 0.035], mats["paper_lit"], arch, yaw=yaw, bevel=0.006, shadow=False, textured=True)
        add_shadow_puppet(f"V1_heritage_memory_silhouette_{i+1:02d}", [x, 1.15, z - 0.03], 0.62, mats["shadow"], arch, yaw=yaw, style=i % 3)
        add_empty(f"ANCHOR_heritage_person_{i+1:03d}", pos, anchors, yaw=yaw, extras={"zoneId": "heritage", "slotType": "image-panel", "slotIndex": i + 1}, size=0.38)

    add_label("V1_heritage_floor_label_living_memory", "HERITAGE", [-13, 0.06, -18.8], 0.34, mats["copper"], arch, yaw=math.pi)


def add_ai_lab(collections, mats):
    arch = collections["Architecture"]
    anchors = collections["Anchors"]
    center = [25, 1.8, -31]
    add_box("V1_ai_lab_dark_hide_interface_table", [25, 0.58, -31], [8.4, 0.46, 4.8], mats["leather"], arch, bevel=0.09, textured=True)
    add_curved_membrane("V1_ai_lab_generated_shadow_mist_screen", [25, 0, -31], 5.8, 1.0, 3.2, 142, 218, mats["paper_cool"], arch, segments=24, y=2.75, top_variation=0.08)

    for i in range(9):
        angle = math.radians(225 - i * 17)
        x = center[0] + math.sin(angle) * 11.0
        z = center[2] + math.cos(angle) * 7.1
        pos = [x, 2.15, z]
        yaw = yaw_to_face(pos, center)
        add_box(f"V1_ai_lab_station_mist_glass_leaf_{i+1:02d}", pos, [2.35, 1.65, 0.035], mats["glass"], arch, yaw=yaw, bevel=0.006, shadow=False)
        add_box(f"V1_ai_lab_station_teal_hairline_{i+1:02d}", [x, 1.02, z], [1.75, 0.04, 0.04], mats["teal"], arch, yaw=yaw, bevel=0.002, shadow=False)
        add_box(f"V1_ai_lab_station_lacquer_base_{i+1:02d}", [x, 0.57, z], [1.25, 0.22, 0.72], mats["lacquer"], arch, yaw=yaw, bevel=0.035, shadow=False, textured=True)
        add_empty(f"ANCHOR_ai_station_{i+1:03d}", pos, anchors, yaw=yaw, extras={"zoneId": "ai-lab", "slotType": "ai-station", "slotIndex": i + 1}, size=0.40)

    add_label("V1_ai_lab_floor_label_co_creation", "AI LAB", [25, 0.06, -19.4], 0.36, mats["teal"], arch, yaw=math.pi)


def add_lighting_and_cameras(collections, mats):
    lights = collections["Lighting"]
    for name, pos, energy, size, color in [
        ("V1_light_central_soft_paper_lantern", [0, 7.8, 8], 360, 18.0, (1.0, 0.82, 0.62)),
        ("V1_light_entry_cut_slit", [0, 4.5, 38.5], 88, 5.6, (1.0, 0.72, 0.45)),
        ("V1_light_origin_warm_archive", [-34, 5.0, 22], 98, 7.5, (1.0, 0.74, 0.52)),
        ("V1_light_regions_cool_map", [32, 4.7, 19], 78, 6.8, (0.42, 0.88, 0.80)),
        ("V1_light_craft_low_workbench", [42, 4.4, -10], 96, 6.8, (1.0, 0.72, 0.48)),
        ("V1_light_characters_layered_shadow", [-38, 4.7, -11], 110, 8.0, (1.0, 0.74, 0.52)),
        ("V1_light_heritage_quiet_portraits", [-13, 4.5, -31], 84, 7.2, (1.0, 0.78, 0.58)),
        ("V1_light_ai_lab_restrained_teal", [25, 4.5, -31], 66, 6.2, (0.32, 0.82, 0.78)),
    ]:
        bpy.ops.object.light_add(type="AREA", location=to_blender_location(pos))
        obj = bpy.context.object
        obj.name = name
        obj.data.energy = energy
        obj.data.size = size
        obj.data.color = color
        link_to(lights, obj)

    cameras = collections["Cameras"]
    add_camera("V1_camera_entry_to_cloud_court", [0, 1.8, 42], [0, 2.7, 8], cameras, lens=22)
    add_camera("V1_camera_cloud_court_art_direction", [-9.5, 2.2, 25], [0, 2.6, 8], cameras, lens=26)
    add_camera("V1_camera_character_forest", [-53, 2.0, -2], [-38, 2.3, -13], cameras, lens=28)
    add_camera("V1_camera_roofcut_cloud_plan", [0, 78, 2], [0, 0, 0], cameras, ortho=108)


def add_camera(name, pos, target, collection, lens=28, ortho=None):
    bpy.ops.object.camera_add(location=to_blender_location(pos))
    camera = bpy.context.object
    camera.name = name
    direction = mathutils.Vector(to_blender_location(target)) - camera.location
    camera.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    if ortho:
        camera.data.type = "ORTHO"
        camera.data.ortho_scale = ortho
    else:
        camera.data.lens = lens
    link_to(collection, camera)
    if bpy.context.scene.camera is None:
        bpy.context.scene.camera = camera
    return camera


def setup_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.name = "Cloud Shadow Main Gallery Restart V1 Art Direction"
    bpy.context.scene.render.engine = "CYCLES"
    bpy.context.scene.cycles.samples = 128
    bpy.context.scene.view_settings.view_transform = "Filmic"
    bpy.context.scene.view_settings.look = "Medium High Contrast"
    bpy.context.scene.view_settings.exposure = -0.1
    bpy.context.scene.world = bpy.data.worlds.new("V1 dark paper museum world")
    bpy.context.scene.world.color = (0.012, 0.014, 0.013)
    bpy.context.scene.unit_settings.system = "METRIC"


def export_files():
    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    BLEND_PATH.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_PATH))
    bpy.ops.export_scene.gltf(
        filepath=str(TMP_MODEL_PATH),
        export_format="GLB",
        export_extras=True,
        export_apply=False,
        export_lights=True,
    )
    TMP_MODEL_PATH.replace(MODEL_PATH)


def main():
    setup_scene()
    mats = build_materials()
    collections = {
        "Contract": create_collection("V1_00_Contract_Nodes"),
        "Architecture": create_collection("V1_10_Architecture"),
        "Projection": create_collection("V1_20_Projection_Surfaces"),
        "Anchors": create_collection("V1_30_Content_Anchors"),
        "Collision": create_collection("V1_40_Collision"),
        "Lighting": create_collection("V1_50_Lighting"),
        "Cameras": create_collection("V1_60_Cameras"),
    }

    add_contract_nodes(collections, mats)
    add_floor_and_ceiling(collections, mats)
    add_cloud_court(collections, mats)
    add_subgallery_landmarks(collections, mats)
    add_subgallery_gateways(collections, mats)
    add_origin(collections, mats)
    add_regions(collections, mats)
    add_craft(collections, mats)
    add_characters(collections, mats)
    add_heritage(collections, mats)
    add_ai_lab(collections, mats)
    add_lighting_and_cameras(collections, mats)
    export_files()
    print(f"MAIN_GALLERY_V1_MODEL={MODEL_PATH}")
    print(f"MAIN_GALLERY_V1_BLEND={BLEND_PATH}")


if __name__ == "__main__":
    main()
