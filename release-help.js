/* Shared sample notice; it belongs to the workspace, never to exported art. */
(()=>{
  const notice=document.createElement('p');notice.id='sampleMaterialNotice';notice.className='sample-material-notice';notice.hidden=true;
  document.querySelector('.workspace>.title').after(notice);
  const previous=renderAll;
  function refresh(){const text=baseRole()?.sampleNotice||'';notice.hidden=!text;notice.textContent=text;}
  renderAll=function(){previous();refresh()};window.portraitStudioReady.then(refresh).catch(()=>{});
})();
