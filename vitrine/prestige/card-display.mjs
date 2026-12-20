// Only the server-projected, current member status controls the visible card.
export function memberCardKind(member){
 if(!member||member.demo)return null;
 if(member.president===true)return 'president';
 if(['black','gold','vip'].includes(member.avatarTier))return member.avatarTier;
 return null;
}
export const cardLabels={black:'Détenteur de la carte Mécascope Black',gold:'Détenteur de la carte Privilège Mécascope Gold',vip:'Détenteur de la carte Mécascope VIP Diamant',president:'Président & Fondateur de Mécascope Prestige'};
