import {opening,OPENING_LABEL} from './opening.mjs?v=20270106';
import {simulatedCommissionRate} from './member-tools-core.mjs?v=1';
const money=n=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR',maximumFractionDigits:0}).format(n);
const budget=document.querySelector('#budget'),transaction=document.querySelector('#transaction'),tier=document.querySelector('#fee-tier');
function renderFees(){
 const mode=transaction.value, price=Math.min(100000000,Math.max(0,Number(budget.value)||0)), sale=mode.startsWith('vente')||mode==='exclusive';
 const rate=simulatedCommissionRate(tier.value,mode);
 document.querySelector('#rate').textContent=rate+' %';
 document.querySelector('#commission').textContent=money(price*rate/100);
 document.querySelector('#fee-quote').href='espace.html?projet='+(sale?'vente':'recherche');
 document.querySelector('#fee-note').textContent=tier.value==='signature'&&mode!=='exclusive'?'Tarif Signature réservé aux contrats annuels valides. Autres prestations confirmées sur devis.':mode==='exclusive'?'Le tarif vendeur de 1 % est soumis à vérification de l’exclusivité.':sale?'Dépôt initial gratuit. Autres prestations confirmées sur devis.':'Forfait de démarrage et prestations complémentaires précisés sur devis.';
}
budget.addEventListener('input',renderFees);transaction.addEventListener('change',renderFees);tier.addEventListener('change',renderFees);renderFees();
const menu=document.querySelector('.menu'),nav=document.querySelector('#lp-nav');
menu.addEventListener('click',()=>{let open=nav.classList.toggle('open');menu.setAttribute('aria-expanded',String(open))});
nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{nav.classList.remove('open');menu.setAttribute('aria-expanded','false')}));
document.addEventListener('keydown',e=>{if(e.key==='Escape'){nav.classList.remove('open');menu.setAttribute('aria-expanded','false')}});

const inauguration=document.querySelector('#prestige-inauguration');
if(inauguration){const update=()=>{inauguration.hidden=Date.now()>=opening;inauguration.textContent='Ouverture officielle le '+OPENING_LABEL+' (heure de Paris) · Préinscriptions ouvertes.'};update();if(!inauguration.hidden)setTimeout(update,Math.max(0,opening-Date.now())+100);}
