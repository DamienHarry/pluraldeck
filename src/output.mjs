import {LIMIT,MAX_BYTES,DeckError,need,size,has,object,closed} from "./input.mjs";
import {contains,render} from "./trace.mjs";
import {apply,choice,audit} from "./plan.mjs";
import {count} from "./cover.mjs";

export function summary(m){
  const plans=Object.fromEntries(["append","compact"].map(k=>{
    const p=m.plans[k];
    return [k,{cases:p.rows.length,kept:p.kept,added:p.fresh,lower:p.lower,minimal:p.minimal,reuseProven:p.exact}];
  }));
  const outside=Object.fromEntries(["domain","parent","excluded"].map(k=>[k,m.branches.filter(b=>b.reason===k).length]));
  return {format:"pluraldeck-counts/1",languages:m.locales.length,messages:m.keys.length,variables:m.names.length,
    combinations:m.volume.toString(),permitted:m.legal.toString(),groups:m.products,patterns:m.signatures.size,
    branches:m.branches.length,reachable:m.active.length,outside,saved:m.saved.length,pinned:m.pins.length,
    covered:count(m.current),missed:m.missing.length,plans};
}

export function branchIndex(m){
  return m.branches.map(b=>({
    id:b.id+1,locale:b.locale,key:b.key,parent:b.parent<0?null:b.parent+1,name:b.name,
    type:b.type,offset:b.offset,option:b.label,line:b.line,column:b.column,states:String(b.states),outside:b.reason
  }));
}

export function detail(m){
  const goals=branchIndex(m);
  const cases=rows=>rows.map(r=>({input:m.asObject(r.values),saved:r.number||null,
    branches:goals.filter(g=>contains(r.mask,g.id-1)).map(g=>g.id)}));
  const plan=mode=>{
    const p=m.plans[mode];
    return {fixed:p.fixed,exclusive:p.witness.map(id=>id+1),retired:p.retired,cases:cases(p.rows)};
  };
  return {format:"pluraldeck-report/1",summary:summary(m),branches:goals,missed:m.missing.map(id=>id+1),
    saved:cases(m.saved),append:plan("append"),compact:plan("compact")};
}

// A test fixture contains synthetic inputs and visible output. It may
// contain real user data when built from a private catalog. Keep it local.
export function fixtures(m,mode="compact"){
  const cases=[];
  need(choice(m,mode).length<=LIMIT.tests,"tests");
  let bytes=0;
  for(const r of choice(m,mode)){
    const item={input:m.asObject(r.values),expected:render(m,r.values)};
    bytes+=size(JSON.stringify(item));
    need(bytes<=LIMIT.output,"output");
    cases.push(item);
  }
  return {format:"pluraldeck-fixtures/1",branches:branchIndex(m),values:{...m.values},cases};
}

function equal(a,b){
  if(a===b)return true;
  if(Array.isArray(a))return Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>equal(x,b[i]));
  return object(a)&&object(b)&&Object.keys(a).length===Object.keys(b).length&&
    Object.keys(a).every(k=>has(b,k)&&equal(a[k],b[k]));
}

// Check stored outputs, plus actual coverage under the current runtime.
// It is legitimate to replay a non-optimal, intentionally partial suite.
export function replay(m,doc){
  try{
    need(closed(doc,["format","branches","values","cases"])&&doc.format==="pluraldeck-fixtures/1"&&
      Array.isArray(doc.cases)&&doc.cases.length<=LIMIT.tests,"mismatch");
    need(equal(doc.values,m.values)&&equal(doc.branches,branchIndex(m)),"mismatch");
    const tests=doc.cases.map(item=>item?.input);
    const next=audit({...m.project,tests,pins:[]});
    const current=fixtures(next,"saved");
    for(const [i,entry] of current.cases.entries()){
      const old=doc.cases[i];
      if(equal(entry,old))continue;
      const j=entry.expected.findIndex((receipt,n)=>!equal(receipt,old?.expected?.[n]));
      const c={row:i+1};
      if(j>=0){c.locale=Math.floor(j/m.keys.length)+1;c.key=j%m.keys.length+1;}
      throw new DeckError("mismatch",c);
    }
    return next;
  }catch(err){
    if(err instanceof DeckError&&["work","mismatch"].includes(err.code))throw err;
    if(err instanceof DeckError&&err.context?.row)throw new DeckError("mismatch",{row:err.context.row});
    throw new DeckError("mismatch");
  }
}

export function encode(value){
  const limit=value.format==="pluraldeck/1"?MAX_BYTES:LIMIT.output;
  const text=JSON.stringify(value,null,2)+"\n";
  if(size(text)<=limit)return text;
  const compact=JSON.stringify(value)+"\n";
  need(size(compact)<=limit,limit===MAX_BYTES?"size":"output");
  return compact;
}

export function output(m,format,mode){
  if(format==="counts")return summary(m);
  if(format==="report")return detail(m);
  if(format==="fixtures")return fixtures(m,mode);
  if(format==="project")return apply(m,mode);
  throw new DeckError("shape");
}
