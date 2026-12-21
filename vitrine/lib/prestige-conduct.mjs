export async function recordConduct(db,uid,source,category,decision,message,maskContact,parent=null){
 if(!['reject','concierge','market'].includes(decision))return;
 // Never save rejected images, contact information, raw unsubmitted drafts, or an uncertain AI result.
 const safe=(typeof maskContact==='function'?maskContact(String(message||'')):String(message||'')).replace(/\b\d{1,5}\s+(?:rue|avenue|boulevard|impasse|allée|chemin|route)\b[^\n.,;]*/gi,'[adresse masquée]').slice(0,600);
 try{await db('rpc/meca_prestige_record_conduct','','POST',{p_owner:uid,p_source:source,p_category:category,p_decision:decision,p_excerpt:safe,p_parent:parent})}catch{}
}
