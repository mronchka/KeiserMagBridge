src=open('./bench/study_v36/sim.py').read().split("print('%-8s red yellow")[0].replace("print('true-like","#print('true-like").replace("print('gap'","#print('gap'")
exec(src)
def bad_gears(f):   # gears whose bottom or top switch point is over half a gear from the console's
    b=set()
    for i in ok:
        w=E[i+1]-E[i]
        for x,y in((f.edgeUpR[i],TF.edgeUpR[i]),(f.edgeDownR[i],TF.edgeDownR[i])):
            if abs(x-y)>.5*w: b|={i+1}
    return b
def newt(ry,rr):
    def g(u,d):
        f,_,_=new(u,d); h=gap_h(u,d,ok); r=np.abs(u-(d+h)); red={i+1 for i in ok if r[i]>rr*h[i]}; return f,red,{i+1 for i in ok if r[i]>ry*h[i]}-red
    return g
for n,fn in(('today',today),('new .65/1.0',newt(.65,1.)),('new .5/.8',newt(.5,.8)),('new .4/.7',newt(.4,.7))):
    tp=fp=fn_=nb=0;col=0
    for s in range(200):
        rng=np.random.default_rng(s);a,b=rider(rng);u,d=TU+a,TD+b;u[0]=0
        f,r,y=fn(u,d); B=bad_gears(f); c=r|y; tp+=len(c&B);fp+=len(c-B);fn_+=len(B-c);nb+=len(B);col+=len(c)
    print('%-12s really off %.1f gears | coloured %.1f | of coloured, really off %.0f%% | of really off, coloured %.0f%% | missed per run %.1f'%(n,nb/200,col/200,100*tp/max(col,1),100*tp/nb,fn_/200))
# short pass vs full; one up + two down
def multi(k_u,k_d):
    e=[];A=[]
    for s in range(200):
        rng=np.random.default_rng(s); us=[TU+rider(rng)[0] for _ in range(k_u)]; ds=[TD+rider(rng)[1] for _ in range(k_d)]
        u=np.median(us,0) if k_u>2 else np.mean(us,0); d=np.median(ds,0) if k_d>2 else np.mean(ds,0); u[0]=0; f,r,y=new(u,d,.6); acc,w=ride(f,np.random.default_rng(s+999)); A.append(acc); e.append(len(bad_gears(f)))
    print('up x%d down x%d: gear match %.0f%%, gears really off %.1f'%(k_u,k_d,100*np.mean(A),np.mean(e)))
for k in((1,1),(1,2),(2,2),(3,3)): multi(*k)
