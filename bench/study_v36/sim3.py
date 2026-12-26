exec(open('./bench/study_v36/sim2.py').read().split("for n,fn in(('today'")[0])
# step 4: redo replaces vs averages. redo the 6 mid gears once after a run
def run(mode,gears,n=200):
    off=[];acc=[]
    for s in range(n):
        rng=np.random.default_rng(s);a,b=rider(rng);u,d=TU+a,TD+b;u[0]=0
        for g in gears:
            a,b=rider(rng); nu,nd=TU[g-1]+a[g-1],TD[g]+b[g]
            if mode=='replace': u[g-1],d[g]=nu,nd
            elif mode=='average': u[g-1],d[g]=(u[g-1]+nu)/2,(d[g]+nd)/2
        f,_,_=new(u,d); off.append(len(bad_gears(f))); acc.append(ride(f,np.random.default_rng(s+999))[0])
    print('%-22s really off %.2f gears, matches console %.0f%%'%(mode+' x%d'%len(gears),np.mean(off),100*np.mean(acc)))
run('none',[]); 
for m in('replace','average'): run(m,range(8,18)); run(m,range(2,23))
for wd in(.3,.4,.5,.6,.7,.8):
    x=[]
    for s in range(200):
        rng=np.random.default_rng(s);a,b=rider(rng);u,d=TU+a,TD+b;u[0]=0; f,_,_=new(u,d,wd); x.append(len(bad_gears(f)))
    print('down weight',wd,'off %.2f'%np.mean(x))
