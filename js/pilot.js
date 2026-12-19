'use strict';
/* ================= 駕駛艙：自由飛行 =================
   - 坐在太空船裡自由飛：搖桿（或方向鍵、左搖桿）轉方向，加速／減速按鈕（Z／X、R2／L2）。
   - 碰到行星、衛星、矮行星 → 降落在上面，看地平線，旁邊出現介紹；按「起飛」繼續。
   - 碰到恆星、黑洞 → 在旁邊安全的距離繞圈，旁邊出現介紹。
   - 飛過小行星帶時會提示。用「好認比例」飛（真實比例太空曠，飛不到東西）。
   - 飛出太陽系（冥王星外面）會自動換到「太陽系外」的地圖；在外面飛回太陽旁邊，又會回到太陽系。 */
const Pilot=(()=>{
  let on=false,st=null,radarT=0,hudT=0,beltIn=false,bound=false,edgeWarn=false;
  const SOL_EDGE=100,SOL_IN=90;
  const V=new THREE.Vector3(),V2=new THREE.Vector3(),V3=new THREE.Vector3(),C=new THREE.Vector3(),UPV=new THREE.Vector3(0,1,0);
  const input={x:0,y:0,thr:0},keys={},pad={x:0,y:0,thr:0};
  const cfg=()=>Space.scene==='sol'?{max:5,acc:2.2}:{max:50,acc:20};
  const fwd=(out)=>out.set(-Math.sin(st.yaw)*Math.cos(st.pitch),Math.sin(st.pitch),-Math.cos(st.yaw)*Math.cos(st.pitch));
  const LANDABLE={planet:1,moon:1,dwarf:1,exo:1};
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

  function spawn(){st={pos:new THREE.Vector3(),yaw:0,pitch:-0.05,speed:0,mode:'fly',target:null,ignore:null,orbitA:0,n:new THREE.Vector3()};
    if(Space.scene==='sol'){Space.worldPos('earth',V);const out=V.clone().setY(0).normalize();st.pos.copy(V).addScaledVector(out,3.2).add(new THREE.Vector3(0,0.5,0));
      /* 面向太陽的方向，但偏一點，讓地球在旁邊 */const d=V2.copy(V).negate().normalize();st.yaw=Math.atan2(-d.x,-d.z)+0.5;st.ignore='earth';}
    else{st.pos.set(0,1.5,9);st.yaw=0;st.ignore='home';}
    Space.setHideLabel(null);Space.setFocusMark(null);}

  /* ---------- 每一格畫面 ---------- */
  function update(dt,cam){const sc=cfg();
    if(st.mode==='warp')return;
    if(st.mode==='fly'){
      const sx=clamp(input.x+pad.x+(keys.ArrowRight?1:0)-(keys.ArrowLeft?1:0),-1,1),sy=clamp(input.y+pad.y+(keys.ArrowUp?1:0)-(keys.ArrowDown?1:0),-1,1);
      const thr=clamp(input.thr+pad.thr+((keys.z||keys.Z||keys[' ']||keys.w||keys.W)?1:0)-((keys.x||keys.X||keys.s||keys.S)?1.5:0),-1.5,1);
      st.yaw-=sx*1.1*dt;st.pitch=clamp(st.pitch+sy*0.8*dt,-1.3,1.3);
      st.speed=clamp(st.speed+thr*sc.acc*dt,0,sc.max);
      st.pos.addScaledVector(fwd(V),st.speed*dt);
      cam.up.copy(UPV);cam.rotation.order='YXZ';cam.rotation.set(st.pitch,st.yaw,0);cam.position.copy(st.pos);
      setNear(cam,0.004);
      if(edgeCheck())return;collide();beltCheck();}
    else{const o=Space.obj(st.target);Space.worldPos(st.target,C);const r=o.radius();
      if(st.mode==='landed'){const h=GAS[st.target]?1.12:1.035;V.copy(C).addScaledVector(st.n,r*h);cam.position.copy(V);
        hostPos(st.target,V2).sub(V);const t=V2.addScaledVector(st.n,-st.n.dot(V2));if(t.lengthSq()<1e-12)t.set(st.n.y,-st.n.x,0);t.normalize();
        cam.up.copy(st.n);V3.copy(V).add(t.addScaledVector(st.n,-0.2));cam.lookAt(V3);setNear(cam,r*0.0015);}
      else{st.orbitA+=dt*0.3;const R=r*(o.b.kind==='bh'?7:o.b.id==='sun'?2.4:3.6);cam.position.set(C.x+Math.cos(st.orbitA)*R,C.y+R*0.28,C.z+Math.sin(st.orbitA)*R);
        cam.up.copy(UPV);cam.lookAt(C);cam.rotateY(-0.3);setNear(cam,R*0.002);}}
    hudT-=dt;if(hudT<=0){hud();hudT=0.15;}
    radarT-=dt;if(radarT<=0){radar();radarT=0.06;}}
  function setNear(cam,n){if(Math.abs(cam.near-n)>n*0.01){cam.near=n;cam.far=6000;cam.updateProjectionMatrix();}}
  /* 降落時，地平線朝向它的恆星（太陽） */
  function hostPos(id,out){const b=BODY[id];if(Space.scene==='sol')return out.set(0,0,0);let h=b;while(h.parent)h=BODY[h.parent];return Space.worldPos(h.id,out);}

  function trigger(o,d,r){const k=o.b.kind;
    if(LANDABLE[k])return d<r*1.3+0.06;
    if(o.b.id==='sun')return d<r*1.6;
    if(k==='bh')return d<r*4+0.4;
    if(k==='star'||k==='wd')return d<r*2.5+0.25;return false;}
  function collide(){for(const o of Space.list()){const id=o.b.id;if(o.b.kind==='belt'||id==='home')continue;Space.worldPos(id,C);const d=C.distanceTo(st.pos),r=o.radius();
      if(st.ignore===id){if(d>r*5+1)st.ignore=null;continue;}
      if(trigger(o,d,r)){arrive(o,d);return;}}}
  function arrive(o,d){const id=o.b.id;st.target=id;st.speed=0;Space.setFocusMark(id);
    if(LANDABLE[o.b.kind]){st.mode='landed';Space.worldPos(id,C);st.n.copy(st.pos).sub(C).normalize();Space.setHideLabel(id);SND.fx('stamp');}
    else{st.mode='orbit';Space.worldPos(id,C);st.orbitA=Math.atan2(st.pos.z-C.z,st.pos.x-C.x);SND.fx('right');}
    UIHook.onArrive(id,st.mode);drawDash();}
  function takeoff(){if(!st||(st.mode!=='landed'&&st.mode!=='orbit')||!Space.obj(st.target))return;const cam=Space.camera;const o=Space.obj(st.target);Space.worldPos(st.target,C);
    const away=V.copy(cam.position).sub(C).normalize();st.pos.copy(cam.position).addScaledVector(away,o.radius()*0.4+0.05);
    st.yaw=Math.atan2(-away.x,-away.z);st.pitch=clamp(Math.asin(clamp(away.y,-1,1)),-1.2,1.2);st.speed=cfg().max*0.25;st.ignore=st.target;st.target=null;st.mode='fly';
    Space.setHideLabel(null);Space.setFocusMark(null);SND.fx('go');UIHook.onTakeoff();drawDash();}
  /* 太陽系的邊界：出去就換地圖 */
  function edgeCheck(){
    if(Space.scene==='sol'){const R=Math.hypot(st.pos.x,st.pos.z);
      if(R>SOL_EDGE-12&&!edgeWarn){edgeWarn=true;UIHook.onEdge();}else if(R<SOL_EDGE-20)edgeWarn=false;
      if(R>SOL_EDGE||Math.abs(st.pos.y)>45){leave('stars',V.copy(st.pos).normalize());return true;}}
    else{Space.worldPos('home',C);const d=C.distanceTo(st.pos),hr=Space.obj('home').radius();if(st.ignore==='home'&&d>hr*5+1)st.ignore=null;if(st.ignore!=='home'&&d<Space.obj('home').radius()*2.5+1){leave('sol',V.copy(st.pos).sub(C).normalize());return true;}}
    return false;}
  function leave(to,dir){st.mode='warp';const h={yaw:st.yaw,pitch:st.pitch,dir:dir.clone()};UIHook.onLeave(to,h);}
  /* 換好地圖以後，從邊界（或太陽旁邊）接著飛 */
  function enter(h){spawn();const d=h.dir;
    if(Space.scene==='stars'){Space.worldPos('home',C);st.pos.copy(C).addScaledVector(d,3.2);st.ignore='home';}
    else{st.pos.copy(d).multiplyScalar(SOL_IN);st.pos.y=Math.max(-30,Math.min(30,st.pos.y));st.ignore=null;edgeWarn=true;}
    st.yaw=h.yaw;st.pitch=h.pitch;st.speed=cfg().max*0.5;st.mode='fly';Space.setPilot(update);drawDash();}
  function beltCheck(){if(Space.scene!=='sol')return;const R=Math.hypot(st.pos.x,st.pos.z);const inside=R>21.2&&R<24.8&&Math.abs(st.pos.y)<1.4;
    if(inside&&!beltIn)UIHook.onBelt();beltIn=inside;}

  /* ---------- 儀表板 ---------- */
  function hud(){const sp=Math.round(st.speed/cfg().max*100);const bar=document.querySelector('#pSpeed i');if(bar)bar.style.width=sp+'%';
    const front=document.getElementById('pFront');if(!front)return;
    if(st.mode!=='fly'){front.innerHTML='';return;}
    fwd(V);let best=null,ba=0.16,near=null,nd=1e9;
    for(const o of Space.list()){Space.worldPos(o.b.id,C);V2.copy(C).sub(st.pos);const d=V2.length();const a=V.angleTo(V2);
      if(a<ba+Math.atan2(o.radius(),d)){ba=a;best=o.b;}if(d-o.radius()<nd){nd=d-o.radius();near=o.b;}}
    front.innerHTML=best?`🎯 ${zy('前方')}：<b>${zy(best.name)}</b>`:(near?`📡 ${zy('最近')}：${zy(near.name)}`:'');}
  function radar(){const cv=document.getElementById('radar');if(!cv)return;const g=cv.getContext('2d');const W=cv.width,H=cv.height,cx=W/2,cy=H/2,R=W/2-6;
    g.clearRect(0,0,W,H);g.fillStyle='rgba(10,40,30,.85)';g.beginPath();g.arc(cx,cy,R+4,0,Math.PI*2);g.fill();
    g.strokeStyle='rgba(90,255,170,.35)';g.lineWidth=1;for(const k of[0.33,0.66,1]){g.beginPath();g.arc(cx,cy,R*k,0,Math.PI*2);g.stroke();}
    g.beginPath();g.moveTo(cx,cy-R);g.lineTo(cx,cy+R);g.moveTo(cx-R,cy);g.lineTo(cx+R,cy);g.stroke();
    const range=Space.scene==='sol'?40:120;const pos=st.mode==='fly'?st.pos:Space.camera.position;const yaw=st.mode==='fly'?st.yaw:0;
    const cs=Math.cos(yaw),sn=Math.sin(yaw);
    for(const o of Space.list()){const b=o.b;if(b.kind==='moon'&&b.id!=='moon'&&b.id!==st.target)continue;Space.worldPos(b.id,C);const dx=C.x-pos.x,dz=C.z-pos.z;
      /* 轉到船頭朝上 */const rx=dx*cs-dz*sn,rz=dx*sn+dz*cs;const d=Math.hypot(rx,rz);const k=Math.min(1,Math.log(1+d)/Math.log(1+range));
      const x=cx+(d?rx/d:0)*k*R,y=cy+(d?rz/d:0)*k*R;const big=b.kind==='star'||b.kind==='bh'||b.fr>1.5;
      g.fillStyle=b.kind==='bh'?'#ff9a40':b.col;g.beginPath();g.arc(x,y,big?4.5:3,0,Math.PI*2);g.fill();
      if(Space.scene==='sol'?(d<range*0.6||big):d<range*0.25){g.fillStyle='rgba(220,255,230,.85)';g.font='10px sans-serif';g.textAlign='center';g.fillText(b.name.replace(/（.*?）/,''),x,y-6);}}
    g.fillStyle='#ffd866';g.beginPath();g.moveTo(cx,cy-7);g.lineTo(cx-5,cy+5);g.lineTo(cx+5,cy+5);g.closePath();g.fill();}
  function drawDash(){const s=document.getElementById('pStatus');const t=document.getElementById('pTake');if(!s)return;
    if(st.mode==='fly'){s.innerHTML=`🚀 ${zy('飛行中')}`;t.hidden=true;}
    else{s.innerHTML=st.mode==='landed'?`🛬 ${zy('降落在')}<b>${zy(BODY[st.target].name)}</b>`:`🌀 ${zy('正在繞著')}<b>${zy(BODY[st.target].name)}</b>`;t.hidden=false;}}

  /* ---------- 觸控搖桿、按鈕 ---------- */
  function bindUI(){if(bound)return;bound=true;const stick=document.getElementById('stick'),knob=stick.querySelector('.knob');let pid=null;
    const move=e=>{const r=stick.getBoundingClientRect();const R=r.width/2;let dx=(e.clientX-r.left-R)/R,dy=(e.clientY-r.top-R)/R;const l=Math.hypot(dx,dy);if(l>1){dx/=l;dy/=l;}
      input.x=dx;input.y=-dy;knob.style.transform=`translate(${dx*R*0.6}px,${dy*R*0.6}px)`;};
    stick.addEventListener('pointerdown',e=>{pid=e.pointerId;stick.setPointerCapture(pid);move(e);});
    stick.addEventListener('pointermove',e=>{if(e.pointerId===pid)move(e);});
    const end=e=>{if(e.pointerId!==pid)return;pid=null;input.x=input.y=0;knob.style.transform='';};stick.addEventListener('pointerup',end);stick.addEventListener('pointercancel',end);
    const hold=(el,v)=>{el.addEventListener('pointerdown',e=>{el.setPointerCapture(e.pointerId);input.thr=v;el.classList.add('on');});
      const off=()=>{input.thr=0;el.classList.remove('on');};el.addEventListener('pointerup',off);el.addEventListener('pointercancel',off);};
    hold(document.getElementById('thrUp'),1);hold(document.getElementById('thrDn'),-1.5);
    document.getElementById('pTake').onclick=takeoff;}

  return{
    get on(){return on;},
    start(){on=true;spawn();Space.setPilot(update);beltIn=false;bindUI();drawDash();},
    respawn(){if(on){spawn();Space.setPilot(update);drawDash();}},
    enter(h){if(on)enter(h);},
    stop(){on=false;Space.setPilot(null);Space.setHideLabel(null);for(const k in keys)delete keys[k];input.x=input.y=input.thr=0;},
    takeoff,get mode(){return st&&st.mode;},
    /* 點星球的名字：船頭自動對準它 */
    aim(id){if(!on||!st||st.mode!=='fly'||!Space.obj(id))return;Space.worldPos(id,C);const d=V.copy(C).sub(st.pos).normalize();
      st.yaw=Math.atan2(-d.x,-d.z);st.pitch=clamp(Math.asin(clamp(d.y,-1,1)),-1.3,1.3);SND.fx('tap');},
    key(e,down){keys[e.key]=down;if(down&&(e.key==='Enter'||e.key==='o'||e.key==='O'))takeoff();},
    pad(gp){pad.x=Math.abs(gp.axes[0]||0)>0.12?gp.axes[0]:0;pad.y=Math.abs(gp.axes[1]||0)>0.12?-gp.axes[1]:0;
      const b=i=>gp.buttons[i]?gp.buttons[i].value||(gp.buttons[i].pressed?1:0):0;
      pad.x+= (b(15)-b(14));pad.y+=(b(12)-b(13));pad.thr=b(7)-1.5*b(6)-1.5*b(0);},
  };
})();
/* 介面那邊會把這些換成真正的動作 */
const UIHook={onArrive(){},onTakeoff(){},onBelt(){},onEdge(){},onLeave(){}};
