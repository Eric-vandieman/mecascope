import {createHmac} from 'node:crypto';
import {intakeRecord} from './intake-request.mjs';

const clean=(value,n)=>typeof value==='string'?value.trim().replace(/[\x00-\x1f\x7f]+/g,' ').slice(0,n):'';
const bad=message=>Object.assign(Error(message),{validation:true});
export function adminClientIntake(data,secret){
 if(!data||typeof data!=='object'||Array.isArray(data)||JSON.stringify(data).length>13500)
  throw bad('Formulaire non valide.');
 const prospect=data.prospect===true;
 const clientType=typeof data.clientType==='string'?data.clientType.trim():'';
 const firstName=clean(data.firstName,60),lastName=clean(data.lastName,60),email=clean(data.email,254).toLowerCase();
 const phone=clean(data.phone,30).replace(/[\s().-]/g,'');
 const company=clientType==='professionnel'?clean(data.company,120):'';
 const siret=clientType==='professionnel'?clean(data.siret,24).replace(/\s/g,''):'';
 if((!prospect&&(!firstName||!lastName||!email||!phone))||
    (email&&(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)||/@(?:sessions\.mecascope\.fr|invalid\.local)$/.test(email)))||
    (phone&&!/^\+?[0-9]{9,15}$/.test(phone)))
  throw bad('Renseignez le prénom, le nom, l’e-mail et un téléphone valides.');
 if((clientType||!prospect)&&!['particulier','professionnel'].includes(clientType)||siret&&!/^\d{14}$/.test(siret))
  throw bad('Vérifiez le type de client et le SIRET si vous le renseignez.');
 const contact={firstName,lastName,email,phone,clientType,company,siret};
 if(prospect){
  const prospectSource=clean(data.prospectSource,20),followupDate=clean(data.followupDate,10),prospectNote=clean(data.prospectNote,500);
  if(!['leboncoin','telephone','email','autre'].includes(prospectSource))throw bad('Vérifiez l’origine du prospect.');
  if(followupDate){
   const parsed=new Date(followupDate+'T12:00:00Z');
   if(!/^\d{4}-\d{2}-\d{2}$/.test(followupDate)||!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==followupDate||followupDate<'2000-01-01'||followupDate>'2100-12-31')throw bad('Indiquez une date de relance valide.');
  }
  Object.assign(contact,{prospect:true,prospectSource,followupDate,prospectNote});
 }
 const validNonce=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(data.nonce||'');
 const signature=seed=>createHmac('sha256',secret).update(JSON.stringify(seed)).digest('hex');
 const dossierId=d=>d.slice(0,8)+'-'+d.slice(8,12)+'-4'+d.slice(13,16)+'-a'+d.slice(17,20)+'-'+d.slice(20,32);
 if(data.kind==='contact'){
  if(!prospect)return {p_contact:contact,p_dossier:null};
  if(!validNonce)throw bad('Rouvrez le formulaire avant de créer le prospect.');
  const id=dossierId(signature(['admin-prospect-v1',data.nonce,contact]));
  return {p_contact:contact,p_dossier:{id,reference:'MEC-PROSP-'+id.replaceAll('-','').slice(0,12).toUpperCase(),details:{_meca_intake_kind:'prospect'}}};
 }
 if(!['part','vehicle'].includes(data.kind)||!validNonce)
  throw bad('Choisissez une prestation.');
 const options={directAdmin:true,prospect};
 const base={...data,...contact,criteriaVersion:2};
 const provisional=intakeRecord(base,undefined,undefined,options);
 const {_meca_reply_due_at,...criteria}=provisional.details;
 const id=dossierId(signature(['admin-intake-v1',data.nonce,contact,criteria]));
 const row=intakeRecord(base,id,undefined,options);
 return {p_contact:contact,p_dossier:{id,reference:row.reference,details:row.details}};
}
