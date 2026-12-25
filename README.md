# Painel do Kora Cérebro

Página para ver o [cérebro](https://github.com/korabusinessnetwork/kora-cerebro) como um mapa de notas ligadas, com busca e leitura, no celular e no computador.

**Não há nenhuma nota aqui.** A página é só o programa. As notas ficam no repositório privado e são lidas pelo navegador de quem abre, com uma chave de leitura do GitHub que essa pessoa cola uma vez.

- A chave e uma cópia das notas ficam no armazenamento do navegador, naquele aparelho. **Ajustes, Sair** apaga as duas.
- **Ajustes, Salvar a chave no Chrome** pede ao gerenciador de senhas do navegador para guardar a chave. Ela passa a abrir o painel nos aparelhos com a mesma conta Google. Sair do painel não apaga essa cópia.
- A chave certa é do tipo *fine-grained*, só para o `kora-cerebro`, só com *Contents: read*. A página recusa chave do tipo antigo e avisa se a chave abrir outro repositório privado.
- A página só consegue falar com `api.github.com` (regra no topo do `index.html`) e não carrega nada de terceiros.
- O texto das notas nunca vira código na página.
- As outras páginas em `korabusinessnetwork.github.io` dividem o mesmo armazenamento do navegador. Não publique lá código em que você não confia.

Com o painel aberto, ele confere o cérebro a cada minuto e baixa só o que mudou. Nada precisa ser regravado quando uma nota muda.

`leitor.js` lê o Markdown, `mapa.js` desenha o mapa, `painel.js` junta tudo. Sem dependência e sem etapa de montagem.
