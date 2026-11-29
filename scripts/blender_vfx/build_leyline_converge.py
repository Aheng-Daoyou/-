"""星素学徒 · 地脉聚能 (skill_leyline_converge):
蓄力咏唱后倾泻的群体破甲地脉共鸣——底部双层古铜蓝地脉星阵压缩聚焦 + 凝练苍蓝竖向光柱升腾 + 碎石星尘飞散。"""
import math
import random
import sys
from pathlib import Path
import bpy

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT = SCRIPT_DIR.parents[1]
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from vfx_common import configure_blended_material, reset_scene_for_vfx, save_and_render


def add_leyline_floor_seal(frame_end: int):
    # Tilted delicate hairline ground astrolabe ellipse at enemy feet
    bpy.ops.mesh.primitive_plane_add(size=1.0)
    seal = bpy.context.active_object
    seal.name = 'LeylineFloorSeal'
    seal.location = (0.0, 0.15, -0.88)
    seal.rotation_euler = (math.radians(66.0), 0.0, 0.0)

    mat = bpy.data.materials.new('LeylineSealMat')
    mat.use_nodes = True
    configure_blended_material(mat)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0.60, 0.82, 1.0, 1.0)
    em.inputs['Strength'].default_value = 2.0

    tc = nt.nodes.new('ShaderNodeTexCoord')
    sub = nt.nodes.new('ShaderNodeVectorMath')
    sub.operation = 'SUBTRACT'
    sub.inputs[1].default_value = (0.5, 0.5, 0.0)
    nt.links.new(tc.outputs['UV'], sub.inputs[0])
    length = nt.nodes.new('ShaderNodeVectorMath')
    length.operation = 'LENGTH'
    nt.links.new(sub.outputs['Vector'], length.inputs[0])

    # Delicate hairline double concentric arcs (NOT thick donuts!)
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    rcr = ramp.color_ramp
    rcr.elements[0].position = 0.285
    rcr.elements[0].color = (0, 0, 0, 1)
    rcr.elements[1].position = 0.298
    rcr.elements[1].color = (0.85, 0.85, 0.85, 1)
    e2 = rcr.elements.new(0.312)
    e2.color = (0, 0, 0, 1)
    e3 = rcr.elements.new(0.425)
    e3.color = (0, 0, 0, 1)
    e4 = rcr.elements.new(0.440)
    e4.color = (1.0, 1.0, 1.0, 1)
    e5 = rcr.elements.new(0.455)
    e5.color = (0, 0, 0, 1)
    nt.links.new(length.outputs['Value'], ramp.inputs['Fac'])

    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.noise_dimensions = '4D'
    noise.inputs['Scale'].default_value = 3.5
    noise.inputs['Detail'].default_value = 2.5
    noise.inputs['W'].default_value = 2.3
    nt.links.new(tc.outputs['UV'], noise.inputs['Vector'])

    gap = nt.nodes.new('ShaderNodeValToRGB')
    gcr = gap.color_ramp
    gcr.elements[0].position = 0.30
    gcr.elements[0].color = (0.18, 0.18, 0.18, 1)
    gcr.elements[1].position = 0.62
    gcr.elements[1].color = (1.0, 1.0, 1.0, 1)
    nt.links.new(noise.outputs['Fac'], gap.inputs['Fac'])

    etched = nt.nodes.new('ShaderNodeMath')
    etched.operation = 'MULTIPLY'
    nt.links.new(ramp.outputs['Color'], etched.inputs[0])
    nt.links.new(gap.outputs['Color'], etched.inputs[1])

    fade_v = nt.nodes.new('ShaderNodeValue')
    alpha = nt.nodes.new('ShaderNodeMath')
    alpha.operation = 'MULTIPLY'
    alpha.use_clamp = True
    nt.links.new(etched.outputs['Value'], alpha.inputs[0])
    nt.links.new(fade_v.outputs['Value'], alpha.inputs[1])

    nt.links.new(alpha.outputs['Value'], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    seal.data.materials.append(mat)

    for f, sc, al in [(1, 2.4, 0.65), (4, 2.95, 0.95), (9, 3.15, 0.42), (frame_end, 3.30, 0.0)]:
        seal.scale = (sc, sc, 1.0)
        seal.rotation_euler = (math.radians(66.0), f * 0.08, 0.0)
        seal.keyframe_insert('scale', frame=f)
        seal.keyframe_insert('rotation_euler', frame=f)
        fade_v.outputs['Value'].default_value = al
        fade_v.outputs['Value'].keyframe_insert('default_value', frame=f)


def add_leyline_pillar(frame_end: int):
    bpy.ops.mesh.primitive_plane_add(size=1.0)
    beam = bpy.context.active_object
    beam.name = 'LeylinePillar'
    beam.location = (0.0, 0.0, 0.15)
    beam.rotation_euler = (math.radians(90.0), 0.0, 0.0)

    mat = bpy.data.materials.new('LeylinePillarMat')
    mat.use_nodes = True
    configure_blended_material(mat)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = 2.6

    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['UV'], sep.inputs['Vector'])

    # Soft horizontal Gaussian-like column profile across U
    ur = nt.nodes.new('ShaderNodeValToRGB')
    ucr = ur.color_ramp
    ucr.elements[0].position = 0.08
    ucr.elements[0].color = (0, 0, 0, 1)
    ucr.elements[1].position = 0.5
    ucr.elements[1].color = (1, 1, 1, 1)
    eu2 = ucr.elements.new(0.92)
    eu2.color = (0, 0, 0, 1)
    nt.links.new(sep.outputs['X'], ur.inputs['Fac'])

    # Taper gently at top & bottom (V)
    vr = nt.nodes.new('ShaderNodeValToRGB')
    vcr = vr.color_ramp
    vcr.elements[0].position = 0.0
    vcr.elements[0].color = (0, 0, 0, 1)
    vcr.elements[1].position = 0.22
    vcr.elements[1].color = (1, 1, 1, 1)
    ev2 = vcr.elements.new(0.98)
    ev2.color = (0, 0, 0, 1)
    nt.links.new(sep.outputs['Y'], vr.inputs['Fac'])

    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 6.0
    nt.links.new(tc.outputs['UV'], noise.inputs['Vector'])

    m1 = nt.nodes.new('ShaderNodeMath')
    m1.operation = 'MULTIPLY'
    nt.links.new(ur.outputs['Color'], m1.inputs[0])
    nt.links.new(vr.outputs['Color'], m1.inputs[1])

    sh = nt.nodes.new('ShaderNodeMapRange')
    sh.inputs['From Min'].default_value = 0.2
    sh.inputs['From Max'].default_value = 0.85
    sh.inputs['To Min'].default_value = 0.6
    sh.inputs['To Max'].default_value = 1.0
    nt.links.new(noise.outputs['Fac'], sh.inputs['Value'])

    m2 = nt.nodes.new('ShaderNodeMath')
    m2.operation = 'MULTIPLY'
    nt.links.new(m1.outputs['Value'], m2.inputs[0])
    nt.links.new(sh.outputs['Result'], m2.inputs[1])

    fade_v = nt.nodes.new('ShaderNodeValue')
    alpha = nt.nodes.new('ShaderNodeMath')
    alpha.operation = 'MULTIPLY'
    alpha.use_clamp = True
    nt.links.new(m2.outputs['Value'], alpha.inputs[0])
    nt.links.new(fade_v.outputs['Value'], alpha.inputs[1])

    col = nt.nodes.new('ShaderNodeValToRGB')
    ccr = col.color_ramp
    ccr.elements[0].position = 0.15
    ccr.elements[0].color = (0.38, 0.64, 0.98, 1.0)
    ccr.elements[1].position = 0.82
    ccr.elements[1].color = (0.94, 0.97, 1.0, 1.0)
    nt.links.new(ur.outputs['Color'], col.inputs['Fac'])
    nt.links.new(col.outputs['Color'], em.inputs['Color'])

    nt.links.new(alpha.outputs['Value'], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    beam.data.materials.append(mat)

    for f, sx, sy, al in [
        (1, 0.45, 0.8, 0.35),
        (3, 1.25, 3.6, 0.92),
        (7, 1.05, 3.9, 0.65),
        (11, 0.55, 4.1, 0.16),
        (frame_end, 0.25, 4.2, 0.0),
    ]:
        beam.scale = (sx, sy, 1.0)
        beam.keyframe_insert('scale', frame=f)
        fade_v.outputs['Value'].default_value = al
        fade_v.outputs['Value'].keyframe_insert('default_value', frame=f)


def add_rising_shards(frame_end: int):
    rng = random.Random(808)
    mat = bpy.data.materials.new('LeylineShardMat')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0.76, 0.88, 1.0, 1.0)
    em.inputs['Strength'].default_value = 2.0
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])

    for i in range(10):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=rng.uniform(0.035, 0.065))
        s = bpy.context.active_object
        s.name = f'LeylineFleck_{i:02d}'
        s.data.materials.append(mat)
        x0 = rng.uniform(-0.85, 0.85)
        s.location = (x0, -0.1, -1.1)
        s.scale = (0.0, 0.0, 0.0)
        s.keyframe_insert('location', frame=2)
        s.keyframe_insert('scale', frame=2)

        s.location = (x0 * 0.72, -0.1, rng.uniform(-0.2, 0.6))
        s.scale = (0.8, 0.8, 1.6)
        s.keyframe_insert('location', frame=6)
        s.keyframe_insert('scale', frame=6)

        s.location = (x0 * 0.5, -0.1, rng.uniform(0.8, 1.7))
        s.scale = (0.0, 0.0, 0.0)
        s.keyframe_insert('location', frame=min(frame_end, 13))
        s.keyframe_insert('scale', frame=min(frame_end, 13))


def main():
    frame_end = 14
    scene = reset_scene_for_vfx(
        frame_end=frame_end,
        res=512,
        ortho_scale=4.8,
        use_glare=True,
        glare_threshold=1.25,
        glare_strength=0.26,
        glare_size=0.42,
    )
    add_leyline_floor_seal(frame_end)
    add_leyline_pillar(frame_end)
    add_rising_shards(frame_end)
    save_and_render(
        scene,
        ROOT / 'assets_src' / 'vfx' / 'vfx_leyline_converge.blend',
        ROOT / 'tmp_vfx_preview' / 'leyline_converge',
    )


if __name__ == '__main__':
    main()
