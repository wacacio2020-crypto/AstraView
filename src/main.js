import { getCurrentWindow } from '@tauri-apps/api/window';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { open as openDialog } from '@tauri-apps/plugin-dialog';

const app = document.querySelector('#app');
const fileInput = document.querySelector('#fileInput');
const folderInput = document.querySelector('#folderInput');
const mainImage = document.querySelector('#mainImage');
const pdfCanvas = document.querySelector('#pdfCanvas');
const viewer = document.querySelector('#viewer');
const emptyState = document.querySelector('#emptyState');
const thumbs = document.querySelector('#thumbs');
const optionsOverlay = document.querySelector('#optionsOverlay');
const themeGrid = document.querySelector('#themeGrid');
const buttonStyleGrid = document.querySelector('#buttonStyleGrid');
const toastEl = document.querySelector('#toast');

export const SUPPORTED_EXTENSIONS = [
  'jpg','jpeg','jfif','pjpeg','pjp','png','gif','webp','bmp','dib','svg','svgz','ico','cur',
  'avif','tif','tiff','heic','heif','heics','heifs','pdf'
];
const EXT_RE = new RegExp(`\\.(${SUPPORTED_EXTENSIONS.join('|')})$`, 'i');
const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

// Tema e estilo dos botões moram em Ferramentas → Opções (topo limpo:
// só logo, menus e controles da janela). Prévia ao vivo, escolha guardada.
// [id, nome, fundo, painel, destaque, destaque 2] — cores da amostra no painel.
const themes = [
 ['aurora','Aurora Azul','#050b18','#122540','#6366f1','#22d3ee'],
 ['violet','Violeta Elite','#0d0718','#281847','#a855f7','#ec4899'],
 ['crystal','Cristal (Glass)','#0a1a2a','#1f4566','#38bdf8','#a5f3fc'],
 ['darkpremium','Escuro Premium','#070708','#1d1d20','#d4a33e','#f5d67b'],
 ['lightmodern','Claro Moderno','#e6edf6','#f7fbff','#2563eb','#38bdf8'],
 ['windows','Windows Moderno','#06182b','#123a5e','#168bff','#60c8ff'],
 ['blackgold','Preto Premium','#030303','#1a1712','#e5ad32','#ffe08a'],
 ['wood','Amadeirado','#170d07','#3d2617','#d97706','#fbbf24'],
 ['minimal','Minimalista','#0d1117','#1f2833','#94a3b8','#e2e8f0'],
 ['neon','Neon Tech','#04050f','#121a3d','#00e5ff','#ff3bf5'],
 ['nature','Natureza','#05130b','#143620','#22c55e','#a3e635'],
 ['blue','Azul Elegante','#051426','#10355f','#3b82f6','#93c5fd'],
 ['purple','Roxo Premium','#120722','#311856','#9333ea','#e879f9'],
 ['cleanclear','Claro Clean','#eef2f7','#ffffff','#287ce5','#60a5fa'],
 ['glassdark','Vidro Escuro','#06121f','#1d4a6e','#38bdf8','#a5f3fc'],
 ['glasslight','Vidro Claro','#bfe0f5','#f0f9ff','#0284c7','#38bdf8'],
 ['sunset','Sunset Laranja','#16070d','#421a24','#ff6c31','#ffc05d'],
 ['ocean','Oceano','#03161f','#0d3d4f','#06b6d4','#2dd4bf'],
 ['beige','Terra (Bege)','#e7dbc8','#f8f1e5','#b45309','#e3b26a'],
 ['mono','Monocromático','#0a0a0a','#242424','#d4d4d4','#ffffff']
];
const buttonStyles = [
 ['1','Vidro'],['2','Fosco luminoso'],['3','Dock flutuante'],
 ['4','Metal escovado'],['5','Neumórfico'],['6','Contorno gradiente']
];
function stored(key,fallback){try{return localStorage.getItem(key)||fallback}catch{return fallback}}
function store(key,value){try{localStorage.setItem(key,value)}catch{}}
function applyTheme(id){
  const theme=themes.some(([t])=>t===id)?id:'aurora';
  [...app.classList].filter(c=>c.startsWith('theme-')).forEach(c=>app.classList.remove(c));
  app.classList.add(`theme-${theme}`);
  themeGrid.querySelectorAll('.option-card').forEach(card=>{
    const active=card.dataset.theme===theme;
    card.classList.toggle('selected',active);
    card.setAttribute('aria-pressed',String(active));
  });
  store('astraview-theme',theme);
}
// Estilo dos botões (6 prévias): padrão é a 3 (dock flutuante); escolha guardada.
function applyButtonStyle(v){
  const style=['1','2','3','4','5','6'].includes(v)?v:'3';
  [...app.classList].filter(c=>c.startsWith('btnstyle-')).forEach(c=>app.classList.remove(c));
  app.classList.add(`btnstyle-${style}`);
  buttonStyleGrid.querySelectorAll('.option-card').forEach(card=>{
    const active=card.dataset.style===style;
    card.classList.toggle('selected',active);
    card.setAttribute('aria-pressed',String(active));
  });
  store('astraview-button-style',style);
}
themes.forEach(([id,name,base,panel,accent,accent2])=>{
  const card=document.createElement('button');
  card.className='option-card theme-card';card.dataset.theme=id;card.title=name;
  card.innerHTML=`<span class="theme-swatch" style="background:linear-gradient(140deg,${panel},${base} 70%)"><span class="swatch-dot" style="background:linear-gradient(135deg,${accent},${accent2})"></span><span class="swatch-bar" style="background:linear-gradient(90deg,${accent},${accent2})"></span></span><span class="option-name">${name}</span>`;
  card.addEventListener('click',()=>applyTheme(id));
  themeGrid.append(card);
});
buttonStyles.forEach(([id,name])=>{
  const card=document.createElement('button');
  card.className=`option-card style-card style-preview-${id}`;card.dataset.style=id;card.title=name;
  card.innerHTML=`<span class="style-sample"><span class="sample-primary"></span><span class="sample-btn"></span><span class="sample-btn"></span><span class="sample-btn"></span></span><span class="option-name">${id} · ${name}</span>`;
  card.addEventListener('click',()=>applyButtonStyle(id));
  buttonStyleGrid.append(card);
});
applyTheme(stored('astraview-theme','aurora'));
applyButtonStyle(stored('astraview-button-style','3'));
function openOptions(){optionsOverlay.hidden=false;document.querySelector('#optionsClose').focus()}
function closeOptions(){optionsOverlay.hidden=true}
document.querySelector('#optionsClose').addEventListener('click',closeOptions);
optionsOverlay.addEventListener('click',e=>{if(e.target===optionsOverlay)closeOptions()});

let items=[], index=0, zoom=1, rotation=0, panX=0, panY=0, slideTimer=null, favorites=new Set(), objectUrls=[], renderToken=0;
function toast(message, ms=3200){toastEl.textContent=message;toastEl.classList.add('show');clearTimeout(toastEl._t);toastEl._t=setTimeout(()=>toastEl.classList.remove('show'),ms)}
function formatBytes(n){if(!n)return '—';const u=['B','KB','MB','GB'];let i=0;while(n>=1024&&i<u.length-1){n/=1024;i++}return `${n.toFixed(i?2:0)} ${u[i]}`}
function extOf(name=''){return (name.split('.').pop()||'').toLowerCase()}
function kindOf(name=''){const e=extOf(name);if(e==='pdf')return 'pdf';if(e==='tif'||e==='tiff')return 'tiff';if(['heic','heif','heics','heifs'].includes(e))return 'heic';return 'image'}
function baseName(path=''){return path.split(/[\\/]/).pop()||path}
function supportedName(name=''){return EXT_RE.test(name)}

function clearItems(){
  renderToken++;
  objectUrls.forEach(URL.revokeObjectURL);objectUrls=[];
  items.forEach(it=>{try{it.pdfDoc?.destroy?.()}catch{}});
  items=[];index=0;
}
function makeItem({name,size=0,url,path=null,file=null}){
  return {name,size,url,path,file,kind:kindOf(name),page:1,pages:0,pdfDoc:null,decodedUrl:null,thumbUrl:null,error:null};
}
async function loadFiles(fileList){
  const all=[...fileList];
  const valid=all.filter(f=>supportedName(f.name)||f.type==='application/pdf'||f.type.startsWith('image/'));
  if(!valid.length){toast('Nenhum arquivo compatível. Formatos: imagens (JPG, PNG, GIF, WebP, BMP, SVG, ICO, AVIF, TIFF, HEIC) e PDF.');return}
  clearItems();
  items=valid.map(file=>{const url=URL.createObjectURL(file);objectUrls.push(url);return makeItem({name:file.name,size:file.size,url,file})});
  renderThumbs();await showItem(0);
  toast(`${items.length} arquivo(s) carregado(s).`);
}
function dirOf(path=''){const i=Math.max(path.lastIndexOf('/'),path.lastIndexOf('\\'));return i>0?path.slice(0,i):''}
function samePath(a='',b=''){return a.replace(/\\/g,'/').toLowerCase()===b.replace(/\\/g,'/').toLowerCase()}
async function loadPaths(paths){
  const valid=(paths||[]).filter(p=>supportedName(p));
  if(!valid.length){toast('Nenhum arquivo compatível. Formatos: imagens (JPG, PNG, GIF, WebP, BMP, SVG, ICO, AVIF, TIFF, HEIC) e PDF.');return}
  // Abrir um arquivo carrega a pasta inteira dele (imagens + PDF, por nome),
  // para as setas laterais, a roda do mouse e o teclado navegarem entre vizinhos.
  let list=valid, startAt=0;
  if(isTauri()){
    try{
      const folder=await invoke('list_folder_files',{dir:dirOf(valid[0])});
      if(folder?.length){
        list=[...folder];
        for(const p of valid)if(!list.some(q=>samePath(q,p)))list.push(p);
        startAt=Math.max(0,list.findIndex(p=>samePath(p,valid[0])));
      }
    }catch(err){console.error('list_folder_files',err)}
  }
  clearItems();
  items=await Promise.all(list.map(async path=>{
    let size=0;
    try{const meta=await invoke('file_metadata',{path});size=meta.size||0}catch{}
    return makeItem({name:baseName(path),size,url:convertFileSrc(path),path});
  }));
  renderThumbs();await showItem(startAt);
  toast(items.length>1
    ?`${baseName(valid[0])} · ${startAt+1} de ${items.length} na pasta`
    :`${items.length} arquivo(s) carregado(s).`);
}
function renderThumbs(){
  thumbs.innerHTML='';
  items.forEach((item,i)=>{
    const b=document.createElement('button');b.className='thumb';b.title=item.name;
    const label=document.createElement('span');label.className='thumb-label';label.textContent=extOf(item.name).toUpperCase();b.append(label);
    if(item.kind==='image'||item.decodedUrl||item.thumbUrl){
      const im=document.createElement('img');im.alt='';im.draggable=false;im.loading='lazy';im.decoding='async';im.src=item.thumbUrl||item.decodedUrl||item.url;
      im.onerror=()=>im.remove();b.append(im);
    }
    b.addEventListener('click',()=>showItem(i));thumbs.append(b);
  });
}
function centerThumb(i){
  const b=thumbs.children[i];if(!b)return;
  const target=b.offsetLeft-(thumbs.clientWidth-b.offsetWidth)/2;
  thumbs.scrollTo({left:Math.max(0,target),behavior:'smooth'});
}
function updateThumb(i){
  const b=thumbs.children[i];if(!b)return;const item=items[i];
  const src=item.thumbUrl||item.decodedUrl||(item.kind==='image'?item.url:null);
  if(!src)return;
  let im=b.querySelector('img');if(!im){im=document.createElement('img');im.alt='';im.draggable=false;b.append(im)}
  if(im.src!==src)im.src=src;
}
async function fetchBlob(item){
  if(item.file)return item.file;
  const res=await fetch(item.url);
  if(!res.ok)throw new Error(`HTTP ${res.status} ao ler o arquivo`);
  return await res.blob();
}
async function decodeTiff(item){
  if(item.decodedUrl)return item.decodedUrl;
  const UTIF=(await import('utif')).default;
  const buf=await (await fetchBlob(item)).arrayBuffer();
  const ifds=UTIF.decode(buf);
  if(!ifds?.length)throw new Error('TIFF sem páginas legíveis');
  UTIF.decodeImage(buf,ifds[0]);
  const rgba=UTIF.toRGBA8(ifds[0]);
  const canvas=document.createElement('canvas');canvas.width=ifds[0].width;canvas.height=ifds[0].height;
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba),canvas.width,canvas.height),0,0);
  const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));
  item.decodedUrl=URL.createObjectURL(blob);objectUrls.push(item.decodedUrl);
  return item.decodedUrl;
}
async function decodeHeic(item){
  if(item.decodedUrl)return item.decodedUrl;
  const heic2any=(await import('heic2any')).default;
  const blob=await fetchBlob(item);
  const out=await heic2any({blob,toType:'image/jpeg',quality:0.92});
  const jpeg=Array.isArray(out)?out[0]:out;
  item.decodedUrl=URL.createObjectURL(jpeg);objectUrls.push(item.decodedUrl);
  return item.decodedUrl;
}
async function ensurePdf(item){
  if(item.pdfDoc)return item.pdfDoc;
  const pdfjs=await import('pdfjs-dist');
  const workerUrl=(await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc=workerUrl;
  const data=new Uint8Array(await (await fetchBlob(item)).arrayBuffer());
  item.pdfDoc=await pdfjs.getDocument({data}).promise;
  item.pages=item.pdfDoc.numPages;
  return item.pdfDoc;
}
async function renderPdfPage(item,token){
  const doc=await ensurePdf(item);
  item.page=Math.max(1,Math.min(item.pages,item.page));
  const page=await doc.getPage(item.page);
  const base=page.getViewport({scale:1,rotation});
  const fit=Math.min((viewer.clientWidth-24)/base.width,(viewer.clientHeight-24)/base.height,3);
  const scale=Math.max(0.1,fit)*Math.min(zoom,3)*2; // 2x para nitidez
  const viewport=page.getViewport({scale,rotation});
  pdfCanvas.width=Math.floor(viewport.width);pdfCanvas.height=Math.floor(viewport.height);
  pdfCanvas.style.width=`${Math.floor(viewport.width/2)}px`;pdfCanvas.style.height=`${Math.floor(viewport.height/2)}px`;
  await page.render({canvasContext:pdfCanvas.getContext('2d'),viewport}).promise;
  if(token!==renderToken)return;
  document.querySelector('#dimensions').textContent=`Página ${item.page} de ${item.pages} · ${Math.round(base.width)} × ${Math.round(base.height)} pt`;
  if(!item.thumbUrl){
    const t=document.createElement('canvas');const tv=page.getViewport({scale:0.25});
    t.width=tv.width;t.height=tv.height;
    await page.render({canvasContext:t.getContext('2d'),viewport:tv}).promise;
    item.thumbUrl=t.toDataURL('image/jpeg',0.8);updateThumb(index);
  }
}
async function showItem(i){
  if(!items.length)return;
  index=(i+items.length)%items.length;
  const item=items[index];const token=++renderToken;
  emptyState.style.display='none';viewer.classList.add('has-item');
  [...thumbs.children].forEach((b,n)=>b.classList.toggle('selected',n===index));
  centerThumb(index);
  document.querySelector('#filename').textContent=item.name;
  document.querySelector('#filesize').textContent=formatBytes(item.size);
  document.querySelector('#format').textContent=extOf(item.name).toUpperCase();
  document.querySelector('#favoriteBtn').textContent=favorites.has(item.name)?'♥':'♡';
  document.querySelector('#counter').textContent=item.kind==='pdf'&&item.pages
    ?`PDF · página ${item.page} de ${item.pages} · arquivo ${index+1} de ${items.length}`
    :`Arquivo ${index+1} de ${items.length}`;
  try{
    if(item.kind==='pdf'){
      mainImage.classList.remove('visible');pdfCanvas.classList.add('visible');
      document.querySelector('#dimensions').textContent='Abrindo PDF…';
      await renderPdfPage(item,token);
      if(token!==renderToken)return;
      document.querySelector('#counter').textContent=`PDF · página ${item.page} de ${item.pages} · arquivo ${index+1} de ${items.length}`;
    }else{
      pdfCanvas.classList.remove('visible');
      let src=item.url;
      if(item.kind==='tiff'||item.kind==='heic'){
        document.querySelector('#dimensions').textContent=`Convertendo ${extOf(item.name).toUpperCase()}…`;
        src=item.kind==='tiff'?await decodeTiff(item):await decodeHeic(item);
        if(token!==renderToken)return;
        updateThumb(index);
      }
      mainImage.onload=()=>{document.querySelector('#dimensions').textContent=`${mainImage.naturalWidth} × ${mainImage.naturalHeight}`};
      mainImage.onerror=()=>{if(token===renderToken)toast(`Não consegui exibir ${item.name}. O arquivo pode estar corrompido ou usar uma variação não suportada de ${extOf(item.name).toUpperCase()}.`,6000)};
      mainImage.src=src;mainImage.classList.add('visible');
      document.querySelector('#dimensions').textContent='Carregando dimensões…';
      if(mainImage.complete&&mainImage.naturalWidth)mainImage.onload();
    }
  }catch(err){
    console.error(err);
    if(token===renderToken)toast(`Não consegui abrir ${item.name}: ${err?.message||err}`,7000);
  }
  applyTransform();
}
function applyTransform(){
  mainImage.style.transform=`translate(${panX}px, ${panY}px) scale(${zoom}) rotate(${rotation}deg)`;
  pdfCanvas.style.transform=`translate(${panX}px, ${panY}px) scale(${Math.max(1,zoom)})`;
  document.querySelector('#zoomLabel').textContent=`${Math.round(zoom*100)}%`;
}
function resetView(){zoom=1;rotation=0;panX=0;panY=0;applyTransform()}
function centerView(){panX=0;panY=0;applyTransform()}
// Zoom mantendo sob o cursor o mesmo ponto da imagem (anchor = evento do mouse, opcional)
function zoomAt(newZoom, anchor){
  const old=zoom;
  zoom=Math.max(.1,Math.min(5,newZoom));
  if(zoom===old){applyTransform();return}
  if(anchor){
    const r=viewer.getBoundingClientRect();
    const cx=r.left+r.width/2, cy=r.top+r.height/2;
    const vx=anchor.clientX-cx-panX, vy=anchor.clientY-cy-panY;
    const rad=-rotation*Math.PI/180, cos=Math.cos(rad), sin=Math.sin(rad);
    const px=(vx*cos-vy*sin)/old, py=(vx*sin+vy*cos)/old;
    const rad2=rotation*Math.PI/180, cos2=Math.cos(rad2), sin2=Math.sin(rad2);
    panX=anchor.clientX-cx-(px*zoom*cos2-py*zoom*sin2);
    panY=anchor.clientY-cy-(px*zoom*sin2+py*zoom*cos2);
  }else{
    panX*=zoom/old;panY*=zoom/old;
  }
  applyTransform();
  const item=items[index];
  if(item?.kind==='pdf'){clearTimeout(zoomAt._t);zoomAt._t=setTimeout(()=>showItem(index),160)}
}
async function next(){
  const item=items[index];
  if(item?.kind==='pdf'&&item.page<item.pages){item.page++;await showItem(index);return}
  resetView();await showItem(index+1);
}
async function prev(){
  const item=items[index];
  if(item?.kind==='pdf'&&item.page>1){item.page--;await showItem(index);return}
  resetView();await showItem(index-1);
}
function setZoom(v){zoomAt(v)}
// Tela cheia de verdade: no aplicativo Windows quem entra em tela cheia é a
// janela do Tauri (setFullscreen); requestFullscreen do DOM sozinho não basta
// no WebView2. Fora do Tauri (navegador de teste), usa o fullscreen do DOM.
let fullscreenOn=false;
function setFullscreenUi(on){
  fullscreenOn=on;
  app.classList.toggle('fullscreen',on);
  if(!on)app.classList.remove('reveal-top');
}
async function toggleFullscreen(){
  const target=!fullscreenOn;
  setFullscreenUi(target);
  if(isTauri()){
    try{await getCurrentWindow().setFullscreen(target);return}
    catch(err){console.error('setFullscreen',err)}
  }
  try{
    if(target&&!document.fullscreenElement)await app.requestFullscreen();
    else if(!target&&document.fullscreenElement)await document.exitFullscreen();
  }catch(err){console.error('requestFullscreen',err)}
}
document.addEventListener('fullscreenchange',()=>{
  if(!isTauri())setFullscreenUi(!!document.fullscreenElement);
});
if(isTauri()){
  getCurrentWindow().onResized(async()=>{
    try{setFullscreenUi(await getCurrentWindow().isFullscreen())}catch{}
  }).catch(()=>{});
}
// Arrastar para mover (pan): funciona sempre, mesmo com a imagem ajustada à tela.
// No Windows/WebView2 o gesto era roubado antes de virar movimento: a imagem
// <img> e o canvas não recebem mais eventos (pointer-events:none no CSS),
// nenhum arrastar nativo começa (draggable=false + dragstart cancelado) e o
// movimento é ouvido na janela inteira, não só no viewer.
mainImage.draggable=false;
viewer.addEventListener('dragstart',e=>e.preventDefault());
document.addEventListener('dragstart',e=>{
  if(e.target===mainImage||e.target===pdfCanvas)e.preventDefault();
},true);
let panning=null;
function startPan(id,x,y){
  panning={id,startX:x,startY:y,panX,panY};
  viewer.classList.add('panning');
}
function movePan(id,x,y){
  if(!panning||id!==panning.id)return;
  panX=panning.panX+(x-panning.startX);
  panY=panning.panY+(y-panning.startY);
  applyTransform();
}
function endPan(id){
  if(!panning||id!==panning.id)return;
  panning=null;viewer.classList.remove('panning');
}
viewer.addEventListener('pointerdown',e=>{
  if(!items.length||e.button!==0||e.target.closest('button'))return;
  startPan(e.pointerId,e.clientX,e.clientY);
  try{viewer.setPointerCapture(e.pointerId)}catch{}
  e.preventDefault();
});
window.addEventListener('pointermove',e=>movePan(e.pointerId,e.clientX,e.clientY));
window.addEventListener('pointerup',e=>endPan(e.pointerId));
window.addEventListener('pointercancel',e=>endPan(e.pointerId));
// Reserva com eventos de mouse, caso o WebView entregue o gesto só assim.
viewer.addEventListener('mousedown',e=>{
  if(panning||!items.length||e.button!==0||e.target.closest('button'))return;
  startPan('mouse',e.clientX,e.clientY);
  e.preventDefault();
});
window.addEventListener('mousemove',e=>movePan('mouse',e.clientX,e.clientY));
window.addEventListener('mouseup',()=>endPan('mouse'));
// Duplo clique na imagem: tela cheia; duplo clique de novo sai.
// (Zoom continua no Ctrl+roda, nos botões e nas teclas +/−.)
viewer.addEventListener('dblclick',e=>{
  if(!items.length||e.target.closest('button'))return;
  e.preventDefault();
  toggleFullscreen();
});
// Roda do mouse: troca de imagem/PDF; Ctrl + roda: zoom no ponto do cursor
let lastWheelNav=0;
viewer.addEventListener('wheel',e=>{
  if(!items.length)return;
  e.preventDefault();
  if(e.ctrlKey||e.metaKey){zoomAt(zoom*Math.exp(-e.deltaY*0.0015),e);return}
  const now=Date.now();
  if(now-lastWheelNav<250||Math.abs(e.deltaY)<4)return; // trava: um giro não pula várias
  lastWheelNav=now;
  e.deltaY>0?next():prev();
},{passive:false});
const filmstrip=document.querySelector('#filmstrip');
app.addEventListener('mousemove',e=>{
  if(app.classList.contains('fullscreen')){if(e.clientY<90)app.classList.add('reveal-top');else if(e.clientY>300)app.classList.remove('reveal-top')}
  // Miniaturas: mouse na parte inferior mostra a faixa; afastar esconde.
  const fromBottom=window.innerHeight-e.clientY;
  if(!items.length){app.classList.remove('reveal-bottom');return}
  if(fromBottom<100)app.classList.add('reveal-bottom');
  else if(fromBottom>filmstrip.offsetHeight+70)app.classList.remove('reveal-bottom');
});
app.addEventListener('mouseleave',()=>app.classList.remove('reveal-bottom'));
// Roda sobre a faixa só rola as miniaturas, sem trocar de imagem
filmstrip.addEventListener('wheel',e=>{
  e.preventDefault();e.stopPropagation();
  thumbs.scrollLeft+=(Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY);
},{passive:false});

async function openFilesNative(){
  if(!isTauri()){fileInput.click();return}
  try{
    const selected=await openDialog({
      multiple:true,
      title:'Abrir imagens e PDF',
      filters:[
        {name:'Imagens e PDF',extensions:SUPPORTED_EXTENSIONS},
        {name:'Imagens',extensions:SUPPORTED_EXTENSIONS.filter(e=>e!=='pdf')},
        {name:'PDF',extensions:['pdf']},
        {name:'Todos os arquivos',extensions:['*']}
      ]
    });
    if(!selected)return;
    await loadPaths(Array.isArray(selected)?selected:[selected]);
  }catch(err){console.error(err);toast(`Não consegui abrir o seletor: ${err?.message||err}`,6000);fileInput.click()}
}
async function openFolderNative(){
  if(!isTauri()){folderInput.click();return}
  try{
    const dir=await openDialog({directory:true,multiple:false,title:'Abrir pasta de imagens e PDF'});
    if(!dir)return;
    const paths=await invoke('list_supported_files',{dir});
    if(!paths.length){toast('Nenhuma imagem ou PDF nessa pasta.');return}
    await loadPaths(paths);
  }catch(err){console.error(err);toast(`Não consegui abrir a pasta: ${err?.message||err}`,6000)}
}
document.querySelector('#openFiles').onclick=openFilesNative;
document.querySelector('#emptyOpen').onclick=openFilesNative;
document.querySelector('#openFolder').onclick=openFolderNative;
fileInput.onchange=e=>{loadFiles(e.target.files);e.target.value=''};
folderInput.onchange=e=>{loadFiles(e.target.files);e.target.value=''};
document.querySelector('#prevBtn').onclick=prev;document.querySelector('#nextBtn').onclick=next;
document.querySelector('#leftArrow').onclick=prev;document.querySelector('#rightArrow').onclick=next;
document.querySelector('#zoomIn').onclick=()=>setZoom(zoom+.1);document.querySelector('#zoomOut').onclick=()=>setZoom(zoom-.1);
document.querySelector('#fitBtn').onclick=()=>{resetView();if(items[index]?.kind==='pdf')showItem(index)};
document.querySelector('#centerBtn').onclick=centerView;
document.querySelector('#fullscreenBtn').onclick=toggleFullscreen;document.querySelector('#fullscreenBottom').onclick=toggleFullscreen;
document.querySelector('#rotateLeft').onclick=()=>{rotation-=90;applyTransform();if(items[index]?.kind==='pdf')showItem(index)};
document.querySelector('#rotateRight').onclick=()=>{rotation+=90;applyTransform();if(items[index]?.kind==='pdf')showItem(index)};
document.querySelector('#slideshowBtn').onclick=()=>{if(slideTimer){clearInterval(slideTimer);slideTimer=null;document.querySelector('#slideshowBtn').dataset.label='Apresentação';toast('Apresentação pausada.')}else{slideTimer=setInterval(next,3000);document.querySelector('#slideshowBtn').dataset.label='Pausar';toast('Apresentação iniciada.')}};
document.querySelector('#favoriteBtn').onclick=()=>{if(!items.length)return;const name=items[index].name;if(favorites.has(name))favorites.delete(name);else favorites.add(name);document.querySelector('#favoriteBtn').textContent=favorites.has(name)?'♥':'♡'};
document.querySelector('#infoBtn').onclick=()=>{if(items.length)toast(`${items[index].name} · ${formatBytes(items[index].size)}`)};
document.querySelector('#stripLeft').onclick=()=>thumbs.scrollBy({left:-400,behavior:'smooth'});
document.querySelector('#stripRight').onclick=()=>thumbs.scrollBy({left:400,behavior:'smooth'});
// Menu único (v1.4.5): "Menu ▾" é o primeiro segmento da barra unida
// e abre a cascata agrupada Arquivo/Editar/Exibir/Ferramentas/Ajuda —
// sem fileira de menus no topo. O dropdown é position:fixed, filho
// direto do #app, sempre na frente da barra, da imagem e das miniaturas.
const dropdownEl=document.querySelector('#dropdown');
const mainMenuBtn=document.querySelector('#mainMenuBtn');
document.querySelector('#app').appendChild(dropdownEl);
function closeMainMenu(){
  dropdownEl.classList.remove('open');
  mainMenuBtn.classList.remove('active');
  mainMenuBtn.setAttribute('aria-expanded','false');
}
mainMenuBtn.onclick=()=>{
  if(dropdownEl.classList.contains('open')){closeMainMenu();return}
  dropdownEl.innerHTML='';
  const groups=[
    ['Arquivo',[['Abrir imagens e PDF',openFilesNative],['Abrir pasta',openFolderNative]]],
    ['Editar',[['Favoritar',()=>document.querySelector('#favoriteBtn').click()]]],
    ['Exibir',[['Tela cheia',toggleFullscreen],['Ajustar à janela',()=>document.querySelector('#fitBtn').click()],['Centralizar',centerView],['Zoom +',()=>setZoom(zoom+.1)],['Zoom −',()=>setZoom(zoom-.1)]]],
    ['Ferramentas',[['Opções…',openOptions],['Girar à esquerda',()=>document.querySelector('#rotateLeft').click()],['Girar à direita',()=>document.querySelector('#rotateRight').click()],['Apresentação',()=>document.querySelector('#slideshowBtn').click()]]],
    ['Ajuda',[['Atalhos',()=>toast('Arrastar: mover · Roda: trocar de imagem · Ctrl+roda: zoom · Duplo clique: tela cheia · 0: ajustar e centralizar · C: centralizar · Setas: navegar · Mouse embaixo: miniaturas · F: tela cheia',7000)],['Sobre',()=>toast('AstraView 1.4.5 · imagens e PDF')]]]
  ];
  groups.forEach(([title,items],gi)=>{
    if(gi>0){const sep=document.createElement('div');sep.className='menu-sep';dropdownEl.append(sep)}
    const head=document.createElement('div');head.className='menu-group-title';head.textContent=title;dropdownEl.append(head);
    items.forEach(([label,fn])=>{
      const b=document.createElement('button');b.type='button';b.setAttribute('role','menuitem');b.textContent=label;
      b.onclick=()=>{closeMainMenu();fn()};
      dropdownEl.append(b);
    });
  });
  mainMenuBtn.classList.add('active');
  mainMenuBtn.setAttribute('aria-expanded','true');
  dropdownEl.classList.add('open');
  const r=mainMenuBtn.getBoundingClientRect();
  dropdownEl.style.top=(r.bottom+8)+'px';
  dropdownEl.style.left=Math.max(8,Math.min(r.left,innerWidth-dropdownEl.offsetWidth-8))+'px';
};
document.addEventListener('click',e=>{
  if(!e.target.closest('#mainMenuBtn')&&!e.target.closest('#dropdown'))closeMainMenu();
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMainMenu()});
// Arrastar a JANELA pelo cabeçalho: a janela não tem barra nativa
// (decorations:false), então quem move é a região de arrastar do Tauri.
// Faltava a permissão core:window:allow-start-dragging — sem ela a janela
// ficava agarrada no meio da tela. Esta reserva chama startDragging direto.
const windowHeader=document.querySelector('.window-header');
windowHeader.addEventListener('mousedown',e=>{
  if(e.button!==0||e.target.closest('button,select,input'))return;
  if(isTauri())getCurrentWindow().startDragging().catch(err=>console.error('startDragging',err));
});
windowHeader.addEventListener('dblclick',e=>{
  if(e.target.closest('button,select,input'))return;
  if(isTauri())getCurrentWindow().toggleMaximize().catch(()=>{});
});
document.querySelector('#minimizeBtn').onclick=()=>{if(isTauri())getCurrentWindow().minimize();else toast('Minimizar está disponível apenas no aplicativo desktop.');};
document.querySelector('#maximizeBtn').onclick=()=>{if(isTauri())getCurrentWindow().toggleMaximize();else toggleFullscreen();};
document.querySelector('#closeBtn').onclick=()=>{if(isTauri())getCurrentWindow().close();else toast('Fechar janela está disponível apenas no aplicativo desktop.');};
document.addEventListener('keydown',e=>{
 if(!optionsOverlay.hidden){if(e.key==='Escape')closeOptions();return}
 if(e.key==='ArrowRight')next();if(e.key==='ArrowLeft')prev();if(e.key==='Escape'&&app.classList.contains('fullscreen'))toggleFullscreen();
 if(e.key.toLowerCase()==='f')toggleFullscreen();if(e.key===' '){e.preventDefault();document.querySelector('#slideshowBtn').click()}
 if(e.key==='+'||e.key==='=')setZoom(zoom+.1);if(e.key==='-')setZoom(zoom-.1);
 if(e.key==='0'){resetView();if(items[index]?.kind==='pdf')showItem(index)}
 if(e.key.toLowerCase()==='c'&&!e.ctrlKey&&!e.metaKey)centerView();
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='o'){e.preventDefault();openFilesNative()}
});

// Arrastar e soltar: navegador (File) e Windows/Tauri (caminhos)
['dragenter','dragover'].forEach(ev=>document.addEventListener(ev,e=>{e.preventDefault();app.classList.add('drag-over')}));
['dragleave','drop'].forEach(ev=>document.addEventListener(ev,e=>{e.preventDefault();if(ev==='drop'||e.target===document.documentElement)app.classList.remove('drag-over')}));
document.addEventListener('drop',e=>{if(e.dataTransfer?.files?.length)loadFiles(e.dataTransfer.files)});

if(isTauri()){
  getCurrentWebview().onDragDropEvent(event=>{
    if(event.payload.type==='over'||event.payload.type==='enter')app.classList.add('drag-over');
    else app.classList.remove('drag-over');
    if(event.payload.type==='drop')loadPaths(event.payload.paths);
  }).catch(err=>console.error('drag-drop',err));
  listen('astraview-open-files',event=>loadPaths(event.payload)).catch(()=>{});
  invoke('initial_files').then(paths=>{if(paths?.length)loadPaths(paths)}).catch(err=>console.error('initial_files',err));
}
