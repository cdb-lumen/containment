"""A tileable chamber wall in longitudinal/circumferential coordinates."""
from math import cos, sin, tau

import bpy
import numpy as np


def chamber_map():
    name = 'Brood chamber vessels and embryos'
    existing = bpy.data.images.get(name)
    if existing:
        return existing
    size = 768
    # Longitude runs from the thoracic attachment to the delivery valve.
    vessel = np.zeros((size, size), np.float32)
    embryo = np.zeros_like(vessel)
    longitude = np.arange(size)[None, :] / size
    angle = np.arange(size)[:, None] / size
    for side in (-1, 1):
        def trunk(t):
            return side*(.226+.062*np.sin(5.1*t+.9)+.022*np.sin(14.3*t))
        def trace(x, y, width):
            # Stamp elliptical profiles along a smooth path. Wrap only around the sac.
            for u, v, r in zip(x, y, width):
                cx, cy = u*size, (v%1)*size
                radius = max(1.4, r*size)
                xs=np.arange(max(0,int(cx-radius*2)), min(size,int(cx+radius*2)+1))
                ys=np.arange(int(cy-radius*1.6), int(cy+radius*1.6)+1)
                d=((xs[None,:]-cx)/(1.25*radius))**2+((ys[:,None]-cy)/radius)**2
                ix=np.ix_(ys%size, xs)
                vessel[ix]=np.maximum(vessel[ix], np.exp(-2*d))
        t=np.linspace(.03,.97,330)
        trace(t,trunk(t),.002+.008*np.sin(np.pi*t)**.65)
        for k in range(10):
            start=.075+.083*k
            direction=1 if k%2 else -1
            q=np.linspace(0,1,100)
            span=.15+.057*sin(k*2.3)
            def branch(q):
                x=start+span*q+.012*np.sin(4*q+k)*q
                y=trunk(start)+side*direction*((.098+.047*cos(k))*q+.034*np.sin(3.2*q))
                return x,y
            x,y=branch(q)
            trace(x,y,.0009+.0058*(1-q)**.72)
            for u in (.33,.65):
                bx,by=branch(u)
                trace(bx+.096*q, by+side*direction*(.041*q+.012*np.sin(4*q)),
                      .0008+.0031*(1-q))
        # Stagger the internal brood down the two sidewalls. Each lies underneath the vessels.
        for k in range(4):
            cx=.22+.184*k+.014*side
            cy=trunk(cx)+side*(.064 if k%2 else -.068)
            dy=(angle-cy+.5)%1-.5
            dx=longitude-cx+dy*(.29 if k%2 else -.31)
            r2=(dx/(.070+.008*cos(k)))**2+(dy/.047)**2
            embryo=np.maximum(embryo, np.exp(-r2*1.1))
    rgba=np.ones((size,size,4),np.float32)
    rgba[:,:,0]=vessel
    rgba[:,:,1]=embryo
    image=bpy.data.images.new(name,size,size,alpha=False,float_buffer=True,is_data=True)
    image.pixels.foreach_set(rgba.ravel())
    image.update()
    image.pack()
    return image
