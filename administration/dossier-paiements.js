(function(){
 'use strict';
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
 const dates=new Intl.DateTimeFormat('fr-FR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Paris'});
 const money=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});
 const amount=n=>Number.isSafeInteger(n)&&n>=0?money.format(n/100):'';
 const date=v=>v&&Number.isFinite(Date.parse(v))?dates.format(new Date(v)):'';
 const joined=(...values)=>values.filter(Boolean).join(' · ');
 const line=(label,text)=>({label,text});
 const webLink=row=>{
  const id=row?.details?._meca_web_recherche;
  return uuid.test(id||'')?id:null;
 };
 const humanLines=row=>{
  const d=row.details||{}, hold=row.mode_paiement==='empreinte';
  const lines=[];
  if(hold){
   const state=row.empreinte_statut;
   const authorized=amount(row.empreinte_montant_centimes);
   if(state==='autorisee') lines.push(line('Empreinte bancaire',joined('Autorisée, sans débit',authorized,date(row.empreinte_autorisee_le))));
   else if(state==='capturee') lines.push(line('Empreinte bancaire',joined('Montant encaissé',date(row.empreinte_capturee_le))));
   else if(state==='annulee') lines.push(line('Empreinte bancaire',joined('Annulée / libérée',date(row.empreinte_annulee_le))));
   else if(state==='expiree') lines.push(line('Empreinte bancaire','Expirée'));
   else if(state==='renouvellement_requis') lines.push(line('Empreinte bancaire','Renouvellement requis'));
   else lines.push(line('Empreinte bancaire','Pas d’autorisation confirmée'));
   if(state==='capturee'&&authorized) lines.push(line('Montant de l’autorisation initiale',authorized+' (pas nécessairement le montant encaissé)'));
   if(!authorized&&amount(d._meca_human_hold_max_centimes)) lines.push(line('Plafond prévu',amount(d._meca_human_hold_max_centimes)+' (non encaissé)'));
  }else if(row.mode_paiement==='paiement_direct'){
   lines.push(line('Paiement des frais de recherche',row.remboursementConfirme?'Remboursés intégralement':row.remboursementEnCours?'Remboursement en cours de confirmation':row.initial_paid_at?joined('Réglés',date(row.initial_paid_at)):'Non confirmé'));
   const scheduled=d._meca_devis_debut_prevu_le;
   if(row.initial_paid_at&&Date.parse(scheduled)>Date.now()&&!row.remboursementConfirme)
    lines.push(line('Démarrage de la mission','Ne pas démarrer avant le '+date(scheduled)+' (délai de rétractation).'));
  }else if(row.mode_paiement==='acompte_solde'||row.initial_paid_at||row.solde_paid_at){
   lines.push(line('Acompte',row.initial_paid_at?joined('Réglé',date(row.initial_paid_at)):'Non confirmé'));
   lines.push(line('Solde',row.solde_paid_at?joined('Réglé',date(row.solde_paid_at)):'Non confirmé'));
  }else{
   lines.push(line('Paiement humain','Mode de paiement non confirmé'));
  }
  if(amount(row.devis_total_personnalise_centimes))lines.push(line('Base proposée au devis',amount(row.devis_total_personnalise_centimes)+' (pas un encaissement)'));
  if(webLink(row)&&amount(d._meca_web_credit_centimes)&&d._meca_web_credit_centimes>0)
   lines.push(line('Déduction Web prévue au devis',amount(d._meca_web_credit_centimes)+' (voir le règlement Web ci-dessous)'));
  if(['24h','48h'].includes(row.express_option))lines.push(line('Express '+row.express_option.replace('h',' h'),row.express_validee===true?'Option validée au dossier ; règlement séparé non vérifié':'Option demandée ; non validée'));
  if(row.reservation_option===true)lines.push(line('Réservation fournisseur',joined(row.reservation_validee===true?'Option validée au dossier ; règlement séparé non vérifié':'Option demandée ; non validée',amount(d._meca_reservation_devis_centimes))));
  if(d._meca_livraison_souhaitee===true||d._meca_livraison_confirmee===true)lines.push(line('Gestion de la livraison',d._meca_livraison_confirmee===true?'Option confirmée au dossier ; règlement séparé non vérifié':'Option demandée ; non confirmée'));
  return lines;
 };
 const paymentRow=(label,item,field)=>{
  const when=date(item.payee_le),price=amount(item[field]),status=item.statut;
  if(status==='remboursee')return line(label,joined('Remboursé',price,when?'Paiement initial : '+when:''));
  if(status==='payee'&&when)return line(label,joined('Réglé',price,when));
  return line(label,joined('Règlement non confirmé',price?'Montant prévu : '+price:''));
 };
 const webLines=(id,data)=>{
  if(!id)return [line('Règlement Web','Aucun règlement Web lié / non vérifié')];
  if(data?.id!==id)return [line('Règlement Web','Recherche liée ; règlement non vérifié')];
  const baskets=Array.isArray(data.paniers)?data.paniers.filter(x=>['payee','remboursee'].includes(x.statut)):[],
   orders=Array.isArray(data.commandes)?data.commandes:[],complements=Array.isArray(data.complements)?data.complements:[];
  // The aggregate basket and its order/components describe the same settlement.
  const lines=baskets.length?baskets.map(x=>paymentRow('Panier Web total',x,'montant_total_centimes')):
   [...orders.map(x=>paymentRow('Commande Web',x,'montant_centimes')),...complements.map(x=>paymentRow('Complément lié',x,'prix_centimes'))];
  return lines.length?lines:[line('Règlement Web','Recherche liée ; aucun règlement enregistré')];
 };
 const passiveLines=p=>{
  if(!p)return [line('Proposition à 7,90 €','Aucune proposition passive enregistrée')];
  if(p.statut==='paye'&&p.paiement_confirme_le)return [line('Lien fournisseur',joined('7,90 € réglés',date(p.paiement_confirme_le)))];
  if(p.statut==='offre_envoyee'&&p.proposition_envoyee_le)return [line('Proposition à 7,90 €',joined('Envoyée ; aucun règlement confirmé',date(p.proposition_envoyee_le)))];
  if(p.statut==='offre_envoyee')return [line('Proposition à 7,90 €','Envoi non confirmé ; aucun règlement confirmé')];
  if(p.statut==='piste_a_verifier')return [line('Proposition à 7,90 €','En préparation ; aucun règlement confirmé')];
  if(p.statut==='cloture')return [line('Proposition à 7,90 €','Dossier passif clôturé')];
  return [line('Proposition à 7,90 €','Pas de proposition envoyée')];
 };
 const post=async(path,body)=>{
  const response=await fetch(path,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!response.ok)throw Error('État non vérifié');
  return response.json();
 };
 function create(){
  const element=document.createElement('section');element.className='meca-dossier-payments';
  let generation=0;
  function block(title,lines){
   const article=document.createElement('article');article.className='meca-dossier-payments-card';
   const header=document.createElement('h3');header.textContent=title;
   const dl=document.createElement('dl');
   for(const {label,text} of lines){
    const row=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=label;dd.textContent=text;row.append(dt,dd);dl.append(row);
   }
   article.append(header,dl);return article;
  }
  async function open(row){
   const seq=++generation;
   element.replaceChildren();
   if(!uuid.test(row?.id||''))return;
   if(['vehicle','inspection'].includes(row?.details?._meca_intake_kind))return;
   const linked=webLink(row);
   const human=block('Recherche humaine',humanLines(row));
   const web=block('Recherche Web automatique',linked?[line('Règlement Web','Vérification en cours…')]:webLines(null,null));
   const passive=block('Recherche passive',[line('Proposition à 7,90 €','Vérification en cours…')]);
   element.append(human,web,passive);
   await Promise.all([
    !row.mode_paiement&&row.type_dossier!=='professionnel'?post('/api/empreinte',{action:'list'}).then(data=>{
     const state=Array.isArray(data?.dossiers)?data.dossiers.find(item=>item.id===row.id):null;
     if(state&&generation===seq)human.replaceWith(block('Recherche humaine',humanLines({...row,...state})));
    }).catch(()=>{}):null,
    linked?post('/api/prix-piece',{action:'auto-client-detail',id:linked}).then(data=>{
     if(generation===seq)web.replaceWith(block('Recherche Web automatique',webLines(linked,data?.dossier)));
    }).catch(()=>{if(generation===seq)web.replaceWith(block('Recherche Web automatique',webLines(linked,null)));}):null,
    post('/api/passif',{action:'offer-context',dossier_id:row.id}).then(result=>{
     if(result?.ok!==true||result.dossier?.id!==row.id)throw Error('Dossier non vérifié');
     if(generation===seq)passive.replaceWith(block('Recherche passive',passiveLines(result.passif)));
    }).catch(()=>{if(generation===seq)passive.replaceWith(block('Recherche passive',[line('Proposition à 7,90 €','État du paiement passif non vérifié')]));})
   ]);
  }
  return {element,open};
 }
 if(typeof window!=='undefined')window.mecaDossierPayments=create;
 if(typeof module!=='undefined')module.exports={webLink,humanLines,webLines,passiveLines,create};
})();
