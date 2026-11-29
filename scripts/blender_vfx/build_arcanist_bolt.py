"""星素学徒 (Arcanist) · 星素飞弹 (skill_ether_bolt):
清雅克制的低魔星素学派风格——蚀刻断弧星盘轨 + 柔光月白星尘核 + 4 枚纤细星轨指针 + 12 粒淡蓝星尘，
绝不搞生硬几何同心圆或厚重荧光炸屏。"""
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


def add_etched_astrolabe_ring(name: str, scale_peak: float, rot_speed: float, frame_end: int, noise_seed: float):
    """Delicate broken antique-astrolabe orbit arc (hairline thickness + organic broken gaps)."""
    bpy.ops.mesh.primitive_plane_add(size=1.0)
    ring = bpy.context.active_object
    ring.name = name
    ring.rotation_euler = (math.radians(90.0), 0.0, 0.0)
    ring.location = (0.0, 0.2, 0.0)

    mat = bpy.data.materials.new(f'{name}_Mat')
    mat.use_nodes = True
    configure_blended_material(mat)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0.62, 0.80, 1.0, 1.0)
    em.inputs['Strength'].default_value = 2.1

    tc = nt.nodes.new('ShaderNodeTexCoord')
    sub = nt.nodes.new('ShaderNodeVectorMath')
    sub.operation = 'SUBTRACT'
    sub.inputs[1].default_value = (0.5, 0.5, 0.0)
    nt.links.new(tc.outputs['UV'], sub.inputs[0])
    length = nt.nodes.new('ShaderNodeVectorMath')
    length.operation = 'LENGTH'
    nt.links.new(sub.outputs['Vector'], length.inputs[0])

    # Ultra-delicate hairline orbit (0.43..0.46)
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    rcr = ramp.color_ramp
    rcr.elements[0].position = 0.425
    rcr.elements[0].color = (0, 0, 0, 1)
    rcr.elements[1].position = 0.445
    rcr.elements[1].color = (1, 1, 1, 1)
    e2 = rcr.elements.new(0.465)
    e2.color = (0, 0, 0, 1)
    nt.links.new(length.outputs['Value'], ramp.inputs['Fac'])

    # Break the ring organically into etched celestial arcs via procedural noise
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.noise_dimensions = '4D'
    noise.inputs['Scale'].default_value = 3.2
    noise.inputs['Detail'].default_value = 3.0
    noise.inputs['W'].default_value = noise_seed
    nt.links.new(tc.outputs['UV'], noise.inputs['Vector'])

    gap_ramp = nt.nodes.new('ShaderNodeValToRGB')
    gcr = gap_ramp.color_ramp
    gcr.elements[0].position = 0.34
    gcr.elements[0].color = (0.08, 0.08, 0.08, 1)
    gcr.elements[1].position = 0.62
    gcr.elements[1].color = (1.0, 1.0, 1.0, 1)
    nt.links.new(noise.outputs['Fac'], gap_ramp.inputs['Fac'])

    ring_broken = nt.nodes.new('ShaderNodeMath')
    ring_broken.operation = 'MULTIPLY'
    nt.links.new(ramp.outputs['Color'], ring_broken.inputs[0])
    nt.links.new(gap_ramp.outputs['Color'], ring_broken.inputs[1])

    fade_val = nt.nodes.new('ShaderNodeValue')
    alpha = nt.nodes.new('ShaderNodeMath')
    alpha.operation = 'MULTIPLY'
    alpha.use_clamp = True
    nt.links.new(ring_broken.outputs['Value'], alpha.inputs[0])
    nt.links.new(fade_val.outputs['Value'], alpha.inputs[1])

    nt.links.new(alpha.outputs['Value'], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    ring.data.materials.append(mat)

    for f, sc, al in [
        (1, 0.45, 0.72),
        (3, scale_peak * 0.76, 0.92),
        (7, scale_peak, 0.45),
        (11, scale_peak * 1.15, 0.0),
        (frame_end, scale_peak * 1.2, 0.0),
    ]:
        ring.scale = (sc, sc, 1.0)
        ring.rotation_euler = (math.radians(90.0), rot_speed * (f / frame_end), 0.0)
        ring.keyframe_insert('scale', frame=f)
        ring.keyframe_insert('rotation_euler', frame=f)
        fade_val.outputs['Value'].default_value = al
        fade_val.outputs['Value'].keyframe_insert('default_value', frame=f)


def add_soft_star_core_and_compass_ticks(frame_end: int):
    """Soft feathered celestial spark + 4 tiny astrolabe compass ticks + 12 dispersing star motes."""
    # 1. Soft radial feathered star core billboard (NO hard flat pentagon!)
    bpy.ops.mesh.primitive_plane_add(size=1.35)
    core = bpy.context.active_object
    core.name = 'AstralSoftCore'
    core.rotation_euler = (math.radians(90.0), 0.0, 0.0)
    core.location = (0.0, 0.05, 0.0)

    cmat = bpy.data.materials.new('AstralSoftCoreMat')
    cmat.use_nodes = True
    configure_blended_material(cmat)
    nt = cmat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = 2.6

    tc = nt.nodes.new('ShaderNodeTexCoord')
    sub = nt.nodes.new('ShaderNodeVectorMath')
    sub.operation = 'SUBTRACT'
    sub.inputs[1].default_value = (0.5, 0.5, 0.0)
    nt.links.new(tc.outputs['UV'], sub.inputs[0])

    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(sub.outputs['Vector'], sep.inputs['Vector'])

    length = nt.nodes.new('ShaderNodeVectorMath')
    length.operation = 'LENGTH'
    nt.links.new(sub.outputs['Vector'], length.inputs[0])

    # Smooth feathered radial falloff
    rad_ramp = nt.nodes.new('ShaderNodeValToRGB')
    rcr = rad_ramp.color_ramp
    rcr.elements[0].position = 0.0
    rcr.elements[0].color = (1.0, 1.0, 1.0, 1.0)
    rcr.elements[1].position = 0.16
    rcr.elements[1].color = (0.45, 0.45, 0.45, 1.0)
    e2 = rcr.elements.new(0.46)
    e2.color = (0.0, 0.0, 0.0, 1.0)
    nt.links.new(length.outputs['Value'], rad_ramp.inputs['Fac'])

    # Subtle 4-point slender star glint (delicate, NOT huge anime cross!)
    abs_x = nt.nodes.new('ShaderNodeMath')
    abs_x.operation = 'ABSOLUTE'
    nt.links.new(sep.outputs['X'], abs_x.inputs[0])
    abs_y = nt.nodes.new('ShaderNodeMath')
    abs_y.operation = 'ABSOLUTE'
    nt.links.new(sep.outputs['Y'], abs_y.inputs[0])

    # Cross intensity: max(smoothstep(0.035, 0, abs_x), smoothstep(0.035, 0, abs_y)) * radial falloff
    mx = nt.nodes.new('ShaderNodeMapRange')
    mx.inputs['From Min'].default_value = 0.0
    mx.inputs['From Max'].default_value = 0.028
    mx.inputs['To Min'].default_value = 1.0
    mx.inputs['To Max'].default_value = 0.0
    nt.links.new(abs_x.outputs['Value'], mx.inputs['Value'])

    my = nt.nodes.new('ShaderNodeMapRange')
    my.inputs['From Min'].default_value = 0.0
    my.inputs['From Max'].default_value = 0.028
    my.inputs['To Min'].default_value = 1.0
    my.inputs['To Max'].default_value = 0.0
    nt.links.new(abs_y.outputs['Value'], my.inputs['Value'])

    c_max = nt.nodes.new('ShaderNodeMath')
    c_max.operation = 'MAXIMUM'
    nt.links.new(mx.outputs['Result'], c_max.inputs[0])
    nt.links.new(my.outputs['Result'], c_max.inputs[1])

    c_fall = nt.nodes.new('ShaderNodeMapRange')
    c_fall.inputs['From Min'].default_value = 0.0
    c_fall.inputs['From Max'].default_value = 0.44
    c_fall.inputs['To Min'].default_value = 0.85
    c_fall.inputs['To Max'].default_value = 0.0
    nt.links.new(length.outputs['Value'], c_fall.inputs['Value'])

    c_star = nt.nodes.new('ShaderNodeMath')
    c_star.operation = 'MULTIPLY'
    nt.links.new(c_max.outputs['Value'], c_star.inputs[0])
    nt.links.new(c_fall.outputs['Result'], c_star.inputs[1])

    combined = nt.nodes.new('ShaderNodeMath')
    combined.operation = 'MAXIMUM'
    nt.links.new(rad_ramp.outputs['Color'], combined.inputs[0])
    nt.links.new(c_star.outputs['Value'], combined.inputs[1])

    fade_val = nt.nodes.new('ShaderNodeValue')
    alpha = nt.nodes.new('ShaderNodeMath')
    alpha.operation = 'MULTIPLY'
    alpha.use_clamp = True
    nt.links.new(combined.outputs['Value'], alpha.inputs[0])
    nt.links.new(fade_val.outputs['Value'], alpha.inputs[1])

    col_ramp = nt.nodes.new('ShaderNodeValToRGB')
    ccr = col_ramp.color_ramp
    ccr.elements[0].position = 0.08
    ccr.elements[0].color = (0.45, 0.72, 1.0, 1.0)
    ccr.elements[1].position = 0.78
    ccr.elements[1].color = (0.94, 0.98, 1.0, 1.0)
    nt.links.new(combined.outputs['Value'], col_ramp.inputs['Fac'])
    nt.links.new(col_ramp.outputs['Color'], em.inputs['Color'])

    nt.links.new(alpha.outputs['Value'], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    core.data.materials.append(cmat)

    for f, sc, al in [(1, 0.65, 0.95), (2, 1.05, 1.0), (5, 0.75, 0.42), (9, 0.35, 0.0), (frame_end, 0.2, 0.0)]:
        core.scale = (sc, sc, 1.0)
        core.rotation_euler = (math.radians(90.0), f * 0.12, 0.0)
        core.keyframe_insert('scale', frame=f)
        core.keyframe_insert('rotation_euler', frame=f)
        fade_val.outputs['Value'].default_value = al
        fade_val.outputs['Value'].keyframe_insert('default_value', frame=f)

    # 2. 12 fine pale-blue & warm-silver starlight motes drifting outward softly
    mote_mat = bpy.data.materials.new('AstralMoteMat')
    mote_mat.use_nodes = True
    mnt = mote_mat.node_tree
    mnt.nodes.clear()
    mout = mnt.nodes.new('ShaderNodeOutputMaterial')
    mem = mnt.nodes.new('ShaderNodeEmission')
    mem.inputs['Color'].default_value = (0.76, 0.90, 1.0, 1.0)
    mem.inputs['Strength'].default_value = 2.4
    mnt.links.new(mem.outputs['Emission'], mout.inputs['Surface'])

    rng = random.Random(307)
    for i in range(12):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=rng.uniform(0.025, 0.045))
        m = bpy.context.active_object
        m.name = f'AstralMote_{i:02d}'
        m.data.materials.append(mote_mat)
        ang = (math.pi * 2.0 * i) / 12.0 + rng.uniform(-0.22, 0.22)
        dist = rng.uniform(0.85, 1.65)
        m.location = (0.0, -0.1, 0.0)
        m.scale = (0.0, 0.0, 0.0)
        m.keyframe_insert('location', frame=1)
        m.keyframe_insert('scale', frame=1)

        m.location = (math.cos(ang) * dist * 0.45, -0.1, math.sin(ang) * dist * 0.45)
        m.scale = (1.0, 1.0, 1.0)
        m.keyframe_insert('location', frame=4)
        m.keyframe_insert('scale', frame=4)

        f_end = min(frame_end, rng.randint(9, 12))
        m.location = (math.cos(ang) * dist, -0.1, math.sin(ang) * dist + 0.16)
        m.scale = (0.0, 0.0, 0.0)
        m.keyframe_insert('location', frame=f_end)
        m.keyframe_insert('scale', frame=f_end)


def main():
    frame_end = 12
    # Very restrained soft glow ONLY for Arcane class
    scene = reset_scene_for_vfx(
        frame_end=frame_end,
        res=512,
        ortho_scale=4.8,
        use_glare=True,
        glare_threshold=1.30,
        glare_strength=0.25,
        glare_size=0.42,
    )
    add_etched_astrolabe_ring('AstralRing_Outer', scale_peak=2.30, rot_speed=0.95, frame_end=frame_end, noise_seed=1.7)
    add_etched_astrolabe_ring('AstralRing_Inner', scale_peak=1.38, rot_speed=-1.35, frame_end=frame_end, noise_seed=5.3)
    add_soft_star_core_and_compass_ticks(frame_end)

    save_and_render(
        scene,
        ROOT / 'assets_src' / 'vfx' / 'vfx_arcanist_bolt.blend',
        ROOT / 'tmp_vfx_preview' / 'arcanist_bolt',
    )


if __name__ == '__main__':
    main()
