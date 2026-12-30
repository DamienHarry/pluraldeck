/* Compile the actual ICU syntax tree. A branch is one option of one
   selector occurrence, with its parent guards, message and locale. */
import {parse,TYPE} from "@formatjs/icu-messageformat-parser";
import {IntlMessageFormat} from "intl-messageformat";
import {LIMIT,DeckError,argName,has,need,validate} from "./input.mjs";

export function bit(id){
  need(Number.isInteger(id)&&id>=0&&id<LIMIT.branches,"branches");
  return 1n<<BigInt(id);
}
export const contains=(mask,id)=>(mask&bit(id))!==0n;

// Avoid treating the fallback as a named CLDR category when a category
// has no explicit message. The returned option is the body that ran.
function pick(el,value,rules){
  const hasOption=k=>has(el.options,k);
  if(el.type===TYPE.select)return hasOption(String(value))?String(value):"other";
  const exact="="+value;
  if(hasOption(exact))return exact;
  const category=rules.select(value-el.offset);
  return hasOption(category)?category:"other";
}

function compile(data,comparison){
  const {locales,keys,names,values,messages,lists}=data;
  const branches=[],sites=[],texts=[],roots=[],ruleCache=new Map();
  const selectors=lists.map(()=>[]);
  let size=0;
  function rule(locale,type){
    const key=locale+"/"+type;
    if(!ruleCache.has(key))ruleCache.set(key,new Intl.PluralRules(locale,{type}));
    return ruleCache.get(key);
  }
  function compileText(locale,key,context){
    const raw=messages[locale][key];
    let ast;
    try{
      ast=parse(raw,{captureLocation:true,requiresOtherClause:true,shouldParseSkeletons:true,
        locale:new Intl.Locale(locale)});
    }catch(err){
      const {line,column}=err?.location?.start||{};
      const problem=["MISSING_OTHER_CLAUSE","MALFORMED_ARGUMENT","DUPLICATE_PLURAL_ARGUMENT_SELECTOR",
        "DUPLICATE_SELECT_ARGUMENT_SELECTOR","UNCLOSED_TAG","UNMATCHED_CLOSING_TAG",
        "EXPECT_ARGUMENT_CLOSING_BRACE","INVALID_TAG"].includes(err?.message)?err.message:undefined;
      throw new DeckError("syntax",{...context,line,column,problem});
    }
    const tags=new Set(),pieces=[];
    // Plain output is a concatenation of active leaves. Keep the same
    // document order as the renderer. A piece's identity implies equal
    // output across two projects at the same locale and input.
    function piece(parent,el){
      if(!comparison)return;
      const guard=parent<0?0n:bit(parent);
      let name,identity;
      if(el.type===TYPE.literal)identity=[el.type,el.value];
      else if(el.type===TYPE.pound){
        // FormatJS resets the current plural inside a nested select.
        const site=parent<0?null:sites[branches[parent].site];
        if(!site||site.type==="select")return;
        name=site.name;
        identity=[el.type,name,site.offset];
      }else{
        const key=el.value;
        if(names.includes(key))name=key;
        identity=[el.type,raw.slice(el.location.start.offset,el.location.end.offset),
          name===undefined?values[key]:null];
      }
      pieces.push({guard,name,identity:JSON.stringify(identity)});
    }
    function visit(elements,parent,depth){
      need(depth<=24,"branches",context);
      const children=[];
      for(const el of elements){
        need(++size<=12000,"branches",context);
        if(el.type===TYPE.literal||el.type===TYPE.pound){piece(parent,el);continue;}
        const name=el.value,index=names.indexOf(name);
        const where={...context,line:el.location.start.line,column:el.location.start.column};
        need(argName(name),"name",where);
        if(el.type===TYPE.tag){
          need(index<0&&!has(values,name),"name",where);
          tags.add(name);
          children.push(...visit(el.children,parent,depth+1));
          continue;
        }
        const v=index<0?values[name]:lists[index][0];
        if(el.type===TYPE.select||el.type===TYPE.plural){
          const numeric=el.type===TYPE.plural;
          need(index>=0&&(!numeric||typeof v==="number"),"selector",where);
          const type=numeric?el.pluralType:"select";
          const labels=Object.keys(el.options);
          need(labels.length&&labels.length<=LIMIT.options&&has(el.options,"other"),"branches",where);
          need(!numeric||Number.isSafeInteger(el.offset)&&el.offset>=0&&el.offset<=1e9,"selector",where);
          const site={id:sites.length,index,locale,key,name,type,parent,offset:el.offset||0,options:new Map(),
            rules:numeric?rule(locale,type):null,el};
          sites.push(site);
          selectors[index].push(site);
          children.push(site);
          for(const label of labels){
            need(branches.length<LIMIT.branches&&label.length<=128,"branches",where);
            const body=el.options[label],id=branches.length;
            const branch={id,site:site.id,locale,key,name,type,offset:site.offset,label,parent,
              start:body.location.start.offset,end:body.location.end.offset,
              line:body.location.start.line,column:body.location.start.column,
              direct:false,states:0n,reachable:false,reason:null};
            branches.push(branch);
            site.options.set(label,{id,bit:bit(id),children:visit(body.value,id,depth+1)});
            // A private, zero-length rich-text callback records actual
            // FormatJS traversal and contributes nothing to the message.
            body.value.unshift({type:TYPE.tag,value:"\0",children:[{type:TYPE.literal,value:String(id)}]});
          }
        }else{
          need(el.type===TYPE.argument||el.type===TYPE.number,"style",where);
          need((index>=0||has(values,name))&&(el.type!==TYPE.number||typeof v==="number"),"argument",where);
          if(typeof el.style==="string")need(["integer","percent"].includes(el.style),"style",where);
          piece(parent,el);
        }
      }
      return children;
    }
    const children=visit(ast,-1,0);
    roots.push(...children);
    const formatter=new IntlMessageFormat(ast,locale);
    return {locale,key,raw,formatter,children,tags:[...tags],context,pieces};
  }
  for(const [l,locale] of locales.entries()){
    for(const [k,key] of keys.entries())texts.push(compileText(locale,key,{locale:l+1,key:k+1}));
  }
  need(comparison||branches.length,"plain");
  return {roots,sites,branches,texts,selectors};
}

// Two values are interchangeable for coverage iff every occurrence of
// their selector sees the same option and every exclusion condition sees
// the same truth value. This is sufficient even for repeated variables
// under different branches and for locales with different plural rules.
function partition(data,compiled){
  const {lists,rules}=data,{selectors,branches}=compiled;
  const groups=[],lookup=[];
  let volume=1n,products=1;
  for(const [i,values] of lists.entries()){
    const distinguished=new Set(rules.flatMap(r=>r.filter(([j])=>j===i).map(([,v])=>v)));
    const classes=[],byKey=new Map(),byValue=new Map();
    for(const value of values){
      const choices=selectors[i].map(site=>{
        const option=site.options.get(pick(site.el,value,site.rules));
        branches[option.id].direct=true;
        return option;
      });
      const key=distinguished.has(value)?JSON.stringify(["fixed",value]):choices.map(o=>o.id).join(".");
      let group=byKey.get(key);
      if(!group){
        group={id:classes.length,values:[],options:new Map(choices.map((o,j)=>[selectors[i][j].id,o]))};
        classes.push(group);byKey.set(key,group);
      }
      group.values.push(value);byValue.set(value,group);
    }
    groups.push(classes);lookup.push(byValue);
    volume*=BigInt(values.length);products*=classes.length;
    need(products<=LIMIT.groups,"work");
  }
  need(products*(compiled.sites.length+rules.reduce((s,r)=>s+r.length,0)+lists.length)<=LIMIT.work,"work");
  return {groups,lookup,volume,products};
}

export function follow(roots,classes,ids){
  let mask=0n;
  function walk(sites){
    for(const site of sites){
      const selected=classes[site.index].options.get(site.id);
      mask|=selected.bit;
      if(ids)ids.push(selected.id);
      walk(selected.children);
    }
  }
  walk(roots);
  return mask;
}

export function model(project,{comparison=false}={}){
  const data=validate(project),compiled=compile(data,comparison);
  const {roots,branches}=compiled;
  const part=partition(data,compiled);
  const signatures=new Map();
  const choices=[];
  let legal=0n,eligible=0n,all=0n;
  function enumerate(i,weight){
    if(i<part.groups.length){
      for(const group of part.groups[i]){
        choices[i]=group;
        enumerate(i+1,weight*BigInt(group.values.length));
      }
      return;
    }
    const ids=[],mask=follow(roots,choices,ids);
    eligible|=mask;
    const values=choices.map(c=>c.values[0]);
    if(!data.allowed(values))return;
    legal+=weight;all|=mask;
    for(const id of ids)branches[id].states+=weight;
    if(!signatures.has(mask)){
      need(signatures.size<LIMIT.signatures,"work");
      signatures.set(mask,{mask,values});
    }
  }
  enumerate(0,1n);
  need(legal>0n,"empty");
  for(const b of branches){
    b.reachable=contains(all,b.id);
    if(!b.reachable)b.reason=!b.direct?"domain":contains(eligible,b.id)?"excluded":"parent";
  }
  const active=branches.filter(b=>b.reachable).map(b=>b.id);
  const classes=row=>row.map((v,i)=>part.lookup[i].get(v));
  const trace=row=>follow(roots,classes(row));
  const asObject=row=>Object.fromEntries(data.names.map((k,i)=>[k,row[i]]));
  const saved=data.cases.map((values,i)=>({number:i+1,values,mask:trace(values)}));
  const current=saved.reduce((m,c)=>m|c.mask,0n);
  const missing=active.filter(id=>!contains(current,id));
  return {...data,...compiled,...part,legal,all,active,classes,trace,asObject,signatures,saved,current,missing};
}

export function route(model,id){
  need(Number.isInteger(id)&&id>=0&&id<model.branches.length,"branches");
  const path=[];
  for(let n=id;n>=0;n=model.branches[n].parent)path.unshift(model.branches[n]);
  return path;
}

export function render(model,row,locale){
  need(Array.isArray(row)&&row.length===model.names.length&&row.every((v,i)=>model.lookup[i].has(v))&&model.allowed(row),"tests");
  need(locale===undefined||model.locales.includes(locale),"locale");
  const args=Object.assign(Object.create(null),model.values,model.asObject(row));
  const classes=model.classes(row),receipts=[];
  let budget=0;
  for(const item of model.texts){
    if(locale&&locale!==item.locale)continue;
    const path=[];
    follow(item.children,classes,path);
    // Render tag contents as plain text. Never treat catalog data as HTML.
    const params=Object.assign(Object.create(null),args);
    for(const tag of item.tags)params[tag]=parts=>parts.join("");
    const actual=[];
    params["\0"]=parts=>{actual.push(Number(parts[0]));return "";};
    let text;
    try{text=item.formatter.format(params);}catch{throw new DeckError("format",item.context);}
    need(typeof text==="string"&&actual.length===path.length&&actual.every((id,i)=>path[i]===id),"format",item.context);
    budget+=text.length;
    need(budget<=256*1024,"output");
    receipts.push({locale:item.locale,key:item.key,text,branches:path.map(n=>n+1)});
  }
  return receipts;
}
