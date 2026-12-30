"use strict";
const fs=require("node:fs"),path=require("node:path");
const pd=require("./core.cjs"),cli=require("./pluraldeck.cjs");

// Workflow inputs name ordinary files in a stable checkout. Never open a
// device or follow a repository symlink, even one in a parent directory.
function within(root, name) {
  if (!name || /[:\x00-\x1f\x7f]/.test(name) || /^[\\/]/.test(name)) throw Error("PATH");
  const parts = name.split(/[\\/]/);
  let file = root;
  for (const part of parts) {
    if (part === ".") continue;
    if (!part || /[. ]$/.test(part) ||
        /^(?:con|aux|prn|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(part)) throw Error("PATH");
    file = path.join(file, part);
    if (fs.lstatSync(file).isSymbolicLink()) throw Error("PATH");
  }
  const relative = path.relative(root, fs.realpathSync(file));
  if (!relative || path.isAbsolute(relative) || relative.split(path.sep)[0] === ".." ||
      !fs.statSync(file).isFile()) throw Error("PATH");
  return file;
}

function finish(step,out,check,lines,data,message){
  fs.appendFileSync(step,lines.join("\n"),"utf8");
  fs.appendFileSync(out,Object.entries(data).map(([k,v])=>k+"="+v+"\n").join(""),"utf8");
  if(check==="true"&&!data.pass){
    console.error("::error::PluralDeck "+message+" See the step summary.");
    return 1;
  }
  return 0;
}

function comparison(d,t,step,out,check,gate){
  const v=pd.deltaSummary(d);
  const data={pass:gate==="all"?!v.different:!v.scopeChanged&&!v.messages.unseen,different:v.different,
    scope_changed:v.scopeChanged,affected:v.states.affected,changed_messages:v.messages.changed,
    unseen:v.messages.unseen,add:v.plan.add,proven:v.plan.minimal};
  const lines=["## PluralDeck · "+t("Compare versions","对比版本"),"",
    t("| Inputs on both sides | With changes | Before only | After only |","| 共同输入 | 文案有变化 | 仅旧版 | 仅新版 |"),
    "| ---: | ---: | ---: | ---: |",
    "| "+v.states.shared+" | "+v.states.affected+" | "+v.states.onlyBefore+" | "+v.states.onlyAfter+" |","",
    t("| Changed messages | Unseen by current tests | Removed | Added |","| 变化文案 | 当前用例没有发现 | 已移除 | 新增 |"),
    "| ---: | ---: | ---: | ---: |",
    "| "+data.changed_messages+" | "+data.unseen+" | "+v.messages.removed+" | "+v.messages.added+" |","",
    t("New cases to expose every unseen message","让每条遗漏文案都出现一次，建议新增用例")+" · "+
      (data.proven?String(data.add):v.plan.lower+"–"+data.add),"",
    gate==="all"?t("Fail on any scope or rendered text change.","输入范围、语言与键的组合或渲染文字有变化即报错。"):
      t("Fail on scope changes or a changed message unseen by the new tests.",
        "输入范围或语言与键的组合变化，或有变化的文案未被新版用例发现时即报错。"),"",
    t("A message is a locale and key. Verify intent and screen layout separately.",
      "每种语言的每个键算一条文案。请另行核对语义和界面布局。"),""];
  return finish(step,out,check,lines,data,"found changes that need review.");
}

function run(env){
  const {GITHUB_WORKSPACE:dir,GITHUB_OUTPUT:out,GITHUB_STEP_SUMMARY:step,
    INPUT_PROJECT:project,INPUT_CATALOGS:catalogs="",INPUT_REPLAY:replay="",
    INPUT_BEFORE:before="",INPUT_BEFORE_CATALOGS:oldCatalogs="",INPUT_GATE:gate="all",
    INPUT_CHECK:check="true",INPUT_LANGUAGE:lang="en"}=env;
  if(!dir||!out||!step||!["en","zh-CN"].includes(lang)||!["true","false"].includes(check))throw Error("INPUTS");
  const root=fs.realpathSync(dir);
  if(!["all","unseen"].includes(gate)||before&&replay||!before&&(gate==="unseen"||oldCatalogs.trim()))throw Error("INPUTS");
  const t=(a,b)=>lang==="en"?a:b;
  const readCatalogs=list=>list.split(/\r?\n/).map(s=>s.trim()).filter(Boolean).map(s=>{
    const match=/^([a-z0-9-]{1,64})\s+(.+)$/i.exec(s);
    if(!match)throw Error("CATALOG");
    return [match[1],within(root,match[2])];
  });
  const files=readCatalogs(catalogs);
  if(before){
    const d=cli.compare(within(root,before),within(root,project),readCatalogs(oldCatalogs),files);
    return comparison(d,t,step,out,check,gate);
  }
  const base=cli.load(within(root,project),files);
  const m=replay?pd.replay(base,cli.read(within(root,replay),"replay")):base;
  pd.dryRun(m,"saved");
  const v=pd.summary(m),compact=v.plans.compact;
  const data={pass:!v.missed,covered:v.covered,missed:v.missed,outside:v.branches-v.reachable,
    add:v.plans.append.added,compact:compact.cases,proven:compact.minimal};
  const lines=["## PluralDeck · "+t("ICU branch coverage","ICU 分支覆盖率"),"",
    t("| Reached | Missed | Outside scope |","| 已覆盖 | 遗漏 | 范围外 |"),
    "| ---: | ---: | ---: |", "| "+data.covered+" / "+v.reachable+" | "+data.missed+" | "+data.outside+" |","",
    t("Current cases","当前用例")+" · "+v.saved+"  ",
    t("Additional cases if all are kept","保留全部时建议增加")+" · "+data.add+"  ",
    t("Compact plan","精简方案")+" · "+(data.proven?String(data.compact):compact.lower+"–"+data.compact),
    "",t("Coverage concerns the declared inputs and message branches only. Check the rendered screen separately.",
      "只统计声明的输入与文案分支。请另行检查实际界面。"),""];
  return finish(step,out,check,lines,data,"found untested branches.");
}
if(require.main===module){
  try{process.exitCode=run(process.env);}
  catch(err){
    if(err instanceof pd.DeckError&&err.code==="mismatch"){
      console.error("::error::Stored fixtures differ from the current messages or inputs.");
      process.exitCode=1;
    }else{
      console.error("::error::Check project format, file limits, workspace paths and runner files.");
      process.exitCode=2;
    }
  }
}
module.exports={run,within};
