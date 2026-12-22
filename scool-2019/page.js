'use strict';
const $ = (selector, root=document) => root.querySelector(selector);
const all = (selector,root=document) => Array.from(root.querySelectorAll(selector));
const toc=$('#toc'), small=matchMedia('(max-width:885px)');
const nav=all('#toc li a.ch');
function setToc(){ toc.open=!small.matches; }
setToc();
if(small.addEventListener) small.addEventListener('change',setToc);
toc.addEventListener('click', e=>{
 if(small.matches && e.target.closest('a')) toc.open=false;
});
all('a[href="#toc"]').forEach(link=>link.addEventListener('click',()=>{toc.open=true;}));
const articles=all('article');
let current=-1;
function mark(){
 let active=articles.reduce((k,sec,i)=>sec.getBoundingClientRect().top<innerHeight*.35?i:k,-1);
 if($('#paper').getBoundingClientRect().top<innerHeight*.45)active=-1;
 if(current===active)return;
 if(current>=0)nav[current].removeAttribute('aria-current');
 current=active;
 if(active>=0){
  const a=nav[active];a.setAttribute('aria-current','location');
  if(!small.matches && toc.open){
   const rect=a.getBoundingClientRect(), box=toc.getBoundingClientRect();
   if(rect.top<box.top || rect.bottom>box.bottom)toc.scrollTop+=rect.top-box.top-60;
   if(!active)toc.scrollTop=0;
  }
 }
}
addEventListener('scroll',mark,{passive:true});addEventListener('resize',mark);mark();
const config=JSON.parse($('#soundmap').textContent);
const fileList=config.files, starts=config.starts, end=config.end;
const sound=$('#sound'), dock=$('#listenbar'), toggle=$('#toggle'), speed=$('#rate'), follow=$('#trackfollow'), here=$('#here'), pos=$('#barpos'), progress=$('#progress'), error=$('#warning');
const allTimes=document.getElementById('allTimes');
if(allTimes){
 allTimes.hidden=false;
 allTimes.onclick=()=>{
  const showing=document.body.classList.toggle('all-times');
  allTimes.setAttribute('aria-pressed',String(showing));
  allTimes.textContent=showing?'段落の時刻だけ表示':'すべての時刻を表示';
 };
}
function lit(u,on){
 u.classList.toggle('speaking',on);
 if(u.matches('.sc-say'))u.closest('p').classList.toggle('speaking',on);
}

const utterances=all('.transcript.reading .sc-say, .transcript:not(.reading) p'), launch=all('[data-play]'), chapterButtons=all('.chap button'), chapters=articles.map(el=>+el.dataset.start);
const times=utterances.map(el=>+el.dataset.at);
const clock=t=>[Math.floor(t/3600),Math.floor(t/60)%60,Math.floor(t%60)].map(v=>String(v).padStart(2,'0')).join(':');
const lookup=(a,v)=>{let lo=0,hi=a.length;while(lo<hi){let m=(lo+hi)>>1;if(a[m]<=v)lo=m+1;else hi=m;}return Math.max(0,lo-1)};
const fileTimes=fileList.map(f=>f.start);
let fileNo=-1,pending=null,lastChapter=-1,lastLine=-1,auto=false,request=0,ended=false,engaged=false;
function activeTime(){return pending!==null?pending:ended?end:fileNo<0?0:Math.max(0,Math.min(end,fileList[fileNo].start+sound.currentTime))}
function showCue(focus=false){
 if(lastLine<0 || $('dialog[open]'))return;
 const item=utterances[lastLine], r=item.getBoundingClientRect();
 if(focus||r.top<10||r.bottom>innerHeight-dock.offsetHeight-20)item.scrollIntoView({block:'start',behavior:'instant'});
}
function setFollow(on){auto=on;follow.setAttribute('aria-pressed',String(on));follow.textContent=on?'追従中':'自動送り';if(on)showCue(true)}
function draw(){
 const at=activeTime(), ch=lookup(chapters,at), row=at<times[0]?-1:lookup(times,at), side=at>=starts[1]?1:0, sec=at-starts[side];
 if(lastChapter!==ch){
  if(lastChapter>=0)chapterButtons[lastChapter].setAttribute('aria-pressed','false');
  lastChapter=ch;
  here.textContent=articles[ch].dataset.label;
  here.title=here.textContent+' に移動';
  const d=articles[ch].dataset.path;
  $('#wavepath').setAttribute('d',d);
  pos.max=String(chapters[ch+1]||end);
  pos.min=String(chapters[ch]);
  pos.setAttribute('aria-label',here.textContent+' の再生位置');
 }
 const rangeEnd=chapters[ch+1]||end;
 const pc=Math.max(0,Math.min(1,(at-chapters[ch])/(rangeEnd-chapters[ch])));
 pos.value=String(at);pos.setAttribute('aria-valuetext',clock(sec));
 dock.style.setProperty('--at',pc*100+'%');progress.setAttribute('width',440*pc);
 const stamp=clock(ended?Math.round(sec):sec);
 $('#time').textContent=(side?'後 ':'前 ')+stamp;
 $('#duration').textContent='/ '+clock(Math.round((side?end:starts[1])-starts[side]));
 const run=!sound.paused&&!ended;
 toggle.setAttribute('aria-label',run?'一時停止':'再生');toggle.setAttribute('aria-pressed',String(run));chapterButtons[ch].setAttribute('aria-pressed',String(run));
 if(row!==lastLine){
  if(lastLine>=0)lit(utterances[lastLine],false);
  lastLine=row;
  if(row>=0 && engaged){lit(utterances[row],true);if(auto)showCue();}
 }
}
function fail(){error.hidden=false;error.textContent='音声を読み込めませんでした。再生ボタンで再試行できます。'}
function resume(){
 error.hidden=true;
 const req=++request;
 const p=sound.play();
 if(p)p.catch(err=>{if(req===request && err.name!=='AbortError'){fail();draw()}});
}
function sync(){
 if(pending===null || sound.readyState<1)return;
 const t=Math.min(Math.max(0,pending-fileList[fileNo].start),sound.duration);
 if(!Number.isFinite(t))return;
 try{sound.currentTime=t;pending=null;}catch{}
}
function seek(t,play){
 t=Math.max(0,Math.min(t,end-.02));const no=lookup(fileTimes,t);
 request++;engaged=true;ended=false;pending=t;
 if(fileNo!==no||sound.error){
  fileNo=no;
  sound.src=fileList[no].file;
  sound.load();
 }
 sync();sound.playbackRate=Number(speed.value);
 if(play)resume();else sound.pause();
 draw();
}
function pause(){request++;sound.pause();draw()}
function startOrPause(){
 if(!sound.paused){pause();return}
 if(fileNo===-1||ended||sound.error)seek(ended?0:activeTime(),true);else resume();
}
sound.addEventListener('loadedmetadata',()=>{sync();sound.playbackRate=Number(speed.value);draw()});
sound.addEventListener('canplay',()=>{sync();draw()});
for(const ev of ['playing','play','pause','timeupdate','seeked'])sound.addEventListener(ev,draw);
sound.addEventListener('error',()=>{if(sound.error)fail()});
sound.addEventListener('ended',()=>{
 if(fileNo+1<fileList.length){seek(fileList[fileNo+1].start,true)}
 else{ended=true;setFollow(false);draw()}
});
toggle.onclick=startOrPause;
launch.forEach(b=>b.addEventListener('click',()=>{
 if(b.getAttribute('aria-pressed')==='true'){pause();return}
 seek(+b.dataset.play,true);
}));
$('#rew').onclick=()=>seek(activeTime()-10,!sound.paused);
$('#fwd').onclick=()=>seek(activeTime()+10,!sound.paused);
follow.onclick=()=>setFollow(!auto);
here.onclick=()=>{if(lastLine>=0)showCue(true);else articles[lastChapter].scrollIntoView()};
pos.oninput=()=>seek(Number(pos.value),!sound.paused);
speed.onchange=()=>{sound.playbackRate=Number(speed.value)};
document.addEventListener('click',e=>{if(e.target.closest('a[href^="#"]'))setFollow(false)});
draw();
dock.hidden=false;

const dialog=$('#sheet'), image=$('#sheetbody img'), picker=$('#pg'), viewer=$('#sheetbody');
function page(n){
 if(n<1 || n>8)return;
 picker.value=String(n);
 $('#prev').disabled=n===1;$('#next').disabled=n===8;
 $('#actual').href='handout.pdf#page='+n;
 image.src='paper/'+n+'.webp';image.alt='当日配布資料　'+n+'頁';
 viewer.classList.remove('wide');viewer.scrollTo(0,0);
}
if(dialog.showModal){
 all('a[data-page]').forEach(a=>a.addEventListener('click',e=>{
  if(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)return;
  e.preventDefault();page(+a.dataset.page);dialog.showModal();
 }));
 $('#prev').onclick=()=>page(+picker.value-1);$('#next').onclick=()=>page(+picker.value+1);
 picker.onchange=()=>page(+picker.value);$('#close').onclick=()=>dialog.close();
 dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
 dialog.addEventListener('keydown',e=>{
  if(e.target===picker || viewer.classList.contains('wide'))return;
  if(e.key==='ArrowRight')page(+picker.value+1);
  if(e.key==='ArrowLeft')page(+picker.value-1);
 });
 image.onclick=e=>{
  const rx=e.offsetX/image.clientWidth,ry=e.offsetY/image.clientHeight;
  viewer.classList.toggle('wide');
  viewer.scrollTo(rx*image.clientWidth-viewer.clientWidth/2,ry*image.clientHeight-viewer.clientHeight/2);
 };
 image.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();viewer.classList.toggle('wide')}};
}

/* 講座の写真。再生ボタンの時刻は、関連する発言の開始位置。 */
function scoolPhotos(audio, cue, stopAudio) {
 const links = Array.from(document.querySelectorAll('a[data-photo-cue]'));
 const d = document.createElement('dialog');
 if (!links.length || !d.showModal) return;
 d.id = 'sc-view';
 d.setAttribute('aria-label','当日の写真');
 d.innerHTML = [
  '<div class="sc-controls">',
  '<button type="button" class="sc-prev" aria-label="前の写真">← 前</button>',
  '<span class="sc-count"></span>',
  '<button type="button" class="sc-next" aria-label="次の写真">次 →</button>',
  '<button type="button" class="sc-zoom">拡大</button>',
  '<button type="button" class="sc-exit" autofocus>閉じる</button></div>',
  '<div class="sc-plane"><img alt=""></div>',
  '<div class="sc-bottom"><div class="sc-title" aria-live="polite"></div>',
  '<div class="sc-actions"><button type="button" class="sc-listen"></button>',
  '<button type="button" class="sc-stop">一時停止</button>',
  '<button type="button" class="sc-goto">本文へ</button></div></div>'
 ].join('');
 document.body.append(d);
 const el = cls => d.querySelector('.sc-'+cls);
 const frame = el('plane'), img = frame.firstElementChild;
 let i = 0, item;
 function zoomIn(on, x=.5, y=.5){
  frame.classList.toggle('sc-large',on);
  el('zoom').textContent = on ? '縮小' : '拡大';
  frame.scrollTo(on ? img.width*x-frame.clientWidth/2 : 0, on ? img.height*y-frame.clientHeight/2 : 0);
 }
 function change(index){
  if(index<0 || index>=links.length) return;
  i=index;
  const a=links[i], id=a.dataset.photoCue;
  item=cue(id);
  img.src=a.href;
  img.alt=a.querySelector('img').alt;
  el('title').textContent=a.dataset.photoTitle;
  el('prev').disabled=i===0;
  el('next').disabled=i===links.length-1;
  el('count').textContent=(i+1)+' / '+links.length;
  el('listen').textContent='▶ '+item.label;
  el('listen').setAttribute('aria-label',item.label+' の発言から再生');
  zoomIn(false);
 }
 const syncStop=()=>{el('stop').disabled=audio.paused || audio.ended};
 for(const event of ['play','playing','pause','ended','emptied'])audio.addEventListener(event,syncStop);
 el('listen').onclick=()=>item.listen();
 el('stop').onclick=()=>{stopAudio();syncStop()};
 el('goto').onclick=()=>{
  d.close();
  item.line.scrollIntoView({block:'center',behavior:'instant'});
  const btn=(item.line.closest('p')||item.line).querySelector('button');if(btn&&btn.getClientRects().length)btn.focus({preventScroll:true});
 };
 el('exit').onclick=()=>d.close();
 el('prev').onclick=()=>change(i-1);
 el('next').onclick=()=>change(i+1);
 const large=()=>frame.classList.contains('sc-large');
 el('zoom').onclick=()=>zoomIn(!large());
 img.onclick=e=>zoomIn(!large(),e.offsetX/img.clientWidth,e.offsetY/img.clientHeight);
 d.addEventListener('click',e=>{if(e.target===d || e.target===frame)d.close()});
 d.addEventListener('keydown',e=>{
  if(large() || e.altKey || e.metaKey || e.ctrlKey)return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
   e.preventDefault();change(i+(e.key==='ArrowLeft'?-1:1));
  }
 });
 links.forEach((a,j)=>a.addEventListener('click',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
  e.preventDefault();change(j);syncStop();d.showModal();
 }));
}

scoolPhotos(sound,id=>{
 const line=document.getElementById(id);
 const label=(id.startsWith('u1-')?'前半 ':'後半 ')+(line.dataset.stamp||line.querySelector('.seektime').textContent);
 return {line,label,listen:()=>seek(+line.dataset.at,true)};
},pause);

if (document.getElementById('photo-list') && typeof HTMLDialogElement !== 'undefined' && HTMLDialogElement.prototype.showModal) {
 document.getElementById('photo-list').addEventListener('click',e=>{
  if(e.ctrlKey || e.metaKey || e.altKey || e.shiftKey)return;
  const first=document.querySelector('a[data-photo-cue]');
  if(first){e.preventDefault();first.click();}
 });
}
