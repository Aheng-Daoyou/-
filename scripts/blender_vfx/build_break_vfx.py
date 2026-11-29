"""Blender 5.3 generator: Heavy Stone Armor Shatter (BREAK!) VFX (18 transparent frames)."""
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

from vfx_common import (
    build_feathered_star_material,
    configure_blended_material,
    reset_scene_for_vfx,
    save_and_render,
)


def setup_rock_lighting(scene):
    # Warm upper-left canyon sun key + bright amber underside bounce + crisp rim light
    key_data = bpy.data.lights.new('BreakKeyLight', type='AREA')
    key_data.energy = 280.0
    key_data.size = 4.0
    key_data.color = (1.0, 0.84, 0.62)
    key_obj = bpy.data.objects.new('BreakKeyLight', key_data)
    scene.collection.objects.link(key_obj)
    key_obj.location = (-4.5, -5.0, 4.5)
    key_obj.rotation_euler = (math.radians(52.0), math.radians(-18.0), math.radians(-38.0))

    rim_data = bpy.data.lights.new('BreakRimLight', type='POINT')
    rim_data.energy = 160.0
    rim_data.color = (1.0, 0.50, 0.20)
    rim_obj = bpy.data.objects.new('BreakRimLight', rim_data)
    scene.collection.objects.link(rim_obj)
    rim_obj.location = (2.8, -2.5, -2.2)


def build_rock_armor_material():
    mat = bpy.data.materials.new('HematiteArmorMat')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    out.location = (700, 0)

    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.location = (380, 0)
    bsdf.inputs['Roughness'].default_value = 0.72
    bsdf.inputs['Metallic'].default_value = 0.22

    tc = nt.nodes.new('ShaderNodeTexCoord')
    tc.location = (-720, 0)

    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.location = (-460, 140)
    noise.inputs['Scale'].default_value = 6.5
    noise.inputs['Detail'].default_value = 8.0
    nt.links.new(tc.outputs['Object'], noise.inputs['Vector'])

    stone_ramp = nt.nodes.new('ShaderNodeValToRGB')
    stone_ramp.location = (-160, 160)
    cr = stone_ramp.color_ramp
    cr.elements[0].position = 0.25
    cr.elements[0].color = (0.14, 0.055, 0.035, 1.0)  # deep dark iron-hematite
    cr.elements[1].position = 0.72
    cr.elements[1].color = (0.42, 0.18, 0.09, 1.0)    # warm red canyon rock
    nt.links.new(noise.outputs['Fac'], stone_ramp.inputs['Fac'])
    nt.links.new(stone_ramp.outputs['Color'], bsdf.inputs['Base Color'])

    # Glowing golden-magma fracture veins along mineral edges
    vor = nt.nodes.new('ShaderNodeTexVoronoi')
    vor.feature = 'DISTANCE_TO_EDGE'
    vor.location = (-460, -160)
    vor.inputs['Scale'].default_value = 4.2
    nt.links.new(tc.outputs['Object'], vor.inputs['Vector'])

    crack_ramp = nt.nodes.new('ShaderNodeValToRGB')
    crack_ramp.location = (-160, -160)
    ccr = crack_ramp.color_ramp
    ccr.elements[0].position = 0.0
    ccr.elements[0].color = (1.0, 0.72, 0.24, 1.0)
    ccr.elements[1].position = 0.11
    ccr.elements[1].color = (0.0, 0.0, 0.0, 1.0)
    nt.links.new(vor.outputs['Distance'], crack_ramp.inputs['Fac'])

    if 'Emission Color' in bsdf.inputs:
        nt.links.new(crack_ramp.outputs['Color'], bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value = 5.5

    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat


def create_jagged_rock_chunk(name: str, radius: float, rng: random.Random, mat):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)

    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=radius)
    # Angular stone facet perturbation (flat shaded sharp planes)
    sx, sy, sz = rng.uniform(0.65, 1.35), rng.uniform(0.55, 1.15), rng.uniform(0.60, 1.30)
    for v in bm.verts:
        k = rng.uniform(0.72, 1.28)
        v.co.x *= sx * k
        v.co.y *= sy * k
        v.co.z *= sz * k
    for f in bm.faces:
        f.smooth = False
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat)
    return obj


def build_shockwave_ring(frame_end: int):
    # Thin painterly noise-feathered shockwave ring on a UV plane (replaces thick solid torus!)
    bpy.ops.mesh.primitive_plane_add(size=1.0)
    ring = bpy.context.active_object
    ring.name = 'BreakShockwaveRing'
    ring.rotation_euler = (math.radians(90.0), 0.0, 0.0)
    ring.location = (0.0, 0.35, 0.0)

    mat = bpy.data.materials.new('BreakShockRingMat')
    mat.use_nodes = True
    configure_blended_material(mat)
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = 4.6

    tc = nt.nodes.new('ShaderNodeTexCoord')
    # Distance from UV center (0.5, 0.5)
    vec_sub = nt.nodes.new('ShaderNodeVectorMath')
    vec_sub.operation = 'SUBTRACT'
    vec_sub.inputs[1].default_value = (0.5, 0.5, 0.0)
    nt.links.new(tc.outputs['UV'], vec_sub.inputs[0])

    vec_len = nt.nodes.new('ShaderNodeVectorMath')
    vec_len.operation = 'LENGTH'
    nt.links.new(vec_sub.outputs['Vector'], vec_len.inputs[0])

    # Painterly radial noise breakup
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 7.5
    noise.inputs['Detail'].default_value = 6.0
    noise.inputs['Roughness'].default_value = 0.65
    nt.links.new(tc.outputs['UV'], noise.inputs['Vector'])

    n_amp = nt.nodes.new('ShaderNodeMath')
    n_amp.operation = 'MULTIPLY'
    n_amp.inputs[1].default_value = 0.045
    nt.links.new(noise.outputs['Fac'], n_amp.inputs[0])

    rad_noisy = nt.nodes.new('ShaderNodeMath')
    rad_noisy.operation = 'ADD'
    nt.links.new(vec_len.outputs['Value'], rad_noisy.inputs[0])
    nt.links.new(n_amp.outputs['Value'], rad_noisy.inputs[1])

    # Crisp thin bright outer edge (~0.45) with wispy inner smoke trail (0.28..0.44)
    ring_ramp = nt.nodes.new('ShaderNodeValToRGB')
    rcr = ring_ramp.color_ramp
    rcr.elements[0].position = 0.24
    rcr.elements[0].color = (0, 0, 0, 1)
    rcr.elements[1].position = 0.43
    rcr.elements[1].color = (1, 1, 1, 1)
    e2 = rcr.elements.new(0.49)
    e2.color = (0, 0, 0, 1)
    nt.links.new(rad_noisy.outputs['Value'], ring_ramp.inputs['Fac'])

    color_ramp = nt.nodes.new('ShaderNodeValToRGB')
    ccr = color_ramp.color_ramp
    ccr.elements[0].position = 0.15
    ccr.elements[0].color = (0.95, 0.28, 0.06, 1.0)
    ccr.elements[1].position = 0.85
    ccr.elements[1].color = (1.0, 0.90, 0.56, 1.0)
    nt.links.new(ring_ramp.outputs['Color'], color_ramp.inputs['Fac'])
    nt.links.new(color_ramp.outputs['Color'], em.inputs['Color'])

    alpha_val = nt.nodes.new('ShaderNodeValue')
    alpha_mul = nt.nodes.new('ShaderNodeMath')
    alpha_mul.operation = 'MULTIPLY'
    alpha_mul.use_clamp = True
    nt.links.new(ring_ramp.outputs['Color'], alpha_mul.inputs[0])
    nt.links.new(alpha_val.outputs['Value'], alpha_mul.inputs[1])

    nt.links.new(alpha_mul.outputs['Value'], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    ring.data.materials.append(mat)

    for frame, sc, al in [(1, 0.9, 0.95), (3, 2.8, 0.92), (6, 4.4, 0.42), (10, 5.4, 0.0), (frame_end, 5.5, 0.0)]:
        ring.scale = (sc, sc, 1.0)
        ring.keyframe_insert('scale', frame=frame)
        alpha_val.outputs['Value'].default_value = al
        alpha_val.outputs['Value'].keyframe_insert('default_value', frame=frame)


def build_center_burst(frame_end: int):
    burst_mat, alpha_val = build_feathered_star_material(
        'BreakCenterBurstMat',
        core_rgba=(1.0, 0.98, 0.86, 1.0),
        edge_rgba=(1.0, 0.36, 0.08, 1.0),
        strength=5.8,
    )

    # 3 feathered crossing break flares (tapered silky star needles, zero hard rectangles!)
    for idx, deg in enumerate((28.0, 118.0, 74.0)):
        bpy.ops.mesh.primitive_plane_add(size=1.0)
        spike = bpy.context.active_object
        spike.name = f'BreakCrackSpike_{idx}'
        spike.data.materials.append(burst_mat)
        spike.location = (0.0, -0.4, 0.0)
        spike.rotation_euler = (math.radians(90.0), math.radians(deg), 0.0)
        length = 3.4 if idx < 2 else 2.3
        for frame, sx, sy in [(1, length * 0.45, 0.30), (2, length, 0.44), (4, length * 0.92, 0.24), (8, 0.0, 0.0)]:
            spike.scale = (sx, sy, 1.0)
            spike.keyframe_insert('scale', frame=frame)

    for frame, al in [(1, 0.95), (2, 1.0), (5, 0.50), (8, 0.0), (frame_end, 0.0)]:
        alpha_val.outputs['Value'].default_value = al
        alpha_val.outputs['Value'].keyframe_insert('default_value', frame=frame)


def main():
    frame_end = 18
    scene = reset_scene_for_vfx(
        frame_end=frame_end,
        res=512,
        ortho_scale=5.8,
        glare_threshold=0.80,
        glare_strength=0.76,
        glare_size=0.64,
    )
    setup_rock_lighting(scene)

    rock_mat = build_rock_armor_material()
    rng = random.Random(202699)

    # 22 fractured 3D rock armor chunks exploding radially with gravity & tumbling rotation
    for i in range(22):
        rad = rng.uniform(0.16, 0.34)
        chunk = create_jagged_rock_chunk(f'RockChunk_{i:02d}', rad, rng, rock_mat)

        ang = (math.pi * 2.0 * i) / 22.0 + rng.uniform(-0.18, 0.18)
        r0 = rng.uniform(0.08, 0.36)
        x0 = math.cos(ang) * r0
        z0 = math.sin(ang) * r0
        y0 = rng.uniform(-0.35, 0.35)

        spd = rng.uniform(2.2, 4.6)
        vx = math.cos(ang) * spd
        vz = math.sin(ang) * spd + rng.uniform(0.4, 1.6)
        vy = rng.uniform(-0.8, 0.8)
        gravity = -7.6

        rx0, ry0, rz0 = rng.uniform(0, 6.28), rng.uniform(0, 6.28), rng.uniform(0, 6.28)
        vrx, vry, vrz = rng.uniform(-6.5, 6.5), rng.uniform(-6.5, 6.5), rng.uniform(-6.5, 6.5)

        for frame in range(1, frame_end + 1):
            t = (frame - 1) / 24.0
            drag = math.pow(0.92, frame - 1)
            px = x0 + vx * t * (0.65 + 0.35 * drag)
            py = y0 + vy * t
            pz = z0 + vz * t + 0.5 * gravity * t * t
            chunk.location = (px, py, pz)
            chunk.rotation_euler = (rx0 + vrx * t, ry0 + vry * t, rz0 + vrz * t)

            # Pop in sharply on frame 1, hold full mass, then shrink away cleanly at end
            if frame <= 11:
                sc = 1.0
            else:
                sc = max(0.0, 1.0 - (frame - 11) / (frame_end - 11))
            chunk.scale = (sc, sc, sc)
            chunk.keyframe_insert('location', frame=frame)
            chunk.keyframe_insert('rotation_euler', frame=frame)
            chunk.keyframe_insert('scale', frame=frame)

    # 24 glowing ember sparks bursting out with rock rubble
    ember_mat = bpy.data.materials.new('BreakEmberMat')
    ember_mat.use_nodes = True
    ent = ember_mat.node_tree
    ent.nodes.clear()
    eout = ent.nodes.new('ShaderNodeOutputMaterial')
    eem = ent.nodes.new('ShaderNodeEmission')
    eem.inputs['Color'].default_value = (1.0, 0.56, 0.16, 1.0)
    eem.inputs['Strength'].default_value = 9.5
    ent.links.new(eem.outputs['Emission'], eout.inputs['Surface'])

    for i in range(24):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.05)
        em = bpy.context.active_object
        em.name = f'BreakEmber_{i:02d}'
        em.data.materials.append(ember_mat)
        ang = rng.uniform(0, math.pi * 2.0)
        spd = rng.uniform(2.8, 5.4)
        vx, vz = math.cos(ang) * spd, math.sin(ang) * spd
        em.rotation_euler = (0.0, -ang, 0.0)
        for frame in (1, 3, 9, 15):
            t = (frame - 1) / 24.0
            em.location = (vx * t, -0.2, vz * t - 2.6 * t * t)
            sc = 0.0 if frame >= 15 else (2.4 if frame <= 3 else 1.2)
            em.scale = (sc, sc * 0.28, sc * 0.28)
            em.keyframe_insert('location', frame=frame)
            em.keyframe_insert('scale', frame=frame)

    build_shockwave_ring(frame_end)
    build_center_burst(frame_end)

    save_and_render(
        scene,
        ROOT / 'assets_src' / 'vfx' / 'vfx_break_rock.blend',
        ROOT / 'tmp_vfx_preview' / 'break_rock',
    )


if __name__ == '__main__':
    main()
