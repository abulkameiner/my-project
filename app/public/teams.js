'use strict';
const page=document.body.dataset.page;
const teamPage=page==='teams'||page==='team';
let liveTimer,teams=[],tournaments=[],current=null,saving=false;
const link=(address,label,ico,cls='')=>`<a class="btn ${cls}" href="${address}">${icon(ico)}${label}</a>`;
function sportOptions(records){
 const options=new Set(records.map(x=>discipline(x.sport).label).filter(Boolean));
 return '<option value="">Все дисциплины</option>'+[...options].sort((a,b)=>a.localeCompare(b,'ru')).map(x=>`<option value="${h(x)}">${h(x)}</option>`).join('');
}
function disciplineField(value='',required=false){
 const options=[...new Set([...sportNames.map(x=>x[2]),...teams.map(x=>discipline(x.sport).label).filter(Boolean)])];
 return `<div class="discipline-field">${field('sport','Дисциплина',value,'Выберите или введите свою',`list="disciplines" maxlength="80" autocomplete="off" ${required?'required':''}`)}
 <datalist id="disciplines">${options.map(x=>`<option value="${h(x)}"></option>`).join('')}</datalist>
 ${Object.entries(sportGroups).map(([group,label])=>`<div class="sport-presets" role="group" aria-label="${label}"><span>${label}</span>
 ${sportNames.filter(x=>x[1]===group).slice(0,3).map(([key,,name])=>`<button type="button" data-preset="${name}" aria-pressed="false">${key==='cs2'?'CS2':name}</button>`).join('')}</div>`).join('')}</div>`;
}
function bindDisciplines(){
 const field=$('[name="sport"]'),presets=document.querySelectorAll('[data-preset]');
 const mark=()=>{
  applyTheme(field.value);
  presets.forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.preset===discipline(field.value).label)));
 };
 for(const x of presets)x.onclick=()=>{
  field.value=x.dataset.preset;
  field.dispatchEvent(new Event('input',{bubbles:true}));
 };
 field.addEventListener('input',mark);mark();
}
const search=hint=>`<label class="search">${icon('Search')}<input type="search" id="query" placeholder="${hint}" aria-label="${hint}"></label>`;
const field=(key,label,value='',hint='',extra='')=>`<label class="field">${label}<input name="${key}" value="${h(value)}" placeholder="${h(hint)}" ${extra}></label>`;
const back=(where,text)=>`<a class="back" href="${where}">${icon('ArrowLeft',16)}${text}</a>`;
const colorSet=['#3c5ccc','#b74d24','#12765b','#6d50b3','#9e315f','#226c8d'];
function badge(x){
 const n=[...x.name].reduce((a,c)=>a+c.codePointAt(0),0);
 return `<span class="badge" style="--color:${colorSet[n%colorSet.length]}">${h(x.name.slice(0,2).toUpperCase())}</span>`;
}
function drawHead(){
 topbar.innerHTML=`<div class="wrap row nav">${globalNav(teamPage?'teams':'tournaments')}<span class="spacer"></span><span class="role">${icon('Shield',16)} Организатор</span>${themeButton()}${page==='new'?'':newLink()}</div>`;
}
// У всех карточек и текущих встреч один и тот же фильтр.
function livePanel(){
 const panel=$('#live-panel');
 let matches=[],selected='',signature='';
 const key=({cup,m})=>cup.id+'-'+m.id;
 function show(){
  const item=matches.find(x=>key(x)===selected)||matches[0];
  panel.hidden=!item;
  if(!item){panel.replaceChildren();selected='';return;}
  selected=key(item);
  const {cup,m}=item;
  const game=discipline(cup.sport);
  const side=(label,seed)=>`<span class="rival">${seedBadge(seed,52)}<span class="truncate" title="${h(label)}">${h(label)}</span></span>`;
  const url='/?id='+encodeURIComponent(cup.id);
  panel.innerHTML=`<article class="feature">
   <header class="stripe-head">${sportBanner(cup.sport,'feature-photo')}
    <div class="overline">${h(cup.name)} <span>/</span> ${roundName(m.round,Math.ceil(Math.log2(cup.participantCount)))}</div>
    <a href="${url}" class="feature-title">Матч № ${String(m.id).padStart(2,'0')}</a>
   </header>
   <div class="pairing">${side(m.a,m.seedA)}<b>${scoreLine(m)}</b>${side(m.b,m.seedB)}</div>
   <footer class="row"><span class="status live"><i></i>В игре</span><span class="truncate">${h([m.court||game.label,m.time].filter(Boolean).join(' · '))}</span>
    <a class="btn hot" href="${url}&amp;match=${m.id}">Вести счёт ${icon('ArrowUpRight',17)}</a>
   </footer></article>
   ${matches.length>1?`<aside class="on-air"><h2>${icon('Radio',20)}Сейчас играют <span>${matches.length}</span></h2>
   <div class="lineup">${matches.map(x=>`<button data-live="${key(x)}" aria-pressed="${selected===key(x)}"><span>
    <small class="truncate">${h(discipline(x.cup.sport).label)} · №${x.m.id}</small>
    <strong class="truncate">${h(x.m.a)} — ${h(x.m.b)}</strong></span><b>${scoreLine(x.m)}</b>${icon('ChevronRight',16)}</button>`).join('')}</div></aside>`:''}`;
  const current=$('[aria-pressed=true]',panel);
  if(current){
   const list=$('.lineup',panel);
   if(current.offsetTop+current.offsetHeight>list.clientHeight)list.scrollTop=current.offsetTop;
  }
 }
 panel.onclick=e=>{
  const button=e.target.closest('button[data-live]');
  if(!button||button.dataset.live===selected)return;
  selected=button.dataset.live;
  const y=$('.lineup',panel).scrollTop;
  show();
  $('.lineup',panel).scrollTop=y;
  $('[aria-pressed=true]',panel).focus({preventScroll:true});
  animateChange($('.pairing',panel));
 };
 return items=>{
  const next=items.map(x=>x.id+':'+x.revision).join(',');
  if(signature===next)return;
  signature=next;
  matches=items.flatMap(cup=>(cup.live||[]).map(m=>({cup,m})));
  const focused=document.activeElement?.dataset.live;
  show();
  if(focused)panel.querySelector(`[data-live="${focused}"]`)?.focus({preventScroll:true});
 };
}
function catalogCard(x){
 const sport=discipline(x.sport);
 if(teamPage)return `<a href="/team.html?id=${encodeURIComponent(x.id)}" class="catalog-card team-card">
   <div class="row">${badge(x)}<span class="spacer"></span>${icon('ArrowUpRight',19)}</div><h2>${h(x.name)}</h2>
   <p>${h([sport.label,x.city].filter(Boolean).join(' · ')||'Без дисциплины')}</p>
   <div class="row card-bottom">${icon('Users',16)} Игроков в составе <b>${x.players.length}</b></div></a>`;
 const finished=x.status==='finished',playing=x.live?.length;
 return `<a href="/?id=${encodeURIComponent(x.id)}" class="catalog-card tournament-card" data-discipline="${sport.key}">
  <div class="cover">${sportBanner(x.sport)}
   <span class="tag ${finished?'won':playing?'playing':''}">${finished?icon('Trophy',13):'<i></i>'}${finished?'Завершён':playing?'В игре':'Идёт турнир'}</span>
   <span class="sport">${icon(sport.group==='esports'?'Gamepad2':'Trophy',18)}${h(sport.label)}</span>
  </div>
  <h2>${h(x.name)}</h2>
  <p>${icon('CalendarDays',15)}${day(x.date)}</p><p>${icon('MapPin',15)}${h(x.venue)}</p>
  <div class="row card-bottom">${icon('Users',16)}${x.participantCount} уч.<span class="spacer"></span>${x.completedCount} из ${x.matchCount} сыграно ${icon('ArrowRight',17)}</div>
  <span class="completion" style="--played:${x.completedCount/x.matchCount*100}%"></span></a>`;
}

function listPage(){
 let source=teamPage?teams:tournaments;
 const categories={all:'Все',...sportGroups};
 const groups=Object.entries(categories).map(([id,title])=>({id,title,count:source.filter(x=>id==='all'||discipline(x.sport).group===id).length}));
 let group=groups.find(x=>x.id===query.get('group')&&x.count)?.id||'all';
 main.innerHTML=`${teamPage?'':'<section id="live-panel" aria-label="Матчи в игре" hidden></section><p id="live-error" role="status" hidden>Нет соединения. Показаны последние данные.</p>'}<div class="row heading-line"><h1>${teamPage?'Команды':'Мои турниры'} <span id="total" aria-live="polite"></span></h1>${teamPage?link('/team.html','Добавить команду','Plus','dark'):''}</div>
 <div class="catalog-tools"><div class="discipline-groups" role="group" aria-label="Категория дисциплины">
 ${groups.map(({id,title,count})=>`<button type="button" data-group="${id}" ${count?'':'disabled'}>${title}<span>${count}</span></button>`).join('')}</div>
 <div class="row filter-line">${search(teamPage?'Команда, город, игрок или дисциплина':'Турнир, площадка или дисциплина')}<select id="sports" aria-label="Дисциплина"></select>${teamPage?'':`<select id="state" aria-label="Статус"><option value="">Все статусы</option><option value="active">Идёт турнир</option><option value="finished">Завершён</option></select>`}</div>
 </div><div id="catalog"></div>`;
 // Повторно используем карточки и уже загруженные обложки при каждом изменении фильтров.
 const cards=new Map();
 const updatePanel=teamPage?null:livePanel();
 function cardFor(x){
  if(!cards.has(x.id)||cards.get(x.id).revision!==x.revision){
   const template=document.createElement('template');
   template.innerHTML=catalogCard(x);
   cards.set(x.id,{revision:x.revision,node:template.content.firstElementChild});
  }
  return cards.get(x.id).node;
 }
 const matchesGroup=x=>group==='all'||discipline(x.sport).group===group;
 const draw=()=>{
  const text=$('#query').value.toLowerCase().trim(), sport=$('#sports').value,st=$('#state')?.value;
  applyTheme(sport);
  const items=source.filter(x=>{
   const d=discipline(x.sport);
   return matchesGroup(x)&&(!sport||sport===d.label)&&(!st||st===x.status)&&
    ([x.name,x.city,x.venue,x.sport,...d.names,...(x.players||[])].join(' ').toLowerCase().includes(text)||
     (sportKey(text)&&d.names.some(name=>sportKey(name).includes(sportKey(text)))));
  });
  if(!teamPage)items.reverse();
  updatePanel?.(items);
  $('#total').textContent=items.length;
  const catalog=$('#catalog');
  if(items.length){
   const active=catalog.contains(document.activeElement)?document.activeElement?.href:null;
   catalog.replaceChildren(...items.map(cardFor));
   if(active)[...catalog.children].find(x=>x.href===active)?.focus({preventScroll:true});
  }
  else catalog.innerHTML=source.length?
   '<div class="empty-state">Совпадений нет.<button type="button" class="btn small" id="reset">Сбросить фильтры</button></div>':
   '<p class="empty-state">Пока нет записей.</p>';
 };
 const chooseGroup=()=>{
  for(const button of document.querySelectorAll('[data-group]'))button.setAttribute('aria-pressed',String(button.dataset.group===group));
  $('#sports').innerHTML=sportOptions(source.filter(matchesGroup));
  draw();
 };
 $('#catalog').onclick=e=>{
  if(e.target.id!=='reset')return;
  $('#query').value='';
  if($('#state'))$('#state').value='';
  $('[data-group="all"]').click();
  $('#sports').value='';
  draw();$('#query').focus();
 };
 $('.discipline-groups').onclick=e=>{
  const button=e.target.closest('button');
  if(!button||button.dataset.group===group)return;
  group=button.dataset.group;
  if(group==='all')query.delete('group');else query.set('group',group);
  history.replaceState(null,'',location.pathname+(query.size?'?'+query:'')+location.hash);
  chooseGroup();animateChange($('#catalog'));
 };
 $('.filter-line').addEventListener('input',draw);chooseGroup();
 if(!teamPage){
  const panel=$('#live-panel');
  let polling=false;
  async function poll(){
   if(document.hidden||polling||!panel.isConnected)return;
   polling=true;
   try{
    const fresh=(await request('/api/tournaments')).tournaments;
    if(!panel.isConnected)return;
    $('#live-error').hidden=true;
    if(fresh.length!==source.length){
     const search=$('#query').value,sport=$('#sports').value,status=$('#state').value;
     tournaments=fresh;listPage();
     $('#query').value=search;$('#sports').value=sport;$('#state').value=status;
     $('#query').dispatchEvent(new Event('input',{bubbles:true}));
    }else if(fresh.some((x,i)=>x.id!==source[i].id||x.revision!==source[i].revision)){
     source=tournaments=fresh;draw();
    }
   }catch{if(panel.isConnected)$('#live-error').hidden=false;}
   finally{polling=false;}
  }
  clearInterval(liveTimer);
  liveTimer=setInterval(poll,3000);
 }

}
function splitNames(s){return s.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);}
const key=s=>s.trim().normalize('NFC').toLocaleLowerCase('ru-RU');
function teamEditor(){
 current=teams.find(x=>x.id===query.get('id'));
 if(query.has('id')&&!current)throw new Error('Команда не найдена.');
 main.innerHTML=`${back('/teams.html','Все команды')}
 <div class="row heading-line"><h1>${current?h(current.name):'Новая команда'}</h1></div>
 <form id="edit" class="columns"><section class="sheet">
 <h2>Карточка команды</h2>
 ${field('name','Название',current?.name,'Например, Вектор','required maxlength="80"')}
 ${disciplineField(current?.sport)}
 ${field('city','Город',current?.city,'Необязательно','maxlength="80"')}
 <p class="note">В сетку попадёт только название. Изменения карточки не повлияют на уже созданные турниры.</p>
 </section><section class="sheet"><h2>Состав</h2><label class="field">Имена или псевдонимы игроков<textarea id="players" rows="8" placeholder="По одному игроку в строке">${h((current?.players||[]).join('\n'))}</textarea></label>
 <div class="row"><small id="roster-count"></small><span class="spacer"></span><small>До 40 игроков</small></div>
 <p role="alert" id="error"></p>
 <div class="row foot"><a href="/teams.html" class="btn">Отмена</a><button type="submit" class="btn hot">${icon('Check')}${current?'Сохранить':'Добавить команду'}</button></div>
 </section></form>`;
 bindDisciplines();
 const counter=()=>$('#roster-count').textContent='В составе '+splitNames($('#players').value).length;
 $('#players').addEventListener('input',counter);counter();
}
function newTournament(){
 const date=new Date();date.setMinutes(date.getMinutes()-date.getTimezoneOffset());
 const preset=current?.participants.map(x=>x.name).join('\n')||'';
 main.innerHTML=`${back('/tournaments.html','Все турниры')}<div class="row heading-line"><h1>Создать турнир</h1></div>
 <form id="create" class="columns"><div>
 <section class="sheet"><h2>О турнире</h2>
 ${field('name','Название турнира',current?.name,'Кубок компании','required maxlength="100"')}
 ${disciplineField(current?.sport,true)}
 <div class="pair">${field('date','Дата',date.toISOString().slice(0,10),'','type="date" required')}${field('venue','Место проведения',current?.venue,'Зал или сервер','required maxlength="120"')}</div>
 <label class="check"><input type="checkbox" name="public" checked>Открыть табло по ссылке</label>
 </section>
 <section class="sheet format-info">${icon('Network',24)}<div><b>На выбывание</b><p class="note">Очередность в списке задаёт посев. При неполной сетке первые номера проходят без игры. После создания состав фиксируется.</p></div></section></div>
 <section class="sheet"><h2>Участники</h2>
 <div class="row filter-line">${search('Из каталога команд')}${link('/teams.html','Каталог','Users','small')}</div>
 <div class="bulk"><button type="button" class="btn small" id="add-sport" hidden></button></div><div id="choices"></div>
 <div class="row seed-title"><label for="entries">Порядок посева</label><span class="spacer"></span>${btn('shuffle','Перемешать','Shuffle','small')}</div>
 <textarea id="entries" rows="7" required placeholder="Выберите команды выше или введите имена по одному в строке">${h(preset)}</textarea>
 <small id="count"></small>
 <p role="alert" id="error"></p>
 <button class="btn hot wide" type="submit">${icon('Network')}Создать сетку</button></section></form>`;
 bindDisciplines();
 const entries=$('#entries'),bulk=$('#add-sport');
 const draw=()=>{
  const filter=$('#query').value.trim().toLowerCase();
  const names=splitNames(entries.value),chosen=new Set(names.map(key));
  const size=names.length;
  $('#count').textContent=size<2?'Добавьте от 2 до 64 участников':size>64?'Превышен лимит в 64 участника':`Участников ${size} · Матчей ${size-1} · Автопроходов ${2**Math.ceil(Math.log2(size))-size}`;
  const selected=discipline($('[name="sport"]').value).label;
  const matchesSport=x=>Boolean(selected)&&discipline(x.sport).label===selected;
  const group=teams.filter(matchesSport);
  const missing=group.filter(x=>!chosen.has(key(x.name)));
  bulk.hidden=!group.length;
  bulk.disabled=missing.length===0||size+missing.length>64;
  bulk.textContent=missing.length===0?'Все команды дисциплины выбраны':size+missing.length>64?'Весь состав не поместится в сетку':`Добавить все команды · ${selected} (+${missing.length})`;
  bulk.onclick=()=>{
   if(bulk.disabled)return;
   entries.value=names.concat(missing.map(x=>x.name)).join('\n');
   draw();
  };
  $('#choices').innerHTML=teams.filter(x=>[x.name,...discipline(x.sport).names,x.sport,x.city].join(' ').toLowerCase().includes(filter)).sort((a,b)=>Number(matchesSport(b))-Number(matchesSport(a))).map(x=>{
   const active=chosen.has(key(x.name));
   return `<button type="button" class="choice ${active?'picked':''}" aria-pressed="${active}" title="${h([x.sport,x.city].filter(Boolean).join(' · '))}" data-team="${h(x.id)}">${icon(active?'Check':'Plus',15)}${h(x.name)}</button>`;
  }).join('')||'<small>Команды не найдены. Можно добавить участника вручную.</small>';
 };
 $('#choices').addEventListener('click',e=>{
  const item=e.target.closest('button[data-team]');if(!item)return;
  const team=teams.find(x=>x.id===item.dataset.team);
  const items=splitNames(entries.value);
  const next=items.filter(x=>key(x)!==key(team.name));
  if(items.length===next.length)next.push(team.name);
  entries.value=next.join('\n');draw();
 });
 $('[name="sport"]').addEventListener('input',draw);
 $('#query').addEventListener('input',draw);entries.addEventListener('input',draw);draw();
 $('[data-act="shuffle"]').onclick=()=>{
  const items=splitNames(entries.value);
  for(let i=items.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[items[i],items[j]]=[items[j],items[i]];}
  entries.value=items.join('\n');draw();
 };
 $('#query').onkeydown=e=>{if(e.key==='Enter')e.preventDefault();};
 $('a[href="/teams.html"].small').target='_blank';
}
document.addEventListener('submit',async e=>{
 e.preventDefault();if(saving)return;
 saving=true;const button=$('[type="submit"]');button.disabled=true;$('#error').textContent='';
 try{
  const data=Object.fromEntries(new FormData(e.target));
  if(page==='new'){
   data.public=!!data.public;data.participants=splitNames($('#entries').value);
   const tour=await request('/api/tournaments',data);location.assign('/?id='+encodeURIComponent(tour.id));
  }else{
   data.players=splitNames($('#players').value);
   if(current)data.revision=current.revision;
   await request('/api/teams'+(current?'/'+encodeURIComponent(current.id):''),data);
   location.assign('/teams.html');
  }
 }catch(err){
  $('#error').textContent=err.status?err.message:'Нет связи с сервером. Введённые данные остались на странице.';
  saving=false;button.disabled=false;
 }
});
async function loadPage(){
 drawHead();
 try{
  if(page==='tournaments')tournaments=(await request('/api/tournaments')).tournaments;
  else teams=(await request('/api/teams')).teams;
  if(page==='new'){
   if(query.has('from'))current=await request('/api/tournaments/'+encodeURIComponent(query.get('from')));
   newTournament();
  }else if(page==='team')teamEditor();
  else listPage();
 }catch(err){
  main.innerHTML=`<div class="loading"><h2>${h(err.message)}</h2>${link('/','К сетке','ArrowLeft')}</div>`;
 }
}
loadPage();
window.addEventListener('pageshow',e=>{if(e.persisted&&['tournaments','teams'].includes(page))loadPage();});
document.addEventListener('visibilitychange',async()=>{
 if(document.hidden||page!=='new'||!$('#query'))return;
 try{teams=(await request('/api/teams')).teams;$('#query').dispatchEvent(new Event('input'));}catch{}
});

