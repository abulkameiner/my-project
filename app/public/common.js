'use strict';
const $ = (s, root=document) => root.querySelector(s);
const h = (s='') => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon = (name, size=17) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${glyphs[name]||''}</svg>`;
const btn = (act,label,ico='',style='',params='')=>`<button type="button" class="btn ${style}" data-act="${act}" ${params}>${ico?icon(ico):''}${label}</button>`;
const ib = (act,name,label,style='')=>btn(act,'',name,'square '+style,`title="${h(label)}" aria-label="${h(label)}"`);
const logo=`<span class="brand"><em>2</em><span>much<small>competition</small></span></span>`;
const dialog=$('#dialog'), main=$('#main'), topbar=$('#top');
const query=new URLSearchParams(location.search), fragment=new URLSearchParams(location.hash.slice(1));
const judgeKey=fragment.get('judge');
const requested=judgeKey?'judge':query.has('view')?'viewer':'admin';
const headers=requested==='judge'?{'X-Role':'judge','X-Judge-Key':judgeKey}: requested==='viewer'?{'X-Role':'viewer'}:{};
const labels={admin:'Организатор',judge:'Судья',viewer:'Зритель'};
const day=s=>s?new Date(s+'T12:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'}).replace(/\s*г\.$/,''):'';
async function request(path,data){
 const res=await fetch(path,{headers:{...headers,...(data?{'Content-Type':'application/json'}:{})},method:data?'POST':'GET',body:data?JSON.stringify(data):undefined,cache:'no-store',signal:AbortSignal.timeout(9000)});
 const json=await res.json();
 if(!res.ok)throw Object.assign(new Error(json.error||'Ошибка сервера'),{status:res.status});
 return json;
}
function globalNav(section=''){
 return `<a class="brand-home" href="/tournaments.html" aria-label="2much competition">${logo}</a><span class="divider"></span><div class="page-links">
 <a href="/tournaments.html" class="${section==='tournaments'?'selected':''}">${icon('LayoutGrid')}Турниры</a>
 <a href="/teams.html" class="${section==='teams'?'selected':''}">${icon('Users')}Команды</a></div>`;
}
function newLink(){
 return `<a class="btn hot" href="/new.html" aria-label="Создать турнир">${icon('Plus')}<span>Создать турнир</span></a>`;
}

// Справочник только для отображения и поиска. В базе остаётся исходное название дисциплины.
const sportGroups={esports:'Киберспорт',sports:'Спорт'};
const sportNames=[
 ['cs2','esports','Counter-Strike 2','CS2','КС 2','Контр-Страйк 2'],
 ['dota2','esports','Dota 2','Дота 2','Дота','Dota'],
 ['rocketleague','esports','Rocket League','Рокет Лига'],
 ['valorant','esports','VALORANT','Валорант'],
 ['lol','esports','League of Legends','LoL','Лига легенд'],
 ['fortnite','esports','Fortnite','Фортнайт'],
 ['pubg','esports','PUBG','PUBG Battlegrounds'],
 ['overwatch','esports','Overwatch 2'],
 ['football','sports','Футбол','Football','Soccer'],
 ['volleyball','sports','Волейбол','Volleyball'],
 ['basketball','sports','Баскетбол','Basketball'],
 ['basketball','sports','Баскетбол 3×3','Баскетбол 3x3','Баскетбол 3х3','Basketball 3x3'],
 ['tabletennis','sports','Настольный теннис','Пинг-понг','Table tennis'],
 ['tennis','sports','Теннис','Большой теннис','Tennis'],
 ['hockey','sports','Хоккей','Hockey'],
 ['chess','sports','Шахматы','Chess'],
 ['badminton','sports','Бадминтон','Badminton'],
 ['futsal','sports','Мини-футбол','Футзал','Futsal'],
 ['beachvolleyball','sports','Пляжный волейбол','Beach volleyball'],
 ['handball','sports','Гандбол','Handball'],
];
const sportKey=s=>s.toLocaleLowerCase('ru-RU').normalize('NFC').replace(/[\s-]/g,'');
const sportNamesByKey=new Map();
for(const [key,group,...names] of sportNames){
 const photo=({cs2:'esports',dota2:'keyboard',rocketleague:'controller',
  volleyball:'volleyball',basketball:'basketball',tabletennis:'tabletennis'})[key]||group;
 const item={key,group,label:names[0],image:`/photos/${photo}.jpg`,names};
 for(const name of names)sportNamesByKey.set(sportKey(name),item);
}
function discipline(sport=''){
 const label=sport.trim();
 return sportNamesByKey.get(sportKey(label))||{key:'other',group:'other',label,image:'',names:[label]};
}
function sportBanner(sport,cls='sport-banner'){
 const {image}=discipline(sport);
 return image?`<img class="${h(cls)}" src="${image}" alt="" decoding="async">`:'';
}
const marks=[['#384ed6','Zap'],['#117966','Mountain'],['#ef592c','Flame'],['#8542b8','Compass'],['#da3358','Rocket'],['#097ca8','Wind'],['#277348','Activity'],['#384056','Orbit'],['#814195','Star'],['#a95313','Sun'],['#1f679b','Snowflake'],['#5454a9','Waves']];
function seedBadge(seed,size=24){
 const [color,sym]=marks[(seed-1)%marks.length];
 return `<span class="crest" style="--s:${size}px;--c:${color}">${icon(sym,size*.65)}</span>`;
}
const scoreLine=m=>`${m.scoreA??'–'} <span class="colon">:</span> ${m.scoreB??'–'}`;
const roundName=(round,total)=>['Финал','Полуфинал','1/4 финала','1/8 финала','1/16 финала','1/32 финала'][total-round];
function animateChange(el){
 if(el&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
  el.animate([{opacity:.68,translate:'0 4px'},{opacity:1,translate:'0 0'}],{duration:180,easing:'ease-out'});
}

