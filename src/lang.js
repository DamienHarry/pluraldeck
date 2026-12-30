let zh=!/(?:#|-)en$/.test(location.hash)&&(/(?:#|-)zh$/.test(location.hash)||/^zh/i.test(navigator.language));
const t=(en,cn)=>zh?cn:en;
const fmt=n=>n.toLocaleString(zh?"zh-CN":"en-US");
const num=n=>String(n).padStart(2,"0");
const modeLabel=k=>({
  saved:t("Saved","已有用例"),append:t("Keep all","全部保留"),compact:t("Compact","精简")
}[k]);
const stateLabel=k=>({
  all:t("All","全部"),covered:t("Reached","已覆盖"),missing:t("Missed","遗漏"),outside:t("Out of scope","范围外")
}[k]);
const languageName=locale=>{
  try{return new Intl.DisplayNames([zh?"zh-CN":"en"],{type:"language"}).of(locale)||locale;}
  catch{return locale;}
};
const sampleLabel=k=>({
  locker:t("Library pickup","图书馆取书"),scope:t("Narrower scope","缩小范围"),
  prints:t("Photo prints","照片冲印"),invites:t("Guest list","活动签到")
}[k]||t("Your project","本地项目"));
const outsideTitle=reason=>({
  domain:t("No matching value","没有对应取值"),parent:t("Parent condition","上层条件冲突"),
  excluded:t("Excluded state","已被条件排除")
}[reason]);
const outsideHint=reason=>({
  domain:t("No declared value selects this option in this locale. A required fallback can still be worth keeping.",
    "在该语言中，声明的取值都不会选中此项。即使触发不了，也应保留语法要求的兜底分支。"),
  parent:t("At least one value selects this option on its own. None can satisfy every enclosing selector at the same time.",
    "单独看有取值能选中此项，但没有取值能同时满足嵌套的上层条件。"),
  excluded:t("The branch is possible before the exclusions. Every state that would reach it is excluded.",
    "未应用排除条件时可达，但所有能触发该分支的状态都被排除了。")
}[reason]);
const planRange=p=>p.minimal?fmt(p.rows.length):fmt(p.lower)+"–"+fmt(p.rows.length);
const stateCount=(n,en,cn)=>zh?fmt(n)+cn:fmt(n)+" "+en+(String(n)==="1"?"":"s");
