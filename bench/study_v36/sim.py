exec(open('./bench/study_v36/m.py').read().split("print('gear edge")[0])
import random,copy
ok=np.arange(1,23)
exec("def gap_h(u,d,idx):\n g=u-d; m=np.median(g[idx]); s=max(1.0,1.48*np.median(abs(g[idx]-m))); gg=np.clip(g,m-2.5*s,m+2.5*s); return np.array([np.sum((k:=np.exp(-.5*((idx-i)/3.0)**2))*gg[idx])/np.sum(k) for i in range(24)])")
# truth: mean of the 3 real up passes, evened out from gear 5 up; gap: smooth fit of the two real down passes
mean=(ua+ub+uc)/3
def smooth(e,lam,lo=4):
    n=23-lo;D=np.zeros((n-2,n))
    for r in range(n-2):D[r,r:r+3]=[1,-2,1]
    o=e.copy();o[lo:23]=np.linalg.solve(np.eye(n)+lam*D.T@D,e[lo:23]);return o
TU=smooth(mean,3); TU=np.r_[TU[:23],TU[22]+3.5]; TU[0]=0
H=(gap_h(ua,da,ok)+gap_h(ub,db,ok))/2; TD=TU-H
print('true-like gear widths',np.diff(TU).round(1)); print('gap',H[1:23].round(1))
eu_real=(ua-ub)[ok]/2**.5; ed_real=(da-db)[ok]/2**.5
def rider(rng):
    # errors drawn from the real day-to-day differences (they keep the odd big miss)
    return rng.choice(eu_real,24)*rng.choice([-1,1],24), rng.choice(ed_real,24)*rng.choice([-1,1],24)
def mkc(u,d):
    pts=[R.field_at(x) for x in u]; pts.append([pts[-1][k]+.3*(pts[-1][k]-pts[-2][k]) for k in range(3)])
    down=[[0,0,0]]+[R.field_at(d[i]) for i in range(1,23)]+[[0,0,0]]*2
    return dict(pts=pts,down=down,downMask=sum(1<<i for i in range(1,23)),noiseUT=.55,**R.crank_cal())
def today(u,d):
    f=fw.Firmware(cal=mkc(u,d)); f.cal_check(emit=False); f.build_path()
    red={min(24,(p-1 if ps=='d' else p)) for ps,p,_,_ in f.suspects}
    st=np.diff(u); ms=np.median(st); yel={i+1 for i in range(23) if st[i]<.6*ms}; g=(u-d)[ok]; mg=np.median(g); yel|={i+1 for i in ok if u[i]-d[i]>max(2*mg,mg+4)}
    return f,red,yel-red
def new(u,d,wd=.6):
    h=gap_h(u,d,ok); r=u-(d+h); eu=u.copy(); ed=d.copy()
    for i in ok:
        w=wd; m=(1-w)*u[i]+w*(d[i]+h[i]); eu[i]=m; ed[i]=m-h[i]
    red={i+1 for i in ok if abs(r[i])>h[i]}; yel={i+1 for i in ok if abs(r[i])>.65*h[i]}-red
    # edges still out of order after the merge
    for i in range(2,23):
        if eu[i]-eu[i-1]<.4: red.add(i+1)
        if ed[i]-ed[i-1]<.4: red.add(i+1)
    f=fw.Firmware(cal=mkc(eu,ed)); f.suspects=[]; f.build_path(); return f,red,yel-red
TF=fw.Firmware(cal=mkc(TU,TD)); TF.suspects=[]; TF.build_path()
def ride(f,rng,n=160):
    g=1;c=0;w=[];L=10;cg=1
    for _ in range(n):
        L=float(np.clip(L+rng.normal(0,9),6,118))      # shift, then hold: the console and the bridge both follow
        while cg<24 and L>=TU[cg]: cg+=1
        while cg>1 and L<TD[cg-1]: cg-=1
        b=R.field_at(L); f.update_gear(b,0,False); c+=abs(f.stableGear-cg)==0
        t=TF.locate_on_path(b)[0]; a=np.interp(f.resistance,E,W); w.append(100*(a/np.interp(t,E,W)-1))
    return c/n,w
def trial(seed,fn):
    rng=np.random.default_rng(seed); a,b=rider(rng); u,d=TU+a,TD+b; u[0]=0
    f,red,yel=fn(u,d); acc,w=ride(f,np.random.default_rng(seed+999))
    # redo every red then yellow gear once (both its edges, fresh reads); count gears newly coloured by it
    knock=0;redos=0; todo=sorted(red|yel)
    r0=(red,yel)
    for g in todo[:]:
        _,rA,yA=fn(u,d)
        if g not in rA|yA: continue
        a,b=rider(rng); redos+=1
        if g>=2:u[g-1]=TU[g-1]+a[g-1]
        if g<=22:d[g]=TD[g]+b[g]
        _,rB,yB=fn(u,d); knock+=len((rB|yB)-(rA|yA)-{g})
    _,rZ,yZ=fn(u,d)
    return len(r0[0]),len(r0[1]),acc,np.median(np.abs(w)),np.percentile(np.abs(w),90),redos,knock,len(rZ|yZ)
print('%-8s red yellow | gear matches console | watts err med p90 | redos, OTHER gears newly coloured, still coloured after'%'')
for n,fn in(('today',today),('new',new)):
    x=np.array([trial(s,fn) for s in range(200)]).mean(0); print('%-8s %.1f %.1f | %.0f%% | %.1f%% %.1f%% | %.1f  %.1f  %.1f'%(n,x[0],x[1],100*x[2],x[3],x[4],x[5],x[6],x[7]))
print('--- on the real calibrations'); 
for n,u,d in(('10-16',ua,da),('10-17',ub,db)):
    u=np.r_[u[:23],u[23]]
    for m,fn in(('today',today),('new',new)):
        _,r,y=fn(u,d); print(n,m,'red',sorted(map(int,r)),'yellow',sorted(map(int,y)))
