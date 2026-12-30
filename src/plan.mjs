/* Reuse the team's fixtures where possible. Pins keep a test intact. */
import {LIMIT,need} from "./input.mjs";
import {model,render,bit,contains} from "./trace.mjs";
import {cover,count} from "./cover.mjs";

const union=rows=>rows.reduce((mask,row)=>mask|row.mask,0n);
function preferred(a,b,prior){
  // A same-width substitution is useful in screenshot tests. It is only
  // a tie break within one fully interchangeable equivalence class.
  const width=x=>Math.abs(String(x).length-String(prior).length);
  return width(a)-width(b)||(typeof prior==="number"?Math.abs(a-prior)-Math.abs(b-prior):0);
}

// Return one legal one-field substitution. It must add the selected goal
// and preserve every currently covered option. Stopping this optional
// search early has no effect on the exact reachability calculation.
export function replacement(m,id,{work=1200000}={}){
  if(!m.missing.includes(id))return {swap:null,complete:true};
  const pins=new Set(m.pins),target=m.current|bit(id);
  const suffix=[0n];
  for(let i=m.saved.length-1;i>=0;i--)suffix.push(suffix.at(-1)|m.saved[i].mask);
  let before=0n,best=null,bestGain=0;
  const cost=m.sites.length+m.rules.reduce((s,r)=>s+r.length,0)+m.names.length;
  for(const [i,prior] of m.saved.entries()){
    const others=before|suffix[m.saved.length-1-i];
    before|=prior.mask;
    if(pins.has(prior.number))continue;
    for(let k=0;k<m.names.length;k++)for(const group of m.groups[k]){
      if(group===m.lookup[k].get(prior.values[k]))continue;
      work-=cost;
      if(work<0)return {swap:best,complete:false};
      const row=prior.values.slice();
      row[k]=group.values[0];
      if(!m.allowed(row))continue;
      const mask=m.trace(row);
      if(((others|mask)&target)!==target)continue;
      const gain=count(mask&~m.current);
      if(gain>bestGain){
        const old=prior.values[k];
        const alternatives=group.values.slice().sort((a,b)=>preferred(a,b,old));
        row[k]=alternatives[0];
        best={number:prior.number,field:k,values:row,mask,alternatives};
        bestGain=gain;
        if(gain===m.missing.length)return {swap:best,complete:true};
      }
    }
  }
  return {swap:best,complete:true};
}

function solve(m,fixed,proposals,seed,options){
  const required=m.all&~union(fixed);
  const solution=cover(required,proposals,{seed,work:options.work});
  const rows=[...fixed,...solution.rows];
  const retained=new Set(rows.map(r=>r.number).filter(Boolean));
  // Use the old position only when a swap retires its original. An
  // append plan must preserve every existing index, including pins.
  const order=r=>r.number||(r.swap&&!retained.has(r.swap.number)?r.swap.number:LIMIT.tests+1);
  rows.sort((a,b)=>order(a)-order(b));
  need(union(rows)===m.all&&fixed.every(row=>retained.has(row.number))&&
    new Set(rows.map(row=>JSON.stringify(row.values))).size===rows.length,"internal");
  return {...solution,rows,kept:retained.size,retired:m.saved.filter(r=>!retained.has(r.number)).map(r=>r.number),
    lower:solution.lower+fixed.length,greedySize:solution.greedySize+fixed.length,fixed:fixed.length};
}

export function plans(m,options={}){
  const fixed=m.pins.map(n=>m.saved[n-1]),pinned=new Set(m.pins);
  const hint=replacement(m,m.missing[0]);
  const swap=hint.swap;
  const edit=swap?{values:swap.values,mask:swap.mask,swap}:null;
  const candidates=[...m.saved,...(edit?[edit]:[]),...m.signatures.values()];
  const append=solve(m,m.saved,candidates,[],options);
  let seed=append.rows.filter(r=>!pinned.has(r.number));
  if(swap&&((swap.mask|m.current)===m.all)){
    seed=m.saved.filter(r=>!pinned.has(r.number)).map(r=>r.number===swap.number?edit:r);
  }
  const compact=solve(m,fixed,candidates,seed,options);
  return {append,compact,hint};
}

export function audit(project,options){
  const m=model(project);
  m.plans=plans(m,options);
  return m;
}

export function choice(m,mode){
  need(["saved","append","compact"].includes(mode),"stale");
  return mode==="saved"?m.saved:m.plans[mode].rows;
}

export function apply(m,mode){
  const rows=choice(m,mode);
  need(rows.length<=LIMIT.tests,"tests");
  const pinned=new Set(m.pins);
  const pins=rows.flatMap((r,i)=>pinned.has(r.number)?[i+1]:[]);
  const project={...m.project,tests:rows.map(r=>m.asObject(r.values))};
  if(pins.length||Object.hasOwn(project,"pins"))project.pins=pins;
  return project;
}

export function replace(m,id,swap,value){
  need(Number.isInteger(swap?.number),"stale");
  const index=swap.number-1,prior=m.saved[index];
  need(m.missing.includes(id)&&prior&&!m.pins.includes(prior.number)&&
    Number.isInteger(swap.field)&&m.lookup[swap.field]?.has(value),"stale");
  const row=prior.values.slice();row[swap.field]=value;
  need(m.allowed(row),"stale");
  const updated=m.saved.map(r=>r.values.slice());
  updated[index]=row;
  const mask=updated.reduce((a,v)=>a|m.trace(v),0n);
  const goal=m.current|bit(id);
  need((mask&goal)===goal,"stale");
  return {...m.project,tests:updated.map(m.asObject)};
}

// A replacement can change a visible string in another language even
// when no branch changes there. Keep the two effects distinct.
export function impact(m,id,swap,value){
  const project=replace(m,id,swap,value);
  const prior=m.saved[swap.number-1];
  const row=m.names.map(name=>project.tests[swap.number-1][name]);
  const mask=m.trace(row);
  const before=render(m,prior.values),after=render(m,row);
  const changes=[];
  for(let i=0;i<before.length;i++){
    const a=before[i],b=after[i];
    const text=a.text!==b.text,path=a.branches.join()!==b.branches.join();
    if(text||path)changes.push({before:a,after:b,text,path});
  }
  const added=m.missing.filter(n=>contains(mask,n));
  const preserved=m.active.filter(n=>contains(prior.mask&~mask,n)).map(n=>{
    const by=m.saved.filter(r=>r!==prior&&contains(r.mask,n)).map(r=>r.number);
    need(by.length,"internal");
    return {id:n,by};
  });
  return {case:prior.number,total:before.length,changes,added,preserved};
}

export function dryRun(m,mode){
  let size=0;
  for(const row of choice(m,mode)){
    for(const receipt of render(m,row.values))size+=receipt.text.length;
    need(size<=LIMIT.output,"output");
  }
  return true;
}
