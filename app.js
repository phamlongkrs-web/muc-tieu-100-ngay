
/* =========================================
   MUC TIEU 100 NGAY - SUPABASE VERSION
========================================= */

// 1. THAY HAI GIA TRI NAY BANG THONG TIN SUPABASE
const SUPABASE_URL = "https://cgzsqwwygjsiqnkkkccg.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_CyybFJh8Y8bFnXRBmSZyvA_0RvmXP8-";

// 2. KHOI TAO SUPABASE
const sb = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

// 3. CAC BIEN DU LIEU
const money = n =>
  new Intl.NumberFormat("vi-VN", {
    maximumFractionDigits: 0
  }).format(Number(n) || 0) + " đ";

const today = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const parseAmount = v =>
  Number(String(v).replace(/[^\d]/g, "")) || 0;

const defaultData = {
  goal: null,
  transactions: []
};

let data = {
  goal: null,
  transactions: []
};

let cloudGoalId = null;
let currentUser = null;
let selectedType = "revenue";
let authMode = "login";
let busy = false;
let realtimeChannel = null;
let realtimeRefreshTimer = null;
// =========================================
// 4. CAC HAM GIAO DIEN
// =========================================

function showAuth() {
  document.getElementById("authScreen").hidden = false;
  document.getElementById("appShell").hidden = true;
}

function showApp() {
  document.getElementById("authScreen").hidden = true;
  document.getElementById("appShell").hidden = false;

  document.getElementById("accountEmail").textContent =
    currentUser?.email || "";
}

function setAuthMessage(message, isError = false) {
  const el = document.getElementById("authMessage");
  el.textContent = message;
  el.style.color = isError ? "#d94b4b" : "";
}

function setAuthMode(mode) {
  authMode = mode;

  document.getElementById("loginTab")
    .classList.toggle("active", mode === "login");

  document.getElementById("registerTab")
    .classList.toggle("active", mode === "register");

  document.getElementById("authSubmit").textContent =
    mode === "login" ? "Đăng nhập" : "Tạo tài khoản";

  document.getElementById("authPassword").autocomplete =
    mode === "login" ? "current-password" : "new-password";

  setAuthMessage("");
}

// =========================================
// 5. DANG KY VA DANG NHAP
// =========================================

document.getElementById("loginTab").addEventListener("click", () => {
  setAuthMode("login");
});

document.getElementById("registerTab").addEventListener("click", () => {
  setAuthMode("register");
});

document.getElementById("authForm").addEventListener("submit", async e => {
  e.preventDefault();

  if (busy) return;

  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;

  if (!email || password.length < 6) {
    setAuthMessage("Vui lòng nhập email và mật khẩu tối thiểu 6 ký tự.", true);
    return;
  }

  busy = true;

  const button = document.getElementById("authSubmit");
  button.disabled = true;
  button.textContent = "Đang xử lý...";

  try {
    if (authMode === "register") {
      const { data: result, error } = await sb.auth.signUp({
        email,
        password
      });

      if (error) throw error;

      if (result.session) {
        await enterApp(result.session.user);
      } else {
        setAuthMessage(
          "Đăng ký thành công! Hãy kiểm tra email để xác nhận tài khoản trước khi đăng nhập."
        );
        setAuthMode("login");
      }
    } else {
      const { data: result, error } =
        await sb.auth.signInWithPassword({
          email,
          password
        });

      if (error) throw error;

      await enterApp(result.user);
    }
  } catch (error) {
    setAuthMessage(
      error.message || "Có lỗi xảy ra. Vui lòng thử lại.",
      true
    );
  } finally {
    busy = false;
    button.disabled = false;
    button.textContent =
      authMode === "login" ? "Đăng nhập" : "Tạo tài khoản";
  }
});

// =========================================
// 6. TAI DU LIEU TU SUPABASE
// =========================================

async function enterApp(user) {
  currentUser = user;
  showApp();

  try {
    await loadCloudData();
startRealtimeSync();
    document.getElementById("dateInput").value = today();
    document.getElementById("startDateInput").value =
      data.goal?.startDate || today();

    render();
    updatePreview();
  } catch (error) {
    await sb.auth.signOut();
    currentUser = null;
    showAuth();

    throw new Error(
      "Không tải được dữ liệu. Kiểm tra bảng Supabase và quyền truy cập: " +
      error.message
    );
  }
}

async function loadCloudData() {
  const userId = currentUser.id;

  // Lay muc tieu cua tai khoan
  const { data: goals, error: goalError } = await sb
    .from("goals")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1);

  if (goalError) throw goalError;

  const cloudGoal = goals?.[0] || null;

  cloudGoalId = cloudGoal?.id || null;

  data.goal = cloudGoal
    ? {
        name: cloudGoal.name,
        target: Number(cloudGoal.target_amount),
        capital: Number(cloudGoal.initial_capital),
        startDate: cloudGoal.start_date,
        durationDays: Number(cloudGoal.duration_days)
      }
    : null;

  // Lay giao dich cua tai khoan
  const { data: transactions, error: txError } = await sb
    .from("transactions")
    .select("*")
    .eq("user_id", userId)
    .order("transaction_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (txError) throw txError;

  data.transactions = (transactions || []).map(t => ({
    id: t.id,
    type: t.type,
    amount: Number(t.amount),
    date: t.transaction_date,
    note: t.note || ""
  }));
}

// =========================================
// =========================================
// REALTIME - TU DONG DONG BO
// =========================================

function stopRealtimeSync() {
  if (realtimeChannel) {
    sb.removeChannel(realtimeChannel);
    realtimeChannel = null;
  }

  clearTimeout(realtimeRefreshTimer);
}

function startRealtimeSync() {
  stopRealtimeSync();

  if (!currentUser) return;

  const userId = currentUser.id;

  realtimeChannel = sb
    .channel("sync-" + userId)

    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "goals"
      },
      () => scheduleCloudRefresh(userId)
    )

    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "transactions"
      },
      () => scheduleCloudRefresh(userId)
    )

    .subscribe(status => {
      if (status === "CHANNEL_ERROR") {
        console.error("Lỗi kết nối Realtime");
      }
    });
}

function scheduleCloudRefresh(userId) {
  clearTimeout(realtimeRefreshTimer);

  realtimeRefreshTimer = setTimeout(async () => {
    if (!currentUser || currentUser.id !== userId) return;

    try {
      await loadCloudData();
      render();
    } catch (error) {
      console.error("Không thể đồng bộ:", error);
    }
  }, 500);
}
// 7. DANG XUAT
// =========================================

document.getElementById("logoutBtn").addEventListener("click", async () => {
   stopRealtimeSync();
  if (!confirm("Bạn muốn đăng xuất khỏi tài khoản?")) return;

  const { error } = await sb.auth.signOut();

  if (error) {
    alert("Không thể đăng xuất: " + error.message);
    return;
  }

  currentUser = null;
  cloudGoalId = null;
  data = { ...defaultData };
  showAuth();
});

// =========================================
// 8. TINH TOAN TAI CHINH
// =========================================

function sum(type) {
  return data.transactions
    .filter(t => t.type === type)
    .reduce((a, t) => a + Number(t.amount), 0);
}

function totals() {
  const revenue = sum("revenue");
  const expenses = sum("expense");
  const profit = revenue - expenses;

  const deposits = sum("deposit");
  const withdrawals = sum("withdrawal");

  const capital = Number(data.goal?.capital || 0);
  const balance = capital + profit + deposits - withdrawals;

  const target = Number(data.goal?.target || 0);

  return {
    revenue,
    expenses,
    profit,
    deposits,
    withdrawals,
    capital,
    balance,
    target,
    remaining: Math.max(0, target - balance),
    progress: target > 0
      ? Math.min(1, Math.max(0, balance / target))
      : 0
  };
}

// =========================================
// 9. DIEU HUONG
// =========================================

function showTab(id) {
  document.querySelectorAll(".tab").forEach(b => {
    b.classList.toggle("active", b.dataset.tab === id);
  });

  document.querySelectorAll(".screen").forEach(s => {
    s.classList.toggle("active", s.id === id);
  });

  if (id === "home" || id === "history") render();
}

document.querySelectorAll(".tab").forEach(b => {
  b.addEventListener("click", () => showTab(b.dataset.tab));
});

document.querySelectorAll("[data-go]").forEach(b => {
  b.addEventListener("click", () => showTab(b.dataset.go));
});

document.querySelectorAll(".type-choice").forEach(b => {
  b.addEventListener("click", () => {
    selectedType = b.dataset.type;

    document.querySelectorAll(".type-choice").forEach(x => {
      x.classList.toggle("selected", x === b);
    });
  });
});

// =========================================
// 10. LUU GIAO DICH LEN SUPABASE
// =========================================

document.getElementById("dateInput").value = today();
document.getElementById("startDateInput").value = today();

document.getElementById("transactionForm")
  .addEventListener("submit", async e => {
    e.preventDefault();

    if (busy) return;

    const amount = parseAmount(
      document.getElementById("amountInput").value
    );

    if (amount <= 0) {
      document.getElementById("formMessage").textContent =
        "Vui lòng nhập số tiền lớn hơn 0.";
      return;
    }

    busy = true;

    const button = e.target.querySelector('button[type="submit"]');
    button.disabled = true;
    button.textContent = "Đang lưu...";

    try {
      const transaction = {
        user_id: currentUser.id,
        goal_id: cloudGoalId,
        type: selectedType,
        amount,
        transaction_date: document.getElementById("dateInput").value,
        note: document.getElementById("noteInput").value.trim()
      };

      const { data: saved, error } = await sb
        .from("transactions")
        .insert(transaction)
        .select()
        .single();

      if (error) throw error;

      data.transactions.unshift({
        id: saved.id,
        type: saved.type,
        amount: Number(saved.amount),
        date: saved.transaction_date,
        note: saved.note || ""
      });

      render();

      e.target.reset();
      document.getElementById("dateInput").value = today();

      document.getElementById("formMessage").textContent =
        "Đã lưu và đồng bộ giao dịch.";

      selectedType = "revenue";

      document.querySelectorAll(".type-choice").forEach(x => {
        x.classList.toggle("selected", x.dataset.type === "revenue");
      });
    } catch (error) {
      document.getElementById("formMessage").textContent =
        "Không lưu được: " + error.message;
    } finally {
      busy = false;
      button.disabled = false;
      button.textContent = "Lưu giao dịch";
    }
  });

// =========================================
// 11. LUU MUC TIEU LEN SUPABASE
// =========================================

function updatePreview() {
  const target = parseAmount(
    document.getElementById("goalTargetInput").value
  );

  const capital = parseAmount(
    document.getElementById("capitalInput").value
  );

  const days = Math.max(
    0,
    Number(document.getElementById("durationInput").value) || 0
  );

  const remaining = Math.max(0, target - capital);

  document.getElementById("previewRemaining").textContent =
    money(remaining);

  document.getElementById("previewDaily").textContent =
    money(days ? remaining / days : 0);
}

[
  "goalTargetInput",
  "capitalInput",
  "durationInput"
].forEach(id => {
  document.getElementById(id).addEventListener("input", updatePreview);
});

document.querySelectorAll("[data-target]").forEach(b => {
  b.addEventListener("click", () => {
    document.getElementById("goalTargetInput").value = b.dataset.target;
    updatePreview();
  });
});

document.getElementById("goalForm")
  .addEventListener("submit", async e => {
    e.preventDefault();

    if (busy) return;

    const target = parseAmount(
      document.getElementById("goalTargetInput").value
    );

    const capital = parseAmount(
      document.getElementById("capitalInput").value
    );

    const days = Number(
      document.getElementById("durationInput").value
    );

    if (target <= 0 || capital < 0 || days < 1 || days > 3650) {
      document.getElementById("goalMessage").textContent =
        "Vui lòng kiểm tra số tiền và thời hạn.";
      return;
    }

    busy = true;

    const button = e.target.querySelector('button[type="submit"]');
    button.disabled = true;
    button.textContent = "Đang lưu...";

    try {
      const goal = {
        user_id: currentUser.id,
        name:
          document.getElementById("goalNameInput").value.trim() ||
          "Mục tiêu tiết kiệm",
        target_amount: target,
        initial_capital: capital,
        start_date: document.getElementById("startDateInput").value,
        duration_days: days
      };

      let result;

      if (cloudGoalId) {
        result = await sb
          .from("goals")
          .update(goal)
          .eq("id", cloudGoalId)
          .eq("user_id", currentUser.id)
          .select()
          .single();
      } else {
        result = await sb
          .from("goals")
          .insert(goal)
          .select()
          .single();
      }

      if (result.error) throw result.error;

      cloudGoalId = result.data.id;

      data.goal = {
        name: result.data.name,
        target: Number(result.data.target_amount),
        capital: Number(result.data.initial_capital),
        startDate: result.data.start_date,
        durationDays: Number(result.data.duration_days)
      };

      document.getElementById("goalMessage").textContent =
        "Đã lưu và đồng bộ mục tiêu.";

      render();
    } catch (error) {
      document.getElementById("goalMessage").textContent =
        "Không lưu được: " + error.message;
    } finally {
      busy = false;
      button.disabled = false;
      button.textContent = "Lưu mục tiêu";
    }
  });

// =========================================
// 12. HIEN THI DU LIEU
// =========================================

function render() const deleteBtn = document.getElementById("deleteGoalBtn");
if (deleteBtn) deleteBtn.hidden = !data.goal; {
  const goal = data.goal;

  document.getElementById("goalEmpty").hidden = !!goal;
  document.getElementById("dashboard").hidden = !goal;

  if (goal) {
    const t = totals();

    const start = new Date(goal.startDate + "T00:00:00");
    const elapsed = Math.max(
      0,
      Math.floor(
        (new Date(today() + "T00:00:00") - start) / 86400000
      )
    );

    document.getElementById("goalName").textContent = goal.name;
    document.getElementById("currentBalance").textContent = money(t.balance);
    document.getElementById("targetAmount").textContent =
      "Mục tiêu " + money(t.target);

    document.getElementById("progressText").textContent =
      (t.progress * 100).toFixed(1).replace(/\.0$/, "") + "%";

    document.getElementById("progressBar").style.width =
      (t.progress * 100) + "%";

    document.getElementById("remainingAmount").textContent =
      money(t.remaining);

    document.getElementById("initialCapital").textContent = money(t.capital);
    document.getElementById("totalProfit").textContent = money(t.profit);
    document.getElementById("totalRevenue").textContent = money(t.revenue);
    document.getElementById("totalExpenses").textContent = money(t.expenses);
    document.getElementById("totalDeposits").textContent = money(t.deposits);
    document.getElementById("totalWithdrawals").textContent = money(t.withdrawals);

    document.getElementById("dailyNeeded").textContent =
      money(t.remaining / Math.max(1, goal.durationDays));

    document.getElementById("durationLabel").textContent =
      goal.durationDays + " ngày";

    document.getElementById("elapsedDays").textContent =
      Math.min(elapsed, goal.durationDays) + " / " +
      goal.durationDays + " ngày";

    // Hien thi lai thong tin muc tieu trong form
    document.getElementById("goalNameInput").value = goal.name;
    document.getElementById("goalTargetInput").value = goal.target;
    document.getElementById("capitalInput").value = goal.capital;
    document.getElementById("startDateInput").value = goal.startDate;
    document.getElementById("durationInput").value = goal.durationDays;

    updatePreview();
  }// =====================================
// XOA MUC TIEU VA TOAN BO GIAO DICH
// =====================================

document.getElementById("deleteGoalBtn").addEventListener("click", async () => {
  if (!currentUser || !cloudGoalId) {
    alert("Không tìm thấy mục tiêu cần xóa.");
    return;
  }

  const confirmed = confirm(
    "Bạn có chắc chắn muốn xóa mục tiêu này và TOÀN BỘ giao dịch liên quan không? Hành động này không thể hoàn tác."
  );

  if (!confirmed) return;

  const secondConfirm = confirm(
    "XÁC NHẬN LẦN CUỐI: Xóa toàn bộ mục tiêu và lịch sử giao dịch?"
  );

  if (!secondConfirm) return;

  const button = document.getElementById("deleteGoalBtn");
  button.disabled = true;

  try {
    const { error } = await sb
      .from("goals")
      .delete()
      .eq("id", cloudGoalId)
      .eq("user_id", currentUser.id);

    if (error) throw error;

    data.goal = null;
    data.transactions = [];
    cloudGoalId = null;

    await loadCloudData();
    render();

    document.getElementById("goalMessage").textContent =
      "Đã xóa mục tiêu và toàn bộ giao dịch.";

    alert("Đã xóa mục tiêu thành công!");
  } catch (error) {
    console.error(error);
    alert("Không thể xóa mục tiêu: " + error.message);
  } finally {
    button.disabled = false;
  }
});

  const list = document.getElementById("historyList");

  if (!data.transactions.length) {
    list.innerHTML =
      '<div class="empty-history">Chưa có giao dịch nào.</div>';
    return;
  }

  const labels = {
    revenue: "Doanh thu",
    expense: "Chi phí",
    deposit: "Nạp tiền",
    withdrawal: "Rút tiền"
  };

  const signs = {
    revenue: "+",
    expense: "−",
    deposit: "+",
    withdrawal: "−"
  };

  list.innerHTML = data.transactions.map(t => `
    <div class="history-item">
      <div class="tx-icon ${t.type}">
        ${{ revenue: "+", expense: "−", deposit: "↓", withdrawal: "↑" }[t.type]}
      </div>
      <div class="tx-main">
        <strong>${labels[t.type]}</strong>
        <small>${escapeHtml(t.date)}${t.note ? " · " + escapeHtml(t.note) : ""}</small>
      </div>
      <div class="tx-amount ${
        t.type === "revenue" || t.type === "deposit"
          ? "positive"
          : "negative"
      }">${signs[t.type]}${money(t.amount)}</div>
      <button class="delete-btn" data-delete="${t.id}" aria-label="Xóa giao dịch">×</button>
    </div>
  `).join("");

  list.querySelectorAll("[data-delete]").forEach(b => {
    b.addEventListener("click", async () => {
      if (!confirm("Bạn muốn xóa giao dịch này?")) return;

      const { error } = await sb
        .from("transactions")
        .delete()
        .eq("id", b.dataset.delete)
        .eq("user_id", currentUser.id);

      if (error) {
        alert("Không xóa được giao dịch: " + error.message);
        return;
      }

      data.transactions = data.transactions.filter(
        t => t.id !== b.dataset.delete
      );

      render();
    });
  });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

// =========================================
// 13. XUAT BAN SAO LUU
// =========================================

document.getElementById("exportBtn").addEventListener("click", () => {
  const blob = new Blob(
    [JSON.stringify(data, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");

  a.href = url;
  a.download = "sao-luu-muc-tieu-100-ngay.json";
  a.click();

  URL.revokeObjectURL(url);
});

// =========================================
// 14. NHAP BAN SAO LUU LEN CLOUD
// =========================================

document.getElementById("importInput")
  .addEventListener("change", async e => {
    const file = e.target.files[0];
    if (!file) return;

    try {
      const imported = JSON.parse(await file.text());

      if (
        !imported ||
        !Array.isArray(imported.transactions) ||
        (imported.goal !== null &&
          imported.goal !== undefined &&
          typeof imported.goal !== "object")
      ) {
        throw new Error("File sao lưu không hợp lệ.");
      }

      if (
        !confirm(
          "Nhập bản sao lưu sẽ thay thế toàn bộ mục tiêu và giao dịch hiện tại trên tài khoản. Bạn có chắc chắn?"
        )
      ) return;

      // Xoa giao dich cu cua tai khoan
      const { error: deleteTxError } = await sb
        .from("transactions")
        .delete()
        .eq("user_id", currentUser.id);

      if (deleteTxError) throw deleteTxError;

      // Xoa muc tieu cu sau khi xoa giao dich
      const { error: deleteGoalError } = await sb
        .from("goals")
        .delete()
        .eq("user_id", currentUser.id);

      if (deleteGoalError) throw deleteGoalError;

      cloudGoalId = null;
      data = { ...defaultData };

      // Tao lai muc tieu
      if (imported.goal) {
        const g = imported.goal;

        const { data: savedGoal, error } = await sb
          .from("goals")
          .insert({
            user_id: currentUser.id,
            name: g.name || "Mục tiêu tiết kiệm",
            target_amount: Number(g.target) || 0,
            initial_capital: Number(g.capital) || 0,
            start_date: g.startDate || today(),
            duration_days: Number(g.durationDays) || 100
          })
          .select()
          .single();

        if (error) throw error;

        cloudGoalId = savedGoal.id;

        data.goal = {
          name: savedGoal.name,
          target: Number(savedGoal.target_amount),
          capital: Number(savedGoal.initial_capital),
          startDate: savedGoal.start_date,
          durationDays: Number(savedGoal.duration_days)
        };
      }

      // Tao lai giao dich
      const rows = imported.transactions.map(t => ({
        user_id: currentUser.id,
        goal_id: cloudGoalId,
        type: t.type,
        amount: Number(t.amount),
        transaction_date: t.date || today(),
        note: t.note || ""
      }));

      if (rows.length) {
        const { error } = await sb
          .from("transactions")
          .insert(rows);

        if (error) throw error;
      }

      await loadCloudData();
      render();

      alert("Đã nhập và đồng bộ bản sao lưu thành công.");
    } catch (error) {
      alert("Không nhập được bản sao lưu: " + error.message);
    } finally {
      e.target.value = "";
    }
  });

// =========================================
// 15. KHOI DONG UNG DUNG
// =========================================

async function init() {
  showAuth();

  document.getElementById("dateInput").value = today();
  document.getElementById("startDateInput").value = today();

  try {
    const { data: result, error } = await sb.auth.getSession();

    if (error) throw error;

    if (result.session) {
      await enterApp(result.session.user);
    } else {
      showAuth();
    }
  } catch (error) {
    setAuthMessage(
      "Không kết nối được Supabase: " + error.message,
      true
    );
  }
}

// Theo doi khi phien dang nhap het han hoac bi dang xuat
sb.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT" || !session) {
    currentUser = null;
    cloudGoalId = null;
    data = { ...defaultData };
    showAuth();
  }
});

// =========================================
// 16. PWA
// =========================================

let deferredPrompt;

window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  deferredPrompt = e;

  const btn = document.getElementById("installBtn");
  btn.hidden = false;

  btn.onclick = async () => {
    if (!deferredPrompt) return;

    await deferredPrompt.prompt();
    deferredPrompt = null;
    btn.hidden = true;
  };
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./sw.js")
      .catch(error => console.error("Service Worker:", error));
  });
}

init();
