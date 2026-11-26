/* Shared calibration math used by the editor and regression checks. */
(function(root){
  function initialMarks(width,height,profile){
    const marks={};for(const [key,value] of Object.entries(profile.initialMarks))marks[key]=Array.isArray(value)?[value[0]*width,value[1]*height]:value*(key.endsWith('X')?width:height);
    return {...marks,basis:'eyes-v1',centerRule:profile.version,soleKnown:false,confirmed:false};
  }
  function center(role,key){return role.headCenters?.[key]??role.marks.faceX}
  function moveCenter(role,key,x,shared=false){
    if(!Number.isFinite(x))return;
    if(shared){
      const delta=x-role.marks.faceX;role.marks.faceX=x;
      for(const [use,box] of Object.entries(role.overrides||{}))if(role.headCenters?.[use]===undefined)box[0]+=delta;
    }else{
      const delta=x-center(role,key);role.headCenters=role.headCenters||{};role.headCenters[key]=x;
      if(role.overrides?.[key])role.overrides[key][0]+=delta;
    }
  }
  function syncCenters(role,key,keys){
    const x=center(role,key);
    for(const use of keys)if(role.overrides?.[use])role.overrides[use][0]+=x-center(role,use);
    role.marks.faceX=x;role.headCenters={};
  }
  function resetCenter(role,key){
    const delta=role.marks.faceX-center(role,key);if(role.overrides?.[key])role.overrides[key][0]+=delta;
    if(role.headCenters)delete role.headCenters[key];
  }
  function headRegion(role){
    const m=role.marks,y=(m.leftEye[1]+m.rightEye[1])/2,unit=Math.max(8,m.chinY-y),x=(m.leftEye[0]+m.rightEye[0])/2;
    return [x-unit*1.4,y-unit*1.3,unit*2.8,unit*2.8];
  }
  function confirm(role,key,frameOnly=false){
    role.reviewed=role.reviewed||[];if(!role.reviewed.includes(key))role.reviewed.push(key);
    if(!frameOnly){role.marks.soleKnown=true;role.marks.confirmed=true;role.marks.needsEyeReview=false}
  }
  function confirmAll(role,key,keys){
    const m=role.marks,y=(m.leftEye[1]+m.rightEye[1])/2,x=center(role,key);
    if(![y,m.chinY,m.soleY,m.soleX,x].every(Number.isFinite))throw Error('请先定位有效的眼线、下巴、头部中心线和鞋底线');
    if(m.chinY-y<=4)throw Error('下巴需要在眼线下方，且相距超过 4 像素');
    if(m.soleY<=m.chinY)throw Error('鞋底线需要在下巴下方');
    if(role.mode==='child'&&!role.overrides?.composites_large_panel)throw Error('儿童完整立绘需要先设置裁切框，再标定全部用途');
    // Use the active blue line even after the first confirmation. Manual crop
    // overrides must not hide the new anchors; the approved templates stay intact.
    syncCenters(role,key,keys);
    role.overrides=role.mode==='child'?{composites_large_panel:role.overrides.composites_large_panel}:{};
    confirm(role,key);role.reviewed=[...new Set(keys)];
  }
  root.PortraitCalibration={initialMarks,center,moveCenter,syncCenters,resetCenter,headRegion,confirm,confirmAll};
  if(typeof module!=='undefined')module.exports=root.PortraitCalibration;
})(globalThis);
