# Game Guides — Speedrun Tracker Multi-Jogo

Tracker interativo estilo **LiveSplit HUD** pronto para rodar no **GitHub Pages**, com suporte a múltiplos jogos via arquivos JSON, cronômetro ao vivo, soma manual por trecho, metas editáveis, benchmark opcional, PB e notas isolados por jogo no `localStorage`, além de importação/exportação de JSON.

100% estático (HTML + CSS + JavaScript puro + JSON), utilizando apenas caminhos relativos para funcionar corretamente em subcaminhos do GitHub Pages (ex.: `https://camararick.github.io/gameguides/`).

---

## Jogos incluídos

| Jogo | ID (`?game=`) | Categoria / Rota | Trechos | Chefes | Presets | Tema |
| --- | --- | --- | :---: | :---: | --- | --- |
| **Zelda: Tears of the Kingdom** *(padrão)* | `zelda-totk` | Any% Sem Glitches Maiores (nomenclatura oficial PT-BR) | 8 | 7 | `~1h45` / `~1h15` | `emerald` |
| **RE Requiem — Speedrun Tracker** | `re-requiem` | Rota Casual sem Munição Infinita (migrado do Google Sites) | 9 | 9 | `~3h10` / `~2h53` | `rose` |

### Links diretos por jogo
- Padrão (Zelda: Tears of the Kingdom): `https://camararick.github.io/gameguides/`
- Zelda: Tears of the Kingdom: `https://camararick.github.io/gameguides/?game=zelda-totk`
- Resident Evil Requiem: `https://camararick.github.io/gameguides/?game=re-requiem`

*(A `storageKey` do Resident Evil Requiem foi mantida como `re_requiem_speedrun_tracker_v1` para preservar compatibilidade com runs salvas localmente.)*

---

## Como rodar localmente

Como o site carrega os dados de `games/` via `fetch()`, abrir `index.html` diretamente com duplo clique (`file://`) é bloqueado pelo navegador. Use um servidor HTTP local simples na raiz do repositório:

```bash
python3 -m http.server 8765
```

Depois acesse `http://localhost:8765`.

---

## Como publicar no GitHub Pages

O repositório já inclui `.nojekyll` e o workflow [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml).

> **Atenção (visibilidade do repositório):** o repositório `Camararick/gameguides` está configurado como **privado**. No plano **GitHub Free**, o GitHub Pages exige que o repositório seja **público** (no GitHub Pro/Enterprise funciona privado).

1. Se estiver no plano gratuito, vá em **Settings → General → Danger Zone → Change repository visibility** e torne o repositório público.
2. Vá em **Settings → Pages**.
3. Em **Build and deployment → Source**, selecione **GitHub Actions** *(recomendado, usa o workflow já incluído)* — ou **Deploy from a branch** com branch `main` e pasta `/ (root)`.
4. Aguarde 1–2 minutos e acesse `https://camararick.github.io/gameguides/`.

---

## Como adicionar novos jogos

### Opção 1 — Testar direto no navegador (Importar JSON / .LSS)
1. **Importar `.lss` do LiveSplit:** clique em **Importar JSON / .LSS** e selecione um arquivo `.lss`. O site faz a conversão direto no navegador (sem servidor):
   - Extrai `<GameName>`, `<CategoryName>`, `<AttemptCount>` e `<Offset>`.
   - Importa todos os `<Segment>` (com suporte a nomes de subsplits do LiveSplit como `-trecho` e `{Grupo}trecho`).
   - Converte tempos acumulados de `Personal Best` (`RealTime` / `GameTime`) e comparações extras em durações por trecho como **presets** selecionáveis, além de `<BestSegmentTime>` (*Sum of Best*).
   - Preenche o **Melhor Tempo (PB)** inicial automaticamente quando existir.
   - Arquivos `.lss` vazios (templates sem tempos) abrem com metas `00:00` editáveis.
   - Como `.lss` não armazena dicas de rota, chefes ou benchmark, clique em **Exportar JSON** depois se quiser complementar o guia.
2. **Importar / Exportar JSON:** clique em **Exportar JSON** para baixar um modelo pronto (`<id>.json`), edite os campos (`id`, `title`, `subtitle`, `accent`, `presets`, `benchmark`, `segments`, `tips`, `bosses`, `rules`, `combos`, `sources`) e use **Importar JSON / .LSS** para validar, salvar localmente no navegador e abrir na hora.
3. Jogos importados aparecem com o selo **Custom** e podem ser removidos pelo botão **Remover Custom**.

### Opção 2 — Adicionar ao repositório (permanente para todos)
1. Crie um novo arquivo em `games/<seu-jogo>.json` seguindo o esquema de `games/zelda-totk.json` ou `games/re-requiem.json`.
2. Registre a entrada em `games/index.json`:
   ```json
   {
     "id": "seu-jogo",
     "title": "Nome do Jogo",
     "subtitle": "Categoria • Descrição curta",
     "file": "games/seu-jogo.json",
     "accent": "sky"
   }
   ```
3. Temas disponíveis em `accent`: `emerald`, `rose`, `amber`, `sky`.
4. Faça commit e push para `main`.

---

## Atalhos de teclado (Modo Cronômetro)

- `Espaço` — Iniciar / Pausar
- `Enter` — Split / Avançar
- `Backspace` — Desfazer Split
- `R` — Resetar Run (abre confirmação)
- `Esc` — Fechar modais

---

## Estrutura do projeto

```text
.
├── .github/workflows/deploy-pages.yml
├── .gitignore
├── .nojekyll
├── index.html
├── styles.css
├── app.js
├── README.md
└── games/
    ├── index.json
    ├── zelda-totk.json
    └── re-requiem.json
```
