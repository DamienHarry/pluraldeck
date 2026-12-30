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

function run(env){
  const {GITHUB_WORKSPACE:dir,GITHUB_OUTPUT:out,GITHUB_STEP_SUMMARY:step,
    INPUT_PROJECT:project,INPUT_CATALOGS:catalogs="",INPUT_REPLAY:replay="",
    INPUT_CHECK:check="true",INPUT_LANGUAGE:lang="en"}=env;
  if(!dir||!out||!step||!["en","zh-CN"].includes(lang)||!["true","false"].includes(check))throw Error("INPUTS");
  const root=fs.realpathSync(dir);
  const files=catalogs.split(/\r?\n/).map(s=>s.trim()).filter(Boolean).map(s=>{
    const match=/^([a-z0-9-]{1,64})\s+(.+)$/i.exec(s);
    if(!match)throw Error("CATALOG");
    return [match[1],within(root,match[2])];
  });
  const base=cli.load(within(root,project),files);
  const m=replay?pd.replay(base,cli.read(within(root,replay),"replay")):base;
  pd.dryRun(m,"saved");
  const v=pd.summary(m),compact=v.plans.compact;
  const data={pass:!v.missed,covered:v.covered,missed:v.missed,outside:v.branches-v.reachable,
    add:v.plans.append.added,compact:compact.cases,proven:compact.minimal};
  const t=(a,b)=>lang==="en"?a:b;
  const lines=["## PluralDeck · "+t("ICU branch coverage","ICU 分支覆盖率"),"",
    t("| Reached | Missed | Outside scope |","| 已覆盖 | 遗漏 | 范围外 |"),
    "| ---: | ---: | ---: |", "| "+data.covered+" / "+v.reachable+" | "+data.missed+" | "+data.outside+" |","",
    t("Current cases","当前用例")+" · "+v.saved+"  ",
    t("Additional cases if all are kept","保留全部时建议增加")+" · "+data.add+"  ",
    t("Compact plan","精简方案")+" · "+(data.proven?String(data.compact):compact.lower+"–"+data.compact),
    "",t("Coverage concerns the declared inputs and message branches only. Check the rendered screen separately.",
      "只统计声明的输入与文案分支。请另行检查实际界面。"),""];
  fs.appendFileSync(step,lines.join("\n"),"utf8");
  fs.appendFileSync(out,Object.entries(data).map(([k,v])=>k+"="+v+"\n").join(""),"utf8");
  if(check==="true"&&!data.pass){
    console.error("::error::PluralDeck found untested branches. See the step summary.");
    return 1;
  }
  return 0;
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
