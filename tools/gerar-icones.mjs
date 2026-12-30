// Gera os ícones binários do AstraView a partir das fontes .b64 (texto),
// ANTES de o Tauri ler qualquer ícone (roda no `npm run build`, que é o
// beforeBuildCommand). Os nomes de destino são novos e não existem no
// repositório: se a geração falhar, a compilação quebra em vez de usar
// silenciosamente um ícone antigo que estivesse versionado.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const iconsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src-tauri', 'icons');

// fonte .b64 -> destino binário + sha256 esperado do ícone "Astra moderno 1"
const jobs = [
  ['icon.png.b64', 'astraview-moderno1.png', 'bed8d2957be74ed44e41bc0d7c8798698e90c751b873a67499b76ca8f15ad40a'],
  ['icon.ico.b64', 'astraview-moderno1.ico', '3d59915d97e5a6baaf7b5abdc00fde71f46a5d168760ea0ad39074a67f789912'],
  ['128x128.png.b64', 'astraview-moderno1-128.png', '682e0c4bd29140a3'],
  ['32x32.png.b64', 'astraview-moderno1-32.png', 'a3f62ed040e1f8c6'],
];

for (const [source, dest, expected] of jobs) {
  const encoded = readFileSync(join(iconsDir, source), 'utf8');
  const data = Buffer.from(encoded.replace(/\s+/g, ''), 'base64');
  const hash = createHash('sha256').update(data).digest('hex');
  if (!hash.startsWith(expected)) {
    throw new Error(`Ícone ${source}: sha256 ${hash} não bate com o esperado ${expected}`);
  }
  writeFileSync(join(iconsDir, dest), data);
  console.log(`ícone gerado: ${dest} (${data.length} bytes, sha256 ${hash.slice(0, 12)}…)`);
}
