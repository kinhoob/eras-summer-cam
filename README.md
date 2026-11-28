# ERAS Summer Cam

Protótipo web da câmera de verão da ERAS LABEL. As fotos da galeria e da câmera são processadas no navegador.

## Executar

Use Node.js 22.12 ou superior.

```sh
npm ci
npm run dev
```

Abra o endereço que o Vite mostrar. A câmera precisa de localhost ou HTTPS. Para compilar, use `npm run build`. A saída está em `dist/`.

## Experimentar

Use a foto de demonstração, abra a câmera ou escolha uma imagem da galeria. Teste os tratamentos e molduras, compare com o original e salve o JPEG. Quando a plataforma aceitar compartilhar arquivos, o botão Compartilhar abre o menu nativo. Nos demais casos, baixa o arquivo.

Os sete tratamentos são apresentados como tipos de câmera, com uma opção Original. Os seletores mostram miniaturas da foto atual para cada câmera e moldura. A prévia e o JPEG usam a mesma curva tonal, gradação de cor e textura de grão por perfil. A carcaça da câmera tem um disparador que abre a câmera e captura a foto.

As seis molduras incluem formatos de foto instantânea, negativo e cartão-postal. Substituir a assinatura em `src/composition.js` quando a logo e o nome oficial estiverem disponíveis. A seção da coleção aguarda o conteúdo e a URL fornecidos pela marca.

A foto de demonstração foi criada com ImageGen a partir de uma descrição de praia com guarda-sol listrado laranja e marfim, mar azul e luz de fim de tarde, em estética de câmera descartável de 2004.
