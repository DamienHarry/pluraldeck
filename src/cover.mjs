/* Minimize the number of states, then the number that are new.
   No external solver, timing cutoff or random tie breaking. */
import {LIMIT,need} from "./input.mjs";

function pop32(n){
  n-=(n>>>1)&0x55555555;
  n=(n&0x33333333)+((n>>>2)&0x33333333);
  return (((n+(n>>>4))&0x0f0f0f0f)*0x01010101)>>>24;
}
const valid=mask=>typeof mask==="bigint"&&mask>=0n&&mask<(1n<<BigInt(LIMIT.branches));
export function count(mask){
  need(valid(mask),"branches");
  let n=0;
  for(;mask;mask>>=32n)n+=pop32(Number(mask&0xffffffffn));
  return n;
}

const union=rows=>rows.reduce((m,r)=>m|r.mask,0n);
const fresh=rows=>rows.reduce((n,r)=>n+Number(!r.number),0);
const better=(a,b)=>a.length<b.length||a.length===b.length&&fresh(a)<fresh(b);

export function cover(target,candidates,{work=1800000,seed=[]}={}){
  need(valid(target)&&Array.isArray(candidates)&&candidates.length<=LIMIT.tests+LIMIT.signatures+1&&
    candidates.every(row=>valid(row?.mask)),"branches");
  need(Number.isSafeInteger(work)&&work>=0&&Array.isArray(seed)&&seed.length<=candidates.length&&
    new Set(seed).size===seed.length&&seed.every(row=>candidates.includes(row)),"work");
  // Equal restricted masks can replace each other in every solution.
  // Keep a saved case when possible. Never merge pinned states here.
  const distinct=new Map();
  for(const row of candidates){
    const mask=row.mask&target;
    if(!mask)continue;
    const prior=distinct.get(mask);
    if(!prior||!prior.row.number&&row.number)distinct.set(mask,{mask,row});
  }
  const items=[...distinct.values()];
  need(union(items)===target,"internal");
  const bits=[];
  for(let i=0,m=target;m;m>>=1n,i++)if(m&1n){
    const bit=1n<<BigInt(i);
    const alternatives=items.filter(o=>o.mask&bit);
    bits.push({bit,id:i,alternatives,together:union(alternatives)});
  }
  const rare=bits.slice().sort((a,b)=>a.alternatives.length-b.alternatives.length||a.id-b.id);
  const conflict=bits.map(g=>({...g,degree:count(g.together)}))
    .sort((a,b)=>a.degree-b.degree||a.alternatives.length-b.alternatives.length||a.id-b.id);
  const existing=union(items.filter(o=>o.row.number));
  const widest=Math.max(1,...items.map(o=>count(o.mask)));

  // Each witness consists of pairwise exclusive goals: no case can hit
  // two of them. The same argument on goals that no saved state hits
  // gives a separate lower bound for the secondary objective.
  function packing(mask,order){
    const ids=[];
    for(const g of order)if(g.bit&mask){
      ids.push(g.id);
      mask&=~g.together;
    }
    return ids;
  }
  function floor(mask){
    const a=packing(mask,rare),b=packing(mask,conflict);
    const witness=a.length>=b.length?a:b;
    return {min:Math.max(witness.length,Math.ceil(count(mask)/widest)),witness};
  }
  const root=floor(target),newMin=floor(target&~existing).min;
  function greedy(rareFirst){
    let todo=target;
    const rows=[];
    while(todo){
      let choice=null,gain=0;
      const set=rareFirst?rare.find(g=>todo&g.bit).alternatives:items;
      for(const item of set){
        const n=count(item.mask&todo);
        if(n&&(n>gain||n===gain&&item.row.number&&!choice.row.number)){
          gain=n;choice=item;
        }
      }
      need(choice,"internal");
      rows.push(choice.row);todo&=~choice.mask;
    }
    // Remove a redundant fresh case first. A pinned case cannot appear
    // in this problem, since its contribution was subtracted upfront.
    for(const old of [false,true]){
      for(let i=rows.length-1;i>=0;i--){
        if(!!rows[i].number!==old)continue;
        const trial=rows.filter((_,j)=>j!==i);
        if((union(trial)&target)===target)rows.splice(i,1);
      }
    }
    return rows;
  }
  let best=greedy(true);
  const greedySize=best.length;
  if(best.length!==root.min){
    const largest=greedy(false);
    if(better(largest,best))best=largest;
  }
  if(seed.length&&(union(seed)&target)===target&&!better(best,seed))best=seed.slice();
  let newCount=fresh(best),spent=0,truncated=false;
  const path=[],memo=new Map();
  function search(rest,added){
    if(!rest){
      if(better(path,best)){best=path.slice();newCount=added;}
      return;
    }
    if(best.length===root.min&&newCount===newMin)return;
    if(truncated||path.length>=best.length)return;
    spent+=4*bits.length+1;
    if(spent>work||memo.size>=45000){truncated=true;return;}
    const score=path.length*(bits.length+1)+added;
    // Already chosen states have empty intersection with rest. The best
    // completion therefore depends on rest alone.
    if((memo.get(rest)??Infinity)<=score)return;
    memo.set(rest,score);
    const length=path.length+floor(rest).min;
    if(length>best.length||length===best.length&&added+floor(rest&~existing).min>=newCount)return;
    const choices=rare.find(g=>g.bit&rest).alternatives;
    spent+=choices.length;
    if(spent>work){truncated=true;return;}
    const reduced=new Map();
    for(const opt of choices){
      const mask=opt.mask&rest;
      if(!reduced.has(mask)||!reduced.get(mask).row.number&&opt.row.number)
        reduced.set(mask,{mask,row:opt.row,gain:count(mask)});
    }
    const ordered=[...reduced.values()].sort((a,b)=>
      Number(!a.row.number)-Number(!b.row.number)||b.gain-a.gain);
    for(const c of ordered){
      path.push(c.row);
      search(rest&~c.mask,added+Number(!c.row.number));
      path.pop();
      if(truncated||best.length===root.min&&newCount===newMin)break;
    }
  }
  search(target,0);
  const exact=!truncated||best.length===root.min&&newCount===newMin;
  need((union(best)&target)===target,"internal");
  return {rows:best,lower:exact?best.length:root.min,witness:root.witness,
    greedySize,exact,minimal:exact||best.length===root.min,
    fresh:newCount,visits:memo.size};
}
