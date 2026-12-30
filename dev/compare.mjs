// Compare compressed branch coverage to real, uncompressed FormatJS renders.
// Instrument a fresh parse by adding unmistakable text inside every option.
import assert from "node:assert/strict";
import {parse,TYPE} from "@formatjs/icu-messageformat-parser";
import {IntlMessageFormat} from "intl-messageformat";
import {audit,apply} from "../src/plan.mjs";
import {render} from "../src/trace.mjs";

let state=834279;
const random=n=>((state=(Math.imul(state,1664525)+1013904223)>>>0)>>>8)%n;
const pick=a=>a[random(a.length)];
const locales=["en","zh-CN","pl","ar","fr","ru","cy","de","ja","es","pt-PT","hi","cs","lv","he","uk","is","ro"];
const amount=Number(process.argv[2]||80);
assert.ok(Number.isSafeInteger(amount)&&amount>0&&amount<=20000);
let valid=0,pages=0,branches=0,unreachable=0,full=0,swaps=0,renderings=0;
function expression(depth){
  const key=pick(["n","n","n","m","stage"]);
  const content=()=>depth>0&&random(3)===1?expression(depth-1):pick(["#","<b>{who}</b>","{m, number}","literal","'{'{n}'}'"]);
  if(key==="stage")return "{stage, select, go {"+content()+"} other {"+content()+"}}";
  const exact=random(4)?"="+pick([0,1,2,3,4,5,7,11,21])+" {"+content()+"} ":"";
  const type=pick(["plural","plural","selectordinal"]);
  const list=["one","two","few","many","zero"].filter(()=>random(3)===0).concat("other");
  return "{"+key+", "+type+", offset:"+random(4)+" "+exact+list.map(o=>o+" {"+content()+"}").join(" ")+"}";
}

for(let test=0;test<amount;test++){
  const langs=[...new Set([pick(locales),pick(locales),pick(locales)])];
  const messages=Object.fromEntries(langs.map(l=>[l,{line:expression(2),badge:expression(1)}]));
  const domains={n:[...new Set([0,1,2,random(20),pick([1.2,1.005,-2,21,220,1000000,102,1.1])])],m:[1,3,11],stage:["go","stay"]};
  const exclude=random(4)?[{m:pick(domains.m),n:pick(domains.n)}]:[];
  const states=[];
  for(const n of domains.n)for(const m of domains.m)for(const stage of domains.stage){
    if(!exclude.some(row=>row.m===m&&row.n===n))states.push({n,m,stage});
  }
  const tests=states.filter(()=>random(4)===0);
  const pins=tests.flatMap((_,i)=>random(3)?[]:[i+1]);
  const project={format:"pluraldeck/1",domains,values:{who:"Kit"},messages,exclude,tests,pins};
  const model=audit(project);
  const instruments=[];
  let next=0;
  for(const [lang,dict] of Object.entries(messages))for(const [key,text] of Object.entries(dict)){
    const tree=parse(text,{captureLocation:true});
    function mark(nodes){
      for(const node of nodes){
        if(node.type===TYPE.tag)mark(node.children);
        if(!node.options)continue;
        for(const [label,option] of Object.entries(node.options)){
          const index=next++,branch=model.branches[index];
          assert.equal(branch.label,label);assert.equal(branch.name,node.value);
          mark(option.value);
          option.value.unshift({type:TYPE.literal,value:"⟦"+index+"⟧"});
        }
      }
    }
    mark(tree);
    instruments.push({lang,key,formatter:new IntlMessageFormat(tree,lang)});
  }
  assert.equal(next,model.branches.length);
  const uses=Array(next).fill(0);
  const perState=new Map();
  function compare(row){
    const args={...row,who:"Kit",b:parts=>parts.join("")};
    const lines=render(model,[row.n,row.m,row.stage]);
    let mask=0n;
    for(const [i,{lang,key,formatter}] of instruments.entries()){
      const actual=formatter.format(args);
      const ids=[...actual.matchAll(/⟦(\d+)⟧/gu)].map(m=>Number(m[1]));
      const expected=actual.replace(/⟦\d+⟧/gu,"");
      assert.equal(lines[i].text,expected);
      assert.deepEqual(lines[i].branches,ids.map(n=>n+1));
      for(const id of ids){uses[id]++;mask|=1n<<BigInt(id);}
      renderings++;
    }
    assert.equal(model.trace([row.n,row.m,row.stage]),mask);
    perState.set(JSON.stringify(row),mask);
    pages++;
  }
  for(const row of states)compare(row);
  assert.equal(model.legal,BigInt(states.length));
  assert.deepEqual(model.branches.map(b=>Number(b.states)),uses);
  const fold=rows=>rows.reduce((a,row)=>a|perState.get(JSON.stringify(row)),0n);
  assert.equal(model.current,fold(tests));
  assert.equal(model.all,fold(states));
  for(const kind of ["append","compact"]){
    const edit=apply(model,kind);
    assert.equal(fold(edit.tests),model.all);
    for(const n of pins)assert.ok(edit.tests.some(t=>JSON.stringify(t)===JSON.stringify(tests[n-1])));
  }
  if(model.plans.hint.swap)swaps++;
  if(!model.missing.length)full++;
  valid++;branches+=next;unreachable+=uses.filter(n=>!n).length;
}
console.log(JSON.stringify({valid,pages,branches,unreachable,full,swaps,renderings}));
