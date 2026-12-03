"""Opus roster construction kit: lofted anatomy, shingled shell plates, limbs. MIT.

Everything is authored in the retained skeleton's source frame (X forward,
Y lateral, Z up, skeleton units) at a reference pose of the native M10 motion,
then inverse-skinned into the contract bind pose (export.py). One opaque
material carries linear vertex albedo plus a nine-texel finish strip
(roughness/metallic and emission), so every rank is a single skinned draw.
`DETAIL` scales every ring and sample count; Low ranks are rebuilt with it.
"""
from math import tau

import numpy as np

DETAIL = [1.0]

# ----------------------------------------------------------------- palette
# Shared Brood vocabulary from the selected Matron exemplar: petrol ceramic,
# worn bronze margins, wine/amethyst flexion, warm ivory hard points, amber eyes.
PAL = {
    'petrol': '365e61', 'petrol_hi': '447171', 'petrol_lo': '2c4e52', 'deep': '1c353b',
    'under': '233a3e', 'slate': '2f4a4d', 'bronze': 'ab8960', 'worn': 'c4a676',
    'brass': '8d7353', 'wine': '683b53', 'wine_dk': '4b2a3d', 'plum': 'a9618c',
    'amethyst': '864775', 'grape': '713c69', 'ivory': 'dfc391', 'bone': 'c9aa7f',
    'horn': '9e8763', 'horn_dk': '6c5949', 'amber': 'ffbb56', 'ember': 'ff9a2e',
    'socket': '161014', 'gum': '5a2c3a', 'milk': 'e8d3a6',
}

FINISH = {'shell': 0, 'membrane': 1, 'horn': 2, 'eye': 3, 'bronze': 4, 'tendon': 5, 'glow': 6, 'gloss': 7, 'venom': 8}
# One texel each: (roughness, metallic, emissive sRGB).
FINISH_TEXELS = [
    (.31, .22, (0, 0, 0)),        # petrol ceramic: short beveled highlight
    (.50, .03, (0, 0, 0)),        # wine / amethyst flexion membrane
    (.36, .08, (0, 0, 0)),        # warm ivory teeth, claws, horn
    (.22, .05, (255, 170, 66)),   # concentrated amber photophores
    (.34, .46, (0, 0, 0)),        # worn bronze margin
    (.64, .03, (0, 0, 0)),        # dark tendon / underside
    (.42, .02, (180, 92, 26)),    # muted inner glow (throat, ram, vents)
    (.24, .12, (0, 0, 0)),        # wet gloss (brood chamber)
    (.36, .02, (102, 91, 29)),   # light transmitted through venom
]


def srgb(code):
    rgb = np.array([int(code[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(rgb <= .04045, rgb / 12.92, ((rgb + .055) / 1.055) ** 2.4)


def tint(c):
    if isinstance(c, str):
        return srgb(PAL.get(c, c))
    return np.asarray(c, float)


def mix(a, b, t):
    return tint(a) * (1 - t) + tint(b) * t


def unit(v):
    v = np.asarray(v, float)
    n = np.linalg.norm(v)
    return v / n if n > 1e-12 else v


def res(n, low=3):
    return max(low, int(round(n * DETAIL[0])))


# ----------------------------------------------------------------- weights
def bones_of(spec):
    if spec is None:
        return {}
    if isinstance(spec, str):
        return {spec: 1.}
    return {k: float(w) for k, w in dict(spec).items() if w > 1e-5}


def blend(a, b, t):
    a, b = bones_of(a), bones_of(b)
    out = {}
    for k, w in a.items():
        out[k] = out.get(k, 0) + w * (1 - t)
    for k, w in b.items():
        out[k] = out.get(k, 0) + w * t
    return {k: w for k, w in out.items() if w > 1e-4}


def smooth(t):
    t = min(1., max(0., t))
    return t * t * (3 - 2 * t)


def keyed(spec, kind):
    """Normalise a colour/finish/weight spec into f(t, angle)."""
    if callable(spec):
        return spec
    if isinstance(spec, (list, tuple)) and not (kind == 'colour' and len(spec) == 3 and not isinstance(spec[0], str)):
        keys = list(spec)
        if len(keys) == 1:
            return lambda t, a: keys[0]

        def f(t, a):
            s = min(max(t, 0.), 1.) * (len(keys) - 1)
            i = min(int(s), len(keys) - 2)
            u = s - i
            if kind == 'colour':
                return tint(keys[i]) * (1 - u) + tint(keys[i + 1]) * u
            if kind == 'weight':
                return blend(keys[i], keys[i + 1], u)
            return keys[i] if u < .5 else keys[i + 1]
        return f
    return lambda t, a: spec


# ----------------------------------------------------------------- body
class Body:
    """Accumulates closed lofted parts with colour, finish and bone weights."""

    def __init__(self, name):
        self.name = name
        self.P, self.F, self.C, self.U, self.W, self.R = [], [], [], [], [], []
        self.region = (0., 0.)

    @property
    def count(self):
        return len(self.P)

    def tris(self):
        return sum(len(f) - 2 for f in self.F)

    def vertex(self, p, colour, finish, weight):
        self.P.append(np.asarray(p, float))
        self.C.append(tint(colour))
        self.U.append(FINISH[finish] if isinstance(finish, str) else int(finish))
        self.W.append(bones_of(weight))
        self.R.append(self.region)
        return len(self.P) - 1

    def grid(self, rows, colour, finish, weight, closed=True, cap0=True, cap1=True):
        """rows: rings of k points; colour/finish/weight: f(i, j). Caps: bool or explicit pole point."""
        start, faces0 = self.count, len(self.F)
        k = len(rows[0])
        for i, row in enumerate(rows):
            for j, p in enumerate(row):
                self.vertex(p, colour(i, j), finish(i, j), weight(i, j))
        span = k if closed else k - 1
        for i in range(len(rows) - 1):
            for j in range(span):
                a = start + i * k + j
                b = start + i * k + (j + 1) % k
                self.F.append((a, b, b + k, a + k))
        if closed:
            if cap0 is not False:
                self.cap(start, k, True, None if cap0 is True else cap0)
            if cap1 is not False:
                self.cap(start + (len(rows) - 1) * k, k, False, None if cap1 is True else cap1)
            self.orient(faces0)
        return start

    def orient(self, faces0):
        """Single-sided runtime: wind every closed part outward (positive signed volume)."""
        P = self.P
        vol = 0.
        for f in self.F[faces0:]:
            for i in range(1, len(f) - 1):
                vol += np.dot(P[f[0]], np.cross(P[f[i]], P[f[i + 1]]))
        if vol < 0:
            self.F[faces0:] = [tuple(reversed(f)) for f in self.F[faces0:]]

    def cap(self, first, k, reverse, pole=None):
        ring = list(range(first, first + k))
        pts = np.array([self.P[i] for i in ring])
        if pole is None:
            if np.ptp(pts, axis=0).max() < 1e-7:
                return
            pole = pts.mean(0)
        c = self.vertex(pole, self.C[ring[0]], self.U[ring[0]], self.W[ring[0]])
        for j in range(k):
            a, b = ring[j], ring[(j + 1) % k]
            self.F.append((c, b, a) if reverse else (c, a, b))

    def merge(self, other):
        off = self.count
        self.P += other.P
        self.C += other.C
        self.U += other.U
        self.W += other.W
        self.R += other.R
        self.F += [tuple(i + off for i in f) for f in other.F]
        return self

    def copy(self, name):
        return Body(name).merge(self)

    def triangles(self):
        tri = []
        for f in self.F:
            for i in range(1, len(f) - 1):
                tri.append((f[0], f[i], f[i + 1]))
        return np.array(tri, int)

    def normals(self):
        P = np.array(self.P)
        tri = self.triangles()
        N = np.zeros_like(P)
        fn = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]])
        for c in range(3):
            np.add.at(N, tri[:, c], fn)
        return N / np.maximum(1e-12, np.linalg.norm(N, axis=1))[:, None]


# ----------------------------------------------------------------- frames
def transport_frames(path, up=(0, 0, 1)):
    path = np.asarray(path, float)
    n = len(path)
    T = np.array([unit(path[min(n - 1, i + 1)] - path[max(0, i - 1)]) for i in range(n)])
    up = unit(up)
    if abs(np.dot(up, T[0])) > .97:
        up = unit(np.cross(T[0], (1, 0, 0) if abs(T[0][0]) < .9 else (0, 1, 0)))
    U = [unit(up - np.dot(up, T[0]) * T[0])]
    for i in range(1, n):
        u = U[-1] - np.dot(U[-1], T[i]) * T[i]
        U.append(unit(u) if np.linalg.norm(u) > 1e-9 else U[-1])
    U = np.array(U)
    return T, U, np.cross(T, U)


def catmull(points, count):
    pts = np.asarray(points, float)
    keep = [0] + [i for i in range(1, len(pts)) if np.linalg.norm(pts[i] - pts[i - 1]) > 1e-6]
    pts = pts[keep]
    if len(pts) < 2:
        raise ValueError('degenerate sweep path')
    if len(pts) == 2:
        ts = np.linspace(0, 1, count)
        return pts[0] + np.outer(ts, pts[1] - pts[0]), ts
    ext = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]])
    seg = len(pts) - 1
    # parameterise by chord length so short segments are not over-sampled
    lengths = np.linalg.norm(np.diff(pts, axis=0), axis=1)
    cum = np.r_[0, np.cumsum(lengths)] / max(1e-9, lengths.sum())
    out, params = [], []
    for u in np.linspace(0, 1, count):
        i = min(int(np.searchsorted(cum, u, 'right') - 1), seg - 1)
        t = (u - cum[i]) / max(1e-9, cum[i + 1] - cum[i])
        p0, p1, p2, p3 = ext[i], ext[i + 1], ext[i + 2], ext[i + 3]
        out.append(.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                         + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
        params.append(u)
    return np.array(out), np.array(params)


def keys_at(values, t):
    values = [np.atleast_1d(np.asarray(v, float)) for v in values]
    if len(values) == 1:
        return values[0]
    s = min(max(t, 0.), 1.) * (len(values) - 1)
    i = min(int(s), len(values) - 2)
    u = s - i
    return values[i] * (1 - u) + values[i + 1] * u


# ----------------------------------------------------------------- primitives
def tube(body, path, radii, colour, finish, weight, n=10, up=(0, 0, 1), samples=None,
         power=1., tip0=False, tip1=False, cap0=True, cap1=True, offset=None, round0=0, round1=0):
    """Swept section along a smooth path; radii keyframes (scalar or (ru, rv)).

    ru follows the transported `up` axis, rv the side axis. tip0/tip1 converge to
    a point (claws, horns). round0/round1 add hemispherical end rings.
    offset(t, angle) -> vector displaces individual ring points (flutes, keels).
    """
    n = res(n, 4)
    if samples:
        path, ts = catmull(path, res(samples, 2))
    else:
        path = np.asarray(path, float)
        ts = np.linspace(0, 1, len(path))
    T, U, V = transport_frames(path, up)
    rads = [np.array([r, r]) if np.isscalar(r) else np.asarray(r, float) for r in radii]
    colour, finish, weight = keyed(colour, 'colour'), keyed(finish, 'finish'), keyed(weight, 'weight')
    rings, tvals = [], []

    def ring(p, t, ru, rv, Ui, Vi):
        out = []
        for j in range(n):
            a = tau * j / n
            ca, sa = np.cos(a), np.sin(a)
            if power != 1:
                ca, sa = np.sign(ca) * abs(ca) ** power, np.sign(sa) * abs(sa) ** power
            q = p + Ui * (ru * ca) + Vi * (rv * sa)
            if offset is not None:
                q = q + offset(t, a)
            out.append(q)
        return out
    # optional rounded start
    if round0:
        ru, rv = keys_at(rads, 0)
        for k in range(round0, 0, -1):
            ang = (k / (round0 + 1)) * np.pi / 2
            p = path[0] - T[0] * np.sin(ang) * min(ru, rv)
            rings.append(ring(p, 0., ru * np.cos(ang), rv * np.cos(ang), U[0], V[0]))
            tvals.append(0.)
    for i, (p, t) in enumerate(zip(path, ts)):
        ru, rv = keys_at(rads, t)
        if (tip0 and i == 0) or (tip1 and i == len(path) - 1):
            ru = rv = 0.
        rings.append(ring(p, t, ru, rv, U[i], V[i]))
        tvals.append(t)
    if round1:
        ru, rv = keys_at(rads, 1)
        for k in range(1, round1 + 1):
            ang = (k / (round1 + 1)) * np.pi / 2
            p = path[-1] + T[-1] * np.sin(ang) * min(ru, rv)
            rings.append(ring(p, 1., ru * np.cos(ang), rv * np.cos(ang), U[-1], V[-1]))
            tvals.append(1.)
    c0 = path[0] - T[0] * min(keys_at(rads, 0)) if round0 else (cap0 and not tip0)
    c1 = path[-1] + T[-1] * min(keys_at(rads, 1)) if round1 else (cap1 and not tip1)
    return body.grid(rings, lambda i, j: colour(tvals[i], tau * j / n),
                     lambda i, j: finish(tvals[i], tau * j / n),
                     lambda i, j: weight(tvals[i], tau * j / n), cap0=c0, cap1=c1)


def ellipsoid(body, centre, axes, radii, colour, finish, weight, nu=14, nv=9, shape=None):
    """Closed ellipsoid on axes (long X, side Y, up Z). Callbacks take (s, phi, point).

    s in [-1,1] along X; phi around X from +Z toward +Y. shape(s, phi) scales
    the radius (lumps, keels, flattened bellies).
    """
    nu, nv = res(nu, 6), res(nv, 3)
    X, Y, Z = [unit(a) for a in axes]
    centre = np.asarray(centre, float)
    ss = -np.cos(np.linspace(0, np.pi, nv + 2))[1:-1]

    def point(s, ph):
        r = np.sqrt(max(0., 1 - s * s))
        k = shape(s, ph) if shape else 1.
        return centre + X * radii[0] * s + (Y * radii[1] * np.sin(ph) + Z * radii[2] * np.cos(ph)) * r * k
    rows = [[point(s, tau * j / nu) for j in range(nu)] for s in ss]
    cb = lambda f: (lambda i, j: f(ss[i], tau * j / nu, rows[i][j])) if callable(f) else (lambda i, j: f)
    return body.grid(rows, cb(colour), cb(finish), cb(weight),
                     cap0=centre - X * radii[0], cap1=centre + X * radii[0])


class Host:
    """Ellipsoidal host surface for conforming shell plates."""

    def __init__(self, centre, axes, radii):
        self.c = np.asarray(centre, float)
        self.X, self.Y, self.Z = [unit(a) for a in axes]
        self.r = np.asarray(radii, float)

    def at(self, s, phi):
        """s along X (-1 tail .. +1 head); phi around X from +Z (top) toward +Y."""
        s = float(np.clip(s, -.995, .995))
        rr = np.sqrt(1 - s * s)
        local = np.array([self.r[0] * s, self.r[1] * rr * np.sin(phi), self.r[2] * rr * np.cos(phi)])
        g = local / self.r ** 2
        return (self.c + self.X * local[0] + self.Y * local[1] + self.Z * local[2],
                unit(self.X * g[0] + self.Y * g[1] + self.Z * g[2]))


def plate(body, host, s0, s1, phi_half, weight, crown=.06, thick=.03, lift=0., n=20,
          top='petrol', hi='petrol_hi', edge='bronze', under='deep', finish='shell',
          point=0., notch=0., taper=0., phi0=0., shape=2.6, ridge=0., drop=.5, edge_finish='bronze',
          front=0., edge_side=0, edge_mix=.18, lite=False):
    """Domed carapace plate conforming to `host` over s0..s1 and |phi - phi0| < phi_half.

    Rings in the plate's parameter space build a broad convex crown, a narrow
    worn-bronze bevel that catches the grazing highlight, and a tucked dark
    lip. point > 0 draws the rear (s0) edge into a point; notch scallops the
    leading edge; taper narrows the rear; ridge adds a low median keel.
    """
    n = res(n, 8)
    sc, ds = (s0 + s1) / 2, (s1 - s0) / 2
    prof = [  # (outline scale, crown fraction, thickness fraction, colour, finish)
        (.30, .95, 1., hi, finish), (.56, .78, 1., top, finish), (.77, .50, 1., top, finish),
        (.90, .25, 1., top, finish), (.962, .08, .9, edge, edge_finish), (1., 0., .52, edge, edge_finish),
        (.985, 0., -drop * .35, under, 'tendon'), (.86, 0., -drop * .5, under, 'tendon'),
    ]
    if lite:
        # Small or hidden plates: drop the inner crown and inner lip rings.
        prof = [prof[1], prof[3], prof[4], prof[5], prof[7]]
    rows, cols, fins = [], [], []
    for scale, hc, tf, col, fin in prof:
        ring, ring_cols = [], []
        for j in range(n):
            a = tau * j / n
            ca, sa = np.cos(a), np.sin(a)
            ex = np.sign(ca) * abs(ca) ** (2 / shape)
            ey = np.sign(sa) * abs(sa) ** (2 / shape)
            if point and ca < 0:
                ey *= 1 - point * abs(ca) ** 1.4
                ex *= 1 + .30 * point * abs(ca) ** 4
            if front and ca > 0:
                ey *= 1 - front * abs(ca) ** 1.4
                ex *= 1 + .25 * front * abs(ca) ** 4
            if notch and ca > 0:
                ex *= 1 - notch * np.exp(-(sa / .28) ** 2) * ca
            if taper:
                ey *= 1 - taper * (1 - ex) / 2
            s = sc + ds * ex * scale
            p, nrm = host.at(s, phi0 + phi_half * ey * scale)
            h = lift + thick * tf + (crown * hc if tf > 0 else 0)
            if ridge and tf > 0:
                h += ridge * hc * np.exp(-(ey * scale / .22) ** 2)
            ring.append(p + nrm * h)
            if edge_side and col == edge:
                # Wear concentrates on the overlapping (load-bearing) lip only.
                w = max(0., edge_side * ca) ** .8
                ring_cols.append(mix(top, edge, edge_mix + (1 - edge_mix) * w))
            else:
                ring_cols.append(tint(col))
        rows.append(ring)
        cols.append(ring_cols)
        fins.append(fin)
    p, nrm = host.at(sc, phi0)
    pole = p + nrm * (lift + thick + crown + ridge)
    under_pole = p + nrm * (lift - drop * thick * .5)
    rows = rows[::-1]
    cols, fins = cols[::-1], fins[::-1]
    wt = (lambda i, j: weight(rows[i][j])) if callable(weight) else (lambda i, j: weight)
    return body.grid(rows, lambda i, j: cols[i][j], lambda i, j: fins[i], wt, cap0=under_pole, cap1=pole)


def claw(body, path, base, colour=('horn', 'bone', 'ivory', 'milk'), weight=None, n=8, samples=7, flat=1.,
         up=(0, 0, 1), finish='horn'):
    """Tapered curved hard point ending in a sharp tip (ivory gradient)."""
    return tube(body, path, [(base * flat, base), (base * .8 * flat, base * .8), (base * .52 * flat, base * .52),
                             (base * .22 * flat, base * .22), (0, 0)],
                colour, finish, weight, n=n, samples=samples, tip1=True, up=up)


def eye(body, centre, normal, radius, weight, lid='deep', n=8):
    """Amber photophore set in a dark socket ring."""
    normal = unit(normal)
    side = unit(np.cross(normal, (0, 0, 1) if abs(normal[2]) < .9 else (1, 0, 0)))
    upv = np.cross(side, normal)
    ellipsoid(body, centre - normal * radius * .25, (normal, side, upv), (radius * .7, radius * 1.25, radius * 1.15),
              lid, 'tendon', weight, nu=n, nv=4)
    ellipsoid(body, centre + normal * radius * .2, (normal, side, upv), (radius * .75, radius, radius),
              'amber', 'eye', weight, nu=n, nv=5)
