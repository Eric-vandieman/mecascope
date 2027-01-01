const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export function profileId(member){
 if(!member||member.demo)return null;
 const id=member.garage_id||member.member_id||member.member||member.user_id||member.id;
 return typeof id==='string'&&uuid.test(id)?id:null;
}
// Identity links are explicit; the avatar itself remains reusable inside other controls.
export function memberLink(member,content,onOpen,{enabled=true,avatar=false}={}){
 const id=profileId(member);
 if(!id||!enabled||typeof onOpen!=='function')return content;
 const b=document.createElement('button');b.type='button';b.className='member-profile-link'+(avatar?' member-profile-photo-link':'');
 b.title='Voir le profil de '+(member.pseudo||'ce membre');b.setAttribute('aria-label',b.title);
 b.append(content);b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();onOpen(id)});return b;
}
