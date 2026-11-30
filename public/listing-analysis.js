export function coffeeCategory(title='',description=''){
 const t=title.normalize('NFKC').toLowerCase(),s=t+' '+description.toLowerCase();
 if(/^(?:suche(?:n)?|gesuch|ankauf)\b/.test(t))return 'wanted';
 // A machine bundled with cleaning supplies is still a machine.
 if(/\b(?:coffee oil remover|reinigungstabletten|entkalkungstabletten)\b/.test(t)&&
    !/\b(?:mit|inklusive|inkl\.?)\s+(?:\d+\s+)?(?:coffee oil remover|reinigungstabletten|entkalkungstabletten)\b/.test(t))return 'parts_or_accessories';
 if(/kapsel|nespresso|dolce\s*gusto|tassimo|cafissimo|senseo|espressokocher|moka\b|kaffeekanne|thermoskanne|glaskanne|coffee\s*(?:balls|b\b)/.test(t))return 'excluded_coffee';
 if(/^(?:(?:original|neu\w*|gebraucht\w*|\d+)\s+)*(?:ersatzteil\w*|brühgruppe|dichtung\w*|milchaufschäumer|wassertank|tropfschale|kapseln|zubehör)\b/.test(t)||/\b(?:nur|ausschließlich)\s+(?:ersatzteile|teile|zubehör)\b/.test(t))return 'parts_or_accessories';
 // These model names also occur in parts listings. Match a complete machine title
 // with optional condition language, rather than accepting every brand mention.
 const machineTitle=t.replace(/\b(?:zu verschenken|funktionsfähig|defekt|gebraucht)\b/g,' ').replace(/[\s!,:;–-]+/g,' ').trim();
 if(/^(?:miele (?:einbau )?(?:kaffeemaschine )?cva ?4085|melitta caffeo barista t)$/.test(machineTitle))return 'automatic_coffee';
 if(/vollautomat|kaffeeautomat|magnifica|incanto|café\s*romantica|cafe\s*romantica|saeco|jura\b|siemens\s+eq[.\s-]*\d|lattego|delonghi\s+dinamica|de.longhi\s+dinamica/.test(t))return 'automatic_coffee';
 if(/kaffeevollautomat|kaffee\s+vollautomat/.test(s)&&!/nur\s+ersatzteile/.test(t))return 'automatic_coffee';
 return 'unknown';
}
export function symptomReview(title='',description=''){
 const s=(title+' '+description).toLowerCase();
 const rules=[[/kein\s+wasser|keine\w*\s+wasser\w*|kein\s+wasserfluss|zieht\s+kein/,'Brak przepływu wody','Zator, zapowietrzenie lub pompa'],[/tröpf|tropf.*düse|düse.*tropf|verstopft/,'Ograniczony wypływ kawy','Zabrudzony wylot lub układ zaparzający'],[/mahlwerk|mühle|mahlt\s+nicht/,'Problem z młynkiem','Zator lub zużycie mechanizmu'],[/brühgruppe.*(?:klemmt|blockiert|defekt)/,'Problem z blokiem zaparzającym','Zabrudzenie, napęd lub zużycie'],[/undicht|verliert.*wasser|leck|wasser\s+tritt/,'Nieszczelność','Uszczelnienia, przewód lub podzespół'],[/elektronik|platine|kurzschluss|verschmort/,'Problem z elektroniką','Wymaga pomiarów i oceny serwisu'],[/geht\s+nicht\s+an|kein\w*\s+strom|ohne\s+strom|keine\s+funktion/,'Brak zasilania lub reakcji','Zasilanie, zabezpieczenie lub elektronika']];
 const found=rules.find(([re])=>re.test(s));
 return {symptom:found?.[1]??null,possibleCause:found?.[2]??null,costRange:null,uncertainty:'high',requiresInspection:true};
}
