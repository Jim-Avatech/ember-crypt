import json
C=json.load(open('balance-results/wl-current.json'))['out']; P=json.load(open('balance-results/wl-proposal.json'))['out']
reps=[('Skirmisher','A1-thrower'),('Reaver','A2-reaver'),('Warden','A3-warden'),('Rhythm','A4-rh-tempest')]
for nm,d in (('CURRENT',C),('PROPOSAL',P)):
  print(nm)
  for L in ('30','50','70'):
    fs=[d[k][L]['floor'] for _,k in reps]; m=sum(fs)/4
    print(' L'+L, ' '.join(f"{n}:{f:.1f}s({100*(m/f-1):+.0f}%)" for (n,_),f in zip(reps,fs)), f"spread {100*(max(fs)/min(fs)-1):.0f}%")
  for _,k in reps:
    v=d[k]['70']; print('  ',k,'boss',round(v['kt']['boss'],1),'champ',round(v['kt']['champ3'],1),'pack',round((v['kt']['tight6']+v['kt']['loose6'])/2,2),'lost%/s',round(v['surv']['lostPctPerS'],1),'DR',round(100*v['surv']['physDR']))
print('SURGE econ (boss, sustained):')
for k in ('D','U-tempo0','U-stoke','U-mark','X-none','C-none'):
  for L in ('30','50','70'):
    r=C[k][L]['r']['boss']; print(' ',k,L,'surge/s',round(r['surgePerS'],1),'combat/min',round(r['combatPerMin']),'ult/min',round(r['ultPerMin'],1),'ST dps',round(r['dps']), 'tight dps', round(C[k][L]['r']['tight6']['dps']))
# viable count
def viable(d):
  out={}
  for L in ('30','50','70'):
    base=d['D'][L]['floor']; ks=[k for k in d if not k.startswith('W-') and not k.startswith('A')]
    out[L]=(sum(1 for k in ks if abs(base/d[k][L]['floor']-1)<=0.10), len(ks), [k for k in ks if base/d[k][L]['floor']>1.15])
  return out
print('viable current',viable(C)); print('viable prop',viable(P))
