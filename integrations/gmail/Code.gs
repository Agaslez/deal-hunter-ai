// Google Apps Script V8. No personal addresses or credentials in source.
// Script Properties: ALERT_INGEST_TOKEN (64 random hex chars).
// Label DEAL_HUNTER_ALERTS must contain ONLY marketplace search notifications.
const DH_ENDPOINT='https://deal-hunter-ai-gpt.stt-pitek.workers.dev/api/bridge/alerts';
const DH_LABEL='DEAL_HUNTER_ALERTS';
function dhFetch(url){
 const r=UrlFetchApp.fetch(url,{headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken()},muteHttpExceptions:true,followRedirects:false});
 if(r.getResponseCode()!==200)throw new Error('Gmail API HTTP '+r.getResponseCode());
 return JSON.parse(r.getContentText());
}
function dhLinks(text){
 const out=new Set();
 const s=String(text||'').replace(/&amp;/g,'&');
 const hits=s.match(/https:\/\/(?:www\.)?(?:kleinanzeigen\.de\/s-anzeige\/[^\s<>"'?#]+\/\d+(?:-\d+-\d+)?\/?|ricardo\.ch\/(?:de|fr|it|en)\/a\/[^\s<>"'?#]+-\d+\/?)(?=[?#\s<>"'.,;)]|$)/gi)||[];
 hits.forEach(x=>out.add(x));return [...out].slice(0,100);
}
function dhText(part){
 if(!part)return '';
 if(part.mimeType==='text/plain'||part.mimeType==='text/html'){
  const data=part.body&&part.body.data;
  if(!data||data.length>350000)return '';
  return Utilities.newBlob(Utilities.base64DecodeWebSafe(data)).getDataAsString('UTF-8');
 }
 return (part.parts||[]).slice(0,32).map(dhText).join('\n').slice(0,262144);
}
function syncDealAlerts(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(1000))return;
 try{
  const p=PropertiesService.getScriptProperties(),token=p.getProperty('ALERT_INGEST_TOKEN');
  if(!token||!/^[a-f0-9]{64}$/i.test(token))throw new Error('Missing ingest credential');
  const base='https://gmail.googleapis.com/gmail/v1/users/me';
  const label=(dhFetch(base+'/labels').labels||[]).find(x=>x.name===DH_LABEL&&x.type==='user');
  if(!label)throw new Error('Missing opt-in label');
  const ids=(dhFetch(base+'/messages?maxResults=100&labelIds='+encodeURIComponent(label.id)+'&q='+encodeURIComponent('newer_than:2d')).messages||[]).map(x=>x.id);
  let seen=JSON.parse(p.getProperty('DH_SEEN')||'[]');
  for(const id of ids.filter(x=>!seen.includes(x)).reverse().slice(0,20)){
   const message=dhFetch(base+'/messages/'+encodeURIComponent(id)+'?format=full');
   if(!(message.labelIds||[]).includes(label.id))continue;
   const links=dhLinks(dhText(message.payload));
   if(links.length){
    const r=UrlFetchApp.fetch(DH_ENDPOINT,{method:'post',contentType:'application/json',headers:{Authorization:'Bearer '+token},payload:JSON.stringify(links),muteHttpExceptions:true,followRedirects:false});
    if(r.getResponseCode()!==200)throw new Error('Ingest HTTP '+r.getResponseCode());
   }
   seen.push(id);seen=seen.slice(-200);p.setProperty('DH_SEEN',JSON.stringify(seen));
  }
 }finally{lock.releaseLock();}
}
function installDealAlertTrigger(){
 // Run manually after reviewing permissions and testing syncDealAlerts.
 if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='syncDealAlerts'))ScriptApp.newTrigger('syncDealAlerts').timeBased().everyMinutes(5).create();
}
function stopDealAlertTrigger(){
 ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='syncDealAlerts').forEach(t=>ScriptApp.deleteTrigger(t));
}
