"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const esbuild = require("esbuild");

const read = file => fs.readFileSync(path.resolve(__dirname, file), "utf8").replaceAll("\r\n", "\n");
const digest = text => createHash("sha256").update(text).digest("base64");
const json = input => JSON.stringify(input).replaceAll("<", "\\u003c");
const html = value => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

// Check every production input selected by esbuild against the lockfile.
// The resulting runtime and single-file app both carry the complete notices.
function bundle() {
  const result = esbuild.buildSync({
    absWorkingDir: __dirname,
    entryPoints: ["src/core.mjs"], write: false, bundle: true, minify: true,
    format: "iife", globalName: "PluralDeck", target: "es2022",
    charset: "ascii", legalComments: "inline", metafile: true,
  });
  const inputs = Object.keys(result.metafile.inputs);
  const packages = [...new Set(inputs.filter(p => p.startsWith("node_modules/")).map(p =>
    p.split("/").slice(0, p.startsWith("node_modules/@") ? 3 : 2).join("/")))].sort();
  const lock = JSON.parse(read("package-lock.json")).packages;
  const parts = packages.map(folder => {
    const info = JSON.parse(read(folder + "/package.json"));
    if (info.version !== lock[folder]?.version || info.license !== lock[folder]?.license ||
        !["MIT", "BSD-3-Clause"].includes(info.license)) {
      throw Error("Review the lock and license for " + folder);
    }
    const raw = read(folder + "/LICENSE.md").trimEnd();
    if (!raw.includes("Copyright") || raw.includes("*/")) throw Error("Check notice for " + folder);
    return { title: info.name + " " + info.version + " (" + info.license + ")", raw };
  });
  const notice = parts.map(p => p.title + "\n\n" + p.raw).join("\n\n");
  const third = "# Included software\n\n" +
    "The compiled code in `core.cjs` and `index.html` includes the following packages. " +
    "See [package-lock.json](package-lock.json) for versions, source tarballs and integrity checks. " +
    "esbuild is used for development. No library is fetched by the page or command line.\n\n" +
    parts.map(p => "## " + p.title + "\n\n```text\n" + p.raw + "\n```\n").join("\n");
  return { runtime: result.outputFiles[0].text.trimEnd(), third, notice };
}

function pickup(){
  const page=read("examples/pickup.html");
  const style=page.match(/<style>([\s\S]*?)<\/style>/);
  const content=page.match(/<body>([\s\S]*?)<script>([\s\S]*?)<\/script>/);
  if(!style||!content||!content[1].includes('href="../index.html"'))throw Error("Check the pickup example");
  const display=style[0]+content[1].replace('href="../index.html"','href="#en"');
  const boot='if(/^#pickup(?:-zh|-en)?$/.test(location.hash)){\n'+
    '  const trial=document.getElementById("trial").content.cloneNode(true);\n'+
    '  document.querySelector("head style").remove();\n'+
    '  document.querySelector(\'meta[name="color-scheme"]\').content="light";\n'+
    '  document.body.replaceChildren(trial);\n'+content[2]+'\n  return;\n}\n';
  return {display,boot,hash:digest(style[1])};
}

function build(){
  const {runtime,third,notice}=bundle();
  const license=read("LICENSE").trimEnd()+"\n\n"+notice;
  const node="/* Built from src/core.mjs by build.cjs.\n"+license+"\n*/\n"+runtime+"\nmodule.exports=PluralDeck;\n";
  const samples=Object.fromEntries(["locker","prints","invites"].map(k=>[k,JSON.parse(read("examples/"+k+".json"))]));
  const css="\n"+read("src/style.css")+"\n"+read("src/versions.css");
  samples.before=JSON.parse(read("examples/alerts.before.json"));
  samples.after=JSON.parse(read("examples/alerts.after.json"));
  samples.scope=JSON.parse(read("examples/locker.narrow.json"));
  const trial=pickup();
  const js="\n(()=>{\n\"use strict\";\n"+trial.boot+runtime+"\nconst examples="+json(samples)+";\n"+
    read("src/lang.js")+"\n"+read("src/versions.js")+"\n"+read("src/app.js")+"\n})();\n";
  if(/<\/script/i.test(js)||/<\/style/i.test(css))throw Error("Unexpected closing tag.");
  const values={CSS:css,JS:js,CSS_HASH:digest(css),JS_HASH:digest(js),NOTICES:html(license),
    PICKUP:trial.display,PICKUP_HASH:trial.hash};
  const template=read("src/index.html");
  for(const key in values)if(template.split("@@"+key+"@@").length!==2)throw Error("Check placeholder "+key);
  const page=template.replace(/@@([A-Z_]+)@@/g,(_,k)=>values[k]);
  if(Buffer.byteLength(page)>512*1024)throw Error("App should fit in 512 KiB");
  return {"core.cjs":node,"THIRD_PARTY.md":third,"index.html":page};
}
module.exports={build,bundle};
if(require.main===module){
  for(const [name,content] of Object.entries(build())){
    if(process.argv.includes("--check")){
      if(read(name)!==content)throw Error("Run npm run build to update "+name);
    }else fs.writeFileSync(path.join(__dirname,name),content);
    console.log(name,Buffer.byteLength(content),"bytes");
  }
}
