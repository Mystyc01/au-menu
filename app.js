// Au menu — application autonome (PWA). Interface, actions et branchements.
import { createStore, COLS } from './sync.js';
import { planWeek, swapOne, fridgeIdeas, storeFactor, pourToi, fruitsDuMoment, produitsDispo, magasinInfo, EXCLUS, PROD, pourMaSemaine, avecCeQueJai, explorer, nbRecettes, baseRecettes } from './engine.js';
import { RECETTES, MAG_LISTE, GAMMES } from './data.js';
import { MODELES, aiCfg, setAiCfg, aiReady, askJSON, aiError, SCHEMA_SEMAINE, SCHEMA_REPAS, SCHEMA_RECETTES, SCHEMA_RECETTE } from './ai.js';

const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const TABS=['semaine','idees','frigo','courses','recettes','profil'];
const JOURS=['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'];
const JL=['lundi','mardi','mercredi','jeudi','vendredi','samedi','dimanche'];
const MOIS=['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
const MOISL=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
const ENVIES=['Rapide','Végétarien','Léger','Économique','Gourmand','Sans four'];
const REGIMES=['Végétarien','Flexitarien','Pescetarien','Sans porc','Halal','Sans gluten','Sans lactose'];
const NIVEAUX=['Débutant','À l\'aise','Passionné'];
const DEF={prenom:'',magasin:'',budget:'',midis:[5,6],soirs:[0,1,2,3,4,5,6],temps:30,regimes:[],aime:'',eviter:'',niveau:'À l\'aise',restes:false,
  legumes:[],fruits:[],exclus:[],styles:[],onboarded:0};
const S={recipes:{},plan:{},shop:{},prefs:{},stock:{},tab:'semaine',wk:0,q:'',pq:'',envies:[],ideas:null,ideaErr:'',busy:false,
  gen:null,genErr:'',one:null,slot:null,view:null,cook:null,timer:null,install:null,
  auth:{m:'login',err:'',msg:'',busy:false,email:''},ob:null,fy:null,
  id:{m:'semaine',q:'',f:[],n:24,list:null,key:'',seed:0,extra:[],open:null}};
let undoItem=null,toastT=0,wake=null,audio=null,profT=0,ctl=null;
const store=createStore(()=>render());
const refresh=()=>COLS.forEach(c=>S[c]=store.get(c));

/* ---------- dates ---------- */
const key=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const monday=off=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7)+7*off);return d};
const week=off=>{const m=monday(off);return [...Array(7)].map((_,i)=>{const d=new Date(m);d.setDate(m.getDate()+i);return d})};
const fdate=d=>d.getDate()+' '+MOIS[d.getMonth()];
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const slotLab=c=>{const[k,n]=c.split('|'),d=new Date(k+'T12:00');return JOURS[(d.getDay()+6)%7]+' '+d.getDate()+' · '+(n==='midi'?'midi':'soir')};
const eur=v=>(Math.round(v*10)/10).toLocaleString('fr-FR',{maximumFractionDigits:1})+' €';
const ago=t=>{if(!t)return'jamais';const s=Math.round((Date.now()-t)/1000);return s<60?'à l\'instant':s<3600?'il y a '+Math.round(s/60)+' min':new Date(t).toLocaleString('fr-FR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})};

/* ---------- ingrédients ---------- */
const UNITS='kg|g|mg|dl|cl|ml|l|c\\.? ?à ?s\\.?|c\\.? ?à ?c\\.?|cs|cc|pincées?|tranches?|gousses?|boîtes?|sachets?|brins?|feuilles?|pots?|verres?|bottes?|filets?|pavés?|bocaux|bocal|doses?';
const RE=new RegExp("^\\s*(\\d+(?:[.,]\\d+)?(?:\\s*/\\s*\\d+)?)\\s*("+UNITS+")?\\.?\\s+(?:de\\s+|d'|d’)?(.+)$",'i');
function parse(line){
  const m=String(line).match(RE);
  if(!m)return{q:null,u:'',n:String(line).trim()};
  let [a,b]=m[1].replace(',','.').split('/');let q=+a;if(b)q=q/+b;
  let u=(m[2]||'').toLowerCase().replace(/\s|\./g,'');
  if(u==='kg'){q*=1000;u='g'}else if(u==='mg'){q/=1000;u='g'}
  else if(u==='l'){q*=1000;u='ml'}else if(u==='cl'){q*=10;u='ml'}else if(u==='dl'){q*=100;u='ml'}
  else if(/^càs|^cs$/.test(u))u='c. à s.';else if(/^càc|^cc$/.test(u))u='c. à c.';
  else if(u==='bocaux')u='bocal';else u=u.replace(/s$/,'');
  return{q,u,n:m[3].trim()};
}
const num=q=>{const r=q>=100?Math.round(q/5)*5:q>=10?Math.round(q):Math.round(q*4)/4;return String(r).replace('.',',')};
function fq(q,u){
  if(q==null)return'';
  if(u==='g'&&q>=1000)return num(q/1000)+' kg';
  if(u==='ml'&&q>=1000)return num(q/1000)+' l';
  if(u==='ml'&&q>=50)return num(q/10)+' cl';
  return num(q)+(u?' '+(q>1&&u==='bocal'?'bocaux':u+(q>1&&!/[.]$|^g$|^ml$/.test(u)?'s':'')):'');
}
// Pour les courses : on n'achète pas une demi-carotte ou une demi-boîte.
const fqShop=(q,u)=>q==null?'':fq(/^(g|ml|c\. à s\.|c\. à c\.)$/.test(u)?q:Math.max(1,Math.ceil(q-0.05)),u);
const nkey=n=>String(n).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\(.*?\)/g,'').replace(/s\b/g,'').replace(/\s+/g,' ').trim();
const inStock=n=>{const k=nkey(n);return Object.values(S.stock).some(s=>{const sk=nkey(s.n);return sk.length>2&&(sk===k||k.includes(sk)||sk.includes(k))})};

/* ---------- utilitaires ---------- */
const pers=()=>S.prefs.main?.pers||2;
const prof=()=>({...DEF,...(S.prefs.profil||{})});
const names=ids=>(ids||[]).map(id=>PROD[id]?.n).filter(Boolean).join(', ');
const recs=()=>Object.entries(S.recipes).map(([id,r])=>({id,...r})).sort((a,b)=>String(a.titre).localeCompare(String(b.titre),'fr'));
const stockL=()=>Object.entries(S.stock).map(([id,v])=>({id,...v})).sort((a,b)=>(!!b.vite-!!a.vite)||String(a.n).localeCompare(String(b.n),'fr'));
const label=v=>!v?null:v.r?(S.recipes[v.r]?.titre||'Recette supprimée'):v.t;
const propId=()=>'prop-'+key(monday(S.wk));
function toast(t,undo){$('#toast-t').textContent=t;$('#toast-b').hidden=!undo;$('#toast').hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>$('#toast').hidden=true,5000)}
function openSheet(html,full){const s=$('#sheet-in');s.className='sh'+(full?' full':'');s.innerHTML=html;$('#sheet').hidden=false;s.scrollTop=0}
function closeSheet(){$('#sheet').hidden=true;S.slot=null;S.view=null;if(S.cook){S.cook=null;try{wake?.release()}catch{}wake=null}}
const sheetHead=t=>`<div class="shh"><h2>${t}</h2><button class="ico" data-act="close" aria-label="Fermer">×</button></div>`;
const lines=s=>String(s||'').split('\n').map(x=>x.trim()).filter(Boolean);
const arr=(a,n=40)=>Array.isArray(a)?a.filter(x=>x!=null&&x!=='').map(String).slice(0,n):[];

/* ---------- créneaux à prévoir ---------- */
function wanted(off){
  const p=prof(),now=new Date(),tk=key(now),h=now.getHours(),out=[];
  week(off).forEach((d,i)=>{const k=key(d);if(k<tk)return;
    ['midi','soir'].forEach(n=>{
      if(!(n==='midi'?p.midis:p.soirs).includes(i))return;
      if(k===tk&&(n==='midi'?h>=13:h>=20))return;
      if(S.plan[k]?.[n])return;
      out.push({id:k+'|'+n,k,n,i,d});
    })});
  return out;
}
const totalWanted=()=>{const p=prof();return p.midis.length+p.soirs.length||1};
function recentTitles(){const since=new Date();since.setDate(since.getDate()-14);
  return [...new Set(Object.entries(S.plan).filter(([k])=>k>=key(since)).flatMap(([,v])=>[label(v.midi),label(v.soir)]).filter(Boolean))]}
const engineCtx=(slots,wish)=>({slots,recipes:recs(),profile:prof(),pers:pers(),stock:stockL(),recent:recentTitles(),wish,month:(slots[0]?.d||monday(S.wk)).getMonth()+1});

/* ---------- contexte pour Claude ---------- */
function context(slots){
  const p=prof(),d0=slots[0]?.d||monday(S.wk),mo=MOISL[d0.getMonth()];
  const bud=+p.budget?Math.round(+p.budget*slots.length/totalWanted()):0;
  const st=stockL().map(s=>s.n+(s.q?' ('+s.q+')':'')+(s.vite?' [à finir vite]':''));
  const carnet=recs().slice(0,60).map(r=>r.id+' : '+r.titre);
  return `Foyer en France, ${pers()} personne${pers()>1?'s':''}. Niveau en cuisine : ${p.niveau}.
Période : semaine du ${fdate(monday(S.wk))}, en ${mo}. Privilégie les fruits, légumes et produits de saison en France en ${mo}.
Magasin habituel : ${p.magasin||'supermarché classique'}. Choisis des produits disponibles dans ce magasin et estime les prix à son niveau.
${bud?`Budget pour ces repas : environ ${bud} € au total (budget hebdomadaire de ${p.budget} €). Reste dessous.`:'Pas de budget précis : reste raisonnable.'}
Régime : ${p.regimes.join(', ')||'aucun'}. J'aime : ${[...p.styles,p.aime].filter(Boolean).join(', ')||'non précisé'}. À éviter / allergies : ${[...p.exclus.map(id=>EXCLUS[id]?.n),p.eviter].filter(Boolean).join(', ')||'rien'}.
Légumes que j'aime (à privilégier) : ${names(p.legumes)||'non précisé'}. Fruits que j'aime : ${names(p.fruits)||'non précisé'}.
Temps de préparation : ${p.temps<90?'maximum '+p.temps+' min en semaine, plus long possible le week-end':'pas de limite'}.${p.restes?'\nCuisiner en plus certains soirs pour emporter les restes le lendemain midi est bienvenu.':''}
Frigo et placard (à utiliser en priorité, surtout « à finir vite ») : ${st.join(' ; ')||'rien de noté'}.
Déjà mangé ces 2 dernières semaines (ne pas répéter) : ${recentTitles().join(' ; ')||'rien'}.
Mon carnet de recettes (tu peux en reprendre une avec son id) : ${carnet.join(' ; ')||'vide'}.`;
}
const FORMAT=`Chaque ingrédient commence par sa quantité pour le nombre de portions (ex. "200 g de farine", "1 c. à s. d'huile", "2 oignons"). Sel, poivre, huile et épices courantes sont supposés disponibles. Étapes courtes (5 au plus), avec la durée en minutes de chaque cuisson. "cout" = prix estimé en euros des ingrédients à acheter pour la recette entière. "frigo" = produits de mon frigo utilisés. Si tu reprends une recette de mon carnet, mets son id, sinon id vide.`;
const cleanMeal=(x,ok)=>{
  if(!x||!ok.has(String(x.creneau)))return null;
  const ex=x.id&&S.recipes[x.id];
  if(!ex&&!(x.titre&&Array.isArray(x.ing)&&x.ing.length))return null;
  return{creneau:String(x.creneau),id:ex?String(x.id):'',titre:String(x.titre||ex.titre),temps:+x.temps||+ex?.temps||'',portions:+x.portions||+ex?.portions||pers(),
    cout:+x.cout||+ex?.cout||0,pourquoi:String(x.pourquoi||''),tags:arr(x.tags,4),ing:ex&&!arr(x.ing).length?ex.ing:arr(x.ing),etapes:ex&&!arr(x.etapes).length?ex.etapes:arr(x.etapes,8),frigo:arr(x.frigo,8)};
};

/* ---------- en-tête ---------- */
function syncLabel(){
  const s=store.status;
  if(!store.configured())return['',false];
  return({local:['',false],deconnecte:['non connecté',true],sync:['synchro…',false],ok:['synchronisé',false],erreur:['synchro à vérifier',true],horsligne:['hors connexion',true]})[s.status]||['',false];
}
function renderHead(){
  const t=new Date(),p=S.plan[key(t)]||{};
  $('#hdate').textContent=['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'][t.getDay()]+' '+fdate(t);
  const b=(k,n)=>{const v=p[k],l=label(v),ok=v?.r&&S.recipes[v.r];return `<button data-act="${ok?'rec':'tab'}" data-v="${ok?esc(v.r):'semaine'}"><b>${n}</b>${l?esc(l):'rien de prévu'}</button>`};
  $('#today').innerHTML=b('midi','Midi')+b('soir','Soir');
  const [t2,w]=syncLabel(),e=$('#sync');e.className=w?'warn':'';e.innerHTML=t2?'· <i></i>'+t2:'';
  document.querySelectorAll('nav.tabs button').forEach(x=>x.setAttribute('aria-current',x.dataset.v===S.tab?'page':'false'));
}

/* ---------- semaine ---------- */
function planCard(){
  const prop=S.prefs[propId()],slots=wanted(S.wk),p=prof();
  if(S.gen)return `<div class="plan"><h3>Claude compose tes menus…</h3><div class="gen"><span class="spin"></span><span id="gen-n">${S.gen.n?S.gen.n+' repas sur '+S.gen.t+' prêts':'Réflexion en cours (30 s à 1 min)'}</span></div><button class="btn sm ghost" data-act="stop">Arrêter</button></div>`;
  if(prop){
    const total=prop.repas.reduce((a,x)=>a+(+x.cout||0)*pers()/(+x.portions||pers()),0),bud=+p.budget?+p.budget*prop.repas.length/totalWanted():0;
    return `<div class="plan"><h3>Proposition${prop.source==='ia'?'<span class="ai-tag">Claude</span>':''}</h3>${prop.resume?`<p style="margin:0 0 8px">${esc(prop.resume)}</p>`:''}
    ${total?`<div class="meta"><b style="color:var(--ink)">≈ ${eur(total)}</b>${bud?' pour un budget de '+eur(bud):''}${p.magasin?' chez '+esc(p.magasin):''}</div>${bud?`<div class="bud"><i class="${total>bud?'over':''}" style="width:${Math.min(100,total/bud*100)}%"></i></div>`:''}`:''}
    ${prop.repas.map((x,i)=>`<div class="pm${x.img?' wi':''}">${x.img?photo(x,'small','pmi'):''}<div><small>${esc(slotLab(x.creneau))}</small><b>${esc(x.titre)}</b>
      <div class="why">${x.temps?esc(x.temps)+' min':''}${x.cout?' · ≈ '+eur(+x.cout*pers()/(+x.portions||pers())):''}${x.pourquoi?' · '+esc(x.pourquoi):''}</div>
      ${x.frigo.length?`<div class="tags">${x.frigo.map(f=>`<span class="tag c">${esc(f)}</span>`).join('')}</div>`:''}</div>
      <div class="acts">${S.one===i?'<span class="spin" style="margin:12px"></span>':`<button data-act="pview" data-v="${i}">Voir</button><button data-act="pswap" data-v="${i}">Changer</button><button data-act="pdel" data-v="${i}" aria-label="Retirer ce repas">×</button>`}</div></div>`).join('')}
    ${(prop.astuces||[]).length?`<details><summary>Astuces de la semaine</summary><ul>${prop.astuces.map(a=>`<li>${esc(a)}</li>`).join('')}</ul></details>`:''}
    ${S.genErr?`<div class="note" style="margin-top:10px">${esc(S.genErr)}</div>`:''}
    <div class="row" style="margin-top:14px"><button class="btn" data-act="pok" style="flex:2 1 160px" ${prop.repas.length?'':'disabled'}>Valider ces ${prop.repas.length} repas</button><button class="btn ghost" data-act="predo" style="flex:1 1 120px">Tout refaire</button></div></div>`;
  }
  if(!slots.length)return '';
  const st=stockL(),vite=st.filter(s=>s.vite).length;
  const crit=[pers()+' pers.',p.magasin,+p.budget?p.budget+' € / sem.':'',MOISL[slots[0].d.getMonth()],st.length?st.length+' produit'+(st.length>1?'s':'')+' au frigo'+(vite?' dont '+vite+' à finir':''):'',...p.regimes].filter(Boolean);
  return `<div class="plan"><h3>${slots.length} repas à prévoir</h3>
   <p class="meta" style="margin:0">L'appli compose tes menus avec tes goûts, les produits de saison, ce qu'il te reste et ton budget.</p>
   <div class="crit">${crit.map(c=>`<span>${esc(c)}</span>`).join('')}</div>
   ${!p.magasin&&!+p.budget?'<p class="hint" style="margin:4px 0 0">Renseigne ton magasin et ton budget dans <button class="pill" data-act="tab" data-v="profil">Profil</button> pour des menus plus justes.</p>':''}
   <label class="l" for="wish">Des envies cette semaine ?</label>
   <input class="f" id="wish" placeholder="ex. poisson, soupe, pas de pâtes" autocomplete="off">
   ${S.genErr?`<div class="note" style="margin-top:10px">${esc(S.genErr)}</div>`:''}
   <div class="seg" style="margin-top:14px"><button class="btn" data-act="gen">Proposer mes menus</button>${aiReady()?'<button class="btn alt" data-act="genai">Demander à Claude</button>':''}</div>
   ${aiReady()?'':'<p class="hint">Proposition instantanée, sans connexion. Pour des menus plus créatifs, active l\'IA Claude dans Profil.</p>'}</div>`;
}
function vSemaine(){
  const days=week(S.wk),tk=key(new Date()),dow=new Date().getDay();
  const rows=days.map((d,i)=>{const k=key(d),p=S.plan[k]||{};
    const sl=n=>{const v=p[n],l=label(v);return `<button class="slot${v?' on':''}${v?.t?' free':''}" data-act="slot" data-v="${k}|${n}"><small>${n==='midi'?'Midi':'Soir'}</small><span>${l?esc(l):'+ Ajouter'}</span></button>`};
    return `<div class="day${k===tk?' now':''}"><div class="dn"><b>${JOURS[i]}</b><span>${d.getDate()}</span></div><div class="slots">${sl('midi')}${sl('soir')}</div></div>`}).join('');
  const n=days.reduce((a,d)=>{const p=S.plan[key(d)]||{};return a+(p.midi?1:0)+(p.soir?1:0)},0);
  return `<div class="bar"><button class="ico" data-act="wk" data-v="-1" aria-label="Semaine précédente">‹</button>
    <h2 style="text-align:center">${S.wk===0?'Cette semaine':S.wk===1?'Semaine prochaine':'Semaine du '+fdate(days[0])}</h2>
    <button class="ico" data-act="wk" data-v="1" aria-label="Semaine suivante">›</button></div>
  ${S.wk===0&&[5,6,0].includes(dow)&&!S.gen?'<p style="margin:-4px 0 14px"><button class="btn sm alt wide" data-act="wk" data-v="1">Préparer la semaine prochaine ›</button></p>':''}
  ${planCard()}
  <div class="bar" style="margin-top:4px"><span class="step"><button data-act="pers" data-v="-1" aria-label="Une personne de moins">−</button><b>${pers()} pers.</b><button data-act="pers" data-v="1" aria-label="Une personne de plus">+</button></span>
    <span class="meta" style="flex:1">${n}/14 repas prévus</span>${n?'<button class="btn sm alt" data-act="tab" data-v="courses">Courses</button>':''}</div>
  ${rows}`;
}

/* ---------- idées ---------- */
const imgUrl=(x,size)=>!x?.img?'':/themealdb\.com/.test(x.img)?x.img+'/'+size:x.img;
const photo=(x,size,cls)=>{const u=imgUrl(x,size);const pr=(x.prod||[]).map(id=>PROD[id]).find(p=>p&&!['oignon','ail','citron'].includes(p.id));
  return u?`<img class="${cls}" src="${esc(u)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'${cls} ph',textContent:'🍲'}))">`
   :`<div class="${cls} ph">${pr?(pr.e||'🍲'):'🍲'}</div>`};
const ID_MODES=[['semaine','Pour ma semaine'],['jai','Avec ce que j\'ai'],['explorer','Explorer']];
const ID_FILTRES=[['veg','Végétarien'],['poisson','Poisson'],['volaille','Volaille'],['rapide','Rapide'],['soupe','Soupes'],['monde','Du monde'],['asiatique','Asiatique'],['indien','Indien'],['italien','Italien'],['oriental','Oriental'],['mexicain','Mexicain'],['francais','Français']];
function plannedRecipes(){
  return week(S.wk).flatMap(d=>{const p=S.plan[key(d)]||{};return ['midi','soir'].map(n=>p[n]?.r&&S.recipes[p[n].r]).filter(Boolean)});
}
function haveList(){
  const ck=new Set(S.prefs[chkId()]?.k||[]),out=Object.values(S.stock).map(s=>s.n);
  Object.values(S.shop).forEach(s=>out.push(s.n));
  shopping().list.filter(x=>ck.has(x.id)).forEach(x=>out.push(x.n));
  (S.id.extra||[]).forEach(x=>out.push(x));
  return [...new Set(out.map(s=>String(s).trim()).filter(Boolean))];
}
function ideaList(){
  const I=S.id,k=[I.m,I.q,I.f.join(','),S.wk,I.seed,(I.extra||[]).join(',')].join('|');
  if(I.key===k&&I.list)return I.list;
  const ctx={recipes:recs(),profile:prof(),month:monday(S.wk).getMonth()+1,stock:stockL()};
  I.list=I.m==='semaine'?(plannedRecipes().length?pourMaSemaine({...ctx,planned:plannedRecipes()},8):pourToi(ctx,8))
    :I.m==='jai'?avecCeQueJai({...ctx,have:haveList()},12):explorer(ctx,I.q,I.f,I.n);
  I.key=k;return I.list;
}
const inCarnet=x=>recs().some(r=>nkey(r.titre)===nkey(x.titre));
function ideaCard(x,i){
  return `<div class="ic">${photo(x,'small','icp')}<div class="icb">
   <h3><button class="lk" data-act="idview" data-v="${i}">${esc(x.titre)}</button></h3>
   <div class="meta">${x.temps?esc(x.temps)+' min':''}${x.cout?' · ≈ '+eur(+x.cout*pers()/(+x.portions||4)):''}${x.pourquoi?' · '+esc(x.pourquoi):''}</div>
   ${x.manque?(x.manque.length?`<div class="mq">Il te manque : ${esc(x.manque.join(', '))}</div>`:'<div class="mq ok">Tu as tout ce qu\'il faut</div>'):''}
   <div class="ica"><button class="btn sm alt" data-act="idview" data-v="${i}">Voir</button><button class="btn sm" data-act="idplan" data-v="${i}">Planifier</button>
   <button class="btn sm ghost" data-act="idadd" data-v="${i}" ${inCarnet(x)?'disabled':''}>${inCarnet(x)?'Dans le carnet':'+ Carnet'}</button></div></div></div>`;
}
function vIdees(){
  const I=S.id,l=ideaList(),pl=plannedRecipes(),have=I.m==='jai'?haveList():[];
  const head=`<div class="bar"><h2>Idées de plats</h2></div>
   <div class="segt" role="tablist">${ID_MODES.map(([v,t])=>`<button role="tab" data-act="idmode" data-v="${v}" aria-selected="${I.m===v}">${t}</button>`).join('')}</div>`;
  let intro='';
  if(I.m==='semaine')intro=`<p class="meta">${pl.length?`D'après les ${pl.length} repas prévus ${S.wk===0?'cette semaine':S.wk===1?'la semaine prochaine':'cette semaine-là'} : des plats qui réutilisent les mêmes produits frais (moins de gaspillage), avec d'autres protéines, selon tes goûts et la saison.`:`Aucun repas prévu ${S.wk===0?'cette semaine':'cette semaine-là'} : voici des idées selon tes goûts, la saison et ton magasin.`}</p>
    <div class="row" style="margin-bottom:12px"><button class="btn sm ghost" data-act="wk" data-v="-1" aria-label="Semaine précédente">‹</button><span class="meta" style="align-self:center">${S.wk===0?'Cette semaine':S.wk===1?'Semaine prochaine':'Semaine du '+fdate(monday(S.wk))}</span><button class="btn sm ghost" data-act="wk" data-v="1" aria-label="Semaine suivante">›</button></div>`;
  if(I.m==='jai')intro=`<p class="meta">Des plats avec ce que tu as déjà : ton frigo, ta liste de courses et les articles cochés.</p>
    <div class="chips" style="margin-bottom:8px">${have.slice(0,30).map(h=>S.id.extra.includes(h)?`<button class="chip sm" data-act="idxtra" data-v="${esc(h)}" aria-label="Retirer ${esc(h)}">${esc(h)} ×</button>`:`<span class="chip sm">${esc(h)}</span>`).join('')||'<span class="meta">Rien pour l\'instant : ajoute des produits ci-dessous, dans Frigo ou dans Courses.</span>'}</div>
    <form class="row" id="have-f" style="margin-bottom:12px"><input class="f" id="have-in" placeholder="Ajouter un produit (ex. courgette, riz)" autocomplete="off"><button class="btn">Ajouter</button></form>`;
  if(I.m==='explorer')intro=`<input class="f" id="idq" type="search" autocomplete="off" placeholder="Un plat, un ingrédient, une cuisine…" value="${esc(I.q)}" aria-label="Chercher une recette">
    <div class="chips" style="margin:10px 0 12px">${ID_FILTRES.map(([v,t])=>`<button class="chip sm" data-act="idf" data-v="${v}" aria-pressed="${I.f.includes(v)}">${t}</button>`).join('')}</div>`;
  const body=l.length?`<div class="icg">${l.map(ideaCard).join('')}</div>`
    :`<div class="note">${I.m==='jai'?'Aucun plat ne correspond encore : ajoute quelques produits que tu as.':'Aucune recette ne correspond : retire un filtre ou change ta recherche.'}</div>`;
  const more=I.m==='explorer'?(l.length>=I.n?'<p><button class="btn alt wide" data-act="idmore">Voir plus de recettes</button></p>':'')
    :l.length?'<p><button class="btn alt wide" data-act="idre">Autres idées</button></p>':'';
  return head+intro+`<div id="idlist">${body}${more}</div><p class="hint">${nbRecettes()} recettes intégrées, dont les recettes du monde traduites en français. Photos : TheMealDB.</p>`;
}
function showIdea(i){
  const x=S.id.list?.[+i];if(!x)return;const k=pers()/(+x.portions||4);S.id.open=+i;
  openSheet(`${photo(x,'medium','shimg')}`+sheetHead(esc(x.titre))+`<div class="meta">${x.temps?esc(x.temps)+' min':''}${x.cout?' · ≈ '+eur(+x.cout*k):''} · pour ${pers()} pers.</div>
   ${x.tags.length?`<div class="tags">${x.tags.map(t=>`<span class="tag">${esc(t)}</span>`).join('')}</div>`:''}
   ${x.pourquoi?`<p class="meta">${esc(x.pourquoi)}</p>`:''}
   <div class="row" style="margin:14px 0"><button class="btn" data-act="idplan" data-v="${i}" style="flex:1">Planifier</button><button class="btn alt" data-act="idadd" data-v="${i}" style="flex:1" ${inCarnet(x)?'disabled':''}>${inCarnet(x)?'Dans le carnet':'Ajouter au carnet'}</button></div>
   <h3 style="font-size:22px">Ingrédients</h3>${ingList(x.ing,k)}
   <h3 style="font-size:22px;margin-top:14px">Préparation</h3><ol class="st">${x.etapes.map(l=>`<li>${esc(l)}</li>`).join('')}</ol>`);
}
// Ajoute une idée au carnet (ou retrouve la recette déjà présente) et renvoie son identifiant.
function toCarnet(x){
  const ex=recs().find(r=>nkey(r.titre)===nkey(x.titre));if(ex)return ex.id;
  const id=uid();store.set('recipes',id,{titre:x.titre,temps:x.temps,portions:x.portions,cout:x.cout,tags:x.tags,ing:x.ing,etapes:x.etapes,img:x.img||'',at:Date.now()});return id;
}
function planSheet(i){
  const x=S.id.list?.[+i];if(!x)return;S.id.open=+i;
  const free=[...wanted(0),...wanted(1)].slice(0,14);
  openSheet(sheetHead('Planifier')+`<p class="meta" style="margin-top:0">${esc(x.titre)} : choisis un repas libre.</p>
   ${free.length?free.map(s=>`<button class="pk" data-act="idslot" data-v="${esc(s.id)}"><b>${esc(slotLab(s.id))}</b><span class="meta">${s.d<monday(1)?'cette semaine':'semaine prochaine'}</span></button>`).join('')
   :'<div class="note">Aucun repas libre ces deux semaines. Tu peux retirer un repas dans l\'onglet Semaine.</div>'}`);
}

/* ---------- frigo ---------- */
function vFrigo(){
  const l=stockL(),r=S.ideas;
  return `<div class="bar"><h2>Frigo et placard</h2></div>
  <p class="meta" style="margin-top:-6px">Note ce qu'il te reste : les menus l'utilisent en priorité. Marque « À finir » ce qui doit partir vite.</p>
  <form class="row" id="st-f"><input class="f" id="st-in" placeholder="Courgettes, crème, riz…" aria-label="Produit" autocomplete="off" style="flex:3 1 160px"><input class="f" id="st-q" placeholder="Quantité" aria-label="Quantité" autocomplete="off" style="flex:1 1 90px"><button class="btn">Ajouter</button></form>
  <div style="margin-top:8px">${l.length?l.map(s=>`<div class="sti"><span><b>${esc(s.n)}</b>${s.q?`<span class="meta">${esc(s.q)}</span>`:''}</span>
    <button class="pill" data-act="vite" data-v="${esc(s.id)}" aria-pressed="${!!s.vite}">À finir</button><button class="x" data-act="sdel" data-v="${esc(s.id)}" aria-label="Retirer ${esc(s.n)}">×</button></div>`).join('')
    :'<div class="note" style="margin-top:10px">Rien de noté pour l\'instant. Après les courses, tu peux ranger ici les articles cochés en un geste.</div>'}</div>
  ${l.length>1?'<p><button class="btn sm ghost" data-act="sclear">Tout vider</button></p>':''}
  <div class="sec">Que cuisiner avec ça ?</div>
  <div class="chips">${ENVIES.map(e=>`<button class="chip" data-act="envie" data-v="${e}" aria-pressed="${S.envies.includes(e)}">${e}</button>`).join('')}</div>
  <div class="seg" style="margin-top:14px"><button class="btn" data-act="idea" ${!l.length?'disabled':''}>Trouver des recettes</button>${aiReady()?`<button class="btn alt" data-act="ideaai" ${S.busy||!l.length?'disabled':''}>${S.busy?'<span class="spin"></span> Claude réfléchit…':'Inventer avec Claude'}</button>`:''}</div>
  ${S.ideaErr?`<div class="note" style="margin-top:12px">${esc(S.ideaErr)}</div>`:''}
  ${r?(r.length?r.map((x,i)=>`<div class="sug"><h3>${esc(x.titre)}</h3><div class="meta">${x.temps?esc(x.temps)+' min · ':''}${esc(x.portions)} portions${x.pourquoi?' · '+esc(x.pourquoi):''}</div>
    <details><summary>Ingrédients et étapes</summary><ul class="ing">${x.ing.map(l=>`<li>${esc(l)}</li>`).join('')}</ul><ol class="st">${x.etapes.map(l=>`<li>${esc(l)}</li>`).join('')}</ol></details>
    <p style="margin:10px 0 0"><button class="btn sm${x.added?' ghost':''}" data-act="take" data-v="${i}" ${x.added?'disabled':''}>${x.added?'Dans ton carnet':'Ajouter à mes recettes'}</button></p></div>`).join('')
    :'<div class="note" style="margin-top:12px">Aucune recette de la base n\'utilise ces produits. Essaie avec d\'autres produits ou avec Claude.</div>'):''}`;
}

/* ---------- recettes ---------- */
const recCard=r=>`<button class="rc${r.img?' wi':''}" data-act="rec" data-v="${esc(r.id)}">${r.img?photo(r,'small','rci'):''}<h3>${esc(r.titre)}</h3><div class="meta">${r.temps?esc(r.temps)+' min · ':''}${esc(r.portions||2)} portions${r.cout?' · ≈ '+eur(+r.cout):''}</div>${(r.tags||[]).length?`<div class="tags">${r.tags.map(t=>`<span class="tag${t==='Claude'?' c':''}">${esc(t)}</span>`).join('')}</div>`:''}</button>`;
function listHtml(){
  const q=nkey(S.q),l=recs().filter(r=>!q||nkey([r.titre,...(r.tags||[]),...(r.ing||[])].join(' ')).includes(q));
  return l.length?l.map(recCard).join(''):`<p class="meta">Aucune recette ne correspond à « ${esc(S.q)} ».</p>`;
}
const bowl=`<svg viewBox="0 0 160 110" aria-hidden="true"><ellipse cx="80" cy="100" rx="60" ry="7" fill="currentColor" opacity=".08"/><path d="M18 50h124c0 30-28 48-62 48S18 80 18 50z" fill="var(--tom)"/><path d="M80 98c-30 0-55-15-61-38 12 20 36 30 61 30s49-10 61-30c-6 23-31 38-61 38z" fill="var(--tomd)"/><ellipse cx="80" cy="50" rx="62" ry="11" fill="var(--saf)"/><circle cx="60" cy="48" r="8" fill="#fff" opacity=".85"/><path d="M84 44c6-8 15-9 20-4-7 1-13 3-20 4z" fill="var(--bas)"/></svg>`;
const fy=()=>S.fy||(S.fy=pourToi({recipes:recs(),profile:prof(),month:new Date().getMonth()+1},4));
function fyHtml(){
  const l=fy();if(!l.length)return '';
  return `<div class="sec">Idées pour toi</div><p class="meta" style="margin-top:0">Choisies parmi ${RECETTES.length} recettes selon les légumes que tu aimes, la saison et ton magasin.</p>
  ${l.map((x,i)=>`<div class="sug"><h3>${esc(x.titre)}</h3><div class="meta">${x.temps?esc(x.temps)+' min · ':''}${esc(x.portions)} portions${x.pourquoi?' · '+esc(x.pourquoi):''}</div>
    <details><summary>Ingrédients et étapes</summary><ul class="ing">${x.ing.map(l=>`<li>${esc(l)}</li>`).join('')}</ul><ol class="st">${x.etapes.map(l=>`<li>${esc(l)}</li>`).join('')}</ol></details>
    <p style="margin:10px 0 0"><button class="btn sm${x.added?' ghost':''}" data-act="fytake" data-v="${i}" ${x.added?'disabled':''}>${x.added?'Dans ton carnet':'Ajouter à mes recettes'}</button></p></div>`).join('')}
  <p><button class="btn sm ghost" data-act="fymore">Autres idées</button></p>`;
}
function vRecettes(){
  if(!recs().length)return `<div class="empty">${bowl}<h3>Ton carnet est vide</h3><p>Les recettes de tes menus validés s'ajoutent ici automatiquement. Tu peux aussi ajouter ou importer tes plats.</p>
    <div class="acts"><button class="btn" data-act="new">Créer une recette</button><button class="btn alt" data-act="import">Importer une recette</button><button class="btn ghost" data-act="tab" data-v="idees">Trouver des idées</button></div></div>`;
  return `<div class="bar"><h2>Recettes</h2><button class="btn sm alt" data-act="import">Importer</button><button class="btn sm" data-act="new">+ Nouvelle</button></div>
  <input class="f" id="q" type="search" placeholder="Chercher un plat, un ingrédient…" value="${esc(S.q)}" aria-label="Chercher une recette" style="margin-bottom:14px">
  ${S.q?'':`<button class="idl" data-act="tab" data-v="idees"><b>Envie de nouveauté ?</b><span>${nbRecettes()} recettes avec photos dans l'onglet Idées ›</span></button>`}
  <div id="rlist">${listHtml()}</div>
  <p class="hint">Ton carnet. Le moteur de menus puise aussi dans ${nbRecettes()} recettes intégrées ; celles que tu valides rejoignent ce carnet.</p>`;
}

/* ---------- courses ---------- */
function shopping(){
  const m={},f=pers();let cost=0;
  week(S.wk).forEach(d=>{const p=S.plan[key(d)]||{};['midi','soir'].forEach(s=>{const r=p[s]?.r&&S.recipes[p[s].r];if(!r)return;
    const k=f/(+r.portions||f);cost+=(+r.cout||0)*k;
    (r.ing||[]).forEach(line=>{const x=parse(line);const id=nkey(x.n)+'|'+x.u;const e=m[id]||(m[id]={id,n:x.n,u:x.u,q:null,from:new Set()});
      if(x.q!=null)e.q=(e.q||0)+x.q*k;e.from.add(r.titre)})})});
  const list=Object.values(m).sort((a,b)=>a.n.localeCompare(b.n,'fr'));
  list.forEach(x=>x.home=inStock(x.n));
  return{list,cost};
}
const chkId=()=>'chk-'+key(monday(S.wk));
const shopHas=n=>Object.entries(S.shop).find(([,s])=>!s.done&&nkey(s.n)===nkey(n));
function fruitsHtml(p){
  const l=fruitsDuMoment(p,monday(S.wk).getMonth()+1);if(!l.length)return '';
  return `<div class="sec">Fruits de saison que tu aimes</div><div class="chips">${l.map(x=>`<button class="chip" data-act="addfruit" data-v="${esc(x.n)}" aria-pressed="${!!shopHas(x.n)}">${x.e?x.e+' ':''}${esc(x.n)}</button>`).join('')}</div>
  <p class="hint">Touche un fruit pour l'ajouter à ta liste (ou l'en retirer).</p>`;
}
const itemRow=(x,ck)=>`<button class="it${ck.has(x.id)?' done':''}${x.home?' home':''}" data-act="chk" data-v="${esc(x.id)}" aria-pressed="${ck.has(x.id)}"><span class="box"></span><span><span class="nm">${x.q!=null?`<span class="q">${esc(fqShop(x.q,x.u))}</span> `:''}${esc(x.n)}</span><small>${esc([...x.from].join(', '))}</small></span></button>`;
function vCourses(){
  const days=week(S.wk),{list,cost}=shopping(),ck=new Set(S.prefs[chkId()]?.k||[]),p=prof();
  const buy=list.filter(x=>!x.home),home=list.filter(x=>x.home);
  const ord=l=>[...l.filter(x=>!ck.has(x.id)),...l.filter(x=>ck.has(x.id))];
  const man=Object.entries(S.shop).map(([id,v])=>({id,...v})).sort((a,b)=>(a.done-b.done)||(a.at-b.at));
  const left=buy.filter(x=>!ck.has(x.id)).length+man.filter(x=>!x.done).length;
  const anyDone=list.some(x=>ck.has(x.id))||man.some(x=>x.done);
  return `<div class="bar"><button class="ico" data-act="wk" data-v="-1" aria-label="Semaine précédente">‹</button>
    <h2 style="text-align:center">Courses<br><span class="meta" style="font-family:Figtree;font-size:15px">semaine du ${fdate(days[0])} · ${pers()} pers.</span></h2>
    <button class="ico" data-act="wk" data-v="1" aria-label="Semaine suivante">›</button></div>
  ${cost?`<div class="plan" style="padding:14px 18px"><span class="meta">Estimation${p.magasin?' chez '+esc(p.magasin):''}</span><h3 style="margin:2px 0 0">≈ ${eur(cost)}${+p.budget?` <span class="meta" style="font-family:Figtree;font-size:15px">sur ${eur(+p.budget)}</span>`:''}</h3>${+p.budget?`<div class="bud"><i class="${cost>+p.budget?'over':''}" style="width:${Math.min(100,cost/+p.budget*100)}%"></i></div>`:''}</div>`:''}
  <div class="bar"><span class="meta" style="flex:1">${left} article${left>1?'s':''} à acheter</span>${list.length||man.length?'<button class="btn sm alt" data-act="copy">Copier la liste</button>':''}</div>
  ${list.length?ord(buy).map(x=>itemRow(x,ck)).join('')
   :`<div class="note">Aucune recette planifiée cette semaine. Fais-toi proposer des menus dans l'onglet Semaine : la liste se remplira toute seule.</div>`}
  ${home.length?`<div class="sec">Déjà au frigo ?</div><p class="meta" style="margin-top:0">Ces produits sont notés dans ton frigo. Coche-les si tu dois quand même en racheter.</p>${ord(home).map(x=>itemRow(x,ck)).join('')}`:''}
  ${fruitsHtml(p)}
  <div class="sec">À ajouter moi-même</div>
  <form class="row" id="shop-f"><input class="f" id="shop-in" placeholder="Lessive, café, fruits…" aria-label="Article à ajouter" autocomplete="off"><button class="btn">Ajouter</button></form>
  ${man.map(x=>`<button class="it${x.done?' done':''}" data-act="item" data-v="${esc(x.id)}" aria-pressed="${!!x.done}"><span class="box"></span><span class="nm">${esc(x.n)}</span></button>`).join('')}
  ${anyDone?'<div class="row" style="margin-top:16px"><button class="btn sm alt" data-act="ranger">Ranger les articles cochés dans le frigo</button>'+(man.some(x=>x.done)?'<button class="btn sm ghost" data-act="clean">Retirer mes articles cochés</button>':'')+'</div>':''}`;
}

/* ---------- profil ---------- */
const MAIN_REG=['Flexitarien','Pescetarien','Végétarien','Vegan'];
const RESTR=['Sans porc','Halal','Sans gluten','Sans lactose'];
const STYLES=['Italien','Asiatique','Indien','Mexicain','Oriental','Français','Gratins','Soupes','Salades','Plats mijotés','Rapide','Léger','Gourmand','Économique'];
const light=c=>{const n=parseInt(String(c).slice(1),16);return((n>>16)*299+((n>>8)&255)*587+(n&255)*114)/1000>170};
const prodIcon=x=>x.e?`<span class="pi">${x.e}</span>`:`<span class="pi dot${light(x.c||'#99bb88')?' lt':''}" style="--c:${x.c||'#99bb88'}">${esc(x.n.slice(0,2))}</span>`;
const daysTxt=a=>a.length===7?'tous les jours':a.length?a.map(i=>JOURS[i]).join(', '):'aucun';
function profileRows(p){
  const reg=p.regimes.filter(r=>MAIN_REG.includes(r))[0]||'Je mange de tout',res=p.regimes.filter(r=>RESTR.includes(r));
  const ico=ids=>ids.length?`<span class="mini">${ids.slice(0,9).map(id=>PROD[id]).filter(Boolean).map(prodIcon).join('')}${ids.length>9?`<span class="meta">+${ids.length-9}</span>`:''}</span>`:'<span class="meta">rien de choisi</span>';
  const row=(step,lab,val)=>`<button class="pf" data-act="obedit" data-v="${step}"><span><small>${lab}</small>${val}</span><span class="chev">›</span></button>`;
  const mi=magasinInfo(p.magasin);
  return row('foyer','Foyer',`<b>${pers()} personne${pers()>1?'s':''}${p.prenom?' · '+esc(p.prenom):''}</b>`)
   +row('regime','Régime',`<b>${esc([reg,...res].join(', '))}</b>`)
   +row('exclus','Je ne mange pas',`<b>${esc([...p.exclus.map(id=>EXCLUS[id]?.n),p.eviter].filter(Boolean).join(', ')||'rien à exclure')}</b>`)
   +row('magasin','Magasin',`<b>${esc(p.magasin||'non choisi')}</b>${mi?`<span class="meta"> · ${esc(mi.nom)}, prix ≈ ${Math.round(storeFactor(p.magasin)*100)} % d'un supermarché moyen</span>`:''}`)
   +row('legumes','Légumes que j\'aime',ico(p.legumes))
   +row('fruits','Fruits que j\'aime',ico(p.fruits))
   +row('envies','Envies et cuisines',`<b>${esc(p.styles.join(', ')||'pas de préférence')}</b>`)
   +row('temps','Temps et niveau',`<b>${p.temps>=90?'Pas de limite':p.temps+' min max'} en semaine · ${esc(p.niveau)}</b>`)
   +row('budget','Budget',`<b>${+p.budget?eur(+p.budget)+' par semaine':'pas de budget fixé'}</b>`)
   +row('repas','Repas à prévoir',`<b>Midis : ${daysTxt(p.midis)} · Soirs : ${daysTxt(p.soirs)}</b>`);
}
function vProfil(){
  const p=prof(),s=store.status,name=p.prenom||s.email.split('@')[0]||'toi';
  return `<div class="who"><span class="av">${esc((name[0]||'?').toUpperCase())}</span><div><h2>Bonjour ${esc(name)}</h2><p class="meta">${s.email?esc(s.email):'Données sur cet appareil'}</p></div></div>
  <div class="sec">Mes goûts</div>
  <p class="meta" style="margin-top:0">Le moteur de menus et les idées de recettes s'appuient sur tes réponses. Touche une ligne pour la modifier.</p>
  <div class="pfl">${profileRows(p)}</div>
  <label class="chk" style="margin-top:8px"><input type="checkbox" id="p-restes" ${p.restes?'checked':''}> Cuisiner en plus le soir pour emporter les restes le midi</label>
  <p><button class="btn alt wide" data-act="obredo">Refaire tout le questionnaire</button></p>
  ${syncCard()}${aiCard()}${installCard()}`;
}
function aiCard(){
  const c=aiCfg();
  return `<div class="sec">Intelligence artificielle (facultatif)</div>
  <div class="plan">
   <p style="margin:0">Sans IA, l'appli compose tes menus avec son moteur intégré et ${RECETTES.length} recettes de base, gratuitement et hors ligne. Avec ta clé API Claude, elle peut aussi inventer des recettes, composer des menus plus créatifs et importer n'importe quelle recette collée.</p>
   <label class="l" for="ai-key">Clé API Claude</label>
   <input class="f" id="ai-key" type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-…" value="${c.key?'••••••••••••':''}">
   <p class="hint">Crée-la sur platform.claude.com (compte développeur Anthropic, séparé de claude.ai ; chaque demande est facturée sur ce compte, quelques centimes par semaine de menus). Elle reste uniquement sur cet appareil et n'est jamais synchronisée.</p>
   <label class="l" for="ai-model">Modèle</label>
   <select class="f" id="ai-model">${MODELES.map(m=>`<option value="${m.id}" ${c.model===m.id?'selected':''}>${esc(m.nom)}</option>`).join('')}</select>
   <div class="row" style="margin-top:12px"><button class="btn" data-act="aisave">Enregistrer</button>${c.key?'<button class="btn alt" data-act="aitest">Tester</button><button class="btn ghost" data-act="aidel">Supprimer la clé</button>':''}</div>
  </div>`;
}
function syncCard(){
  const s=store.status;
  if(!store.configured()||!s.email)return `<div class="sec">Mon compte</div><div class="plan">${backupBlock()}</div>`;
  const warn=s.status==='erreur'||s.status==='horsligne';
  const nRec=Object.keys(S.recipes).length,nPlan=Object.values(S.plan).reduce((a,v)=>a+(v.midi?1:0)+(v.soir?1:0),0),nSt=Object.keys(S.stock).length,pend=store.pendingCount();
  return `<div class="sec">Mon compte</div><div class="plan sync${warn?' warn':''}">
   <h3><i></i>${({ok:'Synchronisé',sync:'Synchronisation…',erreur:'Synchronisation à vérifier',horsligne:'Hors connexion'})[s.status]||'Connecté'}</h3>
   <p style="margin:6px 0 0">Connecté avec ${esc(s.email)}. Connecte-toi avec le même compte sur ton autre appareil : chaque modification y apparaît en quelques secondes.</p>
   <p class="meta" style="margin:8px 0 0">Dernière synchro : ${ago(s.at)} · ${nRec} recette${nRec>1?'s':''} · ${nPlan} repas planifié${nPlan>1?'s':''} · ${nSt} produit${nSt>1?'s':''} au frigo${pend?' · '+pend+' modification'+(pend>1?'s':'')+' en attente':''}</p>
   ${s.error&&warn?`<div class="note" style="margin-top:10px">${esc(s.error)}</div>`:''}
   <div class="row"><button class="btn" data-act="sync">Synchroniser maintenant</button><button class="btn alt" data-act="pwsheet">Changer mon mot de passe</button><button class="btn ghost" data-act="logout">Se déconnecter</button></div>${backupBlock()}</div>`;
}
const backupBlock=()=>`<details><summary>Sauvegarde manuelle</summary>
  <p class="meta" style="margin:4px 0 8px">Copie toutes tes données sous forme de texte, à garder de côté ou à coller sur un autre appareil.</p>
  <button class="btn sm alt" data-act="backup">Copier une sauvegarde</button>
  <label class="l" for="restore">Restaurer une sauvegarde</label>
  <textarea class="f" id="restore" style="min-height:70px" placeholder="Colle ici le texte de la sauvegarde"></textarea>
  <button class="btn sm" data-act="restore" style="margin-top:8px">Restaurer</button></details>`;
function installCard(){
  const standalone=matchMedia('(display-mode: standalone)').matches;
  if(standalone)return '';
  return `<div class="sec">Installer l'appli</div><div class="plan">
   ${S.install?'<p style="margin:0 0 10px">Installe Au menu comme une vraie application, avec son icône, sur cet appareil.</p><button class="btn" data-act="install">Installer</button>'
   :'<p style="margin:0">Sur Android : menu ⋮ de Chrome → <b>Installer l\'application</b>. Sur PC : icône d\'installation à droite de la barre d\'adresse de Chrome ou Edge.</p>'}</div>`;
}
function saveProf(patch,now){
  S.prefs.profil={...prof(),...patch};clearTimeout(profT);
  const go=()=>store.set('prefs','profil',S.prefs.profil);
  now?go():profT=setTimeout(go,700);
}

/* ---------- connexion ---------- */
const LOGO=`<svg viewBox="0 0 120 100" aria-hidden="true"><ellipse cx="60" cy="90" rx="46" ry="6" fill="#000" opacity=".15"/><path d="M14 46h92c0 26-20 42-46 42S14 72 14 46z" fill="#fff"/><path d="M60 88c-22 0-40-12-45-30 8 16 26 24 45 24s37-8 45-24c-5 18-23 30-45 30z" fill="#cfe6e3"/><ellipse cx="60" cy="46" rx="46" ry="9" fill="#ffcf8a"/><circle cx="44" cy="44" r="7" fill="#ff7a59"/><circle cx="64" cy="47" r="6" fill="#ff7a59"/><circle cx="79" cy="43" r="5" fill="#ff7a59"/><path d="M52 40c4-6 10-7 14-4-5 1-9 3-14 4z" fill="#2e6a3c"/><path d="M84 47c3-5 8-5 11-2-4 0-7 1-11 2z" fill="#2e6a3c"/></svg>`;
function authMsg(e){
  const m=String(e?.message||e||'');
  if(/invalid login/i.test(m))return 'E-mail ou mot de passe incorrect.';
  if(/not confirmed/i.test(m))return 'Ton adresse n\'est pas encore confirmée : clique sur le lien reçu par e-mail.';
  if(/already (been )?registered/i.test(m))return 'Un compte existe déjà avec cette adresse : connecte-toi, ou utilise « Mot de passe oublié ».';
  if(/rate limit|too many|security purposes/i.test(m))return 'Trop de tentatives ou d\'e-mails envoyés. Réessaie un peu plus tard (jusqu\'à une heure).';
  if(/password/i.test(m)&&/least|short|weak|characters/i.test(m))return 'Mot de passe trop faible : 8 caractères minimum.';
  if(/different from the old|same/i.test(m))return 'Choisis un mot de passe différent de l\'ancien.';
  if(/fetch|network|introuvable/i.test(m))return 'Pas de connexion internet : réessaie quand tu seras connecté.';
  if(/valid email|invalid.*email/i.test(m))return 'Cette adresse e-mail n\'est pas valide.';
  return m||'Une erreur est survenue.';
}
const pwField=(id,lab,ac)=>`<label class="l" for="${id}">${lab}</label><div class="pw"><input class="f" id="${id}" type="password" autocomplete="${ac}" required minlength="${ac==='new-password'?8:1}"><button type="button" class="pill" data-act="aushow" data-v="${id}">Afficher</button></div>`;
const mailField=v=>`<label class="l" for="au-email">Adresse e-mail</label><input class="f" id="au-email" type="email" autocomplete="email" required value="${esc(v)}" placeholder="toi@exemple.fr">`;
function authHtml(){
  const a=S.auth,b=a.busy?'disabled':'',err=a.err?`<div class="note err" role="alert">${esc(a.err)}</div>`:'';
  const hero=`<div class="gh">${LOGO}<h1>Au menu</h1><p>Tes repas de la semaine, selon la saison, tes goûts et ton magasin.</p></div>`;
  let body='';
  if(a.m==='login')body=`<h2>Connexion</h2>${err}<form id="au-f">${mailField(a.email)}${pwField('au-pw','Mot de passe','current-password')}
    <button class="btn wide" style="margin-top:18px" ${b}>${a.busy?'<span class="spin"></span> Connexion…':'Se connecter'}</button></form>
    <p style="text-align:center"><button class="lnk" data-act="aum" data-v="forgot">Mot de passe oublié ?</button></p>
    <div class="or"><span>Pas encore de compte ?</span></div><button class="btn alt wide" data-act="aum" data-v="signup">Créer un compte</button>`;
  else if(a.m==='signup')body=`<h2>Créer un compte</h2><p class="meta">Un seul compte pour ton téléphone et ton PC : tes menus, recettes et courses te suivent partout.</p>${err}
    <form id="su-f">${mailField(a.email)}${pwField('su-pw','Mot de passe (8 caractères minimum)','new-password')}
    <button class="btn wide" style="margin-top:18px" ${b}>${a.busy?'<span class="spin"></span> Création…':'Créer mon compte'}</button></form>
    <p style="text-align:center"><button class="lnk" data-act="aum" data-v="login">J'ai déjà un compte</button></p>`;
  else if(a.m==='forgot')body=`<h2>Mot de passe oublié</h2><p class="meta">Indique ton adresse : tu recevras un lien pour choisir un nouveau mot de passe. Si tu te connectais jusqu'ici avec un simple lien par e-mail, c'est aussi par ici que tu crées ton mot de passe.</p>${err}
    <form id="fg-f">${mailField(a.email)}<button class="btn wide" style="margin-top:18px" ${b}>${a.busy?'<span class="spin"></span> Envoi…':'Recevoir le lien'}</button></form>
    <p style="text-align:center"><button class="lnk" data-act="aum" data-v="login">Retour à la connexion</button></p>`;
  else body=`<h2>Regarde tes e-mails</h2><p>${esc(a.msg)}</p><p class="meta">Pense à vérifier les courriers indésirables. Sur téléphone, le lien s'ouvre dans le navigateur : une fois fait, reviens dans l'appli.</p>
    <button class="btn wide" data-act="aum" data-v="login">Retour à la connexion</button>`;
  return `<div class="gs">${hero}<div class="gc">${body}</div></div>`;
}
function newPwHtml(){
  const a=S.auth,err=a.err?`<div class="note err" role="alert">${esc(a.err)}</div>`:'';
  return `<div class="gs"><div class="gh">${LOGO}<h1>Au menu</h1></div><div class="gc"><h2>Choisis ton mot de passe</h2>
   <p class="meta">Il te servira à te connecter sur ton téléphone et ton PC${store.status.email?' avec '+esc(store.status.email):''}.</p>${err}
   <form id="np-f">${pwField('np-pw','Nouveau mot de passe (8 caractères minimum)','new-password')}${pwField('np-pw2','Confirme-le','new-password')}
   <button class="btn wide" style="margin-top:18px" ${a.busy?'disabled':''}>Enregistrer</button></form>
   <p style="text-align:center"><button class="lnk" data-act="nplater">Plus tard</button></p></div></div>`;
}
async function authRun(fn){
  S.auth.busy=true;S.auth.err='';render();
  const slow=new Promise((_,ko)=>setTimeout(()=>ko(new Error('Le serveur ne répond pas. Vérifie ta connexion internet (ou ton VPN), puis réessaie.')),20000));
  try{if(!store.ready())await store.connect();if(!store.ready())throw new Error(store.status.error||'Pas de connexion internet');await Promise.race([fn(),slow])}
  catch(e){S.auth.err=authMsg(e)}
  S.auth.busy=false;render();
}

/* ---------- questionnaire ---------- */
const OB=['bienvenue','foyer','regime','exclus','magasin','legumes','fruits','envies','temps','budget','repas','fin'];
function obInit(step,edit){
  const p=prof();
  S.ob={i:Math.max(0,OB.indexOf(step||'bienvenue')),edit:!!edit,d:{...p,pers:pers(),regimes:[...p.regimes],exclus:[...p.exclus],legumes:[...p.legumes],fruits:[...p.fruits],styles:[...p.styles],midis:[...p.midis],soirs:[...p.soirs]}};
}
function obCommit(extra){
  const {pers:n,...d}=S.ob.d;
  if(n!==pers())store.set('prefs','main',{...(S.prefs.main||{}),pers:n});
  S.prefs.profil={...prof(),...d,eviter:String(d.eviter||'').trim(),...extra};store.set('prefs','profil',S.prefs.profil);S.fy=null;
}
const tog=(a,v)=>a.includes(v)?a.filter(x=>x!==v):[...a,v];
const choice=(act,v,on,ico,title,sub)=>`<button class="opt" data-act="${act}" data-v="${esc(v)}" aria-pressed="${on}"><span class="oe">${ico}</span><span><b>${title}</b>${sub?`<small>${sub}</small>`:''}</span></button>`;
function prodGrid(type,d){
  const mo=new Date().getMonth()+1,list=produitsDispo(type,d.magasin,mo),sel=new Set(d[type==='l'?'legumes':'fruits']);
  const btn=x=>`<button class="pr" data-act="obprod" data-v="${x.id}" aria-pressed="${sel.has(x.id)}">${prodIcon(x)}<span>${esc(x.n)}</span>${x.saison?'<i class="ss">de saison</i>':''}</button>`;
  const g=(t,l)=>l.length?`<div class="pgt">${t}</div><div class="pg">${l.map(btn).join('')}</div>`:'';
  return g('De saison en '+MOISL[mo-1],list.filter(x=>x.saison))+g('Toute l\'année',list.filter(x=>x.s.length===12))+g('Plus tard dans l\'année',list.filter(x=>!x.saison&&x.s.length<12));
}
function obBody(step,d){
  const mag=d.magasin||'ton magasin';
  switch(step){
  case 'bienvenue':return `<div class="obh"><span class="obe">👋</span><h2>Bienvenue !</h2><p>Quelques questions rapides (2 minutes) pour que l'appli te propose des plats qui te ressemblent, avec les produits de ton magasin. Tu pourras tout changer plus tard dans Profil.</p></div>
    <label class="l" for="ob-prenom">Comment tu t'appelles ?</label><input class="f" id="ob-prenom" value="${esc(d.prenom)}" autocomplete="given-name" placeholder="Ton prénom (facultatif)">`;
  case 'foyer':return `<div class="obh"><span class="obe">🍽️</span><h2>Vous êtes combien à table ?</h2><p>Les quantités des recettes et de la liste de courses s'adaptent.</p></div>
    <div class="bigs">${[1,2,3,4,5,6].map(n=>`<button class="big" data-act="obpers" data-v="${n}" aria-pressed="${d.pers===n}"><b>${n}${n===6?'+':''}</b><small>${n===1?'personne':'personnes'}</small></button>`).join('')}</div>`;
  case 'regime':{const cur=d.regimes.find(r=>MAIN_REG.includes(r))||'';
    return `<div class="obh"><span class="obe">🥗</span><h2>Comment manges-tu ?</h2></div>
    <div class="opts">${choice('obreg','',cur==='','🍖','Je mange de tout','Viande, poisson, légumes')}${choice('obreg','Flexitarien',cur==='Flexitarien','🥦','Flexitarien','Un peu de viande, surtout végétal')}${choice('obreg','Pescetarien',cur==='Pescetarien','🐟','Pescetarien','Poisson oui, viande non')}${choice('obreg','Végétarien',cur==='Végétarien','🥕','Végétarien','Ni viande ni poisson')}${choice('obreg','Vegan',cur==='Vegan','🌱','Vegan','Aucun produit animal')}</div>
    <label class="l">D'autres contraintes ?</label><div class="chips">${RESTR.map(r=>`<button class="chip" data-act="obres" data-v="${r}" aria-pressed="${d.regimes.includes(r)}">${r}</button>`).join('')}</div>`}
  case 'exclus':return `<div class="obh"><span class="obe">🚫</span><h2>Il y a des choses que tu ne manges pas ?</h2><p>Allergies ou simplement pas ton truc : ces plats ne te seront jamais proposés.</p></div>
    <div class="chips">${Object.entries(EXCLUS).map(([id,x])=>`<button class="chip no" data-act="obex" data-v="${id}" aria-pressed="${d.exclus.includes(id)}">${esc(x.n)}</button>`).join('')}</div>
    <label class="l" for="ob-eviter">Autre chose ?</label><input class="f" id="ob-eviter" value="${esc(d.eviter)}" placeholder="ex. chou-fleur, céleri (séparés par des virgules)" autocomplete="off">`;
  case 'magasin':{const known=MAG_LISTE.some(m=>m.n===d.magasin);
    return `<div class="obh"><span class="obe">🛒</span><h2>Où fais-tu tes courses ?</h2><p>Les fruits et légumes proposés et les prix estimés dépendent du magasin.</p></div>
    <div class="mgs">${MAG_LISTE.map(m=>`<button class="mg" data-act="obmag" data-v="${esc(m.n)}" aria-pressed="${d.magasin===m.n}"><span class="oe">${GAMMES[m.g].e}</span><b>${esc(m.n)}</b><small>${GAMMES[m.g].nom}</small></button>`).join('')}</div>
    <label class="l" for="ob-mag">Un autre magasin ?</label><input class="f" id="ob-mag" value="${known?'':esc(d.magasin)}" placeholder="Nom du magasin" autocomplete="off">`}
  case 'legumes':case 'fruits':{const t=step==='legumes'?'l':'f',n=d[step].length;
    return `<div class="obh"><span class="obe">${t==='l'?'🥕':'🍓'}</span><h2>Quels ${t==='l'?'légumes':'fruits'} aimes-tu ?</h2><p>Touche ceux que tu aimes. Ce sont ${t==='l'?'les légumes':'les fruits'} que l'on trouve ${d.magasin?'chez '+esc(mag):'en magasin'}.</p></div>
    ${prodGrid(t,d)}<p class="hint">${n?n+' choisi'+(n>1?'s':''):'Aucun choisi pour l\'instant'}${n?` · <button class="lnk" data-act="obclear" data-v="${step}">Tout désélectionner</button>`:''}</p>`}
  case 'envies':return `<div class="obh"><span class="obe">😋</span><h2>Qu'est-ce qui te fait envie ?</h2><p>Choisis autant de styles que tu veux : ils seront plus souvent au menu.</p></div>
    <div class="chips">${STYLES.map(s=>`<button class="chip" data-act="obstyle" data-v="${s}" aria-pressed="${d.styles.includes(s)}">${s}</button>`).join('')}</div>`;
  case 'temps':return `<div class="obh"><span class="obe">⏱️</span><h2>Combien de temps pour cuisiner en semaine ?</h2><p>Le week-end, les recettes peuvent être plus longues.</p></div>
    <div class="chips">${[15,30,45,60,90].map(t=>`<button class="chip" data-act="obtemps" data-v="${t}" aria-pressed="${+d.temps===t}">${t===90?'Pas de limite':t+' min max'}</button>`).join('')}</div>
    <label class="l">Et en cuisine, tu es plutôt…</label>
    <div class="opts">${choice('obniv','Débutant',d.niveau==='Débutant','🥚','Débutant','Des recettes simples, peu d\'étapes')}${choice('obniv','À l\'aise',d.niveau==='À l\'aise','🍳','À l\'aise','Je suis une recette sans problème')}${choice('obniv','Passionné',d.niveau==='Passionné','👩‍🍳','Passionné','J\'aime les plats qui demandent du temps')}</div>`;
  case 'budget':{const v=+d.budget||0;
    return `<div class="obh"><span class="obe">💶</span><h2>Quel budget pour les repas de la semaine ?</h2><p>Pour ${d.pers} personne${d.pers>1?'s':''}, hors produits ménagers. Les menus restent en dessous.</p></div>
    <div class="chips">${[30,50,70,100,150].map(b=>`<button class="chip" data-act="obbud" data-v="${b}" aria-pressed="${v===b}">${b} €</button>`).join('')}<button class="chip" data-act="obbud" data-v="0" aria-pressed="${!v}">Pas de budget fixe</button></div>
    <label class="l" for="ob-bud">Ou un montant précis</label><input class="f" id="ob-bud" type="number" inputmode="decimal" min="0" value="${v&&![30,50,70,100,150].includes(v)?v:''}" placeholder="€ par semaine">`}
  case 'repas':{const days=f=>JOURS.map((j,i)=>`<button class="chip d" data-act="obday" data-v="${f}|${i}" aria-pressed="${d[f].includes(i)}" aria-label="${f==='midis'?'Midi':'Soir'} ${JL[i]}">${j[0]}</button>`).join('');
    return `<div class="obh"><span class="obe">📅</span><h2>Quels repas veux-tu prévoir ?</h2><p>Les autres créneaux restent libres (cantine, restaurant…).</p></div>
    <label class="l">Les midis</label><div class="chips">${days('midis')}</div><label class="l">Les soirs</label><div class="chips">${days('soirs')}</div>`}
  case 'fin':{const reg=d.regimes.join(', ')||'Je mange de tout';
    return `<div class="obh"><span class="obe">🎉</span><h2>C'est prêt${d.prenom?', '+esc(d.prenom):''} !</h2><p>L'appli va composer tes premiers menus avec tes réponses. Tu peux tout modifier à tout moment dans Profil.</p></div>
    <ul class="recap"><li><b>${d.pers}</b> personne${d.pers>1?'s':''} · ${esc(reg)}</li><li>Courses chez <b>${esc(d.magasin||'un supermarché classique')}</b>${+d.budget?', budget '+eur(+d.budget)+' / semaine':''}</li>
    <li><b>${d.legumes.length}</b> légume${d.legumes.length>1?'s':''} et <b>${d.fruits.length}</b> fruit${d.fruits.length>1?'s':''} que tu aimes</li>
    ${d.exclus.length||d.eviter?`<li>Jamais : ${esc([...d.exclus.map(id=>EXCLUS[id]?.n),d.eviter].filter(Boolean).join(', '))}</li>`:''}</ul>`}
  }
  return '';
}
function obHtml(){
  const o=S.ob,step=OB[o.i],n=OB.length-2,k=Math.min(n,Math.max(0,o.i));
  const head=o.edit?`<div class="obt"><h2 style="flex:1;font-size:22px">Modifier</h2><button class="ico" data-act="obcancel" aria-label="Fermer">×</button></div>`
    :`<div class="obt">${o.i>0?'<button class="ico" data-act="obback" aria-label="Question précédente">‹</button>':'<span></span>'}<div class="prog" style="flex:1"><i style="width:${k/n*100}%"></i></div><span class="meta">${step==='bienvenue'||step==='fin'?'':k+' / '+n}</span></div>`;
  const foot=o.edit?`<div class="obf"><button class="btn ghost" data-act="obcancel">Annuler</button><button class="btn" data-act="obsave">Enregistrer</button></div>`
    :`<div class="obf">${step==='fin'?'<button class="btn wide" data-act="obgo">Découvrir mes menus</button>':`<button class="btn wide" data-act="obnext">${step==='bienvenue'?'C\'est parti':'Suivant'}</button>`}</div>`;
  return `${head}<div class="gs"><div class="gc ob">${obBody(step,o.d)}</div></div>${foot}`;
}

/* ---------- écran d'accueil (connexion, questionnaire) ---------- */
function gateMode(){
  const s=store.status;
  if(s.recovery&&s.email)return 'newpw';
  if(store.configured()&&!s.email){
    if(s.status==='deconnecte')return 'auth';
    if(!store.hadUser())return s.status==='erreur'?'auth':'wait';
  }
  if(s.email&&!s.at&&s.status==='sync'&&!prof().onboarded)return 'wait';
  if(S.ob)return 'ob';
  if(!prof().onboarded){obInit();return 'ob'}
  return null;
}
function renderGate(g){
  const el=$('#gate');
  if(!g){if(!el.hidden){el.hidden=true;el.innerHTML=''}renderGate.k=null;return}
  const k=g==='ob'?'ob'+S.ob.i+S.ob.edit:g+S.auth.m,same=renderGate.k===k;
  const sc=el.querySelector('.gs')?.scrollTop||0,keep={};el.querySelectorAll('input.f').forEach(e=>{if(e.id)keep[e.id]=e.value});
  const foc=document.activeElement&&el.contains(document.activeElement)?document.activeElement.id:null;
  el.className=g==='ob'?'obm':'';
  el.innerHTML=g==='auth'?authHtml():g==='newpw'?newPwHtml():g==='ob'?obHtml():`<div class="gs"><div class="gh">${LOGO}<h1>Au menu</h1><p><span class="spin"></span> Connexion…</p></div></div>`;
  el.hidden=false;
  if(same){if(g!=='ob')Object.entries(keep).forEach(([i,v])=>{const e=document.getElementById(i);if(e&&!e.value)e.value=v});const s=el.querySelector('.gs');if(s)s.scrollTop=sc;if(foc)document.getElementById(foc)?.focus()}
  renderGate.k=k;
}

/* ---------- rendu ---------- */
const KEEP=['shop-in','q','wish','st-in','st-q','restore','idq','have-in'];
function render(){
  refresh();
  const g=gateMode();renderGate(g);if(g)return;
  renderHead();
  const foc=document.activeElement,fid=foc&&$('#view').contains(foc)?foc.id:null,sel=foc?.selectionStart;
  const keep={};[...KEEP,fid].forEach(i=>{const e=i&&document.getElementById(i);if(e&&'value' in e&&e.type!=='checkbox'&&e.tagName!=='SELECT')keep[i]=e.value});
  const sc=$('#main').scrollTop,same=render.last===S.tab+S.wk;
  $('#view').innerHTML=({semaine:vSemaine,idees:vIdees,frigo:vFrigo,courses:vCourses,recettes:vRecettes,profil:vProfil})[S.tab]();
  Object.entries(keep).forEach(([i,v])=>{const e=document.getElementById(i);if(e)e.value=v});
  if(fid){const e=document.getElementById(fid);if(e){e.focus();try{e.setSelectionRange(sel,sel)}catch{}}}
  $('#main').scrollTop=same?sc:0;render.last=S.tab+S.wk;
  if(S.view&&!$('#sheet').hidden&&!S.cook&&S.view.id)showRecipe(S.view.id,S.view.p,true);
}

/* ---------- fiches ---------- */
const ingList=(ing,k)=>`<ul class="ing">${(ing||[]).map(l=>{const x=parse(l);return `<li>${x.q!=null?`<b>${esc(fq(x.q*k,x.u))}</b> ${esc(x.n)}`:esc(l)}</li>`}).join('')}</ul>`;
function showRecipe(id,p,keepScroll){
  const r=S.recipes[id];if(!r){closeSheet();return}
  p=p||+r.portions||2;S.view={id,p};const k=p/(+r.portions||p);
  const st=$('#sheet-in').scrollTop;
  openSheet((r.img?photo(r,'medium','shimg'):'')+sheetHead(esc(r.titre))+`<div class="meta">${r.temps?esc(r.temps)+' min':''}${r.cout?' · ≈ '+eur(+r.cout*k):''}</div>
   ${(r.tags||[]).length?`<div class="tags">${r.tags.map(t=>`<span class="tag">${esc(t)}</span>`).join('')}</div>`:''}
   <p style="margin:16px 0"><button class="btn" data-act="cook" data-v="${esc(id)}">Cuisiner pas à pas</button></p>
   <div class="bar" style="margin-top:18px"><h3 style="font-size:22px;flex:1">Ingrédients</h3><span class="step"><button data-act="scale" data-v="-1" aria-label="Moins de portions">−</button><b>${p} portions</b><button data-act="scale" data-v="1" aria-label="Plus de portions">+</button></span></div>
   ${ingList(r.ing,k)}
   <h3 style="font-size:22px;margin-top:18px">Préparation</h3>
   <ol class="st">${(r.etapes||[]).map(l=>`<li>${esc(l)}</li>`).join('')}</ol>
   <div class="row" style="margin-top:18px"><button class="btn alt" data-act="edit" data-v="${esc(id)}" style="flex:1">Modifier</button><button class="btn ghost" data-act="del" data-v="${esc(id)}" style="flex:1">Supprimer</button></div>`);
  if(keepScroll)$('#sheet-in').scrollTop=st;
}
function openForm(d){
  d=d||{};
  openSheet(sheetHead(d.id?'Modifier':'Nouvelle recette')+`<form id="rf">
   <input type="hidden" id="f-id" value="${esc(d.id||'')}">
   <label class="l" for="f-titre">Nom du plat</label><input class="f" id="f-titre" required value="${esc(d.titre||'')}" placeholder="Gratin dauphinois">
   <div class="grid2"><div><label class="l" for="f-temps">Temps (min)</label><input class="f" id="f-temps" type="number" inputmode="numeric" min="0" value="${esc(d.temps||'')}"></div>
   <div><label class="l" for="f-portions">Portions</label><input class="f" id="f-portions" type="number" inputmode="numeric" min="1" value="${esc(d.portions||pers())}"></div></div>
   <div class="grid2"><div><label class="l" for="f-cout">Coût estimé (€)</label><input class="f" id="f-cout" type="number" inputmode="decimal" min="0" step="0.1" value="${esc(d.cout||'')}"></div>
   <div><label class="l" for="f-tags">Étiquettes</label><input class="f" id="f-tags" value="${esc(d.tags||'')}" placeholder="rapide, veg"></div></div>
   <label class="l" for="f-ing">Ingrédients, un par ligne</label><textarea class="f" id="f-ing" placeholder="200 g de pâtes&#10;2 oeufs&#10;1 c. à s. d'huile d'olive">${esc(d.ing||'')}</textarea>
   <p class="hint">Commence par la quantité : la liste de courses l'additionne et l'ajuste au nombre de personnes.</p>
   <label class="l" for="f-etapes">Étapes, une par ligne</label><textarea class="f" id="f-etapes" placeholder="Faire bouillir l'eau salée.&#10;Cuire les pâtes 10 min.">${esc(d.etapes||'')}</textarea>
   <p class="hint">Une durée dans une étape (« 10 min ») devient un minuteur en mode cuisine.</p>
   <p style="margin-top:18px"><button class="btn wide">Enregistrer</button></p></form>`);
}
const readForm=()=>({id:$('#f-id')?.value,titre:$('#f-titre')?.value,temps:$('#f-temps')?.value,portions:$('#f-portions')?.value,cout:$('#f-cout')?.value,tags:$('#f-tags')?.value,ing:$('#f-ing')?.value,etapes:$('#f-etapes')?.value});
const toForm=r=>({titre:r.titre,temps:r.temps,portions:r.portions,cout:r.cout,tags:(r.tags||[]).join(', '),ing:(r.ing||[]).join('\n'),etapes:(r.etapes||[]).join('\n')});
function showProp(i){
  const x=S.prefs[propId()]?.repas?.[i];if(!x)return;
  openSheet((x.img?photo(x,'medium','shimg'):'')+sheetHead(esc(x.titre))+`<div class="meta">${esc(slotLab(x.creneau))}${x.temps?' · '+esc(x.temps)+' min':''} · ${esc(x.portions)} portions${x.cout?' · ≈ '+eur(+x.cout):''}</div>
   ${x.pourquoi?`<p>${esc(x.pourquoi)}</p>`:''}<h3 style="font-size:22px;margin-top:14px">Ingrédients</h3>${ingList(x.ing,1)}
   <h3 style="font-size:22px;margin-top:14px">Préparation</h3><ol class="st">${x.etapes.map(l=>`<li>${esc(l)}</li>`).join('')}</ol>`);
}

/* ---------- import de recette ---------- */
function importSheet(){
  openSheet(sheetHead('Importer une recette')+`<p class="meta" style="margin-top:0">Copie le texte d'une recette (site web, message, livre) et colle-le ici : l'appli repère le nom, les ingrédients et les étapes. Tu pourras tout vérifier avant d'enregistrer.</p>
   <textarea class="f" id="imp" style="min-height:220px" placeholder="Gratin de courgettes&#10;Ingrédients&#10;3 courgettes&#10;20 cl de crème&#10;Préparation&#10;Couper les courgettes…"></textarea>
   <div class="seg" style="margin-top:12px"><button class="btn" data-act="impgo">Analyser</button>${aiReady()?'<button class="btn alt" data-act="impai" id="impai">Analyser avec Claude</button>':''}</div>`);
}
function parseRecipeText(t){
  const L=String(t).split(/\r?\n/).map(x=>x.replace(/^[\s•\-–*·▢□☐\d]+[.)]\s+/,m=>/^\s*\d+[.)]\s+$/.test(m)?'':m).replace(/^[\s•\-–*·▢□☐]+/,'').trim()).filter(Boolean);
  let titre='',temps='',portions='',ing=[],et=[],mode=null;
  for(const l of L){
    const n=nkey(l);
    const tm=n.match(/(?:temps|preparation|cuisson|repos|total)[^0-9]{0,20}(\d+)\s*(min|h)/);if(tm&&l.length<60){temps=(+temps||0)+(+tm[1])*(tm[2]==='h'?60:1);continue}
    if(/^ingredient/.test(n)){mode='i';continue}
    if(/^(preparation|etape|instruction|recette|methode|deroulement)/.test(n)&&l.length<30&&!/\d/.test(n)){mode='e';continue}
    const pm=n.match(/(?:pour|portion|personne|part)[^0-9]{0,12}(\d+)/);if(pm&&l.length<40){portions=pm[1];continue}
    if(!titre){titre=l;continue}
    if(mode==='e')et.push(l);
    else if(mode==='i'||parse(l).q!=null||(!mode&&l.length<45))ing.push(l);
    else et.push(l);
  }
  return{titre,temps,portions:portions||pers(),ing,etapes:et};
}

/* ---------- mode cuisine ---------- */
function renderCook(){
  const c=S.cook,r=S.recipes[c.id];if(!r){closeSheet();return}
  const st=r.etapes||[],i=c.i,t=st[i]||'',m=t.match(/(\d+)\s*(?:à\s*\d+\s*)?(min|minutes?|h\b|heures?)/i);
  const mins=m?(+m[1])*(/^h/i.test(m[2])?60:1):0,tm=S.timer;
  openSheet(`<div><div class="shh"><h2>${esc(r.titre)}</h2><button class="ico" data-act="close" aria-label="Quitter">×</button></div><div class="prog"><i style="width:${st.length?((i+1)/st.length*100):0}%"></i></div></div>
   <div class="cook">${st.length?`<span class="n">Étape ${i+1} sur ${st.length}</span><p>${esc(t)}</p>`:'<p>Cette recette n\'a pas encore d\'étapes.</p>'}
   ${i===0&&(r.ing||[]).length?`<details><summary>Ingrédients</summary><ul class="ing">${r.ing.map(l=>`<li>${esc(l)}</li>`).join('')}</ul></details>`:''}
   ${tm?`<div><div class="tm" id="tmr"></div><span class="meta">${esc(tm.label)}</span> <button class="btn sm ghost" data-act="tstop">Arrêter</button></div>`:mins?`<div><button class="btn alt" data-act="timer" data-v="${mins}">Lancer un minuteur de ${mins} min</button></div>`:''}</div>
   <div class="row"><button class="btn alt" data-act="step" data-v="-1" style="flex:1" ${i===0?'disabled':''}>Précédent</button>
   ${i<st.length-1?'<button class="btn" data-act="step" data-v="1" style="flex:1">Suivant</button>':'<button class="btn" data-act="close" style="flex:1">Bon appétit !</button>'}</div>`,true);
  updTimer();
}
function updTimer(){
  const tm=S.timer;if(!tm)return;const left=Math.max(0,Math.round((tm.end-Date.now())/1000));
  const e=$('#tmr');if(e)e.textContent=left?Math.floor(left/60)+':'+String(left%60).padStart(2,'0'):'Terminé !';
  if(!left&&!tm.rang){tm.rang=true;ring();toast('Minuteur terminé : '+tm.label);
    try{if(Notification.permission==='granted')navigator.serviceWorker?.ready.then(r=>r.showNotification('Au menu',{body:'Minuteur terminé : '+tm.label,icon:'icons/icon-192.png'}))}catch{}}
}
function ring(){try{navigator.vibrate?.([300,150,300])}catch{}
  try{const a=audio;if(!a)return;[0,.4,.8].forEach(s=>{const o=a.createOscillator(),g=a.createGain();o.frequency.value=880;g.gain.value=.2;o.connect(g).connect(a.destination);o.start(a.currentTime+s);o.stop(a.currentTime+s+.25)})}catch{}}

/* ---------- planning ---------- */
function setSlot(v){
  const [d,n]=S.slot.split('|'),p={...(S.plan[d]||{})};
  if(v)p[n]=v;else delete p[n];
  if(p.midi||p.soir)store.set('plan',d,p);else if(S.plan[d])store.del('plan',d);
  closeSheet();
}
function pickerHtml(){
  const [d,n]=S.slot.split('|'),dt=new Date(d+'T12:00'),cur=S.plan[d]?.[n];
  return sheetHead(`${JOURS[(dt.getDay()+6)%7]} ${dt.getDate()} · ${n==='midi'?'Midi':'Soir'}`)+
   `<input class="f" id="pq" type="search" placeholder="Chercher une recette" value="${esc(S.pq)}" aria-label="Chercher une recette">
   <div id="plist">${pickList()}</div>
   <label class="l" for="free">Ou un repas libre</label>
   <form class="row" id="free-f"><input class="f" id="free" placeholder="Restes, resto, pizza…" autocomplete="off"><button class="btn">OK</button></form>
   ${cur?'<p style="margin-top:14px"><button class="btn ghost wide" data-act="clear">Retirer ce repas</button></p>':''}`;
}
function pickList(){const q=nkey(S.pq),l=recs().filter(r=>!q||nkey(r.titre+' '+(r.tags||[]).join(' ')).includes(q));
  return l.length?l.map(r=>`<button class="pk" data-act="pick" data-v="${esc(r.id)}"><b>${esc(r.titre)}</b><span class="meta">${r.temps?esc(r.temps)+' min':''}${(r.tags||[]).length?' · '+esc(r.tags.join(', ')):''}</span></button>`).join(''):`<p class="meta">${recs().length?'Aucune recette trouvée.':'Ton carnet est vide.'}</p>`}

/* ---------- propositions ---------- */
function genEngine(){
  const slots=wanted(S.wk);if(!slots.length)return;
  const res=planWeek(engineCtx(slots,($('#wish')?.value||'').trim()));
  if(!res.repas.length){S.genErr='Aucune recette ne correspond à tes critères : assouplis ton régime, tes exclusions ou le temps maximum.';render();return}
  S.genErr=res.repas.length<slots.length?`${res.repas.length} repas trouvés sur ${slots.length} avec tes critères.`:'';
  store.set('prefs',propId(),{at:Date.now(),source:'moteur',resume:res.resume,astuces:res.astuces,repas:res.repas});
}
async function genAI(){
  const slots=wanted(S.wk);if(!slots.length)return;
  const wish=($('#wish')?.value||'').trim();
  const prompt=`Tu es un chef et un planificateur de menus. Compose les repas de la semaine pour ce foyer.
${context(slots)}
Envies pour cette semaine : ${wish||'aucune en particulier'}.
Créneaux à remplir (un repas par créneau, utilise exactement ces codes dans "creneau") :
${slots.map(s=>s.id+' = '+JL[s.i]+' '+fdate(s.d)+' '+s.n).join('\n')}
Règles : varie protéines, féculents et cuisines ; réutilise un même produit frais dans plusieurs recettes pour limiter le gaspillage et le coût ; utilise d'abord le frigo ; recettes réalistes pour un soir de semaine. Recettes pour ${pers()} portions.
${FORMAT}
"resume" : 1 ou 2 phrases sur l'esprit de la semaine. "astuces" : 1 à 3 conseils courts (préparation à l'avance, restes, achats).`;
  S.gen={n:0,t:slots.length};S.genErr='';render();ctl=new AbortController();
  try{
    const j=await askJSON(prompt,SCHEMA_SEMAINE,{signal:ctl.signal,onText:t=>{const n=(t.match(/"creneau"/g)||[]).length;if(S.gen&&n!==S.gen.n){S.gen.n=n;const e=$('#gen-n');if(e)e.textContent=n+' repas sur '+S.gen.t+' prêts'}}});
    const ok=new Set(slots.map(s=>s.id)),seen=new Set();
    const repas=(j.repas||[]).map(x=>cleanMeal(x,ok)).filter(x=>x&&!seen.has(x.creneau)&&seen.add(x.creneau)).sort((a,b)=>a.creneau.localeCompare(b.creneau));
    if(!repas.length)throw new Error('Claude n\'a proposé aucun repas exploitable.');
    S.gen=null;
    if(repas.length<slots.length)S.genErr=`Claude a proposé ${repas.length} repas sur ${slots.length}.`;
    store.set('prefs',propId(),{at:Date.now(),source:'ia',resume:String(j.resume||''),astuces:arr(j.astuces,4),repas});
  }catch(e){S.gen=null;S.genErr=aiError(e);render()}
}
async function swapMeal(i){
  const prop=S.prefs[propId()],x=prop?.repas?.[i];if(!x)return;
  const others=prop.repas.filter((_,k)=>k!==i).map(r=>r.titre);
  let m=null;
  if(prop.source==='ia'&&aiReady()){
    S.one=i;render();
    try{
      const v=await askJSON(`Tu es un chef et un planificateur de menus.
${context([{d:new Date(x.creneau.split('|')[0]+'T12:00')}])}
Autres repas retenus cette semaine : ${others.join(' ; ')}.
Remplace uniquement le repas du créneau ${x.creneau} (${slotLab(x.creneau)}), actuellement « ${x.titre} », par une proposition vraiment différente, dans le budget d'un repas. Recette pour ${pers()} portions.
${FORMAT}`,SCHEMA_REPAS);
      m=cleanMeal({...v,creneau:x.creneau},new Set([x.creneau]));
    }catch(e){toast(aiError(e)||'Pas d\'autre idée pour le moment')}
    S.one=null;
  }else{
    const [k,n]=x.creneau.split('|'),d=new Date(k+'T12:00');
    m=swapOne(engineCtx([{id:x.creneau,k,n,i:(d.getDay()+6)%7,d}],''),x.creneau,others,x.titre);
  }
  const cur=S.prefs[propId()];
  if(m&&cur){const r=[...cur.repas];r[i]=m;store.set('prefs',propId(),{...cur,repas:r})}else render();
}
function validate(){
  const prop=S.prefs[propId()];if(!prop)return;
  const byDay={},byName=Object.fromEntries(recs().map(r=>[nkey(r.titre),r.id]));
  prop.repas.forEach(x=>{
    let id=x.id&&S.recipes[x.id]?x.id:byName[nkey(x.titre)];
    if(!id){id=uid();byName[nkey(x.titre)]=id;
      store.set('recipes',id,{titre:x.titre,temps:x.temps,portions:x.portions,cout:x.cout,tags:[...x.tags,...(prop.source==='ia'?['Claude']:[])].slice(0,5),ing:x.ing,etapes:x.etapes,img:x.img||'',at:Date.now()})}
    const [k,n]=x.creneau.split('|');(byDay[k]=byDay[k]||{...(S.plan[k]||{})})[n]={r:id};
  });
  Object.entries(byDay).forEach(([k,v])=>store.set('plan',k,v));
  store.del('prefs',propId());S.genErr='';
  toast(prop.repas.length+' repas planifiés, liste de courses prête');
}
async function ideasAI(){
  S.busy=true;S.ideaErr='';render();const p=prof();
  try{
    const v=await askJSON(`Tu es un chef qui aide à cuisiner ce qui reste à la maison. Propose 3 recettes différentes, en français, pour ${pers()} personnes.
Frigo et placard : ${stockL().map(s=>s.n+(s.q?' ('+s.q+')':'')+(s.vite?' [à finir vite]':'')).join(' ; ')}.
Envies : ${S.envies.join(', ')||'aucune'}. Régime : ${p.regimes.join(', ')||'aucun'}. À éviter : ${p.eviter||'rien'}. Saison : ${MOISL[new Date().getMonth()]}, en France.
Utilise au maximum ces produits, surtout ceux à finir vite, avec le moins d'achats possible. ${FORMAT}`,SCHEMA_RECETTES);
    const l=(v?.recettes||[]).filter(x=>x&&x.titre&&Array.isArray(x.ing)).slice(0,3)
      .map(x=>({titre:String(x.titre),temps:+x.temps||'',portions:+x.portions||pers(),cout:+x.cout||0,tags:[...arr(x.tags,3),'Claude'],ing:arr(x.ing),etapes:arr(x.etapes,8)}));
    if(!l.length)throw new Error('Aucune idée reçue.');S.ideas=l;
  }catch(e){S.ideaErr=aiError(e)}
  S.busy=false;render();
}

/* ---------- actions ---------- */
const A={
  tab:v=>{closeSheet();S.tab=v;try{history.replaceState(null,'','#'+v)}catch{}render()},
  wk:v=>{S.wk+=+v;S.genErr='';render()},
  pers:v=>{const p=Math.max(1,Math.min(12,pers()+ +v));store.set('prefs','main',{...(S.prefs.main||{}),pers:p})},
  slot:v=>{S.slot=v;S.pq='';openSheet(pickerHtml())},
  pick:v=>setSlot({r:v}),
  clear:()=>setSlot(null),
  close:closeSheet,
  rec:v=>showRecipe(v),
  scale:v=>{if(S.view)showRecipe(S.view.id,Math.max(1,S.view.p+ +v),true)},
  new:()=>openForm(),
  edit:v=>{const r=S.recipes[v];S.view=null;openForm({id:v,...toForm(r)})},
  del:v=>{undoItem={c:'recipes',id:v,o:S.recipes[v]};closeSheet();store.del('recipes',v);toast('Recette supprimée',true)},
  undo:()=>{if(undoItem){store.set(undoItem.c,undoItem.id,undoItem.o);undoItem=null}$('#toast').hidden=true},
  import:importSheet,
  impgo:()=>{const t=$('#imp').value;if(!t.trim())return;const r=parseRecipeText(t);if(!r.titre){toast('Aucun texte à analyser');return}openForm(toForm(r));toast('Vérifie la recette puis enregistre')},
  impai:async(v,b)=>{const t=$('#imp').value.trim();if(!t)return;b.disabled=true;b.innerHTML='<span class="spin"></span> Analyse…';
    try{const r=await askJSON(`Voici le texte d'une recette copié depuis une page web ou un message. Extrais-la en français : titre, temps total en minutes, nombre de portions, coût estimé en euros pour la recette entière, 2 ou 3 étiquettes courtes, ingrédients (un par ligne, quantité en premier, ex. "200 g de farine") et étapes courtes. Ignore tout ce qui n'est pas la recette (publicités, commentaires, menus du site).\n\nTexte :\n${t.slice(0,30000)}`,SCHEMA_RECETTE);
      openForm(toForm({...r,ing:arr(r.ing),etapes:arr(r.etapes),tags:arr(r.tags,3)}));toast('Vérifie la recette puis enregistre')}
    catch(e){toast(aiError(e)||'Analyse impossible');b.disabled=false;b.textContent='Analyser avec Claude'}},
  gen:genEngine,
  genai:genAI,
  stop:()=>{ctl?.abort();S.gen=null;render()},
  pview:v=>showProp(+v),
  pswap:v=>swapMeal(+v),
  pdel:v=>{const c=S.prefs[propId()];if(!c)return;const r=c.repas.filter((_,k)=>k!==+v);r.length?store.set('prefs',propId(),{...c,repas:r}):store.del('prefs',propId())},
  pok:validate,
  predo:()=>{store.del('prefs',propId());S.genErr=''},
  chk:v=>{const id=chkId(),s=new Set(S.prefs[id]?.k||[]);s.has(v)?s.delete(v):s.add(v);store.set('prefs',id,{k:[...s]})},
  item:v=>{const x=S.shop[v];store.set('shop',v,{...x,done:!x.done})},
  clean:()=>Object.entries(S.shop).forEach(([id,x])=>x.done&&store.del('shop',id)),
  ranger:()=>{const ck=new Set(S.prefs[chkId()]?.k||[]),have=new Set(Object.values(S.stock).map(s=>nkey(s.n)));let n=0;
    const add=(nm,q)=>{if(have.has(nkey(nm)))return;have.add(nkey(nm));store.set('stock',uid(),{n:nm,q,vite:false,at:Date.now()});n++};
    shopping().list.filter(x=>ck.has(x.id)).forEach(x=>add(x.n,fqShop(x.q,x.u)));
    Object.entries(S.shop).forEach(([id,x])=>{if(x.done){add(x.n,'');store.del('shop',id)}});
    store.del('prefs',chkId());toast(n?n+' produit'+(n>1?'s':'')+' rangé'+(n>1?'s':'')+' dans le frigo':'Déjà tout au frigo')},
  copy:async()=>{const ck=new Set(S.prefs[chkId()]?.k||[]);
    const t=[...shopping().list.filter(x=>!ck.has(x.id)&&!x.home).map(x=>'- '+(x.q!=null?fqShop(x.q,x.u)+' ':'')+x.n),...Object.values(S.shop).filter(x=>!x.done).map(x=>'- '+x.n)].join('\n');
    try{if(navigator.share&&matchMedia('(pointer:coarse)').matches){await navigator.share({title:'Courses',text:'Courses\n'+t})}else{await navigator.clipboard.writeText('Courses\n'+t);toast('Liste copiée')}}catch(e){if(e?.name!=='AbortError')toast('Copie refusée par le navigateur')}},
  vite:v=>{const x=S.stock[v];if(x)store.set('stock',v,{...x,vite:!x.vite})},
  sdel:v=>{undoItem={c:'stock',id:v,o:S.stock[v]};store.del('stock',v);toast('Produit retiré',true)},
  sclear:()=>{Object.keys(S.stock).forEach(id=>store.del('stock',id));toast('Frigo vidé')},
  envie:(v,b)=>{const i=S.envies.indexOf(v);i<0?S.envies.push(v):S.envies.splice(i,1);b.setAttribute('aria-pressed',i<0)},
  idea:()=>{S.ideaErr='';S.ideas=fridgeIdeas({recipes:recs(),profile:prof(),stock:stockL(),month:new Date().getMonth()+1},S.envies);render()},
  ideaai:ideasAI,
  take:v=>{const x=S.ideas?.[+v];if(!x||x.added)return;const {added,pourquoi,id,...r}=x;
    if(id&&S.recipes[id]){x.added=true;render();return}
    store.set('recipes',uid(),{...r,at:Date.now()});x.added=true;render();toast('Ajoutée à ton carnet')},
  // questionnaire
  obnext:()=>{const o=S.ob;obCommit({});o.i=Math.min(OB.length-1,o.i+1);renderGate.k=null;render()},
  obback:()=>{S.ob.i=Math.max(0,S.ob.i-1);render()},
  obgo:()=>{obCommit({onboarded:Date.now()});S.ob=null;S.tab='semaine';S.wk=0;try{history.replaceState(null,'','#semaine')}catch{}render();
    if(wanted(0).length&&!S.prefs[propId()])genEngine();toast('Profil enregistré : voici tes premiers menus')},
  obedit:v=>{obInit(v,true);render()},
  obredo:()=>{obInit('bienvenue');render()},
  obcancel:()=>{S.ob=null;render()},
  obsave:()=>{obCommit({});S.ob=null;render();toast('Enregistré')},
  obpers:v=>{S.ob.d.pers=+v;render()},
  obreg:v=>{const d=S.ob.d;d.regimes=[...d.regimes.filter(r=>!MAIN_REG.includes(r)),...(v?[v]:[])];render()},
  obres:v=>{S.ob.d.regimes=tog(S.ob.d.regimes,v);render()},
  obex:v=>{S.ob.d.exclus=tog(S.ob.d.exclus,v);render()},
  obmag:v=>{S.ob.d.magasin=v;render()},
  obprod:v=>{const d=S.ob.d,f=PROD[v]?.t==='f'?'fruits':'legumes';d[f]=tog(d[f],v);render()},
  obclear:v=>{S.ob.d[v]=[];render()},
  obstyle:v=>{S.ob.d.styles=tog(S.ob.d.styles,v);render()},
  obtemps:v=>{S.ob.d.temps=+v;render()},
  obniv:v=>{S.ob.d.niveau=v;render()},
  obbud:v=>{S.ob.d.budget=+v?String(v):'';render()},
  obday:v=>{const[f,i]=v.split('|');S.ob.d[f]=tog(S.ob.d[f],+i).sort();render()},
  // connexion
  aum:v=>{const e=document.getElementById('au-email')?.value;S.auth={...S.auth,m:v,err:'',msg:'',email:e??S.auth.email};render()},
  aushow:(v,b)=>{const i=document.getElementById(v);if(!i)return;const show=i.type==='password';i.type=show?'text':'password';b.textContent=show?'Masquer':'Afficher'},
  nplater:()=>{S.auth.err='';store.endRecovery()},
  pwsheet:()=>openSheet(sheetHead('Changer mon mot de passe')+`<form id="pw-f">${pwField('pw1','Nouveau mot de passe (8 caractères minimum)','new-password')}${pwField('pw2','Confirme-le','new-password')}<p style="margin-top:18px"><button class="btn wide">Enregistrer</button></p></form>`),
  // onglet Idées
  idmode:v=>{S.id.m=v;S.id.n=24;render()},
  idf:v=>{S.id.f=tog(S.id.f,v);S.id.n=24;render()},
  idmore:()=>{S.id.n+=24;render()},
  idre:()=>{S.id.seed++;render()},
  idview:v=>showIdea(v),
  idadd:v=>{const x=S.id.list?.[+v];if(!x)return;toCarnet(x);toast('Ajoutée à ton carnet');if(!$('#sheet').hidden)showIdea(v)},
  idplan:v=>planSheet(v),
  idslot:v=>{const x=S.id.list?.[S.id.open];if(!x)return;const rid=toCarnet(x),[k,n]=v.split('|');
    store.set('plan',k,{...(S.plan[k]||{}),[n]:{r:rid}});closeSheet();toast(x.titre+' : '+slotLab(v))},
  idxtra:v=>{S.id.extra=S.id.extra.filter(x=>x!==v);render()},
  // idées et fruits
  fytake:v=>{const x=S.fy?.[+v];if(!x||x.added)return;const {added,pourquoi,...r}=x;store.set('recipes',uid(),{...r,at:Date.now()});x.added=true;toast('Ajoutée à ton carnet')},
  fymore:()=>{S.fy=null;render()},
  addfruit:v=>{const h=shopHas(v);if(h)store.del('shop',h[0]);else store.set('shop',uid(),{n:v,done:false,at:Date.now()})},
  cook:async v=>{S.cook={id:v,i:0};S.view=null;renderCook();try{wake=await navigator.wakeLock?.request('screen')}catch{}},
  step:v=>{if(!S.cook)return;S.cook.i=Math.max(0,S.cook.i+ +v);renderCook()},
  timer:v=>{try{audio=audio||new (window.AudioContext||window.webkitAudioContext)();audio.resume?.()}catch{}
    try{if(window.Notification&&Notification.permission==='default')Notification.requestPermission()}catch{}
    const st=S.recipes[S.cook.id]?.etapes?.[S.cook.i]||'';S.timer={end:Date.now()+v*60000,label:st.slice(0,60)};renderCook()},
  tstop:()=>{S.timer=null;if(S.cook)renderCook()},
  aisave:()=>{const k=$('#ai-key').value.trim(),m=$('#ai-model').value;
    if(k&&!/^•+$/.test(k)){if(!/^sk-ant-/.test(k)){toast('Une clé API Claude commence par sk-ant-');return}setAiCfg({key:k,model:m})}else setAiCfg({model:m});
    toast('Réglages IA enregistrés');render()},
  aitest:async(v,b)=>{b.disabled=true;b.innerHTML='<span class="spin"></span> Test…';
    try{const r=await askJSON('Réponds avec {"ok": true}.',{type:'object',properties:{ok:{type:'boolean'}},required:['ok']});toast(r.ok?'La clé fonctionne':'Réponse inattendue')}
    catch(e){toast(aiError(e)||'Échec du test')}b.disabled=false;b.textContent='Tester'},
  aidel:()=>{setAiCfg({key:''});toast('Clé supprimée de cet appareil');render()},
  sync:async(v,b)=>{b.disabled=true;b.innerHTML='<span class="spin"></span> Synchronisation…';await store.syncNow();toast(store.status.status==='ok'?'Tout est à jour':'Synchronisation impossible')},
  logout:async()=>{S.ob=null;S.auth={m:'login',err:'',msg:'',busy:false,email:store.status.email};closeSheet();try{await store.logout()}catch{}render()},
  backup:async()=>{const t=JSON.stringify({app:'au-menu',v:2,at:new Date().toISOString(),data:store.exportAll()});
    try{await navigator.clipboard.writeText(t);toast('Sauvegarde copiée ('+Math.round(t.length/1024)+' Ko)')}catch{toast('Copie refusée par le navigateur')}},
  restore:()=>{const e=$('#restore');let o;try{o=JSON.parse(e.value)}catch{toast('Ce texte n\'est pas une sauvegarde valide');return}
    if(o?.app!=='au-menu'||typeof o.data!=='object'){toast('Ce texte n\'est pas une sauvegarde Au menu');return}
    let n=0;COLS.forEach(c=>{const d=o.data[c];if(d&&typeof d==='object')Object.entries(d).forEach(([id,v])=>{if(/^[\w.-]{1,80}$/.test(id)&&v&&typeof v==='object'){store.set(c,id,v);n++}})});
    e.value='';toast(n+' élément'+(n>1?'s':'')+' restauré'+(n>1?'s':''))},
  install:async()=>{const p=S.install;if(!p)return;p.prompt();await p.userChoice.catch(()=>{});S.install=null;render()}
};

document.addEventListener('click',e=>{
  if(e.target.id==='sheet'){closeSheet();return}
  const b=e.target.closest('[data-act]');if(!b||b.disabled)return;
  const f=A[b.dataset.act];if(f){e.preventDefault();f(b.dataset.v,b,e)}
});
document.addEventListener('submit',async e=>{
  e.preventDefault();const id=e.target.id;
  if(id==='rf'){const d=readForm();if(!d.titre.trim()){$('#f-titre').focus();return}
    const rid=d.id||uid(),old=S.recipes[rid]||{};
    store.set('recipes',rid,{...old,titre:d.titre.trim(),temps:+d.temps||'',portions:+d.portions||pers(),cout:+String(d.cout).replace(',','.')||0,tags:d.tags.split(',').map(x=>x.trim()).filter(Boolean),ing:lines(d.ing),etapes:lines(d.etapes),at:old.at||Date.now()});
    showRecipe(rid);toast('Recette enregistrée')}
  if(id==='shop-f'){const i=$('#shop-in'),v=i.value.trim();if(!v)return;i.value='';store.set('shop',uid(),{n:v,done:false,at:Date.now()});setTimeout(()=>$('#shop-in')?.focus())}
  if(id==='st-f'){const i=$('#st-in'),q=$('#st-q'),v=i.value.trim();if(!v)return;const qq=q.value.trim();i.value='';q.value='';store.set('stock',uid(),{n:v,q:qq,vite:false,at:Date.now()});setTimeout(()=>$('#st-in')?.focus())}
  if(id==='have-f'){const i=$('#have-in'),v=i.value.trim();if(!v)return;i.value='';S.id.extra=[...new Set([...S.id.extra,...v.split(/[,;]/).map(x=>x.trim()).filter(Boolean)])];render();setTimeout(()=>$('#have-in')?.focus())}
  if(id==='free-f'){const v=$('#free').value.trim();if(v)setSlot({t:v})}
  const mail=()=>{const m=($('#au-email')?.value||'').trim();S.auth.email=m;return m};
  if(id==='au-f'){const m=mail(),pw=$('#au-pw').value;if(!m||!pw)return;
    await authRun(async()=>{await store.signIn(m,pw);S.auth.m='login'})}
  if(id==='su-f'){const m=mail(),pw=$('#su-pw').value;if(!m)return;if(pw.length<8){S.auth.err='Mot de passe trop court : 8 caractères minimum.';render();return}
    await authRun(async()=>{const now=await store.signUp(m,pw);if(!now){S.auth.m='sent';S.auth.msg=`Un e-mail de confirmation a été envoyé à ${m}. Clique sur le lien qu'il contient, puis connecte-toi ici avec ton mot de passe.`}})}
  if(id==='fg-f'){const m=mail();if(!m)return;
    await authRun(async()=>{await store.resetPassword(m);S.auth.m='sent';S.auth.msg=`Un lien a été envoyé à ${m}. Ouvre-le : l'appli te demandera de choisir ton mot de passe.`})}
  if(id==='np-f'||id==='pw-f'){const a=$(id==='np-f'?'#np-pw':'#pw1').value,b=$(id==='np-f'?'#np-pw2':'#pw2').value;
    if(a.length<8){toast('8 caractères minimum');return}if(a!==b){toast('Les deux mots de passe sont différents');return}
    if(id==='np-f')await authRun(async()=>{await store.setPassword(a);toast('Mot de passe enregistré')});
    else try{await store.setPassword(a);closeSheet();toast('Mot de passe enregistré')}catch(err){toast(authMsg(err))}}
});
document.addEventListener('input',e=>{
  const t=e.target,id=t.id;
  if(id==='q'){S.q=t.value;$('#rlist').innerHTML=listHtml()}
  if(id==='pq'){S.pq=t.value;$('#plist').innerHTML=pickList()}
  if(id==='idq'){S.id.q=t.value;S.id.n=24;clearTimeout(S.id.t);S.id.t=setTimeout(()=>{const l=$('#idlist');if(!l)return;const tmp=document.createElement('div');tmp.innerHTML=vIdees();l.replaceWith(tmp.querySelector('#idlist'))},250)}
  if(S.ob){const d=S.ob.d;
    if(id==='ob-prenom')d.prenom=t.value.trim();
    if(id==='ob-eviter')d.eviter=t.value;
    if(id==='ob-mag'){d.magasin=t.value.trim();document.querySelectorAll('.mg').forEach(b=>b.setAttribute('aria-pressed','false'))}
    if(id==='ob-bud'){d.budget=t.value;document.querySelectorAll('[data-act=obbud]').forEach(b=>b.setAttribute('aria-pressed',String(!+t.value&&b.dataset.v==='0')))}}
});
document.addEventListener('change',e=>{if(e.target.id==='p-restes')saveProf({restes:e.target.checked},true)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#sheet').hidden)closeSheet()});
addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(TABS.includes(h)&&h!==S.tab){S.tab=h;render()}});
addEventListener('beforeinstallprompt',e=>{e.preventDefault();S.install=e;if(S.tab==='profil')render()});
setInterval(()=>{if(S.timer)updTimer()},1000);

/* ---------- démarrage ---------- */
{const h=location.hash.slice(1);S.tab=TABS.includes(h)?h:'semaine'}
render();
store.connect();
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('sw.js').catch(console.warn);
