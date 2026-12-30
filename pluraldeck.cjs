#!/usr/bin/env node
"use strict";
const fs=require("node:fs");
const pd=require("./core.cjs");
const usage=`PluralDeck · find untested ICU message branches

Usage: node pluraldeck.cjs PROJECT [options]
  --catalog LOCALE FILE    load a local JSON catalog for a paths recipe (repeatable)
  --format FORMAT          counts (default), report, fixtures or project
  --plan MODE              compact (default), append or saved for fixtures/project
  --replay FILE            check saved fixtures against the current messages
  --before PROJECT         compare old project against PROJECT as the new version
  --before-catalog LOCALE FILE
                           load an old catalog when --before names a recipe
  --check-unseen           fail on changed scope or an unseen changed message
                           (compare mode only, use instead of --check)
  --output FILE            create a new file instead of writing to stdout
  --check                  exit 1 if saved or replayed cases miss a reachable branch
  --zh                     Chinese diagnostics
  --help                   show this message

With --before, --format takes counts, changes or project (append tests).
--check then fails on any change to scope or shared rendered text.
Do not combine --before with --plan or --replay.

Counts omit keys and text. The other formats can contain private data.
A generated plan does not change which saved cases --check evaluates.
Exit 1 also signals a fixture mismatch. Invalid input or options exit 2.`;

function read(file,kind="project"){
  let fd;
  const fixture=kind==="replay";
  const limit=fixture?pd.LIMIT.output:pd.MAX_BYTES;
  try{
    if(!fs.statSync(file).isFile())throw new pd.DeckError("file");
    fd=fs.openSync(file,"r");
    const size=fs.fstatSync(fd).size;
    pd.need(size<=limit,"size");
    const buffer=Buffer.alloc(size+1);
    let n=0;
    while(n<=size){
      const k=fs.readSync(fd,buffer,n,size+1-n);
      if(!k)break;
      n+=k;
    }
    pd.need(n===size,"file");
    return pd.decode(buffer.subarray(0,n),{precise:kind!=="catalog",fixture});
  }catch(err){
    if(err instanceof pd.DeckError)throw err;
    throw new pd.DeckError("file");
  }finally{if(fd!==undefined)fs.closeSync(fd);}
}

function project(file,catalogs=[]){
  let data=read(file);
  pd.need(catalogs.length<=pd.LIMIT.locales,"catalog");
  if(catalogs.length)data=pd.attach(data,catalogs.map(([lang,f])=>[lang,read(f,"catalog")]));
  return data;
}

function load(file,catalogs=[]){
  return pd.audit(project(file,catalogs));
}

function compare(oldFile,file,oldCatalogs=[],catalogs=[]){
  const get=(name,entries,side)=>{
    try{return project(name,entries);}
    catch(err){
      if(err instanceof pd.DeckError)throw new pd.DeckError(err.code,{...err.context,side});
      throw err;
    }
  };
  return pd.compare(get(oldFile,oldCatalogs,"before"),get(file,catalogs,"after"));
}

function args(argv){
  const out={format:"counts",plan:"compact",catalogs:[],prior:[]};
  const seen=new Set();
  const next=()=>{
    const arg=argv.shift();
    if(!arg||arg.startsWith("--"))throw Error("option");
    return arg;
  };
  while(argv.length){
    const arg=argv.shift();
    if(arg==="--catalog")out.catalogs.push([next(),next()]);
    else if(arg==="--before-catalog")out.prior.push([next(),next()]);
    else if(["--format","--plan","--output","--replay","--check","--zh","--before","--check-unseen"].includes(arg)){
      if(seen.has(arg))throw Error("option");
      seen.add(arg);
      out[arg.slice(2)]=["--check","--zh","--check-unseen"].includes(arg)?true:next();
    }else if(!out.file&&arg&&!arg.startsWith("-"))out.file=arg;
    else throw Error("option");
  }
  if(!out.file)throw Error("option");
  if(out.before){
    if(seen.has("--plan")||out.replay||out.check&&out["check-unseen"]||
      !["project","changes","counts"].includes(out.format))throw Error("option");
    return out;
  }
  if(out.prior.length||out["check-unseen"]||!["project","fixtures","report","counts"].includes(out.format)||
    !["compact","append","saved"].includes(out.plan)||
    seen.has("--plan")&&!["project","fixtures"].includes(out.format)||
    out.replay&&out.format!=="counts")throw Error("option");
  return out;
}

function execute(argv){
  if(argv.length===1&&["-h","--help"].includes(argv[0])){console.log(usage);return 0;}
  const zh=argv.includes("--zh");
  let opts;
  try{opts=args(argv.slice());}
  catch{console.error(zh?"命令行参数无效。请查看 --help。":usage);return 2;}
  try{
    const {file,catalogs,replay,format,plan,output,check,before,prior}=opts;
    let result,fail;
    if(before){
      const d=compare(before,file,prior,catalogs);
      result=pd.encode(format==="project"?pd.extend(d):format==="changes"?pd.deltaReport(d):pd.deltaSummary(d));
      fail=check&&d.different||opts["check-unseen"]&&(d.hidden.length||d.scopeChanged);
    }else{
      let m=load(file,catalogs);
      if(replay)m=pd.replay(m,read(replay,"replay"));
      pd.dryRun(m,"saved");
      if(format==="project"&&plan!=="saved")pd.dryRun(m,plan);
      result=pd.encode(pd.output(m,format,plan));
      fail=check&&m.missing.length;
    }
    if(output){
      try{fs.writeFileSync(output,result,{flag:"wx",mode:0o600});}
      catch{
        console.error(zh?"请另选一个尚不存在且可写的输出文件。":"Choose a writable output path that does not already exist.");
        return 2;
      }
    }else process.stdout.write(result);
    return fail?1:0;
  }catch(err){
    const issue=err instanceof pd.DeckError?err:new pd.DeckError("internal");
    console.error(issue.local(zh));
    return issue.code==="mismatch"?1:2;
  }
}
if(require.main===module)process.exitCode=execute(process.argv.slice(2));
module.exports={read,load,compare,execute};
