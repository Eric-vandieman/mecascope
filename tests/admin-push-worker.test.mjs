import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
test('push worker keeps verified offer, web and pro routes; no external navigation',async()=>{
 const handlers={},opened=[],shown=[];
 const self={location:{origin:'https://admin.example'},addEventListener:(k,fn)=>handlers[k]=fn,registration:{showNotification:(title,opt)=>{shown.push({title,...opt});return Promise.resolve()}},clients:{matchAll:async()=>[],openWindow:async url=>opened.push(url)}};
 vm.runInNewContext(fs.readFileSync(new URL('../administration/sw.js',import.meta.url),'utf8'),{self,URL});
 const id='12345678-abcd-4567-8111-abcdef123456';
 for(const route of ['/#/admin/clients-passifs?passif='+id,'/recherches-autonomes.html','/#/admin/messages?dossier='+id,'/#/admin/demandes?dossier='+id+'&source=professionnel','/#/admin/demandes?dossier='+id+'&onglet=facture','/#/admin/demandes?dossier='+id+'&onglet=avis','https://outside.example/#/admin/demandes','/#/admin/messages?dossier='+id+'&redirect=https://not-allowed.test','/#/admin/clients-passifs?passif='+id+'&redirect=https://not-allowed.test']){
  let wait;handlers.push({data:{json:()=>({title:'Nouvelle activité',url:route})},waitUntil:p=>wait=p});await wait;
  handlers.notificationclick({notification:{close(){},data:shown.at(-1).data},waitUntil:p=>wait=p});await wait;
 }
 assert.deepEqual(opened.map(x=>x.replace(self.location.origin,'')),['/#/admin/clients-passifs?passif='+id,'/recherches-autonomes.html','/#/admin/messages?dossier='+id,'/#/admin/demandes?dossier='+id+'&source=professionnel','/#/admin/demandes?dossier='+id+'&onglet=facture','/#/admin/demandes?dossier='+id+'&onglet=avis','/#/admin','/#/admin','/#/admin']);
});
