'use strict';
/* ================= 星球的花紋（用程式畫，不需要圖片檔） =================
   用 3D 雜訊在球面上取樣，所以左右接縫和兩極都不會有裂痕。 */
const TEX=(()=>{
  /* --- 3D value noise --- */
  const P=new Uint8Array(512);{const p=[...Array(256).keys()];let s=1234567;
    for(let i=255;i>0;i--){s=(s*16807)%2147483647;const j=s%(i+1);[p[i],p[j]]=[p[j],p[i]];}for(let i=0;i<512;i++)P[i]=p[i&255];}
  const fade=t=>t*t*(3-2*t),lerp=(a,b,t)=>a+(b-a)*t;
  const h=(x,y,z)=>P[P[P[x&255]+(y&255)]+(z&255)]/255;
  function noise(x,y,z){const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z),fx=fade(x-X),fy=fade(y-Y),fz=fade(z-Z);
    return lerp(lerp(lerp(h(X,Y,Z),h(X+1,Y,Z),fx),lerp(h(X,Y+1,Z),h(X+1,Y+1,Z),fx),fy),
                lerp(lerp(h(X,Y,Z+1),h(X+1,Y,Z+1),fx),lerp(h(X,Y+1,Z+1),h(X+1,Y+1,Z+1),fx),fy),fz);}
  function fbm(x,y,z,oct=5){let v=0,a=0.5,f=1,n=0;for(let i=0;i<oct;i++){v+=a*noise(x*f,y*f,z*f);n+=a;a*=0.5;f*=2;}return v/n;}
  const hex=c=>{c=c.replace('#','');return[parseInt(c.slice(0,2),16),parseInt(c.slice(2,4),16),parseInt(c.slice(4,6),16)];};
  const mix=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
  const ramp=(stops,t)=>{t=Math.max(0,Math.min(1,t));for(let i=1;i<stops.length;i++)if(t<=stops[i][0]){const a=stops[i-1],b=stops[i];return mix(a[1],b[1],(t-a[0])/(b[0]-a[0]||1));}return stops[stops.length-1][1];};

  /* 在每個像素呼叫 fn(x,y,z,lat,lon) 回傳 [r,g,b] 或 [r,g,b,a] */
  function paint(w,hgt,fn){const c=document.createElement('canvas');c.width=w;c.height=hgt;const g=c.getContext('2d');const img=g.createImageData(w,hgt);const d=img.data;
    for(let j=0;j<hgt;j++){const lat=(0.5-(j+0.5)/hgt)*Math.PI;const cl=Math.cos(lat),sl=Math.sin(lat);
      for(let i=0;i<w;i++){const lon=((i+0.5)/w)*2*Math.PI;const x=cl*Math.cos(lon),z=cl*Math.sin(lon),y=sl;
        const col=fn(x,y,z,lat,lon);const k=(j*w+i)*4;d[k]=col[0];d[k+1]=col[1];d[k+2]=col[2];d[k+3]=col.length>3?col[3]:255;}}
    g.putImageData(img,0,0);return c;}
  /* 坑洞：在球面上的隨機位置 */
  function craters(n,seed,minR,maxR){const out=[];let s=seed;const rnd=()=>{s=(s*16807)%2147483647;return s/2147483647;};
    for(let i=0;i<n;i++){const u=rnd()*2-1,t=rnd()*Math.PI*2,r=Math.sqrt(1-u*u);out.push({x:r*Math.cos(t),y:u,z:r*Math.sin(t),r:minR+(maxR-minR)*Math.pow(rnd(),2)});}return out;}
  function craterShade(cs,x,y,z){let v=0;for(const c of cs){const dx=x-c.x,dy=y-c.y,dz=z-c.z;const d=Math.sqrt(dx*dx+dy*dy+dz*dz)/c.r;
      if(d<1.25){if(d<0.85)v-=0.18*(1-d*0.5);else v+=0.12*(1-Math.abs(d-1.05)/0.2);}}return v;}

  const R={};
  R.sun=()=>paint(256,128,(x,y,z)=>{const n=fbm(x*6,y*6,z*6,4);return ramp([[0,hex('#ff8a00')],[0.5,hex('#ffc21a')],[1,hex('#fff2a8')]],n*1.3-0.1);});
  R.mercury=()=>{const cs=craters(90,11,0.03,0.18);return paint(256,128,(x,y,z)=>{const n=fbm(x*4,y*4,z*4)+craterShade(cs,x,y,z);return ramp([[0,hex('#4d4945')],[0.5,hex('#8f8a84')],[1,hex('#cfc9c0')]],n);});};
  R.venus=()=>paint(256,128,(x,y,z,lat)=>{const w=fbm(x*2,y*2,z*2,3);const n=fbm(x*3+w*2,y*10+w*3,z*3,4);return ramp([[0,hex('#b98a3c')],[0.5,hex('#e7c47c')],[1,hex('#fbe8b8')]],n);});
  R.earth=()=>paint(512,256,(x,y,z,lat)=>{const n=fbm(x*2.2+3,y*2.2,z*2.2,6);const ice=Math.abs(lat)>1.25+0.1*fbm(x*8,y*8,z*8);
      if(ice)return hex('#f4f8fb');
      if(n<0.52){const d=(0.52-n)*4;return mix(hex('#3f86d6'),hex('#14408f'),Math.min(1,d));}
      const m=fbm(x*9,y*9,z*9,3);const dry=Math.abs(lat)<0.55&&m>0.55;return dry?mix(hex('#c9a466'),hex('#a8844a'),m):mix(hex('#4f9a3c'),hex('#2f6e2a'),m);});
  R.earthClouds=()=>paint(512,256,(x,y,z)=>{const n=fbm(x*3+9,y*6,z*3,6);const a=Math.max(0,(n-0.5)*3.2);return[255,255,255,Math.min(230,a*255)];});
  R.moon=()=>{const cs=craters(70,7,0.03,0.16);return paint(256,128,(x,y,z)=>{const m=fbm(x*1.6+5,y*1.6,z*1.6,3);let n=0.55+0.4*(fbm(x*5,y*5,z*5)-0.5)+craterShade(cs,x,y,z);if(m>0.56&&x>-0.2)n-=0.22;return ramp([[0,hex('#4a4845')],[0.5,hex('#9b9893')],[1,hex('#dedbd5')]],n);});};
  R.mars=()=>paint(256,128,(x,y,z,lat)=>{if(Math.abs(lat)>1.33)return hex('#f2ece4');const n=fbm(x*3,y*3,z*3);const d=fbm(x*1.5+7,y*1.5,z*1.5,3);
      let c=ramp([[0,hex('#8a3518')],[0.5,hex('#c65a2e')],[1,hex('#e89a63')]],n);if(d>0.58)c=mix(c,hex('#5a2a1a'),0.5);return c;});
  const bands=(stops,freq,turb,spot)=>(x,y,z,lat,lon)=>{const t=fbm(x*3,y*3,z*3,4);let v=0.5+0.5*Math.sin(lat*freq+t*turb);v=v*0.8+0.2*fbm(x*8,y*20,z*8,3);
      let c=ramp(stops,v);if(spot){const dl=(lat-spot.lat)/spot.h,dn=((lon-spot.lon+Math.PI*3)%(Math.PI*2)-Math.PI)/spot.w;const r=dl*dl+dn*dn;if(r<1)c=mix(c,hex(spot.col),Math.min(1,(1-r)*1.8));}return c;};
  R.jupiter=()=>paint(512,256,bands([[0,hex('#8a5a3a')],[0.35,hex('#c79a6e')],[0.6,hex('#efdcc0')],[1,hex('#fff6e6')]],14,3,{lat:-0.38,lon:2.2,h:0.09,w:0.2,col:'#c2462b'}));
  R.saturn=()=>paint(512,256,bands([[0,hex('#b59660')],[0.5,hex('#e2cc95')],[1,hex('#f7ecc9')]],12,1.5));
  R.uranus=()=>paint(256,128,bands([[0,hex('#8fd3db')],[1,hex('#c4f0f2')]],8,0.6));
  R.neptune=()=>paint(256,128,bands([[0,hex('#2547b8')],[0.6,hex('#3f6fe0')],[1,hex('#8fb3ff')]],9,1.4,{lat:-0.35,lon:1.2,h:0.08,w:0.15,col:'#1a2c78'}));
  R.pluto=()=>paint(256,128,(x,y,z,lat,lon)=>{const n=fbm(x*4,y*4,z*4);let c=ramp([[0,hex('#6b4a33')],[0.5,hex('#b08a66')],[1,hex('#e8d6bd')]],n);
      /* 愛心：湯博區，畫在正面 */
      const cx=(lon-Math.PI)/0.55,cy=(lat-0.15)/0.55;const hx=cx,hy=-cy+0.25;const heart=Math.pow(hx*hx+hy*hy-0.6,3)-hx*hx*hy*hy*hy;
      if(heart<0)c=mix(c,hex('#fbf3e6'),0.85);return c;});
  R.rocky=(seed,a,b)=>()=>paint(128,64,(x,y,z)=>{const n=fbm(x*4+seed,y*4,z*4);return ramp([[0,hex(a)],[1,hex(b)]],n);});
  R.proximab=R.rocky(3,'#5a3a28','#c08a62');
  R.barnardP=R.rocky(8,'#4a4440','#a59a90');
  R.epsErib=()=>paint(128,64,bands([[0,hex('#8a5a3a')],[1,hex('#f0c890')]],10,2));
  R.star=col=>()=>paint(128,64,(x,y,z)=>{const n=fbm(x*6,y*6,z*6,4);const c=hex(col);return mix(c.map(v=>v*0.75),[255,255,255],n*0.6);});


  /* ---------- 衛星、穀神星的花紋 ---------- */
  function moonGen(o){const cs=craters(o.cr||40,o.seed||3,0.03,o.big||0.14);return()=>paint(o.w||256,(o.w||256)/2,(x,y,z,lat,lon)=>{
      let n=fbm(x*(o.f||4)+o.seed,y*(o.f||4),z*(o.f||4));if(o.cr!==0)n+=craterShade(cs,x,y,z)*(o.crs||1);
      let c=ramp(o.c.map((h,i)=>[i/(o.c.length-1),hex(h)]),n);
      if(o.feat)c=o.feat(c,x,y,z,lat,lon,n);return c;});}
  const lines=(x,y,z,k,w)=>Math.abs(noise(x*k,y*k,z*k)-0.5)<w;
  const MOONS={
    phobos:{c:['#3f3a35','#6e655c','#9a8f84'],cr:30,big:0.3,seed:11},
    deimos:{c:['#5a5048','#8a7e72','#b0a498'],cr:15,seed:12,crs:0.5},
    io:{c:['#c8a030','#e8d060','#f6ec9a'],cr:0,seed:13,feat:(c,x,y,z)=>{const v=noise(x*9+3,y*9,z*9);if(v>0.78)return mix(c,hex('#2a1408'),0.85);if(v>0.7)return mix(c,hex('#c24a18'),0.7);if(noise(x*5,y*5+9,z*5)>0.72)return mix(c,[255,250,235],0.6);return c;}},
    europa:{c:['#c8b8a0','#e6dccb','#f6f2ea'],cr:0,seed:14,feat:(c,x,y,z)=>lines(x,y,z,6,0.018)||lines(x+5,y,z,3,0.012)?mix(c,hex('#8a5a3a'),0.7):c},
    ganymede:{c:['#5a5048','#9d9283','#d8d0c2'],cr:40,seed:15,f:2.5},
    callisto:{c:['#3a3028','#5a4c40','#7a6a5a'],cr:140,seed:16,crs:-1.4,big:0.08},
    mimas:{c:['#8a8884','#b8b6b0','#dcdad6'],cr:40,seed:17,feat:(c,x,y,z)=>{const d=Math.hypot(x+1,y,z);return d<0.6?mix(c,hex('#6a6864'),Math.max(0,0.6-d)*1.6):c;}},
    enceladus:{c:['#dfe8f2','#f4f8ff','#ffffff'],cr:12,seed:18,crs:0.3,feat:(c,x,y,z,lat,lon)=>lat<-1.0&&Math.abs(Math.sin(lon*4))<0.08?mix(c,hex('#7ab0d8'),0.7):c},
    tethys:{c:['#b4b2ae','#dcdad6','#f2f0ec'],cr:35,seed:19},
    dione:{c:['#a8a6a2','#cfcdc8','#ebe9e4'],cr:35,seed:20,feat:(c,x,y,z)=>lines(x,y,z,5,0.01)?mix(c,[255,255,255],0.8):c},
    rhea:{c:['#a09c94','#c8c4bc','#e4e0d8'],cr:70,seed:21},
    titan:{c:['#c07830','#e0a050','#f0c070'],cr:0,seed:22,f:1.5,feat:(c,x,y,z,lat)=>mix(c,hex('#d8902e'),0.3+0.2*Math.sin(lat*3))},
    iapetus:{c:['#b0a894','#d8d2c0','#f2eee2'],cr:30,seed:23,feat:(c,x,y,z,lat,lon)=>{const d=Math.cos(lon-Math.PI)*Math.cos(lat)+0.25*(noise(x*4,y*4,z*4)-0.5);return d>0.15?mix(c,hex('#2a2018'),0.9):c;}},
    miranda:{c:['#8e8b86','#bdbab4','#dedbd6'],cr:15,seed:24,feat:(c,x,y,z)=>{const v=noise(x*2,y*2,z*2);return v>0.6&&Math.sin((x+y)*40)>0.3?mix(c,hex('#6a6862'),0.5):c;}},
    ariel:{c:['#a8a6a0','#cfccc6','#eceae6'],cr:20,seed:25,feat:(c,x,y,z)=>lines(x,y,z,4,0.012)?mix(c,hex('#7a7874'),0.6):c},
    umbriel:{c:['#403e3c','#6c6a66','#8a8884'],cr:50,seed:26,feat:(c,x,y,z,lat)=>lat>1.0&&lat<1.25?mix(c,[230,230,225],0.7):c},
    titania:{c:['#958b80','#bdb3a8','#ddd5ca'],cr:35,seed:27,feat:(c,x,y,z)=>lines(x,y,z,3,0.01)?mix(c,hex('#5a5048'),0.6):c},
    oberon:{c:['#7a726c','#a8a09a','#c8c0ba'],cr:60,seed:28},
    proteus:{c:['#4a4642','#6f6a66','#8e8984'],cr:20,seed:29,big:0.3},
    triton:{c:['#b09890','#d8c4be','#f0e4dc'],cr:4,seed:30,f:14,feat:(c,x,y,z,lat)=>lat<-0.3?mix(c,hex('#f2c8c0'),0.5):c},
    nereid:{c:['#76706a','#9a948e','#bab4ae'],cr:15,seed:31},
    charon:{c:['#7a7672','#a8a4a0','#cac6c2'],cr:30,seed:32,feat:(c,x,y,z,lat)=>lat>1.1?mix(c,hex('#7a3a28'),0.75):c},
    ceres:{c:['#5e5a54','#9a968e','#bcb8b0'],cr:60,seed:33,feat:(c,x,y,z)=>Math.hypot(x-0.3,y-0.35,z-0.88)<0.06?[250,250,245]:c},
  };
  for(const k in MOONS)R[k]=moonGen(MOONS[k]);
  R.rock=moonGen({c:['#4a4440','#7a7068','#a09484'],cr:6,seed:40,w:64});

  const cache={};
  function get(key,maker){if(!cache[key])cache[key]=(maker||R[key])();return cache[key];}

  /* 土星環：從內到外的條紋（u = 半徑方向） */
  function ringTex(kind){const c=document.createElement('canvas');c.width=512;c.height=kind==='disk'?64:4;const g=c.getContext('2d');
    for(let i=0;i<512;i++){const t=i/512;let a,col;
      if(kind==='disk'){const gk=c.height;g.clearRect(i,0,1,gk);for(let v=0;v<gk;v++){const n=noise(t*6,v/gk*24,1.3);const a=Math.pow(1-t,1.6)*(0.45+0.75*n);const w=Math.round(255*(1-t*0.2));
          g.fillStyle=`rgba(${w},${Math.round(200*(1-t*0.6)+40*n)},${Math.round(150*(1-t))},${Math.min(1,a)})`;g.fillRect(i,v,1,1);}continue;}
      if(kind==='dust'){a=0.25+0.35*Math.sin(t*20)**2;a*=Math.sin(t*Math.PI);col=`rgba(255,200,150,${a})`;}
      else if(kind==='thin'){a=(Math.abs(t-0.8)<0.03||Math.abs(t-0.55)<0.015)?0.5:0;col=`rgba(200,230,240,${a})`;}
      else{const n=noise(t*80,0.5,0.5);a=0.55+0.4*n;if(t>0.62&&t<0.68)a=0.06;if(t<0.08)a*=t/0.08;if(t>0.95)a*=(1-t)/0.05;const v=200+40*n;col=`rgba(${v},${v*0.9},${v*0.72},${a})`;}
      g.fillStyle=col;g.fillRect(i,0,1,4);}return c;}

  /* 小圓圖（護照、挑戰題用） */
  const thumbs={};
  function thumb(id){if(thumbs[id])return thumbs[id];const b=BODY[id];const S=128;const c=document.createElement('canvas');c.width=c.height=S;const g=c.getContext('2d');
    const isStar=b.kind==='star'||b.kind==='wd';const r=S*0.36;
    if(b.kind==='bh'){g.save();g.translate(S/2,S/2);if(b.disk){g.rotate(-0.25);g.scale(1,0.38);}
      const gr=g.createRadialGradient(0,0,r*0.5,0,0,r*1.6);gr.addColorStop(0,'rgba(255,240,200,1)');gr.addColorStop(0.35,'rgba(255,150,50,.9)');gr.addColorStop(1,'rgba(120,30,0,0)');
      g.fillStyle=gr;g.beginPath();g.arc(0,0,r*1.6,0,Math.PI*2);g.fill();g.restore();
      g.fillStyle='#000';g.beginPath();g.arc(S/2,S/2,r*0.55,0,Math.PI*2);g.fill();g.strokeStyle='rgba(255,220,160,.9)';g.lineWidth=2;g.beginPath();g.arc(S/2,S/2,r*0.6,0,Math.PI*2);g.stroke();
      return thumbs[id]=c.toDataURL();}
    if(b.kind==='belt'){let sd=5;const rnd=()=>{sd=(sd*16807)%2147483647;return sd/2147483647;};
      for(let i=0;i<34;i++){const x=S*0.1+rnd()*S*0.8,y=S/2+(rnd()-0.5)*S*0.45*(1-Math.abs(x-S/2)/(S*0.6)),rr=2+rnd()*rnd()*12;
        g.fillStyle=`hsl(30,${10+rnd()*15}%,${35+rnd()*30}%)`;g.beginPath();g.ellipse(x,y,rr,rr*(0.6+rnd()*0.4),rnd()*3,0,Math.PI*2);g.fill();}
      return thumbs[id]=c.toDataURL();}
    if(b.ring){g.save();g.translate(S/2,S/2);g.rotate(-0.35);g.strokeStyle='rgba(230,210,160,.85)';g.lineWidth=7;g.beginPath();g.ellipse(0,0,r*1.75,r*0.5,0,Math.PI,2*Math.PI);g.stroke();g.restore();}
    if(isStar){const gr=g.createRadialGradient(S/2,S/2,r*0.2,S/2,S/2,S/2);gr.addColorStop(0,'#fff');gr.addColorStop(0.35,b.col);gr.addColorStop(0.6,b.col+'66');gr.addColorStop(1,b.col+'00');g.fillStyle=gr;g.fillRect(0,0,S,S);}
    else{const key=texKey(id);g.save();g.beginPath();g.arc(S/2,S/2,r,0,Math.PI*2);g.clip();
      g.drawImage(get(key,texMaker(id)),0,0,get(key,texMaker(id)).width/2,get(key,texMaker(id)).height,S/2-r*1.0,S/2-r,r*2,r*2);
      if(id==='earth')g.drawImage(get('earthClouds'),0,0,256,256,S/2-r,S/2-r,r*2,r*2);
      const sh=g.createRadialGradient(S/2-r*0.4,S/2-r*0.4,r*0.1,S/2,S/2,r*1.05);sh.addColorStop(0,'rgba(255,255,255,.25)');sh.addColorStop(0.6,'rgba(0,0,0,0)');sh.addColorStop(1,'rgba(0,0,0,.55)');
      g.fillStyle=sh;g.fillRect(0,0,S,S);g.restore();}
    if(b.ring){g.save();g.translate(S/2,S/2);g.rotate(-0.35);g.strokeStyle='rgba(240,222,175,.95)';g.lineWidth=7;g.beginPath();g.ellipse(0,0,r*1.75,r*0.5,0,0,Math.PI);g.stroke();g.restore();}
    return thumbs[id]=c.toDataURL();}
  function texKey(id){return({proximab:'proximab'})[id]||id;}
  function texMaker(id){const b=BODY[id];if(R[id])return R[id];if(b.kind==='star'||b.kind==='wd')return R.star(b.col);return R.rocky(5,'#555','#aaa');}
  return{get,R,ringTex,thumb,texMaker,noise};
})();
