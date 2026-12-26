/* env.js — vẽ môi trường và icon HUD -> Assets/svg/env_*.svg, fx_*.svg.  node src/tools/art/env.js
 * Toạ độ env_bus, env_platform = đúng px khung logic 1280x720. data-out = cỡ PNG (render_svg.js).
 * Nền dùng viền SOFT mảnh và màu dịu; đồ tương tác dùng INK như nhân vật. */
'use strict';
const fs=require('fs'),path=require('path'),K=require('./kit.js');
const {S,T,P,el,map,both,INK,SKIN}=K;
const OUT=path.join(__dirname,'../../../Assets/svg/');
const SOFT='#5b5163',BUSINK='#332838';
const rr=(x,y,w,h,r)=>`M${x+r} ${y} L${x+w-r} ${y} Q${x+w} ${y} ${x+w} ${y+r} L${x+w} ${y+h-r} Q${x+w} ${y+h} ${x+w-r} ${y+h} L${x+r} ${y+h} Q${x} ${y+h} ${x} ${y+h-r} L${x} ${y+r} Q${x} ${y} ${x+r} ${y}Z`;
const mb=d=>map(d,(x,y)=>[1280-x,y]);           // đối xứng qua trục xe
const lr=f=>f(d=>d,0)+f(mb,1);
const R=(x,y,w,h,f,o='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"${o}/>`;
const nat=(d,a,b,o={})=>S(d,a,b,{ink:SOFT,w:2.2,dx:7,dy:7,...o});
const t=(d,w,c=SOFT,o={})=>T(d,w,{c,...o});
const shadow=(cx,cy,rx,ry)=>P(el(cx,cy,rx,ry),'#3b3348',' opacity=".2"');
const E={};
const add=(key,title,vb,scale,body)=>{K.setPre(key+'_');E[key]=[title,vb,scale,body()];};

/* ---- đường: 1 ô cao 196.6 px = 3 đơn vị thế giới, lặp dọc liền mạch ---- */
add('env_road','Đường và lề',[0,0,1280,196.6],1.25,()=>{
  let s=R(0,0,1280,196.6,'#b9c99f');
  const tuft=(x,y)=>t(`M${x} ${y} Q${x-2} ${y-6} ${x-6} ${y-9}`,3,'#9fb385')+t(`M${x+2} ${y} Q${x+2} ${y-8} ${x+3} ${y-12}`,3,'#9fb385')+t(`M${x+4} ${y} Q${x+6} ${y-5} ${x+10} ${y-8}`,3,'#9fb385');
  s+=P(el(70,60,48,15),'#c5d3ac')+P(el(150,146,40,13),'#aebf93')+P(el(1206,52,44,14),'#aebf93')+P(el(1130,140,46,15),'#c5d3ac');
  s+=[[36,40],[168,36],[96,112],[24,166],[190,178],[1096,44],[1240,96],[1160,86],[1100,176],[1250,180]].map(a=>tuft(...a)).join('');
  s+=lr((m,n)=>{const X=(x,w)=>n?1280-x-w:x; // vỉa hè + bó vỉa
    return R(X(212,56),0,56,196.6,'#dfd3bf')+R(X(210,3),0,3,196.6,SOFT)+[0,65.53,131.07].map((y,i)=>R(X(213,55),y+(y?-1:0),55,2,'#c9bba5')+R(X(i%2?232:248,2),y,2,65.6,'#c9bba5')).join('')
      +R(X(268,14),0,14,196.6,'#cbbfae')+R(X(268,4),0,4,196.6,'#eae0cf')+R(X(281,3.5),0,3.5,196.6,SOFT)+[49,147.3].map(y=>R(X(268,13),y,13,2,'#a89b8d')).join('');});
  s+=R(284.5,0,711,196.6,'#a5a0ad')+lr((m,n)=>R(n?978:284.5,0,17.5,196.6,'#9993a3'));
  s+=[[300,30],[345,84],[318,150],[352,176],[930,24],[968,92],[940,160],[985,130]].map(a=>P(el(a[0],a[1],3,1.8),'#928c9d')).join('');
  s+=lr(m=>[24,122.3].map(y=>P(m(rr(327,y,9,50,3)),'#e9e0cc')).join(''));
  return s;});

/* ---- xe cắt nóc ---- */
const ROWY=[0,1,2,3].map(r=>146+r*104.86), GOLD='#e3b665',GOLDD='#b98945',GOLDH='#f3d596',GLASS='#bfe0e8',GLASSD='#8fbccb';
add('env_bus','Xe buýt',[340,24,600,548],1.75,()=>{
  let s=P(rr(362,46,566,518,34),'#3b3348',' opacity=".25"');
  s+=lr(m=>[128,424].map(y=>S(m(rr(351,y,26,68,8)),'#5a5265','#3d3647',{ink:BUSINK,w:2.4,dx:4,dy:4,in:[14,28,42,56].map(k=>R(340,y+k,30,2.5,'#3d3647')+R(910,y+k,30,2.5,'#3d3647')).join('')})).join(''));
  s+=lr(m=>S(m('M366 92 C352 84 346 92 348 104 C352 110 360 108 366 104Z'),GOLD,GOLDD,{ink:BUSINK,w:2.4,dx:2,dy:3})); // gương
  const body='M410 34 C520 29 760 29 870 34 C900 36 914 52 916 80 L917 540 Q917 556 900 556 L380 556 Q363 556 363 540 L364 80 C366 52 380 36 410 34Z';
  s+=S(body,GOLD,GOLDD,{ink:BUSINK,w:3.4,dx:5,dy:6,in:P('M412 38 C520 33 760 33 868 38 L868 42 C760 37 520 37 412 42Z',GOLDH)+R(363,90,4,440,GOLDH)});
  // đèn + kính lái
  s+=lr(m=>S(m('M376 64 C378 50 392 43 408 44 C412 54 402 66 384 70 C378 70 376 68 376 64Z'),'#fff3c4','#e8c46c',{ink:BUSINK,w:2.4,dx:2,dy:3}));
  s+=S('M440 47 C560 42 720 42 840 47 L856 74 C720 69 560 69 424 74Z',GLASS,GLASSD,{ink:BUSINK,w:2.6,dx:0,dy:6,in:P('M470 40 L500 40 L478 80 L446 80Z','#e3f4f6')+P('M516 40 L526 40 L504 80 L494 80Z','#e3f4f6')});
  // lòng xe
  let floor='';for(let y=112;y<520;y+=34)floor+=R(390,y,500,1.6,'#e2d8c9');
  s+=S(rr(397,80,486,443,16),'#efe7da','#cfc2b0',{ink:BUSINK,w:2.6,dx:-6,dy:-9,in:floor});
  // lối đi: thảm gân chạy thẳng ra cửa
  let rib='';for(let x=604;x<684;x+=12)rib+=R(x,140,2.4,408,'#c6b8a5');
  s+=P('M604 132 L676 132 Q688 132 688 144 L688 558 L592 558 L592 144 Q592 132 604 132Z','#bcae9c')+P('M606 135 L674 135 Q685 135 685 146 L685 558 L595 558 L595 146 Q595 135 606 135Z','#d8ccbb')+rib;
  // ô cửa sổ cạnh từng ghế ngoài
  s+=lr((m,n)=>ROWY.map(y=>S(m(rr(367.5,y-41,23,82,6)),GLASS,GLASSD,{ink:BUSINK,w:2.4,dx:n?3:-3,dy:3,in:P(m(`M366 ${y-20} L392 ${y-38} L392 ${y-28} L366 ${y-10}Z`),'#e3f4f6')+P(m(`M366 ${y+28} L392 ${y+10} L392 ${y+15} L366 ${y+33}Z`),'#e3f4f6')})).join(''));
  // đuôi xe: hai mảng vách, chừa cửa ở giữa
  s+=lr(m=>S(m('M364 528 L584 528 L584 556 L380 556 Q364 556 364 540Z'),GOLD,GOLDD,{ink:BUSINK,w:2.6,dx:0,dy:7,in:R(300,529,700,3.5,GOLDH)})+S(m(rr(376,535,24,12,5)),'#e0705f','#ab4338',{ink:BUSINK,w:2,dx:2,dy:3}));
  s+=P('M586 548 L694 548 L694 556 L586 556Z','#b3a491');
  return s;});
add('env_door','Cánh cửa xe',[0,0,62,42],2,()=>S(rr(4,4,53,32,5),'#d98e62','#a8603c',{ink:BUSINK,w:2.6,dx:3,dy:5,in:P('M4 5 L58 5 L58 8 L4 8Z','#f0b48c')})+S(rr(12,10,37,15,4),GLASS,GLASSD,{ink:BUSINK,w:1.8,dx:2,dy:3,in:P('M20 8 L27 8 L18 28 L11 28Z','#e3f4f6')}));

/* ---- ghế: khung 100x108 px, tâm = tâm ô thả ---- */
function seat(a,b,h,st,extra=''){
  return extra+P(rr(8,20,86,86,16),'#3b3348',' opacity=".18"')
  +S(rr(14,9,72,58,17),a,b,{ink:BUSINK,w:3,dx:5,dy:4,in:P('M22 26 C22 18 28 14 38 14 L52 14 C40 17 32 22 29 34Z',h)})
  +S(rr(30,4,40,15,7),a,b,{ink:BUSINK,w:2.4,dx:3,dy:4})
  +`<path d="M25 58 L25 34 Q25 25 34 25 L66 25 Q75 25 75 34 L75 58" fill="none" stroke="${st}" stroke-width="1.8" stroke-dasharray="5 3.4" stroke-linecap="round"/>`+T('M50 27 Q51 42 50 56',2.4,{c:b})
  +S('M13 56 C36 51 64 51 87 56 C92 66 94 82 93 92 Q92 101 82 101 L18 101 Q8 101 7 92 C6 82 8 66 13 56Z',a,b,{ink:BUSINK,w:3,dx:4,dy:9,in:P('M17 62 C28 58 40 57 50 57 C38 61 26 64 20 74Z',h)})
  +`<path d="M16 86 Q50 91 84 86" fill="none" stroke="${st}" stroke-width="1.8" stroke-dasharray="5 3.4" stroke-linecap="round"/>`
  +[37,63].map(x=>P(el(x,73,2.6,2.2),b)).join('')
  +both(m=>{const q=d=>m===undefined?d:map(m(map(d,(x,y)=>[x+70,y])),(x,y)=>[x-70,y]);return S(q('M5 58 Q4 52 10 52 Q16 52 16 58 L16 82 Q16 88 10 88 Q4 88 4 82Z'),'#7d7590','#5d5570',{ink:BUSINK,w:2.2,dx:2,dy:3});});
}
add('env_seat','Ghế trống',[0,0,100,108],2,()=>seat('#86a0cb','#6079a8','#afc3e4','#d3def2'));
add('env_seat_on','Ghế đang trỏ tới',[0,0,100,108],2,()=>seat('#ffdc72','#e0a03c','#fff4c2','#ffffff',P(rr(1,1,98,106,18),'#fff6cf',' opacity=".95"')));
add('env_zone','Vùng hôi',[0,0,100,105],1.5,()=>{let s='';for(let i=0;i<4;i++)for(let j=0;j<4;j++)s+=R(i*25,j*26.25,25,26.25,(i+j)%2?'#6fa324':'#c3ec5c',` opacity="${(i+j)%2?.82:.74}"`);
  return s+T('M25 40 C17 32 33 26 25 16',4,{c:'#3f6b10',min:.5})+T('M75 40 C67 32 83 26 75 16',4,{c:'#3f6b10',min:.5})+T('M50 94 C42 86 58 80 50 70',4,{c:'#3f6b10',min:.5});});

/* ---- tài xế: dùng khung và khuôn mặt của khách, đồng phục + mũ lưỡi trai + vô lăng ---- */
add('env_driver','Tài xế',[0,6,240,240],1.1,()=>{const k={...SKIN.fair,b:'#f6cfab',d:'#d9a079'},u='#8d9bb0',ud='#66738a',c='#56617a',cd='#3b445a';
  const arm=both(m=>S(m('M92 148 C74 150 62 164 60 182 C60 196 70 204 86 202 L98 178Z'),u,ud,{dx:5,dy:6}));
  return S(rr(62,96,116,112,22),'#7a7186','#575063',{dx:6,dy:6})
  +S(K.TORSO,u,ud,{in:K.neckShade(ud)})+S('M96 143 L120 160 L144 143 L152 152 L134 172 L120 162 L106 172 L88 152Z','#c9d1dd','#99a4b6',{w:3.6,dx:3,dy:4})+S('M113 160 L127 160 L131 196 L109 196Z',c,cd,{w:3.4,dx:4,dy:3})
  +arm+K.head(k,{jaw:1,in:P('M60 92 C84 84 156 84 180 92 L180 40 L60 40Z',k.d)})
  +K.face('idle',k,{ey:101,ny:116,my:136,by:-20,brow:'#6d6a78',bw:7,nose:1.1})
  +both(m=>S(m('M66 82 C61 94 61 106 66 114 L74 108 C72 98 74 90 78 84Z'),'#8a8794','#64616f',{w:3.2,dx:2,dy:3}))
  +S('M58 66 C44 40 74 16 120 16 C166 16 196 40 182 66 C160 56 80 56 58 66Z',c,cd,{dx:8,dy:7,in:P('M72 48 C78 34 94 26 112 25 C98 32 88 40 84 52Z','#7f8ba6')})
  +S('M62 64 C84 54 156 54 178 64 L177 77 C156 68 84 68 63 77Z','#d9c07e','#a98c4c',{w:3.6,dx:3,dy:5})
  +S('M64 78 C84 68 156 68 176 78 C178 88 170 92 160 89 C140 83 100 83 80 89 C70 92 62 88 64 78Z',cd,'#262d3f',{w:4,dx:3,dy:4,in:P('M80 80 C94 76 110 75 122 75 C108 79 94 82 84 85Z','#66718c')})
  +S('M120 30 L133 35 C133 47 128 53 120 57 C112 53 107 47 107 35Z','#e8c766','#b08f38',{w:3,dx:3,dy:3})
  // vô lăng + tay
  +`<path d="${el(120,204,54,28)}" fill="none" stroke="${INK}" stroke-width="19"/><path d="${el(120,204,54,28)}" fill="none" stroke="#6a6275" stroke-width="10"/><path d="M70 196 C84 180 104 174 126 174" fill="none" stroke="#9a92a6" stroke-width="3.4" stroke-linecap="round"/>`
  +S(rr(104,196,32,18,8),'#6a6275','#4a4354',{w:3.6,dx:3,dy:3})
  +both(m=>S(m('M62 182 C70 174 82 176 86 184 C90 194 84 204 74 206 C62 207 54 200 55 192Z'),'#f3efe6','#c2bbb4',{w:4,dx:3,dy:4})+T(m('M66 190 Q72 193 74 199'),2.6)+T(m('M73 186 Q79 189 81 195'),2.6));});

/* ---- bến chờ (mờ đi khi xe chạy) + biển trạm ---- */
add('env_platform','Bến chờ',[216,588,848,132],1.5,()=>{let s='';
  for(let y=626,r=0;y<720;y+=32,r++){s+=R(216,y,848,2,'#cdbfa7');for(let x=250+(r%2)*48;x<1060;x+=96)s+=R(x,y,2,32,'#cdbfa7');}
  return S('M222 600 Q222 594 230 594 L1050 594 Q1058 594 1058 600 L1058 740 L222 740Z','#e6dac4','#cdbfa7',{ink:SOFT,w:2.6,dx:3,dy:0,in:s+R(216,592,848,12,'#f2e9d6')+R(216,604,848,2,'#b9aa94')+R(216,609,848,9,'#e6c678')+[...Array(18)].map((_,i)=>R(236+i*48,609,3,9,'#e6dac4')).join('')});});
add('env_sign','Biển trạm xe',[0,0,70,150],2,()=>shadow(36,142,24,6)+S(rr(31,56,8,84,3),'#a79fb0','#7f7789',{ink:SOFT,w:2.2,dx:2,dy:2})+S(rr(22,134,26,9,4),'#8b8396','#686073',{ink:SOFT,w:2.2,dx:2,dy:3})
  +S(rr(8,6,54,58,12),'#7f9cc4','#5b769f',{ink:SOFT,w:2.6,dx:4,dy:5,in:P('M12 24 C12 14 18 10 28 10 L36 10 C24 14 18 20 17 32Z','#a9c0df')})
  +S(rr(18,18,34,31,6),'#f6efdf','#d3c8b3',{ink:SOFT,w:1.8,dx:2,dy:3})+P(rr(22,23,26,11,2),'#7f9cc4')+P(el(25,42,2.6),'#5b5163')+P(el(45,42,2.6),'#5b5163')+P(rr(23,49,6,6,2),SOFT)+P(rr(41,49,6,6,2),SOFT));

/* ---- cây + vật ven đường ---- */
const trunk=(x,y,h)=>nat(`M${x-7} ${y-h} L${x+7} ${y-h} C${x+7} ${y-12} ${x+9} ${y-5} ${x+14} ${y} L${x-14} ${y} C${x-9} ${y-5} ${x-7} ${y-12} ${x-7} ${y-h}Z`,'#a98d76','#836a58',{dx:4,dy:0});
add('env_tree1','Cây tán tròn',[0,0,130,160],1.6,()=>shadow(68,150,42,9)+trunk(65,150,44)
  +nat('M26 104 C8 100 4 78 18 68 C12 46 32 32 46 36 C54 14 88 14 94 36 C114 34 126 56 114 72 C126 86 116 106 98 104 C90 118 66 118 60 108 C50 116 32 114 26 104Z','#9fba85','#7d9b69',{dx:8,dy:9,in:P('M24 66 C24 50 38 42 50 46 C40 52 32 60 32 72Z','#b9cf9f')+P('M58 34 C64 24 80 24 86 34 C76 32 66 36 62 44Z','#b9cf9f')})+t('M46 78 Q54 86 64 80',3,'#7d9b69')+t('M78 64 Q86 72 95 65',3,'#7d9b69')+t('M70 96 Q77 102 85 96',3,'#6b8759'));
add('env_tree2','Cây tầng',[0,0,110,170],1.6,()=>shadow(57,160,36,8)+trunk(55,160,34)
  +nat('M55 74 L98 124 C102 132 94 136 86 133 C76 140 66 134 55 137 C44 134 34 140 24 133 C16 136 8 132 12 124Z','#8fb09a','#6c8f7b',{dx:8,dy:6})
  +nat('M55 40 L89 86 C92 94 84 97 77 94 C70 100 62 95 55 98 C48 95 40 100 33 94 C26 97 18 94 21 86Z','#97b8a2','#739682',{dx:7,dy:6,in:P('M48 52 L30 82 C36 84 42 80 44 74Z','#b4cfbb')})
  +nat('M55 10 C58 10 60 14 78 48 C80 55 74 57 68 55 C64 60 59 57 55 59 C51 57 46 60 42 55 C36 57 30 55 32 48 C50 14 52 10 55 10Z','#9fbfa9','#7a9d88',{dx:6,dy:5,in:P('M50 20 L38 44 C44 46 48 42 50 36Z','#bcd5c3')}));
add('env_tree3','Cây hoa',[0,0,130,150],1.6,()=>shadow(68,141,40,8)+trunk(65,141,48)+t('M64 106 Q52 98 46 88',7,'#836a58',{min:.5})
  +nat('M22 92 C4 86 6 62 22 58 C22 38 42 30 54 36 C64 20 92 22 98 42 C118 42 126 64 112 76 C116 94 98 104 86 96 C76 106 58 106 52 96 C42 102 28 102 22 92Z','#d9b6b2','#b98f90',{dx:8,dy:8,in:P('M26 60 C28 46 40 40 50 44 C40 50 34 58 34 68Z','#ead0ca')+[[44,72],[70,50],[92,66],[66,84],[100,84]].map(a=>P(el(a[0],a[1],3.6,3.2),'#f3e3d8')).join('')})+t('M56 66 Q64 73 72 67',3,'#b98f90'));
add('env_bush','Bụi cây',[0,0,96,62],1.6,()=>shadow(49,54,40,6)
  +nat('M12 52 C0 44 6 28 20 30 C22 14 42 10 50 20 C60 8 80 14 80 30 C94 30 96 46 86 52 C70 56 28 56 12 52Z','#a9bf8a','#86a06c',{dx:6,dy:7,in:P('M18 34 C20 24 30 20 38 24 C30 28 26 32 26 40Z','#c2d3a5')+[[36,38],[60,30],[72,42]].map(a=>P(el(a[0],a[1],3.4,3.2),'#e8c9b4')).join('')})+t('M44 40 Q50 46 57 41',2.6,'#86a06c'));
add('env_lamp','Đèn đường',[0,0,56,160],1.6,()=>shadow(29,152,18,5)+nat(rr(25,42,7,106,3),'#9d95a6','#79717f',{dx:2,dy:2})+nat(rr(18,142,21,10,4),'#8b8396','#686073',{dx:2,dy:3})
  +nat('M16 18 L40 18 L36 44 L20 44Z','#f4e6b8','#d8bf7c',{dx:4,dy:4})+nat('M12 18 C14 8 22 4 28 4 C34 4 42 8 44 18Z','#8b8396','#686073',{dx:4,dy:4}));
add('env_bench','Ghế đá',[0,0,96,60],1.6,()=>shadow(49,54,42,5)+nat(rr(14,30,8,24,2),'#8b8396','#686073',{dx:2,dy:2})+nat(rr(74,30,8,24,2),'#8b8396','#686073',{dx:2,dy:2})
  +nat(rr(8,8,80,9,4),'#c9a98a','#a3856a',{dx:3,dy:3})+nat(rr(8,20,80,9,4),'#c9a98a','#a3856a',{dx:3,dy:3})+nat(rr(4,33,88,10,4),'#d4b696','#a3856a',{dx:3,dy:4}));
add('env_hydrant','Trụ nước',[0,0,48,64],1.6,()=>shadow(25,58,17,4)+nat(rr(6,26,36,11,5),'#c98f82','#a16a60',{dx:3,dy:3})+nat('M14 56 L14 24 C14 8 34 8 34 24 L34 56Z','#d69c8e','#a8705f',{dx:5,dy:3,in:P('M17 28 C17 18 22 15 26 15 C22 19 21 24 21 32Z','#e9bdb0')})+nat(rr(10,51,28,7,3),'#c98f82','#a16a60',{dx:3,dy:2})+nat(el(24,34,5.5),'#f0dcc8','#c9ae98',{w:1.8,dx:2,dy:2}));

/* ---- icon ---- */
add('fx_arrow','Mũi tên chỉ người',[0,0,80,80],1.8,()=>S('M29 10 Q29 6 33 6 L47 6 Q51 6 51 10 L51 32 L66 32 Q74 33 69 40 L45 68 Q40 73 35 68 L11 40 Q6 33 14 32 L29 32Z','#ffd23a','#e0952a',{w:5,dx:5,dy:5,in:P('M33 10 L39 10 L38 38 L20 38 L18 35 L33 35Z','#fff2a8')}));
add('fx_thumb','Ngón cái',[0,0,120,120],1.2,()=>S('M42 52 C52 42 56 30 56 18 C58 8 74 8 76 22 C77 32 74 40 72 46 L98 46 C108 47 110 60 102 63 C108 67 107 78 99 80 C103 85 101 94 93 95 C95 101 91 107 84 107 L58 107 C50 107 46 103 40 101Z','#ffcd9f','#e2945f',{w:5,dx:5,dy:5,in:P('M60 18 C62 12 68 13 68 20 C67 32 62 44 52 54 L46 58 C56 46 60 32 60 18Z','#ffe5c6')})
  +T('M80 64 Q92 66 102 63',3.6)+T('M80 80 Q90 82 99 80',3.6)+T('M78 95 Q86 97 93 95',3.4)+S('M12 50 L38 47 Q42 47 42 51 L43 102 Q43 106 39 106 L14 106 Q10 106 10 102 L9 54 Q9 50 12 50Z','#2f8df0','#1a55b4',{w:5,dx:5,dy:5,in:P('M12 54 L24 52 L22 78 L12 80Z','#8fd0ff')}));
const STAR='M60 10 Q64 10 66 15 L78 40 L105 44 Q113 46 107 53 L88 72 L93 99 Q93 107 85 104 L60 91 L35 104 Q27 107 27 99 L32 72 L13 53 Q7 46 15 44 L42 40 L54 15 Q56 10 60 10Z';
add('fx_star','Sao đạt',[0,0,120,116],1.6,()=>S(STAR,'#ffd23a','#e0952a',{w:5.5,dx:8,dy:8,in:P('M56 20 L46 46 L20 50 C32 54 44 54 52 50 C58 42 60 32 56 20Z','#fff2a8')}));
add('fx_star_off','Sao chưa đạt',[0,0,120,116],1.6,()=>S(STAR,'#dccfb8','#bcad95',{w:5.5,dx:8,dy:8,ink:'#8d8090'}));

for(const key in E){const [title,vb,sc,body]=E[key];
  fs.writeFileSync(OUT+key+'.svg',`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}" width="${vb[2]}" height="${vb[3]}" preserveAspectRatio="none" data-out="${Math.round(vb[2]*sc)}x${Math.round(vb[3]*sc)}">\n<title>${title}</title>\n${body}</svg>\n`);}
console.log(Object.keys(E).join());
