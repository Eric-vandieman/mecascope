'use strict';
(()=>{
 const formatter=new Intl.DateTimeFormat('fr-FR',{
  timeZone:'Europe/Paris',day:'2-digit',month:'2-digit',year:'numeric',
  hour:'2-digit',minute:'2-digit',hourCycle:'h23'
 });
 function parse(value){
  // Timestamps from Supabase include an offset. Do not invent a time for date-only records.
  if(typeof value!=='string'||!/[T ]\d{2}:\d{2}.*(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(value))return null;
  const date=new Date(value);
  return Number.isFinite(date.getTime())?date:null;
 }
 function format(value){
  const date=parse(value);
  return date?formatter.format(date):'Date non renseignée';
 }
 function time(value,prefix=''){
  const date=parse(value),node=document.createElement(date?'time':'span');
  if(date)node.dateTime=date.toISOString();
  node.textContent=date?prefix+formatter.format(date):'Date non renseignée';
  node.className='meca-interaction-time';
  return node;
 }
 function header(label,value,prefix=''){
  const row=document.createElement('header'),title=document.createElement('strong');
  row.className='meca-interaction-heading';title.textContent=label;
  row.append(title,time(value,prefix));
  return row;
 }
 const api={parse,format,time,header};
 if(typeof window!=='undefined')window.mecaInteractionClock=api;
 if(typeof module!=='undefined')module.exports=api;
})();
