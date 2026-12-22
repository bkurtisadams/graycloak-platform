import {readFileSync} from 'node:fs';
function version(file, name) {
  const value = readFileSync(file,'utf8').match(new RegExp('const '+name+String.raw`\s*=\s*["']v(\d+\.\d+\.\d+)["']`));
  if (!value) throw Error('Could not read '+name+' from '+file);
  console.log(name, value[1]);
  return value[1].split('.').map(Number);
}
const needed = version('odd/combat-grid.html','SERVER_NEEDED');
const server = version('odd/functions/world-service.mjs','SERVER_BUILD');
for (let i=0; i<3; i++) {
  if (server[i] > needed[i]) break;
  if (server[i] < needed[i]) throw Error('The page requires newer OD&D Functions. Include the matching server files.');
}
