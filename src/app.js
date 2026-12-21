import { story, checkpoints } from './story.js?v=13';
import { locationArtUrl } from './locations.js?v=8';

const labels = {
 ru: {brand:'ПРИКЛЮЧЕНИЯ РУТСА',tag:'интерактивная история',eyebrow:'ИСТОРИЯ ОДНОГО НЕУДАЧНОГО БОЧОНКА',hero:'Приключения',name:'Рутса',intro:'Говорят, вино развязывает язык. А иногда — целую цепочку неприятностей.',start:'Начать историю',resume:'Продолжить',note:'ПО МОТИВАМ КНИГИ · ИНТЕРАКТИВНАЯ ИСТОРИЯ',age:'18+',home:'В меню',hint:'СВАЙПНИ КАРТОЧКУ ИЛИ ВЫБЕРИ ДЕЙСТВИЕ',mobileHint:'СВАЙПНИ КАРТОЧКУ В СТОРОНУ ВЫБОРА',left:'ВЛЕВО',right:'ВПРАВО',next:'Далее',end:'АЛЬТЕРНАТИВНЫЙ ФИНАЛ',preview:'КОНЕЦ ДОСТУПНОЙ ЧАСТИ',openEnding:'ОТКРЫТЫЙ ФИНАЛ',restart:'С контрольной точки',again:'Начать заново',endingHome:'В главное меню',soundOn:'Выключить звук',soundOff:'Включить музыку',soundFailure:'Не удалось включить музыку. Проверьте звук устройства и настройки браузера.',switch:'Switch to English',error:'Не удалось сохранить прогресс в этом браузере.',confirm:'Начать историю заново? Сохранённая контрольная точка будет заменена.',footer:'ИСТОРИЯ, В КОТОРОЙ ВСЁ ПОШЛО НЕ ТАК',alt:'Фэнтезийная таверна в прибрежном городе на закате',progress:'ИСТОРИЯ РУТСА',narrative:'ИСТОРИЯ ПРОДОЛЖАЕТСЯ',musicHint:'Атмосферный звук можно включить вверху экрана.'},
 en: {brand:'THE ADVENTURES OF ROOTS',tag:'an interactive story',eyebrow:'THE STORY OF ONE UNFORTUNATE CASK',hero:'The adventures of',name:'Roots',intro:'They say wine loosens tongues. Sometimes, it unleashes a whole chain of trouble.',start:'Begin the story',resume:'Continue',note:'BASED ON THE BOOK · AN INTERACTIVE STORY',age:'18+',home:'Menu',hint:'SWIPE THE CARD OR CHOOSE AN ACTION',mobileHint:'SWIPE THE CARD TOWARDS YOUR CHOICE',left:'LEFT',right:'RIGHT',next:'Continue',end:'ALTERNATIVE ENDING',preview:'END OF PLAYABLE CONTENT',openEnding:'OPEN ENDING',restart:'From checkpoint',again:'Start over',endingHome:'Main menu',soundOn:'Mute sound',soundOff:'Enable music',soundFailure:'Music could not be enabled. Check your device volume and browser settings.',switch:'Переключить на русский',error:'Progress could not be saved in this browser.',confirm:'Start over? Your saved checkpoint will be replaced.',footer:'A STORY IN WHICH EVERYTHING WENT WRONG',alt:'A fantasy tavern in a coastal city at sunset',progress:'ROOTS’ STORY',narrative:'THE STORY CONTINUES',musicHint:'You can enable atmospheric sound above.'}
};
const app = document.querySelector('#app');
const langBtn = document.querySelector('#language');
const soundBtn = document.querySelector('#sound');
const storageKey = 'roots-adventures-checkpoint-v1';
let lang = 'ru', current = null, screen = 'home', sound = false, audio, master, timer, processing = false;
try { lang = localStorage.getItem('roots-language') === 'en' ? 'en' : 'ru'; } catch {}
const L = () => labels[lang];
const txt = x => x[lang];
function getSave(){ try { const save=JSON.parse(localStorage.getItem(storageKey)); return save && checkpoints.includes(save.checkpoint) ? save : null; } catch {return null;} }
function saveCheckpoint(id){ try {localStorage.setItem(storageKey,JSON.stringify({checkpoint:id}));} catch { const warning=document.querySelector('#warning'); if(warning) warning.textContent=L().error; } }
function globals(){ document.body.classList.toggle('is-home',screen==='home'); document.documentElement.lang=lang; document.querySelector('.top-title').innerHTML=`${L().brand} <small>${L().tag}</small>`; document.querySelector('footer span').textContent=L().footer; langBtn.innerHTML=`${lang.toUpperCase()} <span>⌄</span>`; langBtn.setAttribute('aria-label',L().switch); soundBtn.innerHTML=`♪ <span>${sound?'ON':'OFF'}</span>`; soundBtn.setAttribute('aria-pressed',String(sound)); soundBtn.setAttribute('aria-label',sound?L().soundOn:L().soundOff); soundBtn.title=sound?L().soundOn:L().soundOff; }
function home(){
 screen='home';current=null;processing=false;globals();
 const save=getSave();
 const saveNode=save && story[save.checkpoint];
 const copy=lang==='ru'
  ? {edition:'КАРТОЧНОЕ ПРИКЛЮЧЕНИЕ', subtitle:'Говорят, вино развязывает язык. А иногда — целую цепочку неприятностей.', begin:'Новая игра', continue:'Продолжить', save:'ВАША ИСТОРИЯ', noSave:'НОВАЯ ИСТОРИЯ', noSaveDetail:'Бартеймер ждёт', footer:'ИСТОРИЯ, В КОТОРОЙ ВСЁ ПОШЛО НЕ ТАК', sound:'МУЗЫКА И ЯЗЫК — ВВЕРХУ СПРАВА'}
  : {edition:'A CARD-BASED ADVENTURE', subtitle:'They say wine loosens tongues. Sometimes, it unleashes a whole chain of trouble.', begin:'New game', continue:'Continue', save:'YOUR STORY', noSave:'A NEW STORY', noSaveDetail:'Bartheimer awaits', footer:'A STORY IN WHICH EVERYTHING WENT WRONG', sound:'MUSIC AND LANGUAGE — TOP RIGHT'};
 app.innerHTML=`<section class="home game-menu" aria-label="${L().brand}">
  <div class="hero-art" role="img" aria-label="${L().alt}"></div><div class="hero-shade"></div><div class="menu-ambience" aria-hidden="true"><div class="window-lights"><b></b><b></b><b></b><b></b><b></b></div><i></i><i></i><i></i><i></i><i></i></div>
  <div class="menu-frame" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
  <div class="menu-content">
   <div class="menu-kicker"><span>✦</span> ${copy.edition} <span>✦</span></div>
   <h1 class="menu-title"><span>${L().hero}</span><em>${L().name}</em></h1>
   <div class="menu-title-rule" aria-hidden="true"><i></i><span>✧</span><i></i></div>
   <p class="menu-subtitle">${copy.subtitle}</p>
   <div class="menu-actions">
    ${save?`<button class="menu-button menu-button-main" id="resume"><span class="menu-button-icon" aria-hidden="true">❖</span><span class="menu-button-copy"><strong>${copy.continue}</strong><small>${txt(saveNode.title)}</small></span><span class="menu-button-arrow" aria-hidden="true">›</span></button>`:''}
    <button class="menu-button menu-page" id="start"><span class="menu-page-mark" aria-hidden="true">❧</span><span class="menu-button-copy"><strong>${copy.begin}</strong><small>${save?copy.noSave:copy.noSaveDetail}</small></span><span class="menu-button-arrow" aria-hidden="true">›</span></button>
   </div>
   <div class="menu-save"><span aria-hidden="true">${save?'❧':'✧'}</span> ${save?copy.save:copy.noSave} <i></i> ${save?txt(saveNode.chapter):copy.noSaveDetail}</div>
  </div>
  <div class="menu-footer"><span>${copy.footer}</span><span class="menu-age">18+</span></div>
  <div class="book-transition" aria-hidden="true"><div class="book-camera"><div class="opening-book"><div class="book-cover"></div><div class="book-left"><span>✧</span><i></i><i></i><i></i><i></i></div><div class="book-right"><span>✦</span><i></i><i></i><i></i><i></i></div><div class="book-turn"><div class="book-turn-front"><span>❧</span><i></i><i></i><i></i></div><div class="book-turn-back"><span>✧</span><i></i><i></i><i></i></div></div><div class="book-spine"></div></div></div><div class="book-fade"></div></div>
 </section>`;
 document.querySelector('#start').onclick=()=>{if(processing)return;if(save && !window.confirm(L().confirm))return;startNewGame();};
 document.querySelector('#resume')?.addEventListener('click',()=>go(save.checkpoint));
}
function startNewGame(){
 if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){go('c01');return;}
 const menu=document.querySelector('.game-menu');
 if(!menu){go('c01');return;}
 processing=true;
 // Prevent a language change, another start or a resume from racing the animation.
 const controls=[...document.querySelectorAll('#start,#resume,#language,#sound')];
 controls.forEach(button=>{button.disabled=true;});
 menu.classList.add('opening-story');
 window.setTimeout(()=>{controls.forEach(button=>{button.disabled=false;});go('c01');},2600);
}

function go(id){ const node=story[id]; if(!node){home();return;} current=id; processing=false; if(node.checkpoint) saveCheckpoint(id); if(!node.place){ending(id,node);return;} screen='story'; globals(); const decision=!!node.left;
 const artUrl=locationArtUrl(node.place.ru);
 app.innerHTML=`<section class="play" style="--scene-art: url('${artUrl}')"><div class="play-heading"><button id="home" class="back">← <span>${L().home}</span></button><div class="play-progress"><span>${L().progress}</span><i></i><b>✦</b></div><div class="play-count">${txt(node.chapter)}</div></div><div class="card-wrap"><article class="card" id="card" tabindex="0" aria-label="${txt(node.title)}"><div class="card-art" role="img" aria-label="${txt(node.place)}" style="--location-art: url('${artUrl}')"><div class="card-art-shade"></div><div class="card-location">✦ &nbsp; ${txt(node.place)}</div><div class="card-number">${decision?'✦':'❧'}</div></div><div class="card-content"><div class="card-chapter">${txt(node.chapter)}</div><h2>${txt(node.title)}</h2><div class="ornament"><i></i><span>✦</span><i></i></div><p>${txt(node.text)}</p></div></article><div class="swipe-label swipe-left">${L().left}</div><div class="swipe-label swipe-right">${L().right}</div></div>${decision?`<div class="actions"><button class="choice" id="left"><span class="arrow">←</span><span><small>${L().left}</small><strong>${txt(node.left.text)}</strong></span></button><div class="choice-divider">✦</div><button class="choice right" id="right"><span><small>${L().right}</small><strong>${txt(node.right.text)}</strong></span><span class="arrow">→</span></button></div><div class="mobile-directions" aria-hidden="true"><div><small>← ${L().left}</small><span>${txt(node.left.text)}</span></div><div><small>${L().right} →</small><span>${txt(node.right.text)}</span></div></div><p class="hint desktop-hint">${L().hint}</p><p class="hint mobile-hint">${L().mobileHint}</p>`:`<div class="narrative-actions"><button class="primary next" id="next">${L().next}<b>→</b></button><p class="hint">${L().narrative}</p></div>`}<div id="warning" class="warning" role="status"></div></section>`;
 document.querySelector('#home').onclick=home;
 if(decision){document.querySelector('#left').onclick=()=>choose('left');document.querySelector('#right').onclick=()=>choose('right');setupSwipe();} else document.querySelector('#next').onclick=()=>go(node.next);
}
function ending(id,node){screen='ending';globals(); const save=getSave();app.innerHTML=`<section class="ending"><div class="ending-inner"><div class="end-mark">✦</div><p class="eyebrow end-eyebrow">${node.endingKind==='open'?L().openEnding:id.startsWith('p')?L().preview:L().end}</p><h1>${txt(node.title)}</h1><div class="ornament"><i></i><span>✦</span><i></i></div><p class="ending-text">${txt(node.text)}</p><div class="ending-buttons">${save?`<button class="primary" id="checkpoint">${L().restart}<b>↻</b></button>`:''}<button class="secondary" id="again">${L().again}<b>→</b></button><button class="text-button" id="home">${L().endingHome}</button></div></div></section>`;document.querySelector('#checkpoint')?.addEventListener('click',()=>go(save.checkpoint));document.querySelector('#again').onclick=()=>go('c01');document.querySelector('#home').onclick=home;}
function choose(side){if(processing||!current||!story[current]?.[side])return; processing=true; const target=story[current][side].to;const card=document.querySelector('#card');card.classList.add(side==='left'?'exit-left':'exit-right');const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;setTimeout(()=>go(target),reduce?0:200);}
function setupSwipe(){const card=document.querySelector('#card');let startX=0,startY=0,active=false,dragging=false;card.addEventListener('pointerdown',e=>{if(e.button!==0)return;startX=e.clientX;startY=e.clientY;active=true;dragging=false;});card.addEventListener('pointermove',e=>{if(!active)return;const dx=e.clientX-startX,dy=e.clientY-startY;if(!dragging && Math.abs(dx)>12 && Math.abs(dx)>Math.abs(dy)*1.3){dragging=true;card.setPointerCapture(e.pointerId);}if(dragging){card.style.transform=`translateX(${dx}px) rotate(${Math.max(-9,Math.min(9,dx/20))}deg)`;document.querySelector('.card-wrap').classList.toggle('drag-left',dx < -35);document.querySelector('.card-wrap').classList.toggle('drag-right',dx > 35);}});function finish(e){if(!active)return;active=false;const dx=e.clientX-startX;card.style.transform='';document.querySelector('.card-wrap')?.classList.remove('drag-left','drag-right');if(dragging&&Math.abs(dx)>80)choose(dx<0?'left':'right');dragging=false;}card.addEventListener('pointerup',finish);card.addEventListener('pointercancel',()=>{active=false;dragging=false;card.style.transform='';document.querySelector('.card-wrap')?.classList.remove('drag-left','drag-right');});}
// The browser must start audio inside a user gesture. Keep the generated soundtrack
// conservative in volume but audible on phone speakers (unlike the old low sine drone).
async function toggleSound(){
 const notice=document.querySelector('#audio-warning');if(notice)notice.textContent='';
 if(sound){sound=false;clearInterval(timer);if(master&&audio)master.gain.setTargetAtTime(0,audio.currentTime,.12);globals();return;}
 try{
  const AudioContextClass=window.AudioContext||window.webkitAudioContext;
  if(!AudioContextClass) throw new Error('Web Audio is unavailable');
  audio=audio||new AudioContextClass();
  // Invoke resume before yielding, while the click activation is still available.
  await audio.resume();
  if(audio.state!=='running') throw new Error('Audio context was not started');
  master=audio.createGain();master.gain.value=0;master.connect(audio.destination);
  master.gain.setTargetAtTime(.23,audio.currentTime,.15);
  sound=true;
  // A gentle looping folk-like melody with a softer alternating bass.
  const melody=[440,523.25,587.33,659.25,587.33,523.25,440,392, 440,523.25,587.33,523.25,493.88,440,392,329.63];
  let step=0;
  function note(freq,when,duration,level,type){
   const osc=audio.createOscillator(), envelope=audio.createGain();
   osc.type=type;osc.frequency.value=freq;
   envelope.gain.setValueAtTime(.0001,when);
   envelope.gain.exponentialRampToValueAtTime(level,when+.035);
   envelope.gain.exponentialRampToValueAtTime(.0001,when+duration);
   osc.connect(envelope).connect(master);osc.start(when);osc.stop(when+duration+.02);
  }
  const play=()=>{if(!sound||audio.state!=='running')return;const now=audio.currentTime;note(melody[step%melody.length],now,.52,.36,'triangle');if(step%4===0)note([220,174.61,196,164.81][Math.floor(step/4)%4],now,.9,.20,'triangle');step++;};
  play();timer=setInterval(play,500);globals();
 }catch(error){sound=false;clearInterval(timer);globals();const notice=document.querySelector('#audio-warning');if(notice)notice.textContent=L().soundFailure;console.error('Audio could not start:',error);}
}
langBtn.addEventListener('click',()=>{lang=lang==='ru'?'en':'ru';try{localStorage.setItem('roots-language',lang);}catch{} if(screen==='home')home();else if(screen==='story')goWithoutSave(current);else ending(current,story[current]);});
function goWithoutSave(id){const checkpoint=story[id].checkpoint;story[id].checkpoint=false;go(id);story[id].checkpoint=checkpoint;}
soundBtn.addEventListener('click',toggleSound);
document.addEventListener('keydown',e=>{if(screen!=='story'||!story[current]?.left||e.altKey||e.ctrlKey||e.metaKey)return;const target=e.target;if(target instanceof HTMLElement && (target.tagName==='BUTTON'||target.tagName==='INPUT'||target.isContentEditable))return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();choose(e.key==='ArrowLeft'?'left':'right');}});
window.addEventListener('hashchange',()=>{if(location.hash==='#home')home();});
home();
