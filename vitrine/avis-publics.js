'use strict';
(async()=>{
 const root=document.querySelector('[data-avis-publics]');
 if(!root)return;
 try{
  const r=await fetch('/api/unitaire?action=avis-publics&categorie='+encodeURIComponent(root.dataset.avisPublics),{cache:'no-store',credentials:'omit'});
  if(!r.ok)return;
  const rows=await r.json();
  if(!Array.isArray(rows)||!rows.length)return;
  function text(tag,value){const e=document.createElement(tag);e.textContent=value;return e;}
  root.append(text('h2','Avis clients'),text('p','Sélection d’avis liés à une facture Mécascope, publiés avec l’accord de leurs auteurs après vérification des données privées. Les avis affichés ne sont pas classés selon la note ; les plus récemment publiés apparaissent d’abord. Aucun avantage n’est offert en échange d’un avis.'));
  for(const row of rows.slice(0,12)){
   if(typeof row?.comment!=='string'||typeof row?.name!=='string')continue;
   const box=document.createElement('article');
   box.append(text('h3',row.name),text('blockquote',row.comment));
   const dates=[];
   for(const [label,value] of [['Prestation le',row.serviceDate],['Avis reçu le',row.date],['Publié le',row.publishedDate]]){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))continue;
    const d=new Date(value+'T12:00:00Z');
    if(!Number.isNaN(d.getTime()))dates.push(label+' '+new Intl.DateTimeFormat('fr-FR',{dateStyle:'long',timeZone:'UTC'}).format(d));
   }
   if(dates.length)box.append(text('small',dates.join(' · ')));
   root.append(box);root.hidden=false;
  }
  if(!root.hidden){
   const report=text('a','Signaler un avis');report.href='mailto:contact@xn--mcascope-b1a.fr?subject=Signalement%20d%27un%20avis%20M%C3%A9cascope';
   root.append(report);
  }
 }catch{}
})();
