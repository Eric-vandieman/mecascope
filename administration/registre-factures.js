(()=>{
 'use strict';
 const route='/admin/factures';
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
 const dates=new Intl.DateTimeFormat('fr-FR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Paris'});
 const money=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});
 const stateNames={paid:'Réglée',open:'En attente',void:'Annulée',uncollectible:'Irrécouvrable',preparation:'Émise · suivi à confirmer'};
 const mk=(tag,text='',cls='')=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text)el.textContent=text;return el};
 const button=(label,fn)=>{const b=mk('button',label,'btn dark small');b.type='button';b.onclick=fn;return b};
 const linked=(label,href)=>{const a=mk('a',label,'btn dark small');a.href=href;return a};
 const markDate=value=>{
  const date=new Date(value||'');
  if(!Number.isFinite(date.getTime()))return mk('span','—');
  const label=mk('time',dates.format(date));label.dateTime=date.toISOString();return label;
 };
 async function call(path,payload){
  const res=await fetch(path,{method:'POST',credentials:'same-origin',cache:'no-store',
   headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const data=await res.json().catch(()=>({}));
  if(!res.ok)throw Error(data.message||'Données momentanément indisponibles.');
  return data;
 }
 let countSequence=0;
 const read=(operation,opts={})=>call('/api/reporting',{action:'invoice_registry',operation,...opts});
 function badge(n){
  const el=document.querySelector('.meca-factures-unread');
  if(!el||!Number.isSafeInteger(n)||n<0)return;
  el.hidden=!n;el.textContent=n?String(n):'';
  const link=el.closest('a');
  if(link)link.setAttribute('aria-label',n?'Facture · '+n+' règlement'+(n>1?'s':'')+' à consulter':'Facture');
 }
 async function refreshBadge(){
  const req=++countSequence;
  try{const data=await read('count');if(req===countSequence)badge(data.unread);}catch{}
 }
 window.mecaInstallInvoiceRegistry=(layout)=>{
  layout.pages[route]='<main class="main"><div class="pagehead"><h1>Facture</h1><p class="muted">Factures émises, règlements et suivi client.</p></div><div id="meca-invoice-registry"></div></main>';
  const nav=mk('a');nav.href='#'+route;nav.setAttribute('aria-label','Facture');
  const icon=mk('span','€','mark');icon.setAttribute('aria-hidden','true');
  const counter=mk('span','','meca-factures-unread');counter.hidden=true;counter.setAttribute('aria-hidden','true');
  nav.append(icon,mk('span','Facture','side-label'),counter);
  const target=document.querySelector('.side a[href="#/admin/notifications"]');
  const logout=document.querySelector('.side a[data-logout]');
  if(target)target.after(nav);else if(logout)logout.before(nav);else document.querySelector('.side')?.append(nav);
  const interval=setInterval(()=>{if(!nav.isConnected){clearInterval(interval);return}if(document.visibilityState==='visible')void refreshBadge()},25000);
  document.addEventListener('visibilitychange',()=>{if(nav.isConnected&&document.visibilityState==='visible')void refreshBadge()});
  void refreshBadge();
 };
 window.mecaInvoiceRegistry=async(main,params)=>{
  const root=main.querySelector('#meca-invoice-registry');
  const tools=mk('div','','meca-invoice-filters');
  const search=mk('input');search.type='search';search.placeholder='Nom, n° de facture ou de devis…';search.maxLength=120;search.setAttribute('aria-label','Rechercher une facture');
  const filter=mk('select');filter.setAttribute('aria-label','État du règlement');
  for(const [v,t] of [['tous','Toutes les factures'],['paid','Réglées'],['open','En attente']])filter.add(new Option(t,v));
  if(['open','paid'].includes(params.get('filtre')))filter.value=params.get('filtre');
  const result=mk('p','','muted');result.setAttribute('role','status');
  const list=mk('div','','meca-invoice-grid');
  const detail=mk('section','','panel meca-invoice-detail');detail.hidden=true;
  const pages=mk('div','','meca-invoice-actions');
  tools.append(search,filter,button('Actualiser',()=>load()));
  root.append(tools,result,detail,list,pages);
  let page=1,request=0,openId='',getPdfSeq=0,queryTimer,pdfURL='',savedFocus=null;
  const deepId=params.get('facture');
  const rowMatches=id=>uuid.test(String(id||''));
  const purchaseStage=row=>row.vehicule_etape==='vehicule_depart'||row.inspection_etape==='acompte'||row.acompte_document?'Acompte / démarrage':
   row.vehicule_etape==='vehicule_solde'||row.inspection_etape==='solde'?'Solde':'';
  const paid=row=>row.statut==='paid'&&!!row.regle_le;
  const state=row=>paid(row)?'Réglée':row.statut==='paid'?'Règlement à confirmer':stateNames[row.statut]||'Émise';
  const label=row=>row.reference_mensuelle||row.numero_stripe||'Facture émise';
  const amount=row=>Number.isSafeInteger(row.montant_centimes)?money.format(row.montant_centimes/100):'—';
  const value=(k,v)=>{const wrap=mk('div');wrap.append(mk('dt',k),typeof v==='string'?mk('dd',v):mk('dd'));if(v instanceof Node)wrap.lastChild.append(v);return wrap};
  function clearPdf(){if(pdfURL)URL.revokeObjectURL(pdfURL);pdfURL='';getPdfSeq++;}
  const release=()=>{clearPdf();clearTimeout(queryTimer);};
  window.addEventListener('hashchange',release,{once:true});
  function reset(){
   openId='';clearPdf();detail.replaceChildren();detail.hidden=true;
   if(savedFocus?.isConnected)savedFocus.focus();
  }
  function dossier(row,tab,extra={}){
   if(!rowMatches(row.dossier_id))return '';
   const query=new URLSearchParams({dossier:row.dossier_id,onglet:tab,retour:'factures',facture:row.id,...extra});
   return '#/admin/demandes?'+query;
  }
  async function showPdf(row,b,output){
   const seq=++getPdfSeq;
   b.disabled=true;output.replaceChildren(mk('p','Chargement du PDF…','muted'));
   const base={action:'facture_directe',id:row.dossier_id};
   try{
    if(paid(row)&&row.pdf_marque){
     const data=await call('/api/empreinte',{...base,operation:'paid_pdf',invoiceId:row.id});
     if(!root.isConnected||seq!==getPdfSeq)return;
     if(typeof data.pdf!=='string'||!data.pdf.startsWith('JVBER'))throw Error('Document indisponible.');
     if(pdfURL)URL.revokeObjectURL(pdfURL);
     pdfURL=URL.createObjectURL(new Blob([Uint8Array.from(atob(data.pdf),ch=>ch.charCodeAt(0))],{type:'application/pdf'}));
     const download=linked('Télécharger le PDF',pdfURL);download.download=data.filename||'Facture-Mecascope.pdf';
     const frame=mk('iframe','','meca-invoice-pdf');frame.src=pdfURL;frame.title='Facture acquittée '+label(row);
     output.replaceChildren(download,frame);
    }else{
     const data=await call('/api/empreinte',{...base,operation:'list'});
     if(!root.isConnected||seq!==getPdfSeq)return;
     const invoice=data.invoices?.find(i=>i.id===row.id);
     const url=new URL(invoice?.pdfUrl||'about:blank');
     if(url.protocol!=='https:'||!['invoice.stripe.com','pay.stripe.com','files.stripe.com'].includes(url.hostname))
      throw Error(paid(row)?'Aucun PDF disponible pour cette facture.':'Le PDF Mécascope sera disponible après le règlement.');
     const a=linked('Ouvrir le PDF Stripe',url.href);a.target='_blank';a.rel='noopener noreferrer';
     output.replaceChildren(a);
    }
   }catch(error){if(seq===getPdfSeq&&root.isConnected)output.replaceChildren(mk('p',error.message,'muted'));}
   finally{if(seq===getPdfSeq&&b.isConnected)b.disabled=false;}
  }
  function show(row,trigger){
   savedFocus=trigger||null;openId=row.id;clearPdf();detail.hidden=false;
   const title=mk('h2','Facture '+label(row)+' · '+row.client);title.tabIndex=-1;
   const summary=mk('dl','','meca-invoice-meta');
   summary.append(value('Client',row.client),value('Prestation',row.libelle||'—'),value('Montant',amount(row)),
    value('Statut',state(row)+(purchaseStage(row)?' · '+purchaseStage(row):'')),
    value('N° de facture Stripe',row.numero_stripe||'—'),value('Dossier',row.reference_dossier||'—'),
    value('Émise le',markDate(row.emission_stripe_le)),value('Lien de paiement envoyé le',markDate(row.envoye_le)),
    value('Réglée le',markDate(row.regle_le)),value('PDF envoyé le',markDate(row.pdf_envoye_le)),
    value('Devis correspondant',row.devis_reference||'Aucun devis lié'),value('Devis envoyé le',markDate(row.devis_envoye_le)),
    value('Avis reçu le',markDate(row.avis_recu_le)));
   const actions=mk('div','','meca-invoice-actions');
   const output=mk('div','','meca-invoice-document');output.setAttribute('aria-live','polite');
   if(dossier(row,'facture')){
    actions.append(button('Voir le PDF',()=>showPdf(row,actions.firstElementChild,output)));
    if(row.devis_reference)actions.append(linked('Voir le devis '+row.devis_reference,dossier(row,'devis',{devis:row.devis_reference})));
    if(row.avis_recu_le)actions.append(linked('Voir l’avis du client',dossier(row,'avis')));
    actions.append(linked('Ouvrir le dossier client',dossier(row,'recherche')));
   }
   actions.append(button('Fermer la facture',reset));
   detail.replaceChildren(title,summary,actions,output);title.focus();detail.scrollIntoView({block:'start'});
   if(row.non_lue){
    const seq=++countSequence;
    void read('seen',{id:row.id}).then(data=>{
     if(seq===countSequence)badge(data.unread);
     row.non_lue=false;
     if(trigger?.isConnected)trigger.closest('article')?.querySelector('.meca-facture-new')?.remove();
    }).catch(()=>{});
   }
  }
  function card(row){
   const cell=mk('article','','panel meca-invoice-card');
   cell.dataset.paid=String(paid(row));
   const identity=mk('div','','meca-invoice-client');
   identity.append(mk('span','Client','meca-invoice-client-label'),mk('h2',row.client));
   if(row.non_lue)identity.append(mk('span','Nouveau règlement','meca-facture-new'));
   const mainFields=mk('dl','','meca-invoice-line');
   const payment=mk('div','','meca-invoice-line-date');
   payment.append(mk('dt','Date de règlement'),mk('dd'));
   payment.lastChild.append(paid(row)?markDate(row.regle_le):mk('span',state(row)));
   const total=value('Montant',amount(row));total.className='meca-invoice-line-amount';
   const bill=value('N° de facture',row.reference_mensuelle||row.numero_stripe||'—');
   const quote=value('N° de devis',row.devis_reference||'—');
   mainFields.append(total,payment,bill,quote);
   const actions=mk('div','','meca-invoice-line-action');
   const b=button('Voir la facture',()=>show(row,b));b.setAttribute('aria-label','Voir la facture '+label(row)+' de '+row.client);
   actions.append(b);
   cell.append(identity,mainFields,actions);return cell;
  }
  async function load(){
   const req=++request,seq=++countSequence;
   result.textContent='Chargement des factures…';
   try{
    const reply=await read('list',{page,search:search.value.trim(),status:filter.value,id:rowMatches(deepId)?deepId:undefined});
    if(!root.isConnected||request!==req)return;
    if(seq===countSequence)badge(reply.unread);
    list.replaceChildren();pages.replaceChildren();
    const rows=Array.isArray(reply.items)?reply.items:[];
    for(const row of rows)list.append(card(row));
    result.textContent=reply.total===0?'Aucune facture pour ces filtres.':reply.total+' facture'+(reply.total===1?'':'s')+' · heures de Paris';
    if(reply.pages>1){
     const prev=button('Précédent',()=>{page--;reset();void load()}),next=button('Suivant',()=>{page++;reset();void load()});
     prev.disabled=page<=1;next.disabled=page>=reply.pages;
     pages.append(prev,mk('span','Page '+page+' / '+reply.pages),next);
    }
    const selected=reply.selected||rows.find(row=>row.id===deepId);
    if(deepId&&!openId&&selected&&page===1&&!search.value&&filter.value==='tous')show(selected);
   }catch(error){if(request===req&&root.isConnected)result.textContent='Registre indisponible : '+error.message;}
  }
  search.addEventListener('input',()=>{clearTimeout(queryTimer);queryTimer=setTimeout(()=>{page=1;reset();void load()},230)});
  filter.addEventListener('change',()=>{page=1;reset();void load()});
  await load();
 };
})();
