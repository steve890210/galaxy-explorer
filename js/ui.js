'use strict';
/* ================= 介面：難度拉桿、星球卡片、護照、挑戰、小工具、探險家存檔、操作 ================= */
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const wait=ms=>new Promise(r=>setTimeout(r,ms));

/* ---------- 注音 ---------- */
const isHan=ch=>/[\u3400-\u9fff]/.test(ch);
function zyOn(){const p=Game.p;if(!p)return true;return p.zy===null||p.zy===undefined?p.level<=1:p.zy;}
/* 把文字變成有注音的 HTML（注音開著的時候） */
function zy(text,force){const s=String(text);if(!(force??zyOn()))return esc(s).replace(/\n/g,'<br>');
  const hit=typeof ZY_S!=='undefined'&&ZY_S[s];const rd=hit?hit.split(' '):null;let k=0,out='';
  for(const ch of s){if(isHan(ch)){const r=rd?rd[k++]:(typeof ZY_C!=='undefined'&&ZY_C[ch]);out+=r&&r!=='-'?`<ruby>${ch}<rt>${r}</rt></ruby>`:ch;}
    else out+=ch==='\n'?'<br>':esc(ch);}
  return `<span class="zy">${out}</span>`;}

/* ---------- 聲音 ---------- */
const SND={ctx:null,on:true,
  ensure(){if(!this.ctx){try{this.ctx=new (window.AudioContext||window.webkitAudioContext)();}catch(e){}}if(this.ctx&&this.ctx.state==='suspended')this.ctx.resume();return this.ctx;},
  tone(f,d,type='sine',v=0.15,t0=0,slide){const c=this.ensure();if(!c||!this.on)return;const o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(f,c.currentTime+t0);
    if(slide)o.frequency.exponentialRampToValueAtTime(slide,c.currentTime+t0+d);g.gain.setValueAtTime(v,c.currentTime+t0);g.gain.exponentialRampToValueAtTime(0.0001,c.currentTime+t0+d);o.connect(g).connect(c.destination);o.start(c.currentTime+t0);o.stop(c.currentTime+t0+d+0.02);},
  fx(n){({tap:()=>this.tone(660,0.08,'triangle',0.08),
    go:()=>{this.tone(180,0.9,'sawtooth',0.05,0,900);this.tone(240,0.9,'triangle',0.06,0.05,1200);},
    stamp:()=>{[523,659,784,1047].forEach((f,i)=>this.tone(f,0.25,'triangle',0.12,i*0.09));},
    right:()=>{this.tone(784,0.12,'triangle',0.12);this.tone(1175,0.3,'triangle',0.12,0.1);},
    wrong:()=>{this.tone(300,0.25,'square',0.05);this.tone(220,0.35,'square',0.05,0.15);},
    warp:()=>{this.tone(120,1.3,'sawtooth',0.05,0,2400);},
    error:()=>this.tone(200,0.2,'square',0.06)}[n]||(()=>{}))();}};

/* ---------- 唸出來（瀏覽器內建語音） ----------
   聲音是跟裝置借的：自動挑裝置上最自然的中文聲音（自然語音、增強版優先），也可以在「選單 → 聲音設定」自己選。 */
const RATES=[[0.85,'慢'],[1,'中'],[1.15,'快']],PITCHES=[[0.9,'低'],[1,'中'],[1.15,'高']];
const NOVELTY=/Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley|Bad News|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Bahh|Albert|Fred|Junior|Kathy|Ralph/i;
function voiceScore(v){let sc=0;const n=v.name,l=v.lang.replace('_','-');
  if(/zh-TW/i.test(l))sc+=100;else if(/zh-(Hant|HK|MO)/i.test(l)||/yue/i.test(l))sc+=40;else if(/^zh|^cmn/i.test(l))sc+=60;else return -1;
  if(/Natural|Neural|Online/i.test(n))sc+=60;if(/Enhanced|Premium|增強|優化|高品質|加強/i.test(n))sc+=45;if(/Google/i.test(n))sc+=25;if(/Microsoft/i.test(n))sc+=10;
  if(NOVELTY.test(n))sc-=80;if(/compact|精簡/i.test(n))sc-=10;return sc;}
const Voice={voice:null,list:[],
  get prefs(){const d=Store.data;if(!d.vs)d.vs={name:'',rate:1,pitch:1};return d.vs;},
  pick(){if(!('speechSynthesis' in window))return;const vs=speechSynthesis.getVoices();
    this.list=vs.map(v=>({v,sc:voiceScore(v)})).filter(x=>x.sc>=0).sort((a,b)=>b.sc-a.sc).map(x=>x.v);
    const want=this.prefs.name;this.voice=(want&&this.list.find(v=>v.name===want))||this.list[0]||null;},
  clean(text){return String(text).replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F]/gu,'').replace(/-(\d)/g,(m,d,o,str)=>o>0&&/[A-Za-z]/.test(str[o-1])?' '+d:'零下'+d)
    .replace(/°C/g,'度').replace(/α/g,'阿爾法').replace(/\bAU\b/g,'天文單位').replace(/\*/g,'星').replace(/～/g,'到').replace(/[「」『』（）()]/g,'，').replace(/──/g,'，').replace(/，+/g,'，');},
  say(text,{voice,rate,pitch}={}){if(!('speechSynthesis' in window))return;speechSynthesis.cancel();if(!this.voice||!this.list.length)this.pick();
    const v=voice||this.voice,P=this.prefs;const base=Game.p&&Game.p.level===0?0.88:0.95;
    /* 一句一句唸：太長的句子有些瀏覽器會唸到一半停掉 */
    const parts=(this.clean(text).match(/[^。！？!?]+[。！？!?]*/g)||[]).map(x=>x.trim()).filter(x=>x&&x!=='，');
    for(const t of parts){const u=new SpeechSynthesisUtterance(t);if(v){u.voice=v;u.lang=v.lang;}else u.lang='zh-TW';
      u.rate=Math.min(1.6,base*(rate||P.rate));u.pitch=pitch||P.pitch;speechSynthesis.speak(u);}},
  stop(){if('speechSynthesis' in window)speechSynthesis.cancel();}};
if('speechSynthesis' in window)speechSynthesis.onvoiceschanged=()=>Voice.pick();

/* ---------- 提示 ---------- */
let toastT;function toast(msg){const t=$('#toast');t.innerHTML=zy(msg);t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),2600);}

/* ---------- 存檔 ---------- */
const SAVE_KEY='galaxy-explorer';
const Store={data:{profiles:[],cur:null},
  load(){try{const d=JSON.parse(localStorage.getItem(SAVE_KEY));if(d&&Array.isArray(d.profiles))this.data=d;}catch(e){}},
  save(){localStorage.setItem(SAVE_KEY,JSON.stringify(this.data));},
  newProfile(name,avatar,level){return{id:'p'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),name,avatar,level,zy:null,voice:level<=1,stamps:{},quiz:[0,0,0,0],stars:0,weight:20,age:6,savedAt:Date.now()}},
};
function saveSoon(){const p=Game.p;if(!p)return;p.savedAt=Date.now();Store.save();}

const AVATARS=['🧑‍🚀','👦','👧','🐱','🐶','🦊','🐼','🐰','🦖','🦄'];

/* ================= 遊戲狀態 ================= */
const Game={p:null,sel:null,cardId:null,layer:[],
  get level(){return this.p?this.p.level:0;},
};

/* ---------- 難度拉桿 ---------- */
function buildLevelBar(){const bar=$('#lvl');bar.innerHTML=`<div class="track"><div class="fill"></div>${LEVELS.map((l,i)=>`<button class="stop" data-i="${i}" tabindex="-1"><span class="ic">${l.icon}</span><span class="nm">${l.name}</span></button>`).join('')}<div class="knob">🚀</div></div>`;
  const track=bar.querySelector('.track');let drag=false;
  const at=x=>{const r=track.getBoundingClientRect();return Math.max(0,Math.min(3,Math.round((x-r.left-r.width/8)/(r.width/4))));};
  track.addEventListener('pointerdown',e=>{drag=true;track.setPointerCapture(e.pointerId);setLevel(at(e.clientX));});
  track.addEventListener('pointermove',e=>{if(drag)setLevel(at(e.clientX));});
  track.addEventListener('pointerup',()=>{drag=false;});}
function drawLevel(){const L=Game.level;const bar=$('#lvl');bar.style.setProperty('--lv',L);
  bar.querySelectorAll('.stop').forEach((b,i)=>b.classList.toggle('on',i===L));}
function setLevel(L){const p=Game.p;if(!p||p.level===L)return;p.level=L;p.zy=null;p.voice=L<=1?p.voice:p.voice;SND.fx('tap');drawLevel();refreshAll();saveSoon();
  toast(`${LEVELS[L].icon} ${LEVELS[L].name}`);}

/* ---------- 重新畫所有跟程度有關的東西 ---------- */
function refreshAll(){Space.refreshLabels();drawNav();drawTopBtns();if(Game.cardId)openCard(Game.cardId,{keepVoice:true});drawNote();if(Pilot.on)drawPilotBtns();
  const top=Game.layer[Game.layer.length-1];if(top&&top.refresh)top.refresh();}

/* ---------- 名字標籤 ---------- */
const labelHTML=b=>`${zy(b.name)}${Game.p&&Game.p.stamps[b.id]?'<i class="st">✔</i>':''}`;

/* ---------- 下方：選目的地 ---------- */
function navList(){return[null,...Space.ids()];}
function drawNav(){const id=Game.sel;const t=$('#target');
  t.innerHTML=id?`<img src="${TEX.thumb(id)}" alt="">${zy(BODY[id].name)}`:`<span class="big">🔭</span>${zy(TXT.overview)}`;
  $('#bScene').innerHTML=Space.scene==='sol'?`🌌<small>${zy(TXT.stars)}</small>`:`☀️<small>${zy(TXT.solar)}</small>`;
  $('#bReal').innerHTML=`📏<small>${zy(Space.real?TXT.friendly:TXT.real)}</small>`;$('#bReal').classList.toggle('on',Space.real);
  $('#bSpeed').innerHTML=Space.speed===0?'⏸️<small>暫停</small>':Space.speed===1?'▶️<small>播放</small>':'⏩<small>快轉</small>';
  $('#bPass').innerHTML=`📖<small>${zy(TXT.passport)}</small>`;$('#bQuiz').innerHTML=`❓<small>${zy(TXT.quiz)}</small>`;$('#bTools').innerHTML=`🧮<small>${zy(TXT.tools)}</small>`;
  $('#bPilot').innerHTML=`🕹️<small>${zy('駕駛艙')}</small>`;
  $('#goBtn').innerHTML=`🚀 ${zy(TXT.go)}`;$('#goBtn').disabled=Game.sel===Space.focus;}
function stepSel(d){const l=navList();let i=l.indexOf(Game.sel);i=(i+d+l.length)%l.length;Game.sel=l[i];SND.fx('tap');drawNav();}
async function go(id=Game.sel){if(Space.travelling||Pilot.on)return;closeCard();const from=Space.focus;Game.sel=id;drawNav();if(id===from){if(id)openCard(id);return;}
  let dur=null;const tr=id?tripInfo(id,from):null;if(tr){dur=tr.sec;showTrip(id,tr);}
  if(id)SND.fx('go');await Space.flyTo(id,{dur});hideTrip();drawNav();}
function onStamp(id){const p=Game.p;
  if(p&&!p.stamps[id]){p.stamps[id]=Date.now();saveSoon();setTimeout(()=>{SND.fx('stamp');toast('🎉 '+TXT.newStamp);stampFx(id);Space.refreshLabels();},500);}}

/* ---------- 旅行時間、進度條 ----------
   真實要飛多久（天）→ 遊戲裡的秒數：太陽系內 2.5 + 1.5 × log10(1 + 天數)，太陽系外 2 + 1.25 × log10(1 + 天數)，越遠縮得越多。 */
const rootOf=id=>{let b=BODY[id];while(b&&b.parent&&BODY[b.parent]&&BODY[b.parent].scene===b.scene&&b.kind==='moon')b=BODY[b.parent];return b?b.id:id;};
function tripInfo(id,from){const b=BODY[id];if(!b)return null;
  if(from&&rootOf(from)===rootOf(id)&&b.scene==='sol')return{sec:2.5,days:0,near:true};
  if(b.scene==='sol'){const tr=TRIP[id]||TRIP[b.parent];if(!tr)return null;return{sec:2.5+1.5*Math.log10(1+tr.d),days:tr.d,t:tr.t};}
  if(id==='home')return{sec:3,days:0,home:true};
  let h=b;while(h.ly==null&&(h.parent||h.companionOf))h=BODY[h.parent||h.companionOf];const ly=h.ly||0;
  const vy=ly*VOYAGER_YEARS_PER_LY;return{sec:Math.min(14,2+1.25*Math.log10(1+vy*365.25)),days:vy*365.25,ly,vy};}
function bigNum(n){n=Math.round(n);if(n>=1e12)return(+(n/1e12).toPrecision(2))+' 兆';if(n>=1e8)return(+(n/1e8).toPrecision(2))+' 億';if(n>=1e4)return(+(n/1e4).toPrecision(n>=1e6?3:2))+' 萬';return n.toLocaleString('en-US');}
function lyText(ly){return ly>=100?bigNum(ly):String(ly);}
function showTrip(id,tr){const b=BODY[id],L=Game.level,el=$('#trip');const lines=[];
  if(tr.near)lines.push('就在旁邊，很快就到！');
  else if(tr.home)lines.push('回到我們的太陽，太陽系的家！');
  else if(tr.ly!=null){lines.push(`距離 ${lyText(tr.ly)} 光年：光要跑 ${lyText(tr.ly)} 年才到！`);
    if(L>=2)lines.push(`目前飛最遠的太空船「航海家 1 號」要飛大約 ${bigNum(tr.vy)} 年。`);else lines.push(`太空船要飛大約 ${bigNum(tr.vy)} 年，太遠了！`);}
  else if(tr.days===0)lines.push(tr.t);
  else{lines.push('從地球飛過去，真的要：'+(L>=2?tr.t:tr.t.replace(/（.*?）/g,'')));}
  if(L>=2&&tr.days>0){lines.push(`遊戲裡縮短成 ${tr.sec.toFixed(1)} 秒，大約快了 ${bigNum(tr.days*86400/tr.sec)} 倍。`);}
  el.innerHTML=`<b>🚀 ${zy('正在飛往')} ${zy(b.name)}</b><div class="tbar"><i></i></div>${lines.map(x=>`<p>${zy(x)}</p>`).join('')}`;
  el.hidden=false;el.classList.add('on');if(Game.p&&Game.p.voice)Voice.say('正在飛往'+b.name+'。'+lines.join(''));}
function hideTrip(){const el=$('#trip');el.classList.remove('on');setTimeout(()=>{if(!el.classList.contains('on'))el.hidden=true;},300);}
function onArrive(id){if(!id||Pilot.on)return;openCard(id);onStamp(id);}
function stampFx(id){const el=document.createElement('div');el.className='stampfx';el.innerHTML=`<img src="${TEX.thumb(id)}"><b>${zy(BODY[id].name)}</b>`;$('#app').appendChild(el);setTimeout(()=>el.remove(),1900);}

/* ---------- 星球卡片 ---------- */
const FACT_ROWS=[['size','📏','大小'],['dist','🛰️','距離'],['day','🌗','一天'],['year','🔄','一年'],['g','⚖️','重力（地球 = 1）'],['temp','🌡️','溫度'],['moons','🌙','衛星']];
function openCard(id,{keepVoice=false}={}){const b=BODY[id],L=Game.level,c=$('#card');Game.cardId=id;
  const rows=L>=2?FACT_ROWS.slice(0,L>=3?7:4).filter(([k])=>b.facts[k]&&b.facts[k]!=='—').map(([k,ic,nm])=>`<tr><th>${ic} ${zy(k==='year'&&b.kind==='moon'?'繞一圈':nm)}</th><td>${zy(b.facts[k])}</td></tr>`).join(''):'';
  const extra=[];if(Pilot.on){if(Pilot.mode!=='fly')extra.push(`<button class="b2" data-act="takeoff">🚀 ${zy('起飛')}</button>`);}else{if(id==='home')extra.push(`<button class="b2" data-act="home">🏠 ${zy(TXT.home)}</button>`);
  if(id==='sun')extra.push(`<button class="b2" data-act="stars">🌌 ${zy('去看附近的恆星')}</button>`);
  if(BODY[id].scene!==Space.scene||Space.focus!==id)extra.push(`<button class="b2" data-act="fly">🚀 ${zy(TXT.go)}</button>`);}
  c.innerHTML=`<button class="x" data-act="close" aria-label="關閉">✕</button>
    <div class="hd"><img src="${TEX.thumb(id)}" alt=""><div><div class="kind">${zy(KIND[b.kind])}${Game.p&&Game.p.stamps[id]?' · <span class="got">✔ '+zy('去過了')+'</span>':''}</div>
    <h2>${zy(b.name)}</h2>${L>=2?`<div class="en">${esc(b.en)}</div>`:''}</div></div>
    <p class="txt">${zy(b.t[L])}</p>${rows?`<table class="facts">${rows}</table>`:''}
    <div class="acts"><button class="b1" data-act="read">🔊 ${zy(TXT.read)}</button>${extra.join('')}</div>`;
  c.hidden=false;c.classList.add('on');
  if(!keepVoice&&Game.p&&Game.p.voice)Voice.say(b.name+'。'+b.t[L]);}
function closeCard(){const c=$('#card');c.classList.remove('on');c.hidden=true;Game.cardId=null;Voice.stop();}
async function cardAct(act){const id=Game.cardId;if(!id)return;const b=BODY[id];
  if(act==='close')return closeCard();
  if(act==='read')return Voice.say(b.name+'。'+b.t[Game.level]);
  if(act==='takeoff'){closeCard();return Pilot.takeoff();}
  if(act==='home'){closeCard();await switchScene('sol');return go('sun');}
  if(act==='stars'){closeCard();return switchScene('stars');}
  if(act==='fly'){closeCard();if(b.scene!==Space.scene)await switchScene(b.scene);return go(id);}}

/* ---------- 駕駛艙 ---------- */
function drawPilotBtns(){$('#pWarp').innerHTML=Space.scene==='sol'?`🌌 ${zy('去恆星')}`:`☀️ ${zy('回太陽系')}`;$('#pExit').innerHTML=`✕ ${zy('離開駕駛艙')}`;
  $('#thrUp').innerHTML=`⏫<small>${zy('加速')}</small>`;$('#thrDn').innerHTML=`⏬<small>${zy('減速')}</small>`;$('#pTake').innerHTML=`🚀 ${zy('起飛')}`;}
function enterPilot(){if(Space.travelling||Pilot.on)return;closeCard();Game.layer.slice().forEach(l=>l.close());hideTrip();
  if(Space.real){Space.setReal(false);drawNote();}document.body.classList.add('piloting');$('#cockpit').hidden=false;drawPilotBtns();Pilot.start();
  const msg=Game.level<=1?'用搖桿轉方向，按加速往前飛！碰到星球就會降落喔！點星球的名字，船頭會自動對準它。':'搖桿（方向鍵）轉方向，加速（Z）、減速（X）。碰到行星或衛星會降落，靠近恆星或黑洞會繞著它轉。點星球的名字可以自動對準。';
  toast('🕹️ '+msg);if(Game.p&&Game.p.voice)Voice.say(msg);}
function exitPilot(){if(!Pilot.on)return;Pilot.stop();closeCard();document.body.classList.remove('piloting');$('#cockpit').hidden=true;Game.sel=null;drawNav();}

/* ---------- 換場景 ---------- */
async function switchScene(name){if(Space.scene===name)return;closeCard();SND.fx('warp');await Space.switchScene(name,$('#fx'));Game.sel=null;drawNav();drawNote();}

/* ---------- 真實比例的說明 ---------- */
function drawNote(){const n=$('#note');if(!Space.real||n.dataset.closed===Space.scene+Space.real){n.hidden=true;return;}
  n.innerHTML=`<span>📏 ${zy(REAL_NOTE[Space.scene][Game.level])}</span><button data-act="read">🔊</button><button data-act="x">✕</button>`;n.hidden=false;}

/* ---------- 上方按鈕 ---------- */
function drawTopBtns(){const p=Game.p;if(!p)return;$('#who').innerHTML=`<span class="av">${p.avatar}</span>${esc(p.name)}`;
  $('#bZy').classList.toggle('on',zyOn());$('#bVoice').classList.toggle('on',!!p.voice);$('#bVoice').textContent=p.voice?'🔊':'🔈';}

/* ================= 彈出視窗（護照、挑戰、小工具、選單） ================= */
function openSheet(build,{wide=false,cls=''}={}){const m=document.createElement('div');m.className='modal';
  m.innerHTML=`<div class="sheet ${wide?'wide':''} ${cls}"><button class="x" aria-label="關閉">✕</button><div class="in"></div></div>`;$('#app').appendChild(m);
  const layer={el:m,in:m.querySelector('.in'),close(){m.remove();Game.layer=Game.layer.filter(l=>l!==layer);Voice.stop();layer.onClose&&layer.onClose();},refresh:null};
  m.querySelector('.x').onclick=()=>{SND.fx('tap');layer.close();};m.addEventListener('pointerdown',e=>{if(e.target===m)layer.close();});
  Game.layer.push(layer);build(layer);return layer;}

/* ---------- 星球護照 ---------- */
function openPassport(){openSheet(L=>{L.refresh=()=>{const p=Game.p;const all=BODIES;const got=all.filter(b=>p.stamps[b.id]).length;
    const grp=(f,title)=>`<h3>${zy(title)}</h3><div class="pgrid">${all.filter(f).map(b=>{const s=p.stamps[b.id];
      return `<button class="pcell ${s?'got':''}" data-id="${b.id}"><img src="${TEX.thumb(b.id)}" alt=""><span>${zy(b.name)}</span>${s?'<i class="stamp">✔</i>':''}</button>`;}).join('')}</div>`;
    L.in.innerHTML=`<h2>📖 ${zy(p.name+'的星球護照')}</h2><p class="sub">${zy(TXT.stampsGot)}：<b>${got}</b> / ${all.length}　⭐ ${p.stars}</p>${grp(b=>b.scene==='sol'&&b.kind!=='moon','太陽系')}${grp(b=>b.kind==='moon','衛星')}${grp(b=>b.scene==='stars'&&b.kind!=='bh','恆星')}${grp(b=>b.kind==='bh','黑洞')}
      <p class="hint">${zy('點一下星球可以看介紹；飛到星球旁邊就能蓋印章！')}</p>`;
    L.in.querySelectorAll('.pcell').forEach(c=>c.onclick=()=>{SND.fx('tap');L.close();openCard(c.dataset.id);});};L.refresh();},{wide:true});}

/* ---------- 挑戰 ---------- */
function quizPool(L){let pool=QUIZ.filter(q=>L>=q.lv[0]&&L<=q.lv[1]);
  return pool;}
function openQuiz(){openSheet(L=>{let qs,i,score,answered;const N=5;
  const start=()=>{const pool=quizPool(Game.level).sort(()=>Math.random()-0.5);qs=pool.slice(0,N);i=0;score=0;show();};
  const optHTML=o=>o[0]==='@'?`<img src="${TEX.thumb(o.slice(1))}" alt=""><span>${zy(BODY[o.slice(1)].name)}</span>`:`<span>${zy(o)}</span>`;
  const optText=o=>o[0]==='@'?BODY[o.slice(1)].name:o;
  const show=()=>{answered=false;const q=qs[i];const opts=q.opts.map((o,k)=>({o,ok:k===0})).sort(()=>Math.random()-0.5);
    L.in.innerHTML=`<div class="qhead"><span class="qn">${i+1} / ${qs.length}</span><span class="qs">${'⭐'.repeat(score)}</span></div>
      <h2 class="q">${zy(q.q)} <button class="mini" data-act="read">🔊</button></h2>
      <div class="opts ${q.opts[0][0]==='@'?'pics':''}">${opts.map((x,k)=>`<button class="opt" data-k="${k}">${optHTML(x.o)}</button>`).join('')}</div><div class="fb"></div>`;
    const read=()=>Voice.say(q.q+'　'+opts.map(x=>optText(x.o)).join('、'));
    L.in.querySelector('[data-act=read]').onclick=read;if(Game.p.voice)read();
    L.in.querySelectorAll('.opt').forEach(btn=>btn.onclick=()=>{if(answered)return;answered=true;const x=opts[+btn.dataset.k];
      L.in.querySelectorAll('.opt').forEach((b2,k)=>{if(opts[k].ok)b2.classList.add('right');});
      const fb=L.in.querySelector('.fb');
      if(x.ok){score++;SND.fx('right');fb.innerHTML=`<b class="ok">🎉 ${zy(TXT.right)}</b> ${q.why?zy(q.why):''}`;if(Game.p.voice)Voice.say(TXT.right+(q.why?q.why:''));}
      else{btn.classList.add('wrong');SND.fx('wrong');const ans=optText(q.opts[0]);fb.innerHTML=`<b class="no">🤔 ${zy(TXT.wrong)}「${zy(ans)}」</b> ${q.why?zy(q.why):''}`;if(Game.p.voice)Voice.say(TXT.wrong+ans+'。'+(q.why||''));}
      fb.innerHTML+=`<button class="b1 nx">${zy(i+1<qs.length?TXT.next:TXT.done)} ➜</button>`;fb.querySelector('.nx').onclick=()=>{i++;if(i<qs.length)show();else end();};});};
  const end=()=>{const p=Game.p;p.stars+=score;if(score>(p.quiz[Game.level]||0))p.quiz[Game.level]=score;saveSoon();SND.fx('stamp');
    L.in.innerHTML=`<h2>${zy(TXT.done)}</h2><div class="bigstars">${'⭐'.repeat(score)}${'☆'.repeat(qs.length-score)}</div>
      <p class="sub">${zy(`答對 ${score} 題！`)}　${LEVELS[Game.level].icon} ${zy(LEVELS[Game.level].name)}</p><div class="acts"><button class="b1" data-act="again">🔁 ${zy(TXT.again)}</button></div>`;
    if(p.voice)Voice.say(`挑戰完成！答對 ${score} 題！`);L.in.querySelector('[data-act=again]').onclick=start;};
  L.refresh=start;start();});}

/* ---------- 小工具 ---------- */
function openTools(tab='w'){openSheet(L=>{const p=Game.p;
  const draw=()=>{const isW=tab==='w';const v=isW?p.weight:p.age;
    const rows=TOOL_BODIES.map(id=>{const b=BODY[id];const val=isW?v*b.g:v/b.yr;const max=isW?v*2.53:v/0.241;
      const txt=isW?(val<10?val.toFixed(1):Math.round(val)):(val<1?val.toFixed(2):val<10?val.toFixed(1):Math.round(val));
      return `<div class="trow ${id==='earth'?'me':''}"><img src="${TEX.thumb(id)}" alt=""><span class="nm">${zy(b.name)}${isW&&GAS[id]?'<sup>＊</sup>':''}</span>
        <span class="bar"><i style="width:${Math.max(2,val/max*100)}%"></i></span><b>${txt}</b><span class="u">${zy(isW?TXT.kg:TXT.yo)}</span></div>`;}).join('');
    L.in.innerHTML=`<div class="tabs"><button class="${isW?'on':''}" data-t="w">⚖️ ${zy('體重')}</button><button class="${!isW?'on':''}" data-t="a">🎂 ${zy('年齡')}</button></div>
      <h2>${zy(isW?TXT.weight:TXT.age)}</h2>
      <div class="stepper"><span>${zy(isW?'我在地球上是':'我在地球上是')}</span><button data-d="-1">−</button><b>${v}</b><button data-d="1">＋</button><span>${zy(isW?TXT.kg:TXT.yo)}</span></div>
      <div class="tlist">${rows}</div>
      <p class="hint">${isW?zy('＊'+TXT.gasNote)+(Game.level>=2?'　'+zy(`如果能站在太陽上，你會有 ${Math.round(v*28)} 公斤重！`):''):zy(Game.level>=2?'在離太陽越遠的行星，繞一圈越久，所以「一年」越長，你的歲數就越小。':'離太陽越遠，一年越長喔！')}</p>`;
    L.in.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{tab=b.dataset.t;SND.fx('tap');draw();});
    L.in.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{const d=+b.dataset.d;if(isW)p.weight=Math.max(5,Math.min(150,p.weight+d));else p.age=Math.max(1,Math.min(99,p.age+d));SND.fx('tap');saveSoon();draw();});};
  L.refresh=draw;draw();});}

/* ---------- 聲音設定 ---------- */
const SAMPLE='你好！我是銀河探險家的導遊。月亮繞著地球轉，地球繞著太陽轉。';
function openVoiceSet(){Voice.pick();openSheet(L=>{const draw=()=>{const P=Voice.prefs,cur=Voice.voice;const list=Voice.list;
    const ua=navigator.userAgent,iOS=/iPad|iPhone|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1),win=/Windows/.test(ua),edge=/Edg\//.test(ua);
    const tip=iOS?'想要更自然的聲音：到 iPad 的「設定 → 輔助使用 → 朗讀內容 → 聲音 → 中文（臺灣）」，下載「美佳」的增強版或高品質版，再回來這裡選它。（不同 iOS 版本，網頁能用的聲音不太一樣。）'
      :win&&!edge?'在 Windows 上，用 Microsoft Edge 瀏覽器打開遊戲，可以選到很自然的「Natural（自然）」語音。'
      :win?'名字有「Natural」或「Online」的是微軟的自然語音，最像真人（需要網路）。'
      :'名字有「增強」「Enhanced」「Natural」或「Google」的聲音，通常比較自然。';
    L.in.innerHTML=`<h2>🗣️ ${zy('聲音設定')}</h2>
      ${list.length?`<div class="vlist">${list.map((v,i)=>`<div class="vrow ${v===cur?'on':''}"><button class="vpick" data-i="${i}">${v===cur?'✔ ':''}${esc(v.name)}<small>${esc(v.lang)}${i===0?'　⭐ '+zy('推薦'):''}</small></button><button class="vtry round" data-i="${i}" aria-label="試聽">▶</button></div>`).join('')}</div>`
        :`<p class="hint">${zy('這台裝置找不到中文的聲音。')}</p>`}
      <div class="vopt"><span>${zy('說話速度')}</span>${RATES.map(([r,n])=>`<button class="b2 ${P.rate===r?'on':''}" data-rate="${r}">${zy(n)}</button>`).join('')}</div>
      <div class="vopt"><span>${zy('聲音高低')}</span>${PITCHES.map(([r,n])=>`<button class="b2 ${P.pitch===r?'on':''}" data-pitch="${r}">${zy(n)}</button>`).join('')}</div>
      <div class="acts"><button class="b1" data-k="try">🔊 ${zy('試聽')}</button></div>
      <p class="hint">💡 ${zy(tip)}</p>`;
    L.in.querySelectorAll('.vpick').forEach(b=>b.onclick=()=>{const v=list[+b.dataset.i];P.name=v.name;Voice.voice=v;Store.save();SND.fx('tap');Voice.say(SAMPLE);draw();});
    L.in.querySelectorAll('.vtry').forEach(b=>b.onclick=()=>Voice.say(SAMPLE,{voice:list[+b.dataset.i]}));
    L.in.querySelectorAll('[data-rate]').forEach(b=>b.onclick=()=>{P.rate=+b.dataset.rate;Store.save();Voice.say(SAMPLE);draw();});
    L.in.querySelectorAll('[data-pitch]').forEach(b=>b.onclick=()=>{P.pitch=+b.dataset.pitch;Store.save();Voice.say(SAMPLE);draw();});
    L.in.querySelector('[data-k=try]').onclick=()=>Voice.say(SAMPLE);};
  L.refresh=draw;draw();});}

/* ---------- 主選單 ---------- */
function openMenu(){openSheet(L=>{const draw=()=>{const p=Game.p;
    L.in.innerHTML=`<h2>☰ ${zy('選單')}</h2><div class="menu">
      <button data-k="who">${p.avatar} ${zy('換探險家')}</button>
      <button data-k="zy" class="${zyOn()?'on':''}">ㄅ ${zy('注音')}：${zyOn()?'開':'關'}</button>
      <button data-k="voice" class="${p.voice?'on':''}">🔊 ${zy('自動唸出來')}：${p.voice?'開':'關'}</button>
      <button data-k="snd" class="${SND.on?'on':''}">🎵 ${zy('音效')}：${SND.on?'開':'關'}</button>
      <button data-k="vset">🗣️ ${zy('聲音設定')}</button>
      <button data-k="edit">✏️ ${zy('修改探險家')}</button>
      ${window.UPDATE_READY?`<button data-k="upd" class="on">🆕 ${zy('更新到新版本')}</button>`:''}
      </div><p class="hint">版本 ${GAME_VERSION}　${zy('鍵盤：← → 選星球、Z 出發、X 關閉、↑ ↓ 放大縮小、1～4 換難度')}<br>${zy('駕駛艙：方向鍵轉向、Z 加速、X 減速、Enter 起飛、Esc 離開')}</p>`;
    L.in.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{const k=b.dataset.k;SND.fx('tap');
      if(k==='who'){L.close();showTitle();}
      if(k==='zy'){p.zy=!zyOn();saveSoon();refreshAll();draw();}
      if(k==='voice'){p.voice=!p.voice;if(!p.voice)Voice.stop();saveSoon();drawTopBtns();draw();}
      if(k==='snd'){SND.on=!SND.on;draw();}
      if(k==='vset'){L.close();openVoiceSet();}
      if(k==='edit'){L.close();editProfile(p);}
      if(k==='upd')applyUpdate();});};L.refresh=draw;draw();});}

/* ================= 標題畫面、探險家 ================= */
function showTitle(){if(Pilot.on)exitPilot();closeCard();Game.layer.slice().forEach(l=>l.close());const t=$('#title');t.hidden=false;document.body.classList.add('titling');
  const ps=Store.data.profiles;
  t.innerHTML=`<div class="tbox"><h1>🚀 ${zy(TXT.title,true)}</h1><p class="sub">${zy('從幼兒園到小學六年級，一起去探索太陽系和附近的星星！',true)}</p>
    <h3>${zy(TXT.who,true)}</h3><div class="plist">${ps.map(p=>`<button class="pc" data-id="${p.id}"><span class="av">${p.avatar}</span><b>${esc(p.name)}</b><small>${LEVELS[p.level].icon} ${Object.keys(p.stamps).length} 🏅　⭐ ${p.stars}</small></button>`).join('')}
    <button class="pc add" data-id="+"><span class="av">＋</span><b>${zy(TXT.add,true)}</b></button></div>
    <div class="trow2">${window.UPDATE_READY?`<button class="b2 on" data-k="upd">🆕 ${zy('更新到新版本',true)}</button>`:''}</div></div>`;
  t.querySelectorAll('.pc').forEach(b=>b.onclick=()=>{SND.ensure();SND.fx('tap');if(b.dataset.id==='+')return editProfile(null);choose(b.dataset.id);});
  const up=t.querySelector('[data-k=upd]');if(up)up.onclick=()=>applyUpdate();}
function choose(id){const p=Store.data.profiles.find(x=>x.id===id);if(!p)return;Game.p=p;Store.data.cur=id;Store.save();
  $('#title').hidden=true;document.body.classList.remove('titling');drawLevel();refreshAll();toast(`${p.avatar} ${p.name}，出發吧！`);}
function editProfile(p){const isNew=!p;let name=p?p.name:'',av=p?p.avatar:AVATARS[0],lv=p?p.level:0;
  openSheet(L=>{const draw=()=>{L.in.innerHTML=`<h2>${isNew?'🧑‍🚀 '+zy(TXT.add,true):'✏️ '+zy('修改探險家',true)}</h2>
      <label class="fld">${zy('名字',true)}<input id="pname" maxlength="10" value="${esc(name)}" placeholder="例如：小明"></label>
      <div class="avs">${AVATARS.map(a=>`<button class="${a===av?'on':''}" data-a="${a}">${a}</button>`).join('')}</div>
      <div class="lvs">${LEVELS.map((l,i)=>`<button class="${i===lv?'on':''}" data-l="${i}">${l.icon}<br>${zy(l.name,true)}</button>`).join('')}</div>
      <div class="acts"><button class="b1" data-k="ok">✔ ${zy(isNew?TXT.start:'好了',true)}</button>${isNew?'':`<button class="b2 danger" data-k="del">🗑️ ${zy('刪除',true)}</button>`}</div>`;
    const inp=L.in.querySelector('#pname');inp.oninput=()=>{name=inp.value;};
    L.in.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{av=b.dataset.a;draw();});
    L.in.querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>{lv=+b.dataset.l;draw();});
    L.in.querySelector('[data-k=ok]').onclick=()=>{name=(name||'').trim();if(!name){SND.fx('error');inp.focus();return;}
      if(isNew){const np=Store.newProfile(name,av,lv);Store.data.profiles.push(np);Store.save();L.close();choose(np.id);}
      else{p.name=name;p.avatar=av;if(p.level!==lv){p.level=lv;p.zy=null;}saveSoon();L.close();if(Game.p===p){drawLevel();refreshAll();}else showTitle();}};
    const del=L.in.querySelector('[data-k=del]');if(del)del.onclick=()=>{if(!confirm(`確定要刪除「${p.name}」的探險紀錄嗎？`))return;
      Store.data.profiles=Store.data.profiles.filter(x=>x!==p);Store.save();Game.p=null;L.close();showTitle();};};draw();});}

/* ================= 鍵盤、手把 ================= */
function topLayer(){return Game.layer[Game.layer.length-1];}
function focusables(){const l=topLayer();const root=l?l.el:(Game.cardId?$('#card'):null);return root?[...root.querySelectorAll('button:not([disabled])')].filter(b=>b.offsetParent):[];}
function moveFocus(d){const f=focusables();if(!f.length)return false;let i=f.indexOf(document.activeElement);i=i<0?0:(i+d+f.length)%f.length;f[i].focus();return true;}
function act(btn){
  if(!$('#title').hidden){if(btn==='left'||btn==='up')return moveFocusIn($('#title'),-1);if(btn==='right'||btn==='down')return moveFocusIn($('#title'),1);if(btn==='o'&&document.activeElement&&$('#title').contains(document.activeElement))document.activeElement.click();return;}
  const l=topLayer();
  if(l||Game.cardId){if(btn==='x'){if(l)l.close();else closeCard();return;}
    if(btn==='left'||btn==='up')return moveFocus(-1);if(btn==='right'||btn==='down')return moveFocus(1);
    if(btn==='o'){const a=document.activeElement;if(a&&a.tagName==='BUTTON'&&(l?l.el:$('#card')).contains(a))a.click();else moveFocus(1);}return;}
  if(btn==='left')stepSel(-1);if(btn==='right')stepSel(1);if(btn==='up')Space.nudge(0,0.8);if(btn==='down')Space.nudge(0,1.25);
  if(btn==='o')go();if(btn==='x'){if(Space.focus)go(null);}
  if(btn==='menu')openMenu();if(btn==='pass')openPassport();if(btn==='real')toggleReal();}
function moveFocusIn(root,d){const f=[...root.querySelectorAll('button')];if(!f.length)return;let i=f.indexOf(document.activeElement);i=i<0?0:(i+d+f.length)%f.length;f[i].focus();}
const KEYS={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',z:'o',Z:'o',Enter:'o',' ':'o',x:'x',X:'x',Escape:'x',Backspace:'x',m:'menu',M:'menu',p:'pass',P:'pass',r:'real',R:'real'};
addEventListener('keydown',e=>{if(e.target&&e.target.tagName==='INPUT')return;
  if(/^[1-4]$/.test(e.key)&&Game.p&&$('#title').hidden){setLevel(+e.key-1);return;}
  if(Pilot.on&&!topLayer()){if(e.key==='Escape'){exitPilot();return;}if(/^Arrow| $/.test(e.key))e.preventDefault();Pilot.key(e,true);return;}
  const b=KEYS[e.key];if(!b)return;e.preventDefault();if(e.repeat&&b!=='up'&&b!=='down')return;act(b);});
addEventListener('keyup',e=>{if(Pilot.on)Pilot.key(e,false);});
/* PS5 手把（標準對應）：○ = 1、✕ = 0、□ = 2、△ = 3、L1/R1 = 4/5、OPTIONS = 9、十字鍵 = 12～15 */
const PAD={prev:[],cool:0};
function pollPad(dt){if(!navigator.getGamepads)return;let pads;try{pads=navigator.getGamepads();}catch(e){return;}const gp=[...pads].find(p=>p);if(!gp)return;
  if(Pilot.on&&!topLayer()){Pilot.pad(gp);gp.buttons.forEach((b,i)=>{const was=PAD.prev[i];PAD.prev[i]=b.pressed;if(b.pressed&&!was){if(i===1)Pilot.takeoff();if(i===9)exitPilot();
      if(i===4&&Game.p)setLevel(Math.max(0,Game.level-1));if(i===5&&Game.p)setLevel(Math.min(3,Game.level+1));}});return;}
  const map={1:'o',0:'x',2:'real',3:'pass',9:'menu',12:'up',13:'down',14:'left',15:'right'};
  gp.buttons.forEach((b,i)=>{const was=PAD.prev[i];PAD.prev[i]=b.pressed;if(b.pressed&&!was){if(map[i])act(map[i]);if(i===4&&Game.p)setLevel(Math.max(0,Game.level-1));if(i===5&&Game.p)setLevel(Math.min(3,Game.level+1));}});
  const ax=gp.axes[0]||0,ay=gp.axes[1]||0;PAD.cool-=dt;if(Math.abs(ax)>0.6&&PAD.cool<=0&&$('#title').hidden&&!topLayer()){act(ax>0?'right':'left');PAD.cool=0.35;}
  const rx=gp.axes[2]||0,ry=gp.axes[3]||0;if(Math.abs(rx)>0.15)Space.nudge(rx*dt*2,0);if(Math.abs(ry)>0.15)Space.nudge(0,1+ry*dt*1.5);}

function toggleReal(){Space.setReal(!Space.real);SND.fx('tap');$('#note').dataset.closed='';drawNav();drawNote();
  if(Space.real&&Game.p&&Game.p.voice)Voice.say(REAL_NOTE[Space.scene][Game.level]);}

/* ================= 開始 ================= */
function boot(){Store.load();buildLevelBar();
  Space.init($('#cv'),$('#labels'),{labelHTML,onFrame:dt=>{pollPad(dt);const tt=Space.travelT;if(tt!=null){const i=document.querySelector('#trip .tbar i');if(i)i.style.width=(tt*100).toFixed(1)+'%';}if(!$('#title').hidden)Space.nudge(dt*0.05,0);}});
  Space.on('pick',id=>{if(!$('#title').hidden||topLayer())return;if(Pilot.on){Pilot.aim(id);return;}SND.ensure();go(id);});
  Space.on('arrive',onArrive);
  $('#prev').onclick=()=>stepSel(-1);$('#next').onclick=()=>stepSel(1);$('#target').onclick=()=>{SND.ensure();go();};$('#goBtn').onclick=()=>{SND.ensure();go();};
  $('#bScene').onclick=()=>switchScene(Space.scene==='sol'?'stars':'sol');
  $('#bReal').onclick=toggleReal;
  $('#bSpeed').onclick=()=>{Space.setSpeed(Space.speed===1?6:Space.speed===6?0:1);SND.fx('tap');drawNav();};
  $('#bPilot').onclick=()=>{SND.ensure();SND.fx('tap');enterPilot();};
  $('#pExit').onclick=()=>{SND.fx('tap');exitPilot();};
  $('#pWarp').onclick=async()=>{SND.fx('tap');Pilot.stop();await switchScene(Space.scene==='sol'?'stars':'sol');if(document.body.classList.contains('piloting'))Pilot.start();drawPilotBtns();};
  UIHook.onArrive=(id,mode)=>{SND.ensure();openCard(id);onStamp(id);};
  UIHook.onTakeoff=()=>{closeCard();};
  UIHook.onEdge=()=>{toast('🚀 快要飛出太陽系了！');};
  UIHook.onLeave=async(to,h)=>{closeCard();await switchScene(to);if(!Pilot.on)return;Pilot.enter(h);drawPilotBtns();
    const msg=to==='stars'?'離開太陽系了！現在是太陽系外的地圖，可以飛去別的恆星和黑洞。':'回到太陽系了！';toast((to==='stars'?'🌌 ':'☀️ ')+msg);if(Game.p&&Game.p.voice)Voice.say(msg);};
  UIHook.onBelt=()=>{toast('☄️ 正在穿過小行星帶！小心石頭！');onStamp('belt');if(!Game.cardId)openCard('belt');};
  $('#bPass').onclick=()=>{SND.fx('tap');openPassport();};$('#bQuiz').onclick=()=>{SND.fx('tap');openQuiz();};$('#bTools').onclick=()=>{SND.fx('tap');openTools();};
  $('#bMenu').onclick=()=>{SND.fx('tap');openMenu();};$('#who').onclick=()=>{SND.fx('tap');showTitle();};
  $('#bZy').onclick=()=>{const p=Game.p;p.zy=!zyOn();SND.fx('tap');saveSoon();refreshAll();};
  $('#bVoice').onclick=()=>{const p=Game.p;p.voice=!p.voice;if(!p.voice)Voice.stop();SND.fx('tap');saveSoon();drawTopBtns();toast(p.voice?'🔊 會自動唸出來':'🔈 不自動唸');};
  $('#card').addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b){SND.fx('tap');cardAct(b.dataset.act);}});
  $('#note').addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;if(b.dataset.act==='x'){$('#note').dataset.closed=Space.scene+Space.real;drawNote();}else Voice.say(REAL_NOTE[Space.scene][Game.level]);});
  Game.sel=null;drawNav();
  const last=Store.data.profiles.find(p=>p.id===Store.data.cur);showTitle();if(last)setTimeout(()=>{const b=$(`#title .pc[data-id="${last.id}"]`);if(b)b.focus();},50);}
boot();
