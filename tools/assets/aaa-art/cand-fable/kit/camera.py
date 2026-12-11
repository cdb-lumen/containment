"""Camera templates: a perspective orbit camera that frames a subject by fill fraction.

``azimuth`` is measured in the ground plane from the subject's front (+azimuth =
camera moves to the subject's left as seen from above, counter-clockwise),
``elevation`` is positive looking down. ``fill`` is the share of the frame's
height (and at most ``fill_w`` of its width) the framed points occupy, and
``anchor`` is where their centre lands in the frame (u from left, v from bottom).
"""
import math

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector as V


def _extent(scene, cam, points):
    us, vs = [], []
    for p in points:
        c = world_to_camera_view(scene, cam, p)
        us.append(c.x)
        vs.append(c.y)
    return min(us), max(us), min(vs), max(vs)


def orbit(scene, points, azimuth=30.0, elevation=-8.0, lens=50.0, fill=.7, fill_w=.9,
          anchor=(.5, .5), front=(0, -1, 0), roll=0.0, frame_z=None, target=None):
    """Create the shot camera. ``frame_z=(lo, hi)`` frames only that normalised
    height band of the points (0 = lowest, 1 = highest), e.g. (.3, 1) = knee-up."""
    if frame_z is not None:
        zs = [p.z for p in points]
        z0, z1 = min(zs), max(zs)
        lo, hi = z0 + (z1 - z0) * frame_z[0], z0 + (z1 - z0) * frame_z[1]
        points = [p for p in points if lo <= p.z <= hi] or points
    centre = V(target) if target is not None else sum(points, V()) / len(points)
    az = math.radians(azimuth) + math.atan2(front[1], front[0])
    el = math.radians(elevation)
    direction = V((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
    bpy.ops.object.camera_add()
    cam = bpy.context.object
    cam.name = 'shot camera'
    scene.camera = cam
    cam.data.lens = lens
    cam.data.sensor_width = 36
    cam.data.clip_start, cam.data.clip_end = .02, 200
    quat = (-direction).to_track_quat('-Z', 'Y')
    cam.rotation_euler = quat.to_euler()
    if roll:
        cam.rotation_euler.rotate_axis('Z', math.radians(roll))

    def place(dist):
        cam.location = centre + direction * dist
        bpy.context.view_layer.update()
        u0, u1, v0, v1 = _extent(scene, cam, points)
        return u1 - u0, v1 - v0

    radius = max((p - centre).length for p in points)
    near, far = radius * 1.02 + .05, radius * 80
    for _ in range(40):
        mid = (near + far) / 2
        w, h = place(mid)
        if h > fill or w > fill_w:
            near = mid
        else:
            far = mid
    place(far)
    # Slide the framed box to the anchor with lens shift (keeps verticals and perspective).
    for _ in range(3):
        for axis, prop in ((0, 'shift_x'), (1, 'shift_y')):
            u0, u1, v0, v1 = _extent(scene, cam, points)
            now = ((u0 + u1) / 2, (v0 + v1) / 2)[axis]
            cur = getattr(cam.data, prop)
            setattr(cam.data, prop, cur + .01)
            bpy.context.view_layer.update()
            u0, u1, v0, v1 = _extent(scene, cam, points)
            moved = ((u0 + u1) / 2, (v0 + v1) / 2)[axis]
            if abs(moved - now) > 1e-7:
                setattr(cam.data, prop, cur + (anchor[axis] - now) * .01 / (moved - now))
            bpy.context.view_layer.update()
    print('[camera] orbit distance %.2f extent u %.3f..%.3f v %.3f..%.3f radius %.2f' % ((cam.location - centre).length, *_extent(scene, cam, points), radius), flush=True)
    return cam


def free(scene, location, look_at, lens=40.0, shift=(0, 0), roll=0.0):
    """A hand-placed camera for authored sets (title)."""
    bpy.ops.object.camera_add(location=location)
    cam = bpy.context.object
    cam.name = 'shot camera'
    scene.camera = cam
    cam.data.lens = lens
    cam.data.sensor_width = 36
    cam.data.clip_start, cam.data.clip_end = .02, 200
    cam.rotation_euler = (V(look_at) - V(location)).to_track_quat('-Z', 'Y').to_euler()
    if roll:
        cam.rotation_euler.rotate_axis('Z', math.radians(roll))
    cam.data.shift_x, cam.data.shift_y = shift
    bpy.context.view_layer.update()
    return cam


def depth_of_field(cam, focus_point, fstop):
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = (cam.matrix_world.translation - V(focus_point)).length
    cam.data.dof.aperture_fstop = fstop
    return cam.data.dof.focus_distance


def axes(cam):
    m = cam.matrix_world.to_3x3()
    return m @ V((1, 0, 0)), m @ V((0, 1, 0)), m @ V((0, 0, -1))
