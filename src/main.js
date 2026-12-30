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
const themeSelect = document.querySelector('#themeSelect');
const toastEl = document.querySelector('#toast');

export const SUPPORTED_EXTENSIONS = [
  'jpg','jpeg','jfif','pjpeg','pjp','png','gif','webp','bmp','dib','svg','svgz','ico','cur',
  'avif','tif','tiff','heic','heif','heics','heifs','pdf'
];
const EXT_RE = new RegExp(`\\.(${SUPPORTED_EXTENSIONS.join('|')})$`, 'i');
const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

const themes = [
 ['aurora','Aurora Azul'],['violet','Violeta Elite'],['crystal','Cristal (Glass)'],['darkpremium','Escuro Premium'],
 ['lightmodern','Claro Moderno'],['windows','Windows Moderno'],['blackgold','Preto Premium'],['wood','Amadeirado'],
 ['minimal','Minimalista'],['neon','Neon Tech'],['nature','Natureza'],['blue','Azul Elegante'],
 ['purple','Roxo Premium'],['cleanclear','Claro Clean'],['glassdark','Vidro Escuro'],['glasslight','Vidro Claro'],
 ['sunset','Sunset Laranja'],['ocean','Oceano'],['beige','Terra (Bege)'],['mono','Monocromático']
];
themes.forEach(([id,name])=>{const o=document.createElement('option');o.value=id;o.textContent=name;themeSelect.append(o)});
themeSelect.value='aurora';
themeSelect.addEventListener('change',()=>{app.className=`theme-${themeSelect.value}${app.classList.contains('fullscreen')?' fullscreen':''}${app.classList.contains('reveal-top')?' reveal-top':''}`;});

let items=[], index=0, zoom=1, rotation=0, slideTimer=null, favorites=new Set(), objectUrls=[], renderToken=0;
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
async function loadPaths(paths){
  const valid=(paths||[]).filter(p=>supportedName(p));
  if(!valid.length){toast('Nenhum arquivo compatível. Formatos: imagens (JPG, PNG, GIF, WebP, BMP, SVG, ICO, AVIF, TIFF, HEIC) e PDF.');return}
  clearItems();
  items=await Promise.all(valid.map(async path=>{
    let size=0;
    try{const meta=await invoke('file_metadata',{path});size=meta.size||0}catch{}
    return makeItem({name:baseName(path),size,url:convertFileSrc(path),path});
  }));
  renderThumbs();await showItem(0);
  toast(`${items.length} arquivo(s) carregado(s).`);
}
function renderThumbs(){
  thumbs.innerHTML='';
  items.forEach((item,i)=>{
    const b=document.createElement('button');b.className='thumb';b.title=item.name;
    const label=document.createElement('span');label.className='thumb-label';label.textContent=extOf(item.name).toUpperCase();b.append(label);
    if(item.kind==='image'||item.decodedUrl||item.thumbUrl){
      const im=document.createElement('img');im.alt='';im.src=item.thumbUrl||item.decodedUrl||item.url;
      im.onerror=()=>im.remove();b.append(im);
    }
    b.addEventListener('click',()=>showItem(i));thumbs.append(b);
  });
}
function updateThumb(i){
  const b=thumbs.children[i];if(!b)return;const item=items[i];
  const src=item.thumbUrl||item.decodedUrl||(item.kind==='image'?item.url:null);
  if(!src)return;
  let im=b.querySelector('img');if(!im){im=document.createElement('img');im.alt='';b.append(im)}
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
  emptyState.style.display='none';
  [...thumbs.children].forEach((b,n)=>b.classList.toggle('selected',n===index));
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
  mainImage.style.transform=`scale(${zoom}) rotate(${rotation}deg)`;
  pdfCanvas.style.transform=`scale(${Math.max(1,zoom)})`;
  document.querySelector('#zoomLabel').textContent=`${Math.round(zoom*100)}%`;
}
async function next(){
  const item=items[index];
  if(item?.kind==='pdf'&&item.page<item.pages){item.page++;await showItem(index);return}
  zoom=1;rotation=0;await showItem(index+1);
}
async function prev(){
  const item=items[index];
  if(item?.kind==='pdf'&&item.page>1){item.page--;await showItem(index);return}
  zoom=1;rotation=0;await showItem(index-1);
}
function setZoom(v){
  zoom=Math.max(.1,Math.min(5,v));applyTransform();
  const item=items[index];
  if(item?.kind==='pdf')showItem(index);
}
async function toggleFullscreen(){
  if(!app.classList.contains('fullscreen')){app.classList.add('fullscreen');try{await app.requestFullscreen()}catch{}}
  else{app.classList.remove('fullscreen','reveal-top');if(document.fullscreenElement)try{await document.exitFullscreen()}catch{}}
}
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)app.classList.remove('fullscreen','reveal-top')});
mainImage.addEventListener('dblclick',toggleFullscreen);
pdfCanvas.addEventListener('dblclick',toggleFullscreen);
viewer.addEventListener('wheel',e=>{if(!items.length)return;e.preventDefault();e.deltaY>0?next():prev()},{passive:false});
app.addEventListener('mousemove',e=>{if(app.classList.contains('fullscreen')){if(e.clientY<75)app.classList.add('reveal-top');else if(e.clientY>140)app.classList.remove('reveal-top')}});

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
document.querySelector('#fitBtn').onclick=()=>{zoom=1;rotation=0;applyTransform();if(items[index]?.kind==='pdf')showItem(index)};
document.querySelector('#fullscreenBtn').onclick=toggleFullscreen;document.querySelector('#fullscreenBottom').onclick=toggleFullscreen;
document.querySelector('#rotateLeft').onclick=()=>{rotation-=90;applyTransform();if(items[index]?.kind==='pdf')showItem(index)};
document.querySelector('#rotateRight').onclick=()=>{rotation+=90;applyTransform();if(items[index]?.kind==='pdf')showItem(index)};
document.querySelector('#slideshowBtn').onclick=()=>{if(slideTimer){clearInterval(slideTimer);slideTimer=null;document.querySelector('#slideshowBtn').textContent='▶ Apresentação';toast('Apresentação pausada.')}else{slideTimer=setInterval(next,3000);document.querySelector('#slideshowBtn').textContent='Ⅱ Pausar';toast('Apresentação iniciada.')}};
document.querySelector('#favoriteBtn').onclick=()=>{if(!items.length)return;const name=items[index].name;if(favorites.has(name))favorites.delete(name);else favorites.add(name);document.querySelector('#favoriteBtn').textContent=favorites.has(name)?'♥':'♡'};
document.querySelector('#infoBtn').onclick=()=>{if(items.length)toast(`${items[index].name} · ${formatBytes(items[index].size)}`)};
document.querySelector('#stripLeft').onclick=()=>thumbs.scrollBy({left:-400,behavior:'smooth'});
document.querySelector('#stripRight').onclick=()=>thumbs.scrollBy({left:400,behavior:'smooth'});
document.querySelectorAll('.menu-item').forEach(btn=>btn.onclick=()=>{
 const drop=document.querySelector('#dropdown');drop.innerHTML='';const menus={
 file:[['Abrir imagens e PDF',openFilesNative],['Abrir pasta',openFolderNative]],
 edit:[['Favoritar',()=>document.querySelector('#favoriteBtn').click()]],
 view:[['Tela cheia',toggleFullscreen],['Ajustar à janela',()=>document.querySelector('#fitBtn').click()],['Zoom +',()=>setZoom(zoom+.1)],['Zoom −',()=>setZoom(zoom-.1)]],
 tools:[['Girar à esquerda',()=>document.querySelector('#rotateLeft').click()],['Girar à direita',()=>document.querySelector('#rotateRight').click()],['Apresentação',()=>document.querySelector('#slideshowBtn').click()]],
 help:[['Atalhos',()=>toast('Setas: navegar/páginas do PDF · F: tela cheia · Espaço: apresentação · Esc: sair')],['Sobre',()=>toast('AstraView 1.1.0 · imagens e PDF')]]
 };(menus[btn.dataset.menu]||[]).forEach(([label,fn])=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>{fn();drop.classList.remove('open')};drop.append(b)});drop.classList.toggle('open');
});
document.addEventListener('click',e=>{if(!e.target.closest('.menubar'))document.querySelector('#dropdown').classList.remove('open')});
document.querySelector('#minimizeBtn').onclick=()=>{if(isTauri())getCurrentWindow().minimize();else toast('Minimizar está disponível apenas no aplicativo desktop.');};
document.querySelector('#maximizeBtn').onclick=()=>{if(isTauri())getCurrentWindow().toggleMaximize();else toggleFullscreen();};
document.querySelector('#closeBtn').onclick=()=>{if(isTauri())getCurrentWindow().close();else toast('Fechar janela está disponível apenas no aplicativo desktop.');};
document.addEventListener('keydown',e=>{
 if(e.key==='ArrowRight')next();if(e.key==='ArrowLeft')prev();if(e.key==='Escape'&&app.classList.contains('fullscreen'))toggleFullscreen();
 if(e.key.toLowerCase()==='f')toggleFullscreen();if(e.key===' '){e.preventDefault();document.querySelector('#slideshowBtn').click()}
 if(e.key==='+'||e.key==='=')setZoom(zoom+.1);if(e.key==='-')setZoom(zoom-.1);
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
