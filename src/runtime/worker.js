import {signingKeys,validateSubscription,deliverPush} from './apple-push.js';
import {validateProfile,queueQuestion,answerQuestion} from './guide.js';
import {DurableObject} from 'cloudflare:workers';
import {SQLiteObservationStore,durableObjectSqlPort} from '../storage/sqlite.js';
import {fixtureProviders} from '../providers/fixtures.js';
import {ingest} from '../providers/ingest.js';
import {AlertInbox} from '../providers/alert-links.js';
import {rankOffers} from '../core.js';
import {AgentController} from './controller.js';
import {receiveAlertEmail} from './email.js';
import {SearchTaskStore} from '../providers/search-tasks.js';
import {AuthGate} from './auth.js';
import {json,route} from './http.js';
import {ConnectorStore} from '../storage/connector.js';
export class DealAgent extends DurableObject {
  constructor(ctx,env){
    super(ctx,env);
    this.storage=ctx.storage;
    this.secret=env.AGENT_TOKEN;
    this.auth=new AuthGate(durableObjectSqlPort(ctx.storage));
    this.store=new SQLiteObservationStore(durableObjectSqlPort(ctx.storage));
    this.tasks=new SearchTaskStore(durableObjectSqlPort(ctx.storage));
    this.inbox=new AlertInbox(durableObjectSqlPort(ctx.storage));
    this.connector=new ConnectorStore(durableObjectSqlPort(ctx.storage));
    this.controller=new AgentController({storage:ctx.storage,run:now=>ingest(fixtureProviders(now),{store:this.store,now,allowLive:false})});
  }
  async alarm(){await this.controller.execute({scheduled:true});}
  async fetch(request){
    const path=new URL(request.url).pathname;
    if(path==='/internal/push/drain'){
      await deliverPush(this.connector);
      return json({ok:true});
    }
    if(path==='/api/push/key')return json({publicKey:(await signingKeys(this.connector)).publicKey});
    if(path==='/api/push/enable'){
      let subscription;
      try{subscription=await validateSubscription(await request.json());}catch{return json({error:'invalid_apple_subscription'},400);}
      const current=this.connector.get('appleSubscription');
      if(current && current.endpoint!==subscription.endpoint)return json({error:'another_device_enabled'},409);
      if(!current)this.storage.transactionSync(()=>{
        this.connector.put('appleSubscription',subscription);
        this.connector.put('pushStatus','active');
        this.connector.db.exec('INSERT INTO push_queue(id,due) VALUES(?,?)','test'+crypto.randomUUID().replaceAll('-','').slice(4),Date.now());
      });
      return json({ok:true});
    }
    if(path==='/api/push/disable'){
      this.storage.transactionSync(()=>{
        this.connector.put('appleSubscription',null);
        this.connector.put('pushStatus','off');
        this.connector.db.exec('DELETE FROM push_queue');
      });
      return json({ok:true});
    }
    if(path==='/api/guide'||path==='/internal/guide/context'){
      const profile=this.connector.get('guideProfile'),messages=this.connector.get('guideMessages',[]);
      return path==='/api/guide'?json({profile,messages}):json({profile,pending:messages.find(m=>m.answer===null)??null,history:messages.filter(m=>m.answer!==null).slice(-6)});
    }
    if(['/api/guide/profile','/api/guide/question','/internal/guide/answer'].includes(path)){
      try{
        const raw=await request.json();
        if(path.endsWith('/profile')){const profile=validateProfile(raw);this.connector.put('guideProfile',profile);return json({profile});}
        const ok=path.endsWith('/answer')?answerQuestion(this.connector,raw.id,raw.answer):queueQuestion(this.connector,raw.text);
        return json({ok},ok?200:409);
      }catch{return json({error:'invalid_message'},400);}
    }
    if(request.method==='GET'&&path==='/internal/telemetry')return json(this.connector.metrics());
    if(request.method==='POST'&&path==='/internal/connector/import'){
      const {batch,hash}=await request.json();const result=this.connector.import(batch,hash);return json(result,result.httpStatus??200);
    }
    if(request.method==='GET'&&path==='/api/listings/saved')return json({saved:this.connector.saved()});
    if(request.method==='GET'&&path==='/api/listings/history')return json({history:this.connector.history()});
    if(request.method==='POST'&&path==='/api/listings/save'){try{return json(this.connector.save(await request.json()));}catch{return json({error:'invalid_preference'},400);}}
    if(request.method==='GET'&&path==='/api/settings')return json({settings:this.connector.get('settings',{})});
    if(request.method==='POST'&&path==='/api/settings/update'){
      try{const raw=await request.json();const settings={};for(const key of ['centerLat','centerLon','radius','maxPrice']){const value=raw[key]??null;if(value!==null&&(typeof value!=='number'||!Number.isFinite(value)))throw Error();settings[key]=value;}if(settings.centerLat!==null&&Math.abs(settings.centerLat)>90||settings.centerLon!==null&&Math.abs(settings.centerLon)>180||settings.radius!==null&&(settings.radius<1||settings.radius>500)||settings.maxPrice!==null&&(settings.maxPrice<0||settings.maxPrice>1000000))throw Error();settings.currency=['EUR','CHF','PLN'].includes(raw.currency)?raw.currency:'EUR';this.connector.put('settings',settings);return json({settings});}catch{return json({error:'invalid_settings'},400);}
    }
    if(request.method==='POST'&&path==='/internal/auth')return new Response(null,{status:await this.auth.check(request.headers.get('authorization'),this.secret)});
    if(request.method==='GET'&&path==='/api/status')return json({...await this.controller.status(),connector:this.connector.metrics(),push:{enabled:Boolean(this.connector.get('appleSubscription')),status:this.connector.get('pushStatus','off'),lastAcceptedAt:this.connector.get('pushLastAcceptedAt')},automaticSource:false});
    if(request.method==='GET'&&path==='/api/offers'){
      const offers=Array.from(this.storage.sql.exec('SELECT payload FROM offer_observation ORDER BY rowid DESC LIMIT 100')).map(r=>JSON.parse(r.payload));
      return json({mode:'fixture',live:false,offers:rankOffers(offers)});
    }
    if(request.method==='GET'&&path==='/api/search-tasks')return json({tasks:this.tasks.list(),automatic:false});
    if(request.method==='POST'&&path==='/api/search-tasks/add'){
      let raw;try{raw=JSON.parse(await request.text());}catch{return json({error:'invalid_task'},400);}
      const result=this.tasks.add(raw);return json(result,result.status==='invalid'?400:result.status==='limit'?409:200);
    }
    if(request.method==='POST'&&path==='/api/search-tasks/remove'){
      return this.tasks.remove(await request.text())?json({status:'removed'}):json({error:'invalid_task'},400);
    }
    if(request.method==='GET'&&path==='/api/alerts')return json({mode:'owner_import',live:false,candidates:this.inbox.list()});
    if(request.method==='POST'&&path==='/api/alerts/import'){
      if(request.headers.get('x-import-bridge')==='1'&&!this.connector.legacyPermit())return json({error:'rate_limited'},429);
      const text=await request.text();try{return json({mode:'owner_import',live:false,...(text.trimStart().startsWith('[')?this.inbox.importStructured(text):this.inbox.import(text))});}catch(error){if(error instanceof SyntaxError||error instanceof RangeError)return json({error:'invalid_import'},400);throw error;}
    }
    if(request.method==='POST'&&path==='/api/alerts/clear'){this.inbox.clear();return json({status:'cleared'});}
    if(request.method==='POST'&&path==='/api/run')return json(await this.controller.execute());
    if(request.method==='POST'&&path==='/api/enable')return json(await this.controller.enable());
    if(request.method==='POST'&&path==='/api/disable')return json(await this.controller.disable());
    return json({error:'not_found'},404);
  }
}
export default {fetch:route,email:receiveAlertEmail,async scheduled(event,env){
  const result=await env.DEAL_AGENT.getByName('owner').fetch('https://internal/internal/push/drain',{method:'POST'});
  if(!result.ok)throw Error('push_queue_unavailable');
}};
