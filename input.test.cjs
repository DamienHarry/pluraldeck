"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const pd = require("./core.cjs");
const bad = (code, fn) => assert.throws(fn, err=>err instanceof pd.DeckError && err.code === code);
const line = "{n, plural, one {A} other {B}}";
const project = (text=line) => ({format:"pluraldeck/1", domains:{n:[0,1,2]}, messages:{en:{example:text}}});
const parse = (text,fields) => pd.audit({...project(text),...fields});

test("strict UTF-8 with optional BOM and escaped literal braces", () => {
  const json = '\uFEFF{"t":"\\u1234 [] {} , [] \\\" } { x\\\\","n":2}';
  assert.deepEqual(pd.decode(json),pd.decode(Buffer.from(json)));
  for(const badData of [Buffer.from([192,255]), "NaN", "[1,]", "{"]) {
    bad("json",()=>pd.decode(badData));
  }
  bad("size",()=>pd.decode(Buffer.alloc(pd.MAX_BYTES+1)));
  bad("size",()=>pd.decode('"'+ "中".repeat(800000)+'"'));
  bad("size",()=>pd.decode(Buffer.alloc(pd.LIMIT.output+1),{fixture:true}));
});

test("ambiguously repeated keys include escaped names, nested arrays and spaced colons", () => {
  for(const s of ['{"a":1,"a":2}','{"a":{"x":"x", "x" : 4}}',
    '[{"n":1,"\\u006e"\n:2}]','{"__proto__":1,"__proto__":2}'])bad("repeated",()=>pd.decode(s));
  assert.deepEqual(pd.decode('[{"a":1},{"a":"[{}]"}]'),[{a:1},{a:"[{}]"}]);
  bad("nested",()=>pd.decode("[".repeat(49)+"]".repeat(49)));
  bad("nested",()=>pd.decode('{"'+"a".repeat(8192)+'":1}'));
});

test("decimal precision survives the JSON parse boundary", () => {
  assert.deepEqual(pd.decode("[0,1.001,-0.001,2.655]"), [0,1.001,-0.001,2.655]);
  for(const s of ["1e2","-1.0001","1.0000000000000000001","99999999999999999999"])bad("precision",()=>pd.decode(s));
  assert.equal(pd.decode('{"other":2e4}',{precise:false}).other,20000);
  const m=parse(line,{domains:{n:[1,1.001,2.22,-2.22]}});
  assert.equal(m.branches[0].states,1n);
});

test("project, key sets and language support are checked before formatting", () => {
  for(const p of [null,[],{}, {...project(),unexpected:true},{...project(),format:"pluraldeck/0"}])
    bad("shape",()=>pd.audit(p));
  for(const messages of [{en:{k:line},pl:{h:line}}, {en:{wrong:42}}, {en:{k:"\uD800"}},
    {en:{}}, {en:{k:line.repeat(300)}}, {en:{k:"\t"}}])bad("keys",()=>parse(line,{messages}));
  for(const messages of [{},{"en_\n":{k:line}},{"en-GB":{k:line},"EN-gb":{k:line}},{zz:{k:line}}])
    bad("locale",()=>parse(line,{messages}));
  bad("plain",()=>parse("Hi {n}"));
  bad("name",()=>parse(line,{values:{n:1}}));
  bad("name",()=>parse(line,{values:{constructor:"name"}}));
  bad("name",()=>parse("<n>"+line+"</n>"));
});

test("closed domains reject mixtures, duplicates, long ranges and lossy numbers", () => {
  for(const n of [[], [1,1], [0,-0], [NaN], [Infinity], [-1.0001], [1e10],
    ["a",""], ["a","\n"], ["a",3], ["\u202eabc"], [{a:1}], [true], null,
    {from:0,to:5001}, {from:1,to:0}, {from:0,to:1.1}, {from:0,to:1,step:0}])
    bad("domain",()=>parse(line,{domains:{n}}));
  bad("domain",()=>parse(line,{domains:{}}));
  bad("selector",()=>parse(line,{domains:{n:["1","2"]}}));
  bad("selector",()=>parse(line,{domains:{x:[1]},values:{n:2}}));
});

test("exclusions, duplicates, pins and case numbers are validated together", () => {
  for(const exclude of [[{}],[{other:0}],[{n:7}],["n"],null])bad("exclude",()=>parse(line,{exclude}));
  bad("empty",()=>parse(line,{exclude:[{n:1},{n:2},{n:0}]}));
  for(const tests of [[null],[{}],[{n:1,k:1}],[{n:5}],[{n:"1"}],[{n:1},{n:1}],[{n:2}],null])
    bad("tests",()=>parse(line,{tests,exclude:[{n:2}]}));
  for(const pins of [null,[0],[2],[1,1],[0.5],["1"]])bad("pins",()=>parse(line,{tests:[{n:1}],pins}));
  assert.throws(()=>parse(line,{tests:[{n:1},{n:7}]}),e=>e.context.row===2 && e.local(true).includes("用例 2"));
});

test("ICU diagnostics give ordinals and locations without echoing catalog strings", () => {
  for(const [raw,problem] of [["{n, plural, one {private}}","MISSING_OTHER_CLAUSE"],
    ["private\n{{n, plural, other {private}}","MALFORMED_ARGUMENT"]]){
    assert.throws(()=>parse(raw),e=>e.code==="syntax" && e.context.line>=1 && e.context.column>=1 &&
      e.context.problem===problem && e.local().includes("Locale 1") && !e.local().includes("private"));
  }
  for(const text of ["{n, plural, one {A} one {B} other {X}}","<b>"+line,"{n, select, x {X}}","{n,\n"])
    bad("syntax",()=>parse(text));
  for(const text of ["{n, number, currency}","{n, number, custom}","{n, date}","{n, time}"])
    bad("style",()=>parse(line+text));
  bad("argument",()=>parse(line+" {amount, number}",{values:{amount:"0"}}));
  bad("argument",()=>parse(line+" {unknown}"));
});

test("unicode locations use string slice offsets and one-based line information", () => {
  const message="📚 柜台\n    "+line;
  const m=parse(message);
  assert.equal(m.branches[0].line,2);
  assert.equal(m.branches[0].column,21);
  assert.equal(message.slice(m.branches[1].start,m.branches[1].end),"{B}");
  assert.equal(pd.render(m,[2])[0].text,"📚 柜台\n    B");
});

test("negative exact values, quoting, rich tags and currency skeletons match FormatJS", () => {
  const m=parse("{n, plural, =-1 {one less} one {l''heure} other {<b>'#' #</b>}} {n, number, ::currency/EUR}",
    {domains:{n:[-1,1,1.25]}});
  assert.equal(pd.render(m,[-1])[0].text,"one less -€1.00");
  assert.equal(pd.render(m,[1])[0].text,"l'heure €1.00");
  assert.equal(pd.render(m,[1.25])[0].text,"# 1.25 €1.25");
});

test("selector labels colliding with object names only match own ICU options", () => {
  const n = ["constructor","__proto__","toString","missing"];
  const m = parse("{n, select, __proto__ {A} constructor {B} toString {C} other {D}}",{domains:{n}});
  assert.deepEqual(n.map(v=>pd.render(m,[v])[0].text), ["B","A","C","D"]);
  assert.equal(Object.prototype.polluted,undefined);
});

test("RFC 6901 paths preserve flat keys, slashes, tildes and array positions", () => {
  const recipe={format:"pluraldeck/1",domains:{n:[1,2]},paths:["/a.b/x~1z/0/~0code"]};
  const dict={"a.b":{"x/z":[{"~code":line}]}};
  const p=pd.attach(recipe,[["en",dict]]);
  assert.deepEqual(p.messages.en,{[recipe.paths[0]]:line});
  assert.equal(pd.audit(p).active.length,2);
  const attach=paths=>pd.attach({...recipe,paths},[["en",dict]]);
  for(const paths of [
    [],["a.b"],["/a.b/x~1z"],["/a.b/x~1z/01/~0code"],["/a.b/x~1z/0/~2code"],
    ["/a.b/x~1z/length"],["/constructor"],["/__proto__"],[...recipe.paths,...recipe.paths]
  ])bad("catalog",()=>attach(paths));
  bad("catalog",()=>pd.attach(recipe,[["en",dict],["en",dict]]));
  bad("catalog",()=>pd.attach({...recipe,messages:{}},[["en",dict]]));
});

test("nested and repeated selectors are counted per occurrence, including identical text", () => {
  const m=parse("{n, plural, one {{n, plural, =1 {X} other {X}}} other {X}}"+line);
  assert.equal(m.branches.length,6);
  assert.equal(m.active.length,5);
  assert.equal(m.branches[2].reason,"parent");
  assert.deepEqual(pd.render(m,[1])[0].branches,[1,2,5]);
  assert.deepEqual(pd.render(m,[2])[0].branches,[4,6]);
  assert.equal(m.plans.compact.lower,2);
});

test("combinatorial limits never return an estimate for reachability", () => {
  const product=n=>{
    const domains={};
    let source="";
    for(let i=0;i<12;i++){
      domains["v"+i]=Array.from({length:n},(_,j)=>"x"+j);
      source+="{v"+i+", select, x0 {a} x1 {b} other {c}}";
    }
    return parse(source,{domains});
  };
  bad("work",()=>product(3));
  const m=product(2);
  assert.equal(m.products,4096);
  assert.equal(m.signatures.size,4096);
  assert.equal(m.active.length,24);
  const many="{n, select, "+Array.from({length:80},(_,i)=>"v"+i+" {x}").join(" ")+" other {Y}}";
  bad("branches",()=>parse(many));
  bad("branches",()=>parse(line.repeat(193)));
  bad("branches",()=>parse("<b>".repeat(25)+line+"</b>".repeat(25)));
});

test("the signature limit is separate from the product limit", () => {
  let s="";
  const domains={};
  for(let i=0;i<8;i++){
    const x="v"+i;
    domains[x]=["a","b","c"];
    s+="{"+x+", select, a {A} b {B} other {C}}";
  }
  bad("work",()=>parse(s,{domains}));
});

test("large plans can be inspected without exporting an invalid project", () => {
  const q = parse("{n, plural, =512 {End} other {Middle}}",{
    domains:{n:{from:0,to:512}},tests:Array.from({length:512},(_,n)=>({n}))
  });
  assert.equal(q.plans.append.rows.length,513);
  bad("tests",()=>pd.apply(q,"append"));
  bad("tests",()=>pd.fixtures(q,"append"));
  assert.equal(pd.apply(q,"compact").tests.length,2);
  assert.equal(pd.summary(q).plans.append.added,1);
});

test("bounded previews catch repeated arguments expanding into too much text", () => {
  const m=parse(line+"{x}".repeat(1300), {values:{x:"x".repeat(256)},tests:[{n:0}]});
  bad("output",()=>pd.dryRun(m,"saved"));
  bad("output",()=>pd.fixtures(m));
});

test("JSON exports enforce UTF-8 sizes after indentation with compact fallback", () => {
  const obj={format:"pluraldeck/1",row:Array(320000).fill(1)};
  const encoded=pd.encode(obj);
  assert.ok(encoded.length<pd.MAX_BYTES && !encoded.startsWith("{\n"));
  bad("size",()=>pd.encode({format:"pluraldeck/1",v:"中".repeat(710000)}));
  bad("output",()=>pd.encode({v:"x".repeat(pd.LIMIT.output)}));
  bad("shape",()=>pd.output(parse(),"bad"));
});
