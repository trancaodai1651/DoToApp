import { createHash } from 'node:crypto';
import { copyFile,mkdir,readdir,readFile,writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [target,kind]=process.argv.slice(2);
const platforms={
  'x86_64-pc-windows-msvc':{kinds:{nsis:'.exe',msi:'.msi'},platform:'windows',architectures:['x86_64']},
  'universal-apple-darwin':{kinds:{dmg:'.dmg'},platform:'macos',architectures:['arm64','x86_64']},
};
const build=platforms[target];
const commit=process.env.GITHUB_SHA;
if (!build || !build.kinds[kind] || !/^[0-9a-f]{40}$/.test(commit??''))
  throw new Error('Cần target, loại bộ cài và SHA của commit.');
const version=JSON.parse(await readFile('apps/desktop/src-tauri/tauri.conf.json','utf8')).version;
const directory=join('apps/desktop/src-tauri/target',target,'release/bundle',kind);
const files=(await readdir(directory)).filter(name=>name.endsWith(build.kinds[kind]));
if (files.length!==1) throw new Error('Mỗi nền tảng cần đúng một bộ cài.');
const file=files[0];
const buffer=await readFile(join(directory,file));
const manifest={
  name:'DotoApp',kind,version,commit,platform:build.platform,architectures:build.architectures,
  distribution:'UNSIGNED_TEST_ARTIFACT',file,bytes:buffer.byteLength,
  sha256:createHash('sha256').update(buffer).digest('hex'),
};
const output=join('artifacts','desktop-'+target);
await mkdir(output,{recursive:true});
await copyFile(join(directory,file),join(output,file));
await writeFile(join(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
