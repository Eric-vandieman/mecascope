import {createHash} from 'node:crypto';
import {computeAutoReport} from './recherche-autonome-task.mjs';

export const syntheticCriteria=Object.freeze({
 vehicleType:'automobile',brand:'Audi',model:'A3',year:'2009',part:'Moteur lève-vitre avant droit',
 ref:'8P0959802M',zone:'france',formule_voulue:'990'
});

export function makeOpenAIProbe({env=process.env,fetcher=(...a)=>fetch(...a),compute=computeAutoReport}={}){
 return async function probe(req,res){
  res.setHeader('Cache-Control','private, no-store');
  const deny=()=>res.status(404).json({message:'Indisponible'});
  const ticket=String(req.headers['x-meca-probe']||'');
  if(req.method!=='POST'||!/^[a-f0-9]{64}$/.test(ticket)||env.MECASCOPE_OPENAI_WEB_MODE!=='admin')return deny();
  const base=String(env.SUPABASE_URL||'').replace(/\/$/,'');
  const service=env.SUPABASE_SERVICE_ROLE_KEY;
  if(!base||!service)return deny();
  try{
   const r=await fetcher(base+'/rest/v1/rpc/meca_openai_probe_utiliser',{
    method:'POST',headers:{apikey:service,...(service.startsWith('eyJ')?{Authorization:'Bearer '+service}:{}),'Content-Type':'application/json'},
    body:JSON.stringify({p_empreinte:createHash('sha256').update(ticket).digest('hex')}),signal:AbortSignal.timeout(3500)});
   if(!r.ok||await r.json()!==true)return deny();
  }catch{return deny();}
  if(!env.OPENAI_API_KEY)return res.status(503).json({statut:'cle_absente'});
  try{
   const report=await compute(syntheticCriteria,{context:'admin'});
   return res.status(200).json({statut:report.recherche_openai?.statut||'non_active',openai_appels:report.appels_api?.openai_web||0,
    openai_fiches:report.recherche_openai?.fiches_verifiees||0,
    openai_pistes_ajoutees:report.recherche_openai?.pistes_ajoutees||0,
    openai_liens_admissibles:report.recherche_openai?.liens_admissibles||0,
    pistes_totales:Array.isArray(report.pistes)?report.pistes.length:0});
  }catch{return res.status(503).json({statut:'moteur_indisponible'});}
 };
}
export default makeOpenAIProbe();
