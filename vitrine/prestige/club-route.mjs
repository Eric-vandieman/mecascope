// Only navigation state is serialized; credentials and drafts never enter the URL.
export const clubTabs=Object.freeze(['home','concierge','privilege','feed','salon','collection','recherches','radar','marche','observatoire','garages','paddock','outils','account','profil','actualites','experts','annuaire','partenaires','demandes']);
export function validClubTab(tab){return clubTabs.includes(tab)?tab:'home'}
export function readClubRoute(search){const params=new URLSearchParams(search);const explicit=params.get('espace');const project=params.get('projet');let tab='home';
 if(clubTabs.includes(explicit))tab=explicit;
 else if(params.get('salon')==='1')tab='salon';
 else if(['privilege','concierge'].includes(project))tab=project;
 else if(['achat','offmarket'].includes(project))tab='marche';
 else if(project==='vente')tab='collection';
 else if(project==='recherche')tab='concierge';
 return {tab,mine:tab==='feed'&&params.get('vue')==='prive',landingProject:clubTabs.includes(explicit)?null:project,...(tab==='profil'?{member:/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.get('membre')||'')?params.get('membre'):null}:{})};
}
export function permittedClubTab(tab,memberStatus,discovery=false){tab=validClubTab(tab);if(memberStatus==='pending'&&discovery)return ['home','feed','collection','paddock','actualites','account'].includes(tab)?tab:'home';return memberStatus==='approved'||tab==='marche'&&memberStatus!=='suspended'?tab:'home'}
export function clubRouteUrl(href,tab,mine=false,member=null){const url=new URL(href);tab=validClubTab(tab);url.searchParams.set('espace',tab);url.searchParams.delete('projet');url.searchParams.delete('salon');if(tab==='feed'&&mine)url.searchParams.set('vue','prive');else url.searchParams.delete('vue');if(tab==='profil'&&member)url.searchParams.set('membre',member);else url.searchParams.delete('membre');return url.href}
