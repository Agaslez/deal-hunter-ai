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
export class DealAgent extends DurableObject {
  constructor(ctx,env){
    super(ctx,env);
    this.storage=ctx.storage;
    this.secret=env.AGENT_TOKEN;
    this.auth=new AuthGate(durableObjectSqlPort(ctx.storage));
    this.store=new SQLiteObservationStore(durableObjectSqlPort(ctx.storage));
    this.tasks=new SearchTaskStore(durableObjectSqlPort(ctx.storage));
    this.inbox=new AlertInbox(durableObjectSqlPort(ctx.storage));
    this.controller=new AgentController({storage:ctx.storage,run:now=>ingest(fixtureProviders(now),{store:this.store,now,allowLive:false})});
  }
  async alarm(){await this.controller.execute({scheduled:true});}
  async fetch(request){
    const path=new URL(request.url).pathname;
    if(request.method==='POST'&&path==='/internal/auth')return new Response(null,{status:await this.auth.check(request.headers.get('authorization'),this.secret)});
    if(request.method==='GET'&&path==='/api/status')return json(await this.controller.status());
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
      const text=await request.text();try{return json({mode:'owner_import',live:false,...(text.trimStart().startsWith('[')?this.inbox.importStructured(text):this.inbox.import(text))});}catch(error){if(error instanceof SyntaxError||error instanceof RangeError)return json({error:'invalid_import'},400);throw error;}
    }
    if(request.method==='POST'&&path==='/api/alerts/clear'){this.inbox.clear();return json({status:'cleared'});}
    if(request.method==='POST'&&path==='/api/run')return json(await this.controller.execute());
    if(request.method==='POST'&&path==='/api/enable')return json(await this.controller.enable());
    if(request.method==='POST'&&path==='/api/disable')return json(await this.controller.disable());
    return json({error:'not_found'},404);
  }
}
export default {fetch:route,email:receiveAlertEmail};
