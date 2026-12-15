/* Giac (WebAssembly) num worker: uma conta demorada não trava a tela e pode ser interrompida encerrando o worker.
   O giacwasm.js é o que a pessoa baixou em Ferramentas > Álgebra (servido pelo próprio WTeX; nada vai para a internet). */
/* global Module, importScripts */
self.Module = {
  print: () => {}, printErr: () => {},
  onRuntimeInitialized: function () {
    const caseval = self.Module.cwrap('caseval', 'string', ['string']);
    self.onmessage = ev => {
      const t = performance.now(); let r;
      try { r = ev.data.comandos.map(c => caseval(c)); } catch (e) { self.postMessage({ id: ev.data.id, erro: String((e && e.message) || e) }); return; }
      self.postMessage({ id: ev.data.id, r, ms: performance.now() - t });
    };
    self.postMessage({ pronto: true });
  }
};
try { importScripts('/algebra/giacwasm.js'); } catch (e) { self.postMessage({ falhou: String((e && e.message) || e) }); }
