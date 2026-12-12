# /// script
# requires-python = ">=3.11"
# dependencies = []
# ///
"""Build the pilot with Blender --background --factory-startup --python tools/pilot.py."""
import bpy
from pathlib import Path
from math import radians
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
out = Path(__file__).resolve().parents[1] / 'public' / 'pilot.glb'


def paint(name, color, rough=.42, metal=.05, light=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    shader = m.node_tree.nodes['Principled BSDF']
    rgba = [pow(c / 255, 2.2) for c in bytes.fromhex(color)] + [1]
    shader.inputs['Base Color'].default_value = rgba
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal
    if light:
        shader.inputs['Emission Color'].default_value = rgba
        shader.inputs['Emission Strength'].default_value = light
    return m


orange = paint('Tangerine', 'ff6a21', .3, .09, .12)
gold = paint('Safety stripe', 'ffb53b', .32)
pearl = paint('Porcelain', 'fffbeb', .28, .12, .08)
rubber = paint('Graphite', '202637', .6)
steel = paint('Titanium', '596986', .27, .45)
glass = paint('Obsidian', '092038', .18, .24, .12)
aqua = paint('Electroluminescence', '50ffff', .25, 0, 2)
shine = paint('Sky', '719fc5', .27, 0, .35)


def vec(x, y, z):
    return Vector((x, -z, y))


def group(name, y):
    ob = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(ob)
    ob.location.z = y
    return ob


def piece(mat, x, y, z, w, h, d, radius=None, tilt=0):
    if radius is None:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=14)
    else:
        bpy.ops.mesh.primitive_cube_add()
    obj = bpy.context.object
    obj.dimensions = (w, d, h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if radius:
        mod = obj.modifiers.new('Round', 'BEVEL')
        mod.width = radius
        mod.segments = 4
        bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.shade_smooth()
    if radius:
        mod = obj.modifiers.new('Normals', 'WEIGHTED_NORMAL')
        mod.keep_sharp = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.materials.append(mat)
    obj.parent = pivot
    obj.location = vec(x, y, z) - pivot.location
    obj.rotation_euler.x = radians(tilt)


pivot = group('Suit', .48)
piece(orange, 0,.664,0, .536,.57,.45,.17)
piece(rubber, 0,.47,0, .54,.11,.44,.052)
piece(steel, 0,.47,.222, .166,.088,.035,.017)
piece(gold, 0,.47,.243, .09,.038,.015,.006)
piece(rubber, 0,.892,0, .59,.15,.525)
piece(pearl, 0,.706,.217, .328,.21,.062,.03)
piece(rubber, 0,.712,.25, .261,.139,.028,.012)
piece(aqua, -.043,.725,.27, .12,.047,.015,.007)
piece(orange, .074,.725,.27, .048,.048,.015,.007)
# Life support pack and power cell
piece(rubber, 0,.676,-.278, .562,.536,.27,.078)
piece(pearl, 0,.689,-.312, .486,.466,.26,.074)
piece(steel, 0,.687,-.435, .35,.292,.061,.03)
for i in range(3):
    piece(aqua if i < 2 else rubber, 0,.766-i*.08,-.468, .227,.034,.023,.011)
for s in (-1,1):
    piece(gold, .248*s,.674,-.328, .08,.278,.171,.039)

pivot = group('Helmet', 1.235)
piece(pearl, 0,1.235,0, .886,.827,.842)
piece(orange, 0,1.24,-.043, .295,.837,.781,.145)
piece(rubber, 0,1.263,.139, .874,.692,.682)
piece(gold, 0,1.283,.163, .848,.656,.65)
piece(glass, 0,1.292,.185, .814,.621,.656)
for s in (-1,1):
    piece(aqua, s*.104,1.342,.501, .051,.121,.023)
    piece(rubber, s*.426,1.219,-.024, .128,.322,.32)
    piece(orange, s*.456,1.219,-.024, .139,.28,.28)
    piece(pearl, s*.516,1.219,-.024, .044,.169,.169)
    piece(aqua, s*.538,1.219,-.024, .02,.105,.105)
piece(shine, -.186,1.478,.396, .128,.034,.022,tilt=-40)
piece(shine, -.276,1.432,.377, .041,.029,.021,tilt=-30)
piece(steel, .448,1.45,-.04, .033,.278,.033,.016)
piece(aqua, .448,1.591,-.04, .083,.083,.083)

for s, side in ((-1,'Left'),(1,'Right')):
    pivot = group('Arm'+side, .803)
    pivot.location.x = s*.34
    piece(orange, s*.362,.683,0, .203,.384,.214,.099)
    piece(pearl, s*.364,.749,0, .21,.093,.22,.044)
    piece(rubber, s*.368,.544,.01, .211,.086,.221,.042)
    piece(gold, s*.368,.554,.011, .218,.036,.225,.017)
    piece(pearl, s*.367,.454,.037, .199,.192,.224,.088)
    piece(rubber, s*.329,.437,.125, .105,.117,.102)
    pivot = group('Leg'+side, .431)
    pivot.location.x = s*.146
    piece(orange, s*.146,.317,0, .232,.32,.256,.1)
    piece(pearl, s*.146,.247,.001, .243,.083,.266,.041)
    piece(rubber, s*.146,.141,.04, .256,.207,.335,.078)
    piece(orange, s*.146,.136,.126, .26,.133,.206,.061)
    piece(steel, s*.146,.044,.044, .274,.088,.363,.042)

# Merge each rigid assembly, keeping the joints independently addressable.
for joint in [o for o in bpy.context.scene.objects if o.type == 'EMPTY']:
    bpy.ops.object.select_all(action='DESELECT')
    for child in joint.children:
        child.select_set(True)
        bpy.context.view_layer.objects.active = child
    bpy.ops.object.join()
    bpy.context.object.name = joint.name + 'Mesh'

bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_yup=True)
