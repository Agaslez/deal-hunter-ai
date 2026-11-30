import {mountGuide} from './guide.js';
import {coordinates,matchCandidate,priceReviewReason,listingImage} from './match-candidate.js';
const $=id=>document.getElementById(id);
let token='',busy=false,epoch=0,enabled=false,candidates=[],saved=[],history=[];
const sourceName=s=>({ricardo:'Ricardo',kleinanzeigen:'Kleinanzeigen'})[s]||'Portal';
const message=t=>{$('message').textContent=t;};
const element=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
function listingURL(value,source){
 try{const u=new URL(value);const domain=source==='ricardo'?'ricardo.ch':source==='kleinanzeigen'?'kleinanzeigen.de':null;return domain&&u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&(u.hostname===domain||u.hostname==='www.'+domain)?u.href:null;}catch{return null;}
}
function lock(text='Wylogowano.'){
 guide.reset();epoch++;token='';enabled=false;candidates=[];saved=[];history=[];$('listing-view').value='latest';$('price-max').value='';$('price-currency').value='EUR';$('source-status').textContent='';$('token').value='';$('alert').value='';$('filter').value='';$('free-only').checked=false;$('working-only').checked=false;$('repair-only').checked=false;for(const id of ['center-lat','center-lon','center-radius','geo-note']){if(id==='geo-note')$(id).textContent='';else $(id).value='';}$('candidates').replaceChildren();$('offers').replaceChildren();$('tasks').replaceChildren();$('task-form').reset();$('count').textContent='0';for(const id of ['schedule','runs','last'])$(id).textContent='—';$('dashboard').hidden=true;$('login').hidden=false;message(text);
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
 const num=id=>$(id).value===''?null:Number($(id).value);
 const center=coordinates(num('center-lat'),num('center-lon')),radius=num('center-radius');
 const invalid=radius!==null&&(!center||!Number.isFinite(radius)||radius<1||radius>500);
 $('geo-note').textContent=invalid?'Uzupełnij poprawne współrzędne i promień 1–500 km.':radius!==null?'Odległość w linii prostej; oferty bez współrzędnych są wykluczone.':'';
 const options={freeOnly:$('free-only').checked,workingOnly:$('working-only').checked,repairOnly:$('repair-only').checked,center,radius};
 const view=$('listing-view').value;
 const all=view==='history'?history.map(h=>({source:h.source,id:h.id,url:h.payload.canonicalUrl,details:h.payload,lastSeenAt:new Date(h.changed).toISOString(),revision:h.revision})):candidates;
 const filtered=invalid?[]:all.filter(c=>{const d=c.details,cap=num('price-max');const review=priceReviewReason(d);
 if(view==='review'&&!review)return false;
 if(review&&['latest','best','free','repair'].includes(view))return false;
 if(view==='best'&&!Number.isFinite(d?.price))return false;
 return (view!=='free'||d?.free===true)&&(view!=='repair'||d?.defectDescription||d?.repairHint==='coffee_symptom_review')&&(view!=='saved'||saved.some(x=>x.source===c.source&&x.id===c.id))&&(cap===null||d?.currency===$('price-currency').value&&d?.price!==null&&d?.price<=cap);}).filter(c=>(!$('filter').value||c.source===$('filter').value)&&matchCandidate(c,options).included);if(view==='best')filtered.sort((a,b)=>{const group=(a.details?.currency??'ZZZ').localeCompare(b.details?.currency??'ZZZ');return group||((a.details?.price??Infinity)-(b.details?.price??Infinity));});$('count').textContent=String(filtered.length);$('candidates').replaceChildren();
 if(!filtered.length){$('candidates').append(element('p','Brak linków do wyświetlenia.'));return;}
 for(const [index,c] of filtered.entries()){const row=element('article',undefined,'item');row.id='listing-'+c.source+'-'+c.id;const d=c.details;const photo=listingImage(d?.imageUrl,c.source);if(photo){const image=element('img');image.onerror=()=>image.replaceWith(element('small','Zdjęcie niedostępne. Sprawdź ogłoszenie.'));image.src=photo;image.alt='Zdjęcie oferty';image.width=320;image.height=180;image.loading=index<3?'eager':'lazy';image.referrerPolicy='no-referrer';image.className='listing-image';row.append(image);}else{row.append(element('small','Brak zdjęcia w danych źródłowych.'));}row.append(element('strong',d?.title??sourceName(c.source)+' · '+c.id));
 if(d){const claims={damage_or_ambiguous:'Uszkodzenie lub niejednoznaczny opis — odrzuć lub sprawdź',seller_claim_working:'Sprzedawca deklaruje sprawność',seller_claim_good:'Sprzedawca deklaruje dobry stan',unknown:'Stan nieznany'};
 row.append(element('small',(d.price===null?'Cena nieznana':d.free?'Za darmo (deklaracja)':d.price+' '+d.currency)+(d.location?' · '+d.location:'')),element('small',claims[d.claim]??'Stan nieznany'));
  const hints={coffee_symptom_review:'Ekspres: opisany objaw — sprawdź koszt naprawy',high_risk:'Podwyższone ryzyko naprawy',unknown:'Koszt i usterka nieznane'};
 if(hints[d.repairHint])row.append(element('small',hints[d.repairHint]));
 if(d.defectDescription)row.append(element('p','Objaw z opisu: '+d.defectDescription));if(d.analysis?.possibleCause)row.append(element('small','Możliwa przyczyna: '+d.analysis.possibleCause+' · niepewność wysoka; wymaga sprawdzenia.'));if(d.origin==='kleinanzeigen_connector')row.append(element('small','Zaobserwowano w źródle; dostępność niepotwierdzona. Wymaga wyceny odsprzedaży.'));const reason=priceReviewReason(d);if(reason)row.append(element('small',reason+'.'));
 }const distance=matchCandidate(c,options).distance;if(distance!==null)row.append(element('small',distance.toFixed(1)+' km w linii prostej (dane z importu)'));row.append(element('small','Dostępność niezweryfikowana'));if(c.lastSeenAt)row.append(element('small','Ostatnia obserwacja: '+new Intl.DateTimeFormat('pl-PL',{timeZone:'Europe/Zurich',dateStyle:'short',timeStyle:'short'}).format(new Date(c.lastSeenAt))));if(c.revision)row.append(element('small','Zmiana nr '+c.revision));const url=listingURL(c.url,c.source);if(url){const a=element('a','Otwórz ogłoszenie');a.href=url;a.target='_blank';a.rel='noopener noreferrer';row.append(a);} const isSaved=saved.some(x=>x.source===c.source&&x.id===c.id),button=element('button',isSaved?'Usuń z zapisanych':'Zapisz ofertę','plain');button.addEventListener('click',()=>action(async()=>{await api('listings/save','POST',JSON.stringify({source:c.source,id:c.id,saved:!isSaved}));await refresh();}));row.append(button);$('candidates').append(row);}
}
function renderTasks(tasks){
 $('tasks').replaceChildren();
 if(!tasks.length)$('tasks').append(element('p','Nie masz zapisanych poszukiwań.'));
 for(const t of tasks){
  const row=element('article',undefined,'item');
  row.append(element('strong',t.term+' · '+sourceName(t.provider)),element('small',[t.place,t.radiusKm===null?'':t.radiusKm+' km',t.maxPrice===null?'':t.maxPrice+' '+t.currency].filter(Boolean).join(' · ')||'Bez zapisanych ograniczeń'));
  const href=listingURL(t.url,t.provider);
  if(href){const link=element('a','Otwórz wyszukiwanie na portalu');link.href=href;link.target='_blank';link.rel='noopener noreferrer';row.append(link);}
  const remove=element('button','Usuń poszukiwanie','plain danger');remove.addEventListener('click',()=>action(async()=>{await api('search-tasks/remove','POST',t.id);await refresh();message('Usunięto poszukiwanie.');}));row.append(remove);$('tasks').append(row);
 }
}
async function refresh(){
 const session=epoch;const [status,alerts,offers,tasks,savedData,historyData]=await Promise.all([api('status'),api('alerts'),api('offers'),api('search-tasks'),api('listings/saved'),api('listings/history')]);if(session!==epoch)return;
 saved=savedData.saved??[];history=historyData.history??[];const m=status.connector;
 const formatTime=value=>new Intl.DateTimeFormat('pl-PL',{timeZone:'Europe/Zurich',dateStyle:'short',timeStyle:'short'}).format(new Date(value));
 const lastSearch=m?.lastSuccessfulFetchAt;
 $('source-status').textContent=lastSearch?'Ostatnie udane wyszukiwanie: '+formatTime(lastSearch)+' · unikalnych ofert: '+m.imported:'Brak potwierdzonego udanego wyszukiwania.';
 if(m?.sourceStatus==='PASS' && Number.isInteger(m.lastAcceptedCount))$('source-status').textContent+=' Dopasowania w ostatniej partii: '+m.lastAcceptedCount+'.';
 if(m?.sourceStatus==='FAIL')$('source-status').textContent+=' Ostatnia próba zakończyła się błędem.';
 if(lastSearch && Date.now()-Date.parse(lastSearch)>2*3600000)$('source-status').textContent+=' Od ponad dwóch godzin brak nowego potwierdzenia.';
 const push=status.push;
 $('push-on').hidden=Boolean(push?.enabled);
 $('push-off').hidden=!push?.enabled;
 $('push-status').textContent=push?.enabled?(push.status==='retry'?'Ponawiam wysyłkę alertu.':'Alerty na iPhonie włączone.'):(push?.status==='expired'?'Subskrypcja wygasła. Włącz alerty ponownie.':'Alerty na iPhonie wyłączone.');
 if(push?.enabled&&push.lastAcceptedAt)$('push-status').textContent+=' Ostatnie przyjęcie przez Apple: '+formatTime(push.lastAcceptedAt)+'.';
 renderTasks(tasks.tasks??[]);enabled=status.enabled===true;$('schedule').textContent=enabled?'Włączony':'Wyłączony';$('runs').textContent=String(status.runs??0)+' / 24';$('last').textContent=String(status.lastStatus??'—');$('toggle').textContent=enabled?'Wyłącz harmonogram':'Włącz harmonogram';candidates=Array.isArray(alerts.candidates)?alerts.candidates:[];renderCandidates();
 $('offers').replaceChildren();for(const o of offers.offers??[]){const row=element('article',undefined,'item');row.append(element('strong',String(o.title)),element('small','DEMO · wynik '+o.score+'/100 · koszt '+o.totalCHF+' CHF'));$('offers').append(row);}if(!$('offers').children.length)$('offers').append(element('p','Brak danych testowych.'));
}
async function action(fn){if(busy)return;busy=true;for(const el of document.querySelectorAll('button'))if(el.id!=='logout')el.disabled=true;const session=epoch;try{await fn();}catch(e){if(session===epoch)message(navigator.onLine?String(e.message):'Offline — połącz się z internetem.');}finally{busy=false;for(const el of document.querySelectorAll('button'))el.disabled=false;}}
$('login-form').addEventListener('submit',e=>{e.preventDefault();action(async()=>{token=$('token').value;$('token').value='';await api('status');const {settings}=await api('settings');for(const [field,key] of [['center-lat','centerLat'],['center-lon','centerLon'],['center-radius','radius'],['price-max','maxPrice']])$(field).value=settings[key]??'';$('price-currency').value=settings.currency??'EUR';await refresh();await guide.refresh();$('login').hidden=true;$('dashboard').hidden=false;message('Połączono z prywatną skrzynką ofert.');document.getElementById(location.hash.slice(1))?.scrollIntoView();});});
$('logout').addEventListener('click',()=>lock());
$('refresh').addEventListener('click',()=>action(async()=>{await refresh();message('Odświeżono.');}));
$('scan').addEventListener('click',()=>action(async()=>{const r=await api('run','POST');await refresh();message('Skan testowy: '+r.status);}));
$('toggle').addEventListener('click',()=>action(async()=>{const r=await api(enabled?'disable':'enable','POST');await refresh();message('Harmonogram: '+r.status);}));
$('import-form').addEventListener('submit',e=>{e.preventDefault();action(async()=>{const r=await api('alerts/import','POST',$('alert').value);$('alert').value='';await refresh();message('Linki: '+r.accepted+', nowych: '+r.added);});});
$('task-form').addEventListener('submit',e=>{e.preventDefault();action(async()=>{
 const optional=id=>$(id).value===''?null:Number($(id).value);
 const task={term:$('task-term').value,provider:$('task-provider').value,place:$('task-place').value,radiusKm:optional('task-radius'),maxPrice:optional('task-budget')};
 const result=await api('search-tasks/add','POST',JSON.stringify(task));$('task-form').reset();await refresh();message(result.status==='exists'?'Poszukiwanie już zapisane.':'Zapisano poszukiwanie.');
});});
$('filter').addEventListener('change',renderCandidates);for(const id of ['free-only','center-lat','center-lon','center-radius'])$(id).addEventListener('input',renderCandidates);for(const [id,other] of [['working-only','repair-only'],['repair-only','working-only']])$(id).addEventListener('input',()=>{if($(id).checked)$(other).checked=false;renderCandidates();});
$('clear').addEventListener('click',()=>{if(confirm('Usunąć wszystkie zaimportowane linki?'))action(async()=>{await api('alerts/clear','POST');await refresh();message('Skrzynka wyczyszczona.');});});
window.addEventListener('offline',()=>{lock('Offline — dane prywatne zostały ukryte.');});
window.addEventListener('pagehide',()=>lock('Sesja zakończona.'));
if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});

for(const id of ['listing-view','price-max','price-currency'])$(id).addEventListener('input',renderCandidates);
$('save-settings').addEventListener('click',()=>action(async()=>{const num=id=>$(id).value===''?null:Number($(id).value);await api('settings/update','POST',JSON.stringify({centerLat:num('center-lat'),centerLon:num('center-lon'),radius:num('center-radius'),maxPrice:num('price-max'),currency:$('price-currency').value}));message('Zapisano prywatne filtry.');}));

const guide=mountGuide(api,action);

$('push-on').onclick=()=>action(async()=>{
 if(!window.matchMedia('(display-mode: standalone)').matches || !('PushManager' in window) || !('Notification' in window))
   throw Error('Na iPhonie dodaj aplikację do ekranu początkowego i otwórz ją z ikony.');
 if(await Notification.requestPermission()!=='granted')throw Error('Włącz zgodę na powiadomienia w ustawieniach iPhone’a.');
 const registration=await navigator.serviceWorker.ready;
 let subscription=await registration.pushManager.getSubscription();
 if(!subscription){
   const {publicKey}=await api('push/key');
   const key=Uint8Array.from(atob(publicKey.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
   subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
 }
 await api('push/enable','POST',JSON.stringify(subscription));
 await refresh();message('Pierwszy alert testowy powinien pojawić się w ciągu pięciu minut.');
});
$('push-off').onclick=()=>action(async()=>{
 await api('push/disable','POST');
 const registration=await navigator.serviceWorker?.getRegistration();
 const subscription=await registration?.pushManager?.getSubscription();
 if(subscription)await subscription.unsubscribe();
 await refresh();
});
