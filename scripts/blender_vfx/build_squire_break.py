"""见习剑士 (Squire) · 破盾重击 / 碎岩 (skill_shield_breaker):
克制写实的物理碎石与岩尘爆发——无发光熔岩纹、无花哨大光环、无霓虹泛光。
表现：沉重钝击裂纹一瞬 + 16 块哑光暗褐/赤铁实心碎石崩飞 + 2 团柔和灰褐岩尘散开。"""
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


def setup_natural_sunlight(scene):
    # Matches Kalain outdoor upper-left daylight (warm key + soft cool-grey sky fill)
    key = bpy.data.lights.new('SunKey', type='AREA')
    key.energy = 320.0
    key.size = 4.5
    key.color = (1.0, 0.90, 0.76)
    kobj = bpy.data.objects.new('SunKey', key)
    scene.collection.objects.link(kobj)
    kobj.location = (-4.5, -5.0, 4.8)
    kobj.rotation_euler = (math.radians(50.0), math.radians(-16.0), math.radians(-40.0))

    fill = bpy.data.lights.new('SkyFill', type='AREA')
    fill.energy = 85.0
    fill.size = 5.0
    fill.color = (0.78, 0.84, 0.94)
    fobj = bpy.data.objects.new('SkyFill', fill)
    scene.collection.objects.link(fobj)
    fobj.location = (4.0, -4.0, -2.5)
    fobj.rotation_euler = (math.radians(110.0), 0.0, math.radians(38.0))


def build_matte_stone_material():
    mat = bpy.data.materials.new('MatteGraniteArmorMat')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Roughness'].default_value = 0.88
    bsdf.inputs['Metallic'].default_value = 0.08

    tc = nt.nodes.new('ShaderNodeTexCoord')
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 7.0
    noise.inputs['Detail'].default_value = 8.0
    nt.links.new(tc.outputs['Object'], noise.inputs['Vector'])

    ramp = nt.nodes.new('ShaderNodeValToRGB')
    cr = ramp.color_ramp
    cr.elements[0].position = 0.22
    cr.elements[0].color = (0.14, 0.11, 0.09, 1.0)   # dark weathered ironstone
    cr.elements[1].position = 0.78
    cr.elements[1].color = (0.42, 0.29, 0.21, 1.0)   # dusty rust-brown granite
    nt.links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat


def create_stone_shard(name: str, radius: float, rng: random.Random, mat):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=radius)
    sx, sy, sz = rng.uniform(0.65, 1.35), rng.uniform(0.45, 0.95), rng.uniform(0.60, 1.25)
    for v in bm.verts:
        k = rng.uniform(0.74, 1.24)
        v.co.x *= sx * k
        v.co.y *= sy * k
        v.co.z *= sz * k
    for f in bm.faces:
        f.smooth = False
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat)
    return obj


def add_dust_puff(frame_end: int):
    # Soft matte warm-grey mineral dust cloud expanding behind shattering rocks
    bpy.ops.mesh.primitive_plane_add(size=1.0)
    dust = bpy.context.active_object
    dust.name = 'StoneDustPuff'
    dust.rotation_euler = (math.radians(90.0), 0.0, 0.0)
    dust.location = (0.0, 0.35, 0.0)

    mat = bpy.data.materials.new('StoneDustMat')
    mat.use_nodes = True
    configure_blended_material(mat)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0.58, 0.44, 0.34, 1.0)
    em.inputs['Strength'].default_value = 0.85

    tc = nt.nodes.new('ShaderNodeTexCoord')
    sub = nt.nodes.new('ShaderNodeVectorMath')
    sub.operation = 'SUBTRACT'
    sub.inputs[1].default_value = (0.5, 0.5, 0.0)
    nt.links.new(tc.outputs['UV'], sub.inputs[0])
    length = nt.nodes.new('ShaderNodeVectorMath')
    length.operation = 'LENGTH'
    nt.links.new(sub.outputs['Vector'], length.inputs[0])

    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 4.2
    noise.inputs['Detail'].default_value = 7.0
    noise.inputs['Roughness'].default_value = 0.72
    nt.links.new(tc.outputs['UV'], noise.inputs['Vector'])

    rad_mask = nt.nodes.new('ShaderNodeMapRange')
    rad_mask.inputs['From Min'].default_value = 0.48
    rad_mask.inputs['From Max'].default_value = 0.06
    nt.links.new(length.outputs['Value'], rad_mask.inputs['Value'])

    cloud = nt.nodes.new('ShaderNodeMath')
    cloud.operation = 'MULTIPLY'
    nt.links.new(rad_mask.outputs['Result'], cloud.inputs[0])
    nt.links.new(noise.outputs['Fac'], cloud.inputs[1])

    fade_val = nt.nodes.new('ShaderNodeValue')
    alpha = nt.nodes.new('ShaderNodeMath')
    alpha.operation = 'MULTIPLY'
    alpha.use_clamp = True
    nt.links.new(cloud.outputs['Value'], alpha.inputs[0])
    nt.links.new(fade_val.outputs['Value'], alpha.inputs[1])

    nt.links.new(alpha.outputs['Value'], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    dust.data.materials.append(mat)

    for f, sc, al in [(1, 1.1, 0.65), (3, 2.3, 0.78), (8, 3.3, 0.40), (14, 3.9, 0.0), (frame_end, 4.0, 0.0)]:
        dust.scale = (sc, sc, 1.0)
        dust.keyframe_insert('scale', frame=f)
        fade_val.outputs['Value'].default_value = al
        fade_val.outputs['Value'].keyframe_insert('default_value', frame=f)


def add_brief_impact_cracks(frame_end: int):
    # Brief matte-white shock lines on frames 1-4 (grounded punch, no giant neon ring)
    mat = bpy.data.materials.new('ImpactCrackLineMat')
    mat.use_nodes = True
    configure_blended_material(mat)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0.95, 0.88, 0.74, 1.0)
    em.inputs['Strength'].default_value = 1.6
    fade_val = nt.nodes.new('ShaderNodeValue')
    nt.links.new(fade_val.outputs['Value'], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])

    rng = random.Random(77)
    for i in range(6):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.04)
        sp = bpy.context.active_object
        sp.name = f'BreakSpark_{i}'
        sp.data.materials.append(mat)
        ang = (math.pi * 2.0 * i) / 6.0 + rng.uniform(-0.2, 0.2)
        spd = rng.uniform(1.8, 3.1)
        sp.rotation_euler = (0.0, -ang, 0.0)
        for f in (1, 3, 7):
            t = (f - 1) / 24.0
            sp.location = (math.cos(ang) * spd * t, -0.2, math.sin(ang) * spd * t - 1.5 * t * t)
            sc = 2.6 if f <= 2 else (1.3 if f == 3 else 0.0)
            sp.scale = (sc, 0.22, 0.22)
            sp.keyframe_insert('location', frame=f)
            sp.keyframe_insert('scale', frame=f)

    for f, al in [(1, 0.9), (3, 0.65), (6, 0.0), (frame_end, 0.0)]:
        fade_val.outputs['Value'].default_value = al
        fade_val.outputs['Value'].keyframe_insert('default_value', frame=f)


def main():
    frame_end = 16
    # Pure grounded rock shatter: NO neon glare!
    scene = reset_scene_for_vfx(frame_end=frame_end, res=512, ortho_scale=5.4, use_glare=False)
    setup_natural_sunlight(scene)
    stone_mat = build_matte_stone_material()
    rng = random.Random(404)

    for i in range(16):
        rad = rng.uniform(0.15, 0.30)
        chunk = create_stone_shard(f'GraniteShard_{i:02d}', rad, rng, stone_mat)
        ang = (math.pi * 2.0 * i) / 16.0 + rng.uniform(-0.22, 0.22)
        r0 = rng.uniform(0.05, 0.26)
        x0, z0 = math.cos(ang) * r0, math.sin(ang) * r0
        y0 = rng.uniform(-0.25, 0.25)
        spd = rng.uniform(1.8, 3.8)
        vx, vz = math.cos(ang) * spd, math.sin(ang) * spd + rng.uniform(0.4, 1.4)
        rx0, ry0, rz0 = rng.uniform(0, 6.28), rng.uniform(0, 6.28), rng.uniform(0, 6.28)
        vrx, vry, vrz = rng.uniform(-5.5, 5.5), rng.uniform(-5.5, 5.5), rng.uniform(-5.5, 5.5)

        for frame in range(1, frame_end + 1):
            t = (frame - 1) / 24.0
            chunk.location = (x0 + vx * t * 0.85, y0, z0 + vz * t - 4.2 * t * t)
            chunk.rotation_euler = (rx0 + vrx * t, ry0 + vry * t, rz0 + vrz * t)
            sc = 1.0 if frame <= 10 else max(0.0, 1.0 - (frame - 10) / (frame_end - 10))
            chunk.scale = (sc, sc, sc)
            chunk.keyframe_insert('location', frame=frame)
            chunk.keyframe_insert('rotation_euler', frame=frame)
            chunk.keyframe_insert('scale', frame=frame)

    add_dust_puff(frame_end)
    add_brief_impact_cracks(frame_end)
    save_and_render(
        scene,
        ROOT / 'assets_src' / 'vfx' / 'vfx_squire_break.blend',
        ROOT / 'tmp_vfx_preview' / 'squire_break',
    )


if __name__ == '__main__':
    main()
