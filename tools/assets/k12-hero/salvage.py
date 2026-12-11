"""V5 Salvage Marine geometry in K12 design metres (X right, Y forward, Z up). MIT.

Armor comes from authored sectional plates and conformed shells. Never remesh
these parts: a chamfer is a plane, not a smoothed corner. Keep kit hardware on
the harness/outer shoulder, clear of the shared inner arm and weapon corridor.
"""
import math
from mathutils import Vector as V

from body import Suit
import kit
import materials as M
from helmet import Helmet


class SalvageHelmet(Helmet):
    def skull(self):
        obj = super().skull()
        obj.data.materials[0] = M.get('ceramic')
        obj['k12Role'] = 'ceramic'
        return obj

    def build(self):
        self.skull()
        # A continuous shell rather than decorative rails. The brow flange
        # projects past a recessed lens and the lower collar wraps the nape.
        lens = [(-77, 3), (-57, -12), (-28, -23), (0, -25), (28, -23), (57, -12),
                (77, 3), (75, 15), (53, 24), (0, 26), (-53, 24), (-75, 15)]
        glass = kit.lens('salvage smoked faceplate', lens, self.front, self.bvh, .012,
                         count=64 if self.high else 26, rings=5 if self.high else 3, collection=self.col)
        self.add(glass, 'visor')
        seal = kit.surface_path(self.bvh, self.front, lens, .009, samples=64 if self.high else 26)
        self.add(kit.ribbon('salvage visor gasket', seal, .011, .008, collection=self.col), 'graphite')
        self.plate('salvage chamfered brow', [(-80,15),(-52,26),(0,28),(52,26),(80,15),
                   (80,25),(53,34),(23,38),(-23,38),(-53,34),(-80,25)],
                   standoff=.014, thickness=.010, crown=.0015, profile='plain', fil=2.5)
        self.plate('salvage brow lamp seat', [(-33,27),(33,27),(34,33),(-34,33)],
                   'gunmetal', standoff=.019, thickness=.004, crown=0, profile='plain', fil=1.5)
        self.plate('salvage cyan brow slit', [(-29,28.5),(29,28.5),(30,31.5),(-30,31.5)],
                   'glow', standoff=.023, thickness=.0025, crown=0, profile='plain', fil=1.)
        self.jaw(1)
        self.cheeks(1)
        self.ears(1)
        band = [(104,-27),(128,-32),(180,-37),(232,-32),(256,-27),(252,-11),
                (222,-13),(180,-18),(138,-13),(108,-11)]
        self.plate('salvage nape rim', band, 'gunmetal', standoff=.010,
                   thickness=.008, crown=.002, profile='lip', fil=3)
        self.plate('salvage rear data well', [(151,-6),(209,-6),(207,10),(153,10)],
                   'graphite', standoff=.013, thickness=.005, crown=.001, profile='plain', fil=3)
        self.plate('salvage rear data window', [(166,0),(194,0),(193,6),(167,6)],
                   'glow', standoff=.019, thickness=.0025, crown=0, profile='plain', fil=2)
        # Flush crown keys are confined to the nape instead of raised
        # parallel rails across the smooth dome.
        for side in (-1, 1):
            self.plate(f'salvage nape shell key {side}',
                       [(180+side*a,b) for a,b in [(28,25),(34,25),(32,13),(27,13)]],
                       'gunmetal', standoff=.0025, thickness=.002, crown=0,
                       profile='plain', fil=1.2)
        return self.parts


class Salvage(Suit):
    def box(self, name, centre, width, height, depth, cut, role, bone='ribs',
            normal=(0, -1, 0), up=(0, 0, 1), edge=.003, paint=False):
        w, h = width / 2, height / 2
        rim = [(-w + cut, -h), (w - cut, -h), (w, -h + cut), (w, h - cut),
               (w - cut, h), (-w + cut, h), (-w, h - cut), (-w, -h + cut)]
        obj = kit.prism(name, rim, depth, centre, normal, up, self.col)
        if edge:
            kit.bevel(obj, edge, 3 if self.high else 1, 25)
        if paint:
            obj['v5Paint'] = 1.
        return self.add(obj, role, bone)

    def turned(self, name, centre, profile, role, axis=(0, 0, 1), bone='ribs', sides=14):
        return self.add(kit.lathe(name, profile, centre, axis, sides * (2 if self.high else 1),
                                  collection=self.col), role, bone)

    def tube(self, name, path, radius, role, bone='ribs', *, smooth=0):
        points = kit.catmull(path, smooth) if smooth else path
        return self.add(kit.sweep(name, points, radius, 10 if self.high else 6,
                                  collection=self.col), role, bone)

    def torso_armour(self):
        super().torso_armour()
        # Fit the utility belt to the oval waist instead of floating a
        # circular ring ahead of the abdomen and behind the lumbar panel.
        belt = next(obj for obj in self.groups['body'] if obj.name.split('.')[0] == 'utility belt')
        belt.data.materials[0] = M.get('webbing')
        for vertex in belt.data.vertices:
            vertex.co.y = .004 + (vertex.co.y - .004) * .70
        buckle = next(obj for obj in self.groups['body'] if obj.name.split('.')[0] == 'belt buckle')
        for vertex in buckle.data.vertices:
            vertex.co.y -= .053

    def build_body(self):
        super().build_body()
        self.torso_plate('salvage lower cuirass', [(-51, 1.30), (-26, 1.275), (26, 1.275), (51, 1.30),
                         (65, 1.385), (43, 1.36), (21, 1.335), (-21, 1.335), (-43, 1.36), (-65, 1.385)],
                         'ceramic', 'ribs', standoff=.029, thickness=.013, crown=.003, fil=3)
        for i in (-1, 1):
            side = 'R' if i > 0 else 'L'
            # Rigid harness anchors pick up the fabric yoke without following
            # the swinging humerus or crossing the forearm/grip volume.
            self.torso_plate('harness webbing ' + side,
                             [(i*d, z) for d, z in [(38, 1.55), (54, 1.545), (57, 1.66), (38, 1.68)]],
                             'webbing', standoff=.027, thickness=.006, crown=.002, fil=2)
            self.torso_plate('harness lock ' + side,
                             [(i*d, z) for d, z in [(36, 1.593), (55, 1.585), (57, 1.624), (38, 1.633)]],
                             'steel', standoff=.037, thickness=.010, crown=.002, fil=2)
            self.torso_plate('salvage chest service stripe ' + side,
                             [(i*d, z) for d, z in [(26, 1.399), (47, 1.397), (45, 1.413), (25, 1.415)]],
                             'marking', standoff=.040, thickness=.002, crown=0, fil=1.5)

    def boot(self, side):
        foot, shin = 'foot.' + side, 'shin.' + side
        toe = self.j[foot]
        x, y = toe.x, toe.y - .05
        self.loft('boot pressure upper ' + side, [
            ((x,y+dy,z), rx, rz, {foot: 1}) for dy,z,rx,rz in
            [(-.174,.090,.061,.061),(-.143,.106,.075,.077),(-.081,.105,.086,.080),
             (-.002,.088,.084,.063),(.077,.071,.085,.042),(.143,.065,.076,.033),
             (.182,.059,.055,.025)]
        ], 'graphite', 20 if self.high else 12, forward=(0,0,1))
        instep = V((x, y+.037, .130))
        self.box('boot angular toe cap ' + side, instep, .155, .192, .045, .032,
                 'ceramic', foot, normal=(0,.35,.94), up=(0,1,0), edge=.010)
        self.box('boot toe bumper ' + side, (x,y+.153,.054), .139,.074,.060,.019,
                 'gunmetal', foot, normal=(0,1,0), edge=.006)
        self.box('boot heel bumper ' + side, (x,y-.158,.070), .137,.101,.054,.018,
                 'gunmetal', foot, edge=.006)
        self.box('boot lug sole ' + side, (x,y+.002,.025), .171,.361,.042,.044,
                 'rubber', foot, normal=(0,0,1), up=(0,1,0), edge=.006)
        for k, dy in enumerate((-.136, -.075, -.014, .047, .108)):
            self.box(f'boot tread cleat {side} {k}', (x,y+dy,.016), .175,.029,.026,.008,
                     'rubber', foot, normal=(0,0,-1), up=(0,1,0), edge=.003)
        self.loft('boot cuff ' + side, [
            ((x,y-.129,.126),.070,.072,{foot: 1}),
            ((x,y-.119,.184),.074,.070,{foot: .76, shin: .24}),
            ((x,y-.116,.224),.067,.067,{foot: .37, shin: .63}),
            ((x,y-.112,.258),.064,.065,{shin: 1}),
        ], 'webbing', 20 if self.high else 12)

    def arm(self, side):
        super().arm(side)
        upper, shoulder = 'upper_arm.' + side, 'shoulder.' + side
        a, b = self.j[upper], self.j['forearm.' + side]
        s = 1 if side == 'R' else -1
        self.loft('floating shoulder gasket ' + side, [
            (a + V((-s*.099, -.012, .012)), .069, .067, {'ribs': .85, shoulder: .15}),
            (a + V((-s*.040, -.009, .009)), .086, .083, {'ribs': .25, shoulder: .55, upper: .20}),
            (a + V((0, -.006, .004)), .099, .093, {shoulder: .56, upper: .44}),
            (a.lerp(b, .19), .091, .093, {upper: 1}),
            (a.lerp(b, .28), .079, .079, {upper: 1}),
        ], 'fabric', forward=(0, 1, 0))

    def leg(self, side):
        super().leg(side)
        self.hip_articulation(side)
        sh, ft = 'shin.' + side, 'foot.' + side
        b = self.j[sh]
        # Last shin ring projects inside the moving boot throat rather than
        # ending flush against the shin-weighted end cap.
        foot = self.j[ft]
        ankle = self.t[sh]
        self.loft('ankle bellows ' + side, [
            (b.lerp(ankle, .79), .060, .061, {sh: 1}),
            (b.lerp(ankle, .89), .067, .066, {sh: 1}),
            (ankle.lerp(foot, .06), .060, .064, {sh: .65, ft: .35}),
            (ankle.lerp(foot, .30) + V((0, 0, -.031)), .064, .062, {sh: .21, ft: .79}),
            (ankle.lerp(foot, .58) + V((0, 0, -.062)), .060, .058, {ft: 1}),
        ], 'fabric')

    def hip_articulation(self, side):
        th, sh = 'thigh.' + side, 'shin.' + side
        a, b = self.j[th], self.j[sh]
        s = 1 if side == 'R' else -1
        self.loft('hip articulation ' + side, [
            (a + V((-s*.020, 0, .108)), .073, .082, {'hips': 1}),
            (a + V((-s*.009, 0, .056)), .100, .101, {'hips': .79, th: .21}),
            (a, .122, .111, {'hips': .45, th: .55}),
            (a.lerp(b, .18), .126, .120, {th: 1}),
        ], 'fabric')

    def glove(self, side):
        start = len(self.groups['body'])
        super().glove(side)
        # Low-profile articulated grip pads. Preserve each joint and seam
        # overlap while narrowing the pads beside receivers and trigger guards.
        for obj in self.groups['body'][start:]:
            bone = obj.get('k12Bone')
            if bone is None and len(obj.vertex_groups) == 1:
                bone = obj.vertex_groups[0].name
            if not bone or not bone.startswith(('finger_', 'thumb.')):
                continue
            p = self.j[bone]
            axis = (self.t[bone] - p).normalized()
            distal = '.03.' in bone
            for vertex in obj.data.vertices:
                offset = vertex.co - p
                along = offset.dot(axis)
                radial = offset - axis * along
                vertex.co = p + .80 * radial + axis * (along * .88 if distal and along > 0 else along)

    def shoulders(self, rig):
        pigment = M.RIG_COLOUR[rig]
        for side, s in (('R', 1), ('L', -1)):
            a = self.j['upper_arm.' + side]
            shoulder = 'shoulder.' + side
            shield = side == 'L'
            ram = rig == 'breacher' and shield
            # Gain area behind and outboard of the clavicle. Leave the
            # receiver-facing inner lip in the old shoulder envelope.
            centre = a + V((s * (.080 if shield else .061), -.038 if shield else -.021, .051))
            normal = V((s * .76, -.11 if shield else -.065, .65)).normalized()
            p = kit.Planar(centre, normal, (0,0,1))
            w, h = (.161,.124) if ram else ((.147,.118) if shield else (.101,.092))

            def plate(name, points, role, lift, depth, *, scale=1., paint=False, edge=.004):
                outline = [(u * w * scale, v * h * scale) for u, v in points]
                obj = kit.prism(name, outline, depth, p.o + normal*lift, p.n, p.u, self.col)
                kit.bevel(obj, edge, 2 if self.high else 1, 27)
                for face in obj.data.polygons:
                    face.use_smooth = False
                if paint:
                    obj['v5Paint'] = 1.
                return self.add(obj, role, shoulder)

            cut = [(-.98,-.28),(-.58,-.90),(.34,-.99),(.98,-.60),(.88,.16),
                   (.47,.86),(-.54,.94),(-.92,.52)]
            plate(f'{rig} pauldron bed {side}', cut, 'gunmetal', .003, .064, scale=1.045)
            cap = plate(f'{rig} faceted pauldron cap {side}', cut, pigment if shield else 'ceramic',
                        .039, .035, paint=shield, edge=.012 if shield else .007)
            if shield:
                # The broad enameled plane owns the color read. A narrow
                # lower impact rib adds the second plane without hiding it.
                rim = [(-.71,-.32),(-.48,-.64),(.32,-.77),(.69,-.55),(.64,-.33),
                       (.31,-.48),(-.43,-.44),(-.61,-.23)]
                plate(f'{rig} shoulder strike rail', rim, 'gunmetal', .061, .016, edge=.0035)
                self.stamp(cap, '07', centre + normal*.60 + p.u*.044, .058, shoulder, 'marking')
            else:
                stripe = [(-.73,.11),(.65,-.19),(.76,.03),(-.73,.32)]
                plate(f'{rig} right shoulder stripe', stripe, pigment, .060, .013, paint=True, edge=.0025)
            self.limb_plate(f'{rig} shoulder lower lame {side}', 'arm ' + side, a,
                            self.j['forearm.' + side], side, [(-52,.081),(42,.08),
                            (49,.142),(21,.182),(-42,.17),(-64,.125)],
                            'ceramic', 'upper_arm.' + side, standoff=.024, crown=.002, radius=.10)

    def build_rig(self, rig):
        self.group = rig
        self.shoulders(rig)
        # Shared chassis is a recessed rail. Mounting tabs reach the dorsal
        # cuirass while the visible hardware remains independently shaped.
        self.box(f'{rig} harness spine', (0, -.170, 1.435), .278, .337, .063, .040, 'graphite')
        for s in (-1, 1):
            self.box(f'{rig} upper harness lug {s}', (s*.109, -.151, 1.589), .060, .086, .071, .018, 'steel')
        getattr(self, rig)(M.RIG_COLOUR[rig])
        self.group = 'body'

    def breacher(self, col):
        self.box('breacher load bearing frame', (0,-.224,1.477), .330,.308,.112,.054, 'gunmetal', edge=.010)
        self.box('breacher breach plate', (-.012,-.286,1.527), .278,.192,.053,.042,
                 'ceramic', edge=.008)
        self.box('breacher actuator track', (0,-.303,1.446), .104,.153,.064,.019,
                 'gunmetal', edge=.007)
        self.turned('breacher transverse hydraulic drum', (0,-.278,1.323),
                    [(0,-.165),(.040,-.165),(.049,-.139),(.049,.139),(.040,.165),(0,.165)],
                    'graphite', (1,0,0), sides=16)
        for side in (-1,1):
            x = side*.109
            self.ring(f'breacher drum journal {side}', V((side*.137,-.278,1.323)), (1,0,0),
                      .049,.029,'gunmetal','ribs')
            self.turned(f'breacher polished rod {side}', (x,-.270,1.418),
                        [(0,-.050),(.018,-.050),(.018,.064),(0,.064)], 'steel')
        self.box('breacher beacon bezel', (-.010,-.289,1.635), .178,.062,.060,.015,
                 'gunmetal', normal=(0,-.80,.60))
        self.box('breacher amber beacon', (-.010,-.322,1.651), .146,.040,.021,.010,
                 'amber_glow', normal=(0,-.80,.60))
        self.box('breacher ram charge slot', (0,-.340,1.455), .038,.086,.013,.008,'amber_glow')
        # Buckler lives on the OUTSIDE of the left forearm and ends above the
        # wrist. No muzzle-length extension into the support-hand envelope.
        a, b = self.j['forearm.L'], self.j['hand.L']
        self.limb_plate('breacher forearm shield backing', 'arm L', a, b, 'L',
                        [(-47,.052),(36,.047),(62,.093),(43,.181),(-28,.192),(-65,.122)],
                        'gunmetal', 'forearm.L', standoff=.035, thickness=.019, crown=.008, radius=.08)
        shoe = self.limb_plate('breacher forearm strike shoe', 'arm L', a, b, 'L',
                               [(-35,.063),(28,.059),(49,.096),(28,.17),(-21,.177),(-52,.121)],
                               col, 'forearm.L', standoff=.048, thickness=.012, crown=.006, radius=.08)
        shoe['v5Paint'] = 3.

    def cryo(self, col):
        for s in (-1, 1):
            x = s*.101
            self.turned(f'cryo vacuum dewar {s}', (x,-.247,1.456),
                        [(0,-.185),(.046,-.185),(.068,-.166),(.081,-.134),(.081,.115),
                         (.067,.151),(.039,.174),(0,.174)], col, sides=18)
            for k, z in enumerate((1.328, 1.549)):
                self.ring(f'cryo dewar clamp {s} {k}', V((x,-.247,z)), (0,0,1), .083,.029,
                          role='graphite', bone='ribs')
            self.turned(f'cryo valve {s}', (x,-.247,1.632),
                        [(0,-.011),(.028,-.011),(.028,.013),(.017,.020),(0,.020)], 'gunmetal')
            self.tube(f'cryo cage {s}', [(s*.030,-.315,1.276),(s*.145,-.321,1.275),
                      (s*.183,-.301,1.317),(s*.186,-.297,1.580),(s*.151,-.271,1.661),
                      (s*.064,-.238,1.661)], .014, 'gunmetal')
            self.tube(f'cryo cyan coolant loop {s}', [(s*.058,-.268,1.665),(x,-.256,1.691),
                      (s*.149,-.250,1.676),(s*.163,-.245,1.614)], .011, 'ice_glow', smooth=4)
        self.box('cryo frost manifold', (0,-.291,1.441), .046,.208,.059,.016,'graphite')
        for i in range(3):
            self.box(f'cryo manifold lamp {i}', (0,-.325,1.484-i*.037), .029,.017,.013,.004,'ice_glow')
        self.coolant_feed()

    def coolant_feed(self):
        """Terminate at the wrist, not inside the moving weapon receiver.

        MarineMotion measures the wholly hand.R-weighted vertices to recover
        the support-hand grip. Keep only the real terminal under that joint.
        """
        cuff = self.j['hand.R'] + V((.060, -.040, -.040))
        elbows = ('ribs', 'ribs', 'upper_arm.R', 'forearm.R', 'hand.R')
        anchors = [V((.097,-.250,1.650)), V((.216,-.211,1.623)),
                   self.j['upper_arm.R'] + V((.095,-.038,.017)),
                   self.j['forearm.R'] + V((.082,-.055,0)), cuff]
        steps, sides = (7, 10) if self.high else (4, 8)
        path = kit.catmull(anchors, steps)
        hose = self.add(kit.sweep('cryo insulated wrist feed', path, .013, sides,
                                  collection=self.col), 'rubber')
        groups = {name: hose.vertex_groups.new(name=name) for name in dict.fromkeys(elbows)}
        for row in range(len(path)):
            k = min(row // steps, len(anchors) - 2)
            t = row / steps - k
            ring = list(range(row*sides, (row+1)*sides))
            if t < 1:
                groups[elbows[k]].add(ring, 1-t, 'ADD')
            if t > 0:
                groups[elbows[k+1]].add(ring, t, 'ADD')
        axis = (self.j['hand.R'] - self.j['forearm.R']).normalized()
        self.turned('cryo cuff quick disconnect', cuff,
                    [(0,-.024),(.017,-.024),(.020,-.015),(.020,.010),(.014,.019),(0,.019)],
                    'steel', axis, 'hand.R', sides=10)

    def pyro(self, col):
        for s in (-1,1):
            x = s*.096
            self.turned(f'pyro armoured fuel canister {s}',(x,-.245,1.453),
                        [(0,-.157),(.048,-.157),(.071,-.135),(.080,-.110),(.080,.106),
                         (.065,.136),(.041,.153),(0,.153)], 'fuel', sides=16)
            self.ring(f'pyro canister restraint {s}', V((x,-.245,1.562)), (0,0,1),
                      .078,.027,'graphite','ribs')
            self.turned(f'pyro pressure valve {s}', (x,-.246,1.610),
                        [(0,-.015),(.025,-.015),(.029,.011),(.021,.028),(0,.028)],
                        'gunmetal', sides=12)
            self.box(f'pyro pressure indicator {s}', (x,-.256,1.638), .041,.023,.013,.006,
                     'fire_glow', normal=(0,-.66,.75))
            # The jacket leaves a wide band of orange on top. Heat exits lower
            # louvers canted back and up so the small gameplay camera sees them.
            n = V((s*.19,-1,.38)).normalized()
            c = V((x,-.299,1.359))
            self.box(f'pyro thermal cowl {s}', c, .150,.133,.079,.026,
                     'gunmetal', normal=n, edge=.007)
            self.box(f'pyro furnace cavity {s}', c+n*.040, .107,.090,.018,.016,
                     'fire_glow', normal=n)
            up = kit.Planar(c,n,(0,0,1)).u
            for k in range(4):
                self.box(f'pyro exhaust louver {s} {k}', c+n*.053+up*(-.032+k*.021),
                         .112,.009,.017,.003,'heat', normal=n, edge=.001)
        self.box('pyro canister separator', (0,-.295,1.445), .034,.233,.056,.010,'gunmetal')

    def arc(self, col):
        self.box('arc capacitor housing', (0,-.250,1.465), .309,.274,.120,.047,col, edge=.013)
        self.box('arc capacitor spine', (0,-.308,1.468), .058,.234,.043,.018,'gunmetal', edge=.006)
        for s in (-1,1):
            c = V((s*.124,-.299,1.463))
            axis = V((s*.10,-.1,1)).normalized()
            self.turned(f'arc capacitor pylon {s}', c,
                        [(0,-.109),(.034,-.109),(.041,-.095),(.028,-.080),(.028,.073),
                         (.040,.090),(.036,.105),(0,.105)],'gunmetal',axis,sides=12)
            radial = axis.cross(V((0,1,0))).normalized()
            tangent = axis.cross(radial).normalized()
            count = 66 if self.high else 28
            points = []
            for i in range(count+1):
                t = i/count
                a = t*4*math.tau
                points.append(c + axis*(-.073+.145*t) + .033*(radial*math.cos(a)+tangent*math.sin(a)))
            self.tube(f'arc copper winding {s}',points,.008,'copper')
            for end in (-1,1):
                z = 1.463
                path = [(s*.078,-.330,z+end*.092),
                        (s*.116,-.344,z+end*.126),
                        (s*.191,-.330,z+end*.110),
                        (s*.196,-.309,z+end*.057)]
                self.tube(f'arc side conduit {s} {end}', path, .013, 'arc_glow', smooth=4)
                self.turned(f'arc node socket {s} {end}', path[-1],
                            [(0,-.014),(.022,-.014),(.024,.005),(.019,.013),(0,.013)],
                            'gunmetal', (s*.59,-.76,end*.24), sides=10)
                self.turned(f'arc discharge node {s} {end}', path[-1],
                            [(0,.010),(.018,.010),(.018,.018),(.010,.026),(0,.026)],
                            'arc_glow', (s*.59,-.76,end*.24), sides=10)
        for i in range(3):
            self.box(f'arc capacitor status lamp {i}', (0,-.337,1.513-i*.028), .027,.013,.012,.004,'arc_glow')
