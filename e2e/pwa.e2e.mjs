import {test,expect} from '@playwright/test';
import {createPrivateKey,sign,randomUUID} from 'node:crypto';
import {ingestMessage} from '../src/runtime/alert-bridge.js';
const token='synthetic-12';
const link='https://www.ricardo.ch/de/a/synthetic-1234567890/';
test.beforeEach(async({request})=>{
 const headers={authorization:'Bearer '+token,'content-type':'text/plain'};
 expect((await request.post('/api/settings/update',{headers,data:JSON.stringify({})})).ok()).toBeTruthy();
 expect((await request.post('/api/listings/save',{headers,data:JSON.stringify({source:'kleinanzeigen',id:'1234567888',saved:false})})).ok()).toBeTruthy();
});
test('mobile PWA: login, import, deduplicate, filter, logout, offline privacy',async({page,context,request})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const reset=await request.post('/api/alerts/clear',{headers:{authorization:'Bearer '+token}});
  expect(reset.ok()).toBeTruthy();
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'Centrum okazji'})).toBeVisible();
  await page.getByLabel('Token dostępu').fill('invalid-token-that-is-longer-than-32-characters');
  await page.getByRole('button',{name:'Połącz',exact:true}).click();
  await expect(page.locator('#message')).toContainText('Nieprawidłowy token');
  await page.getByLabel('Token dostępu').fill(token);
  await page.getByRole('button',{name:'Połącz',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Twój agent'})).toBeVisible();
  await expect(page.locator('#source-status')).toContainText('wyszukiwan');
  await expect(page.locator('#push-off')).toBeHidden();
  await page.locator('#push-on').click();
  await expect(page.locator('#message')).toContainText('ekranu początkowego');
  await page.getByLabel('Szukany produkt (najlepiej po niemiecku)').fill('Synthetic TV');
  await page.getByLabel('Maksymalna cena (waluta portalu)').fill('0');
  await page.getByRole('button',{name:'Zapisz poszukiwanie'}).click();
  await expect(page.getByRole('link',{name:'Otwórz wyszukiwanie na portalu'})).toHaveAttribute('href','https://www.ricardo.ch/de/s/synthetic-tv/');
  await page.getByRole('button',{name:'Usuń poszukiwanie'}).click();
  await expect(page.locator('#tasks')).toContainText('Nie masz zapisanych poszukiwań.');
  await page.getByLabel('Wklej linki lub tekst alertu').fill(link+'?tracking=private '+link);
  await page.getByRole('button',{name:'Importuj',exact:true}).click();
  await expect(page.locator('#message')).toContainText('Linki: 1, nowych: 1');
  await expect(page.getByRole('link',{name:'Otwórz ogłoszenie'})).toHaveAttribute('href',link);
  await page.getByLabel('Wklej linki lub tekst alertu').fill(JSON.stringify([{url:link,title:'Synthetic TV',price:'Gratis',description:'Voll funktionsfähig',lat:0,lon:0.2}]));
  await page.getByRole('button',{name:'Importuj',exact:true}).click();
  await expect(page.locator('#candidates')).toContainText('Za darmo (deklaracja)');
  await expect(page.locator('#candidates')).toContainText('Sprzedawca deklaruje sprawność');
  await page.getByLabel('Tylko darmowe (deklarowana cena)').check();
  await page.getByLabel('Tylko deklarowane jako sprawne').check();
  await page.getByLabel('Szerokość geograficzna centrum').fill('0');
  await page.getByLabel('Długość geograficzna centrum').fill('0');
  await page.getByLabel('Maksymalny promień w linii prostej (km)').fill('10');
  await expect(page.locator('#count')).toHaveText('0');
  await page.getByLabel('Maksymalny promień w linii prostej (km)').fill('50');
  await expect(page.locator('#count')).toHaveText('1');
  await expect(page.locator('#candidates')).toContainText('22.2 km');
  await page.getByLabel('Portal',{exact:true}).selectOption('kleinanzeigen');
  await expect(page.locator('#count')).toHaveText('0');
  await page.getByLabel('Portal',{exact:true}).selectOption('ricardo');
  await expect(page.locator('#count')).toHaveText('1');
  await page.getByLabel('Wklej linki lub tekst alertu').fill(JSON.stringify([{url:'https://www.ricardo.ch/de/a/synthetic-coffee-1234567891/',title:'Synthetic Jura',price:'Gratis',description:'Dichtung undicht',lat:0,lon:0.2}]));
  await page.getByRole('button',{name:'Importuj',exact:true}).click();
  await page.getByLabel('Ekspresy do diagnostyki i naprawy (opisany objaw)').check();
  await expect(page.getByLabel('Tylko deklarowane jako sprawne')).not.toBeChecked();
  await expect(page.locator('#count')).toHaveText('1');
  await expect(page.locator('#candidates')).toContainText('Synthetic Jura');
  await expect(page.locator('#candidates')).toContainText('sprawdź koszt naprawy');
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
  expect(overflow).toBe(false);
  expect(await page.evaluate(()=>Object.keys(localStorage).length+Object.keys(sessionStorage).length)).toBe(0);
  await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
  await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true);
  const cached=await page.evaluate(async()=>{const c=await caches.open('deal-hunter-shell-v8');return (await c.keys()).map(r=>new URL(r.url).pathname);});
  expect(cached.some(p=>p.startsWith('/api/'))).toBe(false);
  await page.getByRole('button',{name:'Wyloguj'}).click();
  await expect(page.getByRole('heading',{name:'Centrum okazji'})).toBeVisible();
  await expect(page.getByRole('link',{name:'Otwórz ogłoszenie'})).toHaveCount(0);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading',{name:'Centrum okazji'})).toBeVisible();
  await expect(page.locator('#dashboard')).toBeHidden();
  expect(errors).toEqual([]);
  await context.setOffline(false);
});

test('public progress shortcut: clock, milestones, GitHub failure handling, no authentication',async({page})=>{
 await page.route('https://api.github.com/**',r=>r.fulfill({status:403,contentType:'application/json',body:'{}'}));
 await page.goto('/progress/');
 await expect(page.getByRole('heading',{name:'Postęp projektu'})).toBeVisible();
 await expect(page.locator('#clock')).toHaveText(/\d{2}:\d{2}:\d{2}/);
 await expect(page.locator('.milestone')).toHaveCount(15);
 await expect(page.locator('#ci')).toContainText('Ostatni potwierdzony przebieg: PASS');
 await expect(page.locator('#checked')).toContainText('zapis historyczny');
 await expect(page.locator('.ci-job')).toHaveCount(4);
 await expect(page.locator('#token')).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);
});


// Playwright cannot intercept requests owned by WebKit's service worker. The
// offline-shell test above exercises the installed worker without interception.
test.describe('controlled marketplace image response',()=>{
test.use({serviceWorkers:'block'});
test('structured source cards, XSS safety, saved state, history and private filters',async({page,request})=>{
 const reset=await request.post('/api/alerts/clear',{headers:{authorization:'Bearer '+token}});expect(reset.ok()).toBeTruthy();
 await request.post('/api/settings/update',{headers:{authorization:'Bearer '+token,'content-type':'text/plain'},data:JSON.stringify({})});
 let imageRequests=0;
 await page.context().route('https://img.kleinanzeigen.de/api/v1/prod-ads/images/synthetic.jpg',route=>{imageRequests++;return route.fulfill({contentType:'image/jpeg',body:Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAGAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDl6KKK7jzD/9k=','base64')});});
 const batchId=randomUUID(),timestamp=String(Date.now());
 const batch={schemaVersion:1,batchId,observedAt:new Date().toISOString(),records:[{id:1234567888,title:'Synthetic Saeco Incanto <script>window.injected=true</script>',url:'https://www.kleinanzeigen.de/s-anzeige/synthetic/1234567888',price:'Zu verschenken',location:'Synthetic town',description:'Kaffee kommt aus einer Düse nur tröpfchenweise',image:'https://img.kleinanzeigen.de/api/v1/prod-ads/images/synthetic.jpg',lat:0,lon:0.2},{id:1234567889,title:'Synthetic Dolce Gusto Kapselmaschine',url:'https://www.kleinanzeigen.de/s-anzeige/synthetic/1234567889',price:'Zu verschenken'}]};
 const text=JSON.stringify(batch),signature=sign(null,Buffer.from(ingestMessage(timestamp,batchId,text)),createPrivateKey(process.env.PLAYWRIGHT_INGEST_KEY)).toString('base64url');
 const headers={'content-type':'application/json','x-ingest-timestamp':timestamp,'x-ingest-nonce':batchId,'x-ingest-signature':signature};
 const result=await request.post('/api/bridge/alerts',{headers,data:text});expect(result.ok()).toBeTruthy();expect((await result.json()).accepted).toBe(1);
 const replay=await request.post('/api/bridge/alerts',{headers,data:text});expect((await replay.json()).replayed).toBe(true);
 await page.goto('/');await page.getByLabel('Token dostępu').fill(token);await page.getByRole('button',{name:'Połącz',exact:true}).click();
 await expect(page.locator('#candidates')).toContainText('Synthetic Saeco');await expect(page.locator('#candidates')).toContainText('Ograniczony wypływ kawy');await expect(page.locator('#candidates')).toContainText('Ostatnia obserwacja');
 await page.locator('#candidates img').scrollIntoViewIfNeeded();
 await expect.poll(async()=>({requests:imageRequests,width:await page.locator('#candidates img').evaluate(img=>img.naturalWidth)})).toEqual({requests:1,width:8});
 expect(await page.evaluate(()=>window.injected)).toBeUndefined();await expect(page.locator('#candidates img')).toHaveAttribute('loading','eager');
 await page.getByRole('button',{name:'Zapisz ofertę',exact:true}).click();await page.getByLabel('Widok ofert').selectOption('saved');await expect(page.locator('#count')).toHaveText('1');
 await page.getByLabel('Widok ofert').selectOption('history');await expect(page.locator('#candidates')).toContainText('Zmiana nr');
 await page.getByLabel('Widok ofert').selectOption('latest');await page.getByLabel('Maksymalna cena',{exact:true}).fill('0');await page.getByLabel('Waluta limitu (bez automatycznego przeliczenia)').selectOption('CHF');await expect(page.locator('#count')).toHaveText('0');
 await page.getByLabel('Waluta limitu (bez automatycznego przeliczenia)').selectOption('EUR');await expect(page.locator('#count')).toHaveText('1');
 await page.getByRole('button',{name:'Zapisz filtry prywatnie'}).click();await expect(page.locator('#message')).toContainText('Zapisano prywatne filtry');
 await page.getByRole('button',{name:'Wyloguj'}).click();await page.getByLabel('Token dostępu').fill(token);await page.getByRole('button',{name:'Połącz',exact:true}).click();await expect(page.getByLabel('Maksymalna cena',{exact:true})).toHaveValue('0');
 await expect(page.getByRole('button',{name:'Usuń z zapisanych'})).toBeVisible();
 const publicStatus=await request.get('/api/progress');expect(JSON.stringify(await publicStatus.json())).not.toContain('Synthetic town');
});

});

test('guide saves reviewed preferences and reopens a queued question',async({page})=>{
 await page.goto('/');await page.getByLabel('Token dostępu').fill(token);await page.getByRole('button',{name:'Połącz',exact:true}).click();
 await page.getByRole('button',{name:'Ustaw poszukiwanie krok po kroku'}).click();
 await page.getByRole('button',{name:'Na odsprzedaż',exact:true}).click();
 for(const value of ['1','Test town','30']){await page.locator('#guide-input').fill(value);await page.locator('#guide-send').click();}
 await expect(page.locator('#guide-prompt')).toContainText('Test town, 30 km');
 await page.locator('#guide-choices button').click();await expect(page.locator('#guide-state')).toContainText('Test town, 30 km');
 if(!(await page.locator('#guide-log').textContent()).includes('Pytanie testowe')){
   await page.locator('#guide-input').fill('Pytanie testowe');await page.locator('#guide-send').click();
 }
 await expect(page.locator('#guide-log')).toContainText('Oczekuje');
 await page.getByRole('button',{name:'Wyloguj'}).click();await expect(page.locator('#guide-log')).toBeEmpty();
});

test('a Swiss one-franc auction remains reviewable outside the deals view',async({page,request})=>{
 const auth={authorization:'Bearer '+token,'content-type':'text/plain'};
 await request.post('/api/settings/update',{headers:auth,data:'{}'});
 const url='https://www.ricardo.ch/de/a/synthetic-review-1234567881/';
 const response=await request.post('/api/alerts/import',{headers:auth,data:JSON.stringify([{url,title:'Synthetic price review',price:'1 CHF',saleType:'auction'}])});
 expect(response.ok()).toBeTruthy();
 await page.goto('/');
 await page.getByLabel('Token dostępu').fill(token);
 await page.getByRole('button',{name:'Połącz',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Twój agent'})).toBeVisible();
 await expect(page.locator('#candidates')).not.toContainText('Synthetic price review');
 await page.getByLabel('Widok ofert').selectOption('review');
 const row=page.locator('#listing-ricardo-1234567881');
 await expect(row).toContainText('Cena wywoławcza aukcji');
 await expect(row.getByRole('link')).toHaveAttribute('href',url);
});
