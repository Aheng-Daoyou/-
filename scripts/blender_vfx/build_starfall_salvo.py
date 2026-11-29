"""狙翎 (Star Stalker) · 猎影穿甲 / 星陨齐射 (skill_shadow_mark / skill_starfall_salvo):
极速精准穿甲狙杀——细密银蓝十字准星短暂锁定 + 三支斜上方高速汇集贯穿的冷银穿甲箭矢，锐利克制。"""
import math
import sys
from pathlib import Path
import bmesh
import bpy

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT = SCRIPT_DIR.parents[1]
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from vfx_common import configure_blended_material, reset_scene_for_vfx, save_and_render


def create_pierce_arrow(name: str, loc, angle_deg: float, length: float = 4.4, max_h: float = 0.12):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')
    u_steps = 28
    grid = []
    for i in range(u_steps + 1):
        u = i / u_steps
        x = -length * 0.5 + length * u
        h = max_h * min(1.0, math.pow(u, 0.7) * math.pow(1.0 - u, 0.22) * 1.5)
        grid.append([bm.verts.new((x, 0.0, -h * 0.5)), bm.verts.new((x, 0.0, h * 0.5))])
    for i in range(u_steps):
        f = bm.faces.new((grid[i][0], grid[i + 1][0], grid[i + 1][1], grid[i][1]))
        f.smooth = True
        uvs = [(i / u_steps, 0.0), ((i + 1) / u_steps, 0.0), ((i + 1) / u_steps, 1.0), (i / u_steps, 1.0)]
        for loop, uv in zip(f.loops, uvs):
            loop[uv_layer].uv = uv
    bm.to_mesh(mesh)
    bm.free()
    obj.location = loc
    obj.rotation_euler = (0.0, math.radians(angle_deg), 0.0)
    return obj


def build_silver_bolt_mat(name: str, delay: int, frame_end: int):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    configure_blended_material(mat)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = 2.2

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
    hm.inputs['From Max'].default_value = 0.06
    nt.links.new(hs.outputs['Value'], hm.inputs['Value'])

    ts = nt.nodes.new('ShaderNodeMath')
    ts.operation = 'SUBTRACT'
    nt.links.new(sep.outputs['X'], ts.inputs[0])
    nt.links.new(tv.outputs['Value'], ts.inputs[1])
    tm = nt.nodes.new('ShaderNodeMapRange')
    tm.inputs['From Min'].default_value = 0.0
    tm.inputs['From Max'].default_value = 0.44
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
    ccr.elements[0].color = (0.56, 0.78, 1.0, 1.0)
    ccr.elements[1].position = 0.85
    ccr.elements[1].color = (0.96, 0.99, 1.0, 1.0)
    nt.links.new(m2.outputs['Value'], col.inputs['Fac'])
    nt.links.new(col.outputs['Color'], em.inputs['Color'])

    nt.links.new(alpha.outputs['Value'], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])

    keys = [
        (1, 0.0, -0.2, 0.0),
        (1 + delay, 0.25, -0.05, 0.95),
        (3 + delay, 0.98, 0.15, 1.0),
        (5 + delay, 1.18, 0.65, 0.55),
        (8 + delay, 1.25, 1.15, 0.0),
        (frame_end, 1.25, 1.20, 0.0),
    ]
    for f, h_v, t_v, a_v in keys:
        cf = min(frame_end, max(1, f))
        hv.outputs['Value'].default_value = h_v
        hv.outputs['Value'].keyframe_insert('default_value', frame=cf)
        tv.outputs['Value'].default_value = t_v
        tv.outputs['Value'].keyframe_insert('default_value', frame=cf)
        fv.outputs['Value'].default_value = a_v
        fv.outputs['Value'].keyframe_insert('default_value', frame=cf)
    return mat


def add_precision_reticle(frame_end: int):
    # Fine diamond precision reticle centering on target
    bpy.ops.mesh.primitive_plane_add(size=1.0)
    ret = bpy.context.active_object
    ret.name = 'SniperReticle'
    ret.location = (0.15, 0.1, 0.0)
    ret.rotation_euler = (math.radians(90.0), math.radians(45.0), 0.0)

    mat = bpy.data.materials.new('ReticleMat')
    mat.use_nodes = True
    configure_blended_material(mat)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0.76, 0.90, 1.0, 1.0)
    em.inputs['Strength'].default_value = 2.0

    tc = nt.nodes.new('ShaderNodeTexCoord')
    sub = nt.nodes.new('ShaderNodeVectorMath')
    sub.operation = 'SUBTRACT'
    sub.inputs[1].default_value = (0.5, 0.5, 0.0)
    nt.links.new(tc.outputs['UV'], sub.inputs[0])
    ln = nt.nodes.new('ShaderNodeVectorMath')
    ln.operation = 'LENGTH'
    nt.links.new(sub.outputs['Vector'], ln.inputs[0])

    ramp = nt.nodes.new('ShaderNodeValToRGB')
    rcr = ramp.color_ramp
    rcr.elements[0].position = 0.42
    rcr.elements[0].color = (0, 0, 0, 1)
    rcr.elements[1].position = 0.445
    rcr.elements[1].color = (1, 1, 1, 1)
    e2 = rcr.elements.new(0.47)
    e2.color = (0, 0, 0, 1)
    nt.links.new(ln.outputs['Value'], ramp.inputs['Fac'])

    fv = nt.nodes.new('ShaderNodeValue')
    al = nt.nodes.new('ShaderNodeMath')
    al.operation = 'MULTIPLY'
    nt.links.new(ramp.outputs['Color'], al.inputs[0])
    nt.links.new(fv.outputs['Value'], al.inputs[1])

    nt.links.new(al.outputs['Value'], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    ret.data.materials.append(mat)

    for f, sc, a in [(1, 1.85, 0.85), (4, 1.05, 0.95), (8, 0.85, 0.35), (12, 0.65, 0.0), (frame_end, 0.6, 0.0)]:
        ret.scale = (sc, sc, 1.0)
        ret.keyframe_insert('scale', frame=f)
        fv.outputs['Value'].default_value = a
        fv.outputs['Value'].keyframe_insert('default_value', frame=f)


def main():
    frame_end = 13
    scene = reset_scene_for_vfx(frame_end=frame_end, res=512, ortho_scale=4.8, use_glare=False)
    add_precision_reticle(frame_end)
    specs = [
        (0.0, 0.48, -24.0, 0),
        (0.08, 0.10, -14.0, 2),
        (0.18, -0.32, -8.0, 4),
    ]
    for i, (px, pz, ang, delay) in enumerate(specs):
        a = create_pierce_arrow(f'StarSalvoArrow_{i}', (px, -0.04 * i, pz), ang)
        a.data.materials.append(build_silver_bolt_mat(f'SalvoMat_{i}', delay=delay, frame_end=frame_end))
    save_and_render(
        scene,
        ROOT / 'assets_src' / 'vfx' / 'vfx_starfall_salvo.blend',
        ROOT / 'tmp_vfx_preview' / 'starfall_salvo',
    )


if __name__ == '__main__':
    main()
