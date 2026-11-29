"""风行者 (Verdant Warden) · 蚀骨毒雨 (skill_venom_barrage):
古林剧毒游击——四支斜向齐落入阵的暗翠磷毒矢 + 低矮贴地扩散的森绿酸雾与飞溅毒珠，零科幻光环。"""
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


def create_arrow(name: str, x0: float, z0: float, angle_deg: float):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')
    u_steps = 24
    length = 3.6
    grid = []
    for i in range(u_steps + 1):
        u = i / u_steps
        x = -length * 0.5 + length * u
        h = 0.11 * min(1.0, math.pow(u, 0.7) * math.pow(1.0 - u, 0.22) * 1.5)
        grid.append([bm.verts.new((x, 0.0, -h * 0.5)), bm.verts.new((x, 0.0, h * 0.5))])
    for i in range(u_steps):
        f = bm.faces.new((grid[i][0], grid[i + 1][0], grid[i + 1][1], grid[i][1]))
        f.smooth = True
        uvs = [(i / u_steps, 0.0), ((i + 1) / u_steps, 0.0), ((i + 1) / u_steps, 1.0), (i / u_steps, 1.0)]
        for loop, uv in zip(f.loops, uvs):
            loop[uv_layer].uv = uv
    bm.to_mesh(mesh)
    bm.free()
    obj.location = (x0, 0.0, z0)
    obj.rotation_euler = (0.0, math.radians(angle_deg), 0.0)
    return obj


def build_venom_arrow_mat(name: str, delay: int, frame_end: int):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    configure_blended_material(mat)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = 1.75

    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['UV'], sep.inputs['Vector'])

    hv = nt.nodes.new('ShaderNodeValue')
    tv = nt.nodes.new('ShaderNodeValue')
    fv = nt.nodes.new('ShaderNodeValue')

    hs = nt.nodes.new('ShaderNodeMath')
    hs.operation = 'SUBTRACT'
    nt.links.new(hv.outputs['Value'], hs.inputs[0])
    nt.links.new(sep.outputs['X'], hs.inputs[1])
    hm = nt.nodes.new('ShaderNodeMapRange')
    hm.inputs['From Min'].default_value = 0.0
    hm.inputs['From Max'].default_value = 0.08
    nt.links.new(hs.outputs['Value'], hm.inputs['Value'])

    ts = nt.nodes.new('ShaderNodeMath')
    ts.operation = 'SUBTRACT'
    nt.links.new(sep.outputs['X'], ts.inputs[0])
    nt.links.new(tv.outputs['Value'], ts.inputs[1])
    tm = nt.nodes.new('ShaderNodeMapRange')
    tm.inputs['From Min'].default_value = 0.0
    tm.inputs['From Max'].default_value = 0.42
    nt.links.new(ts.outputs['Value'], tm.inputs['Value'])

    vr = nt.nodes.new('ShaderNodeValToRGB')
    vcr = vr.color_ramp
    vcr.elements[0].position = 0.0
    vcr.elements[0].color = (0, 0, 0, 1)
    vcr.elements[1].position = 0.5
    vcr.elements[1].color = (1, 1, 1, 1)
    e2 = vcr.elements.new(1.0)
    e2.color = (0, 0, 0, 1)
    nt.links.new(sep.outputs['Y'], vr.inputs['Fac'])

    m1 = nt.nodes.new('ShaderNodeMath')
    m1.operation = 'MULTIPLY'
    nt.links.new(hm.outputs['Result'], m1.inputs[0])
    nt.links.new(tm.outputs['Result'], m1.inputs[1])

    m2 = nt.nodes.new('ShaderNodeMath')
    m2.operation = 'MULTIPLY'
    nt.links.new(m1.outputs['Value'], m2.inputs[0])
    nt.links.new(vr.outputs['Color'], m2.inputs[1])

    alpha = nt.nodes.new('ShaderNodeMath')
    alpha.operation = 'MULTIPLY'
    alpha.use_clamp = True
    nt.links.new(m2.outputs['Value'], alpha.inputs[0])
    nt.links.new(fv.outputs['Value'], alpha.inputs[1])

    col = nt.nodes.new('ShaderNodeValToRGB')
    ccr = col.color_ramp
    ccr.elements[0].position = 0.15
    ccr.elements[0].color = (0.24, 0.58, 0.34, 1.0)
    ccr.elements[1].position = 0.85
    ccr.elements[1].color = (0.76, 0.94, 0.62, 1.0)
    nt.links.new(m2.outputs['Value'], col.inputs['Fac'])
    nt.links.new(col.outputs['Color'], em.inputs['Color'])

    nt.links.new(alpha.outputs['Value'], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])

    for f, h_v, t_v, a_v in [
        (1, 0.0, -0.2, 0.0),
        (1 + delay, 0.25, -0.05, 0.95),
        (3 + delay, 0.96, 0.16, 1.0),
        (5 + delay, 1.16, 0.62, 0.55),
        (8 + delay, 1.25, 1.15, 0.0),
        (frame_end, 1.25, 1.20, 0.0),
    ]:
        cf = min(frame_end, max(1, f))
        hv.outputs['Value'].default_value = h_v
        hv.outputs['Value'].keyframe_insert('default_value', frame=cf)
        tv.outputs['Value'].default_value = t_v
        tv.outputs['Value'].keyframe_insert('default_value', frame=cf)
        fv.outputs['Value'].default_value = a_v
        fv.outputs['Value'].keyframe_insert('default_value', frame=cf)
    return mat


def add_venom_mist_puffs(frame_end: int):
    rng = random.Random(1010)
    mat = bpy.data.materials.new('VenomDropletMat')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0.34, 0.72, 0.40, 1.0)
    em.inputs['Strength'].default_value = 1.55
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])

    for i in range(14):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=rng.uniform(0.032, 0.062))
        p = bpy.context.active_object
        p.name = f'VenomBead_{i:02d}'
        p.data.materials.append(mat)
        x0 = rng.uniform(-0.8, 0.8)
        z0 = rng.uniform(-0.85, 0.45)
        f0 = rng.randint(3, 6)
        p.location = (x0, -0.1, z0)
        p.scale = (0.0, 0.0, 0.0)
        p.keyframe_insert('location', frame=f0)
        p.keyframe_insert('scale', frame=f0)

        p.location = (x0 + rng.uniform(-0.4, 0.4), -0.1, z0 + rng.uniform(0.25, 0.65))
        p.scale = (1.0, 1.0, 1.0)
        p.keyframe_insert('location', frame=min(frame_end, f0 + 3))
        p.keyframe_insert('scale', frame=min(frame_end, f0 + 3))

        p.location = (x0 + rng.uniform(-0.6, 0.6), -0.1, z0 - 0.15)
        p.scale = (0.0, 0.0, 0.0)
        p.keyframe_insert('location', frame=min(frame_end, f0 + 7))
        p.keyframe_insert('scale', frame=min(frame_end, f0 + 7))


def main():
    frame_end = 14
    scene = reset_scene_for_vfx(frame_end=frame_end, res=512, ortho_scale=4.8, use_glare=False)
    for i, (x0, z0, ang, delay) in enumerate([(-0.45, 0.55, -36.0, 0), (-0.1, 0.35, -32.0, 1), (0.35, 0.45, -38.0, 2), (0.05, -0.05, -28.0, 4)]):
        a = create_arrow(f'VenomArrow_{i}', x0, z0, ang)
        a.data.materials.append(build_venom_arrow_mat(f'VenomMat_{i}', delay=delay, frame_end=frame_end))
    add_venom_mist_puffs(frame_end)
    save_and_render(
        scene,
        ROOT / 'assets_src' / 'vfx' / 'vfx_venom_barrage.blend',
        ROOT / 'tmp_vfx_preview' / 'venom_barrage',
    )


if __name__ == '__main__':
    main()
