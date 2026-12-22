import { getCurrentWindow } from '@tauri-apps/api/window';

const app = document.querySelector('#app');
const fileInput = document.querySelector('#fileInput');
const folderInput = document.querySelector('#folderInput');
const mainImage = document.querySelector('#mainImage');
const viewer = document.querySelector('#viewer');
const emptyState = document.querySelector('#emptyState');
const thumbs = document.querySelector('#thumbs');
const themeSelect = document.querySelector('#themeSelect');
const toastEl = document.querySelector('#toast');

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
let images=[], index=0, zoom=1, rotation=0, slideTimer=null, favorites=new Set(), urls=[];
function toast(message){toastEl.textContent=message;toastEl.classList.add('show');setTimeout(()=>toastEl.classList.remove('show'),2200)}
function formatBytes(n){if(!n)return '—';const u=['B','KB','MB','GB'];let i=0;while(n>=1024&&i<u.length-1){n/=1024;i++}return `${n.toFixed(i?2:0)} ${u[i]}`}
function loadFiles(fileList){
 const valid=[...fileList].filter(f=>f.type.startsWith('image/')||/\.(png|jpe?g|gif|bmp|webp|avif|tiff?)$/i.test(f.name));
 if(!valid.length){toast('Nenhuma imagem compatível encontrada.');return}
 urls.forEach(URL.revokeObjectURL);urls=[];images=valid.map(file=>({file,url:URL.createObjectURL(file)}));index=0;renderThumbs();showImage(0);toast(`${images.length} imagem(ns) carregada(s).`);
}
function renderThumbs(){
 thumbs.innerHTML='';
 images.forEach((item,i)=>{const b=document.createElement('button');b.className='thumb';b.title=item.file.name;const im=document.createElement('img');im.src=item.url;b.append(im);b.addEventListener('click',()=>showImage(i));thumbs.append(b)});
}
function showImage(i){
 if(!images.length)return;index=(i+images.length)%images.length;const item=images[index];
 mainImage.src=item.url;mainImage.classList.add('visible');emptyState.style.display='none';zoom=1;rotation=0;applyTransform();
 [...thumbs.children].forEach((b,n)=>b.classList.toggle('selected',n===index));
 document.querySelector('#counter').textContent=`Imagem ${index+1} de ${images.length}`;
 document.querySelector('#filename').textContent=item.file.name;
 document.querySelector('#filesize').textContent=formatBytes(item.file.size);
 document.querySelector('#format').textContent=(item.file.type.split('/')[1]||item.file.name.split('.').pop()||'').toUpperCase();
 document.querySelector('#dimensions').textContent='Carregando dimensões…';
 document.querySelector('#zoomLabel').textContent=`${Math.round(zoom*100)}%`;
 document.querySelector('#favoriteBtn').textContent=favorites.has(item.file.name)?'♥':'♡';
 mainImage.onload=()=>{document.querySelector('#dimensions').textContent=`${mainImage.naturalWidth} × ${mainImage.naturalHeight}`};
}
function applyTransform(){mainImage.style.transform=`scale(${zoom}) rotate(${rotation}deg)`;document.querySelector('#zoomLabel').textContent=`${Math.round(zoom*100)}%`}
function next(){showImage(index+1)}function prev(){showImage(index-1)}
function setZoom(v){zoom=Math.max(.1,Math.min(5,v));applyTransform()}
async function toggleFullscreen(){
 if(!app.classList.contains('fullscreen')){app.classList.add('fullscreen');try{await app.requestFullscreen()}catch{}}
 else{app.classList.remove('fullscreen','reveal-top');if(document.fullscreenElement)try{await document.exitFullscreen()}catch{}}
}
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)app.classList.remove('fullscreen','reveal-top')});
mainImage.addEventListener('dblclick',toggleFullscreen);
viewer.addEventListener('wheel',e=>{if(!images.length)return;e.preventDefault();e.deltaY>0?next():prev()},{passive:false});
app.addEventListener('mousemove',e=>{if(app.classList.contains('fullscreen')){if(e.clientY<75)app.classList.add('reveal-top');else if(e.clientY>140)app.classList.remove('reveal-top')}});
document.querySelector('#openFiles').onclick=()=>fileInput.click();document.querySelector('#emptyOpen').onclick=()=>fileInput.click();document.querySelector('#openFolder').onclick=()=>folderInput.click();
fileInput.onchange=e=>loadFiles(e.target.files);folderInput.onchange=e=>loadFiles(e.target.files);
document.querySelector('#prevBtn').onclick=prev;document.querySelector('#nextBtn').onclick=next;document.querySelector('#leftArrow').onclick=prev;document.querySelector('#rightArrow').onclick=next;
document.querySelector('#zoomIn').onclick=()=>setZoom(zoom+.1);document.querySelector('#zoomOut').onclick=()=>setZoom(zoom-.1);
document.querySelector('#fitBtn').onclick=()=>{zoom=1;applyTransform();mainImage.style.maxWidth='100%';mainImage.style.maxHeight='100%'};
document.querySelector('#fullscreenBtn').onclick=toggleFullscreen;document.querySelector('#fullscreenBottom').onclick=toggleFullscreen;
document.querySelector('#rotateLeft').onclick=()=>{rotation-=90;applyTransform()};document.querySelector('#rotateRight').onclick=()=>{rotation+=90;applyTransform()};
document.querySelector('#slideshowBtn').onclick=()=>{if(slideTimer){clearInterval(slideTimer);slideTimer=null;document.querySelector('#slideshowBtn').textContent='▶ Apresentação';toast('Apresentação pausada.')}else{slideTimer=setInterval(next,3000);document.querySelector('#slideshowBtn').textContent='Ⅱ Pausar';toast('Apresentação iniciada.')}};
document.querySelector('#favoriteBtn').onclick=()=>{if(!images.length)return;const name=images[index].file.name;if(favorites.has(name))favorites.delete(name);else favorites.add(name);document.querySelector('#favoriteBtn').textContent=favorites.has(name)?'♥':'♡'};
document.querySelector('#infoBtn').onclick=()=>{if(images.length)toast(`${images[index].file.name} · ${formatBytes(images[index].file.size)} · ${mainImage.naturalWidth}×${mainImage.naturalHeight}`)};
document.querySelector('#stripLeft').onclick=()=>thumbs.scrollBy({left:-400,behavior:'smooth'});document.querySelector('#stripRight').onclick=()=>thumbs.scrollBy({left:400,behavior:'smooth'});
document.querySelectorAll('.menu-item').forEach(btn=>btn.onclick=()=>{
 const drop=document.querySelector('#dropdown');drop.innerHTML='';const menus={
 file:[['Abrir imagens',()=>fileInput.click()],['Abrir pasta',()=>folderInput.click()]],
 edit:[['Favoritar imagem',()=>document.querySelector('#favoriteBtn').click()]],
 view:[['Tela cheia',toggleFullscreen],['Ajustar à janela',()=>document.querySelector('#fitBtn').click()],['Zoom +',()=>setZoom(zoom+.1)],['Zoom −',()=>setZoom(zoom-.1)]],
 tools:[['Girar à esquerda',()=>document.querySelector('#rotateLeft').click()],['Girar à direita',()=>document.querySelector('#rotateRight').click()],['Apresentação',()=>document.querySelector('#slideshowBtn').click()]],
 help:[['Atalhos',()=>toast('Setas: navegar · F: tela cheia · Espaço: apresentação · Esc: sair')],['Sobre',()=>toast('AstraView · Tauri 2')]]
 };(menus[btn.dataset.menu]||[]).forEach(([label,fn])=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>{fn();drop.classList.remove('open')};drop.append(b)});drop.classList.toggle('open');
});
document.addEventListener('click',e=>{if(!e.target.closest('.menubar'))document.querySelector('#dropdown').classList.remove('open')});
const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
document.querySelector('#minimizeBtn').onclick=()=>{if(isTauri())getCurrentWindow().minimize();else toast('Minimizar está disponível apenas no aplicativo desktop.');};
document.querySelector('#maximizeBtn').onclick=()=>{if(isTauri())getCurrentWindow().toggleMaximize();else toggleFullscreen();};
document.querySelector('#closeBtn').onclick=()=>{if(isTauri())getCurrentWindow().close();else toast('Fechar janela está disponível apenas no aplicativo desktop.');};
document.addEventListener('keydown',e=>{
 if(e.key==='ArrowRight')next();if(e.key==='ArrowLeft')prev();if(e.key==='Escape')toggleFullscreen();
 if(e.key.toLowerCase()==='f')toggleFullscreen();if(e.key===' ') {e.preventDefault();document.querySelector('#slideshowBtn').click()}
 if(e.key==='+'||e.key==='=')setZoom(zoom+.1);if(e.key==='-')setZoom(zoom-.1);
});
