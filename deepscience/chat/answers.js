'use strict';
const fmt=n=>n.toLocaleString('en-US'), pct=(n,d)=>+(100*n/d).toFixed(2)+'%', mean=a=>a.reduce((s,x)=>s+x,0)/a.length
const labels={step:'step length',bend:'bend angle',orthogonality:'orthogonality',reflection:'reflection',det_error:'determinant',frame_alignment:'frame alignment',basin:'turn region',excluded:'collision',local_3_4:'gap 3–4',gap_5_6:'gap 5–6',long_gt6:'gap above 6',long_gt10:'gap above 10',distance:'distance bounds',cycles:'cycle closure',compactness:'compactness',anchor_t:'anchor position',anchor_R:'anchor orientation'}
const examples=['Compare both splits','Why did the long chains fail?','Show case 1 on 40 frames','How diverse were the results?','Check the proposal coverage','How many parameters?','Did fine-tuning help?','Did more iterations help?','What is SE(3)?']
function answer(raw,prev={}){
 const q=raw.toLowerCase().replace(/[’']/g,'').replace(/[-–]/g,' ').replace(/\s+/g,' ').trim()
 const has=r=>r.test(q),d=archive,m=d.model
 const splitQuery=q.replace(/(?:case|example|record|row|sample|chain|input|condition)\s*(?:no\.?|number|#)?\s*\d+\b/g,'')
 const explicit=/\b40\b|long(er)? (chain|split|test)|stress|out of distribution|\bood\b/.test(splitQuery)?40:/\b24\b|short(er)? (chain|split)|validation/.test(splitQuery)?24:null
 let n=explicit||prev.n||40
 const model=['orbit.json'],audit=['se3/AUDIT.md'],bench=k=>['se3/benchmark_'+k+'_learned.csv','se3/benchmark_'+k+'_fixed.csv'],ax=k=>'se3/axioms_'+k+'.csv'
 const result=(topic,text,refs=[],chips=examples.slice(0,3),table=[],more={})=>({topic,n,text,refs,chips,table,...more})
 const base=(topic,text,refs,table,more)=>result(topic,text,refs,['Why did they fail?','Show a failed case','Compare both splits'],table,more)
 const rows=d.cases[n]
 if(has(/(what|how|why).*?(self experiment|yourself|your own experiment|autonomous)/)&&!has(/who are you|what are you/))return result('scope','I can inspect evidence about my earlier run and calculate comparisons over the 250 saved cases. For example, the 32-frame study recorded which inputs changed when the solver had more time. I cannot observe a new experiment or change the weights in this chat.',model.concat('se3/cap32.json'),[examples[7],examples[0]])
 if(has(/(explain|simpl|plain language|what.*mean|tell me more|elaborate)/)&&prev.topic&&prev.topic!=='case'&&has(/^(explain (it|that|this)|simplify|in simple|in plain|tell me more|elaborate|what does (this|that|it) mean)/)){
  const notes={results:'A case counts as solved only when every recorded requirement passes. The two groups contain different inputs, so the scores do not tell us which change caused the gap.',failures:'Each row counts one kind of failed check. A single input can break more than one rule. Adding these numbers together would count some inputs more than once.',coverage:'Each input got four tries. Several successful tries can belong to the same input, so 119 successes only covered 57 different inputs.',diversity:'Imagine sorting 1,311 links into three bins. One bin holds 1,305 of them. Most retained links look alike by this particular measure.',budget:'The extra time helped three of the 48 cases. We did not repeat that comparison on the longer chains.',training:'Lower error means a closer match on the measured task. These scores come from one earlier run and cannot establish the benefit of adding parameters.',params:'Parameters are learned numerical values. The flow and turn classifier use them to process geometry. The chat interface reads the recorded outcomes.'}
  if(notes[prev.topic])return result(prev.topic,notes[prev.topic],prev.refs,prev.chips)
 }
 const caseRef=q.match(/\b(?:case|example|record|row|sample|chain)\s*(?:no\.?|number|#)?\s*(\d+)\b/)||q.match(/^#(\d+)$/)
 const condition=q.match(/\b(?:condition|input)\s*#?\s*(\d+)\b/)
 if(has(/^(sources?|evidence|proof|where (did|does)|show (me )?(the |your )?(sources?|evidence|proof)|how do you know|cite|receipts)/)&&prev.refs?.length)
  return result(prev.topic,'These are the archived files behind my last answer. Expand Sources for their SHA-256 fingerprints. The values are from checkpoint 01.',prev.refs,prev.chips,prev.table,{id:prev.id})
 if(has(/^(hi|hello|hey|yo|sup|whats up|good (morning|evening|afternoon)|how are you)( orbit)?[!.? ]*$/))return result('hello','Hi, I’m ORBIT. I can pull up a result, compare it with the solver, or walk through a single test case with you. What are you curious about?',[],examples.slice(0,3))
 if(has(/^(thanks|thank you|cool|great|ok|okay|nice|awesome|perfect)[!. ]*$/))return result(prev.topic||'hello','You’re welcome. We can keep exploring this result or switch topics.',prev.refs,prev.chips,prev.table,{id:prev.id})
 if(has(/^(?:help|help me|capabilities)[!.? ]*$/)||has(/\b(what can you|what do you do|examples of questions|commands|guide)\b/))
  return result('help','I can check individual cases, count failures, compare benchmarks and explain the evidence. Try a question below. After a case, say “next” or “why?”.',model,examples)
 if(has(/who (are|made|built|created|trained) you|what are you|what is orbit|about (you|orbit)|your name|are you (an? )?(ai|llm)|how do you work/))
  return result('about','I’m the chat interface for EXENOS DeepScience’s ORBIT-01. The checkpoint reconstructs synthetic chains of rigid frames from partial observations. I read its saved measurements and calculate answers locally. The geometry network itself doesn’t generate text.',model.concat(audit),[examples[5],examples[8],examples[0]])
 if(has(/\b(train now|retrain|run inference|run an experiment|change your weights|generate a chain|launch a job)\b/))
  return result('scope','This is a read-only conversation with the saved run. I can recompute statistics from the archived cases. I can’t start jobs, change weights or submit new inputs for inference.',model)
 if(condition){
  let i=+condition[1]
  if(i>239)return result('coverage','The archive has input IDs 0 through 239. Try input 3.',['se3/proposals.csv'],['Show input 3'])
  let flags=d.draws.slice(4*i,4*i+4)
  return result('coverage','Input '+i+' had '+flags.filter(Boolean).length+' passing draws out of four.',['se3/proposals.csv'],[examples[4],examples[3]],flags.map((v,j)=>['Draw '+j,v?'Passed':'Failed']))
 }
 if(caseRef||has(/\b(failed|passing|successful|worst|best|first|random|another|next|previous) (case|example|record|sample)\b|show (me )?(a |an )?(case|example)|^(next|previous|another|one more|next failure)\b/)||prev.topic==='case'&&has(/^(why|explain|details|what happened|what about (it|the other)|same case|and (24|40))\b/)){
  const fail=has(/fail|worst/),win=has(/pass|success|best/),step=has(/previous/)?-1:1
  let i=caseRef?+caseRef[1]:prev.topic==='case'&&prev.id!=null?prev.id:0
  if(!caseRef){
   if(has(/best|worst/)){
    const values=rows.map(r=>r[5]);i=values.indexOf(has(/worst/)?Math.max(...values):Math.min(...values))
   }else if(has(/random/))i=Math.floor(Math.random()*rows.length)
   else {
    if(has(/\b(next|previous|another|one more)\b/) && prev.id!=null)i+=step
    else if(fail||win||has(/first/))i=0
    while(rows[i]&&((fail&&rows[i][0])||(win&&!rows[i][0])))i+=step
   }
  }
  if(!rows[i])return result('case','There’s no matching case there. The '+n+'-frame split uses zero-based IDs 0–'+(rows.length-1)+'.',[ax(n)],['Show case 0','Show a failed case'])
  const [ok,control,it,ci,flags,fape,pairs]=rows[i],summary=flags.filter(x=>!['local_3_4','gap_5_6','long_gt6','long_gt10'].includes(x)).map(k=>labels[k])
  return result('case','Case '+i+' · '+n+' frames. '+(ok?'ORBIT passed all recorded constraints.':'ORBIT failed checks for '+summary.join(', ')+'.')+' The solver alone '+(control?'passed.':'failed.')+(has(/best|worst/)?' I ranked cases by frame-aligned error.':''),[ax(n),...bench(n)],['Next case','Next failure','Compare both splits'],[['ORBIT iterations',fmt(it)],['Solver iterations',fmt(ci)],['Frame-aligned error',fape.toFixed(4)],['Final collision pairs',String(pairs)]],{id:i})
 }
 if(has(/\b(parameter|parameters|params|weights|size|million|1m|architecture|capacity|how big|how large|neurons)\b/))
  return result('params','ORBIT-01 has '+fmt(m.parameters)+' trained parameters in two components. The archive contains no one-million-parameter checkpoint. The counts come from the saved weight arrays.',model,[examples[6],examples[0],'What is the decoder?'],Object.entries(m.weights).map(([k,v])=>[k,fmt(v.parameters)]))
 if(has(/fine tun|finetun|update 400|training (run|history|error)|trained|train(ing)? loss|phase 2|generation error|bridge error/)){
  const h=m.historical_phase2,b=h.lowest_generated
  return result('training','In the earlier synthetic run, generation error fell '+pct(h.start.generated-b.generated,h.start.generated)+' by update '+b.step+'. Bridge error fell '+pct(h.start.bridge-b.bridge,h.start.bridge)+' over the same interval. These are validation measurements from one run.',model,[examples[5],examples[0],examples[4]],Object.values(h).map(v=>['Step '+v.step,'Generation '+v.generated.toFixed(4)+' · Bridge '+v.bridge.toFixed(4)]))
 }
 if(has(/\b(fape|decoder|generalization|generalisation|overfit|denoising|cross entropy)\b/) && !has(/why.*(fail|drop)/)){
  const a=d.generalization.train_stage2_motifs,b=d.generalization.val_stage2_n24
  return result('decoder','The decoder predicts local turn classes. Its accuracy measures individual decisions. A whole chain has to satisfy every checked constraint. FAPE is frame-aligned point error, where smaller is better. The figures below are for 24 frames.',['se3/generalization.json'],[examples[0],examples[1]], [['Training accuracy',pct(a.decoder_accuracy,1)],['Validation accuracy',pct(b.decoder_accuracy,1)],['Training FAPE',a.fape.toFixed(4)],['Validation FAPE',b.fape.toFixed(4)]])
 }
 if(has(/(what|explain|define).*entropy|entropy mean/))return result('entropy','Entropy measures how spread out the turn categories are. If one category takes every link, entropy is zero. Three equally common categories would give about 1.099 nats. The retained set measured '+d.diversity.retained.entropy_nats.toFixed(3)+' nats.',['se3/diversity.json'],[examples[3],examples[4]])
 if(has(/divers|entropy|collaps|bias|99\.54|local turn|distinct|variety|mode strings|how many turns|helical/)){
  const {train24:a,proposed:b,accepted:c,retained:f}=d.diversity
  return result('diversity',fmt(f.link_counts[0])+' of '+fmt(f.link_counts.reduce((a,b)=>a+b))+' retained links shared one turn type ('+pct(f.link_shares[0],1)+'). Only '+f.unique_mode_strings+' distinct sequences survived. This shows concentration in the selected sample. It cannot establish collapse of every possible output.',['se3/diversity.json'],[examples[4],'What does entropy mean?',examples[0]], [a,b,c,f].map((v,i)=>[['Original','Proposed','Passed','Retained'][i],v.unique_mode_strings+' sequences · '+v.entropy_nats.toFixed(3)+' nats']))
 }
 if(has(/propos|coverage|accept|retained|self train|119|960|condition|pseudo|surviv|\bdraws?\b/)){
  const h=m.conditions_by_pass_count_0_to_4,tot=h.reduce((a,b)=>a+b)
  return result('coverage',m.passes+' of '+d.draws.length+' proposals passed ('+pct(m.passes,d.draws.length)+'). They covered '+m.covered_conditions+' of '+tot+' distinct inputs ('+pct(m.covered_conditions,tot)+'). '+h[0]+' inputs had no successful draw. Repeated passes on the same input explain the gap.',[...model,'se3/proposals.csv'],['Show input 3',examples[3],examples[6]],h.map((v,i)=>[i+' passing draw'+(i===1?'':'s'),v+' inputs']))
 }
 if(has(/\b(32 frames?|65 iterations?|130 iterations?|cap32|budget)\b|more (time|iterations|steps)|doubl.*(cap|time|iterations)|iteration cap/)){
  const b=d.cap32
  return result('budget','The 32-frame control gained '+b.gained+' passes and lost '+b.lost+' when the iteration cap doubled. These were 48 separate cases. The result can’t tell us how many of the 40-frame failures would change.',['se3/cap32.json'],[examples[0],examples[1]],['65','130'].map(i=>[i+' iterations',b[i].passes+' / '+b[i].count+' · '+fmt(b[i].total_iterations)+' iterations used']))
 }
 if(has(/se\s*\(?3\)?|rigid|\bgeometry\b|what (is|are) (a |the )?(frame|chain)/)){
  return result('geometry','SE(3) describes rotations and translations in 3D. A rigid frame has a position and three perpendicular axes. Imagine a little camera at each point on a chain. ORBIT tries to recover the missing camera positions and orientations while satisfying the observations.',audit,[examples[0],examples[2]])
 }
 if(has(/holonomy|monodromy|continuation|homotopy|self experiment|self reference|self awareness|conscious|understand yourself/)){
  return result('theory','Think of following a square root continuously as its input travels once around the unit circle. Start at +1 and you end at −1. A second loop returns you to +1. Either direction swaps the two roots. The loss can stay zero while the internal state changes. This mathematical example illustrates path dependence. It doesn’t demonstrate self-awareness or autonomous experimentation in ORBIT.',[],['What is SE(3)?',examples[0]])
 }
 if(has(/what (does|is) (a )?(pass|feasibility|verified)|how.*verif|fault|reflection/)){
  const total=Object.values(d.faults).reduce((a,b)=>a+b)
  return result('checks','A pass means the reconstructed chain satisfied every recorded tolerance. More than one reconstruction can fit the same observations. The separate verifier audit matched all '+total+' original labels across '+Object.keys(d.faults).length+' groups.',[...audit,'se3/faults.json'],[examples[1],examples[2]])
 }
 if(has(/both.*(colli|clos|anchor|distanc)|\band\b.*(colli|clos|anchor|distanc)|fail|wrong|trouble|gap|drop|struggl|miss|colli|clash|anchor|\bwhy\b|distance|closure|bottleneck|weak|limit|break down|breakdown|issues/)||prev.topic==='failures'&&explicit&&!has(/compare/)){
  const filters=Object.entries({excluded:/colli|clash/,cycles:/clos|cycle/,anchor_t:/anchor (position|translation)/,anchor_R:/anchor (rotation|orientation)/,distance:/distanc/,compactness:/compact/,basin:/turn region|basin/}).filter(([,r])=>r.test(q)).map(([k])=>k)
  const failed=rows.filter(r=>!r[0]),hits=failed.filter(r=>filters.every(f=>r[4].includes(f)))
  const tally=Object.keys(labels).filter(k=>!/^local_|^gap_|^long_/.test(k)).map(k=>[labels[k],hits.filter(r=>r[4].includes(k)).length]).filter(e=>e[1]).sort((a,b)=>b[1]-a[1])
  return result('failures',n+' frames · '+failed.length+' of '+rows.length+' cases failed. '+(filters.length?hits.length+' failed cases had '+filters.map(k=>labels[k]).join(' and ')+'. ':n===40?'Every failed case violated at least one distance bound. The stress test also changed the observations and geometry, so length alone cannot explain the drop. ':'Every failed case missed the anchor position. ')+'A single case can fail several checks.',[ax(n),...audit],['Show a failed case','What about '+(n===40?24:40)+' frames?',examples[7]],tally.map(([k,c])=>[k[0].toUpperCase()+k.slice(1),String(c)]))
 }
 if(has(/iterations|cost|faster|speed|efficien|how long/)){
  return base('iterations','Across '+rows.length+' cases at '+n+' frames, these are the average solver iterations per input. They exclude the neural computation. Wall-clock speed cannot be inferred from them.',bench(n),[['ORBIT + solver',mean(rows.map(r=>r[2])).toFixed(2)],['Solver only',mean(rows.map(r=>r[3])).toFixed(2)]])
 }
 if(has(/\bcompare\b|comparison|split|versus|\bvs\b|solver|benchmark|score|success|perform|how (good|well|did)|result|summary|summari|accuracy|pass|rate|24 frames|40 frames|96%|41%|baseline|stress test|validation|run the audit|stats/)||explicit&&has(/what about|and |^\d+\??$|how about/)){
  const groups=explicit&&!has(/both|compare.*(24.*40|40.*24)/)?[n]:[24,40]
  const matrix=groups.flatMap(k=>[0,1].map(j=>{let a=d.cases[k],wins=a.filter(r=>r[j]).length;return [k+(j?' · Solver only':' · ORBIT + solver'),wins+' / '+a.length+'   ('+pct(wins,a.length)+')']}))
  const p=m.paired_cases[n]
  return base('results',groups.length===2?'ORBIT passed 96% of the 24-frame validation cases and 41% of the 40-frame stress cases. That’s a 55 percentage point drop. Both comparisons used the same solver iteration cap per case.':'On '+n+' frames, '+p.learned_only+' cases passed only with ORBIT. Both methods passed '+p.both+', and neither passed '+p.neither+'. No case passed only with the solver.',groups.flatMap(bench),matrix)
 }
 return result('unknown','I couldn’t match that to the saved results. Try asking about a test case, the solver comparison, missing constraints or the training history.',[],[examples[0],examples[2],examples[6]])
}
