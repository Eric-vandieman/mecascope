'use strict';
// L'onglet Clients conserve seulement les chiffres-clés 2.0.
// Les recherches anonymes et leurs détails sont dans « Statistiques pièces », jamais dans le fichier clients.
window.mecaAdminClientsV2=async function(root){
 const pane=document.createElement('section');pane.id='meca-v2-registry';
 pane.style.cssText='padding:19px;border:2px solid #d5a666;border-radius:14px;background:#1a2938;color:#eaf1f5;margin:18px 0 25px';
 const h=document.createElement('h2');h.textContent='Clients Mécascope 2.0';
 h.style.cssText='color:#ffdcaa;margin:0 0 8px';
 const info=document.createElement('p');info.textContent='Synthèse des recherches. Les visiteurs sans adresse e-mail ne figurent pas dans le fichier clients.';
 info.style.cssText='color:#c7d4e0;font-size:13px;margin:0 0 17px';
 const stats=document.createElement('div');stats.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:11px';
 const state=document.createElement('p');state.setAttribute('role','status');state.style.fontSize='12px';
 pane.append(h,info,stats,state);root.insertBefore(pane,root.children[1]||null);
 const api=async(action)=>{
  const response=await fetch('/api/reporting',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action})});
  const result=await response.json().catch(()=>({}));if(!response.ok)throw Error(result.message||'Statistiques indisponibles');return result;
 };
 try{
  const [pieces,contacts]=await Promise.all([api('pieces_stats'),api('auto_contacts')]);
  const cards=[
   ['Contacts web avec e-mail',(Array.isArray(contacts)?contacts:[]).length],
   ['Recherches de pièces',Number(pieces.recherches||0)],
   ['Avec pistes',Number(pieces.avec_pistes||0)],
   ['Sans piste',Number(pieces.sans_pistes||0)],
   ['Recherches en cours',Number(pieces.en_cours||0)]
  ];
  for(const [label,value] of cards){
   const b=document.createElement('div');b.style.cssText='padding:13px;border-radius:9px;background:#263f54';
   const small=document.createElement('small');small.textContent=label;
   const strong=document.createElement('strong');strong.textContent=String(value);strong.style.cssText='display:block;color:#ffdea7;font-size:24px;margin-top:8px';
   b.append(small,strong);stats.append(b);
  }
  state.textContent='Les essais techniques identifiés et les recherches du propriétaire sont exclus de ce bilan.';
 }catch(error){state.textContent='Statistiques 2.0 indisponibles : '+error.message}
};