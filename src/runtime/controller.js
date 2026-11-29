const DAY=86400000, HOUR=3600000;
const initial=()=>({enabled:false,day:-1,runs:0,lastStarted:null,lastCompleted:null,lastStatus:'never',lastCounts:null});
export class AgentController {
  #busy=false;
  constructor({storage,run,clock=Date.now}){this.storage=storage;this.run=run;this.clock=clock;}
  async status(){return {...initial(),...await this.storage.get('control'),mode:'fixture',live:false};}
  async enable(){
    if(this.#busy)return {status:'busy'};
    this.#busy=true;
    try{const state=await this.status();await this.storage.setAlarm(this.clock()+HOUR);await this.storage.put('control',{...state,enabled:true});return {status:'enabled'};}finally{this.#busy=false;}
  }
  async disable(){
    if(this.#busy)return {status:'busy'};
    this.#busy=true;
    try{const state=await this.status();await this.storage.put('control',{...state,enabled:false});await this.storage.deleteAlarm();return {status:'disabled'};}finally{this.#busy=false;}
  }
  async execute({scheduled=false}={}){
    if(this.#busy){if(scheduled)await this.storage.setAlarm(this.clock()+HOUR);return {status:'busy'};}
    this.#busy=true;
    try{
      let state=await this.status();const now=this.clock(),day=Math.floor(now/DAY);
      if(scheduled&&!state.enabled)return {status:'disabled'};
      // Schedule before expensive work so an interrupted run does not lose recurrence.
      if(scheduled)await this.storage.setAlarm(now+HOUR);
      if(state.day!==day)state={...state,day,runs:0};
      if(state.runs>=24)return {status:'budget_exhausted'};
      if(state.lastStarted!==null&&now-state.lastStarted<60000)return {status:'cooldown'};
      state={...state,runs:state.runs+1,lastStarted:now,lastStatus:'running'};
      await this.storage.put('control',state);
      try{
        const result=await this.run(now);
        const counts={offers:result.offers.length,ranked:result.ranked.length,failedProviders:result.reports.filter(r=>r.status==='failed'||r.status==='storage_failed'||r.status==='partial').length};
        const lastStatus=counts.failedProviders?'partial':'ok';
        await this.storage.put('control',{...state,lastCompleted:this.clock(),lastStatus,lastCounts:counts});
        return {status:lastStatus,counts,mode:'fixture',live:false};
      }catch{
        await this.storage.put('control',{...state,lastCompleted:this.clock(),lastStatus:'failed',lastCounts:null});
        return {status:'failed'};
      }
    }finally{this.#busy=false;}
  }
}
