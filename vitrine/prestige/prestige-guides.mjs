// Contextual guidance is account-scoped, persisted server-side, and does not block navigation.
const tips={
 home:['Bienvenue dans le Cercle','Retrouvez votre garage, les annonces confidentielles et les services du club. Votre compte permet de choisir les notifications et la confidentialité.','account','Mes paramètres'],
 feed:['Le Fil du Cercle','Partagez vos découvertes automobiles. Réagissez, commentez ou répondez à un membre ; seules les réponses et commentaires qui vous concernent génèrent une notification.','account','Mes préférences'],
 salon:['Le Salon privé','Rejoignez une discussion thématique, découvrez les échanges entre passionnés et les rendez-vous du Cercle.'],
 collection:['Votre garage privé','Ajoutez vos véhicules et choisissez ce que vous présentez au Cercle. Vos justificatifs ne sont jamais publiés.'],
 recherches:['Votre voiture de rêve','Décrivez le véhicule souhaité ; vous pouvez demander une veille Radar ou confier une recherche active à Éric.','radar','Découvrir le Radar'],
 radar:['Radar Prestige','Activez une veille sur vos critères. Les correspondances sont vérifiées par Éric avant toute mise en relation.','account-notifications','Régler mes notifications'],
 marche:['Le Marché Prestige','Parcourez les offres et manifestez votre intérêt. Les mises en relation passent par Mécascope pour préserver la confidentialité.'],
 concierge:['Votre conciergerie','Choisissez une prestation et décrivez votre besoin. Vous pourrez consulter les conditions et votre devis avant de vous engager.'],
 privilege:['Les Cartes Privilège','Comparez les niveaux et leurs avantages. Consultez les conditions et le tarif avant toute adhésion.'],
 paddock:['Le Paddock des Passionnés','Les défis évoluent chaque jour. Jouez pour le classement mensuel et activez, si vous le souhaitez, les rappels réservés aux joueurs réguliers.','account-notifications','Régler mes notifications'],
 outils:['Vos outils automobiles','Utilisez les simulateurs pour préparer vos projets. Les estimations restent indicatives et les conditions réelles sont confirmées par devis.'],
 observatoire:['Votre patrimoine automobile','Retrouvez les estimations de vos véhicules et les informations qui vous aident à suivre votre collection.'],
 garages:['Les garages du Cercle','Découvrez les véhicules que les membres ont choisi de partager. Seuls leurs pseudonymes publics sont affichés.'],
 actualites:['Actualités Prestige','Découvrez la Gazette et les offres confidentielles. Vous pouvez choisir les alertes dans votre compte.','account-notifications','Mes notifications'],
 experts:['La Table des experts','Posez une question ou consultez les échanges d’expertise automobile. Ne publiez pas de documents personnels ou de coordonnées.'],
 annuaire:['L’Annuaire du Cercle','Recherchez un secteur ou une entreprise, puis ouvrez sa fiche. Les professionnels proposés sont soumis à validation.'],
 partenaires:['Partenaires Prestige','Comparez les offres et les emplacements. Un partenariat est soumis à sélection et à validation avant diffusion.'],
 account:['Vos paramètres','Choisissez la confidentialité de vos réactions, vos conseils de découverte et les notifications de votre téléphone.']
};
const actions={
 'first-post':['Votre première publication','Votre publication sera visible des membres validés. Évitez les coordonnées et informations privées. Le Fil vérifie et corrige le contenu avant diffusion.'],
 'first-comment':['Votre premier commentaire','Les membres peuvent lire votre commentaire. Une réponse ciblée prévient son destinataire, sans envoyer de notification à tout le Cercle.']
};
const make=(tag,cls,txt)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(txt)a.textContent=txt;return a};
const button=(txt,fn,primary=false)=>{const b=make('button','prestige-guide-button'+(primary?' primary':''),txt);b.type='button';b.onclick=fn;return b};
export function createPrestigeGuides({call,navigate}){
 let member=null,config=null,pending=null,tip=null,token=0,activeDialog=null;
 function dismissTip(){tip?.remove();tip=null;}
 function setMember(key){if(member===key)return;member=key;config=null;pending=null;token++;dismissTip();if(activeDialog?.open)activeDialog.close();}
 async function settings(){if(config)return config;const current=member;if(!pending){const request=call('feed-community-preferences').then(data=>{if(member===current)config={...data,seen:new Set(data.seen||[])};return config;}).finally(()=>{if(member===current)pending=null});pending=request;}const result=await pending;if(!result)throw Error('Paramètres indisponibles.');return result;}
 async function save(changes){const cfg=await settings();await call('feed-community-save',changes);Object.assign(cfg,changes);if(changes.guidesEnabled===false)dismissTip();return cfg}
 async function seen(key){const cfg=await settings();if(cfg.seen.has(key))return;await call('feed-guide-seen',{key});cfg.seen.add(key);}
 function markQuietly(key){const cfg=config;if(cfg)cfg.seen.add(key);call('feed-guide-seen',{key}).catch(()=>{});}
 async function showSection(section){
  const current=++token;dismissTip();const item=tips[section];if(!item||!member)return;
  try{const cfg=await settings();if(current!==token||!cfg.guidesEnabled||cfg.seen.has(section)||activeDialog?.open)return;
   const box=make('aside','prestige-guide-tip');box.setAttribute('role','region');box.setAttribute('aria-label','Conseil de découverte');const close=()=>{markQuietly(section);dismissTip()};
   const header=make('div','prestige-guide-head');header.append(make('span','prestige-guide-kicker','MÉCASCOPE PRESTIGE · VOTRE GUIDE'),button('×',close));header.lastChild.setAttribute('aria-label','Fermer le conseil');box.append(header,make('h3','prestige-guide-title',item[0]),make('p','prestige-guide-text',item[1]));
   const footer=make('div','prestige-guide-actions');if(item[2])footer.append(button(item[3],()=>{close();navigate(item[2])}));footer.append(button('Compris',close,true));box.append(footer);document.body.append(box);tip=box;
  }catch{}
 }
 function modal(title,description,choices){
  dismissTip();if(activeDialog?.open)return Promise.resolve(false);
  return new Promise(resolve=>{const d=make('dialog','prestige-guide-dialog'),head=make('div','prestige-guide-head'),close=button('×',()=>d.close());close.setAttribute('aria-label','Annuler');head.append(make('span','prestige-guide-kicker','MÉCASCOPE PRESTIGE · VOTRE GUIDE'),close);const heading=make('h3','prestige-guide-title',title);heading.id='prestige-guide-dialog-title';d.setAttribute('aria-labelledby',heading.id);const status=make('p','prestige-guide-status');status.setAttribute('role','status');const footer=make('div','prestige-guide-actions');let result=false;
   for(const option of choices)footer.append(button(option.label,async()=>{const all=[...d.querySelectorAll('button')];all.forEach(a=>a.disabled=true);try{await option.run();result=true;d.close()}catch(e){status.textContent=e.message||'Impossible d’enregistrer ce choix. Réessayez.';all.forEach(a=>a.disabled=false)}},option.primary));
   d.append(head,heading,make('p','prestige-guide-text',description),status,footer);d.addEventListener('close',()=>{d.remove();activeDialog=null;resolve(result)},{once:true});document.body.append(d);activeDialog=d;d.showModal();
  });
 }
 async function firstReaction(){
  const cfg=await settings();if(cfg.seen.has('reaction-privacy'))return true;
  return modal('Vos réactions, votre confidentialité','Par défaut, votre pseudonyme public apparaît lorsque les membres consultent les réactions à une publication. Votre identité réelle n’est jamais affichée. Vous pouvez rester anonyme et modifier ce choix à tout moment dans Mon compte.',[
   {label:'Rester anonyme',primary:!cfg.showReactions,run:async()=>{await save({showReactions:false});markQuietly('reaction-privacy')}},
   {label:'Afficher mon pseudonyme',primary:cfg.showReactions,run:async()=>{await save({showReactions:true});markQuietly('reaction-privacy')}}
  ]);
 }
 async function firstAction(key){
  const cfg=await settings();if(!cfg.guidesEnabled||cfg.seen.has(key)||!actions[key])return true;
  return modal(actions[key][0],actions[key][1],[{label:'Compris, continuer',primary:true,run:()=>markQuietly(key)}]);
 }
 return {setMember,settings,save,showSection,firstReaction,firstAction,dismissTip};
}
