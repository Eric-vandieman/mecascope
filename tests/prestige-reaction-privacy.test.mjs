import test from 'node:test';
import assert from 'node:assert/strict';
import {handleCircleFeed} from '../vitrine/lib/prestige-circle-feed.mjs';
const m={status:'approved'},uid='member-test',res=()=>({status(n){this.code=n;return this},json(x){this.body=x;return x}});
test('visibility and guides default to enabled, no tracking ids returned',async()=>{const r=res();await handleCircleFeed({db:async()=>[],uid,m,a:'feed-community-preferences',req:{method:'GET'},res:r});assert.deepEqual(r.body,{showReactions:true,guidesEnabled:true,seen:[]})});
test('preference changes use authenticated owner, never caller supplied identity',async()=>{const r=res();let write;await handleCircleFeed({db:async(t,q,method,body)=>{write=body;return []},uid,m,a:'feed-community-save',b:{showReactions:false,owner_id:'someone-else'},req:{method:'POST'},res:r});assert.equal(write.p_owner,uid);assert.equal(write.p_show_reactions,false)});
test('guide acknowledgment rejects arbitrary keys',async()=>assert.rejects(handleCircleFeed({uid,m,a:'feed-guide-seen',b:{key:'arbitrary'},req:{method:'POST'}}),e=>e.status===400));
test('non-members cannot request names',async()=>assert.rejects(handleCircleFeed({m:{status:'pending'},a:'feed-reaction-people',req:{method:'GET'}}),e=>e.status===403));
