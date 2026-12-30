"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {spawnSync} = require("node:child_process");
const {within} = require("./action.cjs");
const pd = require("./core.cjs");

const root=__dirname;
const sample="examples/locker.json";
const kept="examples/locker.expected.json";
const marker="LOCAL_VAR_私有";
const read=file=>fs.readFileSync(path.join(root,file),"utf8").replaceAll("\r\n","\n");
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"pluraldeck local-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
function execute(file,args=[],env={}){
  const run=spawnSync(process.execPath,[path.resolve(root,file),...args],{
    cwd:root,encoding:"utf8",timeout:15000,env:{...process.env,...env}
  });
  assert.ifError(run.error);
  assert.equal(run.signal,null);
  return run;
}
const cmd=(...args)=>execute("pluraldeck.cjs",args);

test("help, invalid arguments, duplicate options and bad paths",()=>{
  assert.match(cmd("--help").stdout,/--catalog/);
  for(const args of [[],["--format","counts"],["--bad"],[sample,"x"],[sample,"--check","--check"],
    [sample,"--format","csv"],[sample,"--plan","saved"],[sample,"--format","fixtures","--plan","small"],
    [sample,"--format","report","--replay",kept],[sample,"--catalog","pl"],[sample,"--output","--check"],
    ["."],[marker+"-absent.json"]]){
    const r=cmd(...args);
    assert.equal(r.status,2);
    assert.ok(!r.stderr.includes(marker) && !r.stdout);
  }
  assert.match(cmd(sample,"--zh","--missing").stderr,/命令行/);
});

test("counts reflect the saved cases even when generating a different plan",()=>{
  assert.equal(cmd(sample).stdout,read("examples/locker.counts.json"));
  assert.equal(cmd(sample,"--check").status,1);
  const out=cmd(sample,"--format","project","--check");
  assert.equal(out.status,1);
  assert.equal(out.stdout,read("examples/locker.compact.json"));
  assert.equal(cmd("examples/locker.compact.json","--check").status,0);
  assert.equal(cmd(sample,"--format","fixtures").stdout,read(kept));
  assert.equal(cmd(sample,"--replay",kept,"--check").status,0);
  assert.equal(JSON.parse(cmd(sample,"--format","report").stdout).compact.cases.length,6);
});

test("append mode and a new output file keep the existing order and never overwrite",t=>{
  const dir=fixture(t),dest=path.join(dir,"照片 · suite.json");
  const result=cmd(sample,"--format","project","--plan","append","--output",dest);
  assert.equal(result.status,0);
  assert.equal(result.stdout,"");
  const data=fs.readFileSync(dest,"utf8");
  const added=JSON.parse(data);
  assert.deepEqual(added.tests.slice(0,6),JSON.parse(read(sample)).tests);
  assert.equal(added.tests.length,7);
  assert.equal(cmd(sample,"--output",dest).status,2);
  assert.equal(fs.readFileSync(dest,"utf8"),data);
  if(process.platform!=="win32")assert.equal(fs.statSync(dest).mode&0o077,0);
});

test("catalog recipes select nested messages with one locale per flag",()=>{
  const recipe=["examples/screen.json","--catalog","en","examples/en.json","--catalog","zh-CN","examples/zh-CN.json"];
  assert.equal(cmd(...recipe).stdout,cmd("examples/prints.json").stdout);
  assert.equal(cmd(...recipe,"--check").status,1);
  assert.equal(cmd(...recipe,"--catalog","en","examples/en.json").status,2);
  assert.equal(cmd(sample,"--catalog","en","examples/en.json").status,2);
});

test("a replay failure is actionable but never copies private input into diagnostics",t=>{
  const dir=fixture(t),file=path.join(dir,marker+".json");
  const doc=JSON.parse(read(kept));
  doc.cases[1].expected[4].text=marker;
  fs.writeFileSync(file,JSON.stringify(doc));
  const r=cmd(sample,"--replay",file);
  assert.equal(r.status,1);
  assert.equal(r.stdout,"");
  assert.match(r.stderr,/Case 2 · Locale 2 · Message 2/);
  assert.ok(!r.stderr.includes(marker));
  fs.writeFileSync(file,Buffer.from([0xff,0xfe]));
  assert.equal(cmd(file).status,2);
  fs.writeFileSync(file,Buffer.alloc(pd.MAX_BYTES+1));
  assert.equal(cmd(file).status,2);
});

test("counts and errors exclude names, texts, paths and argument strings",t=>{
  const dir=fixture(t),file=path.join(dir,marker+".json");
  const data={format:"pluraldeck/1",domains:{x:[marker,"item"]},
    messages:{en:{[marker]:"{x, select, item {A} other {"+marker+"}}"}},tests:[{x:marker}]};
  fs.writeFileSync(file,JSON.stringify(data));
  const r=cmd(file);
  assert.equal(r.status,0);
  assert.equal(JSON.parse(r.stdout).missed,1);
  assert.ok(!(r.stdout+r.stderr).includes(marker));
  data.messages.en[marker]="{x, select, item {"+marker+"}}";
  fs.writeFileSync(file,JSON.stringify(data));
  const e=cmd(file,"--zh");
  assert.equal(e.status,2);
  assert.match(e.stderr,/MISSING_OTHER_CLAUSE/);
  assert.ok(!e.stderr.includes(marker));
});

function action(t,overrides={}){
  const dir=fixture(t),summary=path.join(dir,"summary"),outputs=path.join(dir,"output");
  const env={GITHUB_WORKSPACE:root,GITHUB_OUTPUT:outputs,GITHUB_STEP_SUMMARY:summary,INPUT_PROJECT:sample,
    INPUT_LANGUAGE:"en",INPUT_CHECK:"true",INPUT_REPLAY:"",INPUT_CATALOGS:"",...overrides};
  const run=execute("action.cjs",[],env);
  const data=fs.existsSync(outputs)?fs.readFileSync(outputs,"utf8").trim().split("\n"):[];
  return {...run,outputs:Object.fromEntries(data.map(line=>line.split("="))),
    summary:fs.existsSync(summary)?fs.readFileSync(summary,"utf8"):""};
}

test("workflow outputs are small numbers or booleans on both failed and report-only checks",t=>{
  for(const check of ["true","false"]){
    const r=action(t,{INPUT_CHECK:check});
    assert.equal(r.status,check==="true"?1:0);
    assert.deepEqual(r.outputs,{pass:"false",covered:"32",missed:"1",outside:"3",add:"1",compact:"6",proven:"true"});
    assert.match(r.summary,/32 \/ 33/);
    assert.ok(!/locker|ready|collect|books|książ/.test(r.summary+r.stdout+r.stderr));
  }
});

test("replayed inputs, translated summaries and catalog paths work in the action entry point",t=>{
  const good=action(t,{INPUT_REPLAY:kept,INPUT_LANGUAGE:"zh-CN"});
  assert.equal(good.status,0);
  assert.equal(good.outputs.pass,"true");
  assert.equal(good.outputs.covered,"33");
  assert.match(good.summary,/当前用例/);
  const photo=action(t,{INPUT_CHECK:"false",INPUT_PROJECT:"examples/screen.json",
    INPUT_CATALOGS:"en examples/en.json\r\nzh-CN examples/zh-CN.json\n"});
  assert.equal(photo.status,0);
  assert.equal(photo.outputs.compact,"5");
  assert.equal(photo.outputs.pass,"false");
  assert.equal(photo.outputs.missed,"4");
  assert.equal(photo.outputs.add,"2");
});

test("invalid inputs and fixture drift cannot become a pass when check is false",t=>{
  for(const settings of [{INPUT_PROJECT:"../"+marker},{INPUT_PROJECT:"/tmp/x"},{INPUT_CHECK:"0"},
    {INPUT_LANGUAGE:"fr"},{INPUT_PROJECT:"examples"},{INPUT_CATALOGS:"not_a_locale file.json"}]){
    const r=action(t,{INPUT_CHECK:"false",...settings});
    assert.equal(r.status,2);
    assert.ok(!r.stderr.includes(marker));
    assert.deepEqual(r.outputs,{});
  }
  const changed=action(t,{INPUT_CHECK:"false",INPUT_REPLAY:"examples/locker.counts.json"});
  assert.equal(changed.status,1);
  assert.equal(changed.summary,"");
});

test("workspace rules reject upward paths, drives, UNC, alternate streams, aliases and devices",t=>{
  const dir=fs.realpathSync(fixture(t));
  fs.writeFileSync(path.join(dir,"test.json"),"{}");
  assert.equal(within(dir,"./test.json"),path.join(dir,"test.json"));
  for(const name of ["","/file","../test.json","x/../../test.json","D:\\x","\\\\remote\\share","x:alt",
    "nul","COM1.json","Lpt4","test.json.","test.json ","a//b","a\nb","..\\test.json"])
    assert.throws(()=>within(dir,name));
});

test("workspace files and their parents cannot be symbolic links",t=>{
  const dir=fs.realpathSync(fixture(t));
  fs.mkdirSync(path.join(dir,"real"));
  fs.writeFileSync(path.join(dir,"real","data"),"{}");
  fs.symlinkSync(path.join(dir,"real"),path.join(dir,"link"),process.platform==="win32"?"junction":"dir");
  assert.throws(()=>within(dir,"link/data"),/PATH/);
  if(process.platform!=="win32"){
    fs.symlinkSync("real/data",path.join(dir,"file"));
    assert.throws(()=>within(dir,"file"),/PATH/);
  }
});

test("the standalone page carries the actual CSP hashes and third-party notices",()=>{
  const html=read("index.html"),node=read("core.cjs"),notes=read("THIRD_PARTY.md");
  for(const tag of ["style","script"]){
    const matches=[...html.matchAll(new RegExp("<"+tag+">([\\s\\S]+?)</"+tag+">","g"))];
    assert.equal(matches.length,tag==="style"?2:1);
    for(const block of matches){
      const sum=require("node:crypto").createHash("sha256").update(block[1]).digest("base64");
      assert.ok(html.split(tag+"-src ")[1].split(";")[0].includes("'sha256-"+sum+"'"));
    }
  }
  for(const name of ["@formatjs/icu-messageformat-parser","@formatjs/icu-skeleton-parser",
    "@formatjs/fast-memoize","intl-messageformat"]){
    assert.ok(notes.includes(name) && node.includes(name) && html.includes(name));
  }
  assert.match(html,/connect-src 'none'/);
  assert.doesNotMatch(html,/<script[^>]*\ssrc=|<link[^>]*href=["']https?:/i);
  assert.doesNotMatch(read("src/app.js"),/innerHTML|localStorage|indexedDB|sessionStorage|fetch\s*\(/);
});

const old="examples/alerts.before.json",now="examples/alerts.after.json";
const pair=[now,"--before",old];

test("version checks report anonymous counts and require deliberate disclosure",t=>{
  const r=cmd(...pair,"--check");
  assert.equal(r.status,1);
  assert.equal(JSON.parse(r.stdout).messages.unseen,3);
  assert.ok(!/delivery|receipts|promotions|通过|SMS|zh-CN|alerts/.test(r.stdout+r.stderr));
  const detail=cmd(...pair,"--format","changes");
  assert.equal(detail.status,0);
  assert.equal(JSON.parse(detail.stdout).append.length,2);
  assert.match(detail.stdout,/通过短信/);
  const dir=fixture(t),next=path.join(dir,"extended.json");
  assert.equal(cmd(...pair,"--check-unseen","--format","project","--output",next).status,1);
  assert.equal(cmd(...pair,"--format","project","--output",next).status,2);
  assert.equal(JSON.parse(fs.readFileSync(next)).tests.length,4);
  assert.equal(cmd(next,"--before",old,"--check").status,1);
  assert.equal(cmd(next,"--before",old,"--check-unseen").status,0);
  assert.equal(cmd(old,"--before",old,"--check").status,0);
  assert.equal(cmd("examples/locker.narrow.json","--before",sample,"--check-unseen").status,1);
});

test("old and new catalog recipes stay separate and the old syntax error is localized",t=>{
  const recipe="examples/screen.json",info=["en","examples/en.json"],zh=["zh-CN","examples/zh-CN.json"];
  const r=cmd(recipe,"--catalog",...info,"--catalog",...zh,"--before",recipe,
    "--before-catalog",...zh,"--before-catalog",...info,"--check");
  assert.equal(r.status,0);
  assert.equal(JSON.parse(r.stdout).messages.shared,12);
  const file=path.join(fixture(t),marker);
  fs.writeFileSync(file,'{"'+marker+'":');
  const e=cmd(now,"--before",file,"--zh");
  assert.equal(e.status,2);
  assert.match(e.stderr,/旧版/);
  assert.ok(!e.stderr.includes(marker));
});

test("no comparison modifier can be silently ignored",()=>{
  for(const parts of [[sample,"--before-catalog","en",sample],[sample,"--check-unseen"],
    [sample,"--format","changes"],[...pair,"--check","--check-unseen"],[...pair,"--format","fixtures"],
    [...pair,"--plan","append"],[...pair,"--replay",kept],[...pair,"--before",old]]){
    const r=cmd(...parts);
    assert.equal(r.status,2);
    assert.equal(r.stdout,"");
  }
});

test("action gates handle scope drift, reviewed text, old recipes and count-only logs",t=>{
  const alert={INPUT_PROJECT:now,INPUT_BEFORE:old,INPUT_LANGUAGE:"zh-CN"};
  const r=action(t,alert);
  assert.equal(r.status,1);
  assert.deepEqual(r.outputs,{pass:"false",different:"true",scope_changed:"false",affected:"6",
    changed_messages:"3",unseen:"3",add:"2",proven:"true"});
  assert.match(r.summary,/共同输入/);
  assert.ok(!/delivery|receipts|promotions|通过|SMS|zh-CN|alerts/.test(r.stdout+r.stderr+r.summary));
  const n=action(t,{INPUT_BEFORE:sample,INPUT_PROJECT:"examples/locker.narrow.json",INPUT_GATE:"unseen"});
  assert.equal(n.status,1);assert.equal(n.outputs.scope_changed,"true");
  assert.equal(n.outputs.unseen,"0");
  const catalogs="zh-CN examples/zh-CN.json\nen examples/en.json";
  const recipe=action(t,{INPUT_PROJECT:"examples/screen.json",INPUT_BEFORE:"examples/screen.json",
    INPUT_CATALOGS:catalogs,INPUT_BEFORE_CATALOGS:catalogs,INPUT_GATE:"unseen"});
  assert.equal(recipe.status,0);
  assert.equal(recipe.outputs.different,"false");
  const ext=action(t,{...alert,INPUT_PROJECT:"examples/alerts.review.json",INPUT_GATE:"unseen"});
  assert.equal(ext.status,0);assert.equal(ext.outputs.unseen,"0");assert.equal(ext.outputs.different,"true");
  assert.equal(action(t,{...alert,INPUT_CHECK:"false"}).status,0);
  for(const invalid of [{INPUT_BEFORE:"../"+marker},{INPUT_GATE:"unseen"},{INPUT_GATE:"unknown"},
    {INPUT_BEFORE_CATALOGS:"en "+marker},{...alert,INPUT_REPLAY:kept},{...alert,INPUT_BEFORE_CATALOGS:"fr ../../"+marker}]){
    const e=action(t,{...invalid,INPUT_CHECK:"false"});
    assert.equal(e.status,2);
    assert.deepEqual(e.outputs,{});
    assert.ok(!e.stderr.includes(marker));
  }
});
