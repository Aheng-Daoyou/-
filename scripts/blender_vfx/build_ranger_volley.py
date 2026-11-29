"""林地游侠 (Ranger) · 疾风连射 (skill_gale_volley):
高先攻林地斥候风格——轻快、精准、有机自然、零科幻圆环与炸屏光球。
表现：两支错峰高速贯穿的细长钢簇风矢（淡风青破风细轨 + 命中点双向散开细风羽尾 + 零星碎叶微粒）。"""
import math
import random
import sys
from pathlib import Path
import bmesh
import bpy

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT = SCRIPT_DIR.parents[1]
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from vfx_common import configure_blended_material, reset_scene_for_vfx, save_and_render


def create_arrow_streak(name: str, z_offset: float, angle_deg: float, length: float = 4.2, max_h: float = 0.13):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')
    u_steps = 32

    verts_grid = []
    for i in range(u_steps + 1):
        u = i / u_steps
        x = -length * 0.5 + length * u
        # Sharp arrowhead tip at u=1, long slender wind wake toward u=0
        taper = math.pow(u, 0.65) * math.pow(1.0 - u, 0.22) * 1.5
        h = max_h * min(1.0, taper)
        verts_grid.append([
            bm.verts.new((x, 0.0, -h * 0.5)),
            bm.verts.new((x, 0.0, h * 0.5)),
        ])

    for i in range(u_steps):
        f = bm.faces.new((
            verts_grid[i][0],
            verts_grid[i + 1][0],
            verts_grid[i + 1][1],
            verts_grid[i][1],
        ))
        f.smooth = True
        uvs = [(i / u_steps, 0.0), ((i + 1) / u_steps, 0.0), ((i + 1) / u_steps, 1.0), (i / u_steps, 1.0)]
        for loop, uv in zip(f.loops, uvs):
            loop[uv_layer].uv = uv

    bm.to_mesh(mesh)
    bm.free()
    obj.location = (0.0, 0.0, z_offset)
    obj.rotation_euler = (0.0, math.radians(angle_deg), 0.0)
    return obj


def build_arrow_material(name: str, delay: int, frame_end: int, tint=(0.56, 0.78, 0.62, 1.0)):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    configure_blended_material(mat)
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = 1.85

    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['UV'], sep.inputs['Vector'])

    head_val = nt.nodes.new('ShaderNodeValue')
    tail_val = nt.nodes.new('ShaderNodeValue')
    fade_val = nt.nodes.new('ShaderNodeValue')

    h_sub = nt.nodes.new('ShaderNodeMath')
    h_sub.operation = 'SUBTRACT'
    nt.links.new(head_val.outputs['Value'], h_sub.inputs[0])
    nt.links.new(sep.outputs['X'], h_sub.inputs[1])
    h_map = nt.nodes.new('ShaderNodeMapRange')
    h_map.inputs['From Min'].default_value = 0.0
    h_map.inputs['From Max'].default_value = 0.07
    nt.links.new(h_sub.outputs['Value'], h_map.inputs['Value'])

    t_sub = nt.nodes.new('ShaderNodeMath')
    t_sub.operation = 'SUBTRACT'
    nt.links.new(sep.outputs['X'], t_sub.inputs[0])
    nt.links.new(tail_val.outputs['Value'], t_sub.inputs[1])
    t_map = nt.nodes.new('ShaderNodeMapRange')
    t_map.inputs['From Min'].default_value = 0.0
    t_map.inputs['From Max'].default_value = 0.45
    nt.links.new(t_sub.outputs['Value'], t_map.inputs['Value'])

    v_ramp = nt.nodes.new('ShaderNodeValToRGB')
    vcr = v_ramp.color_ramp
    vcr.elements[0].position = 0.0
    vcr.elements[0].color = (0, 0, 0, 1)
    vcr.elements[1].position = 0.50
    vcr.elements[1].color = (1, 1, 1, 1)
    e2 = vcr.elements.new(1.0)
    e2.color = (0, 0, 0, 1)
    nt.links.new(sep.outputs['Y'], v_ramp.inputs['Fac'])

    m1 = nt.nodes.new('ShaderNodeMath')
    m1.operation = 'MULTIPLY'
    nt.links.new(h_map.outputs['Result'], m1.inputs[0])
    nt.links.new(t_map.outputs['Result'], m1.inputs[1])

    m2 = nt.nodes.new('ShaderNodeMath')
    m2.operation = 'MULTIPLY'
    nt.links.new(m1.outputs['Value'], m2.inputs[0])
    nt.links.new(v_ramp.outputs['Color'], m2.inputs[1])

    alpha = nt.nodes.new('ShaderNodeMath')
    alpha.operation = 'MULTIPLY'
    alpha.use_clamp = True
    nt.links.new(m2.outputs['Value'], alpha.inputs[0])
    nt.links.new(fade_val.outputs['Value'], alpha.inputs[1])

    c_ramp = nt.nodes.new('ShaderNodeValToRGB')
    ccr = c_ramp.color_ramp
    ccr.elements[0].position = 0.15
    ccr.elements[0].color = tint
    ccr.elements[1].position = 0.85
    ccr.elements[1].color = (0.96, 0.99, 0.96, 1.0)
    nt.links.new(m2.outputs['Value'], c_ramp.inputs['Fac'])
    nt.links.new(c_ramp.outputs['Color'], em.inputs['Color'])

    nt.links.new(alpha.outputs['Value'], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])

    keys = [
        (1, 0.0, -0.2, 0.0),
        (1 + delay, 0.18, -0.1, 0.95),
        (3 + delay, 0.96, 0.16, 1.0),
        (5 + delay, 1.16, 0.62, 0.62),
        (8 + delay, 1.25, 1.15, 0.0),
        (frame_end, 1.25, 1.20, 0.0),
    ]
    for f, h_v, t_v, a_v in keys:
        cf = min(frame_end, max(1, f))
        head_val.outputs['Value'].default_value = h_v
        head_val.outputs['Value'].keyframe_insert('default_value', frame=cf)
        tail_val.outputs['Value'].default_value = t_v
        tail_val.outputs['Value'].keyframe_insert('default_value', frame=cf)
        fade_val.outputs['Value'].default_value = a_v
        fade_val.outputs['Value'].keyframe_insert('default_value', frame=cf)

    return mat


def add_pierce_wind_whiskers(prefix: str, hit_x: float, hit_z: float, delay: int, frame_end: int, seed: int):
    """Organic directional piercing air-whiskers + tiny woodland leaf/splinter flecks (NO sci-fi O rings!)."""
    # 2 fine V-shaped exit air whiskers fanning from impact point
    for idx, angle_off in enumerate((24.0, -24.0)):
        w = create_arrow_streak(f'{prefix}_Whisker_{idx}', z_offset=hit_z, angle_deg=angle_off, length=1.35, max_h=0.055)
        w.location = (hit_x + 0.35, -0.05, hit_z + (0.18 if angle_off > 0 else -0.18))
        mat = build_arrow_material(f'{prefix}_WMat_{idx}', delay=delay + 1, frame_end=frame_end, tint=(0.52, 0.72, 0.58, 1.0))
        w.data.materials.append(mat)

    # 4 tiny organic dark-olive leaf/splinter flecks flicked off impact
    rng = random.Random(seed)
    leaf_mat = bpy.data.materials.new(f'{prefix}_LeafMat')
    leaf_mat.use_nodes = True
    nt = leaf_mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0.48, 0.64, 0.44, 1.0)
    em.inputs['Strength'].default_value = 1.25
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])

    for i in range(4):
        bpy.ops.mesh.primitive_plane_add(size=0.09)
        fl = bpy.context.active_object
        fl.name = f'{prefix}_Fleck_{i}'
        fl.data.materials.append(leaf_mat)
        ang = math.radians(rng.uniform(-42.0, 42.0))
        dist = rng.uniform(0.55, 1.25)
        f0 = min(frame_end, 2 + delay)
        f1 = min(frame_end, 4 + delay)
        f2 = min(frame_end, 8 + delay)

        fl.location = (hit_x, -0.1, hit_z)
        fl.scale = (0.0, 0.0, 0.0)
        fl.rotation_euler = (math.radians(90.0), ang, 0.0)
        fl.keyframe_insert('location', frame=1)
        fl.keyframe_insert('scale', frame=1)

        fl.location = (hit_x, -0.1, hit_z)
        fl.scale = (0.0, 0.0, 0.0)
        fl.keyframe_insert('location', frame=f0)
        fl.keyframe_insert('scale', frame=f0)

        fl.location = (hit_x + math.cos(ang) * dist * 0.55, -0.1, hit_z + math.sin(ang) * dist * 0.55)
        fl.scale = (1.6, 0.45, 1.0)
        fl.rotation_euler = (math.radians(90.0), ang + 0.6, 0.0)
        fl.keyframe_insert('location', frame=f1)
        fl.keyframe_insert('scale', frame=f1)
        fl.keyframe_insert('rotation_euler', frame=f1)

        fl.location = (hit_x + math.cos(ang) * dist, -0.1, hit_z + math.sin(ang) * dist - 0.22)
        fl.scale = (0.0, 0.0, 0.0)
        fl.rotation_euler = (math.radians(90.0), ang + 1.4, 0.0)
        fl.keyframe_insert('location', frame=f2)
        fl.keyframe_insert('scale', frame=f2)
        fl.keyframe_insert('rotation_euler', frame=f2)


def main():
    frame_end = 12
    scene = reset_scene_for_vfx(frame_end=frame_end, res=512, ortho_scale=4.8, use_glare=False)

    # 2 staggered light arrows (matching hitCount: 2 of skill_gale_volley)
    a1 = create_arrow_streak('ArrowStreak_1', z_offset=0.34, angle_deg=-8.0)
    a1.data.materials.append(build_arrow_material('ArrowMat_1', delay=0, frame_end=frame_end))
    add_pierce_wind_whiskers('Impact_1', hit_x=0.35, hit_z=0.28, delay=0, frame_end=frame_end, seed=211)

    a2 = create_arrow_streak('ArrowStreak_2', z_offset=-0.30, angle_deg=-4.0)
    a2.data.materials.append(build_arrow_material('ArrowMat_2', delay=3, frame_end=frame_end))
    add_pierce_wind_whiskers('Impact_2', hit_x=0.42, hit_z=-0.33, delay=3, frame_end=frame_end, seed=223)

    save_and_render(
        scene,
        ROOT / 'assets_src' / 'vfx' / 'vfx_ranger_volley.blend',
        ROOT / 'tmp_vfx_preview' / 'ranger_volley',
    )


if __name__ == '__main__':
    main()
