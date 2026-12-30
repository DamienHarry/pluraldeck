"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const pd=require("./core.cjs");
const prior=require("./examples/alerts.before.json");
const current=require("./examples/alerts.after.json");
const bad=(code,fn)=>assert.throws(fn,err=>err instanceof pd.DeckError&&err.code===code);
function screen(domains,en,other={}){
  return {format:"pluraldeck/1",domains,messages:{en},...other};
}

test("18/18 twice with identical saved text misses six settings and three rotated messages",()=>{
  const d=pd.compare(prior,current);
  const v=pd.deltaSummary(d);
  assert.deepEqual(v.before,{states:"8",covered:18,reachable:18,saved:2});
  assert.deepEqual(v.after,v.before);
  assert.deepEqual(v.states,{shared:"8",onlyBefore:"0",onlyAfter:"0",affected:"6",groups:8});
  assert.deepEqual(v.messages,{shared:9,removed:0,added:0,changed:3,unseen:3,occurrences:"12"});
  assert.deepEqual(v.tests,{shared:2,showing:0});
  assert.deepEqual(v.plan,{add:2,lower:2,minimal:true,widest:2});
  assert.equal(d.changed.length,3);
  for(const p of d.changed){
    assert.equal(p.states,4n);
    assert.equal(p.locale,"zh-CN");
  }
  for(const r of d.rows){
    const [a,b,c]=r.values;
    const visible=pd.inspectChange(d,r.values);
    const changes=[a!==b,b!==c,c!==a];
    assert.deepEqual(d.changed.map(p=>pd.contains(visible.mask,p.id)),changes);
    assert.equal(r.mask,visible.mask);
    assert.equal(pd.count(r.mask),r.saved.length?0:2);
  }
  assert.throws(()=>pd.replay(pd.audit(current),pd.fixtures(pd.audit(prior),"saved")));
  const report=pd.deltaReport(d);
  assert.deepEqual(report.summary,v);
  assert.equal(report.messages.length,3);
  assert.ok(report.messages.every(x=>x.before.text!==x.after.text&&x.seenBy.length===0));
  assert.deepEqual(report.append.map(r=>r.input),pd.extend(d).tests.slice(2));
  assert.ok(!/delivery|receipts|promotions|通过|SMS|zh-CN/i.test(pd.encode(v)));
});

test("an independent enumeration proves the smallest append and reveals partial progress",()=>{
  const all=[];
  for(const x of [0,1])for(const y of [0,1])for(const z of [0,1]){
    all.push([x!==y,y!==z,z!==x]);
  }
  assert.equal(all.filter(row=>row.every(Boolean)).length,0);
  assert.equal(all.flatMap((row,i)=>all.slice(i+1).filter(r=>r.every((x,j)=>x||row[j]))).length,12);
  const input={...current,pins:[2,1]},raw=JSON.stringify(input);
  const next=pd.extend(pd.compare(prior,input));
  assert.equal(next.tests.length,4);
  assert.deepEqual(next.tests.slice(0,2),input.tests);
  assert.deepEqual(next.pins,[2,1]);
  assert.equal(JSON.stringify(input),raw);
  const partial=pd.compare(prior,{...next,tests:next.tests.slice(0,3)});
  assert.equal(partial.hidden.length,1);
  assert.equal(partial.plan.rows.length,1);
  const done=pd.compare(prior,next);
  assert.equal(done.different,true);
  assert.equal(done.hidden.length,0);
  assert.equal(done.plan.rows.length,0);
  assert.deepEqual(pd.extend(done),next);
});

test("matching shuffled domains, languages, keys and values is independent of object order",()=>{
  const reverse=obj=>Object.fromEntries(Object.entries(obj).reverse());
  const after={...prior,domains:reverse(Object.fromEntries(Object.entries(prior.domains).map(([n,a])=>[n,a.toReversed()]))),
    messages:reverse(Object.fromEntries(Object.entries(prior.messages).map(([n,obj])=>[n,reverse(obj)])))};
  const d=pd.compare(prior,after);
  assert.equal(d.different,false);
  assert.equal(d.shared,8n);
  assert.equal(d.pairs.length,9);
  assert.deepEqual(d.saved.map(r=>after.domains.offers.includes(r.values[0])),[true,true]);
  assert.deepEqual(pd.extend(d).tests,prior.tests);
  bad("align",()=>pd.compare(prior,{...after,domains:{...after.domains,m:[0]},tests:[]}));
});

test("narrowed scope loses 12 assignments even when the shared texts and tests agree",()=>{
  const a=require("./examples/locker.json"),b=require("./examples/locker.narrow.json");
  for(const [old,newer,drop,add] of [[a,b,12n,0n],[b,a,0n,12n]]){
    const d=pd.compare(old,newer);
    assert.equal(d.onlyBefore,drop);assert.equal(d.onlyAfter,add);
    assert.equal(d.shared,84n);assert.equal(d.affected,0n);
    assert.ok(d.scopeChanged&&d.different);
    const report=pd.deltaReport(d);
    const witness=report.firstOnlyBefore||report.firstOnlyAfter;
    const r=pd.inspectChange(d,d.names.map(k=>witness[k]));
    assert.equal(r.scope,drop?"before":"after");
    assert.equal(r.mask,0n);
  }
});

test("same-sized scope changes respect type, exclusions and previously invalid tests",()=>{
  const old=screen({n:[1,2,3],x:["a","b"]},{m:"old"},{exclude:[{n:1,x:"a"}]});
  const newer=screen({x:["b","a"],n:[1,2,4]},{m:"new"},{exclude:[{n:2,x:"a"}],
    tests:[{x:"a",n:1},{x:"b",n:4}]});
  const d=pd.compare(old,newer);
  assert.deepEqual([d.shared,d.onlyBefore,d.onlyAfter,d.affected],[2n,3n,3n,2n]);
  assert.equal(d.hidden.length,1);
  assert.equal(pd.deltaSummary(d).tests.shared,0);
  assert.ok(d.saved.every(r=>r.scope==="after"));
  bad("tests",()=>pd.inspectChange(d,["c",1]));
  bad("tests",()=>pd.inspectChange(d,new Array(2)));
  const none=pd.compare(old,{...old,domains:{n:["1","2","3"],x:["a","b"]},exclude:[]});
  assert.equal(none.shared,0n);
  assert.equal(none.affected,0n);
  assert.equal(none.onlyBefore,5n);
  assert.equal(none.onlyAfter,6n);
});

test("missing message identities cannot be silently dropped or mistaken for wording edits",()=>{
  const p=screen({x:[1]},{"x/y":"<b>Hi</b>",["__proto__"]:"Hi"});
  const d=pd.compare({...p,messages:{...p.messages,es:p.messages.en}},
    {...p,messages:{en:{["__proto__"]:"<i>Hi</i>",extra:"Hello"},"en-US":{extra:"Hello",["__proto__"]:"Hi"}}});
  assert.equal(d.affected,0n);
  assert.equal(d.added.length,3);assert.equal(d.removed.length,3);
  assert.deepEqual(d.pairs.map(p=>p.key),["__proto__"]);
  assert.equal(d.scopeChanged,true);
  assert.equal(pd.deltaReport(d).messages.length,0);
});

test("cancelling equality does not suppress actual interpolation differences",()=>{
  const a=screen({n:[0,1,2,3],m:[0,1,2,3]},
    {line:"{n, plural, one {One} other {#}}",foo:"{m} / {n} / {m}"},
    {tests:[{n:1,m:2},{n:2,m:2}]});
  const b={...a,messages:{en:{line:"{n, plural, one {One} other {{m, number}}}",foo:"{m} / {m} / {m}"}}};
  const d=pd.compare(a,b);
  assert.equal(d.shared,16n);
  assert.equal(d.affected,12n);
  assert.deepEqual(d.changed.map(p=>p.states),[9n,12n]);
  assert.deepEqual(d.changed.map(p=>p.saved),[[],[1]]);
  assert.equal(d.plan.rows.length,1);
});

test("non-selector text, rich tags, invisible spaces and changes of fixed parameters",()=>{
  const a=screen({k:[1,2]}, {same:"<b>{who}</b>",nbsp:"1 000",unit:"{rate,number,percent}",tiny:"é"},
    {values:{who:"Kit",rate:0.05}});
  const b=screen(a.domains,{same:"<em>{who}</em>",nbsp:"1\u00a0000",unit:"{rate,number,percent}",tiny:"e\u0301"},
    {values:{who:"Kit",rate:0.06}});
  const d=pd.compare(a,b);
  assert.equal(d.shared,2n);assert.equal(d.affected,2n);
  assert.equal(d.changed.length,3);
  assert.equal(d.rows.length,1);
  assert.equal(d.plan.rows.length,1);
  assert.equal(pd.compare(a,{...a,values:{...a.values,who:"Alex"}}).affected,2n);
  bad("plain",()=>pd.audit(a));
});

test("a repeated prefix, suffix and unreferenced dimensions preserve enormous exact counts",()=>{
  const domains=Object.fromEntries(Array.from({length:12},(_,i)=>["a"+i,{from:0,to:5000}]));
  const a=screen(domains,{m:"{a0,number} <em>{a1}</em> X {a2,number,percent}"});
  const b=screen(domains,{m:"{a0,number} <i>{a1}</i> Y {a2,number,percent}"},
    {tests:[Object.fromEntries(Object.keys(domains).map(k=>[k,4999]))]});
  const d=pd.compare(a,b);
  assert.equal(d.affected,5001n**12n);
  assert.equal(d.rows.length,1);
  assert.equal(d.plan.rows.length,0);
  assert.deepEqual(d.changed[0].saved,[1]);
  assert.equal(pd.deltaReport(d).messages[0].states,String(5001n**12n));
  assert.notEqual(pd.inspectChange(d,d.saved[0].values).before[0].text,pd.inspectChange(d,d.rows[0].values).before[0].text);
});

test("pound, offsets, number styles and explicit matches are evaluated by the formatter",()=>{
  const a=screen({n:[0,1,2,3,3.1]},{n:"{n,plural,offset:1 =0 {Zero} other {<b>#</b>}}",p:"{n,number,integer}"});
  const b=screen(a.domains,{n:"{n,plural,offset:2 =0 {Zero} other {<b>#</b>}}",p:"{n,number}"});
  const d=pd.compare(a,b);
  assert.deepEqual(d.changed.map(p=>p.states),[4n,1n]);
  assert.equal(d.differences,5n);
  assert.equal(d.plan.rows.length,1);
  assert.deepEqual(d.plan.rows[0].values,[3.1]);
});

test("two text fragments can match after concatenation for only one value",()=>{
  const a=screen({x:["x","xy","y"]},{m:"x{x}"});
  const b=screen(a.domains,{m:"{x}x"});
  const d=pd.compare(a,b);
  assert.equal(d.affected,2n);
  assert.equal(d.rows.length,3);
  assert.notEqual(d.plan.rows[0].values[0],"x");
});

test("area limits stop hard cases and exported additions keep the case limit",()=>{
  const pair={a:{from:1,to:225},b:{from:1,to:225}};
  bad("compareWork",()=>pd.compare(screen(pair,{m:"{a}"}),screen(pair,{m:"{b}"})));
  const n={from:0,to:512};
  const a=screen({n},{m:"{n,plural,=512 {A} other {B}}"});
  const b=screen({n},{m:"{n,plural,=512 {Z} other {B}}"},
    {tests:Array.from({length:512},(_,n)=>({n}))});
  const d=pd.compare(a,b);
  assert.equal(d.plan.rows.length,1);
  bad("tests",()=>pd.extend(d));
});

test("a signed zero cannot lose its sign in exported tests or alias another assignment",()=>{
  const p=screen({n:[0,1]}, {m:"{n, number}"});
  for(const item of [{domains:{n:[-0]}},{domains:{n:{from:-0,to:1}}},{values:{z:-0}},
    {tests:[{n:-0}]},{exclude:[{n:-0}]}]){
    assert.throws(()=>pd.compare(p,{...p,...item}),e=>e.context?.side==="after");
  }
});
