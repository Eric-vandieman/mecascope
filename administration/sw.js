const CACHE_VERSION='meca-admin-push-v6-3-1';
const uuid='[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}';
const allowedUrl=new RegExp('^/#/admin(?:/demandes(?:[?]dossier='+uuid+'(?:&source=professionnel|&onglet=(?:facture|avis))?)?|/messages(?:[?]dossier='+uuid+')?|/clients-passifs(?:[?]passif='+uuid+')?)?$','i');
const allowed=url=>typeof url==='string'&&(url==='/prestige.html'||url==='/recherches-autonomes.html'||allowedUrl.test(url));
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 let data={};try{data=event.data?.json()||{}}catch{}
 const id=String(data.id||'notification').slice(0,80);
 const urgent=data.urgent===true;
 const url=allowed(data.url)?data.url:'/#/admin';
 event.waitUntil(self.registration.showNotification(String(data.title||'Mécascope — Notification').slice(0,100),{
  body:String(data.body||'Un événement vous attend dans votre administration.').slice(0,160),
  icon:data.prestige===true?'/prestige-notification.png':'/logo-ms-officiel.webp',badge:data.prestige===true?'/prestige-notification.png':'/badge-96.png',color:data.prestige===true?'#c5a15b':'#ff951f',tag:String(data.tag||id).slice(0,95),
  renotify:urgent,requireInteraction:urgent,vibrate:urgent?[220,110,220,110,380]:undefined,data:{url,urgent},silent:false
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const destination=new URL(allowed(event.notification.data?.url)?event.notification.data.url:'/#/admin',self.location.origin);
 if(destination.origin!==self.location.origin)return;
 event.waitUntil((async()=>{
  const pages=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const c of pages){if(new URL(c.url).origin===destination.origin){await c.focus();if('navigate'in c)await c.navigate(destination.href);return}}
  await self.clients.openWindow(destination.href);
 })());
});