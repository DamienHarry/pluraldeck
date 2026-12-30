"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const pd = require("./core.cjs");

const example = key => pd.decode(fs.readFileSync(path.join(__dirname, "examples", key+".json")));
const locker = () => pd.audit(example("locker"));
const picks = m => pd.apply(m, "compact");
const bits = rows => rows.reduce((a, r) => a | r.mask, 0n);
const bad = (code, fn) => assert.throws(fn, err => err instanceof pd.DeckError && err.code === code);

test("96 library states form 12 patterns, six tests miss one reachable Polish plural", () => {
  const m = locker();
  assert.deepEqual(pd.summary(m), example("locker.counts"));
  assert.deepEqual(m.missing, [18]);
  const b = m.branches[18];
  assert.deepEqual([b.locale,b.key,b.name,b.label,b.states], ["pl","collect","books","few",12n]);
  assert.deepEqual(pd.route(m,b.id).map(x=>x.label), ["locker","few"]);
  assert.equal(m.messages.pl.collect.slice(b.start,b.end), "{Odbierz # książki ze skrytki.}");
  assert.deepEqual(m.branches.filter(b=>!b.reachable).map(b=>b.label), ["other","other","other"]);
  assert.deepEqual(pd.detail(m).missed, [19]);
  assert.deepEqual(pd.detail(m).compact.retired, [2]);
});

test("a smaller denominator hides Polish few without changing a single input", () => {
  const original=locker(), project=example("locker.narrow");
  const narrow=pd.audit(project), again=pd.audit({...project,exclude:[]});
  assert.deepEqual(narrow.project.tests,original.project.tests);
  assert.equal(narrow.current,original.current);
  assert.equal(narrow.legal,84n);
  assert.equal(narrow.active.length,32);
  assert.equal(narrow.missing.length,0);
  assert.equal(narrow.branches[18].reason,"excluded");
  assert.deepEqual(pd.summary(narrow).outside,{domain:3,parent:0,excluded:1});
  assert.deepEqual(pd.summary(again),pd.summary(original));
});

test("all six suggested values preserve the full prior union and change one field", () => {
  const m = locker();
  const {swap, complete} = m.plans.hint;
  assert.ok(complete);
  assert.deepEqual([swap.number,swap.field,...swap.values], [2,0,22,"locker","guest"]);
  assert.deepEqual(swap.alternatives, [22,23,24,4,3,2]);
  for (const books of swap.alternatives) {
    const p = pd.replace(m,18,swap,books);
    const expected = example("locker");
    expected.tests[1].books = books;
    assert.deepEqual(expected,p);
    assert.equal(pd.audit(p).current,m.all);
    assert.equal(m.project.tests[1].books,12);
  }
  bad("stale", () => pd.replace(m,18,swap,1));
  bad("stale", () => pd.replace(m,18,swap,12));
  bad("stale", () => pd.replace(m,18,swap,222));
  bad("stale", () => pd.replace(m,18,{...swap,number:1},22));
  assert.deepEqual(pd.replacement(m,0),{swap:null,complete:true});
  assert.deepEqual(pd.replacement(m,18,{work:0}),{swap:null,complete:false});
});

test("impact distinguishes changed text, changed paths, and backup cases", () => {
  const m = locker();
  const v = pd.impact(m,18,m.plans.hint.swap,22);
  assert.equal(v.total,9);
  assert.equal(v.changes.filter(row=>row.text).length,5);
  assert.deepEqual(v.changes.filter(row=>row.path).map(row=>row.before.key),["ready","collect"]);
  assert.ok(v.changes.every(r=>r.before.locale==="pl" || !r.path));
  assert.deepEqual(v.added,[18]);
  assert.deepEqual(v.preserved,[{id:14,by:[3,6]},{id:19,by:[3]}]);
  const pl = v.changes[3];
  assert.equal(pl.before.text,"Odbierz 12 książek ze skrytki.");
  assert.equal(pl.after.text,"Odbierz 22 książki ze skrytki.");
  const p = {format:"pluraldeck/1",domains:{n:[1,2,3]},messages:{en:{a:"{n, plural, one {X} other {X}}"}},
    tests:[{n:2},{n:3}]};
  const t = pd.audit(p);
  const same = pd.impact(t,0,t.plans.hint.swap,1);
  assert.ok(!same.changes[0].text && same.changes[0].path);
});

test("compact has a six-branch certificate independent of its own upper bound", () => {
  const m = locker(), c = m.plans.compact;
  assert.deepEqual(picks(m), example("locker.compact"));
  assert.equal(c.rows.length, 6);
  assert.equal(c.witness.length, c.rows.length);
  assert.equal(c.kept,5);
  assert.equal(c.fresh,1);
  assert.ok(c.minimal && c.exact);
  assert.equal(new Set(c.witness).size,6);
  assert.equal(new Set(c.witness.map(id=>m.branches[id].locale)).size,2);
  // Check all 96 ungrouped inputs against the witness.
  for (let n=1;n<=24;n++) for (const mode of ["locker","desk"]) for (const pass of ["guest","member"]) {
    const used = pd.render(m,[n,mode,pass]).flatMap(r=>r.branches);
    assert.equal(c.witness.filter(i=>used.includes(i+1)).length,1);
  }
  assert.equal(bits(c.rows),m.all);
  assert.ok(pd.dryRun(m,"compact"));
});

test("the additive plan preserves all cases and appends one", () => {
  const m = locker();
  const original = example("locker");
  const a = pd.apply(m,"append");
  assert.deepEqual(a.tests.slice(0,6),original.tests);
  assert.equal(a.tests.length,7);
  assert.equal(pd.audit(a).current,m.all);
  assert.deepEqual(pd.apply(m,"saved"),original);
  assert.deepEqual(m.project,original);
  bad("stale",()=>pd.choice(m,"anything"));
});

test("a locked case redirects the suggestion and two locked cases raise the minimum", () => {
  const m = locker(), p = pd.audit({...m.project,pins:[2]});
  assert.deepEqual(p.plans.hint.swap.values,[4,"locker","member"]);
  assert.equal(p.plans.hint.swap.number,3);
  bad("stale",()=>pd.replace(p,18,m.plans.hint.swap,22));
  const q = pd.audit(example("locker.pinned"));
  assert.equal(q.plans.hint.swap,null);
  assert.equal(q.plans.hint.complete,true);
  assert.equal(q.plans.compact.lower,7);
  assert.equal(q.plans.compact.fixed,2);
  assert.equal(q.plans.compact.witness.length,5);
  assert.deepEqual(picks(q).pins,[2,3]);
  assert.equal(pd.audit(picks(q)).missing.length,0);
});

test("pins are renumbered when an earlier duplicate branch pattern is retired", () => {
  const p = example("locker.compact");
  const first = {books:23,pass:"guest",mode:"locker"};
  const q = pd.audit({...p,tests:[first,...p.tests],pins:[7,3]});
  const updated = picks(q);
  assert.deepEqual(updated.tests,p.tests);
  assert.deepEqual(updated.pins,[2,6]);
  assert.equal(pd.audit(updated).missing.length,0);
});

test("three different reasons for a branch outside the declared scope", () => {
  const m = pd.audit(example("invites"));
  assert.equal(m.volume,50n);
  assert.equal(m.legal,49n);
  assert.equal(m.active.length,16);
  assert.equal(pd.count(m.current),10);
  assert.equal(m.plans.compact.lower,6);
  assert.deepEqual(m.branches.filter(b=>b.reason).map(b=>[b.key,b.reason]),
    [["seats","excluded"],["change","parent"],["location","domain"]]);
  const excluded = pd.audit({...m.project,exclude:[]});
  assert.equal(excluded.active.length,m.active.length+1);
  assert.equal(excluded.branches[5].states,1n);
  assert.equal(m.branches[5].states,0n);
});

test("exact numbers take priority before offsets, and rich tags flatten without markup", () => {
  const m = pd.audit(example("invites"));
  const show = guests => pd.render(m,[guests,"public"]).map(x=>x.text);
  assert.equal(show(0)[0],"Nobody has arrived.");
  assert.equal(show(1)[0],"Only Kit has arrived.");
  assert.equal(show(2)[0],"Kit and one other guest have arrived.");
  assert.equal(show(4)[0],"Kit and 3 other guests have arrived.");
  assert.equal(show(11)[1],"11th place");
  assert.equal(show(22)[1],"22nd place");
  bad("tests",()=>pd.render(m,[0,"private"]));
  bad("locale",()=>pd.render(m,[0,"public"],"zz"));
  bad("branches",()=>pd.route(m,-1));
});

test("two alternative catalog files plus a recipe give the inline photo screen", () => {
  const catalogs = ["en","zh-CN"].map(k=>[k,example(k)]);
  assert.deepEqual(pd.attach(example("screen"),catalogs),example("prints"));
});

test("a complete independent enumeration proves the five-case photo plan", () => {
  const m = pd.audit(example("prints")), q = m.plans.compact;
  const rows = Object.values(m.project.domains).reduce((rows,choices)=>
    rows.flatMap(row=>choices.map(v=>[...row,v])),[[]]);
  assert.equal(rows.length,16);
  const pairMasks = rows.map(row=>{
    let shift=0,mask=0;
    for(let i=0;i<row.length;i++)for(let j=i+1;j<row.length;j++){
      const pair=m.lists[i].indexOf(row[i])*2+m.lists[j].indexOf(row[j]);
      mask|=1<<(shift+pair);
      shift+=4;
    }
    return mask;
  });
  const saved=rows.map(row=>Number(m.cases.some(a=>a.every((v,i)=>v===row[i]))));
  const results=new Map();
  for(const length of [4,5]){
    let subsets=0,covers=0,kept=0;
    function check(i,left,mask,reuse){
      if(left===0){
        subsets++;
        if(mask===(1<<24)-1){covers++;kept=Math.max(kept,reuse);}
        return;
      }
      for(let j=i;j<=rows.length-left;j++)check(j+1,left-1,mask|pairMasks[j],reuse+saved[j]);
    }
    check(0,length,0,0);
    results.set(length,[subsets,covers,kept]);
  }
  assert.deepEqual(results.get(4),[1820,0,0]);
  assert.deepEqual(results.get(5),[4368,16,3]);
  assert.equal(pd.count(m.current),68);
  assert.equal(m.active.length,72);
  assert.deepEqual([q.rows.length,q.kept,q.fresh,q.lower],[5,3,2,5]);
  assert.equal(m.plans.append.rows.length,6);
  assert.equal(m.plans.hint.swap,null);
  assert.ok(q.visits>0 && q.greedySize>q.rows.length && q.exact);
  assert.equal(q.witness.length,4);
  assert.equal(pd.audit(picks(m)).missing.length,0);
});

test("a stopped search gives a covering plan and honest lower/upper bounds", () => {
  const m = pd.audit(example("prints"),{work:0});
  const q = m.plans.compact;
  assert.ok(!q.exact && !q.minimal);
  assert.deepEqual([q.lower,q.rows.length],[4,6]);
  assert.equal(bits(q.rows),m.all);
  assert.equal(pd.summary(m).plans.compact.reuseProven,false);
});

test("state counts and branch weights stay exact beyond Number.MAX_SAFE_INTEGER", () => {
  const domains = Object.fromEntries(Array.from({length:12},(_,i)=>["v"+i,{from:0,to:5000}]));
  const p = {format:"pluraldeck/1",domains,exclude:[{v1:1,v2:0}],
    messages:{en:{key:"{v0, plural, =0 {zero} one {one} other {#}} — {v10}"}}};
  const m = pd.audit(p);
  const unit=5001n**11n-5001n**9n;
  assert.equal(m.volume,5001n**12n);
  assert.equal(m.legal,unit*5001n);
  assert.equal(pd.summary(m).permitted,String(m.legal));
  assert.equal(m.products,12);
  assert.equal(m.signatures.size,3);
  assert.deepEqual(m.branches.map(b=>b.states),[unit,unit,4999n*unit]);
  assert.equal(m.plans.compact.lower,3);
  assert.equal(pd.audit(picks(m)).missing.length,0);
});

test("fresh fixtures replay without mutating the saved suite", () => {
  const m = locker(), f = pd.fixtures(m);
  assert.deepEqual(f,example("locker.expected"));
  for(const kind of ["compact","append","saved"]){
    const doc=pd.decode(pd.encode(pd.fixtures(m,kind)),{fixture:true});
    const next=pd.replay(m,doc);
    assert.equal(next.missing.length,kind==="saved"?1:0);
    assert.equal(next.current,bits(pd.choice(m,kind)));
  }
  assert.equal(m.missing.length,1);
  assert.equal(m.project.tests[1].books,12);
  assert.equal(pd.replay(m,{...f,cases:[]}).missing.length,33);
});

test("recorded text, path, input, values and branch index all participate in replay", () => {
  const m=locker();
  for(const edit of [
    d=>d.cases[1].expected[4].text="stale",
    d=>d.cases[1].expected[4].branches.pop(),
    d=>d.cases[1].input.books=12,
    d=>d.cases[2].input.books=111,
    d=>d.cases[1].input.mode="secret",
    d=>d.cases[1]=d.cases[0],
    d=>d.cases[1].surprise="extra",
    d=>d.cases[1].expected.splice(1,1),
    d=>d.branches[4].id=999,
    d=>d.values.extra="hidden",
    d=>d.surprise=true,
    d=>d.cases=null,
    d=>d.cases=[null],
    d=>delete d.format
  ]){
    const doc=pd.fixtures(m);
    edit(doc);
    bad("mismatch",()=>pd.replay(m,doc));
  }
  const t=example("locker.expected");
  t.cases[1].expected[4].text="not-for-printing";
  assert.throws(()=>pd.replay(m,t),e=>e.code==="mismatch"&&e.context.row===2&&
    e.context.locale===2&&e.context.key===2&&!e.local().includes("not-for-printing"));
});

test("bad masks and invalid solver seeds stop before enumeration", () => {
  bad("branches",()=>pd.count(-1n));
  bad("branches",()=>pd.count(1n<<384n));
  bad("branches",()=>pd.cover(-1n,[]));
  bad("branches",()=>pd.cover(2n,[{mask:-1n}]));
  bad("work",()=>pd.cover(2n,[{mask:2n}],{seed:[{mask:2n,number:1}]}));
  bad("work",()=>pd.cover(2n,[{mask:2n}],{work:Infinity}));
  bad("internal",()=>pd.cover(3n,[{mask:2n}]));
  assert.equal(pd.count((1n<<384n)-1n),384);
});

test("cover cardinality, reuse and certificates agree with independent subset search", () => {
  let state=1275411;
  const rand=n=>((state=(Math.imul(state,1664525)+1013904223)>>>0)>>>6)%n;
  for(let run=0;run<750;run++){
    const width=rand(11)+1,n=rand(11)+1,rows=[],costs=[],sets=[];
    let all=0;
    for(let i=0;i<n;i++){
      const mask=rand(1<<width);
      const row={mask:BigInt(mask),number:rand(2)?i+1:undefined};
      sets.push(mask);rows.push(row);all|=mask;
      costs.push(row.number?20:21);
    }
    const target=rand(6)?all:rand(1<<width)&all;
    const k=1<<n,table=new Int32Array(k),penalty=new Int32Array(k);
    let best=target?1e6:0;
    for(let s=1;s<k;s++){
      const prev=s&(s-1),i=31-Math.clz32(s^prev);
      table[s]=table[prev]|sets[i];penalty[s]=penalty[prev]+costs[i];
      if((table[s]&target)===target)best=Math.min(best,penalty[s]);
    }
    const exact=pd.cover(BigInt(target),rows),limited=pd.cover(BigInt(target),rows,{work:0});
    assert.equal(20*exact.rows.length+exact.fresh,best);
    assert.ok(exact.exact && exact.minimal);
    for(const result of [exact,limited]){
      if(result.exact)assert.equal(20*result.rows.length+result.fresh,best);
      assert.equal(Number(bits(result.rows))&target,target);
      if(result.minimal)assert.equal(result.rows.length,Math.floor(best/20));
      assert.ok(result.lower<=Math.floor(best/20) && result.lower>=result.witness.length);
      for(const m of sets)assert.ok(result.witness.filter(i=>m&(1<<i)).length<=1);
    }
  }
});
