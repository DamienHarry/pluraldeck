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
  --output FILE            create a new file instead of writing to stdout
  --check                  exit 1 if saved or replayed cases miss a reachable branch
  --zh                     Chinese diagnostics
  --help                   show this message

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

function load(file,catalogs=[]){
  let data=read(file);
  pd.need(catalogs.length<=pd.LIMIT.locales,"catalog");
  if(catalogs.length)data=pd.attach(data,catalogs.map(([lang,f])=>[lang,read(f,"catalog")]));
  return pd.audit(data);
}

function args(argv){
  const out={format:"counts",plan:"compact",catalogs:[]};
  const seen=new Set();
  const next=()=>{
    const arg=argv.shift();
    if(!arg||arg.startsWith("--"))throw Error("option");
    return arg;
  };
  while(argv.length){
    const arg=argv.shift();
    if(arg==="--catalog")out.catalogs.push([next(),next()]);
    else if(["--format","--plan","--output","--replay","--check","--zh"].includes(arg)){
      if(seen.has(arg))throw Error("option");
      seen.add(arg);
      out[arg.slice(2)]=arg==="--check"||arg==="--zh"?true:next();
    }else if(!out.file&&arg&&!arg.startsWith("-"))out.file=arg;
    else throw Error("option");
  }
  if(!out.file||!["project","fixtures","report","counts"].includes(out.format)||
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
    const {file,catalogs,replay,format,plan,output,check}=opts;
    let m=load(file,catalogs);
    if(replay)m=pd.replay(m,read(replay,"replay"));
    pd.dryRun(m,"saved");
    if(format==="project"&&plan!=="saved")pd.dryRun(m,plan);
    const result=pd.encode(pd.output(m,format,plan));
    if(output){
      try{fs.writeFileSync(output,result,{flag:"wx",mode:0o600});}
      catch{
        console.error(zh?"请另选一个尚不存在且可写的输出文件。":"Choose a writable output path that does not already exist.");
        return 2;
      }
    }else process.stdout.write(result);
    return check&&m.missing.length?1:0;
  }catch(err){
    const issue=err instanceof pd.DeckError?err:new pd.DeckError("internal");
    console.error(issue.local(zh));
    return issue.code==="mismatch"?1:2;
  }
}
if(require.main===module)process.exitCode=execute(process.argv.slice(2));
module.exports={read,load,execute};
