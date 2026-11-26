/* Shared frame-range and seeking helpers for the retained full-video workspace. */
const videoRangeModel=(duration,start=0)=>{
  if(!Number.isFinite(duration)||duration<=0)throw Error('视频时长无效');
  const fps=24,total=Math.max(1,Math.ceil(duration*fps-1e-7)),frames=Math.min(120,total);
  const first=Math.max(0,Math.min(total-frames,Math.round(Number(start)||0)));
  return {fps,total,frames,startFrame:first,startSeconds:first/fps,endSeconds:Math.min(duration,(first+frames)/fps),maxStart:total-frames};
};
async function seekVideoFrame(video,time){
  const target=Math.max(0,Math.min(time,video.duration-.001));
  if(Math.abs(video.currentTime-target)<.0001&&video.readyState>=2)return;
  await new Promise((resolve,reject)=>{
    const done=error=>{clearTimeout(timer);video.removeEventListener('seeked',ok);video.removeEventListener('error',bad);error?reject(error):resolve()};
    const ok=()=>done(Math.abs(video.currentTime-target)>.04?Error('视频未能跳转到所选时间，请等待完整视频加载后重试'):null),bad=()=>done(Error('无法解码此处的视频画面'));
    const timer=setTimeout(()=>done(Error('跳转视频帧超时')),15000);
    video.addEventListener('seeked',ok);video.addEventListener('error',bad);video.currentTime=target;
  });
}
