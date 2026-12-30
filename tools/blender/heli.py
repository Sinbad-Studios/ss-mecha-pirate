# Chinook: split the rotors off so they can spin, slim the hull, export. blender -b --python heli.py -- <chinook.blend> <out dir>
import bpy, sys, collections
import numpy as np
src, out = sys.argv[-2:]
bpy.ops.wm.open_mainfile(filepath=src, use_scripts=False)
o = [o for o in bpy.data.objects if o.type == 'MESH'][0]
for k in ('albedo.jpg', 'ao.jpg', 'metalness.png', 'normal.png', 'roughness.jpg'):
    im = bpy.data.images['ch_' + k]; im.filepath_raw = f'{out}/ch_{k.split(".")[0]}.png'; im.file_format = 'PNG'; im.save()
o.modifiers.clear(); mw = o.matrix_world.copy(); o.parent = None; o.data.transform(mw); o.matrix_world.identity(); me = o.data
v = np.array([x.co[:] for x in me.vertices]); par = list(range(len(v)))
def f(a):
    while par[a] != a: par[a] = par[par[a]]; a = par[a]
    return a
for e in me.edges: par[f(e.vertices[0])] = f(e.vertices[1])
g = collections.defaultdict(list)
for i in range(len(v)): g[f(i)].append(i)
HUB = {'rotF': (0, -5.05, 3.55), 'rotR': (0, 4.4, 4.3)}; tag = {}
for ix in g.values():
    lo, hi = v[ix].min(0), v[ix].max(0); c = (lo + hi) / 2
    n = 'rotR' if lo[2] > 4.02 else 'rotF' if lo[2] > 3.18 and c[1] < 0 else 'body'
    for i in ix: tag[i] = n
def part(name, keep):
    m = me.copy(); q = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(q)
    import bmesh; b = bmesh.new(); b.from_mesh(m); b.faces.ensure_lookup_table()
    bmesh.ops.delete(b, geom=[x for x in b.faces if not keep(x)], context='FACES'); b.to_mesh(m); b.free()
    h = HUB.get(name)
    if h: q.location = h; m.transform(__import__('mathutils').Matrix.Translation([-a for a in h]))
    m.materials.clear(); m.materials.append(bpy.data.materials.new(name))
    for p in m.polygons: p.material_index = 0
    if name != 'glass':
        d = q.modifiers.new('d', 'DECIMATE'); d.ratio = .5 if name == 'body' else .45
    return q
parts = [part('body', lambda x: tag[x.verts[0].index] == 'body' and x.material_index), part('glass', lambda x: not x.material_index), *[part(n, lambda x, n=n: tag[x.verts[0].index] == n and x.material_index) for n in HUB]]
bpy.data.objects.remove(o); bpy.ops.object.select_all(action='DESELECT')
for p in parts: p.select_set(True)
bpy.ops.export_scene.gltf(filepath=out + '/heli.glb', use_selection=True, export_apply=True, export_materials='PLACEHOLDER')
print('PARTS', [(p.name, len(p.data.polygons)) for p in parts])
