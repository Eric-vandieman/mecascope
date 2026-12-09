import {createHmac} from 'node:crypto';
import {intakeRecord} from './intake-request.mjs';

const clean=(value,n)=>typeof value==='string'?value.trim().replace(/[\x00-\x1f\x7f]+/g,' ').slice(0,n):'';
const bad=message=>Object.assign(Error(message),{validation:true});
export function adminClientIntake(data,secret){
 if(!data||typeof data!=='object'||Array.isArray(data)||JSON.stringify(data).length>13500)
  throw bad('Formulaire non valide.');
 const {clientType}=data;
 const firstName=clean(data.firstName,60),lastName=clean(data.lastName,60),email=clean(data.email,254).toLowerCase();
 const phone=clean(data.phone,30).replace(/[\s().-]/g,'');
 const company=clientType==='professionnel'?clean(data.company,120):'';
 const siret=clientType==='professionnel'?clean(data.siret,24).replace(/\s/g,''):'';
 if(!firstName||!lastName||!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)||/@(?:sessions\.mecascope\.fr|invalid\.local)$/.test(email)||!/^\+?[0-9]{9,15}$/.test(phone))
  throw bad('Renseignez le prénom, le nom, l’e-mail et un téléphone valides.');
 if(!['particulier','professionnel'].includes(clientType)||siret&&!/^\d{14}$/.test(siret))
  throw bad('Vérifiez le type de client et le SIRET si vous le renseignez.');
 const contact={firstName,lastName,email,phone,clientType,company,siret};
 if(data.kind==='contact')return {p_contact:contact,p_dossier:null};
 if(!['part','vehicle'].includes(data.kind)||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(data.nonce||''))
  throw bad('Choisissez une prestation.');
 const options={directAdmin:true};
 const base={...data,...contact,criteriaVersion:2};
 const provisional=intakeRecord(base,undefined,undefined,options);
 const {_meca_reply_due_at,...criteria}=provisional.details;
 const digest=createHmac('sha256',secret).update(JSON.stringify(['admin-intake-v1',data.nonce,contact,criteria])).digest('hex');
 const id=digest.slice(0,8)+'-'+digest.slice(8,12)+'-4'+digest.slice(13,16)+'-a'+digest.slice(17,20)+'-'+digest.slice(20,32);
 const row=intakeRecord(base,id,undefined,options);
 return {p_contact:contact,p_dossier:{id,reference:row.reference,details:row.details}};
}
