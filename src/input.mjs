/* PluralDeck · MIT · Strict, bounded inputs for the browser and Node. */
export const MAX_BYTES=2*1024*1024;
export const LIMIT=Object.freeze({locales:12, keys:32, variables:12, values:5001,
  tests:512, rules:64, groups:50000, work:6_000_000, branches:384, signatures:4096,
  options:80, text:8192, output:8*1024*1024});

export const messages=Object.freeze({
  file:["Choose readable UTF-8 JSON files.","请使用可读取的 UTF-8 JSON 文件。"],
  size:["Keep inputs within 2 MiB each, or 8 MiB for replay fixtures.","每份输入最多 2 MiB，回放用例最多 8 MiB。"],
  json:["Check the JSON syntax and UTF-8 encoding.","请检查 JSON 语法和 UTF-8 编码。"],
  repeated:["This JSON contains a repeated key. Keep one value per key.","JSON 键名重复。每个键只保留一个值。"],
  nested:["The JSON has too many fields or nesting levels.","JSON 字段或嵌套层数过多。"],
  shape:["Use a pluraldeck/1 project with domains and locale messages.","请提供含 domains 和 messages 的 pluraldeck/1 项目。"],
  catalog:["Choose one JSON catalog per locale with a string at every selected JSON Pointer.","请为每种语言提供一份 JSON 词典。每个选中的 JSON 指针都应指向字符串。"],
  keys:["Each locale needs the same 1–32 message keys and nonempty ICU text.","每种语言都要有相同的 1 至 32 个键，每个键提供一段非空 ICU 文案。"],
  locale:["Use distinct locale codes with installed number and plural rules.","请使用不同的语言代码，且当前环境需支持该语言的数字及复数规则。"],
  name:["Use distinct argument names for fixed values, variables and rich-text tags.","固定值、变量和富文本标签需要使用不同的名称。"],
  domain:["Declare 1–12 variables. Use a nonempty list of distinct numbers or strings, or an integer range with from and to.","请声明 1 至 12 个变量。可填写互不重复的数字或字符串，也可用 from 和 to 指定整数范围。"],
  precision:["Use ordinary decimal notation with up to three fractional digits for case values.","用例数值请用普通十进制，最多三位小数。"],
  exclude:["Exclude only nonempty partial states with values from the declared domains.","排除条件必须至少指定一项，且选值必须在对应范围内。"],
  empty:["No valid state remains. Check the exclusions.","没有有效状态，请检查排除条件。"],
  tests:["Each saved case needs exactly one allowed value per variable. Remove duplicates and excluded cases.","每条用例都需要为每个变量指定一个允许值。请移除重复或已排除的用例。"],
  pins:["Pin distinct saved case numbers, starting at 1.","请使用从 1 开始、不重复的已有用例编号来锁定。"],
  syntax:["Check ICU syntax. Each selector needs an other branch.","请检查 ICU 语法，每个选择器都需要 other 分支。"],
  selector:["Declare every selector in domains. Use numbers for plural and selectordinal.","每个选择器都应在 domains 里声明。plural 和 selectordinal 需要数字。"],
  argument:["Declare text arguments in values or domains. Number formatters need numbers.","请在 values 或 domains 里提供参数。数字格式需要数字。"],
  style:["Use plain arguments, numbers, select, plural, selectordinal or rich-text tags. Preformat dates and times.","支持普通参数、数字、select、plural、selectordinal 和富文本标签。日期和时间请预先格式化。"],
  align:["Use the same variable names in both projects. Domain values and exclusions can differ.","请让两份项目使用相同的变量名。取值范围和排除条件可以不同。"],
  compareWork:["The two versions have too many distinct inputs or renders. Compare fewer messages or values.","两个版本合并后的输入组合或渲染次数过多。请减少文案或取值后比较。"],
  plain:["Include at least one select, plural or selectordinal across the selected messages.","所选文案中至少需要一个 select、plural 或 selectordinal。"],
  branches:["Too many message branches. Choose fewer keys or locales.","文案分支过多，请减少键或语言数量。"],
  work:["Too many combinations to check completely. Narrow the value lists or split by screen.","完整检查需要处理的组合过多，请缩小取值范围或按页面拆分。"],
  format:["The formatter could not render these values. Check the numbers, styles and tags.","当前数值无法渲染，请核对数字、格式和标签。"],
  output:["Export exceeds 8 MiB. Use fewer keys or the count summary.","导出内容超过 8 MiB。请减少文案键或使用统计摘要。"],
  mismatch:["Saved fixtures differ from the current texts, inputs or language rules.","已保存用例与当前文案、输入或语言规则不一致。"],
  stale:["Select an existing case and an available change.","请使用当前用例和仍然可用的改法。"],
  internal:["Could not complete a verified plan.","无法完成可验证的方案。"]
});

export class DeckError extends Error{
  constructor(code,context={}){
    super(messages[code][0]);this.code=code;this.context=context;
  }
  local(zh=false){
    const c=this.context,notes=[];
    if(c.side)notes.push(c.side==="before"?(zh?"旧版":"Before"):(zh?"新版":"After"));
    if(c.row)notes.push((zh?"用例 ":"Case ")+c.row);
    if(c.locale)notes.push((zh?"语言 ":"Locale ")+c.locale);
    if(c.key)notes.push((zh?"文案 ":"Message ")+c.key);
    if(c.line)notes.push((zh?"行 ":"Line ")+c.line+(c.column?", "+(zh?"列 ":"column ")+c.column:""));
    if(c.problem)notes.push(c.problem);
    return [messages[this.code][+zh],...notes].join(" · ");
  }
}
export const need=(ok,code="shape",context)=>{if(!ok)throw new DeckError(code,context);};
export const object=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
export const has=(x,k)=>Object.hasOwn(x,k);
export const size=s=>new TextEncoder().encode(s).byteLength;
export const closed=(x,keys)=>object(x)&&Object.keys(x).every(k=>keys.includes(k));
export const sameKeys=(x,keys)=>object(x)&&Object.keys(x).length===keys.length&&keys.every(k=>has(x,k));
const valid=(s,n)=>typeof s==="string"&&s.length<=n&&!/[\uD800-\uDFFF]/u.test(s);
const safe=(s,n=96)=>valid(s,n)&&!!s.trim()&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(s);
const numbers=n=>typeof n==="number"&&Number.isFinite(n)&&!Object.is(n,-0)&&Math.abs(n)<=1e9&&Math.round(n*1000)/1000===n;
export const argName=name=>safe(name)&&!["__proto__","prototype","constructor"].includes(name);
export const scalar=v=>typeof v==="string"?valid(v,256):numbers(v);

// JSON.parse has already recognized the grammar. Scan object keys before
// accepting its last-value-wins result. Escaped spellings count as equal.
export function decode(raw,{precise=true,fixture=false}={}){
  const limit=fixture?LIMIT.output:MAX_BYTES;
  let text,v;
  if(typeof raw==="string"){
    need(raw.length<=limit&&size(raw)<=limit,"size");
    text=raw.replace(/^\uFEFF/,"");
  }else{
    need(raw instanceof Uint8Array&&raw.byteLength<=limit,"size");
    try{text=new TextDecoder("utf-8",{fatal:true}).decode(raw);}
    catch{throw new DeckError("json");}
  }
  try{v=JSON.parse(text);}catch{throw new DeckError("json");}
  let fields=0;
  const stack=[];
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==="{"||c==="["){
      need(stack.length<48,"nested");
      stack.push(c==="{"?new Set():null);
    }else if(c==="}"||c==="]")stack.pop();
    else if(c==='"'){
      const start=i;
      while(text[++i]!=='"')if(text[i]==="\\")i++;
      const end=i+1;
      while(i+1<text.length&&text.charCodeAt(i+1)<=32)i++;
      if(text[i+1]!==":")continue;
      need(++fields<=(fixture?680000:80000)&&end-start<=8192,"nested");
      const key=JSON.parse(text.slice(start,end)),keys=stack.at(-1);
      need(!keys.has(key),"repeated");
      keys.add(key);
    }else if(precise&&(c==="-"||c>="0"&&c<="9")){
      const start=i;
      while(i+1<text.length&&/[0-9eE+.\-]/.test(text[i+1]))i++;
      need(/^-?\d{1,15}(?:\.\d{1,3})?$/.test(text.slice(start,i+1)),"precision");
    }
  }
  return v;
}

function pointer(root,p){
  need(safe(p,180)&&p[0]==="/"&&!/~(?![01])/.test(p),"catalog");
  let x=root;
  for(const raw of p.slice(1).split("/")){
    const k=raw.replaceAll("~1","/").replaceAll("~0","~");
    need((object(x)||Array.isArray(x)&&/^(?:0|[1-9]\d*)$/.test(k))&&has(x,k),"catalog");
    x=x[k];
  }
  need(typeof x==="string","catalog");
  return x;
}

export function attach(project,entries){
  need(object(project)&&!has(project,"messages")&&Array.isArray(project.paths)&&
    project.paths.length>0&&project.paths.length<=LIMIT.keys&&new Set(project.paths).size===project.paths.length&&
    Array.isArray(entries)&&entries.length>0&&entries.length<=LIMIT.locales,"catalog");
  const {paths,...fields}=project;
  const table=new Map();
  for(const [locale,catalog] of entries){
    need(!table.has(locale)&&object(catalog),"catalog");
    table.set(locale,Object.fromEntries(paths.map(p=>[p,pointer(catalog,p)])));
  }
  return {...fields,messages:Object.fromEntries(table)};
}

function expand(list){
  if(object(list)){
    const {from,to}=list;
    need(sameKeys(list,["from","to"])&&[from,to].every(n=>numbers(n)&&Number.isInteger(n))&&
      to>=from&&to-from<LIMIT.values,"domain");
    return Array.from({length:to-from+1},(_,i)=>i+from);
  }
  need(Array.isArray(list)&&list.length&&list.length<=LIMIT.values&&
    list.every(v=>scalar(v)&&typeof v===typeof list[0]&&(typeof v!=="string"||safe(v,96)))&&
    list.length===new Set(list).size,"domain");
  return list.slice();
}

export function validate(project){
  need(closed(project,["format","domains","values","messages","tests","exclude","pins"])&&project.format==="pluraldeck/1");
  const {domains,values={},messages,tests=[],exclude=[],pins=[]}=project;
  need(object(domains)&&object(values),"domain");
  const names=Object.keys(domains);
  need(names.length&&names.length<=LIMIT.variables,"domain");
  need(names.every(argName)&&Object.keys(values).length<=128&&Object.keys(values).every(k=>
    argName(k)&&!has(domains,k)&&scalar(values[k])),"name");
  const lists=names.map(k=>expand(domains[k]));
  const sets=lists.map(a=>new Set(a));
  need(object(messages),"keys");
  const locales=Object.keys(messages);
  need(locales.length&&locales.length<=LIMIT.locales,"locale");
  const first=messages[locales[0]];
  need(object(first),"keys");
  const keys=Object.keys(first);
  need(keys.length&&keys.length<=LIMIT.keys&&keys.every(k=>safe(k,180)),"keys");
  const seen=new Set();
  for(const [i,locale] of locales.entries()){
    const c={locale:i+1};
    need(safe(locale,64),"locale",c);
    let canonical;
    try{
      canonical=Intl.getCanonicalLocales(locale)[0];
      need(Intl.PluralRules.supportedLocalesOf(locale).length&&Intl.NumberFormat.supportedLocalesOf(locale).length,"locale",c);
    }catch{throw new DeckError("locale",c);}
    need(!seen.has(canonical),"locale",c);seen.add(canonical);
    const texts=messages[locale];
    need(sameKeys(texts,keys)&&keys.every(k=>valid(texts[k],LIMIT.text)&&texts[k].trim()),"keys",c);
  }
  need(Array.isArray(exclude)&&exclude.length<=LIMIT.rules,"exclude");
  const rules=exclude.map(rule=>{
    need(closed(rule,names)&&Object.keys(rule).length,"exclude");
    return Object.entries(rule).map(([k,v])=>{
      const i=names.indexOf(k);
      need(!Object.is(v,-0)&&sets[i].has(v),"exclude");
      return [i,v];
    });
  });
  const allowed=v=>!rules.some(r=>r.every(([i,value])=>v[i]===value));
  function rowValues(row,idx){
    const c={row:idx+1};
    need(sameKeys(row,names),"tests",c);
    const v=names.map(k=>row[k]);
    need(v.every((x,i)=>!Object.is(x,-0)&&sets[i].has(x))&&allowed(v),"tests",c);
    return v;
  }
  need(Array.isArray(tests)&&tests.length<=LIMIT.tests,"tests");
  const cases=tests.map(rowValues);
  need(new Set(cases.map(a=>JSON.stringify(a))).size===cases.length,"tests");
  need(Array.isArray(pins)&&pins.length<=tests.length&&new Set(pins).size===pins.length&&
    pins.every(n=>Number.isInteger(n)&&n>=1&&n<=tests.length),"pins");
  return {project,locales,keys,names,lists,values,messages,cases,rules,allowed,rowValues,pins:pins.slice()};
}
