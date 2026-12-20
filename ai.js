// IA optionnelle : appelle l'API Claude directement depuis l'appareil avec la clé API
// de l'utilisateur (gardée uniquement sur cet appareil). SDK officiel @anthropic-ai/sdk.
const SDK = 'https://esm.sh/@anthropic-ai/sdk@1.17.0';
const HELPER = 'https://esm.sh/@anthropic-ai/sdk@1.17.0/helpers/json-schema';
const KEY = 'aumenu-ai';

export const MODELES = [
  { id: 'claude-opus-5-5', nom: 'Claude Opus 5.5 (le plus capable)' },
  { id: 'claude-sonnet-5-5', nom: 'Claude Sonnet 5.5 (plus économique)' },
  { id: 'claude-haiku-5-5', nom: 'Claude Haiku 5.5 (le moins cher, plus simple)' }
];

export function aiCfg(){ try{ return { model: 'claude-opus-5-5', key: '', ...(JSON.parse(localStorage.getItem(KEY) || '{}')) } }catch{ return { model: 'claude-opus-5-5', key: '' } } }
export function setAiCfg(o){ localStorage.setItem(KEY, JSON.stringify({ ...aiCfg(), ...o })) }
export const aiReady = () => !!aiCfg().key;

let mods = null;
async function load(){
  if(!mods){ const [a,h] = await Promise.all([import(SDK), import(HELPER)]); mods = { Anthropic: a.default, jsonSchemaOutputFormat: h.jsonSchemaOutputFormat } }
  return mods;
}

/**
 * Demande à Claude une réponse JSON conforme au schéma.
 * onText(texte) reçoit le texte au fil de l'écriture (pour afficher la progression).
 */
export async function askJSON(prompt, schema, { onText, signal } = {}){
  const { key, model } = aiCfg();
  if(!key) throw new Error('Aucune clé API Claude enregistrée.');
  const { Anthropic, jsonSchemaOutputFormat } = await load();
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
  const fmt = jsonSchemaOutputFormat(schema);
  const params = {
    model, max_tokens: 32000,
    output_config: { effort: 'medium', format: { type: fmt.type, schema: fmt.schema } },
    messages: [{ role: 'user', content: prompt }]
  };
  const withFallback = model !== 'claude-haiku-5-5';
  const run = async fb => {
    const stream = fb
      ? client.beta.messages.stream({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }, { signal })
      : client.messages.stream(params, { signal });
    if(onText) stream.on('text', (_d, snap) => onText(snap));
    return stream.finalMessage();
  };
  let msg;
  try{ msg = await run(withFallback) }
  catch(e){
    // Compte ou modèle sans repli côté serveur : une seule nouvelle tentative, sans.
    if(withFallback && e?.status === 400 && /fallback/i.test(e?.message || '')) msg = await run(false);
    else throw e;
  }
  if(msg.stop_reason === 'refusal') throw new Error('Claude a refusé cette demande.');
  if(msg.stop_reason === 'max_tokens') throw new Error('Réponse trop longue : demande moins de repas à la fois.');
  const text = msg.content.filter(b => b.type === 'text').map(b => b.text).join('');
  return JSON.parse(text);
}

export function aiError(e){
  if(e?.name === 'AbortError' || /abort/i.test(e?.message || '')) return '';
  const s = e?.status;
  if(s === 401) return 'Clé API refusée : vérifie-la dans Profil → Intelligence artificielle.';
  if(s === 429) return 'Trop de demandes ou limite atteinte : réessaie dans un moment.';
  if(s === 400 && /credit|balance/i.test(e?.message || '')) return 'Crédit API épuisé : recharge ton compte sur platform.claude.com.';
  if(s >= 500 || s === 529) return 'Le service Claude est momentanément indisponible. Le moteur intégré reste utilisable.';
  if(!navigator.onLine) return 'Pas de connexion internet : utilise le moteur intégré.';
  return e?.message || 'Claude n\'a pas pu répondre.';
}

const MEAL = {
  type: 'object',
  properties: {
    creneau: { type: 'string' }, id: { type: 'string' }, titre: { type: 'string' }, temps: { type: 'integer' }, portions: { type: 'integer' },
    cout: { type: 'number' }, pourquoi: { type: 'string' }, tags: { type: 'array', items: { type: 'string' } },
    ing: { type: 'array', items: { type: 'string' } }, etapes: { type: 'array', items: { type: 'string' } }, frigo: { type: 'array', items: { type: 'string' } }
  },
  required: ['creneau','id','titre','temps','portions','cout','pourquoi','tags','ing','etapes','frigo']
};
export const SCHEMA_SEMAINE = { type: 'object', properties: { resume: { type: 'string' }, repas: { type: 'array', items: MEAL }, astuces: { type: 'array', items: { type: 'string' } } }, required: ['resume','repas','astuces'] };
export const SCHEMA_REPAS = MEAL;
const RECIPE = { type: 'object', properties: { titre: { type: 'string' }, temps: { type: 'integer' }, portions: { type: 'integer' }, cout: { type: 'number' }, tags: { type: 'array', items: { type: 'string' } }, ing: { type: 'array', items: { type: 'string' } }, etapes: { type: 'array', items: { type: 'string' } } }, required: ['titre','temps','portions','cout','tags','ing','etapes'] };
export const SCHEMA_RECETTES = { type: 'object', properties: { recettes: { type: 'array', items: RECIPE } }, required: ['recettes'] };
export const SCHEMA_RECETTE = RECIPE;
