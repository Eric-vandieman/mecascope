// Contrôle production en lecture seule. La readiness utilise les mêmes tarifs que Checkout.
import {inspectProBilling} from '../lib/pro-billing-readiness.mjs';
const result=await inspectProBilling();
console.log('BILLING PREFLIGHT',JSON.stringify(result));
if(!result.database||!result.stripe)process.exitCode=1;
