'use strict';
const paletteKey='2much.palette';
const palettes={
 auto:['По дисциплине',''],
 ember:['Оранжевая','#ff641d'],
 violet:['Фиолетовая','#ad8aff'],
 wine:['Бордовая','#ca204b']
};
let palette='auto', currentSport='';
const paletteMenu=document.createElement('div');
paletteMenu.id='palettes';paletteMenu.popover='auto';
paletteMenu.innerHTML='<strong>Тема интерфейса</strong>'+Object.entries(palettes).map(([id,[label,color]])=>`<button data-palette="${id}" style="--swatch:${color||'var(--orange)'}">${id==='auto'?icon('RefreshCw',15):'<i></i>'}${label}<span class="spacer"></span>${icon('Check',16)}</button>`).join('');
document.body.append(paletteMenu);
function themeButton(){
 return `<button type="button" class="btn square palette-button" aria-label="Тема интерфейса" title="Тема интерфейса" popovertarget="palettes">${icon('Palette',19)}</button>`;
}
function applyTheme(sport=currentSport){
 currentSport=sport;
 const game=discipline(sport);
 const auto=game.key==='cs2'?'ember':['dota2','valorant'].includes(game.key)?'wine':game.group==='esports'?'violet':'ember';
 document.documentElement.dataset.theme=palette==='auto'?auto:palette;
 for(const el of paletteMenu.querySelectorAll('button'))el.setAttribute('aria-pressed',String(el.dataset.palette===palette));
}
function readTheme(){
 try{const saved=localStorage.getItem(paletteKey);palette=Object.hasOwn(palettes,saved)?saved:'auto';}catch{}
 applyTheme();
}
paletteMenu.onclick=e=>{
 const b=e.target.closest('button');
 if(!b)return;
 palette=b.dataset.palette;
 try{localStorage.setItem(paletteKey,palette);}catch{}
 applyTheme();paletteMenu.hidePopover();
};
paletteMenu.addEventListener('beforetoggle',e=>{
 if(e.newState!=='open')return;
 const control=[...document.querySelectorAll('.palette-button')].find(x=>x.offsetWidth);
 if(!control)return;
 const rect=control.getBoundingClientRect();
 paletteMenu.style.top=Math.min(rect.bottom+8,Math.max(4,innerHeight-245))+'px';
 paletteMenu.style.right=Math.max(10,Math.min(innerWidth-rect.right,innerWidth-246))+'px';
});
window.addEventListener('storage',e=>{if(!e.key||e.key===paletteKey)readTheme();});
window.addEventListener('pageshow',readTheme);
readTheme();

