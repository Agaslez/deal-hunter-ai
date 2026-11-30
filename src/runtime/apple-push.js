import {buildPushPayload} from '@block65/webcrypto-web-push';

export async function signingKeys(store) {
  const existing = store.get('pushVapid');
  if (existing) return existing;
  const pair = await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const privateJwk = await crypto.subtle.exportKey('jwk',pair.privateKey);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey));
  const publicKey = btoa(String.fromCharCode(...raw)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  // Another request can complete its key generation while we await Web Crypto.
  const winner = store.get('pushVapid');
  if (winner) return winner;
  const keys = {subject:'https://deal-hunter-ai-gpt.stt-pitek.workers.dev',publicKey,privateKey:privateJwk.d};
  store.put('pushVapid', keys);
  return keys;
}

export async function validateSubscription(raw) {
  const url = new URL(raw.endpoint);
  if (url.origin !== 'https://web.push.apple.com' || url.username || url.password || url.hash ||
      url.pathname === '/' || url.href.length > 2048) throw Error('invalid_endpoint');
  const {auth,p256dh} = raw.keys;
  if (!/^[\w-]{22}$/.test(auth) || !/^[\w-]{87}$/.test(p256dh)) throw Error('invalid_keys');
  const bytes = Uint8Array.from(atob(p256dh.replaceAll('-','+').replaceAll('_','/')), c=>c.charCodeAt(0));
  await crypto.subtle.importKey('raw',bytes,{name:'ECDH',namedCurve:'P-256'},false,[]);
  return {endpoint:url.href,keys:{auth,p256dh}};
}

export async function deliverPush(store, send=fetch, now=Date.now()) {
  const subscription = store.get('appleSubscription');
  if (!subscription) return;
  const keys = await signingKeys(store);
  for (let i=0;i<12;i++) {
    if (store.get('appleSubscription')?.endpoint !== subscription.endpoint) return;
    const [job] = Array.from(store.db.exec('SELECT id,listing,attempts FROM push_queue WHERE due<=? ORDER BY due,id LIMIT 1',now));
    if (!job) return;
    const attempt = job.attempts+1;
    store.db.exec('UPDATE push_queue SET attempts=?,due=? WHERE id=?',attempt,now+60000,job.id);
    let status=0;
    let retryAt=0;
    try {
      const payload=await buildPushPayload({data:JSON.stringify({id:job.id,listing:job.listing}),options:{ttl:86400}},subscription,keys);
      const headers=new Headers(payload.headers);
      headers.set('Topic',job.id);
      const response=await send(subscription.endpoint,{...payload,headers,redirect:'error',signal:AbortSignal.timeout(10000)});
      status=response.status;
      const retry=response.headers.get('retry-after');
      if(retry)retryAt=/^\d+$/.test(retry)?now+Number(retry)*1000:Date.parse(retry);
    } catch { /* The leased row survives a transport or encryption failure. */ }
    if (store.get('appleSubscription')?.endpoint !== subscription.endpoint) return;
    if(status>=200 && status<300) {
      store.db.exec('DELETE FROM push_queue WHERE id=? AND attempts=?',job.id,attempt);
      store.put('pushStatus','active');
      store.put('pushLastAcceptedAt',new Date(now).toISOString());
    } else if(status===404 || status===410) {
      store.put('appleSubscription',null);
      store.db.exec('DELETE FROM push_queue');
      store.put('pushStatus','expired');
      return;
    } else {
      const due=Math.max(now+Math.min(3600000,60000*2**Math.min(attempt,6)),Number.isFinite(retryAt)?retryAt:0);
      store.db.exec('UPDATE push_queue SET due=? WHERE id=? AND attempts=?',due,job.id,attempt);
      store.put('pushStatus','retry');
      return;
    }
  }
}
