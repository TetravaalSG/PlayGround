import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const canvas=document.querySelector('#game');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;
renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene(),world=scene;
scene.background=new THREE.Color('#a9b5a2');scene.fog=new THREE.Fog('#a9b5a2',110,390);
const camera=new THREE.PerspectiveCamera(58,innerWidth/innerHeight,.1,700);
const clock=new THREE.Clock();
scene.add(new THREE.HemisphereLight(0xdce9df,0x59624c,2.1));
const sun=new THREE.DirectionalLight(0xffedcc,2.7);sun.position.set(-45,90,-35);sun.castShadow=true;scene.add(sun);
let running=false,paused=false,gameOver=false,grounded=false,elapsed=0,fireTimer=0,missileTimer=0,toastTimer=0;
let selectedVehicle='fighter',selectedMode='tdm',health=100,throttle=.58,heading=0,pitch=0,score=0,missiles=6,target=null;
let player=null,playerMesh=null,ac130=null;
const keys={},state={stickX:0,stickY:0,gun:false,missile:false,throttleUp:false,throttleDown:false};
const velocity=new THREE.Vector3(),actors=[],effects=[];
const mat=(color,roughness=.9)=>new THREE.MeshStandardMaterial({color,roughness,flatShading:true});
function box(parent,x,y,z,sx,sy,sz,color){const m=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),mat(color));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function sphere(parent,x,y,z,r,color){const m=new THREE.Mesh(new THREE.IcosahedronGeometry(r,0),mat(color));m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m;}
function terrain(){
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(560,560,1,1),mat('#777f66'));ground.rotation.x=-Math.PI/2;ground.position.y=-.12;ground.receiveShadow=true;world.add(ground);
 for(let i=0;i<34;i++){const x=(Math.random()-.5)*480,z=(Math.random()-.5)*480,r=8+Math.random()*24;const hill=new THREE.Mesh(new THREE.IcosahedronGeometry(r,1),mat(i%2?'#85896e':'#727b63'));hill.position.set(x,-r*.55,z);hill.scale.y=.35+Math.random()*.3;world.add(hill);}
 const road=new THREE.Mesh(new THREE.PlaneGeometry(13,560),mat('#464b43'));road.rotation.x=-Math.PI/2;road.position.y=.015;world.add(road);
 for(let i=0;i<24;i++){let x=(Math.random()-.5)*400,z=(Math.random()-.5)*400;if(Math.abs(x)<20)continue;const h=2+Math.random()*7;box(world,x,h/2,z,4+Math.random()*5,h,4+Math.random()*5,i%3?'#77766a':'#948d78');}
 for(let i=0;i<22;i++){let x=(Math.random()-.5)*390,z=(Math.random()-.5)*390;if(Math.abs(x)<25)continue;const trunk=box(world,x,2,z,1,4,1,'#65563f');const crown=sphere(world,x,5,z,3+Math.random()*2,'#53644d');crown.scale.y=1.25;}
}
function makePlane(kind='fighter',friendly=false){
 const g=new THREE.Group(),paint=kind==='heli'?'#6c795e':kind==='tank'?'#777b56':friendly?'#78837a':'#555f58';
 if(kind==='fighter'){
  box(g,0,0,0,1.35,.72,8,paint);box(g,0,.03,.3,7,.18,2.1,paint);box(g,0,.04,-2.9,3.8,.14,1.2,paint);
  const nose=new THREE.Mesh(new THREE.ConeGeometry(.54,2.6,5),mat('#b7b6a4'));nose.rotation.x=-Math.PI/2;nose.position.z=5.1;g.add(nose);
  const cockpit=new THREE.Mesh(new THREE.SphereGeometry(.55,8,6),mat('#344b50'));cockpit.scale.set(.8,.5,1.6);cockpit.position.set(0,.47,.8);g.add(cockpit);
  for(const s of [-1,1]){box(g,s*2.7,-.12,-.2,.8,.2,1.5,paint);box(g,s*.65,-.08,-3.3,.16,.3,1.1,'#b6b3a0');}
 }else if(kind==='heli'){
  const body=new THREE.Mesh(new THREE.SphereGeometry(1,8,6),mat(paint));body.scale.set(1,1,2.4);g.add(body);box(g,0,0,-3.6,.18,.2,4,paint);
  sphere(g,0,.35,1.35,.65,'#394e50');box(g,0,1.15,0,9,.12,.32,'#393e38').name='rotor';box(g,0,1.3,-3.6,2.5,.1,.18,'#393e38').name='tailRotor';
  for(const s of [-1,1])box(g,s*1.5,-.5,0,.15,.15,3,'#353a34');
 }else if(kind==='tank'){
  box(g,0,.65,0,4,1.1,5,paint);box(g,0,1.35,.25,2.7,.8,2.5,'#687254');const turret=box(g,0,1.55,2, .55,.45,4,'#626b50');turret.rotation.x=-.04;
  for(const s of [-1,1]){const track=box(g,s*2,.4,0,.55,.72,5.5,'#343a34');for(let z=-2;z<=2;z+=.8)sphere(g,s*2,.2,z,.36,'#252b28');}
 }
 return g;
}
function makeSoldier(color='#555c4c'){
 const g=new THREE.Group();const torso=box(g,0,1,0,.65,1.1,.42,color);sphere(g,0,1.8,0,.32,'#b39372');box(g,.35,1.05,.32,.13,.14,1.1,'#30332d');
 for(const s of [-1,1]){box(g,s*.19,.28,0,.2,.65,.25,'#494c40');box(g,s*.43,1.23,0,.2,.6,.22,color);}return g;
}
function addActor(type,x,z,opts={}){
 const kind=type==='fighter'?'fighter':type==='heli'?'heli':type==='tank'?'tank':'infantry';
 const mesh=kind==='infantry'?makeSoldier(opts.friendly?'#69735e':'#5c5446'):makePlane(kind,!!opts.friendly);
 mesh.position.set(x,kind==='fighter'||kind==='heli'?14:0,z);world.add(mesh);
 const a={type:kind,mesh,alive:true,friendly:!!opts.friendly,health:opts.health||100,maxHealth:opts.health||100,phase:Math.random()*6,fire:1+Math.random()*3,speed:kind==='infantry'?1.5:0,name:opts.name||({infantry:'RIFLEMAN',tank:'HOSTILE ARMOR',fighter:'ENEMY FIGHTER',heli:'ATTACK HELI'}[kind])};actors.push(a);return a;
}
function nearestTarget(){let best=null,dist=Infinity;for(const a of actors){if(!a.alive||a.friendly||a===ac130)continue;const d=player.position.distanceTo(a.mesh.position);if(d<dist){dist=d;best=a;}}return best;}
function say(message){const node=document.querySelector('#radio-message');node.textContent=message;const toast=document.querySelector('#radio-toast');toast.classList.remove('fade');toastTimer=5;}
function setHealth(value){health=Math.max(0,Math.min(100,value));document.querySelector('#health-value').textContent=`${Math.ceil(health)}%`;document.querySelector('#health-fill').style.width=`${health}%`;if(health<=0){if(!grounded&&selectedVehicle!=='tank'){eject();return;}gameOver=true;say('Viper is down. Mission over.');document.querySelector('#restart-btn').classList.add('visible');}}
function doDamage(amount){if(!running||gameOver)return;setHealth(health-amount);}
function explode(position,color='#e7a14b'){
 const object=new THREE.Mesh(new THREE.IcosahedronGeometry(1,1),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.85}));object.position.copy(position);world.add(object);effects.push({object,life:.65,explosion:true});
}
function destroyActor(a){if(!a.alive)return;a.alive=false;explode(a.mesh.position.clone());world.remove(a.mesh);score++;say(`${a.name} neutralized. Good hit.`);if(selectedMode==='defense'&&a===ac130){gameOver=true;say('AC-130 lost. Objective failed.');document.querySelector('#objective-state').textContent='FAILED';document.querySelector('#objective-sub').textContent='The gunship was destroyed. Mission over.';document.querySelector('#restart-btn').classList.add('visible');}updateHUD();}
function fire(kind){if(!running||paused||gameOver||fireTimer>0)return;if(kind==='missile'){if(missileTimer>0||missiles<=0)return;missiles--;missileTimer=1.15;fireTimer=.35;}else{fireTimer=grounded?.3:.12;}
 target=nearestTarget();if(!target)return;const range=player.position.distanceTo(target.mesh.position);if(range>(kind==='missile'?220:grounded?52:115))return;
 const damage=kind==='missile'?65:grounded?18:12;target.health-=damage;explode(target.mesh.position.clone(),kind==='missile'?'#ffcf66':'#e5b34d');if(target.health<=0)destroyActor(target);updateHUD();
}
function eject(){grounded=true;health=100;player.position.y=0;heading+=Math.PI;const old=playerMesh;world.remove(old);playerMesh=makeSoldier('#6e735d');playerMesh.scale.setScalar(1.25);playerMesh.position.copy(player.position);world.add(playerMesh);say('EJECT, EJECT! Rifle is hot. Find cover and fight.');document.querySelector('#health-value').parentElement.firstElementChild.textContent='PILOT VITALS';document.querySelector('#controls-hint').innerHTML='<span>WASD</span> MOVE <i>·</i> <span>SPACE</span> RIFLE <i>·</i> <span>F</span> MISSILE';}
function clearMission(){for(const a of actors)world.remove(a.mesh);actors.length=0;for(const e of effects)world.remove(e.object);effects.length=0;if(playerMesh)world.remove(playerMesh);player=null;playerMesh=null;ac130=null;}
function startGame(){
 selectedVehicle=document.querySelector('.vehicle-card.selected')?.dataset.vehicle||'fighter';selectedMode=document.querySelector('.mode-card.selected')?.dataset.mode||'tdm';clearMission();running=true;paused=false;gameOver=false;grounded=false;elapsed=0;score=0;health=100;throttle=.58;heading=0;pitch=0;missiles=6;fireTimer=0;missileTimer=0;velocity.set(0,0,0);
 const kind=selectedVehicle;playerMesh=makePlane(kind);playerMesh.position.set(0,selectedVehicle==='tank'?0:18,0);world.add(playerMesh);player={position:playerMesh.position};
 for(let i=0;i<7;i++)addActor('infantry',(Math.random()-.5)*170,(Math.random()-.5)*190,{name:'HOSTILE RIFLEMAN'});
 for(let i=0;i<3;i++)addActor('tank',(Math.random()-.5)*150,55+Math.random()*100,{health:180});
 for(let i=0;i<2;i++)addActor(i?'heli':'fighter',-80+i*160,110+Math.random()*50,{health:130});
 addActor('fighter',-45,-95,{friendly:true,name:'WINGMAN'});addActor('heli',65,-65,{friendly:true,name:'VANGUARD'});
 if(selectedMode==='defense'){ac130=addActor('fighter',50,105,{health:500,name:'AC-130 GUNSHIP'});ac130.mesh.scale.set(1.3,.8,2.4);ac130.type='ac130';}
 document.querySelector('#menu').classList.add('hidden');document.querySelector('#hud').classList.remove('hidden');document.querySelector('#restart-btn').classList.remove('visible');document.querySelector('#pause-overlay').classList.add('hidden');
 document.querySelector('#mission-label').textContent=selectedMode==='defense'?'OBJECTIVE DEFENSE':'IRON HORIZON';document.querySelector('#objective-title').textContent=selectedMode==='defense'?'PROTECT THE AC-130':'ELIMINATE HOSTILES';document.querySelector('#objective-sub').textContent=selectedMode==='defense'?'Keep enemy units clear of the gunship.':'Clear enemy units from the valley.';document.querySelector('#objective-state').textContent='ACTIVE';document.querySelector('#controls-hint').style.display='';document.querySelector('#health-value').parentElement.firstElementChild.textContent='HULL INTEGRITY';
 updateHUD();updateCamera(1);clock.getDelta();
}
function menu(){running=false;paused=false;clearMission();document.querySelector('#hud').classList.add('hidden');document.querySelector('#menu').classList.remove('hidden');}
function updateHUD(){
 if(!player)return;const t=target&&target.alive?target:nearestTarget();target=t;
 document.querySelector('#health-value').textContent=`${Math.ceil(health)}%`;document.querySelector('#health-fill').style.width=`${health}%`;document.querySelector('#ammo-missile').textContent=String(missiles).padStart(2,'0');
 document.querySelector('#altitude').textContent=String(Math.round(player.position.y*100)).padStart(4,'0');document.querySelector('#heading').textContent=String(Math.round((heading*180/Math.PI+360)%360)).padStart(3,'0');document.querySelector('#speed').textContent=String(Math.round(grounded?14:24+throttle*42)).padStart(3,'0');
 document.querySelector('#target-type').textContent=t?(t.type==='infantry'?'HOSTILE INFANTRY':t.type==='tank'?'ARMORED VEHICLE':t.name):'SEARCHING';document.querySelector('#target-name').textContent=t?t.name:'—';document.querySelector('#target-distance').textContent=t?`${Math.round(player.position.distanceTo(t.mesh.position))} M`:'—';document.querySelector('#target-health-fill').style.width=t?`${Math.max(0,t.health/t.maxHealth*100)}%`:'0%';document.querySelector('#lock-label').textContent=t?'TARGET ACQUIRED':'NO TARGET';
 const alive=actors.filter(a=>!a.friendly&&a!==ac130&&a.alive).length;document.querySelector('#objective-progress').style.width=`${Math.min(100,score/12*100)}%`;document.querySelector('#objective-state').textContent=alive?'ACTIVE':'CLEAR';
 const dots=document.querySelector('#radar-dots');dots.replaceChildren();for(const a of actors){if(!a.alive||a.friendly)continue;const dot=document.createElement('i');dot.className='radar-contact';const dx=(a.mesh.position.x-player.position.x)/250,dz=(a.mesh.position.z-player.position.z)/250;dot.style.left=`${50+THREE.MathUtils.clamp(dx*45,-44,44)}%`;dot.style.top=`${50+THREE.MathUtils.clamp(dz*45,-44,44)}%`;dots.append(dot);}
}
function update(dt){if(!running||paused)return;elapsed+=dt;fireTimer=Math.max(0,fireTimer-dt);missileTimer=Math.max(0,missileTimer-dt);if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)document.querySelector('#radio-toast').classList.add('fade');}if(gameOver){updateCamera(dt);return;}
 const axisX=(keys.KeyA||keys.ArrowLeft?-1:0)+(keys.KeyD||keys.ArrowRight?1:0)+state.stickX;const axisY=(keys.KeyW||keys.ArrowUp?1:0)+(keys.KeyS||keys.ArrowDown?-1:0)-state.stickY;
 if(keys.ShiftLeft||keys.ShiftRight||state.throttleUp)throttle=Math.min(1,throttle+dt*.38);if(keys.ControlLeft||keys.ControlRight||state.throttleDown)throttle=Math.max(.12,throttle-dt*.42);
 if(grounded){heading-=axisX*dt*1.65;const fwd=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-state.stickY;const side=axisX*.35;const move=new THREE.Vector3(Math.sin(heading)*fwd+Math.cos(heading)*side,0,Math.cos(heading)*fwd-Math.sin(heading)*side);velocity.x=move.x*7;velocity.z=move.z*7;player.position.addScaledVector(velocity,dt);player.position.x=THREE.MathUtils.clamp(player.position.x,-245,245);player.position.z=THREE.MathUtils.clamp(player.position.z,-245,245);playerMesh.position.copy(player.position);playerMesh.position.y=0;playerMesh.rotation.set(0,heading,0);}
 else if(selectedVehicle==='tank'){
  heading-=axisX*dt*(.85+throttle*.65);const fwd=axisY;const move=new THREE.Vector3(Math.sin(heading)*fwd,0,Math.cos(heading)*fwd);velocity.x=move.x*(3+throttle*5);velocity.z=move.z*(3+throttle*5);player.position.addScaledVector(velocity,dt);player.position.x=THREE.MathUtils.clamp(player.position.x,-245,245);player.position.z=THREE.MathUtils.clamp(player.position.z,-245,245);player.position.y=0;playerMesh.position.copy(player.position);playerMesh.rotation.set(0,heading,0);
 }else{
  const turnRate=selectedVehicle==='heli'?1.35:1.04;heading-=axisX*dt*turnRate*(.3+throttle);pitch=THREE.MathUtils.clamp(pitch+axisY*dt*.9,-.6,.6);const speed=selectedVehicle==='heli'?17+throttle*23:24+throttle*42;const forward=new THREE.Vector3(Math.sin(heading),0,Math.cos(heading));velocity.x=forward.x*speed;velocity.z=forward.z*speed;velocity.y=Math.sin(pitch)*speed+(selectedVehicle==='heli'?axisY*3:0);player.position.addScaledVector(velocity,dt);player.position.y=Math.max(3,Math.min(96,player.position.y));player.position.x=THREE.MathUtils.clamp(player.position.x,-245,245);player.position.z=THREE.MathUtils.clamp(player.position.z,-245,245);playerMesh.position.copy(player.position);playerMesh.rotation.order='YXZ';playerMesh.rotation.set(-pitch,heading,-axisX*.42);if(playerMesh.userData.rotors)playerMesh.children.forEach(c=>{if(c.name==='rotor'||c.name==='tailRotor')c.rotation.y+=dt*28;});
 }
 target=nearestTarget();if(keys.Space||state.gun)fire('gun');if(keys.KeyF||state.missile)fire('missile');if(grounded&&keys.KeyR){/* rifle aim is the forward reticle */}
 for(const a of actors){if(!a.alive)continue;a.phase+=dt;const p=a.mesh.position;if(a===ac130){p.x=50+Math.sin(elapsed*.11)*28;p.z=105+Math.cos(elapsed*.11)*19;p.y=33+Math.sin(elapsed*.4)*2;a.mesh.rotation.y=Math.atan2(Math.cos(elapsed*.11)*28,-Math.sin(elapsed*.11)*19);a.fire-=dt;if(a.fire<=0&&player.position.distanceTo(p)<130){a.fire=3;doDamage(grounded?9:5);}continue;}
 if(a.friendly){if(a.type==='fighter'||a.type==='heli'){const radius=48+a.phase*0;const ang=elapsed*.24+a.phase;a.mesh.position.x+=Math.sin(ang)*dt*2.7;a.mesh.position.z+=Math.cos(ang)*dt*2.7;a.mesh.rotation.y=ang+Math.PI/2;a.mesh.position.y=12+Math.sin(a.phase+elapsed)*3;}continue;}
 const d=player.position.clone().sub(p);const dist=d.length();if(a.type==='infantry'){if(dist<85){const flat=d.clone().setY(0).normalize();p.addScaledVector(flat,dt*a.speed);a.mesh.rotation.y=Math.atan2(flat.x,flat.z);}a.fire-=dt;if(dist<48&&a.fire<=0){a.fire=1.6+Math.random()*1.7;doDamage(grounded?4:2);}}else if(a.type==='tank'){a.fire-=dt;if(dist<120&&a.fire<=0){a.fire=2.2+Math.random()*2;doDamage(grounded?12:5);if(Math.random()<.25)say('Incoming armor fire!');}}else{a.mesh.position.y=12+Math.sin(a.phase+elapsed)*2.5;a.mesh.rotation.y=Math.atan2(d.x,d.z)+Math.PI;a.fire-=dt;if(dist<150&&a.fire<=0){a.fire=2+Math.random()*2.2;doDamage(grounded?8:4);}}
 }
 for(let i=effects.length-1;i>=0;i--){const e=effects[i];e.life-=dt;if(e.explosion){e.object.scale.multiplyScalar(1+dt*4);e.object.material.opacity=Math.max(0,e.life/.6);}if(e.life<=0){world.remove(e.object);if(e.object.geometry)e.object.geometry.dispose();effects.splice(i,1);}}
 updateCamera(dt);updateHUD();
}
function updateCamera(dt){if(!player)return;let desired,look;if(grounded){const f=new THREE.Vector3(Math.sin(heading),0,Math.cos(heading));desired=player.position.clone().add(new THREE.Vector3(-f.x*8,5.1,-f.z*8));look=player.position.clone().add(new THREE.Vector3(f.x*6,1.3,f.z*6));}else{const f=new THREE.Vector3(Math.sin(heading),0,Math.cos(heading));desired=player.position.clone().add(new THREE.Vector3(-f.x*(selectedVehicle==='tank'?12:19),selectedVehicle==='tank'?8:9,-f.z*(selectedVehicle==='tank'?12:19)));look=player.position.clone().add(new THREE.Vector3(f.x*20,Math.sin(pitch)*13+1,f.z*20));}const alpha=1-Math.exp(-dt*3.2);camera.position.lerp(desired,alpha);camera.lookAt(look);}
function frame(){requestAnimationFrame(frame);const dt=Math.min(clock.getDelta(),.05);update(dt);renderer.render(scene,camera);}
function resize(){renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();}addEventListener('resize',resize);

// Hangar selections
for(const card of document.querySelectorAll('.vehicle-card'))card.addEventListener('click',()=>{document.querySelectorAll('.vehicle-card').forEach(c=>c.classList.remove('selected'));card.classList.add('selected');});
for(const card of document.querySelectorAll('.mode-card'))card.addEventListener('click',()=>{document.querySelectorAll('.mode-card').forEach(c=>c.classList.remove('selected'));card.classList.add('selected');});
document.querySelector('#deploy-btn').addEventListener('click',startGame);document.querySelector('#restart-btn').addEventListener('click',startGame);
document.querySelector('#pause-btn').addEventListener('click',()=>{paused=true;document.querySelector('#pause-overlay').classList.remove('hidden');});document.querySelector('#resume-btn').addEventListener('click',()=>{paused=false;document.querySelector('#pause-overlay').classList.add('hidden');clock.getDelta();});document.querySelector('#menu-btn').addEventListener('click',menu);
addEventListener('keydown',e=>{keys[e.code]=true;if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(e.code==='Escape'&&running){paused=!paused;document.querySelector('#pause-overlay').classList.toggle('hidden',!paused);}});addEventListener('keyup',e=>keys[e.code]=false);addEventListener('blur',()=>{for(const k in keys)keys[k]=false;});
function holdButton(id,key){const el=document.querySelector(id);if(!el)return;el.addEventListener('pointerdown',e=>{e.preventDefault();el.setPointerCapture(e.pointerId);state[key]=true;});for(const ev of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(ev,()=>state[key]=false);}
holdButton('#touch-gun','gun');holdButton('#touch-missile','missile');holdButton('#throttle-up','throttleUp');holdButton('#throttle-down','throttleDown');
const stick=document.querySelector('#move-stick'),base=stick.querySelector('.stick-base'),knob=stick.querySelector('.stick-knob');let stickPointer=null;function setStick(e){const r=base.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2),max=r.width*.34,len=Math.hypot(dx,dy),scale=len>max?max/len:1;state.stickX=dx*scale/max;state.stickY=dy*scale/max;knob.style.transform=`translate(calc(-50% + ${dx*scale}px),calc(-50% + ${dy*scale}px))`;}
base.addEventListener('pointerdown',e=>{e.preventDefault();stickPointer=e.pointerId;base.setPointerCapture(e.pointerId);setStick(e);});base.addEventListener('pointermove',e=>{if(e.pointerId===stickPointer)setStick(e);});function resetStick(){stickPointer=null;state.stickX=0;state.stickY=0;knob.style.transform='translate(-50%,-50%)';}base.addEventListener('pointerup',resetStick);base.addEventListener('pointercancel',resetStick);
// Scene dressing for the selection screen; an atmospheric run-in over the valley.
terrain();const menuJet=makePlane('fighter',true);menuJet.position.set(0,17,0);menuJet.rotation.set(-.04,-.2,.04);menuJet.scale.setScalar(1.45);world.add(menuJet);player={position:menuJet.position};playerMesh=menuJet;camera.position.set(0,25,-35);camera.lookAt(0,14,0);scene.background=new THREE.Color('#a9b5a2');
frame();
