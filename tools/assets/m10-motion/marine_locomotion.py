"""Author and bake original eight-direction marine footwork on the retained rig.

Run with Blender: blender -b -P tools/assets/m10-motion/marine_locomotion.py
The temporary foot/pole controls are authoring objects; only original bones ship.
Directions are game-local: 0=+X forward, 90=+Z right, 180=backwards.
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
import sys
import struct

import bpy
from mathutils import Matrix, Quaternion, Vector

ROOT = Path(__file__).resolve().parents[3]
FPS = 60
# 28 frames per two steps: a ~4.3 steps/s armoured tactical run.
CYCLE_SECONDS = 28 / FPS
NOMINAL_SIM_SPEED = 220.0
UP = Vector((0, -1, 0))
FORWARD = Vector((1, 0, 0))
# The imported armature is Rx(-90deg): local-Z is source glTF+Z.
RIGHT = Vector((0, 0, -1))
# Ankle targets never ask the two-bone chain for more than this fraction of
# its length: 2*acos(.975) keeps at least ~25deg of knee flexion everywhere.
REACH = .975


def smooth(value):
    value = max(0.0, min(1.0, value))
    return value * value * (3 - 2 * value)


def arc(keys, time):
    """Catmull-Rom authoring curve through explicit foot-contact/swing keys."""
    for index in range(len(keys) - 1):
        if keys[index][0] <= time <= keys[index + 1][0]:
            first, second = keys[index], keys[index + 1]
            previous = keys[max(0, index - 1)]
            following = keys[min(len(keys) - 1, index + 2)]
            u = (time - first[0]) / max(1e-7, second[0] - first[0])
            return tuple(.5 * ((2 * first[k]) + (-previous[k] + second[k]) * u +
                (2 * previous[k] - 5 * first[k] + 4 * second[k] - following[k]) * u * u +
                (-previous[k] + 3 * first[k] - 3 * second[k] + following[k]) * u ** 3)
                for k in range(1, len(first)))
    return tuple(keys[0][1:] if time < keys[0][0] else keys[-1][1:])


# These are individual stance/airborne paths, not an eight-way rotation of one run.
# Each tuple holds: desired stance fraction, lift, forward swing bow, lateral
# swing bow, lead offset, foot yaw (+ = right), mean pelvic crouch, hip yaw
# oscillation amplitude, directional pelvic turn (+ = right) and the half-stride
# cap. All lengths are source units (~6.8 per metre). The cap bounds every
# contact excursion inside the leg's reach; the stance fraction shortens to
# keep the planted boot exactly at ground speed.
GAITS = {
    0: (.36, 1.10, -.20, .10, .50, .015, .80, .11, 0.0, 2.55),
    45: (.40, 1.05, .45, .40, .53, .20, .84, .12, .38, 2.25),
    90: (.40, 1.00, .55, .30, .56, .25, .90, .10, .46, 2.25),
    135: (.40, .98, .50, -.35, .54, -.20, .86, .11, -.38, 2.25),
    180: (.35, 1.15, -.40, .14, .50, -.02, .74, .09, 0.0, 2.15),
    225: (.40, .98, .50, .35, .46, .20, .86, .11, .38, 2.25),
    270: (.40, 1.00, .55, -.30, .44, -.25, .90, .10, -.46, 2.25),
    315: (.40, 1.05, .45, -.40, .47, -.20, .84, .12, -.38, 2.25),
}


def stride(direction, source_speed):
    """Half stride (source units) and the contact fraction that matches it."""
    stance, *_, cap = GAITS[direction]
    travel = source_speed * CYCLE_SECONDS
    half = min(cap, travel * stance * .5)
    return half, 2 * half / travel


def travel_vector(direction):
    angle = math.radians(direction)
    return FORWARD * math.cos(angle) + RIGHT * math.sin(angle)


def foot_path(direction, side, phase, source_speed):
    _, lift, forward_bow, side_bow, offset, yaw, *_ = GAITS[direction]
    half_stride, stance = stride(direction, source_speed)
    phase = (phase + (offset if side == 'L' else 0.0)) % 1.0
    angle = math.radians(direction)
    travel = travel_vector(direction)
    # The contact segment is strictly linear: its velocity cancels native travel.
    if phase < stance:
        along = half_stride - source_speed * CYCLE_SECONDS * phase
        displacement = travel * along
        pitch = arc(((0, -.12), (.18, 0), (.60, .02), (.84, .12), (1, .28)), phase / stance)[0]
        if direction in (135, 180, 225):
            pitch = arc(((0, .18), (.26, .03), (.76, -.03), (1, -.11)), phase / stance)[0]
        return displacement, pitch, yaw, True
    swing = (phase - stance) / (1 - stance)
    along, height = arc(((0, -half_stride, 0), (.19, -half_stride * 1.08, lift * .58),
        (.49, -half_stride * .04, lift), (.79, half_stride * .91, lift * .54),
        (1, half_stride, 0)), swing)
    if direction == 180:
        # Reach the landing spot while airborne. Draw the boot back at ground
        # speed through touchdown so the last low frame shares the stance velocity.
        approach = smooth((swing - .54) / .27)
        landing = half_stride + source_speed * CYCLE_SECONDS * (1 - phase)
        along += (landing - along) * approach
    displacement = travel * along + UP * (.70 * max(0, height))
    envelope = math.sin(math.pi * swing)
    # Trailing foot crosses in front; leading foot circles behind it. This
    # separates the two shoes in the crossing interval instead of intersecting.
    leading = side == ('L' if math.sin(angle) >= 0 else 'R')
    if direction in (90, 270):
        displacement += FORWARD * envelope * (forward_bow if not leading else -.45 * forward_bow)
        displacement += RIGHT * envelope * side_bow * (1 if leading else -.6)
    elif direction in (45, 135, 225, 315):
        displacement += FORWARD * envelope * forward_bow * (1 if not leading else -.35)
        displacement += RIGHT * envelope * side_bow * (1 if leading else -.55)
    else:
        displacement += FORWARD * envelope * forward_bow
        displacement += RIGHT * envelope * side_bow * (-1 if side == 'R' else 1)
    pitch = arc(((0, .30), (.30, -.26), (.66, -.18), (1, -.12)), swing)[0]
    if direction in (135, 180, 225):
        pitch = arc(((0, -.11), (.34, .26), (.72, .20), (1, .18)), swing)[0]
    return displacement, pitch, yaw * .78 + envelope * (.05 if leading else -.04), False


class MarineFootRig:
    """Actual Blender two-bone IK, with separate original ankle/shoe chains."""
    def __init__(self, armature, base_basis, source_height):
        self.armature = armature
        self.base_basis = base_basis
        self.source_speed = NOMINAL_SIM_SPEED / 32 * source_height / 2.05
        self.legs = {}
        self.constraints = []
        self.clamped = 0
        bpy.context.view_layer.update()
        self.base = {bone.name: bone.matrix.copy() for bone in armature.pose.bones}
        hips_head = armature.pose.bones['hips'].head.copy()
        for side in ('L', 'R'):
            thigh = armature.pose.bones['thigh.' + side]
            shin = armature.pose.bones['shin.' + side]
            ankle = armature.pose.bones['ankle.' + side]
            target = bpy.data.objects.new('M10_foot_IK.' + side, None)
            pole = bpy.data.objects.new('M10_knee_pole.' + side, None)
            bpy.context.collection.objects.link(target)
            bpy.context.collection.objects.link(pole)
            target.empty_display_type = 'CUBE'
            target.empty_display_size = .3
            pole.empty_display_type = 'SPHERE'
            pole.empty_display_size = .25
            target.location = armature.matrix_world @ shin.tail
            pole.location = armature.matrix_world @ (shin.head + FORWARD * 5)
            constraint = shin.constraints.new('IK')
            constraint.name = 'M10 planted foot solve'
            constraint.target = target
            constraint.pole_target = pole
            constraint.chain_count = 2
            constraint.use_stretch = False
            constraint.iterations = 128
            # Import bone rolls differ between the two sides. Choose the pole
            # angle against the retained knee before authoring any motion.
            knee = shin.head.copy()
            best = (float('inf'), 0)
            for angle in (0, math.pi / 2, -math.pi / 2, math.pi):
                constraint.pole_angle = angle
                bpy.context.view_layer.update()
                evaluated = armature.evaluated_get(bpy.context.evaluated_depsgraph_get())
                error = (evaluated.pose.bones[shin.name].head - knee).length
                if error < best[0]:
                    best = (error, angle)
            constraint.pole_angle = best[1]
            self.constraints.append(constraint)
            ankle_base = self.base[ankle.name]
            tip_offset = shin.tail.copy() - ankle_base.translation
            # The idle stance is a staggered firing stance. Running centres each
            # boot under its own hip with a narrow athletic track width.
            outward = .80 if side == 'L' else -.80
            centre = Vector((hips_head.x + .10 - shin.tail.x, 0, hips_head.z + outward - shin.tail.z))
            self.legs[side] = dict(target=target, pole=pole, ankle=ankle, thigh=thigh.name,
                foot=ankle_base.translation.copy(), tip_offset=tip_offset,
                # Shin tip expressed in the ankle's own frame, for exact pinning.
                tip_local=ankle_base.to_3x3().inverted() @ tip_offset,
                reach=REACH * (thigh.length + shin.length), centre=centre, knee=knee)

    def reset(self):
        for name, basis in self.base_basis.items():
            self.armature.pose.bones[name].matrix_basis = basis.copy()

    def control(self, side, displacement, pitch, yaw, knee_open=0):
        leg = self.legs[side]
        target_position = leg['foot'] + displacement
        rotation = Quaternion(UP, -yaw) @ Quaternion(RIGHT, -pitch)
        tip = target_position + rotation @ leg['tip_offset']
        # Keep the planted/swing boot inside the bent leg's reach.
        hip = self.armature.pose.bones[leg['thigh']].head
        reach = tip - hip
        if reach.length > leg['reach']:
            correction = reach.normalized() * leg['reach'] - reach
            target_position += correction
            tip += correction
            self.clamped += 1
        matrix = rotation.to_matrix().to_4x4() @ self.base[leg['ankle'].name]
        matrix.translation = target_position
        leg['ankle'].matrix = matrix
        leg['target'].location = self.armature.matrix_world @ tip
        pole = leg['knee'] + FORWARD * 5 + RIGHT * knee_open
        leg['pole'].location = self.armature.matrix_world @ pole

    def torso(self, crouch, sway, lean, lateral, phase, bank=0, turn=0.0, pelvis=None):
        """Pelvis turns into the travel lane (turn, + = right) and oscillates by
        sway; spine and ribs counter-rotate both so chest and weapon stay aimed."""
        hips = self.armature.pose.bones['hips']
        yaw = -turn + sway
        matrix = Quaternion(UP, yaw).to_matrix().to_4x4() @ self.base['hips']
        matrix.translation = self.base['hips'].translation + UP * -crouch + RIGHT * lateral
        if pelvis is not None:
            matrix.translation += pelvis
        hips.matrix = matrix
        bpy.context.view_layer.update()
        # Rotate about each joint, preserving its connected translation.
        def rotate(name, rotation):
            bone = self.armature.pose.bones[name]
            matrix = bone.matrix.copy()
            pivot = matrix.translation.copy()
            matrix = rotation.to_matrix().to_4x4() @ matrix
            matrix.translation = pivot
            bone.matrix = matrix

        rotate('spine', Quaternion(FORWARD, bank) @ Quaternion(RIGHT, lean)
               @ Quaternion(UP, .72 * turn - .85 * sway))
        bpy.context.view_layer.update()
        # The pack rides the rib cage. Both hands absorb the descending stock
        # a little later, while the head keeps its firing orientation.
        lag = math.sin((phase - .09) * math.tau) * min(1., abs(sway) * 4 + crouch * .15)
        rotate('ribs', Quaternion(FORWARD, -.18 * sway) @ Quaternion(UP, .28 * turn - .15 * sway))
        bpy.context.view_layer.update()
        for side in ('L', 'R'):
            side_sign = 1 if side == 'L' else -1
            rotate('shoulder.' + side, Quaternion(UP, (.07 + side_sign * .05) * lag)
                   @ Quaternion(RIGHT, -.09 * lag))
        bpy.context.view_layer.update()
        head = self.armature.pose.bones['head']
        level = self.base['head'].copy()
        level.translation = head.matrix.translation
        head.matrix = level

    def cycle_torso(self, direction, phase, weight=1.0, brake=0, pelvis=None):
        _, _, _, _, _, _, crouch, rotation, turn, _ = GAITS[direction]
        _, stance = stride(direction, self.source_speed)
        # Heel arrives ahead of the weight. Pelvis sinks on the loaded foot,
        # followed by a narrower passing position and a rising push-off.
        beat = math.cos((phase - stance * .5) * math.tau)
        load = (1 + math.cos((phase - stance * .5) * math.tau * 2)) * .5
        dip = crouch + .34 * (load - .5)
        angle = math.radians(direction)
        forward = math.cos(angle)
        lean = (-.17 if forward > 0 else -.08) * forward + .03 * (load - .5)
        self.torso(dip * weight, beat * rotation * weight,
            lean * weight - .22 * brake * forward,
            beat * (.15 + .06 * abs(math.sin(angle))) * weight, phase,
            .10 * math.sin(angle) * weight - .14 * brake, turn * weight, pelvis)

    def cycle_feet(self, direction, phase, weight=1.0):
        angle = math.radians(direction)
        for side in ('L', 'R'):
            displacement, pitch, yaw, _ = foot_path(direction, side, phase, self.source_speed)
            self.control(side, (displacement + self.legs[side]['centre']) * weight,
                pitch * weight, yaw * weight, math.sin(angle) * (-.60 if side == 'R' else .25))

    def pose_cycle(self, direction, phase, weight=1.0, brake=0, pelvis=None):
        self.reset()
        self.cycle_torso(direction, phase, weight, brake, pelvis)
        self.cycle_feet(direction, phase, weight)

    def pose_transition(self, direction, kind, progress):
        travel = travel_vector(direction)
        if kind == 'start':
            amount = smooth(progress)
            # A compact load-and-drive precedes the first airborne step.
            push = math.sin(math.pi * progress / .55) if progress < .55 else 0
            self.pose_cycle(direction, .62 + progress * .38, amount,
                pelvis=(-UP * .55 + travel * .35) * push)
            return
        if kind == 'stop':
            amount = 1 - smooth(progress)
            settle = arc(((0, 0), (.32, .75), (.66, -.15), (1, 0)), progress)[0]
            self.reset()
            self.cycle_torso(direction, .12 + progress * .34, amount, brake=settle,
                pelvis=(travel * .55 - UP * .70 - RIGHT * .15) * settle)
            # The final braking plant widens by a small amount before settling.
            for side in ('L', 'R'):
                plant_phase = .04 if side == 'R' else .12 + progress * .34
                displacement, pitch, yaw, _ = foot_path(direction, side, plant_phase, self.source_speed)
                displacement = displacement + self.legs[side]['centre']
                if side == 'R':
                    displacement *= 1 - smooth((progress - .45) / .55)
                else:
                    displacement = displacement * amount - RIGHT * .18 * math.sin(math.pi * progress)
                self.control(side, displacement, pitch * amount, yaw * amount)
            return
        # The old lead shoe stays planted for the first third of the reversal;
        # the second shoe makes a low pivot/crossover before the new push-off.
        old = (direction + 180) % 360
        self.reset()
        amount = smooth(progress)
        new_profile = GAITS[direction]
        old_profile = GAITS[old]
        beat = math.sin(math.pi * progress)
        angle = math.radians(direction)
        self.torso(old_profile[6] * (1 - amount) + new_profile[6] * amount + .45 * beat,
            math.sin(angle) * .10 * beat,
            -.10 * math.cos(angle) * (2 * amount - 1) - .10 * math.cos(angle) * beat,
            -math.sin(angle) * .15 * (1 - amount), progress, 0,
            old_profile[8] * (1 - amount) + new_profile[8] * amount,
            -travel * .30 * beat)
        for side in ('L', 'R'):
            previous, old_pitch, old_yaw, _ = foot_path(old, side, .25, self.source_speed)
            following, new_pitch, new_yaw, _ = foot_path(direction, side, 0, self.source_speed)
            transfer = smooth((progress - (.22 if side == 'L' else 0)) / (.78 if side == 'L' else .72))
            displacement = previous.lerp(following, transfer) + self.legs[side]['centre']
            displacement += UP * (math.sin(math.pi * transfer) * (1.10 if side == 'L' else .60))
            displacement += FORWARD * math.sin(math.pi * transfer) * (.50 if side == 'L' else -.30)
            self.control(side, displacement, old_pitch * (1 - transfer) + new_pitch * transfer,
                old_yaw * (1 - transfer) + new_yaw * transfer)


def main():
    # The shared authoring/export helper owns source-coordinate rebasing and
    # animation-only packaging. No base model geometry is exported by this file.
    sys.path.insert(0, str(Path(__file__).parent))
    import common
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument('--source', type=Path, default=ROOT / 'public/assets/models/marine.glb')
    parser.add_argument('--out', type=Path, default=ROOT / 'tools/assets/m10-motion/.build/marine-locomotion-motion.glb')
    subset = parser.add_mutually_exclusive_group()
    subset.add_argument('--cycles-only', action='store_true')
    subset.add_argument('--stops-only', action='store_true')
    parser.add_argument('--install', action='store_true')
    parser.add_argument('--directions', default=','.join(map(str, GAITS)))
    args = parser.parse_args(argv)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    build(common, args)
    if args.install:
        common.replace_motion_clips(ROOT / 'public/assets/models/motion/marine-motion.glb', args.out)


def build(common, args):
    armature = common.import_existing(args.source)
    base = common.source_pose(armature, 'stand', upper='shotgun_delta', upper_root='ribs')
    depsgraph = bpy.context.evaluated_depsgraph_get()
    # Calibrate to the same posed standing height that the runtime fits to2.05m.
    heights = []
    for obj in bpy.context.scene.objects:
        if obj.type != 'MESH':
            continue
        evaluated = obj.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        heights.extend((evaluated.matrix_world @ vertex.co).z for vertex in mesh.vertices)
        evaluated.to_mesh_clear()
    source_height = max(heights) - min(heights)
    rig = MarineFootRig(armature, base, source_height)
    names = []
    ordered = sorted(armature.pose.bones, key=lambda bone: len(bone.parent_recursive))
    locomotion_bones = {'hips', 'spine', 'ribs', 'head', 'shoulder.L', 'shoulder.R', 'thigh.L', 'thigh.R', 'shin.L', 'shin.R', 'ankle.L', 'ankle.R'}

    def record(name, seconds, pose):
        # Author controls first, sample their evaluated two-bone solve, then key
        # only the retained deform/control bones. The temporary IK objects never
        # enter the GLB, and the source edit-bone rest matrices remain untouched.
        armature.animation_data.action = None
        frames = max(2, round(seconds * FPS))
        sampled = []
        for constraint in rig.constraints:
            constraint.mute = False
        flexion = float('inf')
        for tick in range(frames + 1):
            pose(tick / frames)
            bpy.context.view_layer.update()
            evaluated = armature.evaluated_get(bpy.context.evaluated_depsgraph_get())
            matrices = {bone.name: bone.matrix.copy() for bone in evaluated.pose.bones}
            # Hard ankle-to-shin pin: the boot chain hangs from origin, so snap
            # it onto wherever the evaluated IK shin actually ended.
            for side in ('L', 'R'):
                shin = evaluated.pose.bones['shin.' + side]
                thigh = evaluated.pose.bones['thigh.' + side]
                ankle = matrices['ankle.' + side]
                ankle.translation = shin.tail - ankle.to_3x3() @ rig.legs[side]['tip_local']
                bend = (thigh.tail - thigh.head).angle(shin.tail - shin.head)
                flexion = min(flexion, math.degrees(bend))
            sampled.append(matrices)
        for constraint in rig.constraints:
            constraint.mute = True
        common.new_action(armature, name, seconds, FPS)
        for tick, matrices in enumerate(sampled):
            bpy.context.scene.frame_set(tick + 1)
            for bone in ordered:
                if bone.name not in locomotion_bones:
                    # Hands, receiver socket, face and all their descendants
                    # retain the same ready locals throughout every gait.
                    bone.matrix_basis = base[bone.name].copy()
                elif bone.parent:
                    # Assigning pose.matrix down a hierarchy uses Blender's
                    # stale evaluated parent until a depsgraph refresh. Convert
                    # explicitly against the SAME sampled parent instead.
                    bone.matrix_basis = bone.bone.convert_local_to_pose(
                        matrices[bone.name], bone.bone.matrix_local,
                        parent_matrix=matrices[bone.parent.name],
                        parent_matrix_local=bone.parent.bone.matrix_local, invert=True)
                else:
                    bone.matrix_basis = bone.bone.convert_local_to_pose(
                        matrices[bone.name], bone.bone.matrix_local, invert=True)
            common.key_pose(armature, tick + 1)
        # Re-evaluate the keyed (constraint-free) action and measure the gap
        # between each shin tip and its boot's attachment point.
        gap = 0.0
        for tick in range(frames + 1):
            bpy.context.scene.frame_set(tick + 1)
            for side in ('L', 'R'):
                ankle = armature.pose.bones['ankle.' + side].matrix
                tip = ankle.translation + ankle.to_3x3() @ rig.legs[side]['tip_local']
                gap = max(gap, (armature.pose.bones['shin.' + side].tail - tip).length)
        pin_report[name] = (gap, flexion)
        names.append(name)
        print('M10 authored', name, 'seconds', frames / FPS, 'keys', frames + 1,
              'ankleGap', f'{gap:.2e}', 'minKneeFlexionDeg', round(flexion, 2), flush=True)

    pin_report = {}
    directions = [int(d) for d in args.directions.split(',')]
    if not args.stops_only:
        for direction in directions:
            record(f'm10-run-{direction}', CYCLE_SECONDS,
                lambda progress, direction=direction: rig.pose_cycle(direction, progress % 1))
    if not args.cycles_only:
        transitions = (('stop', .26),) if args.stops_only else (('start', .20), ('stop', .26), ('reversal', .45))
        for kind, seconds in transitions:
            for direction in directions:
                record(f'm10-{kind}-{direction}', seconds,
                    lambda progress, direction=direction, kind=kind:
                        rig.pose_transition(direction, kind, progress))
    worst = max(gap for gap, _ in pin_report.values())
    print('M10 ankle pin max gap', f'{worst:.3e}', 'source units; min knee flexion',
          round(min(f for _, f in pin_report.values()), 2), 'deg; reach clamps', rig.clamped, flush=True)
    if worst >= 1e-4:
        raise RuntimeError(f'ankle-to-shin pin gap {worst} exceeds 1e-4 source units')
    # Constraints served their authoring purpose; the export contains the baked
    # original-bone keys and does not need a second solve during glTF sampling.
    for bone in armature.pose.bones:
        for constraint in list(bone.constraints):
            if constraint.name == 'M10 planted foot solve':
                bone.constraints.remove(constraint)
    pending = args.out.with_suffix('.pending.glb')
    common.export_motion(armature, pending, names)
    # Ship calibration with the animation asset so its playback rate does not
    # depend on the former run clip's guessed130-unit contact speed.
    data = pending.read_bytes()
    length = struct.unpack_from('<I', data, 12)[0]
    document = json.loads(data[20:20 + length])
    units_per_metre = source_height / 2.05
    for clip in document['animations']:
        direction = int(clip['name'].rsplit('-', 1)[1])
        half_stride, stance = stride(direction, rig.source_speed)
        clip['extras'] = dict(nominalSimulationSpeed=NOMINAL_SIM_SPEED,
            nominalSourceUnitsPerSecond=rig.source_speed, sourceStandingHeight=source_height,
            runtimeStandingHeight=2.05, fps=FPS, gameDirectionDegrees=direction,
            loop=clip['name'].startswith('m10-run-'),
            strideMetres=round(2 * half_stride / units_per_metre / stance, 4),
            authoredFootControls='two-bone IK with pole targets; ankle pinned to shin tip')
    metadata = json.dumps(document, separators=(',', ':')).encode()
    metadata += b' ' * ((-len(metadata)) % 4)
    remainder = data[20 + length:]
    pending.write_bytes(struct.pack('<III', 0x46546C67, 2, 20 + len(metadata) + len(remainder)) +
        struct.pack('<II', len(metadata), 0x4E4F534A) + metadata + remainder)
    pending.replace(args.out)
    print('M10 locomotion nominalSimSpeed', NOMINAL_SIM_SPEED,
        'sourceHeight', round(source_height, 6), 'sourceUnitsPerSecond', round(rig.source_speed, 6),
        'cycleSeconds', CYCLE_SECONDS, 'sourceUnitsPerCycle', round(rig.source_speed * CYCLE_SECONDS, 6),
        'directions', list(GAITS), flush=True)


if __name__ == '__main__':
    main()
