'use strict';
const INK='#1c1420'; let uid=0,pre='';
const num=/-?\d+(?:\.\d+)?/g;
const r1=n=>Math.round(n*10)/10;
// mọi path dùng toạ độ tuyệt đối theo cặp x y
function map(d,f){let i=0,x;return d.replace(num,n=>{ if(i++%2===0){x=+n;return '\u0001';} const p=f(x,+n); return '\u0002'+p[0]+'|'+p[1]+'\u0003';})
  .replace(/\u0001([\s,]*)\u0002([^|]*)\|([^\u0003]*)\u0003/g,(m,s,a,b)=>r1(+a)+' '+r1(+b));}
const mir=d=>map(d,(x,y)=>[240-x,y]);
const mv=(d,dx,dy)=>map(d,(x,y)=>[x+dx,y+dy]);
const sc=(d,cx,cy,sx,sy=sx)=>map(d,(x,y)=>[cx+(x-cx)*sx,cy+(y-cy)*sy]);
const P=(d,f,x='')=>`<path d="${d}" fill="${f}"${x}/>`;
const el=(cx,cy,rx,ry=rx)=>{const k=.5523;return `M${r1(cx-rx)} ${cy} C${r1(cx-rx)} ${r1(cy-ry*k)} ${r1(cx-rx*k)} ${r1(cy-ry)} ${cx} ${r1(cy-ry)} C${r1(cx+rx*k)} ${r1(cy-ry)} ${r1(cx+rx)} ${r1(cy-ry*k)} ${r1(cx+rx)} ${cy} C${r1(cx+rx)} ${r1(cy+ry*k)} ${r1(cx+rx*k)} ${r1(cy+ry)} ${cx} ${r1(cy+ry)} C${r1(cx-rx*k)} ${r1(cy+ry)} ${r1(cx-rx)} ${r1(cy+ry*k)} ${r1(cx-rx)} ${cy}Z`;};
// khối có viền đậm nhạt (dày hơn về phía dưới-phải) + bóng cel
function S(d,fill,shade,o={}){
  const w=o.w||5,id=pre+(++uid),dx=o.dx==null?7:o.dx,dy=o.dy==null?6:o.dy,k=w/5;
  const ink=o.ink||INK;
  let s=o.noInk?'':`<g fill="${ink}" stroke="${ink}" stroke-width="${2*w}" stroke-linejoin="round"><path d="${d}"/><path d="${d}" stroke-width="${r1(1.6*w)}" transform="translate(${r1(1.5*k)} ${r1(2.6*k)})"/></g>`;
  s+=`<clipPath id="${id}"><path d="${d}"/></clipPath>`+P(d,shade||fill)+`<g clip-path="url(#${id})">`;
  if(shade) s+=P(d,fill,` transform="translate(${-dx} ${-dy})"`);
  return s+(o.in||'')+'</g>\n';
}
// nét trong thon hai đầu: polygon khép kín
function T(d,w,o={}){
  const c=o.c||INK,mi=o.min==null?.15:o.min; const tk=d.match(/[MLCQ]|-?\d+(?:\.\d+)?/g); let i=0,cur,cmd,pts=[];
  const rd=()=>[+tk[i++],+tk[i++]];
  while(i<tk.length){ if(/[MLCQ]/.test(tk[i]))cmd=tk[i++];
    if(cmd==='M'){cur=rd();pts.push(cur);cmd='L';continue;}
    const a=cur; let f;
    if(cmd==='L'){const b=rd();f=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];cur=b;}
    else if(cmd==='Q'){const q=rd(),b=rd();f=t=>[0,1].map(k=>(1-t)**2*a[k]+2*t*(1-t)*q[k]+t*t*b[k]);cur=b;}
    else {const q=rd(),e=rd(),b=rd();f=t=>[0,1].map(k=>(1-t)**3*a[k]+3*t*(1-t)**2*q[k]+3*t*t*(1-t)*e[k]+t**3*b[k]);cur=b;}
    for(let n=1;n<=10;n++)pts.push(f(n/10)); }
  const N=pts.length,L=[],R=[],pk=o.peak||.5;
  pts.forEach((p,n)=>{const a=pts[Math.max(0,n-1)],b=pts[Math.min(N-1,n+1)],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1,t=n/(N-1);
    const u=t<pk?t/pk*.5:.5+(t-pk)/(1-pk)*.5; const h=w/2*(mi+(1-mi)*Math.pow(Math.sin(Math.PI*u),.65));
    L.push([p[0]-dy/l*h,p[1]+dx/l*h]);R.unshift([p[0]+dy/l*h,p[1]-dx/l*h]);});
  return `<path d="M${L.concat(R).map(p=>r1(p[0])+' '+r1(p[1])).join(' L')}Z" fill="${c}" stroke="${c}" stroke-width=".8" stroke-linejoin="round"/>`;
}
const both=(f)=>f(d=>d)+f(mir);
/* ---- bộ phận chung ---- */
const HEAD='M120 42 C154 42 173 62 174 92 C175 122 158 150 120 151 C82 150 65 122 66 92 C67 62 86 42 120 42Z';
const HEADJ='M120 42 C156 42 173 60 173 90 C173 108 172 126 162 139 C153 149 138 152 120 152 C102 152 87 149 78 139 C68 126 67 108 67 90 C67 60 84 42 120 42Z';
const TORSO='M88 144 C102 139 138 139 152 144 C160 160 164 190 166 210 C140 215 100 215 74 210 C76 190 80 160 88 144Z';
const EAR='M74 84 C60 77 50 87 54 102 C57 115 68 118 76 112Z';
const ARM='M92 146 C82 149 74 158 70 166 L65 152 L43 157 C44 174 49 189 62 191 C76 191 88 182 96 172Z';
const HAND='M44 158 C38 151 34 142 36 135 C38 131 43 132 44 138 C43 130 45 124 49 125 C53 126 52 132 52 136 C54 128 58 127 60 131 C61 135 59 139 58 143 C61 139 66 139 66 144 C65 151 62 155 62 158Z';
function ears(k){return both(m=>S(m(EAR),k.b,k.d,{dx:3,dy:4,w:4.5})+T(m('M69 92 C61 88 58 96 62 104'),3.6,{c:k.l}));}
function hands(k,g){g=g||k;return both(m=>S(m(HAND),g.b,g.d,{dx:3,dy:3,w:4})+T(m('M45 138 Q47 143 47 146'),2.4)+T(m('M53 137 Q53 142 53 145'),2.4));}
function sleeves(c,sh,o={}){return both(m=>S(m(ARM),c,sh,{in:o.in?o.in(m):'',dx:5,dy:6})+T(m('M70 167 Q72 173 79 176'),3.4)+(o.cuff?S(m('M41 158 L66 151 L68 160 L43 167Z'),o.cuff[0],o.cuff[1],{w:3.4,dx:3,dy:3}):''));}
function bareArms(k,sl){return both(m=>S(m(ARM),k.b,k.d,{dx:5,dy:6})+T(m('M70 167 Q72 173 79 176'),3.4)+(sl?S(m('M94 144 C82 147 74 155 69 164 L62 176 C70 186 82 188 92 180Z'),sl[0],sl[1],{w:4.2,dx:4,dy:5}):''));}
function legs(p,ps,s,ss){return both(m=>S(m('M86 200 L116 200 L115 224 L88 224Z'),p,ps,{dx:5,dy:-14})+S(m('M88 220 C96 217 108 217 115 220 C117 226 117 230 115 231 L86 231 C82 229 83 223 88 220Z'),s,ss,{w:4.2,dx:3,dy:4}));}
const neckShade=(c)=>P('M78 138 C92 164 148 164 162 138 L170 150 C150 176 92 176 74 150Z',c);
function head(k,o={}){const d=o.jaw?HEADJ:HEAD;return ears(k)+S(d,k.b,k.d,{dx:7,dy:5,in:(o.in||'')+P('M80 58 C70 72 70 92 74 104 C78 96 80 74 92 60Z',k.h)});}
/* ---- mặt ---- */
function face(m,k,o={}){
  const ey=o.ey||97,ex=o.ex||23,ox=120,wom=o.lash,bc=o.brow||INK,bw=o.bw||7,my=o.my||132,ny=o.ny||112; let s='';
  const L=ox-ex,R=ox+ex,mm=x=>240-x;
  const cheeks=a=>both(q=>P(q(el(80,118,m==='happy'?10:8,m==='happy'?7:5.5)),k.c,` opacity="${a}"`));
  if(o.noCheek);else if(m==='happy')s+=cheeks(.95);else if(m==='idle')s+=cheeks(.5);
  // mắt
  if(m==='happy'){ s+=both(q=>T(q(`M${L-14} ${ey+6} C${L-9} ${ey-13} ${L+9} ${ey-13} ${L+14} ${ey+6}`),7.5,{min:.45})+(wom?T(q(`M${L-12} ${ey-1} L${L-20} ${ey-5}`),4.5,{peak:.2}):'')); }
  else {
    const h=m==='held',rx=h?14:12,ry=h?16:13.5,pr=h?4.2:6.4,py=m==='sad'?ey+4:ey+1;
    [L,R].forEach((x,n)=>{const q=n?mir:(d=>d),id=pre+'e'+(++uid);
      s+=P(el(x+.6,ey+1,rx+3.6,ry+4),INK)+P(el(x,ey,rx,ry),'#fff')+`<clipPath id="${id}">${P(el(x,ey,rx,ry),'#fff')}</clipPath><g clip-path="url(#${id})">`+
        P(el(x,ey-ry-1,rx+2,7),'#cfd3e6')+(o.iris&&!h?P(el(x+(n?-1:1),py,pr+3,pr+3.4),o.iris):'')+P(el(x+(n?-1:1),py,pr),INK)+P(el(x+(n?-1:1)-2.2,py-2.6,h?1.3:2.2),'#fff')+
        (m==='sad'?P(q(`M${L-20} ${ey-22} L${L+20} ${ey-22} L${L+20} ${ey-9} L${L-20} ${ey-1}Z`),k.d)+T(q(`M${L-18} ${ey-1.5} L${L+18} ${ey-8.6}`),4,{min:.7}):'')+'</g>';
      if(wom)s+=T(q(`M${L-11} ${ey-7} L${L-21} ${ey-14}`),5.5,{peak:.15})+T(q(`M${L-14} ${ey-1} L${L-22} ${ey-4}`),4,{peak:.15});
    });
  }
  // lông mày
  const by=ey+(o.by||-22);
  const B={idle:`M${L-15} ${by+3} C${L-8} ${by-5} ${L+4} ${by-4} ${L+13} ${by+2}`,happy:`M${L-15} ${by-1} C${L-9} ${by-11} ${L+5} ${by-10} ${L+13} ${by-3}`,
    sad:`M${L-17} ${by+8} C${L-9} ${by+5} ${L+3} ${by-3} ${L+13} ${by-9}`,held:`M${L-14} ${by-6} C${L-8} ${by-15} ${L+4} ${by-15} ${L+12} ${by-7}`}[m];
  s+=both(q=>T(q(B),bw,{c:bc,min:.35,peak:.65}));
  // mũi
  const nw=o.nose||1; const nd=sc('M109 111 C108 103 114 99 120 99 C127 99 132 104 131 111 C130 118 111 119 109 111Z',120,110,nw);
  s+=P(mv(nd,0,ny-110),k.n)+P(mv(sc(el(117,106,3.4,2.4),120,110,nw),0,ny-110),k.h)+T(mv(sc('M108 109 C109 119 131 120 132 108',120,110,nw),0,ny-110),3.8,{peak:.6});
  // miệng
  const M=(d)=>mv(d,0,my-132);
  if(m==='idle')s+=T(M(o.smirk||'M106 131 C112 137 126 138 135 130'),4.8,{min:.3,peak:.6})+T(M('M114 141 Q120 143.5 126 141'),2.6,{c:k.l});
  if(m==='happy')s+=S(M('M99 125 C110 129 130 129 141 125 C141 140 133 149 120 149 C107 149 99 140 99 125Z'),'#6b1426',null,{w:3.6,in:P(M('M97 122 C110 128 130 128 143 122 L141 131 C130 134 110 134 99 131Z'),'#fff')+P(M(el(121,148,12,7)),'#ff6b7d')});
  if(m==='sad')s+=T(M('M102 143 C107 126 133 126 138 143'),7,{min:.5})+T(M('M112 147 Q120 143 128 147'),3,{c:k.l})+
     S(mv(`M${L-11} ${ey+14} C${L-18} ${ey+25} ${L-19} ${ey+34} ${L-11} ${ey+35} C${L-3} ${ey+34} ${L-5} ${ey+25} ${L-11} ${ey+14}Z`,o.tx||0,o.ty||0),'#7fd8ff','#3fa4e8',{w:2.8,dx:3,dy:2});
  if(m==='held')s+=S(M(el(120,137,8,9.5)),'#6b1426',null,{w:3.6,in:P(M(el(120,145,7,5)),'#ff6b7d')});
  return s;
}
const SKIN={
 fair:{b:'#ffd8b4',d:'#eda67c',h:'#ffeeda',n:'#ffb795',c:'#ff8d86',l:'#b5613f'},
 peach:{b:'#ffcd9f',d:'#e2945f',h:'#ffe5c6',n:'#fba677',c:'#fb7f6c',l:'#a85530'},
 tan:{b:'#f0b27c',d:'#c97f49',h:'#ffd3a5',n:'#e58f5e',c:'#ea6d55',l:'#8d4623'},
 brown:{b:'#d58f58',d:'#a9622f',h:'#efb784',n:'#c2703d',c:'#d65b41',l:'#733617'}};
const G=(id,c,hide)=>`<g id="${id}"${hide?' display="none"':''}>\n${c}</g>\n`;
function doc(name,o){const f=['idle','happy','sad','held'];
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="480" height="480">\n<title>${name}</title>\n`+G('legs',o.legs)+G('back',o.back)+f.map(m=>G('face-'+m,o.face(m),m!=='idle')).join('')+G('front',o.front||'')+'</svg>\n';}
module.exports={INK,map,S,T,P,el,mir,mv,sc,both,HEAD,HEADJ,TORSO,EAR,ARM,HAND,ears,hands,sleeves,bareArms,legs,neckShade,head,face,SKIN,doc,setPre:p=>{pre=p;uid=0;}};
