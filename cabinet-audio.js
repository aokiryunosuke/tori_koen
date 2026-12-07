/* Six event voices with fixed internal routing. Original sound designs, not hardware emulations. */
(()=>{'use strict';const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),panAt=x=>clamp((x??96)/96-1,-1,1);
const sounds=[['wood','木琴','丸い木の打音'],['bell','鐘','不協和な倍音の餘韻'],['glass','硝子','FMによる硬い輝き'],['pluck','撥弦','明るく彈けて減衰'],['bass','低音','太く短い電子低音'],['reed','笛・リード','震へる息の音色'],['pad','雲','ゆつくり廣がる和音'],['water','水滴','音高の滑る水の粒'],['kick','大太鼓','低く沈む打音'],['rim','小さな打擊','乾いた短い打音'],['shaker','砂','高域の雜音の粒'],['metal','金屬','ざらつく金屬の振動'],['seat','座る音','柔らかな持續音'],['walk','步く音','步調を持つ持續音'],['air','飛ぶ音','羽ばたきの持續音'],['leaf','落葉','乾いた葉擦れ']].map(([id,name,description])=>({id,name,description}));
const species=[{id:'pigeon',label:'鳩',note:52},{id:'sparrow',label:'雀',note:76},{id:'wagtail',label:'ハクセキレイ',note:67}];
const definitions={pigeon:[['walk','步く','walk',0,.32],['peck','啄む','wood',7,.5],['look','見囘す','bell',5,.15],['preen','羽繕ひ','shaker',0,.28],['ruffle','身震ひ','metal',3,.3],['sit','座る','seat',-12,.25],['rest','休む','reed',-7,.2],['fly','飛ぶ','air',7,.55]],sparrow:[['walk','跳ねる','wood',0,0.16],['peck','啄む','pluck',4,0.2925],['look','見囘す','water',7,0.0975],['preen','羽繕ひ','shaker',-7,0.1625],['ruffle','身震ひ','shaker',0,0.195],['dust','砂浴び','shaker',-12,0.182],['rest','休む','glass',-12,0.117],['fly','飛ぶ','air',5,0.2925]],wagtail:[['walk','步く','pluck',0,.35],['peck','啄む','glass',5,.4],['look','見囘す','bell',7,.15],['preen','羽繕ひ','shaker',-7,.25],['ruffle','身震ひ','metal',0,.25],['rest','休む','reed',-12,.2],['tail','尾を振る','water',12,.3],['fly','飛ぶ','air',7,.5],['sally','捕蟲飛翔','air',12,.5],['guard','警戒','metal',-5,.35]]};
const channels=[{id:'leaf',label:'落葉',note:65,sound:'leaf',level:.7},{id:'gust',label:'風',note:43,sound:'pad',level:.3},...species.flatMap(sp=>definitions[sp.id].map(([action,label,sound,offset,level])=>({id:sp.id+'.'+action,group:sp.id,action,label,note:sp.note+offset,sound,level})))];
const frequencies={leaf:347,gust:97,pigeon:{walk:62.5,peck:248,look:222,preen:161,ruffle:198,sit:82.8,rest:109,fly:83.9},sparrow:{walk:657,peck:834,look:991,preen:438,ruffle:669,dust:327,rest:334,fly:882},wagtail:{walk:389,peck:527,look:583,preen:263,ruffle:397,rest:193,tail:789,fly:594,sally:1169,guard:297}};
for(const c of channels)c.frequency=c.group?frequencies[c.group][c.action]:frequencies[c.id];
const palettes=[];

const controls=[
 {key:'vcoTune',label:'音高',min:-24,max:24,value:0,unit:'st',spread:.45,drift:.12},
 {key:'harmonic',label:'質感',min:0,max:1,value:.5,spread:.065,drift:.025},
 {key:'cutoff',label:'周波數',min:80,max:14000,value:3500,unit:'Hz',log:true,spread:.18,drift:.06},
 {key:'res',label:'共鳴',min:.1,max:8,value:.7,spread:.12,drift:.025},
 {key:'attack',label:'立上り',min:.005,max:2,value:.05,unit:'s',log:true,spread:.12,drift:.08},
 {key:'decay',label:'減衰',min:.03,max:3,value:.35,unit:'s',log:true,spread:.12,drift:.08},
 {key:'sustain',label:'持續',min:.08,max:1,value:.75,spread:.04,drift:.025},
 {key:'release',label:'餘韻',min:.03,max:2,value:.12,unit:'s',log:true,spread:.12,drift:.08},
 {key:'lfoRate',label:'速さ',min:.03,max:8,value:.6,unit:'Hz',log:true,spread:.15,drift:.1},
 {key:'lfoDepth',label:'深さ',min:0,max:1,value:.1,spread:.05,drift:.02},

];
const choices={wave:['original','sine','triangle','square','sawtooth'],filterType:['lowpass','bandpass','highpass'],lfoWave:['sine','triangle'],lfoTarget:['pitch','filter','amp']};
function defaults(c){return Object.assign(Object.fromEntries(controls.map(p=>[p.key,p.value])),{wave:'original',filterType:'lowpass',lfoWave:'sine',lfoTarget:c.group==='sparrow'?'amp':c.group==='wagtail'?'pitch':'filter',cutoff:c.group==='pigeon'?2200:c.group==='sparrow'?6500:4200,sustain:c.action==='sit'?.9:.75,attack:['sit','rest'].includes(c.action)?.12:.035,release:c.action==='fly'?.28:.12});}


function restoredBirdAction(id){return /\.(fly|sally)$/.test(id)||id==='sparrow.dust';}
function shortBirdAction(id){return !restoredBirdAction(id)&&( id.startsWith('sparrow.')||id.startsWith('wagtail.')||id==='pigeon.peck'||id==='pigeon.walk');}

class Cabinet{
 constructor(){this.channels=Object.fromEntries(channels.map(c=>[c.id,{...defaults(c),sound:c.sound,pitch:0,level:c.level}]));this.params={brightness:1,length:1,volume:.65};this.events={};this.count=0;this.enabled=false;this.context=null;this.voices=new Set();this.stats={wind:0,pile:0,birds:0,actors:[],gust:false};this.groups=Object.fromEntries(species.map(s=>[s.id,{pitch:0,level:.7}]));this.live=new Map();this.motionPulses=new Map();this.active=new Set();this.activeIndividuals=new Map();this.lastReport=-100;this.nextRustle=0;this.rustleIndex=0;this.auto=true;this.individuals=new Map();this.rng=globalThis.crypto?.getRandomValues?globalThis.crypto.getRandomValues(new Uint32Array(1))[0]:17319;this.autoTime=0;this.speciesMotion=Object.fromEntries([...species.map(s=>s.id),'env'].map(id=>[id,{current:{},target:{},next:0}]));}
 configure(id,key,value){const c=this.channels[id];if(!c)return;if(key==='sound'){if(value==='none'||sounds.some(s=>s.id===value))c.sound=value;}else if(choices[key]?.includes(value))c[key]=value;else if(controls.some(p=>p.key===key)&&Number.isFinite(+value)){const p=controls.find(p=>p.key===key);c[key]=clamp(+value,p.min,p.max);}else if(['pitch','level'].includes(key)&&Number.isFinite(+value))c[key]=key==='pitch'?Math.round(clamp(+value,-24,24)):clamp(+value,0,1);}
 random(){this.rng=(Math.imul(this.rng,1664525)+1013904223)>>>0;return this.rng/4294967296;}
 remember(b){let person=this.individuals.get(b.id);if(!person){const traits=Object.fromEntries(controls.map(p=>[p.key,this.random()*2-1]));person={id:b.id,type:b.type,traits,overrides:{},current:{},target:{},next:0,seen:this.autoTime,alive:true};this.individuals.set(b.id,person);}person.alive=true;person.seen=this.autoTime;return person;}
 advanceAuto(now){const dt=clamp(now-(this.autoTime||now),0,.1);this.autoTime=now;if(!this.auto)return;for(const motion of [...Object.values(this.speciesMotion),...this.individuals.values()]){if(now>=motion.next){motion.next=now+5+this.random()*7;for(const p of controls)motion.target[p.key]=this.random()*2-1;}for(const p of controls)motion.current[p.key]=(motion.current[p.key]||0)+((motion.target[p.key]||0)-(motion.current[p.key]||0))*(1-Math.exp(-dt*.35));}}
 profile(id,individualId=null){const base=this.channels[id],spec=channels.find(c=>c.id===id);if(!base||!spec)return null;const person=this.individuals.get(individualId),over=person?.overrides[id]||{},result={...base,...over},groupMotion=this.speciesMotion[spec.group||'env'];for(const p of controls){const center=result[p.key],offset=(groupMotion?.current[p.key]||0)*p.drift*3+(person?person.traits[p.key]*p.spread+(person.current[p.key]||0)*p.drift:0);result[p.key]=clamp(p.log?center*2**offset:center+offset,p.min,p.max);}return result;}
 edit(individualId,id,key,value){if(individualId===null){this.configure(id,key,value);return;}const person=this.individuals.get(individualId);if(!person||!this.channels[id])return;let valid;if(key==='sound')valid=value==='none'||sounds.some(s=>s.id===value);else if(choices[key])valid=choices[key].includes(value);else{const p=controls.find(p=>p.key===key);if(p&&Number.isFinite(+value)){value=clamp(+value,p.min,p.max);valid=true;}}if(valid){person.overrides[id]??={};person.overrides[id][key]=value;}this.sync();}
 resetIndividual(id){const person=this.individuals.get(id);if(person)person.overrides={};this.sync();}
 set(key,value){if(!(key in this.params)||!Number.isFinite(+value))return;const bounds={brightness:[.05,1],length:[.35,2.5],volume:[0,.7]};this.params[key]=clamp(+value,...bounds[key]);this.update();}
 palette(index){if(!palettes[index])return;channels.forEach((c,i)=>{this.channels[c.id].sound=palettes[index].sounds[i];});}
 configureGroup(id,key,value){if(!this.groups[id]||!Number.isFinite(+value))return;if(key==='pitch')this.groups[id].pitch=Math.round(clamp(+value,-24,24));if(key==='level')this.groups[id].level=clamp(+value,0,1);this.sync();}
 report(stats){this.stats={...this.stats,...stats};this.lastReport=(globalThis.performance?.now?.()||0)/1000;this.sync();}
 sync(){const now=(globalThis.performance?.now?.()||0)/1000,desired=new Map();this.advanceAuto(now);this.updateAtmosphere(now);this.updateCanopy();this.updateTraceBed();this.updateStroke();this.active.clear();this.activeIndividuals.clear();for(const person of this.individuals.values())person.alive=false;if(now-this.lastReport<.4){for(const b of this.stats.actors||[]){if(!this.groups[b.type]||b.x<0||b.x>192||b.y<0||b.y>192)continue;this.remember(b);const action=['enter','move','leave'].includes(b.state)?'walk':b.state==='guard'?'guard':b.state;const id=b.type+'.'+action;if(!this.channels[id])continue;let strength=.5;
 if(action==='walk')strength=b.turning||b.navWait>0||b.boutPause>0?0:b.type==='sparrow'?(b.hop>0?.25+.75*Math.sin(Math.PI*(1-b.hop/.22)):0):b.moving?.5+.45*Math.abs(Math.sin(b.step*Math.PI/2)):0;
 else if(action==='peck')strength=b.peck>0?1:b.handling>0?.25:.08;
 else if(action==='dust')strength=b.puff?.25+.75*Math.abs(Math.sin(b.actionTime*12)):.15;
 else if(action==='preen')strength=.2+.6*Math.abs(Math.sin(b.actionTime*5));
 else if(action==='ruffle')strength=.3+.7*Math.abs(Math.sin(b.actionTime*14));
 else if(action==='fly'||action==='sally')strength=b.wingMode==='fold'?.55:.65+.3*Math.abs(Math.sin(b.wingClock*b.beat*Math.PI*2));
 else if(action==='sit')strength=.9+.04*Math.sin(b.age*.8);
 else if(action==='rest')strength=.35;
 else if(action==='look')strength=b.scanPose===13?.6:.25;
 else if(action==='guard')strength=.6;
 desired.set(String(b.id)+':main',{id,individualId:b.id,strength,pan:panAt(b.x),walkDrive:b.walkDrive||0,intent:b.intent,actor:b});
 if(b.type==='wagtail'&&(!['walk','fly','sally'].includes(action)||action==='walk'&&b.boutPause>0)&&b.tailPause<=0)desired.set(String(b.id)+':tail',{id:'wagtail.tail',individualId:b.id,strength:.1+.7*Math.abs(Math.sin(b.tailTime*Math.PI*2)),pan:panAt(b.x),actor:b});}
 if(this.enabled&&this.context?.state==='running'&&this.stats.leafMotion?.length&&now>=this.nextRustle){const l=this.stats.leafMotion[this.rustleIndex++%this.stats.leafMotion.length];this.playLeaf({...l,friction:true,energy:.28});this.nextRustle=now+.1+this.random()*.1;}
 }
 for(const [key,voice] of this.live)if(!desired.has(key)||!this.enabled||this.context?.state!=='running'){voice.stop();this.live.delete(key);}
 for(const key of this.motionPulses.keys())if(!desired.has(key))this.motionPulses.delete(key);
 for(const [key,d] of desired){const config=this.profile(d.id,d.individualId),spec=channels.find(c=>c.id===d.id),group=this.groups[spec.group],signature=d.id+':'+config.sound+':'+config.wave+':'+config.pitch+':'+(group?.pitch||0);if(d.id==='wagtail.walk'){const drive=clamp(d.walkDrive,0,1);config.cutoff=Math.min(14000,config.cutoff*(1+drive*.9));config.res=Math.min(8,config.res+drive*.35);config.lfoRate=Math.min(20,config.lfoRate*(1+drive*1.7));}else if(d.id==='pigeon.walk'&&d.intent==='fingerAvoid'){config.cutoff=Math.min(9000,config.cutoff*1.35);config.lfoRate=Math.min(20,config.lfoRate*1.25);config.res=Math.min(8,config.res+.2);}if(d.strength>.01&&config.sound!=='none'){this.active.add(d.id);if(d.individualId!==undefined){if(!this.activeIndividuals.has(d.individualId))this.activeIndividuals.set(d.individualId,new Set());this.activeIndividuals.get(d.individualId).add(d.id);}}if(!this.enabled||this.context?.state!=='running')continue;
 if(shortBirdAction(d.id)){const old=this.live.get(key);if(old){old.stop();this.live.delete(key);}this.pulseBirdAction(key,d,now);continue;}
 let voice=this.live.get(key);if(voice&&(voice.signature!==signature||voice.stopped)){voice.stop();this.live.delete(key);voice=null;}if(!voice&&config.sound!=='none'&&config.level>0){voice=this.play(d.id,{held:true,individualId:d.individualId,pan:d.pan});if(voice){voice.signature=signature;this.live.set(key,voice);}}if(voice){voice.modulate(config);voice.motion(d.strength*(group?.level??1),d.pan);}}
 for(const [id,person] of this.individuals)if(!person.alive&&now-person.seen>20)this.individuals.delete(id);while(this.individuals.size>32){const old=[...this.individuals.values()].filter(p=>!p.alive).sort((a,b)=>a.seen-b.seen)[0];if(!old)break;this.individuals.delete(old.id);}
 }

 pulseBirdAction(key,d,now){
  const b=d.actor||{},action=d.id.split('.')[1],old=this.motionPulses.get(key),state=old&&old.id===d.id?old:{id:d.id,token:null,next:0};
  this.motionPulses.set(key,state);if(d.strength<=.01)return;
  let token,interval=.12;
  if(action==='walk'){if(b.turning||b.navWait>0||b.boutPause>0||!b.moving)return;token=Math.floor((b.step||0)/2);interval=b.type==='wagtail'?.065:.09;}
  else if(action==='peck'){if(!(b.peck>0)){state.token=null;return;}token='peck';interval=.07;}
  else if(action==='fly'||action==='sally'){if(b.wingMode==='fold')return;token=Math.floor((b.wingClock||0)*(b.beat||7));interval=.06;}
  else if(action==='tail'){if(b.tailPause>0)return;token=Math.floor((b.tailTime||0)*2);interval=.12;}
  else if(action==='dust'){if(!b.puff)return;interval=.11;token=Math.floor((b.actionTime||0)/interval);}
  else{interval=action==='preen'?.16:action==='ruffle'?.075:action==='look'||action==='rest'?.85:.2;token=Math.floor((b.actionTime||0)/interval);}
  if(token===state.token||now<state.next)return;
  state.token=token;state.next=now+interval;
  this.playBirdTick(d.id,{individualId:d.individualId,pan:d.pan,strength:d.strength,drive:d.walkDrive});
 }
 playBirdTick(id,options={}){
  const config=this.profile(id,options.individualId),spec=channels.find(c=>c.id===id),c=this.context;if(!config||!spec||!c||config.sound==='none'||config.level<=0)return;
  while(this.voices.size>=24){const old=[...this.voices].find(v=>!v.held);if(!old)return;old.stop();}
  const colour=this.callTone({type:spec.group,id:options.individualId}),action=spec.action,noisy=['preen','ruffle','dust','fly','sally'].includes(action),attack=.0015+colour.shape*.001,decay=({walk:.045,peck:.035,preen:.045,ruffle:.055,dust:.06,fly:.06,sally:.065,tail:.04,look:.035,rest:.04,guard:.05}[action]||.045)*(.9+colour.spacing*.2),release=.012,duration=attack+decay+release+.006,t=c.currentTime+.003,f=spec.frequency*2**((config.pitch+config.vcoTune+(this.groups[spec.group]?.pitch||0))/12),gain=c.createGain(),pan=c.createStereoPanner(),sources=[],nodes=[gain,pan];
  gain.gain.value=0;pan.pan.value=clamp(options.pan??0,-1,1);gain.connect(pan);pan.connect(this.bus);
  const peak=.7*config.level*(this.groups[spec.group]?.level??.7)*clamp(options.strength??1,0,1)*(noisy?.65:1);
  gain.gain.setValueAtTime(.00001,t);gain.gain.linearRampToValueAtTime(peak,t+attack);gain.gain.exponentialRampToValueAtTime(Math.max(.00002,peak*.025),t+attack+decay);gain.gain.exponentialRampToValueAtTime(.00001,t+duration);
  if(noisy){const n=c.createBufferSource(),band=c.createBiquadFilter();n.buffer=this.noise;n.loop=true;band.type='bandpass';band.frequency.value=(action==='fly'||action==='sally'?1700:action==='dust'?2600:3400)*colour.brightness;band.Q.value=.55;n.connect(band);band.connect(gain);n.start(t);n.stop(t+duration);sources.push(n);nodes.push(n,band);}
  else{for(const [ratio,level] of [[1,.85],[2.37,.1+colour.grain*.05]]){const o=c.createOscillator(),a=c.createGain();o.type=ratio===1?'triangle':'sine';o.frequency.value=f*ratio*(1+clamp(options.drive||0,0,1)*.035);a.gain.value=level;o.connect(a);a.connect(gain);o.start(t);o.stop(t+duration);sources.push(o);nodes.push(o,a);}}
  const voice={held:false,sound:'bird-tick',channel:id,individualId:options.individualId,duration,attack,decay,release,stop:()=>{if(voice.stopped)return;voice.stopped=true;gain.gain.setTargetAtTime(0,c.currentTime,.004);for(const n of sources)try{n.stop(c.currentTime+.02)}catch{}this.voices.delete(voice);}};
  let ended=0;for(const n of sources)n.onended=()=>{if(++ended===sources.length){for(const node of nodes)node.disconnect();this.voices.delete(voice);}};this.voices.add(voice);return voice;
 }

 preview(id,individualId=null){if(!this.channels[id])return;const voice=this.play(id,{held:id!=='leaf',individualId});if(voice?.motion){voice.motion(this.groups[channels.find(c=>c.id===id)?.group]?.level??.7,0);setTimeout(()=>voice.stop(),Math.max(1400,(voice.profile.attack+voice.profile.decay+.3)*1000));}return voice;}

 event(id,detail={}){if(id==='call-stop'){for(const v of this.voices)if(v.sound==='call'&&v.species==='pigeon'&&v.individualId===detail.id)v.stop();return true;}if(id==='call'){if(this.enabled&&this.context?.state==='running')return !!this.playCall(detail);return false;}if(!this.channels[id])return false;const now=globalThis.performance?.now?.()/1000||0,interval={leaf:.085,peck:.09,flight:.16,dust:.5,alert:.5,gust:.5}[id];if(detail!==true&&this.events[id]!==undefined&&now-this.events[id]<interval)return false;this.events[id]=now;this.count++;if(id==='leaf'&&this.enabled&&this.context?.state==='running')this.play(id,{leaf:typeof detail==='object'?detail:{}});return true;}
 attach(context){this.context=context;const c=context;this.bus=c.createGain();this.master=c.createGain();this.master.gain.value=0;this.compressor=c.createDynamicsCompressor();this.compressor.threshold.value=-22;this.compressor.knee.value=16;this.compressor.ratio.value=3;this.compressor.attack.value=.012;this.compressor.release.value=.28;this.bus.connect(this.master);this.master.connect(this.compressor);this.compressor.connect(c.destination);this.noise=c.createBuffer(1,c.sampleRate*2,c.sampleRate);const data=this.noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=this.random()*2-1;this.buildAtmosphere();this.buildCanopy();this.update();}
 update(){if(this.context)this.master.gain.setTargetAtTime(this.enabled?this.params.volume:0,this.context.currentTime,.02);}

 // One reusable saw voice follows the held drawing gesture, with continuous unquantised drift.
 stroke(state={}){this.strokeState={active:!!state.active,x:clamp(state.x??96,0,192),y:clamp(state.y??96,0,192),speed:clamp(state.speed??0,0,240),at:this.context?.currentTime||0};this.updateStroke();}
 updateStroke(){
  const c=this.context,state=this.strokeState,held=!!(state?.active&&this.enabled&&c?.state==='running');
  if(!c)return;if(!this.drawingVoice&&!held)return;
  if(!this.drawingVoice){const osc=c.createOscillator(),filter=c.createBiquadFilter(),gain=c.createGain(),pan=c.createStereoPanner(),lfo=c.createOscillator(),depth=c.createGain();
   osc.type='sawtooth';osc.frequency.value=145;filter.type='lowpass';filter.frequency.value=900;filter.Q.value=.8;gain.gain.value=0;lfo.type='sine';lfo.frequency.value=.13;depth.gain.value=15;
   osc.connect(filter);filter.connect(gain);gain.connect(pan);pan.connect(this.bus);lfo.connect(depth);depth.connect(osc.detune);osc.start(c.currentTime);lfo.start(c.currentTime);
   this.drawingVoice={osc,filter,gain,pan,lfo,depth,next:0,drift:0,tint:0};
  }
  const v=this.drawingVoice,t=c.currentTime;if(!held){v.gain.gain.setTargetAtTime(0,t,.065);return;}
  if(t>=v.next){v.drift=(this.random()-.5)*32;v.tint=this.random();v.next=t+.8+this.random()*2.3;v.lfo.frequency.setTargetAtTime(.07+this.random()*.34,t,.9);v.depth.gain.setTargetAtTime(12+this.random()*38,t,.9);}
  const motion=Math.min(1,state.speed*Math.exp(-Math.max(0,t-state.at)*3)/100),shade=clamp(.5+.30*Math.sin(t*.61)+.20*Math.sin(t*1.71+.8)+.20*(v.tint-.5),0,1),height=(192-state.y)/192,resonance=.55+v.tint*2.3+motion*.55;
  v.osc.frequency.setTargetAtTime(125+(192-state.y)*.22+v.drift+10*Math.sin(t*.19),t,.18);
  v.filter.frequency.setTargetAtTime(260*Math.pow(22,clamp(.05+.65*shade+.35*motion+.18*height,0,1)),t,.16);v.filter.Q.setTargetAtTime(resonance,t,.28);
  v.pan.pan.setTargetAtTime(panAt(state.x),t,.06);v.gain.gain.setTargetAtTime((.07+.04*motion)*(.82+.14*Math.sin(t*.61)+.04*Math.sin(t*2.13))/Math.sqrt(Math.max(1,resonance*.65)),t,.045);
 }
 surfaceProfile(meta){let hash=2166136261;for(const ch of String(meta.id||meta.kind))hash=Math.imul(hash^ch.charCodeAt(0),16777619)>>>0;const a=(hash%1009)/1009,b=((hash>>>10)%1013)/1013,stone=meta.kind==='stone';return{kind:meta.kind,id:meta.id,frequency:stone?(920+a*480)/Math.sqrt(clamp(meta.size??4,1,12)/4):1700+a*1100,duration:stone?.19+b*.16:.16+b*.14,level:stone?.115+a*.025:.16+a*.035,grain:a,colour:b};}
 touchSurface(meta={}){
  const c=this.context;if(!this.enabled||c?.state!=='running'||!['grass','stone'].includes(meta.kind))return false;
  const t=c.currentTime;if(t-(this.lastSurfaceTime??-10)<.12||this.voices.size>=24)return false;this.lastSurfaceTime=t;
  const profile=this.surfaceProfile(meta),sources=[],nodes=[],gain=c.createGain(),pan=c.createStereoPanner();nodes.push(gain,pan);pan.pan.value=panAt(meta.x);gain.connect(pan);pan.connect(this.bus);
  const voice={held:false,surface:profile,stop:()=>{if(voice.stopped)return;voice.stopped=true;gain.gain.setTargetAtTime(0,c.currentTime,.01);for(const source of sources)try{source.stop(c.currentTime+.035)}catch{}this.voices.delete(voice);}};this.voices.add(voice);
  gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(profile.level,t+(meta.kind==='grass'?.018:.002));gain.gain.exponentialRampToValueAtTime(.00001,t+profile.duration);
  const noise=c.createBufferSource(),filter=c.createBiquadFilter();nodes.push(noise,filter);noise.buffer=this.noise;noise.loop=true;noise.playbackRate.value=.85+profile.grain*.3;filter.type='bandpass';filter.frequency.value=profile.frequency;filter.Q.value=meta.kind==='grass'?.65:1.6;noise.connect(filter);
  if(meta.kind==='grass')filter.connect(gain);else{const click=c.createGain();click.gain.value=.18;filter.connect(click);click.connect(gain);nodes.push(click);for(const [ratio,level] of [[1,.8],[1.43,.28]]){const osc=c.createOscillator(),amp=c.createGain();osc.type='sine';osc.frequency.value=profile.frequency*ratio;amp.gain.value=level;osc.connect(amp);amp.connect(gain);sources.push(osc);nodes.push(osc,amp);}}
  sources.push(noise);for(const source of sources){source.start(t);source.stop(t+profile.duration+.025);}noise.onended=()=>{voice.stop();for(const n of nodes)try{n.disconnect()}catch{}};return voice;
 }
 requestPlaybackSession(){const session=globalThis.navigator?.audioSession;if(!session)return false;try{if(this.previousAudioType===undefined)this.previousAudioType=session.type;session.type='playback';return session.type==='playback';}catch{return false;}}
 releasePlaybackSession(){const session=globalThis.navigator?.audioSession;if(this.previousAudioType===undefined)return;try{if(session?.type==='playback')session.type=this.previousAudioType;}catch{}delete this.previousAudioType;}
 async start(){this.requestPlaybackSession();if(!this.context){const Context=globalThis.AudioContext||globalThis.webkitAudioContext;if(!Context)throw new Error('このブラウザーでは音聲を開始できません。');this.attach(new Context());}const revision=this.startRevision||0;await this.context.resume();if(revision!==(this.startRevision||0))return false;this.enabled=true;this.update();this.sync();return true;}
 mute(){this.startRevision=(this.startRevision||0)+1;this.enabled=false;this.updateTraceBed();this.strokeState=null;this.updateStroke();this.releasePlaybackSession();for(const v of this.voices)v.stop();this.live.clear();this.motionPulses.clear();this.update();}
 buildCanopy(){
 const c=this.context;this.canopy=[];
 // Continuous filtered noise replaces the pitched gust voice; no repeated source allocation.
 for(let i=0;i<3;i++){const source=c.createBufferSource(),hp=c.createBiquadFilter(),lp=c.createBiquadFilter(),gain=c.createGain(),pan=c.createStereoPanner();source.buffer=this.noise;source.loop=true;source.playbackRate.value=[.87,1.03,1.17][i];hp.type='highpass';hp.frequency.value=[450,700,1050][i];hp.Q.value=.4;lp.type='lowpass';lp.frequency.value=[3800,5200,6700][i];lp.Q.value=.5;gain.gain.value=0;pan.pan.value=panAt(i*96);source.connect(hp);hp.connect(lp);lp.connect(gain);gain.connect(pan);pan.connect(this.bus);source.start(c.currentTime);this.canopy.push({source,gain,pan,lp,index:i});}
 }
 updateCanopy(){if(!this.context||!this.canopy)return;const t=this.context.currentTime,w=clamp((this.stats.wind||0)/45,0,1),power=Math.max(0,w-.025)**.78;for(const a of this.canopy){const flutter=.82+.12*Math.sin(t*(1.17+a.index*.31)+a.index*2)+.06*Math.sin(t*3.73+a.index);a.gain.gain.setTargetAtTime(power*.23*flutter,t,.3);a.lp.frequency.setTargetAtTime((2800+a.index*1100)*(1+w*.65),t,.5);}}
 buildAtmosphere(){
 const c=this.context;this.atmosphere=[];this.ambienceNext=0;
 // Three independent noise bands: slow low rumble, broad air, fine distant hiss.
 for(let layer=0;layer<3;layer++){const n=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain(),pan=c.createStereoPanner(),buffer=c.createBuffer(1,c.sampleRate*4,c.sampleRate),data=buffer.getChannelData(0);let brown=0,pink=0;
 for(let i=0;i<data.length;i++){const white=this.random()*2-1;brown=(brown+.025*white)/1.025;pink=.985*pink+.015*white;data[i]=layer===0?brown*4:layer===1?pink*3:white;}
 n.buffer=buffer;n.loop=true;n.playbackRate.value=.91+layer*.073;filter.type=layer===0?'lowpass':layer===1?'bandpass':'highpass';filter.frequency.value=[320,1100,4600][layer];filter.Q.value=.4;gain.gain.value=[.06,.03375,.00525][layer];pan.pan.value=[-.35,.22,.55][layer];n.connect(filter);filter.connect(gain);gain.connect(pan);pan.connect(this.bus);n.start(c.currentTime);this.atmosphere.push({source:n,filter,gain,pan,layer});}
 }
 updateAtmosphere(now){if(!this.context||!this.atmosphere||now<this.ambienceNext)return;this.ambienceNext=now+2+this.random()*5;const t=this.context.currentTime,wind=clamp((this.stats.wind||0)/45,0,1);for(const a of this.atmosphere){const level=[.06,.03375,.00525][a.layer]*(.65+this.random()*.6)*(1+wind*.35);a.gain.gain.setTargetAtTime(level,t,2+this.random()*3);a.filter.frequency.setTargetAtTime([320,1100,4600][a.layer]*(.7+this.random()*.6),t,3);a.pan.pan.setTargetAtTime((this.random()-.5)*1.3,t,4);}}
 updateTraceBed(){
  const c=this.context;if(!c)return;const now=(globalThis.performance?.now?.()||0)/1000,active=this.enabled&&c.state==='running'&&now-this.lastReport<.4,field=this.stats.traceField||[];
  if(!this.traceBed){if(!active||!field.some(b=>b.amount>0))return;
   this.traceBed=Array.from({length:3},(_,i)=>{const source=c.createBufferSource(),hp=c.createBiquadFilter(),filter=c.createBiquadFilter(),gain=c.createGain(),pan=c.createStereoPanner();source.buffer=this.atmosphere?.[1]?.source.buffer||this.noise;source.loop=true;source.playbackRate.value=.73+i*.19;hp.type='highpass';hp.frequency.value=75;hp.Q.value=.4;filter.type='bandpass';filter.frequency.value=900;filter.Q.value=1;gain.gain.value=0;pan.pan.value=i-1;source.connect(hp);hp.connect(filter);filter.connect(gain);gain.connect(pan);pan.connect(this.bus);source.start(c.currentTime);return{source,hp,filter,gain,pan};});
  }
  const t=c.currentTime;for(let i=0;i<3;i++){const band=field[i]||{},amount=active?clamp(band.amount||0,0,1):0,layer=this.traceBed[i],swell=.92+.06*Math.sin(t*.19+i*2.1)+.02*Math.sin(t*.67+i);
   layer.gain.gain.setTargetAtTime(amount*.045*swell,t,active?.55:.05);
   if(amount>0){const height=1-clamp((band.y??96)/192,0,1);layer.filter.frequency.setTargetAtTime(300*2**(height*3.5)*(1+.08*Math.sin(t*.13+i)),t,.7);layer.filter.Q.setTargetAtTime(1.5-clamp(band.spread||0,0,1)*.9,t,.7);layer.pan.pan.setTargetAtTime(panAt(band.x),t,.5);}
  }
 }
 callTone(meta={}){let hash=2166136261;for(const ch of String(meta.type)+':'+String(meta.id??0))hash=Math.imul(hash^ch.charCodeAt(0),16777619)>>>0;const next=()=>{hash=(Math.imul(hash,1664525)+1013904223)>>>0;return hash/4294967296;};return{brightness:.82+next()*.36,grain:next(),shape:next(),spacing:next()};}


 pigeonPhrase(meta={}){
  const colour=this.callTone(meta),alarm=meta.kind==='alarm',short=meta.kind==='contact',pace=clamp(meta.pace||1,.7,1.3),pitch=clamp(meta.pitch||1,.85,1.15),stretch=(.94+colour.spacing*.12)/pace,base=(208+colour.shape*24)*pitch;
  // Original synthesis informed by the reference's rolling/rounded contour.
  // Low/subharmonic balance is artistic tuning, not a measured population average.
  const raw=alarm?[{at:0,len:.23,f0:base,f1:base*.83,level:.8,roll:18}]:[
   {at:0,len:.43,f0:base*1.12,f1:base*.94,level:.88,roll:18+colour.grain*7},
   {at:.47,len:.16,f0:base*1.03,f1:base*.88,level:1,roll:8},
   {at:.68,len:short?.31:.47,f0:base*.94,f1:base*1.08,level:.92,roll:6}
  ],parts=raw.map(p=>({...p,at:p.at*stretch,len:p.len*stretch,roll:p.roll/stretch}));
  return{colour,parts,duration:Math.max(...parts.map(p=>p.at+p.len))+.025,base};
 }
 playPigeonCall(meta={}){
  const c=this.context,p=this.pigeonPhrase(meta),sr=22050,buffer=c.createBuffer(1,Math.ceil(p.duration*sr),sr),data=buffer.getChannelData(0);let phase=0,noise=0,noiseSlow=0,jitter=0,seed=((meta.id||1)*2654435761)>>>0;
  for(const part of p.parts){const first=Math.floor(part.at*sr),count=Math.floor(part.len*sr);for(let i=0;i<count&&first+i<data.length;i++){
   const u=i/count,time=i/sr,rolling=part.roll>10,rollPhase=2*Math.PI*part.roll*time+.35*Math.sin(time*33+p.colour.spacing*5);
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;const white=seed/2147483648-1;noise=.78*noise+.22*white;noiseSlow=.975*noiseSlow+.025*white;jitter=.995*jitter+.005*white;
   const attack=Math.min(1,time/.008),release=Math.min(1,(part.len-time)/.025),shape=.65+.35*Math.sin(Math.PI*u);
   const pulse=rolling?.09+.91*((1+Math.sin(rollPhase))*.5)**2.5:.76+.24*Math.sin(rollPhase);
   const bend=rolling?u*u*(3-2*u):Math.sin(Math.PI*u*.8),f=part.f0+(part.f1-part.f0)*bend+(rolling?14:5)*Math.sin(rollPhase+.6)+jitter*90;
   phase+=2*Math.PI*f/sr;
   const voiced=Math.sin(phase)+(.3+p.colour.grain*.14)*Math.sin(2*phase+.4)+.13*Math.sin(3*phase)+(.25+p.colour.shape*.1)*Math.sin(phase*.5);
   const gravel=Math.tanh(voiced*1.55)/1.7+(noise-noiseSlow)*(.13+p.colour.grain*.08);
   data[first+i]+=gravel*attack*release*shape*pulse*part.level*.85;
  }}
  const source=c.createBufferSource(),gain=c.createGain(),filter=c.createBiquadFilter(),pan=c.createStereoPanner();source.buffer=buffer;filter.type='lowpass';filter.frequency.value=850*p.colour.brightness;filter.Q.value=.45;gain.gain.value=(meta.kind==='contact'?.12:.19)*clamp(meta.level||1,.5,1.3);pan.pan.value=panAt(meta.x);source.connect(filter);filter.connect(gain);gain.connect(pan);pan.connect(this.bus);
  const voice={held:false,sound:'call',species:'pigeon',individualId:meta.id,callColour:p.colour,duration:p.duration,stop:()=>{if(voice.stopped)return;voice.stopped=true;gain.gain.setTargetAtTime(0,c.currentTime,.01);try{source.stop(c.currentTime+.05)}catch{}this.voices.delete(voice);}};
  source.onended=()=>{for(const n of [source,gain,filter,pan])n.disconnect();this.voices.delete(voice);};this.voices.add(voice);source.start(c.currentTime+.005);source.stop(c.currentTime+.005+p.duration);return voice;
 }

 playCall(meta={}){
 if(!this.context||!['pigeon','sparrow','wagtail'].includes(meta.type)||this.voices.size>=24)return;
 if(meta.type==='pigeon')return this.playPigeonCall(meta);
 const colour=this.callTone(meta),c=this.context,t=c.currentTime+.005,type=meta.type,alarm=meta.kind==='alarm',softContact=meta.type==='pigeon'&&meta.kind==='contact',flightChip=meta.type==='sparrow'&&meta.kind==='flight',pitch=clamp(meta.pitch||1,.85,1.15),pace=clamp(meta.pace||1,.7,1.3),level=clamp(meta.level||1,.5,1.3),gain=c.createGain(),pan=c.createStereoPanner(),filter=c.createBiquadFilter(),nodes=[gain,pan,filter],sources=[];
 gain.gain.value=0;filter.type='lowpass';filter.frequency.value=(type==='pigeon'?1100:9000)*colour.brightness;filter.Q.value=.5;gain.connect(filter);filter.connect(pan);pan.connect(this.bus);pan.pan.value=panAt(meta.x);
 const count=type==='pigeon'?1:type==='sparrow'?(alarm?5:flightChip?1:2):2,step=(type==='pigeon'?(softContact?.32:.43):type==='sparrow'?(alarm?.09:.105):.135)*(.9+.2*colour.spacing)/pace,length=(type==='pigeon'?(alarm?.22:softContact?.58:1.08):type==='sparrow'?.075:.09)*(.9+.2*colour.shape)/pace,end=t+(count-1)*step+length+.04;
 const voice={held:false,sound:'call',species:type,individualId:meta.id,callColour:colour,duration:end-t,stop:()=>{if(voice.stopped)return;voice.stopped=true;gain.gain.setTargetAtTime(0,c.currentTime,.01);for(const n of sources)try{n.stop(c.currentTime+.05)}catch{}this.voices.delete(voice);}};this.voices.add(voice);
 for(let i=0;i<count;i++){const at=t+i*step,f=(type==='pigeon'?(alarm?275:355):type==='sparrow'?(flightChip?3970:3650):4650)*pitch*(1+(this.random()-.5)*.05),o=c.createOscillator(),a=c.createGain();nodes.push(o,a);sources.push(o);o.type=type==='pigeon'?'sine':'triangle';o.frequency.setValueAtTime(f*(type==='wagtail'?1.14:1),at);o.frequency.exponentialRampToValueAtTime(f*(type==='pigeon'?.9:type==='sparrow'?1.14:.78),at+length*.65);o.frequency.exponentialRampToValueAtTime(f*(.85+.06*colour.shape),at+length);a.gain.value=type==='pigeon'?1:.6;o.connect(a);a.connect(gain);o.start(at);o.stop(at+length+.01);
 if(type==='pigeon'&&!alarm){const throat=c.createOscillator(),depth=c.createGain(),wobble=c.createOscillator(),bend=c.createGain();throat.type='sine';throat.frequency.setValueAtTime((11+colour.grain*7)*pace,at);throat.frequency.linearRampToValueAtTime((7+colour.spacing*5)*pace,at+length);a.gain.value=.76;depth.gain.value=.16+colour.grain*.07;throat.connect(depth);depth.connect(a.gain);wobble.type='sine';wobble.frequency.value=(12+colour.shape*7)*pace;bend.gain.value=f*(.008+colour.grain*.012);wobble.connect(bend);bend.connect(o.frequency);for(const n of [throat,wobble]){n.start(at);n.stop(at+length+.01);sources.push(n)}nodes.push(throat,depth,wobble,bend);}
 const peak=(type==='pigeon'?(softContact?.12:.18):type==='sparrow'?.07:.06)*level;gain.gain.setValueAtTime(.00001,at);gain.gain.linearRampToValueAtTime(peak,at+length*.15);gain.gain.setValueAtTime(peak*.7,at+length*.5);gain.gain.exponentialRampToValueAtTime(.00001,at+length);
 if(type==='pigeon'){const harmonic=c.createOscillator(),h=c.createGain();harmonic.frequency.value=f*2.01;h.gain.value=.09+colour.grain*.19;harmonic.connect(h);h.connect(gain);harmonic.start(at);harmonic.stop(at+length+.01);nodes.push(harmonic,h);sources.push(harmonic);}
 }
 if(type!=='pigeon'){const breath=c.createBufferSource(),band=c.createBiquadFilter(),breathGain=c.createGain();breath.buffer=this.noise;breath.loop=true;band.type='bandpass';band.frequency.value=(type==='sparrow'?3500:4500)*colour.brightness;band.Q.value=.7;breathGain.gain.value=.006+colour.grain*.015;breath.connect(band);band.connect(breathGain);breathGain.connect(gain);breath.start(t);breath.stop(end);sources.push(breath);nodes.push(breath,band,breathGain);}
 let ended=0;for(const n of sources)n.onended=()=>{if(++ended===sources.length){nodes.forEach(n=>n.disconnect());this.voices.delete(voice);}};return voice;
 }
 leafProfile(meta={}){const type=Number.isFinite(+meta.type)?clamp(Math.floor(+meta.type),0,9):0;const centers=[2350,2500,2210,2460,2300,2650,2140,2720,2410,2570],lengths=[.19,.18,.21,.2,.195,.165,.22,.145,.205,.18];return{type,center:centers[type],duration:lengths[type],highpass:650+type%4*90,cracks:3+type%4};}
 playLeaf(meta={}){if(!this.context)return;const c=this.context,p=this.leafProfile(meta),t=c.currentTime+.003,energy=clamp(meta.energy??1,.08,1),duration=p.duration*(meta.friction?.8:1),sources=[],nodes=[],gain=c.createGain(),pan=c.createStereoPanner();gain.gain.value=.4;pan.pan.value=panAt(meta.x);gain.connect(pan);pan.connect(this.bus);nodes.push(gain,pan);if(this.voices.size>=24)return;const voice={held:false,sound:'leaf',leafType:p.type,duration,frequency:p.center,sources:2,stop:()=>{if(voice.stopped)return;voice.stopped=true;gain.gain.setTargetAtTime(0,c.currentTime,.008);for(const n of sources)try{n.stop(c.currentTime+.04)}catch{}this.voices.delete(voice);}};this.voices.add(voice);
 for(let layer=0;layer<2;layer++){const n=c.createBufferSource(),hp=c.createBiquadFilter(),band=c.createBiquadFilter(),a=c.createGain();n.buffer=this.noise;n.loop=true;n.playbackRate.value=.96+p.type*.008;hp.type='highpass';hp.frequency.value=p.highpass;band.type='bandpass';band.frequency.value=p.center*(layer?1.65:1)*(1+(this.random()-.5)*.06);band.Q.value=layer?.7:.5;n.connect(hp);hp.connect(band);band.connect(a);a.connect(gain);a.gain.value=0;const peak=(layer?.022:.085)*energy;
 if(!layer){a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(peak,t+.009);a.gain.linearRampToValueAtTime(peak*.4,t+duration*.35);a.gain.linearRampToValueAtTime(peak*.65,t+duration*.55);a.gain.exponentialRampToValueAtTime(.00001,t+duration);}else{for(let i=0;i<p.cracks;i++){const at=t+(i+.15+this.random()*.4)/p.cracks*duration;a.gain.setValueAtTime(.00001,at);a.gain.linearRampToValueAtTime(peak*(.5+this.random()*.5),at+.0015);a.gain.exponentialRampToValueAtTime(.00001,at+.006+this.random()*.006);}}
 n.start(t,this.random());n.stop(t+duration+.025);sources.push(n);nodes.push(n,hp,band,a);}
 let ended=0;for(const source of sources)source.onended=()=>{if(++ended===sources.length){for(const n of nodes)n.disconnect();this.voices.delete(voice);}};return voice;
 }

 play(id,options={}){if(shortBirdAction(id))return this.playBirdTick(id,options);const config=this.profile(id,options.individualId),spec=channels.find(c=>c.id===id);if(!config||!this.context||config.level<=0||config.sound==='none')return;if(config.sound==='leaf')return this.playLeaf(options.leaf||{});const c=this.context,t=c.currentTime+.004,length=this.params.length,sound=config.sound,f=spec.frequency*2**((config.pitch+config.vcoTune+(this.groups[spec.group]?.pitch||0))/12),base={wood:.5,bell:2.5,glass:1.5,pluck:.75,bass:.55,reed:.95,pad:2.8,water:.65,kick:.5,rim:.12,shaker:.2,metal:1,seat:1,walk:1,air:1}[sound],duration=options.held?3600:Math.max(base*length,config.attack+config.decay+config.release+.02);
 while(this.voices.size>=24){const oldest=[...this.voices].find(v=>!v.held);if(!oldest)return;oldest.stop();}
 const carriers=[],noiseFilters=[],nodes=[],sources=[],gain=c.createGain(),eg=c.createGain(),tone=c.createBiquadFilter(),lfoAmp=c.createGain(),motionGain=c.createGain(),pan=c.createStereoPanner(),voice={stop:()=>{if(voice.stopped)return;voice.stopped=true;const now=c.currentTime;gain.gain.cancelScheduledValues(now);motionGain.gain.cancelScheduledValues(now);const release=options.held?voice.profile.release/3:.015;motionGain.gain.setTargetAtTime(0,now,release);for(const source of sources){try{source.stop(now+release*5)}catch{}}this.voices.delete(voice);},motion:(strength,position)=>{motionGain.gain.setTargetAtTime(clamp(strength,0,1),c.currentTime,.018);pan.pan.setTargetAtTime(clamp(position,-1,1),c.currentTime,.05);}};nodes.push(gain,eg,tone,lfoAmp,motionGain,pan);voice.held=!!options.held;voice.profile=config;voice.created=t;gain.gain.value=0;motionGain.gain.value=options.held?0:1;pan.pan.value=clamp(options.pan??0,-1,1);gain.connect(eg);eg.connect(tone);tone.connect(lfoAmp);lfoAmp.connect(motionGain);motionGain.connect(pan);pan.connect(this.bus);this.voices.add(voice);
 const track=n=>(nodes.push(n),n),amp=(peak,attack=.004,decay=duration)=>{gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(peak*config.level*(options.held?.6:1)*(/\.(fly|sally)$/.test(id)?.7:1),t+(options.held?.002:Math.min(attack,decay*.3)));if(!options.held)gain.gain.exponentialRampToValueAtTime(.00001,t+decay);};
 const source=(n)=>{sources.push(n);n.start(t);n.stop(t+duration+.035);return n;};
 const osc=(freq,wave='sine',level=1,dest=gain)=>{const o=track(c.createOscillator()),a=track(c.createGain());o.type=wave;o.frequency.setValueAtTime(clamp(freq,.1,18000),t);a.gain.value=level;o.connect(a);a.connect(dest);if(freq>20)carriers.push({osc:o,amp:a,level,control:!dest.connect,index:carriers.length});source(o);return{o,amp:a};};
 const noise=(filterType,freq,q=1,level=1,dest=gain)=>{const n=track(c.createBufferSource()),filter=track(c.createBiquadFilter()),a=track(c.createGain());n.buffer=this.noise;n.loop=true;filter.type=filterType;filter.frequency.value=freq;filter.Q.value=q;noiseFilters.push({filter,freq});a.gain.value=level;n.connect(filter);filter.connect(a);a.connect(dest);source(n);return{filter,amp:a};};
 if(sound==='seat'){amp(.65,.02);osc(f,'triangle',.8);osc(f*2.003,'sine',.42);osc(f*3.001,'sine',.18);}
 else if(sound==='walk'){amp(.58,.01);osc(f,'triangle',.8);osc(f*2.002,'sine',.4);osc(f*3,'sine',.12);}
 else if(sound==='air'){amp(.48,.02);osc(f,'triangle',.75);osc(f*1.004,'sine',.4);noise('bandpass',1800,1,.025);}
 else if(sound==='wood'){amp(.5,.003);for(const [ratio,level,tail] of [[1,1,1],[3.98,.28,.28],[9.2,.09,.1]]){const a=osc(f*ratio,'sine',level).amp;a.gain.setValueAtTime(level,t);if(tail<1)a.gain.exponentialRampToValueAtTime(.0001,t+duration*tail);}noise('bandpass',1900,2,.04);}
 else if(sound==='bell'){amp(.26,.004);for(const [ratio,level,tail] of [[1,1,1],[2.71,.5,.65],[5.34,.23,.4],[8.93,.12,.22]]){const a=osc(f*ratio,'sine',level).amp;a.gain.setValueAtTime(level,t);a.gain.exponentialRampToValueAtTime(.0001,t+duration*tail);}}
 else if(sound==='glass'){amp(.3,.004);const carrier=osc(f*1.5,'sine',1),mod=osc(f*3.53,'sine',f*2.6,carrier.o.frequency);mod.amp.gain.setValueAtTime(f*2.6,t);mod.amp.gain.exponentialRampToValueAtTime(1,t+duration*.65);osc(f*4.1,'sine',.12);}
 else if(sound==='pluck'){amp(.3,.003);const filter=track(c.createBiquadFilter());filter.type='lowpass';filter.Q.value=1.2;filter.frequency.setValueAtTime(Math.min(12000,f*16),t);filter.frequency.exponentialRampToValueAtTime(Math.max(180,f*1.4),t+duration);filter.connect(gain);osc(f,'sawtooth',.8,filter);osc(f*2.003,'triangle',.25,filter);}
 else if(sound==='bass'){amp(.4,.008);const freq=Math.max(25,f/4),a=osc(freq,'sine',1);a.o.frequency.setValueAtTime(freq*1.5,t);a.o.frequency.exponentialRampToValueAtTime(freq,t+.07*length);osc(freq*1.003,'triangle',.35);}
 else if(sound==='reed'){amp(.22,.05*length);const filter=track(c.createBiquadFilter());filter.type='lowpass';filter.frequency.value=Math.min(9000,f*7);filter.Q.value=1;filter.connect(gain);const carrier=osc(f,'square',.6,filter);osc(f*2,'sine',.3,filter);noise('bandpass',2200,1,.06,filter);}
 else if(sound==='pad'){amp(.17,.28*length);const filter=track(c.createBiquadFilter());filter.type='lowpass';filter.frequency.value=1400;filter.Q.value=.5;filter.connect(gain);for(const [ratio,detune] of [[1,-8],[1.4983,7],[2,3]]){const a=osc(f*ratio,'sawtooth',.3,filter);a.o.detune.value=detune;}}
 else if(sound==='water'){amp(.35,.006);const a=osc(f*3.8,'sine',1);a.o.frequency.exponentialRampToValueAtTime(f*.8,t+duration*.55);const b=osc(f*5.1,'sine',.2);b.o.frequency.exponentialRampToValueAtTime(f*1.3,t+duration*.4);}
 else if(sound==='kick'){amp(.6,.002);const a=osc(clamp(f*.7,70,180),'sine',1);a.o.frequency.exponentialRampToValueAtTime(clamp(f*.15,30,65),t+duration*.6);const n=noise('highpass',1800,.5,.15);n.amp.gain.setValueAtTime(.15,t);n.amp.gain.exponentialRampToValueAtTime(.0001,t+.018);}
 else if(sound==='rim'){amp(.65,.002);osc(900*f/261.6,'sine',.65);osc(1430*f/261.6,'triangle',.3);noise('bandpass',2100,3,.7);}
 else if(sound==='shaker'){amp(.45,.012);noise('highpass',clamp(f*8,1800,8500),.7,1);}
 else if(sound==='metal'){amp(.19,.002);const carrier=osc(f*2,'square',.6);osc(f*2.893,'square',f*2.1,carrier.o.frequency);noise('highpass',2600,1,.15);}

 if(restoredBirdAction(id)){
 const lfo=track(c.createOscillator()),lfoGain=track(c.createGain());lfo.type=config.lfoWave;lfo.frequency.value=config.lfoRate;lfoGain.gain.value=0;lfo.connect(lfoGain);source(lfo);let lfoDestination='';
 eg.gain.setValueAtTime(0,t);eg.gain.linearRampToValueAtTime(1,t+config.attack);eg.gain.linearRampToValueAtTime(config.sustain,t+config.attack+config.decay);if(!options.held)eg.gain.exponentialRampToValueAtTime(.00001,t+config.attack+config.decay+config.release);

 voice.modulate=p=>{voice.profile=p;const now=c.currentTime,smooth=(param,value,lag=.12)=>param.setTargetAtTime(value,now,lag);tone.type=p.filterType;smooth(tone.frequency,p.cutoff);smooth(tone.Q,p.res);smooth(lfo.frequency,p.lfoRate);lfo.type=p.lfoWave;
 if(lfoDestination!==p.lfoTarget){lfoGain.disconnect();if(p.lfoTarget==='filter')lfoGain.connect(tone.detune);else if(p.lfoTarget==='amp')lfoGain.connect(lfoAmp.gain);else if(carriers.length)for(const carrier of carriers)lfoGain.connect(carrier.osc.detune);else for(const n of noiseFilters)lfoGain.connect(n.filter.detune);lfoDestination=p.lfoTarget;}
 smooth(lfoGain.gain,p.lfoDepth*(p.lfoTarget==='filter'?1200:p.lfoTarget==='pitch'?70:.4));smooth(lfoAmp.gain,p.lfoTarget==='amp'?1-p.lfoDepth*.4:1);
 for(const carrier of carriers){const tuning=(p.vcoTune-config.vcoTune)*100,base=(sound==='pad'?[-8,7,3][carrier.index]||0:0);smooth(carrier.osc.detune,base+tuning);if(p.wave!=='original'&&!carrier.control)carrier.osc.type=p.wave;if(!carrier.control&&carrier.index>0)smooth(carrier.amp.gain,carrier.level*(.4+p.harmonic*1.2));}
 if(options.held&&now>t+config.attack+config.decay)smooth(eg.gain,p.sustain);for(const n of noiseFilters)smooth(n.filter.frequency,clamp(n.freq*(.6+p.harmonic*.8)*2**((p.vcoTune-config.vcoTune)/12),40,16000));};
 }else{
 eg.gain.setValueAtTime(0,t);eg.gain.linearRampToValueAtTime(1,t+config.attack);eg.gain.linearRampToValueAtTime(config.sustain,t+config.attack+config.decay);if(!options.held)eg.gain.exponentialRampToValueAtTime(.00001,t+config.attack+config.decay+config.release);

 voice.modulate=p=>{voice.profile=p;const now=c.currentTime,smooth=(param,value,lag=.12)=>param.setTargetAtTime(value,now,lag);tone.type=p.filterType;smooth(tone.frequency,p.cutoff);smooth(tone.Q,p.res);
 smooth(lfoAmp.gain,1);
 for(const carrier of carriers){const tuning=(p.vcoTune-config.vcoTune)*100,base=(sound==='pad'?[-8,7,3][carrier.index]||0:0);smooth(carrier.osc.detune,base+tuning);if(p.wave!=='original'&&!carrier.control)carrier.osc.type=p.wave;if(!carrier.control&&carrier.index>0)smooth(carrier.amp.gain,carrier.level*(.4+p.harmonic*1.2));}
 if(options.held&&now>t+config.attack+config.decay)smooth(eg.gain,p.sustain);for(const n of noiseFilters)smooth(n.filter.frequency,clamp(n.freq*(.6+p.harmonic*.8)*2**((p.vcoTune-config.vcoTune)/12),40,16000));};
 }
 voice.modulate(config);
 let ended=0;for(const n of sources)n.onended=()=>{if(++ended===sources.length){for(const node of nodes)node.disconnect();this.voices.delete(voice);}};
 Object.assign(voice,{sound,duration,frequency:f,sources:sources.length});return voice;
 }
}
globalThis.GardenCabinet={sounds,channels,species,definitions,palettes,controls,choices,Cabinet};})();





