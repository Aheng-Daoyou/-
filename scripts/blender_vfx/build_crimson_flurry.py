"""猩红剑圣 (Crimson Blademaster) · 绯红乱舞 / 断罪居合 (skill_crimson_flurry / skill_judgment_iaido):
弃盾极速剑道宗师——冷冽精钢刃弧边缘染上克制的暗酒红剑意残影，三段极速交错斩切 + 细碎火花，零泥糊火球、零泛光。"""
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


def create_arc_slash(name: str, p0, ctrl, p1, max_w: float):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')
    u_steps = 40
    v_steps = 5
    grid = []
    for i in range(u_steps + 1):
        u = i / u_steps
        inv = 1.0 - u
        cx = inv * inv * p0[0] + 2 * inv * u * ctrl[0] + u * u * p1[0]
        cz = inv * inv * p0[1] + 2 * inv * u * ctrl[1] + u * u * p1[1]
        tx = 2 * inv * (ctrl[0] - p0[0]) + 2 * u * (p1[0] - ctrl[0])
        tz = 2 * inv * (ctrl[1] - p0[1]) + 2 * u * (p1[1] - ctrl[1])
        tlen = max(1e-5, math.hypot(tx, tz))
        nx, nz = -tz / tlen, tx / tlen
        w = max_w * math.pow(math.sin(u * math.pi), 0.78)
        row = []
        for j in range(v_steps + 1):
            v = j / v_steps
            off = (v - 0.5) * w
            row.append(bm.verts.new((cx + nx * off, 0.0, cz + nz * off)))
        grid.append(row)
    for i in range(u_steps):
        for j in range(v_steps):
            f = bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
            f.smooth = True
            uvs = [(i / u_steps, j / v_steps), ((i + 1) / u_steps, j / v_steps), ((i + 1) / u_steps, (j + 1) / v_steps), (i / u_steps, (j + 1) / v_steps)]
            for loop, uv in zip(f.loops, uvs):
                loop[uv_layer].uv = uv
    bm.to_mesh(mesh)
    bm.free()
    return obj


def build_crimson_slash_mat(name: str, delay: int, frame_end: int):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    configure_blended_material(mat)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = 1.9

    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['UV'], sep.inputs['Vector'])

    head_v = nt.nodes.new('ShaderNodeValue')
    tail_v = nt.nodes.new('ShaderNodeValue')
    fade_v = nt.nodes.new('ShaderNodeValue')

    hs = nt.nodes.new('ShaderNodeMath')
    hs.operation = 'SUBTRACT'
    nt.links.new(head_v.outputs['Value'], hs.inputs[0])
    nt.links.new(sep.outputs['X'], hs.inputs[1])
    hm = nt.nodes.new('ShaderNodeMapRange')
    hm.inputs['From Min'].default_value = -0.02
    hm.inputs['From Max'].default_value = 0.12
    nt.links.new(hs.outputs['Value'], hm.inputs['Value'])

    ts = nt.nodes.new('ShaderNodeMath')
    ts.operation = 'SUBTRACT'
    nt.links.new(sep.outputs['X'], ts.inputs[0])
    nt.links.new(tail_v.outputs['Value'], ts.inputs[1])
    tm = nt.nodes.new('ShaderNodeMapRange')
    tm.inputs['From Min'].default_value = 0.0
    tm.inputs['From Max'].default_value = 0.30
    nt.links.new(ts.outputs['Value'], tm.inputs['Value'])

    v_ramp = nt.nodes.new('ShaderNodeValToRGB')
    vcr = v_ramp.color_ramp
    vcr.elements[0].position = 0.0
    vcr.elements[0].color = (0, 0, 0, 1)
    vcr.elements[1].position = 0.62
    vcr.elements[1].color = (0.55, 0.55, 0.55, 1)
    e2 = vcr.elements.new(0.84)
    e2.color = (1.0, 1.0, 1.0, 1)
    e3 = vcr.elements.new(1.0)
    e3.color = (0, 0, 0, 1)
    nt.links.new(sep.outputs['Y'], v_ramp.inputs['Fac'])

    m1 = nt.nodes.new('ShaderNodeMath')
    m1.operation = 'MULTIPLY'
    nt.links.new(hm.outputs['Result'], m1.inputs[0])
    nt.links.new(tm.outputs['Result'], m1.inputs[1])

    m2 = nt.nodes.new('ShaderNodeMath')
    m2.operation = 'MULTIPLY'
    nt.links.new(m1.outputs['Value'], m2.inputs[0])
    nt.links.new(v_ramp.outputs['Color'], m2.inputs[1])

    alpha = nt.nodes.new('ShaderNodeMath')
    alpha.operation = 'MULTIPLY'
    alpha.use_clamp = True
    nt.links.new(m2.outputs['Value'], alpha.inputs[0])
    nt.links.new(fade_v.outputs['Value'], alpha.inputs[1])

    # Deep wine-crimson wake + silver-white steel edge
    col = nt.nodes.new('ShaderNodeValToRGB')
    ccr = col.color_ramp
    ccr.elements[0].position = 0.12
    ccr.elements[0].color = (0.56, 0.12, 0.20, 1.0)
    ccr.elements[1].position = 0.58
    ccr.elements[1].color = (0.86, 0.28, 0.36, 1.0)
    ce2 = ccr.elements.new(0.86)
    ce2.color = (0.98, 0.94, 0.94, 1.0)
    nt.links.new(m2.outputs['Value'], col.inputs['Fac'])
    nt.links.new(col.outputs['Color'], em.inputs['Color'])

    nt.links.new(alpha.outputs['Value'], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])

    keys = [
        (1, 0.0, -0.2, 0.0),
        (1 + delay, 0.28, -0.05, 0.85),
        (3 + delay, 1.05, 0.12, 1.0),
        (6 + delay, 1.18, 0.65, 0.45),
        (9 + delay, 1.25, 1.16, 0.0),
        (frame_end, 1.25, 1.22, 0.0),
    ]
    for f, hv, tv, av in keys:
        cf = min(frame_end, max(1, f))
        head_v.outputs['Value'].default_value = hv
        head_v.outputs['Value'].keyframe_insert('default_value', frame=cf)
        tail_v.outputs['Value'].default_value = tv
        tail_v.outputs['Value'].keyframe_insert('default_value', frame=cf)
        fade_v.outputs['Value'].default_value = av
        fade_v.outputs['Value'].keyframe_insert('default_value', frame=cf)
    return mat


def main():
    frame_end = 14
    scene = reset_scene_for_vfx(frame_end=frame_end, res=512, ortho_scale=4.8, use_glare=False)

    s1 = create_arc_slash('CrimsonSlash_1', (-1.65, 1.35), (0.05, 0.18), (1.65, -1.25), max_w=0.40)
    s1.data.materials.append(build_crimson_slash_mat('CrimsonMat_1', delay=0, frame_end=frame_end))

    s2 = create_arc_slash('CrimsonSlash_2', (1.62, 1.28), (-0.05, 0.12), (-1.58, -1.25), max_w=0.38)
    s2.location = (0.0, -0.04, 0.0)
    s2.data.materials.append(build_crimson_slash_mat('CrimsonMat_2', delay=2, frame_end=frame_end))

    s3 = create_arc_slash('CrimsonSlash_3', (-1.85, -0.10), (0.0, 0.30), (1.85, 0.08), max_w=0.46)
    s3.location = (0.0, -0.08, 0.0)
    s3.data.materials.append(build_crimson_slash_mat('CrimsonMat_3', delay=4, frame_end=frame_end))

    save_and_render(
        scene,
        ROOT / 'assets_src' / 'vfx' / 'vfx_crimson_flurry.blend',
        ROOT / 'tmp_vfx_preview' / 'crimson_flurry',
    )


if __name__ == '__main__':
    main()
