// Moteur de menus intégré : choisit des recettes selon la saison, le frigo,
// le budget, le magasin, les goûts et la variété. Fonctionne hors ligne, sans IA.
import { SAISON, MAGASINS, RECETTES, PRODUITS, MAG_LISTE, GAMMES } from './data.js';
import { MONDE } from './monde.js';
import { PHOTOS } from './photos.js';

export const norm = s => String(s||'').toLowerCase().replace(/œ/g,'oe').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .replace(/\(.*?\)/g,'').replace(/s\b/g,'').replace(/[^a-z0-9 -]/g,' ').replace(/\s+/g,' ').trim();
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
// mot entier, pluriel en -x accepté (poireaux, choux)
const wordRe = w => new RegExp('(^|[^a-z0-9])'+reEsc(norm(w))+'x?(?=$|[^a-z0-9])');
const hasWord = (txt,w) => wordRe(w).test(txt);

// ---------- produits aimés et magasin ----------
export const PROD = Object.fromEntries(PRODUITS.map(p=>[p.id,p]));
const PKEYS = PRODUITS.flatMap(p=>p.k.map(k=>({id:p.id,k:norm(k),re:wordRe(k)}))).sort((a,b)=>b.k.length-a.k.length);
// Produits (identifiants du catalogue) présents dans une liste d'ingrédients.
export function produitsDe(ing){
  const out=new Set();
  (ing||[]).forEach(line=>{ let t=' '+norm(line)+' ';
    for(const x of PKEYS){ if(x.re.test(t)){ out.add(x.id); t=t.replace(x.re,'$1 ') } } });
  return out;
}
export function magasinInfo(m){
  const k=norm(m); if(!k) return null;
  const f=MAG_LISTE.find(x=>norm(x.n)===k)||MAG_LISTE.find(x=>k.includes(norm(x.n)));
  return f?{...f,...GAMMES[f.g]}:{n:m,g:'s',...GAMMES.s};
}
// Fruits ou légumes proposés dans le questionnaire selon le magasin (de saison d'abord).
export function produitsDispo(type,magasin,month){
  const info=magasinInfo(magasin), ok=info?info.dispo:['b','l','x'];
  return PRODUITS.filter(p=>p.t===type&&ok.includes(p.d)).map(p=>({...p,saison:p.s.length<12&&p.s.includes(month)}));
}
const dispoOk=(id,magasin)=>{ const info=magasinInfo(magasin); return !info||info.dispo.includes(PROD[id]?.d) };

// Aliments que l'on ne mange pas (questionnaire).
export const EXCLUS = {
  champignons:{n:'Champignons',w:['champignon','cepe','girolle']},
  poisson:{n:'Poisson',t:['poisson'],w:['poisson','saumon','cabillaud','thon','colin','merlu','sardine','maquereau','truite','anchoi']},
  fruitsmer:{n:'Fruits de mer',t:['fruits-mer'],w:['crevette','moule','calamar','saint-jacque','fruits de mer','gambas']},
  oeufs:{n:'Œufs',t:['oeuf'],w:['oeuf']},
  coque:{n:'Fruits à coque',w:['noix','noisette','amande','cajou','pistache','pignon']},
  arachide:{n:'Arachide',w:['cacahuete','arachide']},
  fromage:{n:'Fromage',w:['fromage','emmental','parmesan','mozzarella','feta','chevre','roquefort','reblochon','comte','gruyere','ricotta','mascarpone','raclette']},
  epice:{n:'Plats épicés',w:['piment','harissa','chili','curry','sriracha','cayenne']},
  coriandre:{n:'Coriandre',w:['coriandre']},
  olives:{n:'Olives',w:['olive noire','olive verte','tapenade']},
  abats:{n:'Abats, boudin',w:['foie','rognon','tripe','boudin']},
  alcool:{n:'Alcool en cuisine',w:['vin','biere','cidre','rhum','cognac','calvado']}
};

const SKEYS = Object.keys(SAISON).sort((a,b)=>b.length-a.length);
const MEAT = ['porc','boeuf','volaille','agneau'];
const PROT = ['porc','boeuf','volaille','agneau','poisson','veg'];
const MOIS = ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
const STOP = new Set(['avec','pour','sans','une','des','les','plat','repas','cette','semaine','envie','envies','aime','manger','beaucoup','plus','moins','peu','bien','dans','soir','midi']);
const SYN = {vege:'veg',vegetarien:'veg',vegetarienne:'veg',veggie:'veg',vegan:'vegan',poisson:'poisson',viande:'viande',rapide:'rapide',soupe:'soupe',salade:'salade',four:'four',
  leger:'leger',legere:'leger',gourmand:'gourmand',asiatique:'asiatique',indien:'indien',italien:'italien',mexicain:'mexicain',oriental:'oriental',gratin:'gratin',mijote:'mijote',pate:'pate',poulet:'volaille',boeuf:'boeuf',porc:'porc'};

// Produit de saison concerné par un ingrédient (clé du calendrier) ou null.
export function produit(n){ const k=norm(n); for(const s of SKEYS){ if(k.includes(norm(s))) return s } return null }

export function storeFactor(m){ const k=norm(m); if(!k) return 1; for(const [n,f] of Object.entries(MAGASINS)){ if(k.includes(norm(n))) return f } return 1 }

// Toutes les recettes candidates : la base intégrée + le carnet de l'utilisateur.
let BASE=null;
// Recettes intégrées : base française + recettes du monde traduites (avec photo).
export function baseRecettes(){
  return BASE||(BASE=[...RECETTES.map((r,i)=>({...r,id:'base-'+i,img:PHOTOS[r.titre]||''})),...MONDE.map(r=>({...r,id:'monde-'+r.mid}))]
    .map(r=>({...r,base:true,cout:+(r.c*r.portions).toFixed(2)})));
}
export function pool(userRecipes){
  const base = baseRecettes().map(r=>({...r}));
  const mine = userRecipes.map(r=>({...r,tags:r.tags||[],ing:r.ing||[],etapes:r.etapes||[],cout:+r.cout||2*(+r.portions||2)}));
  const names = new Set(mine.map(r=>norm(r.titre)));
  return [...mine, ...base.filter(r=>!names.has(norm(r.titre)))];
}

function regimeOk(r,p){
  const t=new Set(r.tags.map(norm)), txt=norm(r.titre+' '+r.ing.join(' '));
  const reg=p.regimes||[];
  const meat=MEAT.some(m=>t.has(m)), fish=t.has('poisson')||t.has('fruits-mer');
  if(reg.includes('Vegan')&&!t.has('vegan')) return false;
  if(reg.includes('Végétarien')&&(meat||fish)) return false;
  for(const id of p.exclus||[]){ const x=EXCLUS[id]; if(!x) continue;
    if((x.t||[]).some(tg=>t.has(norm(tg)))||x.w.some(w=>hasWord(txt,w))) return false }
  if(reg.includes('Pescetarien')&&meat) return false;
  if((reg.includes('Sans porc')||reg.includes('Halal'))&&(t.has('porc')||/lardon|jambon|chorizo|saucisse|poitrine|bacon/.test(txt))) return false;
  if(reg.includes('Sans gluten')&&t.has('gluten')) return false;
  if(reg.includes('Sans lactose')&&t.has('lactose')) return false;
  const ev=words(p.eviter);
  if(ev.some(w=>txt.includes(w)||norm(r.tags.join(' ')).includes(w))) return false;
  return true;
}
function words(s){ return norm(s).split(/[ ,;\/]+/).filter(w=>w.length>=3&&!STOP.has(w)).map(w=>SYN[w]||w) }
function wishParse(s){
  const t=norm(s), no=[], yes=[];
  (t.match(/(?:pas de|sans|pas d) ?([a-z0-9-]+)/g)||[]).forEach(m=>no.push(m.replace(/^(pas de|sans|pas d) ?/,'')));
  const rest=t.replace(/(?:pas de|sans|pas d) ?[a-z0-9-]+/g,' ');
  words(rest).forEach(w=>yes.push(w));
  return {yes,no:no.map(w=>SYN[w]||w)};
}
const hay=r=>norm(r.titre+' '+r.tags.join(' ')+' '+r.ing.join(' '));
const protein=r=>PROT.find(p=>r.tags.map(norm).includes(p))||(r.tags.includes('vegan')?'veg':'autre');

function analyse(r,month,stockKeys){
  const inS=[],outS=[],used=[],fresh=[];
  r.ing.forEach(i=>{
    const ids=produitsDe([i]);
    if(ids.size) ids.forEach(id=>{ const x=PROD[id], n=x.n.toLowerCase(); fresh.push(n); if(x.s.length<12) (x.s.includes(month)?inS:outS).push(n) });
    else { const p=produit(i); if(p){ fresh.push(p); (SAISON[p].includes(month)?inS:outS).push(p) } }
    const k=norm(i); stockKeys.forEach(s=>{ if(s.k.length>2&&k.includes(s.k)&&!used.includes(s)) used.push(s) });
  });
  return {inS:[...new Set(inS)],outS:[...new Set(outS)],used,fresh:[...new Set(fresh)],prod:produitsDe(r.ing)};
}
// Bonus selon les fruits et légumes aimés, malus si un produit est introuvable dans le magasin.
function gout(r,p){
  const liked=new Set([...(p.legumes||[]),...(p.fruits||[])]), a=r._a;
  const love=[...a.prod].filter(id=>liked.has(id));
  const miss=p.magasin?[...a.prod].filter(id=>!dispoOk(id,p.magasin)):[];
  return {love,miss,s:Math.min(3,love.length)*2.2-2.5*miss.length};
}

/**
 * Compose les repas des créneaux donnés.
 * ctx: {slots:[{id,i(0=lundi),n}], recipes, profile, pers, stock:[{n,vite}], recent:[titres], wish, month(1-12), magasin}
 */
export function planWeek(ctx){
  const p=ctx.profile, f=storeFactor(p.magasin), month=ctx.month;
  const stockKeys=(ctx.stock||[]).map(s=>({n:s.n,k:norm(s.n),vite:!!s.vite}));
  const recent=new Set((ctx.recent||[]).map(norm));
  const wish=wishParse(ctx.wish||''), aime=words([p.aime,...(p.styles||[])].join(' '));
  const all=pool(ctx.recipes).filter(r=>regimeOk(r,p)&&!wish.no.some(w=>hay(r).includes(w)));
  all.forEach(r=>{ r._a=analyse(r,month,stockKeys); r._h=hay(r); r._p=protein(r); r._g=gout(r,p) });
  const budget=+p.budget||0, perMeal=budget?budget/Math.max(1,(p.midis||[]).length+(p.soirs||[]).length):0;
  const costFor=r=>(+r.cout||0)*f*ctx.pers/(+r.portions||4);
  const chosen=[], usedFresh={}, protCount={}, wishLeft=new Set(wish.yes);

  function score(r,slot,extraEx){
    if(chosen.some(c=>c.r.id===r.id)||extraEx?.has(r.id)) return -1e9;
    const weekend=slot.i>=5, lim=+p.temps||30;
    if(!weekend&&lim<90&&(+r.temps||30)>lim) return -1e9;
    let s=Math.random()*1.5;
    const a=r._a;
    s+=2*a.inS.length-3.5*a.outS.length+r._g.s;
    a.used.forEach(u=>{ s+=u.vite?4.5:2.5 });
    aime.forEach(w=>{ if(r._h.includes(w)) s+=1.8 });
    wishLeft.forEach(w=>{ if(r._h.includes(w)) s+=5 });
    if(recent.has(norm(r.titre))) s-=8;
    if(!r.base) s+=1;
    if(p.niveau==='Débutant'&&(r.etapes||[]).length>4) s-=1;
    if(slot.n==='midi'&&!weekend&&r.tags.includes('emporter')) s+=1.5;
    if(weekend&&(r.tags.includes('gourmand')||r.tags.includes('mijote'))) s+=1;
    if(perMeal){ const ratio=costFor(r)/perMeal; if(ratio>1) s-=5*(ratio-1); else s+=0.8*(1-ratio) }
    const pc=protCount[r._p]||0; s-=pc>=1?2.2*pc:0;
    if((p.regimes||[]).includes('Flexitarien')&&MEAT.includes(r._p)&&chosen.filter(c=>MEAT.includes(c.r._p)).length>=3) s-=6;
    const last=chosen[chosen.length-1]; if(last&&last.r._p===r._p) s-=2;
    const syn=a.fresh.filter(n=>usedFresh[n]&&!['oignon','ail','citron'].includes(n)).length; s+=Math.min(3,syn)*1.2;
    return s;
  }
  function take(slot,r){
    chosen.push({slot,r}); protCount[r._p]=(protCount[r._p]||0)+1;
    r._a.fresh.filter(n=>!['oignon','ail','citron'].includes(n)).forEach(n=>{ usedFresh[n]=(usedFresh[n]||[]).concat(r.titre) });
    wishLeft.forEach(w=>{ if(r._h.includes(w)) wishLeft.delete(w) });
  }
  const best=(slot,ex)=>{ let b=null,bs=-1e8; for(const r of all){ const s=score(r,slot,ex); if(s>bs){bs=s;b=r} } return b };
  ctx.slots.forEach(slot=>{ const r=best(slot); if(r) take(slot,r) });

  // Ajustement au budget : remplace les repas les plus chers tant que le total dépasse.
  if(budget){
    const target=budget*ctx.slots.length/Math.max(1,(p.midis||[]).length+(p.soirs||[]).length);
    for(let k=0;k<6;k++){
      const tot=chosen.reduce((a,c)=>a+costFor(c.r),0); if(tot<=target*1.03) break;
      const ex=[...chosen].sort((a,b)=>costFor(b.r)-costFor(a.r))[0];
      const idx=chosen.indexOf(ex); chosen.splice(idx,1); protCount[ex.r._p]--;
      let b=null,bs=-1e8; for(const r of all){ if(costFor(r)>=costFor(ex.r)*0.8) continue; const s=score(r,ex.slot); if(s>bs){bs=s;b=r} }
      chosen.splice(idx,0,{slot:ex.slot,r:b||ex.r}); protCount[(b||ex.r)._p]=(protCount[(b||ex.r)._p]||0)+1;
    }
  }
  return finish(chosen,ctx,costFor,usedFresh,stockKeys);
}

// Propose un autre repas pour un créneau, différent des repas retenus.
export function swapOne(ctx,creneau,keepTitles,current){
  const slot=ctx.slots.find(s=>s.id===creneau)||{id:creneau,i:0,n:'soir'};
  const r=planWeek({...ctx,slots:[slot],recent:[...(ctx.recent||[]),...keepTitles,current]});
  return r.repas[0]||null;
}

function reasons(r,cost,perMeal){
  const out=[];
  if(r._g?.love.length) out.push('tu aimes : '+r._g.love.slice(0,3).map(id=>PROD[id].n.toLowerCase()).join(', '));
  if(r._a.used.length) out.push('utilise ton frigo : '+r._a.used.map(u=>u.n).join(', '));
  if(r._a.inS.length) out.push('de saison : '+r._a.inS.slice(0,2).join(', '));
  if(perMeal&&cost<perMeal*0.75) out.push('petit prix');
  if((+r.temps||0)<=20) out.push('rapide');
  if(!r.base) out.push('de ton carnet');
  return out.slice(0,2).join(' · ');
}

function finish(chosen,ctx,costFor,usedFresh,stockKeys){
  const p=ctx.profile, perMeal=+p.budget?+p.budget/Math.max(1,(p.midis||[]).length+(p.soirs||[]).length):0;
  const repas=chosen.sort((a,b)=>a.slot.id.localeCompare(b.slot.id)).map(({slot,r})=>({
    creneau:slot.id,id:r.base?'':r.id,titre:r.titre,temps:+r.temps||'',portions:+r.portions||4,
    cout:+(((+r.cout||0)*storeFactor(p.magasin))).toFixed(2),pourquoi:reasons(r,costFor(r),perMeal),
    tags:(r.tags||[]).filter(t=>!['lactose','gluten','oeuf','lactose-free','sans-cuisson'].includes(t)).slice(0,4),
    ing:r.ing,etapes:r.etapes||[],frigo:r._a.used.map(u=>u.n),img:r.img||''
  }));
  const total=chosen.reduce((a,c)=>a+costFor(c.r),0);
  const nFr=repas.filter(x=>x.frigo.length).length, veg=chosen.filter(c=>c.r._p==='veg').length;
  const mo=MOIS[(ctx.month||1)-1];
  let resume=`${repas.length} repas de saison pour ${mo}`;
  if(veg) resume+=`, dont ${veg} végétarien${veg>1?'s':''}`;
  if(nFr) resume+=`, ${nFr} utilisent ton frigo`;
  resume+='.';
  const astuces=[];
  Object.entries(usedFresh).filter(([,t])=>t.length>1).slice(0,2).forEach(([pr,t])=>astuces.push(`Achète ${pr} une seule fois : il sert dans ${[...new Set(t)].slice(0,3).join(' et ')}.`));
  const batch=chosen.find(c=>c.r.tags.includes('batch'));
  if(batch) astuces.push(`${batch.r.titre} se prépare facilement en double : congèle le reste pour un soir pressé.`);
  const vite=stockKeys.filter(s=>s.vite&&!chosen.some(c=>c.r._a.used.includes(s)));
  if(vite.length) astuces.push(`À finir vite et pas encore utilisé : ${vite.map(s=>s.n).join(', ')}. Ajoute-le en accompagnement ou demande une idée dans l'onglet Frigo.`);
  return {resume,astuces:astuces.slice(0,3),repas,total:+total.toFixed(2),source:'moteur'};
}

// Idées de recettes à partir du frigo (sans IA) : les recettes qui utilisent le plus de produits.
export function fridgeIdeas(ctx,envies){
  const stockKeys=(ctx.stock||[]).map(s=>({n:s.n,k:norm(s.n),vite:!!s.vite}));
  const want=(envies||[]).map(e=>SYN[norm(e)]||norm(e));
  return pool(ctx.recipes).filter(r=>regimeOk(r,ctx.profile)).map(r=>{
    const a=analyse(r,ctx.month,stockKeys), h=hay(r);
    let s=a.used.reduce((x,u)=>x+(u.vite?3:2),0)+a.inS.length*0.5-a.outS.length+Math.random()*0.5;
    want.forEach(w=>{ if(h.includes(w)||(w==='sans four'&&!r.tags.includes('four'))) s+=1.5 });
    return {r,s,a};
  }).filter(x=>x.a.used.length).sort((a,b)=>b.s-a.s).slice(0,3).map(({r,a})=>({
    titre:r.titre,temps:+r.temps||'',portions:+r.portions||4,tags:(r.tags||[]).slice(0,3),ing:r.ing,etapes:r.etapes||[],cout:+r.cout||0,
    pourquoi:'utilise '+a.used.map(u=>u.n).join(', '),id:r.base?'':r.id
  }));
}

// Idées de recettes de la base selon les goûts, la saison et le magasin (onglet Recettes).
export function pourToi(ctx,n=6){
  const p=ctx.profile, mine=new Set((ctx.recipes||[]).map(r=>norm(r.titre)));
  return pool([]).filter(r=>!mine.has(norm(r.titre))&&regimeOk(r,p)).map(r=>{
    r._a=analyse(r,ctx.month,[]); r._g=gout(r,p);
    const s=r._g.s+1.2*r._a.inS.length-2*r._a.outS.length+Math.random()*0.8;
    return {r,s};
  }).sort((a,b)=>b.s-a.s).slice(0,n).map(({r})=>carte(r,{pourquoi:reasons(r,0,0)}));
}
// Fruits aimés, de saison et vendus dans le magasin (onglet Courses).
export function fruitsDuMoment(p,month){
  return (p.fruits||[]).map(id=>PROD[id]).filter(x=>x&&x.s.includes(month)&&dispoOk(x.id,p.magasin));
}
// ---------- Onglet Idées ----------
const PLACARD=/\b(sel|poivre|huile|eau|sucre|farine|cumin|paprika|curry|cannelle|muscade|origan|thym|laurier|herbe|epice|vinaigre|bouillon|moutarde|sauce soja|piment en poudre|levure|fecule|maizena|bicarbonate|ras el hanout|garam masala|quatre-epice|clou de girofle|badiane|cardamome|coriandre moulue|curcuma|gingembre en poudre)\b/;
const carte=(r,extra)=>({id:r.id,titre:r.titre,temps:+r.temps||'',portions:+r.portions||4,cout:+r.cout||0,img:r.img||'',base:!!r.base,
  tags:(r.tags||[]).filter(t=>!['lactose','gluten','oeuf','lactose-free','sans-cuisson'].includes(t)).slice(0,4),ing:r.ing||[],etapes:r.etapes||[],
  prod:[...(r._a?.prod||produitsDe(r.ing))],...extra});
const skeys=stock=>(stock||[]).map(s=>({n:s.n,k:norm(s.n),vite:!!s.vite}));
const PETITS=['oignon','ail','citron'];

// Plats qui complètent la semaine : réutilisent les produits frais déjà achetés, varient les protéines.
export function pourMaSemaine(ctx,n=8){
  const p=ctx.profile, planned=ctx.planned||[], fresh=new Map();
  planned.forEach(r=>produitsDe(r.ing).forEach(id=>{ if(!PETITS.includes(id)){ if(!fresh.has(id)) fresh.set(id,new Set()); fresh.get(id).add(r.titre) } }));
  const titles=new Set(planned.map(r=>norm(r.titre))), prot={};
  planned.forEach(r=>{ const k=protein({tags:r.tags||[]}); prot[k]=(prot[k]||0)+1 });
  const sk=skeys(ctx.stock);
  return pool(ctx.recipes).filter(r=>!titles.has(norm(r.titre))&&regimeOk(r,p)).map(r=>{
    r._a=analyse(r,ctx.month,sk); r._g=gout(r,p);
    const share=[...r._a.prod].filter(id=>fresh.has(id));
    const s=r._g.s+1.8*Math.min(3,share.length)+r._a.inS.length-2*r._a.outS.length-1.4*(prot[protein(r)]||0)+2*r._a.used.length+(r.img?0.6:0)+Math.random()*1.2;
    return {r,s,share};
  }).sort((a,b)=>b.s-a.s).slice(0,n).map(({r,share})=>carte(r,{pourquoi:share.length?'réutilise '+share.map(id=>PROD[id].n.toLowerCase()).slice(0,3).join(', ')+' déjà prévu'+(share.length>1?'s':'')+' cette semaine':reasons(r,0,0)}));
}

// Plats faisables avec ce que l'on a (frigo, courses) : ce qu'on a, ce qui manque.
export function avecCeQueJai(ctx,n=12){
  const p=ctx.profile, seen=new Set(), have=[];
  (ctx.have||[]).forEach(n=>{ const k=norm(n); if(k.length>2&&!seen.has(k)){ seen.add(k); have.push({k,n:String(n).trim().toLowerCase()}) } });
  if(!have.length) return [];
  return pool(ctx.recipes).filter(r=>regimeOk(r,p)).map(r=>{
    const got=new Set(), miss=[];
    r.ing.forEach(line=>{ const k=norm(line), h=have.find(x=>hasWord(k,x.k));
      if(h) got.add(h.n); else if(!PLACARD.test(k)) miss.push(line) });
    r._a=analyse(r,ctx.month,[]); r._g=gout(r,p);
    const s=3*got.size-0.9*miss.length+0.5*r._g.s+(r.img?0.3:0)+Math.random()*0.5;
    return {r,s,got,miss};
  }).filter(x=>x.got.size).sort((a,b)=>b.s-a.s).slice(0,n).map(({r,got,miss})=>carte(r,{
    pourquoi:'tu as : '+[...got].slice(0,4).join(', '),manque:miss.map(l=>l.replace(/^[0-9 ,.\/½¼]+((g|kg|cl|ml|l)\b|c\. à s\.|c\. à c\.|(boîtes?|bottes?|tranches?|gousses?|brins?|pincées?|bouquets?|sachets?|pots?|feuilles?)\b)?\s*(de |d'|d’)?/i,'')).slice(0,6)}));
}

// Recherche dans toutes les recettes, avec filtres (étiquettes).
export function explorer(ctx,q,filtres,n=24){
  const p=ctx.profile, k=norm(q||''), f=(filtres||[]).map(norm);
  return pool(ctx.recipes).filter(r=>regimeOk(r,p)).filter(r=>{
    if(k&&!norm(r.titre+' '+r.ing.join(' ')+' '+r.tags.join(' ')).includes(k)) return false;
    const t=r.tags.map(norm);
    return f.every(x=>x==='monde'?r.monde:x==='rapide'?(+r.temps||99)<=25:x==='francai'?(t.includes(x)||String(r.id).startsWith('base-')):t.includes(x));
  }).map(r=>{ r._a=analyse(r,ctx.month,[]); r._g=gout(r,p); return {r,s:r._g.s+r._a.inS.length-1.5*r._a.outS.length+(r.img?1:0)+Math.random()*0.6} })
    .sort((a,b)=>b.s-a.s).slice(0,n).map(({r})=>carte(r,{pourquoi:reasons(r,0,0)}));
}
export const nbRecettes=()=>baseRecettes().length;