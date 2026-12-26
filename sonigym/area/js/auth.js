/* Camada única de identidade, subscrições e permissões. */
window.SoniAuth = (() => {
  const cfg = window.SONIGYM;
  const DEMO_KEY = "sonigym_area_demo_v2";
  let memberstackLoader = null;
  const BAD_STATUSES = ["past_due", "unpaid", "incomplete", "incomplete_expired", "requires_action", "sca", "failed"];
  const isBadStatus = value => BAD_STATUSES.some(status => String(value || "").toLowerCase().includes(status));

  const getPlan = key => cfg.PLANS.find(plan => plan.key === key) || null;
  const getPlanByMemberstackId = id => cfg.PLANS.find(plan => plan.memberstackPlanId === id) || null;
  const readDemo = () => {
    try { return JSON.parse(localStorage.getItem(DEMO_KEY)); } catch { return null; }
  };
  const writeDemo = value => {
    if (value) localStorage.setItem(DEMO_KEY, JSON.stringify(value));
    else localStorage.removeItem(DEMO_KEY);
    document.dispatchEvent(new CustomEvent("sonigym:member-change"));
  };

  const buildDemoMember = (principalKey = "hiper") => ({
    id: "demo-member",
    email: "membro.demo@sonigym.pt",
    name: "Membro SoniGym",
    source: "demo",
    paymentState: "active",
    stepDay: "thursday",
    planKeys: [principalKey],
    plans: [demoPlanConnection(principalKey)],
    periodEnd: new Date(Date.now() + 30 * 864e5).toISOString()
  });

  function demoPlanConnection(key) {
    const plan = getPlan(key);
    return {
      key,
      name: plan ? plan.internalName : key,
      active: true,
      status: "active",
      cancelAtPeriodEnd: false,
      periodEnd: new Date(Date.now() + 30 * 864e5).toISOString()
    };
  }

  function normaliseMember(data) {
    if (!data) return null;
    const connections = (data.planConnections || []).map(connection => {
      const plan = getPlanByMemberstackId(connection.planId);
      const planStatus = String(connection.status || "").toLowerCase();
      const paymentStatus = String(connection.payment?.status || "").toLowerCase();
      const bad = isBadStatus(planStatus) || isBadStatus(paymentStatus);
      const active = connection.active === true && !bad;
      const secondsToIso = seconds => seconds ? new Date(seconds * 1000).toISOString() : null;
      return {
        key: plan?.key || null,
        name: plan?.internalName || connection.planId,
        memberstackPlanId: connection.planId,
        active,
        status: bad ? (paymentStatus || planStatus) : (planStatus || paymentStatus || (active ? "active" : "inactive")),
        paymentProblem: bad,
        cancelAtPeriodEnd: Boolean(connection.payment?.cancelAtDate),
        periodEnd: secondsToIso(connection.payment?.cancelAtDate) || secondsToIso(connection.payment?.nextBillingDate)
      };
    });
    const activePlans = connections.filter(plan => plan.active && plan.key);
    const custom = data.customFields || {};
    const stepDay = custom["step-day"] || (activePlans.some(plan => plan.key === "step-1") ? "thursday" : null);
    const name = [custom["first-name"], custom["last-name"]].filter(Boolean).join(" ") || data.auth?.email?.split("@")[0] || "Membro SoniGym";
    return {
      id: data.id,
      email: data.auth?.email || "",
      name,
      source: "memberstack",
      paymentState: connections.some(plan => plan.paymentProblem) ? "attention" : activePlans.length ? "active" : "inactive",
      stepDay,
      planKeys: activePlans.map(plan => plan.key),
      plans: connections,
      periodEnd: activePlans.map(plan => plan.periodEnd).filter(Boolean).sort()[0] || null
    };
  }

  function memberstack() {
    if (!window.$memberstackDom) throw new Error("O Memberstack não carregou.");
    return window.$memberstackDom;
  }

  function ensureMemberstack(){throw Error("Demonstração");}

  async function currentMember() {
    if (cfg.MODE === "DEMO") {
      const member = readDemo();
      if (!member) return null;
      member.plans = (member.planKeys || []).map(demoPlanConnection);
      if (member.paymentState === "failed") member.plans = member.plans.map(plan => ({ ...plan, active: false, status: "past_due" }));
      if (member.paymentState === "canceled") member.plans = member.plans.map(plan => ({ ...plan, cancelAtPeriodEnd: true }));
      return member;
    }
    await ensureMemberstack();
    const { data } = await memberstack().getCurrentMember();
    return normaliseMember(data);
  }

  async function memberToken() {
    if (cfg.MODE === "DEMO") return "";
    await ensureMemberstack();
    return Promise.resolve(memberstack().getMemberCookie());
  }

  function entitlements(member) {
    if (!member || member.paymentState === "failed") return new Set();
    const granted = new Set();
    (member.planKeys || []).forEach(key => {
      (getPlan(key)?.entitlements || []).forEach(value => granted.add(value));
    });
    return granted;
  }

  function can(member, entitlement) {
    const granted = entitlements(member);
    if (granted.has(entitlement)) return true;
    if (granted.has("live:step-choice")) {
      if (entitlement === "live:step-tuesday") return member.stepDay === "tuesday";
      if (entitlement === "live:step-thursday") return member.stepDay === "thursday";
    }
    return false;
  }

  async function login() {
    if (cfg.MODE === "DEMO") return beginDemo("hiper");
    await ensureMemberstack();
    await memberstack().openModal("LOGIN");
    location.href = "/sonigym/area/index.html";
  }

  async function signup() {
    if (cfg.MODE === "DEMO") return beginDemo("super-tudo");
    await ensureMemberstack();
    await memberstack().openModal("SIGNUP");
    location.href = "/sonigym/area/index.html";
  }

  async function logout() {
    if (cfg.MODE === "DEMO") writeDemo(null);
    else {
      await ensureMemberstack();
      await memberstack().logout();
    }
    location.href = "acesso.html";
  }

  function beginDemo(planKey) {
    const member = buildDemoMember(getPlan(planKey) ? planKey : "hiper");
    writeDemo(member);
    location.href = "/sonigym/area/index.html";
  }

  function updateDemo(mutator) {
    const member = readDemo() || buildDemoMember();
    mutator(member);
    writeDemo(member);
  }

  function setDemoPrincipal(planKey) {
    updateDemo(member => {
      const extras = (member.planKeys || []).filter(key => getPlan(key)?.type === "extra");
      member.planKeys = [planKey, ...extras];
      member.paymentState = "active";
    });
  }

  function toggleDemoExtra(planKey) {
    updateDemo(member => {
      const keys = new Set(member.planKeys || []);
      if (keys.has(planKey)) keys.delete(planKey);
      else keys.add(planKey);
      member.planKeys = [...keys];
    });
  }

  function setDemoPayment(state) {
    updateDemo(member => { member.paymentState = state; });
  }

  async function recordLegalAcceptance(planKey, acceptance) {
    const token = await memberToken();
    if (!token) throw new Error("É necessário iniciar sessão novamente antes de continuar.");
    const response = await fetch("/sonigym/api/area/aceitacoes", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ ...acceptance, planKey })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "Não foi possível registar a tua confirmação. Tenta novamente.");
  }

  async function checkout(planKey, acceptance, accountMode = "SIGNUP") {
    const plan = getPlan(planKey);
    if (!["super-tudo", "super-power", "hiper"].includes(plan?.key)) throw new Error("Este plano não está disponível para compra direta.");
    if (cfg.MODE === "DEMO") return beginDemo(planKey);
    if (!plan.priceId) throw new Error(`O preço de ${plan.internalName} ainda não foi configurado.`);
    let member = await currentMember();
    if (!member) {
      await memberstack().openModal(accountMode === "LOGIN" ? "LOGIN" : "SIGNUP");
      member = await currentMember();
      if (!member) return false;
    }
    if (member.planKeys.some(key => getPlan(key)?.type === "principal")) {
      throw new Error("Já tens um plano ativo. Consulta a tua conta ou fala com a Sónia para mudar de plano.");
    }
    if (!acceptance) throw new Error("Revê e confirma os documentos antes de continuar.");
    await recordLegalAcceptance(planKey, acceptance);
    const successUrl = new URL("/sonigym/area/index.html?checkout=success&plan=" + planKey, location.origin).href;
    const cancelUrl = new URL("/sonigym/planos.html?checkout=cancel&programa=" + (planKey === "super-power" ? "sonix-power" : planKey === "super-tudo" ? "tudo-serve" : "") + "#packs", location.origin).href;
    await memberstack().purchasePlansWithCheckout({ priceId: plan.priceId, successUrl, cancelUrl });
    return true;
  }

  async function openPortal() {
    if (cfg.MODE === "DEMO") return alert("O portal de pagamentos está indisponível na demonstração.");
    await ensureMemberstack();
    return memberstack().launchStripeCustomerPortal();
  }

  return {
    mode: () => cfg.MODE,
    prepare: ensureMemberstack,
    currentMember,
    memberToken,
    getPlan,
    entitlements,
    can,
    login,
    signup,
    logout,
    beginDemo,
    setDemoPrincipal,
    toggleDemoExtra,
    setDemoPayment,
    checkout,
    openPortal
  };
})();
