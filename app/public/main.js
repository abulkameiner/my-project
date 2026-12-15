'use strict';
const statuses={live:'В игре',finished:'Завершён',ready:'Готов к игре',waiting:'Ожидание',bye:'Автопроход'};
let t, list=[], tab=query.get('view')==='board'?'board':'bracket', zoom=1, filter='all', term='', busy=false;
let pinnedMatch=null;
let noticeTimer, timer, offline=false, epoch=0;
const admin=()=>t?.role==='admin', viewer=()=>t?.role==='viewer';
const tournamentUrl=id=>`/api/tournaments/${encodeURIComponent(id)}`;
const tourPath=()=>tournamentUrl(t.id);
const person=id=>t.participants.find(p=>p.id===id);
const name=id=>person(id)?.name||'Участник не определён';
const match=id=>t.matches.find(m=>m.id===+id);
const stage=(r,rounds=Math.max(...t.matches.map(x=>x.round)))=>['Финал','Полуфиналы','Четвертьфиналы','1/8 финала','1/16 финала','1/32 финала'][rounds-r];
const status=m=>`<span class="status ${m.status}">${m.status==='live'?'<i></i>':m.status==='finished'?icon('CheckCheck',14):''}${statuses[m.status]}</span>`;
const stats=()=>[t.matches.filter(m=>m.status==='finished').length,t.participants.length-1];
function toast(text, error=false){
 clearTimeout(noticeTimer);
 const x=$('#toast'); x.textContent=text;x.className=error?'show danger':'show';
 noticeTimer=setTimeout(()=>x.className='',3600);
}
function report(err){
 const message=err.status?err.message:'Сервер не отвечает. Проверьте соединение и повторите попытку.';
 if(dialog.open && $('#error')) {$('#error').textContent=message;$('#error').scrollIntoView({block:'nearest'});}
 else toast(message,true);
}
function crest(id,size=24){
 const p=person(id);if(!p)return `<span class="crest ghost" style="--s:${size}px">${icon('CircleDashed',size*.65)}</span>`;
 return seedBadge(p.seed,size);
}
function logoCup(){
 return '<span class="cup">'+icon('Trophy',60)+'</span>';
}
function header(){
 applyTheme(t.sport||'');
 topbar.innerHTML=`<div class="wrap row nav">${admin()?globalNav('tournaments'):logo}<span class="spacer"></span><span class="role">${icon(admin()?'Shield':viewer()?'Eye':'Flag',16)} ${labels[t.role]}</span>${themeButton()}${ib('help','CircleHelp','Помощь','plain')}${admin()?newLink():''}</div>`;
}
function render(){
 const old=$('.pan'), pos=[old?.scrollLeft||0,old?.scrollTop||0], expanded=$('.arena')?.classList.contains('expanded');
 header();
 document.title=`${t.name} · 2much competition`;
 const [done,total]=stats();
 const controls=admin()?`${btn('share','Поделиться','Share2')}${btn('board','Табло','Monitor','dark')}${ib('more','Ellipsis','Действия с турниром')}`:btn('board','Табло','Monitor','dark');
 const tabs=[['bracket','Network','Сетка'],['matches','ListChecks','Матчи',total],['people','Users','Участники',t.participants.length],...(admin()?[['events','History','История']]:[])];
 const sport=discipline(t.sport);
 const meta=[[sport.group==='esports'?'Gamepad2':'Dumbbell',sport.label],['CalendarDays',day(t.date)],['MapPin',t.venue]].filter(a=>a[1]).map(([i,v])=>`<span>${icon(i,16)}${h(v)}</span>`).join('');
 document.body.classList.toggle('screen',tab==='board');
 if(tab==='board'){main.innerHTML=board();sync();return;}
 main.innerHTML=`<div class="wrap">
 <div class="hero row" data-sport="${sport.key}">${sportBanner(t.sport,'cover-photo')}<div class="identity"><div class="heading row"><h1>${h(t.name)}</h1><span class="tag ${t.champion?'won':''}"><i></i>${t.champion?'Завершён':'Идёт турнир'}</span></div><div class="meta">${meta}</div></div><div class="row actions">${controls}</div></div>
 <nav class="tabs">${tabs.map(([k,i,l,n])=>btn('tab',l+(n?`<b>${n}</b>`:''),i,tab===k?'on':'',`data-tab="${k}" aria-current="${tab===k?'page':'false'}"`)).join('')}<span class="spacer"></span><span id="sync"></span></nav>
 <div id="view">${tab==='bracket'?bracket(done,total):tab==='people'?people():tab==='events'?events():matches()}</div></div>`;
 sync();
 if(tab==='bracket'){
  if(expanded)$('.arena').classList.add('expanded');
  layout(); $('.pan').scrollTo(...pos); draggable();
 }
}
function sync(){
 const el=$('#sync');
 if(el){el.className=offline?'offline':'';el.innerHTML=(offline?icon('TriangleAlert',14):icon('RefreshCw',13))+(offline?'Нет соединения':'Автообновление');}
}
function team(m,side){
 const id=m[side], p=person(id), score=side==='a'?m.scoreA:m.scoreB;
 const winner=m.winner===id&&id!=null;
 const pending=t.matches.find(x=>x.round===m.round-1&&x.position===2*m.position-(side==='a'?1:0));
 const title=p?.name||(pending?`Победитель №${pending.id}`:'Свободно');
 return `<span class="team ${winner?'winner':m.winner&&id?'loser':!p?'empty':''}">${crest(id,22)}<span class="truncate" title="${h(title)}">${h(title)}</span>${winner?icon('Check',15):''}<strong>${['live','finished'].includes(m.status)?score:'–'}</strong></span>`;
}
function card(m){
 return `<button type="button" class="match ${m.status}" data-act="match" data-id="${m.id}" aria-label="Матч №${m.id}, ${h(name(m.a))} и ${h(name(m.b))}"><span class="match-head"><span class="truncate">№${m.id}${m.time?' · '+h(m.time):''}${m.court?' · '+h(m.court):''}</span>${status(m)}</span>${team(m,'a')}${team(m,'b')}</button>`;
}
function bracket(done,total){
 const n=t.matches.at(-1).round;
 const rounds=Array.from({length:n},(_,i)=>`<section class="round"><h3>${stage(i+1,n)}</h3><div class="games">${t.matches.filter(m=>m.round===i+1).map(card).join('')}</div></section>`).join('');
 return `<section class="arena">
 <div class="tools row"><span class="format">${icon('Swords',17)}На выбывание</span><span class="progress"><b style="width:${done/total*100}%"></b></span><span class="stat">${done} из ${total} сыграно</span><span class="spacer"></span>
 <div class="zoom row">${ib('minus','Minus','Уменьшить')}<button data-act="reset" title="Исходный масштаб" id="scale">${Math.round(zoom*100)}%</button>${ib('plus','Plus','Увеличить')}</div>${ib('fit','Scan','Вместить сетку')}${ib('expand','Maximize','На весь экран')}</div>
 <div class="pan" tabindex="0" aria-label="Турнирная сетка"><div class="scale-box"><div class="tree">
 <svg class="wires" aria-hidden="true"></svg>${rounds}
 <section class="round last"><h3>${icon('Trophy',16)}Чемпион</h3><div class="games"><div class="podium">${logoCup()}<small>${t.champion?'Победитель турнира':'Кубок турнира'}</small><strong>${t.champion?h(name(t.champion)):'Чемпион определится после финала'}</strong></div></div></section>
 </div></div></div></section>`;
}
function layout(fit=false){
 const pan=$('.pan');if(!pan)return;
 const tree=$('.tree'), count=$('.tree').querySelectorAll('.round').length, first=t.matches.filter(m=>m.round===1).length;
 const gap=56, width=Math.max(234,Math.min(322,Math.floor((pan.clientWidth-48-(count-1)*gap+24)/count)));
 tree.style.setProperty('--w',width+'px');tree.style.setProperty('--gap',gap+'px');
 const row=window.innerHeight<840?116:132;
 tree.style.height=(first*row+72)+'px';
 const W=tree.offsetWidth,H=tree.offsetHeight;
 if(fit)zoom=Math.max(.12,Math.min(1,Math.floor(100*Math.min((pan.clientWidth-4)/W,(pan.clientHeight-2)/H))/100));
 $('.scale-box').style.cssText=`width:${W*zoom}px;height:${H*zoom}px`;
 tree.style.transform=`scale(${zoom})`;
 $('#scale').textContent=Math.round(zoom*100)+'%';
 const segments=[];
 const center=(el)=>{let x=el.offsetLeft,y=el.offsetTop;for(let p=el.offsetParent;p&&p!==tree;p=p.offsetParent){x+=p.offsetLeft;y+=p.offsetTop;}return [x,y+el.offsetHeight/2];};
 for(const m of t.matches){
  const next=t.matches.find(z=>z.round===m.round+1&&z.position===Math.ceil(m.position/2));
  const el=$(`.match[data-id="${m.id}"]`), target=next?$(`.match[data-id="${next.id}"]`):$('.podium');
  const [x,y]=center(el),[u,v]=center(target); const a=x+el.offsetWidth,b=(a+u)/2,d=Math.abs(v-y)<14?0:Math.sign(v-y);
  segments.push(`<path data-from="${m.id}" d="${d?`M${a} ${y}H${b-7}q7 0 7 ${7*d}V${v-7*d}q0 ${7*d} 7 ${7*d}H${u}`:`M${a} ${y}H${u}`}" class="${m.winner?'played':''}"/>`);
 }
 $('.wires').innerHTML=segments.join('');
}
function draggable(){
 const pan=$('.pan'); let start;
function trace(e){
  const origin=e.target.closest('.match');
  for(const el of pan.querySelectorAll('.route'))el.classList.remove('route');
  if(!origin)return;
  let m=match(origin.dataset.id);
  while(m){
   $(`.match[data-id="${m.id}"]`,pan).classList.add('route');
   $(`path[data-from="${m.id}"]`,pan)?.classList.add('route');
   m=t.matches.find(x=>x.round===m.round+1&&x.position===Math.ceil(m.position/2));
  }
  $('.podium',pan).classList.add('route');
 }
 pan.onpointerover=trace;pan.onfocusin=trace;
 pan.onpointerleave=pan.onfocusout=()=>{for(const el of pan.querySelectorAll('.route'))el.classList.remove('route');};
 pan.onpointerdown=e=>{
  if(e.pointerType!=='mouse'||e.target.closest('button')||e.button!==0)return;
  pan.setPointerCapture(e.pointerId);start=[e.clientX+pan.scrollLeft,e.clientY+pan.scrollTop];pan.classList.add('drag');
 };
 pan.onpointermove=e=>{if(start)pan.scrollTo(start[0]-e.clientX,start[1]-e.clientY);};
 pan.onlostpointercapture=()=>{start=null;pan.classList.remove('drag');};
}
function shortTeam(id){return `<span class="row mini">${crest(id)}<span class="truncate">${h(name(id))}</span></span>`;}
function matches(){
 return `<div class="table-wrap">
 <div class="row filters"><label class="search">${icon('Search')}<input type="search" id="search" placeholder="Команда или площадка" value="${h(term)}" aria-label="Поиск матчей"></label>
 <select id="filter" aria-label="Статус матча">${Object.entries({all:'Все статусы',...statuses}).map(([k,v])=>`<option value="${k}" ${k===filter?'selected':''}>${v}</option>`).join('')}</select><span class="spacer"></span>${admin()?btn('csv','Скачать CSV','Download'):''}</div><div id="rows">${rows()}</div></div>`;
}
function rows(){
 const items=t.matches.filter(m=>(filter==='all'||filter===m.status)&&[name(m.a),name(m.b),m.court,m.time,'№'+m.id].join(' ').toLowerCase().includes(term.trim().toLowerCase()));
 return items.map(m=>`<button class="match-row" data-act="match" data-id="${m.id}"><span class="dim">№${m.id}</span>
 <span>${stage(m.round)}<small>${h([m.time,m.court].filter(Boolean).join(' · ')||'Без расписания')}</small></span>
 <span class="duel">${shortTeam(m.a)}<strong>${scoreLine(m)}</strong>${shortTeam(m.b)}</span>${status(m)}${icon('ChevronRight')}</button>`).join('')||'<p class="loading">Матчи не найдены. Проверьте фильтр и запрос.</p>';
}
function people(){
 return `<div class="table-wrap"><div class="people table-head"><span>Посев</span><span>Участник</span><span>Игр</span><span>Побед</span><span>Очки</span><span>Статус</span></div>${t.participants.map(p=>{
 const played=t.matches.filter(m=>[m.a,m.b].includes(p.id)&&m.status==='finished');
 const won=played.filter(m=>m.winner===p.id).length;
 const points=played.reduce((s,m)=>s+(p.id===m.a?m.scoreA:m.scoreB),0);
 return `<button class="people" data-act="player" data-id="${p.id}"><span>${p.seed}</span>${shortTeam(p.id)}<span>${played.length}</span><span>${won}</span><span>${points}</span><span>${p.id===t.champion?'Чемпион':played.length>won?'Выбыл':'В сетке'}</span></button>`;}).join('')}</div>`;
}
function events(){
 return `<div class="table-wrap">${[...t.events].sort((a,b)=>b.id-a.id).map(e=>`<div class="event"><span>${icon('History',16)} ${h(new Date(e.at).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'}))}</span><span>${h(labels[e.actor]||e.actor)}</span><strong>${h(e.detail)}</strong></div>`).join('')}</div>`;
}
function board(){
 const live=t.matches.filter(m=>m.status==='live'), ready=t.matches.filter(m=>m.status==='ready');
 ready.sort((a,b)=>(a.time||'24:00').localeCompare(b.time||'24:00')||a.id-b.id);
 const pool=t.champion?[t.matches.at(-1)]:live.length?live:ready;
 if(!pool.some(m=>m.id===pinnedMatch))pinnedMatch=null;
 const focus=pinnedMatch?[match(pinnedMatch)]:live.length?pool:pool.slice(0,2);
 const next=ready.filter(m=>!focus.includes(m));
 return `<div class="tv"><div class="row broadcast-head">${logo}<span class="spacer"></span>${themeButton()}${ib('tvfull','Maximize','На весь экран')}${btn('closeBoard','Сетка','Network')}</div>
 <div class="tv-title"><h1>${h(t.name)}</h1><p>${h([t.sport,t.venue].filter(Boolean).join(" · "))}</p><span id="sync"></span></div>
 ${t.champion?`<div class="champ row">${logoCup()}<div><small>Чемпион</small><h2>${h(name(t.champion))}</h2></div></div>`:''}
 ${pool.length>1?`<div class="tv-controls"><label>На табло <select id="display-match"><option value="">${live.length?'Все текущие матчи':'Ближайшие матчи'}</option>${pool.map(m=>`<option value="${m.id}" ${m.id===pinnedMatch?'selected':''}>№${m.id} · ${h(name(m.a))} — ${h(name(m.b))}</option>`).join('')}</select></label></div>`:''}
 <div class="broadcast-list">${focus.map(m=>`<div data-game="${m.id}" class="tv-match ${focus.length>1?'multi':'single'}">${sportBanner(t.sport,'tv-photo')}<div class="tv-caption">${status(m)}<span>${roundName(m.round,t.matches.at(-1).round)} · №${m.id}</span><span>${h([m.court,m.time].filter(Boolean).join(" · "))}</span></div><div class="tv-pair">${shortTeam(m.a)}<b>${scoreLine(m)}</b>${shortTeam(m.b)}</div></div>`).join('')}
 </div>
 ${next.length?`<section class="ribbon"><h3>${live.length?'Далее':'В расписании'}</h3><div>${next.slice(0,6).map(m=>`<div class="next"><time>${h(m.time)||'№'+m.id}</time><b>${h(name(m.a))} — ${h(name(m.b))}</b><span>${h(m.court)}</span></div>`).join('')}</div></section>`:''}
 </div>`;
}
function modal(title,content,subtitle='',style=''){
 dialog.innerHTML=`<div class="modal-head row ${style}"><div>${subtitle?`<small>${subtitle}</small>`:''}<h2 id="modal-title">${h(title)}</h2></div>${ib('close','X','Закрыть','plain')}</div><div class="modal-body">${content}<p role="alert" id="error"></p></div>`;
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
}
function scoreBox(m,side,edit){
 const id=side==='A'?m.a:m.b, value=m['score'+side]??0;
 return `<div class="score-box">${crest(id,38)}<b>${h(name(id))}</b>${edit?`<div class="row counter">${ib('dec'+side,'Minus','Уменьшить счёт '+name(id))}<input type="number" inputmode="numeric" id="score${side}" aria-label="Счёт ${h(name(id))}" min="0" max="999" required value="${value}">${ib('inc'+side,'Plus','Увеличить счёт '+name(id))}</div>`:`<strong>${m['score'+side]??'–'}</strong>`}</div>`;
}
function openMatch(id,editing=false){
 const m=match(id), canPlay=['ready','live'].includes(m.status), edit=!viewer()&&(canPlay||editing);
 const schedule=!viewer()&&m.status!=='bye'&&m.status!=='finished';
 const caption=`${h(roundName(m.round,t.matches.at(-1).round))}${m.court?' · '+h(m.court):''}${m.time?' · '+h(m.time):''}`;
 modal(editing?'Исправление результата':'Матч № '+String(m.id).padStart(2,'0'),`
 <div id="editor" data-id="${id}">
   <div class="match-state">${status(m)}${admin()&&m.status==='finished'?'<small>Версия турнира '+t.revision+'</small>':''}</div><div class="score-area">${scoreBox(m,'A',edit)}${scoreBox(m,'B',edit)}</div>
 ${m.winner&&!editing?`<p class="win">${icon('Trophy')} ${h(name(m.winner))} ${m.status==='bye'?'проходит без игры':m.round===t.matches.at(-1).round?'выигрывает турнир':'проходит дальше'}</p>`:''}
 ${m.status==='waiting'?'<p class="note">Счёт станет доступен, когда определятся оба участника.</p>':''}
 ${editing?`<label class="field">Причина исправления<input id="reason" maxlength="200" placeholder="Например, судья перепутал стороны"></label><div id="impact"></div><div class="row foot">${btn('backMatch','Назад')}${btn('preview','Проверить изменения','Scan','hot')}</div>`:
 edit?`<div class="row foot">${btn('score',m.status==='ready'?'Начать матч':'Сохранить счёт','Play','dark')}${btn('finish','Завершить матч','Flag','hot')}</div>`:
 m.status==='finished'&&admin()?btn('edit','Исправить результат','Pencil','wide'):''}
 ${schedule?`<details class="schedule" ${m.status==='waiting'?'open':''}><summary>Площадка и время</summary><div class="pair"><label class="field">Площадка<input id="court" value="${h(m.court)}" maxlength="80" placeholder="${discipline(t.sport).group==='esports'?'Лобби A':'Корт 1'}"></label><label class="field">Начало<input type="time" id="time" value="${h(m.time)}"></label></div>${btn('schedule','Сохранить расписание','CalendarClock','wide')}</details>`:''}</div>`,caption,'stripe-head');
}
function getScores(){
 const a=$('#scoreA'),b=$('#scoreB');
 if(!a.reportValidity()||!b.reportValidity())return;
 return {scoreA:a.valueAsNumber,scoreB:b.valueAsNumber};
}
function share(){
 const prefix=`${location.origin}/?id=${encodeURIComponent(t.id)}`;
 const link=(label,value,type)=>`<label class="field">${label}<span class="row link"><input readonly id="${type}" value="${h(value)}" aria-label="${label}">${ib('copy'+type,'Copy','Копировать '+label.toLowerCase())}${btn('','', 'ExternalLink','square',`data-link="${h(value)}" aria-label="Открыть в новой вкладке"`)}</span></label>`;
 modal('Доступ к турниру',`<div class="row"><strong>Публичный просмотр</strong><span class="spacer"></span>${btn('publish',t.public?'Закрыть доступ':'Открыть доступ',t.public?'EyeOff':'Eye','small')}</div>
 ${t.public?link('Табло зрителя',prefix+'&view=board','tv')+link('Сетка зрителя',prefix+'&view=bracket','view'):'<p class="note">Табло закрыто для зрителей.</p>'}
 <hr>${link('Рабочий экран судьи',prefix+'#judge='+encodeURIComponent(t.judgeKey),'judge')}
 <p class="note">Судья может вести счёт и менять расписание. Передавайте эту ссылку только судье.</p>
 ${btn('rotate','Заменить ссылку судьи','RotateCcw','small')}
 <p class="note">${['127.0.0.1','localhost','[::1]'].includes(location.hostname)?'Ссылки с этим адресом открываются только на данном компьютере. Для других устройств нужен запуск в локальной сети и адрес компьютера вместо '+h(location.hostname)+'.':'Открывайте ссылки на устройствах в той же сети.'}</p>`);
}
function more(){
 modal('Действия с турниром',`<div class="options">${btn('csv','Выгрузить протокол CSV','FileDown')}${btn('print','Печать расписания и результатов','Printer')}${btn('duplicate','Новый турнир с этим составом','Copy')}${btn('share','Управление доступом','Settings')}</div>`,h(t.name));
}
function help(){
 modal('Как вести турнир',`<h3>Сетка</h3><p>Наведите курсор на матч, чтобы проследить путь к финалу. Откройте карточку матча, чтобы посмотреть участников, время и счёт. Перетаскивайте сетку за свободное поле. Нажмите ${icon('Scan')} для обзора всех раундов.</p>
 <h3>Матчи и участники</h3><p>Найдите игру по названию команды, площадке или статусу. В списке участников выберите команду, чтобы увидеть её встречи.</p>
 ${viewer()?'':`<h3>Работа судьи</h3><p>В карточке укажите площадку или игровой сервер и время. Введите счёт или нажмите «+» и сохраните. Для выхода победителя в следующий раунд нажмите «Завершить матч».</p>`}
 ${admin()?`<h3>Исправления</h3><p>Выберите завершённый матч, укажите новый счёт и причину. До подтверждения вы увидите, какие результаты будут сброшены. История сохраняет каждое изменение.</p>`:''}
 <p class="note">Табло опрашивает сервер каждые три секунды. Если данные изменились во время правки, откройте матч заново.</p>`);
}
async function load(id){
 const token=++epoch;
 const data=await request(tournamentUrl(id));
 if(token===epoch){t=data;render();sync();}
}
function replace(data,msg,close=true){
 ++epoch;t=data;if(close)dialog.close();render();if(msg)toast(msg);
}
function busyState(on){
 busy=on;
 if(dialog.open)dialog.setAttribute('aria-busy',String(on));
}
async function run(fn){
 if(busy)return;
 busyState(true);
 if($('#error'))$('#error').textContent='';
 try{await fn();}catch(e){
  report(e);
  if(e.status===409&&dialog.open)$('#error').insertAdjacentHTML('beforeend',btn('reload','Обновить данные','RefreshCw','wide'));
 }finally{busyState(false);}
}
function undoPreview(){
 if(!$('#impact'))return;
 $('#impact').innerHTML='';
 const b=$('[data-act="correct"]');if(b){b.dataset.act='preview';b.innerHTML=icon('Scan')+'Проверить изменения';}
}
async function writeMatch(action,id){
 let payload={action,revision:t.revision};
 if(action==='schedule'){
  payload.court=$('#court').value; payload.time=$('#time').value;
 }else{
  const scores=getScores();if(!scores)return;
  Object.assign(payload,scores);
  if(action==='preview'||action==='correct'){
   const reason=$('#reason').value.trim();
   if(!reason){$('#error').textContent='Укажите причину исправления.';$('#reason').focus();return;}
   if(action==='correct')payload.reason=reason;
  }
 }
 const data=await request(tourPath()+'/matches/'+id,payload);
 if(action==='preview'){
  if(!$('#impact')||JSON.stringify(getScores())!==JSON.stringify({scoreA:payload.scoreA,scoreB:payload.scoreB}))return;
  const m=match(id), winner=name(payload.scoreA>payload.scoreB?m.a:m.b);
  const next=t.matches.find(x=>x.round===m.round+1&&x.position===Math.ceil(m.position/2));
  const message=[data.winnerChanged?'Победитель изменится.':'Победитель останется прежним.'];
  if(!next)message.push('Чемпион после подтверждения — '+winner+'.');
  else {
   message.push(winner+' займёт '+(m.position%2?'первое':'второе')+' место в паре матча №'+next.id+'.');
   if(t.champion)message.push(data.affected.includes(t.matches.at(-1).id)
    ?'Чемпион определится после повторного финала.':'Чемпион сохранится — '+name(t.champion)+'.');
   else message.push('Чемпион пока не определён.');
  }
  message.push(data.affected.length?'Будут сброшены результаты матчей '+data.affected.map(n=>'№'+n).join(', ')+'. Остальная ветвь сохранится.':'Другие результаты сохранятся.');
  $('#impact').innerHTML=`<div role="status" class="notice ${data.affected.length?'warn':''}">${h(message.join(' '))}</div>`;
  const b=$('[data-act="preview"]');b.dataset.act='correct';b.innerHTML=icon('Check')+'Подтвердить';
  return;
 }
 replace(data,{finish:'Матч завершён',score:'Счёт сохранён',correct:'Результат исправлен',schedule:'Расписание сохранено'}[action]);
}
async function click(b){
 const a=b.dataset.act,id=+(b.dataset.id||$('#editor')?.dataset.id);
 if(b.dataset.link){window.open(b.dataset.link,'_blank','noopener,noreferrer');return;}
 if(['incA','decA','incB','decB'].includes(a)){
  const input=$('#score'+a.at(-1));input.value=Math.max(0,Math.min(999,(+input.value||0)+(a.startsWith('inc')?1:-1)));animateChange(input);undoPreview();return;
 }
 switch(a){
  case 'close':dialog.close();break;
  case 'tab':tab=b.dataset.tab;term='';filter='all';render();animateChange($('#view:not(:has(.expanded))'));$('.tabs .on').focus({preventScroll:true});break;
  case 'new':location.href='/new.html';break;
  case 'duplicate':location.href='/new.html?from='+encodeURIComponent(t.id);break;
  case 'player':tab='matches';term=name(+b.dataset.id);filter='all';render();break;
  case 'board':tab='board';render();sync();window.scrollTo(0,0);break;
  case 'closeBoard':if(document.fullscreenElement)await document.exitFullscreen();tab='bracket';render();break;
  case 'tvfull':if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();break;
  case 'plus':case 'minus':case 'reset':case 'fit':
   zoom=a==='reset'?1:Math.max(.15,Math.min(2,Math.round((zoom+(a==='plus'?.1:-.1))*100)/100));layout(a==='fit');break;
  case 'expand':{
   const full=$('.arena').classList.toggle('expanded');b.innerHTML=icon(full?'Minimize':'Maximize');b.title=full?'Свернуть':'На весь экран';layout();break;
  }
  case 'match':case 'backMatch':openMatch(id);break;
  case 'edit':openMatch(id,true);break;
  case 'score':case 'finish':case 'preview':case 'correct':case 'schedule':await writeMatch(a,id);break;
  case 'more':more();break;
  case 'help':help();break;
  case 'share':share();break;
  case 'copytv':case 'copyview':case 'copyjudge':{
   const field=$('#'+a.slice(4));field.select();
   try{await navigator.clipboard.writeText(field.value);}catch{if(!document.execCommand('copy')){$('#error').textContent='Скопируйте выделенную ссылку вручную.';return;}}
   b.innerHTML=icon('Check');setTimeout(()=>b.innerHTML=icon('Copy'),1400);break;
  }
  case 'rotate':
   modal('Заменить ссылку судьи?',`<p>Предыдущая ссылка сразу перестанет работать. Отправьте судье новую ссылку после замены.</p><div class="foot row">${btn('share','Назад')}${btn('confirmRotate','Заменить ссылку','RotateCcw','hot')}</div>`);break;
  case 'publish':case 'confirmRotate':{
   const data=await request(tourPath()+'/settings',{revision:t.revision,public:a==='publish'?!t.public:t.public,rotateJudge:a==='confirmRotate'});
   replace(data,'',false);share();break;
  }
  case 'print':dialog.close();tab='matches';term='';filter='all';render();window.print();break;
  case 'csv':{
   const link=document.createElement('a');link.href=tourPath()+'/export.csv';link.download='matches.csv';link.click();dialog.close();break;
  }
  case 'reload':await load(t.id);dialog.close();break;
  case 'retry':location.reload();break;
 }
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-act]');if(b)run(()=>click(b));
 if(e.target===dialog&&!busy){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}
});
document.addEventListener('change',e=>{
 if(e.target.id==='display-match'){pinnedMatch=+e.target.value||null;render();$('#display-match')?.focus({preventScroll:true});}
});
document.addEventListener('input',e=>{
 const id=e.target.id;
 if(id==='search'||id==='filter'){term=$('#search').value;filter=$('#filter').value;$('#rows').innerHTML=rows();}
 if(['scoreA','scoreB','reason'].includes(id))undoPreview();
});
window.addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(()=>layout(),80);});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dialog.open&&$('.arena.expanded')){$('.arena').classList.remove('expanded');layout();}});
dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
async function refresh(){
 if(busy||dialog.open||!t||document.hidden)return;
 const token=epoch;
 try{
  const data=await request(tourPath());
  if(token!==epoch||dialog.open||busy)return;
  offline=false;
  if(data.revision!==t.revision){
   const active=document.activeElement?.id,caret=active==='search'?$('#search')?.selectionStart:null;
   const previous=t;
   t=data;render();
   if(tab==='board')for(const el of document.querySelectorAll('.tv-match')){
    const prior=previous.matches.find(x=>x.id===+el.dataset.game);
    const now=match(el.dataset.game);
    if(!prior||prior.scoreA!==now.scoreA||prior.scoreB!==now.scoreB)animateChange($('.tv-pair b',el));
   }
   if(active==='search'&&$('#search')){$('#search').focus();$('#search').setSelectionRange(caret,caret);}
  }
  sync();
 }catch(e){
  if(token!==epoch)return;
  offline=true;sync();
  if([401,403,404].includes(e.status)&&!admin()){dialog.close();t=null;unavailable(e);}
 }
}
function unavailable(e){
 topbar.innerHTML=`<div class="wrap row nav">${logo}</div>`;
 document.body.classList.remove('screen');
 main.innerHTML=`<div class="loading"><h2>${h(e.status?e.message:'Сервер турнира недоступен')}</h2><p>Проверьте ссылку или обратитесь к организатору.</p>${btn('retry','Обновить','RefreshCw')}</div>`;
}
(async()=>{
 try{
  let id=query.get('id');
  if(!id){list=(await request('/api/tournaments')).tournaments;id=list[0]?.id;}
  if(!id){t={role:'admin'};header();main.innerHTML=`<div class="loading">${btn('new','Создать первый турнир','Plus','hot')}</div>`;return;}
  await load(id);if(!query.has('id'))history.replaceState(null,'','?id='+encodeURIComponent(id));
  const selected=match(query.get('match'));
  if(selected&&tab==='bracket')openMatch(selected.id);
 }catch(e){unavailable(e);}
})();
setInterval(refresh,3000);
document.addEventListener('visibilitychange',refresh);

