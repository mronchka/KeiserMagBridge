exec(open('./bench/study_v36/cals.py').read())
E=np.array(fw.GEAR_EDGES); W=np.array(fw.POWER90)
def arr(c): return np.array(c['pts'][:24]), np.array(c['down'][:24]), np.array([bool(c['downMask']>>i&1) for i in range(24)])
up31=np.array([logcal('2026-10-16_v3_1.log')[0][i] for i in range(1,25)])
A,B=C['10-16'],C['10-17']
# reference smooth centreline = mean of everything (same spot), used only as a ruler: position along it
Ua,Da,ma=arr(A);Ub,Db,mb=arr(B)
sh=np.median(Ub-Ua,axis=0); Ub=Ub-sh; Db=Db-sh; up31=up31-np.median(up31-Ua,axis=0)
ruler=(Ua+Ub+up31)/3; cum=np.r_[0,np.cumsum(np.linalg.norm(np.diff(ruler,axis=0),axis=1))]
def pos(p):
    b=(1e9,0)
    for i in range(23):
        d=ruler[i+1]-ruler[i];t=np.dot(p-ruler[i],d)/np.dot(d,d); tc=np.clip(t,0 if i else -1,1 if i<22 else 2);q=ruler[i]+tc*d;o=np.linalg.norm(p-q)
        if o<b[0]:b=(o,cum[i]+tc*(cum[i+1]-cum[i]))
    return b[1]
f=lambda P:np.array([pos(p) for p in P])
ua,ub,uc=f(Ua),f(Ub),f(up31); da,db=f(Da),f(Db)
ok=np.arange(1,23)
print('gear edge: up A,B,C | down A,B | gap A,B  (uT along lever)')
for i in ok: print(i+1,'%6.1f %6.1f %6.1f | %6.1f %6.1f | %4.1f %4.1f'%(ua[i],ub[i],uc[i],da[i],db[i],ua[i]-da[i],ub[i]-db[i]))
S=lambda x:'rms %.2f med %.2f p90 %.2f'%(np.sqrt(np.mean(x**2)),np.median(abs(x)),np.percentile(abs(x),90))
print('day-to-day: up edge',S((ua-ub)[ok]),'| down edge',S((da-db)[ok]),'| gap',S(((ua-da)-(ub-db))[ok]))
# do up error and down error at the same edge correlate? (a real shift of the edge) 
print('corr up diff vs down diff %.2f'%np.corrcoef((ua-ub)[ok],(da-db)[ok])[0,1])
w=np.diff(np.c_[ua,ub,uc],axis=0); print('gear widths corr between runs',np.corrcoef(w[3:].T).round(2)[0,1],np.corrcoef(w[3:].T).round(2)[1,2],np.corrcoef(w[3:].T).round(2)[0,2],'with Keiser table widths',[round(np.corrcoef(w[3:,k],np.diff(E[:24])[3:])[0,1],2) for k in range(3)])
print('======== merge methods: edges estimated on one day, compared with the other day')
def kern(v,i,idx,bw):
    k=np.exp(-.5*((idx-i)/bw)**2); return np.sum(k*v[idx])/np.sum(k)
def gapfit(u,d,idx,mode):
    g=u-d
    if mode=='med': return np.array([np.median(g[idx[np.argsort(abs(idx-i))[:7]]]) for i in range(24)])
    if mode=='kern':
        # robust: winsorise to median +-3
        m=np.median(g[idx]); gg=np.clip(g,m-3,m+3); return np.array([kern(gg,i,idx,3) for i in range(24)])
def merge(u,d,mode='kern',wd=.5):
    idx=ok; h=gapfit(u,d,idx,mode); eu=u.copy();ed=d.copy()
    for i in idx:
        m=(1-wd)*u[i]+wd*(d[i]+h[i]); eu[i]=m; ed[i]=m-h[i]
    return eu,ed
def smooth(e,lam,lo=4):   # penalise uneven spacing from gear 5 up (2nd difference), low gears left
    n=23-lo; A=np.eye(n); D=np.zeros((n-2,n))
    for r in range(n-2): D[r,r:r+3]=[1,-2,1]
    x=np.linalg.solve(A+lam*D.T@D,e[lo:23]); o=e.copy(); o[lo:23]=x; return o
runs=[(ua,da),(ub,db)]
def score(fn,name):
    r=[]
    for (u,d),(v,w_) in ((runs[0],runs[1]),(runs[1],runs[0])):
        a,b=fn(u,d); r+= [ (a-v)[ok], (b-w_)[ok] ]
    r=np.concatenate(r); ru=[ (fn(*runs[0])[0]-uc)[ok],(fn(*runs[1])[0]-uc)[ok]]; print('%-44s vs other day %s | up edges vs 3rd run rms %.2f'%(name,S(r),np.sqrt(np.mean(np.concatenate(ru)**2))))
score(lambda u,d:(u,d),'raw (as today)')
score(lambda u,d:merge(u,d,'med'),'merge, median gap')
score(lambda u,d:merge(u,d,'kern'),'merge, smooth gap')
score(lambda u,d:merge(u,d,'kern',.65),'merge, smooth gap, down pass trusted more')
def ms(l,wd=.6):
    def g(u,d):
        a,b=merge(u,d,'kern',wd); h=a-b; e=smooth(a,l); return e,e-h
    return g
for l in (.3,1,3,10,30): score(ms(l),'merge + even spacing %.1f'%l)
