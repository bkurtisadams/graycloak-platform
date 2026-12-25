import {readFileSync} from 'node:fs';
import {compareBuild} from '../../odd/build-version.mjs';
function version(file, name) {
  const value = readFileSync(file,'utf8').match(new RegExp('const '+name+String.raw`\s*=\s*["']([^"']+)["']`));
  if (!value) throw Error('Could not read '+name+' from '+file);
  console.log(name, value[1]);
  return value[1];
}
const needed = version('odd/combat-grid.html','SERVER_NEEDED');
const page = version('odd/combat-grid.html','BUILD');
const server = version('odd/functions/world-service.mjs','SERVER_BUILD');
if (compareBuild(server,needed)<0) throw Error('The page requires newer OD&D Functions. Include the matching server files.');
if (compareBuild(page,server)<0) throw Error('Include the matching OD&D page for these Functions.');
