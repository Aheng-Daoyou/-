"""Shared Blender 5.3 EEVEE + Compositor helpers for restrained, class-authentic 2D VFX."""
import math
from pathlib import Path
import bpy


def configure_blended_material(mat):
    if hasattr(mat, 'surface_render_method'):
        mat.surface_render_method = 'BLENDED'
    if hasattr(mat, 'use_transparent_shadow'):
        mat.use_transparent_shadow = False


def reset_scene_for_vfx(
    frame_end: int,
    res: int = 512,
    ortho_scale: float = 5.4,
    use_glare: bool = False,
    glare_threshold: float = 1.2,
    glare_strength: float = 0.28,
    glare_size: float = 0.45,
):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.use_compositing = use_glare
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.color_depth = '8'
    scene.frame_start = 1
    scene.frame_end = frame_end
    scene.render.fps = 24

    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    scene.view_settings.exposure = 0.0

    if hasattr(scene.eevee, 'taa_render_samples'):
        scene.eevee.taa_render_samples = 32

    world = bpy.data.worlds.new('VfxWorld')
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    if bg:
        bg.inputs['Color'].default_value = (0.0, 0.0, 0.0, 1.0)
        bg.inputs['Strength'].default_value = 0.0
    scene.world = world

    cam_data = bpy.data.cameras.new('VfxCamera')
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = ortho_scale
    cam_data.clip_start = 0.1
    cam_data.clip_end = 50.0
    cam_obj = bpy.data.objects.new('VfxCamera', cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = (0.0, -10.0, 0.0)
    cam_obj.rotation_euler = (math.radians(90.0), 0.0, 0.0)
    scene.camera = cam_obj

    if use_glare:
        ng = bpy.data.node_groups.new('VfxCompositor', 'CompositorNodeTree')
        ng.interface.new_socket(name='Image', in_out='OUTPUT', socket_type='NodeSocketColor')
        scene.compositing_node_group = ng
        if hasattr(scene, 'use_nodes'):
            scene.use_nodes = True

        rl = ng.nodes.new('CompositorNodeRLayers')
        glare = ng.nodes.new('CompositorNodeGlare')
        try:
            glare.inputs['Type'].default_value = 'Fog Glow'
            glare.inputs['Quality'].default_value = 'High'
        except Exception:
            pass
        if 'Threshold' in glare.inputs:
            glare.inputs['Threshold'].default_value = glare_threshold
        if 'Strength' in glare.inputs:
            glare.inputs['Strength'].default_value = glare_strength
        if 'Size' in glare.inputs:
            glare.inputs['Size'].default_value = glare_size

        sep_orig = ng.nodes.new('CompositorNodeSeparateColor')
        bw_glare = ng.nodes.new('CompositorNodeRGBToBW')
        mul_glow = ng.nodes.new('ShaderNodeMath')
        mul_glow.operation = 'MULTIPLY'
        mul_glow.inputs[1].default_value = 1.25
        max_alpha = ng.nodes.new('ShaderNodeMath')
        max_alpha.operation = 'MAXIMUM'
        max_alpha.use_clamp = True
        set_alpha = ng.nodes.new('CompositorNodeSetAlpha')
        if 'Type' in set_alpha.inputs:
            try:
                set_alpha.inputs['Type'].default_value = 'Replace Alpha'
            except Exception:
                pass
        out = ng.nodes.new('NodeGroupOutput')

        ng.links.new(rl.outputs['Image'], glare.inputs['Image'])
        ng.links.new(rl.outputs['Image'], sep_orig.inputs['Image'])
        ng.links.new(glare.outputs['Image'], bw_glare.inputs['Image'])
        ng.links.new(bw_glare.outputs['Val'], mul_glow.inputs[0])
        ng.links.new(sep_orig.outputs['Alpha'], max_alpha.inputs[0])
        ng.links.new(mul_glow.outputs['Value'], max_alpha.inputs[1])
        ng.links.new(glare.outputs['Image'], set_alpha.inputs['Image'])
        ng.links.new(max_alpha.outputs['Value'], set_alpha.inputs['Alpha'])
        ng.links.new(set_alpha.outputs['Image'], out.inputs['Image'])

    return scene


def save_and_render(scene, blend_path: Path, frame_dir: Path):
    blend_path.parent.mkdir(parents=True, exist_ok=True)
    frame_dir.mkdir(parents=True, exist_ok=True)
    for old in frame_dir.glob('frame_*.png'):
        old.unlink()

    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
    scene.render.filepath = str(frame_dir / 'frame_')
    bpy.ops.render.render(animation=True)
    print(f'[Blender VFX] Saved {blend_path} & rendered {scene.frame_end} frames -> {frame_dir}', flush=True)
