'use strict';
(()=>{
 const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
 const complete=/^(0[1-9]|1[0-2])[0-9]{5,16}$/;
 const labels={D:'devis',F:'facture'};
 function digitsFrom(value,kind){
  const normalized=String(value||'').trim().toUpperCase().replace(/\s+/g,'');
  const match=normalized.match(/^MS-?([DF])?([0-9]*)$/);
  if(match)return match[1]&&match[1]!==kind?'':match[2];
  return normalized.replace(/\D/g,'').slice(0,18);
 }
 function matchingRows(data,kind,reference){
  if(!Array.isArray(data?.items))return [];
  return data.items.filter(row=>uuid.test(String(row?.id||''))&&(kind==='D'
   ? row.devis_recherche===reference
   : String(row.facture_references||'').split(/\s*,\s*/).includes(reference)));
 }
 async function lookup(kind,digits,signal){
  async function fetchJson(payload){
   const response=await fetch('/api/reporting',{
    method:'POST',credentials:'same-origin',cache:'no-store',signal,
    headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)
   });
   if(!response.ok)throw Error(response.status===401||response.status===403?'Reconnecte-toi pour rechercher un document.':'Recherche indisponible. Réessaie dans un instant.');
   return response.json();
  }
  async function find(reference){
   const requests=await Promise.allSettled([
    fetchJson({action:'demandes_page',page:1,size:20,search:reference}),
    fetchJson({action:'invoice_registry',operation:'list',page:1,search:reference,status:'tous'})
   ]);
   if(requests.every(x=>x.status==='rejected'))throw requests[0].reason;
   const byDossier=new Map();
   if(requests[0].status==='fulfilled')for(const row of matchingRows(requests[0].value,kind,reference))byDossier.set(row.id,{row,reference});
   if(requests[1].status==='fulfilled')for(const invoice of requests[1].value?.items||[]){
    const match=kind==='D'?invoice.devis_reference===reference:[invoice.reference_mensuelle,invoice.numero_stripe].includes(reference);
    if(!match||!uuid.test(invoice.dossier_id||''))continue;
    byDossier.set(invoice.dossier_id,{row:{id:invoice.dossier_id,contact:invoice.client},reference});
   }
   return [...byDossier.values()];
  }
  const exact=await find('MS-'+kind+digits);
  return kind==='F'&&!exact.length?find('MS-'+digits):exact;
 }
 function mount(controls){
  const node=(tag,text='')=>{const el=document.createElement(tag);el.textContent=text;return el};
  const form=node('form');form.className='mc-doc-search';
  form.setAttribute('role','search');form.setAttribute('aria-label','Rechercher un client par document');
  const style=node('style',`
   .mc-doc-search{background:#192734;border:1px solid #455c70;border-radius:12px;padding:13px 15px;margin:0 0 16px}
   .mc-doc-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
   .mc-doc-fields label{display:grid;gap:6px;min-width:0;color:#d5e0ed;font-size:13px;font-weight:650}
   .mc-doc-number{display:flex;align-items:center;min-width:0;border:1px solid #657a8e;border-radius:10px;background:#101923}
   .mc-doc-number:focus-within{outline:2px solid #ffbd71;outline-offset:2px}
   .mc-doc-number span{flex:none;padding:0 9px;color:#ffbd71;font-family:monospace}
   .mc-doc-number input{color:#f6f8fa;background:transparent;outline:0;border:none;border-left:1px solid #657a8e;border-radius:0 9px 9px 0;padding:10px;min-width:0;width:100%;font:inherit}
   .mc-doc-search p{margin:8px 0 0;color:#d5e0ed;font-size:13px;overflow-wrap:anywhere}
   .mc-doc-search ul{display:grid;gap:7px;margin:8px 0 0;padding-inline-start:20px}
   .mc-doc-search a{color:#b7d8ff;text-decoration:underline;overflow-wrap:anywhere}
   @media(max-width:640px){.mc-doc-fields{grid-template-columns:1fr}}
  `);
  const heading=node('strong','Rechercher par document');
  heading.style.cssText='display:block;margin-bottom:9px;color:#f8fafc';
  const fields=node('div');fields.className='mc-doc-fields';
  const status=node('p','Tape seulement les chiffres après le préfixe.');
  status.setAttribute('role','status');
  const results=node('ul');results.hidden=true;
  const inputs={};
  let timer=0,controller,generation=0,active='D';
  async function run(kind,digits,id){
   const request=new AbortController();controller=request;
   status.textContent='Recherche du '+(kind==='D'?'devis':'numéro de facture')+'…';
   try{
    const matches=await lookup(kind,digits,request.signal);
    if(id!==generation||!form.isConnected)return;
    for(const {row,reference} of matches){
     const result=node('li'),link=node('a');
     link.href='#/admin/demandes?dossier='+encodeURIComponent(row.id)+'&onglet='+labels[kind]+(kind==='D'?'&devis='+encodeURIComponent(reference):'')+'&retour=clients';
     link.textContent=(row.contact||'Client')+' · '+reference+(row.cloture_admin_le?' · dossier clôturé':'');
     result.append(link);results.append(result);
    }
    results.hidden=!matches.length;
    status.textContent=matches.length?'Client trouvé. Ouvre '+(kind==='D'?'le devis':'la facture')+' depuis le résultat.':'Aucun document trouvé pour MS-'+kind+digits+'.';
   }catch(error){
    if(id===generation&&!request.signal.aborted&&form.isConnected)status.textContent=error.message||'La recherche a échoué.';
   }finally{
    if(controller===request)controller=null;
   }
  }
  function search(kind,immediate=false){
   active=kind;
   const input=inputs[kind];
   const digits=digitsFrom(input.value,kind);if(input.value!==digits)input.value=digits;
   const other=inputs[kind==='D'?'F':'D'];if(digits)other.value='';
   clearTimeout(timer);controller?.abort();
   const id=++generation;
   results.replaceChildren();results.hidden=true;
   if(!digits){status.textContent='Tape seulement les chiffres après le préfixe.';return;}
   if(!complete.test(digits)){status.textContent='Saisis le numéro complet : mois, année, puis numéro d’ordre.';return;}
   if(immediate)void run(kind,digits,id);
   else timer=setTimeout(()=>{if(form.isConnected)void run(kind,digits,id);},300);
  }
  for(const [kind,title,placeholder] of [['D','Numéro de devis','1126009'],['F','Numéro de facture','1226001']]){
   const label=node('label',title),wrap=node('span'),prefix=node('span','MS-'+kind),input=node('input');
   wrap.className='mc-doc-number';prefix.setAttribute('aria-hidden','true');
   input.type='text';input.inputMode='numeric';input.autocomplete='off';input.spellcheck=false;input.maxLength=24;input.placeholder=placeholder;
   input.setAttribute('aria-label',title);
   inputs[kind]=input;
   input.addEventListener('focus',()=>{active=kind;});
   input.addEventListener('input',()=>search(kind));
   input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();search(kind,true);}});
   wrap.append(prefix,input);label.append(wrap);fields.append(label);
  }
  form.addEventListener('submit',event=>{event.preventDefault();search(active,true);});
  form.append(style,heading,fields,status,results);
  controls.after(form);
  return form;
 }
 if(typeof window!=='undefined')window.mecaClientNumberSearch=mount;
 if(typeof module!=='undefined')module.exports={digitsFrom,matchingRows,lookup};
})();
