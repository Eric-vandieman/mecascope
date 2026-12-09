'use strict';
(()=>{
 const p=new URLSearchParams(location.search);
 const id=/^[a-f0-9-]{36}$/i.test(p.get('id')||'');
 const stripe=['retour','annule','express-retour','express-annule','humain-retour','humain-annule'].includes(p.get('paiement'));
 if((id&&stripe)||p.has('passif_humain')||p.get('historique')==='1')return;
 location.replace('/demande-recherche.html?type=piece'+(p.get('origine')==='alerte'?'&reprise=alerte':''));
})();
