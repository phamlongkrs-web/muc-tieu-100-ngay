const KEY = "muc-tieu-100-ngay-v1";
const money = n => new Intl.NumberFormat("vi-VN",{maximumFractionDigits:0}).format(Number(n)||0)+" đ";
const today = () => new Date().toISOString().slice(0,10);
const parseAmount = v => Number(String(v).replace(/[^\d]/g,"")) || 0;
const defaultData = { goal:null, transactions:[] };
let data = load();
let selectedType = "revenue";

function load(){ try{return {...defaultData,...JSON.parse(localStorage.getItem(KEY)||"{}")}}catch{return structuredClone(defaultData)} }
function save(){localStorage.setItem(KEY,JSON.stringify(data));render()}
function sum(type){return data.transactions.filter(t=>t.type===type).reduce((a,t)=>a+Number(t.amount),0)}
function totals(){
 const revenue=sum("revenue"), expenses=sum("expense"), profit=revenue-expenses;
 const deposits=sum("deposit"), withdrawals=sum("withdrawal");
 const capital=Number(data.goal?.capital||0);
 const balance=capital+profit+deposits-withdrawals;
 const target=Number(data.goal?.target||0);
 return {revenue,expenses,profit,deposits,withdrawals,capital,balance,target,remaining:Math.max(0,target-balance),progress:target>0?Math.min(1,Math.max(0,balance/target)):0};
}
function showTab(id){
 document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===id));
 document.querySelectorAll(".screen").forEach(s=>s.classList.toggle("active",s.id===id));
 if(id==="home"||id==="history")render();
}
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>showTab(b.dataset.tab)));
document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>showTab(b.dataset.go)));
document.querySelectorAll(".type-choice").forEach(b=>b.addEventListener("click",()=>{
 selectedType=b.dataset.type;
 document.querySelectorAll(".type-choice").forEach(x=>x.classList.toggle("selected",x===b));
}));
document.getElementById("dateInput").value=today();
document.getElementById("startDateInput").value=today();

document.getElementById("transactionForm").addEventListener("submit",e=>{
 e.preventDefault();
 const amount=parseAmount(document.getElementById("amountInput").value);
 if(amount<=0){document.getElementById("formMessage").textContent="Vui lòng nhập số tiền lớn hơn 0.";return}
 data.transactions.unshift({id:crypto.randomUUID(),type:selectedType,amount,date:document.getElementById("dateInput").value,note:document.getElementById("noteInput").value.trim()});
 save();e.target.reset();document.getElementById("dateInput").value=today();document.getElementById("formMessage").textContent="Đã lưu giao dịch.";
 selectedType="revenue";document.querySelectorAll(".type-choice").forEach(x=>x.classList.toggle("selected",x.dataset.type==="revenue"));
});

function updatePreview(){
 const target=parseAmount(document.getElementById("goalTargetInput").value);
 const capital=parseAmount(document.getElementById("capitalInput").value);
 const days=Math.max(0,Number(document.getElementById("durationInput").value)||0);
 const remaining=Math.max(0,target-capital);
 document.getElementById("previewRemaining").textContent=money(remaining);
 document.getElementById("previewDaily").textContent=money(days?remaining/days:0);
}
["goalTargetInput","capitalInput","durationInput"].forEach(id=>document.getElementById(id).addEventListener("input",updatePreview));
document.querySelectorAll("[data-target]").forEach(b=>b.addEventListener("click",()=>{
 document.getElementById("goalTargetInput").value=b.dataset.target;updatePreview();
}));
document.getElementById("goalForm").addEventListener("submit",e=>{
 e.preventDefault();
 const target=parseAmount(document.getElementById("goalTargetInput").value);
 const capital=parseAmount(document.getElementById("capitalInput").value);
 const days=Number(document.getElementById("durationInput").value);
 if(target<=0||capital<0||days<1){document.getElementById("goalMessage").textContent="Vui lòng kiểm tra số tiền và thời hạn.";return}
 data.goal={name:document.getElementById("goalNameInput").value.trim()||"Mục tiêu tiết kiệm",target,capital,startDate:document.getElementById("startDateInput").value,durationDays:days};
 save();document.getElementById("goalMessage").textContent="Đã lưu mục tiêu.";
});

function render(){
 const goal=data.goal;
 document.getElementById("goalEmpty").hidden=!!goal;
 document.getElementById("dashboard").hidden=!goal;
 if(goal){
  const t=totals();
  const start=new Date(goal.startDate+"T00:00:00");
  const elapsed=Math.max(0,Math.floor((new Date(today()+"T00:00:00")-start)/86400000));
  document.getElementById("goalName").textContent=goal.name;
  document.getElementById("currentBalance").textContent=money(t.balance);
  document.getElementById("targetAmount").textContent="Mục tiêu "+money(t.target);
  document.getElementById("progressText").textContent=(t.progress*100).toFixed(1).replace(/\.0$/,"")+"%";
  document.getElementById("progressBar").style.width=(t.progress*100)+"%";
  document.getElementById("remainingAmount").textContent=money(t.remaining);
  document.getElementById("initialCapital").textContent=money(t.capital);
  document.getElementById("totalProfit").textContent=money(t.profit);
  document.getElementById("totalRevenue").textContent=money(t.revenue);
  document.getElementById("totalExpenses").textContent=money(t.expenses);
  document.getElementById("totalDeposits").textContent=money(t.deposits);
  document.getElementById("totalWithdrawals").textContent=money(t.withdrawals);
  document.getElementById("dailyNeeded").textContent=money(t.remaining/Math.max(1,goal.durationDays));
  document.getElementById("durationLabel").textContent=goal.durationDays+" ngày";
  document.getElementById("elapsedDays").textContent=Math.min(elapsed,goal.durationDays)+" / "+goal.durationDays+" ngày";
 }
 const list=document.getElementById("historyList");
 if(!data.transactions.length){list.innerHTML='<div class="empty-history">Chưa có giao dịch nào.</div>';return}
 const labels={revenue:"Doanh thu",expense:"Chi phí",deposit:"Nạp tiền",withdrawal:"Rút tiền"};
 const signs={revenue:"+",expense:"−",deposit:"+",withdrawal:"−"};
 list.innerHTML=data.transactions.map(t=>`<div class="history-item">
  <div class="tx-icon ${t.type}">${({revenue:"+",expense:"−",deposit:"↓",withdrawal:"↑"})[t.type]}</div>
  <div class="tx-main"><strong>${labels[t.type]}</strong><small>${escapeHtml(t.date)}${t.note?" · "+escapeHtml(t.note):""}</small></div>
  <div class="tx-amount ${t.type==="revenue"||t.type==="deposit"?"positive":"negative"}">${signs[t.type]}${money(t.amount)}</div>
  <button class="delete-btn" data-delete="${t.id}" aria-label="Xóa giao dịch">×</button>
 </div>`).join("");
 list.querySelectorAll("[data-delete]").forEach(b=>b.addEventListener("click",()=>{
  if(confirm("Bạn muốn xóa giao dịch này?")){data.transactions=data.transactions.filter(t=>t.id!==b.dataset.delete);save()}
 }));
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
document.getElementById("exportBtn").addEventListener("click",()=>{
 const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});
 const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="sao-luu-muc-tieu-100-ngay.json";a.click();URL.revokeObjectURL(url);
});
document.getElementById("importInput").addEventListener("change",async e=>{
 const file=e.target.files[0];if(!file)return;
 try{const imported=JSON.parse(await file.text());if(!Array.isArray(imported.transactions))throw Error();data={...defaultData,...imported};save();alert("Đã nhập bản sao lưu.");}
 catch{alert("File sao lưu không hợp lệ.");}e.target.value="";
});
render();updatePreview();

let deferredPrompt;
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredPrompt=e;const btn=document.getElementById("installBtn");btn.hidden=false;btn.onclick=async()=>{deferredPrompt.prompt();deferredPrompt=null;btn.hidden=true}});
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
