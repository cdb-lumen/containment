"""Close-up pressure glove. Dimensions are K12 design metres. Original MIT."""
import math

import bmesh
from mathutils import Vector as V

import kit
import materials
from salvage import Salvage

FINGERS = ('index', 'middle', 'ring', 'pinky')
# Twelve loop landmarks. Palm and dorsal surfaces have different crowns.
SECTION = ((-.91,.54),(-.57,.96),(0,1.02),(.57,.96),(.91,.54),(1,0),
           (.90,-.54),(.55,-.93),(0,-1),(-.55,-.93),(-.90,-.54),(-1,0))


class Glove:
    def __init__(self, suit, side):
        self.suit, self.side = suit, side
        self.j, self.t = suit.j, suit.t
        self.hand = 'hand.' + side
        self.wrist = self.j[self.hand]
        self.kn = [self.j[self.bone(f,1)] for f in FINGERS]
        self.along = (sum(self.kn,V())/4-self.wrist).normalized()
        across = self.kn[-1]-self.kn[0]
        self.across = (across - self.along*across.dot(self.along)).normalized()
        self.back = self.along.cross(self.across) * (-1 if side == 'R' else 1)
        self.verts, self.weights, self.faces = [], [], []

    def bone(self, finger, joint):
        return ('thumb' if finger == 'thumb' else 'finger_'+finger) + f'.0{joint}.' + self.side

    def vertex(self, point, weights):
        self.verts.append(point)
        self.weights.append(weights)
        return len(self.verts)-1

    def bridge(self, a, b):
        for i in range(len(a)):
            j = (i+1) % len(a)
            self.faces.append((a[i],a[j],b[j],b[i]))

    def align(self, src, dst):
        # The thumb hole lies in the side seam. Match winding and the first
        # vertex to the distal oval across the bent saddle at the thumb base.
        orders = [dst, list(reversed(dst))]
        return min((order[i:]+order[:i] for order in orders for i in range(len(order))),
                   key=lambda row: sum((self.verts[a]-self.verts[b]).length_squared for a,b in zip(src,row)))

    def palm(self):
        # Across the hand, four longitudinal textile gores terminate on
        # separate MCP joints. Their side walls join only at the finger webs.
        self.top, self.sole, sides = [], [], []
        rows = [(-.12,.80,.028),(.04,.77,.028),(.18,.79,.026),(.32,.85,.025),
                (.46,.91,.0235),(.60,.97,.022),(.78,1.02,.0195),(.92,1,.016),(.99,1,.013)]
        previous = None
        for row,(t,width,depth) in enumerate(rows):
            top, sole = [], []
            for i in range(17):
                # Half a lane beyond the extreme knuckles on each side.
                u = i/4-.5
                index = max(0,min(2,math.floor(u)))
                joint = self.kn[index]+(self.kn[index+1]-self.kn[index])*(u-index)
                mid = sum(self.kn,V())/4
                p = self.wrist + (mid-self.wrist)*t
                p += self.across * (joint-mid).dot(self.across)*width
                p += self.along * (joint-mid).dot(self.along)*max(0,t)
                p += self.back * (joint-mid).dot(self.back)*max(0,t)
                fraction = i/8-1
                arch = math.sqrt(max(.12,1-.86*fraction**2))
                scallop = .5-.5*math.cos(i*math.pi/2)
                p += self.along * max(0,t-.65)*.022*scallop
                thumb_mound = math.exp(-((fraction+.53)/.34)**2-((t-.38)/.32)**2)
                heel = math.exp(-((fraction-.53)/.36)**2-((t-.37)/.34)**2)
                w = {self.hand:1}
                if i < 4 and 1 <= row <= 5:
                    share = .32*(1-i/4)*math.sin((row+.3)*math.pi/6)
                    w = {self.hand:1-share,self.bone('thumb',1):share}
                top.append(self.vertex(p + self.back*(depth*arch + scallop*.0024*t), w))
                sole.append(self.vertex(p - self.back*(depth*.73*arch + .012*thumb_mound+.005*heel), w))
            mid0, mid1 = [self.vertex((self.verts[top[i]]+self.verts[sole[i]])*.5, {self.hand:1}) for i in (0,-1)]
            sides.append((mid0,mid1))
            self.top.append(top)
            self.sole.append(sole)
            ring = top+[mid1]+sole[::-1]+[mid0]
            if previous is None:
                self.faces.append(tuple(reversed(ring)))
            else:
                for i in range(len(ring)):
                    # Four strips open to the thumb socket on the radial wall.
                    if 2 <= row <= 5 and i in (34,35):
                        continue
                    j = (i+1)%len(ring)
                    self.faces.append((previous[i],previous[j],ring[j],ring[i]))
            previous = ring
        thumb = [self.top[r][0] for r in range(1,6)] + [sides[5][0]]
        thumb += [self.sole[r][0] for r in range(5,0,-1)] + [sides[1][0]]
        # A continuous seam runs from dorsum to palm between adjacent roots.
        splits = [sides[-1][0]]
        for i in (4,8,12):
            splits.append(self.vertex((self.verts[top[i]]+self.verts[sole[i]])*.5, {self.hand:1}))
        splits.append(sides[-1][1])
        roots = [top[i:i+5]+[splits[k+1]]+sole[i:i+5][::-1]+[splits[k]]
                 for k,i in enumerate((0,4,8,12))]
        return roots+[thumb]

    def axes(self, name, joint):
        bone = self.bone(name,joint)
        p = self.j[bone]
        axis = (self.t[bone]-p).normalized()
        # The thumb nail faces out across the radial edge of the index,
        # turning toward the other four pulps when the thumb opposes.
        outside = self.back if name != 'thumb' else (self.back*.42-self.across*.91).normalized()
        back = (outside-axis*outside.dot(axis)).normalized()
        lateral = axis.cross(back).normalized()
        if lateral.dot(self.across) < 0:
            lateral = -lateral
        return p, self.t[bone], lateral, back

    def digit(self, name, root):
        radius = dict(index=.0151,middle=.0155,ring=.0146,pinky=.0128,thumb=.0190)[name]
        previous = root
        for joint in (1,2,3):
            bone = self.bone(name,joint)
            p,q,lateral,back = self.axes(name,joint)
            taper = (1,.91,.82)[joint-1]
            # Narrow articulation loop at the crease, wider pad over the
            # shaft; the distal tip returns under a flattened fingertip.
            sections = [(0,.85),(.10,.99),(.17,.965),(.25,1.01),(.49,1.02),
                        (.73,.955),(.81,.985),(.90,.92)]
            if joint == 3:
                sections += [(1.0,.76),(1.095,.44),(1.12,.17)]
            if name == 'thumb' and joint == 1:
                sections = [(.67,1.13),(.86,1.09)]
            for t,amt in sections:
                w = {bone:1}
                if t == 0:
                    prev = self.bone(name,joint-1) if joint>1 else self.hand
                    w = {bone:.5,prev:.5}
                elif t >= .81 and joint < 3:
                    share = .10 if t == .81 else .25
                    w = {bone:1-share,self.bone(name,joint+1):share}
                elif t <= .17 and joint>1:
                    share = .24 if t == .10 else .10
                    w = {bone:1-share,self.bone(name,joint-1):share}
                centre = p+(q-p)*t
                # Retract the web transition a little along proximal shafts.
                if joint == 1 and t == 0:
                    continue
                ring = [self.vertex(centre+lateral*(u*radius*amt*taper) +
                                    back*(v*radius*amt*taper*(.79 if v>0 else .90)),w)
                        for u,v in SECTION]
                if previous == root:
                    previous = self.align(ring,root)
                self.bridge(previous,ring)
                previous = ring
        self.faces.append(tuple(previous))

    def fabric(self):
        roots = self.palm()
        for name,root in zip((*FINGERS,'thumb'),roots):
            self.digit(name,root)
        obj = kit.new_mesh('Pressure glove shell '+self.side,self.verts,self.faces,self.suit.col)
        groups = {}
        for i,weights in enumerate(self.weights):
            for name,value in weights.items():
                if name not in groups:
                    groups[name] = obj.vertex_groups.new(name=name)
                groups[name].add([i],value,'REPLACE')
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
        bm.to_mesh(obj.data)
        bm.free()
        sub = obj.modifiers.new('Tailored shell smoothing','SUBSURF')
        sub.levels = 2
        kit.apply_all(obj)
        self.suit.add(obj,'fabric')
        self.surface = kit.bvh_of(obj)
        self.skin = obj

    def panel(self, label, origin, normal, up, outline, bone, role, lift, depth, bevel, crown):
        plane = kit.Planar(origin,normal,up)
        # Intersect from immediately outside this patch. A long ray can hit
        # another digit first (especially along the rotated thumb).
        class LocalPatch:
            def ray(self, u, v):
                p = plane.o + plane.r*u + plane.u*v
                return p + plane.n*.034, -plane.n
        surface = self.surface
        class LocalSurface:
            def ray_cast(self,origin,direction,length):
                hit = surface.ray_cast(origin,direction,.070)
                return hit if hit[0] is not None else surface.find_nearest(origin+direction*.034)
        outline = kit.fillet(outline,bevel*2.7,3)
        obj = kit.plate(label+' '+self.side, outline, LocalPatch(),LocalSurface(),
                        lift,depth, [(0,0),(bevel,bevel*.82),(bevel*1.65,bevel*.95)],
                        crown,True,count=32 if depth>.003 else 24,chamfer=bevel*.45,collection=self.suit.col,
                        finishes=(materials.get(role),materials.get('gunmetal')) if role=='ceramic' else None)
        self.suit.add(obj,role,bone,keep_materials=role=='ceramic')
        return obj

    def armour(self):
        middle = sum(self.kn,V())/4
        ctr = self.wrist.lerp(middle,.56) + self.back*.021
        # The pattern is drawn radial-to-ulnar. Flip its U for the left
        # glove independently of the projection's handedness.
        mirror = 1 if self.along.cross(self.back).dot(self.across)>0 else -1
        def dorsal(name, outline, role, lift, depth, bevel, crown):
            return self.panel(name,ctr,self.back,self.along,[(mirror*u,v) for u,v in outline],
                              self.hand,role,lift,depth,bevel,crown)
        outline = [(-.047,-.008),(-.029,-.045),(-.006,-.054),(.029,-.046),
                   (.045,-.025),(.049,.012),(.041,.045),(.023,.055),
                   (.008,.049),(-.009,.055),(-.019,.046),(-.039,.044),(-.047,.031)]
        dorsal('Impact shield piping',outline,'graphite',.0036,.004,.0013,.0009)
        # Split shell with a recessed oblique expansion line over the index
        # tendon. The two ivory planes seat inside the dark rolled perimeter.
        dorsal('Metacarpal shield', [(-.038,.017),(-.022,-.024),(.005,-.047),
               (.026,-.041),(.041,-.022),(.044,.009),(.036,.039),(.022,.048),
               (.007,.042),(-.009,.049),(-.018,.038),(-.033,.036)],
               'ceramic',.0067,.0048,.0022,.0027)
        dorsal('Radial shield wing',[(-.041,-.007),(-.026,-.039),(-.008,-.047),
               (-.025,-.027),(-.041,.012)],'gunmetal',.0067,.004,.0012,.0014)
        # Unit mark and a short witness line identify the rigid plate at crop
        # size. Cast to the actual curved surface for each detail.
        shell = self.suit.groups['body'][-2]
        point = ctr + self.across*.011 + self.along*.005
        hit = kit.bvh_of(shell).ray_cast(point+self.back*.04,-self.back,.08)
        if hit[0] is not None:
            self.suit.add(kit.text_mesh('Gauntlet unit 07','07',.021,hit[0]+hit[1]*.00065,
                          hit[1],-self.along,depth=.00022,collection=self.suit.col),'marking',self.hand)
        palm = self.wrist.lerp(middle,.54)-self.back*.018
        def pad(name, shape, role='rubber', lift=.0019):
            normal = -self.back
            self.panel(name,palm,normal,self.along,[(-mirror*u,v) for u,v in shape],
                       self.hand,role,lift,.0020,.0007,.0010)
        # Follow the thenar/hypothenar eminences. Leave the diagonal palmar
        # crease open as a flex path and break the transverse pads at each web.
        pad('Palm heel welt',[(-.031,-.032),(-.016,-.051),(.010,-.053),
            (.026,-.046),(.000,-.032),(-.019,-.017),(-.032,-.011)],'graphite')
        pad('Thenar grip', [(-.048,-.008),(-.036,-.018),(-.015,-.029),
            (.004,-.034),(-.010,-.011),(-.026,.009),(-.041,.022),(-.049,.011)])
        pad('Ulnar grip',[(.005,-.026),(.032,-.045),(.044,-.029),(.049,.012),
            (.035,.017),(.016,.006),(.003,-.006)])
        for k in range(4):
            x = -.044+.029*k
            pad('Transverse palm welt '+str(k),[(x-.009,.027),(x+.002,.022),
                (x+.011,.026),(x+.010,.042),(x-.006,.048),(x-.011,.042)],'graphite')
        for i,name in enumerate((*FINGERS,'thumb')):
            width = (.0128,.0132,.0123,.0105,.0153)[i]
            for joint in ((2,3) if name=='thumb' else (1,2,3)):
                p,q,lat,back = self.axes(name,joint)
                axis = (q-p).normalized()
                length = (q-p).length
                w = width*(1-.09*(joint-1))
                def segment(label, shape, side, role, lift, thick, bevel, crown):
                    self.panel(f'{name} {label} {joint}',p+side*width,side,axis,
                               [(x*w,y*length) for x,y in shape],self.bone(name,joint),
                               role,lift,thick,bevel,crown)
                # Back shell descends the sides of each knuckle. Exposed
                # woven hinge and dark distal toe keep all three links legible.
                base = [(-.63,-.09),(.60,-.09),(.98,.04),(1,.22),(.77,.57),
                        (.32,.72),(-.42,.70),(-.89,.52),(-1,.16)]
                segment('knuckle saddle',base,back,'graphite',.0020,.0027,.00085,.0014)
                if joint<3:
                    cap = [(-.54,-.055),(.51,-.055),(.79,.055),(.86,.21),
                           (.57,.42),(.18,.50),(-.54,.43),(-.85,.22),(-.81,.06)]
                    segment('knuckle face',cap,back,'ceramic',.0043,.0025,.0011,.0013)
                else:
                    cap = [(-.59,.05),(.58,.05),(.80,.15),(.66,.32),
                           (.27,.44),(-.52,.40),(-.73,.24)]
                    segment('tip skid',cap,back,'gunmetal',.0039,.0021,.00085,.0008)
                toe = [(-.68,.22),(-.09,.12),(.63,.20),(.85,.34),(.71,.74),
                       (.27,.87),(-.50,.81),(-.80,.65)]
                segment('contact pad',toe,-back,'rubber',.00145,.002,.00065,.0007)

    def seams(self):
        # Saddle stitches flank the dorsal piping, tapering into the wrist
        # and the little-finger gore. Draw individual thread passes across
        # the fabric grain; a solid tube reads as another armor rail here.
        centre = self.wrist.lerp(sum(self.kn,V())/4,.5)
        verts, faces = [],[]
        patterns = [[(-.032,-.045),(-.040,-.026),(-.048,-.008),(-.052,.024),(-.046,.050)],
                    [(.027,-.046),(.044,-.026),(.051,-.002),(.054,.034),(.050,.057)]]
        for coords in patterns:
            points = [centre+self.across*x+self.along*y for x,y in coords]
            path = kit.catmull(points,10)
            run = 0.
            for a,b in zip(path,path[1:]):
                run += (b-a).length
                if run < .005:
                    continue
                run = 0.
                pos,n,_,_ = self.surface.ray_cast(b+self.back*.054,-self.back,.09)
                if pos is None:
                    continue
                tangent = (b-a).normalized()
                tangent = (tangent-n*tangent.dot(n)).normalized()
                side = n.cross(tangent)
                base = len(verts)
                for t,r in ((-1,.20),(-.65,.84),(0,1),(.65,.84),(1,.20)):
                    cp = pos+tangent*(t*.00185)+n*(.00026+.00041*(1-t*t))
                    for k in range(6):
                        angle = math.tau*k/6
                        verts.append(cp+(side*math.cos(angle)*.00052+n*math.sin(angle)*.00043)*r)
                for j in range(4):
                    for k in range(6):
                        first = base+6*j
                        faces.append((first+k,first+(k+1)%6,first+(k+1)%6+6,first+k+6))
                faces += [tuple(base+k for k in reversed(range(6))),tuple(base+24+k for k in range(6))]
        obj = kit.new_mesh('Dorsal gore stitching '+self.side,verts,faces,self.suit.col)
        kit.transfer_weights(obj,self.skin)
        self.suit.add(obj,'webbing')

    def cuff(self):
        # Inclined elliptical seal emerges from under the rigid forearm ring.
        # The distal side blends into the carpal bones as the wrist turns.
        fo = 'forearm.'+self.side
        wrist = self.wrist
        a = self.j[fo]
        axis = (wrist-a).normalized()
        self.suit.loft('Overlapping gauntlet throat '+self.side,[
            (wrist-axis*.045,.049,.043,{fo:1}),
            (wrist-axis*.031,.054,.047,{fo:.9,self.hand:.1}),
            (wrist-axis*.022,.050,.042,{fo:.71,self.hand:.29}),
            (wrist-axis*.013,.047,.039,{fo:.49,self.hand:.51}),
            (wrist-axis*.003,.045,.036,{fo:.24,self.hand:.76}),
            (wrist+self.along*.018,.043,.033,{self.hand:1}),
            (wrist+self.along*.028,.039,.028,{self.hand:1}),
        ],'webbing',segments=24,forward=self.back,level=1)

    def build(self):
        self.fabric()
        self.armour()
        self.seams()
        self.cuff()


class CloseupSuit(Salvage):
    def build_body(self):
        super().build_body()
        self.fit_thigh_mounts()

    def fit_thigh_mounts(self):
        """Socket the existing thigh castings into the slimmer joined garment."""
        for obj in self.groups['body']:
            if not obj.name.startswith(('thigh front plate','thigh side plate','Thigh access seam','hip tasset')):
                continue
            side = obj.get('k12Bone','')[-1:]
            if side not in ('R','L'):
                continue
            thigh = 'thigh.'+side
            a = self.j[thigh]
            axis = (self.j['shin.'+side]-a).normalized()
            is_tasset = obj.name.startswith('hip tasset')
            if not is_tasset:
                for v in obj.data.vertices:
                    drop = (v.co-a).dot(axis)
                    axial = a+axis*drop
                    # A continuous radial taper preserves the casting's
                    # chamfers through the inner-thigh concavity.
                    fade = max(0.,min(1.,(.36-drop)/.27))
                    v.co = axial+(v.co-axial)*(1-.115*fade)
                obj.data.update()
            # The long shells travel with the femur all the way to their
            # lower edge. Hip drag here pulled that edge through the fabric
            # in Cryo's spread stance. Only the high tasset rides the yoke.
            if is_tasset:
                ids = list(range(len(obj.data.vertices)))
                obj.vertex_groups[thigh].add(ids,.58,'REPLACE')
                obj.vertex_groups.new(name='hips').add(ids,.42,'REPLACE')

    def glove(self,side):
        Glove(self,side).build()

    def loft(self,name,sections,*args,**kwargs):
        if name in ('arm R','arm L'):
            side = name[-1]
            elbow, wrist = self.j['forearm.'+side], self.j['hand.'+side]
            axis = wrist-elbow
            fitted = []
            for p,rx,ry,weights in sections:
                t = (V(p)-elbow).dot(axis)/axis.length_squared
                # Preserve the elbow under the cop, draw in the wrist and the
                # medial face, and let the extensor belly own the outer sweep.
                amt = min(1,max(0,t*3))
                fitted.append((p,rx*(1-.12*amt),ry*(1-.15*amt),weights))
            sections = fitted
        if name in ('leg R','leg L'):
            # Maintain a fitted projection form for each thigh plate. The
            # visible pressure garment across both legs is a connected mesh.
            side = name[-1]
            sections = [(p,rx*(.86,.87,.91,.98)[i],ry*(.88,.89,.93,.99)[i],w)
                        if i<4 else (p,rx,ry,w) for i,(p,rx,ry,w) in enumerate(sections)]
            if not hasattr(self,'trouser_sections'):
                self.trouser_sections = {}
            self.trouser_sections[side] = sections
            kwargs['register'] = False
        return super().loft(name,sections,*args,**kwargs)

    def forearm_armour(self,side,name,a,b,c):
        fo = 'forearm.'+side
        def shell(label, outline, role, lift, depth, crown=.0025, bevel=.0025):
            return self.limb_plate(label+' '+side,name,b,c,side,outline,role,fo,
                       radius=.075,standoff=lift,thickness=depth,crown=crown,fil=3,
                       profile=[(0,0),(bevel,bevel*.8),(bevel*1.6,bevel)])
        # A long central facet with angled perimeter rails changes the light
        # plane along the forearm. The radial half terminates before the wrist.
        shell('Vambrace rolled bed',[(-77,.045),(-39,.031),(21,.042),(70,.058),
              (83,.083),(61,.179),(30,.209),(-26,.202),(-70,.163)],'graphite',.009,.008)
        shell('Vambrace radial shell',[(-33,.038),(15,.049),(54,.061),(67,.082),
              (49,.162),(23,.199),(-13,.188),(-33,.148),(-47,.081)],
              'ceramic',.015,.009,.0045)
        shell('Vambrace ulnar blade',[(-72,.060),(-47,.043),(-53,.085),(-40,.144),
              (-19,.192),(-42,.183),(-64,.152),(-79,.095)],'gunmetal',.015,.007,.002)
        shell('Vambrace service channel',[(-29,.071),(-18,.066),(10,.088),(18,.102),
              (12,.107),(-.5,.099),(-26,.084)],'graphite',.024,.004,.0006,.0012)
        shell('Vambrace inner splint',[(107,.072),(144,.058),(171,.076),
              (169,.138),(143,.180),(122,.169)],'graphite',.006,.005)
        # Posterior shell floats behind the flexing elbow. Side journals pick
        # up its skirt and leave both anterior tendons open when the arm bends.
        shell('Elbow cop seat',[(-143,-.019),(-108,-.049),(-55,-.047),
              (-10,-.026),(15,-.013),(16,.014),(-22,.039),(-58,.050),
              (-101,.045),(-139,.020)],'graphite',.011,.010,.004)
        shell('Olecranon strike cap',[(-132,-.016),(-103,-.042),(-58,-.039),
              (-25,-.021),(-11,-.005),(-19,.020),(-52,.037),(-87,.042),
              (-124,.026)],'ceramic',.021,.012,.007)
        proj,sign = self.limb(b,c,side)
        p,n = kit.cast(self.bvh[name],proj,0,0)
        self.turned('Cop trunnion '+side,p,[(0,-.004),(.025,-.004),(.026,.005),
                   (.022,.008),(.017,.010),(.015,.006),(0,.006)],'gunmetal',n,fo,sides=16)
        self.add(kit.fastener('Recessed cop pin '+side,p+n*.008,n,.009,'hex',True,self.col),
                 'steel',fo)
        # Two diagonal retention bridges, each ending under the outer shell.
        for i,z in enumerate((.094,.157)):
            shell('Forearm retention '+str(i),[(62,z),(137,z-.006),(211,z+.006),
                  (277,z+.011),(277,z+.026),(207,z+.021),(131,z+.011),(59,z+.016)],
                  'webbing',.004,.003,.0003,.0009)
        axis = (c-b).normalized()
        self.ring('Forearm cuff rim '+side,b.lerp(c,.91),axis,.049,.016,
                  role='gunmetal',bone=fo,profile=[(.044,-.010),(.049,-.010),
                  (.052,-.007),(.052,-.002),(.051,.000),(.051,.006),(.048,.009),(.044,.009)])

    def hip_articulation(self,side):
        if len(self.trouser_sections) == 2:
            from pressure_trousers import trousers
            trousers(self)

    def leg(self,side):
        super().leg(side)
        a,b = self.j['thigh.'+side],self.j['shin.'+side]
        # An inset return along the thigh shell leaves the large ceramic
        # plane readable while a narrow recess catches the rear rim light.
        self.limb_plate('Thigh access seam '+side,'leg '+side,a,b,side,
                        [(-7,.100),(-3,.098),(20,.132),(21,.236),(16,.255),
                         (16,.144)],'gunmetal','thigh.'+side,radius=.11,
                        standoff=.024,thickness=.004,crown=.0003,fil=1.2,
                        profile=[(0,0),(.0009,.0006)])

    def torso_plate(self,name,outline,*args,**kwargs):
        if name.startswith('hip tasset') or name=='codpiece':
            kwargs['loft'] = 'trousers'
            kwargs['standoff'] = .011
        return super().torso_plate(name,outline,*args,**kwargs)

    def torso_armour(self):
        super().torso_armour()
        belt = next(o for o in self.groups['body'] if o.name.startswith('utility belt'))
        # Shape the webbing to the union of the upper trousers and jacket.
        # Its hidden return is shorter than its outer lip and remains seated.
        for vertex in belt.data.vertices:
            p = vertex.co
            centre = V((0,.004,p.z))
            direction = (p-centre).normalized()
            source_radius = math.hypot(p.x,(p.y-.004)/.70)
            roll = min(1.,max(0.,(source_radius-.160)/.030))
            hits = [self.bvh[key].ray_cast(centre+direction*.4,-direction,.4)[0]
                    for key in ('torso','trousers')]
            skin = max((hit-centre).length for hit in hits if hit is not None)
            vertex.co = centre+direction*(skin-.003+.007*roll)
        belt.data.update()
        # The full torso is retained while projecting the belt and tassets.
        # Trim the loose lower pressure volume inside the trouser waistband.
        obj = self.lofts['torso']
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        cut = bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),
                                     dist=.00001,plane_co=(0,0,1.076),plane_no=(0,0,1),clear_inner=True)
        border = [e for e in cut['geom_cut'] if isinstance(e,bmesh.types.BMEdge) and e.is_boundary]
        bmesh.ops.holes_fill(bm,edges=border)
        bm.to_mesh(obj.data)
        bm.free()
