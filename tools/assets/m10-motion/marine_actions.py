"""Author marine actions on the retained source skeleton (AAA action pass).

The mesh and edit bones are inputs only. Every action is described as sparse
per-channel keys (body rotations, a rigid weapon pose, a support-hand target,
finger curl, runtime curves and events). Each frame is evaluated with Hermite
curves (overshoot and moving holds are authored, never auto-clamped), the legs
are solved with Blender IK and baked, and both arms are then solved
analytically against the weapon so the firing hand owns the receiver and the
support hand lands exactly on the runtime's ``SUPPORT_WRIST`` grip.

Clip ``extras`` follow artifacts/nextgen/anim-aaa/CONTRACT.md: ``m10Layer``,
``m10Additive``, ``m10Events``, ``m10AimWeight`` / ``m10SupportIk`` /
``m10Cant`` / ``m10ForeEnd`` (30 Hz), ``m10ImpactSeconds``,
``m10InterruptSeconds`` and ``m10RagdollHandoff``.

Studio portrait stills keep the reviewed legacy author (``LegacyAuthor``).
This module never writes the base marine or any weapon asset.
"""

from dataclasses import dataclass, field, replace
import argparse
from pathlib import Path
import json
import math
import re
import struct
import subprocess
import sys

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common

FPS = 60
ROOT = Path(__file__).resolve().parents[3]
SOURCE = ROOT / "public/assets/models/marine.glb"
OUTPUT = ROOT / "tools/assets/m10-motion/.build/marine-actions-motion.glb"
WEAPONS_TS = ROOT / "src/render/weapons.ts"

@dataclass
class Pose:
    time: float
    pelvis: tuple = (0, 0, 0)
    spine: tuple = (0, 0, 0)
    ribs: tuple = (0, 0, 0)
    head: tuple = (0, 0, 0)
    left: tuple | None = None
    right: tuple | None = None
    left_wrist: tuple = (0, 0, 0)
    right_wrist: tuple = (0, 0, 0)
    left_foot: tuple = (0, 0, 0)
    right_foot: tuple = (0, 0, 0)
    left_pole: tuple | None = None
    right_pole: tuple | None = None
    left_knee: tuple | None = None
    right_knee: tuple | None = None
    firing_shoulder: tuple = (0, 0, 0)
    shoulder_turn: tuple = (0, 0, 0)
    left_delta: tuple = (0, 0, 0)
    right_delta: tuple = (0, 0, 0)


@dataclass
class Clip:
    name: str
    poses: list[Pose]
    impact: float | None = None
    loop: bool = False
    upper: str = "shotgun_delta"

    @property
    def duration(self):
        return self.poses[-1].time


LEGACY_CASTS = [
    Clip("m10-cast-ram", [
        Pose(0),
        Pose(.045, pelvis=(.08, -.02, -.18), spine=(.65, -.10, -.09), ribs=(.18, .03, 0),
             left=(.10, .46, 1.28), right=(.68, -.16, 1.30), right_wrist=(.12, 0, 0),
             left_foot=(.18, .05, 0), right_foot=(-.16, -.06, .025)),
        Pose(.12, pelvis=(.15, -.025, -.23), spine=(.79, -.18, -.13), ribs=(.20, .06, 0),
             left=(.06, .42, 1.31), right=(.73, -.12, 1.24), right_wrist=(.18, -.04, 0),
             left_foot=(.24, .06, 0), right_foot=(-.24, -.08, .04)),
        Pose(.20, pelvis=(.12, -.02, -.18), spine=(.61, .10, -.17), ribs=(.12, -.04, 0),
             left=(.17, .48, 1.26), right=(.71, -.17, 1.29), right_wrist=(.10, 0, 0),
             left_foot=(.20, .06, 0), right_foot=(-.14, -.08, .015)),
        Pose(.24, pelvis=(0, 0, -.12), spine=(.40, .04, -.06), ribs=(.08, -.02, 0),
             left=(.22, .43, 1.31), right=(.65, -.17, 1.33), left_foot=(.14, .04, 0), right_foot=(-.10, -.06, .01)),
        Pose(.34, pelvis=(0, 0, -.045), spine=(-.14, .045, .025), head=(-.04, 0, 0)),
        Pose(.48), Pose(.56),
    ]),
    Clip("m10-cast-bulwark", [
        Pose(0),
        Pose(.07, pelvis=(0, 0, -.15), spine=(.28, -.25, -.04), ribs=(.06, -.12, 0),
             left=(.73, .20, 1.45), right=(.33, -.43, 1.13), right_wrist=(.58, -.20, 0),
             left_foot=(.08, .12, 0), right_foot=(-.06, -.12, 0)),
        Pose(.15, pelvis=(0, 0, -.20), spine=(.37, -.32, -.07), ribs=(.10, -.15, 0),
             left=(.89, .12, 1.49), right=(.29, -.48, 1.09), right_wrist=(.73, -.25, 0),
             left_foot=(.10, .15, 0), right_foot=(-.08, -.15, 0)),
        Pose(.25, pelvis=(0, 0, -.20), spine=(.37, -.32, -.07), ribs=(.10, -.15, 0),
             left=(.89, .12, 1.49), right=(.29, -.48, 1.09), right_wrist=(.73, -.25, 0),
             left_foot=(.10, .15, 0), right_foot=(-.08, -.15, 0)),
        Pose(.33, pelvis=(0, 0, -.14), spine=(.46, -.20, -.025), ribs=(.13, -.06, 0),
             left=(.97, .10, 1.46), right=(.31, -.42, 1.13), right_wrist=(.62, -.18, 0)),
        Pose(.49, spine=(-.06, .055, 0), left=(.51, .32, 1.36), right=(.49, -.24, 1.31)),
        Pose(.64), Pose(.72),
    ]),
    Clip("m10-cast-railbreaker", [
        Pose(0),
        Pose(.10, pelvis=(0, 0, -.20), spine=(.28, -.06, 0), ribs=(-.10, .04, 0),
             left=(.56, .12, 1.28), right=(.66, -.10, 1.31),
             left_foot=(.14, .18, 0), right_foot=(-.13, -.18, 0)),
        Pose(.26, pelvis=(0, 0, -.25), spine=(.35, -.08, 0), ribs=(-.12, .05, 0),
             left=(.60, .09, 1.25), right=(.70, -.10, 1.28), right_wrist=(-.045, 0, 0),
             left_foot=(.16, .21, 0), right_foot=(-.16, -.21, 0)),
        Pose(.30, pelvis=(0, 0, -.25), spine=(.35, -.08, 0), ribs=(-.12, .05, 0),
             left=(.60, .09, 1.25), right=(.70, -.10, 1.28), right_wrist=(-.045, 0, 0),
             left_foot=(.16, .21, 0), right_foot=(-.16, -.21, 0)),
        Pose(.34, pelvis=(-.17, -.025, -.28), spine=(-.28, .07, -.08), ribs=(-.25, .06, -.04),
             head=(.17, -.04, .02), left=(.43, .13, 1.42), right=(.53, -.14, 1.45), right_wrist=(-.22, 0, 0),
             left_foot=(.16, .21, 0), right_foot=(-.21, -.22, .025)),
        Pose(.42, pelvis=(-.12, -.015, -.24), spine=(-.35, .10, -.045), ribs=(-.12, -.04, 0),
             left=(.46, .16, 1.43), right=(.56, -.15, 1.47), right_wrist=(-.15, 0, 0),
             left_foot=(.16, .21, 0), right_foot=(-.18, -.20, .01)),
        Pose(.54, pelvis=(0, 0, -.14), spine=(.04, -.02, .015), ribs=(.02, -.015, 0),
             left=(.53, .15, 1.35), right=(.62, -.13, 1.39), left_foot=(.10, .12, 0), right_foot=(-.10, -.12, 0)),
        Pose(.60, pelvis=(0, 0, -.10), spine=(.12, -.045, .02), ribs=(.045, 0, 0),
             left=(.55, .15, 1.32), right=(.64, -.12, 1.35)),
        Pose(.82), Pose(.92),
    ], impact=.30),
    Clip("m10-cast-frost-trail", [
        Pose(0),
        Pose(.045, pelvis=(.035, .06, -.20), spine=(.35, .35, -.15), ribs=(-.08, -.20, .02),
             left=(-.12, .56, 1.65), right=(.60, -.20, 1.32), right_wrist=(.08, -.10, 0),
             left_foot=(.18, -.16, .035), right_foot=(-.10, .08, 0)),
        Pose(.13, pelvis=(.08, .12, -.24), spine=(.40, .50, -.23), ribs=(-.10, -.30, .05),
             left=(-.18, .66, 1.74), right=(.67, -.24, 1.28), right_wrist=(.10, -.14, 0),
             left_foot=(.25, -.20, .065), right_foot=(-.20, .12, 0)),
        Pose(.24, pelvis=(0, 0, -.18), spine=(-.10, .28, .15), ribs=(-.04, -.16, 0),
             left=(.03, .61, 1.61), right=(.57, -.22, 1.35), right_wrist=(-.05, -.05, 0),
             left_foot=(.11, -.08, 0), right_foot=(-.10, .04, .07)),
        Pose(.40, spine=(.055, -.08, -.035), left=(.29, .38, 1.41), right=(.56, -.17, 1.35)),
        Pose(.53), Pose(.61),
    ]),
    Clip("m10-cast-glacier", [
        Pose(0),
        Pose(.10, pelvis=(0, 0, -.36), spine=(.55, -.12, -.045), ribs=(.14, -.04, 0),
             left=(.45, .20, .65), right=(.48, -.15, .80), right_wrist=(.75, 0, 0),
             left_foot=(.12, .06, 0), right_foot=(-.18, -.06, .015), right_knee=(.10, -.28, .02)),
        Pose(.24, pelvis=(0, 0, -.45), spine=(.78, -.18, -.055), ribs=(.20, -.05, 0),
             left=(.65, .10, .30), right=(.60, -.10, .40), right_wrist=(1.0, -.08, 0),
             left_foot=(.14, .08, 0), right_foot=(-.22, -.08, .015), right_knee=(.10, -.28, .02)),
        Pose(.31, pelvis=(0, 0, -.25), spine=(-.25, -.10, .025), ribs=(-.08, .035, 0),
             left=(.60, .25, 1.35), right=(.55, -.20, 1.50), right_wrist=(-.35, 0, 0),
             left_foot=(.14, .08, 0), right_foot=(-.18, -.08, 0)),
        Pose(.42, pelvis=(0, 0, -.16), spine=(-.28, .08, .04), ribs=(-.12, -.025, 0),
             left=(.30, .35, 1.95), right=(.50, -.30, 1.65), right_wrist=(-.55, -.12, 0),
             left_foot=(.10, .06, 0), right_foot=(-.10, -.06, 0)),
        Pose(.59, pelvis=(0, 0, -.04), spine=(.075, -.035, -.015),
             left=(.42, .30, 1.63), right=(.56, -.22, 1.48), right_wrist=(-.12, 0, 0)),
        Pose(.81), Pose(.91),
    ], impact=.24),
    Clip("m10-cast-whiteout", [
        Pose(0),
        Pose(.08, pelvis=(0, 0, -.14), spine=(-.18, 0, 0), ribs=(-.10, 0, 0),
             left=(.04, .22, 1.83), right=(.10, -.22, 1.87), right_wrist=(-.75, 0, 0)),
        Pose(.18, pelvis=(0, 0, -.12), spine=(-.30, 0, 0), ribs=(-.10, 0, 0), head=(-.14, 0, 0),
             left=(-.06, .24, 2.12), right=(.04, -.24, 2.15), right_wrist=(-1.30, 0, 0), left_wrist=(-.85, 0, 0),
             left_foot=(.04, .10, 0), right_foot=(-.04, -.10, 0)),
        Pose(.30, pelvis=(0, 0, -.12), spine=(-.30, 0, 0), ribs=(-.10, 0, 0), head=(-.14, 0, 0),
             left=(-.06, .24, 2.12), right=(.04, -.24, 2.15), right_wrist=(-1.30, 0, 0), left_wrist=(-.85, 0, 0),
             left_foot=(.04, .10, 0), right_foot=(-.04, -.10, 0)),
        Pose(.42, pelvis=(0, 0, -.08), spine=(-.36, 0, 0), ribs=(-.06, 0, 0),
             left=(-.10, .46, 2.05), right=(-.02, -.46, 2.08), right_wrist=(-1.20, -.15, 0)),
        Pose(.64, spine=(.06, 0, 0), left=(.28, .34, 1.62), right=(.45, -.30, 1.61), right_wrist=(-.35, 0, 0)),
        Pose(.80), Pose(.90),
    ]),
    Clip("m10-cast-afterburn", [
        Pose(0),
        Pose(.045, pelvis=(.075, 0, -.18), spine=(.66, .08, -.08), ribs=(.17, -.04, 0),
             left=(-.14, .50, 1.07), right=(.68, -.12, 1.49), right_wrist=(-.10, .04, 0),
             left_foot=(.20, .05, 0), right_foot=(-.23, -.06, .06)),
        Pose(.12, pelvis=(.14, 0, -.22), spine=(.77, .12, -.10), ribs=(.20, -.08, 0),
             left=(-.24, .57, 1.00), right=(.75, -.10, 1.52), right_wrist=(-.15, .05, 0),
             left_foot=(.26, .06, 0), right_foot=(-.31, -.08, .08)),
        Pose(.19, pelvis=(.085, -.025, -.15), spine=(.54, -.14, .10), ribs=(.12, .07, 0),
             left=(-.05, .53, 1.15), right=(.67, -.16, 1.43), left_foot=(.18, .05, 0), right_foot=(-.13, -.06, .035)),
        Pose(.24, pelvis=(0, 0, -.11), spine=(.30, -.05, .035), ribs=(.07, .03, 0),
             left=(.10, .43, 1.22), right=(.62, -.19, 1.39), left_foot=(.12, .04, 0), right_foot=(-.09, -.05, .01)),
        Pose(.38, pelvis=(0, 0, -.035), spine=(-.10, .05, -.025), left=(.27, .38, 1.33)),
        Pose(.51), Pose(.59),
    ]),
    Clip("m10-cast-flashfire", [
        Pose(0),
        Pose(.06, pelvis=(.05, -.01, -.15), spine=(.35, -.35, -.035), ribs=(.15, -.10, 0),
             left=(.80, .14, 1.40), right=(.30, -.50, 1.10), right_wrist=(.55, -.35, 0), left_foot=(.10, .10, 0)),
        Pose(.14, pelvis=(.12, -.02, -.20), spine=(.55, -.40, -.07), ribs=(.18, -.10, 0),
             left=(.95, .10, 1.35), right=(.25, -.55, 1.00), right_wrist=(.70, -.40, 0),
             left_foot=(.16, .12, 0), right_foot=(-.08, -.10, 0)),
        Pose(.24, pelvis=(0, 0, -.18), spine=(.61, -.33, -.05), ribs=(.13, -.07, 0),
             left=(.98, .07, 1.22), right=(.27, -.52, 1.05), right_wrist=(.62, -.35, 0),
             left_foot=(.16, .12, 0), right_foot=(-.08, -.10, 0)),
        Pose(.40, pelvis=(0, 0, -.04), spine=(-.07, .08, 0), left=(.60, .22, 1.42), right=(.48, -.28, 1.31)),
        Pose(.60), Pose(.68),
    ]),
    Clip("m10-cast-napalm-charge", [
        Pose(0),
        Pose(.10, pelvis=(0, 0, -.10), spine=(-.15, .30, -.035), ribs=(-.08, .12, 0),
             left=(-.20, .32, 1.80), right=(.45, -.30, 1.12), right_wrist=(.55, -.20, 0)),
        Pose(.22, pelvis=(0, 0, -.13), spine=(-.25, .40, -.06), ribs=(-.10, .20, 0),
             left=(-.30, .25, 1.95), right=(.30, -.40, 1.10), right_wrist=(.65, -.25, 0),
             left_foot=(.08, .08, 0), right_foot=(-.12, -.08, 0)),
        Pose(.26, pelvis=(0, 0, -.13), spine=(-.25, .40, -.06), ribs=(-.10, .20, 0),
             left=(-.30, .25, 1.95), right=(.30, -.40, 1.10), right_wrist=(.65, -.25, 0),
             left_foot=(.08, .08, 0), right_foot=(-.12, -.08, 0)),
        Pose(.31, pelvis=(.10, -.02, -.15), spine=(.40, -.20, .04), ribs=(.16, -.10, 0),
             left=(.60, .10, 1.90), right=(.30, -.45, 1.08), right_wrist=(.70, -.30, 0), left_foot=(.15, .08, 0)),
        Pose(.38, pelvis=(.14, -.035, -.18), spine=(.65, -.34, .07), ribs=(.20, -.12, 0),
             left=(.95, .05, 1.40), right=(.28, -.49, 1.04), right_wrist=(.80, -.35, 0),
             left_foot=(.19, .09, 0), right_foot=(-.10, -.08, .025)),
        Pose(.50, pelvis=(0, 0, -.10), spine=(.30, -.40, .035), ribs=(.10, -.05, 0),
             left=(.60, -.30, 1.05), right=(.31, -.50, 1.10), right_wrist=(.65, -.30, 0)),
        Pose(.73), Pose(.85),
    ], impact=.26),
    Clip("m10-cast-meltdown", [
        Pose(0),
        Pose(.055, pelvis=(0, 0, -.27), spine=(.28, 0, 0), ribs=(.10, 0, 0), head=(.20, 0, 0),
             left=(.25, .20, 1.00), right=(.40, -.20, 1.00), right_wrist=(.45, 0, 0),
             left_foot=(.04, .16, 0), right_foot=(-.04, -.16, 0)),
        Pose(.14, pelvis=(0, 0, -.15), spine=(-.48, 0, 0), ribs=(-.20, 0, 0), head=(-.20, 0, 0),
             left=(-.20, .85, 1.05), right=(-.20, -.85, 1.05), right_wrist=(.10, -1.10, 0),
             left_foot=(.07, .18, 0), right_foot=(-.07, -.18, 0)),
        Pose(.26, pelvis=(0, 0, -.15), spine=(-.48, 0, 0), ribs=(-.20, 0, 0), head=(-.20, 0, 0),
             left=(-.20, .85, 1.05), right=(-.20, -.85, 1.05), right_wrist=(.10, -1.10, 0),
             left_foot=(.07, .18, 0), right_foot=(-.07, -.18, 0)),
        Pose(.40, pelvis=(0, 0, -.10), spine=(-.53, 0, 0), ribs=(-.15, 0, 0), head=(-.25, 0, 0),
             left=(-.30, .80, 1.20), right=(-.30, -.80, 1.20), right_wrist=(-.05, -1.0, 0)),
        Pose(.64, spine=(.08, 0, 0), left=(.18, .45, 1.27), right=(.35, -.40, 1.28), right_wrist=(.15, -.30, 0)),
        Pose(.83), Pose(.92),
    ]),
    Clip("m10-cast-static-step", [
        Pose(0),
        Pose(.045, pelvis=(.025, -.12, -.17), spine=(.22, -.60, .12), ribs=(-.06, .30, -.04),
             left=(.70, -.20, 1.40), right=(.35, .20, 1.55), right_wrist=(-.12, .60, 0),
             left_foot=(.14, -.13, .035), right_foot=(-.14, .10, 0)),
        Pose(.12, pelvis=(.05, -.14, -.19), spine=(.28, -.72, .15), ribs=(-.10, .36, -.05),
             left=(.74, -.24, 1.46), right=(.31, .26, 1.61), right_wrist=(-.18, .70, 0),
             left_foot=(.22, -.18, .065), right_foot=(-.20, .13, 0)),
        Pose(.23, pelvis=(0, 0, -.12), spine=(-.12, .43, -.10), ribs=(-.05, -.24, .03),
             left=(.10, .74, 1.55), right=(.66, -.26, 1.40), right_wrist=(-.08, -.18, 0),
             left_foot=(.10, -.04, 0), right_foot=(-.10, .03, .045)),
        Pose(.38, spine=(.055, -.10, .025), left=(.27, .46, 1.37), right=(.57, -.20, 1.39)),
        Pose(.53), Pose(.61),
    ]),
    Clip("m10-cast-overload", [
        Pose(0),
        Pose(.055, pelvis=(0, 0, -.12), spine=(.10, -.28, -.025), ribs=(-.10, -.08, 0),
             left=(.72, .28, 1.75), right=(.35, -.44, 1.15), right_wrist=(.60, -.25, 0)),
        Pose(.13, pelvis=(.075, -.015, -.15), spine=(.25, -.32, -.045), ribs=(-.16, -.10, 0),
             left=(.94, .10, 1.80), right=(.30, -.48, 1.10), right_wrist=(.72, -.30, 0),
             left_foot=(.13, .08, 0), right_foot=(-.08, -.07, 0)),
        Pose(.24, pelvis=(0, 0, -.16), spine=(.45, -.30, -.045), ribs=(-.10, -.08, 0),
             left=(.98, .02, 1.72), right=(.30, -.46, 1.12), right_wrist=(.67, -.27, 0),
             left_foot=(.15, .09, 0), right_foot=(-.10, -.07, 0)),
        Pose(.37, pelvis=(0, 0, -.08), spine=(-.12, .15, .03), ribs=(.04, .04, 0),
             left=(.55, .40, 1.60), right=(.46, -.28, 1.31), right_wrist=(.15, -.08, 0)),
        Pose(.58), Pose(.68),
    ]),
    Clip("m10-cast-tesla-pylon", [
        Pose(0),
        Pose(.10, pelvis=(0, 0, -.32), spine=(.65, -.20, .05), ribs=(.16, -.08, 0),
             left=(.45, -.25, .60), right=(.20, -.55, .90), right_wrist=(.95, -.25, 0),
             left_foot=(.12, .06, 0), right_foot=(-.17, -.08, .015), right_knee=(.10, -.28, .02),
             left_pole=(.10, -.82, 1.10)),
        Pose(.24, pelvis=(0, 0, -.48), spine=(.90, -.26, .08), ribs=(.20, -.08, 0), head=(.26, 0, 0),
             left=(.55, -.35, .17), right=(0, -.70, 1.15), right_wrist=(.50, -1.20, 0),
             left_foot=(.16, .07, 0), right_foot=(-.21, -.09, .015), right_knee=(.08, -.30, .02),
             left_pole=(.05, -.85, .78)),
        Pose(.31, pelvis=(0, 0, -.50), spine=(1.0, -.24, .07), ribs=(.18, -.05, 0),
             left=(.60, -.40, .08), right=(-.04, -.72, 1.15), right_wrist=(.48, -1.25, 0),
             left_foot=(.16, .07, 0), right_foot=(-.21, -.09, .015), right_knee=(.08, -.30, .02),
             left_pole=(.08, -.88, .75)),
        Pose(.45, pelvis=(0, 0, -.24), spine=(.36, .12, -.035), ribs=(.08, .04, 0),
             left=(.60, -.30, .80), right=(.20, -.58, 1.25), right_wrist=(.30, -.70, 0),
             left_foot=(.10, .05, 0), right_foot=(-.10, -.06, 0), left_pole=(.10, -.60, 1.0)),
        Pose(.65, spine=(-.05, .04, 0), left=(.40, .08, 1.30), right=(.52, -.24, 1.36)),
        Pose(.81), Pose(.90),
    ], impact=.24),
    Clip("m10-cast-overclock", [
        Pose(0),
        Pose(.065, pelvis=(0, 0, -.12), spine=(-.20, .35, -.04), ribs=(-.08, -.15, 0),
             left=(.40, .65, 1.75), right=(.40, -.60, 1.20), right_wrist=(.18, -.70, 0)),
        Pose(.17, pelvis=(0, 0, -.14), spine=(-.25, .55, -.07), ribs=(-.10, -.25, 0), head=(.02, -.20, 0),
             left=(-.05, .50, 1.95), right=(.65, -.40, 1.20), right_wrist=(.12, -.55, 0),
             left_foot=(.12, -.035, .025), right_foot=(-.12, .035, 0)),
        Pose(.29, pelvis=(0, 0, -.10), spine=(-.12, -.35, .06), ribs=(-.06, .20, 0), head=(-.04, .12, 0),
             left=(.60, .35, 1.80), right=(.40, -.65, 1.45), right_wrist=(-.15, -.40, 0),
             left_foot=(.05, .03, 0), right_foot=(-.05, -.03, .025)),
        Pose(.42, pelvis=(0, 0, -.08), spine=(.18, -.50, .035), ribs=(.05, .30, 0),
             left=(.75, -.10, 1.55), right=(.55, -.25, 1.50), right_wrist=(-.10, -.10, 0)),
        Pose(.65, spine=(-.045, .08, -.01), left=(.38, .32, 1.39), right=(.55, -.18, 1.40)),
        Pose(.81), Pose(.91),
    ]),
]


# Studio stills share the heavy weapon's forward, settled support. Hand
# targets remain relative to each weapon's authored grip.
def portrait(weapon, upper, turn, drop, lead):
    stance = Pose(0, pelvis=(.12, .04, -.10), spine=(.17, turn, -.03),
                  ribs=(-.10, -.05, .02), head=(-.23, -.12, .02),
                  left_foot=(lead, .13, 0), right_foot=(-.22, -.16, 0),
                  firing_shoulder=(.04, 0, -.065),
                  right_delta=(.06, -.06, drop), left_delta=(.09, -.10, drop-.07))
    return Clip("m10-portrait-"+weapon, [stance, replace(stance, time=.1)], upper=upper)


PORTRAITS = [
    portrait("shotgun", "shotgun_delta", -.20, -.29, .29),
    portrait("rifle", "rifle_delta", -.14, -.24, .22),
    portrait("rocket", "lcannon_delta", .20, -.28, .24),
    portrait("plasma", "prifle_delta", -.24, -.26, .26),
]


class LegacyAuthor:
    """World-space animation controls attached only for authoring and baking."""

    BODY = ["hips", "spine", "ribs", "neck", "head", "shoulder.L", "shoulder.R"]
    CHAINS = ["upper_arm.L", "forearm.L", "hand.L", "upper_arm.R", "forearm.R", "hand.R",
              "thigh.L", "shin.L", "ankle.L", "foot.L", "thigh.R", "shin.R", "ankle.R", "foot.R"]

    def __init__(self, armature):
        self.arm = armature
        self.scene = bpy.context.scene
        self.scene.render.fps = FPS
        self.ready = self.capture_ready()
        self.current_upper = "shotgun_delta"
        self.restore()
        bpy.context.view_layer.update()
        world_points = []
        for obj in bpy.context.scene.objects:
            if obj.type == "MESH":
                world_points.extend(obj.matrix_world @ Vector(corner) for corner in obj.bound_box)
        low = min(p.z for p in world_points)
        high = max(p.z for p in world_points)
        self.unit = (high - low) / 2.05
        pelvis = self.world("hips").translation
        self.anchor = Vector((pelvis.x, pelvis.y, low))
        self.hand_rest = {side: self.world(f"hand.{side}").copy() for side in ["L", "R"]}
        self.ankle_rest = {side: self.world(f"ankle.{side}").copy() for side in ["L", "R"]}
        self.capture_tips()
        self.controls = {}
        self.pin_report = {}

    def capture_tips(self):
        """Shin tip, armature space and in the ankle bone's own frame (ready pose)."""
        self.shin_tip, self.tip_local = {}, {}
        for side in ["L", "R"]:
            ankle = self.arm.pose.bones[f"ankle.{side}"].matrix
            tail = self.arm.pose.bones[f"shin.{side}"].tail.copy()
            self.shin_tip[side] = tail
            self.tip_local[side] = ankle.to_3x3().inverted() @ (tail - ankle.translation)

    def pin_ankles(self, clip, frame_end):
        """Key each ankle so its boot attachment sits exactly on the baked shin tip."""
        moved = 0.0
        for frame in range(frame_end + 1):
            self.scene.frame_set(frame)
            for side in ["L", "R"]:
                bone = self.arm.pose.bones[f"ankle.{side}"]
                matrix = bone.matrix.copy()
                pinned = self.arm.pose.bones[f"shin.{side}"].tail - matrix.to_3x3() @ self.tip_local[side]
                moved = max(moved, (pinned - matrix.translation).length)
                matrix.translation = pinned
                bone.matrix = matrix
                bone.keyframe_insert("location", frame=frame, group=bone.name)
        gap = 0.0
        for frame in range(frame_end + 1):
            self.scene.frame_set(frame)
            for side in ["L", "R"]:
                ankle = self.arm.pose.bones[f"ankle.{side}"].matrix
                tip = ankle.translation + ankle.to_3x3() @ self.tip_local[side]
                gap = max(gap, (self.arm.pose.bones[f"shin.{side}"].tail - tip).length)
        self.pin_report[clip.name] = (gap, moved)
        return gap, moved

    def capture_ready(self, upper="shotgun_delta"):
        actions = {action.name: action for action in bpy.data.actions}
        self.arm.animation_data_clear()
        for bone in self.arm.pose.bones:
            bone.matrix_basis.identity()
        self.arm.animation_data_create()
        self.arm.animation_data.action = actions["stand"]
        self.scene.frame_set(0)
        bpy.context.view_layer.update()
        ready = {bone.name: bone.matrix_basis.copy() for bone in self.arm.pose.bones}
        self.arm.animation_data.action = actions[upper]
        self.scene.frame_set(0)
        bpy.context.view_layer.update()
        ribs = self.arm.pose.bones["ribs"]
        upper = [ribs, *ribs.children_recursive]
        for bone in upper:
            ready[bone.name] = bone.matrix_basis.copy()
        self.arm.animation_data.action = None
        return ready

    def restore(self):
        for bone in self.arm.pose.bones:
            bone.rotation_mode = "QUATERNION"
            bone.matrix_basis = self.ready[bone.name].copy()
        bpy.context.view_layer.update()

    def world(self, name):
        return self.arm.matrix_world @ self.arm.pose.bones[name].matrix

    def position(self, metres):
        return self.anchor + Vector(metres) * self.unit

    def delta_rotation(self, angles):
        pitch, yaw, roll = angles
        return (Quaternion((0, 0, 1), yaw) @ Quaternion((0, 1, 0), pitch)
                @ Quaternion((1, 0, 0), roll))

    def rotate(self, name, angles):
        bone = self.arm.pose.bones[name]
        world = self.world(name)
        q = self.delta_rotation(angles) @ world.to_quaternion()
        bone.matrix = self.arm.matrix_world.inverted() @ Matrix.LocRotScale(world.translation, q, world.to_scale())
        bpy.context.view_layer.update()

    def translate(self, name, metres):
        bone = self.arm.pose.bones[name]
        world = self.world(name)
        world.translation += Vector(metres) * self.unit
        bone.matrix = self.arm.matrix_world.inverted() @ world
        bpy.context.view_layer.update()

    def empty(self, name):
        obj = bpy.data.objects.new(f"m10_{name}", None)
        obj.empty_display_type = "PLAIN_AXES"
        self.scene.collection.objects.link(obj)
        obj.rotation_mode = "QUATERNION"
        self.controls[name] = obj
        return obj

    def add_controls(self):
        for side, sign in [("L", 1), ("R", -1)]:
            hand = self.empty(f"hand_{side}")
            hand.matrix_world = self.hand_rest[side]
            elbow = self.empty(f"elbow_{side}")
            elbow.location = self.position((-.08, sign * .85, 1.16))
            ik = self.arm.pose.bones[f"forearm.{side}"].constraints.new("IK")
            ik.name = "m10_arm_IK"
            ik.target = hand
            ik.pole_target = elbow
            ik.chain_count = 2
            ik.use_tail = True
            ik.use_stretch = False
            wrist = self.arm.pose.bones[f"hand.{side}"].constraints.new("COPY_ROTATION")
            wrist.target = hand
            wrist.owner_space = wrist.target_space = "WORLD"

            ankle = self.empty(f"ankle_{side}")
            ankle.matrix_world = self.ankle_rest[side]
            # The shin ends at a fixed point of the boot, not at the ankle
            # control's head. Carry that point with the control as the target.
            tip = self.empty(f"shin_tip_{side}")
            tip.parent = ankle
            tip.matrix_parent_inverse = Matrix.Identity(4)
            tip.location = self.ankle_rest[side].inverted() @ (self.arm.matrix_world @ self.shin_tip[side])
            knee = self.empty(f"knee_{side}")
            knee.location = self.position((.85, sign * .22, .52))
            ik = self.arm.pose.bones[f"shin.{side}"].constraints.new("IK")
            ik.name = "m10_leg_IK"
            # Retained imported knee axes are quarter-turned from the world pole.
            ik.pole_angle = -math.pi / 2
            ik.target = ankle
            ik.pole_target = knee
            ik.chain_count = 2
            ik.use_tail = True
            ik.use_stretch = False
            ik.target = tip
            foot = self.arm.pose.bones[f"ankle.{side}"].constraints.new("COPY_TRANSFORMS")
            foot.target = ankle
            foot.owner_space = foot.target_space = "WORLD"

    def key(self, pose):
        frame = round(pose.time * FPS)
        self.scene.frame_set(frame)
        self.restore()
        self.translate("hips", pose.pelvis)
        self.rotate("spine", pose.spine)
        self.rotate("ribs", pose.ribs)
        self.rotate("head", pose.head)
        if any(pose.firing_shoulder):
            self.translate("shoulder.R", pose.firing_shoulder)
        if any(pose.shoulder_turn):
            self.rotate("shoulder.R", pose.shoulder_turn)
        for name in self.BODY:
            bone = self.arm.pose.bones[name]
            bone.keyframe_insert("location", frame=frame, group=name)
            bone.keyframe_insert("rotation_quaternion", frame=frame, group=name)
            bone.keyframe_insert("scale", frame=frame, group=name)

        for side, hand_position, wrist_angles, foot_delta, elbow_position in [
            ("L", pose.left, pose.left_wrist, pose.left_foot, pose.left_pole),
            ("R", pose.right, pose.right_wrist, pose.right_foot, pose.right_pole),
        ]:
            hand = self.controls[f"hand_{side}"]
            hand.location = self.position(hand_position) if hand_position is not None else self.hand_rest[side].translation
            hand.location += Vector(pose.left_delta if side == "L" else pose.right_delta) * self.unit
            hand.rotation_quaternion = self.delta_rotation(wrist_angles) @ self.hand_rest[side].to_quaternion()
            knee = self.controls[f"knee_{side}"]
            knee_position = pose.left_knee if side == "L" else pose.right_knee
            knee.location = self.position(knee_position or (.85, .22 if side == "L" else -.22, .52))
            ankle = self.controls[f"ankle_{side}"]
            ankle.matrix_world = self.ankle_rest[side]
            ankle.location += Vector(foot_delta) * self.unit
            elbow = self.controls[f"elbow_{side}"]
            elbow.location = self.position(elbow_position or (-.08, .85 if side == "L" else -.85, 1.16 + pose.pelvis[2] * .6))
            for obj in [hand, ankle, elbow, self.controls[f"knee_{side}"]]:
                obj.keyframe_insert("location", frame=frame)
                obj.keyframe_insert("rotation_quaternion", frame=frame)
        bpy.context.view_layer.update()

    def action(self, clip):
        if self.current_upper != clip.upper:
            self.ready = self.capture_ready(clip.upper)
            self.current_upper = clip.upper
            self.restore()
            self.hand_rest = {side: self.world(f"hand.{side}").copy() for side in ["L", "R"]}
            self.ankle_rest = {side: self.world(f"ankle.{side}").copy() for side in ["L", "R"]}
            self.capture_tips()
        self.arm.animation_data.action = None
        self.restore()
        action = common.new_action(self.arm,clip.name,clip.duration,FPS)
        if clip.name.startswith("m10-cast-") and clip.impact is not None:
            action["m10_impact_seconds"] = round(clip.impact * FPS) / FPS
        self.scene.frame_start = 0
        self.scene.frame_end = round(clip.duration*FPS)
        self.add_controls()
        for pose in clip.poses:
            self.key(pose)
        # Actual Blender constraint evaluation generates the final bone keys.
        bpy.ops.object.select_all(action="DESELECT")
        self.arm.select_set(True)
        bpy.context.view_layer.objects.active = self.arm
        bpy.ops.object.mode_set(mode="POSE")
        for bone in self.arm.pose.bones:
            bone.select = bone.name in self.BODY or bone.name in self.CHAINS
        bpy.ops.nla.bake(frame_start=0, frame_end=round(clip.duration * FPS), step=1,
                         only_selected=True, visual_keying=True, clear_constraints=True,
                         clear_parents=False, use_current_action=True, clean_curves=True,
                         bake_types={"POSE"})
        bpy.ops.object.mode_set(mode="OBJECT")
        for obj in self.controls.values():
            bpy.data.objects.remove(obj, do_unlink=True)
        self.controls.clear()
        # Detached boots are impossible after this pass: every baked frame
        # keys the origin-parented ankle onto the shin's evaluated tip.
        gap, moved = self.pin_ankles(clip, round(clip.duration * FPS))
        self.arm.animation_data.action = None
        self.restore()
        print(f"M10_AUTHORED {clip.name} duration={clip.duration:.3f} impact={clip.impact} fps={FPS} "
              f"ankleGap={gap:.2e} pinCorrection={moved:.4f}")
        return action


# ---------------------------------------------------------------------------
# AAA action author: weapon-driven arms, Hermite channels, contract extras.
# ---------------------------------------------------------------------------

WEAPON_IDS = ("pistol", "rifle", "shotgun", "plasma", "rocket")
LEGACY_UPPER = {"pistol": "blaster_delta", "rifle": "rifle_delta", "shotgun": "shotgun_delta",
                "plasma": "prifle_delta", "rocket": "lcannon_delta"}
_FIT_FALLBACK = {
    "pistol": (.65146, (0, .020, -.010)), "rifle": (.60640, (0, .052, -.020)),
    "shotgun": (.65039, (0, .058, -.025)), "plasma": (.84341, (0, .058, -.020)),
    "rocket": (.84286, (0, .022, 0)),
}
_SUPPORT_FALLBACK = {"rifle": (.08, -.04, .33), "shotgun": (.09, -.035, .43),
                     "plasma": (.08, -.04, .25), "rocket": (.08, -.16, .27)}
# The pistol has no runtime SUPPORT_WRIST: the left hand cups the firing hand
# (socket-local metres, measured from the reviewed blaster hold).
PISTOL_CUP = (.075, -.17, -.15)


def weapon_fit():
    """Read WEAPON_FIT and SUPPORT_WRIST from the runtime so authored grips match it."""
    fit = {k: {"scale": s, "offset": o} for k, (s, o) in _FIT_FALLBACK.items()}
    support = dict(_SUPPORT_FALLBACK)
    try:
        text = WEAPONS_TS.read_text()
        for m in re.finditer(r"(\w+):\{scale:([-\d.]+),aimYaw:([-\d.]+)(?:,gripOffset:\[([^\]]+)\])?\}", text):
            if m[1] in fit:
                fit[m[1]]["scale"] = float(m[2])
                if m[4]:
                    fit[m[1]]["offset"] = tuple(float(v) for v in m[4].split(","))
        block = re.search(r"SUPPORT_WRIST[^=]*=\s*\{([^}]*)\}", text)
        if block:
            for m in re.finditer(r"(\w+):\s*\[([^\]]+)\]", block[1]):
                support[m[1]] = tuple(float(v) for v in m[2].split(","))
    except OSError:
        pass
    return fit, support


FIT, SUPPORT_WRIST = weapon_fit()


VEC = ("pelvis", "hips_rot", "spine", "ribs", "neck", "head", "sho_r", "sho_r_rot", "sho_l_rot",
       "gun", "gun_rot", "rhand", "left", "lwrist", "lgun", "lfoot", "rfoot", "lfoot_rot", "rfoot_rot",
       "lknee", "rknee", "lpole", "rpole")
SCAL = ("cant", "carry", "lcarry", "lgun_w", "sik", "aim", "curl_l", "curl_r", "fore", "stance", "knuckles")


def K(frame, mode="cr", **channels):
    """A key at a 60 Hz frame. Modes: cr (smooth), ease (stop), hit (arrive fast,
    stop dead), lin (pass through at chord speed), go (leave fast)."""
    for name in channels:
        if name not in VEC and name not in SCAL:
            raise KeyError(name)
    return (frame, mode, channels)


@dataclass
class Act:
    name: str
    frames: int
    keys: list
    weapon: str = "shotgun"
    layer: str = "upper"
    additive: bool = False
    events: dict = field(default_factory=dict)
    impact: int | None = None
    interrupt: int | None = None
    handoff: int | None = None
    hold_end: bool = False
    loop: bool = False
    deck_clamp: bool = False
    extras: dict = field(default_factory=dict)


# --- Ready holds ------------------------------------------------------------
# Bladed stance: the hips and chest turn right so the support shoulder comes
# forward to the handguard; the head turns back onto the sight line. The gun is
# shouldered beside the helmet (never through the chin) with the stock butt
# seated in the right shoulder pad. Positions are anchor metres (X forward,
# Y left, Z up); the deck is at z = .091.
LONG_STANCE = dict(hips_rot=(0, -.12, 0), spine=(.03, -.14, 0), ribs=(.03, -.20, -.02),
                   head=(.10, .42, .10), sho_l_rot=(0, -.10, 0))
READY_BODY = {
    "pistol": dict(spine=(.04, -.04, 0), ribs=(.03, -.05, 0), head=(.06, .09, 0)),
    "rifle": LONG_STANCE,
    "plasma": LONG_STANCE,
    "shotgun": dict(LONG_STANCE, ribs=(.05, -.22, -.02), head=(.12, .44, .10)),
    "rocket": dict(hips_rot=(0, -.16, 0), spine=(.04, -.12, -.06), ribs=(.07, -.18, -.05),
                   head=(-.09, .40, .12), sho_l_rot=(0, -.16, 0), rfoot=(-.10, -.05, 0)),
}
# (socket position metres, (pitch, yaw, roll)) with the barrel level on +X.
READY_GUN = {
    "pistol": ((.70, -.10, 1.60), (0, 0, 0)),
    "rifle": ((.53, -.32, 1.55), (0, 0, 0)),
    "plasma": ((.54, -.38, 1.51), (0, 0, 0)),
    "shotgun": ((.50, -.36, 1.54), (0, 0, 0)),
    "rocket": ((.39, -.52, 1.60), (0, 0, 0)),
}
GRIP_CURL = {"pistol": 1.0, "rifle": 1.1, "plasma": 1.1, "shotgun": 1.25, "rocket": 1.35}
WEAPON_SIK = {w: 1.0 for w in WEAPON_IDS}
DEFAULT_POLE = {"R": (-.18, -.55, -.50), "L": (-.10, .50, -.55)}


def ready(weapon):
    return Act(f"m10-ready-{weapon}", 6, [], weapon=weapon, layer="upper", loop=True)


# --- Fire ---------------------------------------------------------------------
def peak(frame, mode="cr", scale=1.0, **channels):
    out = {}
    for k, v in channels.items():
        out[k] = tuple(x * scale for x in v) if isinstance(v, tuple) else v * scale
    return K(frame, mode, **out)


RIFLE_PEAK = dict(sho_r=(-.040, -.008, .006), ribs=(-.072, -.035, .012), spine=(-.020, 0, 0),
                  pelvis=(-.008, 0, 0), gun=(-.045, 0, .009), head=(-.032, .018, 0))
FIRE = [
    Act("m10-fire-rifle", 7, [
        K(1, "lin", sho_r=(-.025, 0, 0), ribs=(-.035, 0, 0), gun=(-.025, 0, 0), head=(-.018, 0, 0)),
        peak(2, "hit", **RIFLE_PEAK),
        peak(4, scale=.40, **RIFLE_PEAK),
        peak(6, scale=.05, **RIFLE_PEAK),
    ], weapon="rifle", events={"fire": 0}),
    Act("m10-fire-plasma", 16, [
        K(1, "lin", ribs=(-.020, 0, 0), gun=(-.010, 0, 0), sho_r=(-.012, 0, 0)),
        K(3, "hit", ribs=(-.035, 0, 0), spine=(-.010, 0, 0), gun=(-.020, 0, 0), sho_r=(-.018, 0, 0)),
        K(8, ribs=(-.006, 0, 0), gun=(-.003, 0, 0), sho_r=(-.003, 0, 0)),
        K(11, ribs=(.004, 0, 0)),
    ], weapon="plasma", events={"fire": 0}),
    Act("m10-fire-pistol", 12, [
        K(1, "lin", gun=(-.030, 0, .010), gun_rot=(-.17, 0, 0), ribs=(-.012, 0, 0)),
        K(3, "hit", gun=(-.032, 0, .016), gun_rot=(-.21, 0, 0), ribs=(-.02, 0, 0), head=(.01, 0, 0)),
        K(8, gun=(-.004, 0, .002), gun_rot=(-.02, 0, 0), ribs=(-.002, 0, 0)),
    ], weapon="pistol", events={"fire": 0}),
    Act("m10-fire-shotgun", 40, [
        K(2, "hit", sho_r=(-.090, -.014, .022), ribs=(-.20, -.115, .055), spine=(-.08, -.04, 0),
          head=(-.06, .04, 0), rpole=(-.14, -.16, .21), pelvis=(-.03, 0, -.02),
          gun=(-.073, -.050, .025), gun_rot=(-.13, -.032, 0), rfoot=(-.02, 0, 0), aim=.38),
        K(5, sho_r=(-.072, -.015, .020), ribs=(-.18, -.095, .04), spine=(-.075, -.03, 0),
          head=(-.09, .055, .02), rpole=(-.12, -.14, .20), pelvis=(-.026, 0, -.018),
          gun=(-.067, -.050, .027), gun_rot=(-.11, -.028, 0), aim=.47),
        K(9, sho_r=(-.02, 0, 0), ribs=(-.055, -.030, .018), spine=(-.022, 0, 0), head=(-.03, .025, 0),
          rpole=(-.035, -.04, .06), pelvis=(-.01, 0, -.008), gun=(-.014, -.020, 0), gun_rot=(-.025, 0, 0), aim=.86),
        K(12, ribs=(.012, 0, 0), spine=(.004, 0, 0), aim=1, cant=0, fore=0),
        K(14, ribs=(.02, 0, 0), cant=.05, fore=-.005),
        K(18, "hit", ribs=(.055, .06, 0), head=(.04, 0, 0), cant=.18, fore=-.143, lpole=(-.09, .14, .10), gun=(0, .005, -.006)),
        K(21, ribs=(.05, .045, 0), head=(.035, 0, 0), cant=.16, fore=-.139, lpole=(-.08, .13, .08), gun=(0, .004, -.005)),
        K(24, "hit", ribs=(.02, 0, 0), head=(.012, 0, 0), cant=-.01, fore=.008),
        K(28, ribs=(-.006, 0, 0), cant=.004, fore=0),
        K(33, ribs=(.002, 0, 0)),
    ], weapon="shotgun", events={"fire": 0, "pumpBack": 18, "shell": 18, "pumpForward": 24}),
    Act("m10-fire-rocket", 44, [
        K(1, "lin", sho_r=(-.06, 0, 0), ribs=(-.14, 0, 0), spine=(-.08, 0, 0), pelvis=(-.05, 0, -.025),
          head=(-.04, 0, 0), gun=(-.06, 0, 0)),
        K(3, "hit", sho_r=(-.115, -.025, -.030), ribs=(-.20, -.17, -.08), spine=(-.10, -.055, -.045), pelvis=(-.06, 0, -.03),
          head=(-.10, .09, .035), gun=(-.112, -.02, -.03), gun_rot=(-.045, -.06, 0), rpole=(-.18, -.12, .09),
          aim=.48, rfoot=(-.05, 0, 0), lfoot=(0, 0, .02)),
        K(8, sho_r=(-.096, -.024, -.036), ribs=(-.18, -.155, -.085), spine=(-.09, -.045, -.04), pelvis=(-.04, 0, -.02),
          head=(-.08, .07, .03), gun=(-.092, -.016, -.025), gun_rot=(-.038, -.045, 0), rpole=(-.13, -.10, .07),
          aim=.55, rfoot=(-.05, 0, 0), lfoot=(0, 0, .008)),
        K(16, sho_r=(-.016, 0, 0), ribs=(-.04, 0, 0), spine=(-.02, 0, 0), pelvis=(-.012, 0, -.006),
          head=(-.012, 0, 0), gun=(-.016, 0, 0), rfoot=(-.05, 0, 0)),
        K(24, ribs=(.03, .025, .012), spine=(.008, 0, 0), gun=(.006, 0, 0), gun_rot=(.012, 0, 0), aim=1, rfoot=(-.05, 0, 0)),
        K(32, ribs=(-.004, 0, 0), rfoot=(-.05, 0, 0)),
        K(44, "ease", rfoot=(-.05, 0, 0)),
    ], weapon="rocket", events={"fire": 0}),
]


# --- Reloads ------------------------------------------------------------------
def mag_reload(name, weapon, frames, magwell, handle, extra=None):
    """Rifle/plasma/pistol magazine change; frames scale the reviewed 96-frame take."""
    s = frames / 96
    f = lambda n: round(n * s)
    mx, my, mz = magwell
    hx, hy, hz = handle
    keys = [
        K(f(6), cant=.40, gun_rot=(.17, 0, 0), gun=(-.04, .10, -.05), head=(.20, -.18, 0), ribs=(.04, .03, 0),
          aim=.15, sik=1),
        K(f(12), cant=.42, gun_rot=(.18, .02, 0), gun=(-.045, .11, -.055), head=(.22, -.20, 0), ribs=(.05, .035, 0),
          aim=0, sik=0, lgun=(mx + .03, my + .02, mz), lgun_w=1),
        K(f(16), "hit", cant=.43, gun_rot=(.18, .02, 0), gun=(-.045, .11, -.05), head=(.23, -.20, 0),
          ribs=(.05, .035, 0), lgun=(mx + .02, my - .01, mz), lgun_w=1, curl_l=.7),
        K(f(21), cant=.57, gun_rot=(.17, .07, 0), gun=(-.04, .10, -.05), head=(.16, -.08, 0),
          lgun=(mx, my - .16, mz), lgun_w=1, curl_l=1.15),
        K(f(28), lgun_w=0, cant=.54, gun_rot=(.16, .08, 0), head=(.10, .04, 0), ribs=(.05, .09, .02),
          left=(.32, .44, 1.13), lpole=(0, .13, .06), lwrist=(.30, .20, -.10)),
        K(f(36), "hit", lgun_w=0, left=(.12, .32, 1.10), lwrist=(.55, .28, 0), curl_l=1.2),
        K(f(39), lgun_w=0, left=(.14, .33, 1.13), lwrist=(.50, .24, 0), curl_l=1.25),
        K(f(44), left=(.36, .44, 1.27), lgun_w=0, lwrist=(.22, .10, 0)),
        K(f(48), cant=.52, gun_rot=(.17, .05, 0), head=(.22, -.16, 0), ribs=(.05, .06, 0),
          lgun=(mx, my - .14, mz), lgun_w=1),
        K(f(52), "hit", cant=.42, gun_rot=(.15, .02, 0), head=(.20, -.17, 0), ribs=(.08, .035, 0),
          lgun=(mx, my, mz), curl_l=1.1),
        K(f(55), cant=.41, gun_rot=(.16, .02, 0), ribs=(.05, .035, 0), lgun=(mx, my + .03, mz)),
        K(f(60), cant=.30, gun_rot=(.12, .01, 0), gun=(-.03, .08, -.035), head=(.16, -.12, 0),
          lgun=(hx, hy, hz), curl_l=.9),
        K(f(64), "hit", cant=.28, lgun=(hx, hy, hz - .06), curl_l=1.2),
        K(f(67), "go", cant=.26, gun_rot=(.10, .01, .017), lgun=(hx + .01, hy + .02, hz - .02), curl_l=.8),
        K(f(69), gun_rot=(.10, .01, -.015)),
        K(f(71), gun_rot=(.09, .0, .008), sik=0),
        K(f(76), cant=.12, gun=(-.012, .03, -.01), gun_rot=(.04, 0, 0), head=(.08, -.04, 0), lgun_w=1, sik=.75),
        K(f(80), cant=0, gun=(0, 0, 0), gun_rot=(0, 0, 0), head=(.01, 0, 0), ribs=(0, 0, 0), sik=1, aim=.3),
        K(f(88), aim=1, gun=(.008, 0, .004), ribs=(-.008, 0, 0)),
        K(f(92), gun=(-.002, 0, 0), ribs=(.003, 0, 0)),
    ]
    if extra:
        keys.extend(extra)
    return Act(name, frames, keys, weapon=weapon,
               events={"magOut": f(16), "magIn": f(52), "boltBack": f(64), "boltRelease": f(67)})


RELOADS = [
    mag_reload("m10-reload", "rifle", 96, magwell=(.06, -.20, .09), handle=(.05, .13, -.04)),
    mag_reload("m10-reload-plasma", "plasma", 102, magwell=(.08, -.20, -.04), handle=(.09, .20, .02)),
]


def pistol_reload():
    return Act("m10-reload-pistol", 51, [
        K(4, cant=.35, gun_rot=(.25, 0, 0), gun=(-.12, .06, -.08), head=(.12, -.06, 0), aim=.2, sik=.3),
        K(7, "hit", cant=.40, gun_rot=(.28, 0, 0), gun=(-.13, .06, -.09), aim=0, sik=0,
          left=(.40, .10, 1.30), curl_l=.6),
        K(16, left=(.08, .21, 1.06), lwrist=(.4, 0, 0)),
        K(19, "hit", left=(.06, .21, 1.03), curl_l=1.2),
        K(28, cant=.38, lgun=(.02, -.30, -.03), lgun_w=1),
        K(32, "hit", cant=.40, gun_rot=(.24, 0, 0), lgun=(.02, -.21, -.03), ribs=(.03, 0, 0)),
        K(35, gun_rot=(.25, 0, 0), ribs=(.01, 0, 0)),
        K(39, "go", gun_rot=(.10, 0, .02), cant=.10, lgun=(.06, .06, -.05), curl_l=.8),
        K(43, cant=0, gun=(-.01, 0, 0), gun_rot=(0, 0, 0), sik=1, aim=.6),
        K(47, aim=1, gun=(.006, 0, .003)),
    ], weapon="pistol", events={"magOut": 7, "magIn": 32, "slideRelease": 39})


def shell_reload():
    keys = [
        K(6, cant=.55, gun_rot=(.16, .04, 0), gun=(-.03, .08, -.06), head=(.16, -.16, 0), ribs=(.04, .04, 0),
          aim=.2, sik=.5),
        K(10, cant=.70, gun_rot=(.21, .05, 0), gun=(-.035, .09, -.07), head=(.20, -.20, 0), aim=0, sik=0),
    ]
    events = {}
    for i in range(4):
        c = 12 + 22 * i
        keys += [
            K(c + 6, "hit", left=(.13, .19, 1.13), lwrist=(.35, 0, 0), lgun_w=0, curl_l=1.1,
              ribs=(.04, .05 + .005 * i, 0), head=(.17, -.14, 0)),
            K(c + 11, lgun=(.00, -.20, .02), lgun_w=1, curl_l=1.15, ribs=(.04, .04, 0), head=(.20, -.20, 0)),
            K(c + 14, "hit", lgun=(.00, -.12, .04), lgun_w=1, curl_l=1.05, gun_rot=(.205, .05, .01)),
            K(c + 18, "go", lgun=(-.01, -.16, .00), lgun_w=1, curl_l=.8, gun_rot=(.21, .05, 0)),
        ]
        events[f"shell{i + 1}"] = c + 14
    keys += [
        K(100, cant=.50, gun_rot=(.10, .03, 0), sik=1, lgun_w=0, curl_l=1.25, head=(.12, -.10, 0)),
        K(104, "hit", cant=.40, fore=-.09, gun_rot=(.06, .02, 0), ribs=(.05, .02, 0)),
        K(108, "hit", cant=.20, fore=.008, gun_rot=(.02, 0, 0), ribs=(.0, 0, 0)),
        K(110, cant=.12, fore=0, aim=.4),
        K(116, cant=0, gun=(0, 0, 0), gun_rot=(0, 0, 0), head=(.01, 0, 0), aim=1),
        K(120, gun=(.006, 0, .003), ribs=(-.006, 0, 0)),
    ]
    events.update({"pumpBack": 104, "pumpForward": 108})
    return Act("m10-reload-shotgun", 126, keys, weapon="shotgun", events=events)


def tube_reload():
    # The receiver dips to the hip; the off hand takes the cartridge from
    # the pack, follows the rear opening and seats it before the tube rises.
    low = dict(gun=(.09, .12, -.46), gun_rot=(.26, -.28, 0), cant=-.20, carry=.45)
    return Act("m10-reload-rocket", 126, [
        K(4, sik=.6, aim=.6, gun=(.02, .02, -.08), gun_rot=(.08, -.04, 0), carry=.8),
        K(10, sik=0, aim=0, left=(.40, .02, 1.50), curl_l=.6),
        K(16, "ease", head=(.14, .10, 0), ribs=(.04, .06, 0), spine=(.03, .04, 0), **low),
        K(26, left=(.25, .02, 1.80), lwrist=(-.60, 0, 0), head=(.06, .30, 0),
          ribs=(-.04, .18, .04), **low),
        K(36, left=(.02, -.11, 1.88), lwrist=(-.8, -.3, 0), head=(0, .35, 0),
          ribs=(-.06, .20, .04), curl_l=.6),
        K(40, "hit", left=(-.04, -.12, 1.83), curl_l=1.30, lgun_w=0),
        K(43, left=(-.05, -.11, 1.85), curl_l=1.35, lgun_w=0),
        K(54, left=(-.09, .13, 1.84), lwrist=(-.4, 0, 0), head=(.06, .20, 0),
          ribs=(-.02, .12, .02), lgun_w=0),
        K(66, left=(-.17, .08, 1.72), lwrist=(.2, 0, 0), head=(.10, -.02, 0),
          ribs=(.02, .02, 0), lgun_w=.3),
        K(70, lgun=(.06, .15, -.80), lgun_w=1),
        K(74, "hit", lgun=(.04, .14, -.74), lgun_w=1, ribs=(.03, 0, 0)),
        K(82, "hit", lgun=(.04, .14, -.65), ribs=(.08, 0, 0), head=(.12, 0, 0)),
        K(86, lgun=(.07, .16, -.72), ribs=(.04, 0, 0), curl_l=.8),
        K(92, lgun_w=0, left=(.24, .04, 1.48), head=(.10, .20, 0), **low),
        K(104, gun=(.02, .02, -.06), gun_rot=(.04, -.04, 0), cant=0, carry=.9,
          sik=.4, aim=.3, head=(.04, .12, 0)),
        K(110, gun=(0, 0, .015), gun_rot=(-.02, 0, 0), sik=1, aim=1, carry=1),
        K(116, gun=(0, 0, -.006), gun_rot=(.01, 0, 0), ribs=(-.01, 0, 0)),
    ], weapon="rocket", events={"lower": 16, "grab": 40, "load": 74, "seat": 82})


RELOADS += [pistol_reload(), shell_reload(), tube_reload()]


# --- Switch -------------------------------------------------------------------
SWITCH = Act("m10-switch", 40, [
    K(3, sik=.6, aim=.7, gun=(-.02, .0, -.04), gun_rot=(.10, 0, 0)),
    K(6, "cr", sik=0, aim=.2, left=(.30, .10, 1.36), curl_l=.7),
    K(10, "ease", gun=(-.16, -.06, -.42), gun_rot=(.96, -.10, 0), cant=.5, carry=.3, aim=0,
      ribs=(.05, -.15, 0), head=(.18, -.20, 0), spine=(.04, -.04, 0), left=(.26, .14, 1.30)),
    K(14, "hit", gun=(-.18, -.07, -.46), gun_rot=(1.02, -.12, 0), cant=.55, ribs=(.06, -.17, 0),
      head=(.20, -.22, 0)),
    K(18, gun=(-.15, -.05, -.38), gun_rot=(.70, -.08, 0), cant=.35, ribs=(.04, -.10, 0), head=(.14, -.12, 0)),
    K(22, gun=(-.08, -.03, -.18), gun_rot=(.35, -.03, 0), cant=.15, carry=.7, ribs=(.02, -.04, 0),
      head=(.08, -.04, 0), left=(.40, .02, 1.42)),
    K(26, gun=(-.02, 0, -.03), gun_rot=(.05, 0, 0), cant=.02, carry=1, aim=.5, sik=.2),
    K(30, gun=(.0, 0, .0), gun_rot=(-.01, 0, 0), cant=0, sik=.9, ribs=(0, 0, 0), head=(0, 0, 0), aim=.9),
    K(32, "hit", gun=(.01, 0, .004), sik=1, aim=1),
    K(36, gun=(-.002, 0, 0)),
], weapon="shotgun", events={"stow": 10, "swap": 14, "draw": 18, "ready": 32})


# --- Hits (additive upper deltas from ready) ---------------------------------
def hit_light(name, ribs, spine, head, gun, cant=0.):
    shoulder = (gun[0] * 1.25, gun[1], .022)
    # The ribs recoil first. The receiver sinks against the hit, leaving the
    # firing silhouette distinct from the rising muzzle of an outgoing shot.
    receiver = (-2.7 * ribs[0], -.6 * ribs[1] - .07, .11)
    return Act(name, 18, [
        peak(2, "lin", 1.10, ribs=ribs, spine=spine, head=tuple(h * .4 for h in head),
             gun=gun, cant=cant, sho_r=shoulder),
        peak(4, "hit", 1.75, ribs=ribs, spine=spine, head=head, gun=gun, cant=cant, sho_r=shoulder),
        peak(7, scale=1.40, ribs=ribs, spine=spine, head=head, gun=gun, cant=cant, sho_r=shoulder),
        K(4, aim=.28, pelvis=(0, 0, -.012), gun_rot=receiver, sik=.50,
          left=(.40, .37, 1.49), curl_l=.65),
        K(7, gun_rot=tuple(v * .82 for v in receiver), sik=.54),
        K(12, gun_rot=(0, 0, 0), sik=.92),
        K(11, ribs=tuple(-r * .25 for r in ribs), spine=tuple(-s * .2 for s in spine),
          head=tuple(-h * .15 for h in head), gun=tuple(-g * .2 for g in gun), cant=-cant * .2, aim=.8),
        K(15, ribs=(0, 0, 0), spine=(0, 0, 0), head=tuple(-h * .07 for h in head), gun=(0, 0, 0), cant=0, aim=1),
    ], weapon="rifle", additive=True)


def hit_heavy(name, ribs, spine, head, gun, cant=0., left=(.30, .36, 1.42)):
    return Act(name, 36, [
        K(3, "hit", ribs=ribs, spine=spine, head=tuple(h * .4 for h in head), gun=gun, cant=cant,
          pelvis=(0, 0, -.03), aim=.3, sik=.3, left=left),
        peak(6, "hit", 1.32, ribs=ribs, spine=spine, head=head, gun=gun, cant=cant, sho_r=(gun[0], gun[1], .035)),
        K(11, ribs=tuple(r * .8 for r in ribs), spine=tuple(s * .75 for s in spine),
          head=tuple(h * .7 for h in head), gun=tuple(g * .5 for g in gun), cant=cant * .5, sik=.35, aim=.5),
        K(18, ribs=tuple(-r * .18 for r in ribs), spine=tuple(-s * .12 for s in spine),
          head=tuple(-h * .15 for h in head), gun=tuple(-g * .1 for g in gun), cant=-cant * .1, sik=.8, aim=.85),
        K(26, ribs=tuple(r * .04 for r in ribs), head=tuple(h * .03 for h in head), sik=1, aim=1),
    ], weapon="rifle", additive=True)


HITS = [
    hit_light("m10-hit-front", ribs=(-.16, .08, .045), spine=(-.06, .03, 0), head=(-.14, -.055, 0), gun=(-.03, .025, -.01)),
    hit_light("m10-hit-back", ribs=(.14, 0, 0), spine=(.05, 0, 0), head=(.10, 0, 0), gun=(.02, 0, -.01)),
    hit_light("m10-hit-left", ribs=(0, .10, .14), spine=(0, .03, .05), head=(0, 0, -.08), gun=(0, -.02, 0), cant=-.10),
    hit_light("m10-hit-right", ribs=(0, -.10, -.14), spine=(0, -.03, -.05), head=(0, 0, .08), gun=(0, .02, 0), cant=.10),
    hit_heavy("m10-hit-heavy-front", ribs=(-.30, 0, 0), spine=(-.10, 0, 0), head=(-.24, 0, 0), gun=(-.06, 0, .03)),
    hit_heavy("m10-hit-heavy-back", ribs=(.26, 0, 0), spine=(.10, 0, 0), head=(.20, 0, 0), gun=(.03, 0, -.04)),
    hit_heavy("m10-hit-heavy-left", ribs=(0, .18, .26), spine=(0, .06, .10), head=(0, 0, -.16), gun=(0, -.04, 0),
              cant=-.18, left=(.20, .45, 1.40)),
    hit_heavy("m10-hit-heavy-right", ribs=(0, -.18, -.26), spine=(0, -.06, -.10), head=(0, 0, .16), gun=(0, .04, 0),
              cant=.18, left=(.36, .30, 1.48)),
]


# --- Deaths (full body, knees first, handed to the ragdoll) ------------------
# Kneel geometry: hips ~.58, knees on the deck, shins back, toes tucked.
KNEEL_FEET = dict(lfoot=(-.50, -.02, -.085), rfoot=(.02, .02, -.085), lfoot_rot=(1.05, 0, 0), rfoot_rot=(1.05, 0, 0))


def death_forward(name, contact, push, release_side=1):
    cx, cy = push
    return Act(name, 66, [
        K(2, "hit", pelvis=(cx * .06, cy * .06, -.01), ribs=contact, spine=tuple(c * .3 for c in contact),
          head=tuple(c * .3 for c in contact), stance=.6, aim=.5),
        K(4, ribs=tuple(c * .9 for c in contact), head=tuple(c * .9 for c in contact), sik=.3),
        K(8, pelvis=(cx * .08 - .02, cy * .08, -.16), ribs=tuple(c * .3 for c in contact), spine=(.10, 0, 0),
          head=(-.05, 0, 0), stance=.3, aim=0, sik=0, left=(.38, .30, 1.20), curl_l=.5,
          lfoot=(-.04, 0, 0), lknee=(.2, 0, -.2), rknee=(.2, 0, -.2)),
        K(12, "cr", pelvis=(-.01, 0, -.28), spine=(.18, 0, .03), ribs=(.08, .04, 0), curl_r=.4,
          gun=(.02, .02, -.30), gun_rot=(.5, .2, 0), carry=0, lfoot=(-.20, -.01, -.03), lfoot_rot=(.4, 0, 0),
          rfoot_rot=(.4, 0, 0)),
        K(20, "hit", hips_rot=(0, 0, 0), pelvis=(-.04, 0, -.50), spine=(.30, 0, .04), ribs=(.12, .04, 0), head=(.08, 0, 0),
          left=(.40, .32, .80), gun=(.06, .02, -.62), gun_rot=(.9, .3, 0), stance=0, **KNEEL_FEET),
        K(24, pelvis=(-.03, 0, -.47), spine=(.38, 0, .04), ribs=(.14, .04, 0), head=(.10, 0, 0)),
        K(30, hips_rot=(.42, 0, 0), pelvis=(.08, 0, -.60), spine=(.58, 0, .08), ribs=(.24, .05, 0), head=(.10, .1, 0),
          left=(.70, .34, .42), lwrist=(.6, 0, 0), gun=(.30, .05, -.95), gun_rot=(1.2, .4, 0), curl_l=.3),
        K(36, hips_rot=(.91, 0, 0), pelvis=(.18, 0, -.72), spine=(.30, 0, .10), ribs=(.04, .05, 0), head=(-.10, .3, 0),
          left=(.86, .36, .28), gun=(.45, .02, -1.03), lfoot=(-.62, -.02, -.10), rfoot=(-.10, .02, -.10)),
        K(40, "hit", hips_rot=(1.30, .04, .13), pelvis=(.26, 0, -.79), spine=(.08, 0, .12), ribs=(-.10, .06, 0), head=(-.12, .70, .12),
          left=(.95, .40, .24), gun=(.55, .0, -1.12), lfoot=(-.70, -.02, -.11), rfoot=(-.16, .02, -.11),
          lknee=(.0, .1, -.3), rknee=(.0, -.1, -.3), lfoot_rot=(1.4, 0, 0), rfoot_rot=(1.4, 0, 0)),
        K(44, hips_rot=(1.26, .04, .13), pelvis=(.27, 0, -.77), spine=(.09, 0, .12), ribs=(-.085, .06, 0), head=(-.14, .68, .12)),
        K(52, "ease", hips_rot=(1.30, .04, .13), pelvis=(.27, 0, -.79), spine=(.08, 0, .12), ribs=(-.10, .06, 0), head=(-.13, .70, .12),
          curl_l=.25, curl_r=.3),
    ], weapon="rifle", layer="full", hold_end=True, deck_clamp=True, impact=2, handoff=55,
        events={"impact": 2, "weaponRelease": 12, "kneesDown": 20, "chestDown": 40})


def death_side(name, side):
    s = side  # +1 falls to the marine's left, -1 to the right
    return Act(name, 66, [
        K(2, "hit", pelvis=(0, s * .06, -.01), ribs=(0, s * .10, -s * .30), spine=(0, 0, -s * .08),
          head=(0, 0, -s * .10), stance=.6, aim=.5),
        K(4, ribs=(0, s * .10, -s * .28), head=(0, 0, -s * .30), sik=.3),
        K(8, pelvis=(-.02, s * .08, -.16), ribs=(.05, s * .05, -s * .12), spine=(.10, 0, -s * .05),
          head=(0, 0, -s * .12), stance=.3, aim=0, sik=0, left=(.34, .34, 1.20), curl_l=.5,
          lknee=(.2, 0, -.2), rknee=(.2, 0, -.2)),
        K(12, pelvis=(-.03, s * .10, -.28), spine=(.16, 0, -s * .12), ribs=(.06, 0, -s * .08), curl_r=.4,
          gun=(.0, .0, -.30), gun_rot=(.5, .1, 0), carry=0, lfoot_rot=(.4, 0, 0), rfoot_rot=(.4, 0, 0),
          lfoot=(-.20, -.01, -.03)),
        K(20, "hit", hips_rot=(0, 0, 0), pelvis=(-.04, s * .12, -.50), spine=(.24, 0, -s * .18), ribs=(.10, 0, -s * .10),
          head=(.06, 0, -s * .1), gun=(.02, .0, -.60), gun_rot=(.9, .2, 0), stance=0, left=(.36, .36, .85),
          **KNEEL_FEET),
        K(30, hips_rot=(.09, 0, -s * .28), pelvis=(-.02, s * .26, -.62), spine=(.40, s * .10, -s * .70), ribs=(.10, s * .05, -s * .30),
          head=(.06, 0, -s * .2), left=(.30, .30 + s * .25, .50) if s > 0 else (.40, .55, .60),
          gun=(.10, s * .30, -.95)),
        K(40, "hit", hips_rot=(.18, s * .05, -s * 1.05), pelvis=(.0, s * .40, -.80), spine=(.20, s * .10, -s * .25), ribs=(.04, s * .06, -s * .10),
          head=(.10, -s * .2, s * .25), left=(.30, .75, .27) if s > 0 else (.30, -.15, .41),
          gun=(.10, s * .60 + .1, -1.04), lfoot=(-.42, s * .10, -.09), rfoot=(.0, s * .14, -.09),
          lknee=(.0, s * .3, -.3), rknee=(.0, s * .3, -.3)),
        K(44, hips_rot=(.17, s * .05, -s * 1.02), pelvis=(.0, s * .40, -.78), spine=(.18, s * .10, -s * .24), ribs=(.04, s * .06, -s * .09)),
        K(52, "ease", hips_rot=(.18, s * .05, -s * 1.05), pelvis=(.0, s * .40, -.80), spine=(.20, s * .10, -s * .25), ribs=(.04, s * .06, -s * .10),
          curl_l=.25, curl_r=.3),
    ], weapon="rifle", layer="full", hold_end=True, deck_clamp=True, impact=2, handoff=55,
        events={"impact": 2, "weaponRelease": 12, "kneesDown": 20, "bodyDown": 40})


DEATHS = [
    death_forward("m10-death", contact=(-.35, 0, 0), push=(-1, 0)),
    death_forward("m10-death-back", contact=(.30, 0, 0), push=(1, 0)),
    death_side("m10-death-left", -1),
    death_side("m10-death-right", 1),
]


# --- Casts ----------------------------------------------------------------------
SLAM = Act("m10-cast-seismic-slam", 63, [
    K(4, sik=0, aim=0, gun=(-.22, -.06, -.42), gun_rot=(.70, -.05, 0), carry=.2, cant=.2,
      left=(.30, .26, 1.70), curl_l=1.3, stance=.5, ribs=(-.04, .04, 0)),
    K(8, gun=(-.31, -.10, -.48), gun_rot=(1.03, -.34, 0), carry=0, left=(.16, .40, 2.12), lwrist=(-.5, 0, 0),
      curl_l=1.7, spine=(-.25, .10, 0), ribs=(-.10, .06, 0), head=(-.10, 0, 0), pelvis=(-.05, 0, .02),
      lfoot=(.02, 0, .06), stance=0),
    K(13, "lin", hips_rot=(0, 0, 0), rfoot=(0, 0, 0), rfoot_rot=(0, 0, 0), knuckles=.15, left=(.14, .48, 2.16), lwrist=(-.6, 0, 0), spine=(-.29, .10, 0), ribs=(-.14, .06, 0),
      head=(-.12, 0, 0), pelvis=(-.06, 0, .025), lfoot=(.04, 0, .08), curl_l=1.8),
    K(17, "hit", knuckles=1, curl_l=1.8, left=(1.14, .36, .205), lwrist=(.98, 0, 0),
      hips_rot=(.23, -.21, -.07), spine=(.55, -.42, -.29), ribs=(.15, -.29, -.16), lpole=(.30, .40, .90),
      neck=(-.18, .14, .12), head=(-.09, .27, .12), pelvis=(.295, .25, -.62),
      gun=(-.60, -.12, -.62), gun_rot=(1.55, -1.65, 0),
      lfoot=(.025, -.035, 0), rfoot=(-.32, 0, -.085), rfoot_rot=(1.0, 0, 0), rknee=(.0, 0, -.35)),
    K(21, knuckles=1, curl_l=1.8, left=(1.14, .36, .205), hips_rot=(.24, -.21, -.07), spine=(.57, -.42, -.29),
      ribs=(.16, -.29, -.16), pelvis=(.305, .26, -.62), lpole=(.30, .40, .90)),
    K(25, "go", knuckles=.88, left=(1.022, .401, .312), hips_rot=(.21, -.143, -.04), spine=(.548, -.276, -.183),
      pelvis=(.206, .17, -.54), head=(.04, .16, .07), neck=(-.10, .10, .05), lpole=(.30, .40, .90)),
    K(31, knuckles=.35, hips_rot=(.128, -.023, 0), left=(.60, .288, .797), lwrist=(.4, 0, 0), spine=(.37, -.08, -.023), ribs=(.035, -.003, 0), pelvis=(.06, .025, -.30), lpole=(.30, .40, .90),
      curl_l=1.2),
    K(41, knuckles=0, hips_rot=(.06, 0, 0), spine=(.22, 0, 0), ribs=(.03, 0, 0), pelvis=(.02, 0, -.20), head=(.08, 0, 0),
      gun=(-.10, -.04, -.40), gun_rot=(.55, -.05, 0), carry=.3, left=(.38, .18, 1.20), stance=.4,
      lfoot=(.06, 0, 0), rfoot=(-.12, 0, -.02), rfoot_rot=(.2, 0, 0), rknee=(0, 0, 0)),
    K(49, spine=(.04, 0, 0), pelvis=(0, 0, -.03), gun=(-.02, 0, -.06), gun_rot=(.08, 0, 0), carry=.9,
      cant=0, aim=1, sik=.5, stance=.9, lfoot=(0, 0, 0), rfoot=(0, 0, 0), rfoot_rot=(0, 0, 0)),
    K(57, "hit", sik=1, gun=(.008, 0, .004), gun_rot=(0, 0, 0), spine=(-.006, 0, 0), stance=1),
], weapon="shotgun", layer="full", impact=17, interrupt=43, deck_clamp=True,
    events={"windup": 8, "impact": 17, "lift": 27})


NOVA = Act("m10-cast-cryo-nova", 34, [
    K(3, pelvis=(0, 0, -.10), spine=(.15, 0, 0), ribs=(.05, 0, 0), head=(.10, 0, 0), sik=0, aim=0, stance=.3,
      left=(.30, .10, 1.48), lwrist=(.2, .6, 0), gun=(-.26, .20, -.04), gun_rot=(-.4, .7, 0), carry=0,
      curl_l=1.3, curl_r=1.0),
    K(6, "hit", pelvis=(0, 0, -.04), spine=(-.22, 0, 0), ribs=(-.08, 0, 0), head=(-.15, 0, 0), stance=0,
      left=(.06, .62, 1.62), lwrist=(-.2, 1.2, 0), gun=(-.48, -.32, .04), gun_rot=(-.10, -1.35, 0),
      curl_l=-.3, lfoot=(0, 0, .02), rfoot=(0, 0, .02)),
    K(12, pelvis=(0, 0, -.05), spine=(-.24, 0, 0), ribs=(-.09, 0, 0), head=(-.16, 0, 0),
      left=(.04, .65, 1.64), gun=(-.50, -.35, .05), gun_rot=(-.12, -1.42, 0), lfoot=(0, 0, .015),
      rfoot=(0, 0, .015)),
    K(18, pelvis=(0, 0, -.06), spine=(-.05, 0, 0), ribs=(0, 0, 0), head=(-.02, 0, 0), stance=.5,
      left=(.28, .40, 1.44), lwrist=(0, .5, 0), gun=(-.28, -.12, -.04), gun_rot=(.10, -.6, 0), curl_l=.6,
      lfoot=(0, 0, 0), rfoot=(0, 0, 0)),
    K(24, gun=(-.06, -.02, -.02), gun_rot=(.05, -.1, 0), carry=.8, stance=.9, left=(.42, .10, 1.46),
      pelvis=(0, 0, -.015), spine=(.02, 0, 0), aim=.6),
    K(28, aim=1, gun=(0, 0, 0), gun_rot=(0, 0, 0), carry=1, stance=1, sik=.5),
    K(30, "hit", sik=1, gun=(.006, 0, .003)),
], weapon="rifle", layer="full", impact=6, interrupt=20, events={"impact": 6})


# Legacy-tuned casts converted to the channel author. Their anticipation and
# action silhouettes are kept; the conversion adds support-hand release and
# regrip, aim weights, moving holds (never two identical keys), finger curl,
# impact markers and an interrupt at 60% of recovery.
LEGACY_CAST_TUNING = {
    # name: (impact seconds, action curl of the free hand, curl of the gun hand)
    "ram": (.12, 1.6, 1.0), "bulwark": (.15, 1.6, 1.0), "railbreaker": (.30, 1.2, 1.0),
    "frost-trail": (.13, -.2, 1.0), "glacier": (.24, -.1, 1.0), "whiteout": (.30, -.25, 1.0),
    "afterburn": (.12, 1.5, 1.0), "flashfire": (.14, -.25, 1.0), "napalm-charge": (.33, 1.3, 1.0),
    "meltdown": (.14, -.3, 1.0), "static-step": (.12, -.2, 1.0), "overload": (.13, -.25, 1.0),
    "tesla-pylon": (.24, 1.5, 1.0), "overclock": (.17, -.2, 1.0),
}
KNEE_DEFAULT = {"L": (.85, .22, .52), "R": (.85, -.22, .52)}


def _sub(a, b):
    return tuple(x - y for x, y in zip(a, b))


def _add(a, b):
    return tuple(x + y for x, y in zip(a, b))


def convert_legacy(clip, impact, curl_free, curl_gun):
    short = clip.name.removeprefix("m10-cast-")
    weapon = ("rifle" if short in ("frost-trail", "glacier", "whiteout") else
              "rocket" if short in ("afterburn", "flashfire", "napalm-charge", "meltdown") else
              "plasma" if short in ("static-step", "overload", "tesla-pylon", "overclock") else "shotgun")
    frames = round(clip.duration * FPS)
    impact_frame = round(impact * FPS)
    keys, last = [], None
    inner = clip.poses[1:-1]
    for p in inner:
        f = round(p.time * FPS)
        neutral = not any(any(v) for v in (p.pelvis, p.spine, p.ribs, p.head, p.left_foot, p.right_foot,
                                           p.right_wrist, p.left_wrist, p.left_delta, p.right_delta,
                                           p.firing_shoulder, p.shoulder_turn)) and p.left is None and p.right is None
        ch = dict(pelvis=p.pelvis, spine=p.spine, ribs=p.ribs, head=p.head, sho_r=p.firing_shoulder,
                  sho_r_rot=p.shoulder_turn, lfoot=p.left_foot, rfoot=p.right_foot,
                  lknee=_sub(p.left_knee, KNEE_DEFAULT["L"]) if p.left_knee else (0, 0, 0),
                  rknee=_sub(p.right_knee, KNEE_DEFAULT["R"]) if p.right_knee else (0, 0, 0),
                  gun_rot=p.right_wrist, rhand=_add(p.right, p.right_delta) if p.right is not None else "ready")
        if neutral:
            ch.update(aim=1, sik=1, stance=1, carry=1, curl_l=GRIP_CURL[weapon], curl_r=1)
            if last == "neutral":
                continue
            keys.append(K(f, "ease", **ch))
            last = "neutral"
            continue
        ch.update(aim=0, stance=0, carry=0, curl_r=curl_gun)
        if p.left is not None:
            ch.update(left=_add(p.left, p.left_delta), lwrist=p.left_wrist, sik=0, curl_l=curl_free)
        else:
            ch.update(sik=1)
        signature = tuple(sorted((k, v) for k, v in ch.items()))
        if signature == last:
            # Moving hold: keep driving into the pose rather than freezing.
            for name in ("pelvis", "spine", "ribs", "head", "gun_rot", "lwrist"):
                if name in ch:
                    ch[name] = tuple(v * 1.06 for v in ch[name])
            if "left" in ch:
                ch["left"] = _add(ch["left"], (0, 0, .015))
        keys.append(K(f, "hit" if f == impact_frame else "cr", **ch))
        last = signature
    recovery = frames - impact_frame
    return Act(clip.name, frames, keys, weapon=weapon, layer="full", impact=impact_frame,
               interrupt=impact_frame + round(.6 * recovery), events={"impact": impact_frame}, deck_clamp=True)


def all_acts():
    casts = {SLAM.name: SLAM, NOVA.name: NOVA}
    for clip in LEGACY_CASTS:
        short = clip.name[len("m10-cast-"):]
        if clip.name in casts:
            continue
        impact, curl_free, curl_gun = LEGACY_CAST_TUNING[short]
        casts[clip.name] = convert_legacy(clip, impact, curl_free, curl_gun)
    # Keep the existing action durations at the nearest 60 Hz frame. The impact
    # beats retain their timing; distribute the remaining time over the recovery.
    for name, end in ((SLAM.name, 53), (NOVA.name, 42)):
        act = casts[name]
        def recut(frame):
            if frame <= act.impact:
                return frame
            return act.impact + round((frame - act.impact) * (end - act.impact) / (act.frames - act.impact))
        casts[name] = replace(act, frames=end, keys=[(recut(f), m, v) for f, m, v in act.keys],
                              interrupt=recut(act.interrupt), events={k: recut(f) for k, f in act.events.items()})

    rifles = [hit_light("m10-hit-rifle-" + side, ribs, spine, head, gun, cant)
              for side, ribs, spine, head, gun, cant in (
                  ("front", (-.19, .11, .065), (-.055, .03, 0), (-.12, -.055, .03), (-.035, .035, -.020), .10),
                  ("back", (.17, -.035, 0), (.05, 0, 0), (.11, -.02, 0), (.024, 0, -.014), -.03),
                  ("left", (0, .14, .17), (0, .03, .04), (0, .02, -.10), (0, -.025, 0), -.12),
                  ("right", (0, -.14, -.17), (0, -.03, -.04), (0, -.02, .10), (0, .025, 0), .12))]
    overdrives = [replace(casts["m10-cast-" + ability], name="m10-overdrive-" + element)
                  for element, ability in (("kinetic", "railbreaker"), ("cryo", "whiteout"),
                                           ("fire", "meltdown"), ("arc", "overclock"))]
    return [ready(w) for w in WEAPON_IDS] + FIRE + RELOADS + [SWITCH] + HITS + rifles + DEATHS + list(casts.values()) + overdrives


# ---------------------------------------------------------------------------
# Evaluation
# ---------------------------------------------------------------------------
def _vadd(a, b, w=1.0):
    if isinstance(a, tuple):
        return tuple(x + y * w for x, y in zip(a, b))
    return a + b * w


def _vscale(a, s):
    return tuple(x * s for x in a) if isinstance(a, tuple) else a * s


def _vsub(a, b):
    return tuple(x - y for x, y in zip(a, b)) if isinstance(a, tuple) else a - b


def _zero(v):
    return tuple(0.0 for _ in v) if isinstance(v, tuple) else 0.0


def _tangent(keys, i, side):
    frame, mode, value = keys[i]
    n = len(keys)

    def chord(j0, j1):
        return _vscale(_vsub(keys[j1][2], keys[j0][2]), 1.0 / (keys[j1][0] - keys[j0][0]))

    if mode == "ease":
        return _zero(value)
    if mode == "hit":
        return chord(i - 1, i) if side == "in" and i > 0 else _zero(value)
    if mode == "go":
        return chord(i, i + 1) if side == "out" and i < n - 1 else _zero(value)
    if mode == "lin":
        if side == "in" and i > 0:
            return chord(i - 1, i)
        if side == "out" and i < n - 1:
            return chord(i, i + 1)
        return _zero(value)
    if 0 < i < n - 1:
        return chord(i - 1, i + 1)
    return _zero(value)


def hermite(keys, frame):
    if not keys:
        return None
    if frame <= keys[0][0]:
        return keys[0][2]
    if frame >= keys[-1][0]:
        return keys[-1][2]
    i = max(j for j in range(len(keys) - 1) if keys[j][0] <= frame)
    f0, _, v0 = keys[i]
    f1, _, v1 = keys[i + 1]
    h = f1 - f0
    u = (frame - f0) / h
    m0 = _tangent(keys, i, "out")
    m1 = _tangent(keys, i + 1, "in")
    h00, h10, h01, h11 = 2*u**3 - 3*u**2 + 1, u**3 - 2*u**2 + u, -2*u**3 + 3*u**2, u**3 - u**2
    if isinstance(v0, tuple):
        return tuple(h00*a + h10*h*ma + h01*b + h11*h*mb for a, ma, b, mb in zip(v0, m0, v1, m1))
    return h00*v0 + h10*h*m0 + h01*v1 + h11*h*m1


class ActionAuthor:
    BODY = ["hips", "spine", "ribs", "neck", "head", "shoulder.L", "shoulder.R"]
    LEGS = ["thigh.L", "shin.L", "ankle.L", "foot.L", "thigh.R", "shin.R", "ankle.R", "foot.R"]
    FINGERS = [f"{f}.{k}.{s}" for s in "LR" for f in ("finger_index", "finger_middle", "finger_ring",
                                                      "finger_pinky", "thumb") for k in ("01", "02", "03")]
    ARM = {s: [f"upper_arm.{s}", f"forearm.{s}", f"hand.{s}"] for s in "LR"}

    def __init__(self, armature, report=False):
        self.arm = armature
        self.scene = bpy.context.scene
        self.scene.render.fps = FPS
        self.mw = armature.matrix_world.copy()
        self.mw_inv = self.mw.inverted()
        self.meshes = [o for o in self.scene.objects if o.type == "MESH"]
        self.body_mesh = bpy.data.objects.get("k10-body")
        # Same calibration as the reviewed legacy author (anchor metres).
        self.weapon = None
        self.legacy_ready = {}
        self.load_ready("shotgun")
        ev = self.body_mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
        mesh = ev.to_mesh()
        points = [ev.matrix_world @ v.co for v in mesh.vertices]
        heights = [p.z for p in points]
        self.unit = (max(heights) - min(heights)) / 2.05
        # Boot toes rotate about the deck on kneels. Do not ground the hidden
        # under-sole geometry that locomotion also excludes from its contacts.
        self.sole = {}
        self.surface_indices = np.flatnonzero(np.asarray(heights) >= -.03).astype(np.int32)
        group_names = {g.index: g.name for g in self.body_mesh.vertex_groups}
        self.body_indices = np.asarray([i for i in self.surface_indices.tolist() if mesh.vertices[i].groups and
                             not group_names[max(mesh.vertices[i].groups, key=lambda g: g.weight).group]
                             .startswith(("hand", "finger", "thumb", "upper_arm", "forearm"))], dtype=np.int32)
        for side in "LR":
            group = self.body_mesh.vertex_groups[f"foot.{side}"].index
            ankle_inverse = self.ankle_rest[side].inverted()
            self.sole[side] = [ankle_inverse @ points[i] for i in self.surface_indices.tolist()
                               if any(g.group == group and g.weight > .5 for g in mesh.vertices[i].groups)]
        ev.to_mesh_clear()
        pelvis = self.world("hips").translation
        # The authored waypoints use a 9.1 cm datum below the actual sole plane.
        self.deck = .091
        self.anchor = Vector((pelvis.x, pelvis.y, -self.deck * self.unit))
        self.report_mode = report
        self.extras = {}
        self.reach = {}
        self.clearance = {}
        self.weapon_surfaces = self.load_weapon_surfaces() if report else {}
        self.set_mesh_visibility(False)
        print(f"M10_ACT unit={self.unit:.4f} deck={self.deck:.4f}", flush=True)

    # -- basic pose helpers ------------------------------------------------
    def set_mesh_visibility(self, visible):
        for obj in self.meshes:
            obj.hide_viewport = not visible
        bpy.context.view_layer.update()

    def capture_legacy(self, upper):
        actions = {a.name: a for a in bpy.data.actions}
        self.arm.animation_data_clear()
        for bone in self.arm.pose.bones:
            bone.rotation_mode = "QUATERNION"
            bone.matrix_basis.identity()
        self.arm.animation_data_create()
        self.arm.animation_data.action = actions["stand"]
        self.scene.frame_set(0)
        bpy.context.view_layer.update()
        pose = {b.name: b.matrix_basis.copy() for b in self.arm.pose.bones}
        self.arm.animation_data.action = actions[upper]
        self.scene.frame_set(0)
        bpy.context.view_layer.update()
        ribs = self.arm.pose.bones["ribs"]
        for bone in [ribs, *ribs.children_recursive]:
            pose[bone.name] = bone.matrix_basis.copy()
        self.arm.animation_data.action = None
        return pose

    def load_ready(self, weapon):
        if self.weapon == weapon:
            return
        if weapon not in self.legacy_ready:
            self.legacy_ready[weapon] = self.capture_legacy(LEGACY_UPPER[weapon])
        self.ready = self.legacy_ready[weapon]
        self.weapon = weapon
        self.restore()
        hand_r, hand_l, tag = self.world("hand.R"), self.world("hand.L"), self.world("tag_weapon")
        self.hand_to_socket = hand_r.inverted() @ tag
        self.socket_to_hand = self.hand_to_socket.inverted()
        self.grip_rotation = tag.to_quaternion().inverted() @ hand_l.to_quaternion()
        self.hand_l_rest = hand_l.to_quaternion()
        self.arm_reach = {}
        for side, names in self.ARM.items():
            upper, elbow, hand = (self.world(name).translation for name in names)
            self.arm_reach[side] = .963 * ((elbow - upper).length + (hand - elbow).length)
        self.ankle_rest = {s: self.world(f"ankle.{s}").copy() for s in "LR"}
        self.shin_tip, self.tip_local = {}, {}
        for side in "LR":
            ankle = self.arm.pose.bones[f"ankle.{side}"].matrix
            tail = self.arm.pose.bones[f"shin.{side}"].tail.copy()
            self.shin_tip[side] = tail
            self.tip_local[side] = ankle.to_3x3().inverted() @ (tail - ankle.translation)
        self.finger_ref = {}
        self.closed_fingers = {}
        hand_rest = self.arm.data.bones["hand.L"].matrix_local.to_quaternion()
        for name in self.FINGERS:
            q = self.ready[name].to_quaternion()
            axis, angle = q.to_axis_angle()
            self.finger_ref[name] = (axis.copy(), angle)
        # Each retained finger has a different local roll. Construct the fist
        # in palm space and convert the result back to each joint's own basis.
        for finger in ("index", "middle", "ring", "pinky"):
            parent_goal = Quaternion()
            for phalanx, flexion in enumerate((62, 138, 202), start=1):
                name = f"finger_{finger}.{phalanx:02}.L"
                bone = self.arm.data.bones[name]
                bind = hand_rest.inverted() @ bone.matrix_local.to_quaternion()
                radians = math.radians(flexion)
                forward = Vector((0, math.cos(radians), -math.sin(radians)))
                goal = (bind @ Vector((0, 1, 0))).rotation_difference(forward) @ bind
                local_bind = bone.parent.matrix_local.to_quaternion().inverted() @ bone.matrix_local.to_quaternion()
                self.closed_fingers[name] = local_bind.inverted() @ parent_goal.inverted() @ goal
                parent_goal = goal

    def restore(self):
        for bone in self.arm.pose.bones:
            bone.rotation_mode = "QUATERNION"
            bone.matrix_basis = self.ready[bone.name].copy()
        bpy.context.view_layer.update()

    def world(self, name):
        return self.mw @ self.arm.pose.bones[name].matrix

    def position(self, metres):
        return self.anchor + Vector(metres) * self.unit

    def metres(self, point):
        return (Vector(point) - self.anchor) / self.unit

    @staticmethod
    def delta_rotation(angles):
        pitch, yaw, roll = angles
        return (Quaternion((0, 0, 1), yaw) @ Quaternion((0, 1, 0), pitch) @ Quaternion((1, 0, 0), roll))

    def rotate(self, name, angles):
        if not any(angles):
            return
        bone = self.arm.pose.bones[name]
        world = self.world(name)
        q = self.delta_rotation(angles) @ world.to_quaternion()
        bone.matrix = self.mw_inv @ Matrix.LocRotScale(world.translation, q, world.to_scale())
        bpy.context.view_layer.update()

    def translate(self, name, metres):
        if not any(metres):
            return
        bone = self.arm.pose.bones[name]
        world = self.world(name)
        world.translation += Vector(metres) * self.unit
        bone.matrix = self.mw_inv @ world
        bpy.context.view_layer.update()

    def mesh_low(self, indices):
        dg = bpy.context.evaluated_depsgraph_get()
        ev = self.body_mesh.evaluated_get(dg)
        me = ev.to_mesh()
        co = np.empty((len(me.vertices), 3), dtype=np.float32)
        me.vertices.foreach_get("co", co.ravel())
        m = self.body_mesh.matrix_world
        r0, r1, r2, t = m[2][0], m[2][1], m[2][2], m[2][3]
        low = float((r0 * co[:, 0] + r1 * co[:, 1] + r2 * co[:, 2])[indices].min()) + t
        ev.to_mesh_clear()
        return low

    # -- gun / socket geometry ------------------------------------------------
    def gun_base_matrix(self, weapon):
        pos, rot = READY_GUN[weapon]
        base = Matrix(((0, 0, 1), (1, 0, 0), (0, 1, 0)))  # columns: local X->+Y, Y->+Z, Z->+X
        q = self.delta_rotation(rot) @ base.to_quaternion()
        return Matrix.LocRotScale(self.position(pos), q, Vector((1, 1, 1)))

    def support_local(self, weapon, fore=0.0):
        if weapon == "pistol" and weapon not in SUPPORT_WRIST:
            x, y, z = PISTOL_CUP
            return Vector((x, y, z + fore)) * self.unit
        wrist = SUPPORT_WRIST.get(weapon, (.08, -.04, .30))
        s = FIT[weapon]["scale"]
        return Vector((wrist[0] * s, wrist[1] * s, wrist[2] * s + fore)) * self.unit

    # -- channels -------------------------------------------------------------------
    def neutral(self, act, name):
        if name in ("carry", "aim", "curl_r", "stance"):
            return 1.0
        if name == "sik":
            return WEAPON_SIK[act.weapon]
        if name == "curl_l":
            return GRIP_CURL[act.weapon]
        if name in SCAL:
            return 0.0
        if name == "rhand":
            return tuple(self.hand_ready_m)
        if name == "lgun":
            return tuple(self.support_local(act.weapon) / self.unit)
        return (0.0, 0.0, 0.0)

    def ready_channels(self, act):
        self.load_ready(act.weapon)
        wrist = self.gun_base_matrix(act.weapon) @ self.socket_to_hand
        self.hand_ready_m = self.metres(wrist.translation)
        return {name: None if name == "left" else self.neutral(act, name) for name in VEC + SCAL}

    def channel_keys(self, act):
        table = {}
        for name in VEC + SCAL:
            keys = []
            for frame, mode, values in act.keys:
                if name in values and values[name] is not None:
                    v = values[name]
                    if v == "ready":
                        v = self.neutral(act, name)
                    keys.append((frame, mode, tuple(float(x) for x in v) if isinstance(v, tuple) else float(v)))
            keys.sort(key=lambda k: k[0])
            if name == "left":
                table[name] = keys
                continue
            neutral = self.neutral(act, name)
            if not keys or keys[0][0] > 0:
                keys.insert(0, (0, "ease", neutral))
            if keys[-1][0] < act.frames:
                keys.append((act.frames, "ease", keys[-1][2] if act.hold_end else neutral))
            table[name] = keys
        return table

    def sample(self, table, frame):
        values = {name: hermite(keys, frame) for name, keys in table.items()}
        for name in ("sik", "aim", "carry", "lcarry", "lgun_w", "stance"):
            values[name] = min(1.0, max(0.0, values[name]))
        return values

    # -- phase 1: body and legs -------------------------------------------------------
    def apply_body(self, act, v):
        self.restore()
        stance = READY_BODY[act.weapon]
        w = v["stance"]

        def get(name):
            base = stance.get(name, (0, 0, 0))
            return tuple(b * w + x for b, x in zip(base, v[name]))
        self.translate("hips", get("pelvis"))
        self.rotate("hips", get("hips_rot"))
        self.rotate("spine", get("spine"))
        self.rotate("ribs", get("ribs"))
        self.rotate("neck", get("neck"))
        self.rotate("head", get("head"))
        self.translate("shoulder.R", get("sho_r"))
        self.rotate("shoulder.R", get("sho_r_rot"))
        self.rotate("shoulder.L", get("sho_l_rot"))
        return get

    def add_leg_controls(self):
        self.controls = {}
        for side, sign in [("L", 1), ("R", -1)]:
            ankle = bpy.data.objects.new(f"m10a_ankle_{side}", None)
            self.scene.collection.objects.link(ankle)
            ankle.rotation_mode = "QUATERNION"
            ankle.matrix_world = self.ankle_rest[side]
            tip = bpy.data.objects.new(f"m10a_tip_{side}", None)
            self.scene.collection.objects.link(tip)
            tip.parent = ankle
            tip.matrix_parent_inverse = Matrix.Identity(4)
            tip.location = self.ankle_rest[side].inverted() @ (self.mw @ self.shin_tip[side])
            knee = bpy.data.objects.new(f"m10a_knee_{side}", None)
            self.scene.collection.objects.link(knee)
            ik = self.arm.pose.bones[f"shin.{side}"].constraints.new("IK")
            ik.name = "m10_leg_IK"
            ik.pole_angle = -math.pi / 2
            ik.target = tip
            ik.pole_target = knee
            ik.chain_count = 2
            ik.use_tail = True
            ik.use_stretch = False
            foot = self.arm.pose.bones[f"ankle.{side}"].constraints.new("COPY_TRANSFORMS")
            foot.target = ankle
            foot.owner_space = foot.target_space = "WORLD"
            self.controls[f"ankle_{side}"] = ankle
            self.controls[f"tip_{side}"] = tip
            self.controls[f"knee_{side}"] = knee

    def key_legs(self, frame, get):
        for side in "LR":
            s = side.lower()
            rest = self.ankle_rest[side]
            q = self.delta_rotation(get(f"{s}foot_rot")) @ rest.to_quaternion()
            loc = rest.translation + Vector(get(f"{s}foot")) * self.unit
            ankle = self.controls[f"ankle_{side}"]
            transform = Matrix.LocRotScale(loc, q, rest.to_scale())
            if any(get(f"{s}foot_rot")) or get(f"{s}foot")[2] < 0:
                row = transform[2]
                low = min(row.x * p.x + row.y * p.y + row.z * p.z + row.w for p in self.sole[side])
                transform[2][3] += max(0., -low)
            ankle.matrix_world = transform
            knee = self.controls[f"knee_{side}"]
            knee.location = self.position(_add(KNEE_DEFAULT[side], get(f"{s}knee")))
            ankle.keyframe_insert("location", frame=frame)
            ankle.keyframe_insert("rotation_quaternion", frame=frame)
            knee.keyframe_insert("location", frame=frame)

    # -- phase 2: analytic arms ---------------------------------------------------------
    @staticmethod
    def frame_of(u, n):
        x = u.normalized()
        z = (n - x * n.dot(x)).normalized()
        y = z.cross(x)
        m = Matrix.Identity(3)
        m.col[0], m.col[1], m.col[2] = x, y, z
        return m

    def set_world(self, name, world, parent_world):
        pb = self.arm.pose.bones[name]
        rest = pb.bone.matrix_local
        prest = pb.parent.bone.matrix_local
        pose = self.mw_inv @ world
        parent = self.mw_inv @ parent_world
        pb.matrix_basis = (prest.inverted() @ rest).inverted() @ parent.inverted() @ pose

    def solve_arm(self, side, target, rotation, pole):
        up, fo, ha = self.ARM[side]
        U, Fm, H = self.world(up), self.world(fo), self.world(ha)
        S, E0, W0 = U.translation, Fm.translation, H.translation
        a, b = (E0 - S).length, (W0 - E0).length
        d = target - S
        c = d.length
        ratio = c / (a + b)
        cc = min(max(c, abs(a - b) + 1e-4), .975 * (a + b))
        dn = d.normalized()
        W = S + dn * cc
        p = pole - S
        p = p - dn * p.dot(dn)
        un = p.normalized()
        cos_a = (a * a + cc * cc - b * b) / (2 * a * cc)
        sin_a = math.sqrt(max(0.0, 1 - cos_a * cos_a))
        E = S + (dn * cos_a + un * sin_a) * a
        n0 = (E0 - S).cross(W0 - E0)
        n = (E - S).cross(W - E)
        Ru = self.frame_of(E - S, n) @ self.frame_of(E0 - S, n0).transposed()
        Rf = self.frame_of(W - E, n) @ self.frame_of(W0 - E0, n0).transposed()
        one = Vector((1, 1, 1))
        U_new = Matrix.LocRotScale(S, (Ru @ U.to_3x3().normalized()).to_quaternion(), one)
        F_new = Matrix.LocRotScale(E, (Rf @ Fm.to_3x3().normalized()).to_quaternion(), one)
        H_new = Matrix.LocRotScale(W, rotation, one)
        shoulder = self.world(self.arm.pose.bones[up].parent.name)
        self.set_world(up, U_new, shoulder)
        self.set_world(fo, F_new, U_new)
        self.set_world(ha, H_new, F_new)
        return ratio, H_new

    def gun_world(self, act, v, ribs_now, ribs_ready):
        g0 = self.gun_base_matrix(act.weapon)
        w = v["stance"]
        stance = READY_BODY[act.weapon]
        d = Vector(v["gun"]) + Vector(stance.get("gun", (0, 0, 0))) * w
        d += Vector(v["rhand"]) - self.hand_ready_m
        g = Matrix.Translation(d * self.unit) @ g0
        pivot = (g @ self.socket_to_hand).translation
        rot = self.delta_rotation(_add(v["gun_rot"], tuple(x * w for x in stance.get("gun_rot", (0, 0, 0)))))
        g = Matrix.Translation(pivot) @ rot.to_matrix().to_4x4() @ Matrix.Translation(-pivot) @ g
        g = g @ Quaternion((0, 0, 1), -v["cant"]).to_matrix().to_4x4()
        carried = ribs_now @ ribs_ready.inverted() @ g
        c = v["carry"]
        pos = g.translation.lerp(carried.translation, c)
        q = g.to_quaternion().slerp(carried.to_quaternion(), c)
        return Matrix.LocRotScale(pos, q, Vector((1, 1, 1))), ribs_now @ ribs_ready.inverted()

    def pose_arms(self, act, v, ribs_ready):
        for name in self.ARM["L"] + self.ARM["R"] + self.FINGERS:
            self.arm.pose.bones[name].matrix_basis = self.ready[name].copy()
        bpy.context.view_layer.update()
        ribs_now = self.world("ribs")
        gun, carry = self.gun_world(act, v, ribs_now, ribs_ready)
        # Aim the rigid prop inside both arms’ workspaces before solving either
        # wrist. During release the free arm stops steering the receiver.
        grip = self.support_local(act.weapon, v["fore"])
        for _ in range(3):
            for side, local, influence in (("R", self.socket_to_hand.translation, 1.),
                                           ("L", grip, v["sik"])):
                shoulder = self.world(f"upper_arm.{side}").translation
                towards = gun @ local - shoulder
                limit = self.arm_reach[side]
                if towards.length > limit:
                    gun.translation -= towards.normalized() * (towards.length - limit) * influence
        hand_target = gun @ self.socket_to_hand
        carry_rot = carry.to_quaternion()
        pole_r = self.world("upper_arm.R").translation + (carry_rot @ Vector(_add(DEFAULT_POLE["R"], v["rpole"]))) * self.unit
        ratio_r, hand_r = self.solve_arm("R", hand_target.translation, hand_target.to_quaternion(), pole_r)
        socket = hand_r @ self.hand_to_socket
        sq = socket.to_quaternion()
        grip_pos = socket @ self.support_local(act.weapon, v["fore"] * (1 if act.weapon != "pistol" else 0))
        grip_rot = sq @ self.grip_rotation
        lw = self.delta_rotation(v["lwrist"])
        if v["left"] is not None:
            free = self.position(v["left"])
            free = free.lerp(carry @ free, v["lcarry"])
            free_rot = lw @ self.hand_l_rest
            if v["knuckles"] > 0:
                # The knuckle row lies along hand-local +Y; present that row
                # to the deck and turn the curled fingers back toward the body.
                down = Matrix(((0, 0, 1), (-1, 0, 0), (0, -1, 0))).to_quaternion()
                free_rot = free_rot.slerp(down, min(1., v["knuckles"]))
        else:
            free, free_rot = grip_pos.copy(), grip_rot.copy()
        rel = socket @ (Vector(v["lgun"]) * self.unit)
        rel_rot = lw @ grip_rot
        free = free.lerp(rel, v["lgun_w"])
        free_rot = free_rot.slerp(rel_rot, v["lgun_w"])
        # Bring free gestures inside the elbow's range before blending to the
        # grip. Blending unreachable endpoints can straighten a partially
        # released elbow even when the grip itself is within easy reach.
        shoulder_l = self.world("upper_arm.L").translation
        for point in (free, grip_pos):
            offset = point - shoulder_l
            if offset.length > self.arm_reach["L"]:
                point[:] = shoulder_l + offset.normalized() * self.arm_reach["L"]
        target = free.lerp(grip_pos, v["sik"])
        target_rot = free_rot.slerp(grip_rot, v["sik"])
        pole_l = self.world("upper_arm.L").translation + (carry_rot @ Vector(_add(DEFAULT_POLE["L"], v["lpole"]))) * self.unit
        ratio_l, _ = self.solve_arm("L", target, target_rot, pole_l)
        for name in self.FINGERS:
            axis, angle = self.finger_ref[name]
            k = v["curl_l"] if name.endswith(".L") else v["curl_r"]
            base = self.ready[name]
            curled = Quaternion(axis, angle * k)
            if name in self.closed_fingers:
                close = min(1., max(0., (k - 1.) / .7))
                curled = curled.slerp(self.closed_fingers[name], close)
            self.arm.pose.bones[name].matrix_basis = Matrix.LocRotScale(
                base.to_translation(), curled, base.to_scale())
        return ratio_r, ratio_l

    # -- clip ------------------------------------------------------------------------------
    def author(self, act):
        neutral_values = self.ready_channels(act)
        table = self.channel_keys(act)
        n = act.frames
        self.arm.animation_data_create()
        self.arm.animation_data.action = None
        self.restore()
        action = common.new_action(self.arm, act.name, n / FPS, FPS)
        self.scene.frame_start = 0
        self.scene.frame_end = n
        # Ready ribs for weapon carry: the stance with zero clip deltas.
        self.apply_body(act, neutral_values)
        ribs_ready = self.world("ribs").copy()
        # Phase 1: body + leg controls, Blender IK legs, bake.
        self.add_leg_controls()
        samples = []
        for frame in range(n + 1):
            v = self.sample(table, frame)
            samples.append(v)
            self.scene.frame_set(frame)
            get = self.apply_body(act, v)
            for name in self.BODY:
                bone = self.arm.pose.bones[name]
                bone.keyframe_insert("location", frame=frame, group=name)
                bone.keyframe_insert("rotation_quaternion", frame=frame, group=name)
            self.key_legs(frame, get)
        bpy.ops.object.select_all(action="DESELECT")
        self.arm.select_set(True)
        bpy.context.view_layer.objects.active = self.arm
        bpy.ops.object.mode_set(mode="POSE")
        for bone in self.arm.pose.bones:
            bone.select = bone.name in self.BODY or bone.name in self.LEGS
        bpy.ops.nla.bake(frame_start=0, frame_end=n, step=1, only_selected=True, visual_keying=True,
                         clear_constraints=True, clear_parents=False, use_current_action=True,
                         clean_curves=False, bake_types={"POSE"})
        bpy.ops.object.mode_set(mode="OBJECT")
        for obj in self.controls.values():
            bpy.data.objects.remove(obj, do_unlink=True)
        self.controls = {}
        gap = self.pin_ankles(n)
        if act.deck_clamp:
            # Final shoulder heights must be known before solving for deck and
            # pouch contacts. Otherwise grounding the knees also lifts the fist.
            self.clamp_deck(act, n, self.body_indices)
        # Phase 2: arms against the weapon, fingers.
        worst = [0.0, 0.0, 0.0]
        previous = {}
        for frame in range(n + 1):
            self.scene.frame_set(frame)
            v = samples[frame]
            ratio_r, ratio_l = self.pose_arms(act, v, ribs_ready)
            worst = [max(worst[0], ratio_r), max(worst[1], ratio_l if v["sik"] > .5 else 0), max(worst[2], ratio_l)]
            bpy.context.view_layer.update()
            for name in self.ARM["L"] + self.ARM["R"] + self.FINGERS:
                pb = self.arm.pose.bones[name]
                q = pb.rotation_quaternion
                if name in previous and previous[name].dot(q) < 0:
                    pb.rotation_quaternion = -q
                previous[name] = pb.rotation_quaternion.copy()
                pb.keyframe_insert("location", frame=frame, group=name)
                pb.keyframe_insert("rotation_quaternion", frame=frame, group=name)
        self.reach[act.name] = worst
        if act.deck_clamp:
            self.clamp_deck(act, n, self.surface_indices)
        if self.report_mode and act.name.startswith(("m10-ready-", "m10-fire-")):
            self.clearance[act.name] = self.helmet_contacts(act)
        self.arm.animation_data.action = None
        self.restore()
        self.extras[act.name] = self.clip_extras(act, table)
        print(f"M10_ACT {act.name} frames={n} weapon={act.weapon} layer={act.layer} reachR={worst[0]:.3f} "
              f"reachSupport={worst[1]:.3f} reachL={worst[2]:.3f} ankleGap={gap:.1e}", flush=True)
        return action

    def plant_legs(self, frame):
        """Refit both articulated shins to the independent, already grounded boots."""
        for side in "LR":
            thigh = self.arm.pose.bones[f"thigh.{side}"]
            shin = self.arm.pose.bones[f"shin.{side}"]
            ankle = self.arm.pose.bones[f"ankle.{side}"].matrix
            target = ankle @ self.tip_local[side]
            hip, knee, toe = thigh.head.copy(), shin.head.copy(), shin.tail.copy()
            upper, lower = knee - hip, toe - knee
            axis = target - hip
            a, b = upper.length, lower.length
            span = min(max(axis.length, abs(a - b) + 1e-5), a + b - 1e-5)
            axis.normalize()
            pole = (upper - axis * upper.dot(axis)).normalized()
            along = (span * span + a * a - b * b) / (2 * span)
            new_knee = hip + axis * along + pole * math.sqrt(max(0., a * a - along * along))
            desired = hip + axis * span
            thigh_pose, shin_pose = thigh.matrix.copy(), shin.matrix.copy()
            for bone, pose, source, goal, origin in (
                    (thigh, thigh_pose, upper, new_knee - hip, hip),
                    (shin, shin_pose, lower, desired - new_knee, new_knee)):
                q = source.rotation_difference(goal) @ pose.to_quaternion()
                bone.matrix = Matrix.LocRotScale(origin, q, pose.to_scale())
                bpy.context.view_layer.update()
                bone.keyframe_insert("rotation_quaternion", frame=frame, group=bone.name)

    def clamp_deck(self, act, n, indices):
        self.set_mesh_visibility(True)
        lifted = 0.0
        for frame in range(n + 1):
            self.scene.frame_set(frame)
            low = self.mesh_low(indices) / self.unit
            # The sole itself may sit a fraction of a millimetre below zero.
            if low < -.001:
                deficit = .002 - low
                self.translate("hips", (0, 0, deficit))
                self.arm.pose.bones["hips"].keyframe_insert("location", frame=frame, group="hips")
                self.plant_legs(frame)
                lifted = max(lifted, deficit)
        self.set_mesh_visibility(False)
        if lifted:
            print(f"M10_ACT {act.name} deck clamp lifted hips by up to {lifted:.3f} m", flush=True)

    def pin_ankles(self, n):
        for frame in range(n + 1):
            self.scene.frame_set(frame)
            for side in "LR":
                bone = self.arm.pose.bones[f"ankle.{side}"]
                matrix = bone.matrix.copy()
                matrix.translation = self.arm.pose.bones[f"shin.{side}"].tail - matrix.to_3x3() @ self.tip_local[side]
                bone.matrix = matrix
                bone.keyframe_insert("location", frame=frame, group=bone.name)
        gap = 0.0
        for frame in range(0, n + 1, 4):
            self.scene.frame_set(frame)
            for side in "LR":
                ankle = self.arm.pose.bones[f"ankle.{side}"].matrix
                tip = ankle.translation + ankle.to_3x3() @ self.tip_local[side]
                gap = max(gap, (self.arm.pose.bones[f"shin.{side}"].tail - tip).length)
        return gap

    # -- extras ------------------------------------------------------------------------------
    def clip_extras(self, act, table):
        sec = lambda f: round(f / FPS, 4)
        frames = list(range(0, act.frames, 2)) + [act.frames]
        curve = lambda name: [round(min(1, max(0, hermite(table[name], f))), 3) for f in frames]
        extras = {"m10Layer": act.layer, "m10Weapon": act.weapon, "m10Additive": act.additive,
                  "m10Events": {k: sec(f) for k, f in act.events.items()}}
        if act.loop:
            extras["m10Loop"] = True
        extras["m10AimWeight"] = curve("aim")
        extras["m10SupportIk"] = curve("sik")
        cant = [round(hermite(table["cant"], f), 3) for f in frames]
        if any(cant):
            extras["m10Cant"] = cant
        fore = [round(hermite(table["fore"], f), 4) for f in frames]
        if any(fore):
            extras["m10ForeEnd"] = fore
        if act.impact is not None:
            extras["m10ImpactSeconds"] = sec(act.impact)
        if act.interrupt is not None:
            extras["m10InterruptSeconds"] = sec(act.interrupt)
        if act.handoff is not None:
            extras["m10RagdollHandoff"] = sec(act.handoff)
        extras.update(act.extras)
        return extras

    def load_weapon_surfaces(self):
        surfaces = {}
        for weapon in WEAPON_IDS:
            existing = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=str(ROOT / f"public/assets/models/{weapon}.glb"))
            new = set(bpy.data.objects) - existing
            points, polygons = [], []
            scale, offset = FIT[weapon]["scale"], Vector(FIT[weapon]["offset"])
            for obj in new:
                if obj.type != "MESH":
                    continue
                start = len(points)
                for vertex in obj.data.vertices:
                    p = obj.matrix_world @ vertex.co
                    points.append((Vector((p.x, p.z, -p.y)) * scale + offset) * self.unit)
                polygons.extend(tuple(start + i for i in face.vertices) for face in obj.data.polygons)
            for obj in new:
                bpy.data.objects.remove(obj, do_unlink=True)
            surfaces[weapon] = BVHTree.FromPolygons(points, polygons)
        mesh = self.body_mesh
        head = mesh.vertex_groups["head"].index
        indices = [v.index for v in mesh.data.vertices if v.groups and
                   max(v.groups, key=lambda g: g.weight).group == head]
        local = {vertex: i for i, vertex in enumerate(indices)}
        self.helmet_vertices = indices
        self.helmet_faces = [tuple(local[i] for i in face.vertices) for face in mesh.data.polygons
                             if all(i in local for i in face.vertices)]
        return surfaces

    def helmet_contacts(self, act):
        self.set_mesh_visibility(True)
        weapon = self.weapon_surfaces[act.weapon]
        contacts = []
        for frame in range(act.frames + 1):
            self.scene.frame_set(frame)
            ev = self.body_mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
            mesh = ev.to_mesh()
            transform = self.world("tag_weapon").inverted() @ ev.matrix_world
            vertices = [transform @ mesh.vertices[i].co for i in self.helmet_vertices]
            helmet = BVHTree.FromPolygons(vertices, self.helmet_faces)
            if weapon.overlap(helmet):
                contacts.append(frame)
            ev.to_mesh_clear()
        self.set_mesh_visibility(False)
        return contacts


# ---------------------------------------------------------------------------
# GLB extras
# ---------------------------------------------------------------------------
CLIP_ALIASES = {"m10-reload": "m10-reload-mag", "m10-reload-shotgun": "m10-reload-shells",
                "m10-reload-rocket": "m10-reload-tube",
                **{f"m10-hit-{s}": f"m10-hit-light-{s}" for s in ("front", "back", "left", "right")}}


def write_extras(path, extras):
    doc, binary = common._read_glb(path)
    kept = []
    for animation in doc["animations"]:
        if animation["name"] in extras:
            animation["extras"] = {**animation.get("extras", {}), **extras[animation["name"]]}
        kept.append(animation)
    # Explicit family names and retained gameplay names share the same samples.
    kept += [dict(a, name=CLIP_ALIASES[a["name"]]) for a in kept if a["name"] in CLIP_ALIASES]
    doc["animations"] = kept
    metadata = json.dumps(doc, separators=(",", ":")).encode()
    metadata += b" " * (-len(metadata) % 4)
    binary = bytes(binary) + b"\0" * (-len(binary) % 4)
    glb = (struct.pack("<III", 0x46546C67, 2, 28 + len(metadata) + len(binary))
           + struct.pack("<II", len(metadata), 0x4E4F534A) + metadata
           + struct.pack("<II", len(binary), 0x004E4942) + binary)
    Path(path).write_bytes(glb)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=OUTPUT)
    parser.add_argument("--standard", action="store_true", help="Bake the standard action takes")
    parser.add_argument("--install", action="store_true", help="Merge the complete action and locomotion banks, compact and install")
    parser.add_argument("--clips", help="Comma-separated take names for a selective bake")
    parser.add_argument("--report", action="store_true", help="Check posed weapon meshes against the helmet at every ready and firing frame")
    parser.add_argument("--no-portraits", action="store_true")
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    args = parser.parse_args(argv)
    bpy.context.preferences.edit.keyframe_new_handle_type = "AUTO_CLAMPED"
    armature = common.import_existing(SOURCE)
    wanted = set(args.clips.split(",")) if args.clips else None
    if wanted:
        wanted.update(name for name, alias in CLIP_ALIASES.items() if alias in wanted)
    if args.standard:
        standard = {"m10-cast-seismic-slam", "m10-hit-front", "m10-reload", "m10-death"}
        wanted = standard if wanted is None else wanted & standard
    shared = args.out.resolve() == OUTPUT
    partial = wanted is not None or args.no_portraits
    if partial and (shared or args.install) and not OUTPUT.exists():
        # A first installation needs a complete bank to preserve the other takes.
        wanted, args.no_portraits, partial = None, False, False
    names = []
    portraits = [] if args.no_portraits else [c for c in PORTRAITS if wanted is None or c.name in wanted]
    if portraits:
        legacy = LegacyAuthor(armature)
        for clip in portraits:
            names.append(legacy.action(clip).name)
        legacy.restore()
    author = ActionAuthor(armature, report=args.report)
    for portrait_clip in portraits:
        author.extras[portrait_clip.name] = {"m10Layer": "full", "m10Additive": False, "m10Events": {},
                                           "m10AimWeight": [1.] * 4, "m10SupportIk": [1.] * 4}
    for act in all_acts():
        if wanted is not None and act.name not in wanted:
            continue
        names.append(author.author(act).name)
    if not names:
        parser.error("No action takes selected (m10-idle belongs to marine_locomotion.py)")
    args.out.parent.mkdir(parents=True, exist_ok=True)
    pending = args.out.with_suffix(".baking.glb")
    common.export_motion(armature, pending, names)
    write_extras(pending, author.extras)
    if partial and shared:
        common.replace_motion_clips(OUTPUT, pending)
        pending.unlink()
    else:
        pending.replace(args.out)
    if args.install:
        bank = args.out
        if partial and not shared:
            common.replace_motion_clips(OUTPUT, args.out)
            bank = OUTPUT
        subprocess.run(["node", str(Path(__file__).with_name("merge_marine.mjs")),
                        f"--actions={bank.resolve()}"], cwd=ROOT, check=True)
    print("M10_ACT reach (R, support, L):", flush=True)
    for name, (r, s, l) in author.reach.items():
        flag = "  <-- hyperextension" if max(r, s) > .97 else ""
        print(f"  {name:28s} R={r:.3f} support={s:.3f} L={l:.3f}{flag}", flush=True)
    for name, frames in author.clearance.items():
        print(f"M10_CLEAR {name}: helmet overlap frames {frames}", flush=True)


if __name__ == "__main__":
    main()
