/* View-only navigation: no access to project marks, crop boxes or persistence. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.PortraitViewport=factory()})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  const scaleFor=(width,zoom)=>Math.min(1,700/width)*zoom/65;
  function zoomAt(view,nextZoom,width,anchor){
    nextZoom=clamp(nextZoom,5,400);
    const ratio=scaleFor(width,nextZoom)/scaleFor(width,view.zoom);
    return {zoom:nextZoom,x:anchor.x-(anchor.x-view.x)*ratio,y:anchor.y-(anchor.y-view.y)*ratio};
  }
  function create({canvas,wrap,zoom,tool,readout,getRole,isReady,isEditing,draw}){
    let view={x:0,y:0,zoom:Number(zoom.value)},pan=null,space=false;
    zoom.step='any';wrap.classList.add('free-viewport');
    const consume=e=>{e.preventDefault();e.stopPropagation()};
    const point=e=>{const rect=wrap.getBoundingClientRect();return {x:e.clientX-rect.left-wrap.clientLeft,y:e.clientY-rect.top-wrap.clientTop}};
    const cursor=()=>{wrap.classList.toggle('pan-ready',space||tool.value==='pan');wrap.classList.toggle('panning',!!pan)};
    function place(){
      canvas.style.left=view.x+'px';canvas.style.top=view.y+'px';
      wrap.scrollLeft=0;wrap.scrollTop=0;
      const r=getRole();if(readout)readout.textContent=r?Math.round(scaleFor(r.width,view.zoom)*100)+'%':'—';
      cursor();
    }
    function end(){const id=pan?.id;pan=null;if(id!==undefined&&wrap.hasPointerCapture(id))wrap.releasePointerCapture(id);cursor()}
    function setZoom(value,anchor={x:wrap.clientWidth/2,y:wrap.clientHeight/2}){
      const r=getRole();if(!r||!isReady()||isEditing()){zoom.value=view.zoom;return}
      view=zoomAt(view,value,r.width,anchor);zoom.value=view.zoom;place();draw();
    }
    function focus(region,head=false){
      const r=getRole();if(!r||!isReady())return;
      end();const width=wrap.clientWidth,height=wrap.clientHeight,factor=head ? .78 : 1;
      if(width<40||height<40)return;
      const targetScale=Math.min((width-32)*factor/region[2],(height-32)*factor/region[3]);
      view.zoom=clamp(65*targetScale/Math.min(1,700/r.width),5,400);zoom.value=view.zoom;
      const s=scaleFor(r.width,view.zoom);
      view.x=width/2-(region[0]+region[2]/2)*s;view.y=height/2-(region[1]+region[3]/2)*s;
      wrap.style.padding='0';place();draw();
    }
    wrap.addEventListener('pointerdown',e=>{
      if(e.target.closest?.('[data-viewport-ui]'))return;
      if(!getRole()||!isReady()||isEditing()||pan)return;
      if(e.button!==1&&!(e.button===0&&(space||tool.value==='pan')))return;
      consume(e);canvas.focus({preventScroll:true});
      pan={id:e.pointerId,point:point(e),x:view.x,y:view.y};wrap.setPointerCapture(e.pointerId);cursor();
    },true);
    wrap.addEventListener('pointermove',e=>{
      if(!pan||pan.id!==e.pointerId)return;consume(e);const p=point(e);
      view.x=pan.x+p.x-pan.point.x;view.y=pan.y+p.y-pan.point.y;place();draw();
    },true);
    for(const name of ['pointerup','pointercancel','lostpointercapture'])wrap.addEventListener(name,e=>{if(pan?.id!==e.pointerId)return;consume(e);end()},true);
    wrap.addEventListener('wheel',e=>{
      if(e.target.closest?.('[data-viewport-ui]'))return;
      if(!getRole()||!isReady())return;consume(e);if(pan||isEditing())return;
      const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?wrap.clientHeight:1);
      setZoom(view.zoom*Math.exp(-clamp(pixels,-240,240)*.0015),point(e));
    },{capture:true,passive:false});
    wrap.addEventListener('auxclick',e=>{if(e.button===1)consume(e)});
    const editable=e=>e.target?.closest?.('input,select,textarea,button,[contenteditable="true"],dialog,[data-viewport-ui]');
    document.addEventListener('keydown',e=>{
      if(editable(e))return;
      if(e.code==='Space'&&(wrap.matches(':hover')||wrap.contains(document.activeElement))){consume(e);space=true;cursor()}
      if(e.key==='Escape'){end();space=false;cursor()}
      if(tool.value==='pan'&&wrap.contains(document.activeElement)&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
        consume(e);const step=e.shiftKey?100:30;view.x+=e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0;view.y+=e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0;place();draw();
      }
    },true);
    document.addEventListener('keyup',e=>{if(e.code==='Space'){space=false;cursor()}});
    window.addEventListener('blur',()=>{space=false;end()});
    tool.addEventListener('change',cursor);
    zoom.oninput=()=>setZoom(Number(zoom.value));
    return {place,focus,setZoom};
  }
  return {scaleFor,zoomAt,create};
});
