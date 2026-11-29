"""Pose an exported candidate with the external production M10 motion tracks, then use the slice studio."""
import argparse
import copy
from pathlib import Path
import struct
import subprocess
import sys
import tempfile

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent.parent/'k11-creatures'))
from contract import read_glb,write_glb

RADII={'crawler':14*1.25/32,'stalker':17*1.20/32,'spitter':18*1.25/32,
       'carrier':24*1.10/32,'brute':33*1.30/32,'warden':64/32}


def with_motion(family, source, out, actions):
    doc, src=read_glb(source)
    pack='brute' if family=='warden' else family
    motion, data=read_glb(HERE.parents[3]/'public/assets/models/motion'/f'{pack}-motion.glb')
    nodes={node.get('name'):i for i,node in enumerate(doc['nodes'])}
    binary=bytearray(src)
    copied={}
    def accessor(index):
        if index in copied:
            return copied[index]
        a=copy.deepcopy(motion['accessors'][index])
        v=copy.deepcopy(motion['bufferViews'][a['bufferView']])
        offset=v.get('byteOffset',0)
        binary.extend(b'\0'*(-len(binary)%4))
        v['byteOffset']=len(binary)
        binary.extend(data[offset:offset+v['byteLength']])
        a['bufferView']=len(doc['bufferViews'])
        doc['bufferViews'].append(v)
        copied[index]=len(doc['accessors'])
        doc['accessors'].append(a)
        return copied[index]
    # Blender leaves channels from the previous action on the armature when
    # changing action slots. M10 deliberately omits properties equal to bind.
    # Materialize those *on the temporary review copy* so the previous strike
    # cannot leave a translated jaw or neck on the following rear run sample.
    takes=[take for take in motion['animations'] if take['name'] in actions]
    animated={(ch['target']['node'],ch['target']['path']) for take in takes for ch in take['channels']}
    static={}
    def constant(value,kind):
        key=(kind,tuple(value))
        if key not in static:
            binary.extend(b'\0'*(-len(binary)%4))
            view=len(doc['bufferViews'])
            blob=struct.pack('<'+'f'*len(value),*value)
            doc['bufferViews'].append({'buffer':0,'byteOffset':len(binary),'byteLength':len(blob)})
            binary.extend(blob)
            static[key]=len(doc['accessors'])
            acc={'bufferView':view,'componentType':5126,'count':1,'type':kind}
            if kind=='SCALAR':acc.update(min=list(value),max=list(value))
            doc['accessors'].append(acc)
        return static[key]
    for take in takes:
        clip=copy.deepcopy(take)
        for sample in clip['samplers']:
            for k in ('input','output'):
                sample[k]=accessor(sample[k])
        for ch in clip['channels']:
            target=ch['target']
            target['node']=nodes[motion['nodes'][target['node']]['name']]
        covered={(ch['target']['node'],ch['target']['path']) for ch in take['channels']}
        defaults={'rotation':(0,0,0,1),'scale':(1,1,1),'translation':(0,0,0)}
        for index,path in sorted(animated-covered):
            original=motion['nodes'][index]
            node=nodes[original['name']]
            value=doc['nodes'][node].get(path,defaults[path])
            sample={'input':constant([0],'SCALAR'),'output':constant(value,'VEC4' if path=='rotation' else 'VEC3'),
                    'interpolation':'STEP'}
            clip['channels'].append({'sampler':len(clip['samplers']),'target':{'node':node,'path':path}})
            clip['samplers'].append(sample)
        doc['animations'].append(clip)
    write_glb(doc,binary,out)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('family',choices=RADII)
    parser.add_argument('--rank',default='base')
    parser.add_argument('--wall-stun',action='store_true')
    parser.add_argument('--input',type=Path,help='Raw submission for the same skeleton')
    parser.add_argument('--out',type=Path,help='Destination for these matched poses')
    opt=parser.parse_args()
    f=opt.family
    poses=['m10-idle','m10-run','m10-ram-charge' if f=='warden' else 'm10-strike']
    if opt.wall_stun:
        poses=['m10-idle','m10-ram-load','m10-wall-stun']
    radius=RADII[f]*(1.30 if opt.rank=='elite' else 1)
    rank='boss' if f=='warden' else opt.rank
    out=HERE.parents[3]/'artifacts/nextgen/astra-roster/review'/f/rank
    if opt.wall_stun: out=out/'wall'
    if opt.out: out=opt.out
    with tempfile.TemporaryDirectory() as tmp:
        model=Path(tmp)/'pose-only.glb'
        with_motion(f,opt.input or HERE/(f+'.glb'),model,poses)
        subprocess.run(['blender','-b','-t','2','--python-exit-code','1','-P',
                        str(HERE/'onesided.py'),'-P',str(HERE.parent/'pose_review.py'),'--',str(model),str(out),
                        '--radius',str(radius),'--yaw','-90','--span',str(radius*(3.4 if f in ('carrier','brute','warden') else 3.0)),
                        '--focus-height',str(radius*(.72 if f in ('carrier','brute','warden') else .46)),'--rank',rank,'--poses',*poses],check=True)
if __name__=='__main__':
    main()
