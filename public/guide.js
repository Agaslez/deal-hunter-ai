export function mountGuide(api,action){
 const el=id=>document.getElementById('guide-'+id);
 const form=el('form'),field=el('input'),status=el('state');
 let step=-1,draft={};
 const questions=['Kupujesz dla siebie czy na odsprzedaż?','Jaka jest maksymalna cena ekspresu w EUR?','W jakiej miejscowości szukać? Wpisz „wszędzie”, aby pominąć promień.','Ile kilometrów od tej miejscowości?'];
 const describe=p=>(p.goal==='use'?'Dla siebie':'Na odsprzedaż')+' · ekspres automatyczny do '+p.maxPrice+' EUR · '+(p.place?p.place+', '+p.radius+' km':'wszystkie lokalizacje');
 function prompt(){
   field.value='';el('prompt').textContent=step===-1?'Twoje pytanie do agenta':step===4?'Zapisać poszukiwanie? '+describe(draft):questions[step];
   field.hidden=step===0||step===4;field.required=!field.hidden;
   el('choices').replaceChildren();
   const choices=step===0?['Dla siebie','Na odsprzedaż']:step===4?['Zapisz poszukiwanie']:[];
   for(const choice of choices){const b=document.createElement('button');b.type='button';b.textContent=choice;b.onclick=()=>action(()=>advance(choice));el('choices').append(b);}
   el('send').hidden=field.hidden;el('cancel').hidden=step===-1;el('start').hidden=step!==-1;
 }
 async function refresh(){
   const {profile,messages}=await api('guide');
   status.textContent=profile?'Aktywne poszukiwanie: '+describe(profile):'Działa dotychczasowe poszukiwanie ekspresów.';
   el('log').replaceChildren();
   for(const m of messages){for(const line of ['Ty: '+m.text,m.answer?'Agent: '+m.answer:'Oczekuje na przebieg godzinowy.']){const p=document.createElement('p');p.textContent=line;el('log').append(p);}}
 }
 async function advance(answer){
   const value=answer.trim();
   if(step===-1){if(!value)return;await api('guide/question','POST',JSON.stringify({text:value}));field.value='';await refresh();return;}
   if(step===0)draft.goal=value==='Dla siebie'?'use':'resale';
   if(step===1){const n=Number(value.replace(',','.'));if(!value||!Number.isFinite(n)||n<0||n>100000)throw Error('Podaj cenę od 0 do 100 000 EUR.');draft.maxPrice=n;}
   if(step===2){if(!value||value.length>80||!/^[\p{L}\p{N} .,()'-]+$/u.test(value))throw Error('Podaj nazwę miejscowości.');draft.place=value.toLowerCase()==='wszędzie'?'':value;if(!draft.place){draft.radius=null;step=3;}}
   if(step===3&&draft.place){const n=Number(value);if(!Number.isInteger(n)||n<1||n>500)throw Error('Podaj promień od 1 do 500 km.');draft.radius=n;}
   if(step===4){await api('guide/profile','POST',JSON.stringify(draft));step=-1;prompt();await refresh();return;}
   step++;prompt();if(!field.hidden)field.focus();
 }
 function reset(){step=-1;draft={};el('log').replaceChildren();status.textContent='';prompt();}
 el('start').onclick=()=>{step=0;draft={};prompt();};el('cancel').onclick=()=>{step=-1;prompt();};
 el('reload').onclick=()=>action(refresh);form.onsubmit=e=>{e.preventDefault();action(()=>advance(field.value));};reset();
 return {reset,refresh};
}
