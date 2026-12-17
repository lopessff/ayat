{
const $=i=>document.getElementById(i),vov=$('vov'),vbg=$('vbg'),view=$('view'),vx=view.getContext('2d');
const ids=['thr','col','font','tcol','nums','size','y','x','sh','dim','zoom','q','qari','cdim'];
const num=i=>+$(i).value, clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const fmt=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
let bg=null,ov=null,Q=null,words=[],segs=[],open=-1,busy=false,sample=null,saver=null,blob=null;
const mode=()=>$('mtxt').checked?'text':'key';
const say=(id,t)=>{$(id).textContent=t||'';$(id).hidden=!t;if(id==='st')say('hst',t)};
try{const s=JSON.parse(localStorage.getItem('montage')||'{}');for(const i of ids)if(s[i]!=null){const o=$(i).value;$(i).value=s[i];if($(i).value!==String(s[i]))$(i).value=o}}catch{}
const keep=()=>{try{localStorage.setItem('montage',JSON.stringify(Object.fromEntries(ids.map(i=>[i,$(i).value]))))}catch{}};

/* ---------- black removal on the GPU ---------- */
function Keyer(){
  const c=document.createElement('canvas'),g=c.getContext('webgl',{premultipliedAlpha:true,preserveDrawingBuffer:true});
  if(!g)return null;
  const sh=(t,s)=>{const o=g.createShader(t);g.shaderSource(o,s);g.compileShader(o);if(!g.getShaderParameter(o,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(o));g.attachShader(p,o)};
  const p=g.createProgram();
  sh(g.VERTEX_SHADER,'attribute vec2 a;varying vec2 u;void main(){u=vec2(a.x,1.-a.y);gl_Position=vec4(a*2.-1.,0.,1.);}');
  sh(g.FRAGMENT_SHADER,`precision highp float;varying vec2 u;uniform sampler2D s;uniform float lo,sd;uniform vec2 cr,px;uniform vec4 col;
  float A(vec2 p){if(p.y<cr.x||p.y>1.-cr.y||p.x<0.||p.x>1.)return 0.;vec3 c=texture2D(s,p).rgb;return clamp((max(c.r,max(c.g,c.b))-lo)/(1.-lo)*1.12,0.,1.);}
  void main(){float a=A(u),h=0.;vec3 c=texture2D(s,u).rgb;c/=max(max(c.r,max(c.g,c.b)),.004);c=mix(c,col.rgb,col.a);
  if(sd>0.){for(int i=0;i<12;i++){float t=float(i)*2.399963;float r=sqrt((float(i)+.5)/12.);h+=A(u+vec2(cos(t),sin(t))*r*px*7.);}h=clamp(h/12.*2.2,0.,1.)*sd;}
  gl_FragColor=vec4(c*a,a+h*(1.-a));}`);
  g.linkProgram(p);g.useProgram(p);
  g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),g.STATIC_DRAW);
  g.bindAttribLocation(p,0,'a');const l=g.getAttribLocation(p,'a');g.enableVertexAttribArray(l);g.vertexAttribPointer(l,2,g.FLOAT,false,0,0);
  g.bindTexture(g.TEXTURE_2D,g.createTexture());for(const k of[g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,k,g.CLAMP_TO_EDGE);for(const k of[g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,k,g.LINEAR);
  const U=n=>g.getUniformLocation(p,n);
  return (src,w,h)=>{w=Math.round(w);h=Math.round(h);if(c.width!==w||c.height!==h){c.width=w;c.height=h}
    g.viewport(0,0,w,h);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,src);
    const k=$(mode()==='key'?'col':'tcol').value,v=k?[1,3,5].map(i=>parseInt(k.slice(i,i+2),16)/255):[0,0,0];
    g.uniform1f(U('lo'),num('thr'));g.uniform1f(U('sd'),num('sh'));g.uniform2f(U('cr'),num('ct'),num('cb'));g.uniform2f(U('px'),1/540,h?w/h/540:0);g.uniform4f(U('col'),...v,k?1:0);
    g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);g.drawArrays(g.TRIANGLE_STRIP,0,4);return c};
}
let keyPreview=null,keyExport=null;
try{keyPreview=Keyer()}catch(e){console.warn(e)}

/* ---------- Quran text ---------- */
const BAS=()=>Q[0][1][0].split(' '),IST='أَعُوذُ بِٱللَّهِ مِنَ ٱلشَّيۡطَٰنِ ٱلرَّجِيمِ'.split(' ');
const AD=n=>String(n).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);
function surahWords(s){const o=[];Q[s][1].forEach((v,i)=>{const w=v.split(' ');w.forEach((x,k)=>o.push({w:x,v:i+1,e:k===w.length-1}))});return o}
// Amiri stores open tanween at other code points than the Madinah encoding
const enc=(t,f)=>f==='Hafs'?t:t.replace(/\u065e/g,'\u08f1').replace(/\u0657/g,'\u08f0').replace(/\u0656/g,'\u08f2');
function tokens(s){if(s.k==='b')return BAS();if(s.k==='i')return IST.slice();if(s.k==='n'||s.k==='o')return[];
  return words.slice(s.a,s.b).map(o=>o.w+(o.e&&$('nums').value?' '+($('font').value==='Hafs'?'':'\u06dd')+AD(o.v):''))}
// bare letters, so spelling styles of the same word compare equal
const bare=t=>t.replace(/وٰ/g,'').replace(/ىٰ(?=[\u0621-\u064a])/g,'').replace(/[^\u0621-\u063a\u0641-\u064a\u0671 ]/g,'').replace(/[اأإآٱء]/g,'').replace(/[ىئ]/g,'ي').replace(/ؤ/g,'و').replace(/ة/g,'ه').replace(/ +/g,' ').trim();

// break words into balanced lines that fit a box
function fit(x,tk,f,fs,max,maxH){
  const wrap=m=>{const r=[];let l='';for(const t of tk){const z=l?l+' '+t:t;if(l&&x.measureText(z).width>m){r.push(l);l=t}else l=z}if(l)r.push(l);return r};let lines=[];
  for(let n=0;n<24;n++){x.font=`${fs}px ${f}`;lines=wrap(max);if(lines.length*fs*1.85<maxH&&lines.every(l=>x.measureText(l).width<=max*1.08))break;fs*=.92}
  if(lines.length>1){let lo=0,hi=max;for(let i=0;i<9;i++){const m=(lo+hi)/2,r=wrap(m);if(r.length<=lines.length&&r.every(l=>x.measureText(l).width<=m+1))hi=m;else lo=m}lines=wrap(hi)}
  return{fs,lines}}
let tc={};
function textLayer(s,W,H){
  const base=Math.min(W,Math.sqrt(W*H)*.75),f=$('font').value,tk=tokens(s).map(t=>enc(t,f)),key=[W,H,f,$('tcol').value,num('size'),num('sh'),tk.join(' ')].join('|');
  if(tc[W]?.key===key)return tc[W].c;
  const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.direction='rtl';x.textAlign='center';x.textBaseline='middle';
  const {fs,lines}=fit(x,tk,f,base*.088*num('size')*(f==='Hafs'?1.08:1),W*.86,H*.8);
  const lh=fs*1.85,dark=$('tcol').value==='#000000';x.fillStyle=$('tcol').value;
  lines.forEach((l,i)=>{const y=H/2+(i-(lines.length-1)/2)*lh;if(num('sh')){x.shadowColor=(dark?'rgba(255,255,255,':'rgba(0,0,0,')+num('sh')+')';x.shadowBlur=base*.022;x.fillText(l,W/2,y)}x.shadowColor='transparent';x.fillText(l,W/2,y)});
  tc[W]={key,c};return c;
}

/* ---------- one frame ---------- */
function cover(x,src,sw,sh,W,H,z=1){const k=Math.max(W/sw,H/sh)*z;x.drawImage(src,(W-sw*k)/2,(H-sh*k)/2,sw*k,sh*k)}
function demo(x,W,H){ // dusk hills until a scene is chosen
  let g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'#123a5c');g.addColorStop(.45,'#7d5f8c');g.addColorStop(.68,'#f09a7a');x.fillStyle=g;x.fillRect(0,0,W,H);
  x.fillStyle='#ffe9c9';x.beginPath();x.arc(W*.7,H*.6,W*.075,0,7);x.fill();
  [['#a9677f',.62,.05],['#6a4769',.7,.06],['#38304f',.79,.05],['#171b33',.89,.04]].forEach(([c,y,a],i)=>{x.fillStyle=c;x.beginPath();x.moveTo(0,H);for(let p=0;p<=40;p++)x.lineTo(W*p/40,H*(y+a*Math.sin(p/40*(4+i)+i*2.1)+a*.35*Math.sin(p/40*13+i)));x.lineTo(W,H);x.fill()})}
const place=(os,W,H)=>{const kw=W/os.w,kh=H/os.h,k=(Math.abs(kw/kh-1)<.02?Math.min(kw,kh):Math.min(kw,Math.sqrt(kw*kh)))*num('size');return{w:os.w*k,h:os.h*k}};
function compose(x,W,H,t,bs,os,key){
  x.globalAlpha=1;x.fillStyle='#000';x.fillRect(0,0,W,H);
  const a=num('tin'),b=num('tout');
  if(bs)cover(x,bs.src,bs.w,bs.h,W,H,bg?.img&&$('zoom').value?1+.12*clamp((t-a)/Math.max(b-a,1),0,1):1);else demo(x,W,H);
  if(num('dim')){x.fillStyle=`rgba(0,0,0,${num('dim')})`;x.fillRect(0,0,W,H)}
  const dy=num('y')*H,dx=num('x')*W;
  if(mode()==='key'){
    if(os){const{w,h}=place(os,W,H);
      if(key)x.drawImage(key(os.src,Math.min(os.w,w),Math.min(os.h,h)),(W-w)/2+dx,(H-h)/2+dy,w,h);
      else{x.globalCompositeOperation='screen';x.drawImage(os.src,(W-w)/2+dx,(H-h)/2+dy,w,h);x.globalCompositeOperation='source-over'}}
    else if(!ov&&Q)x.drawImage(textLayer({k:'b'},W,H),dx,dy);
  }else if(Q){const s=segs.find(s=>t>=s.t0&&t<s.t1);
    if(s?.k==='o'){if(os&&key){const{w,h}=place(os,W,H);x.drawImage(key(os.src,Math.min(os.w,w),Math.min(os.h,h)),(W-w)/2+dx,(H-h)/2+dy,w,h)}}
    else if(s){const d=Math.min(.3,(s.t1-s.t0)/3);x.globalAlpha=clamp(Math.min((t-s.t0)/d,(s.t1-t)/d),0,1);if(tokens(s).length)x.drawImage(textLayer(s,W,H),dx,dy);x.globalAlpha=1}
    else if(!segs.length&&!ov)x.drawImage(textLayer({k:'b'},W,H),dx,dy)}
  names(x,W,H,dx,dy);
}
const live=v=>v.readyState>=2&&v.videoWidth?{src:v,w:v.videoWidth,h:v.videoHeight}:null;
const bgLive=()=>!bg?null:bg.img?{src:bg.img,w:bg.img.width,h:bg.img.height}:live(vbg);
let dirty=true,M=null;
/* ---------- surah and reader names under the verse ---------- */
const lab={su:{x:0,y:0,s:1},qa:{x:0,y:0,s:1}},box={};
try{const l=JSON.parse(localStorage.getItem('montage-names')||'{}');for(const k of['su','qa'])if(l[k])Object.assign(lab[k],{x:+l[k].x||0,y:+l[k].y||0,s:+l[k].s||1});for(const k of['lsu','lqa'])if(k in l)$(k).checked=!!l[k]}catch{}
const keepNames=()=>{try{localStorage.setItem('montage-names',JSON.stringify({...lab,lsu:$('lsu').checked,lqa:$('lqa').checked}))}catch{}};
const readerName=()=>{const q=$('qari').value.trim();return!q?'':/^(القارئ|الشيخ)\s/.test(q)?q:'القارئ '+q};
const readerTag=()=>tagOf($('qari').value.trim().replace(/^(القارئ|الشيخ)\s+/,''));
let tall={};
function halfText(W,H){if(mode()==='key')return ov?(ov.ext||.08)*place({w:vov.videoWidth||9,h:vov.videoHeight||16},W,H).h/H:.08;
  const f=$('font').value,key=[W,H,f,num('size'),segs.map(s=>s.k+s.a+'-'+s.b).join()].join('|');if(tall.key!==key){const x=document.createElement('canvas').getContext('2d'),base=Math.min(W,Math.sqrt(W*H)*.75);let m=0;
    for(const s of segs.length?segs:[{k:'b'}]){const tk=tokens(s).map(t=>enc(t,f));if(tk.length){const r=fit(x,tk,f,base*.088*num('size')*(f==='Hafs'?1.08:1),W*.86,H*.8);m=Math.max(m,r.lines.length*r.fs*1.85)}else if(s.k==='o'&&ov)m=Math.max(m,2*(ov.ext||.08)*place({w:vov.videoWidth,h:vov.videoHeight},W,H).h)}tall={key,v:m/2/H||.08}}return tall.v}
function names(x,W,H,dx,dy){delete box.su;delete box.qa;const L=[];if(M&&Q&&$('lsu').checked)L.push(['su','سورة '+sname(),.064]);if(readerName()&&$('lqa').checked)L.push(['qa',readerName(),.046]);if(!L.length)return;
  const base=Math.min(W,Math.sqrt(W*H)*.75),col=mode()==='key'?$('col').value||'#ffffff':$('tcol').value;let y=H/2+dy+halfText(W,H)*H+base*.02;
  x.save();x.direction='rtl';x.textAlign='center';x.textBaseline='middle';x.fillStyle=col;
  const room=L.reduce((a,[k,,z])=>a+base*z*lab[k].s*1.75,0);y=Math.max(0,Math.min(y,H-room-H*.02));
  for(const[k,t,z]of L){const l=lab[k];let fs=base*z*l.s;x.font=`${fs}px AmiriB`;const w0=x.measureText(t).width;if(w0>W*.94){fs*=W*.94/w0;x.font=`${fs}px AmiriB`}const w=x.measureText(t).width,X=W/2+dx+l.x*W,Y=y+fs*.87+l.y*H;
    if(num('sh')){x.shadowColor=`rgba(${col==='#000000'?'255,255,255':'0,0,0'},${num('sh')})`;x.shadowBlur=base*.02}x.fillText(t,X,Y);x.shadowColor='transparent';x.fillText(t,X,Y);box[k]=[(X-w/2)/W,(Y-fs*.85)/H,(X+w/2)/W,(Y+fs*.85)/H];y+=fs*1.75}x.restore()}
// how far below the middle the original writing reaches, so the names never cover it
async function extent(){const o=ov;if(!o?.video)return;const N=10,w=90,h=Math.round(w*vov.videoHeight/vov.videoWidth),c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true}),b=[];
  for await(const f of framesAt(o.file,[...Array(N)].map((_,i)=>o.dur*(i+.5)/N),{width:w,height:h,fit:'fill'})){if(!f)continue;x.drawImage(f.src,0,0,w,h);const d=x.getImageData(0,0,w,h).data;let m=-1;for(let y=0;y<h*(1-num('cb'));y++){let n=0;for(let i=0;i<w;i++)if(d[(y*w+i)*4]>90)n++;if(n>1)m=y}if(m>h/2)b.push((m+2)/h-.5)}
  b.sort((p,q)=>p-q);o.ext=Math.max(.04,b[Math.floor(b.length*.8)]||.08);if(o.ext>.4)o.ext=.15;redraw()}
/* ---------- move and resize the writing on the preview ---------- */
const pts=new Map();let grab=null;
const target=()=>document.querySelector('#tg input:checked').value,setTarget=k=>{const e=$('tg-'+k);if(!e.checked)e.checked=true};
const pos=(k,v)=>{if(k==='ay'){if(v){$('x').value=v[0];$('y').value=v[1]}return[num('x'),num('y')]}if(v){lab[k].x=v[0];lab[k].y=v[1]}return[lab[k].x,lab[k].y]},scale=(k,v)=>{if(k==='ay'){if(v)$('size').value=v;return num('size')}if(v)lab[k].s=clamp(v,.4,3);return lab[k].s};
const start=()=>{const p=[...pts.values()];const k=target(),o=pos(k);grab={k,x:o[0],y:o[1],s:scale(k),p:p.map(q=>[...q]),d:p[1]?Math.hypot(p[0][0]-p[1][0],p[0][1]-p[1][1]):0}};
view.onpointerdown=e=>{if(busy)return;e.preventDefault();view.setPointerCapture(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY]);if(pts.size===1){const r=view.getBoundingClientRect(),px=(e.clientX-r.left)/r.width,py=(e.clientY-r.top)/r.height,hit=['su','qa'].find(k=>box[k]&&px>box[k][0]-.03&&px<box[k][2]+.03&&py>box[k][1]-.01&&py<box[k][3]+.01);setTarget(hit||'ay')}start();
  if(mode()==='text'&&segs.length&&vov.paused){const t=vov.currentTime;if(!segs.some(s=>t>=s.t0+.3&&t<=s.t1-.3)){const s=segs.reduce((a,b)=>Math.abs(b.t0-t)<Math.abs(a.t0-t)?b:a);goto((s.t0+s.t1)/2)}}redraw()};
view.onpointermove=e=>{if(!pts.has(e.pointerId)||!grab)return;pts.set(e.pointerId,[e.clientX,e.clientY]);const p=[...pts.values()],r=view.getBoundingClientRect(),snap=v=>Math.abs(v)<.015?0:clamp(v,-.5,.5);
  const m=k=>p.reduce((a,q,i)=>a+q[k]-grab.p[i][k],0)/p.length;pos(grab.k,[snap(grab.x+m(0)/r.width),snap(grab.y+m(1)/r.height)]);
  if(p[1]&&grab.d)scale(grab.k,grab.s*Math.hypot(p[0][0]-p[1][0],p[0][1]-p[1][1])/grab.d);redraw()};
view.onpointerup=view.onpointercancel=e=>{if(!pts.delete(e.pointerId))return;if(pts.size)start();else{grab=null;keep();keepNames()}redraw()};
$('mid').onclick=()=>{$('x').value=$('y').value=0;for(const k of['su','qa'])lab[k].x=lab[k].y=0;keep();keepNames();redraw()};
$('lsu').onchange=$('lqa').onchange=()=>{keepNames();redraw()};
/* ---------- the scene decides the size of the video ---------- */
const scene=()=>!bg||$('stok').checked?[1080,1920]:bg.img?[bg.img.width,bg.img.height]:[vbg.videoWidth,vbg.videoHeight];
function outSize(){const[w,h]=scene(),k=$('q').value==='small'?Math.min(1,720/Math.min(w,h)):1,e=v=>Math.max(2,Math.round(v*k/2)*2);return[e(w),e(h)]}
function shape(){const[w,h]=scene(),k=960/Math.max(w,h);view.width=Math.round(w*k);view.height=Math.round(h*k);tc={};const[a,b]=outSize();$('dims').textContent=$('stok').checked?`الفيديو يخرج ${a} في ${b} بكسل. المشهد يملأ الشاشة، وما زاد على الجوانب يُقص.`:bg?`الفيديو يخرج ${a} في ${b} بكسل، مثل المشهد.`:'اختر المشهد ليظهر حجم الفيديو.';redraw()}
$('q').addEventListener('change',shape);$('sscene').onchange=$('stok').onchange=shape;
// the writing's left and right edges as fractions of the frame, measured with no sideways shift
function inkSpan(){const W=view.width,H=view.height,key=mode()==='key',c=document.createElement('canvas');let lo=1,hi=0;
  const scan=d=>{for(let y=0;y<H;y+=2)for(let i=0;i<W;i++)if(d[(y*W+i)*4+3]>140){lo=Math.min(lo,i/W);hi=Math.max(hi,(i+1)/W)}};
  if(key&&ov){const o=live(vov);if(!o||!keyPreview)return null;const s=$('sh').value;$('sh').value=0;const p=place(o,W,H);c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(keyPreview(o.src,Math.min(o.w,p.w),Math.min(o.h,p.h)),(W-p.w)/2,(H-p.h)/2,p.w,p.h);$('sh').value=s;scan(x.getImageData(0,0,W,H).data)}
  else{const L=segs.length?segs:[{k:'b'}];for(const s of L)if(tokens(s).length){const t=textLayer(s,W,H);c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(t,0,0);scan(x.getImageData(0,0,W,H).data)}}
  return hi>lo?[lo,hi]:null}
const M0=.05,hint=t=>{$('hint').textContent=t||''};
$('vp').onclick=e=>{const b=e.target.closest('button');if(!b||busy||!Q)return;hint();const tk=target();
  if(tk!=='ay'){if(!box[tk])return hint(tk==='su'?'اختر السورة وفعّل إظهار اسمها أولاً.':'اكتب اسم القارئ وفعّل إظهاره أولاً.');if(b.dataset.s)scale(tk,lab[tk].s+.08*b.dataset.s);else{const a=+b.dataset.a,w=box[tk][2]-box[tk][0];lab[tk].x=(a?a*Math.max(0,.5-M0-w/2):0)-num('x')}keepNames();return redraw()}
  if(b.dataset.s)$('size').value=num('size')+.06*b.dataset.s;
  else{const a=+b.dataset.a,s=inkSpan();if(!a)$('x').value=s?.5-(s[0]+s[1])/2:0;
    else if(!s)hint('شغّل المقطع حتى تظهر الكتابة، ثم اختر الجهة.');else if(s[1]-s[0]>1-2*M0-.03){hint('الكتابة تملأ العرض. صغّرها ثم اختر الجهة.');$('x').value=.5-(s[0]+s[1])/2}
    else $('x').value=a>0?1-M0-s[1]:M0-s[0]}keep();redraw()};
function tick(){requestAnimationFrame(tick);if(busy)return;
  const on=ov&&!vov.paused;
  if(on){if(vov.currentTime>=num('tout')-.03||vov.ended){vov.currentTime=num('tin');if(vov.ended)vov.play()}
    if(bg&&!bg.img&&vbg.paused)vbg.play().catch(()=>{});
    $('seek').value=vov.currentTime;$('clock').textContent=fmt(vov.currentTime);
    const i=segs.findIndex(s=>vov.currentTime>=s.t0&&vov.currentTime<s.t1);[...$('segs').children].forEach((l,k)=>l.classList.toggle('cur',k===i))}
  if(on||dirty){dirty=false;compose(vx,view.width,view.height,ov?vov.currentTime:0,bgLive(),ov?live(vov):null,keyPreview);
    if(pts.size&&grab?.k==='ay'){vx.fillStyle='#ff6b81';if(!num('x'))vx.fillRect(view.width/2-1,0,2,view.height);if(!num('y'))vx.fillRect(0,view.height/2-1,view.width,2)}}}
const redraw=()=>{dirty=true};
for(const v of[vov,vbg])for(const e of['seeked','loadeddata'])v.addEventListener(e,()=>{redraw();setTimeout(redraw,120)});
const pause=()=>{vov.pause();vbg.pause();$('play').textContent='تشغيل'};
$('play').onclick=()=>{if(!vov.paused)return pause();if(vov.currentTime<num('tin')||vov.currentTime>=num('tout')-.1)vov.currentTime=num('tin');vov.play().then(()=>$('play').textContent='إيقاف').catch(()=>say('ferr','المتصفح لم يستطع تشغيل مقطع التلاوة.'))};
const goto=t=>{vov.currentTime=t;$('seek').value=t;$('clock').textContent=fmt(t);if(bg&&!bg.img&&vbg.duration)vbg.currentTime=Math.max(0,t-num('tin'))%vbg.duration;redraw()};
$('seek').oninput=()=>goto(num('seek'));
for(const i of[...ids,'ct','cb'])$(i).addEventListener('input',()=>{keep();redraw();if(i==='nums'||i==='font')draw()});
for(const i of['tin','tout'])$(i).addEventListener('input',()=>{if(num('tout')-num('tin')<1)$(i).value=i==='tin'?num('tout')-1:num('tin')+1;goto(i==='tin'?num('tin'):Math.max(num('tin'),num('tout')-.1))});
function setMode(){const t=mode()==='text';$('pkey').hidden=t;$('ptxt').hidden=!t;$('hai').hidden=t;$('tl').hidden=!t;redraw()}
$('mkey').onchange=$('mtxt').onchange=setMode;setMode();

/* ---------- files ---------- */
const ready=()=>{$('exp').disabled=!(bg&&ov);$('play').disabled=$('seek').disabled=!ov;$('ai').disabled=$('hai').disabled=!ov?.video;$('dist').disabled=!ov||!Q};
const load=(v,f)=>new Promise((ok,no)=>{if(v.src)URL.revokeObjectURL(v.src);v.onloadedmetadata=()=>ok();v.onerror=()=>no(Error('media'));v.src=URL.createObjectURL(f);v.load()});
$('fbg').onchange=async e=>{const f=e.target.files[0];if(!f)return;say('ferr','');
  try{if(f.type.startsWith('image/')){const u=URL.createObjectURL(f),i=new Image();i.src=u;await i.decode();const k=Math.min(1,2400/Math.max(i.naturalWidth,i.naturalHeight)),c=document.createElement('canvas');c.width=i.naturalWidth*k;c.height=i.naturalHeight*k;c.getContext('2d').drawImage(i,0,0,c.width,c.height);URL.revokeObjectURL(u);vbg.pause();bg={img:c}}
    else{await load(vbg,f);bg={file:f,dur:vbg.duration};vbg.currentTime=.01}
    $('nbg').textContent=f.name;$('lbg').classList.add('on');$('rzoom').hidden=!bg.img;$('rct').hidden=!!bg.img;if(!bg.img){$('cvt').max=bg.dur;$('cvt').value=0}snapshot()}
  catch{say('ferr','لم أستطع فتح ملف المشهد. جرّب صورة JPG أو فيديو MP4.')}ready();shape()};
$('fov').onchange=async e=>{const f=e.target.files[0];if(!f)return;say('ferr','');pause();
  try{await load(vov,f);const d=vov.duration;ov={file:f,dur:d,video:vov.videoWidth>0,cuts:null};segs=[];draw();
    for(const i of['seek','tin','tout']){$(i).max=d;$(i).disabled=false}$('tin').value=0;$('tout').value=d;if(num('tout')<d-.06)$('tout').value=d;goto(Math.min(1.5,d/2));if(ov.video)setTimeout(()=>extent().catch(()=>{}),300);
    $('nov').textContent=f.name+'، '+fmt(d);$('lov').classList.add('on');if(!ov.video){$('mtxt').checked=true;setMode()}}
  catch{ov=null;say('ferr','لم أستطع فتح مقطع التلاوة. جرّب ملف MP4.')}ready();redraw()};

/* ---------- reading frames: decoder first, seeking as a fallback ---------- */
async function* framesAt(file,times,o){
  let tr=null,inp=null;
  try{inp=new MB.Input({source:new MB.BlobSource(file),formats:MB.ALL_FORMATS});tr=await inp.getPrimaryVideoTrack();if(tr&&!(await tr.canDecode()))tr=null}catch{tr=null}
  if(tr){const f0=Math.max(0,await tr.getFirstTimestamp()),s=new MB.CanvasSink(tr,{...o,poolSize:3});let last=null;
    for await(const r of s.canvasesAtTimestamps(times.map(t=>Math.max(t,f0)))){if(r)last={src:r.canvas,w:r.canvas.width,h:r.canvas.height};yield last}
    inp.dispose?.();return}
  const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';$('vov').parentNode.append(v);
  try{await load(v,file);const c=document.createElement('canvas'),k=v.videoHeight/v.videoWidth;c.width=o.width||v.videoWidth;c.height=o.height||Math.round(c.width*k);const x=c.getContext('2d',{willReadFrequently:true});
    for(const t of times){await new Promise(r=>{let d=0;const z=()=>{if(!d){d=1;r()}};v.onseeked=z;setTimeout(z,1500);v.currentTime=Math.min(t+.001,v.duration-.01)});cover(x,v,v.videoWidth,v.videoHeight,c.width,c.height);yield{src:c,w:c.width,h:c.height}}}
  finally{URL.revokeObjectURL(v.src);v.remove()}
}

/* ---------- find when the writing changes ---------- */
async function cuts(){
  const id=[num('tin'),num('tout'),num('ct'),num('cb')].join();if(ov.cuts?.id===id)return ov.cuts.list;
  const a=num('tin'),b=num('tout'),FPS=5,times=[];for(let t=a;t<b-.05;t+=1/FPS)times.push(t);
  const w=108,h=Math.round(w*vov.videoHeight/vov.videoWidth),c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true}),F=[];
  for await(const f of framesAt(ov.file,times,{width:w*2,height:h*2,fit:'fill'})){const m=new Uint8Array(w*h);if(f){x.drawImage(f.src,0,0,w,h);const d=x.getImageData(0,0,w,h).data,y0=num('ct')*h,y1=h-num('cb')*h;for(let i=0;i<m.length;i++){const y=i/w|0;if(y>=y0&&y<y1){const l=Math.max(d[i*4],d[i*4+1],d[i*4+2]);m[i]=l<45?0:l}}}
    F.push(m);if(F.length%10===0)say('st',`نقرأ توقيت الكتابة… ${Math.round(F.length/times.length*100)}٪`)}
  const sum=m=>{let s=0;for(const v of m)s+=v;return s};let E=F.map(sum);const tot=Math.max(...E);
  if(F.length>=15){ // drop what never changes, such as a fixed name
    const st=new Uint8Array(w*h),col=[];for(let i=0;i<st.length;i++){col.length=0;for(const f of F)col.push(f[i]);col.sort((p,q)=>p-q);st[i]=col[col.length>>2]}
    const G=F.map(f=>f.map((v,i)=>v>st[i]+30?v:0)),E2=G.map(sum);if(Math.max(...E2)>tot*.25){G.forEach((g,i)=>F[i]=g);E=E2}}
  const cos=(p,q)=>{let d=0,m=0,n=0;for(let i=0;i<p.length;i++){d+=p[i]*q[i];m+=p[i]*p[i];n+=q[i]*q[i]}return d/Math.sqrt(m*n||1)};
  const top=[...E].sort((p,q)=>p-q)[Math.floor(E.length*.95)]||0,thr=top*.12,L=[];let s=null;
  F.forEach((f,i)=>{if(E[i]<=thr||!top){if(s){s.i1=i;L.push(s);s=null}return}
    if(s&&cos(f,s.ref)<.6){s.i1=i;L.push(s);s=null}
    if(!s)s={i0:i,ref:f,r:i};else if(E[i]>E[s.r]){s.ref=f;s.r=i}});
  if(s){s.i1=F.length;L.push(s)}
  const list=L.filter(s=>s.i1-s.i0>=2).map(s=>{let x0=w,x1=0,y0=h,y1=0;s.ref.forEach((v,i)=>{if(v>90){const X=i%w,Y=i/w|0;x0=Math.min(x0,X);x1=Math.max(x1,X);y0=Math.min(y0,Y);y1=Math.max(y1,Y)}});
    if(x1<x0){x0=0;x1=w-1;y0=0;y1=h-1}
    return{t0:Math.max(a,times[s.i0]-.1),t1:Math.min(b,s.i1<times.length?times[s.i1]:b),at:times[s.r],ink:E[s.r],box:[Math.max(0,x0-4)/w,Math.max(0,y0-5)/h,Math.min(w,x1+5)/w,Math.min(h,y1+6)/h]}});
  list.forEach((s,i)=>{const n=list[i+1];if(n&&s.t1>n.t0)s.t1=n.t0});
  let k=0;const tw=Math.min(720,vov.videoWidth);
  if(list.length)for await(const f of framesAt(ov.file,list.map(s=>s.at),{width:tw,height:Math.round(tw*vov.videoHeight/vov.videoWidth),fit:'fill'})){const s=list[k++],[p,q,r,z]=s.box,t=document.createElement('canvas');t.width=Math.max(2,(r-p)*f.w);t.height=Math.max(2,(z-q)*f.h);t.getContext('2d').drawImage(f.src,p*f.w,q*f.h,t.width,t.height,0,0,t.width,t.height);s.th=t}
  ov.cuts={id,list};return list;
}

/* ---------- segments ---------- */
const mk=(c,k,a,b)=>({t0:c.t0,t1:c.t1,th:c.th,k,a,b});
function pick(s,from,to){$('sura').value=s;const n=Q[s][1].length;$('from').max=$('to').max=n;$('from').value=clamp(from,1,n);$('to').value=clamp(to,num('from'),n);words=surahWords(s);if(Q.up)meta(s,num('from'),num('to'))}
async function distribute(){
  const s=num('sura'),n=Q[s][1].length,f=clamp(num('from')|0,1,n),t=clamp(num('to')|0,f,n);pick(s,f,t);
  const a=words.findIndex(w=>w.v===f),b=words.findLastIndex(w=>w.v===t)+1,W=words.slice(a,b).map(w=>Math.max(1,bare(w.w).length)),tot=W.reduce((p,q)=>p+q,0);
  if(ov.video)return recognise({s,a,b});
  const A=num('tin'),B=num('tout'),m=Math.max(1,Math.round((b-a)/5)),C=[...Array(m)].map((_,i)=>({t0:A+(B-A)*i/m,t1:A+(B-A)*(i+1)/m,ink:1}));
  const ink=C.reduce((p,c)=>p+c.ink,0);let i=a,acc=0,goal=0;
  segs=C.map((c,k)=>{const p=i;goal+=c.ink/ink*tot;while(i<b&&(k===C.length-1||acc+W[i-a]/2<goal)){acc+=W[i-a];i++}
    if(k<C.length-1)for(const d of[0,-1,1]){const j=i+d;if(j>p&&j<b&&words[j-1].e){while(i>j)acc-=W[--i-a];while(i<j){acc+=W[i-a];i++}break}}
    return mk(c,i>p?'q':'n',p,i)});
  open=-1;draw();
}
const run=async(b,f)=>{if(busy)return;pause();busy=true;b.disabled=true;say('st','لحظة…');try{await f();say('st','')}catch(e){console.error(e);say('st',e.ar||'حدث خطأ أثناء قراءة المقطع. حاول مرة أخرى.')}busy=false;ready();redraw()};
$('dist').onclick=()=>run($('dist'),distribute);

/* ---------- place rough readings of the captions in the Mushaf ---------- */
// dotless letter shapes: text readers often confuse the dots
const RASM={ب:'ب',ت:'ب',ث:'ب',ن:'ب',ي:'ب',ج:'ح',ح:'ح',خ:'ح',د:'د',ذ:'د',ر:'ر',ز:'ر',س:'س',ش:'س',ص:'ص',ض:'ص',ط:'ط',ظ:'ط',ع:'ع',غ:'ع',ف:'ف',ق:'ف',ه:'ه'};
const letters=t=>bare(t).replace(/ /g,''),rasm=z=>[...z].map(c=>RASM[c]||c).join('');
let INDEX=null;
function index(Q){if(INDEX)return INDEX;const S=Q.map(s=>{const w=s[1].flatMap(v=>v.split(' ')),L=w.map(letters);let z='';const at=[];L.forEach((l,i)=>{for(const c of l){z+=c;at.push(i)}});return{L,z:rasm(z),at}});
  const G=new Map();S.forEach((s,k)=>{for(let j=0;j+4<=s.z.length;j++){const g=s.z.substr(j,4);let a=G.get(g);if(!a)G.set(g,a=[]);a.push(k*65536+j)}});return INDEX={S,G}}
// letters match fully, letters of the same shape cost a little
const sub=(a,b)=>a===b?0:RASM[a]&&RASM[a]===RASM[b]?.35:1;
// T: for each caption, several rough readings
function matchCaptions(T,Q){const {S,G}=index(Q),Z=T.map(t=>[].concat(t).map(letters)),R=Math.max(...Z.map(z=>z.length));
  const V=new Map();let len=0;for(let r=0;r<R;r++){const all=rasm(Z.map(z=>z[r]||'').join(''));len=Math.max(len,all.length);for(let i=0;i+4<=all.length;i++){const a=G.get(all.substr(i,4));if(!a||a.length>900)continue;const w=1/Math.sqrt(a.length);for(const p of a){const k=p>>>16,j=p&65535,d=Math.floor((j-i+4000)/40);for(const e of[d,d+1]){const key=k*4096+e;V.set(key,(V.get(key)||0)+w)}}}}
  if(len<5)return null;
  const C=[...V].sort((a,b)=>b[1]-a[1]).slice(0,14),res=[],seen=new Set();
  for(const[key]of C){const k=Math.floor(key/4096),j0=(key%4096)*40-4040,s=S[k],pad=40;
    const lo=s.at[Math.max(0,Math.min(s.at.length-1,j0-pad))],hi=s.at[Math.max(0,Math.min(s.at.length-1,Math.ceil(j0+80+len*1.35+pad)))]+1,id=k+':'+lo+':'+hi;if(seen.has(id))continue;seen.add(id);
    const r=path(Z,s.L,lo,hi);if(r)res.push({...r,s:k,lo,hi,Z,L:s.L})}
  res.sort((a,b)=>a.cost-b.cost);const out=[];for(const r of res){if(!out.some(o=>o.s===r.s&&Math.abs(o.segs[0].a-r.segs[0].a)<4))out.push(r);if(out.length===3)break}
  return out}
function path(Z,L,lo,hi,est){const N=hi-lo;if(N<1)return null;let prev=null;const back=[];
  for(let q=0;q<Z.length;q++){const ts=Z[q],M=Math.max(...ts.map(t=>t.length)),cur=new Float64Array(N+1).fill(1e9),bk=new Array(N+1);
    // cheapest way to arrive at each starting word
    const arr=new Float64Array(N),from=new Int32Array(N).fill(-1);
    for(let a=0;a<N;a++){if(!prev){arr[a]=0;continue}let b0=1e9,f=-1;for(let e=1;e<=N;e++){if(prev[e]>=1e9)continue;let g=0;if(a>e)for(let x=e;x<a;x++)g+=1.6+L[lo+x].length*.8;else if(a<e)g=4+Math.min(4,(e-a)*.4);const c=prev[e]+g;if(c<b0){b0=c;f=e}}arr[a]=b0;from[a]=f}
    const lim=Math.max(14,M*1.9+6);
    for(let a=0;a<N;a++){if(arr[a]>=1e9)continue;const rows=ts.map(t=>{const r=new Float64Array(t.length+1);for(let i=1;i<r.length;i++)r[i]=i*.8;return r});let n=0;
      for(let e=a;e<N&&n<lim;e++){for(const c of L[lo+e]){n++;for(let v=0;v<ts.length;v++){const t=ts[v],row=rows[v],m=t.length;let d=row[0];row[0]=n;for(let i=1;i<=m;i++){const o=row[i];row[i]=Math.min(o+1,row[i-1]+.8,d+sub(t[i-1],c));d=o}}}
        let c1=1e9,c2=1e9;for(let v=0;v<rows.length;v++){const z=rows[v][ts[v].length];if(z<c1){c2=c1;c1=z}else if(z<c2)c2=z}if(c2>=1e9)c2=c1;const own=c1*.75+c2*.25+(est?est(q,lo+a,lo+e+1,n):0),c=arr[a]+own;if(c<cur[e+1]){cur[e+1]=c;bk[e+1]={a,f:from[a],c:c1,n}}}}
    back.push(bk);prev=cur}
  let e=1;for(let i=1;i<=N;i++)if(prev[i]<prev[e])e=i;const cost=prev[e];if(cost>=1e9)return null;const out=[];
  for(let q=Z.length-1;q>=0;q--){const b=back[q][e];out.unshift({a:lo+b.a,b:lo+e,bad:b.c/Math.max(b.n,1)});e=b.f}
  return{cost,segs:out}}
/* ---------- clean a caption for reading: black on white, small marks removed ---------- */
function prep(src,k,H=0){const z=k?1:1,w=Math.round(src.width*z),h=Math.round(src.height*z),P=24,W=w+2*P,HH=h+2*P,c=document.createElement('canvas');c.width=W;c.height=HH;const x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#000';x.fillRect(0,0,W,HH);x.drawImage(src,P,P,w,h);
  const im=x.getImageData(0,0,W,HH),d=im.data,n=W*HH,g=new Uint8Array(n);for(let i=0;i<n;i++)g[i]=Math.max(d[i*4],d[i*4+1],d[i*4+2]);
  if(k){const lab=new Int32Array(n),A=[0],Y0=[0],Y1=[0],X0=[0],X1=[0],st=new Int32Array(n);let m=0;
    for(let i=0;i<n;i++)if(g[i]>90&&!lab[i]){m++;let sp=0,a=0,y0=1e9,y1=0,x0=1e9,x1=0;st[sp++]=i;lab[i]=m;while(sp){const p=st[--sp],y=p/W|0,X=p%W;a++;if(y<y0)y0=y;if(y>y1)y1=y;if(X<x0)x0=X;if(X>x1)x1=X;for(let dy=-1;dy<2;dy++)for(let dx=-1;dx<2;dx++){const q=p+dy*W+dx;if(q>=0&&q<n&&!lab[q]&&g[q]>90){lab[q]=m;st[sp++]=q}}}A.push(a);Y0.push(y0);Y1.push(y1);X0.push(x0);X1.push(x1)}
    const s=A.slice(1).sort((a,b)=>b-a),tot=s.reduce((a,b)=>a+b,0);let acc=0,ref=s[0]||1;for(const a of s){acc+=a;if(acc>tot*.5){ref=a;break}}
    // ref: the component size that half the ink belongs to
    const keep=A.map((a,i)=>i>0&&a>=ref*k);
    if(k<1)for(let i=0;i<n;i++)if(lab[i]&&!keep[lab[i]])g[i]=0;
    for(let i=0;i<n;i++)if(!lab[i]&&g[i]<90){let near=0;const y=i/W|0,X=i%W;for(let dy=-1;dy<2&&!near;dy++)for(let dx=-1;dx<2;dx++){const q=i+dy*W+dx;if(q>=0&&q<n&&lab[q]&&keep[lab[q]]){near=1;break}}if(!near)g[i]=0}}
  for(let i=0;i<n;i++){d[i*4]=d[i*4+1]=d[i*4+2]=255-g[i];d[i*4+3]=255}x.putImageData(im,0,0);return c}
/* ---------- compare the shape of the writing with the Mushaf text ---------- */
const VW=420;
// one long line, right to left, as a blurred column profile split into three heights
function profile(c,body=c){const W=c.width,H=c.height,d=c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,W,H).data,v=(x,y)=>d[(y*W+x)*4];
  const bd=body.getContext('2d',{willReadFrequently:true}).getImageData(0,0,W,H).data,row=new Float64Array(H);for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(bd[(y*W+x)*4]<128)row[y]++;
  const sm=row.map((_,y)=>{let s=0,n=0;for(let k=-3;k<4;k++)if(row[y+k]!=null){s+=row[y+k];n++}return s/n}),mx=Math.max(...sm);if(!mx)return null;
  let B=[],o=-1;for(let y=0;y<=H;y++){const on=y<H&&sm[y]>(body===c?mx*.2:mx*.045);if(on&&o<0)o=y;if(!on&&o>=0){B.push([o,y]);o=-1}}
  const big=Math.max(...B.map(b=>b[1]-b[0]));if(body!==c)for(let i=0;i<B.length;i++){const b=B[i],h=b[1]-b[0];if(h>big*.45)continue;const p=B[i-1],n=B[i+1],u=p?b[0]-p[1]:1e9,d=n?n[0]-b[1]:1e9;if(Math.min(u,d)<big*.2){if(d<u)n[0]=b[0];else p[1]=b[1];B.splice(i--,1)}}B=B.filter(b=>b[1]-b[0]>big*(body===c?.45:.24));
  const M=[];for(const b of B){const l=M.at(-1);if(l&&b[0]-l[1]<big*(body===c?.35:.12))l[1]=b[1];else M.push([...b])}
  const col=[];let gap=0;M.forEach((b,i)=>{const y0=i?Math.round((M[i-1][1]+b[0])/2):0,y1=i<M.length-1?Math.round((b[1]+M[i+1][0])/2):H,mid=(b[0]+b[1])/2;let x0=W,x1=0;const L=[];
    for(let x=W-1;x>=0;x--){const p=[0,0,0];for(let y=y0;y<y1;y++)if(v(x,y)<128)p[y<b[0]?0:y<b[1]?1:2]++;const n=p[0]+p[1]+p[2];if(n){x0=Math.min(x0,x);x1=Math.max(x1,x)}L.push(p)}
    if(x1<x0)return;const k=L.slice(W-1-x1,W-x0);if(col.length)for(let g=0;g<(b[1]-b[0])*.35;g++)col.push([0,0,0]);col.push(...k)});
  if(!col.length)return null;const out=[new Float64Array(VW),new Float64Array(VW),new Float64Array(VW)];col.forEach((p,i)=>{const j=Math.min(VW-1,i*VW/col.length|0);for(let q=0;q<3;q++)out[q][j]+=p[q]});
  return{p:out.map(a=>{const r=new Float64Array(VW);let s=0;for(let i=0;i<VW;i++){let t=0,n=0;for(let k=-4;k<5;k++)if(i+k>=0&&i+k<VW){const w=5-Math.abs(k);t+=a[i+k]*w;n+=w}r[i]=t/n;s+=r[i]}s/=VW;for(let i=0;i<VW;i++)r[i]-=s;return r}),lines:M.length,ratio:col.length/Math.max(...M.map(b=>b[1]-b[0]))}}
// best local agreement: each of 12 stretches may slide a little, since fonts space words differently
function agree(A,B){let t=0;const N=12,L=VW/N;for(let s=0;s<N;s++){let best=-1;for(let sh=-14;sh<=14;sh+=2){let ab=0,aa=0,bb=0;for(let q=0;q<3;q++){const w=q===1?1:.6;for(let i=s*L;i<(s+1)*L;i++){const j=i+sh;if(j<0||j>=VW)continue;const a=A.p[q][i],b=B.p[q][j];ab+=w*a*b;aa+=w*a*a;bb+=w*b*b}}const c=ab/Math.sqrt(aa*bb||1)-Math.abs(sh)*.006;if(c>best)best=c}t+=best}return t/N}
const VC=document.createElement('canvas');
function drawn(text,f){const x0=VC.getContext('2d',{willReadFrequently:true});x0.font=`40px ${f}`;const w=Math.ceil(x0.measureText(text).width)+30;VC.width=w;VC.height=130;const x=VC.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,w,130);x.fillStyle='#000';x.direction='rtl';x.textAlign='right';x.textBaseline='alphabetic';x.font=`40px ${f}`;x.fillText(text,w-15,78);return profile(VC)}
// a caption that does not fit yet is moved next to its neighbours that do
function anchor(S,P,L,lo,hi){const len=(a,b)=>L.slice(a,b).join('').length;let n=0,w=0;S.forEach((g,q)=>{if(g.ok&&P[q]){n+=len(g.a,g.b);w+=P[q].ratio}});if(!n)return;const k=n/w;
  const go=q=>{const g=S[q],p=S[q-1],x=S[q+1],want=(P[q]?.ratio||1)*k,A=p?.ok,B=x?.ok;if(g.ok||!(A||B))return;if(A&&B&&x.a>p.b){g.a=p.b;g.b=x.a}
    else if(A){g.a=p.b;g.b=g.a+1;while(g.b<hi&&len(g.a,g.b+1)<want+2)g.b++}else{g.b=x.a;g.a=g.b-1;while(g.a>lo&&len(g.a-1,g.b)<want+2)g.a--}g.a=Math.max(lo,g.a);g.b=Math.min(hi,Math.max(g.b,g.a+1));g.ok=1};
  for(let q=0;q<S.length;q++)go(q);for(let q=S.length-1;q>=0;q--)go(q)}
async function refine(T,th,Q,fonts,limit){
  let cand;if(limit){const L=index(Q).S[limit.s].L,Z=T.map(t=>t.map(letters)),p=path(Z,L,limit.a,limit.b);cand=p?[{...p,s:limit.s,lo:limit.a,hi:limit.b,Z,L}]:null}else cand=matchCaptions(T,Q);if(!cand?.length)return null;const P=th.map(t=>profile(prep(t,0),prep(t,.2)));let best=null;
  for(const r of cand){const W=Q[r.s][1].flatMap((v,i)=>{const w=v.split(' ');return w.map((x,k)=>[x,k===w.length-1?i+1:0])}),memo=new Map();
    const look=(q,a,b)=>{const id=q+':'+a+':'+b;if(memo.has(id))return memo.get(id);let m=-1;if(P[q])for(const f of fonts){const tx=enc(W.slice(a,b).map(w=>w[0]).join(' '),f),e=W[b-1][1];const V=[tx];if(e)V.push(tx+' '+(f==='Hafs'?'':'\u06dd')+AD(e));for(const t of V){const d=drawn(t,f);if(d)m=Math.max(m,agree(P[q],d))}}memo.set(id,m);return m};
    const big=r.Z.map(z=>.85*Math.max(...z.map(t=>t.length)));let cur=r;for(let pass=0;pass<4;pass++){const base=cur.segs.map(g=>({...g}));if(pass>1){if(cur.segs.every(g=>g.ok))break;anchor(base,P,r.L,r.lo,r.hi)}cur=path(r.Z,r.L,r.lo,r.hi,(q,a,b,n)=>{const g=base[q];if(Math.abs(a-g.a)>3||Math.abs(b-g.b)>3)return Math.max(n,big[q])*1.8+12;return (1-look(q,a,b))*(Math.max(n,big[q])+6)*1.6})||cur;judge(cur.segs);await new Promise(r=>setTimeout(r))}
    function judge(S){S.forEach((g,q)=>{g.v=look(q,g.a,g.b);let o=-1;for(const[k,v]of memo){const[x,a,b]=k.split(':').map(Number);if(x===q&&(a!==g.a||b!==g.b)&&v>o)o=v}g.m=g.v-o;g.ok=g.v>.62&&g.m>.02||g.v>.5&&g.bad<.3&&g.m>.02});
      // the amount of writing must fit the number of letters, as in the other captions
      const k=S.map((g,q)=>r.L.slice(g.a,g.b).join('').length/(P[q]?.ratio||1)),o=k.filter((_,q)=>S[q].ok).sort((a,b)=>a-b),md=o[o.length>>1];if(o.length>1)S.forEach((g,q)=>{if(k[q]/md>1.45||k[q]/md<.62)g.ok=false})}
    // a break in the sequence is kept only when the picture really asks for it
    const Sg=cur.segs;for(let q=0;q<Sg.length;q++){const g=Sg[q],p=Sg[q-1],x=Sg[q+1],bp=p&&p.b!==g.a,bx=x&&x.a!==g.b;if(!bp&&!bx)continue;let top=null;
      const A=p?[p.b]:[],B=x?[x.a]:[];if(!p&&x)for(let i=1;i<14;i++)A.push(x.a-i);if(!x&&p)for(let i=1;i<14;i++)B.push(p.b+i);
      for(const a of A)for(const b of B)if(a>=0&&b>a&&b<=W.length&&b-a<26){const v=look(q,a,b);if(!top||v>top.v)top={a,b,v}}
      if(top&&top.v>g.v-.04)Object.assign(g,top)}
    judge(Sg);
    if(!best||cur.cost<best.cost)best={cost:cur.cost,segs:cur.segs,s:r.s,look}}
  return best}

function lev(a,b){let p=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){let d=p[0];p[0]=i;for(let j=1;j<=b.length;j++){const t=p[j];p[j]=Math.min(p[j]+1,p[j-1]+1,d+(a[i-1]!==b[j-1]));d=t}}return p[b.length]}
const sim=(a,b)=>1-lev(a,b)/Math.max(a.length,b.length,1);
// the reader runs inside this device: no server, no key
let reader=null;
const script=u=>new Promise((ok,no)=>{const e=document.createElement('script');e.src=u;e.onload=ok;e.onerror=()=>no(Error(u));document.head.append(e)});
function openReader(){return reader??=(async()=>{const at=n=>new URL(n,document.baseURI).href;if(!self.Tesseract)await script('ocr/tesseract.js');
  const j=await(await fetch('ocr/ara.json')).json(),b=atob(j[0]),u=new Uint8Array(b.length);for(let i=0;i<u.length;i++)u[i]=b.charCodeAt(i);
  const w=await Promise.race([new Promise((_,no)=>setTimeout(()=>no(Error('reader timeout')),90000)),Tesseract.createWorker([{code:'ara',data:u}],1,{workerPath:at('ocr/worker.js'),corePath:at('ocr/core.js'),cacheMethod:'none',gzip:true})]);await w.setParameters({tessedit_pageseg_mode:'6'});return w})().catch(e=>{reader=null;throw e})}
async function readAll(C){say('st','جارٍ تجهيز قارئ الكتابة… يُحمَّل مرة واحدة فقط.');let w;try{w=await openReader()}catch(e){console.error(e);return C.map(()=>[''])}
  const out=[];for(let i=0;i<C.length;i++){say('st',`نقرأ الكتابة ${i+1} من ${C.length}…`);const t=[];for(const k of[0,.16,.22,.3]){try{t.push((await w.recognize(prep(C[i].th,k))).data.text)}catch{t.push('')}}out.push(t)}return out}
async function askClaude(C){
  const lim=await sample.limits(),per=Math.max(5,Math.ceil(C.length/lim.images.maxCount)),im=[];
  for(let i=0;i<C.length;i+=per){const g=C.slice(i,i+per),H=g.map(s=>Math.min(260,820*s.th.height/s.th.width)+24),c=document.createElement('canvas');c.width=920;c.height=H.reduce((a,b)=>a+b,0);const x=c.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,c.width,c.height);let y=0;
    g.forEach((s,k)=>{const h=H[k]-24,w=h*s.th.width/s.th.height;x.drawImage(s.th,90,y+12,w,h);x.fillStyle='#0f0';x.font='bold 34px sans-serif';x.fillText(i+k+1,14,y+12+h/2);x.fillStyle='#555';y+=H[k];x.fillRect(0,y-1,920,2)});
    im.push(await new Promise(r=>c.toBlob(r,'image/jpeg',.9)))}
  say('st','بعض السطور غير واضحة، يقرؤها Claude الآن…');
  const r=await sample.json(`These images show ${C.length} successive captions from one Quran recitation video, numbered in green. For each number, copy the Arabic Quran words visible in that caption, in simple spelling without diacritics, leaving out verse numbers, surah names, reciter names and translations. Use "" if a caption has no Quran words. Reply with only JSON: {"captions":[{"n":1,"text":"قل هو الله احد"}]}`,{images:im});
  return C.map((_,i)=>String((Array.isArray(r?.captions)?r.captions:[]).find(c=>+c.n===i+1)?.text||''))}
async function recognise(limit){
  const C=await cuts();if(!C.length)throw{ar:'لم أجد كتابة فاتحة على خلفية سوداء في هذا المقطع.'};
  let T=await readAll(C);const zb=letters(BAS().join(' ')),zi=letters(IST.join(' ')),fonts=['Hafs','AmiriQ','AmiriB'];
  const kindOf=t=>{const z=t.map(letters);return z.some(a=>sim(a,zi)>.66)?'i':z.some(a=>sim(a,zb)>.7)?'b':z.filter(a=>/^سور/.test(a)&&a.length<20).length>1?'o':'q'};
  const solve=async()=>{const K=T.map(kindOf);if(limit?.s===0||!K.includes('q'))K.forEach((k,i)=>{if(k==='b')K[i]='q'});const ix=K.map((k,i)=>k==='q'?i:-1).filter(i=>i>=0);say('st','نطابق الكتابة مع المصحف…');
    const r=ix.length?await refine(ix.map(i=>T[i]),ix.map(i=>C[i].th),Q,fonts,limit):null;return{K,ix,r,good:r?r.segs.filter(g=>g.ok).length/ix.length:0}};
  let R=await solve();
  if(R.good<.7&&sample){try{const A=await askClaude(C);T=T.map((t,i)=>[A[i],...t]);const N=await solve();if(N.good>=R.good)R=N}catch(e){console.warn(e)}}
  const{K,ix,r}=R;if(!r||!r.segs.some(g=>g.ok)){segs=C.map(c=>mk(c,'o',0,0));open=-1;draw();throw{ar:'لم أتعرف على الآيات بثقة، فأبقيت كتابة المقطع كما هي. يمكنك اختيار السورة والآيات بنفسك.'}}
  words=surahWords(r.s);segs=C.map((c,i)=>{const n=ix.indexOf(i);if(n<0)return mk(c,K[i],0,0);const g=r.segs[n];return mk(c,g.ok?'q':'o',g.a,g.b)});
  const q=r.segs.filter((g,i,S)=>g.ok||S[i+1]?.ok&&S[i+1].a===g.b||S[i-1]?.ok&&S[i-1].b===g.a);pick(r.s,words[Math.min(...q.map(s=>s.a))].v,words[Math.max(...q.map(s=>s.b))-1].v);open=-1;draw()}
$('ai').onclick=()=>run($('ai'),()=>recognise());$('hai').onclick=()=>run($('hai'),()=>recognise());

function check(){const el=$('chk');el.className='note';if(!segs.length){el.textContent='';return}
  for(let k=1;k<segs.length;k++){const p=segs[k-1],q=segs[k];if(p.k==='q'&&q.k==='q'&&q.a>p.b){el.className='warn';el.textContent=`كلمات ناقصة بين السطر ${k} والسطر ${k+1}: ${words.slice(p.b,q.a).map(w=>w.w).join(' ')}`;return}}
  const o=segs.filter(s=>s.k==='o').length;el.textContent=o?`أبقيت الكتابة الأصلية في ${o===1?'سطر واحد':o+' سطور'}، لأن المطابقة لم تكن مؤكدة. بقية السطور مطابقة لصورة المقطع.`:'كل السطور مطابقة، والكلمات متتابعة بلا نقص. راجعها مع صورها قبل التصدير.'}
function draw(){const ul=$('segs');ul.textContent='';check();redraw();if(!Q)return;
  const B=(t,f,l)=>{const b=document.createElement('button');b.textContent=t;if(l)b.ariaLabel=l;b.onclick=()=>{f();draw()};return b};
  segs.forEach((s,i)=>{const li=document.createElement('li'),h=document.createElement('button');h.className='head';h.setAttribute('aria-expanded',open===i);
    if(s.th){const c=document.createElement('canvas');c.width=s.th.width;c.height=s.th.height;c.getContext('2d').drawImage(s.th,0,0);h.append(c)}else h.style.gridTemplateColumns='1fr';
    const d=document.createElement('div'),b=document.createElement('b'),sp=document.createElement('span');const f=$('font').value;if(s.k==='o'){b.textContent='الكتابة الأصلية كما في المقطع';b.style.font='600 16px/1.6 "Readex Pro",sans-serif'}else{b.textContent=enc(tokens(s).join(' '),f)||'—';b.style.fontFamily=f}sp.textContent=`${i+1}، من ${fmt(s.t0)} إلى ${fmt(s.t1)}`;d.append(b,sp);h.append(d);
    h.onclick=()=>{open=open===i?-1:i;pause();goto(s.t0+Math.min(.4,(s.t1-s.t0)/2));draw()};li.append(h);
    if(open===i){const e=document.createElement('div');e.className='ed';const N=words.length,n=segs[i+1];
      const k=document.createElement('select');k.ariaLabel='نوع الكتابة';for(const[v,t]of[['q','آية من المصحف'],['o','الكتابة الأصلية'],['b','بسملة'],['i','استعاذة'],['n','بلا كتابة']])k.add(new Option(t,v,false,s.k===v));k.onchange=()=>{s.k=k.value;s.bad=0;if(s.k==='q'&&s.b<=s.a){const p=segs.slice(0,i).findLast(x=>x.k==='q');s.a=p?Math.min(p.b,N-1):clamp(s.a,0,N-1);s.b=s.a+1}draw()};
      const st=(t,m,p)=>{const q=document.createElement('div');q.className='step';q.append(B('−',m,t+' ناقص'),t,B('+',p,t+' زائد'));return q};e.append(k);
      e.append(B('احذف السطر',()=>{const p=segs[i-1];if(p&&Math.abs(p.t1-s.t0)<.3)p.t1=s.t1;segs.splice(i,1);open=-1}));
      if(s.k==='q'){e.append(st('أول كلمة',()=>s.a=Math.max(0,s.a-1),()=>s.a=Math.min(s.b-1,s.a+1)));
        const end=v=>{v=clamp(v,s.a+1,N);if(n?.k==='q'&&n.a===s.b&&v<n.b)n.a=v;s.b=v};e.append(st('آخر كلمة',()=>end(s.b-1),()=>end(s.b+1)))}
      const tm=(v)=>{v=clamp(v,0,s.t1-.3);const p=segs[i-1];if(p){v=Math.max(v,p.t0+.3);if(p.t1>v||Math.abs(p.t1-s.t0)<.05)p.t1=v}s.t0=v;goto(v+.01)};
      e.append(st('البداية',()=>tm(s.t0-.1),()=>tm(s.t0+.1)));
      const te=v=>{v=clamp(v,s.t0+.3,ov?ov.dur:v);if(n){v=Math.min(v,n.t1-.3);if(n.t0<v||Math.abs(n.t0-s.t1)<.05)n.t0=v}s.t1=v};e.append(st('النهاية',()=>te(s.t1-.1),()=>te(s.t1+.1)));
      const sp2=B('قسّمه إلى سطرين',()=>{const m=(s.t0+s.t1)/2,w=s.k==='q'?Math.ceil((s.a+s.b)/2):s.b;segs.splice(i+1,0,{...s,t0:m,a:w});s.t1=m;s.b=w});sp2.disabled=s.k!=='q'||s.b-s.a<2||s.t1-s.t0<.8;sp2.style.gridColumn='1/-1';e.append(sp2);li.append(e)}
    ul.append(li)})}

/* ---------- search + Quran load ---------- */
fetch('quran.json').then(r=>r.json()).then(async d=>{Q=d;Q.forEach((s,i)=>$('sura').add(new Option(`${i+1}. ${s[0]}`,i)));Q.forEach((s,i)=>$('hs').add(new Option(`${i+1}. ${s[0]}`,i)));pick(111,1,4);Q.up=1;await Promise.all(['Hafs','AmiriQ','AmiriB'].map(f=>document.fonts.load('40px '+f,'بسم')));tc={};ready();redraw();publish()}).catch(e=>{console.error(e);say('ferr','لم يتحمّل نص المصحف. أعد فتح الصفحة.')});
$('sura').onchange=()=>{pick(num('sura'),1,Math.min(7,Q[num('sura')][1].length));segs=[];draw()};
$('find').oninput=()=>{const z=bare($('find').value),h=$('hits');h.textContent='';if(!Q||z.replace(/ /g,'').length<4)return;let n=0;
  for(let s=0;s<114&&n<5;s++)for(let v=0;v<Q[s][1].length&&n<5;v++)if(bare(Q[s][1][v]).replace(/ /g,'').includes(z.replace(/ /g,''))){n++;const b=document.createElement('button'),m=document.createElement('small');m.textContent=`${Q[s][0]}، الآية ${v+1}`;const w=Q[s][1][v].split(' ');b.append(w.slice(0,14).join(' ')+(w.length>14?' …':''),document.createElement('br'),m);b.onclick=()=>{pick(s,v+1,v+1);segs=[];draw();h.textContent='';$('find').value=''};h.append(b)}
  if(!n)h.textContent='لا توجد آية بهذه الكلمات.'};

/* ---------- export ---------- */
let cancel=false;
// blank every descriptive field in the MP4: dates, software and handler names, tags
function scrub(buf){const u=new Uint8Array(buf),v=new DataView(buf),BOX=new Set(['moov','trak','mdia','minf','stbl','edts','dinf']);
  const walk=(p,end)=>{while(p+8<=end){let n=v.getUint32(p),h=8;const k=String.fromCharCode(...u.subarray(p+4,p+8));if(n===1){n=Number(v.getBigUint64(p+8));h=16}else if(n===0)n=end-p;if(n<h||p+n>end)break;const q=p+h,e=p+n;
    if(BOX.has(k))walk(q,e);
    else if(k==='mvhd'||k==='tkhd'||k==='mdhd')u.fill(0,q+4,q+4+(u[q]?16:8));
    else if(k==='hdlr')u.fill(0,q+24,e);
    else if(k==='stsd'){const c=String.fromCharCode(...u.subarray(q+12,q+16));if(c==='avc1')u.fill(0,q+8+8+42,q+8+8+74)}
    else if(k==='udta'||k==='meta'||k==='uuid'){u.set([102,114,101,101],p+4);u.fill(0,q,e)}
    p=e}};walk(0,u.length);return buf}
// AAC encoders leave their name in the first packet's padding
function unsign(d){for(let i=0;i+4<d.length;i++)if(d[i]===76&&d[i+1]===97&&d[i+2]===118&&(d[i+3]===99||d[i+3]===102)){let j=i;while(j<d.length&&d[j]>=46&&d[j]<123)d[j++]=0}}
$('stop').onclick=()=>{cancel=true;$('stop').disabled=true};
async function audio(out,a,b){ // copy AAC untouched, re-encode anything else
  const inp=new MB.Input({source:new MB.BlobSource(ov.file),formats:MB.ALL_FORMATS}),tr=await inp.getPrimaryAudioTrack();if(!tr)return null;
  const codec=await tr.getCodec?.()??tr.codec;
  if(codec==='aac'){const src=new MB.EncodedAudioPacketSource('aac');out.addAudioTrack(src);return async()=>{const sk=new MB.EncodedPacketSink(tr),cfg=await tr.getDecoderConfig();let first=true;
    for await(const p of sk.packets(await sk.getPacket(a)||undefined)){if(p.timestamp>=b)break;const t=p.timestamp-a;if(t<-.001)continue;unsign(p.data);await src.add(p.clone({timestamp:Math.max(0,t)}),first?{decoderConfig:cfg}:undefined);first=false}src.close()}}
  const src=new MB.AudioBufferSource({codec:'aac',bitrate:160000});out.addAudioTrack(src);
  return async()=>{const ac=new OfflineAudioContext(2,1,44100),buf=await ac.decodeAudioData(await ov.file.arrayBuffer()),r=buf.sampleRate;
    for(let i=Math.floor(a*r);i<Math.min(b*r,buf.length);i+=r){const n=Math.floor(Math.min(r,b*r-i,buf.length-i));if(n<1)break;const o=new AudioBuffer({length:n,numberOfChannels:buf.numberOfChannels,sampleRate:r});for(let c=0;c<buf.numberOfChannels;c++)o.copyToChannel(buf.getChannelData(c).subarray(i,i+n),c);await src.add(o)}src.close()};
}
$('exp').onclick=async()=>{if(busy)return;say('eerr','');
  if(mode()==='text'&&!segs.some(s=>s.k==='o'||tokens(s).length))return say('eerr','تعرّف على الآيات أولاً من قسم الكتابة.');
  if(mode()==='key'&&!ov.video)return say('eerr','ملف التلاوة صوت فقط. استعمل «أعد كتابة الآيات».');
  pause();busy=true;cancel=false;$('exp').disabled=true;$('stop').disabled=false;$('work').hidden=false;$('out').hidden=true;$('prog').firstChild.style.width='0';$('pt').textContent='نحضّر الفيديو…';document.querySelectorAll('section:not(#final)').forEach(s=>s.inert=true);
  let lock=null,out=null;try{lock=await navigator.wakeLock?.request('screen')}catch{}
  try{const [W,H]=outSize(),FPS=30,a=num('tin'),b=Math.min(num('tout'),ov.dur),N=Math.max(1,Math.floor((b-a)*FPS)),rate=Math.round(clamp(W*H*4,2.5e6,24e6));
    if(!self.VideoEncoder||!(await MB.canEncodeVideo('avc',{width:W,height:H,bitrate:rate})))throw{ar:'هذا المتصفح لا يستطيع إنشاء ملف MP4. حدّث Chrome أو Safari، أو اختر «أصغر وأسرع» في الحجم.'};
    const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{alpha:false});keyExport??=Keyer();
    out=new MB.Output({format:new MB.Mp4OutputFormat({fastStart:'in-memory'}),target:new MB.BufferTarget()});
    const vs=new MB.CanvasSource(c,{codec:'avc',bitrate:rate});out.addVideoTrack(vs,{frameRate:FPS});const au=await audio(out,a,b);await out.start();
    const ap=au?au():Promise.resolve();ap.catch(()=>{});
    const ts=[...Array(N)].map((_,i)=>i/FPS),vb=bg.img?null:framesAt(bg.file,ts.map(t=>t%Math.max(.1,bg.dur-.04)),{width:W,height:H,fit:'cover'});
    const vo=mode()==='key'||segs.some(s=>s.k==='o')?framesAt(ov.file,ts.map(t=>Math.min(t+a,ov.dur-.02)),vov.videoWidth>W?{width:W,height:Math.round(W*vov.videoHeight/vov.videoWidth),fit:'fill'}:{}):null,t0=performance.now();
    for(let i=0;i<N;i++){if(cancel)throw{stop:1};
      const bs=vb?(await vb.next()).value:bgLive(),os=vo?(await vo.next()).value:null;
      compose(x,W,H,a+ts[i],bs,os,keyExport);await vs.add(ts[i],1/FPS);
      if(i%10===9){const p=(i+1)/N,left=(performance.now()-t0)/1000*(1-p)/p;$('prog').firstChild.style.width=p*100+'%';$('pt').textContent=`${Math.round(p*100)}٪، المتبقي نحو ${fmt(left)}. أبقِ الصفحة مفتوحة.`;vx.drawImage(c,0,0,view.width,view.height);await new Promise(r=>setTimeout(r))}}
    vb?.return();vo?.return();vs.close();await ap;$('pt').textContent='اللمسة الأخيرة…';await out.finalize();out=scrub(out.target.buffer);
    blob=new Blob([out],{type:'video/mp4'});madeAs=fileName('','mp4');out=null;if($('res').src)URL.revokeObjectURL($('res').src);$('res').src=URL.createObjectURL(blob);$('sst').textContent=`MP4، ${(blob.size/1048576).toFixed(1)} ميغا، ${W}×${H}`;$('out').hidden=false;$('out').scrollIntoView({block:'center'})}
  catch(e){if(!e?.stop){console.error(e);say('eerr',e?.ar||'لم يكتمل الفيديو. اختر «أصغر وأسرع» أو مقطعاً أقصر.')}try{await out?.cancel?.()}catch{}}
  try{await lock?.release()}catch{}
  busy=false;$('work').hidden=true;document.querySelectorAll('section').forEach(s=>s.inert=false);ready();redraw()};
const fileName=(p,e)=>{const d=new Date(),z=v=>String(v).padStart(2,'0');return`${p}${M&&Q?'سورة_'+tagOf(Q[M.s][0])+'_'+(M.f===M.t?M.f:M.f+'-'+M.t):'قرآن'}_${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}_${z(d.getHours())}-${z(d.getMinutes())}.${e}`};
// outside Claude: the share sheet on iPhone, an ordinary download elsewhere
async function give(b,n,st){const f=new File([b],n,{type:b.type});if(/iP(hone|ad|od)/.test(navigator.userAgent)&&navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]});st.textContent='اختر «حفظ الفيديو» أو «حفظ الصورة» من القائمة.'}catch{}return}
  const a=document.createElement('a'),u=URL.createObjectURL(b);a.href=u;a.download=n;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);st.textContent='بدأ التحميل: '+n}
let madeAs='';
$('save').onclick=async()=>{const n=madeAs;
  if(!saver){if(!self.claude)give(blob,n,$('sst'));else $('sst').textContent='التحميل غير متاح في هذا العرض. افتح الصفحة في المتصفح.';return}
  try{await saver.save({filename:n,data:blob});$('sst').textContent='تم الحفظ. افتح تيك توك وارفع الفيديو من جهازك.'}
  catch(e){$('sst').textContent={declined:'لم يُحفظ الفيديو. اضغط مرة أخرى للحفظ.',host_unavailable:'هذا التطبيق لا يحفظ الملفات. افتح الصفحة في متصفح Chrome ثم حمّل.',too_large:'الملف كبير. اختر «أصغر وأسرع» وأعد التصدير.',rate_limited:'انتظر قليلاً ثم اضغط مرة أخرى.'}[e.code]||'لم ينجح الحفظ. افتح الصفحة في المتصفح وحاول من جديد.'}};
self.claude?.use('downloads').then(d=>saver=d).catch(()=>{});
self.claude?.use('sample').then(async s=>{if(s&&(await s.limits()).images)sample=s}).catch(()=>{});
/* ---------- caption and hashtags, taken from the verse itself ---------- */
const THEMES=[ // rarest first; matched against the vocalised Mushaf text without shadda
['بر_الوالدين',/وَٰلِدَيۡ/],['الطمأنينة',/مُطۡمَئِن|تَطۡمَئِن|سَكِينَة/],['الفرج',/يُسۡر(?!ِف)|لَا تَقۡنَط|لَا تَحۡزَن|ٱلۡغَمِ/],['التوحيد',/إِلَٰهَ إِلَا |هُوَ ٱللَهُ أَحَدٌ/],['مريم',/ مَرۡيَم/],['يوسف_عليه_السلام',/يُوسُف/],['نوح_عليه_السلام',/ نُوح(?!ِي)/],['إبراهيم_عليه_السلام',/إِبۡرَٰهِ/],['الدعاء',/دُعَ|ٱدۡعُواْ (رَب|ٱللَه)|ٱدۡعُونِي|دَعۡوَةَ ٱلدَاعِ/],['التوكل',/تَوَكَل|ٱلۡمُتَوَكِل/],['التسبيح',/سَبِح|سُبۡحَٰن|يُسَبِح/],['الشكر',/ٱشۡكُر|تَشۡكُر|يَشۡكُر|شَٰكِر|شَكُور|شَكَرۡ/],['الاستغفار',/ٱسۡتَغۡفِر|يَسۡتَغۡفِر|أَسۡتَغۡفِر/],['الحمد_لله',/ٱلۡحَمۡدُ/],['الصلاة',/صَلَوٰة|صَلَاتِ|صَلَوَٰتِ/],['التوبة',/تُوبُو|يَتُوب|أَتُوب|تَوۡبَة| (فَ|وَ)?تَابُوا|تَوَاب/],['الصبر',/صَبۡر|صَبَر|صَٰبِر|ٱصۡبِر|صَابِر|يَصۡبِر|تَصۡبِر/],['الذكر',/ذِكۡر|ٱذۡكُر|يَذۡكُر/],['موسى_عليه_السلام',/مُوسَىٰ/],['القرآن',/قُرۡءَان/],['الرزق',/رِزۡق|رَزَق|يَرۡزُق/],['النور',/ نُور(?!ِث)|ٱلنُور/],['يوم_القيامة',/ٱلۡقِيَٰمَة/],['الموت',/ٱلۡمَوۡت|ٱلۡمَمَات/],['الجنة',/ٱلۡجَنَة|جَنَٰت/],['القلوب',/قُلُوب|قَلۡب/],['المغفرة',/غَفُور|مَغۡفِرَة|يَغۡفِر|ٱغۡفِر/],['التقوى',/ٱتَقُوا|تَتَقُون|مُتَقِين|تَقۡوَىٰ/],['الهداية',/هُدَى|هُدٗى|يَهۡدِي|ٱهۡدِنَا|مُهۡتَد/],['الرحمة',/رَحۡمَة|رَحۡمَتِ|رَحۡمَٰن|رَحِيم/],['الإيمان',/ءَامَن|مُؤۡمِن|إِيمَٰن/]];
const plain=t=>t.replace(/[\u0651\u0640]/g,'');

const cv={s:1,x:0,y:0,w:.8};let picked=null,extra=[],shot=null;
const tagOf=t=>t.normalize('NFC').replace(/[\u064b-\u0655\u0670\u0640]/g,'').replace(/[^\p{L}\p{N}]+/gu,'_').replace(/^_+|_+$/g,'');
const sname=()=>tagOf(Q[M.s][0]).replace(/_/g,' ');
function meta(s,f,t){const n=Q[s][1].length;f=clamp(f|0,1,n);t=clamp(t|0,f,n);const same=M&&M.s===s&&M.f===f&&M.t===t;M={s,f,t};$('hs').value=s;$('hf').max=$('ht').max=n;$('hf').value=f;$('ht').value=t;redraw();if(!same){picked=null;
    const c=$('cay');c.textContent='';for(let i=f;i<=Math.min(t,f+59);i++)c.add(new Option(`الآية ${i}`,i));c.add(new Option('بدون نص الآية',''));
    c.value=f}
  publish()}
$('hs').onchange=()=>{if($('hs').value!=='')meta(num('hs'),1,Math.min(7,Q[num('hs')][1].length));else{M=null;publish();redraw()}};
$('hf').onchange=$('ht').onchange=()=>{if(M)meta(M.s,num('hf'),num('ht'))};
function suggest(){const v=' '+plain(Q[M.s][1].slice(M.f-1,M.t).join(' ')),o=['سورة_'+tagOf(Q[M.s][0])],has=(s,a)=>M.s===s-1&&M.f<=a&&M.t>=a;
  if(has(2,255))o.push('آية_الكرسي');if(M.s===1&&M.f>=285)o.push('خواتيم_البقرة');if([112,113].includes(M.s))o.push('المعوذتين');
  const q=readerTag();if(q)o.push(q);
  for(const[t,r]of THEMES)if(r.test(v))o.push(t);const own=o.length;
  o.push('قرآن_كريم','تلاوة_خاشعة','راحة_نفسية','القرآن_الكريم','quran');const u=[...new Set([...o,...extra])];
  return{all:u.slice(0,16).concat(extra.filter(e=>u.indexOf(e)>=16)),def:[...new Set([...o.slice(0,Math.min(own,4)),'قرآن_كريم',...o])].slice(0,5)}}
function caption(){const r=M.f===M.t?`الآية ${M.f}`:`الآيات ${M.f}-${M.t}`,q=readerName();$('cap').value=`سورة ${sname()}، ${r}\n${q?'بصوت '+q+'\n':''}\n${picked.map(t=>'#'+t).join(' ')}`}
function publish(){const on=!!(M&&Q);$('copy').disabled=!on;$('csave').disabled=!on;$('tags').textContent='';
  if(!on){$('hn').textContent='اختر السورة والآيات فوق، وتظهر الهاشتاغات هنا.';$('cap').value='';return paint()}
  const s=suggest();picked??=s.def;$('hn').textContent=`تيك توك يقبل 5 هاشتاغات في المنشور. اخترت ${picked.length} من 5.`;
  for(const t of new Set([...s.all,...picked])){const b=document.createElement('button');b.textContent='#'+t;b.setAttribute('aria-pressed',picked.includes(t));b.onclick=()=>{if(picked.includes(t))picked=picked.filter(x=>x!==t);else if(picked.length<5)picked=[...picked,t];else{$('hn').textContent='بلغت الحد، وهو 5. أزل واحداً قبل إضافة آخر.';return}publish()};$('tags').append(b)}
  caption();paint()}
let lastQ=readerTag();
$('qari').oninput=()=>{keep();redraw();const n=readerTag();if(picked&&M){const i=picked.indexOf(lastQ);if(i>=0&&lastQ){if(n)picked[i]=n;else picked.splice(i,1)}else if(n&&!picked.includes(n)){if(picked.length<5)picked.splice(1,0,n);else picked[picked.length-1]=n}}lastQ=n;publish()};
$('addt').onclick=()=>{const t=tagOf($('own').value);if(!t)return;if(!extra.includes(t))extra.push(t);if(picked&&!picked.includes(t)&&picked.length<5)picked=[...picked,t];$('own').value='';publish()};
$('copy').onclick=async()=>{const b=$('copy');try{await navigator.clipboard.writeText($('cap').value);b.textContent='تم النسخ'}catch{$('cap').focus();$('cap').select();b.textContent='النص محدد، انسخه بإصبعك'}setTimeout(()=>b.textContent='انسخ الوصف والهاشتاغات',2500)};

/* ---------- cover, 1080 x 1920 ---------- */
function snapshot(){const b=bgLive();if(!b)return paint();const c=document.createElement('canvas'),k=Math.max(1080/b.w,1920/b.h);c.width=1080;c.height=1920;c.getContext('2d').drawImage(b.src,(1080-b.w*k)/2,(1920-b.h*k)/2,b.w*k,b.h*k);shot=c;paint()}
let want=false;vbg.addEventListener('seeked',()=>{if(want){want=false;snapshot()}});vbg.addEventListener('loadeddata',()=>setTimeout(snapshot,150));
$('cvt').oninput=()=>{if(!bg||bg.img)return;pause();want=true;vbg.currentTime=Math.min(num('cvt'),bg.dur-.05)};
$('cay').onchange=paint;$('cdim').oninput=()=>{keep();paint()};$('tcol').addEventListener('change',paint);
$('cp').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.s)cv.s=clamp(cv.s+.06*b.dataset.s,.4,1.5);else cv.x=b.dataset.a*Math.max(0,.5-M0-cv.w*cv.s/2);paint()};
let cg=null;$('cover').onpointerdown=e=>{e.preventDefault();$('cover').setPointerCapture(e.pointerId);cg=[e.clientX,e.clientY,cv.x,cv.y]};
$('cover').onpointermove=e=>{if(!cg)return;const r=$('cover').getBoundingClientRect(),z=v=>Math.abs(v)<.015?0:clamp(v,-.5,.5);cv.x=z(cg[2]+(e.clientX-cg[0])/r.width);cv.y=z(cg[3]+(e.clientY-cg[1])/r.height);paint()};
$('cover').onpointerup=$('cover').onpointercancel=()=>{cg=null};
function star(x,X,Y,r){x.beginPath();for(let i=0;i<16;i++){const a=i*Math.PI/8,q=i%2?r*.72:r;x.lineTo(X+Math.cos(a)*q,Y+Math.sin(a)*q)}x.closePath();x.fill()}
function paint(){const c=$('cover'),x=c.getContext('2d'),W=1080,H=1920,col=$('tcol').value==='#000000'?'#ffffff':$('tcol').value;x.globalAlpha=1;x.shadowColor='transparent';
  if(shot)x.drawImage(shot,0,0);else demo(x,W,H);x.fillStyle=`rgba(0,0,0,${num('cdim')})`;x.fillRect(0,0,W,H);if(!M||!Q)return;
  x.save();x.translate(W/2+cv.x*W,H/2+cv.y*H);x.scale(cv.s,cv.s);x.translate(-W/2,-H/2);let wide=500;
  x.direction='rtl';x.textAlign='center';x.textBaseline='middle';x.fillStyle=col;x.shadowColor='rgba(0,0,0,.55)';x.shadowBlur=26;
  // everything stays in the middle 1080 x 1350, which survives the profile grid crop
  const line=(t,y,fs)=>{do x.font=`${fs}px AmiriB`;while(x.measureText(t).width>920&&(fs-=4)>20);x.fillText(t,W/2,y);wide=Math.max(wide,x.measureText(t).width)};
  const n=$('cay').value,q=$('qari').value.trim(),tk=n?Q[M.s][1][n-1].split(' '):[];if(n)tk[tk.length-1]+=' '+AD(n);
  const b=tk.length?fit(x,tk,'Hafs',112,900,Q[M.s][1][n-1].length>300?950:640):{fs:0,lines:[]},bh=b.lines.length*b.fs*1.85,total=230+60+bh+(bh?60:0)+130;let y=(H-total)/2;
  line('سورة '+sname(),y+110,170);y+=230;
  x.fillRect(W/2-250,y+28,200,4);x.fillRect(W/2+50,y+28,200,4);star(x,W/2,y+30,24);y+=90;
  x.font=`${b.fs}px Hafs`;b.lines.forEach((l,i)=>{x.fillText(l,W/2,y+(i+.5)*b.fs*1.85);wide=Math.max(wide,x.measureText(l).width)});y+=bh+(bh?50:10);
  if(!n)line(M.f===M.t?`الآية ${AD(M.f)}`:`الآيات ${AD(M.f)} - ${AD(M.t)}`,y-10,72),y+=90;
  if(q)line(readerName(),y+40,78);x.restore();cv.w=wide/W}
$('csave').onclick=async()=>{paint();const b=await new Promise(r=>$('cover').toBlob(r,'image/jpeg',.93)),n=fileName('غلاف_','jpg');
  if(!saver){if(!self.claude)give(b,n,$('cst'));else $('cst').textContent='التحميل غير متاح في هذا العرض. افتح الصفحة في المتصفح.';return}
  try{await saver.save({filename:n,data:b});$('cst').textContent='تم حفظ الغلاف. اختره من صورك عند النشر في تيك توك.'}catch(e){$('cst').textContent=e.code==='declined'?'لم يُحفظ الغلاف. اضغط مرة أخرى للحفظ.':'لم ينجح الحفظ. افتح الصفحة في المتصفح وحاول من جديد.'}};
publish();ready();tick();
if(!self.claude&&'serviceWorker'in navigator&&/^https?:$/.test(location.protocol)){const l=document.createElement('link');l.rel='manifest';l.href='manifest.webmanifest';document.head.append(l);navigator.serviceWorker.register('sw.js').catch(()=>{})}
}
