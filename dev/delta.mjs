// Cross-check distribution and minimum test count by brute force.
// Neither side uses PluralDeck's branch tree, partitions or proof search.
import assert from "node:assert/strict";
import {IntlMessageFormat} from "intl-messageformat";
import {compare,extend} from "../src/compare.mjs";

let seed=330227;
const roll=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>8)%n;
const one=a=>a[roll(a.length)];
const coin=()=>roll(2)===1;
const locales=["en","zh-CN","pl","es","ru","ar","he","de","pt-PT","cy","fr","lv","hi","uk","ja","cs","is","ro"];
const count=Number(process.argv[2]||60);
assert.ok(Number.isSafeInteger(count)&&count>0&&count<=10000);
const stats={trials:0,shared:0,affected:0,occurrences:0,groups:0,checkedStrings:0,testsAdded:0};
const name=([k,l])=>JSON.stringify([k,l]);
const id=x=>JSON.stringify([x.n,x.m,x.status]);
function word(depth){
  if(!depth||roll(4)===0)return one(["{n}","{m}","{n,number,integer}","{m,number,percent}",
    "{n, number, ::currency/EUR}","<b>#</b>","{fixed}","# {n}","#","{status}","#'{'","‘old’","<b>–</b>",""]);
  const go=()=>word(depth-1);
  if(roll(4)===0)return "{status,select, on {"+go()+"} other {"+go()+"}}";
  return "{"+one(["n","m"])+", "+one(["plural","selectordinal"])+", offset:"+roll(3)+
    " =2 {"+go()+"} one {"+go()+"} few {"+go()+"} other {"+go()+"}}";
}
function messages(locales){
  return Object.fromEntries(locales.map(l=>[l,{x:"<b>{m}</b> "+word(2)+" {n,number}",
    y:"("+word(2)+")",z:"{fixed} · "+word(1)+" {m}"}]));
}
function build(dict,order){
  const n=[-2,0,1,one([1.25,3,2,2.02,5,21])],m=[0,1,2],status=["on","off"];
  const domains=order?{n,m,status}:{status,m,n:n.toReversed()};
  const exclude=coin()?[{n:one(n),status:one(status)}]:[];
  const rows=[];
  for(const a of n)for(const b of m)for(const c of status){
    if(!exclude.some(e=>e.n===a&&e.status===c))rows.push({n:a,m:b,status:c});
  }
  const tests=rows.filter(()=>roll(10)===0);
  const values={fixed:one(["=0","<txt>","é","e\u0301"])};
  const p={format:"pluraldeck/1",domains,values,tests,exclude,messages:dict};
  const catalog=new Map();
  for(const [l,strings] of Object.entries(dict)){
    for(const [k,msg] of Object.entries(strings))catalog.set(name([k,l]),new IntlMessageFormat(msg,l));
  }
  const actual=new Map();
  for(const row of rows){
    const args={...row,...values,b:parts=>parts.join("")};
    const visible=new Map();
    for(const [k,f] of catalog){
      visible.set(k,f.format(args));
      stats.checkedStrings++;
    }
    actual.set(id(row),visible);
  }
  return {p,actual};
}

for(let round=0;round<count;round++){
  const langs=[...new Set([one(locales),one(locales),one(locales)])];
  const original=messages(langs),edits=messages(langs);
  const rev=Object.fromEntries([...langs].reverse().map(l=>[l,{}]));
  for(const l of langs)for(const k of ["y","z","x"]){
    const a=original[l][k];
    rev[l][k]=one([a,a,edits[l][k],a.replace(/(\{)n([,}])/g,"$1m$2"),a.replace("one {","one {x"),
      a.replaceAll("offset:1","offset:2").replaceAll("percent","integer"),a.replaceAll("<b>","<b>~")]);
  }
  const old=build(original,true),now=build(rev,false);
  const d=compare(old.p,now.p);
  const keys=d.pairs.map(p=>name([p.key,p.locale]));
  assert.equal(keys.length,langs.length*3);
  const saved=new Set(now.p.tests.map(id));
  const freq=keys.map(()=>0);
  const flags=new Map();
  let target=0,seen=0;
  for(const [k,a] of old.actual){
    const b=now.actual.get(k);
    if(!b)continue;
    let hits=0;
    for(const [i,code] of keys.entries()){
      assert.ok(a.has(code)&&b.has(code));
      if(a.get(code)!==b.get(code)){
        hits|=1<<i;
        freq[i]++;
      }
    }
    flags.set(k,hits);
    target|=hits;
    if(saved.has(k))seen|=hits;
  }
  const sum=arr=>arr.reduce((s,v)=>s+v,0);
  assert.equal(Number(d.shared),flags.size);
  assert.equal(Number(d.onlyBefore),old.actual.size-flags.size);
  assert.equal(Number(d.onlyAfter),now.actual.size-flags.size);
  assert.equal(Number(d.affected),[...flags.values()].filter(Boolean).length);
  assert.equal(Number(d.differences),sum(freq));
  assert.deepEqual(d.pairs.map(p=>Number(p.states)),freq);
  const weighted=new Map(),direct=new Map();
  for(const r of d.rows)if(r.scope==="both"){
    const k=id(d.after.asObject(r.values));
    assert.equal(flags.get(k),Number(r.mask));
    weighted.set(Number(r.mask),(weighted.get(Number(r.mask))||0)+Number(r.weight));
  }
  for(const v of flags.values())direct.set(v,(direct.get(v)||0)+1);
  assert.deepEqual(weighted,direct);
  // Dynamic programming over all subsets of the actual candidate rows.
  const best=new Map([[seen,0]]);
  for(const variation of flags.values())for(const [mask,cost] of [...best]){
    const union=mask|variation;
    if((best.get(union)??Infinity)>cost+1)best.set(union,cost+1);
  }
  assert.equal(d.plan.minimal,true);
  assert.equal(d.plan.rows.length,best.get(target));
  const extended=extend(d).tests;
  assert.deepEqual(extended.slice(0,saved.size),now.p.tests);
  assert.equal(extended.reduce((n,row)=>n|(flags.get(id(row))||0),0),target);
  stats.trials++;stats.shared+=flags.size;stats.affected+=Number(d.affected);
  stats.occurrences+=sum(freq);stats.groups+=d.rows.length;stats.testsAdded+=d.plan.rows.length;
}
console.log(JSON.stringify(stats));
