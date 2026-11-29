"""矿酸涂刃 / 酸液涂箭 (skill_acid_blade / skill_acid_arrow):
炼金介质附魔——克制写实的暗橄榄绿/苔翡翠酸液飞溅珠与轻淡蚀雾升腾，绝无高饱和荧光爆炸。"""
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


def add_coated_arc(frame_end: int):
    # Diagonal coating sweep echoing blade/arrow surface
    mesh = bpy.data.meshes.new('AcidCoatRibbon')
    obj = bpy.data.objects.new('AcidCoatRibbon', mesh)
    bpy.context.scene.collection.objects.link(obj)

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')
    steps = 36
    grid = []
    for i in range(steps + 1):
        u = i / steps
        inv = 1.0 - u
        cx = inv * inv * (-1.35) + 2.0 * inv * u * 0.0 + u * u * 1.35
        cz = inv * inv * (-0.95) + 2.0 * inv * u * 0.10 + u * u * 1.05
        w = 0.28 * math.sin(u * math.pi)
        grid.append([bm.verts.new((cx, 0.0, cz - w)), bm.verts.new((cx, 0.0, cz + w))])

    for i in range(steps):
        f = bm.faces.new((grid[i][0], grid[i + 1][0], grid[i + 1][1], grid[i][1]))
        f.smooth = True
        uvs = [(i / steps, 0.0), ((i + 1) / steps, 0.0), ((i + 1) / steps, 1.0), (i / steps, 1.0)]
        for loop, uv in zip(f.loops, uvs):
            loop[uv_layer].uv = uv
    bm.to_mesh(mesh)
    bm.free()

    mat = bpy.data.materials.new('AcidCoatMat')
    mat.use_nodes = True
    configure_blended_material(mat)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = 1.55

    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['UV'], sep.inputs['Vector'])

    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 6.5
    noise.inputs['Detail'].default_value = 4.0
    nt.links.new(tc.outputs['UV'], noise.inputs['Vector'])

    v_ramp = nt.nodes.new('ShaderNodeValToRGB')
    vcr = v_ramp.color_ramp
    vcr.elements[0].position = 0.0
    vcr.elements[0].color = (0, 0, 0, 1)
    vcr.elements[1].position = 0.5
    vcr.elements[1].color = (1, 1, 1, 1)
    e2 = vcr.elements.new(1.0)
    e2.color = (0, 0, 0, 1)
    nt.links.new(sep.outputs['Y'], v_ramp.inputs['Fac'])

    head_v = nt.nodes.new('ShaderNodeValue')
    tail_v = nt.nodes.new('ShaderNodeValue')
    fade_v = nt.nodes.new('ShaderNodeValue')

    hm = nt.nodes.new('ShaderNodeMapRange')
    hm.inputs['From Min'].default_value = -0.02
    hm.inputs['From Max'].default_value = 0.14
    hs = nt.nodes.new('ShaderNodeMath')
    hs.operation = 'SUBTRACT'
    nt.links.new(head_v.outputs['Value'], hs.inputs[0])
    nt.links.new(sep.outputs['X'], hs.inputs[1])
    nt.links.new(hs.outputs['Value'], hm.inputs['Value'])

    tm = nt.nodes.new('ShaderNodeMapRange')
    tm.inputs['From Min'].default_value = 0.0
    tm.inputs['From Max'].default_value = 0.35
    ts = nt.nodes.new('ShaderNodeMath')
    ts.operation = 'SUBTRACT'
    nt.links.new(sep.outputs['X'], ts.inputs[0])
    nt.links.new(tail_v.outputs['Value'], ts.inputs[1])
    nt.links.new(ts.outputs['Value'], tm.inputs['Value'])

    m1 = nt.nodes.new('ShaderNodeMath')
    m1.operation = 'MULTIPLY'
    nt.links.new(hm.outputs['Result'], m1.inputs[0])
    nt.links.new(tm.outputs['Result'], m1.inputs[1])

    m2 = nt.nodes.new('ShaderNodeMath')
    m2.operation = 'MULTIPLY'
    nt.links.new(m1.outputs['Value'], m2.inputs[0])
    nt.links.new(v_ramp.outputs['Color'], m2.inputs[1])

    m3 = nt.nodes.new('ShaderNodeMath')
    m3.operation = 'MULTIPLY'
    nt.links.new(m2.outputs['Value'], m3.inputs[0])
    nt.links.new(noise.outputs['Fac'], m3.inputs[1])

    alpha = nt.nodes.new('ShaderNodeMath')
    alpha.operation = 'MULTIPLY'
    alpha.use_clamp = True
    nt.links.new(m3.outputs['Value'], alpha.inputs[0])
    nt.links.new(fade_v.outputs['Value'], alpha.inputs[1])

    col = nt.nodes.new('ShaderNodeValToRGB')
    ccr = col.color_ramp
    ccr.elements[0].position = 0.15
    ccr.elements[0].color = (0.28, 0.56, 0.24, 1.0)
    ccr.elements[1].position = 0.85
    ccr.elements[1].color = (0.68, 0.86, 0.42, 1.0)
    nt.links.new(noise.outputs['Fac'], col.inputs['Fac'])
    nt.links.new(col.outputs['Color'], em.inputs['Color'])

    nt.links.new(alpha.outputs['Value'], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    obj.data.materials.append(mat)

    for f, hv, tv, av in [
        (1, 0.18, -0.1, 0.75),
        (4, 0.95, 0.08, 1.0),
        (8, 1.18, 0.55, 0.65),
        (12, 1.25, 1.05, 0.12),
        (frame_end, 1.25, 1.22, 0.0),
    ]:
        head_v.outputs['Value'].default_value = hv
        head_v.outputs['Value'].keyframe_insert('default_value', frame=f)
        tail_v.outputs['Value'].default_value = tv
        tail_v.outputs['Value'].keyframe_insert('default_value', frame=f)
        fade_v.outputs['Value'].default_value = av
        fade_v.outputs['Value'].keyframe_insert('default_value', frame=f)


def add_acid_droplets(frame_end: int):
    rng = random.Random(505)
    mat = bpy.data.materials.new('AcidDropMat')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0.48, 0.76, 0.30, 1.0)
    em.inputs['Strength'].default_value = 1.65
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])

    for i in range(14):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=rng.uniform(0.032, 0.068))
        d = bpy.context.active_object
        d.name = f'AcidDrop_{i:02d}'
        d.data.materials.append(mat)
        u = rng.uniform(0.15, 0.85)
        x0 = -1.2 + 2.4 * u + rng.uniform(-0.2, 0.2)
        z0 = -0.8 + 1.6 * u + rng.uniform(-0.2, 0.2)
        f0 = rng.randint(1, 4)
        f_mid = min(frame_end, f0 + 3)
        f_end = min(frame_end, f0 + rng.randint(7, 10))
        vx = rng.uniform(-0.35, 0.35)
        vz = rng.uniform(0.25, 0.75)

        d.location = (x0, -0.1, z0)
        d.scale = (0.0, 0.0, 0.0)
        d.keyframe_insert('location', frame=f0)
        d.keyframe_insert('scale', frame=f0)

        d.location = (x0 + vx * 0.5, -0.1, z0 + vz * 0.65)
        d.scale = (0.85, 0.85, 1.35)
        d.keyframe_insert('location', frame=f_mid)
        d.keyframe_insert('scale', frame=f_mid)

        d.location = (x0 + vx, -0.1, z0 + vz - 0.55)
        d.scale = (0.0, 0.0, 0.0)
        d.keyframe_insert('location', frame=f_end)
        d.keyframe_insert('scale', frame=f_end)


def main():
    frame_end = 14
    scene = reset_scene_for_vfx(frame_end=frame_end, res=512, ortho_scale=4.8, use_glare=False)
    add_coated_arc(frame_end)
    add_acid_droplets(frame_end)
    save_and_render(
        scene,
        ROOT / 'assets_src' / 'vfx' / 'vfx_acid_enchant.blend',
        ROOT / 'tmp_vfx_preview' / 'acid_enchant',
    )


if __name__ == '__main__':
    main()
