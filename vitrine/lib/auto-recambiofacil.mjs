const root='https://www.recambiofacil.com/fr-fr/buscador';
export const isRecambiofacilDomain=url=>!!url&&/(^|\.)recambiofacil\.com$/i.test(url.hostname);
// Public, user-initiated external lookup: never a paid listing, API query, or fitment check.
export function recambiofacilCatalogue(criteria){
 if(criteria?.zone!=='monde'||!['automobile','collection','agricole'].includes(criteria.vehicleType))return null;
 const supplied=String(criteria.ref||'').trim();
 if(!/^[a-z0-9][a-z0-9 .-]{3,30}$/i.test(supplied))return null;
 const ref=supplied.toUpperCase().replace(/[ .-]/g,'');
 if(ref.length<5||ref.length>20||!/\d/.test(ref)||/^[A-HJ-NPR-Z0-9]{17}$/.test(ref)||/^0[1-9]\d{8}$/.test(ref))return null;
 // Only the OEM reference is included; no VIN, contact details or vehicle information.
 const url=new URL(root);
 url.searchParams.set('ref',ref);
 return {reference:ref,url:url.href};
}
