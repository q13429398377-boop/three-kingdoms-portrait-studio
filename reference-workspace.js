/* Display-only reference surfaces. Never change crop marks or exported pixels. */
(() => {
  const wrap=$('canvas').parentElement, pane=$('sidePanel-reference');
  const storageKey='portrait-reference-view-v1';
  let saved={};try{saved=JSON.parse(localStorage.getItem(storageKey)||'{}')}catch{}
  // Upgrade the previous default once; keep explicitly changed strengths.
  if(!saved.opacityDefaultVersion&&Number(saved.opacity)===40)saved.opacity=25;
  const backgrounds=[['transparent','透明棋盘'],['paper','游戏白灰'],['ink','黑色水墨']];
  const layouts=[['overlay','半透明叠加'],['side','左右并排'],['wipe','滑动分割'],['quad','四窗口']];
  const perspectives=[['current','当前用途'],['full','完整立绘'],['head','头部近景'],['face','脸部细节']];
  const modes=[['art','我的立绘'],['reference','参考人物'],['blend','叠加对比']];
  const makeSelect=(id,label,items)=>{const s=document.createElement('select');s.id=id;s.setAttribute('aria-label',label);for(const [value,name] of items){const o=textNode('option',name);o.value=value;s.append(o)}return s};
  const makeButton=(text,action,title)=>{const b=textNode('button',text);b.type='button';b.onclick=action;if(title)b.title=title;return b};
  const section=(title)=>{const s=textNode('section','','reference-section');s.append(textNode('h3',title));return s};
  const settings=section('参考与对比');settings.id='referenceSettings';
  const bg=makeSelect('referenceBackdrop','参考背景',backgrounds),layout=makeSelect('referenceLayout','参考对比布局',layouts);
  for(const [name,control] of [['显示背景',bg],['对比布局',layout]]){const l=textNode('label',name);l.append(control);settings.append(l)}
  const linked=document.createElement('input');linked.type='checkbox';linked.id='referenceLinked';linked.checked=true;
  const linkLabel=textNode('label','','reference-linked');linkLabel.append(linked,document.createTextNode('联动拖动与缩放'));settings.append(linkLabel);
  const resetViews=makeButton('重置对比视图',()=>{views.forEach(v=>v.view={z:1,x:0,y:0});renderComparison()});resetViews.id='resetReferenceViews';settings.append(resetViews);
  settings.append(textNode('p','拖动像地图一样移动，滚轮围绕鼠标缩放。每窗可查看不同用途与细节、切换参考人物；这些视图和背景只用于对照，不会进入导出。'));
  pane.prepend(settings);
  document.querySelector('.reference-title').textContent='参考人物 · 当前用途';

  const floating=textNode('section','','canvas-reference-float');floating.id='referenceFloat';floating.dataset.viewportUi='true';floating.setAttribute('aria-label','画布参考快捷栏');
  floating.innerHTML='<div class="reference-float-handle"><strong>参考调节</strong><span>拖动标题移动</span><button type="button" id="resetReferenceFloat" title="复位参考浮窗" aria-label="复位参考浮窗">↺</button></div><div class="reference-float-fields"><label>人物<select id="quickReference" aria-label="快速切换参考人物"></select></label><div class="reference-quick-nav"><button type="button" id="previousReference" aria-label="上一位参考人物">←</button><button type="button" id="nextReference" aria-label="下一位参考人物">→</button><button type="button" id="toggleReference">隐藏参考</button></div><label class="reference-quick-alpha">透明度<input id="quickReferenceOpacity" aria-label="参考透明度" type="range" min="5" max="100" value="25"><output id="quickReferenceOpacityValue">25%</output></label><label>背景<select id="quickReferenceBackdrop" aria-label="快速切换参考背景"></select></label></div>';
  wrap.append(floating);$('quickReferenceBackdrop').innerHTML=bg.innerHTML;
  const footer=document.querySelector('.sidebar-footer');footer.id='canvasCalibration';footer.dataset.viewportUi='true';footer.classList.add('canvas-calibration-float');wrap.append(footer);
  const footerTitle=textNode('strong','标定');footerTitle.className='canvas-calibration-title';footer.prepend(footerTitle);

  // Keep path actions above the potentially long path list.
  const pathActions=textNode('div','','path-top-actions');pathActions.append($('editTargetPaths'),$('downloadTargetPaths'));$('sidePanel-paths').prepend(pathActions);
  const pathForm=$('pathForm'),pathTop=textNode('div','','path-edit-top-actions');pathTop.append($('generatePaths'),$('savePaths'));pathForm.querySelector('.dialog-title').after(pathTop);

  let selectedBackdrop=backgrounds.some(x=>x[0]===saved.backdrop)?saved.backdrop:'transparent';
  let activeTab='edit',frameRequest=0,views=[],floatPosition=null;
  const referenceCache=new Map();
  const stage=textNode('section','','reference-compare-stage');stage.id='referenceCompareStage';stage.dataset.viewportUi='true';stage.hidden=true;stage.setAttribute('aria-label','多视图参考对比');wrap.append(stage);
  const persistView=()=>{try{localStorage.setItem(storageKey,JSON.stringify({backdrop:selectedBackdrop,opacity:+$('referenceOpacity').value,character:$('referenceChoice').value,opacityDefaultVersion:2}))}catch{}};
  function syncControls(){
    $('quickReference').value=$('referenceChoice').value;$('quickReferenceOpacity').value=$('referenceOpacity').value;
    $('quickReferenceOpacityValue').textContent=$('referenceOpacity').value+'%';
    $('toggleReference').textContent=$('referenceMode').value==='off'?'显示参考':'隐藏参考';
    $('toggleReference').setAttribute('aria-pressed',String($('referenceMode').value!=='off'));
    bg.value=selectedBackdrop;$('quickReferenceBackdrop').value=selectedBackdrop;
    document.body.dataset.referenceBackdrop=selectedBackdrop;
  }
  function setBackdrop(value){selectedBackdrop=value;syncControls();persistView()}
  bg.onchange=()=>setBackdrop(bg.value);$('quickReferenceBackdrop').onchange=()=>setBackdrop($('quickReferenceBackdrop').value);
  function changeReference(value){$('referenceChoice').value=value;if(value&&$('referenceMode').value==='off')$('referenceMode').value='overlay';preview();syncControls();persistView();schedule()}
  $('quickReference').onchange=()=>changeReference($('quickReference').value);
  for(const [id,step] of [['previousReference',-1],['nextReference',1]])$(id).onclick=()=>{const opts=[...$('referenceChoice').options].map(o=>o.value).filter(Boolean);if(!opts.length)return;changeReference(opts[(opts.indexOf($('referenceChoice').value)+step+opts.length)%opts.length])};
  $('quickReferenceOpacity').oninput=()=>{$('referenceOpacity').value=$('quickReferenceOpacity').value;$('referenceOpacity').oninput();syncControls();persistView();schedule()};
  $('toggleReference').onclick=()=>{$('referenceMode').value=$('referenceMode').value==='off'?'overlay':'off';draw();syncControls();schedule()};
  $('referenceChoice').addEventListener('change',()=>{syncControls();persistView();schedule()});
  $('referenceOpacity').addEventListener('input',()=>{syncControls();persistView();schedule()});
  $('referenceMode').addEventListener('change',()=>{syncControls();schedule()});

  function keyFor(view){return {full:'composites_large_panel',head:'stills_bobbleheads_faces_large',face:'stills_mini_faces_large'}[view]||$('purpose').value}
  function refFor(id,key){
    if(!id)return null;const url=referenceUrl(id,key);
    if(!referenceCache.has(url)){const img=new Image();img.onload=()=>{if(!referenceCompatible(img,key))img.dataset.failed='1';schedule()};img.onerror=()=>{img.dataset.failed='1';schedule()};img.src=url;referenceCache.set(url,img);if(referenceCache.size>40)referenceCache.delete(referenceCache.keys().next().value)}
    return referenceCache.get(url);
  }
  function transform(v,next,point={x:.5,y:.5}){
    next=Math.max(.25,Math.min(8,next));const ratio=next/v.view.z;
    const nextView={z:next,x:point.x-.5-(point.x-.5-v.view.x)*ratio,y:point.y-.5-(point.y-.5-v.view.y)*ratio};
    for(const target of (linked.checked?views:[v]))target.view={...nextView};renderComparison();
  }
  function panBy(v,dx,dy,start=v.view){const next={...start,x:start.x+dx,y:start.y+dy};for(const target of (linked.checked?views:[v]))target.view={...next};renderComparison()}
  function makeView(index,perspective,mode){
    const card=textNode('section','','reference-view-card'),bar=textNode('div','','reference-view-toolbar');
    const view=makeSelect('referenceView'+index,'窗口 '+(index+1)+' 视角',perspectives);view.value=perspective;
    const source=makeSelect('referenceSource'+index,'窗口 '+(index+1)+' 图层',modes);source.value=mode;
    const person=makeSelect('referencePerson'+index,'窗口 '+(index+1)+' 参考人物',[['','跟随快捷栏'],...(references||[]).map(r=>[r.id,r.name])]);
    const tools=textNode('div','','reference-view-navigation'),out=textNode('output','100%');out.id='referenceZoom'+index;
    const c=document.createElement('canvas');c.tabIndex=0;c.setAttribute('aria-label','对比窗口 '+(index+1)+'，拖动平移、滚轮缩放');
    const viewport=textNode('div','','reference-view-viewport'),status=textNode('p','','reference-view-status');status.setAttribute('role','status');viewport.append(c,status);
    const v={index,card,view:{z:1,x:0,y:0},perspective:view,source,person,canvas:c,status,output:out,split:.5};
    tools.append(makeButton('−',()=>transform(v,v.view.z/1.25),'缩小窗口 '+(index+1)),out,makeButton('+',()=>transform(v,v.view.z*1.25),'放大窗口 '+(index+1)),makeButton('复位',()=>{for(const t of (linked.checked?views:[v]))t.view={z:1,x:0,y:0};renderComparison()}));
    bar.append(view,source,person);card.append(bar,viewport,tools);view.onchange=()=>{v.view={z:1,x:0,y:0};renderComparison()};source.onchange=person.onchange=renderComparison;
    let dragView=null;
    c.addEventListener('pointerdown',e=>{if(e.button!==0&&e.button!==1)return;e.preventDefault();c.focus({preventScroll:true});dragView={x:e.clientX,y:e.clientY,start:{...v.view},id:e.pointerId};c.setPointerCapture(e.pointerId)});
    c.addEventListener('pointermove',e=>{if(!dragView||dragView.id!==e.pointerId)return;panBy(v,(e.clientX-dragView.x)/c.clientWidth,(e.clientY-dragView.y)/c.clientHeight,dragView.start)});
    const end=()=>{dragView=null};c.addEventListener('pointerup',end);c.addEventListener('pointercancel',end);c.addEventListener('lostpointercapture',end);
    c.addEventListener('wheel',e=>{e.preventDefault();const r=c.getBoundingClientRect();transform(v,v.view.z*Math.exp(-Math.max(-200,Math.min(200,e.deltaY))*.002),{x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height})},{passive:false});
    c.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','-','0'].includes(e.key))return;e.preventDefault();if(e.key==='+')transform(v,v.view.z*1.25);else if(e.key==='-')transform(v,v.view.z/1.25);else if(e.key==='0'){v.view={z:1,x:0,y:0};renderComparison()}else panBy(v,e.key==='ArrowLeft'?-.05:e.key==='ArrowRight'?.05:0,e.key==='ArrowUp'?-.05:e.key==='ArrowDown'?.05:0)});
    if(layout.value==='wipe'){
      source.hidden=true;const split=document.createElement('input');split.type='range';split.min=0;split.max=100;split.value=50;split.id='referenceWipe';split.setAttribute('aria-label','滑动分割位置');split.oninput=()=>{v.split=+split.value/100;renderComparison()};
      const label=textNode('label','我的立绘');label.className='reference-wipe-control';label.append(split,textNode('span','参考人物'));card.append(label);
    }
    stage.append(card);return v;
  }
  function buildViews(){
    stage.replaceChildren();views=[];stage.dataset.layout=layout.value;
    const configs=layout.value==='quad'?[['current','art'],['current','reference'],['full','blend'],['head','blend']]:layout.value==='side'?[['current','art'],['current','reference']]:[['current','blend']];
    configs.forEach((args,i)=>views.push(makeView(i,...args)));updateVisibility();
  }
  function renderComparison(){
    if(stage.hidden)return;const r=role();
    for(const v of views){
      const c=v.canvas,w=c.clientWidth,h=c.clientHeight;if(!w||!h)continue;
      const dpr=Math.min(devicePixelRatio||1,2);c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);const ctx=c.getContext('2d');ctx.scale(dpr,dpr);
      const key=keyFor(v.perspective.value),size=outputs?.[key]?.size||[1600,1500];
      const fit=Math.min((w-24)/size[0],(h-24)/size[1])*v.view.z,dw=size[0]*fit,dh=size[1]*fit,x=(w-dw)/2+v.view.x*w,y=(h-dh)/2+v.view.y*h;
      const ref=refFor(v.person.value||$('referenceChoice').value,key),hasRef=referenceCompatible(ref,key),hasArt=r&&imageReady(r),visible=$('referenceMode').value!=='off';
      const drawArt=()=>{if(!hasArt)return;const box=boxFor(r,key);ctx.drawImage(image,...box,x,y,dw,dh)};
      const drawRef=alpha=>{if(!hasRef||!visible)return;ctx.save();ctx.globalAlpha=alpha;ctx.drawImage(ref,x,y,dw,dh);ctx.restore()};
      if(layout.value==='wipe'){drawArt();ctx.save();ctx.beginPath();ctx.rect(w*v.split,0,w*(1-v.split),h);ctx.clip();ctx.clearRect(w*v.split,0,w*(1-v.split),h);drawRef(1);ctx.restore();ctx.fillStyle='#c49b50';ctx.fillRect(w*v.split-1,0,2,h)}
      else if(v.source.value==='art')drawArt();else if(v.source.value==='reference')drawRef(1);else{drawArt();drawRef(+$('referenceOpacity').value/100)}
      v.output.textContent=Math.round(v.view.z*100)+'%';c.dataset.viewX=v.view.x.toFixed(3);c.dataset.viewY=v.view.y.toFixed(3);c.dataset.zoom=v.view.z.toFixed(3);
      const needsRef=layout.value==='wipe'||v.source.value!=='art',needsArt=layout.value==='wipe'||v.source.value!=='reference';
      v.status.textContent=needsArt&&!hasArt?'等待导入立绘':needsRef&&!visible?'参考已隐藏':needsRef&&!ref?'请选择参考人物':needsRef&&ref?.dataset.failed?'此参考图片暂不可用':needsRef&&!hasRef?'正在载入参考…':'';v.status.hidden=!v.status.textContent;
    }
  }
  function schedule(){if(frameRequest)return;frameRequest=requestAnimationFrame(()=>{frameRequest=0;renderComparison()})}
  function updateVisibility(){
    const hidden=['background','export','video'].includes(activeTab);floating.hidden=hidden;footer.hidden=hidden;
    stage.hidden=activeTab!=='reference'||layout.value==='overlay';wrap.classList.toggle('reference-comparing',!stage.hidden);
    renderComparison();
  }
  layout.onchange=()=>{if(activeTab!=='reference')$('sideTab-reference').click();buildViews()};
  for(const tab of document.querySelectorAll('.sidebar-tabs button')){const previous=tab.onclick;tab.onclick=()=>{previous();activeTab=tab.id.replace('sideTab-','');updateVisibility()}}
  const previousDraw=draw;draw=function(){previousDraw();schedule()};
  const previousPreview=preview;preview=function(){previousPreview();syncControls();schedule()};
  const resize=new ResizeObserver(()=>{placeFloat();schedule()});resize.observe(wrap);
  function placeFloat(){if(!floatPosition||!wrap.clientWidth||!wrap.clientHeight||floating.hidden)return;const maxX=Math.max(8,wrap.clientWidth-floating.offsetWidth-8),maxY=Math.max(8,wrap.clientHeight-floating.offsetHeight-footer.offsetHeight-30);floatPosition.x=Math.max(8,Math.min(maxX,floatPosition.x));floatPosition.y=Math.max(8,Math.min(maxY,floatPosition.y));floating.style.left=floatPosition.x+'px';floating.style.top=floatPosition.y+'px'}
  let moving=null;const handle=floating.querySelector('.reference-float-handle');
  handle.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('button'))return;e.preventDefault();const a=floating.getBoundingClientRect(),b=wrap.getBoundingClientRect();moving={id:e.pointerId,x:e.clientX,y:e.clientY,left:a.left-b.left,top:a.top-b.top};handle.setPointerCapture(e.pointerId)});
  handle.addEventListener('pointermove',e=>{if(!moving||moving.id!==e.pointerId)return;floatPosition={x:moving.left+e.clientX-moving.x,y:moving.top+e.clientY-moving.y};placeFloat()});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(event,()=>moving=null);
  $('resetReferenceFloat').onclick=()=>{floatPosition=null;floating.style.removeProperty('left');floating.style.removeProperty('top')};
  window.portraitStudioReady.then(()=>{
    $('quickReference').innerHTML=$('referenceChoice').innerHTML;
    if(references.some(r=>r.id===saved.character))$('referenceChoice').value=saved.character;
    $('referenceMode').value='overlay';$('referenceOpacity').value=Math.max(5,Math.min(100,Number(saved.opacity)||25));$('referenceOpacityValue').textContent=$('referenceOpacity').value+'%';
    syncControls();persistView();buildViews();preview();
  });
})();
