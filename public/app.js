const $=id=>document.getElementById(id);
let token='',busy=false,epoch=0,enabled=false,candidates=[];
const sourceName=s=>({ricardo:'Ricardo',kleinanzeigen:'Kleinanzeigen'})[s]||'Portal';
const message=t=>{$('message').textContent=t;};
const element=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
function listingURL(value,source){
 try{const u=new URL(value);const domain=source==='ricardo'?'ricardo.ch':source==='kleinanzeigen'?'kleinanzeigen.de':null;return domain&&u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&(u.hostname===domain||u.hostname==='www.'+domain)?u.href:null;}catch{return null;}
}
function lock(text='Wylogowano.'){
 epoch++;token='';enabled=false;candidates=[];$('token').value='';$('alert').value='';$('filter').value='';$('candidates').replaceChildren();$('offers').replaceChildren();$('count').textContent='0';for(const id of ['schedule','runs','last'])$(id).textContent='—';$('dashboard').hidden=true;$('login').hidden=false;message(text);
}
async function api(path,method='GET',body){
 const session=epoch;const response=await fetch('/api/'+path,{method,headers:{authorization:'Bearer '+token,...(body!==undefined?{'content-type':'text/plain'}:{})},body,cache:'no-store',signal:AbortSignal.timeout(12000)});
 if(session!==epoch)throw Error('Sesja zakończona.');
 if(response.status===401){lock('Nieprawidłowy token lub zakończona sesja.');throw Error('Brak autoryzacji.');}
 if(response.status===429){lock('Zbyt wiele prób. Spróbuj ponownie za minutę.');throw Error('Limit prób.');}
 if(!response.ok)throw Error('Błąd API: '+response.status);
 const data=await response.json();if(session!==epoch)throw Error('Sesja zakończona.');return data;
}
function renderCandidates(){
 const filtered=candidates.filter(c=>!$('filter').value||c.source===$('filter').value);$('count').textContent=String(filtered.length);$('candidates').replaceChildren();
 if(!filtered.length){$('candidates').append(element('p','Brak linków do wyświetlenia.'));return;}
 for(const c of filtered){const row=element('article',undefined,'item');row.append(element('strong',sourceName(c.source)+' · '+c.id),element('small','Cena i dostępność: niezweryfikowane'));const url=listingURL(c.url,c.source);if(url){const a=element('a','Otwórz ogłoszenie');a.href=url;a.target='_blank';a.rel='noopener noreferrer';row.append(a);} $('candidates').append(row);}
}
async function refresh(){
 const session=epoch;const [status,alerts,offers]=await Promise.all([api('status'),api('alerts'),api('offers')]);if(session!==epoch)return;
 enabled=status.enabled===true;$('schedule').textContent=enabled?'Włączony':'Wyłączony';$('runs').textContent=String(status.runs??0)+' / 24';$('last').textContent=String(status.lastStatus??'—');$('toggle').textContent=enabled?'Wyłącz harmonogram':'Włącz harmonogram';candidates=Array.isArray(alerts.candidates)?alerts.candidates:[];renderCandidates();
 $('offers').replaceChildren();for(const o of offers.offers??[]){const row=element('article',undefined,'item');row.append(element('strong',String(o.title)),element('small','DEMO · wynik '+o.score+'/100 · koszt '+o.totalCHF+' CHF'));$('offers').append(row);}if(!$('offers').children.length)$('offers').append(element('p','Brak danych testowych.'));
}
async function action(fn){if(busy)return;busy=true;for(const el of document.querySelectorAll('button'))if(el.id!=='logout')el.disabled=true;const session=epoch;try{await fn();}catch(e){if(session===epoch)message(navigator.onLine?String(e.message):'Offline — połącz się z internetem.');}finally{busy=false;for(const el of document.querySelectorAll('button'))el.disabled=false;}}
$('login-form').addEventListener('submit',e=>{e.preventDefault();action(async()=>{token=$('token').value;$('token').value='';await api('status');await refresh();$('login').hidden=true;$('dashboard').hidden=false;message('Połączono. Tryb testowy / import.');});});
$('logout').addEventListener('click',()=>lock());
$('refresh').addEventListener('click',()=>action(async()=>{await refresh();message('Odświeżono.');}));
$('scan').addEventListener('click',()=>action(async()=>{const r=await api('run','POST');await refresh();message('Skan testowy: '+r.status);}));
$('toggle').addEventListener('click',()=>action(async()=>{const r=await api(enabled?'disable':'enable','POST');await refresh();message('Harmonogram: '+r.status);}));
$('import-form').addEventListener('submit',e=>{e.preventDefault();action(async()=>{const r=await api('alerts/import','POST',$('alert').value);$('alert').value='';await refresh();message('Linki: '+r.accepted+', nowych: '+r.added);});});
$('filter').addEventListener('change',renderCandidates);
$('clear').addEventListener('click',()=>{if(confirm('Usunąć wszystkie zaimportowane linki?'))action(async()=>{await api('alerts/clear','POST');await refresh();message('Skrzynka wyczyszczona.');});});
window.addEventListener('offline',()=>{lock('Offline — dane prywatne zostały ukryte.');});
window.addEventListener('pagehide',()=>lock('Sesja zakończona.'));
if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
