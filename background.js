/* Source pixels stay immutable; edits are a saved color key plus ordered brush strokes. */
(()=>{
  const pane=$('sidePanel-background'),canvas=$('canvas');
  pane.innerHTML=`<h3 class="section-title">简单背景剔除</h3>
    <p class="note">适合纯色、近似纯色背景。先自动识别，再用笔刷修补；原图始终保留。</p>
    <button id="bgDetect" class="primary wide" type="button">自动识别并去背景</button>
    <label class="bg-toggle"><input id="bgEnabled" type="checkbox"> 启用去背景效果</label>
    <div class="bg-settings"><label>背景颜色 <input id="bgColor" type="color" aria-label="背景颜色" value="#ffffff"></label>
    <button id="bgPick" type="button" aria-pressed="false">从画布取色</button>
    <label>颜色容差 <output id="bgToleranceValue">18</output><input id="bgTolerance" aria-label="颜色容差" type="range" min="0" max="100" value="18"></label>
    <label>边缘柔化 <output id="bgFeatherValue">1 px</output><input id="bgFeather" aria-label="边缘柔化" type="range" min="0" max="12" step=".5" value="1"></label>
    <label class="bg-toggle"><input id="bgEdgeOnly" type="checkbox" checked> 只剔除与画面边缘相连的同色区域</label></div>
    <section class="bg-brush"><h3 class="section-title">笔刷修补</h3>
    <div class="bg-brush-modes"><button id="bgErase" type="button" aria-pressed="true">擦除背景</button><button id="bgRestore" type="button" aria-pressed="false">恢复原图</button></div>
    <label>笔刷大小 <output id="bgSizeValue">60 px</output><input id="bgSize" aria-label="去背景笔刷大小" type="range" min="2" max="600" value="60"></label>
    <label>笔刷硬度 <output id="bgHardnessValue">90%</output><input id="bgHardness" aria-label="去背景笔刷硬度" type="range" min="0" max="100" value="90"></label>
    <label id="bgScopeLabel">笔刷应用到 <select id="bgScope" aria-label="笔刷应用范围"><option value="frame">当前帧</option><option value="all">全部帧（固定区域）</option></select></label>
    <p id="bgFrameInfo" class="note"></p><button id="bgClearBrush" type="button">清除笔刷修补</button>
    <p class="note">左键涂抹，每一笔都可撤销；中键或空格＋左键拖动画布，滚轮缩放。</p></section>
    <div class="bg-bottom"><button id="bgCompare" type="button" aria-pressed="false">对比原图</button><button id="bgReset" type="button">重置去背景</button><button id="bgDownload" type="button">下载去背景 PNG</button></div>
    <p id="bgStatus" class="bg-status" role="status"></p>
    <p class="note">自动剔除会逐帧处理 GIF / 视频。人物移动时建议逐帧修补；导出的图片、ZIP 和 Pack 会使用去背景结果。</p>`;
  let mode='erase',stroke=null,cursor=null,busy=false,compare=false,rawImage=new Image(),rawSource='';
  const scratch=document.createElement('canvas');
  const active=()=>!pane.hidden;
  const frame=()=>role()?.animation?.state==='ready'?+$('motionFrame').value:0;
  const defaults=()=>({enabled:true,auto:false,color:[255,255,255],tolerance:18,feather:1,edgeOnly:true,strokes:[]});
  const configuration=r=>clone(r?.background||defaults());
  const token=r=>r?r.id+'|'+artworkRevision(r)+'|'+frame():'';
  const say=text=>{$('bgStatus').textContent=text};
  const toHex=c=>'#'+c.map(x=>Math.round(x).toString(16).padStart(2,'0')).join('');
  const fromHex=s=>[1,3,5].map(n=>parseInt(s.slice(n,n+2),16));
  function ensureRaw(){
    const r=role();if(!r)return;
    const src=r.animation?.state==='ready'?'./api/frame?id='+r.id+'&frame='+frame()+'&v='+encodeURIComponent(artworkRevision(r)):'./images/'+r.id+'.png?v='+encodeURIComponent(artworkRevision(r));
    if(src===rawSource)return;
    rawSource=src;rawImage=new Image();const next=rawImage;
    next.onload=()=>{if(rawImage===next&&active())draw()};next.onerror=()=>say('原图读取失败，请重新选择角色或帧');next.src=src;
  }
  const rawReady=()=>rawImage.complete&&rawImage.naturalWidth===role()?.width&&rawImage.naturalHeight===role()?.height;
  function setMode(value){mode=value;compare=false;render();draw()}
  function render(){
    const r=role(),cfg=configuration(r),animated=r?.animation?.state==='ready';
    for(const el of pane.querySelectorAll('button,input,select'))el.disabled=!r||busy;
    $('bgEnabled').checked=!!r?.background?.enabled;
    $('bgColor').value=toHex(cfg.color);$('bgTolerance').value=cfg.tolerance;$('bgFeather').value=cfg.feather;$('bgEdgeOnly').checked=cfg.edgeOnly;
    $('bgToleranceValue').textContent=cfg.tolerance;$('bgFeatherValue').textContent=cfg.feather+' px';
    $('bgScopeLabel').hidden=!animated;
    $('bgErase').setAttribute('aria-pressed',String(mode==='erase'));$('bgRestore').setAttribute('aria-pressed',String(mode==='restore'));$('bgPick').setAttribute('aria-pressed',String(mode==='pick'));
    $('bgCompare').setAttribute('aria-pressed',String(compare));$('bgCompare').textContent=compare?'返回去背景效果':'对比原图';
    $('bgDownload').textContent=animated?'下载当前帧透明 PNG':'下载去背景 PNG';
    const local=(cfg.strokes||[]).filter(s=>s.frame==null||s.frame===frame()).length;
    $('bgFrameInfo').textContent=r?(animated?'当前第 '+(frame()+1)+' / '+r.animation.frames+' 帧 · ':'')+'此画面应用 '+local+' 笔修补。':'';
    $('bgClearBrush').textContent=animated&&$('bgScope').value==='frame'?'清除本帧笔刷':'清除全部笔刷';
    canvas.classList.toggle('background-editing',active());
    if(active())ensureRaw();
  }
  async function commit(mutator,message){
    const r=role();if(!r||busy)return false;
    const cfg=configuration(r);mutator(cfg);snapshot();r.background=cfg;compare=false;busy=true;
    renderAll();say('正在更新去背景效果…');
    try{const ok=await persist();say(ok?message:'保存失败，请重试保存工程');return ok}
    finally{busy=false;render()}
  }
  $('bgDetect').onclick=async()=>{
    const r=role();if(!r||busy)return;stopMotion();const expected=token(r);busy=true;render();say('正在分析画面边缘颜色…');
    try{
      const response=await fetch('./api/background-detect?id='+r.id+'&frame='+frame()),result=await response.json();
      if(!response.ok)throw Error(result.error);if(token(role())!==expected)return;
      busy=false;
      if(result.transparentBorder){say('画面边缘已经透明，可以直接用笔刷继续修补。');return}
      await commit(cfg=>{cfg.enabled=true;cfg.auto=true;cfg.color=result.color},'已自动剔除背景。'+(result.confidence<.5?'边缘颜色较杂，可调节容差或用笔刷修补。':'可用擦除 / 恢复笔刷微调。'));
    }catch(error){say('识别失败：'+error.message)}finally{busy=false;render()}
  };
  $('bgEnabled').onchange=()=>commit(cfg=>cfg.enabled=$('bgEnabled').checked,'已更新去背景开关');
  $('bgColor').onchange=()=>commit(cfg=>{cfg.color=fromHex($('bgColor').value);cfg.auto=true;cfg.enabled=true},'已使用指定背景色');
  for(const [id,key,out,suffix] of [['bgTolerance','tolerance','bgToleranceValue',''],['bgFeather','feather','bgFeatherValue',' px']]){
    $(id).oninput=()=>$(out).textContent=$(id).value+suffix;
    $(id).onchange=()=>commit(cfg=>{cfg[key]=+$(id).value;cfg.auto=true;cfg.enabled=true},'已更新自动剔除参数');
  }
  $('bgEdgeOnly').onchange=()=>commit(cfg=>{cfg.edgeOnly=$('bgEdgeOnly').checked;cfg.auto=true;cfg.enabled=true},'已更新背景识别范围');
  $('bgErase').onclick=()=>setMode('erase');$('bgRestore').onclick=()=>setMode('restore');$('bgPick').onclick=()=>{setMode('pick');say('点击画布上的背景颜色，自动剔除相近颜色。')};
  $('bgSize').oninput=()=>{$('bgSizeValue').textContent=$('bgSize').value+' px';draw()};
  $('bgHardness').oninput=()=>$('bgHardnessValue').textContent=$('bgHardness').value+'%';
  $('bgScope').onchange=render;
  $('bgClearBrush').onclick=()=>commit(cfg=>{cfg.strokes=role()?.animation?.state==='ready'&&$('bgScope').value==='frame'?(cfg.strokes||[]).filter(s=>s.frame!==frame()):[]},'已清除指定笔刷，可撤销');
  $('bgReset').onclick=()=>commit(cfg=>{Object.assign(cfg,defaults());cfg.enabled=false},'已还原原图，所有去背景设置可通过撤销恢复');
  $('bgCompare').onclick=()=>{compare=!compare;render();draw()};
  $('bgDownload').onclick=async()=>{
    const r=role();if(!r||busy)return;
    try{const response=await fetch('./api/artwork',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:r.id,frame:frame(),background:r.background||{enabled:false}})});if(!response.ok)throw Error((await response.json()).error);
      const url=URL.createObjectURL(await response.blob()),link=document.createElement('a');link.href=url;link.download=r.name+'_去背景'+(r.animation?.state==='ready'?'_'+String(frame()+1).padStart(3,'0'):'')+'.png';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(error){say('下载失败：'+error.message)}
  };
  function paintPath(ctx,s){
    ctx.lineWidth=s.radius*2*scale;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=ctx.fillStyle='#fff';
    ctx.filter='blur('+(s.radius*(1-s.hardness/100)*.5*scale)+'px)';
    ctx.beginPath();s.points.forEach((p,i)=>i?ctx.lineTo(p[0]*scale,p[1]*scale):ctx.moveTo(p[0]*scale,p[1]*scale));ctx.stroke();
    if(s.points.length===1){ctx.beginPath();ctx.arc(s.points[0][0]*scale,s.points[0][1]*scale,s.radius*scale,0,Math.PI*2);ctx.fill()}
    ctx.filter='none';
  }
  function drawBackground(ctx,r){
    if(compare&&rawReady()){ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(rawImage,0,0,canvas.width,canvas.height)}
    if(stroke&&stroke.token===token(r)){
      ctx.save();
      if(stroke.mode==='erase'){ctx.globalCompositeOperation='destination-out';paintPath(ctx,stroke)}
      else if(rawReady()){
        scratch.width=canvas.width;scratch.height=canvas.height;const layer=scratch.getContext('2d');paintPath(layer,stroke);layer.globalCompositeOperation='source-in';layer.drawImage(rawImage,0,0,scratch.width,scratch.height);ctx.drawImage(scratch,0,0);
      }
      ctx.restore();
    }
    if(cursor&&!compare){ctx.save();ctx.beginPath();ctx.arc(cursor[0]*scale,cursor[1]*scale,mode==='pick'?6:+$('bgSize').value*.5*scale,0,Math.PI*2);ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.stroke();ctx.strokeStyle=mode==='restore'?'#267a58':'#b64e4e';ctx.lineWidth=1;ctx.stroke();ctx.restore()}
  }
  const consume=e=>{e.preventDefault();e.stopImmediatePropagation()};
  canvas.addEventListener('pointerdown',e=>{
    if(!active()||e.button!==0)return;consume(e);
    if(!role()||busy||!imageReady()||!rawReady()){say('画面正在加载，请稍后涂抹。');return}
    stopMotion();compare=false;const p=pointer(e),r=role();
    if(mode==='pick'){
      const sample=document.createElement('canvas');sample.width=sample.height=1;const ctx=sample.getContext('2d');ctx.drawImage(rawImage,Math.max(0,Math.min(r.width-1,p[0])),Math.max(0,Math.min(r.height-1,p[1])),1,1,0,0,1,1);const color=[...ctx.getImageData(0,0,1,1).data].slice(0,3);
      commit(cfg=>{cfg.color=color;cfg.auto=true;cfg.enabled=true},'已按取样颜色剔除背景');setMode('erase');return;
    }
    if((r.background?.strokes?.length||0)>=1000){say('笔刷已达 1000 笔，请先清除不需要的笔刷');return}
    stroke={mode,radius:+$('bgSize').value/2,hardness:+$('bgHardness').value,frame:r.animation?.state==='ready'&&$('bgScope').value==='frame'?frame():null,points:[p],token:token(r),pointerId:e.pointerId};
    canvas.setPointerCapture(e.pointerId);canvas.focus({preventScroll:true});cursor=p;draw();
  },true);
  canvas.addEventListener('pointermove',e=>{
    if(!active())return;consume(e);cursor=pointer(e);
    if(stroke&&stroke.pointerId===e.pointerId){const p=[Math.max(0,Math.min(role().width,cursor[0])),Math.max(0,Math.min(role().height,cursor[1]))],last=stroke.points.at(-1);if(Math.hypot(p[0]-last[0],p[1]-last[1])>Math.max(1,stroke.radius*.1)&&stroke.points.length<10000)stroke.points.push(p)}
    draw();
  },true);
  canvas.addEventListener('pointerup',e=>{
    if(!active())return;consume(e);if(!stroke)return;
    const saved=stroke;stroke=null;if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
    if(saved.token!==token(role())){draw();return}
    const {token:_,pointerId:__,...s}=saved;
    commit(cfg=>{cfg.enabled=true;cfg.strokes=cfg.strokes||[];cfg.strokes.push(s)},s.mode==='erase'?'已擦除，可撤销此笔':'已恢复原图区域，可撤销此笔');
  },true);
  const cancel=()=>{stroke=null;cursor=null;draw()};
  pane.addEventListener('pointerdown',()=>stopMotion());
  canvas.addEventListener('pointercancel',cancel);canvas.addEventListener('pointerleave',()=>{if(!stroke){cursor=null;draw()}});
  document.addEventListener('keydown',e=>{if(active()&&e.key==='Escape'){cancel();setMode('erase')}});
  const oldUpdate=updateChrome;updateChrome=function(){oldUpdate();render()};
  const oldMotion=updateMotion;updateMotion=function(){oldMotion();render()};
  const oldLoad=loadImage;loadImage=function(){oldLoad();if(active())ensureRaw()};
  window.PortraitBackground={active,painting:()=>!!stroke,draw:drawBackground,onTab:key=>{stroke=null;cursor=null;compare=false;if(key==='background'){$('tool').value='marks';render();say('先自动去背景，或直接使用笔刷。')}else canvas.classList.remove('background-editing')}};
})();
