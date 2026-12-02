// Validation des coordonnées de suivi avant le lancement d'une recherche.
export function validateAutoContact(data={}){
 const nom=typeof data.contact==='string'?data.contact.trim():'';
 const email=typeof data.email==='string'?data.email.trim().toLowerCase():'';
 const telephone=typeof data.phone==='string'?data.phone.trim():'';
 if(nom.length<2||nom.length>120||/[\u0000-\u001f\u007f]/u.test(nom))
  return {error:'Renseignez le nom du demandeur (2 à 120 caractères).'};
 if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||/@sessions\.mecascope\.fr$/i.test(email))
  return {error:'Renseignez une adresse e-mail valide pour le suivi de votre recherche.'};
 const digits=telephone.replace(/\D/g,'');
 if(telephone&&(!/^\+?[0-9 ().-]{9,22}$/.test(telephone)||digits.length<9||digits.length>15))
  return {error:'Indiquez un téléphone valide (9 à 15 chiffres) ou laissez le champ vide.'};
 return {nom,email,telephone};
}

// Pour le paiement web : identité + au moins un moyen de contact.
export function validateCheckoutContact(data={}){
 const nom=typeof data.nom==='string'?data.nom.trim():'';
 const prenom=typeof data.prenom==='string'?data.prenom.trim():'';
 const email=typeof data.email==='string'?data.email.trim().toLowerCase():'';
 const telephone=typeof data.telephone==='string'?data.telephone.trim():'';
 const nameOk=s=>s.length>=1&&s.length<=100&&/\p{L}/u.test(s)&&!/[\u0000-\u001f\u007f]/u.test(s);
 const emailOk=email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&!/@sessions\.mecascope\.fr$/i.test(email);
 const digits=telephone.replace(/\D/g,'');
 const phoneOk=/^\+?[0-9 ().-]{9,22}$/.test(telephone)&&digits.length>=9&&digits.length<=15;
 if(!nameOk(nom)||!nameOk(prenom))return {error:'Renseignez votre nom et votre prénom.'};
 if(!email&&!telephone)return {error:'Renseignez au moins une adresse e-mail ou un numéro de téléphone.'};
 if(email&&!emailOk)return {error:'Corrigez votre adresse e-mail ou laissez-la vide si vous indiquez un téléphone valide.'};
 if(telephone&&!phoneOk)return {error:'Corrigez votre numéro de téléphone ou laissez-le vide si vous indiquez un e-mail valide.'};
 return {nom,prenom,email,telephone};
}
