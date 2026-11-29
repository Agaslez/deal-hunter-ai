// Textual triage only: seller-reported symptoms, not diagnosis or repair quote.
export function repairHint(title='',description=''){
 const s=(title+' '+description).normalize('NFKC').toLowerCase();
 if(/brandschaden|wasserschaden|kurzschluss|brandgeruch|verschmort|schmorgeruch|displaybruch|display\s+(?:gebrochen|defekt)|platine\s+defekt|nur\s+(?:für\s+)?ersatzteile|totalschaden/.test(s))return 'high_risk';
 if(/ungetestet|nicht\s+getestet|keine\s+funktionsgarantie/.test(s))return 'unknown';
 const coffee=/kaffeevollautomat|kaffeemaschine|espressomaschine|espressoautomat|delonghi|de.longhi|jura\b|saeco\b|philips\s+lattego|siemens\s+eq|melitta\b|kaffeeautomat/.test(s);
 if(!coffee)return 'none';
 if(/entkalk\w*|dichtung\w*|brühgruppe\s+(?:klemmt|blockiert|schwergängig)|milch(?:schlauch|system|aufschäumer)\s+(?:defekt|verstopft|undicht)|wasser\s+tritt\s+aus|undicht|pumpe\s+defekt|zieht\s+kein\s+wasser|kein\s+wasserfluss/.test(s))return 'coffee_symptom_review';
 if(/defekt|kaputt|funktioniert\s+nicht|für\s+bastler|reparatur/.test(s))return 'unknown';
 return 'none';
}
// All inputs must be expressed in a single currency. Unknown costs never mean zero.
export function resaleEstimate({purchase,repair,transport,fees,taxes,resale}={}){
 const costs=[purchase,repair,transport,fees,taxes];
 if(![...costs,resale].every(x=>typeof x==='number'&&Number.isFinite(x)&&x>=0))return null;
 const total=costs.reduce((a,b)=>a+b,0);if(!Number.isFinite(total))return null;
 return {total,profit:resale-total};
}
