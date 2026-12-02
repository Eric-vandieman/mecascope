import {inspectProBilling} from '../lib/pro-billing-readiness.mjs';
// Lecture seule : aucune session Stripe, facture ou crédit créé.
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET')return res.status(405).json({ok:false});
 const {stripe,database}=await inspectProBilling();
 return res.status(200).json({ready:stripe&&database,stripe,database});
}
