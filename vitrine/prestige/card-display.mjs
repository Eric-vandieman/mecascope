// Only the server-projected, current member status controls the visible card.
export function memberCardKind(member){
 if(!member||member.demo)return null;
 if(member.president===true)return 'president';
 if(member.avatarTier==='black'||member.avatarTier==='gold')return member.avatarTier;
 return null;
}
export const cardLabels={black:'Détenteur de la carte Mécascope Black',gold:'Détenteur de la carte Privilège Mécascope Gold VIP',president:'Président & Fondateur de Mécascope Prestige'};
