import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeReactions,handleCircleFeed,positiveReactionKeys} from '../vitrine/lib/prestige-circle-feed.mjs';
test('réactions positives exclusivement et un choix par membre',()=>{assert.deepEqual(positiveReactionKeys,['like','love','bravo','wow']);assert.deepEqual(summarizeReactions([{owner_id:'u',reaction:'love'},{owner_id:'v',reaction:'bravo'}],'u'),{likes:2,liked:true,ownReaction:'love',reactionCounts:{like:0,love:1,bravo:1,wow:0}})});
test('une réaction négative est refusée côté serveur',async()=>{const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';await assert.rejects(handleCircleFeed({db:async(t)=>t==='members'?[{user_id:'u'}]:[{id,owner_id:'u',parent_id:null}],uid:'u',m:{status:'approved'},a:'feed-like',b:{id,liked:true,reaction:'dislike'},req:{method:'POST'}}),e=>e.status===400)});
