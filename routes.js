/* Browser-only path recipes. These generate candidates, not proof of game assets. */
(function(root){
  const moods=['norm','angry','happy'], categories=['bobbleheads','halfbody_large','halfbody_small','mini','unitcards'];
  function normalize(value){
    const path=String(value||'').trim().replaceAll('\\','/').replace(/^ui\/characters\//i,'ui/characters/');
    if(!/^ui\/characters\/[A-Za-z0-9_/-]+\.png$/i.test(path)||path.includes('//')||path.split('/').includes('..'))throw Error('请填写 ui/characters/ 开头的完整 PNG 游戏路径');
    return path;
  }
  function parse(value){
    const path=normalize(value);
    let m=/^ui\/characters\/(.+?)\/stills\/(bobbleheads|halfbody_large|halfbody_small|mini|unitcards)\/(faces\/)?(large\/)?([^/]+)\.png$/i.exec(path);
    if(m)return {path,kind:'still',prefix:m[1],category:m[2].toLowerCase(),faces:!!m[3],large:!!m[4],card:m[5],key:'stills_'+m[2].toLowerCase()+'_faces'+(m[4]?'_large':''),mood:null,panel:null};
    m=/^ui\/characters\/(.+?)\/composites\/(?:faces\/([^/]+)\/)?(large_panel|small_panel)\/(norm|angry|happy)\/([^/]+)\.png$/i.exec(path);
    if(m)return {path,kind:'panel',prefix:m[1],card:m[2]||m[1].split('/').at(-1),faces:!!m[2],panel:m[3].toLowerCase(),mood:m[4].toLowerCase(),file:m[5],key:'composites_large_panel'};
    throw Error('未识别用途：请使用 stills 头像路径或 composites 完整立绘路径');
  }
  function binding(path){const item=parse(path);return {gamePath:item.path.replaceAll('/','\\'),key:item.key,mood:item.mood,panel:item.panel,...(item.kind==='panel'?{layer:item.file}:{})}}
  function generate(stillPath,panelPath){
    const still=parse(stillPath),panel=parse(panelPath);
    if(still.kind!=='still')throw Error('第一条应是头像、半身或人物卡的 stills 路径');
    if(panel.kind!=='panel')throw Error('第二条应是完整立绘的 composites 路径');
    const paths=[];
    for(const category of categories)for(const large of [false,true])paths.push(`ui/characters/${still.prefix}/stills/${category}/${still.faces?'faces/':''}${large?'large/':''}${still.card}.png`);
    for(const size of ['large_panel','small_panel'])for(const mood of moods){
      const file=moods.includes(panel.file.toLowerCase())?mood:panel.file;
      paths.push(`ui/characters/${panel.prefix}/composites/${panel.faces?'faces/'+panel.card+'/':''}${size}/${mood}/${file}.png`);
    }
    return {route:{prefix:still.prefix.replaceAll('/','\\'),card:still.card},panelRoutes:[{prefix:panel.prefix.replaceAll('/','\\'),card:panel.card}],bindings:paths.map(binding)};
  }
  root.PortraitRoutes={parse,normalize,binding,generate};
  if(typeof module!=='undefined')module.exports=root.PortraitRoutes;
})(globalThis);
