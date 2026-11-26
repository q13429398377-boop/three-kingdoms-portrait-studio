/* The full video is retained once; this workspace changes only its output clip. */
(()=>{
  const pane=$('sidePanel-video'),desk=document.createElement('section');desk.id='videoWorkbench';desk.hidden=true;desk.setAttribute('aria-label','完整视频与输出片段');
  desk.innerHTML=`<div class="video-desk-heading"><div><b>完整视频</b><span id="videoSourceName"></span></div><span id="videoSourceInfo"></span></div>
    <div id="videoEmpty"><h3>导入视频后，在这里选择片段</h3><p>完整原视频保留，可随时重新选择要输出的 120 帧。</p><button id="videoImportButton" type="button" class="primary">导入视频</button></div>
    <div id="videoEditor" hidden><div id="videoSampleGate" hidden><p id="videoSampleNote"></p><button type="button" id="videoSampleDownload" class="primary">下载完整视频示例</button><progress id="videoDownloadProgress" max="1" hidden></progress></div><div class="video-desk-preview"><video id="sourceVideo" controls playsinline preload="metadata"></video></div>
    <div class="video-timeline-card"><div class="video-range-summary"><strong id="videoRangeTimes"></strong><span id="videoRangeCount"></span></div>
    <div id="videoRangeRail" class="video-range-rail"><div id="videoRangeWindow" class="video-range-window"><span>拖动选区</span></div></div>
    <label class="video-range-start">片段起点<input id="videoRangeStart" type="range" min="0" value="0" step="1" aria-label="视频片段起点"><output id="videoRangeStartFrame"></output></label>
    <div class="video-play-actions"><button type="button" id="videoPreviewSelection">播放所选片段</button><button type="button" id="videoUsePlayhead">以播放位置为起点</button><span>拖动整段选区；方向键可逐帧微调</span></div></div></div>`;
  document.querySelector('.workspace').append(desk);
  pane.innerHTML=`<h3 class="section-title">视频片段</h3><p class="note">先导入完整视频，再选择要输出的片段。原视频不会被截断。</p>
    <div id="videoOptions"><div class="video-source-stat"><span>原视频</span><strong id="videoFullDuration">—</strong></div>
    <label class="video-time-label">起始秒数<input id="videoRangeSeconds" type="number" min="0" step="0.0416666667"></label>
    <div class="video-source-stat"><span>结束位置</span><strong id="videoRangeEnd">—</strong></div>
    <div class="video-source-stat"><span>输出片段</span><strong id="videoRangeFrames">—</strong></div>
    <p class="note">24 帧/秒，最多 120 帧（5 秒）。短视频使用全部帧。</p>
    <button type="button" id="applyVideoRange" class="primary wide">应用所选片段</button><button type="button" id="resetVideoRange" class="wide">还原为当前输出片段</button>
    <progress id="videoApplyProgress" value="0" max="120" hidden></progress><p id="videoRangeStatus" role="status"></p>
    <p class="note">应用后更新预览与导出，角色路径和已完成的标定保留。再次选择并应用即可换片段。</p></div>`;
  const video=$('sourceVideo');video.muted=true;
  let active=false,busy=false,loadedKey='',loadedRole='',choice=null,playing=false,dragging=null,seekTask=Promise.resolve(),generation=0,dirty=false,sourceBlob='',sourceRequest=null;
  const allowedSamples=new Set();let sourceLoading=false;
  function releaseSource(){sourceRequest?.abort();sourceRequest=null;sourceLoading=false;if(sourceBlob){URL.revokeObjectURL(sourceBlob);sourceBlob=''}}
  const fmt=t=>Number(t).toFixed(2)+' 秒';
  const sourceKey=r=>r?.animation?.kind==='video'?r.id+':'+(r.animation.videoSourceId||r.sourceId||r.id):'';
  const currentStart=r=>r?.animation?.sourceStartFrame||0;
  const hasVideo=r=>r?.animation?.kind==='video'&&r.animation.state==='ready';
  function pause(){video.pause();playing=false;$('videoPreviewSelection').textContent='播放所选片段'}
  function seekStart(){const want=choice.startFrame,gen=generation;seekTask=seekTask.catch(()=>{}).then(async()=>{if(gen!==generation||!choice||want!==choice.startFrame)return;try{await seekVideoFrame(video,want/24)}catch(e){if(gen===generation)$('videoRangeStatus').textContent=e.message}})}
  function controls(){const off=busy||!choice;for(const id of ['applyVideoRange','resetVideoRange','videoPreviewSelection','videoUsePlayhead'])$(id).disabled=off;$('videoRangeStart').disabled=off||!choice.maxStart;$('videoRangeSeconds').disabled=off||!choice.maxStart;$('videoRangeRail').classList.toggle('is-disabled',off)}
  function select(start,seek=true,keepInput=false){
    if(!Number.isFinite(video.duration)||!hasVideo(role()))return;pause();choice=videoRangeModel(video.duration,start);dirty=choice.startFrame!==currentStart(role());
    $('videoRangeStart').max=choice.maxStart;$('videoRangeStart').value=choice.startFrame;
    $('videoRangeSeconds').max=choice.maxStart/24;if(!keepInput)$('videoRangeSeconds').value=choice.startSeconds.toFixed(4);
    $('videoRangeTimes').textContent=fmt(choice.startSeconds)+' — '+fmt(choice.endSeconds);$('videoRangeCount').textContent=choice.frames+' 帧 · '+(choice.frames/24).toFixed(2)+' 秒';
    $('videoRangeStartFrame').textContent='第 '+(choice.startFrame+1)+' 帧起';$('videoRangeEnd').textContent=fmt(choice.endSeconds);$('videoRangeFrames').textContent=choice.frames+' 帧';
    $('videoRangeWindow').style.left=choice.startFrame/choice.total*100+'%';$('videoRangeWindow').style.width=choice.frames/choice.total*100+'%';$('videoRangeWindow').querySelector('span').textContent=choice.maxStart?'拖动选区':'完整片段';
    $('videoRangeStatus').textContent=dirty?'待应用：预览与导出仍使用此前片段':'当前片段已用于预览与导出';controls();if(seek)seekStart();
  }
  function refresh(){
    if(!active||busy)return;const r=role();$('videoEmpty').hidden=hasVideo(r);$('videoEditor').hidden=!hasVideo(r);$('videoOptions').hidden=!hasVideo(r);
    if(!hasVideo(r)){pause();releaseSource();choice=null;loadedKey='';loadedRole='';generation++;video.removeAttribute('src');video.load();$('videoSourceName').textContent='';$('videoSourceInfo').textContent='';return}
    $('videoSourceName').textContent=r.name+' · '+(r.animation.originalFilename||r.originalFilename);
    const key=sourceKey(r);if(loadedKey===key)return;
    if(window.PortraitBrowser&&!window.PortraitSamples){$('videoRangeStatus').textContent='正在读取示例清单，请稍后重试；尚未下载完整视频';return}
    const sample=window.PortraitSamples?.video(r);
    $('videoSampleGate').hidden=!sample;$('videoDownloadProgress').hidden=true;$('videoSampleDownload').hidden=!sample;
    if(sample&&!allowedSamples.has(key)){
      pause();releaseSource();choice=null;video.removeAttribute('src');video.load();controls();
      $('videoSampleNote').textContent='完整视频示例 '+(sample.videoBytes/1048576).toFixed(1)+' MB，按需下载；只做图片或使用自己的素材无需下载。';
      $('videoRangeStatus').textContent='等待选择下载完整示例；当前静态预览可继续使用';$('videoSourceInfo').textContent='示例尚未下载';return;
    }
    pause();releaseSource();generation++;loadedKey=key;loadedRole=r.id;choice=null;controls();$('videoRangeStatus').textContent='读取完整视频…';$('videoSourceInfo').textContent='正在读取完整视频';
    video.onloadedmetadata=()=>{if(loadedKey!==key)return;$('videoFullDuration').textContent=fmt(video.duration);$('videoSourceInfo').textContent=fmt(video.duration)+' · 完整源视频';select(currentStart(role()))};
    video.onerror=()=>{if(loadedKey===key){$('videoRangeStatus').textContent='无法读取完整视频，请确认本地服务已更新且原视频文件仍在。';$('videoSourceInfo').textContent='完整视频未能读取'}};
    const source='./api/video-source?id='+encodeURIComponent(r.id)+'&source='+encodeURIComponent(key);
    if(window.PortraitBrowser){
      sourceRequest=new AbortController();const request=sourceRequest;
      sourceLoading=true;$('videoSampleDownload').hidden=true;
      const download=sample?window.PortraitDownloads.video(sample.video,(loaded,total)=>{if(sourceRequest!==request)return;$('videoDownloadProgress').hidden=false;$('videoDownloadProgress').max=total;$('videoDownloadProgress').value=loaded;$('videoSampleNote').textContent='完整视频 '+(loaded/1048576).toFixed(1)+' / '+(total/1048576).toFixed(1)+' MB · '+Math.floor(loaded/total*100)+'%';},request.signal):fetch(source,{signal:request.signal}).then(response=>{if(!response.ok)throw Error('完整视频读取失败');return response.blob()});
      download.then(blob=>{
        if(sourceRequest!==request||loadedKey!==key)return;sourceBlob=URL.createObjectURL(blob);video.src=sourceBlob;video.load();
      }).catch(error=>{if(error.name!=='AbortError'&&sourceRequest===request&&loadedKey===key){$('videoRangeStatus').textContent=error.message+'，已完成分块保留，可重试';loadedKey='';allowedSamples.delete(key);$('videoSampleDownload').hidden=false;$('videoSampleDownload').textContent='重试下载完整视频';}}).finally(()=>{if(sourceRequest===request)sourceLoading=false});
    }else{video.src=source;video.load()}
  }
  $('videoSampleDownload').onclick=()=>{allowedSamples.add(sourceKey(role()));loadedKey='';refresh()};
  $('videoRangeStart').oninput=e=>{if(!busy)select(+e.target.value)};
  $('videoRangeSeconds').oninput=e=>{if(!busy&&e.target.value!==''&&Number.isFinite(+e.target.value))select(+e.target.value*24,true,true)};
  $('videoRangeSeconds').onchange=e=>{if(!busy)select(+e.target.value*24)};
  const rail=$('videoRangeRail'),band=$('videoRangeWindow');
  rail.onpointerdown=e=>{if(busy||!choice?.maxStart||e.button!==0)return;e.preventDefault();const b=rail.getBoundingClientRect();if(!band.contains(e.target))select((e.clientX-b.left)/b.width*choice.total-choice.frames/2);dragging={x:e.clientX,start:choice.startFrame,width:b.width};rail.setPointerCapture(e.pointerId)};
  rail.onpointermove=e=>{if(dragging&&!busy)select(dragging.start+(e.clientX-dragging.x)/dragging.width*choice.total)};
  rail.onpointerup=rail.onpointercancel=()=>{dragging=null};
  video.ontimeupdate=()=>{if(playing&&choice&&video.currentTime>=choice.endSeconds-.015)pause()};
  $('videoPreviewSelection').onclick=async()=>{if(playing){pause();return}const gen=generation;try{await seekTask;if(!active||gen!==generation)return;await seekVideoFrame(video,choice.startSeconds);if(!active||gen!==generation)return;playing=true;$('videoPreviewSelection').textContent='暂停片段';await video.play()}catch(e){pause();$('videoRangeStatus').textContent=e.message}};
  $('videoUsePlayhead').onclick=()=>select(video.currentTime*24);$('resetVideoRange').onclick=()=>select(currentStart(role()));
  $('videoImportButton').onclick=()=>$('files').click();
  $('applyVideoRange').onclick=async()=>{
    if(busy||!choice)return;if(!dirty){$('videoRangeStatus').textContent='当前输出已是此片段，无需重复应用';return}
    pause();stopMotion();busy=true;controls();let token=null;const selected={...choice},id=loadedRole;
    // Lock other editing surfaces, while retaining a visible progress display.
    document.querySelector('.roster').inert=true;document.querySelector('.sidebar-tabs').inert=true;document.querySelector('.workspace>.title').inert=true;video.controls=false;document.body.setAttribute('aria-busy','true');
    $('videoApplyProgress').hidden=false;$('videoApplyProgress').value=0;
    try{
      if(!await persist())throw Error('工程尚未保存，未更换片段');await seekTask;
      const task=await api('./api/video-selection-begin',{id,startFrame:selected.startFrame});token=task.token;
      const canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;const ctx=canvas.getContext('2d');
      for(let i=0;i<task.frames;i++){
        await seekVideoFrame(video,task.startSeconds+i/24);ctx.drawImage(video,0,0,canvas.width,canvas.height);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('无法生成视频帧');
        const response=await fetch('./api/video-selection-frame?token='+token+'&index='+i,{method:'POST',body:blob});if(!response.ok)throw Error((await response.json()).error);
        $('videoApplyProgress').value=i+1;$('videoRangeStatus').textContent='准备片段 '+(i+1)+' / '+task.frames+' 帧';
      }
      const result=await api('./api/video-selection-commit',{token});token=null;project=result.project;history=[];future=[];$('motionFrame').value=0;renderAll();dirty=false;
      $('videoRangeStatus').textContent='已应用 '+fmt(selected.startSeconds)+' — '+fmt(selected.endSeconds)+'，标定与路径已保留';msg('视频片段已更新，可继续标定或导出');
    }catch(e){if(token)try{await api('./api/video-selection-abort',{token})}catch{}$('videoRangeStatus').textContent='未应用：'+e.message+'；原输出片段保留';msg('视频片段未能更新：'+e.message)}
    finally{busy=false;document.querySelector('.roster').inert=false;document.querySelector('.sidebar-tabs').inert=false;document.querySelector('.workspace>.title').inert=false;video.controls=true;document.body.setAttribute('aria-busy','false');$('videoApplyProgress').hidden=true;controls();}
  };
  for(const tab of document.querySelectorAll('.sidebar-tabs button')){const old=tab.onclick;tab.onclick=()=>{old();active=tab.id==='sideTab-video';document.body.classList.toggle('video-workspace-open',active);desk.hidden=!active;if(active){stopMotion();refresh()}else{pause();if(sourceLoading){releaseSource();allowedSamples.delete(loadedKey);loadedKey='';}}}};
  const oldRender=renderAll;renderAll=function(){oldRender();refresh()};
  window.PortraitVideo={open:()=>$('sideTab-video').click()};
  window.addEventListener('portrait-samples-ready',refresh);
})();
