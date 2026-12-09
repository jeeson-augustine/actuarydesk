/** Formula reference shown on the Desk tab. */
export interface Formula {
  group: string;
  name: string;
  lines: string[];
}

export const FORMULAS: Formula[] = [
  { group: 'Survival', name: 'Survival and death', lines: ['ₜpₓ = lₓ₊ₜ / lₓ', 'ₜqₓ = 1 − ₜpₓ', 'ₜ|ᵤqₓ = ₜpₓ − ₜ₊ᵤpₓ'] },
  { group: 'Survival', name: 'Fractional ages', lines: ['UDD: ₛqₓ = s·qₓ', 'Constant force: ₛpₓ = (pₓ)ˢ'] },
  { group: 'Survival', name: 'Life expectancy', lines: ['eₓ = Σₖ≥₁ ₖpₓ', 'e̊ₓ ≈ eₓ + ½ (UDD)'] },
  { group: 'Survival', name: 'Makeham / Gompertz', lines: ['μₓ = A + B cˣ', 'ₜpₓ = exp(−At − B cˣ (cᵗ − 1)/ln c)'] },
  { group: 'Insurance & annuities', name: 'Whole life and term', lines: ['Aₓ = Σ vᵏ⁺¹ ₖpₓ qₓ₊ₖ', 'A¹ₓ:ₙ = Σₖ<ₙ vᵏ⁺¹ ₖpₓ qₓ₊ₖ'] },
  { group: 'Insurance & annuities', name: 'Endowments', lines: ['ₙEₓ = vⁿ ₙpₓ', 'Aₓ:ₙ = A¹ₓ:ₙ + ₙEₓ'] },
  { group: 'Insurance & annuities', name: 'Annuity–insurance link', lines: ['äₓ = Σ vᵏ ₖpₓ', 'Aₓ = 1 − d äₓ', 'aₓ = äₓ − 1'] },
  { group: 'Insurance & annuities', name: 'UDD m-thly', lines: ['A⁽ᵐ⁾ = (i / i⁽ᵐ⁾) A', 'ä⁽ᵐ⁾ = α(m) ä − β(m)(1 − ₙE)', 'α = i d / (i⁽ᵐ⁾ d⁽ᵐ⁾), β = (i − i⁽ᵐ⁾)/(i⁽ᵐ⁾ d⁽ᵐ⁾)'] },
  { group: 'Insurance & annuities', name: 'Commutation', lines: ['Dₓ = vˣ lₓ, Nₓ = Σ D', 'Cₓ = vˣ⁺¹ dₓ, Mₓ = Σ C', 'äₓ = Nₓ/Dₓ, Aₓ = Mₓ/Dₓ'] },
  { group: 'Premiums & reserves', name: 'Equivalence principle', lines: ['P · ä = S · A', 'Pₓ = Aₓ / äₓ'] },
  { group: 'Premiums & reserves', name: 'Prospective reserve', lines: ['ₜV = S·Aₓ₊ₜ − P·äₓ₊ₜ', 'Whole life: ₜV = S (1 − äₓ₊ₜ/äₓ)'] },
  { group: 'Premiums & reserves', name: 'Recursion', lines: ['(ₜV + P)(1 + i) = qₓ₊ₜ S + pₓ₊ₜ ₜ₊₁V'] },
  { group: 'Premiums & reserves', name: 'Joint lives', lines: ['ₖpₓᵧ = ₖpₓ · ₖpᵧ', 'äₓ̄ᵧ̄ = äₓ + äᵧ − äₓᵧ'] },
  { group: 'Interest', name: 'Rate equivalences', lines: ['1 + i = (1 + i⁽ᵐ⁾/m)ᵐ = (1 − d⁽ᵐ⁾/m)⁻ᵐ = e^δ', 'd = i/(1+i) = iv'] },
  { group: 'Interest', name: 'Annuities certain', lines: ['aₙ = (1 − vⁿ)/i', 'äₙ = (1 − vⁿ)/d', 'sₙ = ((1+i)ⁿ − 1)/i'] },
  { group: 'Interest', name: 'Increasing / decreasing', lines: ['(Ia)ₙ = (äₙ − n vⁿ)/i', '(Da)ₙ = (n − aₙ)/i'] },
  { group: 'Interest', name: 'Duration & convexity', lines: ['D_mac = Σ t vᵗ CFₜ / P', 'D_mod = D_mac / (1+i)', 'C = Σ t(t+1) vᵗ⁺² CFₜ / P'] },
  { group: 'Interest', name: 'Redington immunization', lines: ['PV_A = PV_L', 'D_A = D_L', 'C_A ≥ C_L'] },
  { group: 'Reserving', name: 'Chain ladder', lines: ['fⱼ = Σᵢ Cᵢ,ⱼ₊₁ / Σᵢ Cᵢ,ⱼ', 'Ultimate = latest × CDF', 'Reserve = ultimate − latest'] },
  { group: 'Reserving', name: 'Bornhuetter–Ferguson', lines: ['Reserve = Prem × ELR × (1 − 1/CDF)'] },
  { group: 'Reserving', name: 'Cape Cod', lines: ['ELR = Σ latest / Σ (Prem / CDF)'] },
  { group: 'Reserving', name: 'Mack (1993)', lines: ['σ²ⱼ = 1/(n−j−1) Σ Cᵢⱼ (Cᵢ,ⱼ₊₁/Cᵢⱼ − fⱼ)²', 'mse = Ĉ²ᵢ Σ σ²ₖ/f²ₖ (1/Ĉᵢₖ + 1/Σⱼ Cⱼₖ)'] },
  { group: 'Loss models', name: 'Layers', lines: ['Per loss = α[(1+r)E[X∧u/(1+r)] − (1+r)E[X∧d/(1+r)]]', 'Per payment = per loss / S(d/(1+r))', 'LER = E[X∧d] / E[X]'] },
  { group: 'Loss models', name: 'Pareto (Lomax)', lines: ['S(x) = (θ/(x+θ))^α', 'E[X∧u] = θ/(α−1) [1 − (θ/(u+θ))^(α−1)]'] },
  { group: 'Loss models', name: 'Lognormal LEV', lines: ['E[X∧u] = e^(μ+σ²/2) Φ((ln u − μ − σ²)/σ) + u[1 − Φ((ln u − μ)/σ)]'] },
  { group: 'Loss models', name: 'Risk measures', lines: ['VaRₚ = F⁻¹(p)', 'TVaRₚ = VaRₚ + E[(X − VaRₚ)₊]/(1 − p)'] },
  { group: 'Loss models', name: 'Compound distributions', lines: ['E[S] = E[N] E[X]', 'Var S = E[N] Var X + Var N · E[X]²'] },
  { group: 'Credibility', name: 'Limited fluctuation', lines: ['n₀ = (z_{(1+P)/2} / k)²', 'Aggregate: n₀ (1 + CV²)', 'Z = √(n / n_full)'] },
  { group: 'Credibility', name: 'Bühlmann', lines: ['k = EPV / VHM', 'Z = n / (n + k)', 'P = Z X̄ + (1 − Z) μ'] },
  { group: 'Ruin', name: 'Cramér–Lundberg', lines: ['λ + cR = λ M_X(R)', 'ψ(u) ≤ e^(−Ru)', 'Exponential: ψ(u) = e^(−θu/((1+θ)μ)) / (1+θ)'] },
  { group: 'Pensions', name: 'Unit credit', lines: ['ABO = B_acc(S) · vʳ⁻ˣ ᵣ₋ₓpₓ · äᵣ⁽¹²⁾', 'PBO = B_acc(S_final) · vʳ⁻ˣ ᵣ₋ₓpₓ · äᵣ⁽¹²⁾', 'NC_PUC = PBO / service'] },
];
