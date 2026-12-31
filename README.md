# AstraView — Visualizador de Imagens

Projeto inicial funcional para Windows com **Tauri 2 + Vite**, preparado para compilar o instalador `.exe` pelo GitHub Actions.

## O que já está incluído
- 20 temas selecionáveis.
- Abrir várias imagens, PDF ou uma pasta; arrastar e soltar na janela; duplo clique no arquivo (associação registrada pelo instalador).
- Formatos: JPG, PNG, GIF, WebP, BMP, SVG, ICO, AVIF, TIFF, HEIC/HEIF e PDF (com navegação entre páginas).
- Imagem principal e faixa de miniaturas inferior: levar o mouse para a parte de baixo da tela (inclusive em tela cheia) mostra as miniaturas da pasta; clicar abre a imagem e afastar o mouse esconde a faixa.
- Roda do mouse para anterior/próxima imagem.
- Duplo clique na imagem para tela cheia; duplo clique novamente ou `Esc` para sair.
- Em tela cheia, passar o mouse pela região superior revela toda a barra de menus e ferramentas.
- Controles de janela: minimizar, restaurar/maximizar e fechar.
- Zoom, ajustar à janela, rotação, apresentação de slides.
- Atalhos de teclado: setas, `+`/`-`, `F` tela cheia, `Esc` sair, `Space` apresentação.

## Compilar pelo GitHub sem instalar ferramentas no seu PC
1. Crie um repositório no GitHub (ex.: `visualizador-imagens-pro`).
2. Extraia este ZIP e envie **todos os arquivos e pastas** para a raiz do repositório.
3. Abra a aba **Actions**. O workflow `Compilar instalador Windows` compila automaticamente.
4. Quando terminar, abra a execução concluída e baixe o artefato `AstraView-Windows-Installer`.
5. Dentro do artefato estará o instalador NSIS `.exe`.

Também é possível compilar ao criar uma tag `v1.0.0` ou manualmente pela aba Actions.

## Observações
- Esta é uma primeira versão funcional da aplicação e do pipeline. Os 20 temas são implementados como estilos CSS reais, não apenas imagens de exemplo.
- A abertura de pastas usa o seletor de arquivos do WebView do Windows; as imagens são carregadas localmente e não enviadas à internet.
- O GitHub Actions usa runner Windows e instala as ferramentas de build somente na máquina temporária da nuvem.

## Ícone
Ícone "Astra moderno 1" (abertura de lente em vidro índigo/ciano) no aplicativo e no instalador; os PNG/ICO são gerados na compilação a partir das fontes de texto em `src-tauri/icons/*.b64`.

## Instalador leve para Windows 11
- Somente NSIS (`.exe`), sem MSI.
- WebView2 pelo `downloadBootstrapper`: o instalador não carrega o runtime inteiro; no Windows 11 ele normalmente já está presente e, se faltar, é baixado na instalação.
- Compressão LZMA, instalação em **Arquivos de Programas** (`perMachine`, pede administrador) e instalador em português do Brasil.
- O instalador mostra a **página de escolha da pasta de destino**, já preenchida com `C:\Program Files\AstraView`, com botão **Procurar** para instalar em outro lugar se quiser.
- Na tela final da instalação há a caixinha **"Criar atalho na área de trabalho"** para escolher se quer o ícone no desktop.
- Binário Rust otimizado para tamanho (`opt-level = "s"`, LTO, `strip`).
- Tamanho esperado do instalador: poucos MB (a confirmação é o artefato gerado no Actions).

Para baixar: GitHub → repositório **AstraView** → aba **Actions** → execução **Compilar instalador Windows** concluída → artefato **AstraView-Windows-Installer** → dentro dele, `AstraView_1.4.6_x64-setup.exe`.
