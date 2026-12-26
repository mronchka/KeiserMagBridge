import importlib.util
src=open('./bench/study_v36/sim2.py').read().split("def newt(")[0]
exec(src)
sp=importlib.util.spec_from_file_location('fwold','./bench/backups/fw_model.v3_5.py'); old=importlib.util.module_from_spec(sp); sp.loader.exec_module(old)
TF=old.Firmware(cal=mkc(TU,TD)); TF.suspects=[]; TF.build_path()
def run(mod,u,d,ref=None):
    c=mkc(u,d)
    f=mod.Firmware(cal=c); f.cal_check(emit=False); f.build_path(); return f
def gears(f): return {min(24,(p-1 if ps=='d' else p)) for ps,p,_,_ in f.suspects}
def cmp(lab,mod,N=200):
    o=[];A=[];c=[];tp=0;W9=[];kn=[];rd=[];after=[]
    for q in range(N):
        rng=np.random.default_rng(q);a,b=rider(rng);u,d=TU+a,TD+b;u[0]=0
        f=run(mod,u,d);B=bad_gears(f);r=gears(f);o.append(len(B));c.append(len(r));tp+=len(r&B)
        acc,w=ride(f,np.random.default_rng(q+999));A.append(acc);W9.append(np.percentile(np.abs(w),90))
        # redo each red gear once through the real blend rules
        k=0;n=0;nu=[1]*25;nd=[1]*25
        for g in sorted(r):
            f=run(mod,u,d);rA=gears(f)
            if g not in rA: continue
            a,b=rider(rng);n+=1
            def one(arr,i,T,e,down):
                if mod is old: arr[i]=T[i]+e[i]; return
                cc=nd if down else nu
                P,cc[i]=fw.Firmware.blend_point(f.blend_bad(down,i),f.blend_gap(i),[arr[i],0,0],cc[i],[T[i]+e[i],0,0]); arr[i]=P[0]
            if g>=2: one(u,g-1,TU,a,False)
            if g<=22: one(d,g,TD,b,True)
            k+=len(gears(run(mod,u,d))-rA-{g})
        kn.append(k);rd.append(n);after.append(len(bad_gears(run(mod,u,d))))
    print('%-14s off %.2f red %.2f (really off %.0f%%) match %.0f%% watts p90 %.1f%% | redos %.2f other gears turned red %.2f, off after %.2f'%(lab,np.mean(o),np.mean(c),100*tp/max(1,sum(c)),100*np.mean(A),np.mean(W9),np.mean(rd),np.mean(kn),np.mean(after)))
cmp('v3.5',old)
for fl in(1.0,.85,.7):
    fw.MERGE_FLAG=fl; cmp('v3.6 flag %.2f'%fl,fw)
    for n in C: f=run2=fw.Firmware(cal=dict(C[n])); f.cal_check(False); print('   real',n,[(x[0],x[1],x[2]) for x in f.suspects])
for n in C: f=old.Firmware(cal=dict(C[n])); f.cal_check(False); print('   v3.5 real',n,[(x[0],x[1],x[2]) for x in f.suspects])
