/-
WTeX · Lean → LaTeX: extrator. Elabora o arquivo com o próprio Lean e escreve, em JSON:
  • cada declaração (teorema, lema, definição) com o enunciado traduzido para LaTeX a partir da ÁRVORE da expressão;
  • a árvore das táticas de cada demonstração, com hipóteses e objetivo antes e depois de cada uma.
Nada aqui adivinha: o que o tradutor não conhece sai marcado com \lean{…} (o texto como o Lean escreve).
Uso:  lean --run extrai.lean arquivo.lean saida.json
-/
import Lean
open Lean Elab Meta

namespace L2T

/-! ## Expressão → LaTeX -/

def escTT (s : String) : String :=
  s.foldl (init := "") fun a c =>
    a ++ match c with
      | '_' => "\\_" | '{' => "\\{" | '}' => "\\}" | '#' => "\\#" | '%' => "\\%" | '&' => "\\&" | '$' => "\\$"
      | '\\' => "\\textbackslash{}" | '^' => "\\textasciicircum{}" | '~' => "\\textasciitilde{}" | c => String.singleton c

def gregas : List (Char × String) :=
  [('α', "\\alpha"), ('β', "\\beta"), ('γ', "\\gamma"), ('δ', "\\delta"), ('ε', "\\varepsilon"), ('ζ', "\\zeta"), ('η', "\\eta"), ('θ', "\\theta"),
   ('κ', "\\kappa"), ('λ', "\\lambda"), ('μ', "\\mu"), ('ν', "\\nu"), ('ξ', "\\xi"), ('π', "\\pi"), ('ρ', "\\rho"), ('σ', "\\sigma"), ('τ', "\\tau"),
   ('φ', "\\varphi"), ('χ', "\\chi"), ('ψ', "\\psi"), ('ω', "\\omega"), ('Γ', "\\Gamma"), ('Δ', "\\Delta"), ('Σ', "\\Sigma"), ('Ω', "\\Omega")]

def subscritos : List (Char × Char) :=
  [('₀', '0'), ('₁', '1'), ('₂', '2'), ('₃', '3'), ('₄', '4'), ('₅', '5'), ('₆', '6'), ('₇', '7'), ('₈', '8'), ('₉', '9')]

/-- nome de variável → LaTeX: `x`, `x₁`, `hx'`, `ε`, `x_0`, nomes longos em itálico de palavra -/
def nomeVar (n : String) : String := Id.run do
  let mut base := ""
  let mut sub := ""
  let mut linhas := ""
  for c in n.toList do
    if c == '\'' then linhas := linhas ++ "'"
    else if let some (_, d) := subscritos.find? (·.1 == c) then sub := sub.push d
    else base := base.push c
  let partes := base.splitOn "_"
  if partes.length == 2 && sub.isEmpty then
    base := partes[0]!
    sub := partes[1]!
  -- x1, x2 → x_1
  if sub.isEmpty && base.length ≥ 2 && base.toList.getLast!.isDigit && (base.toList.dropLast.all (!·.isDigit)) then
    sub := String.singleton base.toList.getLast!
    base := String.ofList base.toList.dropLast
  let corpo :=
    match base.toList with
    | [c] => match gregas.find? (·.1 == c) with
      | some (_, t) => t
      | none => base
    | _ => "\\mathit{" ++ (base.replace "_" "\\_") ++ "}"
  return corpo ++ linhas ++ (if sub.isEmpty then "" else "_{" ++ sub ++ "}")

def conjunto? : Name → Option String
  | ``Nat => some "\\mathbb{N}"
  | ``Int => some "\\mathbb{Z}"
  | `Rat => some "\\mathbb{Q}"
  | `Real => some "\\mathbb{R}"
  | `Complex => some "\\mathbb{C}"
  | _ => none

structure Estado where
  nao : Array String := #[]          -- o que não foi reconhecido
  usa : Array Name := #[]            -- constantes do próprio arquivo citadas

abbrev M := StateT Estado MetaM

/-- abre uma variável ligada com um nome que não repita o de outra em uso: sem isto, `∀ m₁, m₁ < m` saía escrito como `∀ m, m < m` -/
def comVar {α : Type} (nome : Name) (bi : BinderInfo) (tipo : Expr) (corpo : Expr → M α) : M α := do
  let base := nome.eraseMacroScopes
  let base := if base.isAnonymous then `x else base
  let usados : List String := (← getLCtx).foldl (init := []) fun l d => d.userName.eraseMacroScopes.toString :: l
  let mut livre := base
  let mut i := 1
  while usados.contains livre.toString do
    livre := Name.mkSimple (base.toString ++ "_" ++ toString i)
    i := i + 1
  withLocalDecl livre bi tipo corpo

/-- parênteses quando a precedência de fora é maior que a da expressão -/
def par (fora dentro : Nat) (s : String) : String := if fora > dentro then "\\left(" ++ s ++ "\\right)" else s

def binarios : List (Name × Nat × String × Nat × Nat × Nat) :=
  -- constante, nº de argumentos, símbolo, precedência, mínima à esquerda, mínima à direita
  [(``And, 2, "\\land", 35, 36, 35), (``Or, 2, "\\lor", 30, 31, 30), (``Iff, 2, "\\iff", 20, 21, 21),
   (``Eq, 3, "=", 50, 51, 51), (``Ne, 3, "\\neq", 50, 51, 51),
   (``LT.lt, 4, "<", 50, 51, 51), (``LE.le, 4, "\\le", 50, 51, 51), (``GT.gt, 4, ">", 50, 51, 51), (``GE.ge, 4, "\\ge", 50, 51, 51),
   (``Dvd.dvd, 4, "\\mid", 50, 51, 51),
   (``HAdd.hAdd, 6, "+", 65, 65, 66), (``HSub.hSub, 6, "-", 65, 65, 66), (``HMul.hMul, 6, "\\cdot", 70, 70, 71),
   (``HMod.hMod, 6, "\\bmod", 70, 70, 71), (`HasSubset.Subset, 4, "\\subseteq", 50, 51, 51),
   (`Union.union, 4, "\\cup", 65, 65, 66), (`Inter.inter, 4, "\\cap", 70, 70, 71), (`SDiff.sdiff, 4, "\\setminus", 65, 65, 66),
   (``Append.append, 4, "\\mathbin{+\\!\\!+}", 65, 65, 66), (``HAppend.hAppend, 6, "\\mathbin{+\\!\\!+}", 65, 65, 66),
   (``Function.comp, 5, "\\circ", 80, 81, 80)]

partial def tex (e : Expr) (prec : Nat := 0) : M String := do
  let e := (← instantiateMVars e).consumeMData.headBeta
  match e with
  | .fvar id => return nomeVar (← id.getUserName).eraseMacroScopes.toString
  | .lit (.natVal n) => return toString n
  | .lit (.strVal s) => return "\\text{``" ++ escTT s ++ "''}"
  | .sort l => return if l == .zero then "\\text{Prop}" else "\\text{Type}"
  | .const n _ => constante n
  | .forallE n t b bi =>
    if !e.bindingBody!.hasLooseBVars && (← isProp t) && (← isProp e) then          -- implicação
      let a ← tex t 26
      let c ← comVar n .default t fun x => tex (b.instantiate1 x) 25
      return par prec 25 (a ++ " \\implies " ++ c)
    else if !b.hasLooseBVars && !(← isProp e) then                                  -- tipo de função
      let a ← tex t 26
      let c ← comVar n .default t fun x => tex (b.instantiate1 x) 25
      return par prec 25 (a ++ " \\to " ++ c)
    else
      comVar n bi t fun x => do
        let corpo ← tex (b.instantiate1 x) 8
        let v ← tex x
        return par prec 8 ("\\forall " ++ v ++ (← pertence t) ++ ",\\; " ++ corpo)
  | .lam n t b bi => comVar n bi t fun x => do
      return par prec 8 ((← tex x) ++ " \\mapsto " ++ (← tex (b.instantiate1 x) 8))
  | .app .. => aplicacao e prec
  | .letE .. => naoReconhecido e
  | .proj .. => naoReconhecido e
  | _ => naoReconhecido e
where
  naoReconhecido (e : Expr) : M String := do
    let s := (← ppExpr e).pretty 200
    modify fun st => { st with nao := st.nao.push s }
    return "\\lean{" ++ escTT s ++ "}"
  pertence (t : Expr) : M String := do
    match t.consumeMData with
    | .sort l => return if l == .zero then " \\text{ proposição}" else " \\text{ tipo}"
    | _ =>
      if (← isProp t) then return " \\text{ tal que } " ++ (← tex t)
      else return " \\in " ++ (← tex t)
  constante (n : Name) : M String := do
    if let some c := conjunto? n then return c
    if n == `Real.pi then return "\\pi"
    if n == ``Bool.true then return "\\mathrm{verdadeiro}"
    if n == ``Bool.false then return "\\mathrm{falso}"
    if n == ``True then return "\\top"
    if n == ``False then return "\\bot"
    if (← getEnv).getModuleIdxFor? n |>.isNone then
      modify fun st => { st with usa := st.usa.push n }
    return "\\operatorname{" ++ (n.toString.replace "_" "\\_") ++ "}"
  aplicacao (e : Expr) (prec : Nat) : M String := do
    let f := e.getAppFn
    let args := e.getAppArgs
    if let .const n _ := f then
      -- números: OfNat.ofNat α 2 _
      if n == ``OfNat.ofNat && args.size == 3 then return ← tex args[1]! prec
      if n == ``Nat.cast || n == `Int.cast || n == `Rat.cast || n == `NNReal.toReal || n == ``Int.ofNat then
        if args.size ≥ 1 then return ← tex args.back! prec
      if (n == ``LE.le || n == ``LT.lt) && args.size == 4 && args[0]!.consumeMData.getAppFn.constName? == some `Set then          -- entre conjuntos, ≤ é a inclusão
        return par prec 50 ((← tex args[2]! 51) ++ (if n == ``LE.le then " \\subseteq " else " \\subset ") ++ (← tex args[3]! 51))
      if let some (_, ar, op, p, pe, pd) := binarios.find? (·.1 == n) then
        if args.size == ar then
          let a ← tex args[ar - 2]! pe
          let b ← tex args[ar - 1]! pd
          return par prec p (a ++ " " ++ op ++ " " ++ b)
      if (n == ``Max.max || n == ``Min.min) && args.size == 4 && args[0]!.consumeMData.getAppFn.constName? == some `Set then
        let op := if n == ``Max.max then " \\cup " else " \\cap "
        let p := if n == ``Max.max then 65 else 70
        return par prec p ((← tex args[2]! p) ++ op ++ (← tex args[3]! (p + 1)))
      if (n == ``Max.max || n == ``Min.min) && args.size == 4 then
        return (if n == ``Max.max then "\\max" else "\\min") ++ "\\left\\{" ++ (← tex args[2]!) ++ ", " ++ (← tex args[3]!) ++ "\\right\\}"
      if n == ``Function.comp && args.size == 6 then
        return par prec 90 ("\\left(" ++ (← tex args[3]! 80) ++ " \\circ " ++ (← tex args[4]! 80) ++ "\\right)\\left(" ++ (← tex args[5]!) ++ "\\right)")
      match n, args.size with
      | ``Not, 1 =>
        match args[0]!.consumeMData.getAppFnArgs with
        | (``Eq, #[_, a, b]) => return par prec 50 ((← tex a 51) ++ " \\neq " ++ (← tex b 51))
        | (``Membership.mem, #[_, _, _, s, x]) => return par prec 50 ((← tex x 51) ++ " \\notin " ++ (← tex s 51))
        | (``Dvd.dvd, #[_, _, a, b]) => return par prec 50 ((← tex a 51) ++ " \\nmid " ++ (← tex b 51))
        | _ => return par prec 40 ("\\neg " ++ (← tex args[0]! 41))
      | ``Membership.mem, 5 => return par prec 50 ((← tex args[4]! 51) ++ " \\in " ++ (← tex args[3]! 51))
      | ``Exists, 2 =>
        match args[1]!.consumeMData with
        | .lam nm t b bi =>
          return ← comVar nm bi t fun x => do
            let v ← tex x
            let corpo ← tex (b.instantiate1 x) 8
            return par prec 8 ("\\exists " ++ v ++ (← pertence t) ++ ",\\; " ++ corpo)
        | _ => return ← naoReconhecido e
      | ``HDiv.hDiv, 6 => return par prec 72 ("\\frac{" ++ (← tex args[4]!) ++ "}{" ++ (← tex args[5]!) ++ "}")
      | ``HPow.hPow, 6 => return par prec 80 ("{" ++ (← tex args[4]! 81) ++ "}^{" ++ (← tex args[5]!) ++ "}")
      | `Monoid.npow, 4 => return par prec 80 ("{" ++ (← tex args[3]! 81) ++ "}^{" ++ (← tex args[2]!) ++ "}")
      | ``Neg.neg, 3 => return par prec 75 ("-" ++ (← tex args[2]! 75))
      | `abs, 3 => return "\\left|" ++ (← tex args[2]!) ++ "\\right|"
      | `abs, 4 => return "\\left|" ++ (← tex args[3]!) ++ "\\right|"
      | `Real.sqrt, 1 => return "\\sqrt{" ++ (← tex args[0]!) ++ "}"
      | `Set, 1 => return "\\mathcal{P}\\left(" ++ (← tex args[0]!) ++ "\\right)"
      | ``List, 1 => return "\\operatorname{List}\\left(" ++ (← tex args[0]!) ++ "\\right)"
      | ``List.nil, 1 => return "[\\,]"
      | ``List.cons, 3 => return par prec 67 ((← tex args[1]! 68) ++ " \\mathbin{::} " ++ (← tex args[2]! 67))
      | ``Nat.succ, 1 => return par prec 65 ((← tex args[0]! 65) ++ " + 1")
      | `Finset.range, 1 => return "\\{0, \\dots, " ++ (← tex args[0]! 66) ++ " - 1\\}"
      | `Finset.sum, 5 => return ← somatorio "\\sum" args[3]! args[4]! prec
      | `Finset.prod, 5 => return ← somatorio "\\prod" args[3]! args[4]! prec
      | `Nat.factorial, 1 => return par prec 82 ((← tex args[0]! 83) ++ "!")
      | `setOf, 2 =>
        match args[1]!.consumeMData with
        | .lam nm t b bi => return ← comVar nm bi t fun x => do
            return "\\{" ++ (← tex x) ++ (← pertence t) ++ " \\mid " ++ (← tex (b.instantiate1 x)) ++ "\\}"
        | _ => return ← naoReconhecido e
      | _, _ => pure ()
    -- aplicação comum: só os argumentos explícitos
    let tipoF ← inferType f
    let infos ← (try (do return (← getFunInfoNArgs f args.size).paramInfo) catch _ => pure #[])
    let _ := tipoF
    let mut explicitos : Array Expr := #[]
    for h : i in [0:args.size] do
      let imp := match infos[i]? with
        | some p => !p.isExplicit
        | none => false
      if !imp then explicitos := explicitos.push args[i]
    match f with
    | .const n _ =>
      if let some s ← notacao n explicitos args e prec then return s
      let deFora := (← getEnv).getModuleIdxFor? n |>.isSome
      -- função da biblioteca que o tradutor não conhece: marca
      if deFora && !conhecidas.contains n then return ← naoReconhecido e
      let cab ← constante n
      if explicitos.isEmpty then return cab
      let partes ← explicitos.mapM fun a => tex a
      return cab ++ "\\left(" ++ ", ".intercalate partes.toList ++ "\\right)"
    | _ =>
      let cab ← tex f 90
      let partes ← explicitos.mapM fun a => tex a
      if partes.isEmpty then return cab
      return cab ++ "\\left(" ++ ", ".intercalate partes.toList ++ "\\right)"
  texto (s : String) : String := "\\text{ " ++ s ++ " }"
  /-- abre a função `f` numa variável: usa o nome dela se for `fun x => …`; senão cria um nome (n para naturais, x para o resto) -/
  comCorpo (f : Expr) (k : String → String → M String) : M String := do
    match f.consumeMData with
    | .lam nm t b bi => comVar nm bi t fun x => do k (← tex x) (← tex (b.instantiate1 x) 8)
    | g =>
      let tipo ← whnf (← inferType g)
      match tipo with
      | .forallE _ t _ _ =>
        let nome : Name := if t.consumeMData.constName? == some ``Nat then `n else `x
        comVar nome .default t fun x => do k (← tex x) (← tex (mkApp g x).headBeta 8)
      | _ => naoReconhecido g
  /-- um filtro como destino de limite: ("a", "") para a vizinhança de a, com marca de lado quando houver -/
  filtro (F : Expr) : M (Option (String × String)) := do
    let F := (← instantiateMVars F).consumeMData
    let .const n _ := F.getAppFn | return none
    let args := F.getAppArgs
    if n == `Filter.atTop then return some ("+\\infty", "")
    if n == `Filter.atBot then return some ("-\\infty", "")
    if n == `nhds && args.size ≥ 1 then return some (← tex args.back!, "")
    if n == `nhdsWithin && args.size ≥ 2 then
      let a := args[args.size - 2]!
      let s := args.back!.consumeMData
      let ta ← tex a 81
      match s.getAppFn.constName? with
      | some `Set.Ioi => if (← isDefEq s.getAppArgs.back! a) then return some ("{" ++ ta ++ "}^{+}", "") else return none
      | some `Set.Iio => if (← isDefEq s.getAppArgs.back! a) then return some ("{" ++ ta ++ "}^{-}", "") else return none
      | some `Compl.compl | some `HasCompl.compl =>
        let c := s.getAppArgs.back!.consumeMData
        if c.getAppFn.constName? == some `Singleton.singleton && (← isDefEq c.getAppArgs.back! a) then return some (← tex a, ", \\; x \\neq a")
        else return none
      | _ => return none
    return none
  conjuntoFinito (alfa : String) : String := "\\mathcal{P}_{\\mathrm{fin}}\\left(" ++ alfa ++ "\\right)"
  /-- elementos de um conjunto escrito como {a, b, c}: `insert a (insert b {c})` -/
  elementos (e : Expr) : M (Option (List String)) := do
    let e := e.consumeMData
    match e.getAppFn.constName? with
    | some `Singleton.singleton => return some [← tex e.getAppArgs.back!]
    | some `Insert.insert =>
      let a := e.getAppArgs
      match ← elementos a.back! with
      | some resto => return some ((← tex a[a.size - 2]!) :: resto)
      | none => return none
    | _ => return none
  integral (f : Expr) (limites : String) (medida : String) : M String :=
    comCorpo f fun v corpo => return "\\int" ++ limites ++ " " ++ corpo ++ "\\, " ++ (if medida.isEmpty then "d" ++ v else "d" ++ medida ++ "(" ++ v ++ ")")
  ehVolume (m : Expr) : Bool := m.consumeMData.getAppFn.constName? == some `MeasureTheory.MeasureSpace.volume
  notacao (n : Name) (x : Array Expr) (args : Array Expr) (e : Expr) (prec : Nat) : M (Option String) := do
    let um (s : String → String) : M (Option String) := do
      if x.size == 1 then return some (s (← tex x[0]!)) else return none
    let pred (p : Nat) (frase : String) : M (Option String) := do          -- “f é contínua”
      if x.size == p then return some (par prec 45 ((← tex x[p - 1]! 66) ++ texto frase)) else return none
    let intervalo (ab fe : String) : M (Option String) := do
      if x.size == 2 then return some ("\\left" ++ ab ++ (← tex x[0]!) ++ ", " ++ (← tex x[1]!) ++ "\\right" ++ fe) else return none
    match n with
    | `ite =>
      if x.size == 3 then return some ("\\begin{cases} " ++ (← tex x[1]!) ++ " & \\text{se } " ++ (← tex x[0]!) ++ " \\\\ " ++ (← tex x[2]!) ++ " & \\text{caso contrário} \\end{cases}") else return none
    | `Bool.not | `not => um fun a => "\\mathrm{nao}\\left(" ++ a ++ "\\right)"
    | `Bool.true => return some "\\mathrm{verdadeiro}"
    | `Bool.false => return some "\\mathrm{falso}"
    | `Real.exp => um fun a => "\\exp\\left(" ++ a ++ "\\right)"
    | `Real.log => um fun a => "\\ln\\left(" ++ a ++ "\\right)"
    | `Real.sin => um fun a => "\\sin\\left(" ++ a ++ "\\right)"
    | `Real.cos => um fun a => "\\cos\\left(" ++ a ++ "\\right)"
    | `Real.tan => um fun a => "\\tan\\left(" ++ a ++ "\\right)"
    | `Real.sqrt | `NNReal.sqrt => um fun a => "\\sqrt{" ++ a ++ "}"
    | `Int.floor | `Nat.floor => um fun a => "\\left\\lfloor " ++ a ++ " \\right\\rfloor"
    | `Int.ceil | `Nat.ceil => um fun a => "\\left\\lceil " ++ a ++ " \\right\\rceil"
    | `Norm.norm => um fun a => "\\left\\| " ++ a ++ " \\right\\|"
    | `Inner.inner =>
      if x.size == 3 then return some ("\\left\\langle " ++ (← tex x[1]!) ++ ", " ++ (← tex x[2]!) ++ " \\right\\rangle") else return none
    | `Nat.choose => if x.size == 2 then return some ("\\binom{" ++ (← tex x[0]!) ++ "}{" ++ (← tex x[1]!) ++ "}") else return none
    | `Nat.gcd | `Int.gcd => if x.size == 2 then return some ("\\gcd\\left(" ++ (← tex x[0]!) ++ ", " ++ (← tex x[1]!) ++ "\\right)") else return none
    | `Nat.Prime | `Prime => pred 1 "é primo"
    | `Even => pred 1 "é par"
    | `Odd => pred 1 "é ímpar"
    | `Function.Injective => pred 1 "é injetiva"
    | `Function.Surjective => pred 1 "é sobrejetiva"
    | `Function.Bijective => pred 1 "é bijetiva"
    | `Monotone => pred 1 "é não decrescente"
    | `Antitone => pred 1 "é não crescente"
    | `StrictMono => pred 1 "é estritamente crescente"
    | `StrictAnti => pred 1 "é estritamente decrescente"
    | `Continuous => pred 1 "é contínua"
    | `ContinuousAt => if x.size == 2 then return some (par prec 45 ((← tex x[0]! 66) ++ texto "é contínua no ponto" ++ (← tex x[1]! 66))) else return none
    | `ContinuousOn => if x.size == 2 then return some (par prec 45 ((← tex x[0]! 66) ++ texto "é contínua no conjunto" ++ (← tex x[1]! 66))) else return none
    | `Differentiable => if x.size == 2 then return some (par prec 45 ((← tex x[1]! 66) ++ texto "é diferenciável")) else return none
    | `DifferentiableAt => if x.size == 3 then return some (par prec 45 ((← tex x[1]! 66) ++ texto "é diferenciável no ponto" ++ (← tex x[2]! 66))) else return none
    | `DifferentiableOn => if x.size == 3 then return some (par prec 45 ((← tex x[1]! 66) ++ texto "é diferenciável no conjunto" ++ (← tex x[2]! 66))) else return none
    | `ContDiff =>
      if x.size == 3 then
        let ordem := (← ppExpr x[1]!).pretty 40
        let ordemTex ← if ordem == "∞" || ordem == "↑⊤" || ordem == "⊤" then pure "\\infty" else if ordem == "ω" then pure "\\omega" else tex x[1]!
        return some (par prec 45 ((← tex x[2]! 66) ++ texto "é de classe" ++ "C^{" ++ ordemTex ++ "}"))
      else return none
    | `deriv =>
      if x.size == 1 || x.size == 2 then
        let fn := x[0]!.consumeMData
        let cab ← if fn.isFVar || fn.isConst then pure ((← tex fn 90) ++ "'") else comCorpo fn fun v c => return "\\left(" ++ v ++ " \\mapsto " ++ c ++ "\\right)'"
        if x.size == 1 then return some cab else return some (cab ++ "\\left(" ++ (← tex x[1]!) ++ "\\right)")
      else return none
    | `HasDerivAt =>
      if x.size == 3 then return some (par prec 45 (texto "a derivada de" ++ (← tex x[0]! 66) ++ texto "no ponto" ++ (← tex x[2]! 66) ++ texto "existe e vale" ++ (← tex x[1]! 66))) else return none
    | `Filter.Tendsto =>
      if x.size == 3 then
        let some (de, marca) ← filtro x[1]! | return none
        let some (para, marca2) ← filtro x[2]! | return none
        if !marca2.isEmpty then return none
        return some (← comCorpo x[0]! fun v c => do
          let restricao := if marca.isEmpty then "" else ", \\; " ++ v ++ " \\neq " ++ de
          return par prec 50 ("\\lim_{" ++ v ++ " \\to " ++ de ++ restricao ++ "} " ++ c ++ " = " ++ para))
      else return none
    | `intervalIntegral =>
      if x.size == 4 then
        let medida ← if ehVolume x[3]! then pure "" else tex x[3]!
        return some (par prec 67 (← integral x[0]! ("_{" ++ (← tex x[1]!) ++ "}^{" ++ (← tex x[2]!) ++ "}") medida))
      else return none
    | `MeasureTheory.integral =>
      if args.size ≥ 2 then
        let m := args[args.size - 2]!.consumeMData
        let (limites, medida) ← match m.getAppFn.constName? with
          | some `MeasureTheory.Measure.restrict =>
            let a := m.getAppArgs
            pure ("_{" ++ (← tex a.back!) ++ "}", ← if ehVolume a[a.size - 2]! then pure "" else tex a[a.size - 2]!)
          | _ => pure ("", ← if ehVolume m then pure "" else tex m)
        return some (par prec 67 (← integral args.back! limites medida))
      else return none
    | `tsum =>
      let some fn ← x.findM? (fun a => return (← whnf (← inferType a)).isForall) | return none
      return some (← comCorpo fn fun v c => return par prec 67 ("\\sum_{" ++ v ++ "} " ++ c))
    | `Summable =>
      let some fn ← x.findM? (fun a => return (← whnf (← inferType a)).isForall) | return none
      return some (← comCorpo fn fun v c => return par prec 45 (texto "a família" ++ "\\left(" ++ c ++ "\\right)_{" ++ v ++ "}" ++ texto "é somável"))
    | `Set.Icc => intervalo "[" "]"
    | `Set.Ioo => intervalo "(" ")"
    | `Set.Ico => intervalo "[" ")"
    | `Set.Ioc => intervalo "(" "]"
    | `Set.Ici => um fun a => "\\left[" ++ a ++ ", +\\infty\\right)"
    | `Set.Ioi => um fun a => "\\left(" ++ a ++ ", +\\infty\\right)"
    | `Set.Iic => um fun a => "\\left(-\\infty, " ++ a ++ "\\right]"
    | `Set.Iio => um fun a => "\\left(-\\infty, " ++ a ++ "\\right)"
    | `Finset.Icc => if x.size == 2 then return some ("\\{" ++ (← tex x[0]!) ++ ", \\dots, " ++ (← tex x[1]!) ++ "\\}") else return none
    | `Set.image => if x.size == 2 then return some ((← tex x[0]! 90) ++ "\\left[" ++ (← tex x[1]!) ++ "\\right]") else return none
    | `Set.preimage => if x.size == 2 then return some ("{" ++ (← tex x[0]! 90) ++ "}^{-1}\\left[" ++ (← tex x[1]!) ++ "\\right]") else return none
    | `Compl.compl | `HasCompl.compl => um fun a => "{\\left(" ++ a ++ "\\right)}^{\\complement}"
    | `EmptyCollection.emptyCollection => return some "\\emptyset"
    | `Set.univ => if args.size ≥ 1 then return some (← tex args[0]!) else return none          -- o conjunto de todos os elementos do tipo
    | `Singleton.singleton | `Insert.insert =>
      match ← elementos e with
      | some l => return some ("\\{" ++ ", ".intercalate l ++ "\\}")
      | none => if n == `Insert.insert && x.size == 2 then return some (par prec 65 ("\\{" ++ (← tex x[0]!) ++ "\\} \\cup " ++ (← tex x[1]! 66))) else return none
    | `setOf | `Set.ofPred =>
      if x.size == 1 then
        match x[0]!.consumeMData with
        | .lam nm t b bi => return some (← comVar nm bi t fun v => do return "\\{" ++ (← tex v) ++ " \\in " ++ (← tex t) ++ " \\mid " ++ (← tex (b.instantiate1 v)) ++ "\\}")
        | _ => return none
      else return none
    | `Set.iUnion => if x.size == 1 then return some (← comCorpo x[0]! fun v c => return par prec 67 ("\\bigcup_{" ++ v ++ "} " ++ c)) else return none
    | `Set.iInter => if x.size == 1 then return some (← comCorpo x[0]! fun v c => return par prec 67 ("\\bigcap_{" ++ v ++ "} " ++ c)) else return none
    | `iSup => if x.size == 1 then return some (← comCorpo x[0]! fun v c => return par prec 67 ("\\sup_{" ++ v ++ "} " ++ c)) else return none
    | `iInf => if x.size == 1 then return some (← comCorpo x[0]! fun v c => return par prec 67 ("\\inf_{" ++ v ++ "} " ++ c)) else return none
    | `SupSet.sSup => um fun a => "\\sup " ++ a
    | `InfSet.sInf => um fun a => "\\inf " ++ a
    | `BddAbove => pred 1 "é limitado superiormente"
    | `BddBelow => pred 1 "é limitado inferiormente"
    | `IsLUB => if x.size == 2 then return some (par prec 45 ((← tex x[1]! 66) ++ texto "é o supremo de" ++ (← tex x[0]! 66))) else return none
    | `IsGLB => if x.size == 2 then return some (par prec 45 ((← tex x[1]! 66) ++ texto "é o ínfimo de" ++ (← tex x[0]! 66))) else return none
    | `Set.ncard | `Finset.card => um fun a => "\\left| " ++ a ++ " \\right|"
    | `Finset => um fun a => conjuntoFinito a
    | `ExistsUnique =>
      if x.size == 1 then
        match x[0]!.consumeMData with
        | .lam nm t b bi => return some (← comVar nm bi t fun v => do return par prec 8 ("\\exists! " ++ (← tex v) ++ " \\in " ++ (← tex t) ++ ",\\; " ++ (← tex (b.instantiate1 v) 8)))
        | _ => return none
      else return none
    | `Matrix.det => um fun a => "\\det " ++ a
    | `Matrix.transpose => um fun a => "{" ++ a ++ "}^{\\mathsf{T}}"
    | `Matrix.trace => um fun a => "\\operatorname{tr}\\left(" ++ a ++ "\\right)"
    | _ => return none
  somatorio (op : String) (conj fn : Expr) (prec : Nat) : M String := do
    match fn.consumeMData with
    | .lam nm t b bi => comVar nm bi t fun x => do
        let v ← tex x
        let corpo ← tex (b.instantiate1 x) 67
        let limites ← match conj.consumeMData.getAppFnArgs with
          | (`Finset.range, #[m]) => pure ("_{" ++ v ++ "=0}^{" ++ (← tex m 66) ++ "-1}")
          | (`Finset.Icc, a) =>
            if a.size ≥ 2 then pure ("_{" ++ v ++ "=" ++ (← tex a[a.size - 2]! 51) ++ "}^{" ++ (← tex a.back!) ++ "}") else pure ("_{" ++ v ++ " \\in " ++ (← tex conj) ++ "}")
          | _ => pure ("_{" ++ v ++ " \\in " ++ (← tex conj) ++ "}")
        return par prec 67 (op ++ limites ++ " " ++ corpo)
    | _ => naoReconhecido (mkApp2 (mkConst ``id [.zero]) conj fn)
  conhecidas : List Name := [``List.length, ``Nat.gcd, ``Nat.lcm, ``Nat.max, ``Nat.min, `Nat.Prime, `Prime, `Even, `Odd, `Real.exp, `Real.log, `Real.sin, `Real.cos, ``Max.max, ``Min.min]

/-! ## Objetivos -/

def temNome (n : Name) : Bool := !n.hasMacroScopes && !n.isInaccessibleUserName

def formula (e : Expr) : M Json := do
  let t ← tex e
  let p := (← ppExpr (← instantiateMVars e)).pretty 120
  return Json.mkObj [("tex", t), ("lean", p), ("cabeca", cabeca e)]
where
  cabeca (e : Expr) : String :=
    match e.consumeMData with
    | .forallE _ _ b _ => if b.hasLooseBVars then "todo" else "implica"
    | e => match e.getAppFn with
      | .const n _ => n.toString
      | _ => ""

/-- duas variáveis com o mesmo nome (uma encobre a outra) viram nomes diferentes: a mais nova fica com o nome, as antigas ganham índice -/
def distingue (lctx : LocalContext) : LocalContext := Id.run do
  let todas : List LocalDecl := lctx.foldl (init := []) fun l d => d :: l          -- da mais nova para a mais antiga
  let nomes : List String := todas.map fun d => d.userName.eraseMacroScopes.toString
  let mut vistos : List String := []
  let mut r := lctx
  for d in todas do
    if d.isImplementationDetail then continue
    let base := d.userName.eraseMacroScopes.toString
    if vistos.contains base then
      let mut i := 1
      let mut novo := base ++ "_" ++ toString i
      while vistos.contains novo || nomes.contains novo do
        i := i + 1
        novo := base ++ "_" ++ toString i
      r := r.setUserName d.fvarId (Name.mkSimple novo)
      vistos := novo :: vistos
    else
      vistos := base :: vistos
  return r

def objetivo (g : MVarId) : M Json := do
  let d ← g.getDecl
  withLCtx (distingue d.lctx) d.localInstances do
    let mut hs : Array Json := #[]
    for h in d.lctx do
      if h.isImplementationDetail || h.binderInfo.isInstImplicit then continue
      let t ← instantiateMVars h.type
      let ehProp ← isProp t
      let f ← formula t
      let v ← tex (.fvar h.fvarId)
      let nm := h.userName
      hs := hs.push (Json.mkObj [("id", toString h.fvarId.name), ("nome", nm.eraseMacroScopes.toString), ("anonima", Json.bool (!temNome nm)),
        ("prop", ehProp), ("tipoE", (t.isSort : Bool)), ("var", v), ("tipo", f)])
    return Json.mkObj [("id", toString g.name), ("caso", d.userName.eraseMacroScopes.toString), ("hips", Json.arr hs), ("alvo", ← formula (← instantiateMVars d.type))]

def emCtx (ci : ContextInfo) (mctx : MetavarContext) (a : M α) : IO (α × Estado) :=
  ({ ci with mctx := mctx }).runMetaM {} (a.run {})

/-! ## Árvore das táticas -/

structure No where
  ini : Nat
  fim : Nat
  tipo : String
  json : List (String × Json)
  filhos : Array No := #[]
  deriving Inhabited

partial def No.paraJson (n : No) : Json :=
  Json.mkObj ([("ini", Json.num n.ini), ("fim", Json.num n.fim), ("tipo", Json.str n.tipo)] ++ n.json ++ [("filhos", Json.arr (n.filhos.map No.paraJson))])

/-- blocos de organização, sem conteúdo matemático próprio -/
def estrutural (k : Name) : Bool :=
  k == `null || k == ``Lean.Parser.Term.byTactic || k == `by || k == ``Lean.Parser.Tactic.tacticSeq || k == ``Lean.Parser.Tactic.tacticSeq1Indented
  || k == ``Lean.Parser.Tactic.tacticSeqBracketed || k == `«;» || k == `Lean.cdotTk || k == `Lean.cdot || k == `cdot

def original (s : Syntax) : Bool :=
  match s.getHeadInfo with
  | .original .. => true
  | _ => false

structure Termo where
  ini : Nat
  fim : Nat
  json : Json
  deriving Inhabited

structure Coleta where
  nos : Array No := #[]
  termos : Array Termo := #[]

partial def anda (ci? : Option ContextInfo) (t : InfoTree) (col : Coleta) : IO Coleta := do
  match t with
  | .context i t => anda (i.mergeIntoOuter? ci?) t col
  | .hole _ => return col
  | .node info ch => do
    let mut dentro : Coleta := {}
    for c in ch do dentro ← anda (info.updateContext? ci?) c dentro
    let mut termos := col.termos ++ dentro.termos
    -- termos escritos pelo autor (para testemunhas, lemas citados e passos de calc)
    if let (some ci, .ofTermInfo ti) := (ci?, info) then
      if original ti.stx then
        if let some r := ti.stx.getRange? then
          let fazer : M Json := do
            let e ← instantiateMVars ti.expr
            let ty ← instantiateMVars (← inferType e)
            let ehProva ← isProof e
            let cab := e.getAppFn
            let const := match cab with
              | .const n _ => n.toString
              | _ => ""
            let ambiente ← getEnv
            let doArquivo := match cab with
              | .const n _ => (ambiente.getModuleIdxFor? n).isNone
              | _ => false
            let fe ← if ehProva then pure Json.null else formula e
            return Json.mkObj [("prova", ehProva), ("expr", fe), ("tipo", ← formula ty), ("const", const), ("doArquivo", doArquivo), ("local", (e.isFVar : Bool))]
          try
            let (j, _) ← ({ ci with mctx := ci.mctx }).runMetaM ti.lctx (fazer.run {})
            termos := termos.push ⟨r.start.byteIdx, r.stop.byteIdx, j⟩
          catch _ => pure ()
    if let (some ci, .ofTacticInfo ti) := (ci?, info) then
      let k := ti.stx.getKind
      if original ti.stx && !estrutural k && !ti.stx.isAtom then
        if let some r := ti.stx.getRange? then
          let (antes, e1) ← emCtx ci ti.mctxBefore (ti.goalsBefore.toArray.mapM objetivo)
          let (depois, e2) ← emCtx ci ti.mctxAfter (ti.goalsAfter.toArray.mapM objetivo)
          let campos : List (String × Json) := [("antes", Json.arr antes), ("depois", Json.arr depois), ("nao", Json.arr ((e1.nao ++ e2.nao).map Json.str))]
          let folha : No := No.mk r.start.byteIdx r.stop.byteIdx k.toString campos dentro.nos
          return Coleta.mk (col.nos.push folha) termos
    return { nos := col.nos ++ dentro.nos, termos := termos }

/-! ## Declarações -/

/-- o que está escrito na assinatura, antes do `:` — os nomes das variáveis e quantas instâncias `[...]` -/
structure Assinatura where
  linha : Nat
  linhaFim : Nat
  nomes : List String
  instancias : Nat
  deriving Inhabited

partial def achaAssinatura (s : Syntax) : Option Syntax :=
  let k := s.getKind
  if k == ``Lean.Parser.Command.declSig || k == ``Lean.Parser.Command.optDeclSig then some s
  else s.getArgs.findSome? achaAssinatura

def assinaturaDe (mapa : FileMap) (cmd : Syntax) : Option Assinatura := do
  let faixa ← cmd.getRange?
  let sig ← achaAssinatura cmd
  let mut nomes : List String := []
  let mut inst := 0
  for b in sig[0].getArgs do
    if b.isIdent then nomes := b.getId.toString :: nomes
    else if b.getKind == ``Lean.Parser.Term.instBinder then inst := inst + 1
    else
      for x in b[1].getArgs do
        nomes := (if x.isIdent then x.getId.toString else "_") :: nomes
  return ⟨(mapa.toPosition faixa.start).line, (mapa.toPosition faixa.stop).line, nomes, inst⟩

/-- quantas variáveis do começo do tipo vêm da assinatura. As que o Lean põe antes (implícitas automáticas, `variable`) entram junto;
    o “para todo” e as setas escritos na CONCLUSÃO ficam na conclusão -/
partial def quantas (faltam : List String) (inst : Nat) : Expr → Nat
  | .forallE n _ b bi =>
    if faltam.isEmpty && inst == 0 then
      if !bi.isExplicit && !bi.isInstImplicit && !n.hasMacroScopes then 1 + quantas faltam inst b else 0
    else
      let nome := n.eraseMacroScopes.toString
      if bi.isInstImplicit && inst > 0 then 1 + quantas faltam (inst - 1) b
      else if faltam.contains nome then 1 + quantas (faltam.erase nome) inst b
      else if faltam.contains "_" && n.hasMacroScopes then 1 + quantas (faltam.erase "_") inst b
      else 1 + quantas faltam inst b
  | _ => 0

/-- explicação, passo a passo, de uma demonstração escrita como termo: cada nó diz o que o termo faz e o que está sendo provado.
    Lê a árvore que o próprio Lean montou. O que não for reconhecido vira "outro" (o redator marca, sem adivinhar). -/
partial def explica (e : Expr) (prof : Nat) : M Json := do
  let e := (← instantiateMVars e).consumeMData.headBeta
  let alvoE ← instantiateMVars (← inferType e)
  let alvo ← formula alvoE
  let no (k : String) (mais : List (String × Json)) : Json := Json.mkObj ([("k", Json.str k), ("alvo", alvo)] ++ mais)
  if prof == 0 then return no "outro" []
  match e with
  | .lam .. => do
    lambdaTelescope e fun xs corpo => do
      withLCtx (distingue (← getLCtx)) (← getLocalInstances) do
        let mut vs : Array Json := #[]
        for x in xs do
          let d ← x.fvarId!.getDecl
          if d.binderInfo.isInstImplicit then continue
          let ty ← instantiateMVars d.type
          vs := vs.push (Json.mkObj [("var", ← tex x), ("prop", ← isProp ty), ("tipoE", (ty.isSort : Bool)), ("anonima", Json.bool (!temNome d.userName)), ("tipo", ← formula ty)])
        let dentro ← explica corpo (prof - 1)
        return no "intro" [("vars", Json.arr vs), ("corpo", dentro)]
  | .fvar _ => return no "hip" []
  | .letE nm t v b _ => explica (b.instantiate1 v) (prof - 1)
  | _ =>
    let f := e.getAppFn
    let args := e.getAppArgs
    match f with
    | .const nome _ =>
      if nome == ``And.intro && args.size == 4 then
        return no "par" [("conectivo", "e"), ("partes", Json.arr #[← explica args[2]! (prof - 1), ← explica args[3]! (prof - 1)])]
      if nome == ``Iff.intro && args.size == 4 then
        return no "par" [("conectivo", "sse"), ("partes", Json.arr #[← explica args[2]! (prof - 1), ← explica args[3]! (prof - 1)])]
      if nome == ``Exists.intro && args.size == 4 then
        return no "testemunha" [("w", ← formula args[2]!), ("corpo", ← explica args[3]! (prof - 1))]
      if (nome == ``Or.inl || nome == ``Or.inr) && args.size == 3 then
        return no "ou" [("lado", Json.num (if nome == ``Or.inl then 1 else 2)), ("corpo", ← explica args[2]! (prof - 1))]
      if nome == ``rfl || nome == ``Eq.refl || nome == ``Iff.rfl then return no "refl" []
      if (nome == ``absurd) && args.size == 4 then
        return no "absurdo" [("partes", Json.arr #[← explica args[2]! (prof - 1), ← explica args[3]! (prof - 1)])]
      if nome == ``False.elim && args.size == 2 then
        return no "absurdo" [("partes", Json.arr #[← explica args[1]! (prof - 1)])]
      let curto := nome.toString
      if (curto.splitOn "match_").length > 1 || (curto.splitOn "casesOn").length > 1 || (curto.splitOn "brecOn").length > 1 || (curto.splitOn "rec").length > 1 && (curto.endsWith ".rec" || curto.endsWith ".recOn") then
        return no "casos" []
      aplicado (some nome) none f args prof alvo
    | .fvar _ =>
      aplicado none (some (← formula (← inferType f))) f args prof alvo
    | _ => return no "outro" []
where
  /-- um resultado ou uma hipótese aplicada a dados e a provas das suas condições -/
  aplicado (nome : Option Name) (hip : Option Json) (f : Expr) (args : Array Expr) (prof : Nat) (alvo : Json) : M Json := do
    let infos ← (try (do return (← getFunInfoNArgs f args.size).paramInfo) catch _ => pure #[])
    let mut dados : Array Json := #[]
    let mut provas : Array Json := #[]
    for h : i in [0:args.size] do
      let explicito := match infos[i]? with
        | some p => p.isExplicit
        | none => true
      if !explicito then continue
      let a := args[i]
      if ← isProof a then provas := provas.push (← explica a (prof - 1))
      else if !(← isType a) then dados := dados.push (← formula a)
    let ambiente ← getEnv
    let proprio := match nome with
      | some n => (ambiente.getModuleIdxFor? n).isNone
      | none => false
    return Json.mkObj [("k", "aplica"), ("alvo", alvo), ("nome", Json.str ((nome.map (·.toString)).getD "")), ("doArquivo", Json.bool proprio),
      ("hip", hip.getD Json.null), ("dados", Json.arr dados), ("provas", Json.arr provas)]

def declaracao (assinaturas : Array Assinatura) (comPassos : Nat → Nat → Bool) (n : Name) (c : ConstantInfo) : MetaM Json := do
  let doc ← findDocString? (← getEnv) n
  let faixa ← findDeclarationRanges? n
  let mapa ← getFileMap
  let _ := mapa
  let fazer : M Json := do
    let ehTeorema ← isProp c.type
    let linhaDecl := faixa.map (·.range.pos.line) |>.getD 0
    let assinatura := (assinaturas.find? fun a => a.linha ≤ linhaDecl && linhaDecl ≤ a.linhaFim).getD ⟨0, 0, [], 0⟩
    forallBoundedTelescope c.type (some (quantas assinatura.nomes assinatura.instancias c.type)) fun xs concl => do
     withLCtx (distingue (← getLCtx)) (← getLocalInstances) do
      let mut vars : Array Json := #[]
      for x in xs do
        let d ← x.fvarId!.getDecl
        if d.binderInfo.isInstImplicit then continue
        let ty ← instantiateMVars d.type
        vars := vars.push (Json.mkObj [("var", ← tex x), ("nome", d.userName.eraseMacroScopes.toString), ("prop", ← isProp ty),
          ("anonima", Json.bool (!temNome d.userName)), ("tipoE", (ty.isSort : Bool)), ("implicito", (!d.binderInfo.isExplicit : Bool)), ("tipo", ← formula ty)])
      let conclusao ← formula concl
      let mut corpo := Json.null
      let mut equacoes : Array Json := #[]
      let mut termo := Json.null
      if ehTeorema && !(comPassos linhaDecl (faixa.map (·.range.endPos.line) |>.getD 0)) then
        if let some v := c.value? (allowOpaque := true) then
          let b ← instantiateLambda v xs
          termo ← explica b 8
      if !ehTeorema then
        if let some v := c.value? then
          let b ← instantiateLambda v xs
          if !(b.find? fun s => s.isConst && (s.constName!.toString.splitOn "brecOn").length > 1).isSome
             && !(b.find? fun s => s.isConst && (s.constName!.toString.splitOn "match_").length > 1).isSome then
            corpo ← formula b
        if corpo == Json.null then          -- definição por casos ou recursão: as equações que o próprio Lean gera para ela
          try
            if let some eqs ← getEqnsFor? n then
              for q in eqs do
                let ci ← getConstInfo q
                let eqJ ← forallTelescope ci.type fun ys concl => do
                  withLCtx (distingue (← getLCtx)) (← getLocalInstances) do
                    let mut conds : Array Json := #[]
                    for y in ys do
                      let ty ← inferType y
                      if ← isProp ty then conds := conds.push (Json.str (← tex ty))
                    match concl.getAppFnArgs with
                    | (``Eq, #[_, esq, dir]) => return Json.mkObj [("esq", Json.str (← tex esq)), ("dir", Json.str (← tex dir)), ("conds", Json.arr conds)]
                    | _ => return Json.mkObj [("esq", Json.str (← tex concl)), ("dir", Json.str ""), ("conds", Json.arr conds)]
                equacoes := equacoes.push eqJ
          catch _ => pure ()
      return Json.mkObj [("vars", Json.arr vars), ("conclusao", conclusao), ("corpo", corpo), ("equacoes", Json.arr equacoes), ("termo", termo)]
  let (j, est) ← fazer.run {}
  let linha := faixa.map (·.range.pos.line) |>.getD 0
  let fimL := faixa.map (·.range.endPos.line) |>.getD 0
  let teorema ← isProp c.type
  return Json.mkObj [("nome", n.toString), ("especie", if teorema then "teorema" else "definicao"), ("doc", Json.str (doc.getD "")),
    ("linha", Json.num linha), ("linhaFim", Json.num fimL), ("usa", Json.arr (est.usa.map fun u => Json.str u.toString)),
    ("nao", Json.arr (est.nao.map Json.str)), ("enunciado", j)]

end L2T

unsafe def main (args : List String) : IO Unit := do
  let [arq, saida] := args | throw (IO.userError "uso: extrai.lean arquivo.lean saida.json")
  initSearchPath (← findSysroot)
  enableInitializersExecution
  let entrada ← IO.FS.readFile arq
  let ctx := Parser.mkInputContext entrada arq
  let (header, ps, msgs) ← Parser.parseHeader ctx
  let (env, msgs) ← processHeader header {} msgs ctx
  let cs := Command.mkState env msgs {}
  let cs := { cs with infoState := { cs.infoState with enabled := true } }
  let s ← IO.processCommands ctx ps cs
  let mut col : L2T.Coleta := {}
  for t in s.commandState.infoState.trees do
    col ← L2T.anda none t col
  let fim := s.commandState.env
  -- declarações escritas neste arquivo (as auxiliares geradas pelo Lean não têm posição própria)
  let nomes := fim.constants.map₂.foldl (init := (#[] : Array (Name × ConstantInfo))) fun a n c =>
    if n.isInternalDetail then a else
    match c with
    | .thmInfo _ | .defnInfo _ => a.push (n, c)
    | _ => a
  let assinaturas := s.commands.filterMap (L2T.assinaturaDe ctx.fileMap)
  let linhasDosPassos := col.nos.map fun no => (ctx.fileMap.toPosition ⟨no.ini⟩).line
  let comPassos := fun (a b : Nat) => linhasDosPassos.any fun l => a ≤ l && l ≤ b
  let fazer : CoreM (Array Json) := do
    let mut r : Array (Nat × Nat × Json) := #[]
    for (n, c) in nomes do
      let some faixa ← findDeclarationRanges? n | continue
      if (← isAuxiliar n) then continue
      let j ← (L2T.declaracao assinaturas comPassos n c).run'
      r := r.push (faixa.range.pos.line, faixa.range.pos.column, j)
    let ordenado := r.qsort fun a b => a.1 < b.1 || (a.1 == b.1 && a.2.1 < b.2.1)
    return ordenado.map (·.2.2)
  let coreCtx : Core.Context := { fileName := arq, fileMap := ctx.fileMap, options := {} }
  let (decls, _) ← (fazer.toIO coreCtx { env := fim })
  let mut mensagens : Array Json := #[]
  for m in s.commandState.messages.toList do
    let txt ← m.data.toString
    let nivel := match m.severity with
      | .error => "erro"
      | .warning => "aviso"
      | _ => "info"
    mensagens := mensagens.push (Json.mkObj [("nivel", nivel), ("linha", Json.num m.pos.line), ("msg", txt)])
  let tudo := Json.mkObj [("declaracoes", Json.arr decls), ("taticas", Json.arr (col.nos.map L2T.No.paraJson)),
    ("termos", Json.arr (col.termos.map fun t => Json.mkObj [("ini", Json.num t.ini), ("fim", Json.num t.fim), ("info", t.json)])),
    ("mensagens", Json.arr mensagens)]
  IO.FS.writeFile saida tudo.compress
where
  isAuxiliar (n : Name) : CoreM Bool := do
    let env ← getEnv
    return isAuxRecursor env n || isNoConfusion env n || (← isRec n)
