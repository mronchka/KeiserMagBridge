s=open('./bench/study_v36/sim2.py').read().split("for n,fn in(('today'")[0]
exec(s)
def comp(lab):
    global TU,TD,TF
    for n,fn in(('today',today),('new .6',lambda u,d:new(u,d,.6)),('new .7',lambda u,d:new(u,d,.7))):
        o=[];a_=[];c=[]
        for q in range(200):
            rng=np.random.default_rng(q);a,b=rider(rng);u,d=TU+a,TD+b;u[0]=0;f,r,y=fn(u,d);o.append(len(bad_gears(f)));a_.append(ride(f,np.random.default_rng(q+999))[0]);c.append(len(r|y))
        print('%-34s %-7s off %.1f match %.0f%% coloured %.1f'%(lab,n,np.mean(o),100*np.mean(a_),np.mean(c)))
comp('even gears, smooth gap')
def setT(TUx,Hx):
    global TU,TD,TF
    TU=TUx;TD=TU-Hx;TF=fw.Firmware(cal=mkc(TU,TD));TF.suspects=[];TF.build_path()
H0=H.copy(); U2=np.r_[mean[:23],mean[22]+3.5];U2[0]=0
setT(U2,H0); comp('uneven gears (real average)')
rg=np.random.default_rng(5); J=np.r_[0,rg.normal(0,1.0,23)]
setT(U2,H0+J); comp('uneven gears AND uneven gap (1 uT)')
