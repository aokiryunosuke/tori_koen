(()=>{'use strict';const N=192,canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d',{alpha:false}),ground=document.createElement('canvas'),g=ground.getContext('2d');canvas.width=canvas.height=N;ground.width=ground.height=N;ctx.imageSmoothingEnabled=false;const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches,rand=(a,b)=>a+Math.random()*(b-a);let leaves=[],air=[],birds=[],pendingMate=null,pendingSparrows=null,sparrowFlockSequence=0,pairSequence=0,initialPile=null,shapeIndex=0,clock=0,fallPhase='quiet',fallTimer=rand(2,5),fallDuration=0,fallIntensity=0,nextLeaf=1,elapsed=0,last=0,rendered=0,paused=reduced,speed=1,amount=6,gust=null,nextGust=rand(16,32),nextSweep=rand(30,45),windX=2,windY=.3,windAngle=.14,targetAngle=.14,windStrength=2,targetStrength=2,windChange=rand(5,12),nextBird=rand(1,2.5),flockPhase='visiting',flockTimer=rand(28,44);const CALL_RATE=2;const MAX_AIR=120,MAX_REST=360,MAX_BIRDS=8;const birdScale={pigeon:1.28,sparrow:.7,wagtail:.72};
// One world-space light: upper left to lower right. Offsets never rotate with a bird.
const light={x:1,y:1};
function shadowOffset(height){const d=Math.round(height);return{x:light.x*d,y:light.y*d}}
let voiceSequence=0;
const profiles=[
 {name:'broad-entire',w:110,h:76,cut:1,c:.50,n:.055,left:1,right:1,drop:12,base:42,stem:79,phase:0},
 {name:'shallow-bilobed',w:104,h:88,cut:17,c:.50,n:.035,left:1,right:1,drop:20,base:43,stem:82,phase:1},
 {name:'deep-bilobed',w:96,h:100,cut:48,c:.51,n:.032,left:1,right:1,drop:26,base:50,stem:87,phase:2},
 {name:'left-large',w:106,h:85,cut:22,c:.57,n:.032,left:1.08,right:.78,drop:18,base:44,stem:75,phase:3},
 {name:'right-large',w:105,h:90,cut:26,c:.43,n:.04,left:.78,right:1.06,drop:25,base:48,stem:85,phase:4},
 {name:'narrow-tall',w:76,h:104,cut:25,c:.48,n:.035,left:1,right:.96,drop:10,base:38,stem:88,phase:5},
 {name:'wide-kidney',w:115,h:72,cut:9,c:.51,n:.05,left:.99,right:1,drop:33,base:55,stem:80,phase:6},
 {name:'round-small',w:82,h:75,cut:12,c:.49,n:.05,left:1,right:1.05,drop:24,base:46,stem:66,phase:7},
 {name:'uneven-double',w:102,h:92,cut:35,c:.55,n:.045,left:1.04,right:.92,drop:29,base:50,stem:84,phase:8},
 {name:'soft-multilobed',w:108,h:90,cut:28,c:.49,n:.035,left:.97,right:1.04,drop:18,base:44,stem:79,phase:9,extra:true}
];;
function quantize(c){const p=c.getContext('2d'),im=p.getImageData(0,0,c.width,c.height);for(let i=0;i<im.data.length;i+=4)im.data[i+3]=im.data[i+3]<128?0:255;p.putImageData(im,0,0)}
const leafSprites=profiles.map((profile,index)=>{const base=document.createElement('canvas');base.width=base.height=24;const p=base.getContext('2d');p.translate(12,13);p.scale(.09,.09);const edge=[];for(let i=0;i<=90;i++){const t=i/90,a=-Math.PI+t*Math.PI,asym=profile.left+(profile.right-profile.left)*t,notch=profile.cut*Math.exp(-(((t-profile.c)/profile.n)**2)),extra=profile.extra?13*Math.exp(-(((t-.23)/.025)**2))+10*Math.exp(-(((t-.78)/.025)**2)):0;edge.push([Math.cos(a)*profile.w*asym,12+Math.sin(a)*profile.h+notch+extra+profile.drop*Math.abs(Math.cos(a))**3])}p.beginPath();p.moveTo(0,21);p.bezierCurveTo(-15,profile.base,-profile.w*.58,profile.base+9,...edge[0]);for(const v of edge)p.lineTo(...v);p.bezierCurveTo(profile.w*.58,profile.base+9,17,profile.base,0,21);p.closePath();p.fillStyle=['#d4ac3b','#e0bc45','#c99b2f','#d8b440','#bca044'][index%5];p.fill();p.save();p.clip();p.strokeStyle='#ac862f';p.lineWidth=7;for(let i=1;i<7;i++){const v=edge[Math.floor(i/7*90)];p.beginPath();p.moveTo(0,22);p.lineTo(...v);p.stroke()}p.restore();p.strokeStyle='#987f3c';p.lineWidth=10;p.beginPath();p.moveTo(0,21);p.lineTo(-2,profile.stem);p.stroke();quantize(base);const turns=[];for(let i=0;i<8;i++){const c=document.createElement('canvas');c.width=c.height=32;const q=c.getContext('2d');q.imageSmoothingEnabled=false;q.translate(16,16);q.rotate(i*Math.PI/4);q.drawImage(base,-12,-12);quantize(c);turns.push(c)}return turns});
const leafShadowSprites=leafSprites.map(turns=>turns.map(base=>{const c=document.createElement('canvas');c.width=base.width;c.height=base.height;const p=c.getContext('2d');p.drawImage(base,0,0);p.globalCompositeOperation='source-in';p.fillStyle='#30291e';p.fillRect(0,0,c.width,c.height);return c}));
// Cached poses: walk 0–3, peck 4, scan 5–6, preen 7–8, ruffle 9,
// dust-bath 10–11, seed handling 12, upright alert 13.
const birdSprites={};
function pigeonLegPose(phase,index,walking){
 if(!walking)return{upperX:0,upperY:23,toeX:0,toeY:24,featherY:21};
 const q=(phase+index*2)%4,lift=q===3?1:0;
 return{upperX:[1,0,-1,1][q],upperY:23-lift,toeX:[3,1,-1,2][q],toeY:24-lift,featherY:21-lift};
}

// A head cycle spans two foot poses (one alternating step). Distance, not time,
// drives it: the head holds while the body covers 70% of the step, then thrusts.
function pigeonHeadOffset(step){
 const phase=((step%2)+2)%2,hold=1.4,retreat=hold/.65;
 if(phase<=hold)return 1-phase/.65;
 const t=(phase-hold)/(2-hold),ease=t*t*(3-2*t);
 return 1-retreat+retreat*ease;
}
function makeBirdSprite(type,frame,eyeMode='open',walkHead=null,court=0){
 const c=document.createElement('canvas');c.width=40;c.height=28;const p=c.getContext('2d'),peck=frame===4,phase=frame<4?frame:0,preen=frame===7||frame===8,bath=frame===10||frame===11||(type==='sparrow'&&frame===14),crouch=type==='pigeon'&&frame>=14&&frame<20?Math.min(3,frame-13):0;
 let bodyOffset=type==='pigeon'?!crouch?(frame>=20?0:frame<4?1:2):0:type==='sparrow'?!bath?2:0:1;const dot=(color,x,y,w=1,h=1)=>{p.fillStyle=color;p.fillRect(x,y+bodyOffset,w,h)};
 const head=(x,y,back)=>{p.save();p.translate(x,y);if(back){p.translate(5,0);p.scale(-1,1)}
 if(type==='pigeon'){dot('#647275',0,1,5,3);dot('#647275',1,4,4,1);dot('#778587',1,0,3,4);if(eyeMode==='closed'||frame===17){dot('#647275',1,1,2,2);dot('#3e4b4d',1,2,2,1)}else if(eyeMode==='membrane'){dot('#bbc2b4',1.75,1.75,1.5,1.5)}else{dot('#d89b4c',1.75,1.75,1.5,1.5);dot('#202a2d',2,2)}dot('#e0ddd1',4,3,1,1);dot('#555b59',5,3,2,1)}
 else if(type==='sparrow'){dot('#8d5437',-1,0,6,4);dot('#9f6540',0,-1,4,1);dot('#e8dbb6',-1,4,6,4);dot('#262d28',1,5,2,2);dot('#262d28',3,2);dot('#262d28',5,3,3,frame===12?1:2);dot('#31332a',3,7,2,2)}
 else{dot('#414a49',0,0,6,2);dot('#e9e9db',-1,2,7,5);dot('#303a3a',1,3,5,1);dot('#111e22',3,3);dot('#303a3a',5,4,4,1);dot('#303a3a',0,6,4,3)}p.restore()};
 if(type==='pigeon'){
  // Courtship enlarges the crop and breast, not the tail silhouette.
  if(crouch){
   p.save();p.translate(0,crouch===1?-2:crouch===2?-1:0);
   // The belly supports the body, with a rounded breast, folded wings and a raised head.
   dot('#424b4e',3,19,10,2);dot('#737d81',5,21,8,1);
   dot('#737d81',14,11,9,1);dot('#8b9496',11,12,15,2);dot('#8b9496',10,14,18,2);dot('#8b9496',9,16,21,5);dot('#737d81',10,21,19,1);dot('#737d81',12,22,16,1);dot('#737d81',15,23,10,1);
   dot('#a4abad',12,13,10,2);dot('#949e9f',11,15,13,4);dot('#8b9496',13,19,11,2);dot('#b0b5b2',14,13,7,1);
   dot('#353d43',13,15,2,2);dot('#353d43',15,17,2,2);dot('#353d43',17,19,2,1);dot('#353d43',18,14,2,2);dot('#353d43',20,16,2,2);dot('#353d43',22,18,2,2);
   dot('#647275',24,10,5,10);dot('#8b9496',26,17,5,3);dot('#737d81',26,20,3,2);dot('#52645c',24,11,4,5);dot('#71616e',26,14,2,3);
   head(25,frame===19?5:crouch===1?6:7,frame===18);
   if(crouch===1){dot('#b57a70',18,24,2,1);dot('#b57a70',21,24,2,1)}p.restore();
  }else{
  if(frame<4){
   // Sloped back and tapered breast for walking; keep seated and fluffed poses round.
   dot('#424b4e',2,17,11,2);dot('#737d81',7,16,9,3);dot('#8b9496',16,9,8,2);dot('#8b9496',13,11,12,2);dot('#8b9496',10,13,16,3);dot('#8b9496',11,16,15,2);dot('#737d81',14,18,10,2);dot('#737d81',17,20,5,1);dot('#a4abad',15,11,7,1);dot('#949e9f',12,14,11,3);
  }else{dot('#424b4e',2,15,10,3);dot('#737d81',14,8,10,1);dot('#8b9496',12,9,13,2);dot('#8b9496',10,11,17,5);dot('#8b9496',11,16,15,2);dot('#737d81',13,18,11,2);dot('#737d81',15,20,7,1);dot('#a4abad',12,10,10,2);dot('#a4abad',11,12,12,4);dot('#949e9f',13,16,10,2);}
  dot('#353d43',12,12,2,2);dot('#353d43',14,14,2,2);dot('#353d43',16,16,2,2);dot('#353d43',17,11,2,2);dot('#353d43',19,13,2,2);dot('#353d43',21,15,2,2);dot('#b0b5b2',13,10,8,1);
  const hx=crouch?25-Math.min(2,crouch):preen?19:25+(peck?3:frame<4?(walkHead??[1,0,-1,1][phase]):0),hy=crouch?4+crouch*1.5:preen?frame===7?10:14:peck?15:frame<4?5:frame===13?3:4;
  if(crouch){dot('#8b9496',22,12,7,7);dot('#737d81',23,18,5,2);dot('#52645c',23,12,4,3);if(crouch>=2){dot('#949e9f',11,17,14,2);dot('#737d81',13,20,11,1)}}else if(frame<4&&walkHead!==null){for(let row=0;row<7;row++){const x=23+Math.round(walkHead*(1-row/6));dot('#647275',x,9+row,5,1);dot('#52645c',x,9+row,3,1);if(row>2&&row<5)dot('#71616e',x+2,9+row);}dot('#8b9496',24,16,4,2);}else{dot('#8b9496',frame<4?23:22,12,frame<4?5:7,6);dot('#737d81',24,17,frame<4?3:4,2);dot('#647275',23,9,5,7);dot('#52645c',23,9,4,6);dot('#71616e',24,11,3,3)}if(court){
   // Raised head on a broad inflated crop; the bow lowers the whole neck/breast.
   const bow=court===2,drop=bow?3:0;
   dot('#647275',24,4+drop,5,2);dot('#647275',23,6+drop,8,2);
   dot('#737d81',23,8+drop,10,2);dot('#8b9496',23,10+drop,12,4);
   dot('#8b9496',24,14+drop,10,2);dot('#8b9496',24,16+drop,8,2);dot('#737d81',24,18+drop,6,1);
   dot('#52645c',24,6+drop,4,3);dot('#52645c',24,9+drop,5,3);
   dot('#52645c',25,12+drop,4,2);dot('#71616e',29,8+drop,2,3);
   dot('#71616e',29,11+drop,3,2);dot('#949e9f',33,11+drop,1,3);
   head(bow?28:25,bow?6:0,false);
  }else head(hx,Math.round(hy),preen||frame===5);
  bodyOffset=0;if(crouch<2){for(const [i,x] of [18,21].entries()){
   if(frame>=20&&i!==frame-20)continue;
   if(frame>=20){const supportX=20;dot('#8b9496',supportX-1,20,2,1);dot('#8b9496',supportX,21);dot('#b57a70',supportX,22);dot('#b57a70',supportX-1,23);dot('#b57a70',supportX-1,24,3,1);}
   else{const leg=pigeonLegPose(phase,i,frame<4);dot('#8b9496',x+leg.upperX-1,leg.featherY,2,1);dot('#8b9496',x+leg.upperX,leg.featherY+1);const length=Math.max(Math.abs(leg.toeX-leg.upperX),leg.toeY-leg.upperY);for(let j=0;j<=length;j++){const t=j/length;dot('#b57a70',Math.round(x+leg.upperX+(leg.toeX-leg.upperX)*t),Math.round(leg.upperY+(leg.toeY-leg.upperY)*t));}dot('#b57a70',x+leg.toeX,leg.toeY,2,1);}
  }}  }
 }else if(type==='sparrow'){
  if(bath){
   const lean=frame===11?1:0;dot('#66533c',7,19,9,2);dot('#927047',13+lean,14,10,2);dot('#927047',11+lean,16,15,5);dot('#ddd1ad',14+lean,21,10,2);dot('#ae8551',12+lean,16,9,4);head(22+lean,11,false);
   if(frame===10){dot('#ae8551',9,12,9,5);dot('#493f30',9,13,8,1);dot('#ddd1ad',11,16,7,1)}else if(frame===11){dot('#ae8551',16,11,9,5);dot('#493f30',17,12,7,1);dot('#ddd1ad',17,15,6,1)}else{dot('#493f30',14,16,7,1)}
  }else{
  dot('#66533c',8,16,8,2);dot('#927047',15,10,7,1);dot('#927047',13,11,11,6);dot('#927047',14,17,10,2);dot('#ddd1ad',16,15,9,3);dot('#ddd1ad',17,18,6,2);dot('#ae8551',14,11,7,5);dot('#493f30',15,12,2,4);dot('#493f30',19,12,1,3);
  head(preen?17:22+(peck?2:0),preen?frame===7?11:14:peck?16:frame===13?5:7,preen||frame===5);
  bodyOffset=0;if(!bath){for(const x of [18,23]){dot('#9d7b55',x-1,22);dot('#9d7b55',x-2,23);dot('#9d7b55',x-2,24,2,1);}}
  }
 }else{
  dot('#363e3d',17,12,12,6);dot('#e9e6d6',19,17,11,4);dot('#858e8b',19,12,9,4);dot('#d8dcd2',19,15,8,1);dot('#353f40',20,13,7,1);
  head(preen?23:28+(peck?2:0),preen?13:peck?16:frame===13?4:6,preen||frame===5);
  bodyOffset=0;const stride=frame<4?(phase%2?2:-1):0;for(const [i,x] of [22,28].entries()){const reach=i?-stride:stride;dot('#5e6150',x,21);dot('#5e6150',x-1,22);dot('#5e6150',x+reach,23);dot('#5e6150',x+reach-1,24,2,1);}
 }
 if(frame===9){dot(type==='pigeon'?'#a4abad':'#b6a98b',12,8,2,3);dot(type==='wagtail'?'#e9e6d6':'#9c8b6b',14,18,2,3)}

 return c;
}
for(const type of ['pigeon','sparrow','wagtail'])birdSprites[type]=Array.from({length:type==='pigeon'?22:type==='sparrow'?15:14},(_,frame)=>makeBirdSprite(type,frame));
// Tail pivots independently of the body and feet, including while standing still.
const tailSprites=[-5,-2,3,0].map(tip=>{const c=document.createElement('canvas');c.width=22;c.height=16;const p=c.getContext('2d');for(let x=2;x<19;x++){const y=Math.round(7+tip*(19-x)/17);p.fillStyle='#2f393a';p.fillRect(x,y,1,2);p.fillStyle='#d6dacb';p.fillRect(x,y+2,1,1)}return c});
// Timings are stylised animation choices, not measured wingbeat frequencies.
const flightProfiles={pigeon:{speed:[32,44],flap:[.7,1],fold:[0,0],beat:7,bob:.025,launch:.5},sparrow:{speed:[29,40],flap:[.32,.55],fold:[.09,.18],beat:12,bob:.12,launch:.28},wagtail:{speed:[27,37],flap:[.4,.65],fold:[.28,.48],beat:9,bob:.32,launch:.36}};
// Eight cached wing configurations: spread power stroke, then flexed recovery.
// Pixel outlines interpret photographs; these coordinates are not measured kinematics.
const FLIGHT_FOLD=8;
const wingShapes={
 pigeon:{span:[7,13,17,13,5,8,12,9],sweep:[-1,1,0,-2,-4,-5,-4,-2],width:10,primaries:5},
 sparrow:{span:[5,10,12,9,3,5,7,6],sweep:[0,2,1,-2,-4,-4,-3,-1],width:9,primaries:4},
 wagtail:{span:[6,12,15,11,4,6,9,7],sweep:[0,2,1,-2,-4,-5,-3,-1],width:7,primaries:4}
};
function pixelPolygon(p,color,points){
 p.fillStyle=color;
 for(let y=Math.max(0,Math.floor(Math.min(...points.map(v=>v[1]))));y<Math.min(40,Math.ceil(Math.max(...points.map(v=>v[1]))));y++){
  const xs=[];for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[j],b=points[i];if((a[1]>y+.5)!==(b[1]>y+.5))xs.push(a[0]+(y+.5-a[1])*(b[0]-a[0])/(b[1]-a[1]));}xs.sort((a,b)=>a-b);
  for(let i=0;i+1<xs.length;i+=2){const x=Math.max(0,Math.ceil(xs[i]-.5)),end=Math.min(40,Math.ceil(xs[i+1]-.5));if(end>x)p.fillRect(x,y,end-x,1);}
 }
}
const flightSprites={};for(const type of ['pigeon','sparrow','wagtail'])flightSprites[type]=Array.from({length:9},(_,frame)=>{
 const c=document.createElement('canvas');c.width=c.height=40;const p=c.getContext('2d'),shape=wingShapes[type],fold=frame===FLIGHT_FOLD,recover=frame>=5&&!fold,grey=type==='pigeon'?'#8b9496':type==='sparrow'?'#a27a49':'#858e8b',dark=type==='sparrow'?'#54412c':'#333e40',light=type==='pigeon'?'#a4abad':type==='sparrow'?'#c6a676':'#e9e6d6';
 const d=(color,x,y,w=1,h=1)=>{p.fillStyle=color;p.fillRect(x,y,w,h)},poly=(color,pts)=>pixelPolygon(p,color,pts);
 const wing=side=>{
  const root=side<0?18:22,k=side<0?.86:1,span=(fold?2:shape.span[frame])*k,sweep=fold?-6:shape.sweep[frame],width=shape.width*(recover?.63:1),at=(x,y)=>[x,root+side*y];
  if(fold){poly(dark,[[25,root],[17,root+side*3],[11,root+side*2],[20,root-side]]);return;}
  // Shoulder -> elbow -> wrist -> narrow primary tips; trailing secondaries form a fan.
  const wrist=at(24+sweep,span*.62),tip=at(20+sweep,span);
  poly(grey,[at(26,0),at(27+sweep*.25,span*.3),wrist,tip,at(20+sweep-width*.6,span*.86),at(18+sweep-width*.4,span*.55),at(15,1)]);
  poly(light,[at(25,1),at(25+sweep*.3,span*.33),wrist,at(20+sweep-width*.35,span*.67),at(18,2)]);
  for(let i=0;i<shape.primaries;i++){
   const t=i/(shape.primaries-1),end=at(20+sweep-width*t*.85,span*(1-t*.21)),base=at(23+sweep-width*t*.35,span*.5);
   poly(dark,[base,[end[0]+1,end[1]],end,[end[0]-1,end[1]-side*2],[base[0]-2,base[1]]]);
  }
  if(type==='pigeon')for(const v of [.29,.44])poly('#353d43',[at(24+sweep*v,span*v),at(22+sweep-width*.45,span*(v+.12)),at(20+sweep-width*.45,span*(v+.12)),at(22+sweep*v,span*v)]);
  if(type==='wagtail')poly(light,[at(24,2),at(24+sweep,span*.6),at(22+sweep,span*.62),at(21,3)]);
 };
 wing(-1);
 // Tail is a tapering fan, with white outer feathers on the wagtail.
 const tailX=type==='wagtail'?1:type==='pigeon'?6:10,fan=fold?1:frame===2||frame===3?3:2;
 poly(dark,[[19,18],[tailX,20-fan],[tailX-1,21+fan],[19,23]]);
 if(type==='wagtail'){poly(light,[[18,18],[1,20-fan],[1,21-fan],[16,20]]);poly(light,[[16,22],[1,21+fan],[2,22+fan],[18,23]]);}
 poly(grey,[[16,17],[23,15],[28,17],[29,21],[24,24],[17,23],[13,21]]);d(type==='pigeon'?'#737d81':'#e9e6d6',19,22,7,1);
 wing(1);
 // Keep the shoulder continuous with the back rather than exposing a detached wing bar.
 d(grey,22,18,4,4);
 // Dorsal head: crown and bill share the body's longitudinal axis (y=20.5).
 // Lateral eyes stay at the rim; no side-view cheek/throat or large frontal eye.
 const crown=type==='pigeon'?'#647275':type==='sparrow'?'#8d5437':'#414a49';
 if(type!=='pigeon'){poly(grey,[[23,19],[28,18],[30,20],[30,22],[27,23],[23,22]]);poly(crown,[[27,19],[28,18],[31,18],[33,20],[33,22],[31,23],[28,23],[27,22]]);}
 if(type==='pigeon'){
  // Broad mantle narrows continuously into a darker neck and a small oval crown.
  poly(grey,[[21,16],[25,17],[28,19],[28,23],[25,25],[21,25],[23,23],[25,21],[23,18]]);
  poly('#4e595f',[[24,18],[27,19],[30,19],[32,19],[34,20],[35,21],[34,23],[31,23],[28,23],[25,24],[25,22]]);
  poly('#566168',[[30,19],[33,19],[35,20],[35,22],[33,23],[30,23],[31,22],[31,20]]);
  d('#71616e',26,19,2);d('#52645c',27,22,2);
  // From directly overhead only a tiny lateral eye edge and cere remain visible.
  d('#423e36',33,19);d('#423e36',33,23);d('#b5b7ad',35,20);d('#555b59',36,21,2);

 }else if(type==='sparrow'){
  d('#9f6540',28,19,3,3);d('#e8dbb6',27,18,2);d('#e8dbb6',27,23,2);
  d('#111e22',31,18);d('#111e22',31,23);d('#31332a',33,20,2,2);d('#31332a',35,20);
 }else{
  d('#e9e6d6',28,18,3);d('#e9e6d6',28,23,3);d('#e9e6d6',31,19,2,4);
  d('#111e22',31,18);d('#111e22',31,23);d('#303a3a',33,20,4,1);d('#303a3a',33,21,2,1);
 }
 return c});
const pigeonMorphs=[
 {name:'blue-bar',body:'#8b9496',light:'#a4abad',shade:'#737d81',dark:'#353d43',pattern:'bars'},
 {name:'checker',body:'#7f898c',light:'#969fa0',shade:'#657176',dark:'#303b40',pattern:'checks'},
 {name:'spread',body:'#414a50',light:'#515c60',shade:'#343e45',dark:'#272f35',pattern:'plain'},
 {name:'red-bar',body:'#b18d78',light:'#c2a28b',shade:'#96725e',dark:'#794b3b',pattern:'bars'},
 {name:'pied',body:'#77858c',light:'#96a2a4',shade:'#5f717a',dark:'#34434b',pattern:'pied'},
 {name:'white',body:'#e6e4d8',light:'#f1f0e6',shade:'#c9cec6',dark:'#c3c9c2',pattern:'plain'}
];
function morphSprite(base,morph,flight,frame){
 const c=document.createElement('canvas');c.width=base.width;c.height=base.height;const p=c.getContext('2d');p.drawImage(base,0,0);
 const map={'#8b9496':morph.body,'#a4abad':morph.light,'#949e9f':morph.light,'#737d81':morph.shade,'#353d43':morph.pattern==='checks'||morph.pattern==='plain'?morph.body:morph.dark,'#333e40':morph.dark,'#424b4e':morph.dark,'#647275':morph.shade,'#778587':morph.body,'#4e595f':morph.name==='blue-bar'?'#4e595f':morph.name==='checker'?'#49555a':morph.shade,'#566168':morph.name==='blue-bar'?'#566168':morph.name==='checker'?'#515e65':morph.shade};
 if(morph.name==='white'){map['#52645c']=morph.shade;map['#71616e']=morph.shade}
 if(morph.name==='red-bar'){map['#52645c']='#886a57';map['#71616e']='#9c7564'}
 const im=p.getImageData(0,0,c.width,c.height),rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
 for(let i=0;i<im.data.length;i+=4){if(!im.data[i+3])continue;const key='#'+[im.data[i],im.data[i+1],im.data[i+2]].map(v=>v.toString(16).padStart(2,'0')).join('');if(map[key]){const color=rgb(map[key]);im.data[i]=color[0];im.data[i+1]=color[1];im.data[i+2]=color[2]}}p.putImageData(im,0,0);
 p.save();p.globalCompositeOperation='source-atop';const dy=frame>=14?Math.min(2,frame-13):0;
 if(morph.pattern==='checks'){p.fillStyle=morph.dark;if(flight){for(const y of [9,13,24,28])for(const x of [18,22])if(y>20-(wingShapes.pigeon.span[frame]||0)&&y<22+(wingShapes.pigeon.span[frame]||0))p.fillRect(x,y,2,2)}else for(let y=11;y<18;y+=3)for(let x=12;x<23;x+=4)p.fillRect(x+(y%2),y+dy,2,2)}
 if(morph.pattern==='pied'){p.fillStyle='#e5e5d9';if(flight){p.fillRect(22,16,5,6);p.fillRect(30,20,2,2);if(frame!==FLIGHT_FOLD){p.fillRect(20,10,3,5);p.fillRect(18,24,4,5)}}else{p.fillRect(13,10+dy,5,3);p.fillRect(15,13+dy,7,3);p.fillRect(22,15+dy,5,4)}}
 p.restore();return c;
}
const pigeonEyeSprites=Object.fromEntries(['closed','membrane'].map(mode=>[mode,pigeonMorphs.map(m=>Array.from({length:22},(_,i)=>morphSprite(makeBirdSprite('pigeon',i,mode),m,false,i)))]));
const pigeonGroundSprites=pigeonMorphs.map(m=>birdSprites.pigeon.map((base,i)=>morphSprite(base,m,false,i)));
const pigeonWalkingSprites=Object.fromEntries(['open','closed','membrane'].map(mode=>[mode,pigeonMorphs.map(m=>Array.from({length:3},(_,head)=>Array.from({length:4},(_,phase)=>morphSprite(makeBirdSprite('pigeon',phase,mode,head-1),m,false,phase))))]));
const pigeonFlightSprites=pigeonMorphs.map(m=>flightSprites.pigeon.map((base,i)=>morphSprite(base,m,true,i)));
function paleWagtail(base){const c=document.createElement('canvas');c.width=base.width;c.height=base.height;const p=c.getContext('2d');p.drawImage(base,0,0);const im=p.getImageData(0,0,c.width,c.height),colors={'#858e8b':[174,181,175],'#414a49':[119,129,125],'#363e3d':[112,121,117]};for(let i=0;i<im.data.length;i+=4){if(!im.data[i+3])continue;const key='#'+[im.data[i],im.data[i+1],im.data[i+2]].map(v=>v.toString(16).padStart(2,'0')).join('');if(colors[key]){im.data[i]=colors[key][0];im.data[i+1]=colors[key][1];im.data[i+2]=colors[key][2]}}p.putImageData(im,0,0);return c}
const wagtailGroundSprites={male:birdSprites.wagtail,female:birdSprites.wagtail.map(paleWagtail)},wagtailFlightSprites={male:flightSprites.wagtail,female:flightSprites.wagtail.map(paleWagtail)};
function choosePigeonMorph(){const r=Math.random();return r<.7?0:r<.84?1:r<.9?2:r<.94?3:r<.98?4:5}
function flyingSprite(b){return b.type==='pigeon'?pigeonFlightSprites[b.morph??0][flightPose(b)]:b.type==='wagtail'?wagtailFlightSprites[b.sex||'male'][flightPose(b)]:flightSprites[b.type][flightPose(b)]}
const pigeonCourtSprites=Object.fromEntries(['open','closed','membrane'].map(mode=>[mode,pigeonMorphs.map(m=>[0,1,2,3,6,6].map((frame,i)=>morphSprite(makeBirdSprite('pigeon',frame,mode,null,i===5?2:1),m,false,frame)))]));
function groundedSprite(b){if(b.type==='pigeon'){if(b.courtTarget){const mode=b.blink>0?'closed':b.membrane>0?'membrane':'open',pose=pigeonGait(b).walking?Math.floor(b.step)%4:4+(b.courtPhase==='bow'&&Math.sin(b.actionTime*5)>0?1:0);return pigeonCourtSprites[mode][b.morph??0][pose];}if(pigeonGait(b).walking){const mode=b.blink>0?'closed':b.membrane>0?'membrane':'open',head=Math.max(0,Math.min(2,Math.round(pigeonHeadOffset(b.step))+1));return pigeonWalkingSprites[mode][b.morph??0][head][Math.floor(b.step)%4];}const frames=b.blink>0?pigeonEyeSprites.closed:b.membrane>0?pigeonEyeSprites.membrane:pigeonGroundSprites;return frames[b.morph??0][b.state==='sit'?14+seatedPose(b):groundPose(b)];}if(b.type==='wagtail')return wagtailGroundSprites[b.sex||'male'][groundPose(b)];return birdSprites[b.type][groundPose(b)]}
// Minimal action–environment coupling, inspired by enactivism, not a model of consciousness.
const terrain={stones:[],plants:[],hollows:[]};
const vegetationMask=new Uint16Array(N*N);
const habitat={seeds:new Float32Array(144),insects:new Float32Array(144),cover:new Uint16Array(144)};
const habitatCell=(x,y)=>clamp(Math.floor(y/16),0,11)*12+clamp(Math.floor(x/16),0,11);
function resetHabitat(){for(let i=0;i<144;i++){habitat.seeds[i]=rand(.25,.9);habitat.insects[i]=rand(.2,.8)}habitat.cover.fill(0)}
function updateHabitat(dt){habitat.cover.fill(0);for(const l of leaves)habitat.cover[habitatCell(l.x,l.y)]++;for(let i=0;i<144;i++){habitat.seeds[i]=Math.min(1,habitat.seeds[i]+dt*.0008);habitat.insects[i]=Math.min(1,habitat.insects[i]+dt*.0014)}}
// Drawn soil traces are a temporary play affordance, not a claim about wild birds.
const soilMarks=[],traceLayer=document.createElement('canvas'),traceInk=traceLayer.getContext('2d');traceLayer.width=traceLayer.height=N;let traceDirty=true,traceTick=0;
function soilWritable(x,y){
 if(terrain.stones.some(stone=>Math.hypot(x-stone.x,y-stone.y)<stone.r+3))return false;
 // Protect every actual grass pixel, including the full widened brush and its lower lip.
 const px=Math.round(x),py=Math.round(y);for(let yy=py;yy<=py+2;yy++)for(let xx=px-1;xx<=px+2;xx++)if(xx>=0&&xx<N&&yy>=0&&yy<N&&vegetationMask[yy*N+xx])return false;
 return true;
}
function markSoilLine(a,b){
 const distance=Math.hypot(b.x-a.x,b.y-a.y),steps=Math.max(1,Math.ceil(distance));
 for(let i=0;i<=steps;i++){const x=clamp(a.x+(b.x-a.x)*i/steps,1,N-2),y=clamp(a.y+(b.y-a.y)*i/steps,1,N-2);
  if(!soilWritable(x,y))continue;
  const prev=soilMarks[soilMarks.length-1];if(prev&&Math.hypot(prev.x-x,prev.y-y)<.85){prev.age=0;continue;}
  soilMarks.push({x,y,age:0});
 }
 if(soilMarks.length>600)soilMarks.splice(0,soilMarks.length-600);traceDirty=true;
}
function leafArrivalBreeze(){let count=0;for(const l of air)if(!l.windborne&&l.x>=-12&&l.x<=N+12&&l.y>=-12&&l.y<=N+12)count++;return Math.min(1,count/12+(fallPhase==='falling'?.2:0));}
function ageSoilMarks(dt,wind=Math.hypot(windX,windY),sweeping=!!gust?.sweep,arrivals=leafArrivalBreeze()){if(!soilMarks.length)return;const erosion=14*(clamp(wind/45,0,1)**1.3)+(sweeping?12:0)+2.2*clamp(arrivals,0,1);for(const mark of soilMarks)mark.age=180-Math.max(0,180-mark.age)*Math.exp(-dt*erosion/180)+dt*.6;for(let i=soilMarks.length-1;i>=0;i--)if(soilMarks[i].age>=180)soilMarks.splice(i,1);traceTick+=dt;if(traceTick>=.25){traceTick=0;traceDirty=true;}}
function drawSoilMarks(){if(traceDirty){traceInk.clearRect(0,0,N,N);for(const mark of soilMarks){const opacity=Math.max(0,1-mark.age/180),x=Math.round(mark.x),y=Math.round(mark.y);traceInk.globalAlpha=opacity*.32;traceInk.fillStyle='#a08760';traceInk.fillRect(x-1,y+2,4,1);traceInk.globalAlpha=opacity*.56;traceInk.fillStyle='#55432f';traceInk.fillRect(x-1,y,4,2);}traceInk.globalAlpha=1;traceDirty=false;}ctx.drawImage(traceLayer,0,0);}
const traceSoundCells=new Float32Array(24*24);
function traceSoundField(){
 traceSoundCells.fill(0);for(const mark of soilMarks){const index=clamp(Math.floor(mark.y/8),0,23)*24+clamp(Math.floor(mark.x/8),0,23);traceSoundCells[index]=Math.max(traceSoundCells[index],Math.max(0,1-mark.age/180));}
 const bands=Array.from({length:3},(_,i)=>({amount:0,x:32+i*64,y:96,spread:0,mass:0,sx:0,sy:0,sy2:0}));
 for(let row=0;row<24;row++)for(let col=0;col<24;col++){const weight=traceSoundCells[row*24+col];if(!weight)continue;const band=bands[Math.floor(col/8)],x=col*8+4,y=row*8+4;band.mass+=weight;band.sx+=x*weight;band.sy+=y*weight;band.sy2+=y*y*weight;}
 for(const band of bands)if(band.mass>0){band.amount=1-Math.exp(-band.mass/18);band.x=band.sx/band.mass;band.y=band.sy/band.mass;band.spread=clamp(Math.sqrt(Math.max(0,band.sy2/band.mass-band.y*band.y))/70,0,1);}
 return bands;
}
function soilTraceTarget(b,entry=false){
 if(!soilMarks.length||(b.alert||0)>.35)return null;
 const clarity=soilMarks.reduce((sum,mark)=>sum+Math.max(0,1-mark.age/180),0)/soilMarks.length;b.traceAffinity??=rand(.48,.82);if(Math.random()>b.traceAffinity*clarity)return null;
 let best=null,bestScore=-Infinity;
 for(let i=0;i<24;i++){const mark=soilMarks[Math.floor((i+Math.random())/24*soilMarks.length)],x=mark.x+rand(-3,3),y=mark.y+rand(-3,3),distance=Math.hypot(x-b.x,y-b.y);
  if(x<18||x>N-18||y<22||y>N-20||distance>(entry?220:78)||!canStep(b,x,y))continue;
  if(b.avoidPatch&&b.age<b.avoidPatch.until&&Math.hypot(x-b.avoidPatch.x,y-b.avoidPatch.y)<44)continue;
  if(b.territory&&Math.hypot(x-b.territory.x,y-b.territory.y)>48)continue;
  const score=(1-mark.age/180)*(.55+Math.random()*.45)-distance*.004;if(score>bestScore){bestScore=score;best={x,y};}
 }
 return best;
}
function forageOpportunity(b){
 const store=b.type==='wagtail'?habitat.insects:habitat.seeds;let best=null,score=0;
 for(let row=Math.max(1,Math.floor(b.y/16)-2);row<=Math.min(10,Math.floor(b.y/16)+2);row++)for(let col=Math.max(1,Math.floor(b.x/16)-2);col<=Math.min(10,Math.floor(b.x/16)+2);col++){
 const x=col*16+8,y=row*16+8,index=row*12+col,distance=Math.hypot(x-b.x,y-b.y);if(distance>43||!canStep(b,x,y)||(b.avoidPatch&&b.age<b.avoidPatch.until&&Math.hypot(x-b.avoidPatch.x,y-b.avoidPatch.y)<44))continue;
 const value=store[index]/(1+habitat.cover[index]*.15)-distance*.008+(b.lastFoodCell===index?.06:0)+(b.socialFood&&b.socialFood.until>b.age?Math.max(0,.2-Math.hypot(x-b.socialFood.x,y-b.socialFood.y)*.005):0);if(value>score){score=value;best={x,y,index,value}}}return best;
}
function consumeFood(b){const index=habitatCell(b.x,b.y),store=b.type==='wagtail'?habitat.insects:habitat.seeds;if(store[index]<.035)return false;store[index]=Math.max(0,store[index]-.13);b.hunger=Math.max(0,(b.hunger??.5)-.12);b.lastFoodCell=index;b.lastFeedAge=b.age;globalThis.fieldSynth?.event('peck');claimFeedingPatch(b);return true}
function moveLitter(b,dx,dy){b.litterWait=(b.litterWait||0)-Math.hypot(dx,dy);if(b.litterWait>0)return;b.litterWait=5;let moved=0;for(const l of leaves)if(Math.hypot(l.x-b.x,l.y-b.y-5)<8){l.x+=dx*1.5;l.y+=dy*1.5;if(++moved===2)break}}
function flightPose(b){return b.wingMode==='fold'?FLIGHT_FOLD:Math.floor(b.wingClock*flightProfiles[b.type].beat*8)%8}
function wagtailWalking(b){return b.type==='wagtail'&&['enter','move','leave'].includes(b.state)&&!b.turning&&!(b.navWait>0)&&!(b.boutPause>0);}
function tailPose(b){return wagtailWalking(b)?3:Math.floor(b.tailTime*4)%4}
// Terrain is drawn once, keeping the animated view inexpensive.
function plantPixel(x,y,width=1,height=1){g.fillRect(x,y,width,height);for(let yy=Math.max(0,y);yy<Math.min(N,y+height);yy++)for(let xx=Math.max(0,x);xx<Math.min(N,x+width);xx++)vegetationMask[yy*N+xx]=terrain.plants.length+1;}
function drawRosette(x,y,size,dry=.2){
 const count=Math.floor(rand(7,11)),rotation=rand(0,Math.PI*2);
 for(let j=0;j<count;j++){const dead=Math.random()<dry,angle=rotation+j/count*Math.PI*2+rand(-.16,.16),length=rand(4,7)*size,width=rand(1.1,1.8)*size,dx=Math.cos(angle),dy=Math.sin(angle);
 for(let t=1;t<=length;t++){const half=width*Math.sin(Math.PI*t/(length+1));for(let w=-Math.ceil(half);w<=Math.ceil(half);w++)if(Math.abs(w)<=half){g.fillStyle=dead?(w<0?'#78694a':'#8d7b55'):(w<0?'#596240':'#6d7449');plantPixel(Math.round(x+dx*t-dy*w),Math.round(y+dy*t+dx*w),1,1)}g.fillStyle=dead?'#a18b60':'#899061';plantPixel(Math.round(x+dx*t),Math.round(y+dy*t),1,1)}}
 g.fillStyle='#495537';plantPixel(x,y,2,1);
}
function drawTuft(x,y,size,dry=.2){
 const count=Math.floor(rand(5,9)),rotation=rand(0,Math.PI*2);
 for(let j=0;j<count;j++){const angle=rotation+j/count*Math.PI*2+rand(-.35,.35),length=rand(3,7)*size,bend=rand(-.5,.5);for(let t=0;t<length;t++){const a=angle+bend*t/length;g.fillStyle=j/count<dry?'#96916a':j%2?'#657044':'#7d8451';plantPixel(Math.round(x+Math.cos(a)*t),Math.round(y+Math.sin(a)*t*.7),1,1)}}
}
function sandDepth(x,y){const dx=(N-x)/dustPatch.rx,dy=(N-y)/dustPatch.ry,angle=Math.atan2(dy,dx),edge=1+.065*Math.sin(angle*7)+.035*Math.sin(angle*13);return Math.max(0,1-Math.hypot(dx,dy)/edge)}
function stampDustHollow(x,y){if(!inDustPatch(x,y,4))return;const existing=terrain.hollows.find(h=>Math.hypot(h.x-x,h.y-y)<7);if(!existing){terrain.hollows.push({x,y});if(terrain.hollows.length>12)terrain.hollows.shift()}for(let dy=-3;dy<=3;dy++)for(let dx=-6;dx<=6;dx++){const r=(dx/6)**2+(dy/3)**2;if(r<.75){if(Math.random()<.55){g.fillStyle='#79674f';g.fillRect(Math.round(x+dx),Math.round(y+dy),1,1)}}else if(r<1.2&&Math.random()<.5){g.fillStyle='#948062';g.fillRect(Math.round(x+dx),Math.round(y+dy),1,1)}}}
function drawStone(stone){const {x,y,r}=stone;const cast=shadowOffset(Math.max(1,r*.35));g.save();g.globalAlpha=.13;g.fillStyle='#30291e';for(let dy=-r;dy<=r;dy++){const w=Math.round(Math.sqrt(Math.max(0,1-(dy/(r+1))**2))*r);g.fillRect(x-w+cast.x,y+dy+cast.y,w*2,1)}g.restore();for(let dy=-r;dy<=r;dy++){const w=Math.max(1,Math.round(Math.sqrt(Math.max(0,1-(dy/(r+1))**2))*r));g.fillStyle=dy<0?'#a29c87':dy<r-1?'#8c8977':'#716f60';g.fillRect(x-w+(dy%2),y+dy,w*2,1)}g.fillStyle='#b4ad97';g.fillRect(x-r+2,y-r+1,Math.max(1,r-1),1)}
function stoneClear(b,x,y){const foot=b.type==='pigeon'?3.5:2;return terrain.stones.every(s=>!s.solid||Math.hypot(x-s.x,y+5-s.y)>s.r+foot)}
function earth(){
 resetHabitat();vegetationMask.fill(0);terrain.stones=[];terrain.plants=[];terrain.hollows=[];
 g.fillStyle='#796248';g.fillRect(0,0,N,N);
 const colors=['#715c44','#826b50','#8c7456','#69563f'];for(let i=0;i<2600;i++){g.fillStyle=colors[i%4];g.fillRect(Math.floor(rand(0,N)),Math.floor(rand(0,N)),1,1)}
 g.fillStyle='#95815f';for(let i=0;i<34;i++)g.fillRect(Math.floor(rand(0,N)),Math.floor(rand(0,N)),2,1);
 dustPatch.area=0;for(let y=Math.floor(N-dustPatch.ry*1.12);y<N;y++)for(let x=Math.floor(N-dustPatch.rx*1.12);x<N;x++)if(inDustPatch(x,y)){dustPatch.area++;const depth=sandDepth(x,y),density=.08+Math.min(.68,depth*1.8);if(Math.random()<density){g.fillStyle=['#816c51','#877155','#8e785a'][Math.floor(rand(0,3))];g.fillRect(x,y,1,1)}}
 for(const anchor of [{x:148,y:45,r:4},{x:38,y:140,r:5},{x:22,y:91,r:2},{x:115,y:17,r:3},{x:88,y:170,r:2},{x:174,y:23,r:8}]){const stone={...anchor,x:Math.round(anchor.x+rand(-5,5)),y:Math.round(anchor.y+rand(-5,5)),solid:anchor.r>=4};terrain.stones.push(stone);drawStone(stone)}
 stampDustHollow(153,166);stampDustHollow(173,151);

 // Autumn ground vegetation: low Plantago-like rosettes and young Poa-like tufts.
 // Shape follows botanical descriptions; this is not a measured vegetation survey.
 const patches=[{x:22,y:27},{x:166,y:30},{x:31,y:157},{x:168,y:169},{x:104,y:14},{x:69,y:72},{x:138,y:101}].map(p=>({...p,x:p.x+rand(-9,9),y:p.y+rand(-9,9),radius:rand(10,26),dry:rand(.1,.5)}));
 const count=Math.floor(rand(80,100));for(let i=0;i<count;i++){const patch=patches[i%patches.length],clustered=Math.random()<.88,angle=rand(0,Math.PI*2),radius=Math.sqrt(Math.random())*patch.radius,x=Math.round(clamp(clustered?patch.x+Math.cos(angle)*radius:rand(5,N-5),5,N-5)),y=Math.round(clamp(clustered?patch.y+Math.sin(angle)*radius*.8:rand(5,N-5),5,N-5));
 const worn=Math.abs(y-(73+x*.2+Math.sin(x*.03)*8))<10;if((inDustPatch(x,y)&&Math.random()<.3+sandDepth(x,y)*2)||(worn&&Math.random()<.85)||terrain.stones.some(s=>Math.hypot(s.x-x,s.y-y)<s.r+4)||terrain.plants.some(p=>Math.hypot(p.x-x,p.y-y)<3))continue;
 const kind=Math.random()<.24?'rosette':'tuft',size=rand(.35,1.15)*(Math.random()<.2?1.2:1),dry=clamp(patch.dry+rand(-.1,.15),0,.65);
 if(kind==='rosette')drawRosette(x,y,size,dry);else drawTuft(x,y,size,dry);terrain.plants.push({x,y,kind,size,dry});habitat.seeds[habitatCell(x,y)]=1;}
 // A few detached brown blades; no per-frame vegetation work.
 for(let i=0;i<26;i++){const patch=patches[i%patches.length],x=Math.round(clamp(patch.x+rand(-20,20),2,N-3)),y=Math.round(clamp(patch.y+rand(-16,16),2,N-3));g.fillStyle=i%2?'#94805b':'#6c6246';g.fillRect(x,y,i%3+1,1);}



}
function leaf(z=rand(.5,.95)){return{x:0,y:0,z,type:shapeIndex++%10,a:rand(0,8),spin:rand(-.7,.7),p:rand(0,6.28),shadowOpacity:rand(.07,.11)}}
function incoming(){const l=leaf(),dx=Math.cos(windAngle),dy=Math.sin(windAngle);l.targetX=rand(5,N-5);l.targetY=rand(5,N-5);const tx=Math.abs(dx)<.001?Infinity:(dx>0?l.targetX:N-l.targetX)/Math.abs(dx),ty=Math.abs(dy)<.001?Infinity:(dy>0?l.targetY:N-l.targetY)/Math.abs(dy),distance=Math.min(tx,ty)+26;l.x=l.targetX-dx*distance;l.y=l.targetY-dy*distance;l.startX=l.x;l.startY=l.y;l.age=0;l.duration=rand(7,12);l.height=l.z;l.sway=rand(2,5);l.offsetX=l.offsetY=0;return l}
function land(l){l.z=0;if(l.x< -18||l.x>N+18||l.y< -18||l.y>N+18)return;leaves.push(l);if(l.x>=0&&l.x<=N&&l.y>=0&&l.y<=N)globalThis.fieldSynth?.event('leaf',{type:l.type,x:l.x,y:l.y,energy:l.swept?.65:1});if(leaves.length>MAX_REST)leaves.shift()}
function lift(l,dx,dy,height,duration,swept=false){l.swept=swept;l.windborne=true;l.z=0;l.height=height;l.age=0;l.duration=duration;l.vx=dx/duration*.6;l.vy=dy/duration*.6;l.spin=rand(-1.4,1.4);air.push(l)}
function startGust(sweep=false){
 gust={sweep,age:0,duration:sweep?rand(9,13):rand(5,10),peak:sweep?rand(36,60):rand(2,6),bend:rand(-.5,.5),pulse:rand(.7,1.4),phase:rand(0,6.28),toSweep:sweep?Math.floor(leaves.length*rand(.7,.95)):0};
 if(sweep){globalThis.fieldSynth?.event('gust');targetAngle+=rand(-1.7,1.7);nextSweep=rand(65,110)}
 
}
function updateWind(dt){
 
 windChange-=dt;nextSweep-=dt;
 if(windChange<=0){targetAngle+=rand(-1.3,1.3);if(Math.random()<.16)targetAngle+=rand(-1.8,1.8);targetStrength=rand(.6,3.5);windChange=rand(5,14)}
 const turn=1-Math.exp(-dt*.23);windAngle+=(targetAngle-windAngle)*turn;windStrength+=(targetStrength-windStrength)*turn;
 if(nextSweep<=0&&(!gust||!gust.sweep)&&leaves.length>=20)startGust(true);else if(!gust){nextGust-=dt;if(nextGust<=0)startGust()}
 let pulse=0,bend=0,sweep=false;
 if(gust){gust.age+=dt;const u=Math.min(1,gust.age/gust.duration),env=Math.sin(Math.PI*u)**1.4;pulse=gust.peak*env*(.8+.2*Math.sin(gust.age*gust.pulse+gust.phase));bend=gust.bend*env;sweep=gust.sweep;if(u>=1){gust=null;nextGust=rand(18,36)}}
 const strength=windStrength*(.75+.15*Math.sin(elapsed*.73)+.1*Math.sin(elapsed*1.31+2))+pulse,angle=windAngle+bend,response=1-Math.exp(-dt*(sweep?1.5:.8));windX+=(Math.cos(angle)*strength-windX)*response;windY+=(Math.sin(angle)*strength-windY)*response;
 // Strong wind acts on existing airborne leaves too, freeing slots for the pile.
 if(sweep&&gust&&!gust.promoted&&pulse>6){gust.promoted=true;for(const l of air){l.windborne=true;l.swept=true;l.age=0;l.duration=12;l.height=Math.min(.22,Math.max(.05,l.z));const launchSpeed=rand(32,48);l.vx=Math.cos(angle)*launchSpeed;l.vy=Math.sin(angle)*launchSpeed}}
 for(let i=leaves.length-1;i>=0;i--){const l=leaves[i],exposure=.45+.55*(.5+.5*Math.sin(l.x/N*4+l.y/N*3+elapsed*.5)),sweeping=sweep&&gust&&gust.toSweep>0,rate=sweeping?Math.max(0,strength-6)*.075:Math.max(0,Math.min(strength,7)-1.5)*.06;
 if(air.length<MAX_AIR&&Math.random()<1-Math.exp(-dt*rate*exposure)){leaves.splice(i,1);const d=sweeping?rand(8,12):rand(3.5,7);if(sweeping)gust.toSweep--;lift(l,windX*d,windY*d,sweeping?rand(.03,.18):Math.random()<.7?rand(.015,.07):rand(.12,.35),d,sweeping);if(sweeping){const magnitude=Math.hypot(windX,windY)||1,launchSpeed=rand(32,48);l.vx=windX/magnitude*launchSpeed;l.vy=windY/magnitude*launchSpeed}}}
}
function advance(l,dt){const oldX=l.x,oldY=l.y;l.age+=dt;const u=Math.min(l.age/l.duration,1);if(l.windborne){const drag=1-Math.exp(-dt*.65),f=.85+.15*Math.sin(elapsed*1.4+l.p);let flowX=windX,flowY=windY;if(l.swept){const magnitude=Math.hypot(flowX,flowY);if(magnitude>.01){const momentum=Math.max(1,18/magnitude);flowX*=momentum;flowY*=momentum}else{const velocity=Math.hypot(l.vx,l.vy)||1;flowX=l.vx/velocity*18;flowY=l.vy/velocity*18}}l.vx+=(flowX*f-l.vx)*drag*(l.swept?.35:1);l.vy+=(flowY*f-l.vy)*drag*(l.swept?.35:1);l.x+=l.vx*dt;l.y+=l.vy*dt;l.z=l.height*Math.sin(Math.PI*u);l.a+=l.spin*dt*(.12+l.z)}else{const travel=1-(1-u)**2;l.offsetX+=windX*dt*.12*Math.sin(Math.PI*u);l.offsetY+=windY*dt*.12*Math.sin(Math.PI*u);l.x=l.startX+(l.targetX-l.startX)*travel+Math.sin(u*Math.PI*2+l.p)*Math.sin(u*Math.PI)*l.sway+l.offsetX;l.y=l.startY+(l.targetY-l.startY)*travel+Math.sin(u*Math.PI*2)*Math.sin(u*Math.PI)*2+l.offsetY;l.z=l.height*(1-u);l.a+=l.spin*dt*l.z}divertLeaf(l,oldX,oldY,dt);return (!l.swept&&u>=1)||(l.windborne&&(l.x< -24||l.x>N+24||l.y< -24||l.y>N+24))}
function chooseBird(){const r=Math.random();return r<.6?'pigeon':r<.9?'sparrow':'wagtail'}
function setBirdTarget(b,x,y){b.tx=x;b.ty=y;b.navStuck=false;b.route=null;b.navClock=0;if(b.navHeading===undefined){b.navHeading=b.heading=Math.atan2(y-b.y,x-b.x);b.dir=Math.cos(b.heading)>=0?1:-1}}
function fingerAvoid(b,x,y){
 if(b.type!=='pigeon'||airborne(b)||b.state==='leave')return false;
 if(b.age<(b.fingerAvoidUntil||0))return Math.hypot(b.x-x,b.y-y)>12||b.age-(b.fingerAvoidAge||0)<.8;
 const away=Math.atan2(b.y-y,b.x-x);for(const turn of [0,.65,-.65,1.1,-1.1]){const distance=rand(15,23),tx=clamp(b.x+Math.cos(away+turn)*distance,16,N-16),ty=clamp(b.y+Math.sin(away+turn)*distance,22,N-20);
  if(Math.hypot(tx-x,ty-y)<Math.hypot(b.x-x,b.y-y)+8||!canStep(b,tx,ty))continue;
  beginState(b,'move',6);b.intent='fingerAvoid';b.stayFor=Math.max(b.stayFor||0,b.age+7);b.prey=null;b.sally=null;b.followFlight=null;b.pace=rand(1.05,1.22);b.boutPause=0;b.fingerAvoidAge=b.age;b.fingerAvoidUntil=b.age+rand(2.4,3.5);b.ignoreFlockUntil=b.age+5;b.alert=Math.max(b.alert||0,.4);setBirdTarget(b,tx,ty);return true;
 }
 return false;
}
function chooseWagtailWalk(b,mode='normal'){if(b.type!=='wagtail')return;b.walkMode=mode;b.walkFactor=mode==='fast'?(b.intent==='hunt'?rand(2.05,2.4):rand(1.7,1.95)):rand(.9,1.1);b.walkBlend??=1;}
function updateWagtailWalk(b,dt){if(b.type!=='wagtail')return;
 const urgent=['defend','retreat'].includes(b.intent),pursuing=b.intent==='hunt'&&b.prey&&Math.hypot(b.tx-b.x,b.ty-b.y)>6;
 if(urgent)b.boutPause=0;const mode=urgent||pursuing?'fast':'normal';const reason=urgent?'urgent':pursuing?'pursuit':'search';if(b.walkMode!==mode||b.walkReason!==reason){chooseWagtailWalk(b,mode);b.walkReason=reason;}
 b.walkBlend+=(b.walkFactor-b.walkBlend)*(1-Math.exp(-dt*6));b.walkDrive=clamp((b.walkBlend-1)/.9,0,1);
}
function startWalkExit(b){
 if(airborne(b)||b.followFlight||b.state==='leave')return;
 beginState(b,'leave',999);b.prey=null;b.pace=rand(.85,1.1);b.boutPause=0;b.hopsLeft=4;b.hopWait=.1;b.exitAge=0;
 const edges=[{x:-30,y:clamp(b.y+rand(-16,16),0,N)},{x:N+30,y:clamp(b.y+rand(-16,16),0,N)},{x:clamp(b.x+rand(-16,16),0,N),y:-30},{x:clamp(b.x+rand(-16,16),0,N),y:N+30}].sort((a,c)=>Math.hypot(a.x-b.x,a.y-b.y)-Math.hypot(c.x-b.x,c.y-b.y));
 const target=edges[Math.random()<.8?0:1];setBirdTarget(b,target.x,target.y);
}
function depart(b){if(b.state==='leave'||airborne(b)||b.followFlight)return;if(Math.random()<.58)startWalkExit(b);else takeOff(b)}
function takeOff(b,following=null){
 if(b.state==='fly'||(b.followFlight&&!following))return;
 const profile=flightProfiles[b.type];b.wingMode='flap';b.wingTimer=rand(...profile.flap);b.wingClock=0;b.flightBob=0;b.prey=null;b.sally=null;b.followFlight=null;b.state='fly';b.actionTime=0;b.flightDuration=rand(3,5.5);b.flightSpeed=following?following.speed*rand(.92,1.08):rand(...profile.speed);b.flightTurn=following?following.turn+rand(-.06,.06):rand(-.45,.45);b.heading=following?following.heading+rand(-.12,.12):rand(0,Math.PI*2);b.z=0;b.hop=0;b.peck=0;
 if(b.type==='wagtail')b.callTimer=Math.min(b.callTimer??1,rand(.15,.5));globalThis.fieldSynth?.event('flight');
 if(!following&&(b.type==='pigeon'||b.type==='sparrow')){let order=0;for(const other of birds){if(other===b||other.type!==b.type||other.state==='fly'||other.followFlight)continue;if(other.age<(other.ignoreFlockUntil||0))continue;if(Math.random()>(other.followBias??.82)*(bathInProgress(other)?.4:1)){other.ignoreFlockUntil=other.age+rand(4,9);continue}other.followFlight={delay:rand(.2,.65)+order++*.13,heading:b.heading,speed:b.flightSpeed,turn:b.flightTurn};}}
}
// Ground behaviour has short causal sequences instead of an interchangeable action loop.
const dustPatch={x:163,y:164,rx:78,ry:72,area:0};
function inDustPatch(x,y,inset=0){if(x<0||y<0||x>N||y>N)return false;const dx=(N-x)/(dustPatch.rx-inset),dy=(N-y)/(dustPatch.ry-inset),angle=Math.atan2(dy,dx),edge=1+.065*Math.sin(angle*7)+.035*Math.sin(angle*13);return Math.hypot(dx,dy)<edge}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const airborne=b=>b.state==='fly'||b.state==='sally';
function beginState(b,state,duration){b.state=state;b.actionTime=0;b.actionLeft=duration;b.hop=0;b.peck=0;b.handling=0;b.scanPose=6;b.oneLeg=state==='rest'&&b.type==='pigeon'&&Math.random()<.65;if(b.oneLeg)b.balanceFoot=Math.random()<.5?0:1;if(state==='dust'){globalThis.fieldSynth?.event('dust');stampDustHollow(b.x,b.y);b.bathCooldown=b.age+rand(25,45)}}
function startLook(b,duration=rand(.6,1.6)){beginState(b,'look',duration);b.lookNext=rand(.18,.5)}
function startPeck(b){beginState(b,'peck',b.type==='pigeon'?rand(1.5,3):b.type==='sparrow'?rand(1.2,2.2):rand(.5,1));b.pecksLeft=Math.floor(b.type==='pigeon'?rand(3,7):b.type==='sparrow'?rand(1,4):rand(1,3));b.nextPeck=rand(.1,.25)}
function startMove(b,intent='forage'){
 chooseWagtailWalk(b,'normal');if(b.type==='wagtail'){b.scanTravel=0;b.scanAfter=rand(9,19);}
 beginState(b,'move',b.type==='wagtail'?rand(.6,1.4):rand(1.5,3.8));b.intent=intent;b.pace=rand(.8,1.2)*b.temperament;b.hopsLeft=Math.floor(rand(2,5));b.hopWait=rand(.05,.18);b.boutPause=0;
 if(intent==='bath'){const spot=findBathSpot(b);if(!spot){startLook(b);return}b.bathTarget=spot;setBirdTarget(b,spot.x,spot.y);b.actionLeft=Math.min(42,Math.hypot(spot.x-b.x,spot.y-b.y)/4+9);b.stayFor=Math.max(b.stayFor,b.age+b.actionLeft+9);return}

 const angle=b.heading+rand(-1.8,1.8),distance=b.type==='wagtail'?rand(14,34):b.type==='sparrow'?rand(9,22):rand(8,24);
 let x=b.x+Math.cos(angle)*distance,y=b.y+Math.sin(angle)*distance;const opportunity=forageOpportunity(b);if((intent==='forage'||intent==='hunt')&&opportunity){x=opportunity.x;y=opportunity.y}
 if(intent==='forage'||intent==='hunt'){const trace=soilTraceTarget(b);if(trace){x=trace.x;y=trace.y;}}
 if(b.type==='sparrow'){const allPeers=birds.filter(o=>o!==b&&o.type==='sparrow'&&!airborne(o)),cohort=allPeers.filter(o=>b.flockTag&&o.flockTag===b.flockTag),peers=cohort.length?cohort:allPeers;if(peers.length){const peer=peers[Math.floor(rand(0,peers.length))];if(Math.hypot(peer.x-b.x,peer.y-b.y)>52){x=peer.x+Math.cos(angle)*rand(26,40);y=peer.y+Math.sin(angle)*rand(20,32)}}}
 if(b.type==='wagtail'&&b.partner&&birds.includes(b.partner)&&!airborne(b.partner)&&Math.hypot(b.partner.x-b.x,b.partner.y-b.y)>60){x=b.partner.x+Math.cos(angle)*38;y=b.partner.y+Math.sin(angle)*30}
 if(b.type==='wagtail'&&b.territory&&Math.hypot(x-b.territory.x,y-b.territory.y)>48){x=b.territory.x+Math.cos(angle)*rand(8,24);y=b.territory.y+Math.sin(angle)*rand(8,24)}
 setBirdTarget(b,clamp(x,18,N-18),clamp(y,22,N-20));
 if(b.type==='wagtail'&&intent==='hunt'){b.prey=Math.random()<.42?{x:b.tx,y:b.ty,phase:rand(0,6.28)}:null;if(b.prey){for(let i=0;i<10;i++){const a=b.heading+rand(-1.2,1.2),r=rand(45,85),px=clamp(b.x+Math.cos(a)*r,18,N-18),py=clamp(b.y+Math.sin(a)*r,22,N-20);if(Math.hypot(px-b.x,py-b.y)<35||!canStep(b,px,py)||(b.territory&&Math.hypot(px-b.territory.x,py-b.territory.y)>48)||(b.avoidPatch&&b.age<b.avoidPatch.until&&Math.hypot(px-b.avoidPatch.x,py-b.avoidPatch.y)<44))continue;setBirdTarget(b,px,py);break;}b.prey.x=b.tx;b.prey.y=b.ty;chooseWagtailWalk(b,'fast');b.actionLeft=clamp(Math.hypot(b.tx-b.x,b.ty-b.y)/(b.speed*b.pace*b.walkFactor)+3,2.5,6.5);b.stayFor=Math.max(b.stayFor,b.age+b.actionLeft+1);}}
}
function bathCover(x,y){let count=0;for(const l of leaves)if(Math.hypot(l.x-x,l.y-y)<11)count++;return count}
function findBathSpot(b=null){let best=null,bestScore=Infinity;for(let i=0;i<18;i++){const x=rand(N-dustPatch.rx*.88,N-18),y=rand(N-dustPatch.ry*.88,N-18);if(!inDustPatch(x,y,7)||(b&&!canStep(b,x,y)))continue;const cover=bathCover(x,y);if(cover>5)continue;const hollowDistance=terrain.hollows.length?Math.min(...terrain.hollows.map(h=>Math.hypot(h.x-x,h.y-y))):20,score=cover*9+(b?Math.hypot(x-b.x,y-b.y):0)+Math.min(15,hollowDistance)*.3;if(score<bestScore){bestScore=score;best={x,y}}}return best}
function barePatch(){return !!findBathSpot()}
function bathChance(b){if(b.age<(b.bathCooldown||0))return 0;return (inDustPatch(b.x,b.y)?.4:Math.hypot(b.x-dustPatch.x,b.y-dustPatch.y)<70?.26:.1)+(b.observedBathUntil>b.age?.1:0)}
function bathInProgress(b){return b.type==='sparrow'&&(b.state==='dust'||(b.state==='move'&&b.intent==='bath')||(b.state==='enter'&&b.entryBath))}
function sallyPoint(path,u){const eased=u*u*(3-2*u),angle=path.startAngle+path.sweep*eased;return{x:path.cx+Math.cos(angle)*path.radius,y:path.cy+Math.sin(angle)*path.radius}}
function startSally(b){
 let path=null;for(let i=0;i<12;i++){const radius=rand(24,34),angle=rand(0,Math.PI*2),cx=b.x-Math.cos(angle)*radius,cy=b.y-Math.sin(angle)*radius;if(cx-radius<12||cx+radius>N-12||cy-radius<16||cy+radius>N-12)continue;const sweep=(Math.random()<.5?-1:1)*rand(Math.PI*1.15,Math.PI*1.65),candidate={cx,cy,radius,startAngle:angle,sweep,duration:Math.max(2.8,Math.min(5.5,Math.abs(sweep)*radius/rand(29,37)))};const end=sallyPoint(candidate,1),prey=sallyPoint(candidate,.5);if(!canStep(b,end.x,end.y))continue;path={...candidate,endX:end.x,endY:end.y,catchX:prey.x,catchY:prey.y};break}
 if(!path){startLook(b);return}
 beginState(b,'sally',path.duration);if(b.type==='wagtail')b.callTimer=Math.min(b.callTimer??1,rand(.15,.5));globalThis.fieldSynth?.event('flight');b.sally=path;b.prey={x:path.catchX,y:path.catchY,phase:0};b.wingClock=0;b.wingTimer=.5;b.wingMode='flap';b.flightBob=0;b.z=0;
}
function finishMove(b){const intent=b.intent;b.intent=null;if(intent==='defend'){endDefence(b);return}if(intent==='fingerAvoid'||intent==='retreat'||intent==='return'){startLook(b,rand(.6,1.2));return}if(intent==='hunt'&&Math.hypot(b.tx-b.x,b.ty-b.y)>6){b.prey=null;startLook(b);return}if(intent==='bath'&&b.bathTarget&&Math.hypot(b.x-b.bathTarget.x,b.y-b.bathTarget.y)<4&&inDustPatch(b.x,b.y)&&bathCover(b.x,b.y)<=5){beginState(b,'dust',rand(4,7));return}if(intent==='forage'||intent==='hunt'){startPeck(b);return}startLook(b)}
function nextAction(b){
 b.prey=null;const previous=b.state,r=Math.random();if(previous==='ruffle'&&b.afterRuffle==='preen'){b.afterRuffle=null;beginState(b,'preen',rand(2,4));return}b.hop=0;b.peck=0;
 if(b.age>b.stayFor||(b.age>7&&r<.045)){depart(b);return}if((b.alert||0)>.55){startLook(b,rand(.8,1.8));return}if(b.socialFood&&b.socialFood.until>b.age&&(b.hunger??0)>.45&&previous==='look'&&r<.65){startMove(b,b.type==='wagtail'?'hunt':'forage');return}
 if(b.type==='pigeon'){
  if(r<.18+Math.min(2,b.restCompanions||0)*.045||(b.fatigue??0)>.65){beginState(b,'sit',rand(18,55));b.stayFor=Math.max(b.stayFor,b.age+b.actionLeft+1)}
  else if(r<.31)beginState(b,'preen',rand(2.2,4.5));
  else if(r<.76||(b.hunger??0)>.7)startMove(b);
  else if(r<.91)startLook(b,rand(1,2.4));else beginState(b,'rest',rand(6,18));
 }else if(b.type==='sparrow'){
  if(previous==='dust'){beginState(b,'ruffle',.55);return}
  if(r<bathChance(b))startMove(b,'bath');
  else if(r<.19)beginState(b,'preen',rand(1.3,2.7));
  else if(r<.62||(b.hunger??0)>.7)startMove(b);
  else if(r<.92)startLook(b,rand(.6,1.5));else beginState(b,'rest',rand(.6,1.6));
 }else{
  if(r<.1)beginState(b,'preen',rand(1,2.2));
  else if(r<.24&&b.x>22&&b.x<N-22&&b.y>24&&b.y<N-24)startSally(b);
  else if(r<.75||(b.hunger??0)>.7)startMove(b,'hunt');
  else if(r<.94)startLook(b,rand(.5,1.3));else beginState(b,'rest',rand(.5,1.3));
 }
}
// Conservative ground footprints include tails; flight is exempt from ground avoidance.
const birdFootprint={pigeon:{rx:22,ry:16},sparrow:{rx:10,ry:8},wagtail:{rx:15,ry:9}};
function groundOverlap(a,b,x=a.x,y=a.y){const ra=birdFootprint[a.type],rb=birdFootprint[b.type],dy=(y-3*birdScale[a.type])-(b.y-3*birdScale[b.type]);return Math.abs(x-b.x)<ra.rx+rb.rx+2&&Math.abs(dy)<ra.ry+rb.ry+2}
function canStep(b,x,y){return stoneClear(b,x,y)&&birds.every(other=>other===b||airborne(other)||!groundOverlap(b,other,x,y))}
// Plan around expanded ground footprints. A route is retained, rather than choosing
// opposing sidesteps every frame. No post-frame positional pushing is necessary.
function routeObstacles(b){const a=birdFootprint[b.type];return birds.filter(o=>o!==b&&!airborne(o)).map(o=>{const r=birdFootprint[o.type],rx=a.rx+r.rx+2.001,ry=a.ry+r.ry+2.001,cy=o.y+3*(birdScale[b.type]-birdScale[o.type]);return{x1:o.x-rx,x2:o.x+rx,y1:cy-ry,y2:cy+ry}}).concat(terrain.stones.filter(s=>s.solid).map(s=>{const r=s.r+(b.type==='pigeon'?3.5:2)+.01;return{x1:s.x-r,x2:s.x+r,y1:s.y-5-r,y2:s.y-5+r}}))}
function clearSegment(a,b,boxes){return boxes.every(r=>{
 let lo=0,hi=1;for(const [p,d,min,max] of [[a.x,b.x-a.x,r.x1,r.x2],[a.y,b.y-a.y,r.y1,r.y2]]){if(Math.abs(d)<1e-8){if(p<=min||p>=max)return true}else{const t1=(min-p)/d,t2=(max-p)/d;lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));if(lo>=hi)return true}}return hi<=0||lo>=1;
 })}
function planRoute(b){
 const boxes=routeObstacles(b),points=[{x:b.x,y:b.y},{x:b.tx,y:b.ty}];for(const r of boxes)for(const x of [r.x1-2,r.x2+2])for(const y of [r.y1-2,r.y2+2])if(x>=-35&&x<=N+35&&y>=-35&&y<=N+35)points.push({x,y});
 const distances=points.map(()=>Infinity),previous=points.map(()=>-1),visited=new Set();distances[0]=0;
 for(let k=0;k<points.length;k++){let current=-1;for(let j=0;j<points.length;j++)if(!visited.has(j)&&(current<0||distances[j]<distances[current]))current=j;if(current<0||!Number.isFinite(distances[current]))break;if(current===1)break;visited.add(current);
 for(let j=0;j<points.length;j++){if(visited.has(j)||j===current||!clearSegment(points[current],points[j],boxes))continue;const cost=distances[current]+Math.hypot(points[j].x-points[current].x,points[j].y-points[current].y);if(cost<distances[j]){distances[j]=cost;previous[j]=current}}}
 if(!Number.isFinite(distances[1]))return null;const path=[];for(let i=1;i>0;i=previous[i])path.unshift(points[i]);return path;
}
function walkAround(b,dx,dy,dt){
 b.groundMoving=false;
 if(b.type==='pigeon'){
  // Net progress, rather than foot-cycle distance, detects repeated tiny sidesteps.
  const progress=b.navProgress??{x:b.x,y:b.y,idle:0};
  if(Math.hypot(b.x-progress.x,b.y-progress.y)>2.5){progress.x=b.x;progress.y=b.y;progress.idle=0;}else progress.idle+=dt;
  b.navProgress=progress;
  if(progress.idle>3.5){b.navStuck=true;b.navProgress=null;b.route=null;b.navClock=0;b.navWait=0;b.turning=false;if(!b.courtTarget&&!b.courtMale)startLook(b,rand(.8,1.5));return;}
 }
 const distance=Math.hypot(dx,dy);
 b.navClock=Math.max(0,(b.navClock||0)-dt);b.navWait=Math.max(0,(b.navWait||0)-dt);b.turning=false;
 if(b.navWait>0){b.hop=0;return}
 if(!b.route||!b.route.length){if(b.navClock>0)return;b.route=planRoute(b);b.navClock=1.2;if(!b.route){b.navWait=.5;b.hop=0;b.failedRoutes=(b.failedRoutes||0)+1;if(b.failedRoutes>=3&&b.state==='move'){b.prey=null;startLook(b,rand(.8,1.5));b.failedRoutes=0}return}}
 while(b.route.length>1&&Math.hypot(b.route[0].x-b.x,b.route[0].y-b.y)<2)b.route.shift();
 const target=b.route[0],wanted=Math.atan2(target.y-b.y,target.x-b.x),heading=b.navHeading??b.heading,delta=Math.atan2(Math.sin(wanted-heading),Math.cos(wanted-heading)),maxTurn=1.6*dt;
 b.navHeading=heading+clamp(delta,-maxTurn,maxTurn);b.heading=b.navHeading;
 // A bird pauses to turn rather than orbiting around a waypoint.
 if(Math.abs(delta)>.4){b.turning=true;b.hop=0;return}
 const step=Math.min(distance,Math.hypot(target.x-b.x,target.y-b.y)),x=b.x+Math.cos(b.navHeading)*step,y=b.y+Math.sin(b.navHeading)*step;
 if(!canStep(b,x,y)){b.navWait=.45;b.route=null;b.hop=0;return}
 b.groundMoving=Math.hypot(x-b.x,y-b.y)>.01;moveLitter(b,x-b.x,y-b.y);b.x=x;b.y=y;b.failedRoutes=0;const facing=Math.cos(b.navHeading);if(Math.abs(facing)>.35){const dir=facing>0?1:-1;if(dir!==b.dir){b.faceTimer=(b.faceTimer||0)+dt;if(b.faceTimer>.3){b.dir=dir;b.faceTimer=0}}else b.faceTimer=0}
}
const sittingSprites=[14,15,16,17,18,19].map(frame=>birdSprites.pigeon[frame]);
function seatedPose(b){return b.actionTime<.3?0:b.actionTime<.7?1:b.watchUntil>b.age?(b.watchBack?4:5):b.blink>0?3:2}

function spawnBird(options={}){if(birds.length>=MAX_BIRDS)return null;const type=options.type||chooseBird(),side=options.side??Math.floor(rand(0,4)),b={soundId:++voiceSequence,type,morph:choosePigeonMorph(),sex:(type==='wagtail'||type==='pigeon')?(options.sex||(Math.random()<.5?'male':'female')):null,entrySide:side,hunger:rand(.25,.6),fatigue:rand(.15,.55),alert:0,x:side===0?-18:side===1?N+18:rand(20,N-20),y:side===2?-18:side===3?N+18:rand(20,N-20),dir:1,heading:0,age:0,stayFor:rand(14,36),state:'enter',actionTime:0,actionLeft:12,peck:0,step:0,speed:type==='pigeon'?rand(6,9):type==='sparrow'?rand(8,11):rand(15,20),pace:1,wiggle:rand(0,6.28),hop:0,hopWait:rand(.1,.3),tailTime:rand(0,1),tailRate:rand(1.3,2.2),tailPause:0,tailBouts:Math.floor(rand(3,7)),temperament:rand(.85,1.15),followBias:rand(.72,.94),ignoreFlockUntil:0,scanPose:6,handling:0,boutPause:0,hopsLeft:4,boldness:rand(.2,.9),tapTolerance:Math.random(),callPitch:rand(.93,1.07),callPace:rand(.86,1.15),callGain:rand(.75,1.1),callTimer:rand(2,7)/CALL_RATE,callTime:0,socialWait:rand(.3,1),socialCooldown:0,gazeReadyAt:0,watchUntil:0,z:0};if(options.entryCoord!=null){if(side<2)b.y=clamp(options.entryCoord,18,N-18);else b.x=clamp(options.entryCoord,18,N-18)}if(options.anchor){const offset=Math.random()<.5?-48:48;if(side<2)b.y=clamp(options.anchor.y+offset,24,N-24);else b.x=clamp(options.anchor.x+offset,24,N-24)}for(let attempt=0;attempt<16&&!options.anchor&&options.entryCoord==null&&!canStep(b,b.x,b.y);attempt++){const edge=Math.floor(rand(0,4));b.x=edge===0?-18:edge===1?N+18:rand(20,N-20);b.y=edge===2?-18:edge===3?N+18:rand(20,N-20)}if(!canStep(b,b.x,b.y))return;setBirdTarget(b,rand(24,N-24),rand(24,N-24));const trace=soilTraceTarget(b,true);if(trace)setBirdTarget(b,trace.x,trace.y);if(type==='sparrow'&&Math.random()<.32){const spot=findBathSpot(b);if(spot){b.entryBath=true;b.bathTarget=spot;setBirdTarget(b,spot.x,spot.y);b.actionLeft=Math.min(42,Math.hypot(spot.x-b.x,spot.y-b.y)/4+9);b.stayFor=Math.max(b.stayFor,b.actionLeft+9)}}birds.push(b);return b}
function spawnVisitor(options={}){const lead=spawnBird(options);if(lead&&lead.type==='wagtail'&&!pendingMate&&birds.length<MAX_BIRDS&&Math.random()<.28){pendingMate={lead,delay:rand(.8,1.6)}}if(lead&&lead.type==='sparrow'&&!pendingSparrows&&Math.random()<.5){const remaining=Math.min(Math.floor(rand(1,5)),MAX_BIRDS-birds.length-(pendingMate?1:0));if(remaining>0){lead.flockTag=++sparrowFlockSequence;pendingSparrows={lead,remaining,index:0,delay:rand(.35,.8),side:lead.entrySide,coord:lead.entrySide<2?lead.y:lead.x,aim:{x:lead.tx,y:lead.ty},failures:0}}}return lead}
function updateSparrowArrival(dt){const p=pendingSparrows;if(!p)return;if(flockPhase!=='visiting'||!birds.includes(p.lead)||airborne(p.lead)||p.lead.alert>.6){pendingSparrows=null;return}p.delay-=dt;if(p.delay>0)return;if(birds.length+(pendingMate?1:0)>=MAX_BIRDS){pendingSparrows=null;return}const n=p.index+1,offset=(n%2?1:-1)*Math.ceil(n/2)*24,b=spawnBird({type:'sparrow',side:p.side,entryCoord:p.coord+offset});if(!b){p.delay=.4;if(++p.failures>=5)pendingSparrows=null;return}b.flockTag=p.lead.flockTag;const x=clamp(p.aim.x+rand(-30,30),24,N-24),y=clamp(p.aim.y+rand(-24,24),24,N-24);if(canStep(b,x,y)){setBirdTarget(b,x,y);b.entryBath=false;}p.index++;p.remaining--;p.delay=rand(.35,.9);if(!p.remaining)pendingSparrows=null;}

function updatePairArrival(dt){if(!pendingMate)return;pendingMate.delay-=dt;if(flockPhase!=='visiting'||!birds.includes(pendingMate.lead)||airborne(pendingMate.lead)){pendingMate=null;return}if(pendingMate.delay<=0){const lead=pendingMate.lead,mate=spawnBird({type:'wagtail',side:lead.entrySide,anchor:lead,sex:lead.sex==='male'?'female':'male'});if(mate){lead.partner=mate;mate.partner=lead;lead.pairId=mate.pairId=++pairSequence;const axis=lead.entrySide<2?'y':'x',offset=mate[axis]>lead[axis]?36:-36;setBirdTarget(mate,clamp(lead.tx+(axis==='x'?offset:0),24,N-24),clamp(lead.ty+(axis==='y'?offset:0),24,N-24))}pendingMate=null}}
// Winter companions are tolerated associates, not an asserted breeding bond.
function territorialBusy(b){return b.state==='guard'||['defend','retreat','return'].includes(b.intent)&&b.state==='move'}
function claimFeedingPatch(b){
 if(b.type!=='wagtail'||b.territory||b.age<5||b.intent==='retreat')return;
 if(b.territoriality===undefined)b.territoriality=Math.random();
 const threshold=b.sex==='male'?.65:.4;if(b.territoriality>threshold)return;
 if(birds.some(o=>o!==b&&o!==b.partner&&o.type==='wagtail'&&o.territory&&!airborne(o)&&Math.hypot(o.territory.x-b.x,o.territory.y-b.y)<60))return;
 b.territory={x:b.x,y:b.y,radius:38};b.defenceReadyAt=b.age+rand(2,5);
}
function endDefence(b){b.defencePeer=null;b.defencePressure=0;const home=b.territory;if(home&&Math.hypot(home.x-b.x,home.y-b.y)>7&&canStep(b,home.x,home.y)){beginState(b,'move',4);b.intent='return';b.pace=.9;setBirdTarget(b,home.x,home.y)}else{b.intent=null;startLook(b,rand(.5,1))}}
function retreatFrom(b,owner){
 const away=Math.atan2(b.y-owner.y,b.x-owner.x);for(const turn of [0,.65,-.65,1.1,-1.1]){const x=clamp(b.x+Math.cos(away+turn)*38,15,N-15),y=clamp(b.y+Math.sin(away+turn)*38,20,N-18);if(Math.hypot(x-owner.x,y-owner.y)<=Math.hypot(b.x-owner.x,b.y-owner.y)+8||!canStep(b,x,y))continue;
 beginState(b,'move',4);b.intent='retreat';b.prey=null;b.socialFood=null;b.pace=1.1;b.avoidOwnerUntil=b.age+12;b.avoidPatch={x:owner.territory.x,y:owner.territory.y,until:b.age+12};b.defenceReadyAt=b.age+12;b.lastTerritorial='withdraw';setBirdTarget(b,x,y);return true;}return false;
}
function updateTerritory(b,dt){
 if(b.type!=='wagtail'||airborne(b)||b.state==='leave')return;
 if(b.state==='guard'){
  const other=b.defencePeer,home=b.territory;
  if(!other||!birds.includes(other)||airborne(other)||other.state==='leave'||!home||Math.hypot(other.x-home.x,other.y-home.y)>home.radius+6){endDefence(b);return;}
  if(b.actionLeft<=0){const withdrew=retreatFrom(other,b),distance=Math.hypot(other.x-b.x,other.y-b.y);if(withdrew&&distance>36){const step=Math.min(20,distance-34),x=b.x+(other.x-b.x)/distance*step,y=b.y+(other.y-b.y)/distance*step;if(canStep(b,x,y)){beginState(b,'move',rand(1.2,1.8));b.intent='defend';b.pace=1.05;setBirdTarget(b,x,y);b.lastTerritorial='short-chase';return;}}endDefence(b);}return;
 }
 if(b.intent==='defend'&&b.state==='move'){const other=b.defencePeer;if(!other||!birds.includes(other)||airborne(other)||Math.hypot(other.x-b.territory.x,other.y-b.territory.y)>b.territory.radius+6)endDefence(b);return;}
 if(!b.territory||territorialBusy(b)||b.state==='enter'||b.age<(b.defenceReadyAt||0)||b.age<(b.avoidOwnerUntil||0))return;
 const home=b.territory;if(Math.hypot(b.x-home.x,b.y-home.y)>58)return;
 const other=birds.find(o=>o!==b&&o!==b.partner&&o.type==='wagtail'&&!airborne(o)&&!['leave','enter','guard'].includes(o.state)&&!territorialBusy(o)&&o.age>3&&Math.hypot(o.x-home.x,o.y-home.y)<home.radius&&Math.hypot(o.x-b.x,o.y-b.y)<58);
 if(!other){b.defencePressure=0;return;}b.defencePressure=(b.defencePressure||0)+dt;if(b.defencePressure<.8)return;
 b.defencePeer=other;b.defenceReadyAt=b.age+rand(9,16);b.defencePressure=0;b.prey=null;b.socialFood=null;beginState(b,'guard',rand(.65,1));globalThis.fieldSynth?.event('alert');b.intent=null;b.lastTerritorial='warning';
}
function watchNeighbour(b,other){if(b.age<(b.gazeReadyAt??0)||!['look','rest','sit'].includes(b.state))return false;b.watchPeer=other;b.watchUntil=b.age+rand(.25,.6);b.gazeReadyAt=b.watchUntil+rand(4,9);b.watchBack=(other.x-b.x)*b.dir<0;return true}
function yieldSpace(b,other){if(['sit','dust','enter','leave'].includes(b.state)||bathInProgress(b))return false;const away=Math.atan2(b.y-other.y,b.x-other.x);for(const turn of [0,.7,-.7]){const x=clamp(b.x+Math.cos(away+turn)*20,15,N-15),y=clamp(b.y+Math.sin(away+turn)*20,20,N-15);if(!canStep(b,x,y))continue;beginState(b,'move',3.4);b.intent='space';b.pace=.85;b.hopsLeft=2;b.boutPause=0;b.hopWait=.1;setBirdTarget(b,x,y);b.socialCooldown=rand(3,5);b.lastSocial='yield';return true}return false}
function updateSocial(b,dt){
 if(b.courtTarget||b.courtMale)return;
 if(airborne(b)||b.state==='leave'||b.followFlight||territorialBusy(b))return;
 b.socialWait=(b.socialWait??0)-dt;b.socialCooldown=Math.max(0,(b.socialCooldown||0)-dt);if(b.socialWait>0)return;b.socialWait=rand(.55,1.1);
 const neighbours=birds.filter(o=>o!==b&&!airborne(o)&&Math.hypot(o.x-b.x,o.y-b.y)<66).sort((a,c)=>Math.hypot(a.x-b.x,a.y-b.y)-Math.hypot(c.x-b.x,c.y-b.y));b.restCompanions=neighbours.filter(o=>o.type===b.type&&['sit','rest','preen'].includes(o.state)).length;
 if(!neighbours.length)return;const nearest=neighbours[0],distance=Math.hypot(nearest.x-b.x,nearest.y-b.y),approaching=['move','enter'].includes(nearest.state)&&Math.cos(Math.atan2(b.y-nearest.y,b.x-nearest.x)-nearest.heading)>.35;
 // Neighbour monitoring does not require continuous conspicuous head turning.
 if(distance<50&&approaching&&Math.random()<.3)watchNeighbour(b,nearest);
 if(b.socialCooldown<=0&&approaching&&distance<50&&(b.boldness??.5)<(nearest.boldness??.5)&&yieldSpace(b,nearest))return;
 for(const other of neighbours){
  if(other.type!==b.type)continue;
  if(other.state==='dust')b.observedBathUntil=b.age+6;
  if((other.alert||0)>.6){b.alert=Math.max(b.alert||0,.38);watchNeighbour(b,other)}
  if(b.socialCooldown<=0&&other.lastFeedAge!==undefined&&other.age-other.lastFeedAge<3&&(b.hunger??0)>.4){b.socialFood={x:other.x,y:other.y,until:b.age+rand(4,7)};watchNeighbour(b,other);b.socialCooldown=rand(3,6);b.lastSocial='food';if(['rest','look'].includes(b.state))startLook(b,rand(.5,1));break}
 }
}

const COURT_START_DISTANCE=58;
function courtAvailable(b){return b&&b.type==='pigeon'&&b.age>2&&!airborne(b)&&!b.followFlight&&!['enter','leave','peck','preen','dust','guard'].includes(b.state)&&!b.oneLeg&&!(b.intent==='fingerAvoid'&&b.age<(b.fingerAvoidUntil||0))&&(b.alert||0)<.45&&b.x>18&&b.x<N-18&&b.y>20&&b.y<N-20;}
function endPigeonCourtship(m){
 const f=m.courtTarget;if(!f)return;const ownsMove=m.intent==='court';for(const bird of [m,f]){bird.navProgress=null;bird.navStuck=false;bird.groundMoving=false;bird.route=null;bird.navClock=0;bird.navWait=0;bird.pace=1;}m.courtTarget=null;m.courtLeft=0;m.cooRemaining=0;m.callTime=0;m.courtReadyAt=m.age+rand(7,13);globalThis.fieldSynth?.event('call-stop',{id:m.soundId});if(m.intent==='court')m.intent=null;if(ownsMove&&!airborne(m)&&m.state!=='leave'&&!m.followFlight)startLook(m,rand(.8,1.6));
 if(f.courtMale===m){f.courtMale=null;f.courtReadyAt=f.age+rand(4,8);if(!airborne(f)&&f.state!=='leave'&&!f.followFlight&&['court-space','court-watch'].includes(f.intent)){f.intent=null;startLook(f,rand(.6,1.2));}}
}
function startPigeonCourtship(m,f){
 if(m.sex!=='male'||f?.sex!=='female'||groundOverlap(m,f)||!courtAvailable(m)||!courtAvailable(f)||m.courtTarget||f.courtMale||f.courtTarget||Math.hypot(m.x-f.x,m.y-f.y)<32||Math.hypot(m.x-f.x,m.y-f.y)>COURT_START_DISTANCE||m.age<(m.courtReadyAt||0)||f.age<(f.courtReadyAt||0))return false;
 m.courtTarget=f;f.courtMale=m;for(const bird of [m,f]){bird.navProgress=null;bird.navStuck=false;bird.groundMoving=false;}m.courtLeft=rand(9,15);m.courtPhase='bow';m.courtPhaseTime=rand(.7,1.2);m.courtRouteTime=0;m.courtNextCall=0;m.courtSide=Math.random()<.5?-1:1;m.courtBlocked=0;f.courtResponse=rand(.8,1.4);f.courtSteps=0;if(['move','look','rest'].includes(f.state)){beginState(f,'look',99);f.intent='court-watch';};m.followFlight=null;m.cooRemaining=0;m.callTime=0;globalThis.fieldSynth?.event('call-stop',{id:m.soundId});beginState(m,'look',99);m.intent='court';return true;
}
function updatePigeonCourtship(b,dt){
 if(b.type!=='pigeon')return false;
 if(b.courtMale){
  const m=b.courtMale;if(m.courtTarget!==b||!birds.includes(m)){b.courtMale=null;return false;}
  if(!courtAvailable(b)){endPigeonCourtship(m);return false;}
  b.courtResponse-=dt;
  const close=Math.hypot(b.x-m.x,b.y-m.y)<64;
  if(b.state!=='move'&&close)b.courtResponse=Math.min(b.courtResponse,.18);
  if(b.courtResponse<=0&&b.state!=='move'){b.courtResponse=rand(.6,1.3);const angle=Math.atan2(b.y-m.y,b.x-m.x)+rand(-.3,.3),distance=rand(30,48);let moved=false;
   for(const offset of [0,.65,-.65,1.2,-1.2]){const x=clamp(b.x+Math.cos(angle+offset)*distance,20,N-20),y=clamp(b.y+Math.sin(angle+offset)*distance,24,N-20);if(Math.hypot(x-b.x,y-b.y)<16||Math.hypot(x-m.x,y-m.y)<Math.hypot(b.x-m.x,b.y-m.y)+8||!canStep(b,x,y))continue;beginState(b,'move',6);b.intent='court-space';b.pace=rand(1.6,1.95);b.boutPause=0;setBirdTarget(b,x,y);b.courtSteps++;moved=true;break;}
   if((!moved&&Math.random()<.4)||(b.courtSteps>=5&&Math.random()>.8)){endPigeonCourtship(m);return false;}
  }
  // Keep an attentive pause between her steps instead of immediately choosing peck/preen.
  // Reuse bounded route following and collision checks for each withdrawal.
  if(b.state==='move'&&b.intent==='court-space'){
   const distance=Math.hypot(b.tx-b.x,b.ty-b.y);if(distance<2){startLook(b,99);b.intent='court-watch';b.courtResponse=rand(.6,1.3);}
   else{const x=b.x,y=b.y;walkAround(b,Math.cos(b.heading)*b.speed*b.pace*dt,Math.sin(b.heading)*b.speed*b.pace*dt,dt);b.step+=Math.hypot(b.x-x,b.y-y)*.65/birdScale.pigeon;if(b.navStuck||b.state!=='move'){endPigeonCourtship(m);return false;}}
  }
  return true;
 }
 if(!b.courtTarget){
  b.courtCheck=(b.courtCheck??rand(.6,1.5))-dt;if(b.sex!=='male'||b.courtCheck>0||!courtAvailable(b)||b.age<(b.courtReadyAt||0))return false;b.courtCheck=rand(1,2);
  if(Math.random()>.82)return false;const choices=birds.filter(f=>f!==b&&f.sex==='female'&&courtAvailable(f)&&!f.courtMale&&!f.courtTarget&&Math.hypot(f.x-b.x,f.y-b.y)>32&&Math.hypot(f.x-b.x,f.y-b.y)<=COURT_START_DISTANCE);if(!choices.length||!startPigeonCourtship(b,choices[Math.floor(rand(0,choices.length))]))return false;
 }
 const m=b,f=m.courtTarget;
 if(!f||!birds.includes(f)||!courtAvailable(m)||!courtAvailable(f)||f.courtMale!==m||m.followFlight||flockPhase!=='visiting'||Math.hypot(f.x-m.x,f.y-m.y)>108||(m.courtLeft-=dt)<=0){endPigeonCourtship(m);return false;}
 m.courtPhaseTime-=dt;m.courtNextCall-=dt;m.courtRouteTime-=dt;const distance=Math.hypot(f.x-m.x,f.y-m.y);
 const fleeing=f.state==='move'&&f.intent==='court-space';
 if((fleeing&&m.courtPhase!=='chase')||m.courtPhaseTime<=0){m.courtPhase=fleeing||distance>70?'chase':m.courtPhase==='bow'?'strut':'bow';m.courtPhaseTime=m.courtPhase==='bow'?rand(.6,1):rand(1.4,2.4);beginState(m,m.courtPhase==='bow'?'look':'move',99);m.intent='court';m.pace=m.courtPhase==='chase'?rand(1.7,2.05):rand(.85,1.05);m.boutPause=0;m.courtRouteTime=0;}
 if(m.courtPhase==='bow'){const facing=f.x-m.x;if(Math.abs(facing)>6)m.dir=facing>0?1:-1;m.turning=false;m.navWait=0;}
 else{
  if(m.courtRouteTime<=0){m.courtRouteTime=.55;const away=Math.atan2(m.y-f.y,m.x-f.x),angle=away+(m.courtPhase==='chase'?0:m.courtSide*.25),radius=Math.min(46.1/Math.max(.001,Math.abs(Math.cos(angle))),34.1/Math.max(.001,Math.abs(Math.sin(angle))))+5,x=clamp(f.x+Math.cos(angle)*radius,20,N-20),y=clamp(f.y+Math.sin(angle)*radius,24,N-20);if(canStep(m,x,y)){if(!m.route||Math.hypot(x-m.tx,y-m.ty)>7)setBirdTarget(m,x,y);m.courtBlocked=0;}else if(++m.courtBlocked>=5){endPigeonCourtship(m);return false;}}
  if(Math.hypot(m.tx-m.x,m.ty-m.y)>2){const x=m.x,y=m.y;walkAround(m,Math.cos(m.heading)*m.speed*m.pace*dt,Math.sin(m.heading)*m.speed*m.pace*dt,dt);m.step+=Math.hypot(m.x-x,m.y-y)*.65/birdScale.pigeon;if(m.navStuck||m.state!=='move'){endPigeonCourtship(m);return false;}}
 }
 if(m.courtNextCall<=0&&m.callTime<=0&&!(m.cooRemaining>0)){emitCall(m,'courtship');m.courtNextCall=rand(5,8)/CALL_RATE;}
 return true;
}

function updateTail(b,dt){
 if(b.type!=='wagtail'||wagtailWalking(b))return;
 if(b.tailPause>0){b.tailPause-=dt;return}
 const before=Math.floor(b.tailTime);b.tailTime+=dt*b.tailRate;
 if(Math.floor(b.tailTime)>before&&--b.tailBouts<=0){b.tailPause=rand(.15,.55);b.tailBouts=Math.floor(rand(3,7));b.tailRate=rand(1.3,2.2)}
}
function pigeonGait(b){const walking=b.type==='pigeon'&&b.groundMoving===true&&['enter','move','leave'].includes(b.state)&&!b.turning&&!(b.navWait>0)&&!(b.boutPause>0);return{walking,roll:walking?Math.sin(b.step*Math.PI/2)*.025:0};}
function groundPose(b){
 if(b.type==='pigeon'&&b.state==='rest'&&b.oneLeg)return 20+b.balanceFoot;if(b.callTime>0&&['look','rest','guard'].includes(b.state))return 6;if(b.state==='guard')return 13;
 if(b.state==='preen')return Math.floor(b.actionTime*5+b.wiggle)%3===0?8:7;
 if(b.state==='ruffle')return Math.floor(b.actionTime*14)%2?9:6;
 if(b.state==='dust')return bathPuffing(b)?10+Math.floor(b.actionTime*12)%2:14;
 if(b.state==='peck')return b.peck>0?4:b.handling>0?(Math.floor(b.actionTime*12)%2?12:6):b.scanPose;
 if((b.state==='look'||b.state==='rest')&&b.watchUntil>b.age)return b.watchBack?5:13;if(b.state==='look')return b.scanPose;
 if(b.state==='move'||b.state==='enter'||b.state==='leave')return b.turning||b.navWait>0||b.boutPause>0||(b.type==='pigeon'&&!b.groundMoving)?6:Math.floor(b.step)%4;
 return 6;
}
let callSequence=0;
function canAnswerCall(b,kind){if(b.x<0||b.x>N||b.y<0||b.y>N||b.state==='leave'||['peck','preen','dust'].includes(b.state)||b.oneLeg)return false;if(kind==='alarm')return true;if(kind==='courtship')return b.type==='pigeon'&&!!b.courtTarget&&!airborne(b);if(b.courtTarget||b.courtMale)return false;if((b.alert||0)>.6)return false;if(b.type==='pigeon')return !airborne(b)&&(['look','rest','sit'].includes(b.state)||b.state==='move'&&(b.boutPause>0||b.navWait>0||b.turning));return true;}
function hearBirdCall(source,kind,bout){
 if(source.type==='pigeon'&&kind==='courtship')return;
 const limit=source.type==='sparrow'&&kind==='contact'?2:1;if(bout.depth>=limit)return;
 let scheduled=0;const candidates=birds.filter(other=>other!==source&&other.type===source.type&&Math.hypot(other.x-source.x,other.y-source.y)<(source.type==='sparrow'?110:85));
 // A strong nearby alarm can attract attention without forcing every species to vocalise.
 if(kind==='alarm')for(const other of birds)if(other!==source&&other.type!==source.type&&Math.hypot(other.x-source.x,other.y-source.y)<80)other.alert=Math.max(other.alert||0,.35);
 for(const other of candidates){if(other.callTime>0||other.lastAnsweredBout===bout.root||other.age<(other.replyReadyAt||0)||!canAnswerCall(other,kind))continue;
  if(other.callReply&&kind!=='alarm')continue;
  const distance=Math.hypot(other.x-source.x,other.y-source.y),bias=other.callResponseBias??=.82+(other.soundId*37%31)/100;
  let chance=source.type==='sparrow'?.87:source.type==='pigeon'?.42:other.partner===source?.5:.24;
  if(kind==='alarm')chance=source.type==='sparrow'?.78:source.type==='wagtail'?.6:.3;
  if(Math.random()>chance*bias*(1-distance/240))continue;
  const delay=source.type==='sparrow'?rand(.25,1.1):source.type==='pigeon'?rand(.9,2.2):rand(.4,1.3),replyKind=kind==='alarm'?'alarm':other.type!=='pigeon'&&airborne(other)?'flight':'contact';
  other.callReply={source,kind:replyKind,delay:delay+scheduled*.13,ttl:3.8,root:bout.root,depth:bout.depth+1};other.lastAnsweredBout=bout.root;other.replyReadyAt=other.age+rand(2.2,4.5)/CALL_RATE;scheduled++;
  if(scheduled>=(source.type==='sparrow'&&kind==='contact'?3:1))break;
 }
}
function emitCall(b,kind='contact',reply=null,continuation=false){
 if(b.callTime>0||b.x<0||b.x>N||b.y<0||b.y>N)return false;
 b.callKind=kind;b.callTime= b.type==='pigeon'?(kind==='alarm'?.25:kind==='contact'?1.1:kind==='courtship'?1.3:1.5)/b.callPace:b.type==='wagtail'?.32/b.callPace:(kind==='alarm'?.6:.26)/b.callPace;b.callElapsed=0;
 if(b.type==='pigeon'&&kind==='courtship'&&!continuation){b.cooRemaining=2+Math.floor(rand(0,3));b.cooGap=rand(.07,.17)/b.callPace;if(['look','rest','sit'].includes(b.state))b.actionLeft=Math.max(b.actionLeft||0,(b.cooRemaining+1)*1.4/b.callPace);}
 globalThis.fieldSynth?.event('call',{id:b.soundId,type:b.type,kind,x:b.x,pitch:b.callPitch,pace:b.callPace,level:b.callGain});
 if(continuation)return true;
 const bout=reply||{root:++callSequence,depth:0};b.lastAnsweredBout=bout.root;hearBirdCall(b,kind,bout);
 return true;
}
function updateCalling(b,dt){
 b.callTime=Math.max(0,(b.callTime||0)-dt);b.callElapsed=(b.callElapsed||0)+dt;b.callTimer-=dt;
 if(b.type==='pigeon'&&(b.callTime>0||b.cooRemaining>0)&&(airborne(b)||['enter','leave','peck','preen','dust','guard'].includes(b.state)||b.state==='move'&&!b.courtTarget&&!(b.boutPause>0||b.navWait>0||b.turning)||b.alert>.65||b.oneLeg)){
  b.cooRemaining=0;b.callTime=0;globalThis.fieldSynth?.event('call-stop',{id:b.soundId});
 }
 if(b.type==='pigeon'&&b.cooRemaining>0){
  if(b.callReply){b.callReply.delay-=dt;b.callReply.ttl-=dt;if(b.callReply.ttl<=0||!birds.includes(b.callReply.source))b.callReply=null;}
  if(b.callTime<=0){b.cooGap-=dt;if(b.cooGap<=0&&canAnswerCall(b,b.callKind)){b.cooRemaining--;emitCall(b,b.callKind,null,true);b.cooGap=rand(.07,.17)/b.callPace;if(!b.cooRemaining)b.callTimer=rand(2.5,5.2)/(b.callPace*CALL_RATE);}}
  return;
 }
 if(b.callReply){const reply=b.callReply;reply.delay-=dt;reply.ttl-=dt;if(reply.ttl<=0||!birds.includes(reply.source)||Math.hypot(b.x-reply.source.x,b.y-reply.source.y)>120)b.callReply=null;else if(reply.delay<=0&&b.callTime<=0&&canAnswerCall(b,reply.kind)){b.callReply=null;if(emitCall(b,reply.kind,{root:reply.root,depth:reply.depth}))return;}}
 if(b.courtTarget||b.courtMale)return;
 if(b.callTimer>0||b.callTime>0)return;
 const interval=b.type==='pigeon'?[2.5,5.2]:b.type==='sparrow'?[2,4.8]:airborne(b)?[1.6,3.7]:[2.5,5.5];b.callTimer=rand(...interval)/(b.callPace*CALL_RATE);
 // Beaks occupied in feeding/preening and vigorous dust bathing stay quiet.
 if(['peck','preen','dust'].includes(b.state)||b.oneLeg){b.callTimer=rand(.8,1.8)/(b.callPace*CALL_RATE);return;}
 const peers=birds.filter(o=>o!==b&&o.type===b.type&&o.state!=='leave'&&Math.hypot(o.x-b.x,o.y-b.y)<100);
 if(b.state==='guard'||b.alert>.65){emitCall(b,'alarm');return;}
 if(b.type==='pigeon'){
  // Soft flock contact, not an automatic courtship/nest song on every rest.
  const groundedPeers=peers.filter(o=>!airborne(o)),pausedWalk=b.state==='move'&&(b.boutPause>0||b.navWait>0||b.turning);
  if(!airborne(b)&&groundedPeers.length&&(['look','rest','sit'].includes(b.state)||pausedWalk)&&Math.random()<(b.state==='sit'?.52:.82))emitCall(b,'contact');
  return;
 }
 if(b.type==='wagtail'&&airborne(b)){emitCall(b,'flight');return;}
 if(b.type==='sparrow'){
  if(airborne(b)){if(Math.random()<.65)emitCall(b,'flight');return;}
  if(Math.random()<(peers.length?.85:.25))emitCall(b,'contact');
  return;
 }
 if(b.type==='wagtail'&&!airborne(b)&&Math.random()<(peers.length?.7:.22))emitCall(b,'contact');
}
function divertLeaf(l,oldX,oldY,dt){
 if(l.z>.28)return;
 for(const b of birds){if(airborne(b))continue;const rx=b.type==='pigeon'?18:b.type==='sparrow'?9:12,ry=b.type==='pigeon'?10:7,cx=b.x,cy=b.y-2;
 const ax=(oldX-cx)/rx,ay=(oldY-cy)/ry,dx=(l.x-oldX)/rx,dy=(l.y-oldY)/ry,t=clamp(-(ax*dx+ay*dy)/(dx*dx+dy*dy||1),0,1);
 if(Math.hypot(ax+dx*t,ay+dy*t)>=1)continue;
 const plannedX=l.x,plannedY=l.y;let nx=(oldX-cx)/rx,ny=(oldY-cy)/ry,length=Math.hypot(nx,ny);if(length<.01){nx=0;ny=-1;length=1;}nx/=length;ny/=length;
 const sign=nx*(l.vy||windY)-ny*(l.vx||windX)>=0?1:-1,velocity=Math.max(3,Math.hypot(l.vx||windX,l.vy||windY)*.65);
 l.x=cx+nx*(rx+.6)-ny*sign*velocity*dt;l.y=cy+ny*(ry+.6)+nx*sign*velocity*dt;l.vx=-ny*sign*velocity;l.vy=nx*sign*velocity;
 if(!l.windborne){l.offsetX+=(l.x-plannedX);l.offsetY+=(l.y-plannedY);}
 }
}
function eyeRandom(b){b.eyeSeed=(Math.imul(b.eyeSeed??(b.soundId*7919),1664525)+1013904223)>>>0;return b.eyeSeed/4294967296;}
function updatePigeonEyes(b,dt){
 if(b.type!=='pigeon')return;b.blink=Math.max(0,(b.blink||0)-dt);b.membrane=Math.max(0,(b.membrane||0)-dt);if(airborne(b))return;
 const pace=b.temperament||1;b.nextBlink=(b.nextBlink??(3+eyeRandom(b)*5))-dt;b.nextMembrane=(b.nextMembrane??(1+eyeRandom(b)*1.2))-dt;
 if(b.nextBlink<=0){b.blink=.12+eyeRandom(b)*.08;b.nextBlink=(3+eyeRandom(b)*5)/pace;}
 const peck=b.state==='peck'&&b.peck>0,turn=b.scanPose!==b.eyeLastPose||b.turning&&!b.eyeWasTurning;
 if(peck&&!b.eyeWasPecking)b.blink=Math.max(b.blink,.08);
 if(b.nextMembrane<=0||turn){b.membrane=.05+eyeRandom(b)*.04;b.nextMembrane=(1+eyeRandom(b)*1.2)/pace;}
 b.eyeWasPecking=peck;b.eyeLastPose=b.scanPose;b.eyeWasTurning=b.turning;
}
function updateBird(dt){
 updateHabitat(dt);updatePairArrival(dt);updateSparrowArrival(dt);
 flockTimer-=dt;
 if(flockPhase==='visiting'&&flockTimer<=0){flockPhase='draining';for(const b of birds)b.leaveAfter=rand(.4,3.5)}
 if(flockPhase==='draining'&&birds.length===0){flockPhase='quiet';flockTimer=rand(4,9)}
 if(flockPhase==='quiet'&&flockTimer<=0){flockPhase='visiting';flockTimer=rand(28,44);nextBird=rand(.5,1.5)}
 if(flockPhase==='visiting'){nextBird-=dt;if(nextBird<=0&&!pendingSparrows&&birds.length+(pendingMate?1:0)<MAX_BIRDS){spawnVisitor();nextBird=rand(2,4)}}
 for(let i=birds.length-1;i>=0;i--){const b=birds[i];b.groundMoving=false;if(b.type==='pigeon'&&!['enter','move','leave'].includes(b.state)&&!b.courtTarget&&!b.courtMale)b.navProgress=null;b.age+=dt;b.actionTime+=dt;b.hunger=clamp((b.hunger??.4)+dt*.004,0,1);b.fatigue=clamp((b.fatigue??.3)+dt*(b.state==='sit'?-.015:b.state==='move'||b.state==='enter'||b.state==='leave'?.007:-.003),0,1);b.alert=Math.max(0,(b.alert||0)-dt*.15);const courting=updatePigeonCourtship(b,dt);updateCalling(b,dt);updateTail(b,dt);updateTerritory(b,dt);updateSocial(b,dt);updatePigeonEyes(b,dt);if(courting)continue;if(b.type!=='sparrow')b.hop=0;if(b.followFlight){b.followFlight.delay-=dt;if(b.followFlight.delay<=0){const plan=b.followFlight;takeOff(b,plan)}else{b.hop=0;b.peck=0;continue}}if(flockPhase==='draining'&&!airborne(b)&&b.state!=='leave'&&!(b.state==='sit'&&b.actionLeft>0)&&!bathInProgress(b)){b.leaveAfter-=dt;if(b.leaveAfter<=0)depart(b);}
 if(airborne(b)){
 const profile=flightProfiles[b.type];b.heading+=b.flightTurn*dt*.25;b.wingClock+=dt;b.wingTimer-=dt;
 if(b.wingTimer<=0){b.wingMode=b.type==='pigeon'||b.wingMode==='fold'?'flap':'fold';b.wingTimer=rand(...profile[b.wingMode]);b.wingClock=0}
 if(b.state==='sally'){const path=b.sally,u=Math.min(1,b.actionTime/path.duration),oldX=b.x,oldY=b.y,point=sallyPoint(path,u);b.x=point.x;b.y=point.y;b.heading=Math.atan2(b.y-oldY,b.x-oldX);b.z=Math.sin(Math.PI*u)*1.1;if(u>.5)b.prey=null;if(u===1){if(canStep(b,path.endX,path.endY)){b.x=path.endX;b.y=path.endY;b.z=0;b.sally=null;startLook(b,rand(.5,1));}else takeOff(b)}continue}
 const acceleration=Math.min(1,b.actionTime/profile.launch),targetBob=b.wingMode==='fold'?-profile.bob:profile.bob;
 b.flightBob+=(targetBob-b.flightBob)*(1-Math.exp(-dt*7));b.x+=Math.cos(b.heading)*b.flightSpeed*acceleration*dt;b.y+=Math.sin(b.heading)*b.flightSpeed*acceleration*dt;b.z=Math.max(0,Math.min(1.3,b.actionTime*.65)+b.flightBob);
 if(b.x< -40||b.x>N+40||b.y< -40||b.y>N+40)birds.splice(i,1);continue}

 b.actionLeft-=dt;if(b.state==='guard')continue;if(b.age>b.stayFor&&b.state!=='enter'&&b.state!=='leave'){depart(b);continue}
 if(b.state==='enter'||b.state==='move'||b.state==='leave'){const dx=b.tx-b.x,dy=b.ty-b.y,dist=Math.hypot(dx,dy);if(b.state==='leave'){b.exitAge+=dt;if(dist<2||b.x< -28||b.x>N+28||b.y< -28||b.y>N+28){birds.splice(i,1);continue}if(b.exitAge>35){b.route=null;b.navClock=0;b.exitAge=0;const targets=[[-30,b.y],[N+30,b.y],[b.x,-30],[b.x,N+30]];const target=targets.sort((a,c)=>Math.hypot(a[0]-b.x,a[1]-b.y)-Math.hypot(c[0]-b.x,c[1]-b.y))[1];setBirdTarget(b,...target)}}if(dist<2||b.actionLeft<=0){if(b.state==='enter'){if(b.entryBath){b.entryBath=false;b.intent='bath';finishMove(b)}else nextAction(b)}else finishMove(b);continue}const ux=dx/dist,uy=dy/dist;let distance=0;
 if(b.type==='sparrow'){
  if(b.hop>0){const previous=b.hop;b.hop=Math.max(0,b.hop-dt);distance=(previous-b.hop)/.22*4*b.pace;if(b.hop===0&&--b.hopsLeft<=0){b.boutPause=rand(.45,.9);b.hopsLeft=Math.floor(rand(2,5));b.scanPose=Math.random()<.5?5:13}}
  else if(b.boutPause>0)b.boutPause-=dt;
  else{b.hopWait-=dt;if(b.hopWait<=0){b.hop=.22;b.hopWait=rand(.08,.2)}}
 }else{updateWagtailWalk(b,dt);if(b.type==='wagtail'&&b.boutPause>0){b.boutPause=Math.max(0,b.boutPause-dt);distance=0;}else distance=b.speed*b.pace*(b.type==='wagtail'?(b.walkBlend||1):1)*dt;}
 distance=Math.min(dist,distance);const oldX=b.x,oldY=b.y;walkAround(b,ux*distance,uy*distance,dt);const travelled=Math.hypot(b.x-oldX,b.y-oldY);b.step+=travelled*(b.type==='pigeon'?.65/birdScale.pigeon:b.type==='wagtail'?.65:1);
 if(b.type==='wagtail'&&b.walkMode==='normal'&&['hunt','forage'].includes(b.intent)&&travelled>0&&dist>6){b.scanTravel=(b.scanTravel||0)+travelled;if(b.scanTravel>(b.scanAfter||14)){b.boutPause=rand(.3,.8);b.scanTravel=0;b.scanAfter=rand(9,19);b.scanPose=Math.random()<.5?6:13;}}
 if(b.prey){b.prey.x=b.tx+Math.sin(b.actionTime*9+b.prey.phase)*1.5;b.prey.y=b.ty+Math.cos(b.actionTime*7)*1.1}
 }else if(b.state==='peck'){
  const wasPecking=b.peck>0;b.peck=Math.max(0,b.peck-dt);b.handling=Math.max(0,b.handling-dt);b.nextPeck-=dt;
  if(wasPecking&&b.peck===0){b.prey=null;const ate=consumeFood(b);if(b.type==='sparrow'&&ate)b.handling=rand(.25,.55);b.scanPose=Math.random()<.45?5:6}
  if(b.nextPeck<=0&&b.pecksLeft>0&&b.handling===0){b.peck=b.type==='pigeon'?rand(.12,.2):b.type==='sparrow'?rand(.1,.17):.1;b.pecksLeft--;b.nextPeck=b.type==='pigeon'?rand(.3,.5):rand(.45,.8)}
  if(b.actionLeft<=0&&b.peck===0&&b.handling===0){if(b.type==='sparrow'||b.type==='wagtail')startLook(b);else nextAction(b)}
 }else if(b.state==='look'){
  b.lookNext-=dt;if(b.lookNext<=0){b.scanPose=[5,6,13][Math.floor(rand(0,3))];b.lookNext=rand(.25,.7)}if(b.actionLeft<=0)nextAction(b);
 }else if(b.state==='preen'){if(b.actionLeft<=0)beginState(b,'ruffle',.5)}
 else if(b.state==='dust'){if(b.actionLeft<=0){b.afterRuffle='preen';beginState(b,'ruffle',.55)}}
 else if(b.actionLeft<=0)nextAction(b);

 }}
function drawLeaf(l){const turn=((Math.round(l.a)%8)+8)%8,sprite=leafSprites[l.type][turn],size=l.z>.5?25:22,shadowSize=Math.round(size*.9),x=Math.round(l.x),y=Math.round(l.y),offset=shadowOffset(1+l.z*4);ctx.globalAlpha=l.shadowOpacity??.09;ctx.drawImage(leafShadowSprites[l.type][turn],Math.round(x-shadowSize/2)+offset.x,Math.round(y-shadowSize/2)+offset.y,shadowSize,shadowSize);ctx.globalAlpha=1;ctx.drawImage(sprite,x-size/2|0,y-size/2|0,size,size)}
const birdShadowSprites={};for(const type of ['pigeon','sparrow','wagtail']){const c=document.createElement('canvas');c.width=40;c.height=20;const p=c.getContext('2d'),rx=type==='pigeon'?13:type==='sparrow'?8:14,ry=type==='pigeon'?4:3;for(let y=-ry;y<=ry;y++){const w=Math.round(rx*Math.sqrt(Math.max(0,1-(y/(ry+1))**2)));p.fillStyle=Math.abs(y)===ry?'rgba(46,38,27,.3)':'rgba(46,38,27,.65)';p.fillRect(20-w,10+y,w*2,1)}birdShadowSprites[type]=c}
function birdRenderOrder(){return [...birds].sort((a,b)=>Number(airborne(a))-Number(airborne(b))||(airborne(a)?a.z-b.z:a.y-b.y))}
function drawBirdShadows(){for(const b of birds){const height=airborne(b)?b.z:0,scale=birdScale[b.type]*.86*(1-Math.min(.18,height*.1)),offset=shadowOffset(1+height*6);ctx.save();ctx.translate(Math.round(b.x)+offset.x,Math.round(b.y+5)+offset.y);ctx.globalAlpha=.18/(1+height*.8);if(airborne(b))ctx.rotate(b.heading);ctx.scale(scale,scale*.8);ctx.drawImage(birdShadowSprites[b.type],-20,-10);ctx.restore()}}
function bathPuffing(b){return Math.sin(b.actionTime*7.5+Math.sin(b.actionTime*2))>-.15}
function drawBathDust(b){if(!bathPuffing(b))return;ctx.fillStyle='#c7b184';const phase=Math.floor(b.actionTime*14);for(let i=0;i<8;i++){const radius=3+(phase+i*2)%8,angle=i*2.4+b.wiggle;ctx.fillRect(Math.round(b.x+Math.cos(angle)*radius),Math.round(b.y+4+Math.sin(angle)*radius*.5-((phase+i)%3)),1,1)}}
function drawBird(layer='all'){if(layer!=='air')drawBirdShadows();for(const b of birdRenderOrder()){if(layer==='ground'&&airborne(b)||layer==='air'&&!airborne(b))continue;
 if(b.prey){ctx.fillStyle='#242c23';ctx.fillRect(Math.round(b.prey.x),Math.round(b.prey.y-(b.state==='sally'?11:0)),1,1)}
 ctx.save();ctx.translate(Math.round(b.x),Math.round(b.y));ctx.scale(birdScale[b.type],birdScale[b.type]);
 if(airborne(b)){ctx.translate(0,-Math.round(b.z*10));ctx.rotate(b.heading);const zoom=1+b.z*.06;ctx.scale(zoom,zoom);ctx.drawImage(flyingSprite(b),-20,-20);if(b.callTime>0&&Math.sin((b.callElapsed||0)*42)>0){ctx.fillStyle='#242b25';ctx.fillRect(b.type==='pigeon'?16:14,0,2,1);}}else{
 const img=groundedSprite(b),hop=b.type==='sparrow'&&b.hop>0?Math.round(Math.sin((1-b.hop/.22)*Math.PI)*3):0;
 if(b.dir<0)ctx.scale(-1,1);const gait=pigeonGait(b);if(gait.walking){ctx.translate(0,7);ctx.rotate(gait.roll);ctx.translate(0,-7);}ctx.drawImage(img,-20,-17-hop);if(b.type==='wagtail')ctx.drawImage(tailSprites[tailPose(b)],-20,-11);

 if(b.callTime>0){const pulse=Math.sin((b.callElapsed||0)*(b.type==='pigeon'?17:42));if(pulse>-.1){ctx.fillStyle=b.type==='pigeon'?'#423c32':'#242b25';const x=b.type==='pigeon'?12:b.type==='sparrow'?9:15;if(b.type!=='pigeon'){ctx.fillRect(x,-6,3,1);ctx.fillRect(x+1,-4,2,1);}if(b.type==='pigeon'){ctx.fillStyle='#778587';ctx.fillRect(5,-4,4,2);}}}if(b.state==='peck'&&b.handling>0){ctx.fillStyle='#cab378';ctx.fillRect(9,-7,1,1)}
 }ctx.restore();if(b.state==='dust')drawBathDust(b);}}
function updateLeafSource(dt){
 fallTimer-=dt;
 if(fallTimer<=0){clock=0;nextLeaf=rand(.6,1.5);if(fallPhase==='quiet'){fallPhase='falling';fallDuration=fallTimer=rand(5,9);fallIntensity=amount*rand(1,1.8)}else{fallPhase='quiet';fallTimer=rand(16,32)}}
 if(fallPhase==='quiet'){clock=0;return}
 const progress=1-fallTimer/fallDuration,envelope=.25+.75*Math.sin(Math.PI*progress),rate=fallIntensity*envelope*(gust&&gust.sweep?.15:1),limit=gust&&gust.sweep?MAX_AIR-60:MAX_AIR;
 clock+=dt*rate;
 while(clock>=nextLeaf&&air.length<limit){air.push(incoming());clock-=nextLeaf;nextLeaf=rand(.6,1.5)}
 clock=Math.min(clock,nextLeaf);
}
function soundActors(){return birds.map(b=>{const moving=Math.abs((b.step||0)-(b.soundStep??b.step))>.001;b.soundStep=b.step;return{id:b.soundId,type:b.type,state:b.state,intent:b.intent,walkMode:b.walkMode,walkDrive:b.walkDrive||0,x:b.x,y:b.y,age:b.age,actionTime:b.actionTime,step:b.step,hop:b.hop,turning:!!b.turning,navWait:b.navWait||0,boutPause:b.boutPause||0,moving,peck:b.peck,handling:b.handling,scanPose:b.scanPose,tailTime:b.tailTime,tailPause:b.tailPause,wingClock:b.wingClock||0,wingMode:b.wingMode,beat:flightProfiles[b.type].beat,puff:b.state==='dust'&&bathPuffing(b)}})}
function markSelection(){const id=globalThis.fieldSynth?.selection?.(),b=birds.find(b=>b.soundId===id);if(!b)return;const x=Math.round(b.x),y=Math.round(b.y-(airborne(b)?b.z*10*birdScale[b.type]:0)),r=b.type==='pigeon'?16:11;ctx.fillStyle='#dfe8b0';for(const side of [-1,1]){ctx.fillRect(x+side*r,y-12,side>0?-4:4,1);ctx.fillRect(x+side*r,y-12,1,4);ctx.fillRect(x+side*r,y+8,side>0?-4:4,1);ctx.fillRect(x+side*r,y+5,1,4)}}
function frame(now){requestAnimationFrame(frame);if(now-rendered<1000/24)return;const realDt=Math.min((now-last)/1000||0,.1);last=now;rendered=now;if(!paused&&!document.hidden){const dt=realDt*speed;elapsed+=dt;updateWind(dt);updateLeafSource(dt);ageSoilMarks(dt);for(let i=air.length-1;i>=0;i--)if(advance(air[i],dt)){land(air[i]);air.splice(i,1)}updateBird(realDt);globalThis.fieldSynth?.report({wind:Math.hypot(windX,windY),pile:leaves.length,birds:birds.filter(b=>b.x>=0&&b.x<=N&&b.y>=0&&b.y<=N).length,actors:soundActors(),traceField:traceSoundField(),leafMotion:air.filter(l=>l.windborne).slice(0,12).map(l=>({type:l.type,x:l.x,y:l.y})),gust:!!gust?.sweep})}ctx.drawImage(ground,0,0);drawSoilMarks();for(const l of leaves)drawLeaf(l);for(const l of air)if(l.z<=.28)drawLeaf(l);drawBird('ground');for(const l of air)if(l.z>.28)drawLeaf(l);drawBird('air');markSelection()}
function seedPile(kind=null){
 if(!kind){const r=Math.random();kind=r<.35?'empty':r<.7?'scattered':'deep'}
 const count=kind==='deep'?Math.floor(rand(240,MAX_REST+1)):kind==='scattered'?Math.floor(rand(35,101)):0,patches=Array.from({length:3},()=>({x:rand(15,N-15),y:rand(15,N-15)}));
 for(let i=0;i<count;i++){const l=leaf(0);if(Math.random()<.5){const patch=patches[i%3];l.x=clamp(patch.x+rand(-45,45),2,N-2);l.y=clamp(patch.y+rand(-38,38),2,N-2)}else{l.x=rand(2,N-2);l.y=rand(2,N-2)}leaves.push(l)}
 return{kind,count};
}
function reset(){earth();callSequence=0;soilMarks.length=0;traceDirty=true;traceTick=0;leaves=[];air=[];birds=[];pendingMate=null;pendingSparrows=null;sparrowFlockSequence=0;pairSequence=0;nextBird=rand(1,2.5);flockPhase='visiting';flockTimer=rand(28,44);clock=0;fallPhase='quiet';fallTimer=rand(2,5);fallDuration=0;fallIntensity=0;nextLeaf=1;shapeIndex=0;gust=null;nextGust=rand(16,32);nextSweep=rand(30,45);windX=2;windY=.3;windAngle=targetAngle=.14;windStrength=targetStrength=2;windChange=rand(5,12);initialPile=seedPile()}
let lastTap=-10;
function wind(e){if(paused)return;const now=performance.now()/1000;if(now-lastTap<.35)return;lastTap=now;const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*N,y=(e.clientY-r.top)/r.height*N;
 for(const mark of soilMarks){const distance=Math.hypot(mark.x-x,mark.y-y);if(distance<34)mark.age=Math.min(180,mark.age+6*(1-distance/34));}traceDirty=true;
 // A persistent tolerant fraction of pigeons may watch instead of joining an escape.
 for(const b of birds)if(b.type==='pigeon'&&b.tapTolerance<.32){b.ignoreFlockUntil=b.age+5;b.followFlight=null;}
 for(const b of birds){const distance=Math.hypot(b.x-x,b.y-y);if(airborne(b)||distance>90)continue;if(b.type==='pigeon'&&distance<34&&b.tapTolerance<.78&&fingerAvoid(b,x,y))continue;b.alert=Math.max(b.alert||0,.8);emitCall(b,'alarm');
 if(b.type==='pigeon'&&b.tapTolerance<.32){if(b.state!=='sit')startLook(b,rand(1,2));continue;}
 takeOff(b);b.heading=Math.atan2(b.y-y,b.x-x)+rand(-.25,.25);b.flightTurn=rand(-.15,.15);
 }
 for(let i=leaves.length-1;i>=0;i--){const l=leaves[i],dx=l.x-x,dy=l.y-y;if(Math.hypot(dx,dy)<34&&air.length<MAX_AIR){leaves.splice(i,1);lift(l,dx*.6,dy*.6,rand(.07,.25),rand(3,5));}}
}
let soilGesture=null;
function touchedSurface(point){
 const stoneIndex=terrain.stones.findIndex(stone=>Math.hypot(point.x-stone.x,point.y-stone.y)<=stone.r+1);
 if(stoneIndex>=0){const stone=terrain.stones[stoneIndex];return{kind:'stone',id:'stone:'+stoneIndex,size:stone.r,x:point.x};}
 const px=Math.round(point.x),py=Math.round(point.y);for(let y=py-1;y<=py+1;y++)for(let x=px-1;x<=px+1;x++)if(x>=0&&x<N&&y>=0&&y<N){const owner=vegetationMask[y*N+x];if(owner){const plant=terrain.plants[owner-1];return{kind:'grass',id:'grass:'+owner,size:plant?.size??1,dry:plant?.dry??.3,x:point.x};}}
 return null;
}
function gestureSound(point,speed){const surface=touchedSurface(point),key=surface?.id??null;
 globalThis.fieldSynth?.stroke?.({active:!surface,x:point.x,y:point.y,speed});
 if(surface&&key!==soilGesture.contact)globalThis.fieldSynth?.surface?.(surface);soilGesture.contact=key;
}
function soilPoint(e){const r=canvas.getBoundingClientRect();return{x:clamp((e.clientX-r.left)/r.width*N,1,N-2),y:clamp((e.clientY-r.top)/r.height*N,1,N-2)};}
function beginSoilGesture(e,id){if(soilGesture)return;const point=soilPoint(e);soilGesture={id,start:point,last:point,drawing:false,at:performance.now()};markSoilLine(point,point);gestureSound(point,0);wind(e);}
function moveSoilGesture(e,id){if(!soilGesture||soilGesture.id!==id)return;const point=soilPoint(e);if(!soilGesture.drawing&&Math.hypot(point.x-soilGesture.start.x,point.y-soilGesture.start.y)>=2.5)soilGesture.drawing=true;if(soilGesture.drawing)markSoilLine(soilGesture.last,point);const now=performance.now(),speed=Math.hypot(point.x-soilGesture.last.x,point.y-soilGesture.last.y)/Math.max(.016,(now-soilGesture.at)/1000);soilGesture.at=now;soilGesture.last=point;gestureSound(point,speed);wind(e);}
function endSoilGesture(e,id,cancel=false){if(!soilGesture||soilGesture.id!==id)return;if(!cancel)moveSoilGesture(e,id);soilGesture=null;globalThis.fieldSynth?.stroke?.({active:false});}
canvas.addEventListener('pointerdown',e=>{if(e.button!==undefined&&e.button!==0)return;beginSoilGesture(e,e.pointerId);if(canvas.setPointerCapture)try{canvas.setPointerCapture(e.pointerId)}catch{}});
canvas.addEventListener('pointermove',e=>moveSoilGesture(e,e.pointerId));
canvas.addEventListener('pointerup',e=>endSoilGesture(e,e.pointerId));
canvas.addEventListener('pointercancel',e=>endSoilGesture(e,e.pointerId,true));
canvas.addEventListener('lostpointercapture',e=>endSoilGesture(e,e.pointerId,true));
if(!globalThis.PointerEvent){canvas.addEventListener('touchstart',e=>{const t=e.changedTouches?.[0];if(t)beginSoilGesture(t,t.identifier);},{passive:true});canvas.addEventListener('touchmove',e=>{for(const t of e.changedTouches||[])moveSoilGesture(t,t.identifier);},{passive:true});canvas.addEventListener('touchend',e=>{for(const t of e.changedTouches||[])endSoilGesture(t,t.identifier);},{passive:true});canvas.addEventListener('touchcancel',e=>{for(const t of e.changedTouches||[])endSoilGesture(t,t.identifier,true);},{passive:true});}
document.addEventListener('visibilitychange',()=>{if(document.hidden){soilGesture=null;globalThis.fieldSynth?.stroke?.({active:false});}last=performance.now();rendered=0});reset();requestAnimationFrame(frame)})();



