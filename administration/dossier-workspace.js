'use strict';
(()=>{
 const tabs=[
  ['research','Recherche'],
  ['messages','Échanges'],
  ['quote','Devis'],
  ['payments','Paiements'],
  ['tools','Notes et outils']
 ];
 const statuses={
  deposee:'Nouvelle demande',a_traiter:'À traiter',devis_envoye:'Devis envoyé',devis_accepte:'Devis accepté',
  refuse:'Devis refusé',recherche:'Recherche en cours',en_cours:'Recherche en cours',
  resultat_a_verifier:'Résultat à vérifier',piece_trouvee:'Pièce trouvée',terminee:'Terminée',paye:'Payé',
  annulee:'Annulée',cloturee:'Clôturée',infructueuse:'Sans résultat'
 };
 let nextWorkspaceId=0;
 const text=value=>((typeof value==='string'||typeof value==='number')?String(value):'').trim();
 const first=(...values)=>values.map(text).find(Boolean)||'';
 const make=(tag,css,value)=>{
  const el=document.createElement(tag);
  if(css)el.className=css;
  if(value!==undefined)el.textContent=value;
  return el;
 };
 function addStyles(){
  if(!document.head||document.getElementById('meca-dossier-workspace-css'))return;
  const css=make('style');
  css.id='meca-dossier-workspace-css';
  css.textContent=`
.meca-dossier-workspace{min-width:0;width:100%;margin:16px 0;color:#e9f1fb}
.meca-dossier-workspace[hidden],.meca-dossier-workspace__pane[hidden],.meca-dossier-workspace__badge[hidden]{display:none!important}
.meca-dossier-workspace__summary{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px 20px;align-items:start;padding:16px 17px;border:1px solid #536a83;border-radius:13px;background:linear-gradient(145deg,#243951,#192633 70%);box-shadow:0 6px 22px #0e162633}
.meca-dossier-workspace__summary h2{margin:0;color:#f6f9fc;font-size:clamp(1.05rem,3vw,1.35rem);line-height:1.28;overflow-wrap:anywhere}
.meca-dossier-workspace__reference{margin:0 0 4px;color:#ffca87;font-size:.81rem;font-weight:750;overflow-wrap:anywhere}
.meca-dossier-workspace__vehicle,.meca-dossier-workspace__part{margin:5px 0 0;color:#cbd9e7;line-height:1.44;overflow-wrap:anywhere}
.meca-dossier-workspace__part{color:#f2f6fb;font-weight:650}
.meca-dossier-workspace__badges{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px;max-width:15rem;min-width:0}
.meca-dossier-workspace__badge{font-size:.77rem;line-height:1.35;text-align:center;padding:5px 9px;border-radius:999px;background:#293f55;border:1px solid #64809c;color:#ecf4ff;overflow-wrap:anywhere}
.meca-dossier-workspace__badge--urgent{color:#ffe8c8;background:#613514;border-color:#eaa14e;font-weight:750}
.meca-dossier-workspace__actions{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0}
.meca-dossier-workspace__actions:empty{display:none}
.meca-dossier-workspace__actions>*{max-width:100%}
.meca-dossier-workspace__tablist{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:7px;box-sizing:border-box;width:100%;margin:0 0 14px;padding:10px;border:1px solid #c69419;border-radius:12px;background:#ffda46;color:#111;box-shadow:0 4px 14px #0003}
.meca-dossier-workspace__tab{min-width:0;min-height:44px;margin:0;padding:7px 5px;font:inherit;font-size:.94rem;line-height:1.25;font-weight:760;white-space:normal;overflow-wrap:anywhere;border:2px solid transparent;border-radius:8px;color:#111;background:transparent;cursor:pointer}
.meca-dossier-workspace__tab:hover{border-color:#795900;background:#ffe881;color:#111}
.meca-dossier-workspace__tab[aria-selected="true"]{background:#fff3b7;color:#111;border-color:#312600;box-shadow:inset 0 -3px 0 #312600}
.meca-dossier-workspace__tab:focus-visible{outline:2px solid #111;outline-offset:2px}
.meca-dossier-workspace__pane{min-width:0}
@media(max-width:640px){
 .meca-dossier-workspace__summary{grid-template-columns:minmax(0,1fr);gap:10px;padding:12px}
 .meca-dossier-workspace__badges{justify-content:flex-start;max-width:100%}
 .meca-dossier-workspace__tablist{grid-template-columns:repeat(6,minmax(0,1fr));gap:6px;padding:8px}
 .meca-dossier-workspace__tab{grid-column:span 2;font-size:.85rem}
 .meca-dossier-workspace__tab:nth-child(n+4){grid-column:span 3}
}
`;
  document.head.append(css);
 }
 window.mecaCreateDossierWorkspace=()=>{
  addStyles();
  const uid='meca-dossier-workspace-'+(++nextWorkspaceId);
  const element=make('section','meca-dossier-workspace');
  const summary=make('header','meca-dossier-workspace__summary');
  const identity=make('div');
  const reference=make('p','meca-dossier-workspace__reference');
  const client=make('h2','', 'Dossier client');
  client.id=uid+'-title';
  element.setAttribute('aria-labelledby',client.id);
  const vehicle=make('p','meca-dossier-workspace__vehicle');
  const part=make('p','meca-dossier-workspace__part');
  identity.append(reference,client,vehicle,part);
  const badges=make('div','meca-dossier-workspace__badges');
  const status=make('span','meca-dossier-workspace__badge');
  const urgency=make('span','meca-dossier-workspace__badge');
  badges.append(status,urgency);
  const header=make('div','meca-dossier-workspace__actions');
  summary.append(identity,badges,header);
  const list=make('div','meca-dossier-workspace__tablist');
  list.setAttribute('role','tablist');list.setAttribute('aria-label','Sections du dossier');
  element.append(list,summary);

  const panes={},buttons={},watchers=new Set();
  for(const [key,label] of tabs){
   const button=make('button','meca-dossier-workspace__tab',label);
   button.type='button';button.id=uid+'-tab-'+key;button.dataset.tab=key;
   button.setAttribute('role','tab');
   const pane=make('div','meca-dossier-workspace__pane');
   pane.id=uid+'-pane-'+key;pane.dataset.tab=key;pane.tabIndex=0;
   pane.setAttribute('role','tabpanel');pane.setAttribute('aria-labelledby',button.id);
   button.setAttribute('aria-controls',pane.id);
   buttons[key]=button;panes[key]=pane;list.append(button);element.append(pane);
   button.addEventListener('click',()=>select(key));
   button.addEventListener('keydown',event=>{
    const index=tabs.findIndex(([k])=>k===key);
    const length=tabs.length;
    const target={ArrowLeft:(index-1+length)%length,ArrowRight:(index+1)%length,Home:0,End:length-1}[event.key];
    if(!Number.isInteger(target))return;
    event.preventDefault();select(tabs[target][0],{focus:true});
   });
  }
  const setVehicleMatches=window.mecaMountVehicleMatches?.(panes.research);
  let current='',dossierKey='';
  function select(key,{focus=false}={}){
   if(!Object.hasOwn(buttons,key))return false;
   const previous=current;current=key;
   for(const [name] of tabs){
    const active=name===key;
    buttons[name].setAttribute('aria-selected',String(active));buttons[name].tabIndex=active?0:-1;
    panes[name].hidden=!active;
   }
   if(focus)buttons[key].focus();
   if(previous&&previous!==key)for(const listener of watchers)listener(key,previous);
   return true;
  }
  function setDossier(row){
   setVehicleMatches?.(row);
   const details=row?.details&&typeof row.details==='object'?row.details:{};
   const key=first(row?.id,row?.dossier_id,row?.recherche_id,row?.reference);
   const name=first(row?.contact,row?.client_nom,row?.nom_client,[row?.prenom,row?.nom].map(text).filter(Boolean).join(' '),row?.garage_nom);
   const ref=first(row?.reference,row?.numero);
   const car=first([first(details.brand,details.marque,row?.marque),first(details.model,details.modele,row?.modele),first(details.year,details.annee,row?.annee)].filter(Boolean).join(' '),row?.vehicule);
   const fullVehicle=details._meca_intake_kind==='vehicle',inspection=details._meca_intake_kind==='inspection';
   if(row)element.dataset.intakeKind=inspection?'inspection':fullVehicle?'vehicle':'part';else delete element.dataset.intakeKind;
   const requested=first(details.part,details.piece,row?.piece,row?.piece_recherchee);
   const partReference=first(details.ref,details.reference_piece,row?.reference_piece);
   const code=text(row?.statut);
   const urgent=row?.urgent===true||row?.urgent==='true'||['urgent','urgente'].includes(text(row?.priorite).toLowerCase());
   reference.textContent=ref?'Dossier '+ref:'Dossier client';
   client.textContent=name||(row?'Client non renseigné':'Sélectionnez un dossier');
   vehicle.textContent=car;vehicle.hidden=!car;
   part.textContent=inspection?'Inspection sur place avant achat':fullVehicle?'Recherche de véhicule complet':requested?'Pièce : '+requested+(partReference?' · Réf. '+partReference:''):(partReference?'Réf. pièce : '+partReference:'');
   part.hidden=!part.textContent;
   status.textContent=row?.cloture_admin_le?'Clôturé':(code?(Object.hasOwn(statuses,code)?statuses[code]:code.replace(/_/g,' ')):'Statut non renseigné');
   status.hidden=!row;
   urgency.textContent=urgent?'Priorité urgente':'Priorité normale';
   urgency.hidden=!row;
   urgency.className='meca-dossier-workspace__badge'+(urgent?' meca-dossier-workspace__badge--urgent':'');
   if(key!==dossierKey){dossierKey=key;select('research');}
  }
  select('research');setDossier(null);
  return {element,header,panes,select,setDossier,active:()=>current,onChange(fn){
   if(typeof fn!=='function')return ()=>{};
   watchers.add(fn);return ()=>watchers.delete(fn);
  }};
 };
})();
