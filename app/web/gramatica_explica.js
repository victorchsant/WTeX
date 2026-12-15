/* WTeX — explicações dos apontamentos de gramática, em português, escritas para o WTeX (valem para o LanguageTool, o Harper e as regras próprias).
   Cada linha: [padrão do código da regra, nome do tipo de erro, por que, exemplo errado, exemplo certo, idioma do exemplo].
   Quando nada casa, tenta pela categoria; se ainda assim não houver, devolve null e a tela diz que só há a mensagem do revisor (não inventa explicação). */
(function (G) {
  'use strict';
  const R = [
    // ---------------- regras próprias do WTeX (gramática em português)
    [/^WTEX_G_ELA_MESMO/, 'Concordância de “mesmo”', 'Quando “mesmo” reforça um nome ou pronome (no sentido de “em pessoa”, “próprio”), ele concorda com essa palavra: ela mesma, elas mesmas, eles mesmos. Só não muda quando é advérbio (“até”, “realmente”).', 'Ela mesmo fez a conta.', 'Ela mesma fez a conta.'],
    [/^WTEX_G_MAIS_MAS/, '“mas” ou “mais”', '“Mas” opõe uma ideia à anterior (= porém). “Mais” indica quantidade ou intensidade (o contrário de “menos”). Se der para trocar por “porém”, escreva “mas”.', 'Estudei, mais não entendi.', 'Estudei, mas não entendi.'],
    [/^WTEX_G_PORQUE/, '“por que” ou “porque”', 'Depois de verbos como saber, entender e perguntar, quando se quer dizer “por qual motivo”, escreve-se separado: “por que”. “Porque”, junto, introduz a explicação (= pois). Teste: se couber “por qual motivo”, separe.', 'Não sei porque a série diverge.', 'Não sei por que a série diverge.'],
    [/^WTEX_G_HAVER/, '“haver” no sentido de existir', 'No sentido de existir ou acontecer, “haver” não tem sujeito e fica sempre na 3ª pessoa do singular, mesmo antes de plural. Como auxiliar ele varia normalmente (“eles haviam provado”).', 'Haviam três soluções.', 'Havia três soluções.'],
    [/^WTEX_G_CRASE/, 'Crase', 'A crase é a fusão da preposição “a” (pedida pelo verbo ou nome) com o artigo “a”. Quem vai, vai a algum lugar; “escola” pede o artigo “a”; os dois se juntam em “à”. Teste: troque por um masculino — se aparecer “ao”, há crase (vou ao colégio → vou à escola).', 'Fomos a escola.', 'Fomos à escola.'],
    [/^WTEX_G_IMPLICA/, 'Regência de “implicar”', 'No sentido de “ter como consequência”, a norma culta usa “implicar” sem preposição: uma coisa implica outra. “Implicar em” é comum na fala, mas evite em texto científico.', 'A hipótese implica em que f é contínua.', 'A hipótese implica que f é contínua.'],
    [/^WTEX_G_GERUNDISMO/, 'Gerundismo', '“Vou estar + gerúndio” para uma ação que acontece uma vez só alonga a frase sem acrescentar nada; o futuro simples diz o mesmo. A forma é aceitável quando a ação estará em andamento naquele momento (“amanhã às 9h vou estar dando aula”).', 'Vou estar enviando o arquivo.', 'Vou enviar o arquivo.'],

    // ---------------- português (LanguageTool)
    [/IMPERSONAL_FAZER|FAZER.*(TIME|TEMPO)/, '“fazer” indicando tempo', 'Quando indica tempo decorrido ou clima, “fazer” é impessoal: não tem sujeito e fica no singular. O número que vem depois é objeto, não sujeito.', 'Fazem dois anos que estudo isso.', 'Faz dois anos que estudo isso.'],
    [/^HAVER$|HAVER_IMPESSOAL/, '“haver” no sentido de existir', 'No sentido de existir ou acontecer, “haver” é impessoal e fica no singular, mesmo antes de plural. Como auxiliar ele varia (“eles haviam provado”).', 'Houveram problemas.', 'Houve problemas.'],
    [/ASSISTIR/, 'Regência de “assistir”', 'No sentido de “ver, presenciar”, a norma culta pede a preposição “a”: assistir a algo (com crase antes de palavra feminina). Sem preposição, “assistir” significa ajudar, dar assistência.', 'Assisti o filme.', 'Assisti ao filme.'],
    [/PREFERIR/, 'Regência de “preferir”', '“Preferir” compara com a preposição “a”: preferir uma coisa a outra. Não se usa “do que” nem “mais”.', 'Prefiro álgebra do que cálculo.', 'Prefiro álgebra a cálculo.'],
    [/ANEXO/, 'Concordância de “anexo”', '“Anexo” é adjetivo e concorda com o que está anexado: segue anexo o arquivo; seguem anexas as notas. A expressão “em anexo” não muda.', 'Segue anexo as notas.', 'Seguem anexas as notas.'],
    [/MEIA_MEIO|MEIO_MEIA/, '“meio” ou “meia”', 'No sentido de “um pouco”, “meio” é advérbio e não muda. “Meia” é metade e concorda com o nome (meia hora).', 'Ela está meia cansada.', 'Ela está meio cansada.'],
    [/AONDE|ONDE_AONDE/, '“onde” ou “aonde”', '“Aonde” = “a que lugar”, usado com verbos de movimento que pedem “a” (ir, chegar). “Onde” = “em que lugar”, usado quando não há movimento (estar, morar).', 'Aonde você mora?', 'Onde você mora?'],
    [/À_HÁ|HÁ_A|HA_A|A_HA/, '“há” ou “a”', '“Há” indica tempo que já passou (= faz). “A” indica tempo futuro ou distância. Teste: se couber “faz”, escreva “há”.', 'Daqui há dois dias.', 'Daqui a dois dias.'],
    [/HÁ-ATRÁS|HA_ATRAS|ATRAS/, 'Redundância “há … atrás”', '“Há” já indica passado; “atrás” repete a ideia. Use um dos dois.', 'Há dez anos atrás.', 'Há dez anos (ou: dez anos atrás).'],
    [/TU_TI_EU_MIM|EU_MIM/, '“eu” ou “mim”', 'Depois de preposição, usa-se o pronome oblíquo (mim, ti). “Eu” só aparece como sujeito de um verbo (“para eu fazer”).', 'Entre eu e você.', 'Entre mim e você.'],
    [/SUBJUNT|ESPERA_QUE_INDICATIVO|MODO_VERBAL/, 'Modo subjuntivo', 'Depois de hipótese, dúvida, desejo ou suposição (supor, talvez, embora, caso…), o verbo vai para o subjuntivo, que marca algo não afirmado como fato. Em demonstrações, “suponha que f seja contínua” é a forma usual.', 'Supondo que f é contínua…', 'Supondo que f seja contínua…'],
    [/CRASE|CONFUS.*À(?!_HÁ)/, 'Crase', 'A crase junta a preposição “a” com o artigo “a”. Troque o nome por um masculino: se aparecer “ao”, há crase; se ficar só “a” ou “o”, não há.', 'Refiro-me a definição.', 'Refiro-me à definição.'],
    [/LINKING_VERB|PREDICATE_AGREEMENT/, 'Concordância do predicativo', 'Com verbos de ligação (ser, estar, ficar…), o adjetivo que descreve o sujeito concorda com ele em gênero e número.', 'Os resultados são interessante.', 'Os resultados são interessantes.'],
    [/A_NOUN|NOUN_AGREEMENT|AGREEMENT_.*NOMINAL|CONCORD.*NOMINAL|GENERAL_NUMBER|GENERAL_GENDER/, 'Concordância nominal', 'Artigos, pronomes e adjetivos concordam em gênero e número com o nome a que se referem.', 'Os resultado.', 'Os resultados.'],
    [/VERB.*AGREEMENT|CONCORD.*VERBAL|SUBJECT_VERB/, 'Concordância verbal', 'O verbo concorda em número e pessoa com o sujeito. Procure o núcleo do sujeito (pode estar longe do verbo).', 'As condições do teorema garante a unicidade.', 'As condições do teorema garantem a unicidade.'],

    // ---------------- inglês (LanguageTool e Harper)
    [/HE_VERB_AGR|PronounVerbAgreement|AGREEMENT_SENT_START|SUBJECT_VERB_AGREEMENT|NOUN_VERB_AGR|THERE_IS_ARE|PLURAL_VERB|VERB_AGR/i, 'Concordância sujeito–verbo (inglês)', 'No presente, a 3ª pessoa do singular (he, she, it, um nome no singular) leva -s no verbo; o plural não leva. “Be” vira is/are e “have” vira has/have.', 'She go to class. / The results is new.', 'She goes to class. / The results are new.', 'en'],
    [/BASE_FORM|MD_BASEFORM|DOES_.*BASE/i, 'Forma do verbo (inglês)', 'Depois de auxiliares e modais, e com sujeito no plural, o verbo fica na forma exigida pela construção (we have; it can be; it does hold).', 'We has proven the lemma.', 'We have proven the lemma.', 'en'],
    [/PRP_HAVE_VB|SimplePastToPastParticiple|PARTICIPLE/i, 'Particípio (inglês)', 'Depois de have/has/had (tempos compostos) e na voz passiva usa-se o particípio (seen, taken, shown), não o passado simples (saw, took).', 'I have saw this theorem.', 'I have seen this theorem.', 'en'],
    [/A_VS_AN|^AnA$/i, '“a” ou “an”', 'O que decide é o SOM inicial da palavra seguinte, não a letra: “an” antes de som de vogal (an integral, an hour); “a” antes de som de consoante (a unique solution — soa “yu”).', 'an unique solution', 'a unique solution', 'en'],
    [/IT_IS|ITS_|ItsContraction|ItsPossessive/i, '“its” ou “it’s”', '“It’s” é a contração de “it is” ou “it has”. “Its” é o possessivo (“dele/dela” para coisas). Teste: se couber “it is”, use “it’s”. Em texto científico, prefira escrever “it is”.', 'Its a known fact.', 'It is a known fact.', 'en'],
    [/THEIR|THERE_|TheirToThere|ThereIsTheir/i, '“there”, “their”, “they’re”', '“There” = ali, ou “há” em “there is/are”. “Their” = deles. “They’re” = they are.', 'Their is a solution.', 'There is a solution.', 'en'],
    [/MOST_COMPARATIVE|AdjectiveDoubleDegree|DOUBLE_COMPARATIVE|COMPARATIVE/i, 'Comparativo duplo', 'Adjetivos curtos formam o comparativo com -er (stronger); os longos, com “more” (more general). Nunca os dois juntos.', 'more stronger', 'stronger', 'en'],
    [/RELY_ON|DEPEND_ON|PREPOSITION|_PREP/i, 'Preposição exigida pela palavra', 'Muitos verbos e nomes em inglês pedem uma preposição fixa (rely on, depend on, consist of, equal to). Ela precisa ser aprendida junto com a palavra.', 'The proof relies in the lemma.', 'The proof relies on the lemma.', 'en'],

    // ---------------- gerais
    [/REPEAT|RepeatedWords|DUPLICAT/i, 'Palavra repetida', 'A mesma palavra aparece duas vezes seguidas; quase sempre é sobra de edição.', 'A função é é contínua.', 'A função é contínua.'],
    [/UPPERCASE_SENTENCE|CAPITALIZ|SentenceCapitalization/i, 'Maiúscula no começo da frase', 'Toda frase começa com maiúscula. Em textos matemáticos, evite também começar a frase com um símbolo.', 'a derivada existe.', 'A derivada existe.'],
    [/SPACE_BEFORE_PUNCTUATION|COMMA_PARENTHESIS_WHITESPACE|WHITESPACE|DOUBLE_SPACE|Spaces/i, 'Espaçamento da pontuação', 'Vírgula, ponto, ponto e vírgula e dois-pontos vêm colados à palavra anterior e seguidos de um espaço.', 'O teorema , portanto', 'O teorema, portanto'],
    [/COMMA|VIRGULA|VÍRGULA/i, 'Vírgula', 'A vírgula separa elementos de uma enumeração, termos deslocados e orações intercaladas; conectivos como “portanto”, “contudo” e “isto é” costumam ficar entre vírgulas. Não se separa o sujeito do verbo.', 'Portanto f é contínua.', 'Portanto, f é contínua.'],
    [/MORFOLOGIK|HUNSPELL|SPELL|SPELLING/i, 'Ortografia', 'A palavra não está no dicionário do revisor. Pode ser erro de digitação, falta de acento — ou um nome ou termo técnico correto: nesse caso, adicione ao dicionário.', 'demonstraçao', 'demonstração'],
  ];
  // se o código da regra não casar, pela categoria do revisor
  const CAT = [
    [/ortogra|typo|spell|escrita/i, 'Ortografia ou digitação', 'O revisor suspeita de erro de escrita. Confira a grafia e os acentos.'],
    [/concord|agreement|gramm?[aá]tica|grammar/i, 'Gramática', null],
    [/confus/i, 'Palavras parecidas', 'São palavras de som ou grafia próximos com significados diferentes. Confira qual delas diz o que você quer.'],
    [/pontua|punctuation/i, 'Pontuação', 'O revisor sugere outra pontuação neste ponto.'],
    [/tipograf|typograph/i, 'Tipografia', 'É uma questão de apresentação (espaços, aspas, traços), não de gramática.'],
    [/mai[uú]sc|capital|casing/i, 'Maiúsculas e minúsculas', 'Confira o uso da letra maiúscula.'],
    [/repet|redundan/i, 'Repetição ou redundância', 'Há uma ideia ou palavra dita duas vezes.'],
    [/estilo|style|clareza|clarity/i, 'Estilo e clareza', 'Não é necessariamente um erro: é uma sugestão para a frase ficar mais clara ou mais formal.'],
  ];
  function explica(item) {
    const regra = String(item.regra || ''), cat = String(item.categoria || '');
    if (item.propria && !/^WTEX_G_/.test(regra)) return { tipo: 'Estilo em texto matemático', porque: 'Aviso de estilo do próprio WTeX para a escrita de definições e demonstrações. Não é um erro de gramática.', geral: false };
    const r = R.find(x => x[0].test(item.explicaComo || regra));
    if (r) return { tipo: r[1], porque: r[2], errado: r[3], certo: r[4], idiomaEx: r[5] || 'pt', geral: false };
    const c = CAT.find(x => x[0].test(cat));
    return c && c[2] ? { tipo: c[1], porque: c[2], geral: true } : null;
  }
  /** idioma de uma frase curta (o detector do documento precisa de muito texto) */
  function idiomaDaFrase(t) {
    const s = ' ' + String(t).toLowerCase().replace(/\$[^$]*\$|\\[a-z]+/g, ' ').replace(/[^\p{L}' ]+/gu, ' ') + ' ';
    const conta = l => l.split(' ').reduce((n, w) => n + (s.split(' ' + w + ' ').length - 1), 0);
    const pt = conta('de que não nao para uma um os as com dos das é em no na eu ele ela nós nos você voce se mas mais está esta são sao isso este então entao ontem foi há') + 3 * (/[ãõçáéíóúâêô]/.test(s) ? 1 : 0)
      + s.split(' ').filter(w => w.length >= 6 && /(?:ada|ado|adas|ados|dade|mente|idas|idos|endo|ando)$/.test(w)).length;          // terminacoes tipicas do portugues
    const en = conta('the of and is are to that for with this these it its we he she they their there was were have has not be if then will can an in on i you');
    return pt > en ? 'pt-BR' : en > pt ? 'en-US' : 'auto';
  }
  /** a frase com a primeira sugestão de cada apontamento aplicada (os que se sobrepõem a um já aplicado ficam de fora) */
  function corrige(texto, itens) {
    let r = texto, limite = texto.length + 1, n = 0;
    itens.slice().sort((a, b) => b.ini - a.ini || (b.fim - a.fim)).forEach(d => {
      if (!d.sug || !d.sug.length || d.sobreMarkup || d.fim > limite) return;
      r = r.slice(0, d.ini) + d.sug[0] + r.slice(d.fim); limite = d.ini; n++;
    });
    return { texto: r, aplicadas: n };
  }
  const API = { explica, idiomaDaFrase, corrige };
  G.TexExplica = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
