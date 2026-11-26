/* Add future Workshop showcases here; the layout grows with this list. */
const creatorMods=[
  {id:'3839590690',name:'深庭纪事｜内廷经营与纳妾'},
  {id:'3839537489',name:'Yellow Turbans, Nanman & Girls'},
  {id:'3773807745',name:'Generic Water, Earth & Metal'},
  {id:'3773791038',name:'Fire & Wood Generic Female General Generator'},
  {id:'3765904651',name:'[ROTK Style] Female Portraits | Named Characters'}
];
// Public feedback address confirmed by the author.
const feedbackContact={email:'972641118@qq.com'};

function connectCommunityDialog(dialog,trigger,closeButton){
  document.body.append(dialog);
  trigger.onclick=()=>dialog.showModal();
  closeButton.onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{
    const r=dialog.getBoundingClientRect();
    if(e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dialog.close();
  });
}

(()=>{
  const dialog=document.createElement('dialog');dialog.id='creatorModsDialog';dialog.setAttribute('aria-labelledby','creatorModsTitle');
  dialog.innerHTML='<div class="dialog-title"><div><p class="community-eyebrow">M62E3 · STEAM WORKSHOP</p><h2 id="creatorModsTitle">我们的其他模组</h2></div><button type="button" aria-label="关闭模组展示">×</button></div><p class="community-intro">探索更多全面战争三国作品。点击名称可前往对应的创意工坊页面。</p><div class="creator-mod-list"></div><a class="creator-workshop" href="https://steamcommunity.com/profiles/76561198426816430/myworkshopfiles/" target="_blank" rel="noopener noreferrer">查看全部创意工坊作品 ↗</a>';
  const list=dialog.querySelector('.creator-mod-list');
  for(const mod of creatorMods){
    const link=document.createElement('a');link.href='https://steamcommunity.com/sharedfiles/filedetails/?id='+mod.id;link.target='_blank';link.rel='noopener noreferrer';
    const cover=document.createElement('img'),name=document.createElement('b'),arrow=document.createElement('span');
    cover.className='mod-cover';cover.src='assets/mods/'+mod.id+'.jpg';cover.alt=mod.name+' 模组封面';cover.width=64;cover.height=64;cover.decoding='async';
    name.textContent=mod.name;arrow.textContent='↗';arrow.setAttribute('aria-hidden','true');
    link.append(cover,name,arrow);list.append(link);
  }
  connectCommunityDialog(dialog,document.getElementById('openCreatorMods'),dialog.querySelector('button'));
})();

(()=>{
  const dialog=document.createElement('dialog');
  dialog.id='feedbackDialog';dialog.setAttribute('aria-labelledby','feedbackTitle');
  dialog.innerHTML=`<div class="dialog-title"><div><p class="community-eyebrow">全面战争三国立绘生成器</p><h2 id="feedbackTitle">问题反馈</h2></div><button type="button" aria-label="关闭问题反馈">×</button></div>
    <p class="community-intro">遇到问题或有改进建议，可以通过邮件告诉我们。</p>
    <section class="feedback-email-card" aria-labelledby="feedbackEmailTitle"><h3 id="feedbackEmailTitle">反馈邮箱</h3><p class="feedback-address"></p><div class="feedback-actions"><button type="button" id="copyFeedbackEmail">复制邮箱</button><a id="writeFeedbackEmail" class="button primary">写邮件</a></div><p class="feedback-hint">“写邮件”会打开你的邮箱应用；也可以复制地址，在常用邮箱中撰写并发送。</p></section>
    <section class="feedback-guide" aria-labelledby="feedbackGuideTitle"><h3 id="feedbackGuideTitle">怎样反馈更清楚</h3><ol><li>说明出问题的操作步骤，以及你希望得到的结果。</li><li>附上问题截图、报错文字和使用的浏览器。</li><li>若涉及裁切或导出，请注明角色、用途与导出格式。</li></ol><button type="button" id="copyFeedbackTemplate">复制反馈模板</button></section>
    <p class="feedback-status" role="status" aria-live="polite"></p>`;
  const email=feedbackContact.email.trim();
  const address=dialog.querySelector('.feedback-address');
  const copyEmail=dialog.querySelector('#copyFeedbackEmail');
  const writeEmail=dialog.querySelector('#writeFeedbackEmail');
  const template='问题描述：\n\n操作步骤：\n1. \n2. \n\n预期结果：\n实际结果：\n\n浏览器：\n角色 / 用途 / 导出格式：\n\n附件：请附上问题截图或报错信息。';
  address.textContent=email||'反馈邮箱待补充';
  copyEmail.disabled=!email;writeEmail.hidden=!email;
  if(email)writeEmail.href='mailto:'+email+'?subject='+encodeURIComponent('全面战争三国立绘生成器 · 问题反馈')+'&body='+encodeURIComponent(template);
  const status=dialog.querySelector('.feedback-status');
  async function copyText(value,message){
    try{await navigator.clipboard.writeText(value);status.textContent=message;}
    catch{status.textContent='未能自动复制，请选中文本后手动复制。';}
  }
  copyEmail.onclick=()=>copyText(email,'邮箱已复制，可以粘贴到收件人地址。');
  dialog.querySelector('#copyFeedbackTemplate').onclick=()=>copyText(template,'反馈模板已复制，请粘贴到邮件正文并补充详情。');
  dialog.addEventListener('close',()=>{status.textContent=''});
  connectCommunityDialog(dialog,document.getElementById('openFeedback'),dialog.querySelector('[aria-label="关闭问题反馈"]'));
})();
