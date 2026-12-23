// Discovery does not confer verified-member status or extend paid privileges.
export const DISCOVERY_DAYS=30;
export const discoveryUntil=m=>m?.status==='pending'&&typeof m.admission_review?.discovery_started_at==='string'&&Number.isFinite(Date.parse(m.admission_review.discovery_started_at))?new Date(Date.parse(m.admission_review.discovery_started_at)+DISCOVERY_DAYS*86400000).toISOString():null;
export const discoveryActive=(m,now=Date.now())=>{const end=discoveryUntil(m);return !!end&&Date.parse(m.admission_review.discovery_started_at)<=now&&Date.parse(end)>now&&!!m.admission_car_id&&!!m.avatar_key&&!!m.admission_phone;};
export const discoveryFeedActions=new Set(['feed-list','feed-create','feed-like','feed-report','feed-remove','feed-media','feed-notifications','feed-notification-read']);
export const discoveryActions=new Set([...discoveryFeedActions,'editorial','gazette-pdf','daily','daily-answer','daily-games','daily-game-answer','game-ranking']);
export const communityMember=m=>m?.status==='approved'||discoveryActive(m);
export const discoveryPostCutoff='2027-01-06T17:00:00.000Z';
