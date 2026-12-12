def lum(h):
    h=h.lstrip('#'); r,g,b=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    f=lambda c: c/12.92 if c<=0.03928 else ((c+0.055)/1.055)**2.4
    return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b)
def cr(a,b):
    la,lb=sorted([lum(a),lum(b)],reverse=True); return (la+0.05)/(lb+0.05)
def mix(fg,bg,a):
    f=[int(fg.lstrip('#')[i:i+2],16) for i in (0,2,4)]; b=[int(bg.lstrip('#')[i:i+2],16) for i in (0,2,4)]
    return '#'+''.join('%02x'%round(f[i]*a+b[i]*(1-a)) for i in range(3))
themes={
 'dark':{'bgs':{'bg':'#0D0D0D','surface':'#14141A','surface-2':'#1C1C24'},
  'tok':{'title-1':'#00D4FF','title-2':'#8B7DFF','title-3':'#FFC107','title-4':'#38BDF8','magenta-ink':'#FF2D9B','emerald-ink':'#10B981','sub-cyan':'#7DD3FC','sub-iris':'#A5B4FC','sub-gold':'#FDE68A','sub-magenta':'#F472B6','sub-emerald':'#6EE7B7','ink-2':'#9EADC8','brand-ink':'#00D4FF','ok-ink':'#4ADE80','warn-ink':'#FFC107','danger-ink':'#F87171','info-ink':'#A59BFF'}},
 'light':{'bgs':{'bg':'#F4F7FB','surface':'#FFFFFF','surface-2':'#EDF2F7'},
  'tok':{'title-1':'#0369A1','title-2':'#6D28D9','title-3':'#92400E','title-4':'#0E7490','magenta-ink':'#BE185D','emerald-ink':'#047857','sub-cyan':'#075985','sub-iris':'#4338CA','sub-gold':'#854D0E','sub-magenta':'#9D174D','sub-emerald':'#065F46','ink-2':'#475569','brand-ink':'#0369A1','ok-ink':'#166534','warn-ink':'#92400E','danger-ink':'#B91C1C','info-ink':'#6D28D9'}}}
tints={'magenta-ink':'#FF2D9B','warn-ink':'#FFC107','ok-ink':'#10B981','info-ink':'#8B7DFF','brand-ink':'#00D4FF','danger-ink':'#FF4D6D'}
worst=99
for t,d in themes.items():
    for k,v in d['tok'].items():
        for bn,bv in d['bgs'].items():
            c=cr(v,bv); worst=min(worst,c); flag='' if c>=4.5 else '  <4.5'
            print(f'{t:5} {k:12} on {bn:9} {c:5.2f}{flag}')
        if k in tints:
            bg=mix(tints[k],d['bgs']['surface'],0.14); c=cr(v,bg); worst=min(worst,c)
            print(f'{t:5} {k:12} on tint14   {c:5.2f}{"" if c>=4.5 else "  <4.5"}')
print('BUTTONS')
for name,fg,bgs in [('cta-neon on-neon','#0D0D0D',['#FF2D9B','#00D4FF']),('btn base','#03141F',['#00D4FF','#0099FF']),('cta-modal dark','#0D0D0D',['#8B7DFF']),('cta-modal light','#FFFFFF',['#7C3AED']),('danger hover dark','#0D0D0D',['#EF4444']),('danger hover light','#FFFFFF',['#DC2626']),('cta-gold','#1A0D00',['#FFC107','#FF8A00'])]:
    print(name,[round(cr(fg,b),2) for b in bgs])
print('WORST TEXT',round(worst,2))
