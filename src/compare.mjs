/* Compare complete finite screens. A goal is a (locale, key) pair
   with different rendered text on at least one shared legal input. */
import {LIMIT,DeckError,need,size,validate} from "./input.mjs";
import {model,render,bit,contains} from "./trace.mjs";
import {cover,count} from "./cover.mjs";

function on(side,fn){
  try{return fn();}
  catch(err){
    if(err instanceof DeckError)throw new DeckError(err.code,{...err.context,side});
    throw err;
  }
}

const key=t=>JSON.stringify([t.locale,t.key]);
const label=({locale,key})=>({locale,key});

function align(before,after){
  const left=new Map(before.texts.map((t,i)=>[key(t),i]));
  const pairs=[],added=[];
  for(const [j,item] of after.texts.entries()){
    const k=key(item),i=left.get(k);
    if(i===undefined)added.push(label(item));
    else{
      const id=pairs.length;
      pairs.push({...label(item),id,bit:bit(id),i,j,states:0n,first:null,saved:[]});
      left.delete(k);
    }
  }
  const removed=[...left.values()].map(i=>label(before.texts[i]));
  return {pairs,added,removed};
}

// Intersect the two decision partitions on each axis. A missing
// class is distinct, so a dropped state cannot masquerade as unchanged.
function axes(before,after){
  need(after.names.length===before.names.length&&after.names.every(k=>before.names.includes(k)),"align");
  const order=before.names.map(k=>after.names.indexOf(k));
  const asBefore=v=>order.map(i=>v[i]);
  const dimensions=after.names.map((name,j)=>{
    const i=before.names.indexOf(name);
    const prior=before.lookup[i],current=after.lookup[j];
    const map=new Map(),byValue=new Map();
    for(const value of new Set([...current.keys(),...prior.keys()])){
      const a=prior.get(value),b=current.get(value);
      const id=(a?.id??"-")+"/"+(b?.id??"-");
      if(!map.has(id))map.set(id,{id:map.size,before:!!a,after:!!b,values:[]});
      const group=map.get(id);
      group.values.push(value);
      byValue.set(value,group.id);
    }
    const groups=[...map.values()];
    return {groups,prior:groups.filter(g=>g.before),current:groups.filter(g=>g.after),byValue};
  });
  return {dimensions,asBefore};
}

// Selected leaves concatenate in source order. A common prefix and a
// common suffix can be cancelled from string equality, even if their
// actual text depends on the input. The remaining placeholders, number
// formatters and # operands must be split into individual values. No
// rendered string is predicted here. Both sides still run FormatJS.
function splitAxes(d,values){
  const oldMask=d.before.trace(d.asBefore(values)),newMask=d.after.trace(values);
  const active=(t,mask)=>t.pieces.filter(c=>!c.guard||c.guard&mask);
  const split=new Set();
  for(const p of d.pairs){
    const a=active(d.before.texts[p.i],oldMask),b=active(d.after.texts[p.j],newMask);
    let lo=0,x=a.length,y=b.length;
    while(lo<x&&lo<y&&a[lo].identity===b[lo].identity)lo++;
    while(x>lo&&y>lo&&a[x-1].identity===b[y-1].identity){x--;y--;}
    for(let i=lo;i<x;i++)if(a[i].name!==undefined)split.add(a[i].name);
    for(let i=lo;i<y;i++)if(b[i].name!==undefined)split.add(b[i].name);
  }
  return d.names.flatMap((k,i)=>split.has(k)?[i]:[]);
}

function accepted(m,row){
  return row.every((x,i)=>!Object.is(x,-0)&&m.lookup[i].has(x))&&m.allowed(row);
}

export function inspectChange(d,values){
  need(Array.isArray(values)&&values.length===d.names.length&&
    d.names.every((_,i)=>Object.hasOwn(values,i)),"tests");
  const old=d.asBefore(values),a=accepted(d.before,old),b=accepted(d.after,values);
  need(a||b,"tests");
  const before=a?on("before",()=>render(d.before,old)):[];
  const after=b?on("after",()=>render(d.after,values)):[];
  let mask=0n;
  if(a&&b)for(const p of d.pairs)if(before[p.i].text!==after[p.j].text)mask|=p.bit;
  return {scope:a&&b?"both":a?"before":"after",before,after,mask};
}

const renderLimit=500000,characterLimit=64*1024*1024;

export function compare(prior,current,{work}={}){
  const before=on("before",()=>model(prior,{comparison:true}));
  const after=on("after",()=>model(current,{comparison:true}));
  const {dimensions,asBefore}=axes(before,after);
  const d={before,after,asBefore,names:after.names,...align(before,after),rows:[],saved:[],
    shared:0n,onlyBefore:0n,onlyAfter:0n,affected:0n,differences:0n};
  const signatures=new Map(),cases=new Map();
  for(const row of after.saved){
    const k=row.values.map((v,i)=>dimensions[i].byValue.get(v)).join(",");
    if(!cases.has(k))cases.set(k,[]);
    cases.get(k).push(row);
  }
  const cost=m=>m.sites.length+m.rules.reduce((sum,r)=>sum+r.length,0)+m.names.length+
    m.texts.reduce((n,t)=>n+t.pieces.length,0);
  const baseCost=cost(before)+cost(after);
  const renderCost=before.texts.length+after.texts.length;
  let remaining=LIMIT.work,calls=renderLimit,chars=characterLimit,steps=0;
  let changed=0n,seen=0n;
  function checked(values){
    calls-=renderCost;
    need(calls>=0,"compareWork");
    const result=inspectChange(d,values);
    for(const list of [result.before,result.after])for(const item of list)chars-=item.text.length;
    need(chars>=0,"compareWork");
    return result;
  }
  function record(scope,values,weight,saved){
    need(d.rows.length<LIMIT.groups,"compareWork");
    const row={id:d.rows.length,values:values.slice(),scope,weight,saved:saved.map(r=>r.number),mask:0n};
    d.rows.push(row);
    if(scope==="before")d.onlyBefore+=weight;
    else if(scope==="after")d.onlyAfter+=weight;
    else{
      d.shared+=weight;
      const result=checked(values);
      need(result.scope==="both","internal");
      row.mask=result.mask;
      if(row.mask){
        changed|=row.mask;
        d.affected+=weight;
        d.differences+=weight*BigInt(count(row.mask));
        if(!signatures.has(row.mask)){
          need(signatures.size<LIMIT.signatures,"compareWork");
          signatures.set(row.mask,row);
        }
        for(const p of d.pairs)if(p.bit&row.mask){
          p.states+=weight;
          p.first??=row;
          p.saved.push(...row.saved);
        }
      }
    }
    // Saved tests can differ from the representative on cancelled
    // fields. Independently replay every actual test before using it.
    for(const test of saved){
      const check=checked(test.values);
      need(check.scope===scope&&check.mask===row.mask,"internal");
      seen|=check.mask;
      d.saved.push({number:test.number,values:test.values,scope,mask:check.mask,row:row.id});
    }
  }
  const selection=[];
  function visit(i,a,b,weight){
    need(++steps<=LIMIT.work,"compareWork");
    if(i<dimensions.length){
      const axis=dimensions[i];
      for(const group of !a?axis.current:!b?axis.prior:axis.groups){
        const x=a&&group.before,y=b&&group.after;
        if(!x&&!y)continue;
        selection[i]=group;
        visit(i+1,x,y,weight*BigInt(group.values.length));
      }
      return;
    }
    remaining-=baseCost;
    need(remaining>=0,"compareWork");
    const values=selection.map(g=>g.values[0]);
    a=a&&before.allowed(asBefore(values));
    b=b&&after.allowed(values);
    if(!a&&!b)return;
    const tests=cases.get(selection.map(g=>g.id).join(","))||[];
    if(!a||!b){
      record(a?"before":"after",values,weight,tests);
      return;
    }
    const split=splitAxes(d,values);
    function refine(j,n,saved){
      if(j===split.length){record("both",values,n,saved);return;}
      const k=split[j],list=selection[k].values;
      const byValue=new Map();
      for(const entry of saved){
        const v=entry.values[k];
        if(!byValue.has(v))byValue.set(v,[]);
        byValue.get(v).push(entry);
      }
      const part=n/BigInt(list.length);
      for(const v of list){
        values[k]=v;
        refine(j+1,part,byValue.get(v)||[]);
      }
    }
    refine(0,weight,tests);
  }
  visit(0,true,true,1n);
  d.saved.sort((a,b)=>a.number-b.number);
  need(d.saved.length===after.saved.length&&d.saved.every((r,i)=>r.number===i+1)&&
    d.shared+d.onlyBefore===before.legal&&d.shared+d.onlyAfter===after.legal,"internal");
  for(const p of d.pairs)p.saved.sort((a,b)=>a-b);
  d.changed=d.pairs.filter(p=>p.states);
  d.hidden=d.changed.filter(p=>!p.saved.length);
  d.scopeChanged=!!(d.onlyBefore||d.onlyAfter||d.added.length||d.removed.length);
  d.different=d.scopeChanged||!!changed;
  const target=changed&~seen;
  const candidates=[...signatures.values()];
  d.plan=cover(target,candidates,{work});
  d.plan.widest=Math.max(0,...candidates.map(r=>count(r.mask&target)));
  need(d.plan.rows.reduce((acc,r)=>acc|r.mask,seen)===changed,"internal");
  return d;
}

export function deltaSummary(d){
  const side=m=>({states:String(m.legal),covered:count(m.current),reachable:m.active.length,saved:m.saved.length});
  return {format:"pluraldeck-delta/1",different:d.different,scopeChanged:d.scopeChanged,
    before:side(d.before),after:side(d.after),states:{shared:String(d.shared),onlyBefore:String(d.onlyBefore),
      onlyAfter:String(d.onlyAfter),affected:String(d.affected),groups:d.rows.length},
    messages:{shared:d.pairs.length,removed:d.removed.length,added:d.added.length,changed:d.changed.length,
      unseen:d.hidden.length,occurrences:String(d.differences)},
    tests:{shared:d.saved.filter(r=>r.scope==="both").length,showing:d.saved.filter(r=>r.mask).length},
    plan:{add:d.plan.rows.length,lower:d.plan.lower,minimal:d.plan.minimal,widest:d.plan.widest}};
}

export function extend(d){
  const rows=[...d.saved,...d.plan.rows];
  need(rows.length<=LIMIT.tests,"tests");
  const result={...d.after.project,tests:rows.map(r=>d.after.asObject(r.values))};
  validate(result);
  return result;
}

// Explicitly requested detail only. Never include source text in CI.
export function deltaReport(d){
  const input=r=>d.after.asObject(r.values);
  const first=scope=>{
    const row=d.rows.find(r=>r.scope===scope);
    return row?input(row):null;
  };
  const fields=r=>d.changed.filter(p=>contains(r.mask,p.id)).map(label);
  const messages=[];
  let bytes=0;
  for(const p of d.changed){
    const x=inspectChange(d,p.first.values);
    const entry={...label(p),states:String(p.states),seenBy:p.saved,input:input(p.first),
      before:x.before[p.i],after:x.after[p.j]};
    bytes+=size(JSON.stringify(entry));
    need(bytes<=LIMIT.output,"output");
    messages.push(entry);
  }
  return {format:"pluraldeck-changes/1",summary:deltaSummary(d),removed:d.removed,added:d.added,
    firstOnlyBefore:first("before"),firstOnlyAfter:first("after"),messages,
    append:d.plan.rows.map(r=>({input:input(r),shows:fields(r)}))};
}
