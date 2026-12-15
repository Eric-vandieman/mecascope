'use strict';
(async()=>{
 const root=document.querySelector('[data-avis-publics]');
 if(!root)return;
 const kind=root.dataset.avisPublics;
 if(!['part','vehicle'].includes(kind))return;
 const rec={oui:'Oui','peut-etre':'Peut-être',non:'Non'};
 const mk=(tag,content,cls)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(content!=null)e.textContent=content;return e};
 const formatDate=value=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return '';
  const d=new Date(value+'T12:00:00Z');
  return Number.isNaN(d.getTime())?'':new Intl.DateTimeFormat('fr-FR',{dateStyle:'long',timeZone:'UTC'}).format(d);
 };
 const makeButton=(label,short=label)=>{const b=mk('button',short);b.type='button';b.setAttribute('aria-label',label);return b};
 try{
  const readPublished=async category=>{
   const response=await fetch('/api/unitaire?action=avis-publics&categorie='+encodeURIComponent(category),{cache:'no-store',credentials:'omit'});
   if(!response.ok)throw Error('Avis indisponibles');
   const rows=await response.json();
   if(!Array.isArray(rows))throw Error('Format inattendu');
   return rows.filter(row=>row?.category===category&&typeof row.comment==='string'&&row.comment.trim()&&typeof row.name==='string');
  };
  let reviews=(await readPublished(kind)).slice(0,12);
  const related=kind==='vehicle'&&reviews.length===0;
  if(related){
   // Avis déjà public manuellement choisi pour ce seul emplacement.
   // Le lire à la source préserve un éventuel retrait de publication.
   const featured=(await readPublished('part')).filter(row=>
    row.date==='2026-12-14'&&row.serviceDate==='2026-12-11'&&row.name==='J. P.'&&
    row.piece==='Boîte de vitesses automatique'&&row.vehicle==='Audi A6 Allroad');
   if(featured.length===1)reviews=featured;
  }
  if(!reviews.length)return;
  const multiple=reviews.length>1;
  const heading=mk('h2',related?'Un avis sur notre recherche de pièces':multiple?'Avis clients':'Dernier avis client');
  const top=mk('div',null,'meca-avis-publics__top');
  const track=mk('div',null,'meca-avis-publics__track');track.setAttribute('aria-live','off');
  const headingGroup=mk('div');
  const badge=mk('p',null,'meca-avis-publics__eyebrow');
  const check=mk('span','✓');check.setAttribute('aria-hidden','true');
  badge.append(check,document.createTextNode('Avis lié à une prestation'));
  headingGroup.append(badge,heading);top.append(headingGroup);root.append(top,track);
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  let active=0,auto=multiple&&!reduced.matches,hover=false,timer=null;
  let previous,next,counter,toggle;
  function restart(){
   window.clearTimeout(timer);
   if(auto&&!hover&&!document.hidden)timer=setTimeout(()=>show(active+1),10500);
  }
  function stop(){
   auto=false;track.setAttribute('aria-live','polite');
   if(toggle){toggle.textContent='Reprendre';toggle.setAttribute('aria-label','Reprendre le défilement des avis');}
   restart();
  }
  const cards=reviews.map((row,index)=>{
   const card=mk('article',null,'meca-avis-publics__card');
   if(multiple){card.setAttribute('role','group');card.setAttribute('aria-roledescription','avis');card.setAttribute('aria-label',(index+1)+' sur '+reviews.length);}
   const type=row.category==='vehicle'?'Recherche de véhicule':'Recherche de pièce';
   card.append(mk('p',[type,row.piece,row.vehicle].filter(Boolean).join(' · '),'meca-avis-publics__type'));
   const scores=mk('div',null,'meca-avis-publics__scores');
   for(const [label,value] of [['Prestation',row.quality],['Échanges',row.relation]]){
    if(!Number.isInteger(value)||value<1||value>5)continue;
    const rating=mk('div',null,'meca-avis-publics__rating');
    const stars=mk('span','★'.repeat(value),'meca-avis-publics__stars');stars.setAttribute('aria-hidden','true');
    if(value<5)stars.append(mk('span','☆'.repeat(5-value),'meca-avis-publics__stars-empty'));
    rating.append(stars,mk('span',label+' '+value+'/5'));scores.append(rating);
   }
   if(Object.hasOwn(rec,row.recommendation)){
    scores.append(mk('span','Recommande Mécascope : '+rec[row.recommendation],'meca-avis-publics__rating'));
   }
   if(scores.childElementCount)card.append(scores);
   const chars=Array.from(row.comment);
   const quote=mk('blockquote');
   const mark=mk('span','“','meca-avis-publics__quote-mark');
   mark.setAttribute('aria-hidden','true');
   const short=chars.length>270?chars.slice(0,270).join('').trimEnd()+'…':row.comment;
   const quoteText=mk('span',short);
   quote.append(mark,quoteText);card.append(quote);
   if(chars.length>270){
    const more=makeButton('Lire le commentaire complet','Lire la suite');
    more.className='meca-avis-publics__more';
    let open=false;
    more.setAttribute('aria-expanded','false');
    more.onclick=()=>{stop();open=!open;quoteText.textContent=open?row.comment:short;
     more.textContent=open?'Réduire le commentaire':'Lire la suite';
     more.setAttribute('aria-label',open?'Réduire le commentaire':'Lire le commentaire complet');
     more.setAttribute('aria-expanded',String(open));};
    card.append(more);
   }
   const date=formatDate(row.publishedDate),service=formatDate(row.serviceDate),received=formatDate(row.date);
   const times=[service&&'Prestation le '+service,received&&'Avis reçu le '+received,date&&'Publié le '+date].filter(Boolean);
   const signature=mk('p',row.name,'meca-avis-publics__name');
   if(times.length)signature.append(mk('small',times.join(' · ')));
   card.append(signature);track.append(card);return card;
  });
  function show(index){
   active=(index+cards.length)%cards.length;
   cards.forEach((card,i)=>{
    const current=i===active;card.classList.toggle('is-current',current);card.inert=!current;
    card.setAttribute('aria-hidden',String(!current));
   });
   if(counter)counter.textContent=(active+1)+' / '+cards.length;
   restart();
  }
  if(multiple){
   root.setAttribute('aria-roledescription','carrousel');
   const controls=mk('div',null,'meca-avis-publics__controls');
   previous=makeButton('Avis précédent','‹');next=makeButton('Avis suivant','›');counter=mk('span');
   toggle=makeButton(auto?'Mettre en pause le défilement des avis':'Reprendre le défilement des avis',auto?'Pause':'Reprendre');
   toggle.onclick=()=>{if(auto){stop();return}auto=true;hover=false;track.setAttribute('aria-live','off');
    toggle.textContent='Pause';toggle.setAttribute('aria-label','Mettre en pause le défilement des avis');restart();};
   previous.onclick=()=>{stop();show(active-1);};next.onclick=()=>{stop();show(active+1);};
   controls.append(toggle,previous,counter,next);top.append(controls);
   root.addEventListener('mouseenter',()=>{hover=true;restart();});
   root.addEventListener('mouseleave',()=>{hover=false;restart();});
   root.addEventListener('focusin',event=>{if(event.target!==toggle)stop();});
   root.addEventListener('keydown',event=>{
    if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
    if(event.target.closest('button')){event.preventDefault();stop();show(active+(event.key==='ArrowRight'?1:-1));}
   });
   reduced.addEventListener('change',()=>{if(reduced.matches)stop();});
   document.addEventListener('visibilitychange',restart);
   if(!auto)track.setAttribute('aria-live','polite');
  }
  const footer=mk('details',null,'meca-avis-publics__method');
  footer.append(mk('summary','Comment les avis sont publiés'),mk('p','Avis liés à une facture Mécascope et publiés avec l’accord de leurs auteurs, après vérification des données privées. Les plus récents par date de publication apparaissent d’abord, sans tri selon la note. Aucun avantage n’est offert en échange d’un avis.'));
  const report=mk('a','Signaler un avis');report.href='mailto:contact@xn--mcascope-b1a.fr?subject=Signalement%20d%27un%20avis%20M%C3%A9cascope';footer.append(report);
  root.append(footer);root.hidden=false;show(0);
 }catch{}
})();
