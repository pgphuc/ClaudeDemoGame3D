/* gen.js — vẽ 10 nhân vật + mây hôi -> Assets/svg/*.svg.  node src/tools/art/gen.js
 * kit.js: bộ hàm nét/bóng dùng chung; rest.js: 8 nhân vật; env.js: môi trường + icon HUD. */
const fs=require('fs'),K=require('./kit.js');const {S,T,P,el,mir,mv,sc,both,TORSO,SKIN,INK}=K;
const OUT=require('path').join(__dirname,'../../../Assets/svg/');
const C={};
C.lan=['Lan',()=>{const k=SKIN.fair,h='#4a2b3a',hd='#2c1824',hl='#87506a';
 const braid=both(m=>[[72,178,10,11],[71,160,12,13],[70,141,13,14],[69,121,13,14]].map(a=>S(m(el(...a)),h,hd,{w:4,dx:4,dy:4,in:P(m(el(a[0]-4,a[1]-5,4,3)),hl)})+T(m(`M${a[0]-9} ${a[1]-6} Q${a[0]} ${a[1]+3} ${a[0]+8} ${a[1]-4}`),2.8)).join('')
   +S(m('M64 184 C70 187 74 187 80 184 C84 194 78 202 72 206 C66 202 60 194 64 184Z'),h,hd,{w:3.6,dx:3,dy:3})+S(m('M62 180 L82 180 L81 187 L63 187Z'),'#ef3340','#ab1730',{w:3.4,dx:3,dy:3}));
 return {legs:K.legs('#ffd8b4','#eda67c','#ef3340','#ab1730'),
 back:S('M120 34 C166 32 184 66 182 104 C181 126 172 138 164 142 L76 142 C68 138 59 126 58 104 C56 66 74 32 120 34Z',hd)
  +K.sleeves('#fff4e2','#d9bfae',{cuff:['#ef3340','#ab1730']})+K.hands(k)
  +S(TORSO,'#fff4e2','#d9bfae',{in:P('M70 192 L170 192 L170 216 L70 216Z','#e8475a')+P('M140 192 L170 192 L170 216 L148 216Z','#b52a45')+T('M72 192 Q120 197 168 192',3.4)+K.neckShade('#cfae9f')})
  +S('M98 146 L120 164 L142 146 L152 152 L134 176 L120 166 L106 176 L88 152Z','#e8475a','#b52a45',{w:3.4,dx:3,dy:4})
  +S('M112 163 L128 163 L131 186 L120 192 L109 186Z','#ef3340','#ab1730',{w:3.4,dx:4,dy:3})
  +braid+K.head(k,{in:P('M66 80 C84 80 98 70 108 60 C126 74 156 76 176 86 L176 40 L62 40Z',k.d)}),
 face:m=>K.face(m,k,{lash:1,brow:hd,bw:5.5,iris:'#9a5a2c',nose:.8,by:-21}),
 front:S('M120 32 C160 30 180 58 179 98 C173 90 168 80 165 69 C148 68 126 62 112 51 C102 63 88 69 77 71 C71 80 66 90 61 98 C60 58 80 34 120 32Z',h,hd,{dx:5,dy:7,in:P('M82 60 C90 46 104 42 116 42 C106 48 96 56 90 68Z',hl)+P('M128 42 C146 44 156 52 162 62 C150 56 138 54 128 50Z',hl)})
  +T('M114 51 C110 46 111 41 116 36',3.6)+T('M162 67 C159 60 154 54 148 50',3.4)+T('M81 69 C83 62 86 58 90 55',3.2)
  +both(m=>S(m('M118 30 C104 12 84 8 78 14 C72 24 78 42 86 48 C96 46 110 40 118 34Z'),'#ff4250','#b3182f',{dx:5,dy:5,in:P(m('M84 18 C92 16 102 22 106 28 C98 26 90 26 84 28Z'),'#ff9a98')})+T(m('M112 32 Q100 28 92 30'),3.4))
  +S(el(120,32,9,10),'#ff4250','#b3182f',{w:4,dx:3,dy:3})};}];
C.minh=['Minh',()=>{const k=SKIN.tan,b='#2f8df0',bd='#1a55b4',bl='#8fd0ff';
 return {legs:K.legs('#4a5470','#2c3350','#f4f0e6','#b9b2ae'),
 back:K.sleeves('#ff8a26','#c9531a',{cuff:['#39415f','#232844'],in:m=>P(m('M44 172 L70 164 L76 172 L48 182Z'),'#fff2a8')})+K.hands(k)
  +S(TORSO,'#ff8a26','#c9531a',{in:P('M70 184 L170 184 L170 195 L70 195Z','#fff2a8')+P('M146 184 L170 184 L170 195 L149 195Z','#d9b65a')+K.neckShade('#b34812')})
  +S('M96 143 C106 154 134 154 144 143 L152 154 L132 172 L120 160 L108 172 L88 154Z','#39415f','#232844',{w:3.6,dx:3,dy:4})
  +T('M120 164 C121 180 121 196 120 212',4.6,{min:.6})+P(el(125,176,2.4,4),'#ffe27a')+T('M132 200 Q142 202 152 199',3.4)+T('M88 200 Q98 203 108 201',3.4)
  +K.head(k,{jaw:1,in:P('M60 86 C84 76 156 76 180 86 L180 40 L60 40Z',k.d)}),
 face:m=>K.face(m,k,{brow:'#2a1a18',bw:8,nose:1.1,by:-20,ey:101,ny:115,my:134}),
 front:both(m=>T(m('M67 92 C70 118 82 142 100 154'),6,{c:INK,min:.8})+T(m('M67 92 C70 118 82 142 100 154'),2.6,{c:'#5b6790',min:.8}))+S('M108 150 L132 150 L132 160 L108 160Z','#39415f','#232844',{w:3,dx:3,dy:3})
  +`<g transform="translate(0 -8)">`+S('M56 84 C52 40 82 14 122 14 C162 14 188 42 184 84 C160 74 80 74 56 84Z',b,bd,{dx:9,dy:7,in:P('M106 10 L134 10 C140 32 140 56 138 80 L102 80 C100 56 100 32 106 10Z','#fff')+P('M126 10 L134 10 C140 32 140 56 138 80 L128 80 C131 56 130 32 126 10Z','#b9c6e4')+P('M70 58 C70 42 80 30 94 26 C86 36 82 48 82 60Z',bl)})
  +T('M104 18 C99 38 99 56 101 74',3.4)+T('M136 18 C141 38 141 56 139 74',3.4)
  +S('M50 84 C76 66 164 66 190 84 C190 92 186 94 180 93 C158 82 82 82 60 93 C54 94 50 92 50 84Z',b,bd,{dx:3,dy:5,w:4.6,in:P('M66 82 C80 76 96 74 108 74 L108 77 C94 78 80 81 68 86Z',bl)})+'</g>'};}];
Object.assign(C,require('./rest.js')(K));
for(const key in C){K.setPre(key+'_');const o=C[key][1]();fs.writeFileSync(OUT+key+'.svg',K.doc(C[key][0],o));}
K.setPre('st_');
const cl='M34 92 C16 92 10 72 24 64 C16 48 36 36 48 44 C54 24 84 22 90 42 C104 36 118 50 110 64 C124 72 116 92 100 90 C92 100 76 100 70 92 C62 100 44 100 34 92Z';
fs.writeFileSync(OUT+'fx_stink.svg','<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 130 130" width="480" height="480">\n<title>Mùi hôi</title>\n'+S(cl,'#a6db3f','#6a9f22',{dx:6,dy:7,w:5,in:P('M30 68 C26 56 38 48 50 52 C46 56 38 60 36 70Z','#dcf786')+P('M62 42 C68 34 80 34 84 42 C76 42 70 44 66 50Z','#dcf786')})+T('M48 84 C40 76 56 70 48 60',5,{c:'#4c7a14',min:.5})+T('M68 82 C60 73 77 66 68 55',5,{c:'#4c7a14',min:.5})+T('M89 84 C81 76 97 70 89 61',5,{c:'#4c7a14',min:.5})+'</svg>\n');
console.log(Object.keys(C).join());
