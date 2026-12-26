document.addEventListener("DOMContentLoaded", () => {
  const buttons = [...document.querySelectorAll("[data-plan-checkout]")];
  const feedback = document.querySelector("[data-checkout-feedback]");
  const dialog = document.querySelector("[data-checkout-dialog]");
  const form = dialog?.querySelector("[data-checkout-form]");
  const planName = dialog?.querySelector("[data-checkout-plan]");
  const planPrice = dialog?.querySelector("[data-checkout-price]");
  const planIncludes = dialog?.querySelector("[data-checkout-includes]");
  const planFeatures = dialog?.querySelector("[data-checkout-features]");
  const planOptions = dialog?.querySelector("[data-checkout-options]");
  const optionList = dialog?.querySelector("[data-checkout-option-list]");
  const dialogFeedback = dialog?.querySelector("[data-checkout-dialog-feedback]");
  const continueButton = dialog?.querySelector("[data-checkout-continue]");
  const continueLabel = dialog?.querySelector("[data-checkout-continue-label]");
  const accountNote = dialog?.querySelector("[data-checkout-account-note]");
  const checks = [...(dialog?.querySelectorAll("[data-legal-check]") || [])];
  const params = new URLSearchParams(location.search);
  const program = params.get("programa");
  const preferred = program === "sonix-power" ? "super-power" : program === "tudo-serve" ? "super-tudo" : null;
  const libraryChoice = document.querySelector("[data-library-choice]");
  if (preferred && libraryChoice) {
    libraryChoice.textContent = preferred === "super-power" ? "SoniX Power" : "Tudo Serve";
  }
  const LEGAL_DOCUMENT_VERSION = "2026-08-31";
  const local = true;
  const accountMode = dialog?.querySelector("[data-account-mode]");
  const existing = dialog?.querySelector("[data-existing-plan]");
  let login = false;
  let busy = false;
  let checking = false;
  let blocked = false;
  let pendingPlanKey = "";
  let hasMemberSession = false;
  let dialogSession = 0;

  if (params.get("checkout") === "cancel" && feedback) {
    feedback.textContent = "O pagamento foi cancelado. Não foi efetuada nenhuma cobrança.";
  }

  const updateContinue = () => {
    if (continueButton) continueButton.disabled = busy || checking || blocked || !pendingPlanKey || !checks.length || !checks.every(check => check.checked);
  };

  const updatePlanSummary = planKey => {
    const plan = window.SoniAuth?.getPlan(planKey);
    if (!plan) return false;
    pendingPlanKey = planKey;
    if (planName) planName.textContent = plan.internalName;
    if (planPrice) planPrice.textContent = `${plan.price} € / mês`;
    const features = Array.isArray(plan.checkoutFeatures) ? plan.checkoutFeatures : [];
    planFeatures?.replaceChildren(...features.map(feature => {
      const item = document.createElement("li");
      item.textContent = feature;
      return item;
    }));
    if (planIncludes) planIncludes.hidden = !features.length;
    updateContinue();
    return true;
  };

  function showAccountChoice() {
    accountMode.hidden = false;
    accountMode.textContent = login ? "Ainda não tenho conta · Criar conta" : "Já tenho conta · Iniciar sessão";
    accountNote.textContent = login ? "Usa o email da tua conta SoniGym." : "No próximo passo vais criar a tua conta SoniGym.";
    continueLabel.textContent = login ? "Iniciar sessão e continuar" : "Criar conta e continuar";
  }
  accountMode?.addEventListener("click", () => {
    login = !login;
    showAccountChoice();
  });

  const prepareAccountStep = async session => {
    checking = true;
    hasMemberSession = blocked = false;
    existing.hidden = accountMode.hidden = true;
    accountNote.textContent = "A verificar a tua conta…";
    continueLabel.textContent = "A verificar…";
    updateContinue();
    try {
      const member = local ? null : await window.SoniAuth.currentMember();
      if (session !== dialogSession || !dialog.open) return;
      hasMemberSession = Boolean(member);
      if (!member) return showAccountChoice();
      blocked = member.planKeys.some(key => window.SoniAuth.getPlan(key)?.type === "principal");
      existing.hidden = !blocked;
      accountNote.textContent = blocked ? "Já tens um plano ativo. Para mudar, fala com a Sónia." : "Sessão iniciada como " + member.email;
      continueLabel.textContent = blocked ? "Plano ativo" : "Continuar para pagamento seguro";
    } catch {
      if (session === dialogSession && dialog.open) showAccountChoice();
    } finally {
      if (session === dialogSession) {
        checking = false;
        updateContinue();
      }
    }
  };

  const renderOptions = keys => {
    const plans = keys.map(key => window.SoniAuth?.getPlan(key)).filter(Boolean);
    optionList?.replaceChildren(...plans.map((plan, index) => {
      const label = document.createElement("label");
      const input = document.createElement("input");
      const copy = document.createElement("span");
      const name = document.createElement("strong");
      const price = document.createElement("small");
      input.type = "radio";
      input.name = "checkout-option";
      input.value = plan.key;
      input.checked = index === 0;
      input.addEventListener("change", () => updatePlanSummary(plan.key));
      name.textContent = plan.internalName;
      price.textContent = `${plan.price} € / mês`;
      copy.append(name, price);
      label.append(input, copy);
      return label;
    }));
    if (planOptions) planOptions.hidden = plans.length < 2;
    return plans[0]?.key || "";
  };

  const closeDialog = () => {
    if (dialog?.open) dialog.close();
    dialogSession += 1;
    pendingPlanKey = "";
    hasMemberSession = false;
    checks.forEach(check => { check.checked = false; });
    if (dialogFeedback) {
      dialogFeedback.textContent = "";
      dialogFeedback.classList.remove("is-status");
    }
    planFeatures?.replaceChildren();
    optionList?.replaceChildren();
    if (planOptions) planOptions.hidden = true;
    if (planIncludes) planIncludes.hidden = true;
    updateContinue();
  };

  dialog?.querySelectorAll("[data-checkout-close]").forEach(button => button.addEventListener("click", closeDialog));
  dialog?.addEventListener("click", event => { if (event.target === dialog) closeDialog(); });
  checks.forEach(check => check.addEventListener("change", updateContinue));

  buttons.forEach(button => button.addEventListener("click", () => {
    const optionKeys = String(button.dataset.planCheckoutOptions || button.dataset.planCheckout || "").split(",").filter(Boolean);
    if (!dialog || !form || !optionKeys.length || !window.SoniAuth) {
      if (feedback) feedback.textContent = "Não foi possível preparar o resumo do plano. Atualiza a página e tenta novamente.";
      return;
    }
    if (preferred && optionKeys.includes(preferred)) {
      optionKeys.unshift(...optionKeys.splice(optionKeys.indexOf(preferred), 1));
    }
    const initialPlanKey = renderOptions(optionKeys);
    if (!initialPlanKey || !updatePlanSummary(initialPlanKey)) {
      if (feedback) feedback.textContent = "Não foi possível preparar o resumo do plano. Atualiza a página e tenta novamente.";
      return;
    }
    checks.forEach(check => { check.checked = false; });
    updateContinue();
    login = false;
    dialog.showModal();
    dialog.scrollTop = 0;
    const session = ++dialogSession;
    void prepareAccountStep(session);
  }));

  form?.addEventListener("submit", async event => {
    event.preventDefault();
    if (busy || checking || blocked || !pendingPlanKey || !checks.length || !checks.every(check => check.checked)) return;
    if (local) {
      window.SoniAuth.beginDemo(pendingPlanKey);
      return;
    }
    const planKey = pendingPlanKey;
    busy = true;
    // O diálogo nativo bloquearia a interação com a janela de autenticação.
    dialog.close();
    buttons.forEach(item => { item.disabled = true; });
    if (continueButton) continueButton.disabled = true;
    if (feedback) feedback.textContent = hasMemberSession ? "A abrir o pagamento seguro…" : "A abrir o acesso à conta…";
    try {
      if (!window.SoniAuth) throw new Error("A área de membros não ficou disponível. Atualiza a página e tenta novamente.");
      const started = await window.SoniAuth.checkout(planKey, {
        context: "checkout",
        documentVersion: LEGAL_DOCUMENT_VERSION,
        documents: ["terms", "privacy", "safety", "service-start", "digital-content-waiver"]
      }, login ? "LOGIN" : "SIGNUP");
      if (started) return;
      dialogFeedback.textContent = "Não concluíste o acesso à conta. Podes tentar novamente.";
    } catch (error) {
      dialogFeedback.textContent = error?.message || "Não foi possível iniciar o pagamento. Tenta novamente ou fala com a Sónia.";
    }
    if (feedback) feedback.textContent = "";
    busy = false;
    buttons.forEach(item => { item.disabled = false; });
    dialogFeedback.classList.remove("is-status");
    dialog.showModal();
    dialogFeedback.scrollIntoView({ block: "center" });
    void prepareAccountStep(++dialogSession);
  });
});
