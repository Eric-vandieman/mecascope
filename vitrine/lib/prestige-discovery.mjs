// Discovery does not confer verified-member status or extend paid privileges.
export const DISCOVERY_DAYS=30;
export const DISCOVERY_OPENING=Date.parse('2027-01-06T17:00:00.000Z');
const DAY=86400000;
export const discoveryStart=m=>{const t=Date.parse(m?.admission_review?.president_admitted_at);return m?.status==='pending'&&Number.isFinite(t)?Math.max(t,DISCOVERY_OPENING):null;};
export const discoveryUntil=m=>{const t=discoveryStart(m);return t===null?null:new Date(t+DISCOVERY_DAYS*DAY).toISOString();};
export const discoveryActive=(m,now=Date.now())=>{const end=discoveryUntil(m);return !!end&&!!m.admission_car_id&&!!m.avatar_key&&!!m.admission_phone&&(Date.parse(end)>now||m.admission_review?.state==='ready');};
export const discoveryStatus=(m,now=Date.now())=>m?.status==='approved'?'verified':m?.status==='suspended'?'suspended':m?.status==='rejected'?'rejected':m?.status==='pending'&&discoveryUntil(m)&&m.admission_review?.state==='ready'?'review':discoveryActive(m,now)?'discovery':discoveryUntil(m)?'expired':'incomplete';
export const reminderStage=(m,now=Date.now())=>{const start=discoveryStart(m);if(start===null||m.admission_review?.state==='ready')return null;const day=Math.floor((now-start)/DAY);return day>=30?30:day>=29?29:day>=23?23:day>=15?15:day>=0?0:null;};
export const discoveryFeedActions=new Set(['feed-list','feed-create','feed-like','feed-report','feed-remove','feed-media','feed-notifications','feed-notification-read']);
export const discoveryActions=new Set([...discoveryFeedActions,'editorial','gazette-pdf','daily','daily-answer','daily-games','daily-game-answer','game-ranking']);
export const communityMember=m=>m?.status==='approved'||discoveryActive(m);
export const discoveryPostCutoff='2027-01-06T17:00:00.000Z';
