export function validateProfile(p) {
 if (!p || !['use','resale'].includes(p.goal) || !Number.isFinite(p.maxPrice) || p.maxPrice<0 || p.maxPrice>100000 ||
     typeof p.place!=='string' || p.place.length>80 || !/^[\p{L}\p{N} .,()'-]*$/u.test(p.place) ||
     !(p.place.trim()?Number.isInteger(p.radius)&&p.radius>=1&&p.radius<=500:p.radius===null)) throw RangeError();
 return {goal:p.goal,maxPrice:p.maxPrice,place:p.place.trim(),radius:p.radius,product:'Kaffeevollautomat',currency:'EUR'};
}
export function queueQuestion(store,text) {
 if(typeof text!=='string'||!text.trim()||text.length>800)throw RangeError();
 const messages=store.get('guideMessages',[]);
 if(messages.some(m=>m.answer===null))return false;
 messages.push({id:crypto.randomUUID(),text:text.trim(),answer:null,created:new Date().toISOString()});
 store.put('guideMessages',messages.slice(-12));return true;
}
export function answerQuestion(store,id,answer) {
 if(typeof answer!=='string'||!answer.trim()||answer.length>2000)throw RangeError();
 const messages=store.get('guideMessages',[]),m=messages.find(x=>x.id===id);
 if(!m)return false;
 if(m.answer!==null)return m.answer===answer;
 m.answer=answer;store.put('guideMessages',messages);return true;
}
