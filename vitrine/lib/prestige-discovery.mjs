// Discovery does not confer verified-member status or extend paid privileges.
export const DISCOVERY_DAYS=30;
export const DISCOVERY_OPENING=Date.parse('2027-01-06T17:00:00.000Z');
const DAY=86400000;
export const discoveryStart=m=>null;
export const discoveryUntil=m=>null;
export const discoveryActive=(m,now=Date.now())=>false;
export const discoveryStatus=m=>m?.status==='approved'?'approved':m?.status==='suspended'?'suspended':m?.status==='rejected'?'rejected':'incomplete';
export const reminderStage=(m,now=Date.now())=>null;
export const discoveryFeedActions=new Set(['feed-list','feed-create','feed-like','feed-report','feed-remove','feed-media','feed-notifications','feed-notification-read']);
export const discoveryActions=new Set([...discoveryFeedActions,'editorial','gazette-pdf','daily','daily-answer','daily-games','daily-game-answer','game-ranking']);
export const communityMember=m=>m?.status==='approved'||discoveryActive(m);
export const discoveryPostCutoff='2027-01-06T17:00:00.000Z';
