'use strict';
/* ================= 3D 宇宙（three.js） =================
   兩個場景：'sol' 太陽系、'stars' 鄰近恆星。
   比例 s：0 = 好認比例（放大星球、縮短距離），1 = 真實比例。切換時慢慢變化。
   太陽系 1 天文單位 = 10 單位；鄰近恆星 1 光年 = 8 單位。 */
const Space=(()=>{
  const AU_KM=1.496e8,AU=10,LY=8,LY_KM=9.461e12,YEAR_SEC=60;
  const xl=(a,b,s)=>a*Math.pow(b/a,s); /* 在對數上內插，大小差很多時變化比較順 */
  const ease=t=>t<0.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
  let renderer,camera,bgScene,bgCam,canvas,labelBox;
  const scenes={};let cur='sol';
  let sTarget=0,s=0; /* 真實比例 */
  let speed=1,simT=0;
  const objs={}; /* id → {b,group,mesh,radius(),...} */
  const V=new THREE.Vector3(),V2=new THREE.Vector3();

  /* 相機：繞著焦點轉 */
  const cam={focus:null,point:new THREE.Vector3(),dist:110,theta:0.6,phi:1.12,zoom:1,travel:null};
  const listeners={pick:[],arrive:[]};

  function glowTex(){const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');const gr=g.createRadialGradient(64,64,0,64,64,64);
    gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(0.2,'rgba(255,255,255,.65)');gr.addColorStop(0.5,'rgba(255,255,255,.15)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,128,128);
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
  let GLOW;
  function textSprite(txt,col){const c=document.createElement('canvas');c.width=512;c.height=64;const g=c.getContext('2d');g.font='bold 34px "Chiron GoRound TC",sans-serif';g.textAlign='center';g.textBaseline='middle';
    g.fillStyle=col||'rgba(150,180,255,.85)';g.fillText(txt,256,32);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
    const m=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,depthWrite:false,sizeAttenuation:false}));m.scale.set(0.24,0.03,1);return m;}
  const tex=(key,maker)=>{const t=new THREE.CanvasTexture(TEX.get(key,maker));t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;};
  function ringGeo(inner,outer){const g=new THREE.RingGeometry(inner,outer,128,1);const p=g.attributes.position,uv=g.attributes.uv;
    for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),r=Math.hypot(x,y);uv.setXY(i,(r-inner)/(outer-inner),(Math.atan2(y,x)/(2*Math.PI)+1)%1);}return g;}
  function ringMesh(inner,outer,kind){const t=new THREE.CanvasTexture(TEX.ringTex(kind));t.colorSpace=THREE.SRGBColorSpace;
    const m=new THREE.Mesh(ringGeo(inner,outer),new THREE.MeshBasicMaterial({map:t,transparent:true,side:THREE.DoubleSide,depthWrite:false,blending:kind==='disk'?THREE.AdditiveBlending:THREE.NormalBlending}));m.rotation.x=-Math.PI/2;return m;}
  function circleLine(color,opacity){const pts=[];for(let i=0;i<=256;i++){const a=i/256*Math.PI*2;pts.push(new THREE.Vector3(Math.cos(a),0,Math.sin(a)));}
    return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color,transparent:true,opacity}));}
  function sprite(color,size,atten=true){const m=new THREE.Sprite(new THREE.SpriteMaterial({map:GLOW,color,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,sizeAttenuation:atten}));m.scale.setScalar(size);return m;}

  /* ---------- 背景星空（另一個場景，只跟著相機轉） ---------- */
  function buildBackground(){bgScene=new THREE.Scene();bgCam=new THREE.PerspectiveCamera(55,1,0.1,100);
    const n=4000,pos=new Float32Array(n*3),col=new Float32Array(n*3);let sd=99;const rnd=()=>{sd=(sd*16807)%2147483647;return sd/2147483647;};
    for(let i=0;i<n;i++){let x,y,z;const band=i<1600;
      if(band){const a=rnd()*Math.PI*2,w=(rnd()+rnd()+rnd()-1.5)*0.18;x=Math.cos(a);z=Math.sin(a);y=w;const l=Math.hypot(x,y,z);x/=l;y/=l;z/=l;
        /* 銀河帶斜斜的 */const yy=y*Math.cos(1.05)-z*Math.sin(1.05),zz=y*Math.sin(1.05)+z*Math.cos(1.05);y=yy;z=zz;}
      else{const u=rnd()*2-1,t=rnd()*Math.PI*2,r=Math.sqrt(1-u*u);x=r*Math.cos(t);y=u;z=r*Math.sin(t);}
      pos.set([x*50,y*50,z*50],i*3);const k=rnd();const c=k<0.15?[1,0.8,0.6]:k<0.3?[0.7,0.8,1]:[1,1,1];const br=band?0.35+rnd()*0.4:0.5+rnd()*0.5;col.set(c.map(v=>v*br),i*3);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('color',new THREE.BufferAttribute(col,3));
    bgScene.add(new THREE.Points(g,new THREE.PointsMaterial({size:1.6,sizeAttenuation:false,vertexColors:true,transparent:true,opacity:0.9})));}

  /* ---------- 太陽系 ----------
     每顆星球：group（位置）→ tilt（自轉軸傾斜）→ mesh（大小、自轉）；衛星掛在行星的 tilt 上（月球掛在地球的 group 上）。 */
  const visPeriod=d=>Math.sign(d)*(3+2.5*Math.sqrt(Math.abs(d))); /* 衛星繞一圈的秒數（不是真實比例，太快會看不清楚） */
  function rockGeo(seed){const g=new THREE.IcosahedronGeometry(1,1);const p=g.attributes.position;
    for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);const k=0.7+0.6*TEX.noise(x*1.7+seed,y*1.7,z*1.7);p.setXYZ(i,x*k,y*k,z*k);}g.computeVertexNormals();return g;}
  function buildSol(){const sc=new THREE.Scene();sc.add(new THREE.AmbientLight(0xffffff,0.28));
    const L=new THREE.PointLight(0xfff4e0,2.6,0,0);sc.add(L);
    const list=[],smalls=[];let sd=7;const rnd=()=>{sd=(sd*16807)%2147483647;return sd/2147483647;};
    for(const b of BODIES.filter(b=>b.scene==='sol')){
      if(b.kind==='belt'){const group=new THREE.Group(),rocks=new THREE.Group();group.add(rocks);
        const rm=new THREE.MeshLambertMaterial({map:tex('rock')});
        for(let i=0;i<46;i++){const m=new THREE.Mesh(rockGeo(i*3.1),rm);const a=rnd()*Math.PI*2,r=0.25+rnd()*1.7;m.position.set(Math.cos(a)*r,(rnd()-0.5)*0.5,Math.sin(a)*r);
          m.scale.setScalar(0.02+rnd()*rnd()*0.14);m.rotation.set(rnd()*3,rnd()*3,rnd()*3);m.userData.spin=(rnd()-0.5)*0.8;rocks.add(m);}
        const o={b,group,rocks,scene:'sol',a0:2.2};o.radius=()=>xl(b.fr,0.05,s);o.orbitR=()=>xl(b.fo,b.au*AU,s);sc.add(group);objs[b.id]=o;list.push(o);continue;}
      const group=new THREE.Group(),tilt=new THREE.Group(),
        mat=b.id==='sun'?new THREE.MeshBasicMaterial({map:tex('sun')}):new THREE.MeshLambertMaterial({map:tex(b.id,TEX.texMaker(b.id))});
      const big=b.id==='sun'||b.fr>1;const mesh=new THREE.Mesh(b.shape?rockGeo(b.km):new THREE.SphereGeometry(1,big?64:32,big?48:24),mat);
      tilt.add(mesh);group.add(tilt);tilt.rotation.z=THREE.MathUtils.degToRad(b.tilt||0);
      const o={b,group,tilt,mesh,scene:'sol',a0:list.length*1.9+0.4};
      if(b.id==='sun'){o.glow=sprite(0xffcc55,1);sc.add(o.glow);}
      if(b.id==='earth'){const cl=new THREE.Mesh(new THREE.SphereGeometry(1.015,48,32),new THREE.MeshLambertMaterial({map:tex('earthClouds'),transparent:true,depthWrite:false}));mesh.add(cl);o.clouds=cl;}
      if(b.ring)mesh.add(ringMesh(1.25,2.3,'saturn'));
      if(b.thinRing)mesh.add(ringMesh(1.6,2.0,'thin'));
      if(b.parent){const P=objs[b.parent],host=b.id==='moon'?P.group:P.tilt;host.add(group);o.orbit=circleLine(0xcfd8ff,0.16);host.add(o.orbit);
        o.orbitR=()=>xl(b.fo,b.orbKm/AU_KM*AU,s);o.vis=visPeriod(b.days);}
      else{sc.add(group);if(b.fo){o.orbit=circleLine(0x8fb4ff,0.22);sc.add(o.orbit);}o.orbitR=()=>b.fo?xl(b.fo,b.au*AU,s):0;}
      o.radius=()=>xl(b.fr,b.km/AU_KM*AU,s);
      objs[b.id]=o;list.push(o);}
    /* 小衛星：畫成繞著行星轉的小點點 */
    for(const o of list)if(o.b.small){const moons=list.filter(m=>m.b.parent===o.b.id);const outer=moons.reduce((a,m)=>m.b.fo>a.fo?{fo:m.b.fo,km:m.b.orbKm}:a,{fo:o.b.fr*2,km:o.b.km*4});
      const n=o.b.small,base=[];for(let i=0;i<n;i++)base.push({a:rnd()*Math.PI*2,u:rnd(),inc:(rnd()-0.5)*0.6});
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3));
      const pts=new THREE.Points(g,new THREE.PointsMaterial({color:0xc8c2b8,size:1.6,sizeAttenuation:false,transparent:true,opacity:0.8}));o.tilt.add(pts);
      smalls.push({pts,base,outer,lastS:-1});}
    /* 小行星帶 */
    const n=2200,pos=new Float32Array(n*3),base=[];
    for(let i=0;i<n;i++)base.push({a:rnd()*Math.PI*2,u:rnd(),y:(rnd()-0.5)});
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));
    const belt=new THREE.Points(g,new THREE.PointsMaterial({color:0xb8a890,size:1.5,sizeAttenuation:false,transparent:true,opacity:0.7}));sc.add(belt);
    sc.userData.belt={belt,base,lastS:-1};sc.userData.smalls=smalls;
    sc.userData.list=list;return sc;}

  /* ---------- 鄰近恆星 ---------- */
  /* 太遠的（黑洞）地圖上縮短：12 光年以外改用對數距離 */
  const mapLy=ly=>ly>12?12+6*Math.log10(ly/12):ly;
  function starPos(b){const ra=THREE.MathUtils.degToRad(b.ra),de=THREE.MathUtils.degToRad(b.dec),d=mapLy(b.ly)*LY;
    return new THREE.Vector3(d*Math.cos(de)*Math.cos(ra),d*Math.sin(de),-d*Math.cos(de)*Math.sin(ra));}
  function lensTex(){const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');
    const gr=g.createRadialGradient(128,128,40,128,128,128);gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(0.36,'rgba(255,230,190,0)');gr.addColorStop(0.42,'rgba(255,235,200,.95)');gr.addColorStop(0.5,'rgba(255,170,90,.35)');gr.addColorStop(1,'rgba(255,120,40,0)');
    g.fillStyle=gr;g.fillRect(0,0,256,256);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
  function buildBH(b,o,sc){const k=b.disk?1:0.45;
    o.mesh=new THREE.Mesh(new THREE.SphereGeometry(1,40,28),new THREE.MeshBasicMaterial({color:0x000000}));o.group.add(o.mesh);
    o.lens=new THREE.Sprite(new THREE.SpriteMaterial({map:lensTex(),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:b.disk?1:0.6}));o.mesh.add(o.lens);o.lens.scale.setScalar(4.2);
    if(b.disk){o.disk=ringMesh(1.5,4.5,'disk');o.diskG=new THREE.Group();o.diskG.add(o.disk);o.diskG.rotation.x=0.35;o.diskG.rotation.z=0.2;o.mesh.add(o.diskG);}
    if(b.comp){const C=b.comp;const m=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),new THREE.MeshBasicMaterial({map:tex('star_comp_'+b.id,TEX.R.star(C.col))}));
      const gl=sprite(new THREE.Color(C.col),1);const cg=new THREE.Group();cg.add(m);cg.add(gl);o.group.add(cg);o.comp={g:cg,m,gl,sz:C.sz,p:C.p,r:C.sz>0.2?2.2:1.3};
      o.compOrbit=circleLine(0xffd08a,0.3);o.group.add(o.compOrbit);}
    const d=o.home.length();const pts=[new THREE.Vector3(),o.home.clone().multiplyScalar(1-2/d)];
    const ln=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineDashedMaterial({color:0xff9a60,dashSize:3,gapSize:3,transparent:true,opacity:0.5}));ln.computeLineDistances();sc.add(ln);
    const t=textSprite((b.lyTxt||b.ly.toLocaleString())+' 光年（地圖縮短）','rgba(255,170,110,.9)');t.position.copy(o.home).multiplyScalar(0.72);t.scale.set(0.2,0.025,1);sc.add(t);}
  function buildStars(){const sc=new THREE.Scene();sc.add(new THREE.AmbientLight(0xffffff,0.35));const list=[];
    /* 光年圈 */
    for(const r of[5,10]){const c=circleLine(0x6f8fd8,0.4);c.scale.set(r*LY,1,r*LY);sc.add(c);const t=textSprite(r+' 光年');t.position.set(0,0.3,r*LY+1.5);sc.add(t);}
    const grid=new THREE.PolarGridHelper(10*LY,12,10,64,0x2b3f6e,0x22325a);grid.material.transparent=true;grid.material.opacity=0.14;sc.add(grid);
    const sysOf={};
    for(const b of BODIES.filter(b=>b.scene==='stars')){
      const o={b,scene:'stars',group:new THREE.Group(),a0:list.length*1.3};
      if(b.kind==='bh'){o.home=starPos(b);o.group.position.copy(o.home);sc.add(o.group);buildBH(b,o,sc);
        const km=b.rkm||30;o.radius=()=>xl(b.sr,km/LY_KM*LY,s);objs[b.id]=o;list.push(o);continue;}
      const isStar=b.kind==='star'||b.kind==='wd';
      const mat=isStar?new THREE.MeshBasicMaterial({map:tex('star_'+b.id,TEX.R.star(b.col))}):new THREE.MeshLambertMaterial({map:tex(b.id==='proximab'?'proximab':b.id,TEX.texMaker(b.id))});
      o.mesh=new THREE.Mesh(new THREE.SphereGeometry(1,40,28),mat);o.group.add(o.mesh);
      if(isStar){o.glow=sprite(new THREE.Color(b.col),1);o.group.add(o.glow);o.dot=sprite(new THREE.Color(b.col),0.045,false);o.group.add(o.dot);
        o.light=new THREE.PointLight(new THREE.Color(b.col),1.6,0,0);o.group.add(o.light);}
      const km=b.id==='home'?695700:b.id==='siriusB'?5900:b.id==='proximab'?7000:695700*({alphaA:1.22,alphaB:0.86,proxima:0.154,barnard:0.19,siriusA:1.71,epseri:0.74}[b.id]||b.rs||1);
      o.radius=()=>xl(b.sr,km/LY_KM*LY,s);
      if(b.parent||b.companionOf){const host=objs[b.parent||b.companionOf];o.host=host;}
      else{const p=starPos(b);o.home=p;o.group.position.copy(p);sc.add(o.group);
        if(b.ly>0){const pts=[p.clone(),new THREE.Vector3(p.x,0,p.z)];sc.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:0x6f8fd8,transparent:true,opacity:0.35})));
          const foot=new THREE.Mesh(new THREE.CircleGeometry(0.25,20),new THREE.MeshBasicMaterial({color:0x6f8fd8,transparent:true,opacity:0.5,side:THREE.DoubleSide}));foot.rotation.x=-Math.PI/2;foot.position.set(p.x,0,p.z);sc.add(foot);
          /* 12 光年以外的星星：地圖上有縮短，標出真正的距離 */
          if(b.ly>12){const t=textSprite(b.ly.toLocaleString()+' 光年（地圖縮短）','rgba(170,200,255,.85)');t.position.set(p.x,p.y+b.sr*2+1.0,p.z);t.scale.set(0.2,0.025,1);sc.add(t);}}}
      objs[b.id]=o;list.push(o);sysOf[b.id]=o;}
    /* 雙星、行星：掛在主星旁邊 */
    const A=objs.alphaA,B=objs.alphaB,SA=objs.siriusA,SB=objs.siriusB,PX=objs.proxima,PB=objs.proximab,EE=objs.epseri,BN=objs.barnard;
    sc.add(B.group);sc.add(SB.group);
    A.pair={other:B,sep:()=>xl(1.3,23/63241*LY,s),ratio:0.45,period:22};
    SA.pair={other:SB,sep:()=>xl(1.8,20/63241*LY,s),ratio:0.33,period:16};
    PX.group.add(PB.group);PB.orbitR=()=>xl(0.42,0.0485/63241*LY,s);PB.period=5;
    PB.orbit=circleLine(0xffb08a,0.35);PX.group.add(PB.orbit);
    /* 巴納德星的 4 顆小行星（只是裝飾） */
    BN.mini=[];[0.3,0.38,0.46,0.55].forEach((r,i)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(1,16,12),new THREE.MeshLambertMaterial({map:tex('barnardP')}));BN.group.add(m);
      const ol=circleLine(0xffb08a,0.25);BN.group.add(ol);BN.mini.push({m,ol,r,p:2.5+i*1.3,a:i*1.7});});
    /* TRAPPIST-1 的 7 顆行星（只是裝飾）：真實軌道 0.011～0.062 天文單位 */
    const TR=objs.trappist1;TR.mini=[];[0.0115,0.0158,0.0223,0.0293,0.0385,0.0469,0.0619].forEach((au,i)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(1,16,12),new THREE.MeshLambertMaterial({map:tex('barnardP')}));TR.group.add(m);
      const ol=circleLine(0xffb08a,0.25);TR.group.add(ol);TR.mini.push({m,ol,r:0.24+i*0.06,au,p:1.5+i*0.9,a:i*2.3});});
    /* 天苑四：塵埃環和一顆大行星 */
    EE.dust=ringMesh(1,1.6,'dust');EE.group.add(EE.dust);
    EE.planet=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),new THREE.MeshLambertMaterial({map:tex('epsErib')}));EE.group.add(EE.planet);
    EE.pOrbit=circleLine(0xffc890,0.3);EE.group.add(EE.pOrbit);
    sc.userData.list=list;return sc;}

  function update(dt){
    const sp=speed;simT+=dt*sp;
    if(Math.abs(s-sTarget)>1e-4){s+=(sTarget-s)*Math.min(1,dt*1.6);if(Math.abs(s-sTarget)<0.002)s=sTarget;}
    const sc=scenes[cur];
    if(cur==='sol'){
      for(const o of sc.userData.list){const b=o.b,r=o.radius();
        if(b.kind==='belt'){const R=o.orbitR(),a=o.a0+simT*2*Math.PI/(b.yr*YEAR_SEC);o.group.position.set(R*Math.cos(a),0,-R*Math.sin(a));o.rocks.scale.setScalar(xl(1,0.02,s));
          for(const m of o.rocks.children){m.rotation.x+=dt*m.userData.spin;m.rotation.y+=dt*m.userData.spin*0.7;}continue;}
        o.mesh.scale.setScalar(r);if(b.shape)o.mesh.scale.set(r*b.shape[0],r*b.shape[1],r*b.shape[2]);
        if(b.id==='sun'){o.glow.scale.setScalar(r*5.5);continue;}
        const R=o.orbitR(),a=o.a0+simT*2*Math.PI/(o.vis||b.yr*YEAR_SEC);o.group.position.set(R*Math.cos(a),0,-R*Math.sin(a));
        if(o.orbit)o.orbit.scale.set(R,1,R);
        if(o.vis)o.mesh.rotation.y=a; else o.mesh.rotation.y+=dt*sp*2*Math.PI/(b.spin*8);
        if(o.clouds)o.clouds.rotation.y+=dt*sp*0.05;}
      const bt=sc.userData.belt;if(Math.abs(bt.lastS-s)>1e-4){const p=bt.belt.geometry.attributes.position;
        bt.base.forEach((q,i)=>{const R=xl(21.5+3*q.u,(2.2+1.1*q.u)*AU,s);p.setXYZ(i,R*Math.cos(q.a),q.y*R*0.04,R*Math.sin(q.a));});p.needsUpdate=true;bt.lastS=s;}
      bt.belt.rotation.y=-simT*0.012;
      for(const q of sc.userData.smalls){if(Math.abs(q.lastS-s)>1e-4){const p=q.pts.geometry.attributes.position;
          q.base.forEach((m,i)=>{const R=xl(q.outer.fo*(1.12+m.u*1.1),q.outer.km*(1.15+m.u*3)/AU_KM*AU,s);p.setXYZ(i,R*Math.cos(m.a),Math.sin(m.inc)*R,R*Math.sin(m.a));});p.needsUpdate=true;q.lastS=s;}
        q.pts.rotation.y=-simT*0.06;}
    }else{
      for(const o of sc.userData.list){const r=o.radius();o.mesh.scale.setScalar(r);o.mesh.rotation.y+=dt*sp*0.3;
        if(o.glow){o.glow.scale.setScalar(Math.max(r*6,0.0001));o.glow.material.opacity=1-s;o.dot.material.opacity=0.85;}
        if(o.disk)o.disk.rotation.z-=dt*0.6;
        if(o.comp){const cr=xl(o.comp.r,0.2/63241*LY,s),ca=simT*2*Math.PI/o.comp.p;o.comp.g.position.set(cr*Math.cos(ca),0,-cr*Math.sin(ca));o.comp.m.scale.setScalar(xl(o.comp.sz,695700*(o.comp.sz>0.2?20:1)/LY_KM*LY,s));o.comp.gl.scale.setScalar(xl(0.7,0.001,s));o.compOrbit.scale.set(cr,1,cr);}}
      for(const o of sc.userData.list)if(o.pair){const sep=o.pair.sep(),a=o.a0+simT*2*Math.PI/o.pair.period;const dx=Math.cos(a)*sep,dz=-Math.sin(a)*sep;
        o.group.position.set(o.home.x-dx*o.pair.ratio,o.home.y,o.home.z-dz*o.pair.ratio);
        o.pair.other.group.position.set(o.home.x+dx*(1-o.pair.ratio),o.home.y,o.home.z+dz*(1-o.pair.ratio));}
      const PB=objs.proximab,R=PB.orbitR(),a=simT*2*Math.PI/PB.period;PB.group.position.set(R*Math.cos(a),0,-R*Math.sin(a));PB.orbit.scale.set(R,1,R);
      for(const q of objs.trappist1.mini){const rr=xl(q.r,q.au/63241*LY,s);const aa=q.a+simT*2*Math.PI/q.p;q.m.position.set(rr*Math.cos(aa),0,-rr*Math.sin(aa));q.m.scale.setScalar(xl(0.022,6000/LY_KM*LY,s));q.ol.scale.set(rr,1,rr);}
      for(const q of objs.barnard.mini){const rr=xl(q.r,q.r*0.05/63241*LY/0.3,s);const aa=q.a+simT*2*Math.PI/q.p;q.m.position.set(rr*Math.cos(aa),0,-rr*Math.sin(aa));q.m.scale.setScalar(xl(0.03,5000/LY_KM*LY,s));q.ol.scale.set(rr,1,rr);}
      const EE=objs.epseri;const dsc=xl(1,65/63241*LY,s);EE.dust.scale.setScalar(dsc);const pr=xl(0.75,3.5/63241*LY,s),pa=simT*2*Math.PI/12;
      EE.planet.position.set(pr*Math.cos(pa),0,-pr*Math.sin(pa));EE.planet.scale.setScalar(xl(0.08,70000/LY_KM*LY,s));EE.pOrbit.scale.set(pr,1,pr);
    }
    if(pilot)pilot(dt,camera);else updateCamera(dt);
    if(rocket.parent!==scenes[cur])scenes[cur].add(rocket);
  }

  /* ---------- 相機 ---------- */
  const overviewDist=()=>(cur==='sol'?xl(115,780,s):150)*Math.max(1,1.2/(camera.aspect||1.4));
  function focusDist(id){if(!id)return overviewDist();const o=objs[id];const r=o.radius();
    if(cur==='stars'){const near={alphaA:2.6,alphaB:2.6,siriusA:3.4,epseri:3.4,barnard:1.6,proxima:1.2,proximab:0.5,siriusB:0.6,home:2.2,gaiaBH1:3.2,sgrA:10,gaiaBH3:3.4,cygx1:6,m87:14,arcturus:5,betelgeuse:8,polaris:4.5,vega:3.4,altair:3,procyon:2.8,trappist1:1.8,tauceti:2,cyg61:1.8}[id]||2;return Math.max(r*5,xl(near,r*8,s));}
    if(o.b.kind==='belt')return xl(3.4,r*4,s);
    return r*(o.b.ring?6.5:4.2);}
  function worldPos(id,out){if(!id)return out.set(0,0,0);objs[id].group.getWorldPosition(out);return out;}
  function updateCamera(dt){
    const want=focusDist(cam.focus)*cam.zoom;
    if(cam.travel){const T=cam.travel;T.t=Math.min(1,T.t+dt/T.dur);const e=ease(T.t);worldPos(cam.focus,V);
      cam.point.lerpVectors(T.from,V,e);cam.dist=xl(T.d0,want,e)+Math.sin(Math.PI*T.t)*T.bump;
      rocket.visible=T.rocket;if(T.rocket){rocket.position.copy(cam.point);V2.subVectors(V,T.from).normalize();if(V2.lengthSq()>0)rocket.quaternion.setFromUnitVectors(UP,V2);
        rocket.scale.setScalar(cam.dist*0.045);flame.scale.y=0.8+Math.random()*0.6;}
      if(T.t>=1){cam.travel=null;rocket.visible=false;listeners.arrive.forEach(f=>f(cam.focus));T.done&&T.done();}}
    else{worldPos(cam.focus,V);cam.point.lerp(V,Math.min(1,dt*10));if(cam.point.distanceTo(V)<1e-9)cam.point.copy(V);cam.dist+=(want-cam.dist)*Math.min(1,dt*4);}
    const sp=Math.sin(cam.phi);camera.position.set(cam.point.x+cam.dist*sp*Math.cos(cam.theta),cam.point.y+cam.dist*Math.cos(cam.phi),cam.point.z+cam.dist*sp*Math.sin(cam.theta));
    camera.near=Math.max(cam.dist*0.002,1e-6);camera.far=Math.max(cam.dist*50,5000);camera.updateProjectionMatrix();camera.lookAt(cam.point);
    if(rocket.parent!==scenes[cur])scenes[cur].add(rocket);}

  /* 小火箭 */
  const UP=new THREE.Vector3(0,1,0);let rocket,flame;
  function buildRocket(){rocket=new THREE.Group();const white=new THREE.MeshLambertMaterial({color:0xf4f4f8,emissive:0x333344}),red=new THREE.MeshLambertMaterial({color:0xe5483a,emissive:0x441111});
    const body=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.22,0.9,20),white);rocket.add(body);
    const nose=new THREE.Mesh(new THREE.ConeGeometry(0.22,0.45,20),red);nose.position.y=0.67;rocket.add(nose);
    const win=new THREE.Mesh(new THREE.SphereGeometry(0.09,12,8),new THREE.MeshBasicMaterial({color:0x6fc3ff}));win.position.set(0,0.18,0.2);rocket.add(win);
    for(let i=0;i<3;i++){const f=new THREE.Mesh(new THREE.BoxGeometry(0.04,0.3,0.22),red);const a=i*Math.PI*2/3;f.position.set(Math.cos(a)*0.26,-0.35,Math.sin(a)*0.26);f.rotation.y=-a;rocket.add(f);}
    flame=new THREE.Mesh(new THREE.ConeGeometry(0.16,0.5,16),new THREE.MeshBasicMaterial({color:0xffa030,transparent:true,opacity:0.9}));flame.rotation.x=Math.PI;flame.position.y=-0.68;
    const fl=new THREE.Group();fl.add(flame);rocket.add(fl);rocket.visible=false;}

  /* ---------- 點選 ---------- */
  function project(id){worldPos(id,V);const d=V.distanceTo(camera.position);V.project(camera);const w=canvas.clientWidth,h=canvas.clientHeight;
    return{x:(V.x+1)/2*w,y:(1-V.y)/2*h,front:V.z<1&&V.z>-1,rpx:objs[id].radius()/(d*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)))*(h/2),d};}
  function pickAt(x,y){let best=null,bd=1e9;for(const o of scenes[cur].userData.list){const p=project(o.b.id);if(!p.front)continue;const d=Math.hypot(p.x-x,p.y-y);const lim=Math.max(30,p.rpx*1.1);
      if(d<lim&&d-p.rpx<bd){bd=d-p.rpx;best=o.b.id;}}return best;}

  /* ---------- 名字標籤 ---------- */
  const labels={};
  function syncLabels(html){labelBox.innerHTML='';for(const k in labels)delete labels[k];
    for(const o of scenes[cur].userData.list){const el=document.createElement('div');el.className='lbl';el.innerHTML=html(o.b);el.dataset.id=o.b.id;labelBox.appendChild(el);labels[o.b.id]=el;}}
  function drawLabels(){const placed=[];const ids=Object.keys(labels);
    const order=ids.map(id=>({id,p:project(id)})).sort((a,b)=>(b.id===cam.focus)-(a.id===cam.focus)||b.p.rpx-a.p.rpx);
    for(const {id,p} of order){const el=labels[id];
      let show=id!==hideLabel&&p.front&&p.x>-50&&p.y>-50&&p.x<canvas.clientWidth+50&&p.y<canvas.clientHeight+50;
      if(show&&id!==cam.focus)for(const q of placed)if(Math.abs(q.x-p.x)<70&&Math.abs(q.y-(p.y+Math.max(p.rpx,4)))<26){show=false;break;}
      el.style.display=show?'':'none';if(!show)continue;const y=p.y+Math.max(p.rpx,4)+6;el.style.transform=`translate(${p.x}px,${y}px) translate(-50%,0)`;
      el.classList.toggle('focus',id===cam.focus);el.classList.toggle('tiny',p.rpx<3);placed.push({x:p.x,y});}}

  /* ---------- 操作（拖曳轉動、捏合／滾輪縮放、點一下選星球） ---------- */
  function bindInput(){const pts=new Map();let downAt=null,moved=0,pinch0=0,zoom0=1;
    canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);pts.set(e.pointerId,{x:e.clientX,y:e.clientY});moved=0;downAt={x:e.clientX,y:e.clientY,t:performance.now()};
      if(pts.size===2){const [a,b]=[...pts.values()];pinch0=Math.hypot(a.x-b.x,a.y-b.y);zoom0=cam.zoom;}});
    canvas.addEventListener('pointermove',e=>{const p=pts.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;moved+=Math.abs(dx)+Math.abs(dy);
      if(pts.size===1){cam.theta+=dx*0.006;cam.phi=Math.min(3.0,Math.max(0.12,cam.phi-dy*0.006));}
      else if(pts.size===2){const [a,b]=[...pts.values()];const d=Math.hypot(a.x-b.x,a.y-b.y);if(pinch0>0)setZoom(zoom0*pinch0/d);}});
    const up=e=>{const had=pts.has(e.pointerId);pts.delete(e.pointerId);if(!had||!downAt)return;
      if(pts.size===0&&moved<12&&performance.now()-downAt.t<600){const r=canvas.getBoundingClientRect();const id=pickAt(e.clientX-r.left,e.clientY-r.top);if(id)listeners.pick.forEach(f=>f(id));}
      if(pts.size===0)downAt=null;};
    canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',e=>{pts.delete(e.pointerId);});
    canvas.addEventListener('wheel',e=>{e.preventDefault();setZoom(cam.zoom*Math.exp(e.deltaY*0.0012));},{passive:false});}
  function setZoom(z){const base=focusDist(cam.focus);const min=cam.focus?objs[cam.focus].radius()*1.6/base:0.08;cam.zoom=Math.min(4,Math.max(min,z));}

  /* ---------- 曲速跳躍（換場景的特效） ---------- */
  function warp(fx,swap){return new Promise(res=>{const g=fx.getContext('2d');const w=fx.width=fx.clientWidth*devicePixelRatio,h=fx.height=fx.clientHeight*devicePixelRatio;fx.hidden=false;
    const st=[...Array(260)].map(()=>({a:Math.random()*Math.PI*2,r:Math.random()*0.2,v:0.4+Math.random()}));const t0=performance.now();let swapped=false;
    const step=()=>{const t=(performance.now()-t0)/1400;g.fillStyle=`rgba(3,6,20,${t<0.5?0.35:0.5})`;g.fillRect(0,0,w,h);
      if(t>0.45&&!swapped){swapped=true;swap();}
      const k=t<0.5?t*2:2-t*2;g.strokeStyle='rgba(200,225,255,.9)';g.lineWidth=2*devicePixelRatio;
      for(const q of st){const r0=q.r+t*q.v*1.6,r1=r0+0.05+k*0.35*q.v;const M=Math.max(w,h)*0.6;g.beginPath();g.moveTo(w/2+Math.cos(q.a)*r0*M,h/2+Math.sin(q.a)*r0*M);g.lineTo(w/2+Math.cos(q.a)*r1*M,h/2+Math.sin(q.a)*r1*M);g.stroke();}
      if(t<1)requestAnimationFrame(step);else{g.clearRect(0,0,w,h);fx.hidden=true;res();}};step();});}

  /* ---------- 主迴圈 ---------- */
  let last=performance.now(),labelHTML=b=>b.name,onFrame=null,pilot=null,hideLabel=null;
  function loop(now){const dt=Math.min(0.05,(now-last)/1000);last=now;update(dt);
    const w=canvas.clientWidth,h=canvas.clientHeight;if(canvas.width!==Math.round(w*renderer.getPixelRatio())||canvas.height!==Math.round(h*renderer.getPixelRatio())){renderer.setSize(w,h,false);camera.aspect=w/h;bgCam.aspect=w/h;bgCam.updateProjectionMatrix();}
    bgCam.quaternion.copy(camera.quaternion);renderer.clear();renderer.render(bgScene,bgCam);renderer.clearDepth();renderer.render(scenes[cur],camera);drawLabels();onFrame&&onFrame(dt);
    requestAnimationFrame(loop);}

  return{
    init(cv,lb,opt={}){canvas=cv;labelBox=lb;labelHTML=opt.labelHTML||labelHTML;onFrame=opt.onFrame;
      renderer=new THREE.WebGLRenderer({canvas,antialias:true,logarithmicDepthBuffer:true});renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));renderer.autoClear=false;renderer.setClearColor(0x03060f);
      camera=new THREE.PerspectiveCamera(50,1,0.01,5000);GLOW=glowTex();buildBackground();buildRocket();
      scenes.sol=buildSol();bindInput();syncLabels(labelHTML);requestAnimationFrame(loop);},
    get scene(){return cur;},get focus(){return cam.focus;},get real(){return sTarget===1;},get speed(){return speed;},get travelling(){return!!cam.travel;},
    ids(scene){return BODIES.filter(b=>b.scene===(scene||cur)).map(b=>b.id);},
    setReal(on){sTarget=on?1:0;},
    setSpeed(v){speed=v;},
    refreshLabels(){syncLabels(labelHTML);},
    on(ev,f){listeners[ev].push(f);},
    /* 飛到某個星球（id = null 代表全景） */
    flyTo(id,{instant=false,dur=null}={}){return new Promise(res=>{cam.focus=id;cam.zoom=1;
      if(instant){worldPos(id,cam.point);cam.dist=focusDist(id);cam.travel=null;res();return;}
      worldPos(id,V);const from=cam.point.clone();const far=from.distanceTo(V);
      const rocketOn=!!id&&far>focusDist(id)*1.5;
      cam.travel={t:0,dur:dur||Math.min(3.2,1.4+Math.log10(1+far/(focusDist(id)||1))*0.6),from,d0:cam.dist,bump:far*0.25,rocket:rocketOn,done:res};});},
    get travelT(){return cam.travel?cam.travel.t:null;},
    async switchScene(name,fx){if(name===cur)return;await warp(fx,()=>{if(!scenes[name])scenes[name]=name==='sol'?buildSol():buildStars();cur=name;cam.focus=null;cam.zoom=1;cam.travel=null;
      cam.point.set(0,0,0);cam.dist=overviewDist();cam.theta=name==='stars'?0.9:0.6;cam.phi=name==='stars'?1.05:1.12;syncLabels(labelHTML);});},
    /* 駕駛艙模式用 */
    setPilot(fn){pilot=fn;if(!fn){cam.focus=null;cam.zoom=1;cam.travel=null;cam.point.set(0,0,0);cam.dist=overviewDist();}},
    setHideLabel(id){hideLabel=id;},setFocusMark(id){cam.focus=id;},
    obj(id){return objs[id];},list(){return scenes[cur].userData.list;},worldPos(id,out){return worldPos(id,out);},
    get camera(){return camera;},get realS(){return s;},
    nudge(dTheta,dZoom){cam.theta+=dTheta;if(dZoom)setZoom(cam.zoom*dZoom);},
  };
})();
