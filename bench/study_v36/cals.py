import re,csv,sys,copy
sys.path.insert(0,'./bench/tests')
import numpy as np, fw_model as fw, riders as R
P='./bench/logs/'
def logcal(f):
    up={};dn={};fl=[]
    for l in open(P+f,errors='replace'):
        m=re.search(r'\bC,(\d+),([-\d.]+),([-\d.]+),([-\d.]+)\s*$',l)
        if m:
            if int(m[1])==1: up={};dn={}
            up[int(m[1])]=[float(x) for x in m.groups()[1:]]
        m=re.search(r'\bC,down,(\d+),([-\d.]+),([-\d.]+),([-\d.]+)\s*$',l)
        if m: dn[int(m[1])]=[float(x) for x in m.groups()[1:]]
    return up,dn
def mk(up,dn,noise=.55):
    pts=[up[i] for i in range(1,26)]; down=[[0,0,0] for _ in range(25)]; mask=0
    for k,v in dn.items(): down[k-1]=v; mask|=1<<(k-1)
    c=dict(pts=pts,down=down,downMask=mask,noiseUT=noise,**R.crank_cal()); return c
C={n:mk(*logcal(f)) for n,f in(('10-16','2026-10-16_v3_2b.log'),('10-17','2026-10-17_v3_3_cal.log'))}
