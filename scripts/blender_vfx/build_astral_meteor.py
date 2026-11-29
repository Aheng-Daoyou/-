"""大魔导师 (Astral Archmage) · 星穹坠落 / 星辉裂解 (skill_astral_meteor / skill_ether_shatter):
全作唯一二转终极星素奥义爆发——高空倾泻的三道深靛紫星晶陨落光矢 + 落地蚀刻双层星阵余波震荡，高贵清冽而不流俗。"""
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


def create_meteor_streak(name: str, loc, angle_deg: float, delay: int, frame_end: int):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')
    steps = 30
    length = 4.2
    grid = []
    for i in range(steps + 1):
        u = i / steps
        x = -length * 0.5 + length * u
        h = 0.28 * min(1.0, math.pow(u, 0.65) * math.pow(1.0 - u, 0.18) * 1.45)
        grid.append([bm.verts.new((x, 0.0, -h * 0.5)), bm.verts.new((x, 0.0, h * 0.5))])
    for i in range(steps):
        f = bm.faces.new((grid[i][0], grid[i + 1][0], grid[i + 1][1], grid[i][1]))
        f.smooth = True
        uvs = [(i / steps, 0.0), ((i + 1) / steps, 0.0), ((i + 1) / steps, 1.0), (i / steps, 1.0)]
        for loop, uv in zip(f.loops, uvs):
            loop[uv_layer].uv = uv
    bm.to_mesh(mesh)
    bm.free()
    obj.location = loc
    obj.rotation_euler = (0.0, math.radians(angle_deg), 0.0)

    mat = bpy.data.materials.new(f'{name}_Mat')
    mat.use_nodes = True
    configure_blended_material(mat)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = 3.1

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
    tm.inputs['From Max'].default_value = 0.45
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
    ccr.elements[0].position = 0.12
    ccr.elements[0].color = (0.48, 0.56, 1.0, 1.0)
    ccr.elements[1].position = 0.72
    ccr.elements[1].color = (0.86, 0.92, 1.0, 1.0)
    nt.links.new(m2.outputs['Value'], col.inputs['Fac'])
    nt.links.new(col.outputs['Color'], em.inputs['Color'])

    nt.links.new(alpha.outputs['Value'], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    obj.data.materials.append(mat)

    for f, h_v, t_v, a_v in [
        (1, 0.0, -0.2, 0.0),
        (1 + delay, 0.22, -0.05, 0.95),
        (3 + delay, 0.98, 0.16, 1.0),
        (6 + delay, 1.18, 0.65, 0.50),
        (9 + delay, 1.25, 1.18, 0.0),
        (frame_end, 1.25, 1.22, 0.0),
    ]:
        cf = min(frame_end, max(1, f))
        hv.outputs['Value'].default_value = h_v
        hv.outputs['Value'].keyframe_insert('default_value', frame=cf)
        tv.outputs['Value'].default_value = t_v
        tv.outputs['Value'].keyframe_insert('default_value', frame=cf)
        fv.outputs['Value'].default_value = a_v
        fv.outputs['Value'].keyframe_insert('default_value', frame=cf)


def add_impact_astrolabe_ring(frame_end: int):
    bpy.ops.mesh.primitive_plane_add(size=1.0)
    ring = bpy.context.active_object
    ring.name = 'MeteorImpactRing'
    ring.location = (0.0, 0.15, -0.75)
    ring.rotation_euler = (math.radians(66.0), 0.0, 0.0)

    mat = bpy.data.materials.new('MeteorRingMat')
    mat.use_nodes = True
    configure_blended_material(mat)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0.64, 0.78, 1.0, 1.0)
    em.inputs['Strength'].default_value = 2.6

    tc = nt.nodes.new('ShaderNodeTexCoord')
    sub = nt.nodes.new('ShaderNodeVectorMath')
    sub.operation = 'SUBTRACT'
    sub.inputs[1].default_value = (0.5, 0.5, 0.0)
    nt.links.new(tc.outputs['UV'], sub.inputs[0])
    ln = nt.nodes.new('ShaderNodeVectorMath')
    ln.operation = 'LENGTH'
    nt.links.new(sub.outputs['Vector'], ln.inputs[0])

    # Delicate hairline etched double concentric arcs (NOT thick white donuts!)
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    rcr = ramp.color_ramp
    rcr.elements[0].position = 0.285
    rcr.elements[0].color = (0, 0, 0, 1)
    rcr.elements[1].position = 0.298
    rcr.elements[1].color = (0.88, 0.88, 0.88, 1)
    e2 = rcr.elements.new(0.312)
    e2.color = (0, 0, 0, 1)
    e3 = rcr.elements.new(0.425)
    e3.color = (0, 0, 0, 1)
    e4 = rcr.elements.new(0.440)
    e4.color = (1.0, 1.0, 1.0, 1)
    e5 = rcr.elements.new(0.455)
    e5.color = (0, 0, 0, 1)
    nt.links.new(ln.outputs['Value'], ramp.inputs['Fac'])

    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.noise_dimensions = '4D'
    noise.inputs['Scale'].default_value = 3.2
    noise.inputs['Detail'].default_value = 3.0
    noise.inputs['W'].default_value = 4.1
    nt.links.new(tc.outputs['UV'], noise.inputs['Vector'])

    gap = nt.nodes.new('ShaderNodeValToRGB')
    gcr = gap.color_ramp
    gcr.elements[0].position = 0.30
    gcr.elements[0].color = (0.16, 0.16, 0.16, 1)
    gcr.elements[1].position = 0.62
    gcr.elements[1].color = (1.0, 1.0, 1.0, 1)
    nt.links.new(noise.outputs['Fac'], gap.inputs['Fac'])

    etched = nt.nodes.new('ShaderNodeMath')
    etched.operation = 'MULTIPLY'
    nt.links.new(ramp.outputs['Color'], etched.inputs[0])
    nt.links.new(gap.outputs['Color'], etched.inputs[1])

    fv = nt.nodes.new('ShaderNodeValue')
    al = nt.nodes.new('ShaderNodeMath')
    al.operation = 'MULTIPLY'
    nt.links.new(etched.outputs['Value'], al.inputs[0])
    nt.links.new(fv.outputs['Value'], al.inputs[1])

    nt.links.new(al.outputs['Value'], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    ring.data.materials.append(mat)

    for f, sc, av in [(1, 0.45, 0.0), (4, 1.85, 0.90), (8, 3.10, 0.85), (12, 3.55, 0.30), (frame_end, 3.80, 0.0)]:
        ring.scale = (sc, sc, 1.0)
        ring.rotation_euler = (math.radians(66.0), f * 0.1, 0.0)
        ring.keyframe_insert('scale', frame=f)
        ring.keyframe_insert('rotation_euler', frame=f)
        fv.outputs['Value'].default_value = av
        fv.outputs['Value'].keyframe_insert('default_value', frame=f)


def main():
    frame_end = 16
    scene = reset_scene_for_vfx(
        frame_end=frame_end,
        res=512,
        ortho_scale=4.8,
        use_glare=True,
        glare_threshold=1.20,
        glare_strength=0.34,
        glare_size=0.45,
    )
    # 3 downward-crashing celestial meteors (angle +116..+126 deg rotates +X downward to -Z/-X!)
    create_meteor_streak('MeteorStreak_1', (0.28, 0.0, 0.25), 118.0, delay=0, frame_end=frame_end)
    create_meteor_streak('MeteorStreak_2', (-0.28, -0.05, 0.22), 124.0, delay=2, frame_end=frame_end)
    create_meteor_streak('MeteorStreak_3', (0.02, -0.10, 0.32), 112.0, delay=4, frame_end=frame_end)
    add_impact_astrolabe_ring(frame_end)
    save_and_render(
        scene,
        ROOT / 'assets_src' / 'vfx' / 'vfx_astral_meteor.blend',
        ROOT / 'tmp_vfx_preview' / 'astral_meteor',
    )


if __name__ == '__main__':
    main()
